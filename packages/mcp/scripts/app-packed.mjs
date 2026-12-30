import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { deflateRawSync } from "node:zlib";
import { unpackJson } from "../app/unpack.js";

const require = createRequire(import.meta.url);

// opf#1633: the viewer's data tables as packed JSON. Core's generated tables (PACKED_SECTIONS) are JavaScript literals in core's
// dist, which the frame pays for as source text. In the viewer only, each such table is written as its JSON text compressed with raw DEFLATE, as
// text (packedText), and the module builds the same value when it loads with fflate's inflateSync (already in the viewer for the PPTX
// export's zip code) and JSON.parse: no code is generated from a string, so the sandbox's CSP is unaffected.
//
// The value must be the same. A table is packed only when its initializer is a literal of JSON values (objects, arrays,
// strings, numbers, booleans, null) or the compact form of core's generator (an arrow function called at once, which names no
// outer binding); the build evaluates it, and stops unless the value is a tree of plain, extensible, unshared objects and arrays
// of JSON values that unpacks, by the viewer's own code, to a value that is deeply and strictly equal with the same JSON text.

/** The specifier the packed modules import their unpacker from; the plugin resolves it to app/unpack.js. */
export const UNPACK_MODULE = "opf-app:unpack";
const UNPACK_FILE = fileURLToPath(new URL("../app/unpack.js", import.meta.url));

const plainPrototypes = new Set([Object.prototype, Array.prototype]);

/** Throws unless `value` is a tree of JSON values whose objects and arrays are plain, extensible and appear once. */
export function assertJsonTree(value, what) {
	const seen = new Set();
	const visit = (node, path) => {
		if (node === null || typeof node === "string" || typeof node === "boolean") return;
		if (typeof node === "number") {
			if (!Number.isFinite(node) || Object.is(node, -0)) throw new Error(`app-packed: ${what} has a number JSON cannot hold at ${path}.`);
			return;
		}
		if (typeof node !== "object") throw new Error(`app-packed: ${what} has a ${typeof node} at ${path}, not a JSON value.`);
		if (!plainPrototypes.has(Object.getPrototypeOf(node)) || !Object.isExtensible(node)) throw new Error(`app-packed: ${what} has a frozen, sealed or non-plain object at ${path}.`);
		if (seen.has(node)) throw new Error(`app-packed: ${what} shares an object at ${path}; packing would copy it.`);
		seen.add(node);
		if (Object.getOwnPropertySymbols(node).length) throw new Error(`app-packed: ${what} has symbol keys at ${path}.`);
		for (const key of Object.getOwnPropertyNames(node)) {
			if (Array.isArray(node) && key === "length") continue;
			const descriptor = Object.getOwnPropertyDescriptor(node, key);
			if (!("value" in descriptor) || !descriptor.enumerable || !descriptor.writable || !descriptor.configurable) throw new Error(`app-packed: ${what} has an accessor or a fixed property at ${path}.${key}.`);
			if (key === "__proto__") throw new Error(`app-packed: ${what} has a __proto__ key at ${path}, which a literal and JSON.parse read differently.`);
			visit(descriptor.value, `${path}.${key}`);
		}
	};
	visit(value, "");
}

const DIGITS = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)).filter((character) => !"\"'<\\".includes(character));

/** The text `unpackBytes` (app/unpack.js) reads `bytes` from: raw DEFLATE, 13 bits in two of 91 characters. */
export function packedText(bytes) {
	const packed = deflateRawSync(bytes, { level: 9, memLevel: 9 });
	let text = "", bits = 0, held = 0;
	const put = (value) => { text += DIGITS[Math.floor(value / 91)] + DIGITS[value % 91]; };
	for (const byte of packed) {
		bits = (bits << 8) | byte;
		held += 8;
		if (held >= 13) { held -= 13; put(bits >> held); bits &= (1 << held) - 1; }
	}
	if (held) put(bits << (13 - held));
	return text;
}

/** The text `unpackJson` reads `value` from; throws unless it unpacks to the same value. */
export function packedJson(value, what) {
	assertJsonTree(value, what);
	const text = JSON.stringify(value);
	const packed = packedText(Buffer.from(text, "utf8"));
	const back = unpackJson(packed);
	if (JSON.stringify(back) !== text || !isDeepStrictEqual(back, value)) throw new Error(`app-packed: ${what} does not unpack to the same value.`);
	return packed;
}

/** The expression `unpackJson("<text>")` for `value`; throws unless it unpacks to the same value. */
export const packedExpression = (value, what) => `unpackJson("${packedJson(value, what)}")`;

