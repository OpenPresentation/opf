// opf#509: the outlines of the equation font. They are more than half of the engine that draws equations and few decks hold one, so they
// are not in the page: the view asks the server for them (read_font_file) before the engine starts. scripts/build-app.mjs puts the two
// names below into the renderer's modules.
import { FONT_BASE } from "./fonts.js";

/** The file read_font_file serves the outlines under (src/site-fonts.ts and src/stdio.ts name it the same way). */
export const MATH_OUTLINES_FILE = "math/outlines.bin";

/** Lets the renderer's `loadMath` get the outlines through `fetch`, the one its fonts use. */
export function serveMathOutlines(fetch: typeof globalThis.fetch): void {
	const shared = globalThis as Record<symbol, unknown>;
	shared[Symbol.for("openpresentation.math-outlines.load")] = async () => {
		const response = await fetch(FONT_BASE + MATH_OUTLINES_FILE);
		if (!response.ok) throw new Error(`the letters of its equations: ${await response.text()}`);
		const bytes = new Uint8Array(await response.arrayBuffer()).subarray(10, -8);
		// A gzip file: ten bytes, the compressed text the engine unpacks, and its checksum and length.
		let text = "";
		for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
		shared[Symbol.for("openpresentation.math-outlines")] = btoa(text);
	};
}
