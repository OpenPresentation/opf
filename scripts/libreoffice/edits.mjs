#!/usr/bin/env node
// The edit cases in LibreOffice (docs/libreoffice.md, "Edits"): for each qualification deck of a finished run of run.mjs, make one
// edit at a time in LibreOffice, let it write a PowerPoint copy, read the copy back with OPF and check that the edit is in the deck.
//
//   node scripts/libreoffice/edits.mjs --run artifacts/libreoffice [--deck <id>,...] [--soffice <path>] [--processes 2]
//
// It reads <run>/native (the shared result format) and <run>/inputs, edits in the opf font profile, adds `verbs.edits` to each
// result.json, and writes <run>/edits.json and <run>/edits.md. It reports and exits 0 whatever the edits did; 2 when it could not run.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assertValid, judgedByLook } from "../native-acceptance/apps/impress/from-libreoffice.mjs";
import { EDIT_CASES as POWERPOINT_CASES } from "../native-acceptance/apps/powerpoint/driver.mjs";
import { editPath } from "../native-acceptance/core/result/result.mjs";
import { fixedNumbers, landed } from "./edit-checks.mjs";
import { prepareProfile } from "./fonts.mjs";
import { readPptx } from "./pptx-model.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const environment = JSON.parse(readFileSync(path.join(here, "environment.json"), "utf8"));
const SCRIPT = path.resolve(here, "../native-acceptance/apps/impress/impress-edits.py");
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

/** PowerPoint's edit cases, and a change of the charts' own data. */
export const EDIT_CASES = Object.freeze([...POWERPOINT_CASES, { id: "change-chart-data", what: "change a number of every chart" }]);

function parseArgs(argv) {
  const options = { decks: [], processes: 2 };
  for (let index = 0; index < argv.length; index += 2) {
    const [arg, value] = [argv[index], argv[index + 1]];
    if (value === undefined) throw new Error(`${arg} needs a value`);
    if (arg === "--run") options.run = path.resolve(value);
    else if (arg === "--deck") options.decks.push(...value.split(",").filter(Boolean));
    else if (arg === "--soffice") options.soffice = value;
    else if (arg === "--processes") options.processes = Number(value);
    else throw new Error(`unknown argument ${arg}`);
  }
  if (!options.run) throw new Error("usage: edits.mjs --run <output folder of run.mjs> [--deck <id>,...] [--soffice <path>] [--processes <n>]");
  if (!Number.isInteger(options.processes) || options.processes < 1) throw new Error("--processes needs a whole number of at least 1");
  return options;
}

/** One LibreOffice with its own user profile edits `files`, one after the other. -> its answers, or an error. */
function editFiles(files, { soffice, work, env }) {
  mkdirSync(work, { recursive: true });
  const plan = path.join(work, "plan.json"), answers = path.join(work, "answers.json");
  writeFileSync(plan, json({ soffice, userDir: path.join(work, "lo-user"), files }));
  return new Promise((resolve, reject) => {
    let output = "";
    const child = spawn(path.join(path.dirname(soffice), "python"), [SCRIPT, plan, answers], { env: { ...process.env, ...env, SAL_USE_VCLPLUGIN: "svp" }, stdio: ["ignore", "pipe", "pipe"] });
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { output += chunk; });
    child.on("error", reject);
    child.on("close", (status) => {
      writeFileSync(path.join(work, "edits.log"), output);
      if (!existsSync(answers)) reject(new Error(`LibreOffice's edit script ended with ${status}: ${output.trim().slice(-600)}`));
      else resolve(readJson(answers).files);
    });
  });
}

/** `files` in `count` groups of about the same size in bytes. */
export function split(files, count) {
  const groups = Array.from({ length: Math.min(count, files.length) }, () => ({ size: 0, files: [] }));
  for (const file of [...files].sort((left, right) => right.size - left.size)) {
    const group = groups.reduce((least, next) => (next.size < least.size ? next : least));
    group.files.push(file);
    group.size += file.size;
  }
  return groups.map((group) => group.files);
}

