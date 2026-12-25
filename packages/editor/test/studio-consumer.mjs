// Also copied into the packed consumer. Resolve the exact imports used by both
// sites, with no relative paths into the editor implementation.
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { OpfObjectStudio, OpfStudioPanel } from "@openpresentation/opf-editor/object-studio/react";
import { gallery } from "@openpresentation/gallery";
import { galleryIconSets } from "@openpresentation/gallery/icon-sets";
import { ensureIcons, resolveVariables, validate } from "@openpresentation/opf";
import { contentStudios, inspectObject, mountObjectStudio, mountStudioFinder, mountStudioPanel } from "@openpresentation/opf-editor/object-studio";
import { exportPreferences, searchStudios, studioExamples, studioKinds } from "@openpresentation/opf-editor/studio-catalog";

// The canvas loads the renderer lazily. A Node import alone cannot detect
// missing names in the browser entry, so link the complete browser graph.
for (const entry of ["studio-catalog", "object-studio", "object-studio/react"]) {
  const specifier = "@openpresentation/opf-editor/" + entry;
  const result = await build({
    absWorkingDir: import.meta.dirname,
    entryPoints: [specifier],
    bundle: true, platform: "browser", format: "esm", write: false, metafile: true,
    logOverride: { "ignored-bare-import": "silent" },
  });
  const inputs = Object.keys(result.metafile.inputs).map(file => path.resolve(import.meta.dirname, file));
  const main = fileURLToPath(import.meta.resolve(specifier));
  assert.ok(inputs.includes(main), specifier);
  if (entry === "studio-catalog") {
    // The anonymous directory and server routes should not pull in a canvas,
    // CodeMirror or a renderer to build the navigation.
    for (const file of inputs) {
      assert.equal(path.dirname(file), path.dirname(main), file);
      assert.doesNotMatch(path.basename(file), /^(canvas|object-studio|workspace)\.js$/);
    }
  }
}

// Server rendering must not create an editor or require browser globals.
assert.match(renderToString(createElement(OpfObjectStudio, { kind: "chart" })), /data-opf-object-studio="chart"/);
assert.equal(renderToString(createElement(OpfStudioPanel, { kind: "chart", editor: null })), "<div></div>");
const catalogs = [gallery, galleryIconSets()];
assert.equal(typeof mountObjectStudio, "function");
assert.equal(typeof mountStudioPanel, "function");
assert.equal(typeof mountStudioFinder, "function");
assert.deepEqual(searchStudios().map(item => item.kind).sort(), [...studioKinds].sort());
assert.deepEqual(Object.keys(contentStudios).sort(), [...studioKinds].sort());
const starters = [];
for (const kind of studioKinds) {
  const examples = studioExamples(kind);
  assert.ok(examples.length, kind);
  for (const { label, document } of examples) {
    const id = kind + " / " + label;
    const deck = JSON.parse(JSON.stringify(document));
    await ensureIcons(deck, { catalogs });
    const [target] = contentStudios[kind].objects(deck, 0);
    assert.ok(target, id);
    const view = inspectObject(deck, 0, target, catalogs);
    assert.ok(view.Object !== undefined && view.Settings && view["Resolved design"] && view["Catalog records"], id);
    assert.deepEqual(view["Complete deck"], JSON.parse(JSON.stringify(document)), id);
    const ready = kind === "template" || kind === "variable"
      ? resolveVariables(deck, {}, { examples: true, strict: true }).presentation : deck;
    const report = validate(ready, { catalogs });
    assert.ok(report.valid && !report.counts.warning, id + ": " + JSON.stringify(report.findings));
    starters.push({ id, ready });
  }
}
console.log("Public Studio imports:", studioKinds.length, "adapters and", starters.length, "inspected starters.");

// Exercise the installed renderer and converter in the isolated package check.
if (process.argv.includes("--export-all")) {
  const { loadFonts } = await import("@openpresentation/opf-render/fonts-node");
  const { toPng, toSvg } = await import("@openpresentation/opf-render");
  const { rasterizePptxSvg } = await import("@openpresentation/opf-editor/export");
  const svgRasterizer = (svg, size) => rasterizePptxSvg(svg, size, { converters: { toPng } });
  const { toPptx } = await import("@openpresentation/opf-pptx");
  const { default: JSZip } = await import("jszip");
  const fonts = await loadFonts({ pack: "office", substitutionPolicy: "visual" });
  let slides = 0;
  for (const { id, ready } of starters) {
    try {
      await fonts.ensure(ready, { renderOptions: { catalogs } });
      const svg = toSvg(ready, { fonts, catalogs, text: "paths" });
      assert.equal(svg.length, ready.slides.length);
      const bytes = await toPptx(ready, { fonts, catalogs, strictAssets: true, svgRasterizer, ...exportPreferences(ready) });
      const zip = await JSZip.loadAsync(bytes);
      if (id === "watermark / Orchard stamp") {
        const [vector] = zip.file(/^ppt\/media\/.*\.svg$/);
        const [bitmap] = zip.file(/^ppt\/media\/.*\.png$/);
        assert.match(await vector.async("string"), /<svg\b/);
        const png = await bitmap.async("uint8array");
        assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
      }
      for (const [i, image] of svg.entries()) {
        assert.match(image, /<svg\b/);
        const xml = await zip.file("ppt/slides/slide" + (i + 1) + ".xml").async("string");
        assert.match(xml, /<p:spTree\b/);
        slides++;
      }
    } catch (error) {
      throw new Error("Studio export failed for " + id, { cause: error });
    }
  }
  console.log("Studio exports:", slides, "SVG and PowerPoint slides.");
}
