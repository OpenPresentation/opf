import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { studioKinds } from "../dist/studio-catalog.js";

const root = new URL("../../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const schema = JSON.parse(read("spec/schemas/opf.schema.json"));
const inventory = read("docs/programs/studios/inventory.md");
const [families, ownership] = inventory.split("## Schema ownership");
const routes = studioKinds.map(kind => kind + "-studio");
const listed = families.split(/\r?\n/).filter(row => row.startsWith("|") && row.includes("-studio"))
  .flatMap(row => row.split("|")[2].trim().split(", "));
assert.deepEqual(listed.sort(), routes.sort(), "List each shared Studio exactly once");

const sections = new Map(ownership.split(/^### /m).slice(1).map(section => {
  const [title, ...rows] = section.trim().split(/\r?\n/);
  const fields = [];
  for (const row of rows.filter(line => line.includes("`"))) {
    const [, owner, keys] = row.split("|").map(value => value.trim());
    assert.ok(routes.includes(owner) || (owner === "shared" && title === "Schema files"), owner);
    for (const key of keys.split(", ")) {
      assert.match(key, /^`[^\s`]+`$/);
      fields.push(key.slice(1, -1));
    }
  }
  return [title, fields.sort()];
}));
function check(title, keys) {
  assert.deepEqual(sections.get(title), keys.sort(), "Assign each " + title + " entry once in the Studio inventory");
  sections.delete(title);
}

check("Presentation", Object.keys(schema.properties));
for (const name of ["Slide", "Design", "ContentPayload"]) check(name, Object.keys(schema.$defs[name].properties));
check("$defs", Object.keys(schema.$defs));
check("Schema files", readdirSync(new URL("spec/schemas/", root))
  .filter(name => name.endsWith(".schema.json")).map(name => name.replace(/\.schema\.json$/, "")));
check("Gallery directories", readdirSync(new URL("packages/gallery/catalog/", root), { withFileTypes: true })
  .filter(entry => entry.isDirectory()).map(entry => entry.name));
assert.equal(sections.size, 0);
