// The engine on Node's host: the functions behind `convert`, `open` and `save` of the Node build and behind the CLI's commands, and the
// reading and writing of files around them. The engine itself (../engine/) is shared with the browser build.
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Presentation } from "../core.js";
import { OPFApiError } from "../api-errors.js";
import { type ConversionPlan, type ConvertInput, type ConvertOptions, type ConvertResult, type ConvertedFile, DECKS, DECK_MEDIA, type OpenOptions, type SaveOptions, type SaveResult, deckFileFormat, deckText, exportFormatOf, openDeck as openWith, planConversion as planWith, resultOf } from "../engine/conversion.js";
import { type ExportContext, type ExportOptions, type ExportRun, type ResolvedExportOptions, runExport as runWith } from "../engine/export.js";
import type { EngineHost } from "../engine/host.js";
import { withCallersOwn } from "../engine/memory.js";
import { type ImportOptions, type Importer, type PreparedExport, checkOptions, importPresentation as importWith, loadImporter as loadImporterWith, prepareExport as prepareWith } from "../engine/pipeline.js";
import { type ImportRun, runImport as runImportWith } from "../engine/pptx-import.js";
import type { Reporter } from "../engine/reporter.js";
import { OPFValidationError, validate } from "../validator.js";
import { assetRoot, createImageResolver } from "./assets.js";
import { defaultCatalogs } from "./catalogs.js";
import { writeFiles } from "./files.js";
import { leaseSharedFonts, listFontDirectories, prepareFonts } from "./fonts.js";
import { type Peer, type PptxModule, type Renderer, loadKeyx, loadOdp, loadPptx, loadRenderer, loadVideo, loadWebPage } from "./peers.js";
import { writeVideo, writeWebPage } from "./web-page.js";

/** Read an input file: `input-not-found` when there is none, `input-unreadable` for any other failure. */
export async function readInput(file: string): Promise<Uint8Array> {
	try {
		return new Uint8Array(await readFile(file));
	} catch (error) {
		const reason = (error as NodeJS.ErrnoException).code ?? (error as Error).message;
		const missing = reason === "ENOENT" || reason === "ENOTDIR";
		throw new OPFApiError(`Cannot read ${file}: ${missing ? "no such file" : reason}.`, missing ? "input-not-found" : "input-unreadable", { details: { path: file, reason }, cause: error });
	}
}

/** Files and folders, the installed packages, their bundled fonts and the network for a deck's own pictures. */
export const nodeHost: EngineHost = {
	catalogs: defaultCatalogs,
	loadRenderer,
	loadPptx,
	loadOdp,
	loadKeyx,
	presenters: {
		html: async () => writeWebPage.bind(undefined, await loadWebPage()),
		mp4: async () => writeVideo.bind(undefined, await loadVideo()),
	},
	listFonts: listFontDirectories,
	// A deck the process's shared handle serves unchanged borrows it (the pack is prepared once per process); any other deck gets a handle of its own.
	prepareFonts: async (renderer, presentation, userFonts, reporter, embedScriptFonts, renderOptions) =>
		(await leaseSharedFonts(renderer as Renderer, presentation, userFonts, reporter, embedScriptFonts, renderOptions)) ?? (await prepareFonts(renderer as Renderer, presentation, userFonts, reporter, embedScriptFonts, renderOptions)),
	images: (assetDir, reporter, flags) => createImageResolver(assetRoot(assetDir, flags), reporter, flags ? "pass --asset-dir" : "pass assetDir"),
	files: { read: readInput, path },
};

export const planConversion = (input: ConvertInput, output: string | undefined, options: ConvertOptions = {}, flags = false): Promise<ConversionPlan> => planWith(withCallersOwn(nodeHost, options), input, output, options, flags);
export const openDeck = (input: string | Uint8Array | ArrayBuffer, options: OpenOptions = {}): Promise<Presentation> => openWith(withCallersOwn(nodeHost, options), input, options);
export const prepareExport = (options: ExportOptions, flags = false): Promise<PreparedExport> => prepareWith(nodeHost, options, flags);
export const importPresentation = (bytes: Uint8Array, options: ImportOptions, loaded?: Importer) => importWith(nodeHost, bytes, options, loaded);
export const loadImporter = (format: Importer["format"]): Promise<Importer> => loadImporterWith(nodeHost, format);
export const runExport = (presentation: unknown, options: ResolvedExportOptions, ctx: Omit<ExportContext, "host">): Promise<ExportRun> => runWith(presentation, options, { ...ctx, host: nodeHost });
/** Throws an `OPFApiError` when opf-pptx is missing or too old. */
export const runImport = async (bytes: Uint8Array, options: Parameters<typeof runImportWith>[1], reporter: Reporter, loaded?: Peer<PptxModule>): Promise<ImportRun> => runImportWith(bytes, options, reporter, loaded ?? (await loadPptx()));

/**
 * Stage planned files, then publish each atomically, creating folders. `overwrite` false refuses an existing output
 * (`output-exists`): the opf commands pass it unless `--force`; `convert` passes its `overwrite` option, true by default.
 */
export async function writePlanned(files: readonly ConvertedFile[], overwrite: boolean, flags = false): Promise<void> {
	try {
		await writeFiles(
			files.map((file) => ({ file: file.path as string, bytes: file.bytes })),
			overwrite,
			flags,
		);
	} catch (error) {
		if (error instanceof OPFApiError) throw error;
		const reason = (error as NodeJS.ErrnoException).code ?? (error as Error).message;
		throw new OPFApiError(`Cannot write the output: ${(error as Error).message ?? reason}`, "output-unwritable", { details: { reason }, cause: error });
	}
}

/** `convert`: plan, then write (with an output path) or return the bytes (without one). */
export async function convertFiles(input: ConvertInput, output: string | undefined, options: ConvertOptions = {}): Promise<ConvertResult> {
	const plan = await planConversion(input, output, options);
	if (output !== undefined) await writePlanned(plan.files, options.overwrite !== false);
	return resultOf(plan);
}

/** `save`: a deck checked (unless `validate: false`) and written in the form its file name names. */
export async function saveDeck(presentation: Presentation, file: string, options: SaveOptions = {}): Promise<SaveResult> {
	if (!presentation || typeof presentation !== "object" || Array.isArray(presentation)) throw new OPFApiError("save takes a presentation object.", "invalid-option");
	if (typeof file !== "string" || !file) throw new OPFApiError("save takes a file path.", "invalid-option");
	const format = deckFileFormat(file);
	if (!format) throw new OPFApiError(`save writes ${DECKS} files; ${file} is none of them.${exportFormatOf(file) || /\.zip$/i.test(file) ? ` Export with convert(deck, "${file}").` : ""}`, "invalid-option", { details: { path: file } });
	if (options.validate !== false) {
		const report = validate(presentation, checkOptions(options.catalogs ?? defaultCatalogs()));
		if (!report.valid) throw new OPFValidationError(report);
	}
	const bytes = new TextEncoder().encode(deckText(presentation, format, options.schemaComment === true));
	// A save replaces the file it names (atomically); a symlink or a non-regular file is never replaced.
	await writePlanned([{ name: path.basename(file), path: file, type: DECK_MEDIA[format], bytes }], true);
	return { path: file, format };
}
