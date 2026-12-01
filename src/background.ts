import { type Config, isConfigured, loadConfig, type ProxySettings } from "./config.ts";
import { isLocalHost } from "./local-host.ts";

const DIRECT = { type: "direct" } as const;

type WindowId = number & {
	readonly [WindowIdBrand]: typeof WindowIdBrand;
};
declare const WindowIdBrand: unique symbol;

function windowId(wId: number): WindowId;
function windowId(wId: number | undefined): WindowId | undefined;
function windowId(wId: number | undefined): WindowId | undefined {
	return wId as WindowId;
}

/** "global" lives in config.enabled; others are per session and never persisted. */
type ScopeKey = WindowId | "global" | "private";

let config: Config;
let ready: Promise<void> = reloadConfig();

/** Toggle state of individual windows and of the private session; absent means the default. */
const scopedState = new Map<WindowId | "private", boolean>();
/** Proxy requests only carry tabId, so we track which window each tab is in. */
const tabWindows = new Map<number, WindowId>();
const privateWindows = new Set<WindowId>();

async function reloadConfig(): Promise<void> {
	config = await loadConfig();
}

function scopeKey(windowId: WindowId | undefined, incognito: boolean): ScopeKey {
	if (config.toggleScope === "global") {
		return "global";
	}
	// tab-less requests in window scope are handled by anyWindowEnabled in proxyFor
	if (config.toggleScope === "window" && windowId !== undefined) {
		return windowId;
	}
	return incognito ? "private" : "global";
}

function isEnabled(key: ScopeKey, incognito: boolean): boolean {
	if (key === "global") {
		return config.enabled;
	}
	return scopedState.get(key) ?? (incognito && config.autoEnablePrivate);
}

/**
 * Window scope can't attribute tab-less requests (service workers, beacons after tab close),
 * so they're proxied if any window of the same kind is, failing closed instead of leaking the real IP.
 */
function anyWindowEnabled(incognito: boolean): boolean {
	if (incognito) {
		return privateWindows.values().some((w) => isEnabled(w, true));
	}
	// regular windows default to off, so only explicit toggles matter
	// return scopedState.entries().some(([key, on]) => on && key !== "private" && !privateWindows.has(key));
	for (const [key, on] of scopedState) {
		if (on && key !== "private" && !privateWindows.has(key)) {
			return true;
		}
	}
	return false;
}

async function setEnabled(key: ScopeKey, enabled: boolean): Promise<void> {
	if (key === "global") {
		config.enabled = enabled;
		await browser.storage.local.set({ enabled });
	} else {
		scopedState.set(key, enabled);
	}
}

function getOperationState(windowId: WindowId, incognito: boolean) {
	const configured = isConfigured(config.proxySettings);
	if (!configured) {
		return "not configured";
	}
	const on = isEnabled(scopeKey(windowId, incognito), incognito);
	return on ? "using proxy" : "direct";
}

async function updateButton(windowId: WindowId, incognito: boolean): Promise<void> {
	const state = getOperationState(windowId, incognito);
	await Promise.all([
		browser.browserAction.setIcon({
			windowId,
			path: state === "using proxy" ? "icons/proxy-on.svg" : "icons/proxy-off.svg",
		}),
		browser.browserAction.setTitle({
			windowId,
			title: `Proxy Toggle 2 (${state})`,
		}),
	]);
}

async function updateAllButtons(): Promise<void> {
	const windows = await browser.windows.getAll();
	await Promise.all(
		windows.map((w) => {
			const wId = windowId(w.id);
			return wId === undefined ? undefined : updateButton(wId, w.incognito);
		}),
	);
}

async function getTabWindow(tabId: number): Promise<WindowId | undefined> {
	if (tabId === -1) {
		return undefined;
	}
	const twId = tabWindows.get(tabId);
	// NOTE: drags between windows keep the cache current via tabs.onAttached;
	// tabs.get covers tabs opened before our listeners caught up
	if (twId != null) {
		return twId;
	}
	const tab = await browser.tabs.get(tabId).catch(() => undefined);
	return windowId(tab?.windowId);
}

