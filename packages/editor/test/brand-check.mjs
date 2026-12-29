// What strays from the brand, and bringing it back.
import assert from "node:assert/strict";
import test from "node:test";
import { gallery } from "@openpresentation/gallery";
import { checkBrand, fixBrand } from "../src/brand-check.js";
import { createEditorSession } from "../src/index.js";

const catalogs = [gallery];
const custom = { themes: { acme: { name: "Acme", extends: "studio", colorScheme: "acme" } }, colorSchemes: { acme: { name: "Acme", extends: "studio", accent1: "#0B5FFF" } } };
const deck = (slides, design = {}) => ({ name: "Deck", design: { theme: "acme", ...design }, catalogs: { custom }, slides });
const list = (presentation, options) => checkBrand(presentation, { catalogs, ...options }).findings.map(({ kind, path, after, near }) => [kind, path, after, near]);

test("a deck that follows its brand has no findings, and the brand holds what the theme builds on", () => {
  const { brand, findings } = checkBrand(deck([{ title: "One", blocks: [{ text: [{ text: "x", color: "accent2" }] }] }]), { catalogs });
  assert.deepEqual(findings, []);
  assert.equal(brand.name, "Acme");
  assert.equal(brand.colors.accent1, "#0B5FFF");
  assert.match(brand.colors.accent2, /^#[0-9A-F]{6}$/u);
  assert.ok(brand.fonts.heading);
});

test("colors: a brand color as a number, a near one and a far one; text and data are not colors", () => {
  const found = list(deck([{ id: "a", title: "#FF0000", blocks: [{ id: "c", chart: { type: "bar", colors: ["#0b5fff", "#0C60FE", "#f0f"], data: { columns: ["Color", "Sales"], rows: [["#123456", 2]] } } }, { id: "s", shape: { name: "rectangle", fill: "#FF00FF80", shadow: { color: "#000000" } } }] }]));
  assert.deepEqual(found.map(([, path]) => path), ["/slides/0/blocks/0/chart/colors/0", "/slides/0/blocks/0/chart/colors/1", "/slides/0/blocks/0/chart/colors/2", "/slides/0/blocks/1/shape/fill"]);
  assert.deepEqual(found[0].slice(2), ["Accent 1, the same color", true]);
  assert.deepEqual(found[1].slice(2), ["Accent 1", true]);
  assert.equal(found[2][3], false);
  assert.equal(found[3][2], undefined, "a color name holds no transparency");
});

test("fonts, slides with their own look, and a changed brand color", () => {
  const { fonts } = checkBrand(deck([{ title: "x" }]), { catalogs }).brand;
  const found = list(deck([{ title: [{ text: "a", fontFamily: "Comic Sans MS" }, { text: "b", fontFamily: fonts.heading }] }, { title: "Two", design: { theme: "studio", colorScheme: "acme" } }], { colorScheme: { id: "acme", accent2: "#FF00FF" } }));
  assert.deepEqual(found.map(([kind, path]) => [kind, path]), [["color-scheme", "/design/colorScheme/accent2"], ["font", "/slides/0/title/0/fontFamily"], ["theme", "/slides/1/design/theme"]]);
});

test("every fix together is one undo step and leaves nothing to report", () => {
  const before = deck([{ id: "a", title: [{ text: "Hi", color: "#0b5fff", fontFamily: "Comic Sans MS" }], design: { theme: "studio" } }, { id: "b", title: "x", design: { theme: "studio", colorScheme: "studio" } }]);
  const session = createEditorSession(before, { catalogs });
  assert.ok(session.validation.valid);
  assert.equal(fixBrand(session, checkBrand(session.presentation, { catalogs }).findings), 5);
  assert.deepEqual(checkBrand(session.presentation, { catalogs }).findings, []);
  assert.ok(session.validation.valid);
  assert.deepEqual(session.presentation.slides[0], { id: "a", title: [{ text: "Hi", color: "accent1" }] });
  assert.equal(session.snapshot().undoDepth, 1);
  session.undo();
  assert.deepEqual(session.presentation, before);
});

test("a brand the host names", () => {
  const other = { name: "Deck", design: { theme: "studio" }, catalogs: { custom }, slides: [{ title: "x" }] };
  assert.deepEqual(list(other, { theme: "acme" }), [["theme", "/design/theme", "The brand's theme", false]]);
  for (const document of [other, { ...other, design: undefined }]) {
    const session = createEditorSession(JSON.parse(JSON.stringify(document)), { catalogs });
    fixBrand(session, checkBrand(session.presentation, { catalogs, theme: "acme" }).findings);
    assert.equal(session.presentation.design.theme, "acme");
    assert.deepEqual(checkBrand(session.presentation, { catalogs, theme: "acme" }).findings, []);
  }
});
