// The layout previews of @openpresentation/gallery/previews (moved from core's /catalog tests, RR-78).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import {
  getLayoutPreview,
  hasLayoutPreview,
  layoutPreviewIndex,
  layoutPreviews,
} from "../dist/previews.js";

describe("layoutPreviews export", () => {
  test("is a non-empty record of HTML strings", () => {
    const keys = Object.keys(layoutPreviews);
    assert.ok(keys.length > 0, "expected at least one layout preview");
    for (const key of keys) {
      assert.equal(typeof layoutPreviews[key], "string", `preview ${key} should be a string`);
      assert.ok(layoutPreviews[key].length > 0, `preview ${key} should not be empty`);
    }
  });
});

describe("layoutPreviewIndex export", () => {
  test("records match Object.keys(layoutPreviews) exactly", () => {
    const previewKeys = Object.keys(layoutPreviews).sort();
    const indexIds = layoutPreviewIndex.records.map((record) => record.id).sort();
    assert.deepEqual(indexIds, previewKeys);
  });

  for (const record of layoutPreviewIndex.records) {
    // record.bytes is the byte length of the source file shipped at
    // previews/layouts/<file> of this package (see scripts/build.mjs).
    // The bundler strips exactly one trailing newline from that source file
    // before embedding it as the in-memory layoutPreviews[id] string, so the
    // HTML string is expected to be one byte shorter than record.bytes
    // whenever the source file ends with a trailing newline.
    test(`preview record '${record.id}' bytes match its source file's UTF-8 byte length`, () => {
      const html = layoutPreviews[record.id];
      assert.equal(typeof html, "string", `expected a preview for ${record.id}`);
      const rawFile = readFileSync(
        new URL(`../previews/layouts/${record.file}`, import.meta.url),
        "utf8",
      );
      assert.equal(record.bytes, Buffer.byteLength(rawFile, "utf8"));
      assert.equal(html, rawFile.replace(/\n$/, ""));
    });
  }
});

describe("getLayoutPreview", () => {
  test("returns the HTML for a known slug", () => {
    const [knownSlug] = Object.keys(layoutPreviews);
    assert.equal(getLayoutPreview(knownSlug), layoutPreviews[knownSlug]);
  });

  test("returns undefined for a bogus slug", () => {
    assert.equal(getLayoutPreview("definitely-not-a-real-layout-slug"), undefined);
  });
});

describe("hasLayoutPreview", () => {
  test("returns true for a known slug", () => {
    const [knownSlug] = Object.keys(layoutPreviews);
    assert.equal(hasLayoutPreview(knownSlug), true);
  });

  test("returns false for a bogus slug", () => {
    assert.equal(hasLayoutPreview("definitely-not-a-real-layout-slug"), false);
  });
});

// DD-12: every layout has a second preview on the dark theme, and the samples name their photographs.
const {darkLayoutPreviewIndex, darkLayoutPreviews, layoutPreviewSamples} = await import("../dist/previews.js");

describe("dark previews and sample info", () => {
  test("the dark index has the same layouts in the same order, and each record's bytes match its file", () => {
    assert.deepEqual(darkLayoutPreviewIndex.records.map((record) => record.id), layoutPreviewIndex.records.map((record) => record.id));
    assert.equal(darkLayoutPreviewIndex.$schema, layoutPreviewIndex.$schema);
    assert.equal(darkLayoutPreviewIndex.version, layoutPreviewIndex.version);
    for (const record of darkLayoutPreviewIndex.records) {
      assert.equal(record.file, `${record.id}.svg`);
      const rawFile = readFileSync(new URL(`../previews/layouts-dark/${record.file}`, import.meta.url), "utf8");
      assert.equal(record.bytes, Buffer.byteLength(rawFile, "utf8"));
      assert.equal(darkLayoutPreviews[record.id], rawFile.replace(/\n$/, ""));
      assert.equal(getLayoutPreview(record.id, "dark"), darkLayoutPreviews[record.id]);
      assert.notEqual(darkLayoutPreviews[record.id], layoutPreviews[record.id], `${record.id}: the dark preview is another drawing`);
    }
    assert.equal(getLayoutPreview("cover", "light"), layoutPreviews.cover);
    assert.equal(getLayoutPreview("definitely-not-a-real-layout-slug", "dark"), undefined);
  });

  test("the samples name each ground's theme and folder, and the photographs of each preview with their license", () => {
    assert.deepEqual(layoutPreviewSamples.grounds, { light: { theme: "studio", directory: "layouts" }, dark: { theme: "night", directory: "layouts-dark" } });
    assert.match(layoutPreviewSamples.subject, /invented/);
    assert.deepEqual(Object.keys(layoutPreviewSamples.layouts), layoutPreviewIndex.records.map((record) => record.id));
    const used = new Set();
    for (const [id, layout] of Object.entries(layoutPreviewSamples.layouts)) {
      const embedded = (layoutPreviews[id].match(/data:image\/jpeg;base64,/g) ?? []).length;
      assert.equal(embedded, layout.photos.length, `${id}: one embedded JPEG per photograph named`);
      assert.equal((darkLayoutPreviews[id].match(/data:image\/jpeg;base64,/g) ?? []).length, embedded, `${id}: the dark preview shows the same photographs`);
      for (const photo of layout.photos) used.add(photo);
    }
    assert.deepEqual(Object.keys(layoutPreviewSamples.photos), [...used].sort());
    const notice = readFileSync(new URL("../PHOTOS.md", import.meta.url), "utf8");
    for (const [id, photo] of Object.entries(layoutPreviewSamples.photos)) {
      assert.ok(["CC0-1.0", "public-domain"].includes(photo.license), id);
      assert.ok(photo.author && photo.page.startsWith("https://"), id);
      assert.ok(notice.includes(`\`${id}\``) && notice.includes(photo.page), `PHOTOS.md lists ${id}`);
    }
    assert.ok(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).files.includes("PHOTOS.md"));
  });

  test("no preview hotlinks a picture or a font: every href is a data URI or a fragment", () => {
    for (const svg of [...Object.values(layoutPreviews), ...Object.values(darkLayoutPreviews)]) {
      for (const [, href] of svg.matchAll(/href="([^"]*)"/g)) assert.match(href, /^(?:data:|#)/);
    }
  });
});
