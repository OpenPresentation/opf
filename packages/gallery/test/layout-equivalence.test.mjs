// FA-33: layout records are one ordered list of regions. Every record compiles (with the rules of the FA-33 spec) to exactly
// the grid its 4.0.0 form had, so the geometry, and with it every drawing, is unchanged.
//
// The expected grids are test/fixtures/layouts-4.0.0.json, generated once from `git show v4.0.0:catalog/layouts/<id>.json`
// (areas, columns, rows and the regions map). The compile is core's own `layoutTemplate` (@openpresentation/opf/composition).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readSnapshotKind } from "../scripts/catalog-snapshot.mjs";
import { bodyRegions } from "../../../scripts/gallery-stability-fixtures.mjs";
import { IMPLIED_REGION_KINDS, OPFLayoutTemplateError, REGION_KINDS, layoutRegion, layoutTemplate } from "@openpresentation/opf/composition";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** OPF 0.35 standard region names: the 4.0.0 name of each renamed region, per record. The fixture is read with these names. */
const RENAMED = {
  agenda: { items: "body" }, "chart-beside": { chart: "body", notes: "aside" }, chart: { charts: "body", note: "aside" }, closing: { details: "body" },
  code: { code: "body", notes: "aside" }, comparison: { verdict: "aside" }, dashboard: { kpis: "lead", charts: "body" }, faq: { questions: "body" },
  gallery: { pictures: "body" }, hero: { support: "body" }, logos: { logos: "body" }, metrics: { metrics: "body", note: "aside" }, team: { people: "body" },
  pillars: { pillars: "body" }, process: { steps: "body" }, quote: { quotes: "body" }, scorecard: { cards: "body" }, statement: { message: "body" },
  "table-beside": { table: "body", notes: "aside" }, table: { table: "body", note: "aside" }, timeline: { timeline: "body", notes: "aside" },
};
const renamed = (id, name) => RENAMED[id]?.[name] ?? name;
// OPF 0.35: a 4.0.0 `flow: "none"` region is a single-block region, `max: 1`, whose flow is the default.
const single = (rule) => { if (rule.flow !== "none") return rule; const { flow, ...rest } = rule; return { ...rest, max: 1 }; };
const old = Object.fromEntries(Object.entries(JSON.parse(readFileSync(path.join(root, "test", "fixtures", "layouts-4.0.0.json"), "utf8"))).map(([id, before]) => [id, {
  ...before, areas: before.areas.map((row) => row.map((name) => renamed(id, name))), regions: Object.fromEntries(Object.entries(before.regions).map(([name, rule]) => [renamed(id, name), single(rule)])),
}]));
const { records } = await readSnapshotKind(path.join(root, "catalog"), "layouts");
// WI-2 (whole-group placement): four records were redrawn on purpose (their grid is an all-auto stack the 4.0.0 form could not
// express) and one record is new. They are tested by single-message-layouts.test.mjs; every other record must still compile to
// exactly its 4.0.0 grid. The layout harvest redrew five more on purpose (full-height cards in pillars, team, scorecard and
// two-column; a full-height picture beside a text column in hero), tested by layout-harvest.test.mjs. LH-122 added the timeline
// layout's lead region (a text authored before the timeline sits under the title), tested in core (lh-114-pull-quotes.test.mjs).
const REDESIGNED = new Set(["statement", "closing", "quote", "comparison", "pillars", "team", "scorecard", "hero", "two-column", "timeline"]);
/** LH-122: regions added since 4.0.0 that only text authored before the primary block binds to, so older decks keep their order. */
const LEADS_ADDED = { timeline: ["lead"] };
const sameAsBefore = (record) => !ADDED.has(record.id) && !REDESIGNED.has(record.id);
// OPF 0.35: listColumns is removed (a long list flows into columns by default), so a 4.0.0 `listColumns: "auto"` is not compared.
const RULE_ORDER = ["accepts", "role", "flow", "max", "bleed", "anchor", "empty"];
/** Kinds a record accepts beyond its 4.0.0 rule (appended, in this order): a deliberate widening, never a silent one. */
const ACCEPTS_ADDED = {
  "team/body": ["list"], // WI-6: a name with its role and description is one `list` entry
  // Diagrams: the regions that hold a figure take a `diagram` too.
  ...Object.fromEntries(["chart/body", "chart-beside/body", "image/media", "image-beside/media", "hero/media", "comparison/first", "comparison/second", "process/body", "timeline/body"].map((region) => [region, ["diagram"]])),
};
/** Records that did not exist in 4.0.0: they have no grid to be equal to. */
const ADDED = new Set(["three-column", "pyramid", "inverted-pyramid", "matrix", "cycle", "chevrons", "vertical-process", "org-chart", "hierarchy", "venn",
  // DD-09: six second treatments (test/second-treatments.test.mjs).
  "cover-split", "section-picture", "agenda-beside", "list-beside", "metrics-beside", "numbers",
  // LH-200: four heading and cover records (test/lh-200-records.test.mjs).
  "section-centered", "cover-top", "cover-middle", "chart-under-title",
  // opf#1959: columns of cards, and one large tile beside smaller ones (test/board-tiles.test.mjs).
  "board", "tiles",
  // OPF 0.40: eight more diagrams from a list (core list-diagrams.test.mjs).
  "stairs", "hub", "nested-circles", "linked-rings", "converging", "honeycomb", "path", "funnel"]);
