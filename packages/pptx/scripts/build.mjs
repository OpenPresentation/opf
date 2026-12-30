import { copyFile, mkdir, rm } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const dist = new URL("dist/", root);

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await copyFile(new URL("src/index.js", root), new URL("index.js", dist));
for (const name of ['errors.js', 'input-safety.js']) await copyFile(new URL(`src/${name}`, root), new URL(name, dist));
await copyFile(new URL('src/code-provenance.js', root), new URL('code-provenance.js', dist));
await copyFile(new URL('src/legacy-tags.js', root), new URL('legacy-tags.js', dist));
await copyFile(new URL('src/format-form.js', root), new URL('format-form.js', dist));
await copyFile(new URL('src/metric-provenance.js', root), new URL('metric-provenance.js', dist));
await copyFile(new URL('src/numeral-shapes.js', root), new URL('numeral-shapes.js', dist));
await copyFile(new URL('src/card-provenance.js', root), new URL('card-provenance.js', dist));
await copyFile(new URL('src/surface-provenance.js', root), new URL('surface-provenance.js', dist));
await copyFile(new URL('src/embed-provenance.js', root), new URL('embed-provenance.js', dist));
await copyFile(new URL('src/playback-parts.js', root), new URL('playback-parts.js', dist));
await copyFile(new URL('src/model-parts.js', root), new URL('model-parts.js', dist));
await copyFile(new URL('src/comments.js', root), new URL('comments.js', dist));
await copyFile(new URL('src/locks.js', root), new URL('locks.js', dist));
await copyFile(new URL('src/morph.js', root), new URL('morph.js', dist));
await copyFile(new URL('src/reveals.js', root), new URL('reveals.js', dist));
await copyFile(new URL('src/clip-poster.js', root), new URL('clip-poster.js', dist));
await copyFile(new URL('src/media-provenance.js', root), new URL('media-provenance.js', dist));
await copyFile(new URL('src/heading-provenance.js', root), new URL('heading-provenance.js', dist));
await copyFile(new URL('src/text-provenance.js', root), new URL('text-provenance.js', dist));
await copyFile(new URL('src/native-body.js', root), new URL('native-body.js', dist));
await copyFile(new URL('src/native-latin-slots.js', root), new URL('native-latin-slots.js', dist));
await copyFile(new URL('src/native-text-fragments.js', root), new URL('native-text-fragments.js', dist));
await copyFile(new URL('src/native-scalar-fragments.js', root), new URL('native-scalar-fragments.js', dist));
await copyFile(new URL('src/rich-heading.js', root), new URL('rich-heading.js', dist));
await copyFile(new URL('src/timeline-provenance.js', root), new URL('timeline-provenance.js', dist));
await copyFile(new URL('src/quote-provenance.js', root), new URL('quote-provenance.js', dist));
await copyFile(new URL('src/names-import.js', root), new URL('names-import.js', dist));
await copyFile(new URL('src/furniture-provenance.js', root), new URL('furniture-provenance.js', dist));
await copyFile(new URL('src/annotation-export.js', root), new URL('annotation-export.js', dist));
await copyFile(new URL('src/annotation-provenance.js', root), new URL('annotation-provenance.js', dist));
await copyFile(new URL('src/document-provenance.js', root), new URL('document-provenance.js', dist));
await copyFile(new URL('src/content-topology.js', root), new URL('content-topology.js', dist));
await copyFile(new URL('src/source-run-styles.js', root), new URL('source-run-styles.js', dist));
await copyFile(new URL('src/run-colors.js', root), new URL('run-colors.js', dist));
await copyFile(new URL('src/sections.js', root), new URL('sections.js', dist));
await copyFile(new URL('src/furniture-fields.js', root), new URL('furniture-fields.js', dist));
await copyFile(new URL('src/native-furniture.js', root), new URL('native-furniture.js', dist));
await copyFile(new URL('src/native-footer-classification.js', root), new URL('native-footer-classification.js', dist));
await copyFile(new URL('src/master-furniture.js', root), new URL('master-furniture.js', dist));
await copyFile(new URL('src/master-decoration.js', root), new URL('master-decoration.js', dist));
await copyFile(new URL('src/background-drawing.js', root), new URL('background-drawing.js', dist));
await copyFile(new URL('src/plain-characters-import.js', root), new URL('plain-characters-import.js', dist));
for (const name of ['template-export.js', 'template-import.js', 'template-layouts.js', 'template-probe.js']) await copyFile(new URL(`src/${name}`, root), new URL(name, dist));
await copyFile(new URL('src/chart-workbook.js', root), new URL('chart-workbook.js', dist));
await copyFile(new URL('src/chart-types.js', root), new URL('chart-types.js', dist));
await copyFile(new URL('src/chartex.js', root), new URL('chartex.js', dist));
await copyFile(new URL('src/chart-options.js', root), new URL('chart-options.js', dist));
await copyFile(new URL('src/frame-alt.js', root), new URL('frame-alt.js', dist));
await copyFile(new URL('src/default-alt.js', root), new URL('default-alt.js', dist));
await copyFile(new URL('src/layout-names.js', root), new URL('layout-names.js', dist));
await copyFile(new URL('src/chart-data.js', root), new URL('chart-data.js', dist));
await copyFile(new URL('src/chart-highlight.js', root), new URL('chart-highlight.js', dist));
await copyFile(new URL('src/chart-xy.js', root), new URL('chart-xy.js', dist));
await copyFile(new URL('src/chart-stock.js', root), new URL('chart-stock.js', dist));
await copyFile(new URL('src/chart-error-bars.js', root), new URL('chart-error-bars.js', dist));
await copyFile(new URL('src/chart-form.js', root), new URL('chart-form.js', dist));
await copyFile(new URL('src/chart-style.js', root), new URL('chart-style.js', dist));
await copyFile(new URL('src/chart-pictogram.js', root), new URL('chart-pictogram.js', dist));
await copyFile(new URL('src/chart-radial.js', root), new URL('chart-radial.js', dist));
await copyFile(new URL('src/builtin-table-styles.js', root), new URL('builtin-table-styles.js', dist));
await copyFile(new URL('src/chart-foreign.js', root), new URL('chart-foreign.js', dist));
await copyFile(new URL('src/chart-point-series.js', root), new URL('chart-point-series.js', dist));
await copyFile(new URL('src/chart-pictures.js', root), new URL('chart-pictures.js', dist));
// opf#509: equations.
await copyFile(new URL('src/math.js', root), new URL('math.js', dist));
await copyFile(new URL('src/chart-layer.js', root), new URL('chart-layer.js', dist));
await copyFile(new URL('src/chart-direct-labels.js', root), new URL('chart-direct-labels.js', dist));
await copyFile(new URL('src/chart-overlays.js', root), new URL('chart-overlays.js', dist));
await copyFile(new URL('src/chart-marks.js', root), new URL('chart-marks.js', dist));
await copyFile(new URL('src/chart-references.js', root), new URL('chart-references.js', dist));
await copyFile(new URL('src/step-badges.js', root), new URL('step-badges.js', dist));
await copyFile(new URL('src/smart-art.js', root), new URL('smart-art.js', dist));
await copyFile(new URL('src/preview-region.js', root), new URL('preview-region.js', dist));
await copyFile(new URL('src/map-chart.js', root), new URL('map-chart.js', dist));
await copyFile(new URL('src/smart-art-layouts.js', root), new URL('smart-art-layouts.js', dist));
await copyFile(new URL('src/smart-art-import.js', root), new URL('smart-art-import.js', dist));
await copyFile(new URL('src/icons.js', root), new URL('icons.js', dist));
await copyFile(new URL('src/title-rule.js', root), new URL('title-rule.js', dist));
await copyFile(new URL('src/shape-blocks.js', root), new URL('shape-blocks.js', dist));
await copyFile(new URL('src/slide-links.js', root), new URL('slide-links.js', dist));
await copyFile(new URL('src/shape-import.js', root), new URL('shape-import.js', dist));
await copyFile(new URL('src/shape-restore.js', root), new URL('shape-restore.js', dist));
await copyFile(new URL('src/entry-ids.js', root), new URL('entry-ids.js', dist));
await copyFile(new URL('src/undrawn-icons.js', root), new URL('undrawn-icons.js', dist));
await copyFile(new URL('src/connectors.js', root), new URL('connectors.js', dist));
await copyFile(new URL('src/overlay-groups.js', root), new URL('overlay-groups.js', dist));
await copyFile(new URL('src/chart-scheme-colors.js', root), new URL('chart-scheme-colors.js', dist));
await copyFile(new URL('src/chart-order.js', root), new URL('chart-order.js', dist));
await copyFile(new URL('src/chart-look.js', root), new URL('chart-look.js', dist));
await copyFile(new URL('src/chart-lone-points.js', root), new URL('chart-lone-points.js', dist));
await copyFile(new URL('src/chart-fallback.js', root), new URL('chart-fallback.js', dist));
await copyFile(new URL('src/data-provenance.js', root), new URL('data-provenance.js', dist));
await copyFile(new URL("src/index.d.ts", root), new URL("index.d.ts", dist));
await copyFile(new URL("src/image-geometry.js", root), new URL("image-geometry.js", dist));
await copyFile(new URL('src/image-provenance.js', root), new URL('image-provenance.js', dist));
await copyFile(new URL('src/image-callout-provenance.js', root), new URL('image-callout-provenance.js', dist));
await copyFile(new URL('src/media-dedupe.js', root), new URL('media-dedupe.js', dist));
await copyFile(new URL('src/watermark-provenance.js', root), new URL('watermark-provenance.js', dist));
await copyFile(new URL('src/logo-provenance.js', root), new URL('logo-provenance.js', dist));
await copyFile(new URL('src/svg-image.js', root), new URL('svg-image.js', dist));
await copyFile(new URL('src/diagram-provenance.js', root), new URL('diagram-provenance.js', dist));
await copyFile(new URL('src/diagram-shapes.js', root), new URL('diagram-shapes.js', dist));
await copyFile(new URL('src/master-themes.js', root), new URL('master-themes.js', dist));
for (const name of ['image-fallback-node.js', 'image-fallback-browser.js']) {
  await copyFile(new URL(`src/${name}`, root), new URL(name, dist));
}

