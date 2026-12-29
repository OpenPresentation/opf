// Shared helpers for the pure content conversions (`@openpresentation/opf/convert`). Internal module.
import { mathToText, parseMath } from "../math.js";
import { validate } from "../validator.js";

/** Content fields a payload can hold; a block with exactly one of them is a convertible leaf. */
export const CONTENT_KEYS = ["text", "list", "bullets", "image", "video", "views", "embed", "chart", "table", "code", "metric", "quote", "timeline", "diagram", "math"] as const;
export type ContentKey = (typeof CONTENT_KEYS)[number];
/** Slide-only fields: a payload that has any of them is a slide, not a block. */
export const SLIDE_ONLY_KEYS = ["title", "subtitle", "tag", "layout", "design", "notes", "section", "hidden", "beat"] as const;

export type Json = any;
export type Obj = Record<string, any>;

/**
 * Raised when a conversion is refused. `code` is `not-convertible` when the pair or the content has no
 * safe mapping (the message says why and what to change) and `invalid-output` when the result would not
 * validate as OPF (a bug in a converter or an input outside the supported shapes).
 */
export class OPFConversionError extends Error {
  readonly code: "not-convertible" | "invalid-output";
  readonly details: Record<string, unknown>;
  constructor(code: "not-convertible" | "invalid-output", message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "OPFConversionError";
    this.code = code;
    this.details = details;
  }
}

export const refuse = (message: string, details: Record<string, unknown> = {}): OPFConversionError => new OPFConversionError("not-convertible", message, details);

/** What every conversion reports: nothing is lost when `lossless` is true, otherwise `loss` names what is not carried over. */
export interface ConversionReport {
  /** True when everything in the source is carried over (formatting, structure and metadata included). */
  lossless: boolean;
  /** Human-readable names of what the result cannot carry, for example `text formatting` or `list nesting levels`. Empty when lossless. */
  loss: string[];
}

export class Loss {
  readonly list: string[] = [];
  note(message: string): void {
    if (!this.list.includes(message)) this.list.push(message);
  }
  merge(other: readonly string[]): void {
    for (const message of other) this.note(message);
  }
}
export const report = (loss: readonly string[]): ConversionReport => ({ lossless: loss.length === 0, loss: [...loss] });

export const isRecord = (value: unknown): value is Obj => !!value && typeof value === "object" && !Array.isArray(value);
export const clone = <T>(value: T): T => structuredClone(value);
export const own = (value: object, key: string): boolean => Object.hasOwn(value, key);
export const same = (a: unknown, b: unknown): boolean => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (isRecord(value)) return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  return value;
}

/** True when the object holds slide-level fields, so it must validate as a slide rather than a block. */
export const isSlideLike = (payload: Obj): boolean => SLIDE_ONLY_KEYS.some((key) => own(payload, key));

/** The content keys a payload holds, in key order. */
export const contentKeysOf = (payload: Obj): ContentKey[] => CONTENT_KEYS.filter((key) => payload[key] !== undefined);

/**
 * Validate a candidate payload, slide or run of slides as OPF. A block is validated inside a one-block
 * slide; a payload with slide-level fields is validated as the slide itself. Throws `invalid-output`.
 */
export function assertValidOutput(value: Obj | Obj[], as: "block" | "slide" | "slides" = "block", context: Obj = {}): void {
  const slides = as === "slides" ? (value as Obj[]) : as === "slide" ? [value as Obj] : [{ blocks: [value] }];
  // RR-54: a dataset-backed chart or table validates with the document's datasets. Without them (a slide-only
  // edit) the dataset references cannot be checked here and are left to the caller's document validation.
  // Citations likewise resolve against supplied document references, or remain the enclosing document's check.
  // An explicit empty references list is still a context: it must reject unknown citations.
  // FR-04: a dataset names its data source by id, so the document's data sources travel with its datasets.
  const datasets = isRecord(context.datasets) ? context.datasets : undefined;
  const datasources = isRecord(context.datasources) ? context.datasources : undefined;
  const referencesProvided = own(context, "references");
  // FR-03: the slides here are a part of a deck, so a slide link in them is the enclosing document's check.
  const report = validate({ ...(datasets ? { datasets } : {}), ...(datasources ? { datasources } : {}), ...(referencesProvided ? { references: context.references } : {}), slides }, { only: ["format"], slideLinks: false });
  const errors = report.findings.filter((entry) => entry.severity === "error").filter((entry) =>
    (datasets || (entry.ruleId !== "opf/dataset-unknown" && entry.ruleId !== "opf/dataset-field-unknown")) &&
    (datasources || entry.ruleId !== "opf/datasource-unknown") &&
    (referencesProvided || entry.ruleId !== "opf/cite-unknown-reference"));
  if (errors.length) {
    const first = errors[0];
    throw new OPFConversionError("invalid-output", `The converted content is not valid OPF: ${first?.message ?? "unknown error"}${first?.path ? ` (${first.path})` : ""}.`, { issues: errors });
  }
}
/** Validate an owner payload as a block, or as a slide when it carries slide fields. */
export const assertValidOwner = (owner: Obj, context: Obj = {}): void => assertValidOutput(owner, isSlideLike(owner) ? "slide" : "block", context);

