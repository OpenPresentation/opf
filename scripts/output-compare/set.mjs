// The slide set of the output comparison (docs/output-comparison.md): reads cases.json and turns every slide into one
// prepared drawing that all engines get. Nothing here opens a browser.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, "../..");
/** What the plan asks the set to cover; every category has at least one control. */
export const CATEGORIES = Object.freeze([
  "page-size", "tight-text", "mixed-scripts", "markers", "small-caps", "emoji", "tables", "chart-labels", "transparent-effects", "nested-images", "cropping", "gradients",
]);
const MEDIA = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp" };

export const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const plainText = (value) => (typeof value === "string" ? value : Array.isArray(value) ? value.map(plainText).join("") : (value?.text ?? ""));

/** The cases, checked: unique ids, known categories, a control in each, and the slide each one names. */
export function loadCases(file = path.join(here, "cases.json")) {
  const { cases } = JSON.parse(readFileSync(file, "utf8"));
  const seen = new Set();
  for (const entry of cases) {
    if (seen.has(entry.id)) throw new Error(`cases.json lists ${entry.id} twice`);
    seen.add(entry.id);
    if (!CATEGORIES.includes(entry.category)) throw new Error(`${entry.id}: unknown category ${entry.category}`);
    const slide = readDeck(entry.deck).slides[entry.slide - 1];
    const title = plainText(slide?.title).slice(0, entry.title.length);
    if (!slide || title !== entry.title) throw new Error(`${entry.id}: slide ${entry.slide} of ${entry.deck} is "${title}", not "${entry.title}"`);
  }
  for (const category of CATEGORIES) {
    if (!cases.some((entry) => entry.category === category && entry.control)) throw new Error(`cases.json has no control for ${category}`);
    if (!cases.some((entry) => entry.category === category && !entry.control)) throw new Error(`cases.json has only a control for ${category}`);
  }
  return cases;
}

/** A deck with its local pictures inlined, so every engine draws the same bytes and none reads a file. */
export function readDeck(file) {
  const directory = path.dirname(path.join(root, file));
  return JSON.parse(readFileSync(path.join(root, file), "utf8"), (_key, value) => {
    if (typeof value !== "string" || !/^\.{0,2}\/?assets\/[\w./-]+$/u.test(value)) return value;
    const asset = path.resolve(directory, value);
    const type = MEDIA[path.extname(asset).toLowerCase()];
    return type && existsSync(asset) ? `data:${type};base64,${readFileSync(asset).toString("base64")}` : value;
  });
}

const engine = (file) => import(pathToFileURL(path.join(root, file)).href);

/**
 * Draws every case once: { ...case, svg, textless, width, height, fontFiles, families, geometry }.
 * `textless` is the same drawing with its text hidden; the difference of the two pictures is the ink of the text,
 * whatever is behind it.
 */
export async function prepareCases(cases) {
  const { gallery } = await engine("packages/gallery/dist/index.js");
  const { toSvg } = await engine("packages/render/dist/index.js");
  const { loadFonts } = await engine("packages/render/dist/fonts-node.js");
  const { parseXml } = await engine("packages/render/dist/pdf-xml.js");
  const { drawingGeometry } = await import("./geometry.mjs");
  const drawn = new Map();
  for (const file of new Set(cases.map((entry) => entry.deck))) {
    const deck = readDeck(file);
    const fonts = await loadFonts({ pack: "office", substitutionPolicy: "visual", scripts: "auto", presentation: deck, embedScriptFonts: true });
    drawn.set(file, { fonts, svgs: toSvg(deck, { fonts, trace: true, catalogs: [gallery] }) });
  }
  return cases.map((entry) => {
    const { fonts, svgs } = drawn.get(entry.deck);
    return prepared(entry, svgs[entry.slide - 1], fonts.fontFiles, (svg) => drawingGeometry(parseXml(svg)));
  });
}

/** One prepared drawing from its SVG (a seeded fault changes the SVG and comes back through here). */
export function prepared(entry, svg, fontFiles, readGeometry) {
  const geometry = readGeometry(svg);
  const families = [...new Set([...svg.matchAll(/@font-face\{font-family:"([^"]+)";font-weight:(\d+);font-style:(\w+)/gu)].map((match) => `${match[1]} ${match[2]}${match[3] === "normal" ? "" : ` ${match[3]}`}`))].sort();
  return { ...entry, svg, textless: hideText(svg), width: geometry.width, height: geometry.height, fontFiles, families, geometry, readGeometry };
}

export const hideText = (svg) => svg.replace(/<text\b/gu, '<text visibility="hidden"');

/** The drawing without its embedded fonts and license notes: what a changed layout changes. */
export const drawingOnly = (svg) => svg.replace(/<style>@font-face[\s\S]*?<\/style>/gu, "").replace(/<metadata>[\s\S]*?<\/metadata>/gu, "");
