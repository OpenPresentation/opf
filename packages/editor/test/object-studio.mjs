import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gallery } from "@openpresentation/gallery";
import { galleryIconSets } from "@openpresentation/gallery/icon-sets";
import { portableIcons } from "../dist/studio-icon-controls.js";
import { addPictureAsset } from "../dist/studio-media-controls.js";
import { compareRoundTrip, embedDependencies, makeLocal, readBack, useRecord } from "../dist/studio-portability-controls.js";
import { exportPreferences, exportKey, portabilityObjects, withExportSettings } from "../dist/studio-catalog.js";
import { CHART_TYPES, chartDrawPlan, inlineDatasets, resolveChartData, validate } from "@openpresentation/opf";
import { filledExample } from "../dist/studio-data-controls.js";
import { createEditorSession } from "../dist/index.js";
import { setChartCells } from "../dist/chart-data.js";
import { chartStudio, contentStudios, inspectObject, studioLayoutRecord } from "../dist/object-studio.js";
import { sampleDeck, validateLayoutRecord } from "../dist/layout-editor.js";
import { searchShapes, setShapePreset } from "../dist/shape-options.js";
import { drawingObjects, drawingStudy, studioDesignKeys, studioExamples, studioKinds, studioTitle } from "../dist/studio-catalog.js";

