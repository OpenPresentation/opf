// DD-04, step 1: the wave 1 theme records studio, night and gazette. Each is valid against the theme schema, names a color scheme and a
// font scheme of this catalog, offers at least four variants (a light one, a dark one and the theme's own ground), and resolves when a
// deck names it by id with the gallery registered.
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { validate, validateCatalogRecord } from "@openpresentation/opf";
import { normalizeColorVariant } from "@openpresentation/opf/composition";
import { readSnapshotKind } from "../scripts/catalog-snapshot.mjs";
import { loadValidators } from "../scripts/sync-gallery-catalog.mjs";
import { gallery } from "../dist/index.js";

const catalogRoot = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), "catalog");
const WAVE_1 = ["studio", "night", "gazette"];
const themes = new Map((await readSnapshotKind(catalogRoot, "themes")).records.map((record) => [record.id, record]));
const ids = async (kind) => new Set((await readSnapshotKind(catalogRoot, kind)).records.map((record) => record.id));

for (const id of WAVE_1) {
  test(`theme ${id} is valid against the theme schema`, async () => {
    const theme = themes.get(id);
    assert.ok(theme, `catalog/themes/${id}.json is in the index`);
    const published = validateCatalogRecord("themes", theme);
    assert.equal(published.valid, true, `${id}: ${JSON.stringify(published.findings ?? published.errors ?? published)}`);
    const { record } = await loadValidators();
    assert.equal(record.themes(theme), true, `${id}: ${JSON.stringify(record.themes.errors)}`);
  });

  test(`theme ${id} names a color scheme and a font scheme of the catalog`, async () => {
    const theme = themes.get(id);
    assert.equal(typeof theme.colorScheme, "string", `${id}: colorScheme is an id`);
    assert.equal(typeof theme.fontScheme, "string", `${id}: fontScheme is an id`);
    assert.ok((await ids("color-schemes")).has(theme.colorScheme), `${id}: color scheme ${theme.colorScheme} exists`);
    assert.ok((await ids("font-schemes")).has(theme.fontScheme), `${id}: font scheme ${theme.fontScheme} exists`);
    assert.ok(gallery.colorSchemes[theme.colorScheme] && gallery.fontSchemes[theme.fontScheme], `${id}: the built package carries both`);
  });

  test(`theme ${id} offers a light, a dark and its own ground among at least four variants`, () => {
    const theme = themes.get(id);
    assert.ok(theme.variants.length >= 4, `${id}: ${theme.variants.length} variants`);
    const grounds = theme.variants.map((variant) => normalizeColorVariant(variant.variant)?.background);
    assert.ok(grounds.some((slot) => slot?.startsWith("light")), `${id}: a light variant`);
    assert.ok(grounds.some((slot) => slot?.startsWith("dark")), `${id}: a dark variant`);
    assert.equal(typeof theme.background, "string", `${id}: its background is a slot of its scheme`);
    assert.ok(grounds.includes(theme.background), `${id}: a variant on the theme's own ground ${theme.background}`);
  });

  test(`a deck naming theme ${id} by id resolves with the gallery registered`, () => {
    const deck = { name: "t", design: { theme: id }, slides: [{ layout: "list", title: "A", blocks: [{ list: ["x", "y"] }] }] };
    for (const variant of themes.get(id).variants) deck.slides.push({ layout: "statement", title: variant.name, design: { variant: variant.variant } });
    const report = validate(deck, { only: ["format", "references"], catalogs: [gallery] });
    assert.deepEqual(report.findings.filter((finding) => finding.severity === "error" || finding.ruleId === "opf/unresolved-reference"), []);
  });
}