export function editsMarkdown(rows) {
  const lines = ["## Edits made in LibreOffice", "", "| Edit | Decks | In the deck OPF reads back | Not there | Failed |", "| --- | --- | --- | --- | --- |"];
  for (const { id, what } of EDIT_CASES) {
    const made = rows.filter((row) => row.edit === id && row.result !== "not-applicable");
    const count = (result) => made.filter((row) => row.result === result).length;
    lines.push(`| ${what} | ${made.length} | ${count("kept")} | ${count("lost")} | ${count("failed")} |`);
  }
  const charts = rows.reduce((sum, row) => sum + (row.charts ?? 0), 0), fixed = rows.reduce((sum, row) => sum + (row.chartsWithFixedNumbers ?? 0), 0);
  if (charts) lines.push("", `${charts} charts changed; beside ${fixed} of them OPF draws numbers as text boxes, which keep the old value.`);
  const open = rows.filter((row) => row.result === "lost" || row.result === "failed");
  const crashed = rows.filter((row) => row.crashed).length;
  if (crashed) lines.push("", `LibreOffice crashed during ${crashed} of these edits and was started again: a copy written before the crash counts, any other edit was tried once more.`);
  if (open.length) lines.push("", ...open.map((row) => `- ${row.id}, ${row.edit}: ${row.detail}`));
  return `${lines.join("\n")}\n`;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const soffice = options.soffice ?? environment.libreoffice.program;
  const native = path.join(options.run, "native"), inputs = path.join(options.run, "inputs");
  const { convert } = await import("@openpresentation/opf");
  const read = async (file) => JSON.parse(new TextDecoder().decode((await convert(new Uint8Array(readFileSync(file)), { format: "json" })).files[0].bytes));

  const results = readJson(path.join(native, "run.json")).files
    .map((entry) => ({ file: path.join(native, entry.result), result: readJson(path.join(native, entry.result)) }))
    .filter(({ result }) => judgedByLook(result) && result.verbs.open.status === "done" && (!options.decks.length || options.decks.includes(result.file.deck)));
  if (!results.length) throw new Error("no qualification deck of this run was opened in the opf font profile");

  const work = path.join(options.run, "edits-work");
  const profileDir = path.join(work, "opf");
  mkdirSync(profileDir, { recursive: true });
  const { env } = await prepareProfile("opf", profileDir);
  const files = results.map(({ file, result }) => {
    const input = path.join(inputs, result.file.path);
    return { id: result.file.id, input, dir: path.dirname(file), edits: EDIT_CASES.map((edit) => edit.id), size: readFileSync(input).length };
  });
  const answers = new Map((await Promise.all(split(files, options.processes).map((group, index) => editFiles(group, { soffice, env, work: path.join(work, String(index + 1)) })))).flat().map((entry) => [entry.id, entry.edits]));

  const rows = [];
  for (const { file, result } of results) {
    const folder = path.dirname(file), unedited = path.join(folder, result.verbs.resave.path ?? "resaved.pptx");
    let before = null, source = null;
    result.verbs.edits = [];
    for (const answer of answers.get(result.file.id) ?? []) {
      const edit = { id: answer.id, what: answer.what ?? EDIT_CASES.find((entry) => entry.id === answer.id).what, path: editPath(answer.id), status: answer.status, seconds: answer.seconds, ...(answer.message ? { message: answer.message } : {}) };
      const row = { id: result.file.id, edit: answer.id, result: answer.status === "not-run" ? "not-applicable" : "failed", ...(answer.crashed ? { crashed: true } : {}), ...(answer.message ? { detail: answer.message } : {}) };
      if (answer.status === "done") {
        const copy = path.join(folder, edit.path);
        try {
          const after = await read(copy);
          edit.import = { status: "imported", slideCount: after.slides.length };
          // A changed number and a moved shape are measured against the unedited copy, which is the same but for the edit.
          if (answer.expect.charts) before ??= await read(unedited);
          if (answer.expect.moved) source ??= readPptx(readFileSync(unedited));
          const edited = readPptx(readFileSync(copy));
          const shapes = (model, slide) => model?.slides[slide - 1]?.shapes ?? [];
          const check = landed(answer.expect, { before, after, shapes: { before: shapes(source, answer.expect.slide), after: shapes(edited, answer.expect.slide) } });
          row.result = check.ok ? "kept" : "lost";
          if (check.detail) row.detail = edit.message = check.detail;
          if (answer.expect.charts) {
            row.charts = answer.expect.charts.length;
            row.chartsWithFixedNumbers = answer.expect.charts.filter((chart) => fixedNumbers(shapes(edited, chart.slide), chart.chart) > 0).length;
          }
        } catch (error) {
          const message = String(error?.message ?? error).slice(0, 300);
          edit.import ??= { status: "failed", error: message };
          row.detail = message;
        }
      }
      result.verbs.edits.push(edit);
      rows.push(row);
    }
    assertValid("result", result, path.relative(native, file));
    writeFileSync(file, json(result));
  }
  const markdown = editsMarkdown(rows);
  writeFileSync(path.join(options.run, "edits.json"), json({ schemaVersion: 1, edits: rows }));
  writeFileSync(path.join(options.run, "edits.md"), markdown);
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, markdown, { flag: "a" });
  console.log(markdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 2;
  });
}
