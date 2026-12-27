#!/usr/bin/env node
// Builds @openpresentation/gallery's dist/ from the catalog records in catalog/ and the layout previews in
// previews/layouts/ (RR-78). The package has no runtime dependency: the records are inlined into dist/index.js and the
// previews into dist/previews.js, and the declarations in src/ are copied next to them.
//
//   node scripts/build.mjs
//
// From 2.0.0 the layouts in catalog/layouts/ are written here (then `npm run rehash` and `npm run previews`); the other
// kinds are the records pptx.gallery published for 1.x. previews/layouts/ is written by scripts/render-previews.mjs.
// The shape of `gallery` is the shape core resolves (`Catalog`): `source` and the eight content kinds, each record keyed
// by id without `$schema`, `id` or `x-*` members.
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalogRoot = path.join(packageRoot, "catalog");
const previewsRoot = path.join(packageRoot, "previews", "layouts");
const darkPreviewsRoot = path.join(packageRoot, "previews", "layouts-dark");
const samplesFile = path.join(packageRoot, "previews", "samples.json");
const dist = path.join(packageRoot, "dist");

export const GALLERY_SOURCE = "https://www.pptx.gallery";

/** The content kinds a document references, in core's `catalogKinds` order, with their catalog/ directory. */
export const CONTENT_KINDS = [
  ["layouts", "layouts"],
  ["themes", "themes"],
  ["colorSchemes", "color-schemes"],
  ["fontSchemes", "font-schemes"],
  ["narratives", "narratives"],
  ["audiences", "audiences"],
  ["purposes", "purposes"],
  ["tones", "tones"],
];
/** The display kinds: picker metadata for engine vocabularies, never referenced by a document. */
export const DISPLAY_KINDS = [
  ["chartTypes", "chart-types"],
  ["languages", "languages"],
  ["socialPlatforms", "social-platforms"],
];

/** LH-14: the icon sets' records in catalog/icon-sets/. */
export const ICON_SETS_DIR = "icon-sets";
/**
 * RR-63: the icon data as plain static files under dist/icons/, read a few icons at a time (`galleryIconSets`, dist/icon-sets.js):
 * `<set>.json` (the set's license, copyright, viewBox, style and every icon name), `<set>/part-<n>.json` (`ICONS_PER_PART` icons by name,
 * in the order of the index: a file per icon made some 20,000 files, which took an install on Windows over two minutes),
 * `<set>.icons.json` (the whole set: the index and every icon, for a host that serves only the set-level files or bundles a set) and
 * `<set>.keywords.json` (the search keywords). A host reads them from the installed package (Node) or serves them (`fetchIcons`).
 */
export const ICON_FILES_DIR = "icons";

/** The icons of one `<set>/part-<n>.json`. The loader reads it from dist/icon-set-ids.js, so the two always agree. */
export const ICONS_PER_PART = 32;
/** An icon name a deck can write after `<set>:`: lowercase letters, digits and hyphens. */
const ICON_NAME = /^[a-z0-9][a-z0-9-]*$/;

/** The files of one icon set under dist/icons/, by path relative to that folder: the index, the whole set, the search keywords and the parts. */
export function iconSetFiles(id, record) {
  const { $schema: _schema, id: _id, icons, keywords, ...meta } = record;
  for (const name of Object.keys(icons)) {
    if (!ICON_NAME.test(name)) throw new Error(`The icon ${id}:${name} is not lowercase letters, digits and hyphens: rename it in scripts/build-icon-sets.mjs.`);
  }
  const index = { ...meta, names: Object.keys(icons) };
  const files = {
    [`${id}.json`]: `${JSON.stringify(index)}\n`,
    [`${id}.icons.json`]: `${JSON.stringify({ ...index, icons })}\n`,
    [`${id}.keywords.json`]: `${JSON.stringify(keywords ?? {})}\n`,
  };
  const entries = Object.entries(icons);
  for (let part = 0; part * ICONS_PER_PART < entries.length; part++) files[`${id}/part-${part}.json`] = `${JSON.stringify(Object.fromEntries(entries.slice(part * ICONS_PER_PART, (part + 1) * ICONS_PER_PART)))}\n`;
  return files;
}

const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));

