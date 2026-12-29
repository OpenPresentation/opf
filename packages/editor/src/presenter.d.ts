import type { OpfIcons } from "./icons.js";
import type { EditorSession } from "./index.js";
import type { ToSvgOptions } from "@openpresentation/opf-render";
import type { EditorFonts } from "./canvas.js";

export interface PresenterLabels {
  /** The accessible name of the presenter dialog. Default: "Presentation". */
  dialog?: string;
  /** The accessible name and title of the exit button. Default: "Exit presentation". */
  exit?: string;
  /** Default: "Exit (Esc)". */
  exitTitle?: string;
  /** What the live region announces. Default: "Slide 3 of 12" (both numbers count the slides that are shown, not the hidden ones). */
  position?: (position: number, count: number) => string;
  /** Shown while the faces the deck needs load. Default: "Loading fonts…". */
  loading?: string;
  /** Shown when every slide is hidden. */
  empty?: string;
}

export interface PresenterOptions {
  /** The editor session. The presenter reads its current document and catalogs. */
  editor?: EditorSession;
  /** Without an editor: an OPF presentation, or a function returning the current one. Keep the object stable while presenting: slides are drawn once per object. */
  presentation?: { slides?: unknown[] } | (() => { slides?: unknown[] });
  /**
   * The renderer's fonts handle (`loadFonts()`), the one the canvas, the thumbnails and the exports use. With its `pending` and `ensure` the
   * presenter loads the faces a deck needs before it draws ("Loading fonts…" meanwhile).
   */
  fonts?: EditorFonts;
  /** Extra `toSvg` options, such as `catalogs` (merged after the session's). Slides draw with `text: "system"`, `trace: false` and their `{{variables}}` resolved. */
  renderOptions?: ToSvgOptions;
  /** The slide `start()` opens on (0-based deck index; default 0). A hidden slide opens the next one that is not hidden. */
  slideIndex?: number;
  /** The presentation closed, by any route (Esc, the exit button, leaving full screen, `stop()`, `destroy()`). `index` is the deck index of the slide it showed, so the host can return to it. */
  onExit?(index: number): void;
  /** The shown slide changed (deck index): by key, click, swipe or `next`, `previous` and `goTo`. Also once at start when a hidden slide was requested. */
  onSlideChange?(index: number): void;
  /** LH-99: the shown page changed (deck index, 0-based page), a page step of a continued slide included. */
  onPageChange?(index: number, page: number): void;
  /**
   * LH-99: show a slide the export continues on further pages (LH-90) as those pages, steps after the slide. Default true; `false` draws
   * every slide as written. Indexes stay source slides.
   */
  continuation?: boolean;
  /** `"touch"` makes the exit button 40px. Default `"comfortable"` (32px). */
  density?: "comfortable" | "touch";
  /** opf#1865: what the relative addresses of pictures and clips are resolved against (default: the page's address). */
  baseUrl?: string;
  /** Show hidden slides too (default false: they are skipped, as the exports skip them). */
  includeHidden?: boolean;
  /**
   * FR-08: which embedded pages are shown live, by address. A page for which it returns true is shown in a sandboxed frame over the embed's
   * picture or card (the static form stays under it until the frame loads); every other embed stays its static form, linked to its address.
   * Default: none is live. A page on the presenting page's own origin is never shown live, whatever this returns.
   */
  embeds?: (src: string) => boolean;
  /** Shows 3D models live: `() => import("@openpresentation/opf-render/live-models")`. Default: their still pictures (`renderOptions.models`). */
  models?: () => Promise<typeof import("@openpresentation/opf-render/live-models")>;
  labels?: PresenterLabels;
}