const catalogs = [gallery];
{
  const adapter = contentStudios["font-scheme"];
  for (const [scheme, label, key, initial] of [
    [{ id: "consolas", heading: "Aptos Display" }, "Heading face", "heading", "Aptos Display"],
    [{ heading: "Inter", body: "Inter" }, "Body face", "body", "Inter"],
    [{ heading: "Inter", body: "Lora" }, "Heading face", "heading", "Inter"],
    [{ heading: "Inter", body: "Lora" }, "Body face", "body", "Lora"],
    [{ id: "consolas", code: "Consolas" }, "Code face", "code", "Consolas"],
    [{ id: "figtree" }, "Accent face", "accent", "Inherit"],
    ["consolas", "Body face", "body", "Inherit"],
  ]) {
    const deck = { name: "Terminal", design: { fontScheme: scheme }, slides: [{ title: "Departures", text: "Gate A12" }] };
    const session = createEditorSession(deck, { catalogs, rejectInvalid: true });
    const editor = { session, getDocument: () => session.presentation };
    const control = () => {
      const target = adapter.objects(session.presentation, 0)[0];
      let field;
      adapter.controls(target, editor, (name, choices, value, update) => {
        if (name === label) field = { choices, value, update };
      });
      return field;
    };
    const original = typeof scheme === "string" ? { id: scheme } : scheme;
    assert.equal(control().value, initial);
    assert.ok(control().choices.includes("Figtree"));
    control().update("Figtree");
    assert.deepEqual(session.presentation.design.fontScheme, { ...original, [key]: "Figtree" });
    assert.equal(control().value, "Figtree");
    control().update("Inherit");
    const remaining = { ...original };
    delete remaining[key];
    assert.deepEqual(session.presentation.design.fontScheme, remaining.id && Object.keys(remaining).length === 1 ? remaining.id : remaining);
    session.undo();
    session.undo();
    assert.deepEqual(session.presentation, deck);
  }
}
{
  const deck = studioExamples("export")[1].document;
  const target = portabilityObjects(deck, "export")[0];
  assert.deepEqual(target.parts, ["extensions", exportKey]);
  const { pptx } = inspectObject(deck, 0, target, catalogs).Settings;
  assert.equal(pptx.typefaces, "safe");
  assert.equal(pptx.slideNumberFields, "static");
  for (const value of [null, [], { reader: "other" }, { typefaces: "" }, { catalogs: [] }, { provenance: "false" }]) {
    assert.throws(() => exportPreferences(withExportSettings(deck, value)), /PowerPoint|choose/);
  }
  assert.deepEqual(compareRoundTrip({ a: 2, "x/y": [1] }, { "x/y": [2], a: 2 }), { changes: 1, paths: ["/x~1y/0"] });
  const copy = await readBack(deck, null, { catalogs, export: { exportPptx: () => ({ bytes: Uint8Array.of(1, 2), warnings: ["Export warning"] }) },
    readPptx: (_, warn) => { warn({ message: "Import warning" }); return { name: "Copy", slides: deck.slides }; } });
  assert.deepEqual(copy.details.warnings, ["Export warning", "Import warning"]);
  assert.equal(copy.document.extensions[exportKey].reader, "keynote");
  const custom = studioExamples("catalog")[1].document;
  const session = createEditorSession(custom, { catalogs, rejectInvalid: true });
  const editor = { session, getDocument: () => session.presentation };
  const color = portabilityObjects(custom)[1];
  assert.deepEqual(inspectObject(custom, 0, color, catalogs).Settings.uses, ["catalogs.custom.themes.orchard.colorScheme"]);
  useRecord(editor, color);
  assert.equal(session.presentation.design.colorScheme, "custom:fruit");
  session.undo();
  embedDependencies(editor);
  assert.ok(session.presentation.catalogs.default.fontSchemes.figtree);
  session.undo();
  assert.deepEqual(session.presentation, custom);
}
{
  const plan = studioExamples("narrative")[0].document;
  plan.slides[0].beat = ["situation", "question"];
  const session = createEditorSession(plan, { catalogs, rejectInvalid: true });
  const adapter = contentStudios.narrative;
  const [item] = adapter.objects(plan, 0);
  assert.deepEqual(inspectObject(plan, 0, item, catalogs).Settings.coverage[2].slides, [1, 3]);
  const editor = { session, getDocument: () => session.presentation };
  adapter.controls(item, editor, () => {}, (_, save) => save({ name: "New question", description: "Which farms?" }), () => 1);
  assert.equal(session.presentation.catalogs.custom.narratives["my-scqa"].beats[2].name, "New question");
  assert.equal(session.presentation.narrative, "custom:my-scqa");
  session.undo();
  assert.deepEqual(session.presentation, plan);
  const source = studioExamples("reference")[1].document;
  const [ref] = contentStudios.reference.objects(source, 0);
  assert.deepEqual(inspectObject(source, 0, ref, catalogs).Settings.citedOn, [1]);
  const rich = createEditorSession(source, { catalogs });
  contentStudios.reference.controls(ref, { session: rich, getDocument: () => rich.presentation }, () => {},
    (_, save) => save({ text: "Trip log" }), () => 1);
  assert.deepEqual(rich.presentation.references[0].text, ["Market team, ", { text: "Trip log", italic: true }]);
}
{
  const deck = studioExamples("asset")[0].document;
  const [asset] = contentStudios.asset.objects(deck, 0);
  assert.equal(asset.id, "lake.pm");
  assert.equal(inspectObject(deck, 0, asset, catalogs).Settings.references, 2);
  const session = createEditorSession(deck, { catalogs, rejectInvalid: true });
  let slide;
  const editor = { session, getDocument: () => session.presentation, setSlide: n => { slide = n; },
    readSource: () => ({ text: JSON.stringify(session.presentation) }) };
  const file = new File([atob(asset.value.src.split(",")[1])], "morning.svg", { type: "image/svg+xml" });
  const path = await addPictureAsset(editor, file);
  assert.equal(slide, 2);
  assert.deepEqual(session.presentation.slides[2].blocks[0].image, { src: "asset:" + path.slice(7), fit: "contain" });
  assert.deepEqual(session.presentation.assets["lake.pm"], asset.value);
  session.undo();
  assert.deepEqual(session.presentation, deck);
  const stale = addPictureAsset(editor, file);
  session.set("name", "Later");
  await assert.rejects(stale, /changed/);
  assert.equal(session.presentation.slides.length, 2);
}
{
  const source = { slides: [{ icon: "lucide:truck", title: "Routes", blocks: [{ blocks: [
    { list: [{ text: "Waypoints", icon: "tabler:map" }] }, { metric: { value: "4", icon: "lucide:truck" } },
  ] }] }] };
  assert.deepEqual(contentStudios.icon.objects(source, 0).map(item => item.path), [
    "slides.0.icon", "slides.0.blocks.0.blocks.0.list.0.icon", "slides.0.blocks.0.blocks.1.metric.icon",
  ]);
  const portable = await portableIcons(source, [galleryIconSets()]);
  const sets = contentStudios["icon-set"].objects(portable, 0);
  assert.deepEqual(sets.map(item => [item.id, Object.keys(item.value.icons)]).sort(), [["lucide", ["truck"]], ["tabler", ["map"]]]);
  assert.equal(source.catalogs, undefined);
  const deck = studioExamples("icon-set")[0].document;
  const session = createEditorSession(deck, { catalogs, rejectInvalid: true });
  const adapter = contentStudios["icon-set"];
  const [target] = adapter.objects(deck, 0);
  let submit;
  adapter.controls(target, { session }, () => {}, (_, apply) => { submit = apply; }, () => 1);
  assert.throws(() => submit({ name: "Sign", path: "<svg/>" }), /SVG path/);
  assert.deepEqual(session.presentation, deck);
  submit({ name: "Sign", path: "M1 2H20" });
  const [next] = adapter.objects(session.presentation, 0);
  assert.deepEqual(next.value.icons, { ...target.value.icons, cabin: "M1 2H20" });
  session.undo();
  assert.deepEqual(session.presentation, deck);
}
{
  const original = studioExamples("logo")[0].document;
  original.organization = [{ ...original.organization, id: "market" }, { ...original.organization, id: "partner" }];
  const session = createEditorSession(original, { catalogs, rejectInvalid: true });
  const editor = { session, getDocument: () => session.presentation, readSource: () => ({ draft: false, text: JSON.stringify(session.presentation) }) };
  const targets = contentStudios.logo.objects(original, 0);
  assert.deepEqual(targets.map(item => item.path), ["organization.0.logo", "organization.1.logo"]);
  let upload;
  contentStudios.logo.controls(targets[1], editor, () => {}, undefined, () => 1, (_, change) => { upload = change; });
  await assert.rejects(upload(new Blob(["not a PNG"], { type: "image/png" })));
  assert.equal(session.canUndo, false);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><rect width="12" height="12"/></svg>';
  const pending = upload(new Blob([svg], { type: "image/svg+xml" }));
  session.set("name", "Newer draft");
  await assert.rejects(pending, /changed/);
  session.undo();
  await upload(new Blob([svg], { type: "image/svg+xml" }));
  const [market, partner] = session.presentation.organization;
  assert.deepEqual(market, original.organization[0]);
  assert.equal(partner.logo.full.onLight.src, market.logo.full.onLight.src);
  assert.equal(partner.logo.full.onDark, "data:image/svg+xml;base64," + btoa(svg));
  session.undo();
  assert.deepEqual(session.presentation, original);
}
{
  const example = studioExamples("furniture")[0].document;
  example.slides[1].design = { footer: { start: { text: "Local" }, end: { text: "{{slide.number}}" } } };
  const session = createEditorSession(example, { catalogs, rejectInvalid: true });
  const targets = contentStudios.furniture.objects(example, 1);
  assert.deepEqual(targets.map(item => item.path), ["slides.1.design.footer", "design.footer"]);
  contentStudios.furniture.controls(targets[0], { session }, () => {}, (_, apply) => apply({ text: "Here", date: "" }));
  assert.equal(session.presentation.slides[1].design.footer.start.text, "Here");
  assert.deepEqual(session.presentation.slides[1].design.footer.end, example.slides[1].design.footer.end);
  assert.deepEqual(session.presentation.design, example.design);
  session.undo();
  assert.deepEqual(session.presentation, example);
}
{
  const source = studioExamples("data-source")[0].document;
  const [target] = contentStudios.dataset.objects(source, 0);
  assert.deepEqual(target.parts, ["datasets", "orders.2026"]);
  const settings = inspectObject(source, 0, target, catalogs).Settings;
  assert.deepEqual(settings.consumers, ["slides.0.blocks.0.chart", "slides.0.blocks.1.table"]);
  assert.equal(settings.source.src, "orders.xlsx");
  const session = createEditorSession(source, { catalogs, rejectInvalid: true });
  contentStudios.dataset.controls(target, { session, getDocument: () => session.presentation }, () => {}, (entries, apply) => {
    const initial = Object.fromEntries(entries.map(([key,,value]) => [key, value ?? ""]));
    assert.throws(() => apply({ ...initial, cell1: "invalid" }), /number/);
    apply({ ...initial, cell1: "71" });
  }, () => 1);
  const [graph, grid] = inlineDatasets(session.presentation).slides[0].blocks;
  assert.equal(graph.chart.data.rows[1][1], 71);
  assert.equal(grid.table.rows[1][1], 71);
  assert.equal(graph.chart.data.query, "Orders!A1:B4");
  session.undo();
  assert.deepEqual(session.presentation, source);
  for (const { document } of studioExamples("template")) {
    const original = structuredClone(document);
    const concrete = filledExample(document, catalogs);
    assert.equal(concrete.template, undefined);
    assert.deepEqual(validate(concrete, { catalogs }).findings, []);
    assert.deepEqual(document, original);
  }
}
const nested = studioExamples("group")[1].document;
const nestedPath = "slides.0.blocks.0.blocks.1";
assert.deepEqual(contentStudios.group.objects(nested, 0).map(({path}) => path), ["slides.0.blocks.0", nestedPath]);
assert.deepEqual(contentStudios.composition.objects(nested, 0).map(({path}) => path), ["slides.0.blocks.0.composition", nestedPath + ".composition"]);
const multi = studioExamples("deck")[0].document;
multi.slides[1].title = [{ text: "Rich", bold: true }];
const secondSlide = contentStudios.slide.objects(multi, 1)[0];
assert.equal(secondSlide.path, "slides.1");
assert.equal(contentStudios.deck.objects(multi, 1)[0].value, multi);
const richSession = createEditorSession(multi, { catalogs, rejectInvalid: true });
contentStudios.slide.controls(secondSlide, { session: richSession }, () => {}, (entries, apply) => {
  assert.ok(!entries.some(([key]) => key === "title"));
  apply({ section: "Delivery", notes: "For the presenter" });
});
assert.deepEqual(richSession.presentation.slides[1].title, multi.slides[1].title);
assert.equal(richSession.presentation.slides[1].notes, "For the presenter");
assert.deepEqual(richSession.presentation.slides[0], multi.slides[0]);
for (const id of Object.keys(gallery.layouts)) {
  const record = studioLayoutRecord({ slides: [{ layout: id }] }, id, catalogs);
  assert.equal(record.id, id);
  assert.ok(!validateLayoutRecord(record).some((finding) => finding.severity === "error"), id);
  const deck = sampleDeck(record);
  assert.equal(validate(deck, { catalogs: [] }).valid, true, id);
  assert.equal(studioLayoutRecord(deck, id, []).name, record.name);
}
assert.throws(() => studioLayoutRecord({ slides: [] }, "absent", []), /needs a layout/);
for (const name of ["relationship-charts", "stock-and-sunburst", "error-bars-and-offset", "chart-colors-as-written"]) {
  const deck = JSON.parse(readFileSync(new URL("../../../examples/technical/" + name + ".opf.json", import.meta.url)));
  for (const index of deck.slides.keys()) {
    const [target] = chartStudio.objects(deck, index);
    const inspector = inspectObject(deck, index, target, catalogs);
    assert.ok(inspector["Resolved design"].colorScheme);
    assert.equal(inspector.Object.type, target.value.type);
    assert.ok(validate(inspector["Complete deck"], { catalogs }).valid);
  }
}
const chart = { type: "column", data: { columns: ["Region", "Sales"], rows: [["East", 5]] } };
const deck = { name: "Sales", design: { theme: "night" }, slides: [{ blocks: [{ blocks: [{ chart }] }, { chart }] }] };
const session = createEditorSession(deck, { catalogs, rejectInvalid: true });
const [first, second] = chartStudio.objects(deck, 0);
assert.equal(first.path, "slides.0.blocks.0.blocks.0.chart");
assert.equal(second.path, "slides.0.blocks.1.chart");
assert.ok(inspectObject(deck, 0, second, catalogs)["Catalog records"].default.themes);
chartStudio.controls(second, {session, getDocument: () => session.presentation}, (label, choices, initial, update) => {
  if (label === "Chart type") return;
  assert.equal(label, "Legend");
  assert.ok(choices.includes("bottom"));
  assert.equal(initial, "default");
  update("bottom");
});
assert.equal(session.presentation.slides[0].blocks[1].chart.legend, "bottom");
assert.equal(session.presentation.slides[0].blocks[0].blocks[0].chart.legend, undefined);
session.undo();
assert.deepEqual(session.presentation, deck);