/** The record a document embeds: no `$schema`, no `id` (the key is the id), no publisher `x-*` members. */
export function embeddedCopy(record) {
  return Object.fromEntries(Object.entries(record).filter(([key]) => key !== "$schema" && key !== "id" && !key.startsWith("x-")));
}

/** Reads catalog/<dir>/index.json and its records in index order. */
export async function readKind(root, dir) {
  const index = await readJson(path.join(root, dir, "index.json"));
  const records = [];
  for (const entry of index.records) records.push(await readJson(path.join(root, dir, entry.file)));
  return { index, records };
}

/** Everything dist/index.js exports, as plain data. */
export async function readCatalog(root = catalogRoot) {
  const keyed = (records) => Object.fromEntries(records.map((record) => [record.id, embeddedCopy(record)]));
  const gallery = { source: GALLERY_SOURCE };
  const display = {};
  const indexes = {};
  for (const [key, dir] of CONTENT_KINDS) {
    const { index, records } = await readKind(root, dir);
    gallery[key] = keyed(records);
    indexes[key] = index;
  }
  for (const [key, dir] of DISPLAY_KINDS) {
    const { index, records } = await readKind(root, dir);
    display[key] = keyed(records);
    indexes[key] = index;
  }
  const { index: iconIndex, records: iconRecords } = await readKind(root, ICON_SETS_DIR);
  indexes.iconSets = iconIndex;
  const manifest = await readJson(path.join(root, "manifest.json"));
  return { gallery, display, indexes, manifest, iconSets: Object.fromEntries(iconRecords.map((record) => [record.id, record])) };
}

const literal = (value) => `JSON.parse(${JSON.stringify(JSON.stringify(value))})`;

