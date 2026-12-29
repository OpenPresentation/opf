import type { PaginationOptions, PaginationResult } from "@openpresentation/opf/pagination";
import type { Composition, ComposeSlideOptions, SlideComposition } from "@openpresentation/opf/composition";
import type { Catalog, Fonts, PresentationStats, SlideContextDiagnostic, StatsOptions, ValidationReport } from "@openpresentation/opf";
import type { AssignIdsOptions } from "@openpresentation/opf/ids";
export * from "./catalogs.js";
/**
 * What the editor adds to the options of `composeSlide` and `paginateSlide`: `fonts` is the renderer's fonts handle (`loadFonts()`), whose
 * `textMeasurement` measures the text; `catalogs` are host catalogs for this call (merged after the session's registered ones);
 * `onDiagnostic` hears every diagnostic of core's `resolveSlideContext` (`unresolved-reference`). Any other
 * option overrides the resolved one.
 */
export interface EditorDiagnosticOptions {
  fonts?: Fonts;
  catalogs?: readonly Catalog[];
  onDiagnostic?: (diagnostic: SlideContextDiagnostic) => void;
}
export declare const packageName = "@openpresentation/opf-editor";

export declare const releaseLane: Readonly<{
  githubRepository: "OpenPresentation/opf";
  directory: "packages/editor";
  npmPackage: "@openpresentation/opf-editor";
  compatibilityPackage: "@openpresentation/opf";
  rendererPackage: "@openpresentation/opf-render";
}>;

export declare const runtimePolicy: Readonly<{
  hostedServiceInCriticalPath: false;
  telemetry: false;
  commercialSdkInCriticalPath: false;
  requiredNetworkCalls: false;
  deterministicLocalExecution: true;
}>;

/**
 * RFC 6902 operations, executed by core's `@openpresentation/opf/patch`. Paths are JSON Pointers or dotted OPF paths. In an array, a
 * token `@id` names the element whose `id` is `id` (`/slides/@intro/title`, or `slides.@intro.title` as an OPF path).
 */
export type JsonPatchOperation =
  | { op: "add"; path: string; value: unknown }
  | { op: "replace"; path: string; value: unknown }
  | { op: "remove"; path: string }
  | { op: "move"; from: string; path: string }
  | { op: "copy"; from: string; path: string }
  | { op: "test"; path: string; value: unknown };

export interface EditorSnapshot {
  presentation: unknown;
  validation: ValidationReport;
  canUndo: boolean;
  canRedo: boolean;
  undoDepth: number;
  redoDepth: number;
}

export interface EditorChange {
  presentation: unknown;
  patches: JsonPatchOperation[];
  inversePatches?: JsonPatchOperation[];
  redoPatches?: JsonPatchOperation[];
  /**
   * With the session option `idPaths`: `patches`, `inversePatches` and `redoPatches` addressed by id (`/slides/@intro/title`), each
   * written against the document it applies to (core's `toIdPatch`). Elements without an `id` keep their indexes; an insertion keeps
   * its index (or `-`) as the last token.
   */
  idPatches?: JsonPatchOperation[];
  idInversePatches?: JsonPatchOperation[];
  idRedoPatches?: JsonPatchOperation[];
  validation: ValidationReport;
}

export interface EditorEvent {
  /** `catalogs`: the registered catalogs changed (`setCatalogs`); `permissions`: the rule for what may be edited did (`setEditRule`). The document did not. */
  type: "patch" | "undo" | "redo" | "restore" | "catalogs" | "permissions";
  patches: JsonPatchOperation[];
  inversePatches?: JsonPatchOperation[];
  redoPatches?: JsonPatchOperation[];
  /** With the session option `idPaths`: the id-addressed form of `patches`, `inversePatches` and `redoPatches` (see `EditorChange`). `[]` for `restore`, `catalogs` and `permissions`. */
  idPatches?: JsonPatchOperation[];
  idInversePatches?: JsonPatchOperation[];
  idRedoPatches?: JsonPatchOperation[];
  validation: ValidationReport;
  meta?: Record<string, unknown>;
  snapshot: EditorSnapshot;
}

export interface EditorHistoryEntry { patches: JsonPatchOperation[]; inversePatches: JsonPatchOperation[]; meta?: Record<string, unknown> }
export interface EditorHistory { undo: EditorHistoryEntry[]; redo: EditorHistoryEntry[] }

