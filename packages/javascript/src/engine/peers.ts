// What the engine reads of opf-render, opf-pptx and opf-odp, whoever loads them: Node finds the installed packages (../node/peers.ts), a browser
// or a worker is given the modules (./memory.ts).
import { OPFApiError } from "../api-errors.js";

export const RENDER_PACKAGE = "@openpresentation/opf-render";
export const PPTX_PACKAGE = "@openpresentation/opf-pptx";
export const ODP_PACKAGE = "@openpresentation/opf-odp";
export const KEYX_PACKAGE = "@openpresentation/opf-keyx";
/** The first opf-pptx that reads `bodyText` and `slideNumberFields`. An older one would ignore them silently. */
export const PPTX_TEXT_OPTIONS_FROM = "0.22.0";

const numbers = (version: string) => version.replace(/[-+].*$/, "").split(".").map((part) => Number.parseInt(part, 10) || 0);
/** True when `version` is `minimum` or later (release numbers only; a prerelease counts as its release). */
export function atLeast(version: string, minimum: string): boolean {
	const [a, b] = [numbers(version), numbers(minimum)];
	for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
	return true;
}

/** Refuse `bodyText: "native"` and `slideNumbers` on an opf-pptx that predates them: it would write the default and say nothing. */
export function requirePptxOptions(pptx: Peer<unknown>, options: { bodyText?: string; slideNumbers?: string; typefaces?: string; reader?: string; as?: string }, flags = false) {
	const asked = [options.bodyText === "native" ? (flags ? "--body-text native" : "bodyText: \"native\"") : undefined, options.slideNumbers ? (flags ? "--slide-numbers" : "slideNumbers") : undefined].filter(Boolean);
	if (asked.length && pptx.version !== "unknown" && !atLeast(pptx.version, PPTX_TEXT_OPTIONS_FROM))
		throw new OPFApiError(`${asked.join(" and ")} needs ${pptx.name}@${PPTX_TEXT_OPTIONS_FROM} or later; ${pptx.version} is installed and would ignore it.`, "peer-too-old", { details: { package: pptx.name } });
	// LH-28 and LH-20: the opf-pptx that reads `typefaces` and `as` is the one that exports typefacesNotOfficeSafe.
	const newer = [options.typefaces === "safe" ? (flags ? "--typefaces safe" : "typefaces: \"safe\"") : undefined, options.as === "images" ? (flags ? "--as images" : "as: \"images\"") : undefined].filter(Boolean);
	if (newer.length && typeof (pptx.module as Partial<PptxModule> | undefined)?.typefacesNotOfficeSafe !== "function")
		throw new OPFApiError(`${newer.join(" and ")} needs a newer ${pptx.name}; ${pptx.version} is installed and would ignore it.`, "peer-too-old", { details: { package: pptx.name } });
	// NT-09: the opf-pptx that reads `reader` is the one that exports readerOptions.
	if (options.reader !== undefined && typeof (pptx.module as Partial<PptxModule> | undefined)?.readerOptions !== "function")
		throw new OPFApiError(`${flags ? `--reader ${options.reader}` : `reader: "${options.reader}"`} needs a newer ${pptx.name}; ${pptx.version} is installed and would ignore it.`, "peer-too-old", { details: { package: pptx.name } });
}

/** The template function of opf-pptx, which releases before 0.40 lack. */
export function templateFunction<K extends "toPotx" | "fromPotx">({ module, version, name }: Peer<PptxModule>, which: K): NonNullable<PptxModule[K]> {
	const found = module[which];
	if (typeof found !== "function") throw new OPFApiError(`${name}@${version} does not provide ${which}, which PowerPoint templates need. Update ${name} to 0.40.0 or later.`, "peer-too-old", { details: { package: name } });
	return found as NonNullable<PptxModule[K]>;
}

