import { resolveReference } from "./catalog-refs.js";
import { isRecord, pathFor } from "./content-walk.js";
import { type Formula, FormulaError, FormulaNoAnswer, evaluateFormula, formulaColumn, formulaNumber, formulaVariables, parseFormula } from "./formulas.js";
import { connectorEndId } from "./connector-end.js";
import { formatFurnitureDate, parseIsoDate } from "./furniture-fields.js";
import { longDatePattern } from "./date-names.js";
import { organizationsOf, primaryOrganization, primarySpeaker, speakersOf } from "./deck-metadata.js";
import { SLIDE_SCOPED_BUILTINS, isSlideScopedBuiltin, isSlideScopedName, slideTokenFollows } from "./slide-variables.js";
import { LOGO_SHAPES, logoReferenceName, parseLogoName, resolveOrganizationLogo, type LogoReference } from "./logos.js";
import { languageInEffect, localizeNumberText, localizePatternNumber, plainLanguageTag } from "./numerals.js";

/**
 * Template variables: typed, named values a deck declares once and uses in many
 * places, and the one deterministic function that turns a deck (or a template,
 * "an incomplete OPF file") plus values into a concrete deck.
 *
 * Pure: no clock, locale, time zone, network, file access or randomness. See
 * docs/templates-and-variables.md for the syntax and the recorded decisions.
 */

export const VARIABLE_KINDS = ["color", "text", "number", "date", "image", "url", "list"] as const;
export type VariableKind = (typeof VARIABLE_KINDS)[number];
export type VariableValues = Record<string, unknown>;

/** Default display pattern of a date variable inserted inline, in a deck that declares no language (or one the date-name table has no pattern for). */
export const DEFAULT_VARIABLE_DATE_FORMAT = "MMMM d, yyyy";

export interface VariableDeclaration {
  id: string;
  kind: VariableKind;
  /** JSON pointer of the declaration. */
  path: string;
  /** False when the declaration sets `required: false`, and in `listVariables` for a variable with a formula. */
  required: boolean;
  /** Declared (default or current) value, normalized to the kind. Undefined when unfilled. */
  value?: unknown;
  example?: unknown;
  /** Number and text: how the value is worked out from other variables (docs/templates-and-variables.md, "Formulas"). */
  formula?: string;
  format?: string;
  label?: string;
  description?: string;
  /** Text: the most characters (as a reader sees them) the value may have. */
  maxLength?: number;
  /** Text: the most lines the value may take where it is drawn (checked by composition, `opf/variable-overflow`). */
  maxLines?: number;
  /** List: the most entries the value may have. */
  maxItems?: number;
  /** FR-10: the value (a date: the display format) in other languages, in document order. Absent when the variable has none. */
  translations?: VariableTranslation[];
}

/** One language's entry of a variable's `translations`: a `value` (a date: a display `format`), coerced to the variable's kind. */
export interface VariableTranslation {
  /** The language tag, as written. */
  tag: string;
  value?: unknown;
  /** A date variable's display pattern in this language. */
  format?: string;
}

export type VariableUseForm = "token" | "reference";
export interface VariableUse {
  id: string;
  /** JSON pointer of the string that carries the token or reference. */
  path: string;
  form: VariableUseForm;
}

export type VariableDiagnosticCode =
  | "variable-unfilled"
  | "variable-example-used"
  | "variable-invalid-value"
  | "variable-unknown"
  | "variable-unknown-value"
  | "variable-unknown-builtin"
  | "variable-builtin-missing"
  | "variable-unused"
  | "variable-rich-flattened"
  | "variable-format"
  | "variable-formula"
  | "variable-formula-result"
  | "variable-group-omitted"
  | "variable-overflow"
  | "variable-translation-duplicate"
  | "variable-translation-unused"
  | "variable-translations-removed";
export type VariableDiagnosticSeverity = "error" | "warning" | "info";
export interface VariableDiagnostic {
  code: VariableDiagnosticCode;
  severity: VariableDiagnosticSeverity;
  /** JSON pointer into the document (declaration or use). */
  path: string;
  /** The variable id the diagnostic is about. */
  id: string;
  message: string;
}

export interface ResolveVariablesOptions {
  /**
   * Treat the document as a template (overrides the root `template` marker):
   * unfilled required variables are informational and the output stays a
   * template. Default: the root `template` marker.
   */
  template?: boolean;
  /** Use each unfilled variable's `example` (previews of a template). Default false. */
  examples?: boolean;
  /**
   * Allow unfilled required variables (a partial fill): they are informational,
   * their tokens and references stay as written, and their declarations remain
   * in the output so a later pass can fill them. Default false.
   */
  partial?: boolean;
  /** Throw OPFVariableError when any diagnostic has severity "error". Default false. */
  strict?: boolean;
}

export interface ResolveVariablesResult {
  /**
   * The concrete deck. Content variables are substituted and their declarations
   * removed; color variables keep their `var:<id>` references and carry the
   * resolved values; `template` is removed once nothing is unfilled. Unchanged
   * parts of the input are shared, never mutated: treat the result as immutable.
   */
  presentation: Record<string, unknown>;
  diagnostics: VariableDiagnostic[];
  /** Ids of required variables that still have no value, in declaration order. */
  unfilled: string[];
  /** Ids whose `example` was used because the variable was unfilled. */
  examplesUsed: string[];
  /** True when no required variable is unfilled. */
  complete: boolean;
}

export class OPFVariableError extends Error {
  readonly diagnostics: VariableDiagnostic[];
  constructor(diagnostics: VariableDiagnostic[]) {
    const first = diagnostics.find((entry) => entry.severity === "error") ?? diagnostics[0];
    super(first ? `OPF variables: ${first.message}` : "OPF variables failed");
    this.name = "OPFVariableError";
    this.diagnostics = diagnostics;
  }
}

const idPattern = /^[a-z][a-z0-9-]*$/;
/**
 * A user-defined id, or a built-in name: `speakers`, or `deck`/`speaker`/`organization`/`slide` plus one to three
 * dotted segments (`speaker.name`, `organization.acme.logo`, `organization.acme.logo.icon`, `slide.number`). A user id
 * never contains a dot, so the two cannot collide.
 */
const nameSource = String.raw`[a-z][a-z0-9-]*|(?:deck|speaker|organization|slide)(?:\.[A-Za-z0-9_-]+){1,3}`;
const referencePattern = new RegExp(String.raw`^var:(${nameSource})$`);
const builtinNamePattern = /^(?:speakers|(?:deck|speaker|organization|slide)(?:\.[A-Za-z0-9_-]+){1,3})$/;
/** Cheap pre-check: does this string carry a built-in token or a whole-field reference? */
const builtinUsePattern = /\{\{\s*(?:speakers\b|(?:deck|speaker|organization|slide)\.)|^var:(?:speakers$|(?:deck|speaker|organization|slide)\.)/;
const hexPattern = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const urlPattern = /^(?:https?:\/\/|mailto:|tel:)\S+$/;
const datePrefixPattern = /^(\d{4}-\d{2}-\d{2})(?:[T ].*)?$/;
const decimalPattern = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
/** One alternation: the escape `\{{`, or a token `{{id}}` / `{{id|format}}`. */
const tokenPattern = new RegExp(String.raw`\\\{\{|\{\{\s*(${nameSource})\s*(?:\|([^{}]*))?\}\}`, "g");

/** Values used to type-check a template whose variable has neither value nor example. */
const SAMPLES: Record<VariableKind, unknown> = {
  color: "#000000",
  text: "Sample text",
  number: 0,
  date: "2000-01-01",
  image: "https://example.invalid/sample.png",
  url: "https://example.invalid/",
  list: ["Sample item"],
};

const hasOwn = (value: object, key: string) => Object.hasOwn(value, key);
const clone = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));

/** True when the root `template` marker is set. */
export function isTemplate(presentation: unknown): boolean {
  return isRecord(presentation) && presentation.template === true;
}

function isKind(value: unknown): value is VariableKind {
  return typeof value === "string" && (VARIABLE_KINDS as readonly string[]).includes(value);
}

/** Coerce a raw value (from a values file, a form or a declaration) to the kind's canonical value. */
export function coerceVariableValue(kind: VariableKind, raw: unknown): { ok: true; value: unknown } | { ok: false; message: string } {
  const fail = (message: string) => ({ ok: false as const, message });
  switch (kind) {
    case "color":
      return typeof raw === "string" && hexPattern.test(raw.trim()) ? { ok: true, value: raw.trim() } : fail("expected a hex color such as #0F4C81");
    case "text": {
      if (typeof raw === "string") return { ok: true, value: raw };
      if (typeof raw === "number" && Number.isFinite(raw)) return { ok: true, value: String(raw) };
      if (typeof raw === "boolean") return { ok: true, value: String(raw) };
      if (Array.isArray(raw) && raw.every((run) => typeof run === "string" || (isRecord(run) && typeof run.text === "string"))) return { ok: true, value: clone(raw) };
      return fail("expected text: a string or an array of text runs");
    }
    case "number": {
      if (typeof raw === "number" && Number.isFinite(raw)) return { ok: true, value: raw };
      // Strict decimal syntax, as in data import: no currency, grouping or percent signs.
      if (typeof raw === "string" && decimalPattern.test(raw.trim())) {
        const value = Number(raw.trim());
        if (Number.isFinite(value)) return { ok: true, value };
      }
      return fail("expected a finite number");
    }
    case "date": {
      if (typeof raw === "string") {
        const match = datePrefixPattern.exec(raw.trim());
        if (match?.[1] && parseIsoDate(match[1])) return { ok: true, value: match[1] };
      }
      return fail("expected an ISO calendar date (YYYY-MM-DD)");
    }
    case "image": {
      if (typeof raw === "string" && raw.trim()) return { ok: true, value: raw.trim() };
      if (isRecord(raw) && typeof raw.src === "string" && raw.src.trim()) return { ok: true, value: clone(raw) };
      return fail("expected an image source: a string or an object with src");
    }
    case "url":
      return typeof raw === "string" && urlPattern.test(raw.trim()) ? { ok: true, value: raw.trim() } : fail("expected an http, https, mailto or tel link");
    case "list": {
      if (typeof raw === "string") {
        const entries = raw.split(/\r?\n/).map((entry) => entry.trim()).filter(Boolean);
        return { ok: true, value: entries };
      }
      if (Array.isArray(raw) && raw.every((entry) => typeof entry === "string" || (typeof entry === "number" && Number.isFinite(entry)))) {
        return { ok: true, value: raw.map(String) };
      }
      return fail("expected a list of strings");
    }
  }
}

/** A value counts as "not provided" when it is null, undefined, or a blank string for a kind other than text. */
function isProvided(kind: VariableKind, raw: unknown): boolean {
  if (raw === undefined || raw === null) return false;
  if (typeof raw === "string" && raw.trim() === "" && kind !== "text") return false;
  return true;
}

const languageTagPattern = /^(?:[A-Za-z]{2,3}|[iIxX])(?:-[A-Za-z0-9]{1,8})*$/;
/** The kinds whose output changes with the language: a text, list, url or image has translated values, a date a translated format (FR-10). */
const TRANSLATED_KINDS: readonly VariableKind[] = ["text", "list", "url", "image", "date"];

