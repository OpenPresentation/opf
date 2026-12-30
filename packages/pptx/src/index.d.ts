import type { Catalog, Finding, Fonts, LayoutDiagnostic, UnresolvedReferenceDiagnostic } from "@openpresentation/opf";
import type { ComposeSlideOptions, PictureLuminance } from "@openpresentation/opf/composition";
import type { ModelValue } from "@openpresentation/opf";
import type { ModelCamera, ModelFile } from "@openpresentation/opf/model-file";
export declare const packageName = "@openpresentation/opf-pptx";

export declare const releaseLane: Readonly<{
  githubRepository: "OpenPresentation/opf";
  directory: "packages/pptx";
  npmPackage: "@openpresentation/opf-pptx";
  compatibilityPackage: "@openpresentation/opf";
  rendererPackage: "@openpresentation/opf-render";
}>;

/** The 3D models of a deck as `prepareModels` of `@openpresentation/opf-render` gives them (the `models` option of `toPptx`). */
export interface PptxModels {
  bytes(source: string): Uint8Array | undefined;
  file(source: string): ModelFile | undefined;
  problem(source: string): { code: string; problem: string } | undefined;
  still(source: string, value: ModelValue, frame: { width: number; height: number }, options: { slideHeight: number; scale?: number }): { href?: string; camera: ModelCamera; apart: boolean; pins: ({ part: string; x: number; y: number; above: boolean; seen: boolean } | undefined)[]; notes: string[] } | undefined;
}

/** A 3D model that is not in PowerPoint as the deck writes it, or a label that is not drawn. */
export interface ModelDiagnostic { code: "model-not-drawn" | "model-adapted" | "model-part-missing" | "model-label-hidden"; path: string; message: string; reason?: string }

export declare const runtimePolicy: Readonly<{
  hostedServiceInCriticalPath: false;
  telemetry: false;
  commercialSdkInCriticalPath: false;
  requiredAiDependency: false;
  requiredLibreOfficeDependency: false;
  requiredNetworkCalls: false;
  deterministicLocalExecution: true;
}>;

export type ImageResolverResult =
  | string
  | Uint8Array
  | {
      data?: string | Uint8Array;
      path?: string;
      mediaType?: string;
    };

export interface ImageResolverContext {
  asset: unknown;
  presentation: unknown;
  path: string;
}

export interface MediaProvenanceDiagnostic { code: "media-provenance-omitted"; path: string; message: string }
/**
 * An opt-in native body could not represent this payload, or (any mode, RR-105) a wrapped title could be neither a native wrapped title
 * nor one title of fixed lines; current measured shapes were retained.
 */
export interface NativeBodyFallbackDiagnostic {
  code: "native-body-fallback";
  path: string;
  reason: "complex-composition" | "multi-column" | "unsupported-list" | "annotated-text" | "unsupported-text" | "overflow" | "tight-wrap" | "font-metrics" | "hard-break" | "mixed-direction" | "line-pitch" | "line-placement";
  message: string;
}
/** Measured native text could not be split with complete ownership evidence; the original measured line or scalar was retained. */
export interface NativeFragmentUnavailableDiagnostic {
  code: "native-fragment-unavailable" | "native-scalar-fragment-unavailable";
  path: string;
  message: string;
}
/** The chart data cannot be plotted, so a placeholder frame stands in for the chart. */
export interface ChartDataUnplottableDiagnostic { code: "chart-data-unplottable"; path: string; message: string; reason: "dataset-unknown" | "no-rows" | "no-columns" | "single-column-not-numeric" }
/**
 * Content with no PowerPoint export (an empty table, an unsupported payload) is replaced by a plain-language placeholder frame.
 * `reason: "diagram-unavailable"`: a diagram whose source cannot be drawn (core reports why with `unresolved-content`) exports the preview's
 * unavailable-diagram placeholder, the dashed shape `OPF diagram placeholder N` that reads "Diagram unavailable".
 */
/**
 * SH-07, `diagrams: "shapes"`: a diagram that stays one SVG picture (info). `family` is its diagram type (pele's name, such as
 * `flowchart`): a family not in core's DIAGRAM_SHAPE_FAMILIES (its native shapes have not passed the comparison with the preview in
 * PowerPoint), or a drawing with a part that has no native form (the message names it).
 */
export interface DiagramShapesUnavailableDiagnostic { code: "diagram-shapes-unavailable"; path: string; family: string; message: string }
export interface ContentPlaceholderDiagnostic { code: "content-placeholder"; path: string; message: string; reason: "table-has-no-rows" | "unsupported-payload" | "diagram-unavailable" }
/**
 * An image that cannot be exported as a picture: the preview's placeholder was exported instead (or no watermark, or the background color).
 * `reason: "unresolved-source"`: no embedded bytes, declared asset or host resolution was available (remote URLs are never fetched).
 * `reason: "unsupported-format"`: the embedded bytes are no readable PNG, JPEG, GIF, WebP or SVG. For an SVG (a native SVG picture over a PNG fallback):
 * `"svg-malformed"` (not well-formed XML, or no `xmlns` SVG root), `"svg-no-size"` (no width and height and no viewBox), `"svg-too-large"` (over 8 MiB),
 * `"svg-unsafe"` (a DOCTYPE with external or markup entities), `"svg-rasterizer-unavailable"` (no `options.svgRasterizer` and `@openpresentation/opf-render`
 * is not installed; always the case in a browser build without `svgRasterizer`) `"svg-render-failed"` (the rasterizer threw or returned no PNG) or `"svg-unreadable"` (a local `.svg` path that could not be read).
 * `reason: "file-unreadable"`: a local raster path that is not a readable file (Node; a browser build leaves local paths to the engine).
 * `reason: "resolver-failed"`: `options.imageResolver` threw for the source (the CLI's does for a local image it cannot read: a missing file, a path outside the asset directory, a file that is no image). The export continues without the image, and `message` is the resolver's own message followed by a note that the image was left out; the fallback is the one of the picture's use (a background keeps the slide's resolved background color).
 * `strictAssets` throws `missing-asset` (`details.reason: "resolver-failed"`) for such a resolver failure, `unsupported-image-dimensions` for an unreadable raster, `invalid-svg-image` for the SVG content reasons above (and `svg-unreadable`), `svg-rasterizer-unavailable` for a
 * missing rasterizer, `svg-render-failed` for a failed one and `missing-asset` for an unreadable local file instead.
 * Every picture path reports this (image blocks and region images, quote photos, background pictures, watermarks, logos, header/footer images, picture bullets), once per picture.
 * A diagram (a native SVG picture painted from core's drawing) reports `"svg-rasterizer-unavailable"` or `"svg-render-failed"` at its path when its PNG fallback
 * cannot be drawn, and exports the unavailable-diagram placeholder.
 */