/** A validation computed ahead of an `applyPatch`: the report for `document` under `catalogs` (core's `validate` for the editor's categories, `checkFormat`). */
export interface PrecomputedValidation {
  document: unknown;
  validation: ValidationReport;
  catalogs: readonly Catalog[];
}
export interface ApplyPatchOptions {
  validated?: PrecomputedValidation;
  /**
   * Apply the edit only while the open document is the one this hash (`session.documentHash()` or core's `documentHash`) was taken
   * from. A document that changed since throws an `OPFEditorError` with code `patch-hash-mismatch` and `details.expected` and
   * `details.actual`; nothing is applied. A value that is not a hash throws `invalid-expect-hash`.
   */
  expectHash?: string;
}

/**
 * The host's rule for which parts of the deck may be edited. `path` is the JSON Pointer of one part (`/slides/2/title`), `context` what is
 * there: the document, and the slide and block the path is in. Return `true` to allow, `false` to refuse, or a sentence that says why not,
 * which the person sees. Adding, removing and reordering slides or blocks asks about the list (`/slides`); removing a part asks about
 * everything in it. The rule guides people in the editor; a server that stores the deck must check what it receives itself.
 */
export type CanEdit = (path: string, context: { document: unknown; slide?: Record<string, unknown>; slideIndex?: number; block?: Record<string, unknown> }) => boolean | string;
/** `lock` and `lockedBy` (the pointer of the deck `""`, slide or block that has it) are set when a lock of the deck refuses the edit. */
export interface EditPermission { allowed: boolean; reason?: string; lock?: true | "design"; lockedBy?: string }