// --- text runs --------------------------------------------------------------------------------

export const FORMATTING = ["bold", "italic", "underline", "strikethrough", "color", "fontSize", "fontFamily", "link", "superscript", "subscript", "code", "language", "fontWeight", "letterSpacing", "caps"] as const;
// Annotations are run metadata too, but are not Markdown character-format syntax.
const RUN_METADATA = [...FORMATTING, "cite", "footnote"] as const;
export type Run = string | Obj;
export const isPlainRun = (run: Run): boolean => typeof run === "string" || (isRecord(run) && run.math === undefined && !RUN_METADATA.some((key) => run[key] !== undefined));
/** The text of a run; an equation reads as its words ("(a)/(b)"), and is moved whole. */
export const runText = (run: Run): string => (typeof run === "string" ? run : typeof run.math === "string" ? mathWords(run.math) : (run.text ?? ""));
const mathWords = (source: string): string => { const { node, issue } = parseMath(source); return issue ? source : mathToText(node); };
export const runsOf = (value: unknown): Run[] => (typeof value === "string" ? [value] : Array.isArray(value) ? (value as Run[]) : []);
export const plainOf = (value: unknown): string => runsOf(value).map(runText).join("");
export const hasFormatting = (value: unknown): boolean => runsOf(value).some((run) => !isPlainRun(run));
const NEWLINE = /\r\n|\r|\n/;

/** TextRun[] split at line breaks, keeping each run's formatting. Empty lines are kept. */
export function splitRuns(runs: Run[]): Run[][] {
  const lines: Run[][] = [[]];
  for (const run of runs) {
    if (typeof run !== "string" && run.math !== undefined) { lines.at(-1)!.push(run); continue; }
    const parts = runText(run).split(NEWLINE);
    parts.forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part === "") return;
      lines[lines.length - 1]!.push(typeof run === "string" ? part : { ...run, text: part });
    });
  }
  return lines;
}
export function mergeRuns(runs: Run[]): Run[] {
  const merged: Run[] = [];
  for (const run of runs) {
    if (typeof run === "string" && typeof merged.at(-1) === "string") merged[merged.length - 1] += run;
    else merged.push(run);
  }
  return merged;
}
export const linePlain = (line: Run[]): string => line.map(runText).join("");
export const lineIsPlain = (line: Run[]): boolean => line.every(isPlainRun);
/** A line as a ListItem/TextRun value: a string when plain, otherwise the runs. */
export const lineValue = (line: Run[]): string | Run[] => (lineIsPlain(line) ? linePlain(line) : mergeRuns(line));
/** The part of a text value between two offsets of its characters: a string when plain, otherwise its runs. */
export function sliceText(value: unknown, start: number, end: number): string | Run[] {
  const part: Run[] = [];
  let at = 0;
  for (const run of runsOf(value)) {
    const text = runText(run), cut = text.slice(Math.max(0, start - at), Math.max(0, end - at));
    at += text.length;
    if (cut) part.push(typeof run === "string" ? cut : run.math !== undefined ? run : { ...run, text: cut });
  }
  return lineValue(part);
}
/** Text values joined by a separator, empty ones left out. */
export const joinText = (values: unknown[], separator: string): Run[] => values.filter((value) => plainOf(value) !== "").flatMap((value, index) => [...(index ? [separator] : []), ...runsOf(value)]);
/** Lines joined with newlines: a string when plain, otherwise TextRun[]. */
export function joinLines(lines: Run[][]): string | Run[] {
  if (lines.every(lineIsPlain)) return lines.map(linePlain).join("\n");
  const runs: Run[] = [];
  lines.forEach((line, index) => {
    if (index > 0) runs.push("\n");
    runs.push(...line);
  });
  return mergeRuns(runs);
}
/** Concatenate two rich text values (string or TextRun[]) without adding anything between them. */
export function concatText(a: unknown, b: unknown): string | Run[] {
  if (typeof a === "string" && typeof b === "string") return a + b;
  return mergeRuns([...runsOf(a), ...runsOf(b)]);
}