export interface UnresolvedAssetDiagnostic { code: "unresolved-asset"; path: string; message: string; reason?: "unresolved-source" | "unsupported-format" | "svg-malformed" | "svg-no-size" | "svg-too-large" | "svg-unsafe" | "svg-rasterizer-unavailable" | "svg-render-failed" | "svg-unreadable" | "file-unreadable" | "resolver-failed" }
/** An SVG picture had scripts, `foreignObject`, event handlers, references outside the file, `@import` rules or a DOCTYPE; they were removed from the embedded SVG (on import too). Nothing in an SVG is run or fetched. */
export interface SvgSanitizedDiagnostic { code: "svg-sanitized"; path: string; message: string }
/**
 * LH-29: a mapping the PowerPoint file cannot represent exactly; the export draws the nearest native form. `feature` names the mapping:
 * - `svg-rasterized`: an SVG image block with a duotone recolor or a non-rectangular shape, an SVG image background with the tile fit, an
 *   SVG quote photo or an SVG picture bullet exports as its PNG raster, not as a native SVG picture (PowerPoint applies opacity, grayscale
 *   and a border to an SVG picture, and those stay native);
 * - `border-dot`: a dotted table cell border is PowerPoint's square dot (one width on, one off); the preview leaves two widths between dots;
 * - `pattern-preset`: an engine-defined pattern preset (`diagStripe`) is its closest DrawingML preset (`wdUpDiag`);
 * - `image-animation`: an animated WebP becomes a still PNG of its first frame under `imageFormat: "compatible"`.
 * The skill `opf-export` lists every mapping, including the ones that report another code or none.
 */
export interface ExportLossyDiagnostic { code: "export-lossy"; feature: "svg-rasterized" | "border-dot" | "pattern-preset" | "image-animation"; path: string; message: string }
/** LH-28, `typefaces: "safe"`: an authored family written as its Office-safe family (`replacement`), once per family; `path` is `""`. */
export interface TypefaceReplacedDiagnostic { code: "typeface-replaced"; path: string; family: string; replacement: string; message: string }
/**
 * DD-30, `embedFonts: "open"`: a typeface the file names that was not embedded, once per typeface; `path` is `""`. Reported for an openly
 * licensed typeface the fonts handle holds no embeddable face of (`no-face`, `format`: not TrueType, `restricted`: its OS/2 fsType
 * forbids an editable document, `size`: over EMBED_FONT_MAX_BYTES) and for one with no license record in the OPF font policy (`license`).
 * A licensed typeface (Aptos, Calibri) is never embedded and never reported.
 */
export interface FontNotEmbeddedDiagnostic { code: "font-not-embedded"; path: string; family: string; reason: "license" | "no-face" | "format" | "restricted" | "size"; message: string }
/**
 * The chart data was reshaped to export a native chart: a single value column was plotted against row numbers; a one-series construct
 * (pie, doughnut, and with `chartex: "native"` treemap, histogram, pareto, waterfall, funnel, map) kept only its first series; by default
 * a chartex chart type was written as a clustered column chart (`chartex-fallback`) and a one-column histogram was binned into counts
 * (`histogram-binned`).
 */
export interface ChartDataAdaptedDiagnostic { code: "chart-data-adapted"; path: string; message: string; adaptation: "histogram-binned" | "row-numbers" | "series-dropped" | "chartex-fallback" | "signed-pareto-combo" }
/** With `chartex: "native"`, a map chart (`world`) is exported as a chartex regionMap (`Requires="cx4"`) without cached geography: PowerPoint must fetch the region shapes from its online map service and shows "There was a problem getting the information for your map chart" with an empty chart until it does. */
/**
 * DD-31 (info): a funnel stage whose value label reads under 3:1 on its bar. PowerPoint draws a funnel label white on a bar of relative
 * luminance under 0.45 and dark on any other, whatever color the file writes, and the preview draws the same; `path` is the stage's row.
 */
export interface FunnelLabelContrastDiagnostic { code: "funnel-label-contrast"; path: string; message: string }
/** By default (`chartex: "auto"`) a `world` chart whose labels are states or countries is written as one group of native shapes made from the preview of its slide. When that preview cannot be drawn or converted (no @openpresentation/opf-render, or a drawing the converter refuses), the chart is written as the clustered column chart instead and this says why. */
export interface ChartMapShapesUnavailableDiagnostic { code: "chart-map-shapes-unavailable"; path: string; reason: string; message: string }
export interface ChartMapGeodataDiagnostic { code: "chart-map-geodata"; path: string; message: string }
/** RR-54: chart values that core `chartNumber` rejects (not a number or a plain decimal string) were exported as gaps; one per chart, with their count. */
export interface ChartValueNotNumericDiagnostic { code: "chart-value-not-numeric"; path: string; message: string; count: number }
/** RR-54: core adapted a `chart.mapping` (an X column on a chart without an X axis, a series that repeats the category or X column); `pointer` is core's JSON Pointer. */
export interface ChartMappingAdaptedDiagnostic { code: "chart-mapping-adapted"; path: string; message: string; pointer: string }
/** RR-54 (`full` provenance): a chart or table data record, or the datasets map (`path: "datasets"`), is over the 16 MiB tag limit and is not stored; the native values still export. */
export interface DataProvenanceOmittedDiagnostic { code: "data-provenance-omitted"; path: string; message: string }

/** A template variable was unfilled and its `example` was used (template export only), or a built-in variable such as `{{speaker.name}}` has no source value in the document (`variable-builtin-missing`; it exports as nothing). */
export interface VariableExampleUsedDiagnostic {
  code: "variable-example-used" | "variable-builtin-missing";
  /** JSON pointer of the variable's declaration. */
  path: string;
  message: string;
  id: string;
}

/** NT-09: the application a PPTX is written for (`reader`). */
export type PptxReader = "powerpoint" | "keynote";

