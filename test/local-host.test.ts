/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { isLocalHost } from "../src/local-host.ts";

const host = (url: string) => new URL(url).hostname;

test("local hosts", () => {
	for (const url of [
		"http://localhost/",
		"http://intranet/",
		"http://printer.local/",
		"http://127.0.0.1/",
		"http://10.1.2.3/",
		"http://172.16.0.1/",
		"http://172.31.255.255/",
		"http://192.168.1.1/",
		"http://169.254.1.1/",
		"http://[::1]/",
		"http://[fe80::1]/",
		"http://[fd12:3456::1]/",
		"http://[::ffff:192.168.1.1]/",
		"http://[::ffff:127.0.0.1]/",
	]) {
		assert.ok(isLocalHost(host(url)), url);
	}
});

test("public hosts", () => {
	for (const url of [
		"https://example.com/",
		"http://8.8.8.8/",
		"http://172.32.0.1/",
		"http://192.169.0.1/",
		"http://[2001:db8::1]/",
		"http://[fe8::1]/",
		"http://[::ffff:8.8.8.8]/",
	]) {
		assert.ok(!isLocalHost(host(url)), url);
	}
});
