// The one export engine: a checked OPF presentation to per-slide SVG and PNG, a PDF, a PPTX, an ODP or a KEYX through the optional peers
// opf-render, opf-pptx, opf-odp and opf-keyx (see peers.ts). `convert` of `@openpresentation/opf` (conversion.ts) and the CLI's
// `opf convert` run `runExport`: the command adds what is about files and flags (reading
// the document, the located check, the output, atomic writes, the JSON report, exit codes), the function adds nothing but a check.
//
// Output is deterministic: no network, no system fonts, no clock unless `date` is given, bundled fonts plus the files the
// caller names, so the same presentation gives the same bytes on every machine.
import { localAssetSources, remoteAssetSources } from "../stats.js";
import { documentIcons, ensureIcons, iconsPending, resolveIcon } from "../icons.js";
import { type Catalog, type Fonts, continueOverfull, paginate, validate } from "../core.js";
import { OPFApiError } from "../api-errors.js";
import { embeddedFor, reportSubstitutions, substitutionRows } from "./fonts.js";
import type { EngineHost, Presenters } from "./host.js";
import type { ImageResolver } from "./images.js";
import { resolveDesignRecords } from "../design-records.js";
import { resolveFontFamilies } from "../composition.js";
import { deckNames } from "../variables.js";
import { type SlideSelection, parseSlideSelection } from "../slide-selection.js";
import { deckStemOr, padNumber } from "./names.js";
import { type Diagnostic, type Drawing, type FontsHandle, KEYX_PACKAGE, type KeyxModule, ODP_PACKAGE, type OdpModule, PPTX_PACKAGE, type Peer, type PptxModule, RENDER_PACKAGE, missingPeerFrom, requirePptxOptions, templateFunction } from "./peers.js";
import { omittedComments, pageComments } from "./page-comments.js";
import { type Reporter, reportThrown } from "./reporter.js";
import { type SlideToolFormat, isSlideTool } from "./slide-tool-names.js";
import { createZip } from "./zip.js";

export type ExportFormat = "svg" | "png" | "pdf" | "pptx" | "potx" | "odp" | "keyx" | "html" | "mp4" | SlideToolFormat;
export const EXPORT_FORMATS: readonly ExportFormat[] = ["svg", "png", "pdf", "pptx", "potx", "odp", "keyx", "html", "mp4", "marp", "slidev", "reveal"];
/** What opf-pptx writes: a presentation, or a template (a deck's design without its slides). */
export const isPowerPoint = (format: string): format is "pptx" | "potx" => format === "pptx" || format === "potx";
/** The presentation files: the whole deck in the form its own program edits, hidden slides included. A Marp, Slidev or reveal.js deck has files beside it. */
export const isPresentationFile = (format: string): format is "pptx" | "potx" | "odp" | "keyx" | SlideToolFormat => isPowerPoint(format) || format === "odp" || format === "keyx" || isSlideTool(format);
/** The outputs that take the deck's review comments, for messages and for the check of the `comments` option. */
export const COMMENT_FORMATS = "pptx, odp, pdf (not raster) and potx with its slides kept";
export const takesComments = (format: string, options: { raster?: unknown; templateSlides?: unknown }): boolean =>
	format === "pptx" || format === "odp" || (format === "pdf" && !options.raster) || (format === "potx" && options.templateSlides === "keep");
/** How an SVG carries its text (RR-74): the faces the slide uses embedded (`fonts`, the default), none (`system`) or glyph outlines (`paths`). */
export type ExportText = "fonts" | "system" | "paths";
export const EXPORT_TEXT: readonly ExportText[] = ["fonts", "system", "paths"];

/** A fonts object that loads nothing: an SVG picture without text needs no faces, so its PNG fallback skips the font files. */
const NO_FONTS = { fontFiles: [], useBundledFonts: false, loadSystemFonts: false } as const;

