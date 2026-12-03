import { type Config, isConfigured, loadConfig, type ProxySettings } from "./config.ts";
import { isLocalHost } from "./local-host.ts";
import { isEnabled, type ScopeKey, scopeKey, shouldProxy, type ToggleState, type WindowId, windowId } from "./scope.ts";

const DIRECT = { type: "direct" } as const;

let config: Config;
const scopedState = new Map<WindowId | "private", boolean>();
const privateWindows = new Set<WindowId>();
const toggleState: ToggleState = { scoped: scopedState, privateWindows };
/** Proxy requests only carry tabId, so we track which window each tab is in. */
const tabWindows = new Map<number, WindowId>();

const scanned = scanWindows().catch((error) => console.error("Window scan failed", error));
/** Config and the startup window scan; proxy decisions wait on it, button updates don't gate it. */
let ready = load();
void ready.then(updateAllButtons).catch((error) => console.error("Button update failed", error));

async function load(): Promise<void> {
	[config] = await Promise.all([loadConfig(), scanned]);
}

async function scanWindows(): Promise<void> {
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
	const on = isEnabled(config, toggleState, scopeKey(config, windowId, incognito), incognito);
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
	const wId = windowId(tab?.windowId);
	if (wId !== undefined) {
		tabWindows.set(tabId, wId);
	}
	return wId;
}

async function proxyFor(details: browser.proxy._OnRequestDetails): Promise<ProxySettings | typeof DIRECT> {
	await ready;
	if (config.skipLocal && isLocalHost(new URL(details.url).hostname)) {
		return DIRECT;
	}
	if (!isConfigured(config.proxySettings)) {
		return DIRECT;
	}
	const incognito = details.incognito ?? false;
	const wId = await getTabWindow(details.tabId);
	return shouldProxy(config, toggleState, wId, incognito) ? config.proxySettings : DIRECT;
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
	const key = scopeKey(config, windowId(tab.windowId), incognito);
	await setEnabled(key, !isEnabled(config, toggleState, key, incognito));
	await updateAllButtons();
});

browser.storage.onChanged.addListener((_changes, area) => {
	if (area !== "local") {
		return;
	}
	ready = load();
	void ready.then(updateAllButtons).catch((error) => console.error("Button update failed", error));
});

browser.windows.onCreated.addListener((window) => {
	const wId = windowId(window.id);
	if (wId === undefined) {
		return;
	}
	if (window.incognito) {
		privateWindows.add(wId);
	}
	void ready.then(() => updateButton(wId, window.incognito));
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
