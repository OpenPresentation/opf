#!/usr/bin/env node
// LH-14: writes the icon-set records of catalog/icon-sets/ from the pinned npm packages (devDependencies of this package), so
// nobody edits them by hand:
//
//   node scripts/build-icon-sets.mjs            write catalog/icon-sets/<id>.json and index.json, then run `npm run rehash`
//   node scripts/build-icon-sets.mjs --check    fail when the records differ from what the pinned packages give
//
// Each set is one record (spec/schemas/icon-set.schema.json): its license, copyright, version and source, the one viewBox and
// style its icons share, and each icon as SVG path data. Every element of an icon (path, circle, ellipse, rect, line, polyline,
// polygon) becomes path commands here, so engines read one form: a string is the path a stroke icon strokes, `{ stroke, fill }`
// separates the parts the source fills (`fill="currentColor"`; also stroked unless `stroke="none"`). An invisible element (stroke
// and fill both none: Tabler's 24 x 24 bounding box) is dropped. `keywords` are the source package's search keywords.
import { readFile, readdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Turns outlines (nonzeroPath); its core build draws nothing and needs no canvas.
const paper = createRequire(import.meta.url)("paper/dist/paper-core.js");
paper.setup([48, 48]);

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outRoot = path.join(packageRoot, "catalog", "icon-sets");
const SCHEMA = "https://openpresentation.org/schema/opf-icon-set/v1";
const NOTICES = "THIRD-PARTY-NOTICES.md";

/** THIRD-PARTY-NOTICES.md: each bundled set's source, version, license and full license text, as each license asks. */
function notices(sets) {
  const fence = "```";
  const sections = sets.map((set) =>
    [
      `## ${set.name} (\`${set.id}\`)`,
      "",
      `- Package: [${set.package}](https://www.npmjs.com/package/${set.package}) ${set.version}`,
      `- Homepage: ${set.homepage}`,
      `- License: ${set.license}`,
      `- ${set.copyright}`,
      "",
      `${fence}text`,
      set.licenseText,
      fence,
      "",
    ].join("\n"),
  );
  const intro =
    "@openpresentation/gallery is MIT (LICENSE). It bundles these icon sets, generated from their npm packages by scripts/build-icon-sets.mjs, which writes this file (do not edit it by hand). Each record in catalog/icon-sets/ also carries its license, copyright and license text.";
  return `# Third-party notices\n\n${intro}\n\n${sections.join("\n")}`;
}

const n = (value) => {
  const rounded = Math.round(Number(value) * 1000) / 1000;
  return String(Object.is(rounded, -0) ? 0 : rounded);
};

/** Path data for one SVG shape element, as a browser draws it (SVG 2 basic shapes). */
export function elementPath(name, attributes) {
  const a = (key) => Number(attributes[key] ?? 0);
  // The first moveto of a path is absolute even when written "m" (its implicit pairs after it stay relative lines); the parts of an icon
  // are joined into one path, where a leading "m" would move relative to the end of the part before, so it is written "M x y l".
  if (name === "path") {
    const d = String(attributes.d ?? "").trim();
    const first = /^m\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*,?\s*/.exec(d);
    if (!first) return d;
    const rest = d.slice(first[0].length);
    return `M${first[1]} ${first[2]}${/^[+-.\d]/.test(rest) ? "l" : ""}${rest}`;
  }
  if (name === "line") return `M${n(a("x1"))} ${n(a("y1"))}L${n(a("x2"))} ${n(a("y2"))}`;
  if (name === "polyline" || name === "polygon") {
    const values = String(attributes.points ?? "").trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (values.length < 4) return "";
    const points = [];
    for (let index = 0; index + 1 < values.length; index += 2) points.push(`${n(values[index])} ${n(values[index + 1])}`);
    return `M${points.join("L")}${name === "polygon" ? "Z" : ""}`;
  }
  if (name === "circle" || name === "ellipse") {
    const cx = a("cx"), cy = a("cy"), rx = name === "circle" ? a("r") : a("rx"), ry = name === "circle" ? a("r") : a("ry");
    if (!(rx > 0 && ry > 0)) return "";
    return `M${n(cx - rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx + rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx - rx)} ${n(cy)}Z`;
  }
  if (name === "rect") {
    const x = a("x"), y = a("y"), width = a("width"), height = a("height");
    if (!(width > 0 && height > 0)) return "";
    // SVG 2: a missing rx takes ry and the other way round; each is at most half its side.
    let rx = attributes.rx === undefined ? attributes.ry : attributes.rx, ry = attributes.ry === undefined ? attributes.rx : attributes.ry;
    rx = Math.min(Math.max(0, Number(rx ?? 0)), width / 2);
    ry = Math.min(Math.max(0, Number(ry ?? 0)), height / 2);
    if (!rx || !ry) return `M${n(x)} ${n(y)}H${n(x + width)}V${n(y + height)}H${n(x)}Z`;
    const arc = (dx, dy) => `A${n(rx)} ${n(ry)} 0 0 1 ${n(dx)} ${n(dy)}`;
    return `M${n(x + rx)} ${n(y)}H${n(x + width - rx)}${arc(x + width, y + ry)}V${n(y + height - ry)}${arc(x + width - rx, y + height)}H${n(x + rx)}${arc(x, y + height - ry)}V${n(y + ry)}${arc(x + rx, y)}Z`;
  }
  throw new Error(`An icon element <${name}> is not a shape this script converts.`);
}

/** One icon's nodes ([name, attributes] pairs, as the packages' node JSON lists them) as its path data. */
export function iconPaths(nodes) {
  const stroke = [], fill = [];
  for (const [name, attributes] of nodes) {
    const filled = attributes.fill !== undefined && attributes.fill !== "none";
    const stroked = attributes.stroke !== "none";
    if (!filled && !stroked) continue;
    const d = elementPath(name, attributes);
    if (!d) continue;
    if (stroked) stroke.push(d);
    if (filled) fill.push(d);
  }
  if (!fill.length) return stroke.join("");
  return { ...(stroke.length ? { stroke: stroke.join("") } : {}), fill: fill.join("") };
}

const readPackage = async (name) => {
  // The devDependency in this package's node_modules: @tabler/icons's exports map publishes neither a main entry nor package.json.
  const manifest = path.join(packageRoot, "node_modules", ...name.split("/"), "package.json");
  return { root: path.dirname(manifest), pkg: JSON.parse(await readFile(manifest, "utf8")) };
};
const license = async (root) => (await readFile(path.join(root, "LICENSE"), "utf8")).replace(/\r\n/g, "\n").trim();
/** The license's copyright lines, joined: the notice the license asks every copy to keep. */
const copyrightOf = (text) =>
  text
    .split("\n")
    .filter((line) => /^Copyright \(c\)/i.test(line.trim()))
    .map((line) => line.trim())
    .join("; ");
const sortedKeys = (object) => Object.fromEntries(Object.keys(object).sort().map((key) => [key, object[key]]));

/**
 * Lucide's former names: lucide-static ships a `icons/<name>.svg` for every alias beside the canonical icons that `icon-nodes.json` lists.
 * An alias file draws the same shapes as the icon it stands for, so its current name is the one canonical icon with identical markup
 * (every alias of the pinned version matches exactly one). Written to the record as `renamed`, never as an icon: OPF has one name each.
 */
async function lucideRenames(root, nodes) {
  const body = (svg) => svg.replace(/<!--[\s\S]*?-->/g, "").replace(/<svg[\s\S]*?>/, "").replace("</svg>", "").replace(/\s+/g, "");
  const canonical = new Map();
  for (const name of Object.keys(nodes)) {
    const markup = body(await readFile(path.join(root, "icons", `${name}.svg`), "utf8"));
    canonical.set(markup, [...(canonical.get(markup) ?? []), name]);
  }
  const renamed = {};
  for (const file of (await readdir(path.join(root, "icons"))).sort()) {
    const alias = file.replace(/\.svg$/, "");
    if (!file.endsWith(".svg") || Object.hasOwn(nodes, alias)) continue;
    const current = canonical.get(body(await readFile(path.join(root, "icons", file), "utf8")));
    if (current?.length !== 1) throw new Error(`The Lucide alias ${alias} matches ${current?.length ?? 0} icons: cannot say which it was renamed to.`);
    renamed[alias] = current[0];
  }
  return renamed;
}

async function lucide() {
  const { root, pkg } = await readPackage("lucide-static");
  const nodes = JSON.parse(await readFile(path.join(root, "icon-nodes.json"), "utf8"));
  const tags = JSON.parse(await readFile(path.join(root, "tags.json"), "utf8"));
  const icons = {}, keywords = {};
  for (const name of Object.keys(nodes).sort()) {
    icons[name] = iconPaths(nodes[name]);
    if (Array.isArray(tags[name]) && tags[name].length) keywords[name] = tags[name];
  }
  return {
    $schema: SCHEMA, id: "lucide", name: "Lucide", summary: "Clean, consistent outline icons on a 24 px grid with 2 px strokes; the default set.",
    version: pkg.version, package: pkg.name, homepage: "https://lucide.dev", license: pkg.license,
    copyright: copyrightOf(await license(root)),
    licenseText: await license(root),
    viewBox: [0, 0, 24, 24], style: "stroke", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round",
    renamed: await lucideRenames(root, nodes),
    icons, keywords,
  };
}

async function tabler() {
  const { root, pkg } = await readPackage("@tabler/icons");
  const nodes = JSON.parse(await readFile(path.join(root, "tabler-nodes-outline.json"), "utf8"));
  const meta = JSON.parse(await readFile(path.join(root, "icons.json"), "utf8"));
  const icons = {}, keywords = {};
  for (const name of Object.keys(nodes).sort()) {
    icons[name] = iconPaths(nodes[name]);
    const entry = meta[name];
    const words = [...new Set([...(entry?.category ? [String(entry.category).toLowerCase()] : []), ...(Array.isArray(entry?.tags) ? entry.tags.map(String) : [])])];
    if (words.length) keywords[name] = words;
  }
  return {
    $schema: SCHEMA, id: "tabler", name: "Tabler outline", summary: "Tabler's outline icons on a 24 px grid with 2 px strokes.",
    version: pkg.version, package: pkg.name, homepage: "https://tabler.io/icons", license: pkg.license,
    copyright: copyrightOf(await license(root)),
    licenseText: await license(root),
    viewBox: [0, 0, 24, 24], style: "stroke", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round",
    icons: sortedKeys(icons), keywords: sortedKeys(keywords),
  };
}

/** An SVG file's path elements as nodes ([name, attributes] pairs); any other shape, or a paint that is not one solid color, fails. */
function pathNodes(svg, file) {
  const body = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const nodes = [...body.matchAll(/<path((?:\s+[a-z-]+="[^"]*")*)\s*\/>/g)].map(([, attributes]) => [
    "path",
    Object.fromEntries([...attributes.matchAll(/([a-z-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])),
  ]);
  const rest = body.replace(/<path(?:\s+[a-z-]+="[^"]*")*\s*\/>/g, "").trim();
  if (rest || !nodes.length || nodes.some(([, attributes]) => Object.keys(attributes).join() !== "d")) throw new Error(`${file} is not made of plain paths.`);
  return nodes;
}

/**
 * Phosphor draws every weight as filled outlines, so its sets are `fill` sets. Two of its six weights are sets here: `phosphor` (regular)
 * and `phosphor-fill` (solid), under the same icon names. Thin, light and bold are the same drawings at other line widths. Duotone needs a
 * second, lighter paint, which an icon record does not have.
 */
async function phosphor(weight, head) {
  const { root, pkg } = await readPackage("@phosphor-icons/core");
  const { icons: entries } = createRequire(import.meta.url)(path.join(root, "dist", "index.umd.js"));
  const icons = {}, keywords = {}, renamed = {};
  for (const entry of entries) {
    const file = weight === "regular" ? `${entry.name}.svg` : `${entry.name}-${weight}.svg`;
    const svg = await readFile(path.join(root, "assets", weight, file), "utf8");
    if (!svg.includes('viewBox="0 0 256 256"')) throw new Error(`${file} is not on Phosphor's 256 grid.`);
    icons[entry.name] = pathNodes(svg, file).map(([name, attributes]) => elementPath(name, attributes)).join("");
    // "*new*" and "*updated*" mark a release, not a subject.
    const words = [...new Set([...entry.categories, ...entry.tags].map((word) => String(word).trim().toLowerCase()))].filter((word) => word && !/^\*.*\*$/.test(word));
    if (words.length) keywords[entry.name] = words;
    if (entry.alias) renamed[entry.alias.name] = entry.name;
  }
  return {
    $schema: SCHEMA, ...head,
    version: pkg.version, package: pkg.name, homepage: "https://phosphoricons.com", license: pkg.license,
    copyright: copyrightOf(await license(root)),
    licenseText: await license(root),
    viewBox: [0, 0, 256, 256], style: "fill",
    renamed: sortedKeys(renamed),
    icons: sortedKeys(icons), keywords: sortedKeys(keywords),
  };
}

/** Google's icons on a 960 grid whose y runs from -960 to 0, one path each. Two sets: outlined, and outlined with the shapes filled in. */
async function material(suffix, head) {
  const { root, pkg } = await readPackage("@material-symbols/svg-400");
  const icons = {};
  for (const file of (await readdir(path.join(root, "outlined"))).sort()) {
    if (!file.endsWith(".svg") || file.endsWith("-fill.svg")) continue;
    const name = file.replace(/\.svg$/, "");
    const source = `${name}${suffix}.svg`;
    const svg = await readFile(path.join(root, "outlined", source), "utf8");
    if (!svg.includes('viewBox="0 -960 960 960"')) throw new Error(`${source} is not on the Material Symbols grid.`);
    // The source writes names with underscores (`rocket_launch`); an icon name has hyphens.
    const id = name.replaceAll("_", "-");
    if (Object.hasOwn(icons, id)) throw new Error(`Two Material Symbols are named ${id}.`);
    icons[id] = pathNodes(svg, source).map(([element, attributes]) => elementPath(element, attributes)).join("");
  }
  return {
    $schema: SCHEMA, ...head,
    version: pkg.version, package: pkg.name, homepage: "https://fonts.google.com/icons", license: pkg.license,
    // The Apache text of the package names no holder: the icons are Google's.
    copyright: "Copyright Google LLC",
    licenseText: await license(root),
    viewBox: [0, -960, 960, 960], style: "fill",
    // The package ships no keywords: the names are the search text.
    icons: sortedKeys(icons), keywords: {},
  };
}

/**
 * Health Icons cuts holes with the even-odd rule, and a set's icons fill with the nonzero rule: copied as they are, most icons lose their
 * holes. So the outlines are united and turned the way they have to run (outer clockwise, a hole against it), which draws the same under both rules.
 */
function nonzeroPath(d, evenOdd) {
  const outline = new paper.CompoundPath(d);
  outline.fillRule = evenOdd ? "evenodd" : "nonzero";
  // The union first: where outlines of one path cross, turning them alone leaves a gap.
  const area = outline.unite();
  area.reorient(false, true);
  const turned = area.getPathData(null, 3);
  outline.remove();
  area.remove();
  return elementPath("path", { d: turned });
}

/** Two sets of the 48 grid under the same names; the 24 grid redraws fewer than half of them. Its own logo of another project is left out. */
async function health(folder, head) {
  const { root, pkg } = await readPackage("healthicons");
  const meta = JSON.parse(await readFile(path.join(root, "public", "icons", "meta-data.json"), "utf8"));
  const icons = {}, keywords = {};
  for (const entry of meta) {
    if (entry.id === "dhis2-logo") continue;
    const file = `${folder}/${entry.path}.svg`;
    const svg = await readFile(path.join(root, "public", "icons", "svg", `${file}`), "utf8");
    if (!svg.includes('viewBox="0 0 48 48"')) throw new Error(`${file} is not on the 48 grid.`);
    // One icon is named "!".
    const id = entry.id === "!" ? "exclamation" : entry.id.toLowerCase().replaceAll("_", "-");
    if (Object.hasOwn(icons, id)) throw new Error(`Two Health Icons are named ${id}.`);
    const paths = [...svg.matchAll(/<path\b([^>]*)>/g)].map(([, text]) => Object.fromEntries([...text.matchAll(/([a-z-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])));
    const shapes = [...svg.matchAll(/<([a-z]+)/gi)].map(([, element]) => element).filter((element) => element !== "svg" && element !== "path");
    if (shapes.length || !paths.length || paths.some((entry) => !entry.d || entry.stroke || entry.transform || entry.opacity)) throw new Error(`${file} is not made of plain filled paths.`);
    icons[id] = paths.map((entry) => nonzeroPath(entry.d, entry["fill-rule"] === "evenodd")).join("");
    // "dhis2:..." is another project's id for the icon, not a subject.
    const words = [...new Set([entry.title, entry.category, ...entry.tags].map((word) => String(word).trim().toLowerCase()))].filter((word) => word && !word.includes(":"));
    if (words.length) keywords[id] = words;
  }
  return {
    $schema: SCHEMA, ...head,
    version: pkg.version, package: pkg.name, homepage: "https://healthicons.org", license: pkg.license,
    copyright: "No copyright: dedicated to the public domain by the Health Icons authors (CC0 1.0 Universal)",
    licenseText: await license(root),
    viewBox: [0, 0, 48, 48], style: "fill",
    icons: sortedKeys(icons), keywords: sortedKeys(keywords),
  };
}

/** A record as written: one icon (and one tag list) per line, so a version bump diffs icon by icon. */
export function serializeIconSet(record) {
  const { icons, keywords, ...head } = record;
  const block = (object) => `{\n${Object.entries(object).map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)}`).join(",\n")}\n  }`;
  const lines = Object.entries(head).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  return `{\n${lines.join(",\n")},\n  "icons": ${block(icons)},\n  "keywords": ${block(keywords)}\n}\n`;
}

export async function buildIconSets() {
  const sets = [
    await lucide(),
    await tabler(),
    await phosphor("regular", { id: "phosphor", name: "Phosphor", summary: "Friendly, rounded outline icons with an even line." }),
    await phosphor("fill", { id: "phosphor-fill", name: "Phosphor fill", summary: "Phosphor's icons as solid shapes, under the same names." }),
    await material("", { id: "material-symbols", name: "Material Symbols", summary: "Google's outlined icons, with a wide choice for apps, devices and travel." }),
    await material("-fill", { id: "material-symbols-fill", name: "Material Symbols fill", summary: "Material Symbols as solid shapes, under the same names." }),
    await health("outline", { id: "health-icons", name: "Health Icons", summary: "Outline icons for medicine, care and public health." }),
    await health("filled", { id: "health-icons-fill", name: "Health Icons fill", summary: "Health Icons as solid shapes, under the same names." }),
  ];
  const files = {};
  for (const set of sets) files[`${set.id}.json`] = serializeIconSet(set);
  files[NOTICES] = notices(sets);
  let previous;
  try { previous = JSON.parse(await readFile(path.join(outRoot, "index.json"), "utf8")); } catch { previous = undefined; }
  const index = {
    $schema: "https://openpresentation.org/schema/opf-catalog-index/v1",
    kind: "icon-sets",
    version: "1",
    description: "The icon sets an OPF `icon` names as `<set>:<name>` (LH-14). Each record holds a set's license, copyright, version, source, its one viewBox and style, and every icon as SVG path data with its search keywords; written by scripts/build-icon-sets.mjs from the pinned npm packages, never by hand. The package build writes them as static files under dist/icons/ (an index, one file per icon, the whole set and the keywords per set); a host registers `galleryIconSets()` (`@openpresentation/gallery/icon-sets`), which reads only the icons a deck draws.",
    // `npm run rehash` writes the hash.
    contentSha256: previous?.contentSha256 ?? "0".repeat(64),
    records: sets.map((set) => ({ id: set.id, name: set.name, summary: set.summary, license: set.license, version: set.version, icons: Object.keys(set.icons).length, file: `${set.id}.json` })),
  };
  files["index.json"] = `${JSON.stringify(index, null, 2)}\n`;
  return files;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const files = await buildIconSets();
  const stale = [];
  for (const [name, text] of Object.entries(files)) {
    if (process.argv.includes("--restore") && (name === NOTICES || name === "index.json")) continue;
    const target = name === NOTICES ? path.join(packageRoot, NOTICES) : path.join(outRoot, name);
    let current;
    try { current = await readFile(target, "utf8"); } catch { current = undefined; }
    // The index's hash is the rehash's to write: compare it without the hash.
    const comparable = (value) => name === "index.json" && value ? value.replace(/"contentSha256": "[0-9a-f]{64}"/, "") : value;
    if (comparable(current) === comparable(text)) continue;
    stale.push(name);
    if (!check) await writeFile(target, name === "index.json" && current ? text.replace(/"contentSha256": "[0-9a-f]{64}"/, /"contentSha256": "[0-9a-f]{64}"/.exec(current)?.[0] ?? '"contentSha256": ""') : text);
  }
  if (check && stale.length) {
    process.stderr.write(`Icon sets are stale (${stale.join(", ")}): run node scripts/build-icon-sets.mjs and npm run rehash.\n`);
    process.exit(1);
  }
  process.stdout.write(check ? "Icon sets match the pinned packages.\n" : `Icon sets written: ${stale.length ? stale.join(", ") : "no change"}.\n`);
}
