import type { PreparedModels } from "./models.js";
import type { RenderFonts, ScriptFonts } from "./fonts.js";
import type { Catalog, Finding, SlideSelection, UnresolvedReferenceDiagnostic } from "@openpresentation/opf";
export type { SlideSelection } from "@openpresentation/opf";
import type { SlideComposition, LayoutDiagnostic, TextMeasurement, PictureLuminance, PictureSizes } from "@openpresentation/opf/composition";
export declare const packageName = "@openpresentation/opf-render";

export declare const releaseLane: Readonly<{
  githubRepository: "OpenPresentation/opf";
  directory: "packages/render";
  npmPackage: "@openpresentation/opf-render";
  compatibilityPackage: "@openpresentation/opf";
}>;

export declare const runtimePolicy: Readonly<{
  hostedServiceInCriticalPath: false;
  telemetry: false;
  commercialSdkInCriticalPath: false;
  requiredNetworkCalls: false;
  deterministicLocalExecution: true;
}>;

/** What draws when nothing resolves: core's engine defaults (OPF 0.15 ships no catalog records), and the chart type a chart without `type` previews as. */
export declare const engineDefaults: Readonly<{
  theme: typeof import("@openpresentation/opf/composition").ENGINE_DEFAULT_THEME;
  colorScheme: typeof import("@openpresentation/opf/composition").ENGINE_DEFAULT_COLOR_SCHEME;
  fontScheme: typeof import("@openpresentation/opf/composition").ENGINE_DEFAULT_FONT_SCHEME;
  chartType: string;
}>;

export type RenderDiagnostic = LayoutDiagnostic | {
  /** A generated RTL numbered marker stayed text; this PNG/raster-PDF marker is not direction-qualified. */
  code: "raster-marker-unavailable";
  reason: "unresolved" | "restricted" | "color-font" | "system-fonts";
  fontFamily?: string;
  message: string;
} | {
  /** LH-145: a picture background could not be read or decoded by `measurePictures`; its scrim is sized for any picture. */
  code: "picture-not-measured";
  path: string;
  message: string;
} | {
  /** A run stays text because its face cannot safely be written as outlines. */
  code: "text-as-paths-fallback";
  reason: "color-font" | "restricted";
  fontFamily: string;
  message: string;
} | {
  /**
   * FR-13: no loaded face of the family has the weight the author asked for; the preview draws the nearest one (once per deck, family and
   * weight). Where the weight is a named face of its own that is not loaded (Arial 900 is Arial Black), the preview draws the font policy's
   * stand-in for that face (Montserrat at 900): `weightFace` names the face and `standIn` the family drawn.
   */
  code: "font-weight-substituted";
  path?: string;
  fontFamily: string;
  weight: number;
  drawnWeight: number;
  weightFace?: string;
  standIn?: string;
  message: string;
} | {
  /** Faces omitted from the SVG because their OS/2 fsType restricts embedding. */
  code: "font-embedding-restricted";
  faces: { fontFamily: string; weight: number; italic: boolean; fsType: number }[];
  message: string;
} | {
  /** A face lacked glyphs for the text; a bundled fallback face draws them in the preview. A note, not an error. */
  code: "font-glyph-fallback";
  path?: string;
  message: string;
  fontFamily: string;
  fallbackFamily: string;
  scripts: string[];
  characters: string[];
} | {
  code: "unsupported-pattern" | "variable-example-used" | "variable-builtin-missing" | "date-needs-value" | "language-preview-unresolved";
  path: string;
  message: string;
} | UnresolvedReferenceDiagnostic | {
  code: "unresolved-asset";
  path: string;
  message: string;
  reason: "missing-reference" | "missing-source" | "unsupported-source";
  source?: string;
  assetId?: string;
  description: string;
  placeholder: "label" | "icon";
};

