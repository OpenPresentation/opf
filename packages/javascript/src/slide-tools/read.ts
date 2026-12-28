// What reading a Marp or a Slidev deck shares: the options, the lenient YAML, comments, and the checked result. Internal module.
import { parseDocument } from "yaml";
import { checkCatalogsOption, type Catalog } from "../catalog-refs.js";
import { type Obj, isRecord } from "../convert/shared.js";
import type { Finding, FindingLocation, FindingReport } from "../generated/types/finding.js";
import { NOT_CHECKED } from "../not-checked.js";
import type { Presentation } from "../types.js";
import { type ValidateOptions, type ValidationReport, validate } from "../validator.js";
import { fenceClose, fenceStart } from "../markdown/parse.js";
import { Ctx, type Line, type Range, splitLines } from "../markdown/support.js";

export interface FromSlideToolOptions {
  /** Deck properties used when the file does not set them (for example `{ name: "Title" }`). */
  defaults?: Record<string, unknown>;
  /** Check the result with `validate`: `true` (the default) checks `format` and `references`; options pick other rules; `false` skips the check. */
  validate?: boolean | ValidateOptions;
  /** Catalogs the host registered, for the references check. Nothing is fetched. */
  catalogs?: readonly Catalog[];
}

export interface FromSlideToolResult extends ValidationReport {
  /** The deck. Always an object; when `valid` is false it is a best effort that does not validate. */
  presentation: Presentation;
  valid: boolean;
  /** What has no OPF form and other findings, in source order, each with `location` (UTF-16 offset and length, one-based line and column). */
  findings: (Finding & { location: FindingLocation })[];
}

/** Lines of the source, without a byte order mark. */
export function sourceLines(source: string): Line[] {
  const lines = splitLines(source);
  return lines[0]?.text.startsWith("\uFEFF") ? [{ ...lines[0], text: lines[0].text.slice(1), start: lines[0].start + 1 }, ...lines.slice(1)] : lines;
}

