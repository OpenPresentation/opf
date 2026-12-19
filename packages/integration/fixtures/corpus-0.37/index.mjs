// DD-13: the engine regression corpus. The 100 generated gallery decks as they were until OPF 0.37 (commit a3b80884d, before the
// generator was rewritten to the design standard), kept byte for byte beside this file. They vary title alignment, font schemes,
// furniture, content boxes and title lengths, which the engine tests and the raster goldens were written against; the decks in
// examples/gallery name only a theme now. `regressionExamples` is core's `examples` with each of those 100 decks replaced by its
// frozen form (same slug, file and order), so a test reads it exactly as it read `examples` before. Never published: this package
// is private. Do not regenerate or edit the decks; a deck that must change is a new fixture.
//
// OPF 0.38: the files are historical input, and every consumer reads a deck as a user upgrading would, after the safe fixes of
// `opf fix` (core's `fix`, the repair checks only, with the catalogs the CLI registers). That one path moves the renamed keys
// (move-to-title, the rename table), writes FR-15's 0.37 anchor strings { y } (embedded layout records included), refreshes the stale embedded copies of gallery records (use-current-record) and keeps the
// 0.37 drawing where the title-keys decision changed the order (decisions.md, "Title keys": one order for every design key, slide >
// layout record > deck > theme; keep-design-keys writes the deck's value on the slides whose record now sets the key, for a deck that
// carries a key only 0.37 wrote, the marker-only rule). A deck read without the fixes draws in the new order:
// packages/integration/test/corpus-0.37-raw-reading.test.mjs pins that as the documented upgrade behavior.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gallery } from "@openpresentation/gallery";
import { galleryIconSets } from "@openpresentation/gallery/icon-sets";
import { fix } from "@openpresentation/opf";
import { examples } from "@openpresentation/opf/examples";

const root = new URL("./", import.meta.url);
/** The catalogs `opf fix` registers (packages/cli/src/catalogs.ts): the gallery, then its icon sets. */
const catalogs = [gallery, galleryIconSets()];

/** The path of the frozen file for an example file (`examples/gallery/<folder>/<slug>.opf.json`), or undefined when it has none. */
function frozenPath(file) {
  const relative = file.replace(/^examples\//, "");
  if (!relative.startsWith("gallery/")) return undefined;
  const path = fileURLToPath(new URL(relative, root));
  return existsSync(path) ? path : undefined;
}

/** The frozen file of an example as written (0.37), parsed and unfixed; undefined when it has none. */
export function rawFrozenDeck(file) {
  const path = frozenPath(file);
  return path ? JSON.parse(readFileSync(path, "utf8")) : undefined;
}

/**
 * The frozen deck for an example file (`examples/gallery/<folder>/<slug>.opf.json`), or undefined when it has none: the file as written,
 * after the safe fixes `opf fix` applies (a new copy on every call). Throws when the fixes do not settle, so a release that leaves a
 * corpus deck unfixable is caught where it is read.
 */
export function frozenDeck(file) {
  const raw = rawFrozenDeck(file);
  if (raw === undefined) return undefined;
  const result = fix(raw, { catalogs });
  if (result.stopped !== "stable" || !result.report.valid) throw new Error(`corpus-0.37 ${file}: the safe fixes stopped ${result.stopped} (valid: ${result.report.valid}).`);
  return result.document;
}

/**
 * Core's examples in their own shape and order, the generated gallery decks in their frozen 0.37 form after the safe fixes. A frozen
 * deck is fixed when it is first read (and then kept), so a test that reads a few decks does not pay for all 100.
 */
export const regressionExamples = examples.map((example) => {
  if (!frozenPath(example.file)) return example;
  let deck;
  return {
    ...example,
    get deck() {
      deck ??= frozenDeck(example.file);
      return deck;
    },
  };
});

/** The files (as in `examples`) that have a frozen form. */
export const frozenFiles = new Set(regressionExamples.filter((example, index) => example !== examples[index]).map((example) => example.file));
