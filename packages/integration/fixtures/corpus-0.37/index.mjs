// DD-13: the engine regression corpus. The 100 generated gallery decks as they were until OPF 0.37 (commit a3b80884d, before the
// generator was rewritten to the design standard), kept byte for byte beside this file. They vary title alignment, font schemes,
// furniture, content boxes and title lengths, which the engine tests and the raster goldens were written against; the decks in
// examples/gallery name only a theme now. `regressionExamples` is core's `examples` with each of those 100 decks replaced by its
// frozen form (same slug, file and order), so a test reads it exactly as it read `examples` before. Never published: this package
// is private. Do not regenerate or edit the decks; a deck that must change is a new fixture. OPF 0.38 (title keys): each deck is read
// through core's renameRecordKeys, as the PowerPoint importer reads a stored record, so its flat design.titleAlignment and its embedded
// layout copies' title region `rule` take the 0.38 form (design.title.align, the record's design.title.rule) and nothing else changes.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renameRecordKeys } from "@openpresentation/opf";
import { examples } from "@openpresentation/opf/examples";

const root = new URL("./", import.meta.url);
/**
 * The frozen deck for an example file (`examples/gallery/<folder>/<slug>.opf.json`), or undefined when it has none. The file stays as it was;
 * the deck is read through core's rename table, as the PowerPoint importer reads an old record, so a key a later release renamed (OPF 0.38's
 * design.contentAlignment, now design.align) keeps drawing as it did.
 */
export function frozenDeck(file) {
  const relative = file.replace(/^examples\//, "");
  if (!relative.startsWith("gallery/")) return undefined;
  const path = fileURLToPath(new URL(relative, root));
  return existsSync(path) ? renameRecordKeys(JSON.parse(readFileSync(path, "utf8"))) : undefined;
}

/** Core's examples in their own shape and order, the generated gallery decks in their frozen 0.37 form. */
export const regressionExamples = examples.map((example) => {
  const deck = frozenDeck(example.file);
  return deck ? { ...example, deck } : example;
});

/** The files (as in `examples`) that have a frozen form. */
export const frozenFiles = new Set(regressionExamples.filter((example, index) => example !== examples[index]).map((example) => example.file));
