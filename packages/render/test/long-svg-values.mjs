// The renderer reads an SVG's lengths, its DOCTYPE and its HSL stops in time proportional to their length. A 6,000-character width that is
// no length used to take about ten seconds, and an unfinished DOCTYPE doubled the time with every further "[]".
import assert from "node:assert/strict";
import { toPdf, toPng, toSvg } from "../dist/index.js";
import { parseLength } from "../dist/pdf-style.js";
import { parseXml } from "../dist/pdf-xml.js";

const quick = async (label, run) => {
  const start = performance.now(), result = await run(), took = performance.now() - start;
  assert.ok(took < 3000, `${label} took ${Math.round(took)} ms`);
  return result;
};
const long = "7".repeat(3000) + " ".repeat(3000) + "?";
const svg = (width, inner = "") => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="10">${inner}<rect width="1" height="1"/></svg>`;
const deck = (source) => ({ name: "Long values", slides: [{ title: "One", image: `data:image/svg+xml;base64,${Buffer.from(source).toString("base64")}` }] });
const fonts = { useBundledFonts: false, fontFiles: [] };

toSvg(deck(svg("10")));
await toPdf(svg("10"), { fonts });
await quick("toSvg", () => toSvg(deck(svg(long))));
await quick("toPdf", () => toPdf(svg(long), { fonts }).catch(() => {}));
await quick("parseXml", () => parseXml(`${svg("10")}<!DOCTYPE${"[]".repeat(2000)}`));
await quick("toPng", () => toPng(deck(svg("10", `<linearGradient id="g"><stop stop-color="hsl(0${" ".repeat(3000)}0%${" ".repeat(3000)}?"/></linearGradient>`))));

for (const [value, expected] of [["12", 12], ["1.", 1], [".5px", 0.5], [" -1e1 ", -10], ["2in ", 192], ["50%", 40], ["2em", 32]]) assert.equal(parseLength(value, { reference: 80 }), expected, value);
for (const value of ["", "px", "1 2", "1.5.2", "1pxx"]) assert.equal(parseLength(value), undefined, value);
for (const doctype of ["<!DOCTYPE svg>", '<!DOCTYPE svg PUBLIC "a" "b">', '<!DOCTYPE svg [<!ENTITY a "b">]>', "<!DOCTYPE svg [a>b][c] >"]) {
  const root = parseXml(`${doctype}<svg width="3"/>`);
  assert.equal(root?.attrs.width, "3", doctype);
}
console.log("Long SVG values: read in one pass.");