export interface ToPptxOptions {
  /**
   * NT-09: the application the file will be read in, standing for a set of the options below (`readerOptions`); an option set here
   * as well wins over the set. "powerpoint" (the default) sets none, so the file is the default export byte for byte. "keynote" sets
   * `typefaces: "safe"`, `slideNumberFields: "static"`, `smartArt: "shapes"`, `backgroundOpacity: "mixed"` and `mixedCharts: "picture"`. `bodyText: "native"` stays an option a caller adds:
   * Keynote lays a body placeholder out wider than OPF's measured boxes (2 slides worse, 4 better in Keynote 16.0). A bare slide number
   * stays a live field. What it costs a PowerPoint reader of the same file: Arial, Georgia and Courier New replace the deck's faces,
   * slide numbers with words around them are fixed text that PowerPoint does not renumber, and there is no live SmartArt. Any other value throws
   * `invalid-reader-option`, and so does a reader with `as: "images"`.
   */
  reader?: PptxReader;
  /**
   * How a slide background with an opacity below 1 (a color, gradient or pattern) is written. "live" (default) keeps the color and its
   * transparency, which PowerPoint lays on white. "mixed" writes the color it shows on white, without transparency, for Keynote, which
   * lays it on black. A picture background with tiles, an opacity or a recolor is written as one finished picture, because Keynote draws one
   * large tile and drops the other two; without a renderer or rasterizer it stays live (`background-picture-unavailable`). The authored background stays in OPF's record in the file. Any other value throws `invalid-background-opacity`.
   */
  backgroundOpacity?: "live" | "mixed";
  /**
   * How a chart Keynote draws wrong is written: one with bands, a bullet target, reference lines, highlighted or forecast points, icons,
   * rounded bars, several rings, a line over stacked columns, change brackets, or labels in boxes, with a text of their own or left out in part, an area with labels or a gap, an axis with steps below 1, stacked lines, or a stock chart. "live" (default) writes the live chart alone. "picture" also writes a picture of
   * OPF's preview of it, which Keynote shows; PowerPoint keeps showing and editing the live chart. Other apps may show either.
   * A table with icons beside words, or one that runs right to left, gets a second form too: Keynote would put the icons on the words and the table beside the slide.
   * A text with a fraction inside a line is a picture in Keynote, which would draw the fraction at full size over the next line.
   * A radar of lines has no fill in them, which Keynote would draw.
   * Without a renderer or rasterizer the live chart stands alone (`chart-picture-unavailable`). Any other value throws `invalid-mixed-charts`.
   */
  mixedCharts?: "live" | "picture";
  /**
   * How a footer or header text with words around `{{slide.number}}` (`{{slide.number}} / {{deck.slideCount}}`, `Page {{slide.number}}`)
   * writes its number. "live" (default since RR-102) keeps PowerPoint's slide-number field with the words as fixed runs, in the Slide
   * Number placeholder for the first footer one, so Insert > Header & Footer shows Slide number checked and PowerPoint renumbers it.
   * "static" writes the number as fixed text in an ordinary shape, for Keynote targets: Keynote replaces the whole paragraph that holds a
   * slide-number field with the number alone, so a live `{{slide.number}} / 6` shows only `2` there (RR-91). The total is fixed either
   * way (PowerPoint has no slide-count field). A text that is only `{{slide.number}}` keeps its live field and placeholder in both modes.
   * A fixed number does not follow slides moved or deleted in PowerPoint; the authored text returns on import.
   */
  slideNumberFields?: "static" | "live";
  /**
   * Prototype: "native" exports each supported paragraph or flat-bullet body (since 0.22.0 also a one-sequence numbered list) as
   * one native body with native wrapping and no autofit: the first body of a slide is the Body placeholder, a further body region (since 0.22.0) is an
   * ordinary native text box at its region. It retains selected fonts, effective alignment and region anchor,
   * but native applications can choose different wraps and baselines from the measured preview. Unsupported groups,
   * shared body regions, nested/description/restarted-numbered/multicolumn lists, annotations and complex text retain
   * measured shapes with native-body-fallback diagnostics. Native paragraph separators normalize to LF on import.
   * A plain-string title that wraps over several lines (no hard break, no overflow, no rich runs) is also one native text box
   * with native wrap and no autofit, bound to the Title placeholder (since 0.22.0); an unwrapped title binds as before.
   * Omitted or "measured" preserves the current measured-line export. No native application qualification is implied (Keynote 15.1.1 was checked for Title/Body controls and reflow, PowerPoint was not).
   */
  bodyText?: "measured" | "native";
  /**
   * SH-07: how diagrams are written. "shapes" (default) writes a diagram of a family in core's DIAGRAM_SHAPE_FAMILIES as one group of
   * native shapes, connectors and text built from the preview's own drawing (pele's laid-out geometry), with `OPF_DIAGRAM_V1` on the group
   * so import reads the Mermaid, DOT or PlantUML source back; any other diagram (a family not compared yet, right-to-left text, a part with no native
   * form) stays a picture and reports `diagram-shapes-unavailable` (info). "picture" writes every diagram as one native SVG picture over
   * its PNG fallback, the default of earlier releases.
   */
  diagrams?: "picture" | "shapes";
  /**
   * SH-09: how a pyramid, matrix or cycle (SH-18; a layout region's `arrangement`) is written. "live" (the default) writes live SmartArt (Basic
   * Pyramid, Basic Matrix, Basic Cycle) where PowerPoint lays it out exactly as the preview draws it, and native shapes with an info
   * `smartart-unavailable` diagnostic (its `reason`) where it would not; "shapes" writes native shapes always. SH-16: each live SmartArt is an
   * `mc:AlternateContent` whose fallback is OPF's preview of the frame (an SVG picture over a PNG), which apps without SmartArt show; it is
   * drawn with opf-render (an optional peer) and `svgRasterizer` (in a browser), and without them the arrangement is native shapes.
   */
  smartArt?: "live" | "shapes";
  /** Default compatible converts WebP to a static PNG. Preserve embeds original WebP bytes. */
  imageFormat?: "compatible" | "preserve";
  /**
   * How the chartex chart types (treemap, histogram, pareto, box-and-whisker, waterfall, funnel, world) are exported.
   * "auto" (default) writes Office 2016 chartex parts (`cx:chartSpace`, style parts, an `mc:AlternateContent` frame whose fallback,
   * for apps without chartex support, is a picture of OPF's preview of the chart, or the clustered column chart with
   * `chartex-fallback-picture-unavailable` when the picture cannot be drawn) for the constructs desktop PowerPoint confirmed natively on 2026-09-30 (treemap,
   * histogram, pareto, box-and-whisker, waterfall, funnel). A `world` chart whose labels are US states or countries is written as one
   * group of native shapes, the map as the preview draws it (0.38; `chart-map-shapes-unavailable` when it cannot be), and any other
   * `world` chart stays the clustered column chart with `chart-data-adapted` (`chartex-fallback`), because the regionMap part,
   * though accepted with `Requires="cx4"`, draws nothing until PowerPoint fetches map data online. Multi-series Pareto also uses editable clustered columns with all series and this diagnostic;
   * explicit native mode rejects it with unsupported-chart-data before returning bytes. Single-series Pareto stays native except signed
   * categorical data, which uses an editable classic combo (descending signed columns and an explicit positive-only cumulative-share
   * line on a secondary 0–1 axis). Its cumulative values are static after native edits; import returns the sorted/derived combo data.
   * "native" writes supported chartex parts, the map included (reports
   * `chart-map-geodata`). "fallback" writes clustered columns only
   * (`chartex-fallback`, `histogram-binned`), as releases before FF-22b did. Import of chartex parts is always on.
   */
  chartex?: "auto" | "native" | "fallback";
  /**
   * OPF_DOCUMENT_V1 / OPF_SLIDE_V1 customer-data tags that let fromPptx restore
   * catalog references, layout ids, authoring metadata (`filename` and `extensions`
   * included), `design.logo` (a logo reference or `false`), the organizations with their logos, the asset registry, slide `section`/`extensions` and
   * the slide content structure: nested groups, promoted regions, the root payload
   * form, block ids and extensions, group composition (docs/document-roundtrip.md).
   * Tags are not shown in PowerPoint's UI. Default "full"; "references-only"
   * stores catalog references without organization, speaker, free text, slide ids,
   * assets or content structure; false writes no tags. Slide `section` labels are
   * also written as PowerPoint's native section list whatever this option says.
   */
  provenance?: "full" | "references-only" | false;
  /**
   * Write the deck's `comments` as PowerPoint comments, with their replies and resolved marks, on the slide or the
   * object they are about (a comment about the whole deck goes on the first slide). Default false: a file that leaves
   * the team carries no review notes, and the `comments-omitted` diagnostic says how many were left out. Import always
   * reads the comments of a file.
   */
  comments?: boolean;
  /**
   * Literal footer text: "native" (default) keeps the first eligible one-line footer text bound to PowerPoint's Footer
   * placeholder. "shape" omits only that slide-local ftr binding, retaining its measured editable text shape, locks,
   * formatting, geometry, paint order and provenance. It stays on the slide, including when repeated. Live slide-number
   * and date fields/placeholders, master/layout footer placeholders and flags remain unchanged. The literal shape then
   * has no native Footer-dialog ownership; this does not guarantee viewer parity or restore tags another application strips.
   */
  footerText?: "native" | "shape";
  /**
   * LH-28: the font names the file writes. "selected" (default) writes the families the deck chose (the font policy: the selected
   * name, never a preview replacement); a viewer without one substitutes another font and may break lines differently
   * (`typefacesNotOfficeSafe` lists them). "safe" writes each Latin text family as an Office-safe family, one that ships with every
   * Windows and macOS machine and that OPF measures exactly (`OFFICE_SAFE_TYPEFACES`: Arial, Courier New, Georgia, Times New Roman):
   * the metric twin when there is one (Arimo or Liberation Sans as Arial, Tinos as Times New Roman, Cousine as Courier New, Gelasio as
   * Georgia), else by the font scheme's type (sans-serif as Arial, serif as Georgia, monospace as Courier New). Composition measures
   * the safe family, so the file's line breaks are the ones every viewer draws (they can differ from the preview drawn in the selected
   * family). East Asian and complex-script slots, symbol, emoji and math families keep their names. Reports `typeface-replaced`.
   */
  typefaces?: "selected" | "safe";
  /**
   * DD-30: "open" writes the open font faces the file names into it, so PowerPoint shows them where they are not installed: for each
   * typeface whose OPF font-policy row is openly licensed (OFL-1.1, Apache-2.0, MIT or UFL-1.0) and embeddable, each style link (regular,
   * bold, italic, bold italic) the `fonts` handle holds under that typeface's own name, as `ppt/fonts/fontN.fntdata` (an EOT around the
   * unchanged TrueType face), with `p:embeddedFontLst` and `embedTrueTypeFonts="1"`. Whole faces, never subsets, so text typed in
   * PowerPoint keeps the face; a face whose OS/2 fsType does not allow an editable document is skipped. A licensed font, or an open
   * replacement drawn under a licensed font's name, is never embedded. A handle that loads faces on demand is asked for the other
   * style links first. Reports `font-not-embedded`. "none" (the default) embeds nothing, so the file is byte for byte the export of
   * earlier releases. `opf convert` and the MCP viewer embed by default (`--embed-fonts none` turns it off).
   */
  embedFonts?: "none" | "open";
  /**
   * LH-20: "native" (default) writes editable shapes, text and charts. "images" writes each slide as one full-bleed PNG picture
   * drawn like the preview, with its speaker notes, hidden flag and section, and the slide's text as the picture's alternative text:
   * a fidelity fallback that needs no fonts and has no editable text. The pictures are drawn by `slideRasterizer`.
   */
  as?: "native" | "images";
  /** With `as: "images"`: pixels per reference pixel, 0.1 to 8. Default 2 (2560 x 1440 for the 1280 x 720 reference slide). */
  scale?: number;
  /**
   * With `as: "images"`: draws slide `slide` (counted from 1) of the deck as PNG bytes at `size.scale`. Default in Node:
   * opf-render's `toPng` (optional peer `@openpresentation/opf-render`) with `fonts`, `catalogs` and `date`, which draws embedded
   * images only; core's `convert` passes one that resolves local images too. Without it and without opf-render the export throws
   * `slide-rasterizer-unavailable`; a rasterizer that throws or returns no PNG gives `slide-render-failed`.
   */
  slideRasterizer?: (presentation: unknown, slide: number, size: { scale: number; fonts?: Fonts; catalogs?: readonly Catalog[]; date?: string; onDiagnostic?: (diagnostic: unknown) => void }) => Uint8Array | Promise<Uint8Array>;
  /**
   * Values for the deck's template variables, keyed by variable id (core `resolveVariables`). A deck that uses content
   * variables, or is marked `template: true`, is resolved to a concrete deck first; the PPTX holds the resolved text.
   * A template exports with each unfilled variable's example (diagnostic `variable-example-used`); a normal deck with an
   * unfilled required variable throws `unfilled-variables`, and a value of the wrong kind throws `invalid-variables`.
   */
  variables?: Record<string, unknown>;
  /**
   * The fonts handle: what the renderer's `loadFonts()` returns (`@openpresentation/opf-render/fonts-node`), or any object with a
   * `textMeasurement` (core's `Fonts`). The exporter lays text out with `fonts.textMeasurement` and always names the chosen
   * families, never a substitute face. Without it, layout uses core's portable estimate. This is the only way to pass a measurement:
   * a top-level `textMeasurement` option is not read. When the optional renderer is installed, resolved slide/run script
   * slots use its shared script-aware measurement planner; custom providers remain usable without the renderer.
   */
  fonts?: Fonts;
  /** Match preview/pagination clearance around supplied vector text outlines; default 1. */
  textRasterPadding?: number;
  /**
   * LH-02, LH-145: the luminance grid of a picture background, when the host can read its pixels; the automatic scrim under text on a picture is then sized for the
   * picture, not for any picture. `measurePictures(deck)` of `@openpresentation/opf-render` returns it; pass the same function to `toSvg`, so both engines draw the same scrim.
   */
  pictureLuminance?: (src: string) => PictureLuminance | undefined;
  /**
   * opf#1777: the pixel size of a picture core cannot read itself (a file, a web address), so its frame and card hug it as an embedded picture's do.
   * `pictureSizesFrom(imageResolver)` of `@openpresentation/opf/composition` makes it; pass the same function to `toSvg`, so both engines place it alike.
   */
  pictureSizes?: ComposeSlideOptions["pictureSizes"];
  /** Layout diagnostics, `media-provenance-omitted` when video data cannot be stored, and, from core's slide context, `unresolved-reference` (once per reference path) when a layout, theme, color-scheme or font-scheme reference resolves nowhere (not embedded in the document's `catalogs` and not in a registered catalog): core's engine defaults are drawn instead, and a slide whose layout resolves nowhere, like one with no layout, composes automatically. Also from core's slide context, `named-color-ignored` when a color scheme's named color holds a value it cannot take (another named color, a variable): it takes its default. None of them refuses the export unless `strictReferences` is set (`named-color-ignored` never does). */
  onDiagnostic?: (diagnostic: LayoutDiagnostic | UnresolvedReferenceDiagnostic | MediaProvenanceDiagnostic | NativeBodyFallbackDiagnostic | NativeFragmentUnavailableDiagnostic | ChartDataUnplottableDiagnostic | ChartDataAdaptedDiagnostic | ChartMapGeodataDiagnostic | ChartMapShapesUnavailableDiagnostic | FunnelLabelContrastDiagnostic | ChartValueNotNumericDiagnostic | ChartMappingAdaptedDiagnostic | DataProvenanceOmittedDiagnostic | ContentPlaceholderDiagnostic | UnresolvedAssetDiagnostic | SvgSanitizedDiagnostic | ExportLossyDiagnostic | TypefaceReplacedDiagnostic | FontNotEmbeddedDiagnostic | VariableExampleUsedDiagnostic | DiagramShapesUnavailableDiagnostic | ModelDiagnostic) => void;
  baseDir?: string;
  compressionLevel?: number;
  /**
   * opf#1865: the bytes of a clip (an MP4), by the address the deck gives it (an `asset:` reference already followed). The clip is embedded as a
   * native PowerPoint video. Nothing, or an error, keeps the placeholder that links to it (`clip-not-embedded`). Without this option no clip is embedded.
   */
  clipResolver?: (src: string, context: { presentation: unknown; path: string }) => Uint8Array | null | undefined | Promise<Uint8Array | null | undefined>;
  /**
   * The deck's 3D models, read before the export: `await prepareModels(deck, { read })` of `@openpresentation/opf-render`. Each is a real 3D model in
   * PowerPoint with its still picture for other programs. Without it a model is its `preview` or a sign with its name (`model-not-drawn`).
   */
  models?: PptxModels;
  imageResolver?: (src: string, context: ImageResolverContext) => ImageResolverResult | Promise<ImageResolverResult | null | undefined> | null | undefined;
  /**
   * LH-14: reads an icon's SVG file (an `asset:` reference, a relative path or an HTTPS URL the deck's icons name) for `ensureIcons`;
   * without it only inline SVG, data URIs and the registered icon sets draw. The exporter never reads or fetches a file by itself.
   */
  readIconSource?: (source: string) => Promise<string | Uint8Array | undefined>;
  /**
   * Draws the PNG fallback of an SVG picture (the raster older viewers show; PowerPoint 2016 and Microsoft 365 draw the SVG itself). It receives the
   * sanitized SVG text and the pixel size to draw (the SVG's own aspect, about 192 dpi of the displayed size) and returns PNG bytes with a transparent
   * background. It must be deterministic for the export to be. Default in Node: opf-render's `toPng` (resvg with the bundled fonts), loaded only when an
   * SVG is exported (optional peer `@openpresentation/opf-render`). Without it, and without opf-render, an SVG picture exports as the "Image unavailable"
   * placeholder with an `unresolved-asset` diagnostic (`reason: "svg-rasterizer-unavailable"`); a browser build has no default.
   * On an edge server (Cloudflare Workers) pass `svgRasterizer({ rasterizer, fonts })` of `@openpresentation/opf-render/export-edge`: its
   * `webpToPng` also makes the compatible PNG of a WebP picture, for which such a host has no decoder.
   */
  svgRasterizer?: ((svg: string, size: { width: number; height: number; scale: number; text: boolean }) => Uint8Array | Promise<Uint8Array>) & { webpToPng?(bytes: Uint8Array): Uint8Array | Promise<Uint8Array> };
  /** Has no effect: the export uses no random values. */
  seed?: number;
  strictAssets?: boolean;
  /**
   * Strict reference policy (OPF 0.15). When true, a layout, theme, color-scheme or font-scheme reference that resolves
   * nowhere throws `OPFPptxError` with code `unresolved-reference` (its `path` is the first reference's, its `diagnostics`
   * core's `unresolved-reference` diagnostics) instead of composing automatically or drawing with the engine default.
   * Default: the value of `strictAssets`.
   */
  strictReferences?: boolean;
  timestamp?: string;
  /**
   * ZIP calendar timestamps, including embedded workbooks, use UTC fields at
   * two-second resolution. Omitted/undefined retains the fixed 1980 default.
   * Accepts a valid Date, finite epoch milliseconds, YYYY-MM-DD (UTC midnight),
   * or YYYY-MM-DDTHH:mm[:ss[.fraction]] with Z or ±HH:mm. UTC years 1980–2099 only.
   * Ambiguous/legacy strings and invalid/out-of-range values throw OPFPptxError
   * at options.zipDate; null, empty string and zero no longer choose the default.
   */
  zipDate?: string | number | Date;
  /**
   * Today's calendar date (ISO YYYY-MM-DD) for `date: true` header/footer fields. The exporter never
   * reads a clock: it lays out this date as the cached text of a native PowerPoint date field, which
   * PowerPoint updates on open. Without it a current date is reported as unresolved content.
   */
  date?: string;
  /**
   * The catalogs the host registered (core `Catalog[]`, as for opf-render and core's `resolveSlideContext`): each is matched
   * against a document group's `catalogs.<group>.source`, and the first is the host default that bare ids use when the document
   * omits `catalogs.default`. Never fetched. Every reference (slide layouts, themes, color and font schemes) resolves in the
   * document's embedded records first, then here; omitted or `[]`, only embedded records resolve. Register the gallery snapshot
   * explicitly with `catalogs: [gallery]` from `@openpresentation/gallery`.
   */
  catalogs?: readonly Catalog[];
}