/** The generic column layouts take any content: their regions list every kind, which no other record does (WI-3). */
const EVERY_KIND = new Set(["two-column", "three-column"]);
/** Every content kind the regions accept, written out so editors can name the keys of a region (WI-3). */
const EVERY = ["text", "list", "quote", "code", "image", "video", "chart", "table", "metric", "timeline", "group"];
/** WI-3: rules changed after 4.0.0, per record and region (declared in changes/). */
const CHANGED = {
  "two-column": { first: { accepts: EVERY }, second: { accepts: EVERY } },
  "image-beside": { media: { anchor: "middle" } },
  logos: { body: { anchor: "middle" } },
  // LH-41: several timelines stack as bands in the timeline region, so it flows as a column (and takes up to six).
  timeline: { body: { flow: "column" } },
  // OPF 0.35 removed the role secondary; its one user, the KPI row, is supporting (it accepts only metrics, so it binds as before).
  // C05: the KPI row flows as one row of metrics, so four or five stand side by side over the charts.
  dashboard: { lead: { role: "supporting", flow: "row" } },
  // OPF 0.35: process says its row of steps with its region's flow, where it set design.contentDirection on a grid region.
  process: { body: { flow: "row" } },
  // C02: the aside beside a chart sets its takeaway in the middle of its column, level with the chart.
  "chart-beside": { aside: { anchor: "middle" } },
  // opf#1959: the commentary beside a table stands on a card, in its middle.
  "table-beside": { aside: { anchor: "middle" } },
  // C07: the aside beside a snippet sets its explanation in the middle of its column.
  code: { aside: { anchor: "middle" } },
  // C09: an agenda's columns stand in the middle of the body, as a short agenda does.
  agenda: { body: { anchor: "middle" } },
};

