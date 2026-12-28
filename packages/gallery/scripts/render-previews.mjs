#!/usr/bin/env node
// Renders the layout previews of @openpresentation/gallery/previews: for each layout of catalog/layouts/ its sample slide
// (scripts/editorial-previews.mjs) on two grounds, drawn by the @openpresentation/opf-render (and its
// @openpresentation/opf) this repository pins in devDependencies.
//
//   previews/layouts/<id>.svg, index.json        the sample on the default theme, studio (light)
//   previews/layouts-dark/<id>.svg, index.json   the same sample on the dark theme, night
//   previews/samples.json                        the subject, each ground's theme, and the photographs each sample shows
//   PHOTOS.md                                    those photographs with their author, source and license
//
//   node scripts/render-previews.mjs            write them
//   node scripts/render-previews.mjs --check    fail when a committed file is not what the pinned renderer draws
//
// The dark ground is the night theme and not a variant of studio: studio's dark variant (ink) is one slide's ground inside a
// light deck (its cover and closing already use it), while night is a whole dark theme with its own roles for the cover,
// the section and the statement, so every layout shows what a dark deck gives it.
//
// The text is laid out with the bundled faces' real measurements (opf-render's loadFonts, office pack, no system fonts), as `opf convert`, the
// MCP viewer and the editor lay it out, and the SVG names the fonts without embedding them; so it is the same on every OS. A photograph is
// embedded as a small JPEG data URI (scripts/sample-photos/). Regenerate the previews whenever a layout record, a theme the
// samples use, the sample content or the renderer pin changes.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readCatalog } from "./build.mjs";
import { SAMPLE_SUBJECT, SAMPLE_THEMES, editorialDeck, samplePhotoRecord, samplePhotos } from "./editorial-previews.mjs";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const previewsRoot = path.join(packageRoot, "previews");
/** The folder of each ground's previews under previews/. */
export const PREVIEW_GROUNDS = Object.freeze({ light: "layouts", dark: "layouts-dark" });
const SAMPLES_FILE = "samples.json";
const PHOTOS_FILE = "PHOTOS.md";

/**
 * The renderer that draws the previews. The gallery package has no workspace dependency (plan section 1): `opf-render` and
 * `opf` resolve from the repository root's devDependencies, which Node's lookup reaches from this package directory.
 */
async function loadEngines() {
  const require = createRequire(path.join(packageRoot, "package.json"));
  const { toSvg } = await import(pathToFileURL(require.resolve("@openpresentation/opf-render")).href);
  const { ensureIcons } = await import(pathToFileURL(require.resolve("@openpresentation/opf")).href);
  const { loadFonts } = await import(pathToFileURL(require.resolve("@openpresentation/opf-render/fonts-node")).href);
  const version = (name) => JSON.parse(readFileSync(require.resolve(`${name}/package.json`), "utf8")).version;
  return { toSvg, ensureIcons, loadFonts, versions: { core: version("@openpresentation/opf"), render: version("@openpresentation/opf-render") } };
}

export const PREVIEW_INDEX_SCHEMA = "https://openpresentation.org/schema/opf-layout-preview-index/v1";

/**
 * The catalogs the samples are drawn with: the gallery's records and its icon sets, both read from catalog/ (the built
 * package registers the icon sets with `galleryIconSets()`; here each set is a loader over its record, so the previews need no dist/).
 */
export async function previewCatalogs() {
  const { gallery, iconSets } = await readCatalog();
  const loaders = Object.fromEntries(Object.entries(iconSets).map(([id, record]) => {
    const { $schema: _schema, id: _id, icons, keywords: _keywords, ...meta } = record;
    const set = { ...meta, names: Object.keys(icons), icons };
    return [id, async () => set];
  }));
  return { gallery, catalogs: [gallery, { source: gallery.source, iconSets: loaders }] };
}

/** The preview of every layout of the catalog on each ground, in catalog order: { light: [{ id, file, svg }], dark: [...] }. */
export async function renderPreviews() {
  const { gallery, catalogs } = await previewCatalogs();
  const { toSvg, ensureIcons, loadFonts, versions } = await loadEngines();
  const previews = {};
  for (const ground of Object.keys(PREVIEW_GROUNDS)) {
    // One fonts handle per ground: each theme has its own faces.
    const fonts = await loadFonts({ pack: "office", substitutionPolicy: "visual" });
    previews[ground] = [];
    for (const [id, record] of Object.entries(gallery.layouts)) {
      const deck = editorialDeck(id, record, { ground });
      await fonts.ensure(deck, { catalogs });
      await ensureIcons(deck, { catalogs });
      // Measurement only: the faces are not embedded, so a preview without a photograph stays a few KB.
      const [svg] = toSvg(deck, { catalogs, fonts: { textMeasurement: fonts.textMeasurement } });
      previews[ground].push({ id, file: `${id}.svg`, svg: `${svg.trimEnd()}\n` });
    }
  }
  return { previews, versions, layouts: Object.keys(gallery.layouts) };
}

