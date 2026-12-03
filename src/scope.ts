import type { Config } from "./config.ts";

export type WindowId = number & {
	readonly [WindowIdBrand]: typeof WindowIdBrand;
};
declare const WindowIdBrand: unique symbol;

export function windowId(wId: number): WindowId;
export function windowId(wId: number | undefined): WindowId | undefined;
export function windowId(wId: number | undefined): WindowId | undefined {
	return wId as WindowId;
}

/** "global" lives in config.enabled; others are per session and never persisted. */
export type ScopeKey = WindowId | "global" | "private";

export type ScopeConfig = Pick<Config, "toggleScope" | "enabled" | "autoEnablePrivate">;

export interface ToggleState {
	/** Toggle state of individual windows and of the private session; absent means the default. */
	scoped: ReadonlyMap<WindowId | "private", boolean>;
	privateWindows: ReadonlySet<WindowId>;
}

export function scopeKey(config: ScopeConfig, windowId: WindowId | undefined, incognito: boolean): ScopeKey {
	if (config.toggleScope === "global") {
		return "global";
	}
	// tab-less requests in window scope are handled by anyWindowEnabled in shouldProxy
	if (config.toggleScope === "window" && windowId !== undefined) {
		return windowId;
	}
	return incognito ? "private" : "global";
}

export function isEnabled(config: ScopeConfig, state: ToggleState, key: ScopeKey, incognito: boolean): boolean {
	if (key === "global") {
		return config.enabled;
	}
	return state.scoped.get(key) ?? (incognito && config.autoEnablePrivate);
}

/**
 * Window scope can't attribute tab-less requests (service workers, beacons after tab close),
 * so they're proxied if any window of the same kind is, failing closed instead of leaking the real IP.
 */
function anyWindowEnabled(config: ScopeConfig, state: ToggleState, incognito: boolean): boolean {
	if (incognito) {
		return state.privateWindows.values().some((w) => isEnabled(config, state, w, true));
	}
	// regular windows default to off, so only explicit toggles matter
	return state.scoped.entries().some(([key, on]) => on && key !== "private" && !state.privateWindows.has(key));
}

/** Whether a request goes through the proxy; windowId is undefined for requests without a tab. */
export function shouldProxy(
	config: ScopeConfig,
	state: ToggleState,
	windowId: WindowId | undefined,
	incognito: boolean,
): boolean {
	if (config.toggleScope === "window" && windowId === undefined) {
		return anyWindowEnabled(config, state, incognito);
	}
	return isEnabled(config, state, scopeKey(config, windowId, incognito), incognito);
}