/** YAML as the tools read it: `color: #fff` is a color, not a comment, and a text that is no mapping gives undefined. */
export function looseYaml(text: string): Obj | undefined {
  const loose = text.replace(/^([ \t]*[\w$-]+[ \t]*:[ \t]+)([#*&@`%!][^\r\n]*?)[ \t]*$/gm, (whole, key: string, value: string) => (/^[&*]\w+$/.test(value) ? whole : `${key}${JSON.stringify(value)}`));
  const doc = parseDocument(loose, { schema: "core", uniqueKeys: false, prettyErrors: false });
  if (doc.errors.length) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(JSON.stringify(doc.toJS({ maxAliasCount: 20 }) ?? null));
  } catch {
    return undefined;
  }
  return isRecord(value) ? value : undefined;
}

export interface Comment {
  text: string;
  range: Range;
  /** Nothing but white space follows it on the slide. */
  last: boolean;
}

/** Take the HTML comments out of a slide's lines, outside fences and code spans. */
export function takeComments(lines: readonly Line[]): { lines: Line[]; comments: Comment[] } {
  const out: Line[] = [], comments: Comment[] = [];
  let fence: RegExp | undefined, open: { parts: string[]; start: number } | undefined;
  for (const [index, line] of lines.entries()) {
    if (fence) {
      if (fence.test(line.text)) fence = undefined;
      out.push(line);
      continue;
    }
    if (!open) {
      const start = fenceStart(line.text);
      if (start) {
        const close = fenceClose(start.fence);
        if (lines.slice(index + 1).some((entry) => close.test(entry.text))) fence = close;
        out.push(line);
        continue;
      }
    }
    let text = line.text, kept = "", at = 0;
    for (;;) {
      if (open) {
        const end = text.indexOf("-->");
        if (end < 0) { open.parts.push(text); text = ""; break; }
        open.parts.push(text.slice(0, end));
        comments.push({ text: open.parts.join("\n"), range: { start: open.start, end: line.start + at + end + 3 }, last: false });
        text = text.slice(end + 3);
        at += end + 3;
        open = undefined;
      }
      const next = commentStart(text);
      if (next < 0) break;
      kept += text.slice(0, next);
      open = { parts: [], start: line.start + at + next };
      text = text.slice(next + 4);
      at += next + 4;
    }
    kept += text;
    out.push(kept === line.text ? line : { ...line, text: kept.trim() ? kept : "" });
  }
  if (open) comments.push({ text: open.parts.join("\n"), range: { start: open.start, end: lines.at(-1)!.end }, last: false });
  const end = comments.at(-1), rest = out.filter((line) => line.text.trim());
  if (end) end.last = !rest.some((line) => line.end > end.range.end);
  return { lines: out, comments };
}

/** The first `<!--` outside a code span. */
function commentStart(text: string): number {
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "`") {
      const run = /^`+/.exec(text.slice(i))![0], close = text.indexOf(run, i + run.length);
      i = close < 0 ? i + run.length - 1 : close + run.length - 1;
    } else if (text.startsWith("<!--", i)) return i;
  }
  return -1;
}

/** Take the link reference definitions (`[id]: https://...`) out of the lines. */
export function takeReferences(lines: readonly Line[], into: Map<string, string>): Line[] {
  let fence: RegExp | undefined;
  return lines.map((line) => {
    if (fence) { if (fence.test(line.text)) fence = undefined; return line; }
    const open = fenceStart(line.text);
    if (open) { fence = fenceClose(open.fence); return line; }
    const found = /^ {0,3}\[([^\]^][^\]]*)\]:[ \t]*(?:<([^>]*)>|(\S+))(?:[ \t]+(?:"[^"]*"|'[^']*'|\([^)]*\)))?[ \t]*$/.exec(line.text);
    if (!found) return line;
    const id = found[1]!.trim().toLowerCase();
    if (!into.has(id)) into.set(id, found[2] ?? found[3]!);
    return { ...line, text: "" };
  });
}

/** A picture or clip address in OPF's form: a path beside the deck starts with `./`. */
export function localPath(url: string, root = "./"): string {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\.\.?\/|#)/i.test(url)) return url.startsWith("//") ? `https:${url}` : url;
  let path = url;
  try { path = decodeURI(url); } catch { /* it stays as written */ }
  return path.startsWith("/") ? `${root}${path.slice(1)}` : `./${path}`;
}

/** The slides that links name by number, given an id. */
export class SlideNumbers {
  private readonly named = new Set<number>();
  /** The link to slide `number` (one-based), written once the deck is complete. */
  link(number: number): string {
    this.named.add(number);
    return `slide:slide-${number}`;
  }
  /** Give the named slides their ids, and unlink the words that name a slide the deck does not have. */
  finish(slides: Obj[]): void {
    const ids = new Map([...this.named].flatMap((number): [string, string][] => { const slide = slides[number - 1]; if (!slide) return []; slide.id ??= `slide-${number}`; return [[`slide:slide-${number}`, `slide:${slide.id}`]]; }));
    if (!this.named.size) return;
    const visit = (value: unknown): void => {
      if (Array.isArray(value)) { value.forEach(visit); return; }
      if (!isRecord(value)) return;
      if (typeof value.link === "string" && /^slide:slide-\d+$/.test(value.link)) { const link = ids.get(value.link); if (link) value.link = link; else delete value.link; }
      Object.values(value).forEach(visit);
    };
    visit(slides);
  }
}

/** A list of words, or words with commas between them. */
export const wordsOf = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : typeof value === "string" ? value.split(",") : []).map((word) => word.trim()).filter(Boolean);
export const oneLine = (value: unknown): string | undefined => (typeof value === "string" || typeof value === "number") && String(value).trim() ? String(value).replace(/\s+/g, " ").trim() : undefined;

/** Slide size: a preset, or inches at PowerPoint's 7.5-inch height. */
export function dimensionsOf(width: number, height: number): Obj | string | undefined {
  if (!(width > 0 && height > 0)) return undefined;
  const ratio = width / height, near = (value: number) => Math.abs(ratio - value) < 0.004;
  if (near(16 / 9)) return undefined; // the size a deck has by default
  if (near(4 / 3)) return { preset: "4:3" };
  if (near(16 / 10)) return { preset: "16:10" };
  if (near(1)) return { preset: "1:1" };
  if (near(9 / 16)) return { preset: "9:16" };
  const round = (value: number) => Math.round(value * 1000) / 1000;
  return ratio >= 1 ? { widthInches: round(7.5 * ratio), heightInches: 7.5 } : { widthInches: 7.5, heightInches: round(7.5 / ratio) };
}

/** Check the deck and give it back with every finding at its place in the source. */
export function finished(ctx: Ctx, document: Obj, options: FromSlideToolOptions, tool: string): FromSlideToolResult {
  let report: Omit<ValidationReport, "findings" | "counts" | "valid"> = { schemaValid: null, checks: NOT_CHECKED };
  if (!(document.slides as Obj[]).length) ctx.report(`${tool}/no-slides`, "error", "The file has no slides.", "Check that it is a deck of this tool.", { start: 0, end: Math.min(1, ctx.source.length) }, "/slides");
  else if (options.validate !== false) {
    const checked = validate(document, options.validate === true || options.validate === undefined ? { only: ["format", "references"], ...(options.catalogs ? { catalogs: options.catalogs } : {}) } : options.validate);
    report = { schemaValid: checked.schemaValid, checks: checked.checks, ...(checked.template === undefined ? {} : { template: checked.template }), ...(checked.unfilledVariables === undefined ? {} : { unfilledVariables: checked.unfilledVariables }) };
    for (const found of checked.findings) ctx.findings.push({ ...found, location: ctx.location(ctx.rangeOf(found.path) ?? { start: 0, end: 0 }) });
  }
  const findings = [...ctx.findings].sort((a, b) => a.location.offset - b.location.offset), counts: FindingReport["counts"] = { error: 0, warning: 0, info: 0 };
  for (const entry of findings) counts[entry.severity]++;
  return { presentation: document as unknown as Presentation, valid: counts.error === 0, findings, counts, ...report };
}

export function checkInput(source: unknown, options: FromSlideToolOptions, name: string): asserts source is string {
  if (typeof source !== "string") throw new TypeError(`${name} expects a string.`);
  checkCatalogsOption(options.catalogs, name);
}
export { Ctx };