export interface FromPptxOptions {
  /** Reports native details that import cannot preserve, including code provenance fallback/reflow and grouped text transforms, and the shape properties OPF has no form for (`shape-property-dropped`, with `property` and `shape`: 3-D, preset shadows, fill overlay, wrap, columns and autofit, alternative text titles, hover links, locks, black-and-white mode, custom data; `shape-not-imported` for a filled shape across the whole slide). Table paths identify native frame and row/cell indexes (including headers). Stored catalog references that no longer match the package report `design-reference-changed` / `layout-reference-changed` at the reference path; a stored slide layout reference that resolves neither in the stored document catalogs, nor in the slide's own stored record, nor in `catalogs` reports `unresolved-reference`; a slide whose imported blocks no longer fit the stored content structure reports `content-structure-changed` at `slides.N`, a block id repeated by a duplicated slide `duplicate-block-id` (docs/document-roundtrip.md). */
  onDiagnostic?: (diagnostic: {code: string; path: string; message: string}) => void;
  fallbackName?: string;
  schema?: string;
  /**
   * The catalogs the host registered (core `Catalog[]`, as in ToPptxOptions; never fetched). Omitted catalogs select the default from installed `@openpresentation/gallery` only for foreign layout mapping; explicit `[]` opts out. Theme and color-scheme recovery requires explicitly registered catalogs and
   * (FF-24) matches the package's theme against the first one, the host default: an exact color-scheme match imports as its
   * bare id and a corroborated theme name as `design.theme`. With omitted catalogs or explicit `catalogs: []` the color scheme imports as an inline object and
   * no theme id is recovered. A stored slide layout reference also resolves here.
   */
  catalogs?: readonly Catalog[];
  /**
   * Opt in to raw per-shape signals (see PptxSignals). `true` uses the default limits; an object lowers or raises them.
   * With it, `fromPptx` resolves to `{presentation, signals}`; without it (the default, also `false`/`null`) it resolves
   * to the presentation alone. The presentation is the same either way.
   */
  signals?: boolean | PptxSignalOptions | null;
  /**
   * What a slide made in PowerPoint (without OPF's own tags) composes as. `keep`, the default: where its objects were, as a layout record
   * embedded in `catalogs.custom.layouts` with each block pinned to its region, in the text formatting its layout and master give it. A slide whose objects overlap has no such layout: it takes a standard
   * one and `arrangement-not-kept` names it. `restyle`: every slide's content on a standard layout. Slides OPF exported import the same either way.
   */
  arrangement?: 'keep' | 'restyle';
}