/**
 * The entries of a `translations` map, coerced to the kind: a `value` for text, list, url and image, a `format` for a date. An entry the
 * kind cannot take is a problem (the schema reports it too); a key that is not a language tag is skipped.
 */
function translationEntries(kind: VariableKind, raw: unknown): { entries: VariableTranslation[]; problems: { tag: string; message: string }[] } {
  const entries: VariableTranslation[] = [];
  const problems: { tag: string; message: string }[] = [];
  if (!TRANSLATED_KINDS.includes(kind) || !isRecord(raw)) return { entries, problems };
  for (const [tag, entry] of Object.entries(raw)) {
    if (!languageTagPattern.test(tag)) continue;
    if (!isRecord(entry)) {
      problems.push({ tag, message: kind === "date" ? "expected an object with a format" : "expected an object with a value" });
      continue;
    }
    if (kind === "date") {
      if (typeof entry.format === "string" && entry.format.trim() !== "") entries.push({ tag, format: entry.format });
      else problems.push({ tag, message: "expected a date display pattern in format" });
      continue;
    }
    const coerced = entry.value === undefined ? undefined : coerceVariableValue(kind, entry.value);
    if (coerced?.ok) entries.push({ tag, value: coerced.value });
    else problems.push({ tag, message: coerced ? coerced.message : "expected a value" });
  }
  return { entries, problems };
}

/** The tags a language selects, most specific first: `zh-Hant-TW`, `zh-Hant`, `zh`. Extensions (`-u-nu-latn`) are not part of the language. */
function languageCandidates(language: string): string[] {
  const subtags = plainLanguageTag(language).replaceAll("_", "-").toLowerCase().split("-");
  const out: string[] = [];
  for (let length = subtags.length; length > 0; length--) out.push(subtags.slice(0, length).join("-"));
  return out;
}

/**
 * The translation a language selects (FR-10): the exact tag, then the tag with its last subtag removed, and so on, compared without regard
 * to case. Two keys that differ only in case select the first in document order. Undefined with no language or no match.
 */
export function pickTranslation<T extends { tag: string }>(entries: readonly T[] | undefined, language: string | undefined): T | undefined {
  if (!entries?.length || !language) return undefined;
  for (const candidate of languageCandidates(language)) {
    const found = entries.find((entry) => entry.tag.toLowerCase() === candidate);
    if (found) return found;
  }
  return undefined;
}

/**
 * The language a variable inserted at `path` is drawn in, for selecting a translation: the declared language of the slide the path is in,
 * else the deck's. A language read from the text does not select a translation. Undefined when the deck declares none. The deck's header and
 * footer (and any other place outside a slide) are drawn in the deck's language.
 */
export function translationLanguageAt(presentation: unknown, path: string): string | undefined {
  const slide = /^\/slides\/(\d+)(?:\/|$)/.exec(path);
  return languageInEffect(presentation, slide ? Number(slide[1]) : undefined);
}

/** The translation of a declaration that applies at `path` of the document (the one its language there selects), undefined when none does. */
export function translationAt(declaration: Pick<VariableDeclaration, "translations">, presentation: unknown, path: string): VariableTranslation | undefined {
  return pickTranslation(declaration.translations, translationLanguageAt(presentation, path));
}

/** The declarations of the document's `variables` map, in declaration order. Entries the schema rejects are skipped. */
export function variableDeclarations(presentation: unknown): VariableDeclaration[] {
  if (!isRecord(presentation) || !isRecord(presentation.variables)) return [];
  const out: VariableDeclaration[] = [];
  for (const [id, entry] of Object.entries(presentation.variables)) {
    if (!idPattern.test(id)) continue;
    const path = pathFor("/variables", id);
    if (typeof entry === "string") {
      if (hexPattern.test(entry)) out.push({ id, kind: "color", path, required: true, value: entry });
      continue;
    }
    if (!isRecord(entry) || !isKind(entry.type)) continue;
    const kind = entry.type;
    const declaration: VariableDeclaration = { id, kind, path, required: entry.required !== false };
    const value = entry.value !== undefined ? coerceVariableValue(kind, entry.value) : undefined;
    if (value?.ok) declaration.value = value.value;
    const example = entry.example !== undefined ? coerceVariableValue(kind, entry.example) : undefined;
    if (example?.ok) declaration.example = example.value;
    if (typeof entry.format === "string") declaration.format = entry.format;
    if ((kind === "number" || kind === "text") && typeof entry.formula === "string") {
      declaration.formula = entry.formula;
      delete declaration.value;
    }
    if (typeof entry.label === "string") declaration.label = entry.label;
    if (typeof entry.description === "string") declaration.description = entry.description;
    const limit = (key: "maxLength" | "maxLines" | "maxItems", allowed: VariableKind) => {
      const raw = entry[key];
      if (kind === allowed && typeof raw === "number" && Number.isInteger(raw) && raw >= 1) declaration[key] = raw;
    };
    limit("maxLength", "text");
    limit("maxLines", "text");
    limit("maxItems", "list");
    const translations = translationEntries(kind, entry.translations).entries;
    if (translations.length) declaration.translations = translations;
    out.push(declaration);
  }
  return out;
}

const graphemes = new Intl.Segmenter("und", { granularity: "grapheme" });

/** The length of a text as a reader sees it: grapheme clusters, so an accented letter or an emoji counts once however it is encoded. */
export function visibleLength(text: string): number {
  let count = 0;
  for (const _segment of graphemes.segment(text)) count++;
  return count;
}

/**
 * `variable-overflow` for a value against its declaration's `maxLength` and `maxItems` (`maxLines` needs the box, so composition
 * checks it where the variable is drawn). Empty when the value is within its limits or the variable declares none.
 */
export function variableLimitDiagnostics(declaration: VariableDeclaration, value: unknown, path: string = declaration.path): VariableDiagnostic[] {
  const out: VariableDiagnostic[] = [];
  const overflow = (message: string): void => {
    out.push({ code: "variable-overflow", severity: "warning", path, id: declaration.id, message });
  };
  if (declaration.kind === "text" && declaration.maxLength !== undefined) {
    const length = visibleLength(plainText(value));
    if (length > declaration.maxLength) overflow(`'${declaration.id}' has ${length} characters; its maxLength is ${declaration.maxLength}.`);
  }
  if (declaration.kind === "list" && declaration.maxItems !== undefined && Array.isArray(value) && value.length > declaration.maxItems) {
    overflow(`'${declaration.id}' has ${value.length} items; its maxItems is ${declaration.maxItems}.`);
  }
  return out;
}

/** True when any string outside `variables`, `catalogs`, `extensions` carries a built-in token or whole-field reference. */
function usesBuiltins(value: unknown, root = true): boolean {
  if (typeof value === "string") return (value.includes("{{") || value.startsWith("var:")) && builtinUsePattern.test(value);
  if (Array.isArray(value)) return value.some((entry) => usesBuiltins(entry, false));
  if (!isRecord(value)) return false;
  for (const [key, entry] of Object.entries(value)) {
    if (skippedKeys.has(key) || (root && skippedRootKeys.has(key))) continue;
    if (usesBuiltins(entry, false)) return true;
  }
  return false;
}

/**
 * True when the document declares a non-color variable, is marked as a template, or uses a built-in variable
 * (`{{speaker.name}}`, `var:organization.logo`): the cases where resolveVariables changes the document.
 */
export function hasContentVariables(presentation: unknown): boolean {
  return isTemplate(presentation) || variableDeclarations(presentation).some((declaration) => declaration.kind !== "color") || usesBuiltins(presentation);
}

const POSITIVE_ZERO = "0";

/**
 * Format a number with a display pattern (see the schema `NumberVariable.format`). LH-106: with `language`, the text is in that
 * language's numbering system (`localizePatternNumber`; without a pattern, `localizeNumberText`); without it, Latin as written.
 */
export function formatVariableNumber(value: number, pattern?: string, language?: string): { text: string } | { error: string } {
  if (!Number.isFinite(value)) return { error: `'${String(value)}' is not a finite number.` };
  if (pattern === undefined || pattern === "") return { text: language === undefined ? String(value) : localizeNumberText(String(value), language) };
  const parts = patternNumberParts(value, pattern);
  if ("error" in parts) return parts;
  return { text: language === undefined ? `${parts.negative ? "-" : ""}${parts.prefix}${parts.body}${parts.suffix}` : localizePatternNumber(parts, language) };
}

/**
 * The parts a display pattern prints a number as. A pattern is one to three `;` sections, `positive;negative;zero`, as Excel reads them
 * (no text section, colors or conditions). One section formats every number, a negative one with a leading minus. With two, the first
 * formats positive numbers and zero and the second negative numbers; with three, the third formats zero. A negative section formats the
 * absolute value and prints no minus of its own: its literal text carries the sign. As in Excel the section is chosen by the value's
 * sign, not by its rounded text, so -0.4 under `0;(0)` is `(0)`; only an exact zero takes the third section.
 */
function patternNumberParts(value: number, pattern: string): { negative: boolean; prefix: string; body: string; suffix: string } | { error: string } {
  const sections = numberPatternSections(pattern);
  if (!sections) return { error: numberPatternQuoteError(pattern) };
  if (sections.length > 3) return { error: `Number format '${pattern}' has ${sections.length} sections; a format has at most three (positive;negative;zero).` };
  if (sections.length === 1) return sectionNumberParts(value, pattern, pattern);
  for (const section of sections) {
    const checked = sectionNumberParts(0, section, pattern);
    if ("error" in checked) return checked;
  }
  if (value < 0) return sectionNumberParts(Math.abs(value), sections[1]!, pattern);
  if (value === 0 && sections.length === 3) return sectionNumberParts(0, sections[2]!, pattern);
  return sectionNumberParts(value, sections[0]!, pattern);
}

/** Whether a display pattern has more than one `;` section (`positive;negative;zero`): a negative number then prints its own sign through its section. */
export function hasNumberFormatSections(pattern: string | undefined): boolean {
  return typeof pattern === "string" && (numberPatternSections(pattern)?.length ?? 1) > 1;
}

/** One run of a pattern's literal text: `quoted` when it was written inside `"…"` or after a backslash (it never scales by 100 or reads as a placeholder). */
export interface NumberPatternLiteral {
  text: string;
  quoted: boolean;
}

/** One section of a display pattern split into its literal prefix, numeric part and literal suffix, with quotes and escapes read. */
export interface NumberPatternSection {
  prefix: NumberPatternLiteral[];
  numeric: string;
  suffix: NumberPatternLiteral[];
}

/** The printed text of literal runs. */
export const numberPatternText = (literals: readonly NumberPatternLiteral[]): string => literals.map((literal) => literal.text).join("");

/**
 * FR-20 (E5): the characters of a pattern with quotes and backslash escapes read, as Excel reads them. Text inside `"…"` is literal
 * (a backslash in it too) and its quotes are not printed; a backslash prints the next character as itself. Undefined for a quote that is
 * not closed or a backslash at the end.
 */
