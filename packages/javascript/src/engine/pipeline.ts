// The checked export and import of the engine: `convert` and `open` (conversion.ts) chain them with reading and writing
// files. They throw `OPFApiError`; the public functions turn it into `OPFExportError` or `OPFImportError`.
import { type Catalog, type Finding, type Presentation, type ValidateOptions, type ValidationReport, validate } from "../core.js";
import { ensureIcons } from "../icons.js";
import { expandPictures } from "../pictures.js";
import { importFormatOfBytes, runImport, runKeyxImport, runOdpImport } from "./pptx-import.js";
import { OPFApiError } from "../api-errors.js";
import { type ExportContinuedSlide, type ExportFile, type ExportFontSummary, type ExportOptions, type ResolvedExportOptions, VERSIONS, isPowerPoint, resolveExportOptions, runExport } from "./export.js";
import type { EngineHost } from "./host.js";
import { type Drawing, KEYX_PACKAGE, type KeyxModule, ODP_PACKAGE, type OdpModule, PPTX_PACKAGE, type Peer, type PptxModule } from "./peers.js";
import { type SlideToolFormat, isSlideTool } from "./slide-tool-names.js";
import { Reporter } from "./reporter.js";

/** The check a presentation passes before it is exported or after it is imported: format and references, so a contrast warning never blocks a write. */
export const checkOptions = (catalogs: readonly Catalog[]): ValidateOptions => ({ only: ["format", "references"], catalogs });

export const firstError = (findings: readonly Finding[]) => {
	const first = findings.find((found) => found.severity === "error");
	return first ? `${first.message} [${first.ruleId}]` : "see findings.";
};

export interface ExportResult {
	/** The files, in slide order: one per slide for `svg` and `png`, otherwise one. */
	files: ExportFile[];
	/** The findings of the format and references check (warnings and notes; errors throw) and the diagnostics of the engines: fonts, layout, SVG, PDF, PPTX, ODP and KEYX, each with a `render/`, `pptx/`, `odp/`, `keyx/`, `pdf/`, `fonts/` or `cli/` rule prefix. */
	findings: Finding[];
	/** The bundled fonts and font files used, and the substitutions made. */
	fonts: ExportFontSummary;
	/** Slide numbers left out because they are hidden (`svg`, `png`, `pdf` without `includeHidden` or `slides`). */
	skippedHidden: number[];
	/** With `paginate`: the pages the slides were split into. */
	pagination?: { pages: unknown };
	/** With `paginate: "blocks"` (the default): each slide that was continued on further slides (LH-90), with one-based slide numbers. */
	continued?: ExportContinuedSlide[];
	/** `pdf`: the mode used. */
	pdf?: { mode: "vector" | "raster" };
	/** The engines that drew the files. */
	renderer: { package: string; version: string };
	pptx?: { package: string; version: string };
	odp?: { package: string; version: string };
	keyx?: { package: string; version: string };
}

export interface ImportOptions {
	/** The catalogs the imported presentation's references resolve in. Omitted: core's default catalog. */
	catalogs?: readonly Catalog[];
	/** Also return the raw per-shape layout and style signals of the file (`signals`). */
	signals?: boolean;
	/** A PowerPoint template: `keep` its own sample slides. Default `none`: the deck starts with an empty title slide. */
	templateSlides?: "none" | "keep";
}

export interface ImportResult {
	/** The presentation. It passed the format and references check. */
	presentation: Presentation;
	/** What the conversion could not keep or had to change, and the findings of the check. */
	findings: Finding[];
	/** With `signals: true`. */
	signals?: { version?: number };
	/** The importer that read the file: `pptx` for a PowerPoint file, `odp` for an OpenDocument presentation, `keyx` for a Keynote Interchange Format file. */
	pptx?: { package: string; version: string };
	odp?: { package: string; version: string };
	keyx?: { package: string; version: string };
}

/** An export whose options are checked and whose engines and font files are loaded, before any document is read. */
export interface PreparedExport {
	options: ResolvedExportOptions;
	renderer: Drawing;
	pptx?: Peer<PptxModule>;
	odp?: Peer<OdpModule>;
	keyx?: Peer<KeyxModule>;
	userFonts: string[];
	/** Name options as the command's flags (`--slides`, `--fonts`, `--asset-dir`) in messages. */
	flags: boolean;
	host: EngineHost;
}

/** Check the options, then load the engines and list the font directories, so a missing install is reported before the document is looked at. */
export async function prepareExport(host: EngineHost, options: ExportOptions, flags = false): Promise<PreparedExport> {
	const resolved = resolveExportOptions(options);
	const renderer = await host.loadRenderer();
	const pptx = isPowerPoint(resolved.format) ? await host.loadPptx() : undefined;
	const odp = resolved.format === "odp" ? await host.loadOdp() : undefined;
	const keyx = resolved.format === "keyx" ? await host.loadKeyx() : undefined;
	const userFonts = resolved.fonts ? [] : await host.listFonts(resolved.fontFolders, flags ? "--fonts" : "fonts");
	return { options: resolved, renderer, ...(pptx ? { pptx } : {}), ...(odp ? { odp } : {}), ...(keyx ? { keyx } : {}), userFonts, flags, host };
}