export interface ExportOptions {
	/**
	 * What to write. `svg` and `png` give one file per slide (or one zip), `pdf`, `pptx`, `odp` (LibreOffice Impress) and `keyx` (Keynote, beta) one file. `html` (opf#1865) is one web page that presents
	 * the deck without a network: its slides, fonts, clips and speaker notes are inside it, and hidden slides stay reachable by a link. `mp4` is a video of the whole
	 * deck at the times it sets, recorded with a Chrome or Edge that is installed on the computer (`OPF_BROWSER` names another one). `marp`, `slidev` and `reveal` are the deck of that
	 * slide tool (Markdown, or a web page for reveal.js) with the pictures, clips and fonts it names as further files.
	 */
	format: ExportFormat;
	/**
	 * The fonts: a prepared handle (`loadFonts()` of `@openpresentation/opf-render/fonts-node`), reused across calls, or a folder or
	 * folders of `.ttf` and `.otf` files to load before the bundled pack (not recursive), or a font profile (`brand.opf-fonts.json`):
	 * the font files an app may load and what to draw when a family is missing. Omitted: the bundled open font pack.
	 */
	fonts?: FontsHandle | string | readonly string[];
	/** The catalogs the presentation's references resolve in. Omitted: core's default catalog. */
	catalogs?: readonly Catalog[];
	/** The slides to write, one-based: a number, numbers or a selection such as `"1,3-5"` (`parseSlideSelection`). Omitted: every slide that is not hidden. Not for `pptx`, `odp` and `keyx`. */
	slides?: SlideSelection;
	/** Write hidden slides too (`svg`, `png`, `pdf`). */
	includeHidden?: boolean;
	/**
	 * How slides that do not fit are split before drawing, with the same fonts. `"blocks"` (the default, LH-90): a slide of two or more
	 * sibling blocks of one kind (eight timelines, five tables) that overflows at its readability floor continues on further slides,
	 * split between whole blocks, and `continued` lists it; every other slide is drawn as written. `true`: every overflowing slide is
	 * split, as `opf paginate` does. `false`: every slide is drawn as written, overflowing or not.
	 */
	paginate?: boolean | "blocks";
	/** Pixel scale of `png` and of a raster `pdf` (0.1 to 8; 1 draws the 1280 x 720 reference slide at 1280 x 720 pixels). */
	scale?: number;
	/** `pdf`: draw each slide as a picture (`true`) instead of selectable vector text (the default). */
	raster?: boolean;
	/**
	 * `svg`: how the text is carried. `fonts` (the default) embeds the faces the slide's text uses; `system` embeds none, for a page that
	 * already has the fonts; `paths` draws the text as glyph outlines, so the file needs no font.
	 */
	text?: ExportText;
	/** `pptx`: native charts (`native`), pictures (`picture`) or opf-pptx's choice (`auto`, the default). */
	charts?: "auto" | "native" | "picture";
	/**
	 * `pptx`: diagrams as native shapes, text and connectors (`shapes`, the default) for the diagram families that passed their comparison
	 * with the preview in PowerPoint (core DIAGRAM_SHAPE_FAMILIES), the others staying pictures; or every diagram as one SVG picture (`picture`).
	 */
	diagrams?: "picture" | "shapes";
	/** `pptx`: what the file records about where media came from. */
	provenance?: "full" | "references-only" | "none";
	/** `pptx`: keep images as they are (`preserve`) or convert them for older PowerPoint (`compatible`). */
	images?: "compatible" | "preserve";
	/**
	 * `pptx`: `measured` (the default) writes each wrapped line as its own text box, so the text lays out exactly as the preview draws it.
	 * `native` opts in to whole paragraphs: a wrapped title is one Title placeholder and a text, list or bullets region one body, which
	 * PowerPoint and Keynote re-wrap when edited. What native mode cannot carry keeps measured text, with a `native-body-fallback` finding.
	 */
	bodyText?: "measured" | "native";
	/**
	 * `pptx` (SH-09, SH-18): a pyramid, matrix or cycle (a layout region's `arrangement`) as live SmartArt (`live`, the default) where PowerPoint lays it
	 * out exactly as the preview draws it, else as native shapes with a `smartart-unavailable` finding; `shapes` writes native shapes always.
	 */
	smartArt?: "live" | "shapes";
	/**
	 * `pptx`: a footer or header text with words around the slide number (`{{slide.number}} / {{deck.slideCount}}`). `live` (opf-pptx's
	 * default since RR-102) keeps the slide-number field, so PowerPoint's Insert > Header & Footer shows Slide number checked and renumbers
	 * it, but Keynote draws it as the digit alone; `static` writes the number as fixed text, so Keynote shows the words too. A text that
	 * is only `{{slide.number}}` stays a live field in both.
	 */
	slideNumbers?: "static" | "live";
	/**
	 * `pptx`: the font names the file writes. `selected` (the default) writes the families the deck chose; a viewer without one
	 * substitutes another font, and the export reports such families (`typeface-not-office-safe`). `safe` writes each Latin text
	 * family as an Office-safe family that every Windows and macOS machine has and OPF measures exactly (Arial, Georgia, Courier
	 * New, Times New Roman) and lays the text out with it, so every viewer breaks lines where the export did (`typeface-replaced`).
	 */
	typefaces?: "selected" | "safe";
	/**
	 * `pptx` (NT-09): the application the file will be read in, standing for a set of the options above, which opf-pptx owns
	 * (`readerOptions`); an option set here as well wins over the set. `powerpoint` (the default) sets none. `keynote` sets
	 * `typefaces: "safe"`, `slideNumbers: "static"` and `smartArt: "shapes"`, and writes a see-through slide background as the solid color it shows on white; `bodyText: "native"` stays an option a caller adds. What it
	 * costs a PowerPoint reader of the same file: Arial, Georgia and Courier New replace the deck's faces; slide numbers with words
	 * around them are fixed text; there is no live SmartArt.
	 */
	reader?: "powerpoint" | "keynote";
	/**
	 * `marp`, `slidev`, `reveal`: `open` (the default) puts the open font files beside the deck, `none` leaves them out.
	 * `pptx` (DD-30): `open` writes the open font faces the file names (OFL-1.1, Apache-2.0, MIT or UFL-1.0 in the OPF font policy, and
	 * embeddable by their OS/2 permissions) into it from the fonts handle, whole and unchanged, so PowerPoint shows them where they are
	 * not installed; a licensed font is never embedded. `none` (the default of this API) embeds nothing. `opf convert` embeds by default.
	 */
	embedFonts?: "none" | "open";
	/** `reveal`: where reveal.js is, such as `reveal.js/dist` for a copy beside the page, so the deck opens without a network. Omitted: version 6.0.2 from the jsDelivr network, each file checked by its hash. */
	revealPath?: string;
	/** `potx`: what becomes of the deck's slides. `none` (the default) leaves them out and opens on an empty title slide; `keep` keeps them in the template. */
	templateSlides?: "none" | "keep";
	/**
	 * `pptx`, `potx` with `templateSlides: "keep"`, `odp` and `pdf` (not `raster`): write the deck's `comments` as the comments of
	 * PowerPoint or LibreOffice, or as notes in the PDF, with their replies and resolved marks. Off by default, because a file that leaves
	 * the team should carry no review notes: the export then says how many it left out (`comments-omitted`). No other format has them.
	 */
	comments?: boolean;
	/**
	 * `pptx`: `native` (the default) writes editable shapes, text and charts. `images` writes each slide as one full-bleed PNG
	 * picture drawn like the preview (at `scale`, default 2: 2560 x 1440 for the 1280 x 720 reference slide), with the speaker
	 * notes and the slide's text as the picture's alternative text: a fidelity fallback that needs no fonts and has no editable text.
	 */
	as?: "native" | "images";
	/** `YYYY-MM-DD`, for date fields that show today's date. Nothing reads a clock: without it such a field reports `date-needs-value`. */
	date?: string;
	/** The directory a presentation's relative image paths resolve against. Omitted: no local file is read (data URIs and remote references work as the engines handle them). */
	assetDir?: string;
	/**
	 * opf#1865: pictures at https addresses are downloaded and put into the output (at most 32 MB each; no address inside a private
	 * network, no cookies or credentials). `true` downloads nothing: such a picture is drawn as its placeholder and reported.
	 */
	offline?: boolean;
	/**
	 * LH-145: read the pixels of the picture backgrounds (data URIs, `asset:` references and local files, each decoded once) so the automatic
	 * scrim under text on a picture is sized for the picture in every format: none on a dark photo under light text. Default true. `false`
	 * sizes every scrim for any picture from black to white, which is what a machine without the optional `sharp` peer draws.
	 */
	measurePictures?: boolean;
	/** `mp4`: seconds for each slide that waits for a click. Default 5. */
	clickSeconds?: number;
	/** `mp4`: pictures per second, 1 to 60. Default 30. */
	fps?: number;
	/** `mp4`: the height in pixels, 144 to 2160; the width follows the slides. Default 1080. */
	height?: number;
	/** `svg` and `png`: one zip of the slides instead of one file per slide. `html`: an offline package, a zip of the page, the deck, its media and an inventory with checksums. */
	zip?: boolean;
	/** The base name of the files (`name-1.png` for slide 1, padded to the largest slide number written; `name.pdf`). Omitted: the presentation's `filename`, else its slugified `name`, else `deck`. */
	name?: string;
}

export interface ExportFile {
	/** The file name: `options.name`, else the presentation's `filename`, else its slugified `name`, else `deck`, then `-1.png` for slide 1 and so on, padded to the largest slide number written. */
	name: string;
	/** The media type. */
	type: string;
	bytes: Uint8Array;
	/** `svg` and `png`: the slide number (one-based) and its id. */
	slide?: number;
	id?: string;
	/** `svg` and `png`: the picture's size in pixels. */
	width?: number;
	height?: number;
	/** `pdf`: the number of pages and the slide numbers they show. */
	pages?: number;
	slides?: number[];
	/** `zip`: the names of the entries. */
	entries?: string[];
}

export interface ExportFontSummary {
	pack: "office";
	substitutionPolicy: "visual";
	/** The `fonts` folder files, in load order. */
	userFonts: string[];
	substitutions: { requested: string; resolved: string; compatibility: string }[];
	scripts?: unknown;
}

