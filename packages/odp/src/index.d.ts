import type { Catalog, Finding, Fonts } from "@openpresentation/opf";

/** Every error this package throws. */
export declare class OPFOdpError extends Error {
  /**
   * `invalid-odp` (not a readable presentation), `invalid-import-opf` (the imported deck did not validate), `odp-limit-exceeded` (a ZIP or XML limit),
   * `invalid-opf`, `invalid-options`, or `renderer-missing` (`toOdp` without @openpresentation/opf-render).
   */
  readonly code: string;
  readonly details: Record<string, unknown>;
  /** The `error` findings of the format check that refused the deck. */
  readonly findings?: Finding[];
  readonly path?: string;
  constructor(code: string, message: string, details?: Record<string, unknown>);
}

/** A note `fromOdp` reports about content it left out or changed. */
export interface OdpImportDiagnostic {
  /** `odp-line-skipped`, `odp-object-skipped`, `odp-picture-skipped`, `odp-custom-shape-skipped`, `odp-chart-skipped`, `odp-chart-combo-flattened`,
   * `odp-gradient-adapted`, `odp-clip-skipped` or `animation-adapted` (an animation OPF has no form for). */
  code: string;
  message: string;
  /** The slide's number, from 1. */
  slide?: number;
  /** The package member concerned, when there is one. */
  path?: string;
}

export interface FromOdpOptions {
  onDiagnostic?: (diagnostic: OdpImportDiagnostic) => void;
}

/**
 * Imports an OpenDocument presentation (.odp, or an .otp template, as LibreOffice Impress saves it) as a valid OPF
 * document: titles and subtitles, bulleted and numbered lists with their levels, text with its run formatting, tables,
 * pictures, charts with their data, shapes as overlay shapes, equations, comments, locks, click animations, speaker notes, hidden slides, slide transitions and times, and the
 * look of the file: its backgrounds, the artwork of its master pages, its fonts and its title style.
 * Pure JavaScript on the bytes: it runs in Node, browsers and edge runtimes. Throws `OPFOdpError` with code
 * `invalid-odp` for a file that is not a readable presentation.
 */
export declare function fromOdp(input: Uint8Array | ArrayBuffer, options?: FromOdpOptions): Promise<Record<string, unknown>>;

/** A note `toOdp` reports: what it drew another way, or left out. The renderer's own diagnostics come through it too. */
export interface OdpExportDiagnostic {
  /**
   * `chart-drawn-as-shapes` (a chart LibreOffice has no equal for, saved as shapes and text), `clip-not-embedded`, `odp-clip-adapted`
   * (a clip's trim, speed or captions), `odp-reveal-adapted` (a chart that arrives whole), `comments-omitted`, `slide-timing-dropped`, or a code of @openpresentation/opf-render.
   */
  code: string;
  message: string;
  /** Where in the deck, such as `slides.0.chart`. */
  path?: string;
  [detail: string]: unknown;
}

export interface ToOdpOptions {
  /** The fonts the slides are laid out with: a handle of `loadFonts()` (`@openpresentation/opf-render/fonts-node`, or `/fonts-browser`). Use the handle that draws your preview. */
  fonts?: Fonts;
  /** The catalogs the deck's references resolve in. Omitted: the default catalog. */
  catalogs?: readonly Catalog[];
  /** The picture an address stands for, as a data URI; core's `convert` passes one that reads files and downloads. */
  imageResolver?: (src: string) => string | undefined;
  /** The bytes of a clip (MP4, WebM, Ogg or QuickTime) by its address. The clip goes into the file and plays there. Without it, or without the bytes, the slide shows the clip's picture. */
  clipResolver?: (src: string, context: { presentation: unknown; path: string }) => Uint8Array | null | undefined | Promise<Uint8Array | null | undefined>;
  /** Draws a part of a slide that has a blur or a mask as PNG bytes. Omitted: opf-render's `toPng`, and an SVG picture where that cannot run. */
  rasterize?: (svg: string, box: { x: number; y: number; width: number; height: number }) => Uint8Array | undefined | Promise<Uint8Array | undefined>;
  /**
   * `native`: a chart LibreOffice draws the same way is a chart with its data. `shapes`: every chart is shapes and text. Omitted: `native`,
   * except a chart that a `reveal` brings in by series or category, which is shapes and text because LibreOffice shows a chart only whole.
   */
  chartMode?: "native" | "shapes";
  /** Write the deck's `comments` as LibreOffice comments. Off by default: the export then says how many it left out (`comments-omitted`). */
  comments?: boolean;
  /** Values for the deck's template variables, by variable id. */
  variables?: Record<string, unknown>;
  /** `YYYY-MM-DD`, for date fields that show today's date. No clock is read. */
  date?: string;
  /** The sampler `measurePictures` of opf-render returns, so that a picture background gets the scrim its own colors need. */
  pictureLuminance?: (src: string) => unknown;
  /** The deck's 3D models, read before the export (`prepareModels` of opf-render): each is saved as its still picture with its labels. */
  models?: unknown;
  /** The size of a picture by its address, for layouts that follow it. */
  pictureSizes?: (src: string) => { width: number; height: number } | undefined;
  /** Refuse a picture that cannot be read, instead of drawing its placeholder. */
  strictAssets?: boolean;
  /** Refuse a reference no catalog resolves. */
  strictReferences?: boolean;
  textRasterPadding?: number;
  glyphFallback?: unknown;
  onDiagnostic?: (diagnostic: OdpExportDiagnostic) => void;
}

/**
 * Saves an OPF deck as an OpenDocument presentation (.odp) for LibreOffice Impress and every editor that opens the format. The slides
 * look as OPF's preview draws them; titles, text, equations, lists, tables, charts, pictures, shapes, notes, transitions, click animations
 * and clips are objects of their own that can be edited, except where the deck locks them. The same deck and options give the same bytes. Needs @openpresentation/opf-render.
 */
export declare function toOdp(presentation: unknown, options?: ToOdpOptions): Promise<Uint8Array>;
