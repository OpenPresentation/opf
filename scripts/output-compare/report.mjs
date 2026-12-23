// The report of a run: report.json, summary.md and one labeled before/after sheet for every new finding (docs/output-comparison.md).
// Sheets and pictures are evidence: they stay in the run directory and are never committed.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { writeSheet } from "../native-acceptance/core/compare/sheet.mjs";
import { KINDS } from "./analyze.mjs";
import { ENGINES } from "./capture.mjs";
import { pictureFile } from "./compare.mjs";

const MAX_SHEETS = 60;
const labelOf = (engine) => ENGINES[engine]?.label ?? engine;
const clean = (text) => String(text ?? "").replace(/[\u2066-\u2069]/gu, "").replaceAll("|", "\\|");
const placeText = ({ path: at, text, detail }) => `${text ? `"${clean(text)}" ` : at ? `${at} ` : ""}${clean(detail)}`;

/** One sheet per case, stage and side: what it is compared with on the left, what was drawn now on the right, the change framed. */
export async function writeSheets({ run, before, findings, cases, versions, beforeVersions = {}, option }) {
  const groups = Map.groupBy(findings.filter((finding) => ENGINES[finding.stage] || versions[finding.stage]), (finding) => `${finding.case}.${finding.stage}.${finding.against === "page" ? "approved" : finding.against}`);
  const written = [];
  for (const [name, group] of [...groups].slice(0, MAX_SHEETS)) {
    const [{ case: id, stage, against }] = group, entry = cases.find((candidate) => candidate.id === id);
    const frames = group.flatMap((finding) => finding.places).filter((place) => place.box)
      .map(({ box: [x0, y0, x1, y1] }) => [Math.max(0, x0 - 4) / entry.width, Math.max(0, y0 - 4) / entry.height, Math.min(entry.width, x1 + 4) / entry.width, Math.min(entry.height, y1 + 4) / entry.height]);
    const caption = group.map((finding) => `${KINDS[finding.kind]}: ${finding.places.slice(0, 2).map(placeText).join("; ")}${finding.places.length > 2 ? ` and ${finding.places.length - 2} more` : ""}`).join(". ");
    const own = !ENGINES[against], left = own ? before && pictureFile(before, stage, id) : pictureFile(run, against, id);
    const panels = [{ image: pictureFile(run, stage, id), head: `${own ? "After: " : ""}${labelOf(stage)} ${versions[stage] ?? ""}`, caption: `${option} · ${caption}`, frames, app: true }];
    if (left && existsSync(left)) panels.unshift({ image: left, head: own ? `Before: ${labelOf(stage)} ${beforeVersions[stage] ?? ""}` : `${labelOf(against)} ${versions[against] ?? ""}`, caption: option, frames });
    const out = path.join(run, "sheets", `${name}.jpg`);
    await writeSheet({ out, title: `${entry.deck} · slide ${entry.slide} · ${entry.category}`, panels, width: panels.length > 1 ? 2400 : 1280 });
    written.push(path.relative(run, out));
  }
  return { written, skipped: Math.max(0, groups.size - MAX_SHEETS) };
}

export function summary({ report }) {
  const fresh = report.findings.filter((finding) => finding.status === "new"), expected = report.findings.length - fresh.length;
  const lines = ["# Full-resolution output comparison", ""];
  if (report.failures.length) lines.push(`**Not drawn: ${report.failures.length}.** ${report.failures.map((failure) => `${failure.engine} ${failure.id}: ${failure.message}`).join("; ")}`, "");
  lines.push(`${report.cases} slides in ${Object.keys(report.versions).length} engines: **${fresh.length} new**, ${expected} expected.`, "");
  if (report.firstStage) lines.push(`First stage that differs: **${report.firstStage}**.`, "");
  if (fresh.length) {
    lines.push("| Slide | Stage | Against | What | Where |", "| --- | --- | --- | --- | --- |");
    for (const finding of fresh) lines.push(`| ${finding.case}${finding.control ? " (control)" : ""} | ${finding.stage} | ${finding.against} | ${KINDS[finding.kind]} | ${finding.places.slice(0, 3).map(placeText).join("; ")}${finding.places.length > 3 ? ` and ${finding.places.length - 3} more` : ""} |`);
    lines.push("");
  }
  if (report.stale.length) lines.push("Expected differences that no longer happen; remove them from `expected.json`:", "", ...report.stale.map((entry) => `- ${entry.engine}, ${[entry.cases].flat().join(", ")}: ${entry.reason}`), "");
  lines.push(`Engines: ${Object.entries(report.versions).map(([engine, version]) => `${labelOf(engine)} ${version}`).join("; ")}`, "");
  return lines.join("\n");
}

export function writeReport(run, report) {
  mkdirSync(run, { recursive: true });
  writeFileSync(path.join(run, "report.json"), `${JSON.stringify(report, null, 1)}\n`);
  writeFileSync(path.join(run, "summary.md"), summary({ report }));
}