export interface ToSvgOptions {
  /** Leave out slides marked `hidden: true` when drawing the whole deck, as the player does. Default false: one SVG per slide. A slide number or selection draws exactly the slides it names. */
  skipHidden?: boolean;
  /**
   * The fonts the deck is laid out and drawn with: the handle `loadFonts()` returns (from `@openpresentation/opf-render/fonts-node` or
   * `/fonts-browser`), or any object with a `textMeasurement` and, to embed faces, an `embeddedFonts` list (each SVG carries only the faces its text draws). Without it layout uses
   * core's portable width estimate and the SVG names the design fonts without embedding them.
   */
  fonts?: RenderFonts;
  /**
   * How the SVG draws text (RR-74). `"fonts"` (default): each SVG embeds, as `@font-face` data, the faces of `fonts.embeddedFonts` its
   * own text draws (RR-61). `"system"`: no `@font-face` data; the fonts handle still measures and the SVG still names the families,
   * for a host whose page already has the faces (a browser `loadFonts` handle adds them to the document).
   *
   * `"paths"`: every `<text>` drawn as glyph outlines (RR-64): `<use>` of outlines kept once per slide in `<defs>`, so the SVG needs
   * no font and looks the same in every viewer (about 40 KB a slide over the core example decks, against 0.5 to 4 MB of embedded
   * faces). Needs the fonts handle `loadFonts()` returns (`text-as-paths-needs-fonts` otherwise). The text is no longer text: it
   * cannot be edited in place. The glyphs are shaped by HarfBuzz (the browser's shaper; the Node handle always, a browser handle
   * given `shapeWasm`), are hidden from assistive technology, and each outlined line is also invisible real text pinned to the
   * drawn width, so screen readers, selection, copy and find-in-page get the words. Each element keeps its `data-opf-*` trace.
   * A run stays text, reported as `text-as-paths-fallback` with a `reason`, when its font is a color or bitmap font
   * (`"color-font"`) or its face's fsType restricts embedding (`"restricted"`). Use it for thumbnails, previews and portable SVG files, not for an editing
   * surface or the vector PDF (which keeps real text from `<text>` SVG).
   */
  text?: "fonts" | "system" | "paths";
  /**
   * `false` embeds whole faces (RR-65). By default, with a fonts handle that carries `subsets` (the Node `loadFonts` handle, a browser
   * handle given `subsetWasm`), each face an SVG embeds is cut to the characters the slide draws, keeping every layout feature, so the
   * browser draws it exactly like the whole face (over the core example decks a slide's SVG falls from 2.4 MB to 59 KB on average).
   * Faces whose license does not allow a modified version under their own name (Carlito, Raleway, Lora, Playfair Display, PT Serif,
   * Merriweather Sans, Source Sans 3), whose fsType forbids subsetting, or that a host supplied, are always embedded whole. Set it to
   * false for an SVG whose text will be edited outside the renderer.
   */
  subsetFonts?: boolean;
  /** `"chain"` (default): a character the resolved face lacks is drawn with the first bundled face that has it, and reported as `font-glyph-fallback`. `"none"`: exact faces, a missing glyph raises `missing-glyph`. */
  glyphFallback?: "chain" | "none";
  /** Unscaled reference-pixel clearance around supplied vector text outlines; default 1. */
  textRasterPadding?: number;
  /**
   * LH-02: the luminance grid of a picture (WCAG relative luminance per cell, row order over the whole picture), when the host can read
   * its pixels: the automatic scrim under text on a picture background is then sized for the picture under the text, not for any
   * picture (core `ComposeSlideOptions.pictureLuminance`). Pass the same function to the PPTX export, so both draw the same scrim.
   */
  pictureLuminance?: (src: string) => PictureLuminance | undefined;
  /**
   * opf#1777: the pixel size of a picture core cannot read itself (a file, a web address), so it is placed as the same picture embedded in the
   * deck is (core `ComposeSlideOptions.pictureSizes`; `pictureSizesFrom(imageResolver)` of `@openpresentation/opf/composition` makes it). Pass
   * the same function to the PPTX export.
   */
  pictureSizes?: PictureSizes;
  /**
   * The deck's 3D models, read before the drawing (`await prepareModels(deck, { read })`): each `model` block is drawn as a still picture with
   * its labels. Without it a model shows its `preview`, or a sign with its name.
   */
  models?: PreparedModels;
  strictAssets?: boolean;
  imageResolver?: (src: string | undefined, context: { asset: unknown; path: string }) => string | null | undefined;
  /**
   * opf#1865: the SVG is shown inline in a web page that may load files. Pictures at an https address, or at an address `imageResolver`
   * returned, are linked and not embedded, and clips carry the `data-opf-video*` attributes a presenter plays them from. Default false:
   * the SVG holds everything it draws, and an address is the unavailable-image placeholder.
   */
  live?: boolean;
  /**
   * opf#250: what waits for a click (`reveal`) stands in a group with `data-opf-reveal`, its step from 1, and `data-opf-effect` (`fade`,
   * `appear` or `wipe`). Everything is drawn and visible: the viewer hides a group until its step. Default false: the finished slide.
   */
  reveals?: boolean;
  onDiagnostic?: (diagnostic: RenderDiagnostic) => void;
  validate?: boolean;
  /**
   * Values for the deck's template variables, keyed by variable id (core `resolveVariables`). A deck that uses
   * content variables, or is marked `template: true`, is resolved to a concrete deck first. A template previews with
   * each unfilled variable's example (reported as `variable-example-used`; a built-in such as `{{speaker.name}}` with no source value is reported as `variable-builtin-missing`); a normal deck with an unfilled required
   * variable throws `unfilled-variables`. `false` draws the document as authored, with `{{id}}` tokens and
   * `var:id` references visible and nothing resolved: the view an editor uses while the template itself is edited.
   */
  variables?: Record<string, unknown> | false;
  /**
   * Today's calendar date (ISO YYYY-MM-DD) for `date: true` header/footer furniture. The renderer
   * never reads a clock; without it a current date is reported as unresolved content.
   */
  date?: string;
  /**
   * Stamp drawn elements with their OPF path (`data-opf-path`) and the other `data-opf-*` trace attributes. On a slide with an
   * OPF 0.19 layout template, everything an item of a region draws is grouped in `<g data-opf-region="<name>">`, and each
   * column of a list laid out in columns is a group with `data-opf-list-column`, `data-opf-list-start` and `data-opf-list-end`.
   */
  trace?: boolean;
  /**
   * Catalogs the host registered (core `Catalog[]`), passed unchanged to core resolution: a reference the document does not
   * embed resolves against the catalog whose `source` its group names, and the first entry is the default catalog for bare ids
   * when the document omits `catalogs.default`. The renderer bundles and fetches no catalog; register the gallery snapshot with
   * `import { gallery } from "@openpresentation/gallery"` and `catalogs: [gallery]`. Omitted: only embedded
   * records resolve, and anything else draws with core's engine defaults (reported as `unresolved-reference`).
   * A malformed value throws core's `OPFCatalogsOptionError` (`code: "invalid-catalogs"`); a reference with an undeclared prefix
   * (`foo:id` without `catalogs.foo`) fails the boundary check (`invalid-opf`, finding `opf/undeclared-catalog`).
   */
  catalogs?: readonly Catalog[];
  /** Fail with `unresolved-reference` (an OPFRenderError whose `details.diagnostics` list the references) instead of falling back when a reference resolves nowhere. Default false. */
  strictReferences?: boolean;
}

