import type { PictureSearch } from "./picture-search.js";
import type { EditorSession } from "./index.js";
import type { ToSvgOptions } from "@openpresentation/opf-render";
import type { BrowserFontsHandle } from "@openpresentation/opf-render/fonts-browser";
import type { SlideComposition } from "@openpresentation/opf/composition";
import type { Catalog } from "@openpresentation/opf";
/**
 * The fonts the canvas, the export and `whenFontsReady` take: the renderer's handle from `loadFonts()` (`@openpresentation/opf-render/fonts-browser`).
 * Only `textMeasurement` is required to measure; `pending` and `ensure` make the canvas load script and vendored faces before it draws.
 * `subsets` and `outlines` are there when the handle was created with `loadFonts({ subsetWasm, shapeWasm })` (opf-editor#141): `convert` then
 * writes SVG downloads with each face cut to the slide's glyphs and can draw `renderOptions.text: "paths"` with HarfBuzz-shaped outlines.
 */
export type EditorFonts = Pick<BrowserFontsHandle, "textMeasurement"> & Partial<Pick<BrowserFontsHandle, "embeddedFonts" | "pending" | "ensure" | "registry" | "subsets" | "outlines">>;
export interface FontsReadyHandlers {
  /** Return false once the document was superseded; the late result is then dropped. */
  isCurrent?: () => boolean;
  loading?: (pending: string[]) => void;
  ready?: () => void;
  failed?: (error: Error) => void;
  /** The options the host renders with (`catalogs`, ...), passed to the fonts handle. */
  renderOptions?: ToSvgOptions;
}
export declare const FONTS_PENDING: "fonts-pending";
export declare const FONTS_UNAVAILABLE: "fonts-unavailable";
/**
 * Ensure fonts for a presentation, then run `ready` (synchronously when nothing is pending). The one
 * "ensure fonts, then render" helper: load failures and exceptions from `ready` go to `failed`. `fonts` is the renderer's fonts handle.
 */