// The literal a packable initializer may be: JSON values only, written as object and array literals.
const literalOnly = (ts, node) => {
	switch (node.kind) {
		case ts.SyntaxKind.StringLiteral:
		case ts.SyntaxKind.NoSubstitutionTemplateLiteral:
		case ts.SyntaxKind.NumericLiteral:
		case ts.SyntaxKind.TrueKeyword:
		case ts.SyntaxKind.FalseKeyword:
		case ts.SyntaxKind.NullKeyword:
			return true;
		case ts.SyntaxKind.PrefixUnaryExpression:
			return node.operator === ts.SyntaxKind.MinusToken && node.operand.kind === ts.SyntaxKind.NumericLiteral;
		case ts.SyntaxKind.ArrayLiteralExpression:
			return node.elements.every((element) => literalOnly(ts, element));
		case ts.SyntaxKind.ObjectLiteralExpression:
			return node.properties.every(
				(property) =>
					property.kind === ts.SyntaxKind.PropertyAssignment &&
					[ts.SyntaxKind.Identifier, ts.SyntaxKind.StringLiteral, ts.SyntaxKind.NumericLiteral].includes(property.name.kind) &&
					literalOnly(ts, property.initializer),
			);
		default:
			return false;
	}
};

// Core generator's compact form: `(() => { ... })()`, an arrow function without parameters, called at once with no arguments.
const compactCall = (ts, node) => {
	if (node.kind !== ts.SyntaxKind.CallExpression || node.arguments.length) return false;
	let callee = node.expression;
	while (callee.kind === ts.SyntaxKind.ParenthesizedExpression) callee = callee.expression;
	return callee.kind === ts.SyntaxKind.ArrowFunction && callee.parameters.length === 0;
};

/** Evaluates an initializer that names no outer binding (strict mode, no scope but the globals). */
const evaluate = (text, what) => {
	try {
		return new Function(`"use strict"; return (${text});`)();
	} catch (error) {
		throw new Error(`app-packed: ${what} does not evaluate on its own (${error.message}).`);
	}
};

/** The tables of core's dist that the viewer packs (the generated ones and the outlines of the maps, and the names of months and days), by the section comment tsup writes before each. */
export const PACKED_SECTIONS = ["schemas", "preset-geometry", "font-policy", "symbol-font-encodings", "engine-data", "chart-map-geometry-data", "date-name-data"];

const SECTION = /^\/\/ src\/(?:generated\/([\w-]+)|(chart-map-geometry-data|date-name-data))\.ts$/gm;

/**
 * A core dist chunk with the tables of its packed sections written as packed JSON. In each section, the `var` statements whose
 * initializer is packable and that stand together at the section's start become one `var {a, b} = unpackJson("...")`; the
 * statements after them (code such as `var schemas = { presentation, ... }`, which shares the tables) stay as they are.
 * Returns the code and the names of the sections it packed.
 */