// Every chart type has a real editable input. A valid deck that draws as a
// fallback or loses a series is not a demonstration of the requested type.
const chartExamples = studioExamples("chart");
assert.deepEqual(chartExamples.map(item => item.label).sort(), [...CHART_TYPES].sort());
for (const { label, document } of chartExamples) {
  const [target] = chartStudio.objects(document, 0);
  const resolved = resolveChartData(target.value, document);
  assert.ok(resolved.ok, label);
  const plan = chartDrawPlan(target.value, resolved);
  assert.equal(plan.type, label);
  assert.equal(plan.fallback, undefined, label);
  assert.deepEqual(plan.dropped, [], label);
}
{
  const control = (item) => {
    let picker;
    chartStudio.controls(item, { session, getDocument: () => session.presentation }, (name, options, initial, change) => {
      if (name === "Chart type") picker = { options, initial, change };
    });
    return picker;
  };
  const picker = control(second);
  assert.equal(picker.initial, "column");
  assert.ok(picker.options.includes("line"));
  for (const id of ["world", "stock", "bubble"]) assert.ok(!picker.options.includes(id), id);
  picker.change("line");
  assert.deepEqual(chartStudio.objects(session.presentation, 0).map(t => t.value.type), ["column", "line"]);
  session.undo();
  assert.deepEqual(session.presentation, deck);
  const protectedChart = { ...second.value, referenceLines: [{ value: 10 }] };
  session.set(second.path, protectedChart);
  const limited = control({ ...second, value: protectedChart });
  assert.ok(limited.options.includes("line"));
  assert.ok(!limited.options.includes("pie"));
  session.undo();
}

