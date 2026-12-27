// A deck drawn as written: its library names are answered by the host's `imageResolver`, and what the library says of a picture
// (expandPictures with `remember`) reaches the slide as it reaches the expanded deck.
import assert from "node:assert/strict";
import { test } from "node:test";
import { composeSlide, expandPictures, iconsPending } from "@openpresentation/opf/composition";
import { toSvg } from "../src/index.js";

const svg = (color) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" width="160" height="90"><rect width="160" height="90" fill="${color}"/><circle cx="24" cy="24" r="9" fill="#FFAA00"/></svg>`).toString("base64")}`;
const pictures = { dune: { src: svg("#221100"), appearance: "dark", focus: { x: 0.2, y: 0.5 } }, mark: { src: svg("#3366CC") } };
const catalogs = (own = pictures) => [{ source: "https://cdn.example", pictureLibraries: { "test-pictures": { name: "Test", license: "CC0-1.0", pictures: own } } }];
const imageResolver = (src) => (src?.startsWith("test-pictures:") ? pictures[src.slice(14)]?.src : undefined);
const deck = { name: "Names", slides: [
  { title: "A dune", text: "Dark sand", design: { background: "test-pictures:dune" } },
  { title: "A dune", text: "Dark sand", design: { background: { type: "image", src: "test-pictures:dune", appearance: "light", focus: { x: 0.9, y: 0.5 } } } },
  { title: "Marks", items: [{ text: "One", icon: "test-pictures:mark" }, { text: "Two", icon: "test-pictures:mark" }] },
] };
const titleColor = (drawn) => /<text\b[^>]*\bfill="(#[0-9A-Fa-f]{6})"/.exec(drawn)?.[1];
const draw = (document, slide) => toSvg(document, { imageResolver })[slide];

test("a deck drawn as written has the library's tone, focus and icons, as the expanded deck has", async () => {
  const plain = draw(deck, 0), iconless = draw(deck, 2), own = draw(deck, 1);
  const { document } = await expandPictures(deck, { catalogs: catalogs() });
  const [dark, light, icons] = [0, 1, 2].map((index) => draw(document, index));
  assert.equal(draw(deck, 0), plain, "nothing is remembered unless the host asks");
  assert.notEqual(titleColor(plain), titleColor(dark));

  await expandPictures(deck, { catalogs: catalogs(), remember: true });
  assert.equal(titleColor(draw(deck, 0)), titleColor(dark));
  assert.deepEqual(composeSlide(deck.slides[0], { presentation: deck }).backgroundImage.focus, { x: 0.2, y: 0.5 });
  assert.equal(draw(deck, 1), own, "what the deck writes wins");
  assert.equal(titleColor(own), titleColor(light));
  const images = (drawn) => drawn.match(/<image\b/g)?.length ?? 0;
  assert.equal(images(iconless), 0);
  assert.equal(images(draw(deck, 2)), images(icons));
  assert.ok(images(icons) >= 2);
});

test("a name that no longer resolves is forgotten, and a file on the web is an icon source to read", async () => {
  await expandPictures(deck, { catalogs: catalogs({ dune: { ...pictures.dune, appearance: "light" }, mark: { src: "https://cdn.example/mark.svg" } }), remember: true });
  assert.deepEqual(iconsPending(deck).sources, ["https://cdn.example/mark.svg"]);
  const light = titleColor(draw(deck, 0));
  await expandPictures(deck, { catalogs: catalogs(), remember: true });
  assert.notEqual(titleColor(draw(deck, 0)), light);
  await expandPictures(deck, { catalogs: catalogs({}), remember: true });
  assert.equal(titleColor(draw(deck, 0)), light);
  assert.deepEqual(iconsPending(deck).sources, []);
});