/** Track weights as shares of their numeric total (core compiles to relative numbers; `auto` stays `auto`). */
const shares = (weights) => {
  const total = weights.reduce((sum, weight) => (weight === "auto" ? sum : sum + weight), 0);
  return weights.map((weight) => (weight === "auto" ? weight : weight / total));
};
const assertShares = (actual, expected, label) => {
  assert.equal(actual.length, expected.length, `${label}: track count`);
  actual.forEach((value, i) => {
    if (expected[i] === "auto") assert.equal(value, "auto", `${label}[${i}]`);
    else assert.ok(typeof value === "number" && Math.abs(value - expected[i]) < 1e-12, `${label}[${i}]: ${value} vs ${expected[i]}`);
  });
};
/** The 4.0.0 grid against core's compile of the region list: cells, track shares and the region rules. */
function assertSameGrid(record, before) {
  const compiled = layoutTemplate(record);
  assert.deepEqual(compiled.grid, before.areas, `${record.id}: areas`);
  assertShares(shares(compiled.columns), shares(before.columns ?? before.areas[0].map(() => 1)), `${record.id}: columns`);
  assertShares(shares(compiled.rows), shares(before.rows ?? before.areas.map(() => 1)), `${record.id}: rows`);
  assert.deepEqual(compiled.regions.map((region) => region.name), Object.keys(before.regions), `${record.id}: reading order`);
  for (const region of compiled.regions) {
    const rule = { ...before.regions[region.name], ...CHANGED[record.id]?.[region.name] };
    rule.accepts = [...rule.accepts, ...(ACCEPTS_ADDED[`${record.id}/${region.name}`] ?? [])];
    // A key the 4.0.0 record wrote must be equal; a key it left out must be the engine default, never an inherited value.
    const defaults = layoutRegion(region.name, { accepts: rule.accepts, role: rule.role, flow: rule.flow });
    for (const key of RULE_ORDER) assert.deepEqual(region[key], rule[key] ?? defaults[key], `${record.id}/${region.name}.${key}`);
  }
  return compiled;
}

test("the fixture is the 28 gallery 4.0.0 layouts, and the records since are the added ones", () => {
  assert.deepEqual(records.filter((record) => !ADDED.has(record.id)).map((record) => record.id), Object.keys(old));
  assert.equal(records.length, 28 + ADDED.size);
});

for (const record of records) {
  test(`${record.id}: the region list compiles to the 4.0.0 grid and rules`, { skip: !sameAsBefore(record) && "added or redesigned (WI-2, WI-3), see single-message-layouts.test.mjs" }, () => {
    assertSameGrid(record, old[record.id]);
  });

  test(`${record.id}: the 4.0.0 grid keys are gone, and reading order is the old region order`, () => {
    for (const key of ["areas", "columns", "rows"]) assert.equal(key in record, false, `${record.id} still has ${key}`);
    assert.ok(Array.isArray(record.regions), "regions is the ordered array");
    assert.ok(["row", "column"].includes(record.direction), "the direction is written");
    // hero reads its picture last (lead, body, media): text still binds lead then body, and a picture binds to media by role.
    if (!ADDED.has(record.id) && record.id !== "hero") assert.deepEqual(bodyRegions(record).map(([name]) => name).filter((name) => !(LEADS_ADDED[record.id] ?? []).includes(name)), Object.keys(old[record.id].regions), "fixture decks keep their block order");
    const walk = (list, depth) => {
      assert.ok(depth <= 4 && list.length >= 1 && list.length <= 12);
      for (const entry of list) if (entry.regions) walk(entry.regions, depth + 1);
    };
    walk(record.regions, 1);
  });
}

test("rules are kept exactly: nothing but `accepts` is inherited or dropped, and `accepts` is the full set only in the generic columns", () => {
  for (const record of records) {
    if (sameAsBefore(record)) assertSameGrid(record, old[record.id]);
    const written = (list) => list.flatMap((entry) => (entry.regions ? written(entry.regions) : [entry]));
    for (const entry of written(record.regions)) {
      // LH-130: a heading takes a size and an anchor, and the title a rule (cover and section set their display title low with a rule).
      if (entry.name === "title" || entry.name === "subtitle") assert.deepEqual(Object.keys(entry).filter((key) => !["name", "size", "anchor", ...(entry.name === "title" ? ["rule"] : [])].includes(key)), [], `${record.id}/${entry.name}: a heading takes only size, anchor and (the title) rule`);
      else if (EVERY_KIND.has(record.id)) assert.deepEqual([...entry.accepts].sort(), REGION_KINDS.filter((kind) => !Object.hasOwn(IMPLIED_REGION_KINDS, kind)).sort(), `${record.id}/${entry.name} lists every kind core does not imply`);
      else assert.ok(entry.accepts && entry.accepts.length < REGION_KINDS.length, `${record.id}/${entry.name} has no reason to omit accepts`);
    }
  }
});