function numberPatternChars(pattern: string): { char: string; quoted: boolean }[] | undefined {
  const chars: { char: string; quoted: boolean }[] = [];
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index]!;
    if (char === '"') {
      const end = pattern.indexOf('"', index + 1);
      if (end < 0) return undefined;
      for (const quoted of pattern.slice(index + 1, end)) chars.push({ char: quoted, quoted: true });
      index = end;
    } else if (char === "\\") {
      if (index + 1 >= pattern.length) return undefined;
      chars.push({ char: pattern[index + 1]!, quoted: true });
      index++;
    } else chars.push({ char, quoted: false });
  }
  return chars;
}

/** The `;` sections of a pattern, split outside quotes and escapes; undefined for an unclosed quote or a trailing backslash. */
export function numberPatternSections(pattern: string): string[] | undefined {
  const sections: string[] = [];
  let start = 0;
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index];
    if (char === '"') {
      const end = pattern.indexOf('"', index + 1);
      if (end < 0) return undefined;
      index = end;
    } else if (char === "\\") {
      if (index + 1 >= pattern.length) return undefined;
      index++;
    } else if (char === ";") {
      sections.push(pattern.slice(start, index));
      start = index + 1;
    }
  }
  sections.push(pattern.slice(start));
  return sections;
}

function numberPatternQuoteError(pattern: string): string {
  return `Number format '${pattern}' has a quote that is not closed or ends with a backslash; quote literal text as "text" and write a backslash before one character.`;
}