export function packCoreModule(source, sections = PACKED_SECTIONS) {
	const ts = require("typescript");
	const starts = [...source.matchAll(SECTION)];
	const packed = [];
	let code = "";
	let at = 0;
	for (const [index, match] of starts.entries()) {
		const name = match[1] ?? match[2];
		if (!sections.includes(name)) continue;
		const bodyStart = match.index + match[0].length;
		const ends = [starts[index + 1]?.index, source.indexOf("\nexport {", bodyStart)].filter((value) => value !== undefined && value >= 0);
		const bodyEnd = ends.length ? Math.min(...ends) : source.length;
		const body = source.slice(bodyStart, bodyEnd);
		const file = ts.createSourceFile(`${name}.js`, body, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
		if (file.parseDiagnostics.length) throw new Error(`app-packed: the ${name} section does not parse on its own; review the packed-data rewrite.`);
		const tables = [];
		for (const statement of file.statements) {
			const declarations = statement.kind === ts.SyntaxKind.VariableStatement ? statement.declarationList.declarations : [];
			const [declaration] = declarations;
			const packable =
				declarations.length === 1 &&
				declaration.name.kind === ts.SyntaxKind.Identifier &&
				declaration.initializer &&
				(literalOnly(ts, declaration.initializer) || compactCall(ts, declaration.initializer));
			if (!packable) break;
			tables.push({ name: declaration.name.text, init: declaration.initializer.getText(file), start: statement.getStart(file), end: statement.end });
		}
		if (!tables.length) throw new Error(`app-packed: the ${name} section has no table to pack; review the packed-data rewrite.`);
		const value = Object.fromEntries(tables.map((table) => [table.name, evaluate(table.init, `${name}: ${table.name}`)]));
		const declaration = `var { ${tables.map((table) => table.name).join(", ")} } = ${packedExpression(value, `the ${name} tables`)};`;
		code += source.slice(at, bodyStart + tables[0].start) + declaration;
		at = bodyStart + tables.at(-1).end;
		packed.push(name);
	}
	code += source.slice(at);
	if (!packed.length) return { code: source, packed };
	return { code: `import { unpackJson } from "${UNPACK_MODULE}";\n${code}`, packed };
}

/** The sections of core's dist that are code around long texts (the rationale of every rule, the messages of the checks): the viewer packs the texts, not the code. */
export const PACKED_TEXT_SECTIONS = ["validation-rule-info", "check-document", "finding-text-source", "finding-text-audit", "finding-text-format", "finding-text-explain-audit", "finding-text-explain-content"];
const SOURCE_SECTION = /^\/\/ src\/([\w./-]+)\.ts$/gm;
const LONG_TEXT = 40;

/** The precompiled validators of core, one minified chunk of dist (packages/javascript/scripts/minify-precompiled.mjs), found by the name it keeps: the viewer packs the messages and paths they report. */
export const PACKED_VALIDATORS = "opf-precompiled-validators";

/** `body` with its long string literals read from `list`, and those texts, each once. Property names and module specifiers stay. */
function moveLongTexts(ts, body, list, what) {
	const file = ts.createSourceFile("texts.js", body, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
	if (file.parseDiagnostics.length) throw new Error(`app-packed: ${what} does not parse on its own; review the packed-data rewrite.`);
	const places = new Map();
	let rewritten = "";
	let from = 0;
	const visit = (node) => {
		if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isTaggedTemplateExpression(node)) return;
		if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
			if (node.text.length < LONG_TEXT || node.parent.name === node || ts.isExpressionStatement(node.parent)) return;
			if (!places.has(node.text)) places.set(node.text, places.size);
			// Minified code may put a literal right after a word (`return"..."`).
			const before = body.slice(from, node.getStart(file));
			rewritten += `${before}${/[\w$]$/.test(before) ? " " : ""}${list}[${places.get(node.text)}]`;
			from = node.end;
			return;
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
	if (!places.size) throw new Error(`app-packed: ${what} has no text to pack; review the packed-data rewrite.`);
	return { code: rewritten + body.slice(from), texts: [...places.keys()] };
}

/**
 * A core dist chunk whose text sections read their long string literals from one packed list: `"a long text"` becomes `packedTexts0[7]`.
 * Only a literal that is a value moves, never a property name or a module specifier. Returns the code and the names of the sections it packed.
 */
export function packCoreTexts(source, sections = PACKED_TEXT_SECTIONS) {
	const ts = require("typescript");
	const starts = [...source.matchAll(SOURCE_SECTION)];
	const packed = [];
	let code = "";
	let at = 0;
	for (const [index, match] of starts.entries()) {
		if (!sections.includes(match[1])) continue;
		const start = match.index + match[0].length;
		const body = source.slice(start, starts[index + 1]?.index ?? source.length);
		const list = `packedTexts${packed.length}`;
		if (source.includes(list)) throw new Error(`app-packed: ${list} is already a name in core; review the packed-data rewrite.`);
		const moved = moveLongTexts(ts, body, list, `the ${match[1]} section`);
		code += `${source.slice(at, start)}\nvar ${list} = ${packedExpression(moved.texts, `the texts of ${match[1]}`)};${moved.code}`;
		at = start + body.length;
		packed.push(match[1]);
	}
	if (!packed.length) return { code: source, packed };
	return { code: `import { unpackJson } from "${UNPACK_MODULE}";\n${code}${source.slice(at)}`, packed };
}

/** The chunk of the precompiled validators with its long texts read from one packed list; any other chunk is returned as it is. */
export function packValidatorTexts(source) {
	// The chunk of the validators holds the name as a string; schema-engine-precompiled.js only exports the binding.
	if (!source.includes(`"${PACKED_VALIDATORS}"`)) return { code: source, packed: [] };
	const list = "packedMessages";
	if (source.includes(list)) throw new Error(`app-packed: ${list} is already a name in core; review the packed-data rewrite.`);
	const { code, texts } = moveLongTexts(require("typescript"), source, list, "the precompiled validators");
	return { code: `import { unpackJson } from "${UNPACK_MODULE}";\nvar ${list} = ${packedExpression(texts, "the texts of the validators")};\n${code}`, packed: [PACKED_VALIDATORS] };
}

const CORE_DIST = /[\\/]javascript[\\/]dist[\\/][^\\/]+\.js$/;

/**
 * The esbuild plugin: core's dist chunks with their tables packed, and the unpacker as a virtual module. `counts` records how
 * often each section was packed (the build expects each exactly once).
 */
export function packedDataPlugin(counts, sections = PACKED_SECTIONS) {
	return {
		name: "packed-data",
		setup(context) {
			for (const name of [...sections, ...PACKED_TEXT_SECTIONS, PACKED_VALIDATORS]) counts[name] = 0;
			context.onResolve({ filter: /^opf-app:unpack$/ }, () => ({ path: UNPACK_FILE }));
			context.onLoad({ filter: CORE_DIST }, async (args) => {
				const source = await readFile(args.path, "utf8");
				const rewrites = [packCoreModule(source, sections), packCoreTexts(source), packValidatorTexts(source)].filter((rewrite) => rewrite.packed.length);
				if (rewrites.length > 1) throw new Error(`app-packed: ${args.path} holds more than one kind of packed data; review the packed-data rewrite.`);
				const { code, packed } = rewrites[0] ?? { packed: [] };
				if (!packed.length) return undefined;
				for (const name of packed) counts[name] += 1;
				return { contents: code, loader: "js", resolveDir: dirname(args.path) };
			});
		},
	};
}