export interface Presenter {
  /** The root element, mounted in the container: `role="dialog"`, `aria-modal`, hidden until `start`. `data-mode` is `fullscreen` or `overlay`. */
  readonly element: HTMLElement;
  /**
   * Open the presentation on `slideIndex` (default: the `slideIndex` option) and ask the browser for full screen. Call it from a user gesture
   * (a click, a key press): browsers refuse full screen otherwise, and the presentation then fills the window as a fixed overlay. Resolves
   * with the mode once the browser answered. Calling it while open goes to that slide.
   */
  start(slideIndex?: number): Promise<"fullscreen" | "overlay">;
  /** Close the presentation, leave full screen, return focus to the element that was focused at `start`, and call `onExit(index)`. */
  stop(): void;
  /** Show the next step: the next page of a continued slide, else the next slide that is not hidden. Returns false at the end. */
  next(): boolean;
  /** Show the previous step: the previous page, else the last page of the previous slide that is not hidden. Returns false at the start. */
  previous(): boolean;
  /** Show a slide by its deck index (a hidden slide shows the next one that is not hidden). Returns false when the shown slide did not change. */
  goTo(index: number): boolean;
  /** The deck index of the shown slide; -1 when stopped or when every slide is hidden. */
  getSlide(): number;
  /** LH-99: the 0-based page shown of a slide the export continues; 0 for every other slide and when stopped. */
  getPage(): number;
  isRunning(): boolean;
  /** `stop()`, then remove the element. */
  destroy(): void;
}

/**
 * The presenter: full screen (or a fixed overlay), with the slideshow of the web viewer (`@openpresentation/opf-render/player`): clips, views,
 * slide timing and transitions, an overview of all slides, a laser pointer, a pen and the speaker view. Right, Space, PageDown and Enter go
 * forward; Left, PageUp and Backspace go back; Home and End jump; Esc exits; K pauses, V switches the view, O shows all slides, L is the
 * pointer, D the pen, E erases, S opens the speaker view and F toggles full screen. A click goes forward, a click on the left third goes back,
 * and a swipe on touch moves. The controls show at the start and on pointer move, and `data-chrome` says whether they do.
 * CSS: `src/styles/presenter.css`, classes `opf-presenter-*`.
 */
export declare function createPresenter(container: HTMLElement, options: PresenterOptions): Presenter;

export interface PresentButtonOptions {
  /** The button was activated (not called while disabled). */
  onPresent?(event: MouseEvent): void;
  /** `true` disables with a default reason, a string with your own (it is the title). The button stays focusable (`aria-disabled`) and does nothing. */
  disabled?: boolean | string;
  /** `"touch"` makes the button 40px. Default `"comfortable"` (32px). */
  density?: "comfortable" | "touch";
  /** The accessible name (default "Present"). */
  label?: string;
  /** `"quiet"` (default): a transparent icon button like the toolbar's undo and redo. `"primary"`: the filled accent look of the Export trigger. */
  variant?: "quiet" | "primary";
  /** Replace the icon: `present` (the slide on a stand). See `OpfIcon`. */
  icons?: OpfIcons<"present">;
}

export interface PresentButton {
  readonly element: HTMLButtonElement;
  setDisabled(reason?: boolean | string): void;
  setDensity(density: "comfortable" | "touch"): void;
  setVariant(variant: "quiet" | "primary"): void;
  destroy(): void;
}

/** The icon-only Present button: a Lucide Presentation icon, `aria-label="Present"`, title "Present (F5)". Quiet by default (a transparent icon button like undo and redo); `variant: "primary"` styles it like the Export trigger. */
export declare function createPresentButton(container: HTMLElement, options?: PresentButtonOptions): PresentButton;

/**
 * Bind F5 to `onPresent(event)` on `target` (default: the document); the browser's reload is suppressed when it fires. F5 is ignored while
 * typing in inputs, selects and editors, in menus and dialogs, and with a modifier key held. Returns a function that removes the listener.
 */
export declare function bindPresentShortcut(target: Document | HTMLElement | Window | undefined | null, onPresent: (event: KeyboardEvent) => void): () => void;