assert.deepEqual(Object.keys(contentStudios).sort(), [...studioKinds].sort());
assert.throws(() => studioExamples("__proto__"), /Unknown/);
for (const kind of studioKinds) {
  const adapter = contentStudios[kind];
  assert.equal(adapter.kind, kind);
  assert.ok(studioTitle(kind).endsWith(" Studio"));
  const examples = studioExamples(kind);
  assert.ok(examples.length >= 2);
  for (const { document, label } of examples) {
    const report = validate(document, { catalogs });
    assert.equal(report.valid, true, label);
    if (kind === "template") {
      assert.ok(report.findings.every(item => item.ruleId === "opf/variable-unfilled"), label);
    } else assert.equal(report.counts.warning, 0, label);
    const [target] = adapter.objects(document, 0);
    if (kind === "catalog" || kind === "export") {
      assert.equal(target.family, kind);
      assert.equal(target.path, target.parts.join("."));
    } else if (["narrative", "audience", "purpose", "tone", "language", "social-platform", "reference"].includes(kind)) {
      assert.equal(target.family, kind);
      assert.ok(inspectObject(document, 0, target, catalogs).Settings);
    } else if (["asset", "image", "video", "embed"].includes(kind)) {
      assert.equal(target.family, kind);
      if (kind === "asset") assert.deepEqual(target.parts, ["assets", target.id]);
      else assert.equal(target.path, "slides.0.blocks.0." + kind);
    } else if (kind === "icon" || kind === "icon-set") {
      assert.equal(target.family, kind);
      assert.match(target.path, kind === "icon" ? /^slides\.0\.(list\.0\.)?icon$/ : /^catalogs\.custom\.iconSets\.[a-z]+$/);
    } else if (["logo", "furniture", "watermark"].includes(kind)) {
      assert.equal(target.family, kind);
      assert.match(target.path, /^(organization\.logo|design\.(header|footer|watermark))$/);
    } else if (["dataset", "data-source", "variable", "template"].includes(kind)) {
      assert.equal(target.family, kind);
      assert.equal(target.path, target.parts.join("."));
    } else if (["deck", "slide", "group", "composition"].includes(kind)) {
      assert.equal(target.path, { deck: "", slide: "slides.0", group: "slides.0.blocks.0", composition: "slides.0.composition" }[kind]);
    } else if (document.design) {
      assert.equal(studioDesignKeys[target.path.split(".").at(-1)], kind);
      assert.equal(target.path, "design." + Object.keys(document.design)[0]);
    } else if (kind === "layout") {
      assert.equal(target.path, "slides.0.layout");
      const record = inspectObject(document, 0, target, catalogs).Object;
      assert.equal(record.id, document.slides[0].layout);
      assert.equal(record.regions[1].regions[0].name, "results");
    } else if (target.kind) {
      assert.equal(target.kind, kind);
      assert.equal(validate(drawingStudy(kind, target.value), { catalogs }).valid, true);
    } else if (kind === "list") assert.match(target.path, /^slides\.0\.blocks\.0\.(bullets|list)$/);
    else assert.equal(target.path, "slides.0.blocks.0." + kind);
    const edits = [];
    const session = createEditorSession(document, { catalogs, rejectInvalid: true });
    const editor = { session, getDocument: () => session.presentation };
    adapter.controls(target, editor, (name, choices, initial, update) => {
      edits.push(() => update(choices.find((choice) => choice !== initial)));
    }, (entries, update) => {
      const values = Object.fromEntries(entries.map(([key, , initial]) => [key, initial ?? ""]));
      // The first field takes a text, or one of its choices when it has them (a timeline's style).
      const [first, , initial, choices] = entries[0], key = kind === "diagram" ? "alt" : first;
      edits.push(() => update({ ...values, [key]: Array.isArray(choices) ? choices.find((choice) => choice !== (initial ?? "")) : kind === "color-scheme" || kind === "background" ? "#332266" : "Changed" }));
    });
    if (kind === "chart") edits.push(() => {
      // Some types have neither a legend nor a compatible type switch.
      // Edit the last data column through the mounted grid's command.
      const column = target.value.data.columns.length - 1;
      setChartCells(session, target.path, [{ section: "body", row: 0, column, text: "37" }]);
      assert.equal(chartStudio.objects(session.presentation, 0)[0].value.data.rows[0][column], 37);
    });
    if (kind === "catalog" && target.group !== "custom") edits.push(() => {
      assert.equal(makeLocal(editor, target), "catalogs.custom.colorSchemes.sea");
      assert.ok(session.presentation.catalogs.custom.colorSchemes.sea);
    });
    assert.ok(edits.length, label);
    for (const edit of edits) {
      edit();
      assert.notDeepEqual(session.presentation, document, label);
      assert.ok(validate(session.presentation, { catalogs }).valid, label);
      session.undo();
      assert.deepEqual(session.presentation, document, label);
    }
  }
}

