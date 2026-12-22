// Judges one run (docs/output-comparison.md): first the drawing, then every engine against its approved output, then every
// engine against the reference engine of the same run, in slide units.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { LIMITS, compareDimensions, compareGlyphs, compareLayout, compareShapes, compareText, layoutRecord, measureText } from "./analyze.mjs";
import { ENGINES, sharp } from "./capture.mjs";
import { drawingOnly, here, sha256 } from "./set.mjs";

export const APPROVED = path.join(here, "approved");
const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);
export const readApproved = (name, directory = APPROVED) => readJson(path.join(directory, `${name}.json`), { cases: {} });
export const layoutOf = (entry) => layoutRecord(entry, sha256(drawingOnly(entry.svg)));

export const pictureFile = (run, engine, id, textless = false) => path.join(run, "captures", engine, `${id}${textless ? ".textless" : ""}.png`);

export async function loadPixels(file) {
  const { data, info } = await sharp(file).flatten({ background: "#ffffff" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
async function loadPair(run, engine, id) {
  const files = [pictureFile(run, engine, id), pictureFile(run, engine, id, true)];
  return files.every((file) => existsSync(file)) ? { whole: await loadPixels(files[0]), textless: await loadPixels(files[1]) } : null;
}
const hashOf = ({ data, width, height }) => createHash("sha256").update(`${width}x${height}:`).update(data).digest("hex").slice(0, 32);

/** What an engine's picture of a case is approved as. */
export const pictureRecord = (entry, { whole, textless }) => ({
  width: whole.width, height: whole.height, whole: hashOf(whole), textless: hashOf(textless), ink: measureText(whole, textless, entry.geometry.segments),
});

function compareOwn(entry, approved, record, pair, before) {
  if (approved.whole === record.whole && approved.textless === record.textless) return [];
  const { segments, charts } = entry.geometry;
  const findings = [
    ...(approved.width === record.width && approved.height === record.height ? [] : [{ kind: "dimensions", places: [{ path: null, box: null, detail: `${approved.width} x ${approved.height} is ${record.width} x ${record.height}` }] }]),
    ...compareText(segments, approved.ink, record.ink, LIMITS.own),
  ];
  const textless = approved.textless !== record.textless;
  if (before) {
    const shapes = compareShapes(before.textless, pair.textless, charts);
    findings.push(...shapes.findings);
    findings.push(...compareGlyphs(before.whole, pair.whole, segments, approved.ink, pathsOf(findings), LIMITS.own));
    if (!findings.length) findings.push({ kind: "pixels", places: [{ path: null, box: null, detail: `${compareShapes(before.whole, pair.whole, []).antialias} pixels` }] });
  } else if (textless) findings.push({ kind: "drawing", places: [{ path: null, box: null, detail: "the picture without its text changed; give --before to see where" }] });
  else if (!findings.length) findings.push({ kind: "pixels", places: [{ path: null, box: null, detail: "give --before to count them" }] });
  return findings;
}
const pathsOf = (findings) => new Set(findings.flatMap((finding) => finding.places.map((place) => place.path)));

function compareAcross(entry, reference, drawn) {
  const { segments, charts } = entry.geometry;
  const findings = [...compareText(segments, reference.record.ink, drawn.record.ink, LIMITS.cross), ...compareShapes(reference.pair.textless, drawn.pair.textless, charts).findings];
  return [...findings, ...compareGlyphs(reference.pair.whole, drawn.pair.whole, segments, reference.record.ink, pathsOf(findings), LIMITS.cross)];
}

/**
 * Compares a run's captures. Returns { findings, records }, where records[engine][case] is what --update would approve.
 *   run       the directory with captures/<engine>/
 *   approved  (name) => { cases }, the approved records by "drawing" or engine
 *   before    another run directory whose pictures show where an engine's own output changed
 */
export async function compareRun({ run, cases, engines, approved = readApproved, before, imports = {} }) {
  const findings = [], records = { drawing: {} };
  const add = (stage, against, entry, list) => {
    for (const { kind, places } of list) findings.push({ case: entry.id, category: entry.category, control: Boolean(entry.control), stage, against, kind, places });
  };
  const drawing = approved("drawing").cases, own = Object.fromEntries(engines.map((engine) => [engine, approved(engine).cases]));
  for (const entry of cases) {
    const layout = layoutOf(entry), drawn = {};
    records.drawing[entry.id] = layout;
    if (drawing[entry.id]) add("layout", "approved", entry, compareLayout(entry, drawing[entry.id], layout));
    for (const engine of [...engines, ...Object.keys(imports)]) {
      const pair = await loadPair(run, engine, entry.id);
      if (!pair) continue;
      const record = pictureRecord(entry, pair), reference = ENGINES[engine]?.reference ?? (imports[engine] ? "chromium" : null);
      drawn[engine] = { pair, record };
      records[engine] = { ...records[engine], [entry.id]: record };
      const size = compareDimensions(entry, record);
      add(engine, "page", entry, size);
      const known = own[engine]?.[entry.id];
      if (known) add(engine, "approved", entry, compareOwn(entry, known, record, pair, before && known.whole !== record.whole ? await loadPair(before, engine, entry.id) : null));
      // A picture of the wrong size is reported, not stretched to fit.
      if (!size.length && reference && drawn[reference]) add(engine, reference, entry, compareAcross(entry, drawn[reference], drawn[engine]));
    }
  }
  return { findings, records };
}