/** LH-90: a slide the export continued on further slides (`paginate: "blocks"`), with one-based slide numbers. */
export interface ExportContinuedSlide {
	/** The slide in the presentation. */
	slide: number;
	/** The slides it was drawn as, in the output. */
	slides: number[];
	/** The lead kind of its blocks: each page holds whole units of a block of this kind and the blocks that follow it. */
	kind: string;
	/** How many of its blocks each of those slides holds. */
	blocks: number[];
	/** How many units (blocks of `kind`) each of those slides holds. */
	units: number[];
}

export interface ExportRun {
	files: ExportFile[];
	fonts?: ExportFontSummary;
	pagination?: { pages: unknown };
	/** The slides continued on further slides (`paginate: "blocks"`, the default); absent when none was. */
	continued?: ExportContinuedSlide[];
	pdf?: { mode: "vector" | "raster" };
	skippedHidden: number[];
	/** Set when drawing or paginating threw: the reporter holds the error finding and `files` is empty. */
	failure?: { code: string; message: string };
}

/** What a caller that has already done some of the work passes in, so the engine does not repeat it. */
export interface ExportContext {
	host: EngineHost;
	reporter: Reporter;
	renderer?: Drawing;
	pptx?: Peer<PptxModule>;
	odp?: Peer<OdpModule>;
	keyx?: Peer<KeyxModule>;
	/** Absolute font file paths already listed from the `fonts` folders. */
	userFonts?: string[];
	/** Name options as the command line does (`--slides`, `--fonts`, `--asset-dir`) in the messages of errors the engine throws. */
	flags?: boolean;
}

const invalid = (message: string) => new OPFApiError(message, "invalid-option");
const oneOf = <T extends string>(name: string, value: unknown, allowed: readonly T[]): T | undefined => {
	if (value === undefined) return undefined;
	if (typeof value !== "string" || !allowed.includes(value as T)) throw invalid(`${name} must be one of: ${allowed.join(", ")}.`);
	return value as T;
};

/** `YYYY-MM-DD` and a real calendar date, or undefined. `label` names the option in the message (`--date` for the command, `date` for the function). */
export function checkDate(value: unknown, label = "date"): string | undefined {
	if (value === undefined) return undefined;
	const text = String(value);
	const parsed = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00Z`) : undefined;
	if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) throw invalid(`${label} must be a real calendar date, YYYY-MM-DD.`);
	return text;
}

/** A scale from 0.1 to 8, 1 when absent. */
export function checkScale(value: unknown, label = "scale"): number {
	if (value === undefined) return 1;
	const scale = Number(value);
	if (typeof value === "boolean" || !Number.isFinite(scale) || scale < 0.1 || scale > 8) throw invalid(`${label} must be a number from 0.1 to 8 (1 draws the 1280 x 720 reference slide at 1280 x 720 pixels).`);
	return scale;
}

/** The 0.17 option names, which 0.18 removed without aliases (RR-74): a call that still passes one is refused, naming the new option, rather than silently drawing the default. */
const RENAMED = {
	svgFonts: "text (\"fonts\", \"system\" or \"paths\")",
	pdfMode: "raster (true for a picture PDF)",
	chartex: "charts (\"auto\", \"native\" or \"picture\")",
	imageFormat: "images",
	fontDirs: "fonts (a folder or a list of folders)",
	filename: "name",
} as const;

/** Throws `invalid-option` when `options` uses a name 0.18 renamed. */
export function checkRenamedOptions(options: object): void {
	for (const [old, replacement] of Object.entries(RENAMED)) if (old in options) throw invalid(`${old} was renamed ${replacement} in 0.18.`);
}

/** The options of a call as the engine reads them: checked, with defaults, and `fonts` split into the handle or the folders. */
export interface ResolvedExportOptions extends Omit<ExportOptions, "fonts" | "text" | "scale"> {
	format: ExportFormat;
	text: ExportText;
	scale: number;
	/** `fonts`, when it is a prepared handle. */
	fonts?: FontsHandle;
	/** `fonts`, when it names folders. */
	fontFolders: string[];
	/** `pptx` with `as: "images"`: the pixel scale of the slide pictures (`scale`, default 2). */
	pictureScale?: number;
}

const isHandle = (value: unknown): value is FontsHandle => !!value && typeof value === "object" && !Array.isArray(value);

/** Checks the options of a video, and names the first one that is set. */
export function videoOptions(options: Pick<ExportOptions, "clickSeconds" | "fps" | "height">, name: (key: string) => string = (key) => key): string | undefined {
	const limits = { clickSeconds: [0.1, 3600], fps: [1, 60], height: [144, 2160] } as const;
	const set = (Object.keys(limits) as (keyof typeof limits)[]).filter((key) => options[key] !== undefined);
	for (const key of set) {
		const value = options[key], [low, high] = limits[key];
		if (typeof value !== "number" || !(value >= low && value <= high)) throw invalid(`${name(key)} must be a number from ${low} to ${high}.`);
	}
	return set[0] && name(set[0]);
}

/** The options of a call, checked against each other. Throws `invalid-option` (an OPFApiError) for a value out of range or an option that does not apply to the format. */
export function resolveExportOptions(options: ExportOptions): ResolvedExportOptions {
	if (!options || typeof options !== "object") throw invalid("An export needs options with a format: svg, png, pdf, pptx, odp, keyx, html, mp4, marp, slidev or reveal.");
	checkRenamedOptions(options);
	const format = oneOf("format", options.format, EXPORT_FORMATS);
	if (!format) throw invalid("An export needs options.format: svg, png, pdf, pptx, odp, keyx, html, mp4, marp, slidev or reveal.");
	if (options.raster !== undefined && typeof options.raster !== "boolean") throw invalid("raster must be true or false.");
	if (options.paginate !== undefined && typeof options.paginate !== "boolean" && options.paginate !== "blocks") throw invalid('paginate must be true, false or "blocks".');
	const charts = oneOf("charts", options.charts, ["auto", "native", "picture"] as const);
	const diagrams = oneOf("diagrams", options.diagrams, ["picture", "shapes"] as const);
	const provenance = oneOf("provenance", options.provenance, ["full", "references-only", "none"] as const);
	const images = oneOf("images", options.images, ["compatible", "preserve"] as const);
	const bodyText = oneOf("bodyText", options.bodyText, ["measured", "native"] as const);
	const smartArt = oneOf("smartArt", options.smartArt, ["live", "shapes"] as const);
	const slideNumbers = oneOf("slideNumbers", options.slideNumbers, ["static", "live"] as const);
	const text = oneOf("text", options.text, EXPORT_TEXT);
	const typefaces = oneOf("typefaces", options.typefaces, ["selected", "safe"] as const);
	const reader = oneOf("reader", options.reader, ["powerpoint", "keynote"] as const);
	const as = oneOf("as", options.as, ["native", "images"] as const);
	const embedFonts = oneOf("embedFonts", options.embedFonts, ["none", "open"] as const);
	const templateSlides = oneOf("templateSlides", options.templateSlides, ["none", "keep"] as const);
	if (options.raster && format !== "pdf") throw invalid("raster applies to format pdf.");
	if ((charts !== undefined || diagrams !== undefined || provenance !== undefined || images !== undefined || bodyText !== undefined || smartArt !== undefined || slideNumbers !== undefined || typefaces !== undefined || reader !== undefined) && !isPowerPoint(format)) throw invalid("charts, diagrams, provenance, images, bodyText, smartArt, slideNumbers, typefaces and reader apply to formats pptx and potx.");
	if (embedFonts !== undefined && !isPowerPoint(format) && !isSlideTool(format)) throw invalid("embedFonts applies to formats pptx, potx, marp, slidev and reveal.");
	if (options.revealPath !== undefined && (format !== "reveal" || typeof options.revealPath !== "string" || !options.revealPath)) throw invalid("revealPath applies to format reveal: the folder or address where reveal.js is.");
	if (options.comments !== undefined && typeof options.comments !== "boolean") throw invalid("comments must be true or false.");
	if (options.comments && !takesComments(format, options)) throw invalid(`comments applies to ${COMMENT_FORMATS}: no other output has the deck's comments.`);
	if (as !== undefined && format !== "pptx") throw invalid("as applies to format pptx.");
	if (templateSlides !== undefined && format !== "potx") throw invalid("templateSlides applies to format potx.");
	// A pictures-only PPTX has no text, fonts, charts or source records: the options that shape them do not apply.
	if (as === "images" && (charts !== undefined || diagrams !== undefined || provenance !== undefined || images !== undefined || bodyText !== undefined || smartArt !== undefined || slideNumbers !== undefined || typefaces !== undefined || reader !== undefined || embedFonts !== undefined)) throw invalid("charts, diagrams, provenance, images, bodyText, smartArt, slideNumbers, typefaces, reader and embedFonts do not apply to as: \"images\", where each slide is one picture.");
	if (options.scale !== undefined && format !== "png" && format !== "pdf" && !(format === "pptx" && as === "images")) throw invalid("scale applies to format png (and raster pdf, and pptx with as: \"images\").");
	if (options.includeHidden && isPresentationFile(format)) throw invalid(`includeHidden applies to per-slide image and PDF output; the ${format.toUpperCase()} keeps a hidden slide as a hidden slide.`);
	if (options.slides !== undefined && isPresentationFile(format)) throw invalid(`slides is not available for ${format}: the whole presentation is exported.`);
	const video = videoOptions(options);
	if (video && format !== "mp4") throw invalid(`${video} applies to format mp4.`);
	if (format === "mp4" && (options.includeHidden || options.slides !== undefined)) throw invalid(`${options.includeHidden ? "includeHidden" : "slides"} is not available for mp4: the video has every slide that is not hidden.`);
	if (format === "html" && (options.includeHidden || options.slides !== undefined)) throw invalid(`${options.includeHidden ? "includeHidden" : "slides"} is not available for html: the page has the whole presentation, and a hidden slide opens only from a link to it.`);
	if (text !== undefined && format !== "svg") throw invalid("text applies to format svg.");
	if (options.zip && format !== "svg" && format !== "png" && format !== "html") throw invalid("zip applies to format svg, png and html.");
	if (options.slides !== undefined && typeof options.slides !== "string" && !(typeof options.slides === "number" && Number.isInteger(options.slides) && options.slides >= 1) && !(Array.isArray(options.slides) && options.slides.every((n) => Number.isInteger(n) && n >= 1))) throw invalid("slides must be a slide number, an array of slide numbers counted from 1, or a selection such as \"1,3-5\".");
	const scale = checkScale(options.scale);
	checkDate(options.date);
	const { fonts, ...rest } = options;
	if (fonts !== undefined && typeof fonts !== "string" && !isHandle(fonts) && !(Array.isArray(fonts) && fonts.every((folder) => typeof folder === "string"))) throw invalid("fonts must be a fonts handle (loadFonts() of @openpresentation/opf-render/fonts-node), a folder of font files or a list of folders.");
	const folders = typeof fonts === "string" ? [fonts] : Array.isArray(fonts) ? [...(fonts as readonly string[])] : [];
	return { ...rest, format, text: text ?? "fonts", scale, ...(as === "images" ? { pictureScale: options.scale === undefined ? 2 : scale } : {}), ...(isHandle(fonts) ? { fonts } : {}), fontFolders: folders };
}