// OPF 0.40: a timeline's look and an event's phase, color and icon; the short form becomes an object once the timeline has a look.
{
  const original = { slides: [{ blocks: [{ timeline: [{ when: "Q1", what: "Pilot", phase: "Prove" }, { what: "Rollout" }] }] }] };
  const session = createEditorSession(original, { catalogs, rejectInvalid: true });
  const edit = (changes) => contentStudios.timeline.controls(contentStudios.timeline.objects(session.presentation, 0)[0], { session }, assert.fail, (entries, apply) =>
    apply({ ...Object.fromEntries(entries.map(([key, , value]) => [key, value ?? ""])), ...changes }));
  const timeline = () => session.presentation.slides[0].blocks[0].timeline;
  edit({ phase0: "", phase1: "Grow", color1: "accent2", icon1: "lucide:rocket" });
  assert.deepEqual(timeline(), [{ when: "Q1", what: "Pilot" }, { what: "Rollout", phase: "Grow", color: "accent2", icon: "lucide:rocket" }]);
  edit({ style: "gantt", marker: "ring" });
  assert.deepEqual(Object.keys(timeline()), ["style", "marker", "events"]);
  edit({ start1: "2.5", marker: "" });
  assert.deepEqual([timeline().style, timeline().marker, timeline().events[1].start], ["gantt", undefined, 2.5]);
  assert.ok(validate(session.presentation, { catalogs }).valid);
}

