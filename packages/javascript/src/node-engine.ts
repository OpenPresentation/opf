// `@openpresentation/opf/internal/engine` (RR-70; `/node/engine` before 0.18): the engine behind the root's `convert`, `open` and
// `save`, for the opf CLI, whose commands (`convert`, `paginate`, `doctor`) run it and add their flags, JSON reports
// and exit codes. It is not an application API and has no compatibility promise: applications import `@openpresentation/opf`.
// The package exports it under the `node` condition only (Node, Bun and Deno), so a browser or worker bundle cannot resolve it.
export { readDeckReport } from "./deck-report.js";
export type { DeckReport, DeckReportOptions } from "./deck-report.js";
export { type ConversionPlan, deckFileFormat, exportFormatOf, importFormatOf, keynoteHint } from "./engine/conversion.js";
export { importPresentation, loadImporter, planConversion, prepareExport, readInput, runExport, runImport, writePlanned } from "./node/engine.js";
export { OPFApiError, OPFExportError, OPFImportError, asApiError } from "./api-errors.js";
export { EXPORT_FORMATS, type ExportContext, type ExportContinuedSlide, type ExportFile, type ExportFontSummary, type ExportFormat, type ExportOptions, type ExportRun, type ExportText, type ResolvedExportOptions, EXPORT_TEXT, VERSIONS, checkDate, checkRenamedOptions, checkScale, resolveExportOptions } from "./engine/export.js";
export { type PlannedFile, checkDestinations, checkOutputPattern, deckStem, padNumber, pointerOf, publishNew, stemOf, writeFiles } from "./node/files.js";
export { type SlideSelection, parseSlideSelection } from "./slide-selection.js";
export { embeddedFor, leaseSharedFonts, listFontDirectories, prepareFonts, reportSubstitutions } from "./node/fonts.js";
export { type ExportResult, type ImportOptions, type ImportResult, type Importer, type PreparedExport, checkOptions, runPreparedExport } from "./engine/pipeline.js";
export { KEYX_PACKAGE, ODP_PACKAGE, PEER_RANGES, PPTX_PACKAGE, RENDER_PACKAGE, type Diagnostic, type FontReportRow, type FontsHandle, type KeyxModule, type OdpModule, type Peer, type PptxModule, type Renderer, loadKeyx, loadOdp, loadPptx, loadRenderer, missingPeerFrom } from "./node/peers.js";
export { type ImportRun, isOdp, runKeyxImport, runOdpImport } from "./engine/pptx-import.js";
export { type ReportFinding, Reporter, type Source, finishReport, reaches, reportThrown } from "./engine/reporter.js";
export { type AssetProblem, assetRoot, iconSourceReader, localAssetProblems } from "./node/assets.js";
export { type SlideToolFormat, fitsSlideTool, isMarpText, isSlideTool, slideToolOf } from "./engine/slide-tool-names.js";
export { createZip } from "./engine/zip.js";
export { type MeasuringFonts, type MeasuringFontsOptions, type PaginateDeckOptions, type PaginatedDeck, measuringFonts, missingFontPackages, paginateDeck } from "./node/paginate.js";
export { RENDER_EXTRAS, locatePackage } from "./node/peers.js";
export { defaultCatalogs } from "./node/catalogs.js";
