// The files an export reads or downloads: every place a deck can show a picture, and an icon's own file.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { convert } from "../dist/index.js";

// esbuild is tsup's dependency, not core's own: resolve it through tsup.
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("tsup"))("esbuild");
const dir = mkdtempSync(path.join(tmpdir(), "opf-pictures-"));
let localAssetSources, remoteAssetSources;
before(async () => {
  const outfile = path.join(dir, "stats.mjs");
  await build({ entryPoints: [fileURLToPath(new URL("../src/stats.ts", import.meta.url))], outfile, bundle: true, platform: "node", format: "esm", logLevel: "silent" });
  ({ localAssetSources, remoteAssetSources } = await import(pathToFileURL(outfile).href));
});
after(() => rmSync(dir, { recursive: true, force: true }));

const web = (name) => `https://cdn.example/${name}.png`;
/** A deck with `source(name)` in every place a picture can stand. */
const deck = (source) => ({
  name: "Pictures",
  assets: { shared: { src: source("asset") }, unused: source("unused") },
  organization: { id: "acme", name: "Acme", logo: { full: { onLight: source("logo-light"), onDark: source("logo-dark") }, icon: source("logo-icon") } },
  speaker: { id: "ana", name: "Ana", photo: source("speaker") },
  variables: { cover: { type: "image", value: source("variable") }, words: { type: "text", value: source("text-variable") } },
  design: { background: source("deck-background"), watermark: source("watermark"), header: { end: { image: source("header") } } },
  slides: [
    { title: "One", image: { src: source("image") }, design: { background: { type: "image", src: source("slide-background") } } },
    { title: "Two", quote: { text: "Well made.", attribution: "Bo", photo: { src: source("quote") } } },
    { title: "Three", blocks: [{ text: "Card", surface: { image: source("surface") } }, { blocks: [{ image: "asset:shared" }] }] },
    { title: "Four", text: "x", shapes: [{ shape: "rect", x: 0.1, y: 0.1, width: 0.2, height: 0.2, image: source("shape") }] },
    { title: "Five", video: { src: source("clip"), preview: source("preview") } },
    { title: "Six", views: [{ label: "A", image: source("view") }, { label: "B", image: "{{cover}}" }] },
    { title: "Seven", table: { columns: ["image"], rows: [[source("cell")]] } },
  ],
});
const drawn = ["asset", "logo-light", "logo-dark", "logo-icon", "speaker", "variable", "deck-background", "watermark", "header", "image", "slide-background", "quote", "surface", "shape", "preview", "view"];

test("a picture at a web address is found wherever a deck can show one", () => {
  assert.deepEqual(remoteAssetSources(deck(web)).sort(), drawn.map(web).sort());
  assert.deepEqual(localAssetSources(deck(web)), []);
});

test("a picture at a file path is found in the same places", () => {
  const file = (name) => `./pictures/${name}.png`;
  assert.deepEqual(localAssetSources(deck(file)).sort(), drawn.map(file).sort());
  assert.deepEqual(remoteAssetSources(deck(file)), []);
});

test("a logo reference, a data URI, a missing asset and a circle of assets are not files", () => {
  const slides = ["var:organization.logo.icon", "data:image/png;base64,AAAA", "asset:none", "asset:a"].map((image) => ({ title: "T", image }));
  assert.deepEqual([localAssetSources({ assets: { a: "asset:b", b: "asset:a" }, slides }), remoteAssetSources({ slides })], [[], []]);
});

test("an icon whose file cannot be read is reported, not left out in silence", async () => {
  const icon = "https://cdn.example/flag.svg";
  const result = await convert({ name: "Icons", slides: [{ title: "Markets", items: [{ text: "Japan", icon }, { text: "Brazil", icon: "lucide:truck" }] }] }, { format: "svg", offline: true });
  const found = result.findings.filter((finding) => finding.ruleId === "render/icon-unloaded");
  assert.deepEqual(found.map((finding) => finding.path), ["/slides/0/items/0/icon"]);
  assert.match(found[0].message, /flag\.svg is not drawn: its file could not be read: this export is offline/);
});
