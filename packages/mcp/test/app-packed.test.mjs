// The viewer's packed tables (scripts/app-packed.mjs, opf#1633): core's generated tables, the gallery's records and the
// renderer's font manifest are written in the viewer as packed JSON (raw DEFLATE, base64) and unpacked by app/unpack.js when
// their modules load. Each public value the viewer reads is the same as the shipped package's: deeply and strictly equal, frozen
// the same way, and sharing what it shared (schemas.presentation is presentation); only the packed statements change.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { deflateRawSync } from "node:zlib";
import { loadFonts } from "@openpresentation/opf-render/fonts-node";
import { build } from "esbuild";
import { unpackBytes, unpackJson } from "../app/unpack.js";
import { compactDataPlugin } from "../scripts/app-data.mjs";
import { assertJsonTree, PACKED_SECTIONS, PACKED_TEXT_SECTIONS, PACKED_VALIDATORS, packCoreModule, packCoreTexts, packedDataPlugin, packedExpression, packValidatorTexts } from "../scripts/app-packed.mjs";

const here = fileURLToPath(new URL("..", import.meta.url));
const scratch = await mkdtemp(path.join(tmpdir(), "opf-app-packed-"));
after(() => rm(scratch, { recursive: true, force: true }));

// What the viewer imports, through the public entries, in one module.
const ENTRY = `
export * as schemas from "@openpresentation/opf/schemas";
export * as fontPolicy from "@openpresentation/opf/font-policy";
export * as symbols from "@openpresentation/opf/symbol-font-encodings";
export * as geometry from "@openpresentation/opf/shape-geometry";
export * as composition from "@openpresentation/opf/composition";
export * as gallery from "@openpresentation/gallery";
export { validate, validationRules } from "@openpresentation/opf";
export { BUNDLED_FONT_MANIFEST } from "@openpresentation/opf-render/fonts-node";
`;

/** The entry bundled as the viewer bundles it (same conditions and data plugins), imported; with `packed` false, without them. */
async function bundled(packed) {
	const counts = {};
	const data = {};
	const result = await build({
		stdin: { contents: ENTRY, resolveDir: here, loader: "js" },
		bundle: true,
		write: false,
		format: "esm",
		platform: "browser",
		conditions: ["worker", "module"],
		target: "es2022",
		charset: "utf8",
		logLevel: "error",
		external: ["node:*"],
		plugins: packed ? [compactDataPlugin(data), packedDataPlugin(counts)] : [],
	});
	const file = path.join(scratch, `entry-${packed ? "packed" : "plain"}.mjs`);
	await writeFile(file, result.outputFiles[0].text);
	return { module: await import(pathToFileURL(file).href), counts, data, text: result.outputFiles[0].text };
}

const plain = await bundled(false);
const packed = await bundled(true);

/** The frozen state of every object in `value`, as a parallel tree. */
const frozenTree = (value) => (value === null || typeof value !== "object" ? null : { frozen: Object.isFrozen(value), children: Object.entries(value).map(([key, child]) => [key, frozenTree(child)]) });

const dataExports = (namespace) => Object.entries(namespace).filter(([, value]) => typeof value !== "function");

test("every table is packed once and the bundle carries no copy of it", () => {
	assert.deepEqual(packed.counts, Object.fromEntries([...PACKED_SECTIONS, ...PACKED_TEXT_SECTIONS, PACKED_VALIDATORS].map((name) => [name, 1])));
	assert.deepEqual(packed.data, { gallery: 1, "font manifest": 1, fontkit: 1, "Indic shaper": 1, "Myanmar shaper": 1, "universal shaper": 1 });
	assert.ok(packed.text.length < plain.text.length - 500_000, "the packed bundle is smaller");
	// A string of each table appears in the plain bundle and not in the packed one.
	for (const sample of ["The v1 in the $id is", "proprietary (Unity Progress/Monotype", "Reversible, version-specific code-to-Unicode", "Abgeschlossen"]) {
		assert.ok(plain.text.includes(sample), sample);
		assert.ok(!packed.text.includes(sample), sample);
	}
});

