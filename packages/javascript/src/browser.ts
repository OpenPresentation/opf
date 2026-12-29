// The browser-safe build of `@openpresentation/opf` (RR-70): what the `browser`, `worker`, `workerd` and `default` export
// conditions resolve to. It exports the same names as the Node build (./index.ts) and shares its one type surface
// (dist/index.d.ts). `convert` and `open` work here from memory (CE-03): a deck or the bytes of a file in, files as bytes out, with the
// engines, fonts and pictures the call gives them. A file path, and `save`, need Node: they reject with `OPFApiError` code `node-only`,
// whose message names the browser-safe alternative. Everything else is core itself.
//
// scripts/check-browser-safe.mjs proves this entry imports no Node builtin, no optional peer and no Node engine module, and
// bundles the package root for the browser and worker conditions to check that they reach this file.
import { OPFApiError, asApiError } from "./api-errors.js";
import type * as NodeBuild from "./index.js";
import type { ConvertInput, ConvertOptions, OpenOptions } from "./engine/conversion.js";
import { OPFValidationError } from "./validator.js";

export * from "./core.js";

const nodeOnly = (name: "open" | "save" | "convert", message: string) =>
	new OPFApiError(`\`${name}\` ${message}`, "node-only", { details: { function: name, build: "browser" } });

const rethrow = (error: unknown, fallback: string): never => {
	if (error instanceof OPFValidationError) throw error;
	throw asApiError(OPFApiError, error, fallback);
};

/** The engine, loaded on the first call: reading and checking a deck does not carry it. */
const engine = async (options: ConvertOptions | OpenOptions) => {
	const [conversion, { memoryHost, withCallersOwn }] = await Promise.all([import("./engine/conversion.js"), import("./engine/memory.js")]);
	return { ...conversion, host: withCallersOwn(memoryHost, options) };
};

/** From bytes in this build; a file path rejects with `OPFApiError` `node-only`. */
export const open: typeof NodeBuild.open = async (input, options = {}) => {
	if (typeof input === "string") throw nodeOnly("open", "reads files only in Node. In a browser or a worker, give it the file's bytes, or call parse(text, { filename }).");
	try {
		const { openDeck, host } = await engine(options);
		return await openDeck(host, input, options);
	} catch (error) {
		return rethrow(error, "input-unreadable");
	}
};

/** Node only. In this build it rejects with `OPFApiError` `node-only`. */
export const save: typeof NodeBuild.save = async () => {
	throw nodeOnly("save", "writes files and needs Node. In a browser or a worker, call stringify(deck, { filename }) and store or download the text.");
};

/** `convert(deck or bytes, { format })` in this build; an input or output path rejects with `OPFApiError` `node-only`. */
export const convert: typeof NodeBuild.convert = (async (input: ConvertInput, options: ConvertOptions | string) => {
	if (typeof input === "string" || options === null || typeof options !== "object")
		throw nodeOnly("convert", "reads and writes files only in Node. In a browser or a worker, give it a deck or a file's bytes and options with a format: convert(deck, { format: \"pdf\", engines, fonts }).");
	try {
		const { convertToBytes, host } = await engine(options);
		return await convertToBytes(host, input, options);
	} catch (error) {
		return rethrow(error, "convert-failed");
	}
}) as typeof NodeBuild.convert;
