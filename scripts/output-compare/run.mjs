// pnpm compare:output (docs/output-comparison.md)
//   --engines a,b   engines to draw with (default: all)          --cases a,b    only these cases, or a category
//   --out DIR       run directory (default: a new one in tmp)    --before DIR   an earlier run, for pictures and pixel counts
//   --import N=DIR  pictures another machine drew from --pages   --pages DIR    write the slides as HTML pages and stop
//   --prove         seed the faults and check each is found      --repeat       draw the controls twice and compare exactly
//   --update        approve this run's output                    --no-pptx      leave the PowerPoint export out
// Exit code: 0 nothing new, 1 something new (or a fault missed, or a control that did not repeat), 2 could not run.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { applyExceptions, compareLayout } from "./analyze.mjs";
import { ENGINES, captureEngine, page } from "./capture.mjs";
import { APPROVED, compareRun, layoutOf, readApproved } from "./compare.mjs";
import { FAULTS } from "./faults.mjs";
import { compareExports, exportRecords } from "./pptx.mjs";
import { summary, writeReport, writeSheets } from "./report.mjs";
import { here, loadCases, prepareCases, prepared } from "./set.mjs";

const OPTION = "default export";
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const captureAll = async (engines, cases, out) => Object.fromEntries(await Promise.all(engines.map(async (engine) => [engine, await captureEngine(engine, cases, out)])));
const failuresOf = (captured) => Object.entries(captured).flatMap(([engine, { failures }]) => failures.map((failure) => ({ engine, ...failure })));
const reprepare = (entry, svg) => prepared(entry, svg, entry.fontFiles, entry.readGeometry);

