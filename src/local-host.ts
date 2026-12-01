/**
 * Whether a host is on the local network or the machine itself.
 * Expects `URL.hostname`: IPv4 normalized, IPv6 lowercased, compressed and in brackets.
 */
export function isLocalHost(hostname: string): boolean {
	if (hostname.startsWith("[")) {
		return isLocalIPv6(hostname.slice(1, -1));
	}
	// dotless intranet names (incl. localhost) and mDNS
	if (!hostname.includes(".") || hostname.endsWith(".local")) {
		return true;
	}
	return isLocalIPv4(hostname);
}

function isLocalIPv4(host: string): boolean {
	const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
	if (!match) {
		return false;
	}
	const [a, b, c, d] = match.slice(1).map(Number) as [
		number,
		number,
		number,
		number,
	];
	if (a > 255 || b > 255 || c > 255 || d > 255) {
		return false;
	}
	return (
		a === 10 ||
		a === 127 ||
		(a === 172 && b >= 16 && b <= 31) ||
		(a === 192 && b === 168) ||
		(a === 169 && b === 254) // link-local
	);
}

// ponytail: IPv4-mapped (::ffff:a.b.c.d) not covered, add if anyone browses LAN that way
function isLocalIPv6(host: string): boolean {
	return (
		host === "::1" ||
		/^fe[89ab][0-9a-f]:/.test(host) || // link-local fe80::/10
		/^f[cd][0-9a-f]{2}:/.test(host) // unique local fc00::/7
	);
}
