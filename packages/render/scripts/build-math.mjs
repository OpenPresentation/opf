// opf#509: `dist/math-engine.js`, MathJax's typesetting and the outlines of STIX Two Math in one module that `loadMath` imports, with their
// licenses in `dist/math-engine.notices.txt`. Nothing is fetched when an equation is drawn.
import { readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync, gzipSync } from "node:zlib";
import { build } from "esbuild";
import { H, V } from "@mathjax/src/mjs/output/common/Direction.js";
import { mathDraws } from "@openpresentation/opf/composition";

const root = new URL("../", import.meta.url);
/** MathJax imports its own default font beside the one it is given. This gives it STIX Two for both. */
const oneFont = {
	name: "one-font",
	setup(bundler) {
		bundler.onLoad({ filter: /[\\/]output[\\/]svg[\\/]DefaultFont\.js$/ }, () => ({ contents: 'export { MathJaxStix2Font as DefaultFont } from "@mathjax/mathjax-stix2-font/mjs/svg.js";', resolveDir: fileURLToPath(root) }));
	},
};
/** The parts signs are built from (brackets, braces, long arrows) and the lettered alphabets, which core's list of signs does not name. */
const isPart = (code) => (code >= 0x2c0 && code < 0x370) || (code >= 0x2000 && code < 0x2020) || (code >= 0x2061 && code < 0x2065) || (code >= 0x20d0 && code < 0x2150) || (code >= 0x2300 && code < 0x2400) || (code >= 0x2500 && code < 0x2580) || (code >= 0xe000 && code < 0xf900) || code >= 0x1d400;
/** Bold script, bold Fraktur, and the bold and slanted sans serif: OPF has no command for them. */
const isUnused = (code) => (code >= 0x1d4d0 && code < 0x1d504) || (code >= 0x1d56c && code < 0x1d5a0) || (code >= 0x1d5d4 && code < 0x1d670) || (code >= 0x1d756 && code < 0x1d7ca) || (code >= 0x1d7ec && code < 0x1d7f6);
const keeps = (code) => !isUnused(code) && (isPart(code) || mathDraws(String.fromCodePoint(code)) || code === 0x221a || code === 0x237 || code === 0x3f4);
/** Path data with each point told from the one before, which packs a third smaller. src/math-font.js turns it back. */
function shorter(d) {
	if (/[^MLCQZ\d .-]/.test(d)) throw new Error(`The equation font has a path command that is not packed: ${d.slice(0, 80)}`);
	let x = 0, y = 0;
	return d.replace(/([MLCQZ])([^MLCQZ]*)/g, (_, command, list) => {
		const out = [], values = (list.match(/-?\d+/g) ?? []).map(Number);
		for (let i = 0; i < values.length; i += 2) { out.push(values[i] - x, values[i + 1] - y); x = values[i]; y = values[i + 1]; }
		return command + out.join(" ").replaceAll(" -", "-");
	});
}
/** The font's data without the signs no equation can hold: `{ code: [height, depth, width, { p: outline }] }`, at any depth. */
const trim = (value) => value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([key, entry]) => !(/^\d+$/.test(key) && Array.isArray(entry) && typeof entry[0] === "number") || keeps(Number(key))).map(([key, entry]) => [key, trim(entry)])) : value;
/** Takes the outlines out of the font's modules and packs them as one compressed text (src/math-font.js unpacks it). */
function packedFont() {
	const modules = {};
	let packed;
	const values = async (path) => {
		const text = (await readFile(path, "utf8")).replace(/^import .*$/gm, "");
		return import(`data:text/javascript;base64,${Buffer.from(`const V = ${JSON.stringify(V)}, H = ${JSON.stringify(H)}, seen = [], MathJaxStix2Font = { dynamicSetup: (...all) => seen.push(...all) };\nexport { seen as setup };\n${text}`).toString("base64")}`);
	};
	const plugin = {
		name: "packed-font",
		setup(bundler) {
			bundler.onLoad({ filter: /mathjax-stix2-font[\\/]mjs[\\/]svg[\\/].*\.js$/ }, async ({ path }) => {
				const { setup, ...named } = await values(path), dynamic = /[\\/]dynamic[\\/]/.test(path), name = `${dynamic ? "dynamic/" : ""}${basename(path, ".js")}`, font = JSON.stringify(fileURLToPath(new URL("src/math-font.js", root)));
				modules[name] = /^tex-calligraphic/.test(name) ? Object.fromEntries(Object.keys(named).map((key) => [key, {}])) : dynamic ? setup.map(trim) : trim({ ...named });
				// Core writes no Cyrillic letter in bold italic.
				if (name === "dynamic/cyrillic") modules[name][2]["bold-italic"] = {};
				return { contents: dynamic ? `import { MathJaxStix2Font } from "../../svg.js";\nimport { fontPart } from ${font};\nMathJaxStix2Font.dynamicSetup(...fontPart("${name}"));` : `import { fontPart } from ${font};\nconst part = fontPart("${name}");\n${Object.keys(named).map((key) => `export const ${key} = part.${key};`).join("\n")}` };
			});
		},
	};
	/** The built module with the font in it. */
	const fill = (code) => {
		if (packed) throw new Error("The equation font is packed once.");
		const text = JSON.stringify(Object.fromEntries(Object.entries(modules).sort(([a], [b]) => (a < b ? -1 : 1))), (key, value) => (key === "p" && typeof value === "string" ? shorter(value) : value));
		const parts = code.split('"MATH_FONT"');
		if (parts.length !== 2) throw new Error(`The equation font belongs in one place, not ${parts.length - 1}.`);
		packed = text;
		return parts.join(`"${deflateRawSync(text, { level: 9 }).toString("base64")}"`);
	};
	return { plugin, fill, text: () => packed };
}
const MAX_BYTES = 800 * 1024;