export interface Diagnostic {
	code: string;
	path?: string;
	message: string;
	[detail: string]: unknown;
}
export interface EmbeddedFace {
	family: string;
	weight: number;
	italic?: boolean;
	dataUrl: string;
}
/** What the renderer's deck-level functions read from `{ fonts }` (opf-render `RenderFonts`). */
export interface RenderFonts {
	textMeasurement?: unknown;
	embeddedFonts?: readonly EmbeddedFace[];
	fontFiles?: readonly string[];
	useBundledFonts?: boolean;
	loadSystemFonts?: boolean;
}
export interface FontRegistry {
	/** Private demand-loader metadata capability; role names require no font bytes. */
	fontNames?: { resolveFont?(style: { fontFamily: string; fontWeight?: number; italic?: boolean }): { resolvedWeight?: number; substitute?: boolean } };
	/** Forget the substitutions noted so far. */
	clearSubstitutions?(): void;
	scriptSelection?: { detected: string[]; scripts: string[]; unavailable: string[]; packages?: string[]; notInstalled?: string[]; uncovered?: string[] };
}
/** The handle `loadFonts()` of opf-render `/fonts-node` returns: pass it as `{ fonts }` to every deck-level call. */
export interface FontsHandle extends RenderFonts {
	textMeasurement: unknown;
	embeddedFonts: EmbeddedFace[];
	fontFiles: string[];
	useBundledFonts: false;
	loadSystemFonts: false;
	registry: FontRegistry;
	/** The font subsetter, where its optional package is installed. */
	subsets?: unknown;
	/** Present on current handles; prepare newly used faces after document edits or pagination. */
	ensure?(presentation: unknown, options?: Record<string, unknown>): Promise<unknown>;
	/** `licenseClass` is the requested family's row in the font policy (`proprietary-standard`, `open`), when it has one. */
	substitutions: { requestedFamily: string; resolvedFamily: string; compatibility: string; substitute: boolean; path?: string; requestedWeight?: number; italic?: boolean; licenseClass?: string }[];
}
/** The engines of opf-render 0.18 (RR-73). Slides count from 1; a number gives one SVG, a selection a list. */
export interface RenderModule {
	/** Optional on older renderers; recognize only their actual structured validation exception. */
	OPFRenderError?: new (code: string, message: string, details?: Record<string, unknown>) => Error & { code: string; details: Record<string, unknown> };
	/** One slide of the deck as SVG; slides count from 1. */
	toSvg(presentation: unknown, slide: number, options?: Record<string, unknown>): string;
	/** One slide with the places of its parts, and the deck as it is drawn: what a Marp, Slidev or reveal.js deck is written from. */
	drawSlide?(presentation: unknown, slide: number, options?: Record<string, unknown>): unknown;
	resolvePresentation?(presentation: unknown, options?: Record<string, unknown>, select?: { slides?: number[] }): unknown;
	/** One SVG slide as PNG. */
	toPng(svg: string, options?: Record<string, unknown>): Promise<Uint8Array>;
	toPng(svgs: string[], options?: Record<string, unknown>): Promise<Uint8Array[]>;
	/** SVG slides as one PDF, a page each. */
	toPdf(svgs: string[], options?: Record<string, unknown>): Promise<Uint8Array>;
	/** LH-145: the luminance sampler of the deck's picture backgrounds (`pictureLuminance`). Absent from releases before LH-145. */
	measurePictures?(presentation: unknown, options?: Record<string, unknown>): Promise<(src: string) => unknown>;
	prepareModels?(presentation: unknown, options?: Record<string, unknown>): Promise<unknown>;
	/** CE-02: reads a WebP picture for the PowerPoint file where the host has no decoder of its own (an edge server). */
	webpToPng?(bytes: Uint8Array): Uint8Array;
}
export interface FontsNodeModule {
	loadFonts(options?: Record<string, unknown>): Promise<FontsHandle>;
}
/** One font and style a deck asked for, and the face its text was drawn with (opf-render `FontReportRow`). */
export interface FontReportRow {
	chosen: string;
	weight: number;
	italic: boolean;
	drawn: string;
	drawnWeight: number;
	drawnItalic: boolean;
	how: "own" | "nearest" | "alias" | "replacement" | "fallback";
	compatibility: string;
	slides: number[];
}
/** opf#1971: what core reads of opf-render `/font-profile`. */
export interface FontProfileModule {
	readFontProfile(source: unknown): { faces: readonly { file: string }[] };
	fontProfileOptions(source: unknown, options: { read(file: string): Promise<Uint8Array | null> }): Promise<{ faces: { data: Uint8Array; family?: string; weight?: number; italic?: boolean }[]; aliases: Record<string, string>; substitutionPolicy: string; fallbackFamily?: string }>;
	fontReport(deck: unknown, options: Record<string, unknown>): FontReportRow[];
}
export interface PptxModule {
	toPptx(presentation: unknown, options?: Record<string, unknown>): Promise<Uint8Array>;
	/** The deck's design as a template (`.potx`), and a deck that starts from one. Absent from releases before 0.40. */
	toPotx?(presentation: unknown, options?: Record<string, unknown>): Promise<Uint8Array>;
	fromPotx?(input: Uint8Array, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
	/** Without `signals` the presentation itself; with `signals: true`, `{ presentation, signals }`. */
	fromPptx(input: Uint8Array, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
	/** LH-28: the Latin text typefaces of a PPTX that are not Office-safe. Absent from releases before LH-28. */
	typefacesNotOfficeSafe?(input: Uint8Array): string[];
	/** The note's sentence for those families; shared with the MCP viewer. Absent from releases before it. */
	typefacesNotOfficeSafeMessage?(families: readonly string[]): string | undefined;
	/** NT-09: the opf-pptx options a `reader` stands for. Absent from releases before NT-09. */
	readerOptions?(reader: string): { typefaces?: string; slideNumberFields?: string; smartArt?: string; bodyText?: string };
}
export interface OdpModule {
	toOdp(presentation: unknown, options?: Record<string, unknown>): Promise<Uint8Array>;
	fromOdp(input: Uint8Array, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
}
export interface KeyxModule {
	toKeyx(presentation: unknown, options?: Record<string, unknown>): Promise<Uint8Array>;
	fromKeyx(input: Uint8Array, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
}
export interface Peer<T> {
	module: T;
	version: string;
	name: string;
}

/**
 * The missing-peer error for a renderer failure that says a package it loads lazily is absent (RR-63): `converter-missing` (pdf-lib,
 * resvg-napi, sharp) or `font-resource-unavailable` naming font packages. The renderer's message, with its install command, is kept;
 * `details` has `package` (or `packages`), `range`, `install` and `purpose` where the renderer gave them. A converter that is installed but
 * did not load is `peer-load-failed`. Undefined for any other error.
 */
export function missingPeerFrom(error: unknown): OPFApiError | undefined {
	let current = error as { code?: unknown; message?: string; details?: Record<string, unknown>; cause?: unknown } | undefined;
	for (let depth = 0; current && typeof current === "object" && depth < 4; depth++, current = current.cause as typeof current) {
		const details = current.details ?? {};
		const fontPackages = current.code === "font-resource-unavailable" && (Array.isArray(details.packages) || typeof details.package === "string");
		if (current.code !== "converter-missing" && !fontPackages) continue;
		const kept = Object.fromEntries(["package", "packages", "faces", "range", "install", "purpose"].filter((key) => details[key] !== undefined).map((key) => [key, details[key]]));
		return new OPFApiError(current.message ?? String(current.code), details.installed === true ? "peer-load-failed" : "peer-not-installed", { details: kept, cause: error });
	}
	return undefined;
}

/** The drawing engine. */
export interface Drawing {
	render: Peer<RenderModule>;
}
