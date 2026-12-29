// LH-14: the icon sets. The records are what scripts/build-icon-sets.mjs writes from the pinned npm packages (never edited by hand),
// each carries its license and copyright (as THIRD-PARTY-NOTICES.md does), the catalog reads an icon only when asked, and every icon's
// path data reads in core.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { iconPathCommands } from "@openpresentation/opf/composition";
import { buildIconSets } from "../scripts/build-icon-sets.mjs";
import { catalogIndexes, gallery } from "../dist/index.js";
import { GALLERY_ICON_SETS, WHOLE_SET_BATCH, galleryIconSets } from "../dist/icon-sets.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");
/** The file under dist/icons/ that holds an icon. */
const partOf = (set, name) => `${set}/part-${Math.floor(JSON.parse(read(`dist/icons/${set}.json`)).names.indexOf(name) / 32)}.json`;

test("the icon-set records are what the pinned packages give", async () => {
  const files = await buildIconSets();
  for (const [name, text] of Object.entries(files)) {
    const file = name === "THIRD-PARTY-NOTICES.md" ? name : `catalog/icon-sets/${name}`;
    const strip = (value) => (name === "index.json" ? value.replace(/"contentSha256": "[0-9a-f]{64}"/, "") : value);
    assert.equal(strip(read(file)), strip(text), `${file} is stale: run node scripts/build-icon-sets.mjs and npm run rehash`);
  }
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.devDependencies["lucide-static"], "1.72.0");
  assert.equal(pkg.devDependencies["@tabler/icons"], "3.60.0");
  assert.equal(pkg.devDependencies["@phosphor-icons/core"], "2.1.1");
  assert.equal(pkg.devDependencies["@material-symbols/svg-400"], "0.51.0");
  assert.equal(pkg.devDependencies.healthicons, "3.1.0");
  assert.ok(pkg.files.includes("THIRD-PARTY-NOTICES.md"));
});

test("each set records its license and copyright, and the notices carry the full license texts", () => {
  const notices = read("THIRD-PARTY-NOTICES.md");
  const texts = { ISC: "ISC License", MIT: "MIT License", "Apache-2.0": "Apache License", "CC0-1.0": "CC0 1.0 Universal" };
  const material = [0, -960, 960, 960], grid = (size) => [0, 0, size, size];
  for (const [id, license, viewBox, least] of [
    ["lucide", "ISC", grid(24), 1900],
    ["tabler", "MIT", grid(24), 5000],
    ["phosphor", "MIT", grid(256), 1500],
    ["phosphor-fill", "MIT", grid(256), 1500],
    ["material-symbols", "Apache-2.0", material, 3900],
    ["material-symbols-fill", "Apache-2.0", material, 3900],
    ["health-icons", "CC0-1.0", grid(48), 770],
    ["health-icons-fill", "CC0-1.0", grid(48), 770],
  ]) {
    const record = JSON.parse(read(`catalog/icon-sets/${id}.json`));
    assert.equal(record.license, license);
    assert.match(record.copyright, { "Apache-2.0": /^Copyright Google LLC$/, "CC0-1.0": /public domain/ }[license] ?? /^Copyright \(c\)/);
    assert.ok(record.licenseText.includes(texts[license]));
    assert.ok(notices.includes(record.licenseText), `${id}: license text in the notices`);
    assert.deepEqual(record.viewBox, viewBox);
    assert.ok(Object.keys(record.icons).length > least);
  }
});

test("Phosphor's two sets are filled drawings under the same names, with its former names and subject keywords", () => {
  const [outline, solid] = ["phosphor", "phosphor-fill"].map((id) => JSON.parse(read(`catalog/icon-sets/${id}.json`)));
  for (const record of [outline, solid]) {
    assert.equal(record.style, "fill");
    assert.ok(Object.values(record.icons).every((icon) => typeof icon === "string" && icon.startsWith("M")));
    for (const [former, name] of Object.entries(record.renamed)) assert.ok(record.icons[name] && !record.icons[former], former);
    assert.ok(Object.values(record.keywords).flat().every((word) => !word.includes("*")), "no release marker is a keyword");
  }
  assert.deepEqual(Object.keys(outline.icons), Object.keys(solid.icons));
  assert.notEqual(outline.icons.rocket, solid.icons.rocket);
  assert.equal(outline.renamed.caduceus, "asclepius");
});

