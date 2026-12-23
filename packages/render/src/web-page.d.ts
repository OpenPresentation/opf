import type { RenderDiagnostic, ToSvgOptions } from "./svg.js";

export interface WebPageOptions {
  /** The fonts handle the slides are measured and drawn with; the page embeds the characters they use. */
  fonts?: ToSvgOptions["fonts"];
  /** More `toSvg` options, such as `imageResolver` and `catalogs`. */
  renderOptions?: ToSvgOptions;
  /** The date of `{{date}}` variables (`YYYY-MM-DD`). */
  date?: string;
  /** Continue an overfull slide on further pages, as the other exports do (default true). */
  continuation?: boolean;
  /**
   * Where the page plays a clip, or reads its captions, from: a data URI, or a path beside the page. Without an answer the slide shows the clip's
   * picture. Captions are a data URI, since a page opened from a disk may not read a file beside it.
   */
  mediaResolver?(source: string, context: { path: string; kind: "video" | "captions" }): string | null | undefined | Promise<string | null | undefined>;
  onDiagnostic?(diagnostic: RenderDiagnostic | { code: string; path: string; message: string }): void;
}

/**
 * The deck as one HTML page that presents itself, without a network: the slides as this renderer draws them, their fonts and media, and the
 * slideshow of `/player`, speaker notes included. Rejects a deck whose slides are all hidden.
 */
export declare function toWebPage(deck: unknown, options?: WebPageOptions): Promise<string>;