for (const wrapped of [true, false]) {
  const events = [{ id: "launch", when: "Q3", what: "Pilot", status: "current", description: "One team" },
    { what: "Rollout", status: "planned" }, { when: "", what: "Review" }];
  const timeline = wrapped ? { name: "Plans", events } : events;
  const original = { slides: [{ blocks: [{ timeline }] }] };
  const session = createEditorSession(original, { catalogs, rejectInvalid: true });
  const adapter = contentStudios.timeline;
  const [target] = adapter.objects(original, 0);
  adapter.controls(target, { session }, assert.fail, (entries, apply) => {
    const statuses = entries.filter(([key]) => key.startsWith("status"));
    assert.deepEqual(statuses.map(([, , value]) => value), ["current", "planned", undefined]);
    for (const [, , , choices] of statuses) assert.deepEqual(choices, ["", "done", "current", "planned"]);
    const values = Object.fromEntries(entries.map(([key, , value]) => [key, value ?? ""]));
    apply({ ...values, status0: "done", status1: "", status2: "current" });
  });
  const expected = [{ ...events[0], status: "done" }, { what: "Rollout" }, { ...events[2], status: "current" }];
  assert.deepEqual(session.presentation.slides[0].blocks[0].timeline, wrapped ? { name: "Plans", events: expected } : expected);
  assert.ok(validate(session.presentation, { catalogs }).valid);
  session.undo();
  assert.deepEqual(session.presentation, original);
}

