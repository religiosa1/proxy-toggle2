/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { type ScopeConfig, shouldProxy, type ToggleState, type WindowId, windowId } from "../src/scope.ts";

const regular = windowId(1);
const regular2 = windowId(2);
const priv = windowId(3);
const priv2 = windowId(4);

function state(scoped: [WindowId | "private", boolean][] = []): ToggleState {
	return { scoped: new Map(scoped), privateWindows: new Set([priv, priv2]) };
}

test("global scope: one toggle for every window, autoEnablePrivate ignored", () => {
	const off: ScopeConfig = { toggleScope: "global", enabled: false, autoEnablePrivate: true };
	assert.equal(shouldProxy(off, state(), priv, true), false);
	assert.equal(shouldProxy(off, state(), undefined, true), false);
	const on: ScopeConfig = { ...off, enabled: true };
	assert.equal(shouldProxy(on, state(), regular, false), true);
	assert.equal(shouldProxy(on, state(), priv, true), true);
});

test("split scope: regular windows follow the global toggle, private ones the private toggle", () => {
	const config: ScopeConfig = { toggleScope: "split", enabled: false, autoEnablePrivate: true };
	assert.equal(shouldProxy(config, state(), regular, false), false);
	assert.equal(shouldProxy(config, state(), priv, true), true);
	assert.equal(shouldProxy(config, state(), undefined, true), true);
	assert.equal(shouldProxy(config, state([["private", false]]), priv2, true), false);
	assert.equal(shouldProxy({ ...config, autoEnablePrivate: false }, state(), priv, true), false);
});

test("window scope: each window separately", () => {
	const config: ScopeConfig = { toggleScope: "window", enabled: true, autoEnablePrivate: true };
	const toggled = state([
		[regular, true],
		[priv, false],
	]);
	assert.equal(shouldProxy(config, state(), regular, false), false, "regular windows default to off");
	assert.equal(shouldProxy(config, toggled, regular, false), true);
	assert.equal(shouldProxy(config, toggled, regular2, false), false);
	assert.equal(shouldProxy(config, state(), priv, true), true, "private windows default to autoEnablePrivate");
	assert.equal(shouldProxy(config, toggled, priv, true), false);
	assert.equal(shouldProxy(config, toggled, priv2, true), true);
});

test("window scope: tab-less requests proxied if any window of the same kind is", () => {
	const config: ScopeConfig = { toggleScope: "window", enabled: true, autoEnablePrivate: false };
	assert.equal(shouldProxy(config, state(), undefined, false), false, "global flag is ignored");
	assert.equal(shouldProxy(config, state([[regular, true]]), undefined, false), true);
	assert.equal(shouldProxy(config, state([[priv, true]]), undefined, false), false);
	assert.equal(shouldProxy(config, state([[priv, true]]), undefined, true), true);
	assert.equal(shouldProxy(config, state(), undefined, true), false);
	const noPrivateWindows: ToggleState = { scoped: new Map(), privateWindows: new Set() };
	assert.equal(shouldProxy({ ...config, autoEnablePrivate: true }, noPrivateWindows, undefined, true), false);
});
