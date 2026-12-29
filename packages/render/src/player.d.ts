import type { BrowserFontsHandle } from "./fonts-browser.js";
import type { ToSvgOptions } from "./svg.js";

/**
 * Why a deck could not be loaded, drawn or presented. `code` is stable: `invalid-document`, `fetch-failed`, `fonts-unavailable`,
 * `render-failed`, `no-slides`, `no-document`, `not-ready`, `no-dom`, `present-failed`, `load-failed`.
 */
export declare class DeckError extends Error {
  readonly code: string;
  readonly details?: {source: string; status?: number; contentType?: string};
  constructor(code: string, message: string, options?: { cause?: unknown; source?: string; status?: number; contentType?: string });
}

/**
 * The slide that is showing, in the sequence that plays (hidden slides are not counted). `notes` is plain text. LH-99: `page` (from 1)
 * and `pages` say which page of a slide the export continues is showing; the pages are steps after their slide, and `slide` and
 * `index` keep naming the source slide. Every step fires the event, a page step included.
 `step` counts the clicks taken on the showing
 * page and `steps` those it takes to show everything (`reveal`; both 0 on a slide without one).
 */
export interface PlayerSlideChange { slide: number; total: number; index: number; page: number; pages: number; step: number; steps: number; id?: string; title: string; notes: string; section?: string }

export type BlankMode = "none" | "black" | "white";

export interface PresentOptions {
  /** The self-hosted font root URL (see `copyPreviewFonts`), or a browser fonts handle the page already has (`loadFonts` from `/fonts-browser`). Without it layout uses estimated widths and system fonts. */
  fonts?: string | BrowserFontsHandle;
  /**
   * The address files beside the deck are read from: pictures, clips and captions the deck names by a relative path. Default: the deck's own
   * address when `source` is a URL or an `<opf-deck src>`, else the page's.
   */
  baseUrl?: string;
  /** Extra `toSvg` options (catalogs, imageResolver, date, ...). */
  renderOptions?: Partial<ToSvgOptions>;
  /** 1-based slide to start on, in the sequence that plays. Default 1. */
  startSlide?: number;
  /** LH-99: the 1-based page of `startSlide` to start on, for a slide the export continues. Default 1. */
  startPage?: number;
  /**
   * LH-99: show an overfull slide as the pages the export continues it on (`continueOverfull`, LH-90), as steps after the slide.
   * Default true; `false` draws every slide as written.
   */
  continuation?: boolean;
  /**
   * FR-08: which embedded pages are shown live, by address. A page for which it returns true is shown in a sandboxed frame over the
   * embed's picture or card (the static form stays under it until the frame loads); every other embed stays its static form, linked
   * to its address. Default: none is live. A page on the presenting page's own origin is never shown live, whatever this returns.
   */
  embeds?: (src: string) => boolean;
  /**
   * What shows the deck's 3D models live, loaded only for a deck that has one: `() => import("@openpresentation/opf-render/live-models")`.
   * A viewer turns a model by dragging, and the camera moves from one slide's view to the next one's. Absent: each model is a still picture.
   */
  models?: () => Promise<typeof import("./live-models.js")> | typeof import("./live-models.js");
  /** Play hidden slides too. Default false. */
  includeHidden?: boolean;
  /** Ask for full screen (needs a user gesture). Default true. */
  fullscreen?: boolean;
  /** Open the speaker view window too (needs a user gesture). */
  presenterView?: boolean;
  /** `"presenter"` makes this window the speaker view (for a second tab or window of your page). Default `"audience"`. */
  role?: "audience" | "presenter";
  /** BroadcastChannel name, or `false` for none. Default: derived from the deck, so windows of one deck (same origin) follow each other. */
  channel?: string | false;
  /** Where the player is mounted. Default `document.body`. */
  container?: HTMLElement;
  /** Where focus returns when the show ends. Default: the element focused when it started. */
  returnFocus?: HTMLElement | null;
  signal?: AbortSignal;
  /** An injectable clock (milliseconds since the epoch) for the speaker view's timer and clock. */
  now?: () => number;
  /** A deck store shared with an `<opf-deck>` (advanced). */
  store?: unknown;
}

