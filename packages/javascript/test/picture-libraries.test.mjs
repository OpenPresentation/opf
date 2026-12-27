// Picture libraries: `<library>:<picture>` wherever a deck writes a picture, and what sits beside it (addresses, paths, assets).
import assert from "node:assert/strict";
import { test } from "node:test";
import { convert, expandPictures, parsePictureName, resolvePicture, validate } from "../dist/index.js";

const svg = (color) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48"><rect width="48" height="48" fill="${color}"/><circle cx="24" cy="24" r="12" fill="#ffcc00"/></svg>`).toString("base64")}`;
const asked = [];
const maps = async ({ pictures }) => {
  asked.push(pictures);
  return { name: "Maps", license: "CC0-1.0", credit: "opf.gallery", names: ["us-states", "world"], pictures: Object.fromEntries(pictures.filter((id) => id === "us-states").map((id) => [id, { src: svg("#003366"), png: "https://cdn.example/us-states.png", alt: "Map of the United States by state" }])) };
};
const catalogs = [{ source: "https://cdn.example", pictureLibraries: {
  "opf-maps": maps,
  "opf-backgrounds": { name: "Backgrounds", license: "CC0-1.0", pictures: { dune: { src: svg("#221100"), alt: "A dune", appearance: "dark", focus: { x: 0.2, y: 0.5 } } } },
  "bad-files": { name: "Bad", license: "MIT", pictures: { secret: { src: "/etc/passwd" } } },
} }];
const deck = (slide, rest = {}) => ({ name: "Pictures", ...rest, slides: [{ title: "Title", ...slide }] });

test("only a library's name is a name", () => {
  assert.deepEqual(parsePictureName("opf-maps:us-states"), { library: "opf-maps", picture: "us-states" });
  for (const other of ["C:/Pictures/team.jpg", "C:team", "asset:team", "https://cdn.example/a.png", "data:image/png;base64,AA", "file:a", "var:logo", "photos/team.jpg", "./team.jpg", "team"]) assert.equal(parsePictureName(other), undefined, other);
});

test("one lookup gives the address, the PNG copy, the description and the credit", async () => {
  const found = await resolvePicture("opf-maps:us-states", { catalogs });
  assert.equal(found.ok, true);
  const { png, alt, credit, license } = found.picture;
  assert.deepEqual({ png, alt, credit, license }, { png: "https://cdn.example/us-states.png", alt: "Map of the United States by state", credit: "opf.gallery", license: "CC0-1.0" });
});

test("a name becomes an asset once, wherever it stands, and each library is asked once", async () => {
  asked.length = 0;
  const written = deck({ image: "opf-maps:us-states", quote: { text: "Hi", photo: { src: "opf-maps:us-states", alt: "Mine" } } }, { organization: { id: "a", name: "A", logo: { icon: { onDark: "opf-maps:us-states" } } }, assets: { own: { src: "opf-maps:us-states", alt: "Our map" } } });
  const before = structuredClone(written);
  const { document, used, missing } = await expandPictures(written, { catalogs });
  assert.deepEqual(written, before, "the deck given is not changed");
  assert.deepEqual([asked, used.length, missing], [[["us-states"]], 1, []]);
  const slide = document.slides[0], id = "asset:opf-maps.us-states";
  assert.equal(slide.image, id);
  assert.deepEqual(slide.quote.photo, { src: id, alt: "Mine" });
  assert.equal(document.organization.logo.icon.onDark, id);
  assert.equal(document.assets["opf-maps.us-states"].alt, "Map of the United States by state");
  assert.equal(document.assets.own.alt, "Our map");
  assert.match(document.assets.own.src, /^data:/);
  assert.equal((await expandPictures(written, { catalogs, raster: true })).document.assets.own.src, "https://cdn.example/us-states.png");
});

test("a background takes the library's tone and focus unless the deck writes them", async () => {
  const short = (await expandPictures(deck({ design: { background: "opf-backgrounds:dune" } }), { catalogs })).document.slides[0].design.background;
  assert.deepEqual(short, { focus: { x: 0.2, y: 0.5 }, appearance: "dark", type: "image", src: "asset:opf-backgrounds.dune" });
  const long = (await expandPictures(deck({ design: { background: { type: "image", src: "opf-backgrounds:dune", appearance: "light" } } }), { catalogs })).document.slides[0].design.background;
  assert.equal(long.appearance, "light");
});

test("a name that does not resolve stays as written and says why", async () => {
  const written = deck({ image: "opf-maps:us-state", quote: { text: "Hi", photo: "opf-map:world" }, design: { background: "bad-files:secret" } });
  const { document, missing } = await expandPictures(written, { catalogs });
  assert.deepEqual(document, written);
  assert.deepEqual(missing.map(({ path, code }) => [path, code]).sort(), [["/slides/0/design/background", "picture-unloaded"], ["/slides/0/image", "picture-unknown"], ["/slides/0/quote/photo", "picture-unknown"]]);
  assert.deepEqual(missing.find(({ path }) => path === "/slides/0/image").suggestions, ["opf-maps:us-states"]);
  const failing = [{ source: "https://cdn.example", pictureLibraries: { "opf-maps": async () => { throw new Error("offline"); } } }];
  assert.match((await expandPictures(deck({ image: "opf-maps:world" }), { catalogs: failing })).missing[0].message, /could not be loaded: offline/);
});

test("an export draws names, also as an icon, and reports a wrong one", async () => {
  const written = deck({ items: [{ text: "One", icon: "opf-maps:us-states" }, { text: "Two", icon: "opf-maps:us-states" }] });
  written.slides.push({ title: "Map", image: "opf-maps:us-states" }, { title: "Wrong", image: "opf-maps:us-state" });
  const { files, findings } = await convert(written, { format: "svg", catalogs });
  const drawn = (index) => /<image\b/.test(Buffer.from(files[index].bytes).toString("utf8"));
  assert.deepEqual([drawn(0), drawn(1), drawn(2)], [true, true, false]);
  assert.deepEqual(findings.filter(({ ruleId }) => /picture|icon|alt/.test(ruleId)).map(({ ruleId, path }) => [ruleId, path]), [["render/picture-unknown", "/slides/2/image"]]);
});

test("a background and an icon accept a plain file path", () => {
  const errors = (slide) => validate(deck(slide), { only: ["format"] }).findings.filter(({ severity }) => severity === "error").length;
  for (const path of ["photos/team.svg", "/srv/team.svg", "file:///srv/team.svg", "C:/Pictures/team.svg", "../team.svg"]) {
    assert.equal(errors({ design: { background: path } }), 0, `background ${path}`);
    assert.equal(errors({ items: [{ text: "One", icon: path }] }), 0, `icon ${path}`);
  }
  for (const wrong of ["blue", "accent9", "javascript:alert(1)", "//cdn.example/a.svg", "http://cdn.example/a.svg"]) assert.equal(errors({ design: { background: wrong } }) > 0, true, wrong);
});
