import type { RefreshOptions, RefreshResult } from "@openpresentation/opf";
import type { EditorChange, EditorSession } from "./index.js";

export type TemplateVariableKind = "color" | "text" | "number" | "date" | "image" | "url" | "list";
export type TemplateFieldStatus = "filled" | "default" | "unfilled" | "optional";

/** The form control each variable kind uses. */
export declare const TEMPLATE_INPUT_TYPES: Readonly<Record<TemplateVariableKind, TemplateVariableKind>>;

export interface TemplateVariableUse {
  id: string;
  /** JSON pointer of the string carrying the token or reference. */
  path: string;
  form: "token" | "reference";
}

export interface TemplateField {
  id: string;
  kind: TemplateVariableKind;
  input: TemplateVariableKind;
  /** The declaration's `label`, or the id as words. */
  label: string;
  description?: string;
  required: boolean;
  format?: string;
  /** How the value is worked out from other variables, in place of a value that is filled in. */
  formula?: string;
  example?: unknown;
  /** The effective value: a supplied value, else the declared one. */
  value?: unknown;
  /** The declaration's own value (its default), if any. */
  defaultValue?: unknown;
  /** What a form control shows for a supplied value (empty when only the default applies). */
  text: string;
  /** Placeholder text: the default value, else the example. */
  placeholder: string;
  /** True when the value is rich text (formatting is kept until the field is edited). */
  rich: boolean;
  /** Text: the declaration's `maxLength`, in characters as a reader sees them. */
  maxLength?: number;
  /** Text: the declaration's `maxLines`, checked where the variable is drawn (`opf/variable-overflow`). */
  maxLines?: number;
  /** List: the declaration's `maxItems`. */
  maxItems?: number;
  /** Text, list, url, image and date: the declared translations as form rows, in document order. A value typed in the panel replaces a text, list, url or image variable's translations when the deck is filled. */
  translations?: TemplateTranslation[];
  /** Text, list, url, image and date: the languages the deck and its slides declare, the deck's first. */
  translationLanguages?: string[];
  /** "filled" (supplied), "default" (declared value), "unfilled" (required, no value) or "optional". */
  status: TemplateFieldStatus;
  uses: TemplateVariableUse[];
}

/** One translation of a variable as a form row: the language tag and what the control shows (a date: its display pattern). */
export interface TemplateTranslation {
  tag: string;
  text: string;
  /** Rich text: its formatting stays until the row is edited. */
  rich: boolean;
}

export interface TemplateStatus {
  template: boolean;
  fieldCount: number;
  requiredCount: number;
  filledRequiredCount: number;
  unfilled: string[];
  complete: boolean;
}

export interface TemplatePreview {
  presentation: Record<string, unknown>;
  diagnostics: { code: string; severity: "error" | "warning" | "info"; path: string; id: string; message: string }[];
  unfilled: string[];
  examplesUsed: string[];
  complete: boolean;
}

export declare function isTemplateDocument(presentation: unknown): boolean;
/** True when the document is a template or declares a variable that is not a color. */
export declare function hasTemplateVariables(presentation: unknown): boolean;
export declare function valueToFieldText(kind: TemplateVariableKind, value: unknown): string;
/** Parse a form control's text. A blank control clears the value. */
export declare function fieldTextToValue(kind: TemplateVariableKind, text: string): { ok: true; value: unknown } | { ok: false; message: string };
/** What a value uses of its declaration's `maxLength` (characters as a reader sees them) or `maxItems`; undefined when no such limit is set. `maxLines` has no count: composition checks it where the variable is drawn. */
export declare function limitUsage(kind: TemplateVariableKind, value: unknown, limits: { maxLength?: number; maxItems?: number }): { unit: "characters" | "items"; used: number; max: number; over: boolean } | undefined;
export declare function listTemplateFields(presentation: unknown, values?: Record<string, unknown>): TemplateField[];
export declare function templateStatus(presentation: unknown, values?: Record<string, unknown>): TemplateStatus;
/** The concrete deck for the values with each unfilled variable's example. Never throws for missing values. */
export declare function previewTemplate(presentation: unknown, values?: Record<string, unknown>): TemplatePreview;

