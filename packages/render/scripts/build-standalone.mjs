// The one-file browser build: `dist/opf-render.min.js`, a classic script that defines the global `OPFRender` with everything the `/svg`
// entry exports (`toSvg`, `resolvePresentation`, ...). It is for a page that can load one script from a public file host and nothing else,
// such as a widget in a chat or a page under a strict Content Security Policy: no module graph to fetch, and no code generated at run
// time (the `worker` condition picks core's precompiled validators, so `toSvg` validates without `unsafe-eval`).
// `build.mjs` runs this after it has copied the sources to `dist/`; core must be built first, as for every test of this package.
import { build } from "esbuild";
import { readdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The served name of the file inside the package, and the global it defines. */
export const STANDALONE_FILE = "dist/opf-render.min.js";
export const STANDALONE_GLOBAL = "OPFRender";

// The `worker` condition that picks the precompiled validators also picks core's lazy diagram and shape engines, which draw nothing until
// a host awaits `ensureDiagrams` or `ensureShapes`. This file is loaded whole and `toSvg` is synchronous, so it takes the eager ones, as Node does.
const EAGER_ENGINES = { "#diagram-engine": "diagram-engine-eager.js", "#shape-engine": "shape-engine-eager.js" };
const eagerEngines = {
	name: "eager-engines",
	setup(bundler) {
		bundler.onResolve({ filter: /^#(diagram|shape)-engine$/ }, ({ path, resolveDir }) => ({ path: join(resolveDir, EAGER_ENGINES[path]) }));
	},
};

/** Code in ASCII only. esbuild escapes strings and leaves regular expression literals as written; `\uXXXX` means the same character in one. */
function asciiCode(code) {
	if (/\\[^\x00-\x7f]/.test(code)) throw new Error(`${STANDALONE_FILE}: a backslash before a non-ASCII character cannot be escaped`);
	return code.replace(/[^\x00-\x7f]/g, (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

/** The npm packages whose code is in the bundle, by name, with their directories: the ones esbuild read, and the ones core's own build inlined. */
export async function bundledPackages(metafile, cwd) {
	const found = new Map();
	const [output] = Object.values(metafile.outputs);
	for (const [input, { bytesInOutput }] of Object.entries(output.inputs)) {
		if (!bytesInOutput) continue;
		const file = await realpath(resolve(cwd, input));
		const paths = [file];
		// Core's build (tsup) inlines a few packages and leaves each module's path in a comment or a key, relative to packages/javascript.
		if (/[\\/]packages[\\/]javascript[\\/]dist[\\/]/.test(file)) {
			for (const [path] of (await readFile(file, "utf8")).matchAll(/(?:\.\.\/)+node_modules\/\.pnpm\/[^"'\s]+/g)) paths.push(resolve(dirname(file), "..", path));
		}
		for (const path of paths) {
			const match = /^(.*[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+))[\\/]/.exec(path);
			if (match) found.set(match[2].replaceAll("\\", "/"), match[1]);
		}
	}
	return new Map([...found].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** The license text of every bundled package, as one comment for the end of the file. A package without a license file stops the build. */
export async function licenseNotices(packages) {
	const notices = [];
	for (const [name, directory] of packages) {
		const file = (await readdir(directory)).find((entry) => /^licen[sc]e(\.|$)/i.test(entry));
		if (!file) throw new Error(`${STANDALONE_FILE}: ${name} is bundled and has no license file in ${directory}`);
		const { version } = JSON.parse(await readFile(join(directory, "package.json"), "utf8"));
		notices.push(`${name} ${version}\n\n${(await readFile(join(directory, file), "utf8")).replace(/\r\n/g, "\n").trim()}`);
	}
	return `/*! This file includes the packages below.\n\n${notices.join("\n\n---\n\n").replaceAll("*/", "* /")}\n*/\n`;
}

/** Bundle `dist/svg.js` into the one file. Returns its bytes, the names of the npm packages in it and esbuild's metafile. */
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
		// ASCII only: a classic script is decoded in the page's encoding when its server names none, and raw UTF-8 would then break the file.
		charset: "ascii",
		minify: true,
		legalComments: "eof",
		plugins: [eagerEngines],
		banner: { js: `/*! ${pkg.name} ${pkg.version} | MIT | ${STANDALONE_GLOBAL}.toSvg(deck, slide, options) | https://github.com/OpenPresentation/opf */` },
		// A top-level `var` is a global only in a classic script; this makes `import ".../opf-render.min.js"` define it too.
		footer: { js: `globalThis.${STANDALONE_GLOBAL}=${STANDALONE_GLOBAL};` },
		logLevel: "warning",
		logOverride: { "ignored-bare-import": "silent" },
	});
	const packages = await bundledPackages(bundle.metafile, process.cwd());
	const text = asciiCode(`${bundle.outputFiles[0].text.trimEnd()}\n${await licenseNotices(packages)}`);
	if (write) await writeFile(new URL(STANDALONE_FILE, root), text);
	return { text, bytes: Buffer.byteLength(text), packages: [...packages.keys()], metafile: bundle.metafile };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const { bytes } = await buildStandalone();
	console.log(`${STANDALONE_FILE}: ${bytes} bytes`);
}