const mixed = { name: "Market", slides: [{ blocks: [{ blocks: [{
  text: [{ text: "Intro", italic: true }, { text: " link", link: "https://example.com/" }],
  bullets: ["Pack", { text: ["Check ", { text: "dates", bold: true }], level: 1 }],
  numbering: ["numbers", "none"],
}] }, { shape: "rectangle", text: "Shape label" }] }] };
const mixedSession = createEditorSession(mixed, { catalogs, rejectInvalid: true });
const mixedEditor = { session: mixedSession, getDocument: () => mixedSession.presentation };
for (const kind of ["text", "list"]) {
  const adapter = contentStudios[kind];
  const targets = adapter.objects(mixed, 0);
  assert.equal(targets.length, 1);
  const [target] = targets;
  assert.equal(target.path, "slides.0.blocks.0.blocks.0." + (kind === "text" ? "text" : "bullets"));
  assert.deepEqual(Object.keys(target.value), kind === "text" ? ["text"] : ["bullets", "numbering"]);
  const changes = {};
  adapter.controls(target, mixedEditor, (name, _choices, _state, update) => { changes[name] = update; },
    (_fields, update) => { changes.fields = update; }, () => 1);
  const before = mixed.slides[0].blocks[0].blocks[0];
  const block = () => mixedSession.presentation.slides[0].blocks[0].blocks[0];
  if (kind === "text") {
    changes.Bold("On");
    assert.deepEqual(block().text, [before.text[0], { ...before.text[1], bold: true }]);
    assert.deepEqual(block().bullets, before.bullets);
  } else {
    changes.fields({ run0: "Verify ", run1: "labels" });
    assert.deepEqual(block().bullets[1], { text: ["Verify ", { text: "labels", bold: true }], level: 1 });
    assert.deepEqual(block().text, before.text);
    mixedSession.undo();
    changes.Numbering("alpha-upper");
    assert.deepEqual(block().numbering, ["numbers", "alpha-upper"]);
  }
  mixedSession.undo();
  assert.deepEqual(mixedSession.presentation, mixed);
}