async function proxyFor(details: browser.proxy._OnRequestDetails): Promise<ProxySettings | typeof DIRECT> {
	await ready;
	if (config.skipLocal && isLocalHost(new URL(details.url).hostname)) {
		return DIRECT;
	}
	const incognito = details.incognito ?? false;
	const wId = await getTabWindow(details.tabId);
	if (config.toggleScope === "window" && wId === undefined) {
		return anyWindowEnabled(incognito) ? config.proxySettings : DIRECT;
	}
	const key = scopeKey(wId, incognito);
	if (isEnabled(key, incognito)) {
		return config.proxySettings;
	}
	return DIRECT;
}

/** Request ids we already answered; a repeated challenge means wrong credentials. */
const answeredAuth = new Set<string>();

function provideProxyCredentials(
	details: browser.webRequest._OnAuthRequiredDetails,
): browser.webRequest.BlockingResponse | undefined {
	const proxy = config.proxySettings;
	if (!details.isProxy || details.challenger.host !== proxy.host || details.challenger.port !== proxy.port) {
		return undefined;
	}
	if (answeredAuth.has(details.requestId)) {
		console.warn(`Bad proxy credentials for request ${details.requestId}`);
		return { cancel: true };
	}
	answeredAuth.add(details.requestId);
	return {
		authCredentials: { username: proxy.username, password: proxy.password },
	};
}

function forgetRequest(details: { requestId: string }): void {
	answeredAuth.delete(details.requestId);
}

browser.browserAction.onClicked.addListener(async (tab) => {
	await ready;
	if (!isConfigured(config.proxySettings)) {
		await browser.runtime.openOptionsPage();
		return;
	}
	const incognito = tab.incognito;
	const key = scopeKey(windowId(tab.windowId), incognito);
	await setEnabled(key, !isEnabled(key, incognito));
	await updateAllButtons();
});

browser.storage.onChanged.addListener((_changes, area) => {
	if (area !== "local") {
		return;
	}
	ready = reloadConfig().then(updateAllButtons);
});

browser.windows.onCreated.addListener((window) => {
	const wId = windowId(window.id);
	if (wId === undefined) {
		return;
	}
	if (window.incognito) {
		privateWindows.add(wId);
	}
	void updateButton(wId, window.incognito);
});

browser.windows.onRemoved.addListener((id) => {
	const wId = windowId(id);
	scopedState.delete(wId);
	privateWindows.delete(wId);
	if (privateWindows.size === 0) {
		// next private session starts with the proxy auto-enabled again
		scopedState.delete("private");
	}
});

browser.tabs.onCreated.addListener((tab) => {
	if (tab.id !== undefined && tab.windowId !== undefined) {
		tabWindows.set(tab.id, windowId(tab.windowId));
	}
});
browser.tabs.onAttached.addListener((tabId, info) => {
	tabWindows.set(tabId, windowId(info.newWindowId));
});
browser.tabs.onRemoved.addListener((tabId) => {
	tabWindows.delete(tabId);
});

browser.proxy.onRequest.addListener(proxyFor, { urls: ["<all_urls>"] });
browser.proxy.onError.addListener((error) => {
	console.error(`Proxy error: ${error.message}`);
});
browser.webRequest.onAuthRequired.addListener(provideProxyCredentials, { urls: ["<all_urls>"] }, ["blocking"]);
browser.webRequest.onCompleted.addListener(forgetRequest, {
	urls: ["<all_urls>"],
});
browser.webRequest.onErrorOccurred.addListener(forgetRequest, {
	urls: ["<all_urls>"],
});

void (async () => {
	const [windows, tabs] = await Promise.all([browser.windows.getAll(), browser.tabs.query({})]);
	for (const window of windows) {
		const wId = windowId(window.id);
		if (window.incognito && wId !== undefined) {
			privateWindows.add(wId);
		}
	}
	for (const tab of tabs) {
		if (tab.id !== undefined && tab.windowId !== undefined) {
			tabWindows.set(tab.id, windowId(tab.windowId));
		}
	}
	await ready;
	await updateAllButtons();
})();
