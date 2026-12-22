// opf#1633: the viewer's packed data tables (scripts/app-packed.mjs) are unpacked here when their modules load: the base64 of
// raw DEFLATE of the value's JSON text, inflated with fflate (in the viewer already, for the PPTX export's zip code) and read with
// JSON.parse. Nothing is run from a string, so the sandbox's CSP (no eval) is unaffected. The build checks every packed value
// with this same function in Node, which has atob, TextDecoder and fflate as the browser does.
import { inflateSync, strFromU8 } from "fflate";

/**
 * The bytes whose raw DEFLATE form `base64` holds: a packed data table's text, or the startup font.
 * @param {string} base64
 * @returns {Uint8Array}
 */
export const unpackBytes = (base64) => {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
	return inflateSync(bytes);
};

/**
 * The value whose JSON text, compressed with raw DEFLATE, `base64` holds.
 * @param {string} base64
 * @returns {unknown}
 */
export const unpackJson = (base64) => JSON.parse(strFromU8(unpackBytes(base64)));