export interface EditorSession {
  paginateSlide(slideIndex: number, options?: PaginationOptions & EditorDiagnosticOptions, meta?: Record<string, unknown>): { change: EditorChange | null; pagination: PaginationResult };
  /** Composes the slide with `{{slide.number}}`, `{{slide.section}}` and `{{deck.slideCount}}` substituted for `options.slideNumber` and `options.slideCount` (default: its place in the open deck and the deck's slide count); the document keeps the tokens. */
  composeSlide(slideIndex: number, options?: ComposeSlideOptions & EditorDiagnosticOptions): SlideComposition;
  setComposition(slideIndex: number, composition: Composition, meta?: Record<string, unknown>): EditorChange;
  readonly presentation: unknown;
  /** The `format` report of the document plus the catalog reference rules, checked against the registered catalogs. */
  readonly validation: ValidationReport;
  /** The host's registered catalogs, frozen; the first is the host default. */
  readonly catalogs: readonly Catalog[];
  /** Replace the registered catalogs: re-validates the document and emits one `catalogs` event. */
  setCatalogs(catalogs: readonly Catalog[] | undefined, meta?: Record<string, unknown>): readonly Catalog[];
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  snapshot(): EditorSnapshot;
  subscribe(listener: (event: EditorEvent) => void): () => void;
  get(path: string | string[], fallback?: unknown): unknown;
  set(path: string | string[], value: unknown, meta?: Record<string, unknown>): EditorChange;
  setGroupComposition(path: string, composition: Composition, meta?: Record<string, unknown>): EditorChange;
  setCatalog(path: string | string[], catalogKind: string, id: string, meta?: Record<string, unknown>): EditorChange;
  /**
   * Apply JSON Patch operations as one undoable change. `options.validated` hands in a validation the caller already computed off the main
   * thread (the source pane's worker): it is used only when `document` equals the patched document exactly and `catalogs` is the session's
   * current `catalogs` list (the same object); otherwise the session validates the document itself. It is never stored in `meta` or the history.
   * With `meta.origin: "remote"` it is an edit from elsewhere (another person's, from a server): no undo step, no question to `canEdit`, and what the
   * person is typing goes on. Listeners get it as a `patch` event with that meta, so a host does not send it back.
   */
  applyPatch(operations: JsonPatchOperation[], meta?: Record<string, unknown>, options?: ApplyPatchOptions): EditorChange;
  /**
   * Make several edits as one: one undo step and one event. `run` receives the session and edits it as usual; each edit sees the ones
   * before it. The document is checked once, at the end, so edits that are only valid together can be made. An error, thrown by `run` or by
   * that check, takes all of them back. Returns the change, or `null` when nothing changed. `run` must finish before it returns (no
   * `await`), and cannot undo, redo, restore or change the catalogs or the edit rule. A `transact` inside another joins it and returns `null`.
   */
  transact(run: (session: EditorSession) => void, meta?: Record<string, unknown>): EditorChange | null;
  /** Whether the edit rule allows changing the part at `path`; `reason` says why not. An edit it refuses throws an `OPFEditorError` with code `edit-not-allowed`, the refused `path` and the reason as its message. */
  canEdit(path: string, options?: { change?: "change" | "add" | "remove" | "move" | "copy" }): EditPermission;
  /** The lock that holds at `path` (`""` is the deck), or undefined for an open part. */
  lockAt(path: string): { lock: true | "design"; lockedBy: string } | undefined;
  /**
   * Lock or unlock the deck (`""`), a slide or a block as one undoable step: `true`, `"design"` (only words and numbers change), `false` (open
   * inside a locked part) or `undefined` (no setting of its own). Returns the change, or null when it was so already. Other edits of a locked
   * part throw `edit-not-allowed`; `meta.unrestricted` makes one anyway, and an edit from elsewhere (`meta.origin: "remote"`) is taken as it is.
   */
  setLock(path: string, lock: boolean | "design" | undefined, meta?: Record<string, unknown>): EditorChange | null;
  /** Replace the edit rule (`null`: everything may be edited) and emit one `permissions` event. A host's own edit passes `meta.unrestricted: true` to skip the rule. */
  setEditRule(canEdit: CanEdit | null | undefined, meta?: Record<string, unknown>): void;
  /** The content hash of the open document (core's `documentHash`: `sha256:` and 64 hex digits, independent of key order). Use it as `applyPatch`'s `expectHash`. */
  documentHash(): string;
  /**
   * Give every slide and block (core's `assignIds`), comment and reply without an `id` one as one undoable edit. Returns the change, or
   * `null` when all have an id. `meta.source` defaults to `"assign-ids"`. A `generate` that returns an unusable id throws an
   * `OPFEditorError` with code `invalid-id` or `duplicate-id`.
   */
  assignIds(options?: AssignIdsOptions, meta?: Record<string, unknown>): EditorChange | null;
  /**
   * Open a different document in the session: the whole document is replaced as one undoable change, and the replacement is never
   * read as an edit of the catalog records the two documents share, so nothing under `catalogs.default` or a named group is forked
   * into `catalogs.custom`. `input` is a parsed document, JSON text or bytes. It is validated like any edit (`meta.rejectInvalid` or
   * the session option refuses an invalid document and changes nothing). It always records its one change, also for an equal document.
   * `meta.source` defaults to `"replace-document"`; the `patch` event carries `meta.replaceDocument: true`.
   */
  replaceDocument(input: unknown, meta?: Record<string, unknown>): EditorChange;
  /** The undo and redo stacks as plain data (oldest entry first), for hosts that persist work. */
  exportHistory(): EditorHistory;
  /** Replace the document and, optionally, the history in one step (one `restore` event). A history that does not replay against the document throws `invalid-history` before anything changes. */
  restoreState(state: { presentation: unknown; undo?: EditorHistoryEntry[]; redo?: EditorHistoryEntry[] }, meta?: Record<string, unknown>): EditorChange;
  /**
   * Take back the last step made in this session. An edit applied with `meta.origin: "remote"` is no step: it stays, and the steps made before it are
   * fitted to the document as it is now. A step of which nothing is left, since someone else changed the same place, is passed over; null when none is left.
   */
  undo(meta?: Record<string, unknown>): EditorChange | null;
  redo(meta?: Record<string, unknown>): EditorChange | null;
}

export interface CreateEditorSessionOptions {
  /** Keep an unnamed starter’s deck name in sync with inline or patch edits to its opening title until an explicit rename or replacement. */
  nameFromOpeningTitle?: boolean;
  /** The rule for which parts may be edited (default: all of them). See `CanEdit`; `setEditRule` changes it later. */
  canEdit?: CanEdit | null;
  /** Refuse every edit whose result has an error finding (the default per edit is `meta.rejectInvalid`). */
  rejectInvalid?: boolean;
  /** The host's catalogs (for example `[gallery]` from `@openpresentation/gallery`): resolution, validation, pickers, embedding. */
  catalogs?: readonly Catalog[];
  /**
   * Also report every change and event by id: `idPatches`, `idInversePatches` and `idRedoPatches` next to `patches`,
   * `inversePatches` and `redoPatches`, so a host can sync, comment or merge by `/slides/@intro/blocks/@kpi/text`
   * instead of by indexes that move. Default false (the events are unchanged); it costs one extra walk of each patch.
   */
  idPaths?: boolean;
  /**
   * End the ids of new slides, blocks, groups and shapes in random letters (`slide-k3f09x2a`), for decks several people edit at once: counted ids
   * (`slide-5`, the default) would clash when two people add something at the same moment. It holds for every session on the page once one asks for it.
   * `assignIds` still counts: everyone who gives the same deck its missing ids gives it the same ones.
   */
  randomIds?: boolean;
}