/** The options of `toPng`: the conversion's own, and the `toSvg` options that draw a deck. */
export interface ToPngOptions extends Omit<ToSvgOptions, "fonts"> {
  /**
   * The fonts the deck is laid out and drawn with: the handle `loadFonts()` returns from `/fonts-node` (it measures the deck, and its
   * `fontFiles` draw; `useBundledFonts` and `loadSystemFonts` say whether the bundled base faces are added, default true, and whether
   * system fonts load, default false), so the preview and the PNG use the same faces. For SVG input it may instead be font folders
   * (a path or a list of paths), whose faces are added to the bundled base faces. Without it the bundled base faces draw.
   */
  fonts?: RenderFonts | string | readonly string[];
  scale?: number;
  background?: string;
  dpi?: number;
  defaultFontFamily?: string;
  sansSerifFamily?: string;
  monospaceFamily?: string;
}

/** A note, warning or (under `strict`) error from the vector PDF export. Every code starts with `pdf-`. */
export type PdfDiagnostic = {
  /** One per embedded font face: what was embedded, how, and under which embedding permissions. */
  code: "pdf-font-embedded";
  /** The face, how it was embedded (a subset or the whole font), its size, and the restriction its fsType sets, in a sentence. */
  message: string;
  family: string; postscriptName: string; weight: number; italic: boolean;
  /** Distinct glyphs kept, and the size of the embedded font program in bytes. */
  glyphs: number; bytes: number;
  /** `subset` unless the font forbids subsetting (OS/2 fsType bit 8), then `full`. */
  embedding: "subset" | "full";
  /** OS/2 fsType bits of the face. */
  fsType: number;
  /** `preview-and-print` when fsType allows only that. Fonts whose fsType forbids embedding are never embedded. */
  embeddingRestriction?: "preview-and-print";
  /** The face's own license description (name table), when it has one. */
  license?: string;
  /** The file name or `svg @font-face` the face came from. */
  origin?: string;
} | {
  /** The first requested family has no embeddable face; the named face is used instead (like the PNG preview does). */
  code: "pdf-font-substituted";
  message: string; requestedFamily: string; resolvedFamily: string; weight: number; italic: boolean;
} | {
  /** A character the selected face lacks is drawn with another supplied face. */
  code: "pdf-font-fallback";
  message: string; fontFamily: string; fallbackFamily: string; codePoint: number;
} | {
  code: "pdf-font-embedding-restricted" | "pdf-font-unsupported-format" | "pdf-font-unreadable";
  message: string; family?: string; origin?: string;
} | {
  /** An element with an effect that has no PDF equivalent (filter, mask, nested SVG picture); that element alone is drawn as an image. */
  code: "pdf-raster-fallback";
  message: string; path?: string; element: string; reason: string;
} | {
  /** No supplied font has the character: the font's missing-glyph box is drawn. */
  code: "pdf-glyph-missing";
  message: string; fontFamily: string; codePoint: number;
} | {
  /** An attribute with no PDF form here (`rotate`, `dominant-baseline`, `text-transform`, `paint-order`, `mix-blend-mode`, markers, ...). */
  code: "pdf-unsupported-feature";
  message: string; path?: string; element: string; attribute: string;
} | {
  /** Too much content (more than 50,000 elements on a page, `<use>` expansions included, or groups nested over 256 deep): the rest of the page is not drawn. */
  code: "pdf-expansion-limit";
  message: string; path?: string;
} | {
  code: "pdf-unsupported-element" | "pdf-unsupported-clip" | "pdf-unsupported-paint" | "pdf-unsupported-css" | "pdf-image-skipped" | "pdf-link-skipped";
  message: string; path?: string; element?: string; kind?: string;
};