/** A running slideshow. Events: `slidechange` (PlayerSlideChange), `blank` ({ mode }), `viewchange` ({ view }), `presenterview` ({ open }), `stepchange` ({ step, steps }: a part of the slide came or went), `diagnostic` ({ code, message, path }: a picture or clip that did not load), `close` ({ slide, index, page }). */
export declare class PlayerSession extends EventTarget {
  /** The 1-based number of the showing slide. */
  readonly slide: number;
  readonly total: number;
  /** LH-99: the 1-based page of the showing slide, and how many pages it draws on (2 or more for a slide the export continues). */
  readonly page: number;
  readonly pages: number;
  /** The clicks taken on the showing page, and how many it takes to show everything (`reveal`); both 0 on a slide without one. */
  readonly step: number;
  readonly steps: number;
  readonly blankMode: BlankMode;
  readonly closed: boolean;
  readonly presenterViewOpen: boolean;
  /** The next step: the next part of a slide with a `reveal`, else the next page of a continued slide, else the next slide. */
  next(): boolean;
  /** The labels of the showing slide's `views`, empty on a slide without them, and the one that is shown. */
  readonly views: readonly string[];
  readonly view: string | undefined;
  /** Show the view with this label. The slide then waits for the viewer: it no longer moves on by time. */
  setView(label: string): boolean;
  /** Pause the showing slide's clips and timer, or go on with them. */
  togglePlayback(): boolean;
  /** Show or leave the overview of all slides. The show waits while it is open. */
  toggleOverview(): void;
  /** The previous step: one part back on a slide with a `reveal`, else the previous page, else the last page of the slide before. */
  previous(): boolean;
  first(): boolean;
  /** The last page of the last slide, with everything shown. */
  last(): boolean;
  /** The source slide with this 1-based number, on its first page. */
  goto(number: number): boolean;
  blank(mode?: BlankMode): boolean;
  toggleFullscreen(): void;
  /** Open the speaker view window (from a user gesture). Returns the window, or null when the browser blocked it. */
  openPresenterView(): Window | null;
  closePresenterView(): void;
  /** End the show: leave full screen, close the speaker view, restore focus. Safe to call twice. */
  close(): void;
  addEventListener(type: "stepchange", listener: (event: CustomEvent<{ step: number; steps: number }>) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: "slidechange", listener: (event: CustomEvent<PlayerSlideChange>) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: "blank", listener: (event: CustomEvent<{ mode: BlankMode }>) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: "viewchange", listener: (event: CustomEvent<{ view: string | undefined }>) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: "diagnostic", listener: (event: CustomEvent<{ code: "asset-failed" | "clip-failed"; message: string; path?: string }>) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: "presenterview", listener: (event: CustomEvent<{ open: boolean }>) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: "close", listener: (event: CustomEvent<{ slide: number; index?: number; page?: number }>) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
}

/** The parts of the show whose class names a shell may add to. */
export type ShowPart = "slide" | "message" | "counterText" | "exit" | "live";
export interface ShowOptions extends Pick<PresentOptions, "renderOptions" | "continuation" | "includeHidden" | "embeds" | "models" | "baseUrl" | "channel"> {
  document: unknown;
  /** The document index of the slide to open on, and its 0-based page. */
  index?: number;
  page?: number;
  fonts?: BrowserFontsHandle;
  date?: string;
  names?: Partial<Record<ShowPart, string>>;
  text?: { exit?: string; exitTitle?: string; position?(number: number, total: number, page: number, pages: number): string };
  /** The exit button, or Escape. */
  onclose?(): void;
  /** The full screen button, or its key. */
  onfullscreen?(): void;
}
/**
 * The slideshow inside a dialog of your own: `shell` is the dialog, which you open, close, focus and give full screen. Hand it the key presses
 * with `key`, and a changed deck with `replace`. `<opf-deck>` and most pages want `present` instead.
 */
export declare function mountShow(shell: HTMLElement, options: ShowOptions): { readonly session: PlayerSession; key(event: KeyboardEvent): void; replace(document: unknown): void; dispose(): void };

/**
 * Start a slideshow over the page. `source` is an OPF document (object or JSON text), the URL of one, or an `<opf-deck>`
 * element. Keys: arrows, Page Up/Down, Space, Enter, N and P (next, previous), Home/End, a slide number then Enter, B and W
 * (black and white screen), S (speaker view), F (full screen), K (pause or play), V (next view), O (all slides), L (laser pointer), D (pen), E (erase the drawing), Escape to leave. Hidden slides are skipped. Call it from a
 * click or key handler: full screen and the speaker view need a user gesture.
 */
export declare function present(source: unknown, options?: PresentOptions): Promise<PlayerSession>;
