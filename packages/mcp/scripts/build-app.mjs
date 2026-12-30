#!/usr/bin/env node
// Build the deck view (the MCP App behind show_deck, ui://opf/deck) into one HTML file: app-dist/deck-app.html. tsup then inlines
// it into dist as the text of the resource. Everything is in the file, because the host's sandbox loads nothing else: the
// script (app/main.ts with the OPF editor, renderer and validators), the editor's styles and the view's, and Roboto Regular.
//
// The sandbox's CSP has no 'unsafe-eval' and no 'wasm-unsafe-eval': the bundle takes core's precompiled validators (the `worker`
// condition of @openpresentation/opf's #schema-engine import) and loads no WASM (no subsetWasm or shapeWasm is given to the fonts).
// app-dist/deck-fonts.json lists the font files the view may ask read_font_file for; the tests check that opf-mcp serves each.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { unpackBytes } from "../app/unpack.js";
import { assertAppResourceFrame } from "./app-resource-frame.mjs";
import { minifyAppCss } from "./app-css.mjs";
import { compactDataPlugin } from "./app-data.mjs";
import { packedDataPlugin, packedJson, packedText } from "./app-packed.mjs";
import { assertSameProgram, cheaperQuotes } from "./app-quotes.mjs";

const require = createRequire(import.meta.url);
const here = new URL("../", import.meta.url);
const out = new URL("app-dist/", here);
const manifest = JSON.parse(await readFile(new URL("package.json", here), "utf8"));

/** The file name read_font_file serves an eager Office face under (src/stdio.ts names them the same way). */
export const embeddedFontFile = (face) => `embedded/${face.family.replace(/[^A-Za-z0-9]+/g, "-")}-${face.weight}-${face.italic ? "italic" : "normal"}.ttf`;

// The fonts: Roboto Regular (the renderer's fallback face) in the page; the other eager faces of the Office pack by file and
// pinned SHA-256, so the view asks for one only when a deck draws it. The vendored faces (Intos, the open families) and the script
// faces are the renderer's own manifests, which the bundle already carries.
const renderFonts = await import("@openpresentation/opf-render/fonts-node");
const office = await renderFonts.loadFonts({ pack: "office" });
const isStartup = (face) => face.family === "Roboto" && face.weight === 400 && !face.italic;
const licenses = [];
const licenseIndex = (text) => {
	const at = licenses.indexOf(text);
	return at >= 0 ? at : licenses.push(text) - 1;
};
const fonts = { startup: [], extra: [], licenses };
for (const face of office.registry.embeddedFonts) {
	const file = Buffer.from(face.dataUrl.slice(face.dataUrl.indexOf(",") + 1), "base64");
	if (isStartup(face)) {
		// In the page as raw DEFLATE, about 40% smaller; the view inflates it with this same function (app/fonts.ts).
		const data = packedText(file);
		if (!file.equals(unpackBytes(data))) throw new Error("build-app: the startup font does not unpack to the file it was packed from.");
		fonts.startup.push({ family: face.family, weight: face.weight, italic: Boolean(face.italic), license: face.license, data });
	} else fonts.extra.push({ family: face.family, weight: face.weight, italic: Boolean(face.italic), license: licenseIndex(face.license), sha256: createHash("sha256").update(file).digest("hex"), file: embeddedFontFile(face) });
}
if (fonts.startup.length !== 1) throw new Error("The Office font pack has no Roboto Regular face to start the deck view with.");

// zod's locale messages: `z.locales` re-exports about fifty of them (some 230 KiB), which a bundler cannot drop because the whole
// namespace is exported. Nothing in the view picks a locale (zod's default, English, imports en.js itself), so the view carries only
// English. Without this the viewer would not fit the resource frame below. The rule fails loudly: the build stops when zod's locale
// index was not met (zod moved it, and the rule no longer applies) or when any other locale module is in the bundle anyway.
let zodLocaleIndexes = 0;
const zodEnglishOnly = {
	name: "zod-english-only",
	setup(context) {
		context.onLoad({ filter: /[\\/]zod[\\/]v4[\\/]locales[\\/]index\.js$/ }, (args) => {
			zodLocaleIndexes += 1;
			return { contents: 'export { default as en } from "./en.js";\n', loader: "js", resolveDir: dirname(args.path) };
		});
	},
};