export interface TemplateFillOptions {
  /** Extra session meta for the fill edit. */
  meta?: Record<string, unknown>;
}
export interface TemplateFillApplyResult {
  presentation: unknown;
  patches: unknown[];
  inversePatches: unknown[];
  validation: unknown;
  unfilled: string[];
  complete: boolean;
  diagnostics: TemplatePreview["diagnostics"];
}
export interface TemplateFill {
  readonly values: Record<string, unknown>;
  fields(): TemplateField[];
  status(): TemplateStatus;
  preview(): TemplatePreview;
  /** Set a typed value; `undefined` or `null` clears it. Throws on an unknown variable or a value of the wrong kind. */
  set(id: string, value: unknown): TemplateFill;
  /** Set from a form control's text. Returns `{ ok: false, message }` instead of throwing for bad text. */
  setText(id: string, text: string): { ok: true; value: unknown } | { ok: false; message: string };
  clear(id: string): TemplateFill;
  /** Drop values for variables the document no longer declares. */
  prune(): TemplateFill;
  reset(): TemplateFill;
  subscribe(listener: (fill: TemplateFill) => void): () => void;
  /**
   * Fill the document with the values as one undoable, validated edit. The variables stay in the deck with their values; `flatten`
   * writes the values into the slides and drops the variables. Unfilled required variables refuse the fill (`unfilled-variables`) unless `partial` is set.
   */
  apply(options?: { partial?: boolean; flatten?: boolean; meta?: Record<string, unknown> }): TemplateFillApplyResult;
  /**
   * New values for a deck that was filled before, from CSV, TSV or JSON text or records (core's `refresh`, which finds the deck's own row by
   * `madeFrom.row`), as one undoable edit. Edits of the slides and variables with `keep: true` stay. `change` is null when nothing changed.
   */
  refresh(data: string | Record<string, unknown> | readonly Record<string, unknown>[], options?: Omit<RefreshOptions, "partial"> & { meta?: Record<string, unknown> }): Omit<RefreshResult, "presentation"> & { change: EditorChange | null };
}
export declare function createTemplateFill(editor: EditorSession, options?: TemplateFillOptions): TemplateFill;

/** The token for a declared variable id or a built-in name such as `speaker.name`. */
export declare function variableToken(id: string, format?: string): string;
/** One built-in variable of a document (core `listBuiltinVariables`). */
export interface BuiltinInfo {
  /** Dotted name, as written inside `{{...}}`. */
  name: string;
  kind: "text" | "image" | "list";
  label: string;
  /** `deck` for a value read once from the document; `slide` for `slide.number`, `slide.section` and `deck.slideCount`, which vary per slide. */
  scope: "deck" | "slide";
  /** The source value, when the document has one. Never set for a slide-scoped built-in. */
  value?: unknown;
  available: boolean;
  uses: { id: string; path: string; form: "token" | "reference" }[];
}
/** The presentation's built-in variables, read-only. */
export declare function listBuiltins(presentation: unknown): BuiltinInfo[];
export declare function suggestVariableId(presentation: unknown, label?: string): string;
/** Declare a variable as one undoable edit. */
export declare function declareVariable(editor: EditorSession, id: string, declaration: string | Record<string, unknown>, meta?: Record<string, unknown>): unknown;
/** Mark the document as a template, or as a normal deck with `false`, as one undoable edit. */
export declare function translationLanguages(presentation: unknown): string[];
export declare function translationFieldText(kind: TemplateVariableKind, entry: unknown): string;
export declare function listVariableTranslations(presentation: unknown, id: string): TemplateTranslation[];
export declare function setVariableTranslation(editor: EditorSession, id: string, tag: string, text: string, options?: { from?: string; meta?: Record<string, unknown> }): unknown;
export declare function removeVariableTranslation(editor: EditorSession, id: string, tag: string, meta?: Record<string, unknown>): unknown;
export declare function setTemplate(editor: EditorSession, enabled: boolean, meta?: Record<string, unknown>): unknown;
export interface InsertVariableTokenOptions {
  /** UTF-16 offsets into the string; a selection is replaced. Default: the end. */
  start?: number;
  end?: number;
  /** For a TextRun[] field: which run (default the last). */
  runIndex?: number;
  /** A one-off format: `{{id|format}}`. */
  format?: string;
  /** Declare the variable in the same edit when it is not declared yet. */
  declare?: string | Record<string, unknown>;
  meta?: Record<string, unknown>;
}
/** Insert a variable token into a text field as one undoable edit. */
export declare function insertVariableToken(editor: EditorSession, path: string, id: string, options?: InsertVariableTokenOptions): { token: string; presentation: unknown; patches: unknown[]; inversePatches: unknown[]; validation: unknown };
