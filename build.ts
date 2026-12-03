/// <reference types="node" />
// Type-stripping only, no bundling or minifying, so dist/ reads like src/ for reviewers.
import { cp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";

const SRC = "src";
const DIST = "dist";

await rm(DIST, { recursive: true, force: true });
await cp(SRC, DIST, { recursive: true, filter: (path) => !path.endsWith(".ts") });

for (const file of await readdir(SRC)) {
	if (!file.endsWith(".ts")) {
		continue;
	}
	const code = stripTypeScriptTypes(await readFile(`${SRC}/${file}`, "utf8"));
	// regex rewrite of relative import specifiers, enough for our own static imports
	const js = code.replace(/(from\s+"\.{1,2}\/[^"]+)\.ts"/g, '$1.js"');
	await writeFile(`${DIST}/${file.slice(0, -3)}.js`, js);
}
