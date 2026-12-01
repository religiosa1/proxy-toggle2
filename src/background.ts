import {
	type Config,
	isConfigured,
	loadConfig,
	type ProxySettings,
} from "./config.ts";
import { isLocalHost } from "./local-host.ts";

const DIRECT = { type: "direct" } as const;

/** "global" lives in config.enabled; others are per session and never persisted. */
type ScopeKey = number | "global" | "private";

let config: Config;
let ready = reloadConfig();

/** Toggle state of individual windows (window scope) and of the private session (global scope). */
const scopedState = new Map<number | "private", boolean>();
/** Proxy requests only carry tabId, so we track which window each tab is in. */
const tabWindows = new Map<number, number>();
const privateWindows = new Set<number>();

async function reloadConfig(): Promise<void> {
	config = await loadConfig();
}

function scopeKey(windowId: number | undefined, incognito: boolean): ScopeKey {
	// ponytail: tab-less requests in window scope fall back to the global/private key,
	// per-window attribution for them would need originUrl heuristics
	if (config.toggleScope === "window" && windowId !== undefined) {
		return windowId;
	}
	if (incognito && config.autoEnablePrivate) {
		return "private";
	}
	return "global";
}

function isEnabled(key: ScopeKey, incognito: boolean): boolean {
	if (key === "global") {
		return config.enabled;
	}
	return scopedState.get(key) ?? (incognito && config.autoEnablePrivate);
}

async function setEnabled(key: ScopeKey, enabled: boolean): Promise<void> {
	if (key === "global") {
		config.enabled = enabled;
		await browser.storage.local.set({ enabled });
	} else {
		scopedState.set(key, enabled);
	}
}

async function updateButton(
	windowId: number,
	incognito: boolean,
): Promise<void> {
	const configured = isConfigured(config.proxySettings);
	const on = configured && isEnabled(scopeKey(windowId, incognito), incognito);
	const state = !configured ? "not configured" : on ? "using proxy" : "direct";
	await Promise.all([
		browser.browserAction.setIcon({
			windowId,
			path: on ? "icons/proxy-on.svg" : "icons/proxy-off.svg",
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
		windows.map((w) =>
			w.id === undefined ? undefined : updateButton(w.id, w.incognito),
		),
	);
}

async function proxyFor(
	details: browser.proxy._OnRequestDetails,
): Promise<ProxySettings | typeof DIRECT> {
	await ready;
	if (config.skipLocal && isLocalHost(new URL(details.url).hostname)) {
		return DIRECT;
	}
	const incognito = details.incognito ?? false;
	let windowId: number | undefined;
	if (details.tabId !== -1) {
		// tabs.get covers tabs opened before our listeners caught up
		windowId =
			tabWindows.get(details.tabId) ??
			(await browser.tabs.get(details.tabId).catch(() => undefined))?.windowId;
	}
	return isEnabled(scopeKey(windowId, incognito), incognito)
		? config.proxySettings
		: DIRECT;
}

/** Request ids we already answered; a repeated challenge means wrong credentials. */
const answeredAuth = new Set<string>();

function provideProxyCredentials(
	details: browser.webRequest._OnAuthRequiredDetails,
): browser.webRequest.BlockingResponse | undefined {
	const proxy = config.proxySettings;
	if (
		!details.isProxy ||
		details.challenger.host !== proxy.host ||
		details.challenger.port !== proxy.port
	) {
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
	const key = scopeKey(tab.windowId, incognito);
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
	if (window.id === undefined) {
		return;
	}
	if (window.incognito) {
		privateWindows.add(window.id);
	}
	void updateButton(window.id, window.incognito);
});

browser.windows.onRemoved.addListener((windowId) => {
	scopedState.delete(windowId);
	privateWindows.delete(windowId);
	if (privateWindows.size === 0) {
		// next private session starts with the proxy auto-enabled again
		scopedState.delete("private");
	}
});

browser.tabs.onCreated.addListener((tab) => {
	if (tab.id !== undefined && tab.windowId !== undefined) {
		tabWindows.set(tab.id, tab.windowId);
	}
});
browser.tabs.onAttached.addListener((tabId, info) => {
	tabWindows.set(tabId, info.newWindowId);
});
browser.tabs.onRemoved.addListener((tabId) => {
	tabWindows.delete(tabId);
});

browser.proxy.onRequest.addListener(proxyFor, { urls: ["<all_urls>"] });
browser.proxy.onError.addListener((error) => {
	console.error(`Proxy error: ${error.message}`);
});
browser.webRequest.onAuthRequired.addListener(
	provideProxyCredentials,
	{ urls: ["<all_urls>"] },
	["blocking"],
);
browser.webRequest.onCompleted.addListener(forgetRequest, {
	urls: ["<all_urls>"],
});
browser.webRequest.onErrorOccurred.addListener(forgetRequest, {
	urls: ["<all_urls>"],
});

void (async () => {
	const [windows, tabs] = await Promise.all([
		browser.windows.getAll(),
		browser.tabs.query({}),
	]);
	for (const window of windows) {
		if (window.incognito && window.id !== undefined) {
			privateWindows.add(window.id);
		}
	}
	for (const tab of tabs) {
		if (tab.id !== undefined && tab.windowId !== undefined) {
			tabWindows.set(tab.id, tab.windowId);
		}
	}
	await ready;
	await updateAllButtons();
})();
