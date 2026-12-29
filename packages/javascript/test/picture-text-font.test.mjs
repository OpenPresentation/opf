// opf#1989: the words of an SVG picture that names a font OPF does not hold (a logo in Arial) are drawn in the deck's body font, so a
// fonts handle that prepared another deck before gives the same pictures as a new one.
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadFonts } from "@openpresentation/opf-render/fonts-node";
import { convert } from "../dist/index.js";

const logo = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270"><rect width="480" height="270" fill="#1F4E79"/><text x="240" y="150" font-family="NoSuchFace, sans-serif" font-size="40" fill="#FFFFFF" text-anchor="middle">Product day</text></svg>')}`;
const deck = { name: "Logo", design: { fontScheme: "figtree" }, slides: [{ title: "Our product day", image: { src: logo, alt: "Product day" } }] };
const other = { name: "Before", design: { fontScheme: "bitter-roboto" }, slides: [{ title: "Another deck", text: "With another font." }] };
const handle = () => loadFonts({ pack: "office", substitutionPolicy: "visual", presentation: other });
const picture = async (fonts, format) => Buffer.from((await convert(deck, { fonts, format })).files[0].bytes);

for (const format of ["png", "pptx"]) test(`${format}: a handle that prepared another deck draws an SVG picture's words as a deck converted alone`, async () => {
  assert.ok((await picture(await handle(), format)).equals(await picture(undefined, format)));
});