await copyFile(new URL('src/background.js', root), new URL('background.js', dist));
await copyFile(new URL('src/background-import.js', root), new URL('background-import.js', dist));
await copyFile(new URL('src/image-import.js', root), new URL('image-import.js', dist));
await copyFile(new URL('src/import-signals.js', root), new URL('import-signals.js', dist));
for (const name of ['source-arrangement.js', 'source-formatting.js', 'floating-text.js']) await copyFile(new URL(`src/${name}`, root), new URL(name, dist));

await copyFile(new URL('src/table-import.js', root), new URL('table-import.js', dist));
for (const name of ['native-text-style.js', 'native-autofit.js', 'body-text-import.js', 'font-weights.js']) await copyFile(new URL(`src/${name}`, root), new URL(name, dist));
await copyFile(new URL('src/table-cell-import.js', root), new URL('table-cell-import.js', dist));
await copyFile(new URL('src/table-border-import.js', root), new URL('table-border-import.js', dist));
await copyFile(new URL('src/color-ref.js', root), new URL('color-ref.js', dist));
await copyFile(new URL('src/format-check.js', root), new URL('format-check.js', dist));
await copyFile(new URL('src/theme-colors.js', root), new URL('theme-colors.js', dist));
await copyFile(new URL('src/color-map-follow.js', root), new URL('color-map-follow.js', dist));
await copyFile(new URL('src/typeface-inventory.js', root), new URL('typeface-inventory.js', dist));
await copyFile(new URL('src/package-fonts.js', root), new URL('package-fonts.js', dist));
await copyFile(new URL('src/safe-typefaces.js', root), new URL('safe-typefaces.js', dist));
await copyFile(new URL('src/theme-font-references.js', root), new URL('theme-font-references.js', dist));
await copyFile(new URL('src/picture-slides.js', root), new URL('picture-slides.js', dist));
await copyFile(new URL('src/script-fonts.js', root), new URL('script-fonts.js', dist));
await copyFile(new URL('src/native-language-provenance.js', root), new URL('native-language-provenance.js', dist));
await copyFile(new URL('src/numbered-list.js', root), new URL('numbered-list.js', dist));
await copyFile(new URL('src/generated-text.js', root), new URL('generated-text.js', dist));
await copyFile(new URL('src/line-mark.js', root), new URL('line-mark.js', dist));

