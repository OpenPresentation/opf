// opf#1633: the viewer's packed data tables (scripts/app-packed.mjs) are unpacked here when their modules load: the text form
// (13 bits in two printable characters, 7.7% shorter than base64) of raw DEFLATE of the value's JSON text, inflated with fflate (in the viewer already, for the PPTX export's zip code) and read with
// JSON.parse. Nothing is run from a string, so the sandbox's CSP (no eval) is unaffected. The build checks every packed value
// with this same function in Node, which has TextDecoder and fflate as the browser does.
import { inflateSync, strFromU8 } from "fflate";

// The 91 printable ASCII characters that cost one byte in a JavaScript string, in the HTML and in the frame's JSON: all but " ' < and \.
const VALUES = new Uint8Array(127);
let count = 0;
for (let code = 32; code < 127; code++) if (code !== 34 && code !== 39 && code !== 60 && code !== 92) VALUES[code] = count++;

/**
 * The bytes whose raw DEFLATE form `text` holds: a packed data table's text, or the startup font.
 * @param {string} text
 * @returns {Uint8Array}
 */
export const unpackBytes = (text) => {
	const bytes = new Uint8Array((text.length * 13) >> 4);
	let bits = 0, held = 0, at = 0;
	for (let index = 0; index < text.length; index += 2) {
		bits = (bits << 13) | (VALUES[text.charCodeAt(index)] * 91 + VALUES[text.charCodeAt(index + 1)]);
		for (held += 13; held >= 8; bits &= (1 << held) - 1) bytes[at++] = bits >> (held -= 8);
	}
	return inflateSync(bytes);
};

/**
 * The value whose JSON text, compressed with raw DEFLATE, `text` holds.
 * @param {string} text
 * @returns {unknown}
 */
export const unpackJson = (text) => JSON.parse(strFromU8(unpackBytes(text)));