export function previewIndex(previews, ground = "light") {
  return {
    $schema: PREVIEW_INDEX_SCHEMA,
    version: "2",
    description: `One SVG preview per layout of the catalog, keyed by the layout id, in catalog order: the layout's sample slide (scripts/editorial-previews.mjs) on the ${SAMPLE_THEMES[ground]} theme (${ground}), drawn by the @openpresentation/opf-render this package pins with nothing set but the theme and the layout. The content is invented: ${SAMPLE_SUBJECT}. ${ground === "light" ? "../layouts-dark/ holds the same samples on the dark theme" : "../layouts/ holds the same samples on the default theme"}, and ../samples.json names the photographs each sample shows. Each preview is a self-contained <svg> element with a 16:9 viewBox; scale it to any thumbnail. Written by scripts/render-previews.mjs; never edit by hand.`,
    records: previews.map(({ id, file, svg }) => ({ id, file, bytes: Buffer.byteLength(svg, "utf8") })),
  };
}

/** previews/samples.json: what the samples are, each ground's theme and folder, and the photographs each sample shows. */
export function sampleInfo(layouts) {
  const byLayout = Object.fromEntries(layouts.map((id) => [id, { photos: samplePhotos(id) }]));
  const used = [...new Set(layouts.flatMap((id) => byLayout[id].photos))].sort();
  return {
    description: "The sample slides of the layout previews. Written by scripts/render-previews.mjs; never edit by hand.",
    subject: SAMPLE_SUBJECT,
    grounds: Object.fromEntries(Object.entries(PREVIEW_GROUNDS).map(([ground, directory]) => [ground, { theme: SAMPLE_THEMES[ground], directory }])),
    layouts: byLayout,
    photos: Object.fromEntries(used.map((id) => {
      const { license, licenseBasis, author, source, page } = samplePhotoRecord(id);
      return [id, { license, licenseBasis, author, source, page }];
    })),
  };
}

/** PHOTOS.md: the photographs in the previews, with their author, source and license (from packages/photos' manifest). */
export function photosNotice(info) {
  const rows = Object.entries(info.photos).map(([id, photo]) => {
    const layouts = Object.entries(info.layouts).filter(([, layout]) => layout.photos.includes(id)).map(([layout]) => `\`${layout}\``).join(", ");
    return `| \`${id}\` | ${layouts} | ${photo.author} | [${photo.source}](${photo.page}) | ${photo.license} | ${photo.licenseBasis} |`;
  });
  return [
    "# Photographs in the layout previews",
    "",
    "Written by scripts/render-previews.mjs (do not edit it by hand).",
    "",
    "The layout previews of `@openpresentation/gallery/previews` embed small copies (at most 640 px on the long side) of these photographs from OPF's default photograph set (`packages/photos` of OpenPresentation/opf). Each one is CC0-1.0 or in the public domain as a work of the United States federal government, so none needs a credit; the author and the source page are kept here all the same. The photographs are not under this package's MIT License: each keeps the status below. `layoutPreviewSamples` names the photographs of each preview.",
    "",
    "| Photograph | Previews | Author | Source | License | Basis |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");
}

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

export async function main(argv = process.argv.slice(2)) {
  const { previews, versions, layouts } = await renderPreviews();
  const info = sampleInfo(layouts);
  // Every file the builder owns, by path relative to the package root.
  const expected = new Map([[`previews/${SAMPLES_FILE}`, json(info)], [PHOTOS_FILE, photosNotice(info)]]);
  for (const [ground, directory] of Object.entries(PREVIEW_GROUNDS)) {
    for (const { file, svg } of previews[ground]) expected.set(`previews/${directory}/${file}`, svg);
    expected.set(`previews/${directory}/index.json`, json(previewIndex(previews[ground], ground)));
  }
  const owned = () => {
    const found = [];
    if (existsSync(previewsRoot)) for (const entry of readdirSync(previewsRoot, { withFileTypes: true })) {
      if (entry.isDirectory()) for (const name of readdirSync(path.join(previewsRoot, entry.name))) found.push(`previews/${entry.name}/${name}`);
      else found.push(`previews/${entry.name}`);
    }
    return found;
  };
  const count = previews.light.length;
  if (argv.includes("--check")) {
    const problems = [];
    for (const [file, text] of expected) {
      const target = path.join(packageRoot, file);
      if (!existsSync(target)) problems.push(`${file}: missing`);
      else if (readFileSync(target, "utf8") !== text) problems.push(`${file}: differs from what opf-render ${versions.render} draws`);
    }
    for (const file of owned()) if (!expected.has(file)) problems.push(`${file}: no layout has this preview`);
    if (problems.length) throw new Error(`The layout previews are stale; run \`npm run previews\`:\n${problems.join("\n")}`);
    process.stdout.write(`${count} layout previews on ${Object.keys(PREVIEW_GROUNDS).length} grounds match opf-render ${versions.render} with core ${versions.core}.\n`);
    return;
  }
  for (const file of owned()) if (!expected.has(file)) rmSync(path.join(packageRoot, file), { recursive: true, force: true });
  for (const [file, text] of expected) {
    mkdirSync(path.dirname(path.join(packageRoot, file)), { recursive: true });
    writeFileSync(path.join(packageRoot, file), text);
  }
  process.stdout.write(`Wrote ${count} layout previews on ${Object.keys(PREVIEW_GROUNDS).length} grounds (opf-render ${versions.render}, core ${versions.core}).\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`${error.stack ?? error}\n`);
    process.exitCode = 1;
  });
}