export declare class OPFPptxError extends Error {
  readonly code: string;
  readonly details: Record<string, unknown>;
  /** The `error` findings of the `format` check that refused the input or the imported presentation (`invalid-opf`, `invalid-import-opf`), or the variable errors (`unfilled-variables`, `invalid-variables`). */
  readonly findings?: Finding[];
  /** The layout diagnostics behind a `layout-overflow` error, or core's `unresolved-reference` diagnostics behind a strict-export `unresolved-reference` error. */
  readonly diagnostics?: LayoutDiagnostic[] | UnresolvedReferenceDiagnostic[];
  readonly path?: string;
  constructor(code: string, message: string, details?: Record<string, unknown>);
}

export declare function toPptx(input: unknown, options?: ToPptxOptions): Promise<Uint8Array>;

export interface ToPotxOptions extends Omit<ToPptxOptions, "as" | "scale" | "slideRasterizer"> {
  /**
   * What becomes of the deck's slides. `none` (the default): the template has every layout of the deck's catalogs in the deck's design, with
   * one empty title slide; no text, picture, note or number of the slides is in the file. `keep`: the presentation as `toPptx` writes it, as a template.
   */
  slides?: "none" | "keep";
}

/**
 * A deck's design as a PowerPoint template (`.potx`): theme, slide master and one native slide layout for each layout of the document's and
 * the registered catalogs (omitted `catalogs`: the default catalog), with their backgrounds, logos, title rules, footers and decoration.
 */
