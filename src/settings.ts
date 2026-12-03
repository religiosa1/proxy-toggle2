import { type Config, includes, loadConfig, PROXY_TYPES, TOGGLE_SCOPES } from "./config.ts";

function element<T extends HTMLElement>(id: string, type: new () => T): T {
	const el = document.getElementById(id);
	if (!(el instanceof type)) {
		throw new Error(`#${id} is not a ${type.name}`);
	}
	return el;
}

const form = element("type", HTMLSelectElement).form as HTMLFormElement;
const fields = {
	type: element("type", HTMLSelectElement),
	host: element("host", HTMLInputElement),
	port: element("port", HTMLInputElement),
	username: element("username", HTMLInputElement),
	password: element("password", HTMLInputElement),
	dns: element("dns", HTMLInputElement),
	skipLocal: element("skiplocal", HTMLInputElement),
	scope: element("scope", HTMLSelectElement),
	autoPrivate: element("autoprivate", HTMLInputElement),
};
const dnsRow = element("dnsrow", HTMLTableRowElement);
const privateWarning = element("privatewarning", HTMLParagraphElement);
const shortcut = element("shortcut", HTMLElement);

function isSocks(): boolean {
	return fields.type.value === "socks" || fields.type.value === "socks4";
}

async function updateDependentFields(): Promise<void> {
	dnsRow.hidden = !isSocks();
	const autoPrivateDisabled = fields.scope.value === "global";
	fields.autoPrivate.disabled = autoPrivateDisabled;
	const autoPrivateTitle = autoPrivateDisabled ? 'Not available when the toggle applies to "All windows"' : "";
	// label too: disabled controls may not show tooltips
	for (const el of [fields.autoPrivate, ...(fields.autoPrivate.labels ?? [])]) {
		el.title = autoPrivateTitle;
	}
	// split and window scopes only matter for private windows, which need private-window access
	privateWarning.hidden = fields.scope.value === "global" || (await browser.extension.isAllowedIncognitoAccess());
}

async function save(): Promise<void> {
	// max/min on inputs only drive validation, valueAsNumber happily returns 99999
	if (!form.reportValidity()) {
		return;
	}
	const type = fields.type.value;
	const scope = fields.scope.value;
	const config: Omit<Config, "enabled"> = {
		proxySettings: {
			type: includes(PROXY_TYPES, type) ? type : "direct",
			host: fields.host.value.trim(),
			port: Number.isNaN(fields.port.valueAsNumber) ? 0 : fields.port.valueAsNumber,
			username: fields.username.value,
			password: fields.password.value,
			proxyDNS: isSocks() && fields.dns.checked,
		},
		skipLocal: fields.skipLocal.checked,
		toggleScope: includes(TOGGLE_SCOPES, scope) ? scope : "global",
		autoEnablePrivate: fields.autoPrivate.checked,
	};
	await browser.storage.local.set(config);
}

async function restore(): Promise<void> {
	const config = await loadConfig();
	const proxy = config.proxySettings;
	fields.type.value = proxy.type;
	fields.host.value = proxy.host;
	fields.port.value = proxy.port ? String(proxy.port) : "";
	fields.username.value = proxy.username;
	fields.password.value = proxy.password;
	fields.dns.checked = proxy.proxyDNS;
	fields.skipLocal.checked = config.skipLocal;
	fields.scope.value = config.toggleScope;
	fields.autoPrivate.checked = config.autoEnablePrivate;
	await updateDependentFields();
}

async function showShortcut(): Promise<void> {
	const commands = await browser.commands.getAll();
	shortcut.textContent = commands.find((c) => c.name === "_execute_browser_action")?.shortcut || "not set";
}

// text inputs fire "change" on blur or Enter, so this covers every field
form.addEventListener("change", async () => {
	await updateDependentFields();
	await save();
});
form.addEventListener("submit", (e) => e.preventDefault());
element("changeshortcut", HTMLButtonElement).addEventListener("click", () => browser.commands.openShortcutSettings());
// shortcut may have been changed in the other tab
window.addEventListener("focus", showShortcut);

void restore();
void showShortcut();