test("each exported value is the same as the shipped package's, frozen the same way", async () => {
	const shipped = {
		schemas: await import("@openpresentation/opf/schemas"),
		fontPolicy: await import("@openpresentation/opf/font-policy"),
		symbols: await import("@openpresentation/opf/symbol-font-encodings"),
		geometry: await import("@openpresentation/opf/shape-geometry"),
		composition: await import("@openpresentation/opf/composition"),
		gallery: await import("@openpresentation/gallery"),
	};
	let compared = 0;
	for (const [name, namespace] of Object.entries(shipped)) {
		assert.deepEqual(Object.keys(packed.module[name]).sort(), Object.keys(plain.module[name]).sort(), name);
		for (const [key, value] of dataExports(packed.module[name])) {
			assert.ok(isDeepStrictEqual(value, plain.module[name][key]), `${name}.${key} equals the plain bundle's`);
			assert.ok(isDeepStrictEqual(value, namespace[key]), `${name}.${key} equals the shipped package's`);
			assert.deepEqual(frozenTree(value), frozenTree(plain.module[name][key]), `${name}.${key} is frozen as before`);
			compared++;
		}
	}
	assert.ok(compared > 40, `${compared} data exports compared`);
	assert.ok(isDeepStrictEqual(packed.module.BUNDLED_FONT_MANIFEST, plain.module.BUNDLED_FONT_MANIFEST));
	assert.deepEqual(frozenTree(packed.module.BUNDLED_FONT_MANIFEST), frozenTree(plain.module.BUNDLED_FONT_MANIFEST));
	assert.ok(packed.module.validationRules.length > 150);
	assert.deepEqual(packed.module.validationRules, plain.module.validationRules);
	assert.deepEqual(frozenTree(packed.module.validationRules), frozenTree(plain.module.validationRules));
});

test("the schemas still share their objects as the module wrote them", () => {
	const { schemas, schemaEntries } = packed.module.schemas;
	for (const entry of schemaEntries) {
		assert.equal(schemas[entry.name], entry.schema, entry.name);
		if (entry.name in packed.module.schemas) assert.equal(packed.module.schemas[entry.name], entry.schema, entry.name);
	}
});

test("the tables behind the engines' functions are the same: every preset's geometry and every symbol mapping", () => {
	const [after, before] = [packed.module.geometry, plain.module.geometry];
	assert.deepEqual(after.PRESET_SHAPES, before.PRESET_SHAPES);
	for (const name of before.PRESET_SHAPES) {
		assert.ok(isDeepStrictEqual(after.presetGeometry(name, 160, 90), before.presetGeometry(name, 160, 90)), name);
		assert.ok(isDeepStrictEqual(after.presetAdjustments(name, 160, 90), before.presetAdjustments(name, 160, 90)), name);
	}
	for (const family of plain.module.symbols.SYMBOL_FONT_FAMILIES) {
		for (let code = 0x20; code <= 0xff; code++) assert.equal(packed.module.symbols.symbolUnicodeFor(family, code), plain.module.symbols.symbolUnicodeFor(family, code), `${family} ${code}`);
	}
});

test("only the long texts of a text section move, and never a property name", () => {
	const long = "a text of more than forty characters, as a rationale is";
	const source = `// src/other.ts\nvar a = ${JSON.stringify(long)};\n\n// src/validation-rule-info.ts\nvar b = [rule("short", ${JSON.stringify(long)}, { ${JSON.stringify(long)}: 1 })];\n\n// src/last.ts\nvar c = ${JSON.stringify(long)};\n`;
	const { code, packed: names } = packCoreTexts(source);
	assert.deepEqual(names, ["validation-rule-info"]);
	assert.ok(code.includes(`var b = [rule("short", packedTexts0[0], { ${JSON.stringify(long)}: 1 })];`), code);
	assert.equal(code.split(long).length, 4, "the other sections and the property name keep it");
	assert.equal(packCoreTexts("// src/other.ts\nvar a = 1;\n").packed.length, 0);
	assert.throws(() => packCoreTexts("// src/validation-rule-info.ts\nvar a = 1;\n"), /no text to pack/);
});

test("the precompiled validators report the same errors, and only their long texts move", async () => {
	const long = "must be equal to one of the allowed values";
	const { code, packed: names } = packValidatorTexts(`var v={"${long}":1};function f(){return"${long}"}var m="${PACKED_VALIDATORS}",g=["${long}"];`);
	assert.deepEqual(names, [PACKED_VALIDATORS]);
	assert.ok(code.endsWith(`var v={"${long}":1};function f(){return packedMessages[0]}var m="${PACKED_VALIDATORS}",g=[packedMessages[0]];`), code);
	assert.deepEqual(packValidatorTexts(`var a="${long}";`).packed, []);
	assert.throws(() => packValidatorTexts(`var m="${PACKED_VALIDATORS}";`), /no text to pack/);
	const wrong = { slides: [{ title: 1, blocks: [{ type: "chart", chart: { type: "none" } }, { type: "list", list: 3 }], design: { background: 4 } }], unknown: true };
	const report = packed.module.validate(wrong);
	assert.equal(report.ok ?? report.valid, false);
	assert.deepEqual(report, plain.module.validate(wrong));
});

