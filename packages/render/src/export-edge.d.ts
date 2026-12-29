import type { SlideSelection, SvgSlide, ToPdfOptions, ToSvgOptions, MeasurePicturesOptions, PictureSampler } from "./index.js";
import type { BrowserFontsHandle, loadFonts as loadBrowserFonts } from "./fonts-browser.js";
export type { BrowserFontInput, BrowserFontsHandle } from "./fonts-browser.js";
export type { PdfDiagnostic, PdfMetadata } from "./index.js";
export { drawSlide, resolvePresentation, toSvg } from "./svg.js";

/** A face the rasterizer draws text with: the family its text names and the bytes of a TTF or OTF file. */
export interface RasterFace { family: string; data: Uint8Array }

/** The PNG engine, compiled: resvg (the release the Node engine uses) as WebAssembly. Keep one per server instance. */
export interface Rasterizer {
  /** Draws an SVG to PNG, or with `pixels` to RGBA bytes. Pictures come from `data:` URLs only. Most hosts call `toPng`, which prepares the text first. */
  draw(svg: string, options?: { faces?: readonly RasterFace[]; defaultFontFamily?: string; scale?: number; dpi?: number; background?: string; pixels?: false }): { png: Uint8Array; width: number; height: number };
  draw(svg: string, options: { faces?: readonly RasterFace[]; defaultFontFamily?: string; scale?: number; dpi?: number; background?: string; pixels: true }): { pixels: Uint8Array; width: number; height: number };
  /** Reads a PNG, JPEG, WebP or GIF (its first frame, at most 40 megapixels) as RGBA bytes, turned as its EXIF `orientation` (1 to 8) says; with `encoded` as a PNG. */
  picture(bytes: Uint8Array, options?: { orientation?: number; encoded?: false }): { pixels: Uint8Array; width: number; height: number };
  picture(bytes: Uint8Array, options: { orientation?: number; encoded: true }): { png: Uint8Array; width: number; height: number };
}

/**
 * The PNG engine from `@openpresentation/opf-render/raster.wasm`: the module a bundler's `.wasm` import gives (Cloudflare Workers compile
 * WebAssembly only at deploy), or the file's bytes where the host may compile it.
 */
export declare function loadRasterizer(source: WebAssembly.Module | ArrayBuffer | ArrayBufferView): Promise<Rasterizer>;

/**
 * The fonts handle of `/fonts-browser`, without a document. Give `faces` as bytes, or as URLs with a `fetch` that reads them (an assets
 * binding); `ensure(deck)` loads the vendored and script faces a deck draws from `lazyFontsBaseUrl` and `scriptBaseUrl` through the same `fetch`.
 */
export declare function loadFonts(options?: Omit<NonNullable<Parameters<typeof loadBrowserFonts>[0]>, "document">): Promise<BrowserFontsHandle>;

/**
 * The same handle over a font root that `copyPreviewFonts` (`/preview-fonts-node`, the `opf-preview-fonts` command) filled, such as a Worker's
 * static assets: `loadPreviewFonts("https://assets.local/opf-fonts/", { fetch: (url, init) => env.ASSETS.fetch(url, init) })`. It starts
 * with Roboto Regular; `ensure(deck)` reads the other faces the deck draws. `registryOptions` are those of `loadFonts` (`shapeWasm`, ...).
 */
export declare function loadPreviewFonts(root: string, options?: { fetch?: typeof fetch; signal?: AbortSignal; registryOptions?: Record<string, unknown> }): Promise<BrowserFontsHandle>;

/** The options of `toPng` on an edge server: the PNG's own, and the `toSvg` options that draw a deck. */
export interface EdgeToPngOptions extends ToSvgOptions {
  /** `await loadRasterizer(wasm)`. */
  rasterizer: Rasterizer;
  /** Multiplies the SVG's own size (default 1). */
  scale?: number;
  dpi?: number;
  /** A CSS color painted first (default white). */
  background?: string;
  /** The family of text whose own family no face has (default Roboto, else the first face given). */
  defaultFontFamily?: string;
}

/** The options of `toPdf` on an edge server: those of the Node `toPdf`, with the engine. */
export interface EdgeToPdfOptions extends Omit<ToPdfOptions, "fonts"> {
  /** `await loadRasterizer(wasm)`. A vector PDF needs it for WebP, GIF and turned JPEG pictures and for effects drawn as pictures. */
  rasterizer?: Rasterizer;
  /** The handle `loadFonts` gives: every face it holds can be embedded in the PDF. */
  fonts?: ToSvgOptions["fonts"];
  /** `raster: true` only: the pdf-lib module (`import * as pdfLib from "pdf-lib"`). */
  pdfLib?: { PDFDocument: { create(options?: { updateMetadata?: boolean }): Promise<any> } };
}

/** PNG (RR-73): the arguments and results of the Node `toPng`, and the same pixels for the same faces. */
export declare function toPng(svg: Uint8Array | `<${string}`, options: EdgeToPngOptions): Promise<Uint8Array>;
export declare function toPng(svgs: readonly SvgSlide[], options: EdgeToPngOptions): Promise<Uint8Array[]>;
export declare function toPng(deck: unknown, slide: number, options: EdgeToPngOptions): Promise<Uint8Array>;
export declare function toPng(deck: unknown, slides: Exclude<SlideSelection, number>, options: EdgeToPngOptions): Promise<Uint8Array[]>;
export declare function toPng(deck: object, options: EdgeToPngOptions): Promise<Uint8Array[]>;
export declare function toPng(source: string, options: EdgeToPngOptions): Promise<Uint8Array | Uint8Array[]>;
/** One PDF (RR-73), a page per slide, of a deck drawn with `toSvg` (every slide or a selection) or of SVG slides. */
export declare function toPdf(source: unknown, options?: EdgeToPdfOptions): Promise<Uint8Array>;
export declare function toPdf(deck: unknown, slides: SlideSelection, options?: EdgeToPdfOptions): Promise<Uint8Array>;

/** The `svgRasterizer` option of `toPptx` (`@openpresentation/opf-pptx`): SVG pictures, diagrams, chart pictures and WebP pictures export with it. */
export declare function svgRasterizer(options: { rasterizer: Rasterizer; fonts?: ToSvgOptions["fonts"] }): ((svg: string, size?: { scale?: number }) => Promise<Uint8Array>) & { webpToPng(bytes: Uint8Array): Uint8Array };

/** `measurePictures` with the pictures read by the rasterizer. */
export declare function measurePictures(deck: unknown, options: MeasurePicturesOptions & { rasterizer: Rasterizer }): Promise<PictureSampler>;

/** The deck's 3D model files, read before `toSvg` draws them, with the pictures on them read by the rasterizer. */
export declare function prepareModels(deck: unknown, options: import("./models.js").PrepareModelsOptions & { rasterizer: Rasterizer }): Promise<import("./models.js").PreparedModels | undefined>;
