import type { Catalog, Finding, Fonts } from "@openpresentation/opf";

/** Every error this package throws. */
export declare class OPFKeyxError extends Error {
  /**
   * `keynote-document` (a `.key` document instead of a `.keyx` file), `invalid-keyx` (not a readable file), `invalid-import-opf` (the imported deck
   * did not validate), `keyx-limit-exceeded` (a ZIP limit), `invalid-opf`, `invalid-options`, or `renderer-missing` (`toKeyx` without @openpresentation/opf-render).
   */
  readonly code: string;
  readonly details: Record<string, unknown>;
  /** The `error` findings of the format check that refused the deck. */
  readonly findings?: Finding[];
  readonly path?: string;
  constructor(code: string, message: string, details?: Record<string, unknown>);
}

/** A note `fromKeyx` reports about content it left out or changed. */
export interface KeyxImportDiagnostic {
  /** `keyx-picture-skipped`, `keyx-clip-skipped`, `keyx-line-skipped`, `keyx-chart-skipped`, `keyx-chart-combo-flattened`, `keyx-gradient-adapted` or
   * `keyx-newer-version`. */
  code: string;
  message: string;
  /** The slide's number, from 1. */
  slide?: number;
  /** The package member concerned, when there is one. */
  path?: string;
}

export interface FromKeyxOptions {
  onDiagnostic?: (diagnostic: KeyxImportDiagnostic) => void;
}

/**
 * Imports a Keynote Interchange Format file (.keyx, as Keynote exports it) as a valid OPF document: titles and subtitles, lists with their
 * levels, text with its run formatting, tables, pictures with their crop, charts with their data, shapes and lines, speaker notes, backgrounds
 * and the artwork of the slide layouts. Pure JavaScript on the bytes: it runs in Node, browsers and edge runtimes. Throws `OPFKeyxError` with
 * code `keynote-document` for a `.key` document, whose format is not published.
 */
export declare function fromKeyx(input: Uint8Array | ArrayBuffer, options?: FromKeyxOptions): Promise<Record<string, unknown>>;

/** A note `toKeyx` reports: what it drew another way, or left out. The renderer's own diagnostics come through it too. */
export interface KeyxExportDiagnostic {
  /**
   * `chart-drawn-as-shapes` (a chart Keynote has no equal for, saved as shapes and text), `clip-not-embedded`, `keyx-clip-adapted` (a clip's speed or
   * captions), `object-link-dropped`, `hidden-slide-shown`, `slide-timing-dropped`, or a code of @openpresentation/opf-render.
   */
  code: string;
  message: string;
  /** Where in the deck, such as `slides.0.chart`. */
  path?: string;
  [detail: string]: unknown;
}

export interface ToKeyxOptions {
  /** The fonts the slides are laid out with: a handle of `loadFonts()` (`@openpresentation/opf-render/fonts-node`, or `/fonts-browser`). Use the handle that draws your preview. */
  fonts?: Fonts;
  /** The catalogs the deck's references resolve in. Omitted: the default catalog. */
  catalogs?: readonly Catalog[];
  /** The picture an address stands for, as a data URI; core's `convert` passes one that reads files and downloads. */
  imageResolver?: (src: string) => string | undefined;
  /** The bytes of a clip (MP4 or QuickTime) by its address. The clip goes into the file and plays there. Without it, or without the bytes, the slide shows the clip's picture. */
  clipResolver?: (src: string, context: { presentation: unknown; path: string }) => Uint8Array | null | undefined | Promise<Uint8Array | null | undefined>;
  /** The deck's 3D models, read before the export (`prepareModels` of opf-render): each is saved as its still picture with its labels. */
  models?: unknown;
  /** Draws a part of a slide that has a blur or a mask as PNG bytes. Omitted: opf-render's `toPng`, and an SVG picture where that cannot run. */
  rasterize?: (svg: string, box: { x: number; y: number; width: number; height: number }) => Uint8Array | undefined | Promise<Uint8Array | undefined>;
  /** `native` (the default): a chart Keynote draws the same way is a chart with its data. `shapes`: every chart is shapes and text. */
  chartMode?: "native" | "shapes";
  /** Values for the deck's template variables, by variable id. */
  variables?: Record<string, unknown>;
  /** `YYYY-MM-DD`, for date fields that show today's date. No clock is read. */
  date?: string;
  /** The sampler `measurePictures` of opf-render returns, so that a picture background gets the scrim its own colors need. */
  pictureLuminance?: (src: string) => unknown;
  /** The size of a picture by its address, for layouts that follow it. */
  pictureSizes?: (src: string) => { width: number; height: number } | undefined;
  /** Refuse a picture that cannot be read, instead of drawing its placeholder. */
  strictAssets?: boolean;
  /** Refuse a reference no catalog resolves. */
  strictReferences?: boolean;
  textRasterPadding?: number;
  glyphFallback?: unknown;
  onDiagnostic?: (diagnostic: KeyxExportDiagnostic) => void;
}

/**
 * Saves an OPF deck as a Keynote Interchange Format file (.keyx), which Keynote opens as a presentation. The slides look as OPF's preview draws
 * them; titles, text, lists, tables, charts, pictures, shapes and notes are objects of their own that can be edited. The same deck and options
 * give the same bytes. Needs @openpresentation/opf-render.
 */
export declare function toKeyx(presentation: unknown, options?: ToKeyxOptions): Promise<Uint8Array>;
