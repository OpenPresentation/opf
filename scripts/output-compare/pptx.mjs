// The PowerPoint side of the comparison: the default export of every deck in the set, and the opt-in exports on their own.
// It says which slides changed; how PowerPoint and Keynote draw them is `pnpm native` (docs/native-testing.md).
import path from "node:path";
import { pathToFileURL } from "node:url";
import { exportHashes } from "../native-acceptance/core/select/slide-parts.mjs";
import { readDeck, root } from "./set.mjs";

export const EXPORTS = Object.freeze({
  default: { label: "default export", options: {} },
  keynote: { label: "opt-in: reader keynote", options: { reader: "keynote" } },
  "native-body-text": { label: "opt-in: body text native", options: { bodyText: "native" } },
});

/** { <export>: { <deck>: { deck, slides: { <slide>: hash } } } } for the slides the cases name. */
export async function exportRecords(cases) {
  const { toPptx } = await import(pathToFileURL(path.join(root, "packages/pptx/dist/index.js")).href);
  const { gallery } = await import(pathToFileURL(path.join(root, "packages/gallery/dist/index.js")).href);
  const records = {};
  for (const [name, { options }] of Object.entries(EXPORTS)) {
    records[name] = {};
    for (const file of new Set(cases.map((entry) => entry.deck))) {
      const hashes = exportHashes(await toPptx(readDeck(file), { ...options, catalogs: [gallery] }));
      records[name][file] = { deck: hashes.deck, slides: Object.fromEntries(cases.filter((entry) => entry.deck === file).map((entry) => [entry.slide, hashes.slides[entry.slide - 1]])) };
    }
  }
  return records;
}

export function compareExports(cases, approved, records) {
  const findings = [];
  for (const [name, decks] of Object.entries(records)) {
    const stage = name === "default" ? "pptx" : `pptx (${EXPORTS[name].label})`;
    for (const entry of cases) {
      const before = approved[name]?.[entry.deck], after = decks[entry.deck], details = [];
      if (!before?.slides[entry.slide]) continue;
      if (before.slides[entry.slide] !== after.slides[entry.slide]) details.push("the slide changed");
      if (before.deck !== after.deck) details.push("the master, theme or size of the deck changed");
      if (details.length) findings.push({ case: entry.id, category: entry.category, control: Boolean(entry.control), stage, against: "approved", kind: "export", places: [{ path: `slides.${entry.slide - 1}`, box: null, detail: details.join("; ") }] });
    }
  }
  return findings;
}
