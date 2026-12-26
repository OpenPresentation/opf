// RR-78: core's Node defaults register `gallery` of @openpresentation/gallery (core's dependency) when a call names no
// catalogs. MR-62: there is no runtime schema refusal; core and the gallery release in lockstep and `pnpm check:catalog-schema`
// holds the two CATALOG_SCHEMA constants equal, which the test below also asserts on the built packages.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CATALOG_SCHEMA as GALLERY_CATALOG_SCHEMA, gallery } from "@openpresentation/gallery";
import { galleryIconSets } from "@openpresentation/gallery/icon-sets";
import { CATALOG_SCHEMA, validate } from "../dist/index.js";
import { defaultCatalogs } from "../dist/node-engine.js";

const galleryManifest = JSON.parse(readFileSync(new URL(import.meta.resolve("@openpresentation/gallery/package.json")), "utf8"));

test("the default catalogs are the gallery package's catalog and its icon sets (LH-14), read from the installed files (RR-63)", async () => {
  assert.equal(defaultCatalogs().length, 2);
  assert.equal(defaultCatalogs()[0], gallery);
  assert.ok(Object.isFrozen(defaultCatalogs()));
  // RR-63: the icon sets are galleryIconSets() with its default load, the installed dist/icons/ files read one icon at a time
  // (packages/integration/test/icon-sets-bundle.test.mjs proves the bundle side).
  const icons = defaultCatalogs()[1], fresh = galleryIconSets();
  assert.deepEqual(Object.keys(icons), ["source", "iconSets"]);
  assert.equal(icons.source, gallery.source);
  assert.deepEqual(Object.keys(icons.iconSets), ["lucide", "tabler", "phosphor", "phosphor-fill", "material-symbols", "material-symbols-fill", "health-icons", "health-icons-fill"]);
  assert.ok(Object.isFrozen(icons) && Object.isFrozen(icons.iconSets));
  for (const id of Object.keys(icons.iconSets)) assert.deepEqual(await icons.iconSets[id]({ icons: ["check"] }), await fresh.iconSets[id]({ icons: ["check"] }), id);
  const deck = { name: "t", design: { theme: "night" }, slides: [{ layout: "two-column", title: "A" }] };
  const unresolved = (report) => report.findings.filter((finding) => finding.ruleId === "opf/unresolved-reference");
  assert.deepEqual(unresolved(validate(deck, { only: ["references"] })), [], "validate registers the gallery when catalogs is omitted");
  assert.equal(unresolved(validate(deck, { only: ["references"], catalogs: [] })).length, 2, "an explicit empty list registers none");
});

test("core reads the catalog schema the gallery targets", () => {
  assert.equal(CATALOG_SCHEMA, 4);
  assert.equal(GALLERY_CATALOG_SCHEMA, CATALOG_SCHEMA);
  assert.equal(galleryManifest.opf.catalogSchema, CATALOG_SCHEMA, "published gallery package opf.catalogSchema");
});

test("the removed gallery-schema-mismatch refusal stays removed", async () => {
  assert.equal("galleryMismatch" in (await import("../dist/node-engine.js")), false);
});