/** One line per engine and case; the approved files stay readable in a diff. */
const approvedText = (head, cases) => `{${Object.entries(head).map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(value)}, `).join("")}"cases": {\n${Object.entries(cases).map(([id, record]) => `${JSON.stringify(id)}: ${JSON.stringify(record)}`).join(",\n")}\n}}\n`;

/** Seeds every fault in the drawing and in each engine alone. Returns [{ fault, seeded, found, stage, kinds, ok }]. */
export async function prove({ engines, out, log = () => {} }) {
  const cases = await prepareCases(loadCases().filter((entry) => FAULTS.some((fault) => fault.case === entry.id)));
  const clean = path.join(out, "clean"), results = [];
  await captureAll(engines, cases, clean);
  const { records } = await compareRun({ run: clean, cases, engines, approved: () => ({ cases: {} }) });
  const approved = (name) => ({ cases: records[name] ?? {} });
  // Every engine draws every faulted slide once; the pictures then stand for a fault in the drawing or in one engine.
  const faulted = FAULTS.map((fault) => {
    const entry = cases.find((candidate) => candidate.id === fault.case);
    return { fault, entry, changed: reprepare(entry, fault.apply(entry.svg)) };
  });
  await Promise.all(faulted.map(({ changed, fault }) => captureAll(engines, [changed], path.join(out, fault.id))));
  for (const { fault, entry, changed } of faulted) {
    const run = path.join(out, fault.id);
    const layout = compareLayout(changed, records.drawing[entry.id], layoutOf(changed)).map((finding) => finding.kind);
    results.push({ fault: fault.id, seeded: "layout", stage: layout.length ? "layout" : null, kinds: layout, ok: layout.includes(fault.layout) });
    for (const engine of engines) {
      const mixed = path.join(out, `${fault.id}.${engine}`);
      cpSync(path.join(clean, "captures"), path.join(mixed, "captures"), { recursive: true });
      cpSync(path.join(run, "captures", engine), path.join(mixed, "captures", engine), { recursive: true });
      const { findings } = await compareRun({ run: mixed, cases: [entry], engines, approved, before: clean });
      const own = findings.filter((finding) => finding.against === "approved"), stages = [...new Set(own.map((finding) => finding.stage))], kinds = [...new Set(own.map((finding) => finding.kind))];
      results.push({ fault: fault.id, seeded: engine, stage: stages.join(", ") || null, kinds, ok: stages.length === 1 && stages[0] === engine && kinds.includes(fault.drawn) });
    }
    log(`${fault.id}: ${results.filter((result) => result.fault === fault.id && result.ok).length} of ${engines.length + 1} found`);
  }
  return results;
}

async function main() {
  const { values: args } = parseArgs({ options: {
    engines: { type: "string" }, cases: { type: "string" }, out: { type: "string" }, before: { type: "string" }, import: { type: "string", multiple: true }, pages: { type: "string" },
    prove: { type: "boolean" }, repeat: { type: "boolean" }, update: { type: "boolean" }, "no-pptx": { type: "boolean" },
  } });
  const engines = args.engines ? args.engines.split(",") : Object.keys(ENGINES);
  for (const engine of engines) if (!ENGINES[engine]) throw new Error(`Unknown engine ${engine}; expected ${Object.keys(ENGINES).join(", ")}`);
  const out = path.resolve(args.out ?? mkdtempSync(path.join(tmpdir(), "opf-output-")));
  if (args.prove) {
    const results = await prove({ engines, out, log: console.log });
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, "faults.json"), `${JSON.stringify(results, null, 1)}\n`);
    const missed = results.filter((result) => !result.ok);
    for (const miss of missed) console.log(`MISSED ${miss.fault} seeded in ${miss.seeded}: stage ${miss.stage}, ${miss.kinds.join(", ") || "nothing"}`);
    console.log(`${results.length - missed.length} of ${results.length} seeded faults found at the stage they were put in.`);
    return missed.length ? 1 : 0;
  }
  const wanted = args.cases?.split(",");
  const list = loadCases().filter((entry) => !wanted || wanted.includes(entry.id) || wanted.includes(entry.category));
  if (!list.length) throw new Error("No case matches --cases");
  if (args.update && wanted) throw new Error("--update approves the whole set; leave --cases out");
  if (args.repeat) {
    const cases = await prepareCases(list.filter((entry) => entry.control)), [first, second] = [path.join(out, "first"), path.join(out, "second")];
    const failures = [...failuresOf(await captureAll(engines, cases, first)), ...failuresOf(await captureAll(engines, cases, second))];
    if (failures.length) throw new Error(failures.map((failure) => `${failure.engine} ${failure.id}: ${failure.message}`).join("; "));
    const { records } = await compareRun({ run: first, cases, engines, approved: () => ({ cases: {} }) });
    const again = await compareRun({ run: second, cases, engines, approved: () => ({ cases: {} }) });
    const changed = engines.flatMap((engine) => cases.filter(({ id }) => records[engine][id].whole !== again.records[engine][id].whole || records[engine][id].textless !== again.records[engine][id].textless).map(({ id }) => `${engine} ${id}`));
    console.log(`${cases.length * engines.length - changed.length} of ${cases.length * engines.length} control pictures repeat exactly.${changed.length ? ` Not: ${changed.join(", ")}` : ""}`);
    return changed.length ? 1 : 0;
  }
  const cases = await prepareCases(list);
  if (args.pages) {
    mkdirSync(args.pages, { recursive: true });
    for (const entry of cases) for (const [suffix, svg] of [["", entry.svg], [".textless", entry.textless]]) writeFileSync(path.join(args.pages, `${entry.id}${suffix}.html`), page(svg));
    console.log(`Wrote ${cases.length * 2} pages to ${args.pages}`);
    return 0;
  }
  const imports = Object.fromEntries((args.import ?? []).map((value) => value.split(/=(.*)/su).slice(0, 2)));
  for (const [name, directory] of Object.entries(imports)) {
    if (!directory || !existsSync(directory)) throw new Error(`--import ${name}: no directory ${directory}`);
    cpSync(directory, path.join(out, "captures", name), { recursive: true });
  }
  // Observe both promises immediately. A failed export must reach the CLI's error handler even if a browser fails first.
  const [captured, exports] = await Promise.all([captureAll(engines, cases, out), args["no-pptx"] ? null : exportRecords(list)]);
  const failures = failuresOf(captured);
  const versions = { ...Object.fromEntries(Object.entries(captured).map(([engine, { version }]) => [engine, version])), ...Object.fromEntries(Object.keys(imports).map((name) => [name, "imported"])) };
  const { findings, records } = await compareRun({ run: out, cases, engines, imports, before: args.before });
  if (exports) findings.push(...compareExports(list, readApproved("pptx").exports ?? {}, exports));
  const exceptions = readJson(path.join(here, "expected.json")).expected.filter((entry) => engines.includes(entry.engine) && [entry.cases].flat().some((id) => list.some((candidate) => candidate.id === id)));
  const stale = applyExceptions(findings, exceptions), fresh = findings.filter((finding) => finding.status === "new");
  const order = ["layout", ...Object.keys(ENGINES), ...Object.keys(imports), "pptx"];
  const report = {
    cases: cases.length, versions, seconds: Object.fromEntries(Object.entries(captured).map(([engine, { seconds }]) => [engine, seconds])), scale: 1, option: OPTION,
    firstStage: order.find((stage) => fresh.some((finding) => finding.stage === stage)) ?? null, failures, findings, stale,
    slides: cases.map(({ id, category, control, deck, slide, width, height, families }) => ({ id, category, control: Boolean(control), deck, slide, width, height, fonts: families })),
  };
  const beforeReport = args.before && path.join(args.before, "report.json");
  const sheets = await writeSheets({ run: out, before: args.before, findings: fresh, cases, versions, beforeVersions: beforeReport && existsSync(beforeReport) ? readJson(beforeReport).versions : {}, option: OPTION });
  report.sheets = sheets.written;
  report.sheetsSkipped = sheets.skipped;
  writeReport(out, report);
  console.log(`${summary({ report })}\nRun directory: ${out}`);
  if (args.update) {
    if (failures.length) throw new Error("Nothing approved: some slides were not drawn");
    mkdirSync(APPROVED, { recursive: true });
    writeFileSync(path.join(APPROVED, "drawing.json"), approvedText({}, records.drawing));
    for (const engine of engines) writeFileSync(path.join(APPROVED, `${engine}.json`), approvedText({ version: versions[engine] }, records[engine]));
    if (exports) writeFileSync(path.join(APPROVED, "pptx.json"), `${JSON.stringify({ exports }, null, 1)}\n`);
    console.log("Approved this run's output.");
  }
  if (failures.length) return 2;
  return fresh.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => { process.exitCode = code; }, (error) => { console.error(`compare:output could not run: ${error.stack ?? error}`); process.exitCode = 2; });
}
