// Measured pagination for `opf paginate` (RR-75): the page breaks `convert` with `paginate: true` chooses, with the same fonts
// (opf-render's office pack, prepared once per process and shared, plus any `fonts` folders). Without opf-render or its font
// packages the command still paginates with core's portable estimate and says so (`layout: "estimated"`, and the reason).
import { type Catalog, type Fonts, type PresentationPaginationResult, paginate } from "../core.js";
import { OPFApiError } from "../api-errors.js";
import { defaultCatalogs } from "./catalogs.js";
import { leaseSharedFonts, listFontDirectories, prepareFonts } from "./fonts.js";
import { type FontReportRow, type Renderer, loadFontProfile, loadRenderer, missingPeerFrom } from "./peers.js";
import { isRendererValidationFailure } from "./validation-fonts.js";
import type { Reporter } from "../engine/reporter.js";

export interface PaginateDeckOptions {
	/** Folders of `.ttf` and `.otf` files, loaded before the bundled pack (as `--fonts`). They need opf-render. */
	fontFolders?: readonly string[];
	catalogs?: readonly Catalog[];
	/** Receives the font diagnostics. */
	reporter: Reporter;
	/** Name options as the command's flags in messages. */
	flags?: boolean;
}

export interface PaginatedDeck {
	result: PresentationPaginationResult;
	/** Why the layout is estimated: the missing or too old peer (`peer-not-installed`, `peer-too-old`) that measuring needs. */
	estimated?: OPFApiError;
}

/**
 * Paginate with measured text when opf-render and its fonts load, else with core's estimate (and `estimated` saying why). With
 * `fontFolders` the fonts are required, so a missing renderer throws. Throws `OPFPaginationError` when content cannot fit.
 */
export async function paginateDeck(deck: unknown, options: PaginateDeckOptions): Promise<PaginatedDeck> {
	const catalogs = options.catalogs ?? defaultCatalogs();
	const measuring = await measuringFonts(deck, options);
	try {
		return { result: paginate(deck, { ...(measuring.fonts ? { fonts: measuring.fonts } : {}), catalogs }), ...(measuring.estimated ? { estimated: measuring.estimated } : {}) };
	} finally {
		measuring.release();
	}
}

export interface MeasuringFontsOptions {
	/** Catalogs used by the same composition the fonts prepare. */
	catalogs?: readonly Catalog[];
	/** Folders of `.ttf` and `.otf` files, loaded before the bundled pack (as `--fonts`). They need opf-render. */
	fontFolders?: readonly string[];
	/** Receives the font diagnostics. */
	reporter: Reporter;
	/** Name options as the command's flags in messages. */
	flags?: boolean;
	/** CLI/MCP validation only: defer a genuine renderer format refusal to the caller's source-aware validator. */
	reportInvalidDocument?: boolean;
}

export interface MeasuringFonts {
	/** The fonts `opf convert` draws `deck` with; absent for an estimate or a rejected format. */
	fonts?: Fonts;
	/**
	 * Why there are no fonts: the missing or too old peer (`peer-not-installed`, `peer-too-old`) that measuring needs. A font package
	 * the deck's faces need is one too: its `details` then have `packages`, `faces` and `install` (see `missingFontPackages`).
	 */
	estimated?: OPFApiError;
	/** A real renderer format refusal; the caller must still validate the original source and return its report. */
	invalidDocument?: true;
	/** opf#1971: per font and style, what the deck asked for and what is drawn. Draws the deck once; call it before `release`. */
	report?(): Promise<FontReportRow[]>;
	/** Returns a shared handle; call it when the measurement is done. */
	release(): void;
}

/**
 * The fonts the CLI measures a deck with (`opf paginate`, `opf validate`; WI-1, P24): opf-render's office pack, prepared once per
 * process and shared, plus any `fontFolders`, as `opf convert` draws. Without opf-render (or with one too old) the result has no
 * fonts and says why in `estimated`. With `fontFolders` the fonts are required, so a missing renderer throws.
 */
export async function measuringFonts(deck: unknown, options: MeasuringFontsOptions): Promise<MeasuringFonts> {
	const folders = options.fontFolders ?? [];
	let renderer: Renderer | undefined;
	try {
		renderer = await loadRenderer();
		const userFonts = await listFontDirectories([...folders], options.flags ? "--fonts" : "fonts");
		const catalogs = options.catalogs ?? defaultCatalogs();
		const lease = await leaseSharedFonts(renderer, deck, userFonts, options.reporter, false, { catalogs });
		const prepared = lease ?? (await prepareFonts(renderer, deck, userFonts, options.reporter, false, { catalogs }));
		const { handle } = prepared, aliases = "aliases" in prepared ? prepared.aliases : {};
		return { fonts: handle as Fonts, report: async () => (await loadFontProfile()).fontReport(deck, { fonts: handle, catalogs, aliases }), release: () => lease?.release() };
	} catch (error) {
		if (options.reportInvalidDocument && isRendererValidationFailure(error, renderer?.render.module.OPFRenderError)) return { invalidDocument: true, release: () => {} };
		if (error instanceof OPFApiError && (error.code === "peer-not-installed" || error.code === "peer-too-old") && !folders.length) return { estimated: error, release: () => {} };
		// A font package a face of the deck needs (Cousine for Consolas) that is not installed, raised while the shared handle loads
		// the deck's faces: the text cannot be measured with the face convert would draw, so it is estimated, as without opf-render,
		// rather than measured with another face.
		const fontPackage = !folders.length && !(error instanceof OPFApiError) ? missingFontPackagesError(error) : undefined;
		if (fontPackage) return { estimated: fontPackage, release: () => {} };
		throw error;
	}
}

/** The `peer-not-installed` error of a renderer font error that names the font packages it needs (`details.packages`), else undefined. */
function missingFontPackagesError(error: unknown): OPFApiError | undefined {
	const mapped = missingPeerFrom(error);
	return mapped?.code === "peer-not-installed" && Array.isArray(mapped.details?.packages) ? mapped : undefined;
}

/** The font packages a measurement found missing: from `estimated` when it is a font package error, else undefined. */
export function missingFontPackages(estimated: OPFApiError | undefined): { packages: string[]; faces: string[]; install?: string } | undefined {
	const details = estimated?.details as { packages?: unknown; faces?: unknown; install?: unknown } | undefined;
	if (!details || !Array.isArray(details.packages)) return undefined;
	return {
		packages: details.packages.filter((name): name is string => typeof name === "string"),
		faces: Array.isArray(details.faces) ? details.faces.filter((name): name is string => typeof name === "string") : [],
		...(typeof details.install === "string" ? { install: details.install } : {}),
	};
}