/**
 * Draw a presentation. Without `checked` it is checked first (`invalid-presentation` when it fails); with `checked`, the findings
 * of a check already made (located in the text it was read from, or the findings of an import) start the report instead.
 */
export async function runPreparedExport(prepared: PreparedExport, presentation: Presentation, checked?: readonly Finding[]): Promise<ExportResult> {
	let initial = checked;
	const catalogs = prepared.options.catalogs ?? prepared.host.catalogs();
	// The pictures of libraries the deck names become its assets, so the check and the engines read them as they read any asset.
	const pictures = await expandPictures(presentation, { catalogs });
	presentation = pictures.document;
	// LH-14: the icon sets the deck names load before its check, so validate reports an unknown icon name.
	await ensureIcons(presentation, { catalogs });
	if (!initial) {
		const check = validate(presentation, checkOptions(catalogs));
		if (!check.valid) throw new OPFApiError(`The presentation is not valid OPF: ${firstError(check.findings)}`, "invalid-presentation", { findings: check.findings });
		initial = check.findings;
	}
	const reporter = new Reporter(initial);
	// opf-pptx reports its own.
	if (!isPowerPoint(prepared.options.format)) reporter.missingPictures(pictures.missing);
	const { renderer, pptx, odp, keyx, userFonts } = prepared;
	const run = await runExport(presentation, prepared.options, { reporter, renderer, ...(pptx ? { pptx } : {}), ...(odp ? { odp } : {}), ...(keyx ? { keyx } : {}), userFonts, flags: prepared.flags, host: prepared.host });
	if (run.failure) throw new OPFApiError(run.failure.message, "export-failed", { details: { reason: run.failure.code }, findings: reporter.findings });
	return {
		files: run.files,
		findings: reporter.findings,
		fonts: run.fonts as ExportFontSummary,
		skippedHidden: run.skippedHidden,
		...(run.pagination ? { pagination: run.pagination } : {}),
		...(run.continued ? { continued: run.continued } : {}),
		...(run.pdf ? { pdf: run.pdf } : {}),
		...VERSIONS(renderer, pptx, odp, keyx),
	};
}

const isTextImporter = (importer: Importer): importer is Extract<Importer, { peer?: undefined }> => isSlideTool(importer.format);

/** The peer that reads a file (a Marp, Slidev or reveal.js deck needs none): opf-pptx for a PowerPoint file, opf-odp for an OpenDocument presentation, opf-keyx for a Keynote Interchange Format file. */
export type Importer = { format: "pptx"; peer: Peer<PptxModule> } | { format: "odp"; peer: Peer<OdpModule> } | { format: "keyx"; peer: Peer<KeyxModule> } | { format: SlideToolFormat; peer?: undefined };
export const loadImporter = async (host: EngineHost, format: Importer["format"]): Promise<Importer> => (isSlideTool(format) ? { format } : format === "odp" ? { format, peer: await host.loadOdp() } : format === "keyx" ? { format, peer: await host.loadKeyx() } : { format, peer: await host.loadPptx() });

/** Read a PowerPoint file, an OpenDocument presentation or a Keynote Interchange Format file and check the presentation (`import-failed`, `invalid-presentation`). `check` is the report of that check. */
export async function importPresentation(host: EngineHost, bytes: Uint8Array, options: ImportOptions, loaded?: Importer): Promise<{ result: ImportResult; check: ValidationReport }> {
	const importer = loaded ?? (await loadImporter(host, importFormatOfBytes(bytes)));
	const catalogs = options.catalogs ?? host.catalogs();
	const reporter = new Reporter();
	const run = isTextImporter(importer) ? (await import("./slide-tools.js")).readSlideTool(bytes, importer.format, catalogs, reporter) : importer.format === "odp" ? await runOdpImport(bytes, reporter, importer.peer) : importer.format === "keyx" ? await runKeyxImport(bytes, reporter, importer.peer) : await runImport(bytes, { catalogs, templateSlides: options.templateSlides, signals: options.signals === true }, reporter, importer.peer);
	if (run.failure || !run.presentation) throw new OPFApiError(run.failure?.message ?? "The file could not be read.", "import-failed", { details: { reason: run.failure?.code }, findings: reporter.findings });
	// The deck is checked in its JSON form, so a located finding points into the document that would be written.
	const check = validate(run.presentation, checkOptions(catalogs));
	for (const found of check.findings) reporter.addFinding(found);
	if (!check.valid) throw new OPFApiError(`The imported presentation is not valid OPF: ${firstError(check.findings)}`, "invalid-presentation", { findings: reporter.findings });
	const read = isTextImporter(importer) ? {} : importer.format === "odp" ? { odp: { package: ODP_PACKAGE, version: importer.peer.version } } : importer.format === "keyx" ? { keyx: { package: KEYX_PACKAGE, version: importer.peer.version } } : { pptx: { package: PPTX_PACKAGE, version: importer.peer.version } };
	return { result: { presentation: run.presentation as unknown as Presentation, findings: reporter.findings, ...(run.signals ? { signals: run.signals } : {}), ...read }, check };
}