// The font subsetter works only with HarfBuzz's WASM, which the view never loads (the sandbox forbids it, see above), so its code
// is left out: in its place are two functions that throw. The build stops when the module was not met, and
// test/app-font-subset.test.mjs fails if the view's own code ever passes subsetWasm.
let fontSubsetters = 0;
const noFontSubsetter = {
	name: "no-font-subsetter",
	setup(context) {
		context.onLoad({ filter: /[\\/]render[\\/]dist[\\/]font-subset\.js$/ }, () => {
			fontSubsetters += 1;
			return { contents: 'const refuse = () => { throw new Error("The deck view has no font subsetter."); };\nexport { refuse as createSubsetter, refuse as fontSubsets };\n', loader: "js" };
		});
	},
};

// The view draws a 3D model as its sign, since it asks for no models (the workspace's `models` option), so the code that draws a model's still
// picture is left out. The build stops when the module was not met.
let modelDrawers = 0;
const noModelDrawer = {
	name: "no-model-drawer",
	setup(context) {
		context.onLoad({ filter: /[\\/]render[\\/]dist[\\/]export-browser-models\.js$/ }, () => {
			modelDrawers += 1;
			return { contents: 'export const prepareModels = () => { throw new Error("The deck view draws no 3D models."); };\n', loader: "js" };
		});
	},
};

// opf#509: the outlines of the equation font stay with the server until a deck holds an equation (app/math.ts). The engine reads them from
// a global, and the renderer waits for them before it starts the engine. The build stops when either text was not met once.
let mathModules = 0;
const mathFromServer = {
	name: "math-from-server",
	setup(context) {
		const rewrite = async (path, pattern, text) => {
			const parts = (await readFile(path, "utf8")).split(pattern);
			if (parts.length !== 2) throw new Error(`build-app: ${path} has ${parts.length - 1} places for the equation font, not one; review the rule.`);
			mathModules += 1;
			return { contents: parts.join(text), loader: "js", resolveDir: dirname(path) };
		};
		context.onLoad({ filter: /[\\/]render[\\/]dist[\\/]math-engine\.js$/ }, ({ path }) => rewrite(path, /"[A-Za-z0-9+/=]{100000,}"/, 'globalThis[Symbol.for("openpresentation.math-outlines")]'));
		context.onLoad({ filter: /[\\/]render[\\/]dist[\\/]math\.js$/ }, ({ path }) => rewrite(path, 'import("./math-engine.js")', 'globalThis[Symbol.for("openpresentation.math-outlines.load")]().then(() => import("./math-engine.js"))'));
	},
};

// The gallery's records and the renderer's font manifest packed instead of JSON text (app-data.mjs, app-packed.mjs): the same
// values, fewer frame bytes.
const dataModules = {};
// Core's generated tables as packed JSON (app-packed.mjs): the same values, unpacked when the module loads.
const packedSections = {};