export declare function whenFontsReady(
  fonts: Pick<EditorFonts, "pending" | "ensure"> | undefined,
  presentation: unknown,
  handlers?: FontsReadyHandlers,
): Promise<void>;
export interface CanvasEditorOptions {
  editor?: EditorSession;
  /**
   * Asked after an edit made elsewhere (`origin: "remote"`): true leaves the drawing to the host, which calls `render` once for many such edits.
   * `createOpfEditor` sets it. Default: the canvas draws after each.
   */
  deferRemote?: () => boolean;
  /** FR-03: show the slide read only: no editing targets or handles, and its links work through `onLink`. Default false. */
  readOnly?: boolean;
  /**
   * FR-03: a link of the slide was followed (Enter on a focused link, a click in a read-only canvas or Ctrl or Cmd with a click in an editable one): `{ slide }` for a
   * `slide:<id>` link, `{ href }` for any other. The canvas never navigates its frame itself.
   */
  onLink?: (link: { slide: string; href?: undefined } | { href: string; slide?: undefined }, event: MouseEvent) => void;
  presentation?: unknown;
  /**
   * The host's catalogs (core `Catalog[]`, for example `[gallery]` from `@openpresentation/gallery`) for the session the
   * canvas creates from `presentation`. With `editor`, register them on that session instead (`createEditorSession(doc, { catalogs })`);
   * `renderOptions.catalogs` adds catalogs for drawing only, merged after the session's.
   */
  catalogs?: readonly Catalog[];
  slideIndex?: number;
  /** Show keyboard-accessible dividers for resizing composition tracks. */
  layoutEditing?: boolean;
  /** Render options. The canvas draws the document as authored (`variables: false`: a template's `{{tokens}}` stay visible, so inline edits never overwrite them); pass `variables` to draw resolved values instead. */
  renderOptions?: ToSvgOptions;
  /**
   * The renderer's fonts handle (`loadFonts()` from `@openpresentation/opf-render/fonts-browser`). Its `textMeasurement` lays the slide out and
   * its faces draw it. With its `pending` and `ensure` the canvas never renders a document whose faces are still loading: it shows
   * "Loading fonts…", loads them and then renders, on every path (editor changes, undo/redo, imports, dimension switches, slide
   * changes, drafts). Without a handle every document renders at once, laid out with core's portable text estimate.
   */
  fonts?: EditorFonts;
  /**
   * The picture search of Add content, Image: the host's own, or `galleryPictureSearch()` of `@openpresentation/opf-editor/picture-search` for
   * the free pictures of opf.gallery. It is asked when a person searches, never before. Without it the panel takes an address or an upload.
   */
  pictureSearch?: PictureSearch;
  /**
   * How a pointer enters text editing. "click" (default): a single press on editable text starts editing with the caret at the
   * pressed character, and a press-drag selects a range. "dblclick": a click selects, a double-click enters with the caret at the
   * pointer. Keyboard entry (Enter, Space, F2) and `beginEdit(path)` always select all text. Non-text targets always open
   * their properties on double-click.
   */
  textEntry?: "click" | "dblclick";
  /** Commit an inline slide title with Enter. Shift+Enter keeps a line break. Screen readers hear a short hint saying so; nothing shows on the slide. */
  titleEnterCommits?: boolean;
  /** Words of the canvas. `titleEnterHint` is what screen readers hear for `titleEnterCommits` (default "Enter to finish · Shift+Enter for a new line"). */
  labels?: { titleEnterHint?: string };
  /**
   * CE-20: "interactive" (default) makes each piece of content a focusable button on the slide. "passive" is for a host that draws its own
   * selection over the slide (the Studio): the slide SVG is `aria-hidden` and its targets leave the tab order; editing works through `beginEdit`.
   */
  targets?: "interactive" | "passive";
  /** CE-20: what Escape does in an inline text field: "cancel" (default) drops the draft, "commit" keeps it and leaves. */
  escape?: "cancel" | "commit";
  /** SH-06: the yellow adjust handles on a selected preset shape (default true); each drag is one undoable change. */
  shapeTools?: boolean;
  /** Picture tools (default true): a selected picture shows a "Crop picture" button that opens the crop and focal point layer. */
  imageTools?: boolean;
  /** Where the crop tool stands when the slide is too small for it: it fills this element, as a part of the page. Default: a full-screen modal layer. */
  cropArea?: HTMLElement;
  /** Optional empty host for property forms; defaults to a floating canvas panel. */
  propertiesContainer?: HTMLElement;
  onSelect?: (selection: {
    path: string;
    value: unknown;
    element: Element | undefined;
    editor: EditorSession;
  }) => void;
  onDraft?: (draft: {
    presentation: unknown;
    path: string;
    value: unknown;
  }) => void;
  onCommit?: (event: { path: string; editor: EditorSession }) => void;
  onCancel?: (event: { path?: string }) => void;
  onError?: (error: Error) => void;
  /** Font loading progress of the canvas: `loading`, `error` (a face could not be loaded; the canvas offers a retry) and `ready`. */
  onFonts?: (event: { state: "loading"; pending: string[] } | { state: "error"; error: Error } | { state: "ready" }) => void;
  onRender?: (event: {
    presentation: unknown;
    slideIndex: number;
    svg: SVGSVGElement;
    geometry: SlideComposition;
    draft: boolean;
  }) => void;
  /**
   * LH-99: name the pages the export continues an overfull slide on (LH-90) and preview each one read only, over the canvas. The slide is
   * edited as written. Default true.
   */
  continuation?: boolean;
  /**
   * LH-145: read the pixels of the slide's picture background in the page (decoded once on a canvas, cached) so the automatic scrim under text on a
   * photo is sized for the photo, and redraw when a measurement arrives. Default true. A `renderOptions.pictureLuminance` of the host wins;
   * `false` sizes every scrim for any picture, as before.
   */
  measurePictures?: boolean;
  /** LH-99: the indicator's text. */
  pageLabels?: { pages?: (count: number) => string; page?: (page: number, count: number) => string; preview?: (page: number, count: number) => string; back?: string };
  /** LH-99: the page count of the showing slide changed, or a page preview opened (`page` from 0) or closed (`page: null`). */
  onPages?: (event: { slideIndex: number; count: number; page: number | null }) => void;
}
export interface CanvasEditor {
  editor: EditorSession;
  ready: Promise<void>;
  readonly slideIndex: number;
  readonly editingPath: string | null;
  readonly layoutEditing: boolean;
  /** True while the crop layer is open. */
  readonly cropping: boolean;
  /** True while the canvas is picking the two ends of a connector. */
  readonly connecting: boolean;
  /**
   * SH-06: draw a connector between two blocks or overlay shapes: click the start, then the end (Esc cancels). `route` is straight (default), elbow or curved; `stroke` the line
   * (`{ end: { type: "triangle" } }`); `onStatus(message)` hears the prompts. `done` resolves with the change (or null when canceled).
   */
  connect(options?: { route?: "straight" | "elbow" | "curved"; stroke?: Record<string, unknown>; onStatus?: (message: string, info: { error: boolean }) => void }): { cancel(): void; done: Promise<unknown> };
  /**
   * Open the crop layer for the picture at `path` (an image block or a slide's `image`); `tool: "focus"`
   * starts with the focal point. Apply writes one undoable change (see `@openpresentation/opf-editor/image-crop`). Resolves to whether it opened.
   */
  cropImage(path: string, options?: { tool?: "crop" | "focus" }): Promise<boolean>;
  setLayoutEditing(enabled: boolean): boolean;
  /** Open reorder and move-to-group controls for a complete block path. */
  openBlockMenu(path: string): void;
  /** Add starter content to a slide/group/region, converting implicit content when needed. */
  openInsertMenu(containerPath?: string,index?: number): void;
  select(path: string): void;
  /**
   * Start editing with all text selected (keyboard entry). Pointer entry places the caret at the pointer instead. While the slide's fonts
   * load nothing is drawn yet: the edit opens once the slide is drawn (`editingPath` is null until then).
   */
  beginEdit(path: string, entry?: { point?: { clientX: number; clientY: number } }): void;
  /** How a pointer enters text editing now; `setTextEntry` changes it without remounting. */
  readonly textEntry: "click" | "dblclick";
  setTextEntry(mode: "click" | "dblclick"): void;
  /** FR-03: true while the canvas only shows the slide. */
  readonly readOnly: boolean;
  /** FR-03: show the slide read only (links work, nothing edits) or editable again; false when an edit in progress could not be committed. */
  setReadOnly(value: boolean): boolean;
  /** FR-03: move the focus to the slide itself. */
  focusSlide(): void;
  readonly targets: "interactive" | "passive";
  setTargets(mode: "interactive" | "passive"): void;
  /** Open structured controls, including rich run fields. */
  editProperties(path: string): boolean;
  commit(): boolean;
  cancel(): void;
  render(presentation?: unknown): void;
  setSlide(index: number): boolean;
  /**
   * Select the content at `path`, or the closest enclosing content the canvas can select (a list item selects its list),
   * after showing the slide the path is on. Returns the selected path, or null when nothing is selectable there (speaker
   * notes, deck fields) or the slide is not drawn yet (fonts loading). Moves keyboard focus only with `focus: true`.
   */
  reveal(path: string, options?: { focus?: boolean }): string | null;
  setRenderOptions(options: ToSvgOptions): boolean;
  /** LH-99: the pages the export draws the showing slide on (`count` 1 when it does not continue) and the page previewed (null while editing). */
  readonly pages: { count: number; page: number | null };
  /** LH-99: preview export page `page` (from 0) of the showing slide read only, or go back to editing with `null`. */
  previewPage(page: number | null): boolean;
  destroy(): void;
}
export declare function allocatedSelectionBox(
  node: {
    dataset?: DOMStringMap | Record<string, string>;
    hasAttribute?(name: string): boolean;
    getAttribute?(name: string): string | null;
    getBBox?(): { x: number; y: number; width: number; height: number };
  },
  item?: { box?: { x: number; y: number; width: number; height: number } },
): { x: number; y: number; width: number; height: number };
export declare function createCanvasEditor(
  container: HTMLElement,
  options: CanvasEditorOptions,
): CanvasEditor;
export declare function getEditableFields(
  value: unknown,
  path: string,
): {
  fields: { path: string; label: string; type: string; value: unknown }[];
  arrays: { path: string; label: string; length: number }[];
};
