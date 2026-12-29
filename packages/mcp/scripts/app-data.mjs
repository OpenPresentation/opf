import { readFile } from "node:fs/promises";
import { packedExpression, UNPACK_MODULE } from "./app-packed.mjs";

// (The third rule, dropWebFontFormats, removes two unused font readers and is described at its function.)
//
// Two data modules of the viewer's dependencies are written for fast loading as JSON text, which the viewer's frame (a
// JSON-RPC string, where every `"` costs two bytes) pays for twice:
//
// - @openpresentation/gallery's dist/index.js: `const data = JSON.parse("...")`, the records of the default catalog.
// - @openpresentation/opf-render's dist/font-manifest.js: `export const BUNDLED_FONT_MANIFEST=freeze({...})`, the pinned font
//   packages, written as indented JSON.
//
// The viewer build writes each value packed (app-packed.mjs: the base64 of its JSON text compressed with raw DEFLATE, unpacked
// by app/unpack.js when the module loads; opf#1516 wrote them as compact expressions, opf#1633 packs them). Nothing else in
// either module changes but the import of the unpacker, and the packed text must unpack to the same value: the build stops
// when it does not, or when a module no longer has exactly one such value. Other consumers of both packages are unchanged.

const GALLERY_DATA = /^const data = JSON\.parse\(("(?:[^"\\\n]|\\.)*")\);$/gm;
const FONT_MANIFEST = /^export const BUNDLED_FONT_MANIFEST=freeze\((\{\n[\s\S]*?\n\})\);$/gm;

const only = (source, pattern, what) => {
	const found = [...source.matchAll(pattern)];
	if (found.length !== 1) throw new Error(`app-data: expected one ${what}, found ${found.length}; review the viewer's data rewrite.`);
	return found[0];
};

const UNPACK_IMPORT = `import { unpackJson } from "${UNPACK_MODULE}";\n`;

/** The gallery package's dist/index.js with its data packed; throws unless the value is the same. */
export function packGalleryModule(source) {
	const [line, literal] = only(source, GALLERY_DATA, '`const data = JSON.parse("...")` line in the gallery module');
	const expression = packedExpression(JSON.parse(JSON.parse(literal)), "the gallery data");
	return UNPACK_IMPORT + source.replace(line, () => `const data = ${expression};`);
}

/** The renderer's dist/font-manifest.js with its manifest packed; throws unless the value is the same. */
export function packFontManifestModule(source) {
	const [statement, json] = only(source, FONT_MANIFEST, "`export const BUNDLED_FONT_MANIFEST=freeze({...});` statement in the font manifest");
	const expression = packedExpression(JSON.parse(json), "the bundled font manifest");
	return UNPACK_IMPORT + source.replace(statement, () => `export const BUNDLED_FONT_MANIFEST=freeze(${expression});`);
}

const WEB_FONT_LINES = ["WOFFFont", "WOFF2Font"].flatMap((format) => [`import { ${format} } from "./formats/${format}.js";\n`, `registerFormat(${format});\n`]);

/**
 * fontkit's browser entry without its WOFF and WOFF2 readers, which bring a Brotli decoder of about 90 KB: every font file the viewer
 * can ask opf-mcp for is TrueType (test/app-data.test.mjs checks them all). Throws unless each line is there exactly once.
 */
export function dropWebFontFormats(source) {
	for (const line of WEB_FONT_LINES) {
		if (source.split(line).length !== 2) throw new Error(`app-data: expected one ${line.trim()} in fontkit's browser entry; review the viewer's fontkit rewrite.`);
		source = source.replace(line, () => "");
	}
	return source;
}

const INDIC_MACHINE = /^var indic_default = (\{\n[\s\S]*?\n\});$/gm;

/** fontkit's shaper for the Indic scripts with its state table packed (45 KB of numbers); throws unless the value is the same. */
export function packIndicShaper(source) {
	const [statement, literal] = only(source, INDIC_MACHINE, "`var indic_default = {...};` statement in fontkit's Indic shaper");
	const value = new Function(`"use strict"; return (${literal});`)();
	return UNPACK_IMPORT + source.replace(statement, () => `var indic_default = ${packedExpression(value, "the Indic state table")};`);
}

const RULES = [
	{ name: "gallery", filter: /[\\/]gallery[\\/]dist[\\/]index\.js$/, rewrite: packGalleryModule },
	{ name: "font manifest", filter: /[\\/]render[\\/]dist[\\/]font-manifest\.js$/, rewrite: packFontManifestModule },
	{ name: "fontkit", filter: /[\\/]fontkit[\\/]dist[\\/]browser[\\/]index\.js$/, rewrite: dropWebFontFormats },
	{ name: "Indic shaper", filter: /[\\/]fontkit[\\/]dist[\\/]browser[\\/]shapers[\\/]IndicShaper\.js$/, rewrite: packIndicShaper },
];

/** The esbuild plugin; `counts` records how often each rule rewrote a module (the build expects each exactly once). */
export function compactDataPlugin(counts) {
	return {
		name: "compact-data",
		setup(context) {
			for (const rule of RULES) {
				counts[rule.name] = 0;
				context.onLoad({ filter: rule.filter }, async (args) => {
					counts[rule.name] += 1;
					return { contents: rule.rewrite(await readFile(args.path, "utf8")), loader: "js" };
				});
			}
		},
	};
}
