export const PROXY_TYPES = ["direct", "http", "https", "socks", "socks4"] as const;
export type ProxyType = (typeof PROXY_TYPES)[number];

/** global: one toggle for every window; split: regular and private windows toggle separately; window: each window. */
export const TOGGLE_SCOPES = ["global", "split", "window"] as const;
export type ToggleScope = (typeof TOGGLE_SCOPES)[number];

/** Shape matches proxy.ProxyInfo, so it can be returned from proxy.onRequest as is. */
export interface ProxySettings {
	type: ProxyType;
	host: string;
	port: number;
	username: string;
	password: string;
	proxyDNS: boolean;
}

/** Everything kept in storage.local. */
export interface Config {
	proxySettings: ProxySettings;
	skipLocal: boolean;
	toggleScope: ToggleScope;
	/** Default state of private windows; global scope ignores it. */
	autoEnablePrivate: boolean;
	/** Toggle state in global scope. */
	enabled: boolean;
}

export const DEFAULT_CONFIG: Config = {
	proxySettings: {
		type: "direct",
		host: "",
		port: 0,
		username: "",
		password: "",
		proxyDNS: false,
	},
	skipLocal: true,
	toggleScope: "global",
	autoEnablePrivate: false,
	enabled: false,
};

export async function loadConfig(): Promise<Config> {
	return (await browser.storage.local.get(DEFAULT_CONFIG)) as Config;
}

export function isConfigured(proxy: ProxySettings): boolean {
	return proxy.type !== "direct" && proxy.host !== "" && proxy.port > 0;
}

export function includes<T extends string>(values: readonly T[], value: string): value is T {
	return (values as readonly string[]).includes(value);
}