const profile = process.env.OPF_MCP_APP_PROFILE;
const bundle = await build({
	plugins: [zodEnglishOnly, noFontSubsetter, noModelDrawer, mathFromServer, compactDataPlugin(dataModules), packedDataPlugin(packedSections)],
	metafile: true,
	// A path, not URL.pathname, which on Windows is "/C:/..." and does not resolve.
	entryPoints: [fileURLToPath(new URL("app/main.ts", here))],
	bundle: true,
	write: false,
	format: "esm",
	platform: "browser",
	// `worker` picks core's precompiled validators (no code generated at run time); `module` is esbuild's default for the browser.
	conditions: ["worker", "module"],
	target: "es2022",
	// The HTML declares UTF-8; preserve identical JS values without inflating non-ASCII literals into escapes.
	charset: "utf8",
	minify: true,
	legalComments: "eof",
	define: { MCP_VERSION: JSON.stringify(manifest.version), OPF_DECK_FONTS: JSON.stringify({ startup: fonts.startup, asked: packedJson({ extra: fonts.extra, licenses }, "the list of font files") }) },
	logLevel: "warning",
	// tsup's chunks of core are imported bare for their order only; they are pure, so dropping the bare import changes nothing.
	logOverride: { "ignored-bare-import": "silent" },
});
for (const [name, count] of Object.entries(packedSections)) if (count !== 1) throw new Error(`build-app: core's ${name} tables were packed ${count} times, not once; review app-packed.mjs.`);
for (const [name, count] of Object.entries(dataModules)) if (count !== 1) throw new Error(`build-app: the ${name} module was rewritten ${count} times, not once; review app-data.mjs.`);
if (fontSubsetters !== 1) throw new Error(`build-app: the renderer's font subsetter (font-subset.js) was replaced ${fontSubsetters} times, not once; review the rule.`);
if (modelDrawers !== 1) throw new Error(`build-app: the drawer of 3D models (export-browser-models.js) was replaced ${modelDrawers} times, not once; review the rule.`);
if (mathModules !== 2) throw new Error(`build-app: ${mathModules} of the renderer's two equation modules were in the bundle; review the rule.`);
if (zodLocaleIndexes === 0) throw new Error("build-app: zod's locale index (zod/v4/locales/index.js) was not in the bundle, so the English-only rule no longer applies. Review the rule.");
const otherLocales = Object.keys(bundle.metafile.inputs).filter((input) => /[\\/]zod[\\/]v4[\\/]locales[\\/](?!en\.js$|index\.js$)[^\\/]+$/.test(input));
if (otherLocales.length) throw new Error(`build-app: zod locale modules other than English are in the bundle: ${otherLocales.join(", ")}.`);
if (profile) await writeFile(profile, `${JSON.stringify(bundle.metafile, null, 2)}\n`);
const minified = bundle.outputFiles[0].text;
// The frame is JSON, where a double quote costs two bytes: write the literals that are shorter so in single quotes (app-quotes.mjs),
// and stop the build unless esbuild prints the same program from both.
const requoted = cheaperQuotes(minified);
await assertSameProgram(minified, requoted.code);
const script = requoted.code;
// The sandbox refuses code generated from strings: a bundle that calls the Function constructor or eval would break there.
for (const pattern of [/\bnew Function\(/, /\beval\(/]) {
	const found = pattern.exec(script);
	if (found) console.warn(`build-app: the bundle contains ${found[0]} (at ${found.index}); the deck view's CSP forbids it, so that code path must never run.`);
}

const styles = await minifyAppCss([await readFile(require.resolve("@openpresentation/opf-editor/styles.css"), "utf8"), await readFile(new URL("app/view.css", here), "utf8")].join("\n"));
const template = await readFile(new URL("app/index.html", here), "utf8");
// Inline text must not close its element early.
const html = template.replace("/*OPF_CSS*/", () => styles.replaceAll("</style", "<\\/style")).replace("/*OPF_JS*/", () => script.replaceAll("</script", "<\\/script"));

// Guard the actual escaped protocol response, not just HTML bytes, before publishing the app resource.
const frame = assertAppResourceFrame(html);
await mkdir(out, { recursive: true });
await writeFile(new URL("deck-app.html", out), html);
await writeFile(new URL("deck-fonts.json", out), `${JSON.stringify({ extra: fonts.extra.map(({ license: _license, ...face }) => face) }, null, 2)}\n`);
const kib = (bytes) => `${Math.round(bytes / 1024)} KiB`;
console.log(`build-app: app-dist/deck-app.html ${kib(Buffer.byteLength(html))} (script ${kib(Buffer.byteLength(script))}, ${requoted.rewritten} literals requoted for ${requoted.saved} frame bytes, styles ${kib(Buffer.byteLength(styles))}, ${fonts.extra.length} faces on request)`);

console.log(`build-app: JSON-RPC resource ${frame.bytes} bytes / ${frame.limit} default stdio bytes (${frame.headroom} bytes headroom)`);