const svgSize = (svg: string) => {
	const tag = /<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
	const width = Number(/\bwidth="([\d.]+)"/.exec(tag)?.[1]);
	const height = Number(/\bheight="([\d.]+)"/.exec(tag)?.[1]);
	return Number.isFinite(width) && Number.isFinite(height) ? { width, height } : {};
};
const pngSize = (bytes: Uint8Array) => (bytes.length > 24 ? { width: new DataView(bytes.buffer, bytes.byteOffset).getUint32(16), height: new DataView(bytes.buffer, bytes.byteOffset).getUint32(20) } : {});

const MEDIA = { svg: "image/svg+xml", png: "image/png", pdf: "application/pdf", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", potx: "application/vnd.openxmlformats-officedocument.presentationml.template", odp: "application/vnd.oasis.opendocument.presentation", keyx: "application/zip", zip: "application/zip", html: "text/html", mp4: "video/mp4" } as const;

/**
 * Draw a presentation that has already passed the format and references check (`ctx.reporter` holds that check's findings).
 * Diagnostics from fonts, layout, the SVG, PDF and PPTX writers are added to `ctx.reporter`. Throws an `OPFApiError` for an
 * option, a missing or old peer, a font directory or a selection that names no slide; a failure while drawing is returned in
 * `failure` after the reporter has the error finding.
 */
export async function runExport(presentation: unknown, options: ResolvedExportOptions, ctx: ExportContext): Promise<ExportRun> {
	const { format } = options;
	const { host, reporter } = ctx;
	const catalogs = options.catalogs ?? host.catalogs();
	const date = checkDate(options.date);
	const renderer = ctx.renderer ?? (await host.loadRenderer());
	const webPage = format === "html" ? await host.presenters.html() : undefined;
	const video = format === "mp4" ? await host.presenters.mp4() : undefined;
	const pptx = isPowerPoint(format) ? (ctx.pptx ?? (await host.loadPptx())) : undefined;
	const odp = format === "odp" ? (ctx.odp ?? (await host.loadOdp())) : undefined;
	const keyx = format === "keyx" ? (ctx.keyx ?? (await host.loadKeyx())) : undefined;
	const userFonts = options.fonts ? [] : (ctx.userFonts ?? (await host.listFonts(options.fontFolders, ctx.flags ? "--fonts" : "fonts")));

	const resolver = host.images(options.assetDir, reporter, ctx.flags === true);
	const iconFiles = iconsPending(presentation, { catalogs }).sources;
	await resolver.prefetch([...remoteAssetSources(presentation), ...iconFiles.filter((source) => /^https:/i.test(source))], { offline: options.offline === true, files: [...localAssetSources(presentation), ...iconFiles.filter((source) => !/^https:/i.test(source))] });
	// LH-14: the icon sets the deck names (the gallery loads each set on first use) and its icons' SVG files, read as its images are (from the
	// asset directory or downloaded above), before anything composes the deck.
	await ensureIcons(presentation, { catalogs, readSource: resolver.icon });
	// An icon whose file could not be read is drawn as if it were not there, so the export says so. opf-pptx reports its own.
	if (!isPowerPoint(format))
		for (const { path: at, value } of documentIcons(presentation)) {
			const icon = resolveIcon(presentation, value);
			if (icon.ok || icon.code !== "icon-unloaded") continue;
			const file = iconFiles.includes(String(value)) ? resolver.check(String(value))?.reason : undefined;
			reporter.add("render", { code: "icon-unloaded", path: `/${at.replaceAll(".", "/")}`, message: `The icon ${String(value)} is not drawn: its file could not be read${file ? `: ${file}` : "."}` });
		}
	// RR-59: a standalone SVG (text "fonts") carries the installed script faces its text draws; raster, PDF and PPTX read
	// them from the font files, so they skip the script data URLs. Without `fonts`, the host prepares a handle.
	const embedScripts = (format === "svg" && options.text === "fonts") || format === "html" || format === "mp4" || isSlideTool(format);
	const prepared = options.fonts ? undefined : await host.prepareFonts(renderer, presentation, userFonts, reporter, embedScripts, { catalogs, ...(date ? { date } : {}) });
	try {
		const handle: FontsHandle = options.fonts ?? (prepared as NonNullable<typeof prepared>).handle;
		if (options.fonts) {
			if (handle.registry?.fontNames) await handle.ensure?.(presentation, { renderOptions: { catalogs, ...(date ? { date } : {}) } });
			// What the handle noted for earlier decks, and while it was choosing this deck's faces, is not what this export draws.
			handle.registry?.clearSubstitutions?.();
		}
		const environment: DrawEnvironment = { reporter, catalogs, date, renderer, ...(pptx ? { pptx } : {}), ...(odp ? { odp } : {}), ...(keyx ? { keyx } : {}), ...(webPage ? { webPage } : {}), ...(video ? { video } : {}), userFonts, resolver };
		// RR-105, second line of defense: `ensure` prepares every face the deck's real-metrics composition measures (the font
		// analysis's fixpoint), but the exporters also compose with what the analysis does not see (the PPTX exporter's own
		// options, real image sizes, the picture sampler). When drawing fails only because one face was not prepared, that face
		// is prepared now and the drawing runs again, at most LATE_FACE_ROUNDS times, and each late face is reported
		// (fonts/prepared-late, info) so tests and hosts see it. Any other failure, and a face that stays unprepared, fails as before.
		const late = new Set<string>();
		for (let round = 0; ; round++) {
			const mark = reporter.mark();
			const result = await drawWith(presentation, handle, options, ctx, environment);
			const face = result.failure ? unpreparedFace(thrownBy.get(result)) : undefined;
			if (!face || round >= LATE_FACE_ROUNDS || late.has(face.key) || typeof handle.ensure !== "function" || !handle.registry?.fontNames) return result;
			late.add(face.key);
			try {
				await handle.ensure(presentation, { renderOptions: { catalogs, ...(date ? { date } : {}) }, measurementRequests: [{ text: " ", size: 16, style: face.style }] });
			} catch {
				return result;
			}
			reporter.withdrawErrors(mark);
			reporter.add(
				"fonts",
				{ code: "prepared-late", path: face.path, message: `${face.style.fontFamily} ${face.style.fontWeight}${face.style.italic ? " italic" : ""} was prepared only when the export measured it; the export ran again with it.`, fontFamily: face.style.fontFamily, fontWeight: face.style.fontWeight, italic: face.style.italic },
				"info",
			);
		}
	} finally {
		prepared?.release?.();
	}
}

/** How many faces a conversion may prepare after its fonts were ensured, one drawing each (RR-105). */
const LATE_FACE_ROUNDS = 4;
// The error a failed drawing threw, by the run that reports it (internal to runExport's late preparation).
const thrownBy = new WeakMap<ExportRun, unknown>();
const failedWith = (run: ExportRun, error: unknown): ExportRun => {
	thrownBy.set(run, error);
	return run;
};
/**
 * The face a drawing failed on because the fonts handle had not prepared it: exactly the demand loader's prepared-face error
 * (`font-unavailable`, "selected face is not prepared", naming the family, the selected weight and style), here or as a cause.
 */
function unpreparedFace(error: unknown): { key: string; path: string; style: { fontFamily: string; fontWeight: number; italic: boolean } } | undefined {
	let current = error as { code?: unknown; message?: unknown; details?: Record<string, unknown>; cause?: unknown } | undefined;
	for (let depth = 0; current && depth < 3; depth++, current = current.cause as typeof current) {
		const details = current.details;
		if (current.code !== "font-unavailable" || typeof current.message !== "string" || !current.message.startsWith("The selected face is not prepared") || !details) continue;
		const { fontFamily, fontWeight, italic, path } = details;
		if (typeof fontFamily !== "string" || !fontFamily.trim() || typeof fontWeight !== "number" || !Number.isFinite(fontWeight) || typeof italic !== "boolean") return undefined;
		return { key: JSON.stringify([fontFamily.toLowerCase(), fontWeight, italic]), path: typeof path === "string" ? path : "", style: { fontFamily, fontWeight, italic } };
	}
	return undefined;
}

interface DrawEnvironment {
	reporter: Reporter;
	catalogs: readonly Catalog[];
	date: string | undefined;
	renderer: Drawing;
	pptx?: Peer<PptxModule>;
	odp?: Peer<OdpModule>;
	keyx?: Peer<KeyxModule>;
	webPage?: Presenters["html"];
	video?: Presenters["mp4"];
	userFonts: string[];
	resolver: ImageResolver;
}

/** Text that names an SVG picture, inline or in a file. */
const SVG_PICTURE = /image\/svg\+xml|\.svg\b/i;
/**
 * opf#1989: the family for the words of an SVG picture that names fonts OPF does not hold (a logo in Arial): the deck's body font, as the
 * handle draws it, with its regular and bold faces prepared. Without it the renderer takes the first face the handle holds: only the bold
 * one in a deck of titles, and in a handle used for several decks one of a deck before, so the picture depended on what came earlier.
 */
async function pictureTextFamily(presentation: unknown, handle: FontsHandle, catalogs: readonly Catalog[]): Promise<{ defaultFontFamily?: string }> {
	if (!SVG_PICTURE.test(JSON.stringify(presentation))) return {};
	try {
		const fontFamily = resolveFontFamilies(resolveDesignRecords(presentation, 0, { catalogs }).fontScheme).body;
		const styles = [400, 700].map((fontWeight) => ({ fontFamily, fontWeight, italic: false }));
		if (handle.registry?.fontNames) await handle.ensure?.(presentation, { renderOptions: { catalogs }, measurementRequests: styles.map((style) => ({ text: " ", size: 16, style })) });
		const drawn = (handle.textMeasurement as { resolveStyle?(style: (typeof styles)[number]): { fontFamily: string } }).resolveStyle?.(styles[0] as (typeof styles)[number]);
		return drawn ? { defaultFontFamily: drawn.fontFamily } : {};
	} catch {
		return {}; // A body font without a face here: the renderer picks one.
	}
}

async function drawWith(presentation: unknown, handle: FontsHandle, options: ResolvedExportOptions, ctx: ExportContext, environment: DrawEnvironment): Promise<ExportRun> {
	const { format, scale } = options;
	const { reporter, catalogs, date, renderer, pptx, odp, keyx, userFonts, resolver } = environment;
	let deck: unknown = presentation;
	// The report's font summary, and one info finding per substituted family (kept once however often the summary is built).
	const fontSummary = (): ExportFontSummary => (reportSubstitutions(reporter, handle), {
		pack: "office",
		substitutionPolicy: "visual",
		userFonts,
		substitutions: substitutionRows(handle),
		...(handle.registry?.scriptSelection ? { scripts: handle.registry.scriptSelection } : {}),
	});

	let pagination: { pages: unknown } | undefined;
	let continued: ExportContinuedSlide[] | undefined;
	if (options.paginate === true) {
		try {
			const result = paginate(deck, { fonts: handle as Fonts, catalogs, pictureSizes: resolver.size });
			deck = result.presentation;
			pagination = { pages: result.pages };
		} catch (error) {
			reportThrown(reporter, "render", error);
			return failedWith({ files: [], fonts: fontSummary(), skippedHidden: [], failure: failureOf(error) }, error);
		}
	} else if (options.paginate !== false) {
		// LH-90: an overfull slide of block units (sibling blocks of one kind, each with the blocks after it) continues on further slides, so the preview and the PPTX draw
		// readable pages instead of overlapping bands. Each continued slide is reported, since the slide count changes.
		const source = isPowerPoint(format) ? "pptx" : isPresentationFile(format) ? format : "render";
		try {
			const result = continueOverfull(deck, { fonts: handle as Fonts, catalogs, pictureSizes: resolver.size, ...(date ? { date } : {}) });
			if (result.continued.length) {
				deck = result.presentation;
				continued = result.continued.map((entry) => ({ slide: entry.sourceSlideIndex + 1, slides: entry.slideIndices.map((index) => index + 1), kind: entry.kind, blocks: entry.blocks.map((page) => page.length), units: entry.units }));
				for (const entry of continued) {
					const units = entry.units.reduce((sum, count) => sum + count, 0);
					const blocks = entry.blocks.reduce((sum, count) => sum + count, 0);
					const held = blocks === units ? `${units} ${entry.kind} blocks` : `${units} ${entry.kind} blocks with the ${blocks - units} blocks that follow them`;
					reporter.add(source, {
						code: "slide-continued",
						path: `slides.${entry.slide - 1}`,
						slides: entry.slides,
						kind: entry.kind,
						blocks: entry.blocks,
						units: entry.units,
						message: `Slide ${entry.slide} does not fit at the readability floor, so its ${held} are drawn on ${entry.slides.length} slides (${entry.slides.join(", ")}) with ${entry.units.join(", ")} ${entry.kind} blocks per slide, never splitting one; the deck has ${entry.slides.length - 1} more slide${entry.slides.length === 2 ? "" : "s"}.`,
					});
				}
			}
		} catch (error) {
			reportThrown(reporter, source, error);
			return failedWith({ files: [], fonts: fontSummary(), skippedHidden: [], failure: failureOf(error) }, error);
		}
	}
	// Continuations can add generated labels; prepare their actual faces before drawing the final pages.
	if(deck!==presentation && handle.registry?.fontNames)await handle.ensure?.(deck,{renderOptions:{catalogs,...(date?{date}:{})}});
	// LH-145: the picture backgrounds are measured once, after pagination (which copies a slide's design), and both engines get the same sampler.
	const pictureLuminance = options.measurePictures === false ? undefined : await measurePictureBackgrounds(renderer, deck, resolver, catalogs, reporter);
	const models = await readModels(renderer, deck, resolver, options.offline === true, reporter);
	const slideCount = (deck as { slides?: unknown[] }).slides?.length ?? 0;
	// Per-slide output and PDF skip hidden slides (the presenter's sequence) unless includeHidden; slides named with `slides`
	// are exactly the slides written, hidden or not. The slide numbers in file names stay the document's own.
	const isHidden = (number: number) => (deck as { slides?: { hidden?: unknown }[] }).slides?.[number - 1]?.hidden === true;
	const everySlide = Array.from({ length: slideCount }, (_, index) => index + 1);
	const slidesLabel = ctx.flags ? "--slides" : "slides";
	const named = options.slides === undefined ? undefined : parseSlideSelection(options.slides, slideCount, slidesLabel);
	const selected = isPresentationFile(format) ? [] : named ?? (options.includeHidden ? everySlide : everySlide.filter((number) => !isHidden(number)));
	const skippedHidden = isPresentationFile(format) || named || options.includeHidden ? [] : everySlide.filter(isHidden);
	// Format/reference gating stays unchanged. Report selected chart data advisories once for drawings whose renderer does not
	// report them itself. Native PPTX already explains these adaptations through its exporter diagnostics.
	if (!isPowerPoint(format) || options.as === "images") {
		const rules = ["opf/chart-mapping-adapted", "opf/chart-series-dropped"];
		const chartCheck = validate(deck, { only: rules, catalogs });
		for (const finding of chartCheck.findings) {
			if (finding.severity !== "warning" || !rules.includes(finding.ruleId)) continue;
			const sourceIndex = /^\/slides\/(\d+)(?:\/|$)/.exec(finding.path)?.[1];
			if (!isPresentationFile(format) && (sourceIndex === undefined || !selected.includes(Number(sourceIndex) + 1))) continue;
			if (!reporter.findings.some(existing => existing.ruleId === finding.ruleId && existing.path === finding.path && existing.message === finding.message)) reporter.addFinding(finding);
		}
	}
	if (!isPresentationFile(format) && !selected.length)
		throw new OPFApiError(skippedHidden.length ? (ctx.flags ? "Every slide is hidden. Use --include-hidden to write them, or --slides to name slides." : "Every slide is hidden. Use includeHidden to write them, or slides to name slides.") : "The presentation has no slides.", skippedHidden.length ? "all-slides-hidden" : "no-slides");

	const stem = deckStemOr(options.name === undefined ? deck : { filename: options.name }, "deck");
	const run = (extra: Partial<ExportRun> & { files: ExportFile[] }): ExportRun => ({ fonts: fontSummary(), ...(pagination ? { pagination } : {}), ...(continued ? { continued } : {}), skippedHidden, ...extra });
	try {
		if (isPowerPoint(format)) {
			requirePptxOptions(pptx as NonNullable<typeof pptx>, options, ctx.flags);
			const module = (pptx as NonNullable<typeof pptx>).module;
			const pictures = options.as === "images";
			const pictureText = await pictureTextFamily(deck, handle, catalogs);
			// LH-20: a pictures-only PPTX draws each slide as the PNG preview draws it: the same renderer, fonts, image resolver and date.
			const slideRasterizer = async (picture: unknown, slide: number, size: { scale: number }) => {
				const svg = renderer.render.module.toSvg(picture, slide, { fonts: { textMeasurement: handle.textMeasurement, embeddedFonts: [] }, imageResolver: resolver.forSvg, onDiagnostic: (diagnostic: Diagnostic) => reporter.add("render", diagnostic), catalogs, ...(pictureLuminance ? { pictureLuminance } : {}), ...(models ? { models } : {}), pictureSizes: resolver.size, ...(date ? { date } : {}) });
				return new Uint8Array(await renderer.render.module.toPng(svg, { fonts: handle, scale: size.scale, ...pictureText }));
			};
			const bytes = await (format === "potx" ? templateFunction(pptx as NonNullable<typeof pptx>, "toPotx") : module.toPptx)(deck, {
				...(format === "potx" && options.templateSlides ? { slides: options.templateSlides } : {}),
				fonts: handle,
				imageResolver: resolver.forPptx,
				clipResolver: (source: string) => resolver.clip(source, { offline: options.offline }),
				// The PNG fallback of an SVG picture is drawn by the same renderer the preview uses, with the same fonts handle,
				// so SVG pictures export whichever way opf-pptx would find opf-render. A picture without text needs no faces.
				svgRasterizer: Object.assign(async (svg: string, size: { scale: number; text: boolean }) => new Uint8Array(await renderer.render.module.toPng(svg, { scale: size.scale, background: "rgba(0, 0, 0, 0)", fonts: size.text ? handle : NO_FONTS, ...pictureText })), renderer.render.module.webpToPng ? { webpToPng: renderer.render.module.webpToPng } : {}),
				onDiagnostic: (diagnostic: Diagnostic) => reporter.add("pptx", diagnostic),
				catalogs,
				...(pictureLuminance ? { pictureLuminance } : {}), ...(models ? { models } : {}), pictureSizes: resolver.size,
				// opf-pptx still names its option `chartex` and its picture choice `fallback`.
				...(options.charts ? { chartex: options.charts === "picture" ? "fallback" : options.charts } : {}),
				...(options.diagrams ? { diagrams: options.diagrams } : {}),
				...(options.provenance ? { provenance: options.provenance === "none" ? false : options.provenance } : {}),
				...(options.images ? { imageFormat: options.images } : {}),
				...(options.bodyText ? { bodyText: options.bodyText } : {}),
				...(options.smartArt ? { smartArt: options.smartArt } : {}),
				...(options.slideNumbers ? { slideNumberFields: options.slideNumbers } : {}),
				...(options.typefaces ? { typefaces: options.typefaces } : {}),
				// NT-09: opf-pptx applies the reader's set under the options above, which win.
				...(options.reader ? { reader: options.reader } : {}),
				// DD-30: the open faces the file names, from the same fonts handle the layout measured with.
				...(options.embedFonts ? { embedFonts: options.embedFonts } : {}),
				...(options.comments ? { comments: true } : {}),
				...(pictures ? { as: "images", scale: options.pictureScale, slideRasterizer } : {}),
				...(date ? { date } : {}),
			});
			// LH-28: a family that is not on every Windows and macOS machine, or that OPF measures with a look-alike, can wrap
			// differently in a viewer that substitutes it. One note per export names them and the option that avoids it.
			const typefaces = options.typefaces ?? (options.reader ? module.readerOptions?.(options.reader).typefaces : undefined);
			const unsafe = pictures || typefaces === "safe" || typeof module.typefacesNotOfficeSafe !== "function" ? [] : module.typefacesNotOfficeSafe(bytes);
			if (unsafe.length)
				reporter.add(
					"pptx",
					{
						code: "typeface-not-office-safe",
						path: "",
						families: unsafe,
						// The sentence is opf-pptx's (the MCP viewer shows the same one); an opf-pptx that predates it gets a short form.
						message: module.typefacesNotOfficeSafeMessage?.(unsafe) ?? `The ${format.toUpperCase()} names ${unsafe.join(", ")}, which a viewer's PowerPoint may not have.`,
					},
					"info",
				);
			return run({ files: [{ name: `${stem}.${format}`, type: MEDIA[format], bytes }], skippedHidden: [] });
		}

		if (format === "odp" || format === "keyx") {
			const save = format === "odp" ? (odp as NonNullable<typeof odp>).module.toOdp : (keyx as NonNullable<typeof keyx>).module.toKeyx;
			const bytes = await save(deck, {
				fonts: handle,
				imageResolver: resolver.forSvg,
				clipResolver: (source: string) => resolver.clip(source, { offline: options.offline }),
				// The parts of a slide that the format has no object for are drawn by the renderer the preview uses.
				rasterize: async (svg: string) => new Uint8Array(await renderer.render.module.toPng(svg, { scale: 2, background: "rgba(0, 0, 0, 0)", fonts: handle })),
				onDiagnostic: (diagnostic: Diagnostic) => reporter.add(format, diagnostic),
				...(options.comments ? { comments: true } : {}),
				catalogs,
				...(pictureLuminance ? { pictureLuminance } : {}), ...(models ? { models } : {}), pictureSizes: resolver.size,
				...(date ? { date } : {}),
			});
			return run({ files: [{ name: `${stem}.${format}`, type: MEDIA[format], bytes }], skippedHidden: [] });
		}

		if (isSlideTool(format)) {
			const files = await (await import("./slide-tools.js")).writeSlideTool(deck, {
				format, stem, renderer, reporter,
				drawing: { fonts: handle, imageResolver: resolver.forSvg, onDiagnostic: (diagnostic: Diagnostic) => reporter.add("render", diagnostic), catalogs, ...(pictureLuminance ? { pictureLuminance } : {}), ...(models ? { models } : {}), pictureSizes: resolver.size, ...(date ? { date } : {}) },
				clip: (source: string) => resolver.clip(source, { offline: options.offline }),
				embedFonts: options.embedFonts !== "none",
				...(options.revealPath === undefined ? {} : { revealPath: options.revealPath }),
			});
			return run({ files, skippedHidden: [] });
		}

		if (format === "html" || format === "mp4") {
			const unwritten = omittedComments(presentation, format);
			if (unwritten) reporter.add(format, unwritten);
			const shared = {
				// The page splits an overfull slide itself, into steps of that slide; a deck that was paginated is drawn as it is.
				presentation: options.paginate === true ? deck : presentation, continuation: options.paginate !== true && options.paginate !== false,
				stem, catalogs, ...(date ? { date } : {}),
				fonts: { textMeasurement: handle.textMeasurement, embeddedFonts: embeddedFor(handle), subsets: handle.subsets },
				renderOptions: { imageResolver: resolver.forSvg, ...(pictureLuminance ? { pictureLuminance } : {}), ...(models ? { models } : {}), pictureSizes: resolver.size, onDiagnostic: (diagnostic: Diagnostic) => reporter.add("render", diagnostic) },
				clip: (source: string) => resolver.clip(source, { offline: options.offline === true }),
				report: (diagnostic: Diagnostic) => reporter.add(format, diagnostic),
			};
			if (format === "mp4") return run({ files: [await (environment.video as Presenters["mp4"])({ ...shared, clickSeconds: options.clickSeconds ?? 5, ...(options.fps === undefined ? {} : { fps: options.fps }), ...(options.height === undefined ? {} : { height: options.height }) })] });
			return run({ files: [await (environment.webPage as Presenters["html"])({ ...shared, zip: options.zip === true, pictures: [...localAssetSources(presentation), ...remoteAssetSources(presentation)], picture: resolver.picture })] });
		}

		// One fonts handle for every call: layout and SVG read its measurement and the faces to embed, PNG and PDF its font files.
		// `text: "paths"` draws the glyph outlines from the handle itself (the renderer needs the whole handle), so it lists no faces;
		// `text: "system"` embeds none. The default embeds the faces the slide's text uses.
		const embedded = format === "svg" ? embeddedFor(handle, options.text) : [];
		const svgOptions = {
			fonts: options.text === "paths" && format === "svg" ? handle : { textMeasurement: handle.textMeasurement, embeddedFonts: embedded },
			...(format === "svg" && options.text !== "fonts" ? { text: options.text } : {}),
			imageResolver: resolver.forSvg,
			onDiagnostic: (diagnostic: Diagnostic) => reporter.add("render", diagnostic),
			catalogs,
			...(pictureLuminance ? { pictureLuminance } : {}), ...(models ? { models } : {}), pictureSizes: resolver.size,
			...(date ? { date } : {}),
		};
		const svgs: { slide: number; id: string | undefined; svg: string }[] = [];
		for (const number of selected) {
			const svg = renderer.render.module.toSvg(deck, number, svgOptions);
			svgs.push({ slide: number, id: (deck as { slides: { id?: string }[] }).slides[number - 1]?.id, svg });
		}
		// Padded to the width of the largest slide number written (`deck-1.png` for a short deck, `deck-01.png` from ten slides).
		const largest = Math.max(...selected);
		const name = (slide: number, extension: string) => `${stem}-${padNumber(slide, largest)}.${extension}`;

		if (format === "pdf") {
			const mode = options.raster ? "raster" : "vector";
			const title = deckNames(deck).name;
			const notes = options.comments ? pageComments(deck, selected, renderer, svgOptions) : undefined;
			const left = omittedComments(deck, format, notes?.left);
			if (left) reporter.add("pdf", left);
			const bytes = await renderer.render.module.toPdf(
				svgs.map((item) => item.svg),
				{ fonts: handle, scale, ...(await pictureTextFamily(deck, handle, catalogs)), ...(notes?.comments.some((page) => page.length) ? { comments: notes.comments } : {}), ...(options.raster ? { raster: true } : {}), ...(mode === "vector" && title ? { metadata: { title } } : {}), onDiagnostic: (diagnostic: Diagnostic) => reporter.add("pdf", diagnostic) },
			);
			return run({ files: [{ name: `${stem}.pdf`, type: MEDIA.pdf, bytes, pages: svgs.length, slides: selected }], pdf: { mode } });
		}

		// svg or png: one file per slide, or one zip.
		const unwritten = omittedComments(deck, format);
		if (unwritten) reporter.add("render", unwritten);
		const items: ExportFile[] = [];
		// All slides in one call, so the renderer draws several at a time.
		const pngs = format === "png" ? await renderer.render.module.toPng(svgs.map((item) => item.svg), { fonts: handle, scale, ...(await pictureTextFamily(deck, handle, catalogs)) }) : [];
		for (const [index, item] of svgs.entries()) {
			if (format === "svg") {
				const bytes = new TextEncoder().encode(item.svg);
				items.push({ name: name(item.slide, "svg"), type: MEDIA.svg, bytes, slide: item.slide, ...(item.id === undefined ? {} : { id: item.id }), ...svgSize(item.svg) });
			} else {
				const bytes = pngs[index] as Uint8Array;
				items.push({ name: name(item.slide, "png"), type: MEDIA.png, bytes, slide: item.slide, ...(item.id === undefined ? {} : { id: item.id }), ...pngSize(bytes) });
			}
		}
		if (options.zip) {
			const bytes = createZip(items.map((item) => ({ name: item.name, bytes: item.bytes })));
			return run({ files: [{ name: `${stem}.zip`, type: MEDIA.zip, bytes, entries: items.map((item) => item.name) }] });
		}
		return run({ files: items });
	} catch (error) {
		if (error instanceof OPFApiError) throw error;
		// A converter or font package the renderer loads lazily is not installed: the same error as a missing peer, not a drawing failure.
		const missing = missingPeerFrom(error);
		if (missing) throw missing;
		reportThrown(reporter, isPowerPoint(format) ? "pptx" : isPresentationFile(format) ? format : "render", error);
		return failedWith({ files: [], fonts: fontSummary(), ...(pagination ? { pagination } : {}), skippedHidden: [], failure: failureOf(error) }, error);
	}
}

/**
 * LH-145: the sampler of the deck's picture backgrounds, or undefined when the renderer predates it or nothing could be measured (every
 * scrim is then sized for any picture). A picture it cannot decode is reported once, as a note.
 */
async function measurePictureBackgrounds(renderer: Drawing, deck: unknown, resolver: DrawEnvironment["resolver"], catalogs: readonly Catalog[], reporter: Reporter): Promise<((src: string) => unknown) | undefined> {
	const measure = renderer.render.module.measurePictures;
	if (typeof measure !== "function") return undefined;
	try {
		const sampler = (await measure.call(renderer.render.module, deck, { imageResolver: resolver.forMeasure, catalogs, onDiagnostic: (diagnostic: Diagnostic) => reporter.add("render", diagnostic, "info") })) as ((src: string) => unknown) & { measured?: number };
		return sampler.measured ? sampler : undefined;
	} catch (error) {
		reporter.add("render", { code: "picture-not-measured", path: "", message: `The pictures could not be measured, so every scrim is sized for any picture: ${error instanceof Error ? error.message : String(error)}` }, "info");
		return undefined;
	}
}

/** The deck's 3D models, read for the still pictures (and the PowerPoint models) of every drawing; undefined for a deck without one. */
async function readModels(renderer: Drawing, deck: unknown, resolver: DrawEnvironment["resolver"], offline: boolean, reporter: Reporter): Promise<unknown> {
	const prepare = renderer.render.module.prepareModels;
	if (typeof prepare !== "function") return undefined;
	try { return await prepare.call(renderer.render.module, deck, { read: (source: string) => resolver.clip(source, { offline, what: "3D model" }) }); }
	catch (error) {
		const missing = missingPeerFrom(error);
		if (missing) throw missing;
		reporter.add("render", { code: "model-not-drawn", path: "", message: `The 3D models could not be read: ${error instanceof Error ? error.message : String(error)}` });
		return undefined;
	}
}

const failureOf = (error: unknown) => {
	const failure = error as { code?: unknown; message?: string };
	return { code: typeof failure?.code === "string" ? failure.code : "failed", message: failure?.message ?? String(error) };
};

export const VERSIONS = (renderer: Drawing, pptx?: Peer<PptxModule>, odp?: Peer<OdpModule>, keyx?: Peer<KeyxModule>) => ({
	renderer: { package: RENDER_PACKAGE, version: renderer.render.version },
	...(pptx ? { pptx: { package: PPTX_PACKAGE, version: pptx.version } } : {}),
	...(odp ? { odp: { package: ODP_PACKAGE, version: odp.version } } : {}),
	...(keyx ? { keyx: { package: KEYX_PACKAGE, version: keyx.version } } : {}),
});