export declare function toPotx(input: unknown, options?: ToPotxOptions): Promise<Uint8Array>;

export interface FromPotxOptions extends Pick<FromPptxOptions, "onDiagnostic" | "fallbackName" | "schema" | "catalogs"> {
  /** The template's own sample slides: left out by default (`template-slides-left-out` counts them; the deck starts with one title slide), or kept. */
  slides?: "none" | "keep";
}

/**
 * A PowerPoint template (`.potx`, `.potm`) as a deck that starts from it: its design, its slide layouts as embedded layouts
 * (`custom:<name>`) and a title slide. A layout `toPotx` wrote comes back as its catalog record while nobody changed it. Reports
 * `template-layout-simplified`, `template-background-lost` and `template-slides-left-out` beside the diagnostics of `fromPptx`.
 */
export declare function fromPotx(input: Uint8Array | ArrayBuffer, options?: FromPotxOptions): Promise<Record<string, unknown>>;

export declare function fromPptx(input: Uint8Array | ArrayBuffer, options?: Omit<FromPptxOptions, "signals"> & { signals?: false | null }): Promise<Record<string, unknown>>;
export declare function fromPptx(input: Uint8Array | ArrayBuffer, options: Omit<FromPptxOptions, "signals"> & { signals: true | PptxSignalOptions }): Promise<PptxImportWithSignals>;
export declare function fromPptx(input: Uint8Array | ArrayBuffer, options?: FromPptxOptions): Promise<Record<string, unknown> | PptxImportWithSignals>;

// ---------------------------------------------------------------------------
// Import signals: `fromPptx(bytes, {signals: true})`.
//
// Raw, deterministic facts about every shape of a deck, for hosts that classify or restructure imported
// decks (a model, a rules engine, a person). Nothing here is inferred from meaning: it is read from the package
// with PowerPoint's inheritance applied (shape, layout, master, presentation defaults, theme). It is plain
// JSON and bounded by PptxSignalOptions. Omitted fields mean "not stated"; defaults are omitted too
// (`bold`, `italic`, `monospace` absent = false, `weight` absent = 400, `level` absent = 0, `align` absent = "left",
// `bullet` absent = none).

/** Bounds on the signals. Each is an integer from 1 up to the cap in parentheses; the defaults are DEFAULT_SIGNAL_LIMITS. */
export interface PptxSignalOptions {
  /** Slides reported (5000). The presentation always has every slide. Default 300. */
  maxSlides?: number;
  /** Shapes reported per slide, groups and their members each counting one (5000). Default 300. */
  maxShapesPerSlide?: number;
  /** Shapes reported over the whole deck (100000). Default 5000. */
  maxTotalShapes?: number;
  /** Paragraphs reported per shape (5000). Default 200. */
  maxParagraphsPerShape?: number;
  /** Characters of text reported per shape (200000). Default 8000. */
  maxTextCharsPerShape?: number;
  /** Characters of shape and table text reported over the whole deck (5000000). Default 400000. */
  maxTextCharsTotal?: number;
  /** Table cells reported per table (10000). Default 400. */
  maxTableCells?: number;
  /** Characters reported per table cell (5000). Default 200. */
  maxTableCellChars?: number;
  /** Group nesting levels walked (32). Default 12. */
  maxGroupDepth?: number;
}
export declare const DEFAULT_SIGNAL_LIMITS: Readonly<Required<PptxSignalOptions>>;
/** The `version` of the PptxSignals format; it changes only when a field is removed or its meaning changes. */
export declare const SIGNALS_VERSION: 1;
/** True for a family known to be fixed-width: the list the `monospace` flag uses. */
export declare function isMonospaceFamily(family: string | undefined): boolean;

export interface PptxImportWithSignals {
  /** The same presentation `fromPptx` returns without the option. */
  presentation: Record<string, unknown>;
  signals: PptxSignals;
}

export interface PptxSignals {
  version: 1;
  deck: {
    slideCount: number;
    /** Slide size in EMU and in reference px (96 per inch, 9525 EMU per px). */
    dimensions?: {widthEmu: number; heightEmu: number; widthPx: number; heightPx: number};
    referencePxPerInch: 96;
    theme: {
      colorSchemeName?: string;
      fontSchemeName?: string;
      majorFont?: string;
      minorFont?: string;
      /** The twelve theme slots (dark1, light1, dark2, light2, accent1-6, hyperlink, followedHyperlink) as #RRGGBB. */
      colors: Record<string, string>;
    };
    /** Whether the deck carries OPF provenance tags (an OPF export): structure then also round-trips exactly. */
    provenance: {opf: boolean; opfTaggedSlides: number};
  };
  /** The limits in force, so a consumer knows what a missing shape or truncated text means. */
  limits: Required<PptxSignalOptions>;
  slides: PptxSlideSignals[];
  /** Present when a bound dropped content: `slides` = slides not reported, `text` = the deck-wide text budget ran out. */
  truncated?: {slides?: number; text?: true};
}