/** One section split into prefix, numeric part and suffix (quotes and escapes read), or undefined when it has no numeric part or an unclosed quote. */
export function numberPatternSection(section: string): NumberPatternSection | undefined {
  const chars = numberPatternChars(section);
  if (!chars) return undefined;
  // A quoted or escaped character is never a placeholder: it stands in the match as a character outside '#0,.'.
  const mask = chars.map((entry) => (entry.quoted ? "\u0001" : entry.char)).join("");
  const match = /^([^#0,.]*)((?:[#0,]*)(?:\.[#0]+)?)([\s\S]*)$/.exec(mask);
  const numeric = match?.[2] ?? "";
  if (!match || !/[#0]/.test(numeric)) return undefined;
  const prefixLength = match[1]?.length ?? 0;
  const runs = (list: { char: string; quoted: boolean }[]): NumberPatternLiteral[] => {
    const literals: NumberPatternLiteral[] = [];
    for (const entry of list) {
      const last = literals.at(-1);
      if (last && last.quoted === entry.quoted) last.text += entry.char;
      else literals.push({ text: entry.char, quoted: entry.quoted });
    }
    return literals;
  };
  return { prefix: runs(chars.slice(0, prefixLength)), numeric, suffix: runs(chars.slice(prefixLength + numeric.length)) };
}

/**
 * #1308: why a pattern's commas after its last digit do not do what they do in Excel, or undefined when it has none. Excel divides the
 * number by 1,000 for each (`0.0,,"M"` shows 1284500 as 1.3M); OPF never scales a number by its format: it prints a comma that follows
 * decimals and drops one that follows whole digits. A comma that starts a phrase (`0.0, net`) or is quoted is text.
 */
export function numberFormatScaleCommas(format: string): string | undefined {
  const scaled = (numberPatternSections(format) ?? []).some((pattern) => {
    const section = numberPatternSection(pattern), after = section?.suffix[0];
    return !!section && (section.numeric.endsWith(",") || (!!after && !after.quoted && /^,+(?!,|\s)/.test(after.text)));
  });
  return scaled ? `Number format '${format}' ends its digits with a comma, which divides by 1,000 in Excel; OPF does not scale the number, so 1284500 is drawn as '${numberFormatSample(format)}'.` : undefined;
}

const numberFormatSample = (format: string): string => {
  const formatted = formatVariableNumber(1284500, format);
  return "text" in formatted ? formatted.text : "1284500";
};

/**
 * The section of a display pattern that formats `value`, as `formatVariableNumber` chooses it: the pattern itself with one section, else the
 * first for a positive number (and zero, with two sections), the second for a negative one, the third for exact zero.
 */
export function numberFormatSectionFor(pattern: string, value: number): string {
  const sections = numberPatternSections(pattern) ?? [pattern];
  if (sections.length === 1) return pattern;
  if (value < 0) return sections[1] ?? pattern;
  if (value === 0 && sections.length === 3) return sections[2] ?? pattern;
  return sections[0] ?? pattern;
}

/** The inside of an Excel bracket code: a condition, one of the eight color names or ColorN, or a locale/currency tag. */
const EXCEL_BRACKET_CODE = /^(?:[<>=]|\$|(?:black|blue|cyan|green|magenta|red|white|yellow|color\d+)$)/iu;

/** One section of a pattern: the sign, literal prefix, numeric body (ASCII digits, `.` and `,`) and literal suffix a display pattern prints a number as. */
function sectionNumberParts(value: number, pattern: string, whole: string): { negative: boolean; prefix: string; body: string; suffix: string } | { error: string } {
  const chars = numberPatternChars(pattern);
  if (!chars) return { error: numberPatternQuoteError(whole) };
  // A bracketed Excel code (a condition [>=1000], a color [Red] or [Color12], a locale or currency [$-409]) has no meaning in NumberFormat, and read
  // as text it printed the brackets around the value ('[>=11200]$0.0'). Any other closed bracket ('0 [kg]', '[0]') stays text, as before;
  // quoted or escaped, '[' is text like any other character.
  for (let index = 0; index < chars.length; index++) {
    const cell = chars[index];
    if (!cell || cell.char !== "[" || cell.quoted) continue;
    const close = chars.findIndex((entry, at) => at > index && entry.char === "]" && !entry.quoted);
    const code = chars.slice(index, close < 0 ? undefined : close + 1).map((entry) => entry.char).join("");
    if (close < 0 || EXCEL_BRACKET_CODE.test(code.slice(1, -1))) {
      return { error: `Number format '${whole}' has the bracketed code '${code}'; a number format has no condition, color or locale code. Scale the values and use one pattern, or quote the text ("[") to print a bracket.` };
    }
    index = close;
  }
  const section = numberPatternSection(pattern);
  if (!section) return { error: `Number format '${whole}' needs a numeric part of '#' and '0' characters.` };
  const { numeric } = section;
  const prefix = numberPatternText(section.prefix);
  const suffix = numberPatternText(section.suffix);
  // Only a '%' written as itself scales; a quoted or escaped '%' prints as text.
  const percent = [...section.prefix, ...section.suffix].some((literal) => !literal.quoted && literal.text.includes("%"));
  const [integerPattern = "", decimalPattern = ""] = numeric.split(".");
  const grouping = integerPattern.includes(",");
  const minInteger = [...integerPattern].filter((char) => char === "0").length;
  const minDecimals = [...decimalPattern].filter((char) => char === "0").length;
  const maxDecimals = decimalPattern.length;
  if (maxDecimals > 100) return { error: `Number format '${whole}' supports at most 100 decimal places.` };
  const scaled = percent ? value * 100 : value;
  if (!Number.isFinite(scaled)) return { error: `Number format '${whole}' scales the value beyond the finite number range.` };
  const absolute = Math.abs(scaled);
  // Round half away from zero in decimal, not binary, so 1.005 with two decimals is 1.01.
  let fixed: string;
  const shifted = Number(`${absolute}e${maxDecimals}`);
  if (absolute >= 1e21) fixed = `${BigInt(absolute).toString()}${maxDecimals ? `.${"0".repeat(maxDecimals)}` : ""}`;
  else if (/e/i.test(String(absolute)) || !Number.isSafeInteger(Math.round(shifted))) fixed = absolute.toFixed(maxDecimals);
  else {
    const digits = String(Math.round(shifted)).padStart(maxDecimals + 1, "0");
    fixed = maxDecimals ? `${digits.slice(0, -maxDecimals)}.${digits.slice(-maxDecimals)}` : digits;
  }
  let [integer = POSITIVE_ZERO, decimals = ""] = fixed.split(".");
  while (decimals.length > minDecimals && decimals.endsWith("0")) decimals = decimals.slice(0, -1);
  integer = integer.replace(/^0+(?=\d)/, "");
  if (integer === POSITIVE_ZERO && minInteger === 0 && decimals) integer = "";
  integer = integer.padStart(minInteger, "0");
  if (grouping) integer = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const body = `${integer}${decimals ? `.${decimals}` : ""}` || POSITIVE_ZERO;
  const negative = scaled < 0 && /[1-9]/.test(body);
  return { negative, prefix, body, suffix };
}

/** "translated": no value of its own, only translations (FR-10): filled at a place whose language selects one. */
type Status = "filled" | "example" | "unfilled" | "translated";
interface Effective {
  declaration: VariableDeclaration;
  status: Status;
  value?: unknown;
  /** Value as provided by the caller (not the declaration), for color rewriting. */
  provided: boolean;
  /** The translations in force: the declaration's, unless a fill gave a value of its own (they are dropped) or gave translations (those replace them). */
  translations?: VariableTranslation[];
  /** A formula whose values have no answer, such as a division by zero: a dash is drawn. */
  noAnswer?: boolean;
  /** A date's display format a translation chose at this place. */
  format?: string;
}

interface Context {
  effective: Map<string, Effective>;
  diagnostics: VariableDiagnostic[];
  uses: VariableUse[];
  unescape: boolean;
  /** Validation view: samples fill every unfilled variable; lists do not splice; nothing is omitted. */
  shape: boolean;
  content: boolean;
  /** Internal dependency walk: follow the same sources/grammar, but never materialize expanded values. */
  dependencyOnly?: boolean;
  seen: Set<string>;
  /** The document built-ins read from. */
  doc: Record<string, unknown>;
  /** Examples mode (template previews): a built-in with no source value keeps its token visible. */
  keepMissingBuiltins: boolean;
  builtins: Map<string, Effective | null>;
  resolvingBuiltins: Set<string>;
  /** Variables that a formula reads. */
  formulaUses: Set<string>;
}

function diag(context: Context, entry: VariableDiagnostic, dedupeKey?: string): void {
  if (dedupeKey) {
    if (context.seen.has(dedupeKey)) return;
    context.seen.add(dedupeKey);
  }
  context.diagnostics.push(entry);
}

function sampleValue(declaration: VariableDeclaration): unknown {
  return declaration.example !== undefined ? declaration.example : declaration.value !== undefined ? declaration.value : SAMPLES[declaration.kind];
}

function plainText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((run) => (typeof run === "string" ? run : isRecord(run) && typeof run.text === "string" ? run.text : "")).join("");
  return "";
}

/** Keys whose strings are addresses or names, never drawn as text. */
const ADDRESS_KEYS = new Set(["href", "url", "link", "src", "id", "alt", "altText"]);

/**
 * The language a number variable inserted at `path` is drawn in: the slide's (or the deck's) for text on a slide or in the deck's
 * header and footer, undefined (Latin, as written) anywhere else and in an address (a link, a source, an id).
 */
function drawnNumberLanguage(doc: Record<string, unknown>, path: string): string | undefined {
  const slide = /^\/slides\/(\d+)\//.exec(path);
  if (!slide && !/^\/design\/(?:header|footer)\//.test(path)) return undefined;
  if (ADDRESS_KEYS.has(path.split("/").at(-1) ?? "")) return undefined;
  return languageInEffect(doc, slide ? Number(slide[1]) : undefined);
}

/**
 * FR-10: the variable as it is drawn at `path`: the translation the language there selects replaces its value (a date: its format), and a
 * variable that has only translations is unfilled at a place that selects none. A value a caller gave is the same everywhere.
 */
function atPlace(effective: Effective, path: string, context: Context): Effective {
  if (!effective.translations) return effective;
  const picked = pickTranslation(effective.translations, translationLanguageAt(context.doc, path));
  if (!picked) return effective.status === "translated" ? { ...effective, status: "unfilled" } : effective;
  if (picked.format !== undefined) return { ...effective, format: picked.format };
  return { ...effective, status: "filled", value: picked.value };
}

/** The inline text of a variable value, or undefined when it cannot be formatted. */
function inlineText(effective: Effective, format: string | undefined, path: string, context: Context): string | undefined {
  const { declaration } = effective;
  if (effective.noAnswer) return NO_ANSWER_TEXT;
  const value = effective.status === "unfilled" ? sampleValue(declaration) : effective.value;
  switch (declaration.kind) {
    case "color":
    case "url":
      return String(value);
    case "text":
      if (Array.isArray(value)) {
        diag(context, { code: "variable-rich-flattened", severity: "info", path, id: declaration.id, message: `Rich text variable '${declaration.id}' is inserted as plain text inside a string; reference it whole as 'var:${declaration.id}' to keep its formatting.` }, `flat:${declaration.id}:${path}`);
      }
      return plainText(value);
    case "number": {
      const pattern = (format ?? declaration.format)?.trim();
      // LH-106: a number drawn on a slide (or in the deck's header and footer) is in the numbering system of the language there.
      const formatted = formatVariableNumber(value as number, pattern === "" ? undefined : pattern, drawnNumberLanguage(context.doc, path));
      if ("error" in formatted) {
        diag(context, { code: "variable-format", severity: "error", path, id: declaration.id, message: formatted.error }, `fmt:${declaration.id}:${format ?? ""}`);
        return String(value);
      }
      const scaled = pattern ? numberFormatScaleCommas(pattern) : undefined;
      if (scaled) diag(context, { code: "variable-format", severity: "warning", path, id: declaration.id, message: scaled }, `fmt:${declaration.id}:${format ?? ""}`);
      return formatted.text;
    }
    case "date": {
      // FR-10: a date is drawn in the language where it is drawn (names, digits and, with no format, the language's long date pattern).
      const language = translationLanguageAt(context.doc, path);
      const pattern = (format ?? effective.format ?? declaration.format)?.trim() || longDatePattern(language) || DEFAULT_VARIABLE_DATE_FORMAT;
      const formatted = formatFurnitureDate(String(value), pattern, language);
      if ("error" in formatted) {
        diag(context, { code: "variable-format", severity: "error", path, id: declaration.id, message: formatted.error }, `fmt:${declaration.id}:${format ?? ""}`);
        return String(value);
      }
      return formatted.text;
    }
    case "image":
      return isRecord(value) ? String(value.src) : String(value);
    case "list":
      return (value as string[]).join(format ?? ", ");
  }
}

// ---------------------------------------------------------------------------
// Built-in variables: read-only values from the deck's own metadata (docs/templates-and-variables.md).
// ---------------------------------------------------------------------------

/** Built-in fields per source, with their variable kind. */
const DECK_FIELDS: Record<string, VariableKind> = { name: "text", description: "text", author: "text" };
const SPEAKER_FIELDS: Record<string, VariableKind> = { name: "text", role: "text", email: "text", phone: "text", bio: "text", photo: "image" };
/** The deck-wide organization fields. The logo is slide-scoped (RR-71): see `parseLogoName` in logos.ts. */
const ORGANIZATION_FIELDS: Record<string, VariableKind> = { name: "text", legalName: "text", tagline: "text", domain: "text", email: "text", phone: "text" };

/** True when `name` has the shape of a built-in (`speakers`, `speaker.name`, `organization.acme.logo`), known or not. */
function isBuiltinName(name: string): boolean {
  return builtinNamePattern.test(name);
}

type BuiltinSource = { ok: true; kind: VariableKind; raw: unknown } | { ok: false; message: string };

function builtinFields(root: string): Record<string, VariableKind> {
  return root === "deck" ? DECK_FIELDS : root === "speaker" ? SPEAKER_FIELDS : ORGANIZATION_FIELDS;
}

function present(value: unknown): unknown {
  if (typeof value === "string") return value.trim() === "" ? undefined : value;
  if (isRecord(value)) return typeof value.src === "string" && value.src.trim() ? value : undefined;
  return undefined;
}

/** Where a built-in name reads its value (kind and raw value, undefined when the document has none), or why the path is unknown. */
function builtinSource(name: string, doc: Record<string, unknown>): BuiltinSource {
  if (name === "speakers") {
    const names = speakersOf(doc).map((speaker) => present(speaker.name)).filter((entry): entry is string => typeof entry === "string");
    return { ok: true, kind: "list", raw: names.length ? names : undefined };
  }
  const list = (names: readonly string[]) => names.map((entry) => `'${entry}'`).join(", ");
  if (isSlideScopedName(name)) {
    // Reached only by a whole-field reference or an unknown name: a known slide-scoped token stays for the per-slide pass.
    if (isSlideScopedBuiltin(name)) return { ok: false, message: `'var:${name}' is not supported: '${name}' is a slide-scoped built-in, written only as the inline token '{{${name}}}'.` };
    return { ok: false, message: `'${name}' is not a built-in variable; the slide-scoped built-ins are ${list(SLIDE_SCOPED_BUILTINS)}.` };
  }
  const parts = name.split(".");
  const root = parts[0] as string;
  if (root === "organization") {
    // Logos are slide-scoped whole-field references; reached here only by an inline token or a malformed name.
    const logo = parseLogoName(name, doc);
    if (logo && "error" in logo) return { ok: false, message: logo.error };
    if (logo) return { ok: false, message: `'{{${name}}}' is not supported: '${name}' is an image, used only as a whole field, 'var:${name}', which resolves for each slide's background.` };
  }
  const fields = builtinFields(root);
  if (root === "deck") {
    const field = parts[1] as string;
    if (parts.length !== 2 || !Object.hasOwn(fields, field)) return { ok: false, message: `'${name}' is not a built-in variable; the deck built-ins are ${list(Object.keys(fields).map((key) => `deck.${key}`))} and the slide-scoped 'deck.slideCount'.` };
    const value = doc[field];
    return { ok: true, kind: "text", raw: field === "author" && Array.isArray(value) ? present(value.filter((entry) => typeof entry === "string").join(", ")) : present(value) };
  }
  const field = parts[parts.length - 1] as string;
  if (!Object.hasOwn(fields, field)) {
    return { ok: false, message: `'${name}' is not a built-in variable: '${field}' is not a ${root} field; the fields are ${list(Object.keys(fields))}.` };
  }
  let entity: Record<string, unknown> | undefined;
  if (parts.length > 3) return { ok: false, message: `'${name}' is not a built-in variable.` };
  if (parts.length === 2) entity = root === "speaker" ? primarySpeaker(doc) : primaryOrganization(doc);
  else {
    const id = parts[1] as string;
    const entries = root === "speaker" ? speakersOf(doc) : organizationsOf(doc);
    entity = entries.find((entry) => entry.id === id);
    if (!entity) return { ok: false, message: `'${name}' names no ${root} with id '${id}'.` };
  }
  return { ok: true, kind: fields[field] as VariableKind, raw: present(entity?.[field]) };
}

/** The effective value of a built-in, or undefined (with an error diagnostic) for an unknown path. */
function builtinEffective(name: string, path: string, context: Context): Effective | undefined {
  // A built-in whose own text refers back to it: the inner token stays as written.
  if (context.resolvingBuiltins.has(name)) return undefined;
  const cached = context.builtins.get(name);
  if (cached !== undefined) {
    if (cached === null) diag(context, unknownBuiltin(name, path, context), `ubi:${name}:${path}`);
    else if (cached.status === "unfilled") diag(context, missingBuiltin(name, path), `bim:${name}:${path}`);
    return cached ?? undefined;
  }
  const source = builtinSource(name, context.doc);
  if (!source.ok) {
    context.builtins.set(name, null);
    diag(context, unknownBuiltin(name, path, context), `ubi:${name}:${path}`);
    return undefined;
  }
  const declaration: VariableDeclaration = { id: name, kind: source.kind, path: "", required: context.keepMissingBuiltins };
  let effective: Effective;
  const coerced = source.raw === undefined ? undefined : coerceVariableValue(source.kind, source.raw);
  if (coerced?.ok) {
    let value = coerced.value;
    // A built-in text can itself carry tokens (a deck name "Review for {{client}}"): resolve it once; a cycle stays as written.
    if (typeof value === "string" && value.includes("{{")) {
      context.resolvingBuiltins.add(name);
      value = interpolate(value, path, context).value;
      context.resolvingBuiltins.delete(name);
    }
    effective = { declaration: { ...declaration, value }, status: "filled", value, provided: false };
  } else {
    effective = { declaration, status: "unfilled", provided: false };
    diag(context, missingBuiltin(name, path), `bim:${name}:${path}`);
  }
  context.builtins.set(name, effective);
  return effective;
}

function unknownBuiltin(name: string, path: string, context: Context): VariableDiagnostic {
  const source = builtinSource(name, context.doc);
  return { code: "variable-unknown-builtin", severity: "error", path, id: name, message: source.ok ? `'${name}' is not a built-in variable.` : source.message };
}

function missingBuiltin(name: string, path: string): VariableDiagnostic {
  return { code: "variable-builtin-missing", severity: "warning", path, id: name, message: `Built-in '${name}' has no value in this document, so it resolves to nothing; add the field it reads (see docs/templates-and-variables.md).` };
}

/** A declared variable, or a built-in read from the document. */
function lookupVariable(id: string, path: string, context: Context): Effective | undefined {
  const declared = context.effective.get(id);
  if (declared || !isBuiltinName(id)) return declared;
  return builtinEffective(id, path, context);
}

function interpolate(text: string, path: string, context: Context): { value: string; changed: boolean } {
  let changed = false;
  const value = text.replace(tokenPattern, (match: string, id: string | undefined, format: string | undefined, offset: number) => {
    if (id === undefined) {
      // The escape `\{{`. In front of a slide-scoped token it stays, so the per-slide pass draws the literal token.
      if (context.unescape && !slideTokenFollows(text.slice(offset + match.length))) {
        changed = true;
        return "{{";
      }
      return match;
    }
    context.uses.push({ id, path, form: "token" });
    // `{{slide.number}}`, `{{slide.section}}`, `{{deck.slideCount}}` resolve per slide (resolveSlideVariables, layoutFurniture).
    if (isSlideScopedBuiltin(id)) return match;
    const found = lookupVariable(id, path, context);
    if (context.dependencyOnly) return match;
    const effective = found && atPlace(found, path, context);
    if (!effective) {
      if (!isBuiltinName(id)) diag(context, { code: "variable-unknown", severity: "warning", path, id, message: `'{{${id}}}' names no declared variable; declare '${id}' in the top-level variables map, or write '\\{{' for literal braces.` }, `unk:${id}:${path}`);
      return match;
    }
    if (effective.status === "unfilled" && !context.shape) {
      if (!effective.declaration.required) {
        changed = true;
        return "";
      }
      return match;
    }
    const result = inlineText(effective, effective.declaration.kind === "list" ? format : format?.trim(), path, context);
    if (result === undefined) return match;
    changed = true;
    return result;
  });
  return { value, changed };
}

/** What a formula without an answer shows. */
const NO_ANSWER_TEXT = "–";
const OMIT = Symbol("omit");
/** Entries of a list variable spliced into the array that referenced it. */
class Splice {
  constructor(readonly values: unknown[]) {}
}

type Reduced = { kind: "keep" } | { kind: "replace"; value: unknown } | { kind: "omit" } | { kind: "splice"; values: unknown[] };

function reduceString(text: string, path: string, parentIsArray: boolean, context: Context): Reduced {
  const reference = referencePattern.exec(text);
  if (reference) {
    const id = reference[1] as string;
    if (context.dependencyOnly) {
      context.uses.push({ id, path, form: "reference" });
      lookupVariable(id, path, context);
      return { kind: "keep" };
    }
    const logo = id.startsWith("organization.") ? parseLogoName(id, context.doc) : null;
    if (logo) return reduceLogo(id, logo, path, context);
    const found = lookupVariable(id, path, context);
    const effective = found && atPlace(found, path, context);
    if (effective && effective.declaration.kind !== "color") {
      context.uses.push({ id, path, form: "reference" });
      if (effective.status === "unfilled" && !context.shape) {
        return effective.declaration.required ? { kind: "keep" } : { kind: "omit" };
      }
      // A chart draws a gap where there is no answer; anything else shows a dash.
      if (effective.noAnswer) return { kind: "replace", value: /\/(?:chart|datasets)\//.test(path) ? null : NO_ANSWER_TEXT };
      const value = effective.status === "unfilled" ? sampleValue(effective.declaration) : effective.value;
      if (effective.declaration.kind === "list" && parentIsArray) {
        return context.shape ? { kind: "replace", value: (value as unknown[])[0] ?? "" } : { kind: "splice", values: clone(value as unknown[]) };
      }
      return { kind: "replace", value: clone(value) };
    }
    if (effective) {
      // A color variable referenced as a whole string stays a reference for the color path.
      context.uses.push({ id, path, form: "reference" });
      return { kind: "keep" };
    }
    return { kind: "keep" };
  }
  if (!text.includes("{{")) return { kind: "keep" };
  const result = interpolate(text, path, context);
  return result.changed ? { kind: "replace", value: result.value } : { kind: "keep" };
}

/**
 * Where a logo reference resolves per output slide (resolveSlideVariables, layoutFurniture, resolveLogo): in a slide,
 * in the deck's header and footer, and as the deck's design.logo override.
 */
function slideReachable(path: string): boolean {
  return path.startsWith("/slides/") || path.startsWith("/design/header/") || path.startsWith("/design/footer/") || path === "/design/logo";
}

/**
 * A whole-field logo reference (RR-71). It is slide-scoped: the onLight or onDark asset is chosen per slide, so where a
 * slide reaches it the reference stays as written, and is only checked here (an unknown shape or organization is
 * variable-unknown-builtin, an organization without a logo variable-builtin-missing). Anywhere else (a deck background,
 * a watermark) no slide background applies, and it resolves now, as on a light background.
 */
function reduceLogo(id: string, logo: LogoReference | { error: string }, path: string, context: Context): Reduced {
  context.uses.push({ id, path, form: "reference" });
  if ("error" in logo) {
    diag(context, { code: "variable-unknown-builtin", severity: "error", path, id, message: logo.error }, `ubi:${id}:${path}`);
    return { kind: "keep" };
  }
  const result = resolveOrganizationLogo(context.doc, logo);
  if (!result.ok) {
    if (result.reason === "unknown") diag(context, { code: "variable-unknown-builtin", severity: "error", path, id, message: result.message }, `ubi:${id}:${path}`);
    else diag(context, missingBuiltin(id, path), `bim:${id}:${path}`);
  }
  if (slideReachable(path)) return { kind: "keep" };
  if (result.ok) return { kind: "replace", value: clone(result.logo.source) };
  return context.shape ? { kind: "keep" } : { kind: "omit" };
}

// opf#509: `{{` is LaTeX in an equation, not a token.
const skippedKeys = new Set(["extensions", "math"]);
const skippedRootKeys = new Set(["comments", "variables", "catalogs", "$schema", "template", "madeFrom"]);

/** A group inside a slide: a block that holds `blocks`, at any depth under a slide (never the slide itself). */
const groupPathPattern = /^\/slides\/\d+\/.+/;

/** The declared content variables (not colors, not built-ins) a subtree uses, each with the paths that use it. */
function subtreeVariables(value: unknown, path: string, context: Context, found = new Map<string, VariableUse[]>()): Map<string, VariableUse[]> {
  if (typeof value === "string") {
    const reference = referencePattern.exec(value);
    const uses: [string, VariableUse["form"]][] = reference ? [[reference[1] as string, "reference"]] : [...value.matchAll(tokenPattern)].flatMap((match) => (match[1] === undefined ? [] : [[match[1], "token"] as [string, VariableUse["form"]]]));
    for (const [id, form] of uses) {
      const declaration = context.effective.get(id)?.declaration;
      if (declaration?.kind === "color") continue;
      if (!declaration && isBuiltinName(id)) {
        const logo = form === "reference" ? parseLogoName(id, context.doc) : undefined;
        if ((form === "token" && isSlideScopedBuiltin(id)) || (logo && !("error" in logo)) || builtinSource(id, context.doc).ok) continue;
      }
      // Unknown names keep the group so the normal walk reports them; omission must never hide a malformed template.
      found.set(id, [...(found.get(id) ?? []), { id, path, form }]);
    }
    return found;
  }
  if (Array.isArray(value)) for (const [index, entry] of value.entries()) subtreeVariables(entry, `${path}/${index}`, context, found);
  else if (isRecord(value)) for (const [key, entry] of Object.entries(value)) if (!skippedKeys.has(key)) subtreeVariables(entry, pathFor(path, key), context, found);
  return found;
}

/**
 * LH-30: a group (a block with `blocks`) whose content variables are all optional and all unfilled is optional
 * content as a whole: its pictures, cards and static text go with the fields the variables would fill, so the slide does not draw a
 * card around a picture with no text, or a heading over nothing. A group that uses no content variable, or any filled or required
 * one, stays. The resolution omits it (`variable-group-omitted`, info); the validation view, whose samples fill every variable,
 * keeps it and reports the same info, so a template says which groups go when it is filled without them.
 */
/** The message of `variable-group-omitted` for the group's variable ids. */
function groupOmittedMessage(ids: readonly string[], anchored: readonly string[] = []): string {
  const names = ids.map((id) => `'${id}'`), one = ids.length === 1;
  const list = one ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  // Double quotes: the finding text reads the single-quoted names as variable ids.
  const shapes = anchored.length ? ` Shapes attached to ${anchored.map((id) => `"${id}"`).join(", ")} are not drawn.` : "";
  return `This group uses only the optional variable${one ? "" : "s"} ${list}, which ${one ? "has" : "have"} no value, so the whole group is left out: its pictures, cards and other text go with ${one ? "it" : "them"}.${shapes} Give ${one ? list : "one of them"} a value to draw the group.`;
}

/** The ids a group (and the blocks inside it) carries that an overlay shape or connector of the same slide is attached to. */
function anchoredIds(value: Record<string, unknown>, path: string, context: Context): string[] {
  const shapes = (context.doc.slides as { shapes?: unknown[] }[] | undefined)?.[Number(path.split("/")[2])]?.shapes;
  const own = new Set<unknown>();
  const collect = (node: unknown, depth: number): void => {
    if (isRecord(node) && depth < 64) {
      own.add(node.id);
      if (Array.isArray(node.blocks)) for (const child of node.blocks) collect(child, depth + 1);
    }
  };
  collect(value, 0);
  const refs = (Array.isArray(shapes) ? shapes : []).flatMap((shape: any) => [shape?.at?.block, connectorEndId(shape?.connector?.from), connectorEndId(shape?.connector?.to)]);
  return [...new Set(refs.filter((ref) => typeof ref === "string" && own.has(ref)))];
}

function omittedGroup(value: Record<string, unknown>, path: string, context: Context): boolean {
  if (!Array.isArray(value.blocks) || !groupPathPattern.test(path)) return false;
  const used = subtreeVariables(value, path, context);
  if (!used.size) return false;
  for (const id of used.keys()) {
    const effective = context.effective.get(id);
    if (!effective || effective.status !== "unfilled" || effective.declaration.required) return false;
  }
  const ids = [...used.keys()];
  // The resolution does not walk an omitted group, so its uses are recorded here (no variable-unused); the validation view walks it.
  if (!context.shape) for (const uses of used.values()) context.uses.push(...uses);
  diag(context, { code: "variable-group-omitted", severity: "info", path, id: ids[0] as string, message: groupOmittedMessage(ids, anchoredIds(value, path, context)) }, `grp:${path}`);
  return true;
}

function walk(value: unknown, path: string, parentIsArray: boolean, context: Context): unknown {
  if (typeof value === "string") {
    const reduced = reduceString(value, path, parentIsArray, context);
    if (reduced.kind === "keep") return value;
    if (reduced.kind === "omit") return OMIT;
    if (reduced.kind === "splice") return new Splice(reduced.values);
    return reduced.value;
  }
  if (Array.isArray(value)) {
    let changed = false;
    const out: unknown[] = [];
    value.forEach((entry, index) => {
      const next = walk(entry, `${path}/${index}`, true, context);
      if (next === OMIT) {
        changed = true;
        return;
      }
      if (next instanceof Splice) {
        changed = true;
        out.push(...next.values);
        return;
      }
      if (next !== entry) changed = true;
      out.push(next);
    });
    return changed ? out : value;
  }
  if (isRecord(value)) {
    if (omittedGroup(value, path, context) && !context.shape) return OMIT;
    let changed = false;
    const entries: [string, unknown][] = [];
    for (const [key, entry] of Object.entries(value)) {
      if (skippedKeys.has(key) || (path === "" && skippedRootKeys.has(key))) {
        entries.push([key, entry]);
        continue;
      }
      const next = walk(entry, pathFor(path || "/", key), false, context);
      if (next === OMIT) {
        changed = true;
        continue;
      }
      if (next !== entry) changed = true;
      entries.push([key, next]);
    }
    return changed ? Object.fromEntries(entries) : value;
  }
  return value;
}

interface Plan {
  context: Context;
  declarations: VariableDeclaration[];
  unfilled: string[];
  examplesUsed: string[];
  providedColors: Map<string, string>;
  /** Variables a partly filled deck still needs because a formula that has no value yet reads them. */
  pending: Set<string>;
}

function plan(presentation: Record<string, unknown>, values: VariableValues, options: ResolveVariablesOptions & { shape?: boolean }): Plan {
  const declarations = variableDeclarations(presentation);
  const template = options.template ?? isTemplate(presentation);
  const lenient = template || options.partial === true;
  const context: Context = {
    effective: new Map(),
    diagnostics: [],
    uses: [],
    unescape: false,
    shape: options.shape === true,
    content: hasContentVariables(presentation) || template,
    seen: new Set(),
    doc: presentation,
    keepMissingBuiltins: options.examples === true,
    builtins: new Map(),
    resolvingBuiltins: new Set(),
    formulaUses: new Set(),
  };
  const unfilled: string[] = [];
  const examplesUsed: string[] = [];
  const providedColors = new Map<string, string>();
  const declared = new Set(declarations.map((declaration) => declaration.id));
  for (const key of Object.keys(values)) {
    if (!declared.has(key)) {
      context.diagnostics.push({ code: "variable-unknown-value", severity: "warning", path: "/variables", id: key, message: `A value was supplied for '${key}', which no variable declares.` });
    }
  }
  for (const declaration of declarations) {
    if (declaration.formula !== undefined) {
      if (hasOwn(values, declaration.id) && isProvided(declaration.kind, values[declaration.id])) context.diagnostics.push({ code: "variable-unknown-value", severity: "warning", path: declaration.path, id: declaration.id, message: `A value was supplied for '${declaration.id}', which is worked out by its formula, so the value is not used.` });
      continue;
    }
    const given = hasOwn(values, declaration.id) ? values[declaration.id] : undefined;
    // FR-10: a fill record gives a variable its value, its translations, or both: { value, translations }.
    const wrapped = isRecord(given) && hasOwn(given, "translations") && Object.keys(given).every((key) => key === "value" || key === "translations") && TRANSLATED_KINDS.includes(declaration.kind) ? given : undefined;
    const raw = wrapped ? wrapped.value : given;
    let translations = declaration.translations;
    if (wrapped) {
      const own = translationEntries(declaration.kind, wrapped.translations);
      for (const problem of own.problems) context.diagnostics.push({ code: "variable-invalid-value", severity: "error", path: pathFor(`${declaration.path}/translations`, problem.tag), id: declaration.id, message: `Translation '${problem.tag}' for '${declaration.id}' (${declaration.kind}): ${problem.message}.` });
      translations = own.entries.length ? own.entries : undefined;
    } else if (translations && declaration.kind !== "date" && isProvided(declaration.kind, raw)) {
      // A new value without translations of its own: the template's translations are of the old value, so they go (a date's formats are not).
      context.diagnostics.push({ code: "variable-translations-removed", severity: "info", path: declaration.path, id: declaration.id, message: `The translations of '${declaration.id}' were removed: a value was given for it without translations.` });
      translations = undefined;
    }
    let effective: Effective | undefined;
    if (isProvided(declaration.kind, raw)) {
      const coerced = coerceVariableValue(declaration.kind, raw);
      if (coerced.ok) {
        effective = { declaration, status: "filled", value: coerced.value, provided: true };
        if (declaration.kind === "color") providedColors.set(declaration.id, coerced.value as string);
      } else {
        context.diagnostics.push({ code: "variable-invalid-value", severity: "error", path: declaration.path, id: declaration.id, message: `Value for '${declaration.id}' (${declaration.kind}): ${coerced.message}.` });
      }
    }
    if (!effective && declaration.value !== undefined) effective = { declaration, status: "filled", value: declaration.value, provided: false };
    if (!effective && declaration.kind !== "date" && translations?.length && !(options.examples && declaration.example !== undefined)) effective = { declaration, status: "translated", provided: false };
    if (!effective && options.examples && declaration.example !== undefined) {
      effective = { declaration, status: "example", value: declaration.example, provided: false };
      examplesUsed.push(declaration.id);
      context.diagnostics.push({ code: "variable-example-used", severity: "info", path: declaration.path, id: declaration.id, message: `'${declaration.id}' is unfilled; its example is used.` });
      if (declaration.kind === "color") providedColors.set(declaration.id, declaration.example as string);
    }
    if (!effective) {
      effective = { declaration, status: "unfilled", provided: false };
      if (declaration.required) {
        unfilled.push(declaration.id);
        context.diagnostics.push({
          code: "variable-unfilled",
          severity: lenient ? "info" : "error",
          path: declaration.path,
          id: declaration.id,
          message: lenient
            ? `'${declaration.id}' (${declaration.kind}) is not filled yet.`
            : `Required variable '${declaration.id}' (${declaration.kind}) has no value. Provide one, or mark the document as a template ("template": true).`,
        });
      }
    }
    if (effective.status === "filled" || effective.status === "example") context.diagnostics.push(...variableLimitDiagnostics(declaration, effective.value));
    if (translations) {
      effective.translations = translations;
      // FR-09's limits apply to every translation as to the value, and report the translation's own path.
      if (declaration.kind !== "date") for (const entry of translations) context.diagnostics.push(...variableLimitDiagnostics(declaration, entry.value, pathFor(`${declaration.path}/translations/${entry.tag}`, "value")));
    }
    context.effective.set(declaration.id, effective);
  }
  const pending = workOutFormulas(presentation, declarations, context);
  for (const declaration of declarations) context.diagnostics.push(...translationDuplicates(declaration));
  translatedOnlyUnfilled(presentation, context, lenient, unfilled);
  return { context, declarations, unfilled, examplesUsed, providedColors, pending };
}

/**
 * Gives every variable with a `formula` its value, whatever order they are declared in. A formula that is wrong is an error, one without an
 * answer a warning. Returns the variables that have to stay in a partly filled deck: a formula that waits for a value, and all it reads.
 */
function workOutFormulas(presentation: Record<string, unknown>, declarations: readonly VariableDeclaration[], context: Context): Set<string> {
  const pending = new Set<string>();
  const waiting = new Map(declarations.filter((declaration) => declaration.formula !== undefined).map((declaration) => [declaration.id, declaration]));
  if (!waiting.size) return pending;
  const formulas = new Map<string, Formula>();
  const working: string[] = [];
  const report = (declaration: VariableDeclaration, severity: "error" | "warning", message: string) =>
    context.diagnostics.push({ code: severity === "error" ? "variable-formula" : "variable-formula-result", severity, path: pathFor(declaration.path, "formula"), id: declaration.id, message });
  /** A variable whose own formula is wrong was reported there. */
  const broken = new Set<string>();
  class Waits extends Error {}

  function numberOf(id: string): Effective {
    const declaration = waiting.get(id);
    if (declaration && !context.effective.has(id)) workOut(declaration);
    const effective = context.effective.get(id);
    if (!effective) throw new FormulaError(`it names '{{${id}}}', which no variable declares`);
    if (broken.has(id)) throw new Waits();
    if (effective.noAnswer) throw new FormulaNoAnswer(`'${id}' has no answer`);
    if (effective.status === "unfilled" || effective.status === "translated") {
      if (effective.declaration.required || effective.declaration.formula !== undefined) throw new Waits();
      throw new FormulaNoAnswer(`'${id}' is empty`);
    }
    return effective;
  }
  function variableValue(id: string): number | string {
    const { declaration, value } = numberOf(id);
    if (declaration.kind === "number") return value as number;
    if (declaration.kind === "text") return plainText(value);
    throw new FormulaError(`it uses '{{${id}}}', which is a ${declaration.kind}; a formula reads numbers and text`);
  }
  function columnOf(owner: VariableDeclaration, id: string, column: string): number[] {
    const numbers: number[] = [];
    let left = 0;
    for (const cell of formulaColumn(presentation, id, column)) {
      if (cell === null || cell === undefined || cell === "") continue;
      const named = typeof cell === "string" ? /^(?:var:([a-z][a-z0-9-]*)|\{\{\s*([a-z][a-z0-9-]*)\s*(?:\|[^{}]*)?\}\})$/.exec(cell.trim()) : null;
      const variable = named?.[1] ?? named?.[2];
      // The cell that shows this very total is not part of it.
      if (variable === owner.id) continue;
      const number = variable === undefined ? formulaNumber(cell) : formulaNumber(variableValue(variable));
      if (number === undefined) left += 1;
      else numbers.push(number);
    }
    if (left) report(owner, "warning", `The formula of '${owner.id}' leaves out ${left} ${left === 1 ? "cell" : "cells"} of '${column}' in '${id}' that ${left === 1 ? "is" : "are"} not a plain number.`);
    return numbers;
  }
  function workOut(declaration: VariableDeclaration): void {
    const { id, kind } = declaration;
    if (working.includes(id)) throw new FormulaError(`it depends on itself: ${[...working.slice(working.indexOf(id)), id].map((entry) => `'${entry}'`).join(" needs ")}`);
    working.push(id);
    const set = (effective: Omit<Effective, "declaration" | "provided">) => context.effective.set(id, { declaration, provided: false, ...effective });
    try {
      const written = presentation.variables as Record<string, Record<string, unknown>>;
      if (written[id]?.value !== undefined) throw new FormulaError("it stands beside a 'value'; a variable has one or the other");
      const formula = parseFormula(declaration.formula as string);
      formulas.set(id, formula);
      for (const name of formulaVariables(formula)) context.formulaUses.add(name);
      const value = evaluateFormula(formula, { variable: variableValue, column: (table, column) => columnOf(declaration, table, column) });
      if (typeof value !== (kind === "number" ? "number" : "string")) throw new FormulaError(kind === "number" ? `it gives the words '${value}', and '${id}' is a number` : `it gives a number, and '${id}' is a text`);
      set({ status: "filled", value });
      context.diagnostics.push(...variableLimitDiagnostics(declaration, value));
    } catch (problem) {
      if (problem instanceof FormulaNoAnswer) {
        report(declaration, "warning", `The formula of '${id}' has no answer: ${problem.message}. A dash is shown.`);
        set({ status: "filled", noAnswer: true });
      } else if (problem instanceof Waits) set({ status: "unfilled" });
      else if (problem instanceof FormulaError) {
        report(declaration, "error", `The formula of '${id}' is wrong: ${problem.message}.`);
        broken.add(id);
        set({ status: "unfilled" });
      } else throw problem;
    } finally {
      working.pop();
    }
  }
  for (const declaration of waiting.values()) if (!context.effective.has(declaration.id)) workOut(declaration);
  const keep = (id: string): void => {
    if (pending.has(id)) return;
    pending.add(id);
    const formula = formulas.get(id);
    if (formula) formulaVariables(formula).forEach(keep);
  };
  for (const id of waiting.keys()) if (context.effective.get(id)?.status === "unfilled") keep(id);
  return pending;
}

/** `variable-translation-duplicate`: two keys of a variable's translations that differ only in case; the first in document order is used. */
function translationDuplicates(declaration: VariableDeclaration): VariableDiagnostic[] {
  const first = new Map<string, string>();
  const out: VariableDiagnostic[] = [];
  for (const entry of declaration.translations ?? []) {
    const key = entry.tag.toLowerCase();
    const used = first.get(key);
    if (used === undefined) first.set(key, entry.tag);
    else out.push({ code: "variable-translation-duplicate", severity: "warning", path: `${declaration.path}/translations`, id: declaration.id, message: `The translations of '${declaration.id}' have both '${used}' and '${entry.tag}', which differ only in case; '${used}' is used.` });
  }
  return out;
}

/**
 * A required variable that has translations and no value is filled where it is drawn when the language there selects a translation. One
 * place that selects none leaves it unfilled, with the rule every unfilled required variable has: its token stays and it is listed in
 * `unfilled`.
 */
function translatedOnlyUnfilled(presentation: Record<string, unknown>, context: Context, lenient: boolean, unfilled: string[]): void {
  const translated = [...context.effective.values()].filter((effective) => effective.status === "translated" && effective.declaration.required);
  if (!translated.length) return;
  const found = new Map<string, VariableUse[]>();
  for (const [key, entry] of Object.entries(presentation)) if (!skippedKeys.has(key) && !skippedRootKeys.has(key)) subtreeVariables(entry, pathFor("/", key), context, found);
  for (const { declaration, translations } of translated) {
    const missing = (found.get(declaration.id) ?? []).find((use) => !pickTranslation(translations, translationLanguageAt(presentation, use.path)));
    if (!missing) continue;
    const language = translationLanguageAt(presentation, missing.path);
    unfilled.push(declaration.id);
    context.diagnostics.push({
      code: "variable-unfilled",
      severity: lenient ? "info" : "error",
      path: declaration.path,
      id: declaration.id,
      message: `Required variable '${declaration.id}' (${declaration.kind}) has translations but no value, and none is for the language it is drawn in at ${missing.path} (${language ?? "no language declared"}). Give it a value${lenient ? "" : ', or mark the document as a template ("template": true)'}.`,
    });
  }
}

function rebuildVariables(presentation: Record<string, unknown>, built: Plan, keepAll: boolean): Record<string, unknown> | undefined {
  const source = presentation.variables;
  if (!isRecord(source)) return undefined;
  const out: [string, unknown][] = [];
  for (const [id, entry] of Object.entries(source)) {
    const effective = built.context.effective.get(id);
    if (!effective) {
      out.push([id, entry]);
      continue;
    }
    const { declaration } = effective;
    if (declaration.kind !== "color") {
      // Content variables are consumed; an unfilled one stays so a later pass can fill it.
      if (built.pending.has(id) && effective.provided && isRecord(entry)) {
        out.push([id, { ...entry, value: effective.value }]);
        continue;
      }
      if (keepAll || built.pending.has(id) || ((effective.status === "unfilled" || effective.status === "translated") && declaration.required && built.unfilled.includes(id))) out.push([id, entry]);
      continue;
    }
    const color = built.providedColors.get(id);
    if (color === undefined) {
      out.push([id, entry]);
      continue;
    }
    const base = isRecord(entry) ? entry : {};
    const { example: _example, required: _required, label: _label, ...rest } = base;
    out.push([id, { ...rest, type: "color", value: color }]);
  }
  return out.length ? Object.fromEntries(out) : undefined;
}

/**
 * One `variable-builtin-missing` warning per slide that has no `section` but uses `{{slide.section}}`, in its own
 * strings or in the header or footer text it inherits from `design`, at that slide's path.
 */
function slideSectionDiagnostics(presentation: Record<string, unknown>, uses: VariableUse[]): VariableDiagnostic[] {
  const paths = uses.filter((use) => use.id === "slide.section").map((use) => use.path);
  if (!paths.length || !Array.isArray(presentation.slides)) return [];
  const out: VariableDiagnostic[] = [];
  presentation.slides.forEach((slide, index) => {
    if (!isRecord(slide) || (typeof slide.section === "string" && slide.section !== "")) return;
    const own = `/slides/${index}/`;
    const design = isRecord(slide.design) ? slide.design : {};
    const inherited = (["header", "footer"] as const).filter((kind) => design[kind] === undefined && !layoutHides(presentation, slide, kind)).map((kind) => `/design/${kind}/`);
    const where = paths.find((path) => path.startsWith(own) || inherited.some((prefix) => path.startsWith(prefix)));
    if (where === undefined) return;
    out.push({ code: "variable-builtin-missing", severity: "warning", path: `/slides/${index}`, id: "slide.section", message: `Slide ${index + 1} has no section, so '{{slide.section}}' (used at ${where}) resolves to nothing on it; give the slide a section or remove the token.` });
  });
  return out;
}

/** True when the slide's layout record, embedded in the document, hides the deck's header or footer (`design.footer: "none"`). */
function layoutHides(presentation: Record<string, unknown>, slide: Record<string, unknown>, kind: "header" | "footer"): boolean {
  if (typeof slide.layout !== "string") return false;
  const record = resolveReference(presentation, "layouts", slide.layout)?.record;
  return isRecord(record) && isRecord(record.design) && record.design[kind] === "none";
}

/**
 * FR-10: the deck's header and footer are drawn on every slide, so a variable in them takes the language of the slide it is drawn on, not
 * only the deck's. The deck-level furniture is resolved once, in the deck's language; a slide that declares another language, whose design
 * does not set that header or footer itself, gets a resolved copy of it (the same furniture, in that slide's language). Only furniture that
 * uses a variable with translations or a date, on a deck where a slide's language differs from the deck's, is copied, and never onto a slide
 * whose layout record hides it (the slide's own zones would bring it back). Undefined when no
 * slide changes.
 */
function slideFurniture(presentation: Record<string, unknown>, walked: Record<string, unknown>, context: Context): unknown[] | undefined {
  const design = presentation.design;
  if (!isRecord(design) || !Array.isArray(walked.slides) || context.dependencyOnly) return undefined;
  const same = (a: string | undefined, b: string | undefined) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase();
  const deckLanguage = languageInEffect(presentation);
  const differing = walked.slides.flatMap((_slide, index) => {
    const language = languageInEffect(presentation, index);
    return language !== undefined && !same(language, deckLanguage) ? [index] : [];
  });
  if (!differing.length) return undefined;
  let slides: unknown[] | undefined;
  for (const kind of ["header", "footer"] as const) {
    const raw = design[kind];
    if (!isRecord(raw)) continue;
    const dependent = [...subtreeVariables(raw, `/design/${kind}`, context).keys()].some((id) => {
      const declaration = context.effective.get(id)?.declaration;
      return declaration !== undefined && (declaration.kind === "date" || declaration.translations !== undefined);
    });
    if (!dependent) continue;
    for (const index of differing) {
      const slide = (slides ?? walked.slides)[index];
      if (!isRecord(slide) || (isRecord(slide.design) && slide.design[kind] !== undefined) || layoutHides(presentation, slide, kind)) continue;
      slides ??= [...walked.slides];
      slides[index] = { ...slide, design: { ...(isRecord(slide.design) ? slide.design : {}), [kind]: walk(clone(raw), `/slides/${index}/design/${kind}`, false, context) } };
    }
  }
  return slides;
}

/** `variable-translation-unused`: a translation that no slide (and not the deck) selects, because its language is declared nowhere. */
function translationsUnused(presentation: Record<string, unknown>, declarations: readonly VariableDeclaration[]): VariableDiagnostic[] {
  if (!declarations.some((declaration) => declaration.translations)) return [];
  const slides = Array.isArray(presentation.slides) ? presentation.slides : [];
  const languages = new Set([languageInEffect(presentation), ...slides.map((_, index) => languageInEffect(presentation, index))].filter((language): language is string => language !== undefined));
  const out: VariableDiagnostic[] = [];
  for (const declaration of declarations) {
    const used = new Set([...languages].map((language) => pickTranslation(declaration.translations, language)));
    for (const entry of declaration.translations ?? []) {
      if (used.has(entry)) continue;
      out.push({ code: "variable-translation-unused", severity: "warning", path: pathFor(`${declaration.path}/translations`, entry.tag), id: declaration.id, message: `The translation '${entry.tag}' of '${declaration.id}' is never drawn: no slide and not the deck declares a language that selects it.` });
    }
  }
  return out;
}

function finish(presentation: Record<string, unknown>, built: Plan, options: ResolveVariablesOptions & { shape?: boolean }): ResolveVariablesResult {
  const { context } = built;
  const complete = built.unfilled.length === 0;
  // Escapes are consumed only when the pass completes the deck, so a partial fill can be filled again.
  context.unescape = complete && context.content && !context.shape;
  const walked = context.content ? (walk(presentation, "", false, context) as Record<string, unknown>) : presentation;
  const result: Record<string, unknown> = { ...walked };
  if (context.content) {
    const slides = slideFurniture(presentation, walked, context);
    if (slides) result.slides = slides;
  }
  const variables = rebuildVariables(presentation, built, context.shape);
  if (variables) result.variables = variables;
  else delete result.variables;
  if (!context.shape && complete && hasOwn(result, "template")) delete result.template;
  if (context.content) {
    const used = new Set([...context.uses.map((use) => use.id), ...context.formulaUses]);
    for (const declaration of built.declarations) {
      if (declaration.kind !== "color" && !used.has(declaration.id)) {
        context.diagnostics.push({ code: "variable-unused", severity: "warning", path: declaration.path, id: declaration.id, message: `Variable '${declaration.id}' is declared but never used; reference it as '{{${declaration.id}}}' or 'var:${declaration.id}'.` });
      }
    }
  }
  if (context.content) context.diagnostics.push(...translationsUnused(presentation, built.declarations));
  // The validation view also checks the slide-scoped `{{slide.section}}` per slide; the deck-wide pass never does.
  if (context.shape) context.diagnostics.push(...slideSectionDiagnostics(presentation, context.uses));
  const diagnostics = context.diagnostics;
  if (options.strict && diagnostics.some((entry) => entry.severity === "error")) throw new OPFVariableError(diagnostics);
  return { presentation: result, diagnostics, unfilled: built.unfilled, examplesUsed: built.examplesUsed, complete };
}

/**
 * Resolve a presentation's variables against caller-supplied values and return
 * the concrete deck. Pure and deterministic; never invents content: a value
 * comes from the caller, the declaration's `value`, or (only when
 * `options.examples` is set) the declaration's `example`. See
 * docs/templates-and-variables.md.
 */
export function resolveVariables(presentation: unknown, values: VariableValues = {}, options: ResolveVariablesOptions = {}): ResolveVariablesResult {
  if (!isRecord(presentation)) throw new TypeError("resolveVariables expects a presentation object.");
  if (!isRecord(values)) throw new TypeError("resolveVariables values must be an object keyed by variable id.");
  const built = plan(presentation, values, options);
  // Nothing to substitute: share the input untouched.
  if (!built.context.content && built.providedColors.size === 0 && built.context.diagnostics.length === 0) {
    return { presentation, diagnostics: [], unfilled: built.unfilled, examplesUsed: [], complete: built.unfilled.length === 0 };
  }
  return finish(presentation, built, options);
}

/** opf#1435: a variable's `translations` as the document writes them: a date's entries are formats, every other kind's are values. */
const writtenTranslations = (kind: VariableKind, entries: readonly VariableTranslation[]): Record<string, unknown> =>
  Object.fromEntries(entries.map(({ tag, value, format }) => [tag, kind === "date" ? { format } : { value }]));

/**
 * opf#1435: `resolveVariables`, and beside its concrete deck the deck that keeps its variables and tokens: `filled` is the document as
 * written, with every value that was given (and with `examples` every example that was used) stored in `variables`. Resolving `filled`
 * gives `presentation`. A complete deck is no longer marked as a template.
 */
export function fillVariables(presentation: Record<string, unknown>, values: VariableValues, options: ResolveVariablesOptions): ResolveVariablesResult & { filled: Record<string, unknown> } {
  const resolved = resolveVariables(presentation, values, options);
  const filled: Record<string, unknown> = { ...presentation };
  if (resolved.complete) delete filled.template;
  if (!isRecord(presentation.variables)) return { ...resolved, filled };
  const { effective } = plan(presentation, values, options).context;
  filled.variables = Object.fromEntries(
    Object.entries(presentation.variables).map(([id, entry]) => {
      const found = effective.get(id);
      if (!found) return [id, entry];
      const translated = found.translations !== found.declaration.translations;
      const given = found.provided || found.status === "example";
      if (!given && !translated) return [id, entry];
      if (!isRecord(entry)) return [id, found.value];
      const { translations: _translations, ...rest } = entry;
      const next: Record<string, unknown> = translated ? rest : { ...entry };
      if (given) next.value = found.value;
      if (translated && found.translations) next.translations = writtenTranslations(found.declaration.kind, found.translations);
      return [id, next];
    }),
  );
  return { ...resolved, filled };
}

/**
 * opf#1435: the deck's `name`, `description` and `filename` as readers see them: a filled deck keeps "Review for {{client}}" in its file, and a
 * window title, a PDF's title or a file name says "Review for Globex". A variable without a value shows its example, else its token.
 */
export function deckNames(presentation: unknown): { name?: string; description?: string; filename?: string } {
  if (!isRecord(presentation)) return {};
  const names = Object.fromEntries((["name", "description", "filename"] as const).flatMap((key) => (typeof presentation[key] === "string" ? [[key, presentation[key]]] : []))) as { name?: string; description?: string; filename?: string };
  if (!Object.values(names).some((value) => value.includes("{{"))) return names;
  const { template: _template, slides, assets: _assets, ...rest } = presentation;
  // Only a formula reads the slides (the total of a table).
  if (isRecord(rest.variables) && Object.values(rest.variables).some((entry) => isRecord(entry) && entry.formula !== undefined)) rest.slides = slides;
  const shown = resolveVariables(rest, {}, { examples: true, partial: true }).presentation;
  return Object.fromEntries(Object.keys(names).flatMap((key) => (typeof shown[key] === "string" ? [[key, shown[key]]] : [])));
}

/**
 * Internal cache dependency check, after strict plain-data/key-budget guards. Callers retain conservative fallback
 * for declarations/templates/explicit values. Use the actual walk/escape/reference/builtin-source rules without
 * constructing replacements or picker values. builtinEffective's cache/resolving set visits each source once;
 * dependency interpolation returns the original match, so repeated transitive tokens cannot amplify strings.
 * No public entry re-exports this helper. An unproven dependency keeps the complete original cache key.
 */
export function hasBuiltinDependency(presentation: Record<string, unknown>, name: string): boolean {
  try {
    const { context } = plan(presentation, {}, { partial: true, shape: true });
    context.content = true;
    context.dependencyOnly = true;
    walk(presentation, "", false, context);
    return context.uses.some(use => use.id === name);
  } catch { return true; }
}

/**
 * The document as validation sees it: every variable replaced by its value,
 * example or a type sample, with the declarations kept, so a template is
 * schema-checked as the deck it would become and paths still match the source.
 * Internal to validation.
 */
export function instantiateForValidation(presentation: Record<string, unknown>, values: VariableValues = {}, template?: boolean): ResolveVariablesResult {
  // Unfilled variables take their example or a type sample here; the validator reports them under its own rules.
  const options = { template, shape: true, partial: true };
  return finish(presentation, plan(presentation, values, options), options);
}

/** The projection used to measure a text variable, with the same language selection as the composed slide. */
export function variableMeasurementView(presentation: Record<string, unknown>, values: VariableValues, template: boolean) {
  const options = { template, shape: true, partial: true };
  const built = plan(presentation, values, options);
  return {
    presentation: finish(presentation, built, options).presentation,
    valueAt(id: string, path: string): unknown {
      const entry = built.context.effective.get(id);
      if (!entry) return undefined;
      const resolved = atPlace(entry, path, built.context);
      return resolved.status === "unfilled" ? resolved.declaration.example : resolved.value;
    },
  };
}

export interface VariableInfo extends VariableDeclaration {
  /** True when the declaration (or the supplied values) gives the variable a value. */
  filled: boolean;
  /** Every place the variable is referenced. */
  uses: VariableUse[];
}

/**
 * The variables a deck or template declares, for fill forms and agents: kind,
 * label, requirement, example, current value and every place each is used.
 */
export function listVariables(presentation: unknown, values: VariableValues = {}): VariableInfo[] {
  if (!isRecord(presentation)) return [];
  const built = plan(presentation, isRecord(values) ? values : {}, { examples: false, partial: true });
  built.context.shape = true;
  built.context.content = true;
  walk(presentation, "", false, built.context);
  return built.declarations.map((declaration) => {
    const effective = built.context.effective.get(declaration.id);
    return {
      ...declaration,
      // Nobody has to give a value that is worked out.
      required: declaration.required && declaration.formula === undefined,
      ...(effective?.status === "filled" && (effective.provided || declaration.formula !== undefined) && !effective.noAnswer ? { value: effective.value } : {}),
      filled: effective?.status === "filled" || effective?.status === "translated",
      uses: built.context.uses.filter((use) => use.id === declaration.id),
    };
  });
}

export interface BuiltinVariableInfo {
  /** The dotted name, as written inside `{{...}}` or after `var:`. */
  name: string;
  kind: VariableKind;
  /** Short label for pickers, such as "Speaker name". */
  label: string;
  /**
   * `deck` for a value read once from the document; `slide` for `slide.number`, `slide.section` and
   * `deck.slideCount`, which vary per slide and resolve as each slide is composed (inline tokens only), and for the
   * organization logos (`organization.logo`, `organization.logo.icon`, `organization.<id>.logo.wordmark`), whose
   * onLight or onDark asset follows each slide's background (whole-field `var:` references only).
   */
  scope: "deck" | "slide";
  /** The value the document gives it, when it has one (a string, an Asset or the list of names). Never set for a slide-scoped built-in. */
  value?: unknown;
  /**
   * True when the document has a source value for it. Unavailable built-ins resolve to nothing. A logo is available
   * when its organization has a logo (in any shape: missing shapes fall back). A slide-scoped
   * built-in is available when every slide gives it a value: always for `slide.number` and `deck.slideCount`, and
   * for `slide.section` when at least one slide has a section.
   */
  available: boolean;
  /** Every place the document uses it. */
  uses: VariableUse[];
}

const SLIDE_SCOPED_LABELS: Record<string, string> = { "slide.number": "Slide number", "slide.section": "Section", "deck.slideCount": "Slide count" };
const FIELD_LABELS: Record<string, string> = { name: "name", legalName: "legal name", tagline: "tagline", domain: "domain", email: "email", phone: "phone", logo: "logo", role: "role", bio: "bio", photo: "photo", description: "description", author: "author" };

/**
 * The built-in variables of a deck, for pickers and agents: the generic names (`deck.*`, `speaker.*`, `speakers`,
 * `organization.*`) first, then the id-addressed ones (`speaker.<id>.*`, `organization.<id>.*`) of each speaker and
 * organization that has an id, then the slide-scoped `slide.number`, `slide.section` and `deck.slideCount` (scope
 * `slide`, no value), then the slide-scoped organization logos (`organization.logo` and its `stacked`, `icon` and
 * `wordmark` shapes, then the same per organization id; kind `image`, scope `slide`, no value). Each carries its kind,
 * current source value and where the document uses it.
 */
export function listBuiltinVariables(presentation: unknown): BuiltinVariableInfo[] {
  if (!isRecord(presentation)) return [];
  const names: { name: string; label: string }[] = [];
  for (const field of Object.keys(DECK_FIELDS)) names.push({ name: `deck.${field}`, label: `Deck ${FIELD_LABELS[field]}` });
  for (const field of Object.keys(SPEAKER_FIELDS)) names.push({ name: `speaker.${field}`, label: `Speaker ${FIELD_LABELS[field]}` });
  names.push({ name: "speakers", label: "All speaker names" });
  for (const field of Object.keys(ORGANIZATION_FIELDS)) names.push({ name: `organization.${field}`, label: `Organization ${FIELD_LABELS[field]}` });
  for (const [root, entries] of [["speaker", speakersOf(presentation)], ["organization", organizationsOf(presentation)]] as const) {
    for (const entry of entries) {
      if (typeof entry.id !== "string" || entry.id === "") continue;
      for (const field of Object.keys(builtinFields(root))) names.push({ name: `${root}.${entry.id}.${field}`, label: `${root === "speaker" ? "Speaker" : "Organization"} ${entry.id} ${FIELD_LABELS[field]}` });
    }
  }
  const built = plan(presentation, {}, { examples: false, partial: true, shape: true });
  built.context.content = true;
  walk(presentation, "", false, built.context);
  const out: BuiltinVariableInfo[] = [];
  for (const { name, label } of names) {
    const source = builtinSource(name, presentation);
    if (!source.ok) continue;
    const coerced = source.raw === undefined ? undefined : coerceVariableValue(source.kind, source.raw);
    out.push({ name, kind: source.kind, label, scope: "deck", ...(coerced?.ok ? { value: coerced.value } : {}), available: coerced?.ok === true, uses: built.context.uses.filter((use) => use.id === name) });
  }
  const slides = Array.isArray(presentation.slides) ? presentation.slides : [];
  for (const name of SLIDE_SCOPED_BUILTINS) {
    const available = name !== "slide.section" || slides.some((slide) => isRecord(slide) && typeof slide.section === "string" && slide.section !== "");
    out.push({ name, kind: "text", label: SLIDE_SCOPED_LABELS[name] as string, scope: "slide", available, uses: built.context.uses.filter((use) => use.id === name) });
  }
  // Organization logos (RR-71): the primary organization's, then each organization's with an id, in every shape.
  const logoReferences: { reference: LogoReference; label: string }[] = [{ reference: {}, label: "Organization" }];
  for (const entry of organizationsOf(presentation)) if (typeof entry.id === "string" && entry.id !== "") logoReferences.push({ reference: { organization: entry.id }, label: `Organization ${entry.id}` });
  for (const { reference, label } of logoReferences) {
    for (const shape of LOGO_SHAPES) {
      const name = logoReferenceName(reference, shape);
      const available = resolveOrganizationLogo(presentation, reference, { shape }).ok;
      out.push({ name, kind: "image", label: `${label} logo${shape === "full" ? "" : ` (${shape})`}`, scope: "slide", available, uses: built.context.uses.filter((use) => use.id === name || (shape === "full" && use.id === `${name}.full`)) });
    }
  }
  return out;
}