/** A review comment on a page of a PDF, its corner at `x`, `y` in the slide's units. */
export interface PdfComment {
  x: number;
  y: number;
  author: string;
  text: string;
  /** ISO 8601. */
  created?: string;
  resolved?: boolean;
  replies?: readonly { author: string; text: string; created?: string }[];
}

export interface PdfMetadata {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string | string[];
  /** BCP 47 document language; default: the first SVG's `lang`. */
  language?: string;
  /** Default: the package name. */
  creator?: string;
  /** Omitted from the PDF unless supplied: the export never reads a clock. A date-time without a zone designator is read as UTC. */
  creationDate?: Date | string;
  modificationDate?: Date | string;
}

export interface ToPdfOptions extends Omit<ToPngOptions, "onDiagnostic"> {
  /**
   * `true` draws each slide as an image (`scale`). Default false, a vector PDF: shapes, gradients and patterns as PDF vector graphics,
   * pictures as images, text as real text with embedded font subsets (selectable, searchable, correct copy and paste); the fonts are
   * the bundled files, the `fonts` handle's `fontFiles` and the font folders you supply, never system fonts.
   */
  raster?: boolean;
  /** A vector PDF paints the page this color first (default white, as a raster PDF composites on white); `"none"` leaves it unpainted. */
  background?: string;
  /** Vector only. Family drawn for the generic `serif`; default `defaultFontFamily`. */
  serifFamily?: string;
  /**
   * Vector only. Review comments to write as PDF notes, one list for each page. A note holds a comment with its replies, and a resolved one is
   * marked so. Omitted: none, since a PDF usually goes to an audience.
   */
  comments?: (readonly PdfComment[] | undefined)[];
  /** Vector only. Document title, author, language and dates. */
  metadata?: PdfMetadata;
  /** Vector only. Write the structure tree (reading order, headings, links, figures) and mark decoration as artifacts; default true. */
  tagged?: boolean;
  /** Vector only. `false` leaves streams uncompressed, for inspection; default true. */
  compress?: boolean;
  /** Vector only. Throw (`OPFRenderError`, the diagnostic's code) instead of rasterizing an element or skipping an unsupported feature. */
  strict?: boolean;
  /** Vector only. Pixel density of the rare element rasterized because it has no vector form; default 2. */
  rasterFallbackScale?: number;
  /** Vector only: font embedding reports, substitutions, fallbacks and unsupported features; given a deck, also the diagnostics of drawing it. */
  onDiagnostic?: (diagnostic: PdfDiagnostic | RenderDiagnostic) => void;
  /** Vector only. Checked between pages; an abort rejects with the signal's reason. */
  signal?: AbortSignal;
  /** Vector only. Called after each page is written. */
  onProgress?: (progress: { page: number; pages: number }) => void;
}