export interface PptxSlideSignals {
  /** Slide position, the same index as `presentation.slides`. */
  index: number;
  /** Package part, for example "ppt/slides/slide1.xml". */
  part: string;
  name?: string;
  hidden?: true;
  layout: {part: string | null; name: string | null; type?: string};
  /** `theme` is the master's theme name. */
  master: {part: string | null; name: string | null; theme: string | null};
  /** "match" / "changed" for a slide that carries an OPF slide tag, "untagged" otherwise. */
  provenance: "match" | "changed" | "untagged";
  /** Every shape in z-order (document order, back to front), groups followed by their members. */
  shapes: PptxShapeSignal[];
  stats: {shapes: number; text: number; pictures: number; tables: number; charts: number; groups: number};
  /** Counts of what a bound dropped on this slide: shapes, depth (group members below maxGroupDepth), paragraphs, text, table. */
  truncated?: Partial<Record<"shapes" | "depth" | "paragraphs" | "text" | "table", number>>;
}

export type PptxShapeKind = "text" | "shape" | "placeholder" | "picture" | "media" | "table" | "chart" | "smartart" | "ole" | "group" | "connector" | "line" | "unknown";

export interface PptxBox {
  /** Reference px (96 per inch), two decimals, in slide coordinates (group transforms applied). */
  px: {x: number; y: number; w: number; h: number};
  /** The same box in EMU, rounded. */
  emu: {x: number; y: number; w: number; h: number};
  /** "own" the shape's xfrm; "layout" / "master" an inherited placeholder box. */
  source: "own" | "layout" | "master";
  /** True when an enclosing group is rotated or flipped: the box ignores that rotation. */
  approximate?: true;
}

export interface PptxColor {
  /** #RRGGBB after theme and color-map resolution (luminance and alpha modifiers applied). Absent when it cannot be resolved. */
  color?: string;
  /** The theme slot the color was named by (for example "accent1", "tx1"). */
  colorRef?: string;
  /** Opacity below 1. */
  alpha?: number;
}

export interface PptxRunSignal extends PptxColor {
  text: string;
  /** Effective Latin family; theme font tokens resolved. */
  font?: string;
  /** Points. */
  size?: number;
  bold?: true;
  italic?: true;
  /** CSS weight: 700 for bold, or the weight a family name states ("Segoe UI Semibold" = 600). Absent for 400. */
  weight?: number;
  underline?: true;
  strike?: true;
  baseline?: "superscript" | "subscript";
  caps?: "all" | "small";
  /** True when the font is a known fixed-width family. */
  monospace?: true;
  /** External hyperlink target. */
  link?: string;
  /** A hyperlink with a PowerPoint action rather than a URL. */
  linkAction?: string;
  /** Field type (slidenum, datetime1, ...); `text` is its cached value. */
  field?: string;
  /** A soft line break; `text` is a newline. */
  lineBreak?: true;
}

export interface PptxParagraphSignal {
  text: string;
  /** Indent level, 0-8; absent = 0. */
  level?: number;
  /** Absent = left. */
  align?: "center" | "right" | "justify" | "distributed";
  /** Effective bullet (inherited from the list style when the paragraph states none); absent = none. */
  bullet?: {kind: "char"; char?: string} | {kind: "number"; scheme: string; startAt?: number} | {kind: "picture"};
  marginLeftPx?: number;
  indentPx?: number;
  lineSpacingPct?: number;
  lineSpacingPt?: number;
  spaceBeforePt?: number;
  spaceBeforePct?: number;
  spaceAfterPt?: number;
  spaceAfterPct?: number;
  /** Adjacent runs with the same effective style are merged. */
  runs: PptxRunSignal[];
  /** True when a bound cut `text` and `runs`. */
  truncated?: true;
}

export interface PptxTextSignal {
  paragraphs: PptxParagraphSignal[];
  /** Paragraph count before any bound. */
  paragraphCount: number;
  /** Characters before any bound. */
  chars: number;
  maxFontSize?: number;
  dominantFont?: string;
  dominantSize?: number;
  /** Share (0-1) of non-space characters set in monospace families; absent when none are. */
  monospaceShare?: number;
  bulletedParagraphs?: number;
  anchor?: "top" | "middle" | "bottom";
  autofit?: "shrink" | "resize" | "none";
  /** Saved body scale in percent when below 100; run sizes already include it. */
  fontScalePct?: number;
  /** Saved percentage-point reduction; lineSpacingPct includes it, or is omitted if the result would be negative. */
  lineSpacingReductionPct?: number;
  wrap?: "none";
  vertical?: string;
  columns?: number;
}

export interface PptxFillSignal extends PptxColor {
  /** "style" is a theme fill style reference (`styleIndex`) with the shape's color. */
  kind: "none" | "solid" | "gradient" | "picture" | "pattern" | "group" | "style";
  source?: "placeholder" | "style";
  styleIndex?: number;
  stops?: Array<PptxColor & {position: number}>;
  angle?: number;
  pattern?: string;
}

export interface PptxOutlineSignal extends PptxColor {
  kind: "none" | "solid" | "gradient" | "pattern" | "inherited" | "style";
  source?: "placeholder" | "style";
  styleIndex?: number;
  widthPt?: number;
  dash?: string;
  headArrow?: string;
  tailArrow?: string;
}

/** Where a shape went in the presentation `fromPptx` returned. */
export interface PptxOpfLink {
  /**
   * "block" fed a block (`path`, `blockType`); "title", "subtitle" and "tag" fed that slide field. Other roles name a shape the
   * importer consumed without a block of its own: "furniture" (footer, date, number, section), "background" (the picture of an image background),
   * "image-overlay" (the overlay shape of an image background or image block), "watermark", "logo",
   * and the members of an OPF-tagged group ("code", "metric", "quote", "timeline", "media", "card-frame"), and "prompt" (an empty
   * placeholder: the prompt of a slide PowerPoint added from a layout).
   */
  role: string;
  /** Path in the presentation, for example "slides.2.blocks.1", "slides.0.title", or "slides.1.left" after a tagged round trip. */
  path?: string;
  blockType?: string;
}