export async function build() {
  const pkg = await readJson(path.join(packageRoot, "package.json"));
  const catalogSchema = pkg.opf?.catalogSchema;
  if (!Number.isInteger(catalogSchema)) throw new Error("package.json opf.catalogSchema must be an integer");
  const { gallery, display, indexes, manifest, iconSets } = await readCatalog();
  if (manifest.publisher !== GALLERY_SOURCE) throw new Error(`catalog/manifest.json publisher is ${manifest.publisher}, expected ${GALLERY_SOURCE}`);

  const index = `// Generated by scripts/build.mjs from catalog/. Do not edit by hand.
const data = ${literal({ gallery, display, indexes, manifest })};
// Frozen to the depth core's former defaultCatalog was: the catalog, each kind and each record. A record's nested values
// are not, so an engine that reads them behaves exactly as with that object.
const freeze = (value, depth) => {
  if (depth > 0 && value && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child, depth - 1);
    Object.freeze(value);
  }
  return value;
};
/** The source the gallery is registered under, and the \`source\` of a document's \`catalogs.default\`. */
export const GALLERY_SOURCE = ${JSON.stringify(GALLERY_SOURCE)};
/** The version of core's catalog record schemas these records target (package.json \`opf.catalogSchema\`). */
export const CATALOG_SCHEMA = ${catalogSchema};
/** The pptx.gallery catalog: register it with \`catalogs: [gallery]\` (and \`galleryIconSets()\` of \`@openpresentation/gallery/icon-sets\` for icons). */
export const gallery = freeze(data.gallery, 3);
/** Display metadata for pickers: chart types, languages and social platforms by id. */
export const catalogDisplay = freeze(data.display, 3);
/** Each kind's \`index.json\`: the record summaries and their content hash. */
export const catalogIndexes = freeze(data.indexes, 1);
/** The pptx.gallery commit these records were synced from, and a content hash per kind. */
export const catalogManifest = freeze(data.manifest, 1);
`;

  const readPreviews = async (root) => {
    const index = await readJson(path.join(root, "index.json"));
    const previews = {};
    for (const record of index.records) {
      // The renderer ends each file with a newline; the string keeps the fragment only.
      previews[record.id] = (await readFile(path.join(root, record.file), "utf8")).replace(/\n$/, "");
    }
    return { previews, index };
  };
  const { previews, index: previewIndex } = await readPreviews(previewsRoot);
  const dark = await readPreviews(darkPreviewsRoot);
  const samples = await readJson(samplesFile);
  const previewsJs = `// Generated by scripts/build.mjs from previews/. Do not edit by hand.
const data = ${literal({ previews, index: previewIndex, darkPreviews: dark.previews, darkIndex: dark.index, samples })};
/** The SVG preview of each layout on the default theme (studio, light), keyed by the layout id: a self-contained <svg> element with a 16:9 viewBox. */
export const layoutPreviews = Object.freeze(data.previews);
/** The preview index: the slugs, their files and byte counts. */
export const layoutPreviewIndex = Object.freeze(data.index);
/** The same samples on the dark theme (night), keyed by the layout id. */
export const darkLayoutPreviews = Object.freeze(data.darkPreviews);
/** The index of the dark previews. */
export const darkLayoutPreviewIndex = Object.freeze(data.darkIndex);
/** What the samples are: the invented subject, each ground's theme, and the photographs each layout's sample shows with their license. */
export const layoutPreviewSamples = Object.freeze(data.samples);
/** The id of every layout that ships a preview, sorted. */
export const layoutPreviewSlugs = Object.freeze(Object.keys(data.previews).sort());
/** Whether a preview exists for the layout id. */
export function hasLayoutPreview(slug) {
  return Object.hasOwn(data.previews, slug);
}
/** The SVG preview of a layout id on a ground ("light", the default, or "dark"), or undefined when none ships. */
export function getLayoutPreview(slug, ground = "light") {
  const previews = ground === "dark" ? data.darkPreviews : data.previews;
  return Object.hasOwn(previews, slug) ? previews[slug] : undefined;
}
`;

  // Only files whose bytes change are written, and only stale ones removed, so a build that runs beside another (the
  // CI job builds once and its parallel steps call `build` again) never leaves dist/ empty or half written.
  // RR-63: the icon-set entry is code only (src/icon-sets.js); the data is static files under dist/icons/, read through
  // the entry's `load` (the installed files in Node, `fetchIcons` where a host serves them), so no bundler can pull a whole set in.
  const src = (name) => readFile(path.join(packageRoot, "src", name), "utf8");
  const files = {
    "index.js": index,
    "icon-sets.js": await src("icon-sets.js"),
    "icon-set-ids.js": `// Generated by scripts/build.mjs from catalog/icon-sets/index.json. Do not edit by hand.\n/** The ids of the gallery's icon sets, in catalog order. */\nexport const GALLERY_ICON_SETS = Object.freeze(${JSON.stringify(Object.keys(iconSets))});\n/** The icons of one \`<set>/part-<n>.json\`, in the order of the set's index. */\nexport const ICONS_PER_PART = ${ICONS_PER_PART};\n`,
    "icon-files.js": await src("icon-files.js"),
    "icon-files-node.js": await src("icon-files-node.js"),
    "icon-sets.d.ts": await src("icon-sets.d.ts"),
    "previews.js": previewsJs,
    "index.d.ts": await src("index.d.ts"),
    "previews.d.ts": await src("previews.d.ts"),
  };
  for (const [id, record] of Object.entries(iconSets)) for (const [name, text] of Object.entries(iconSetFiles(id, record))) files[`${ICON_FILES_DIR}/${name}`] = text;
  const wanted = new Set(Object.keys(files));
  // Stale files go, the folders a file needs are made, and nothing outside dist/ is touched.
  const walk = async (dir, prefix = "") => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const name = `${prefix}${entry.name}`;
      if (entry.name.endsWith(".tmp")) continue;
      if (entry.isDirectory()) {
        if ([...wanted].some((file) => file.startsWith(`${name}/`))) await walk(path.join(dir, entry.name), `${name}/`);
        else await rm(path.join(dir, entry.name), { recursive: true, force: true });
      } else if (!wanted.has(name)) await rm(path.join(dir, entry.name), { force: true });
    }
  };
  await mkdir(dist, { recursive: true });
  await walk(dist);
  for (const dir of new Set(Object.keys(files).map((name) => path.dirname(name)))) await mkdir(path.join(dist, dir), { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    const target = path.join(dist, name);
    if (existsSync(target) && (await readFile(target, "utf8")) === text) continue;
    const temporary = `${target}.${process.pid}.tmp`;
    await writeFile(temporary, text);
    await rename(temporary, target);
  }
  const count = Object.values(gallery).reduce((sum, records) => sum + (typeof records === "object" ? Object.keys(records).length : 0), 0);
  return { records: count, previews: previewIndex.records.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { records, previews } = await build();
  process.stdout.write(`Built @openpresentation/gallery: ${records} content records, ${previews} layout previews.\n`);
}
