import type { BrowserFontsHandle } from "./fonts-browser.js";
import type { RenderFonts } from "./fonts.js";
import type { SlideSelection, ToSvgOptions } from "./svg.js";
import type { PlayerSession, PresentOptions, PlayerSlideChange } from "./player.js";
export { DeckError } from "./player.js";
export { loadPreviewFonts, previewBaseFaces, previewFontLayout } from "./preview-fonts.js";

export declare const OPF_DECK_TAG: "opf-deck";

export type OpfDeckSlideChange = PlayerSlideChange;
export interface OpfDeckErrorDetail {
  code: string;
  message: string;
  /** False when the deck still shows (for example the fonts did not load and the layout is estimated). */
  fatal: boolean;
  /** URL, HTTP status and response content type when a fetched deck fails. */
  source?: string;
  status?: number;
  contentType?: string;
}
export interface OpfDeckEventMap {
  ready: CustomEvent<{ total: number; slide: number }>;
  slidechange: CustomEvent<OpfDeckSlideChange>;
  error: CustomEvent<OpfDeckErrorDetail>;
  presentstart: CustomEvent<{ slide: number }>;
  presentend: CustomEvent<{ slide: number }>;
}

/**
 * `<opf-deck src="deck.opf.json" fonts="/opf-fonts/">`: an embedded OPF deck. Attributes: `src`, `base`, `slide` (1-based), `fonts`,
 * `thumbnails`, `controls="none"`, `present`, `include-hidden`, `label`, `keyboard="off"`, `continuation="off"`. It draws the renderer's own SVG.
 */
export interface OpfDeckElement extends HTMLElement {
  src: string;
  /** The OPF document. Setting it (an object or JSON text) replaces `src`. */
  document: unknown;
  /** The address files beside the deck are read from. Default: the deck's own address (`src`), else the page's. Reflects `base`. */
  base: string;
  /** The 1-based number of the showing slide in the sequence that plays; set it to navigate. */
  slide: number;
  readonly total: number;
  /**
   * LH-99: the 1-based page of the showing slide, and how many pages it draws on. A slide the export continues (LH-90) draws on two
   * or more pages, shown as steps after it (`next`, `previous`, the arrow keys); `slide`, `goto` and the counter keep numbering source slides.
   */
  readonly page: number;
  readonly pages: number;
  /** LH-99: show an overfull slide as its continuation pages. Default true; false sets `continuation="off"`. */
  continuation: boolean;
  /**
   * The fonts the deck draws with: the URL of the self-hosted font root (the `fonts` attribute), or a browser fonts handle the page
   * already has (`loadFonts` from `/fonts-browser`), which wins over the attribute. The getter returns the handle when one is set, else the
   * attribute's URL (an empty string without either).
   */
  fonts: string | BrowserFontsHandle;
  /** Extra `toSvg` options (catalogs, imageResolver, date, ...). Set before the deck loads, or call `reload()`. */
  renderOptions: Partial<ToSvgOptions>;
  includeHidden: boolean;
  thumbnails: boolean;
  readonly ready: Promise<void>;
  readonly currentSlide: PlayerSlideChange | undefined;
  next(): boolean;
  previous(): boolean;
  first(): boolean;
  last(): boolean;
  goto(number: number): boolean;
  reload(): Promise<void>;
  /** Open the full-screen slideshow (from a user gesture). Loads the player on first use. */
  present(options?: PresentOptions): Promise<PlayerSession>;
  addEventListener<K extends keyof OpfDeckEventMap>(type: K, listener: (this: OpfDeckElement, event: OpfDeckEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
}

/** The element class (created on first call, so importing this module is safe on a server). Browser only. */
export declare function getOpfDeckElement(): { new (): OpfDeckElement; readonly observedAttributes: string[] };
/** Register `<opf-deck>` (or another tag name). Safe to call twice and on a server, where it does nothing. */
export declare function defineOpfDeck(tagName?: string): CustomElementConstructor | undefined;

export interface ToHtmlOptions {
  tagName?: string;
  includeHidden?: boolean;
  src?: string;
  slide?: number;
  /** A string is the font root URL written to the tag's `fonts` attribute; an object (a `loadFonts()` handle, or any `RenderFonts`) draws the markup with those fonts and writes no attribute. */
  fonts?: string | RenderFonts;
  /** Font delivery for server markup: standalone embeds faces per slide (default); shared embeds each rule once; external omits rules and requires matching host CSS. All use the supplied handle for measurement. */
  fontMode?: "standalone" | "shared" | "external";
  label?: string;
  thumbnails?: boolean;
  present?: boolean;
  /** Extra attributes on the tag. */
  attributes?: Record<string, string | boolean | undefined>;
  /** Put the document in an `application/opf+json` script child so the element upgrades without a request. */
  embed?: boolean;
  /** LH-99: draw a slide the export continues as its pages, one figure each (default true). */
  continuation?: boolean;
  /** Today's date (ISO) for `date: true` furniture. */
  date?: string;
  renderOptions?: Partial<ToSvgOptions>;
}

/**
 * Server-side markup (RR-73): the deck's slides as inline SVG inside the tag, shown as is without JavaScript and replaced when the
 * element upgrades. `toHtml(deck)` draws the first slide and a list of titles; `toHtml(deck, 3)`, `toHtml(deck, "1-3")` (`"1-"` for
 * every slide) or `toHtml(deck, [1, 3])` draw those slides of the presented sequence, counting from 1.
 */
export declare function toHtml(document: unknown, options?: ToHtmlOptions): string;
export declare function toHtml(document: unknown, slides: SlideSelection, options?: ToHtmlOptions): string;

declare global {
  interface HTMLElementTagNameMap { "opf-deck": OpfDeckElement }
}