export interface PptxShapeSignal {
  /** "s" plus the z-order index; stable under lower limits. */
  id: string;
  /** 0 = back. */
  zOrder: number;
  /** The shape's `id` in the slide XML. */
  nativeId?: number;
  name: string;
  kind: PptxShapeKind;
  /** The id of the enclosing group, or null. */
  parent: string | null;
  /** Group nesting depth, 0 at the slide. */
  depth: number;
  /** Member ids, for a group. */
  children?: string[];
  /** Alt text and title. */
  alt?: string;
  title?: string;
  hidden?: true;
  /** The shape carries OPF tags (an OPF export, edited or not). */
  opfTagged?: true;
  /** Placeholder type ("title", "body", "obj", "sldNum", ...), idx and size. */
  placeholder?: {type: string; idx?: number; size?: string; orientation?: string};
  /** Null when no box is stated or inherited. The frame before rotation. */
  box: PptxBox | null;
  /** Degrees clockwise. */
  rotation?: number;
  flipH?: true;
  flipV?: true;
  geometry?: string;
  fill?: PptxFillSignal;
  outline?: PptxOutlineSignal;
  text?: PptxTextSignal;
  picture?: {part?: string; mediaType?: string; bytes?: number; naturalPx?: {w: number; h: number}; /** Percent cropped per side. */ crop?: {l: number; t: number; r: number; b: number}; tiled?: true; unresolved?: true};
  mediaKind?: "video" | "audio";
  table?: {rows: number; columns: number; columnWidthsPx?: number[]; firstRow: boolean; firstColumn: boolean; bandedRows: boolean; merged?: true; cells: string[][]; truncated?: true};
  chart?: {extended: boolean; part?: string; chartTypes?: string[]; seriesCount?: number; pointCount?: number; barDirection?: string; grouping?: string; title?: string; unreadable?: true};
  graphicType?: string;
  /** The link to the imported OPF; null when the importer made nothing of this shape (a connector, a member of an unsupported frame). */
  opf: PptxOpfLink | null;
  /** Set when this shape's XML could not be read; the rest of the deck is unaffected. */
  unreadable?: string;
}


export interface TypefaceEntry {
  /** Part path; parts of nested packages use "outer.xlsx!/inner/part.xml". */
  part: string;
  kind: "drawingml" | "spreadsheetml";
  /** Local element name, for example latin, ea, cs, sym, buFont, font, name or rFont. */
  element: string;
  typeface: string;
  /** Theme font collection for theme parts. */
  theme?: "major" | "minor";
  /** Script tag of a theme script supplement (`<a:font script="…">`). */
  script?: string;
  pitchFamily?: number;
  /** Theme reference (+mj-lt, +mn-ea, …) resolved against the package theme; null when unresolved. */
  resolved?: string | null;
}

export interface TypefaceInventory {
  typefaces: TypefaceEntry[];
  themes: Record<string, {major: Partial<Record<"latin" | "ea" | "cs", string>>; minor: Partial<Record<"latin" | "ea" | "cs", string>>}>;
  /** Every theme part's fonts by part path (several themes: one slide master per script profile, opf-pptx#168, and the notes master's). */
  themeParts: Record<string, {major: Partial<Record<"latin" | "ea" | "cs", string>>; minor: Partial<Record<"latin" | "ea" | "cs", string>>}>;
  /** docProps/app.xml "Fonts Used", or null when the package has no readable list. */
  fontsUsed: string[] | null;
}

export interface CheckTypefacesOptions {
  /** Family names the presentation chose (heading, body, code, run fonts). Required. */
  families: string[];
  /** Chosen families that are monospace; their pitchFamily must be fixed pitch, and only theirs. */
  monospace?: string[];
  /** Allow empty theme ea/cs slots and references to them (FF-05). Default true. */
  allowEmptyThemeScripts?: boolean;
  /** Allowed theme script supplements; defaults to THEME_SCRIPT_SUPPLEMENTS. */
  scriptSupplements?: Readonly<Record<"major" | "minor", Readonly<Record<string, string>>>>;
  /** FF-49: the East Asian / complex-script families selected for the theme slots; a selected slot that is empty or different is a `theme-script-slot` violation. */
  themeScripts?: ThemeScriptSelection;
  /** opf-pptx#168: per theme part path (for example `ppt/theme/theme3.xml`), overriding `themeScripts` for that part. */
  themeScriptsByPart?: Record<string, ThemeScriptSelection>;
}

export type ThemeScriptSelection = Partial<Record<"major" | "minor", Partial<Record<"ea" | "cs", string>>>>;

export type TypefaceViolationReason =
  | "foreign-typeface"
  | "foreign-theme-reference"
  | "theme-reference-unresolved"
  | "empty-theme-reference"
  | "empty-typeface"
  | "foreign-script-supplement"
  | "monospace-not-fixed-pitch"
  | "fixed-pitch-not-monospace"
  | "inconsistent-pitch-family"
  | "missing-fonts-used"
  | "foreign-fonts-used"
  | "fonts-used-mismatch"
  | "theme-script-slot";

export interface TypefaceViolation {
  reason: TypefaceViolationReason;
  part: string;
  element?: string;
  typeface?: string;
  [detail: string]: unknown;
}

export declare const THEME_SCRIPT_SUPPLEMENTS: Readonly<Record<"major" | "minor", Readonly<Record<string, string>>>>;

export declare function inventoryTypefaces(input: Uint8Array | ArrayBuffer | Record<string, Uint8Array>, options?: {nested?: boolean}): TypefaceInventory;

/** LH-28: the Office-safe families: on every Windows and macOS machine, with a metric-compatible open face OPF measures them with (from the font policy table). */
export declare const OFFICE_SAFE_TYPEFACES: readonly string[];
/** LH-28: the Office-safe family `typefaces: "safe"` writes for `family` (unchanged for a family that is not Latin text). `classes` maps lower-case family names to `sans-serif`, `serif` or `monospace`. */
export declare function officeSafeTypeface(family: string, classes?: ReadonlyMap<string, "sans-serif" | "serif" | "monospace">): string;
/** LH-28: the Latin text typefaces a finished PPTX names that are not Office-safe, sorted. */
export declare function typefacesNotOfficeSafe(input: Uint8Array | ArrayBuffer): string[];
/** The note an export shows for the families `typefacesNotOfficeSafe` returned (the sentence of the `pptx/typeface-not-office-safe` finding); `undefined` for none. */
export declare function typefacesNotOfficeSafeMessage(families: readonly string[]): string | undefined;

export declare function packageFontsUsed(inventory: TypefaceInventory): string[];

export declare function checkTypefaces(input: Uint8Array | ArrayBuffer | Record<string, Uint8Array>, options: CheckTypefacesOptions): {
  ok: boolean;
  violations: TypefaceViolation[];
  inventory: TypefaceInventory;
  /** The "Fonts Used" list the package's own fonts imply. */
  fontsUsed: string[];
};

/** NT-09: the readers `reader` takes, the default ("powerpoint") first. */
export declare const READERS: readonly PptxReader[];
/**
 * NT-09: the toPptx options `reader` stands for, as a new object: `{}` for "powerpoint"; for "keynote"
 * `{ typefaces: "safe", slideNumberFields: "static", smartArt: "shapes", backgroundOpacity: "mixed", mixedCharts: "picture" }`. Any other value throws `invalid-reader-option`.
 */
export declare function readerOptions(reader: PptxReader): Pick<ToPptxOptions, "typefaces" | "slideNumberFields" | "smartArt" | "backgroundOpacity" | "mixedCharts" | "bodyText">;