// SH-03: the shape effects (a:effectLst), kept on their own line so other work on the list above does not collide.
await copyFile(new URL('src/effects.js', root), new URL('effects.js', dist));
// FR-07: bands on value axes and the bullet chart, kept on their own line so other work on the lists above does not collide.
await copyFile(new URL('src/chart-bands.js', root), new URL('chart-bands.js', dist));

// NT-09: the option set each `reader` stands for, on its own line for the same reason.
await copyFile(new URL('src/reader-options.js', root), new URL('reader-options.js', dist));

// DD-30: the open fonts a PPTX embeds (embedFonts: "open"), on its own line for the same reason.
await copyFile(new URL('src/embed-fonts.js', root), new URL('embed-fonts.js', dist));


// The package writer and the writers of its charts, workbooks, tables, shapes and pictures, on their own line for the same reason.
for (const name of ['chart-writer.js', 'chart-workbook-writer.js', 'xml-text.js', 'text-writer.js', 'table-writer.js', 'table-styles.js', 'shape-writer.js', 'picture-writer.js', 'package-parts.js', 'package-writer.js']) await copyFile(new URL(`src/${name}`, root), new URL(name, dist));

// The XML parser that every reader of a file shares.
await copyFile(new URL('src/xml.js', root), new URL('xml.js', dist));