export async function buildMath() {
	const font = packedFont();
	const bundle = await build({
		entryPoints: [fileURLToPath(new URL("src/math-engine.js", root))],
		bundle: true, write: false, metafile: true, format: "esm", platform: "neutral", mainFields: ["module", "main"], target: "es2022", charset: "ascii", minify: true, legalComments: "none", logLevel: "error",
		external: ["pako"], plugins: [oneFont, font.plugin],
	});
	const contents = font.fill(bundle.outputFiles[0].text);
	if (contents.length > MAX_BYTES) throw new Error(`math-engine.js is ${contents.length} bytes, over ${MAX_BYTES}`);
	const packages = new Set(Object.entries(Object.values(bundle.metafile.outputs)[0].inputs).filter(([, { bytesInOutput }]) => bytesInOutput).map(([file]) => /.*node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(file)?.[1]).filter(Boolean));
	const strange = [...packages].filter((name) => !["@mathjax/src", "@mathjax/mathjax-stix2-font"].includes(name));
	if (strange.length) throw new Error(`math-engine.js holds packages whose licenses the notices do not name: ${strange.join(", ")}`);
	const [apache, ofl] = await Promise.all([readFile(new URL("node_modules/@mathjax/src/LICENSE", root), "utf8"), readFile(new URL("licenses/STIX-Two-OFL.txt", root), "utf8")]);
	await writeFile(new URL("dist/math-engine.js", root), contents);
	// The outlines alone, which the MCP server's viewer asks for when a deck holds an equation (packages/mcp/app/math.ts):
	// a gzip file, whose tenth byte would name the system it was made on.
	await writeFile(new URL("dist/math-outlines.bin", root), gzipSync(font.text(), { level: 9 }).fill(255, 9, 10));
	await writeFile(new URL("dist/math-engine.notices.txt", root), `math-engine.js holds MathJax 4 and its STIX Two font data (Apache License 2.0) and the glyph outlines of STIX Two Math and STIX Two Text (SIL Open Font License 1.1).\n\n${apache.trim()}\n\n---\n\n${ofl.trim()}\n`);
	// For a page that has the one-file build alone: a second classic script, which gives the engine to whichever copy of core is there.
	const script = await build({
		stdin: { contents: 'import { engine } from "./dist/math-engine.js";\nglobalThis[Symbol.for("openpresentation.math-engine")] = engine;', resolveDir: fileURLToPath(root) },
		bundle: true, write: false, format: "iife", platform: "browser", target: "es2022", charset: "ascii", minify: true, legalComments: "none", logLevel: "error",
	});
	const pako = await readFile(new URL("node_modules/pako/LICENSE", root), "utf8");
	await writeFile(new URL("dist/opf-render-math.min.js", root), `${script.outputFiles[0].text.trimEnd()}\n/*! This file includes MathJax 4 (Apache License 2.0), the glyph outlines of STIX Two (SIL Open Font License 1.1; both in full in math-engine.notices.txt) and pako.\n\n${pako.trim()}\n*/\n`);
	return { bytes: contents.length };
}
