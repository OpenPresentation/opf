// opf#509: the outlines of the equation font, unpacked. scripts/build-math.mjs keeps the signs an equation can hold, writes each point
// as its distance from the one before and puts the compressed text in place of MATH_FONT. It makes the engine a third of its size.
import { inflateRaw } from "pako";

const longer = (d) => {
	let x = 0, y = 0;
	return d.replace(/([MLCQZ])([^MLCQZ]*)/g, (_, command, list) => {
		const out = [], values = (list.match(/-?\d+/g) ?? []).map(Number);
		for (let i = 0; i < values.length; i += 2) { x += values[i]; y += values[i + 1]; out.push(`${x} ${y}`); }
		return command + out.join(" ");
	});
};
const unpack = (packed) => new TextDecoder().decode(inflateRaw(Uint8Array.from(atob(packed), (char) => char.charCodeAt(0))));
const parts = JSON.parse(unpack("MATH_FONT"), (key, value) => (key === "p" && typeof value === "string" ? longer(value) : value));
/** The data of one of the font's modules. */
export const fontPart = (name) => parts[name];