export interface CatalogOption {
  /** The reference to write: `id` or `name:id`. */
  id: string;
  reference: string;
  label: string;
  description?: string;
  record: Record<string, unknown>;
  /** The catalog group the record resolves in (`custom`, `default` or a named group). */
  group: string;
  source?: string;
  origin: "document" | "host";
}

export interface CatalogOptionsInput {
  presentation?: { catalogs?: Record<string, unknown> } | Record<string, unknown>;
  /** Host catalogs, merged after `editor`'s registered ones. */
  catalogs?: readonly Catalog[];
  editor?: EditorSession;
  [key: string]: unknown;
}

export interface SvgTraceBinding {
  elements: unknown[];
  getPath(element: unknown): string;
  getValue(elementOrPath: unknown, fallback?: unknown): unknown;
  select(element: unknown, sourceEvent?: unknown): SvgTraceSelection;
  commit(elementOrPath: unknown, value: unknown, meta?: Record<string, unknown>): EditorChange;
  destroy(): void;
}

export interface SvgTraceSelection {
  path: string;
  pointer: string;
  value: unknown;
  element: unknown;
  editor: EditorSession;
  sourceEvent?: unknown;
}

export interface SvgTraceBindingOptions {
  selector?: string;
  interactive?: boolean;
  onSelect?: (selection: SvgTraceSelection) => void;
}

export interface TextInputOptions {
  path: string;
  label?: string;
  multiline?: boolean;
  type?: string;
  document?: { createElement(tagName: string): any };
}

export interface CatalogSelectOptions extends CatalogOptionsInput {
  path: string;
  catalogKind: string;
  label?: string;
  onError?: (error: Error) => void;
  document?: { createElement(tagName: string): any };
}

export declare class OPFEditorError extends Error {
  readonly code: string;
  readonly details: Record<string, unknown>;
  readonly path?: unknown;
  readonly issues?: unknown[];
  constructor(code: string, message: string, details?: Record<string, unknown>);
}

export declare function splitOpfPath(path: string | string[]): string[];

export declare function opfPathToJsonPointer(path: string | string[]): string;

export declare function jsonPointerToOpfPath(pointer: string): string;

export declare function getValueAtPath(presentation: unknown, path: string | string[], fallback?: unknown): unknown;

export declare function hasValueAtPath(presentation: unknown, path: string | string[]): boolean;

export declare function createValuePatch(presentation: unknown, path: string | string[], value: unknown): JsonPatchOperation[];

export declare function applyJsonPatch(presentation: unknown, operations: JsonPatchOperation[]): unknown;

export declare function invertJsonPatch(presentation: unknown, operations: JsonPatchOperation[]): JsonPatchOperation[];

/** Core's `stats` of the session's document: neutral facts (counts, words, notes coverage, images and alt text, speaking time), never severities. Reads the JSON only. */
export declare function deckStats(editor: EditorSession, options?: StatsOptions): PresentationStats;

export declare function createEditorSession(input: unknown, options?: CreateEditorSessionOptions): EditorSession;

export declare function createSvgTraceBinding(
  root: { querySelectorAll(selector: string): Iterable<unknown>; matches?: (selector: string) => boolean },
  editor: EditorSession,
  options?: SvgTraceBindingOptions
): SvgTraceBinding;

export declare function getCatalogRecords(catalogKind: string, options?: CatalogOptionsInput): Record<string, unknown>[];

export declare function getCatalogOptions(catalogKind: string, options?: CatalogOptionsInput): CatalogOption[];

export declare function assertCatalogId(catalogKind: string, id: string, options?: CatalogOptionsInput): string;

export declare function setCatalogId(
  editor: EditorSession,
  path: string | string[],
  catalogKind: string,
  id: string,
  meta?: CatalogOptionsInput
): EditorChange;

export declare function createTextInput(editor: EditorSession, options: TextInputOptions): any;

export declare function createCatalogSelect(editor: EditorSession, options: CatalogSelectOptions): any;
