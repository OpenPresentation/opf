// Writes one sample deck per default-catalog layout, built exactly as the gallery's layout previews are
// (packages/gallery/scripts/editorial-previews.mjs at the 0.37.0 checkout), into the work folder.
// Usage: node tools/opf_layout_decks.mjs <REPO> <outdir>. Reads REPO only; writes only <outdir>.
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const [repo, outdir] = process.argv.slice(2);
const g = path.join(repo, "packages/gallery/scripts");
const { readCatalog } = await import(pathToFileURL(path.join(g, "build.mjs")).href);
const { editorialDeck } = await import(pathToFileURL(path.join(g, "editorial-previews.mjs")).href);
const { gallery } = await readCatalog();
mkdirSync(outdir, { recursive: true });
let n = 0;
for (const [id, record] of Object.entries(gallery.layouts)) {
  const deck = editorialDeck(id, record);
  deck.$schema = "https://openpresentation.org/schema/opf/v1";
  writeFileSync(path.join(outdir, `${id}.opf.json`), JSON.stringify(deck, null, 1));
  n++;
}
console.log(`wrote ${n} layout decks`);