export interface ResolvedPresentation {
  presentation: unknown;
  engineDefaults: typeof engineDefaults;
  slides: ResolvedSlide[];
}

export interface ResolvedSlide {
  geometry: SlideComposition;
  /** Script font plan for this slide (FF-19): slots, language tags and direction. */
  scriptFonts: ScriptFonts;
  /** The script-aware measurement composition used; undefined for estimated layout. */
  textMeasurement?: TextMeasurement;
  index: number;
  path: string;
  slide: unknown;
  /** The layout record the slide names; absent when it names none or a reference that resolves nowhere (the slide then composes automatically). */
  layout?: unknown;
  design: {
    theme: unknown;
    colorScheme: unknown;
    fontScheme: unknown;
    dimensions: { width: number; height: number };
    background: unknown;
    backgroundColor: string | null;
    colors: Record<string, string>;
    fonts: Record<"heading" | "body" | "code", string>;
  };
  contentItems: RenderBinding[];
  blocks: RenderBinding[];
}

export interface RenderBinding {
  type: string;
  field?: string;
  value: unknown;
  path: string;
}

export declare class OPFRenderError extends Error {
  readonly code: string;
  readonly details: Record<string, unknown>;
  /** `invalid-opf`: the error findings of core `validate(presentation, { only: ["format"] })` (also `details.findings`; `details.report` is the whole report). */
  readonly findings?: Finding[];
  readonly path?: string;
  constructor(code: string, message: string, details?: Record<string, unknown>);
}

/**
 * Resolve a presentation for drawing. `select.slides` (0-based) binds only those slides (each slide is composed on its own); the other entries
 * of `slides` are then undefined. Without it every slide is bound.
 */
export declare function resolvePresentation(input: unknown, options?: ToSvgOptions, select?: { slides?: number[] }): ResolvedPresentation;

