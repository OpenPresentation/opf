// CE-23: which of slide, layout, deck and theme a value comes from.
import assert from "node:assert/strict";
import { valueOrigin, valueOrigins } from "@openpresentation/opf-editor/value-origin";

const deck = {
  design: { theme: "house", title: { align: "center" }, image: { fit: "contain" } },
  catalogs: { custom: {
    themes: { house: { name: "House", colorScheme: "blue", background: "#ffffff", design: { title: { fontSize: 40, align: "end" }, surface: "card" } } },
    colorSchemes: { blue: { name: "Blue", accent1: "#0000ff" } },
    layouts: { big: { name: "Big title", type: "title", design: { titleSlide: { title: { fontWeight: 800 } }, title: { fontWeight: 300, letterSpacing: 0.01 } } } },
  } },
  slides: [{ title: "A", layout: "big", design: { title: { color: "accent1" }, colorScheme: { accent1: "#ff0000" } } }, { title: "B", text: "Body" }],
};
const brief = (index, key) => { const { value, source, sourceLabel, path } = valueOrigin(deck, index, key); return [value, source, sourceLabel, path]; };

assert.deepEqual(brief(0, "title.color"), ["accent1", "slide", "This slide", "/slides/0/design/title/color"]);
assert.deepEqual(brief(0, "title.fontWeight"), [800, "layout", "Layout: Big title", "/slides/0/layout"], "a title slide reads its own title style first");
assert.deepEqual(brief(0, "title.align"), ["center", "deck", "Deck", "/design/title/align"], "the deck comes before the theme");
assert.deepEqual(brief(1, "title.fontSize"), [40, "theme", "Theme: House", "/design/theme"]);
assert.deepEqual(brief(1, "image.fit"), ["contain", "deck", "Deck", "/design/image/fit"]);
assert.deepEqual(brief(0, "colorScheme"), [{ accent1: "#ff0000" }, "slide", "This slide", "/slides/0/design/colorScheme"]);
assert.deepEqual(brief(1, "colorScheme"), ["blue", "theme", "Theme: House", "/design/theme"]);
assert.deepEqual(brief(1, "background"), ["#ffffff", "theme", "Theme: House", "/design/theme"]);
assert.deepEqual(brief(1, "variant"), [undefined, "default", "Default", undefined]);
assert.deepEqual(brief(1, "subtitle.color"), [undefined, "default", "Default", undefined], "a setting nobody made");
assert.deepEqual(valueOrigin(deck, 1, "background").record, { kind: "themes", id: "house", group: "custom", origin: "document" });
assert.ok(valueOrigins(deck, 0).every((entry) => entry.key && entry.sourceLabel));
assert.throws(() => valueOrigins(deck, 2), { code: "slide-index-out-of-range" });
console.log("value origin: ok");