test("packedExpression accepts only a tree of plain JSON values, and unpacks to the same value", () => {
	const value = { a: [1, -2.5, "x", null, true, { "": "é 日本語 🙂" }], b: {} };
	const expression = packedExpression(value, "a test value");
	const [, base64] = /^unpackJson\("([A-Za-z0-9+/=]+)"\)$/.exec(expression);
	assert.ok(isDeepStrictEqual(unpackJson(base64), value));
	const shared = { x: 1 };
	for (const [bad, message] of [
		[{ a: Object.freeze({}) }, /frozen/],
		[{ a: shared, b: shared }, /shares an object/],
		[{ a: () => 1 }, /function/],
		[{ a: undefined }, /undefined/],
		[{ a: Number.NaN }, /number JSON cannot hold/],
		[{ a: -0 }, /number JSON cannot hold/],
		[{ a: new Date(0) }, /non-plain/],
		[JSON.parse('{"__proto__": 1}'), /__proto__/],
		[Object.defineProperty({}, "a", { get: () => 1, enumerable: true }), /accessor/],
	]) {
		assert.throws(() => assertJsonTree(bad, "a bad value"), message);
		assert.throws(() => packedExpression(bad, "a bad value"), message);
	}
});

test("packCoreModule packs the tables at a section's start and leaves everything else as it was", () => {
	const source = [
		'import "./other.js";',
		"",
		"// src/generated/schemas.ts",
		'var one = {\n  "$id": "one",\n  "list": [1, -2, "three"]\n};',
		"var two = /* @__PURE__ */ (() => {\n  const s0 = \"x\";\n  const o0 = (p0) => ({ \"k\": p0 });\n  return { \"rows\": [o0(s0), o0(s0)] };\n})();",
		"var schemas = { one, two };",
		"var names = Object.keys(schemas);",
		"",
		"// src/other.ts",
		"var kept = { a: 1 };",
		"export { names, one, schemas, two };",
		"",
	].join("\n");
	const { code, packed: sections } = packCoreModule(source, ["schemas"]);
	assert.deepEqual(sections, ["schemas"]);
	const lines = code.split("\n");
	assert.equal(lines[0], 'import { unpackJson } from "opf-app:unpack";');
	const declaration = lines.find((line) => line.startsWith("var { one, two } = unpackJson("));
	assert.ok(declaration);
	const [, base64] = /unpackJson\("([^"]+)"\)/.exec(declaration);
	assert.deepEqual(unpackJson(base64), { one: { $id: "one", list: [1, -2, "three"] }, two: { rows: [{ k: "x" }, { k: "x" }] } });
	// Everything but the import and the two tables is unchanged: the code is the source with the tables' span replaced.
	const span = source.slice(source.indexOf("var one = "), source.indexOf("\nvar schemas = "));
	assert.equal(code, `import { unpackJson } from "opf-app:unpack";\n${source.replace(span, declaration)}`);
	// A section that is not asked for, or a chunk without one, is not touched.
	assert.deepEqual(packCoreModule(source, ["font-policy"]), { code: source, packed: [] });
	// A table naming an outer binding, a call or a frozen value is not a table, and a section with none at its start stops the build.
	for (const body of ["var a = Object.freeze({ x: 1 });", "var a = b;", "var a = f({ x: 1 });", "var a = 1, b = 2;"])
		assert.throws(() => packCoreModule(`// src/generated/schemas.ts\n${body}\nvar b = { y: 1 };\n`, ["schemas"]), /no table to pack/, body);
	assert.throws(() => packCoreModule("// src/generated/schemas.ts\nvar a = (() => Object.freeze({ x: 1 }))();\n", ["schemas"]), /frozen/);
	assert.throws(() => packCoreModule("// src/generated/schemas.ts\nvar a = (() => b)();\n", ["schemas"]), /does not evaluate on its own/);
});

test("the served viewer carries the unpacker and its packed tables", async () => {
	const html = await readFile(new URL("../app-dist/deck-app.html", import.meta.url), "utf8");
	// One string of each table: the schemas' $comment, the font policy, the symbol encodings, a timeline status word of the engine data's languages.
	for (const sample of ["The v1 in the $id is", "proprietary (Unity Progress/Monotype", "Reversible, version-specific code-to-Unicode", "Abgeschlossen"]) assert.ok(!html.includes(sample), sample);
	assert.match(html, /\(['"][A-Za-z0-9+/]{1000,}={0,2}['"]\)/, "a packed table is in the script");
});

test("the startup font is packed, and the served viewer unpacks the same file", async () => {
	const office = await loadFonts({ pack: "office" });
	const face = office.registry.embeddedFonts.find((entry) => entry.family === "Roboto" && entry.weight === 400 && !entry.italic);
	const plain = face.dataUrl.slice(face.dataUrl.indexOf(",") + 1);
	const packed = deflateRawSync(Buffer.from(plain, "base64"), { level: 9 }).toString("base64");
	assert.ok(packed.length < plain.length - 80_000, "the packed font is smaller");
	const bytes = unpackBytes(packed);
	assert.equal(Buffer.from(bytes).toString("base64"), plain);
	// The renderer registers the font from its bytes: they own their buffer.
	assert.equal(bytes.byteLength, bytes.buffer.byteLength);
	const html = await readFile(new URL("../app-dist/deck-app.html", import.meta.url), "utf8");
	assert.ok(html.includes(packed), "the viewer carries the packed font");
	assert.ok(!html.includes(plain.slice(0, 1000)), "and not the plain one");
});