/** The sampler `measurePictures` returns: core's `pictureLuminance` option, plus what it measured. */
export interface PictureSampler {
  /** The luminance grid of the picture whose authored source is `src`, or undefined when it was not measured (core then sizes the scrim for any picture). */
  (src: string): PictureLuminance | undefined;
  /** The authored sources of the deck's picture backgrounds (slide, deck and theme). */
  readonly sources: readonly string[];
  /** How many of them were measured. */
  readonly measured: number;
}
/** The decoded pixels of a picture: 8-bit sRGB in row order, `channels` bytes each (3, or 4 with alpha). */
export interface DecodedPicture { width: number; height: number; data: ArrayLike<number>; channels: 3 | 4 }
export interface MeasurePicturesOptions {
  /** The same resolver `toSvg` takes: turns a source (after `asset:` references) into a data URI, bytes or `{ data, mediaType }`. May be async. */
  imageResolver?: (src: string | undefined, context: { asset: unknown; path: string }) => unknown;
  /** Catalogs a theme reference resolves in (its background may be a picture). */
  catalogs?: readonly Catalog[];
  /** Reads a resolved `http:`, `https:` or `blob:` address (`fetch`). Without it only data URIs, bytes and resolver results are read, and nothing is fetched. */
  fetch?: (url: string) => Promise<{ ok?: boolean; status?: number; headers?: { get(name: string): string | null }; arrayBuffer(): Promise<ArrayBuffer> }>;
  /** A Map the host keeps between calls: each resolved picture is decoded once, however often the deck changes. */
  cache?: Map<unknown, Promise<PictureLuminance | null>>;
  /** Decodes picture bytes to at most `maxSide` pixels on the longest side. Default: sharp in Node (the optional peer, loaded on first use), the canvas in a browser. */
  decode?: (bytes: Uint8Array, mediaType: string | undefined, limits: { maxSide: number }) => Promise<DecodedPicture>;
  /** The longest side a picture is decoded at (default 1024). */
  maxSide?: number;
  /** Called with `picture-not-measured` for a picture that could not be read or decoded; its scrim keeps the worst case. */
  onDiagnostic?: (diagnostic: RenderDiagnostic) => void;
}
/** FR-03: true for an http, https, mailto or tel link, the links a viewer opens outside the deck (never `slide:<id>`, `javascript:` or `data:`). */
export declare function isOpenableLink(href: unknown): href is string;
/**
 * LH-145: the luminance sampler of a deck's picture backgrounds, each decoded once. Pass the result as `pictureLuminance` to `toSvg` and to the
 * PPTX export, so the automatic scrim is sized for the picture under the text in both. Never rejects for a picture it cannot read.
 */
export declare function measurePictures(deck: unknown, options?: MeasurePicturesOptions): Promise<PictureSampler>;


/** An SVG slide the renderer drew: its text, or its bytes. */
export type SvgSlide = string | Uint8Array;

/**
 * The deck as SVG (RR-73). `toSvg(deck)`: every slide, in order (without the hidden ones under `skipHidden`). `toSvg(deck, 3)`: the
 * third slide (slides count from 1; out of range throws `slide-out-of-range`). `toSvg(deck, "1-3")` or `toSvg(deck, [1, 3])`: the
 * selected slides (a malformed selection throws `invalid-slide-selection`). The second argument may be the options instead.
 */
export declare function toSvg(input: unknown, options?: ToSvgOptions): string[];
export declare function toSvg(input: unknown, slide: number, options?: ToSvgOptions): string;
export declare function toSvg(input: unknown, slides: Exclude<SlideSelection, number>, options?: ToSvgOptions): string[];

/**
 * PNG (RR-73) of a deck, drawn with `toSvg` (the slide arguments are `toSvg`'s: one PNG for a slide number, a list otherwise), or of
 * SVG the renderer drew (one SVG gives one PNG, a list a list). A slide selection with SVG input throws `invalid-conversion-option`.
 */
export declare function toPng(svg: Uint8Array | `<${string}`, options?: ToPngOptions): Promise<Uint8Array>;
export declare function toPng(svgs: readonly SvgSlide[], options?: ToPngOptions): Promise<Uint8Array[]>;
export declare function toPng(deck: unknown, slide: number, options?: ToPngOptions): Promise<Uint8Array>;
export declare function toPng(deck: unknown, slides: Exclude<SlideSelection, number>, options?: ToPngOptions): Promise<Uint8Array[]>;
export declare function toPng(deck: object, options?: ToPngOptions): Promise<Uint8Array[]>;
/** A string is SVG when it starts with `<`, and the deck's JSON text otherwise. */
export declare function toPng(source: string, options?: ToPngOptions): Promise<Uint8Array | Uint8Array[]>;

/** One PDF (RR-73), a page per slide: of a deck drawn with `toSvg` (every slide, or a selection: `toPdf(deck, "2-4")`), or of SVG slides. */
export declare function toPdf(source: unknown, options?: ToPdfOptions): Promise<Uint8Array>;
export declare function toPdf(deck: unknown, slides: SlideSelection, options?: ToPdfOptions): Promise<Uint8Array>;

export { prepareModels } from "./models.js";
export type { ModelPin, ModelStill, PreparedModels, PrepareModelsOptions } from "./models.js";