test("Material Symbols and Health Icons are filled drawings, each in an outline and a solid set under the same names", () => {
  for (const id of ["material-symbols", "health-icons"]) {
    const [outline, solid] = [id, `${id}-fill`].map((set) => JSON.parse(read(`catalog/icon-sets/${set}.json`)));
    for (const record of [outline, solid]) {
      assert.equal(record.style, "fill");
      assert.ok(Object.values(record.icons).every((icon) => typeof icon === "string" && icon.startsWith("M")));
    }
    assert.deepEqual(Object.keys(outline.icons), Object.keys(solid.icons));
  }
  const material = JSON.parse(read("catalog/icon-sets/material-symbols.json")), health = JSON.parse(read("catalog/icon-sets/health-icons.json"));
  assert.ok(material.icons["rocket-launch"], "the source's rocket_launch");
  assert.ok(health.icons.exclamation, 'the source\'s "!"');
  assert.equal(health.icons["dhis2-logo"], undefined, "another project's logo is not an icon");
  assert.ok(Object.values(health.keywords).flat().every((word) => !word.includes(":")), "another project's id is not a keyword");
});

test("Health Icons keep the holes their source cuts with the even-odd rule", async () => {
  const { fontdb, guard, resvg, svgtypes, tiny_skia: skia, usvg } = await import("resvg-napi");
  const fonts = new fontdb.Database(), size = 192;
  const draw = (svg) => {
    const owned = [];
    const own = (value) => {
      owned.push(value);
      return value;
    };
    try {
      const tree = own(usvg.Tree.fromStr(svg, { dpi: 96, fontdb: fonts, fontFamily: "Arial", imageHrefResolver: own(new guard.ImageHrefResolver()) }));
      const width = own(tree.size()).width(), pixmap = own(new skia.Pixmap(size, size)), white = own(svgtypes.Color.fromStr("white"));
      pixmap.fill(own(skia.Color.fromRgba8(white.red, white.green, white.blue, white.alpha)));
      resvg.render(tree, own(skia.Transform.fromScale(size / width, size / width)), pixmap);
      return pixmap.takeDemultiplied();
    } finally {
      for (const value of owned) value.dispose();
    }
  };
  const source = path.join(root, "node_modules", "healthicons", "public", "icons");
  const names = JSON.parse(readFileSync(path.join(source, "meta-data.json"), "utf8")).filter((entry) => entry.id !== "dhis2-logo");
  for (const [set, folder] of [["health-icons", "outline"], ["health-icons-fill", "filled"]]) {
    const { icons } = JSON.parse(read(`catalog/icon-sets/${set}.json`));
    for (const entry of names) {
      const id = entry.id === "!" ? "exclamation" : entry.id.toLowerCase().replaceAll("_", "-");
      const before = draw(readFileSync(path.join(source, "svg", folder, `${entry.path}.svg`), "utf8"));
      const after = draw(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><path d="${icons[id]}"/></svg>`);
      let changed = 0;
      for (let at = 0; at < before.length; at += 4) if (Math.abs(before[at] - after[at]) > 128) changed++;
      assert.ok(changed <= 6, `${set}:${id} draws ${changed} pixels unlike its source`);
    }
  }
});

test("the catalog carries no icon data: the icon sets are an entry of their own, code only, over static files, and every icon's path data reads", async () => {
  assert.equal(gallery.iconSets, undefined, "the catalog names no icon set: a host that does not register galleryIconSets carries none");
  assert.ok(!read("dist/index.js").includes("import("), "the catalog module imports nothing");
  assert.ok(read("dist/index.js").length < 450_000, "the catalog module stays small");
  // RR-63: the icon-set entry is code only; the data is dist/icons/, 32 icons to a file, read through load.
  // (12 KB: the loader with its whole-set fallback and fetchIcons; one icon set is 0.3 to 0.8 MB of path data.)
  for (const file of ["icon-sets.js", "icon-set-ids.js", "icon-files.js", "icon-files-node.js"]) assert.ok(read(`dist/${file}`).length < 12_000, `dist/${file} holds no icon data`);
  const sets = galleryIconSets();
  assert.equal(sets.source, gallery.source);
  assert.deepEqual(Object.keys(sets.iconSets), ["lucide", "tabler", "phosphor", "phosphor-fill", "material-symbols", "material-symbols-fill", "health-icons", "health-icons-fill"]);
  assert.deepEqual(GALLERY_ICON_SETS, ["lucide", "tabler", "phosphor", "phosphor-fill", "material-symbols", "material-symbols-fill", "health-icons", "health-icons-fill"]);
  assert.ok(Object.values(sets.iconSets).every((loader) => typeof loader === "function"));
  assert.deepEqual(catalogIndexes.iconSets.records.map((entry) => entry.id), ["lucide", "tabler", "phosphor", "phosphor-fill", "material-symbols", "material-symbols-fill", "health-icons", "health-icons-fill"]);
  for (const id of Object.keys(sets.iconSets)) {
    const record = JSON.parse(read(`catalog/icon-sets/${id}.json`));
    const index = JSON.parse(read(`dist/icons/${id}.json`));
    // The index is the record without its icons and keywords, with every name; the license travels with it.
    const { $schema: _schema, id: _id, icons: _icons, keywords: _keywords, ...meta } = record;
    assert.deepEqual(index, { ...meta, names: Object.keys(record.icons) });
    assert.deepEqual(JSON.parse(read(`dist/icons/${id}.keywords.json`)), record.keywords);
    // The whole set is the index with every icon (no keywords).
    assert.deepEqual(JSON.parse(read(`dist/icons/${id}.icons.json`)), { ...meta, names: Object.keys(record.icons), icons: record.icons });
    // Batches small enough to read the parts, so every part is read and checked.
    const names = Object.keys(record.icons), icons = {};
    for (let at = 0; at < names.length; at += WHOLE_SET_BATCH) Object.assign(icons, (await sets.iconSets[id]({ icons: names.slice(at, at + WHOLE_SET_BATCH) })).icons);
    const set = { icons };
    assert.deepEqual(set.icons, record.icons, `${id}: the parts give back every icon`);
    assert.deepEqual((await galleryIconSets().iconSets[id]({ icons: names })).icons, record.icons, `${id}: a batch of every icon reads the whole set`);
    let parts = 0;
    for (const [name, icon] of Object.entries(set.icons)) {
      for (const d of typeof icon === "string" ? [icon] : Object.values(icon)) {
        const commands = iconPathCommands(d);
        assert.ok(commands.length > 1 && commands[0][0] === "M", `${id}:${name}`);
        parts++;
      }
    }
    assert.ok(parts >= Object.keys(set.icons).length);
  }
  assert.throws(() => galleryIconSets("nope"), TypeError);
});

test("RR-63: one unreadable icon file costs its icons only, with the reason; the whole set stands in for a missing one", async () => {
  const files = (skip) => async (file) => {
    if (skip(file)) throw new Error(`${file} answered 404.`);
    return JSON.parse(read(`dist/icons/${file}`));
  };
  // The part that holds rocket and the whole set are missing: truck loads, rocket says why.
  const partial = await galleryIconSets(files((file) => file === partOf("tabler", "rocket") || file === "tabler.icons.json")).iconSets.tabler({ icons: ["rocket", "truck"] });
  assert.deepEqual(Object.keys(partial.icons), ["truck"]);
  assert.deepEqual(partial.errors, { rocket: `${partOf("tabler", "rocket")} answered 404. (and tabler.icons.json answered 404.)` });
  // Only that part is missing: the whole set gives it.
  const fallback = await galleryIconSets(files((file) => file === partOf("tabler", "rocket"))).iconSets.tabler({ icons: ["rocket", "truck"] });
  assert.deepEqual(Object.keys(fallback.icons).sort(), ["rocket", "truck"]);
  assert.equal(fallback.errors, undefined);
});

test("the icons are packed 32 to a file, and an icon name a deck cannot write fails the build", async () => {
  const { iconSetFiles, ICONS_PER_PART } = await import("../scripts/build.mjs");
  const record = { name: "x", license: "MIT", copyright: "c", viewBox: [0, 0, 24, 24], style: "stroke" };
  const icons = Object.fromEntries(Array.from({ length: ICONS_PER_PART + 1 }, (_, at) => [`icon-${at}`, `M${at} 0L1 1`]));
  const files = iconSetFiles("lucide", { ...record, icons });
  assert.deepEqual(Object.keys(files), ["lucide.json", "lucide.icons.json", "lucide.keywords.json", "lucide/part-0.json", "lucide/part-1.json"]);
  assert.deepEqual(JSON.parse(files["lucide/part-1.json"]), { [`icon-${ICONS_PER_PART}`]: `M${ICONS_PER_PART} 0L1 1` });
  // An install writes every file: one per icon was some 20,000 of them, over two minutes on Windows.
  const count = readdirSync(path.join(root, "dist/icons"), { recursive: true }).length;
  assert.ok(count < 1000, `dist/icons holds ${count} files`);
  for (const name of ["a.b", "Truck", "-x"]) assert.throws(() => iconSetFiles("lucide", { ...record, icons: { [name]: "M0 0L1 1" } }), /is not lowercase letters, digits and hyphens/, name);
});
