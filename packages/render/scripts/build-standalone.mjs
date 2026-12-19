// The one-file browser build: `dist/opf-render.min.js`, a classic script that defines the global `OPFRender` with everything the `/svg`
// entry exports (`toSvg`, `resolvePresentation`, ...). It is for a page that can load one script from a public file host and nothing else,
// such as a widget in a chat or a page under a strict Content Security Policy: no module graph to fetch, and no code generated at run
// time (the `worker` condition picks core's precompiled validators, so `toSvg` validates without `unsafe-eval`).
// `build.mjs` runs this after it has copied the sources to `dist/`; core must be built first, as for every test of this package.
import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

/** The served name of the file inside the package, and the global it defines. */
export const STANDALONE_FILE = "dist/opf-render.min.js";
export const STANDALONE_GLOBAL = "OPFRender";

/** Bundle `dist/svg.js` into the one file. Returns its bytes and esbuild's metafile. */
export async function buildStandalone({ write = true } = {}) {
	const root = new URL("../", import.meta.url);
	const pkg = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
	const bundle = await build({
		entryPoints: [fileURLToPath(new URL("dist/svg.js", root))],
		bundle: true,
		write: false,
		metafile: true,
		format: "iife",
		globalName: STANDALONE_GLOBAL,
		platform: "browser",
		// `worker` picks core's precompiled validators (no code generated at run time); `module` is esbuild's default for the browser.
		conditions: ["worker", "module"],
		target: "es2022",
		charset: "utf8",
		minify: true,
		// The licenses of the bundled dependencies stay in the file, at its end.
		legalComments: "eof",
		banner: { js: `/*! ${pkg.name} ${pkg.version} | MIT | ${STANDALONE_GLOBAL}.toSvg(deck, slide, options) | https://github.com/OpenPresentation/opf */` },
		logLevel: "warning",
		logOverride: { "ignored-bare-import": "silent" },
	});
	const text = bundle.outputFiles[0].text;
	if (write) await writeFile(new URL(STANDALONE_FILE, root), text);
	return { text, bytes: Buffer.byteLength(text), metafile: bundle.metafile };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const { bytes } = await buildStandalone();
	console.log(`${STANDALONE_FILE}: ${bytes} bytes`);
}