const study = studioExamples("theme")[0].document;
const marker = studioExamples("shape")[0].document;
const markerSession = createEditorSession(marker, { catalogs, rejectInvalid: true });
const presets = searchShapes();
assert.equal(new Set(presets.map((entry) => entry.name)).size, 187);
for (const { name } of presets) {
  setShapePreset(markerSession, "slides.0.blocks.0.shape", name);
  const [item] = drawingObjects(markerSession.presentation, 0, "shape");
  assert.equal(item.value.shape.name, name);
  assert.equal(item.value.text, "Dispatch");
  assert.equal(validate(drawingStudy("shape", item.value), { catalogs }).valid, true, name);
}
const drawings = { slides: [{
  blocks: [{ blocks: [{ shape: { name: "roundedRectangle", fill: "accent1", shadow: "soft", glow: { radius: 8 } } }] },
    { image: { src: "photo.png", shape: "ellipse", stroke: { width: 1 } } }],
  shapes: [{ shape: "hexagon", x: 0, y: 0, width: 0.2, height: 0.4 }],
}] };
assert.deepEqual(drawingObjects(drawings, 0, "shape").map((item) => item.path), ["slides.0.blocks.0.blocks.0.shape", "slides.0.shapes.0.shape"]);
assert.deepEqual(drawingObjects(drawings, 0, "stroke").map((item) => item.path), ["slides.0.blocks.1.image.stroke"]);
assert.deepEqual(drawingObjects(drawings, 0, "effect").map((item) => item.value), [{ shadow: "soft" }, { glow: { radius: 8 } }]);
{
  const band = { shape: { name: "rectangle", fill: "accent1" }, x: 0, y: 0.93, width: 1, height: 0.07 };
  const decorated = { name: "Harbor plan", design: { decoration: [band] }, slides: [{ title: "Spring" }, { title: "Summer", design: { decoration: [] } }] };
  const session = createEditorSession(decorated, { catalogs, rejectInvalid: true });
  const [target] = drawingObjects(decorated, 0, "shape");
  assert.equal(target.path, "design.decoration.0.shape");
  assert.deepEqual(drawingObjects(decorated, 1, "shape"), [], "An empty list on a slide hides the deck's shapes");
  setShapePreset(session, target.path, "hexagon");
  contentStudios.shape.controls(target, { session }, (label, choices, initial, update) => {
    if (label === "Rotation") update("45");
    if (label === "Fill color") update("accent2");
  }, (entries, apply) => apply({ label: "Pier 4", alt: "Pier sign" }));
  assert.deepEqual(session.presentation.design.decoration[0], { ...band, shape: { name: "hexagon", fill: "accent2", rotate: 45, alt: "Pier sign" }, text: "Pier 4" });
  for (let i = 0; i < 4; i += 1) session.undo();
  assert.deepEqual(session.presentation, decorated);
}
study.design.fontScheme = "figtree";
study.slides[0].design = { theme: "gazette" };
const designSession = createEditorSession(study, { catalogs, rejectInvalid: true });
const targets = contentStudios.theme.objects(study, 0);
assert.deepEqual(targets.map((target) => target.path), ["slides.0.design.theme", "design.theme"]);
for (const target of targets) {
  contentStudios.theme.controls(target, { session: designSession, getDocument: () => designSession.presentation }, (label, choices, initial, update) => {
    if (label === "Theme") update("night");
  });
  assert.equal(designSession.presentation.design.theme, target === targets[1] ? "night" : "studio");
  assert.equal(designSession.presentation.slides[0].design.theme, target === targets[0] ? "night" : "gazette");
  assert.equal(designSession.presentation.design.fontScheme, "figtree");
  designSession.undo();
  assert.deepEqual(designSession.presentation, study);
}
