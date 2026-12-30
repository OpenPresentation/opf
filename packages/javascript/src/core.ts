export {
  presentation,
  audience,
  purpose,
  tone,
  theme,
  layout,
  chartType,
  narrative,
  socialPlatform,
  language,
  colorScheme,
  fontScheme,
  schemas,
  schemaEntries,
  schemaNames,
} from "./schemas.js";
export type { SchemaEntry } from "./schemas.js";

// RR-70: the typed errors of the file API and the slide-selection parser are browser-safe; both builds of the root export them.
export { OPFApiError, OPFExportError, OPFImportError } from "./api-errors.js";
export { parseSlideSelection } from "./slide-selection.js";
export type { SlideSelection } from "./slide-selection.js";

// DD-08: the starter deck that `opf create` and the MCP server's `open_editor` hand out.
export { STARTER_NAME, STARTER_TITLE, starterDeck } from "./starter.js";
export type { StarterDeckOptions } from "./starter.js";

// OPF 0.15 (FA-21): the root imports no catalog data. RR-78: the pptx.gallery catalog is the package @openpresentation/gallery,
// which only the Node build (index.ts) and the Node engine register by default.
// RR-70: this module is what both builds of the root share; ./index.ts (Node) and ./browser.ts add `open`, `save` and `convert`.

export { explain, type RuleExplanation } from "./explain.js";

export {
  DEFAULT_VALIDATION_THRESHOLDS,
  OPFValidationError,
  assertValid,
  assertValidCatalogRecord,
  findValidationRule,
  validate,
  validateCatalogRecord,
  createValidator,
  validationCategories,
  validationRules,
} from "./validator.js";
// The version a file names, and a file for a later version read as this one can draw it.
export { FORMAT_VERSION, deckForThisVersion, documentVersion, withFormatVersion, type DeckForThisVersion, type NewerPart } from "./file-version.js";
export type {
  Contract,
  ValidateFonts,
  ValidateOptions,
  ValidationCategory,
  ValidationChecks,
  ValidationReport,
  ValidationRuleCost,
  ValidationRuleInfo,
  ValidationThresholds,
  Validator,
  ValidationCacheInfo,
  ValidationPreparation,
} from "./validator.js";

export {
  VARIABLE_KINDS,
  DEFAULT_VARIABLE_DATE_FORMAT,
  OPFVariableError,
  coerceVariableValue,
  deckNames,
  formatVariableNumber,
  hasContentVariables,
  isTemplate,
  listBuiltinVariables,
  listVariables,
  pickTranslation,
  resolveVariables,
  translationAt,
  translationLanguageAt,
  variableDeclarations,
  visibleLength,
} from "./variables.js";
export type {
  ResolveVariablesOptions,
  ResolveVariablesResult,
  VariableDeclaration,
  VariableDiagnostic,
  VariableDiagnosticCode,
  VariableDiagnosticSeverity,
  BuiltinVariableInfo,
  VariableInfo,
  VariableKind,
  VariableTranslation,
  VariableUse,
  VariableUseForm,
  VariableValues,
} from "./variables.js";
export { dateNamesOf, longDatePattern } from "./date-names.js";
export type { DateNames } from "./date-names.js";
export { SLIDE_SCOPED_BUILTINS, resolveSlideVariables } from "./slide-variables.js";
export type { SlideScopedBuiltin } from "./slide-variables.js";
// RR-71: logos live on the organization (resolveLogo, the one resolution, is on /composition with the layout engine).
export { LOGO_SHAPES } from "./logos.js";
export type { LogoShape, LogoVariant, ResolvedLogo, ResolveLogoOptions } from "./logos.js";

export {
  specFileEntries,
  specFilePaths,
  specFileKinds,
} from "./spec-files.js";

export type * from "./types.js";
export type {
  SpecFileEntry,
  SpecFilePath,
  SpecFileKind,
} from "./spec-files.js";

export type { TextStyle, FontFamilies, TextMeasurement, MeasureTextWidth, Fonts, LayoutDiagnostic, ComposeSlideOptions } from "./composition.js";
// Browsers and edge runtimes load each diagram type on demand: a host that validates or draws diagrams there awaits ensureDiagrams first.
export { diagramsPending, ensureDiagrams } from "./diagram.js";
// SH-02: and the preset geometry the first time a deck has a shape block or a picture mask beyond rect, roundRect, ellipse and hexagon.
export { ensureShapes, shapesPending } from "./shape-block.js";
// LH-14: a host registers icon sets as loaders (the gallery's sets load on first use): it awaits ensureIcons before validating or drawing.
export { embedIcons, ensureIcons, iconsPending, parseIconReference, resolveIcon, nearIconNames, type IconOptions, type IconReference, type IconResolution, type IconSetRecord, type ResolvedIcon } from "./icons.js";

// Picture libraries: a host registers them on its catalogs and awaits expandPictures before validating or drawing a deck that names their pictures.
export { expandPictures, parsePictureName, resolvePicture, type ExpandedPictures, type LibraryPicture, type PictureLibraryLoader, type PictureLibraryRecord, type PictureLibraryRequest, type PictureName, type PictureOptions, type PictureResolution, type ResolvedPicture } from "./pictures.js";

// OPF 0.15 catalogs: references, the one resolution rule, and the authoring helpers (FA-20).
export {
  CATALOG_GROUP_PATTERN,
  CATALOG_REFERENCE_PATTERN,
  OPFCatalogsOptionError,
  OPFUnresolvedReferenceError,
  catalogGroupSource,
  catalogKinds,
  catalogRecords,
  catalogReferenceSites,
  parseReference,
  recordValueOrigins,
  resolveReference,
  unresolvedReference,
  writtenRecord,
} from "./catalog-refs.js";
export type {
  Catalog,
  CatalogKind,
  CatalogOptions,
  CatalogRecordMap,
  CatalogRecords,
  CatalogReferenceSite,
  ExtendedRecord,
  RecordExtends,
  RecordProvenance,
  ResolvedReference,
  UnresolvedReferenceDiagnostic,
} from "./catalog-refs.js";
export { CATALOG_SCHEMA, catalogDisplayKinds, catalogIconKinds, catalogSchemaNames } from "./catalog-schemas.js";
export type { CatalogDisplayKind, CatalogRecordKind } from "./catalog-schemas.js";
export { renameRecordKeys } from "./renamed-keys.js";
export { copySlides, embed, moveToCustom, OPFMoveToCustomError, sameRecord, updateFromCatalog } from "./catalog-helpers.js";
export type { CatalogPatchOperation, CatalogRecordChange, CatalogRef, CatalogUpdate, CopiedRecordRename, CopySlidesResult, EmbedResult, EmbeddedRecord, RefreshedRecord, MovedRecord, MoveToCustomErrorCode, MoveToCustomPatchOperation, MoveToCustomResult } from "./catalog-helpers.js";
export { resolveDesignRecords, resolveFontScheme } from "./design-records.js";
export type { ResolvedDesignRecords } from "./design-records.js";
export {
  CHART_TYPES,
  ENGINE_DEFAULT_CHART_TYPES,
  ENGINE_DEFAULT_COLOR_SCHEME,
  ENGINE_DEFAULT_FONT_SCHEME,
  ENGINE_DEFAULT_THEME,
  LANGUAGES,
  SOCIAL_PLATFORMS,
} from "./engine-vocabularies.js";
export type { LanguageVocabulary, SocialPlatformVocabulary } from "./engine-vocabularies.js";
export { resolveSlideContext } from './slide-context.js';
export type { SlideContext, SlideContextDiagnostic, SlideContextOptions } from './slide-context.js';
export { stats, localAssetSources } from './stats.js';
export type { PresentationStats, StatsOptions, SlideStats, StatsSlideRef, ReferenceFact, SlideSizeFact, HeaderFooterFact, TableFact, DatasetFact } from './stats.js';

export { paginate, paginateSlide, continueOverfull, continuationPages, blockUnits, OPFPaginationError } from './pagination.js';
export type { PresentationPaginationOptions, PresentationPaginationResult, PaginationOptions, PaginationResult, PaginatedPage, PaginationMapping, ContinuationResult, ContinueOverfullOptions, ContinuedSlide } from './pagination.js';

// The verbs of the CLI, at the root so `import * as opf` shows them: each also has its own subpath.
export { applyPatch, OPFPatchError, OPFPatchHashError, OPFPatchValidationError } from './patch.js';
export type { ApplyPatchOptions, PatchResult } from './patch.js';
// CE-04, CE-05: ids and id-addressed paths, the document hash behind `expectHash`, and what a patch reads and writes.
export { assignIds, documentHash, idToken, isIdToken, OPFIdError, resolveIdPatch, resolveIdPointer, toIdPatch, toIdPointer, touches } from './ids.js';
export type { AssignedId, AssignIdsContext, AssignIdsOptions, AssignIdsResult, IdErrorCode, PatchScope, PatchScopeKind, PatchTouch } from './ids.js';
export { checkLocks, hasLocks, lockAt, lockRefusal, OPFLockError } from './locks.js';
export type { EffectiveLock, LockedChange, LockLevel, LockRefusal } from './locks.js';
export { locateComments, moveComments } from './comments.js';
export type { LocatedComment, MoveCommentsOptions } from './comments.js';
export type { Comment, CommentReply } from './generated/types/presentation.js';
export { collectSlideLinks, rewriteSlideLinks, slideLink, slideLinkId } from './slide-links.js';
// FR-08: the embed content kind's shared readings, and the one test for a credential in a web address.
export { EMBED_DEFAULT_ASPECT, embedAspect, embedSite, embedTitle, embedValue } from './embed.js';
export type { EmbedValue } from './embed.js';
// The 3D model content kind's shared readings; the file itself is read by the `./model-file` entry.
export { MODEL_DEFAULT_VIEW, MODEL_LABEL, modelValue, placeModelLabels } from './model.js';
export type { ModelLabelInput, ModelLabelPlace, ModelValue, ModelViewValue } from './model.js';
// opf#1865: views, clips and slide timing, read the same way by every engine.
export { MATH_MAX_LENGTH, mathToMathML, mathToText, parseMath } from './math.js';
export type { MathIssue, MathNode, ParsedMath } from './math.js';
export { hasMath, MATH_SIGN, mathBox, mathEngine, registerMathEngine, slideWithMath } from './math-layout.js';
export type { DrawnMath, MathBox, MathEngine } from './math-layout.js';
export { ADVANCE_TRIGGERS, assetSource, clipLength, clipValue, presentationTimeline, selectViews, slideAdvance, slideClips, slideLength, slideTransition, stepTimes, TRANSITION_DURATION, TRANSITION_TYPES, VIEW_KINDS, viewsOf } from './playback.js';
export { morphKey, slideMorph } from './morph.js';
export type { MorphPart } from './morph.js';
export { REVEAL_DURATION, REVEAL_EFFECTS, REVEAL_PARTS, revealPlace, slideReveal } from './reveals.js';
export type { RevealBy, RevealEffect, RevealKind, RevealPlace, RevealStep, RevealTarget, SlideReveal } from './reveals.js';
export type { ClipValue, SelectViewsOptions, SlideAdvance, SlideLengthOptions, SlideTransition, Timeline, TimelineOptions, TimelineSlide, ViewEntry, ViewKind } from './playback.js';
export { embedArrowPoints, embedCardLayout } from './embed-card.js';
export type { EmbedCardInput, EmbedCardLayout, EmbedCardText } from './embed-card.js';
export { diff, merge } from './diff.js';
export type { DiffOptions, MergeConflict, MergeOptions, MergeResult, PresentationDiff } from './diff.js';
// RR-75: `opf edit` and `opf fill` as functions. The Node build registers the default catalog for edit's check, as the CLI does.
export { edit } from './edit.js';
export type { EditOptions, EditResult } from './edit.js';
// OPF 0.35: `opf fix` as a function: the safe fixes of a deck's findings, applied round after round until none is left.
export { DEFAULT_FIX_ROUNDS, FIX_REPAIR_CATEGORIES, fix, isSafePatch } from './fix.js';
export type { AppliedFix, FixOptions, FixResult, ManualStep } from './fix.js';
export { fill, fillRecords } from './fill.js';
export type { FillOptions, FillRecord, FillResult, FilledDeck, MadeFrom } from './fill.js';
// opf#1435: new numbers, or a newer template, in a deck that kept its variables.
export { OPFRefreshError, refresh } from './refresh.js';
export type { RefreshErrorCode, RefreshOptions, RefreshResult } from './refresh.js';
export { assetsLast, format, keepAssetsLast, OPFFormatError } from './format.js';
export type { FormatOptions } from './format.js';
// OPF 0.39: embedded files belong in `assets`, and `assets` closes the file (the checks, `opf fix`, the importers and the editor).
export { EMBEDDED_DATA_LIMIT, embeddedData, moveToAssetsPatch, readableDocument } from './embedded-assets.js';
export type { EmbeddedData, MoveToAssetsOptions } from './embedded-assets.js';
export { fromMarkdown, toMarkdown, OPFMarkdownError } from './markdown.js';
export type { FromMarkdownOptions, FromMarkdownResult, ToMarkdownOptions, ToMarkdownResult } from './markdown.js';
// RR-60: one reader and one writer for a deck in JSON, YAML or Markdown, chosen by option or file name.
export { parse, stringify, deckFormatOf, DECK_FORMATS } from './deck.js';
export type { DeckFormat, ParseOptions, StringifyOptions } from './deck.js';


export { parseTabularData, ingest, OPFDataImportError } from './data.js';
export type { DataCell, TabularData, ImportedChartData, ImportedChartType, ImportedTable, ImportedChart, DataImportOptions, IngestOptions } from './data.js';
// LH-106: the numbering system and number text of the language in effect (one path for every number the engines generate).
export { formatNumber, formatPercentNumber, localizeDigits, numberLocale, numberingSystemOf, numberingSystemExtension, isSupportedNumberingSystem, supportedNumberingSystems, plainLanguageTag, languageInEffect, numeralScripts, asciiDigits } from './numerals.js';
export type { NumberLocale } from './numerals.js';
export { cellContent, cellReading, isCellObject, tableRows, rowCells, rowId } from './table.js';
export type { TableRowEntry } from './table.js';
// FR-07: the table color scale and the OKLab mix it uses.
export { resolveTableColorScale, pinTableColorScale, tableColorScaleText, tableColorScaleOf, tableColorScaleDiagnostics, SCHEME_COLOR_NAMES } from './table-color-scale.js';
export type { TableColorScaleColors, TableColorScaleCell, TableColorScaleRange, TableColorScaleResult, TableColorScaleSpec, SchemeColorName } from './table-color-scale.js';
export { mixOklab, srgbToOklab, oklabToSrgb } from './oklab.js';
// RR-54: chart and table data: strict numbers, number formats and Excel codes, datasets, series mapping.
export { chartNumber, formatDataNumber, numberFormatError, toExcelNumberFormat, fromExcelNumberFormat, inlineDatasets, inlineTableData, inlineChartData, isDatasetRef, isXYChartType, resolveChartData, resolveTableData, tableCellDisplayValue, datasetDiagnostics, unusedDatasets, suggestChartNumberFix, suggestCellTypeFix, datasetColumnDeclaration, cellMatchesType } from './chart-data.js';
// FR-06: a metric computed from data: the metric to draw, its PowerPoint record and its findings (the gauge reads `value` and `delta`).
export { resolveMetric } from './metric-data.js';
export { updateMetricLiterals } from './metric-literals.js';
export type { MetricRecord, ResolvedMetric, ResolvedMetricValue, ResolveMetricOptions, MetricData, MetricDelta, DataCondition, DataFilter, DataLink, DataAggregate, MetricDerivedKey, MetricDataDiagnostic } from './metric-data.js';
// FR-04: data sources and where a dataset came from. Engines never read, fetch or refresh a data source.
export { dataSourcesOf, resolveDataSource, dataProvenance } from './data-sources.js';
// FR-05: typed dataset columns. What ingest declares for the columns of imported data.
export { inferColumnDeclaration, declareColumns, storeCell } from './column-inference.js';
export { credentialInSrc, parseInstant } from './data-source-checks.js';
// LH-60: how a chart is drawn when its data does not fit its type (map, box, pie and scatter fallbacks; series a type cannot plot).
export { chartDrawPlan, chartDrawDiagnostics, isPlaceLabel, markLabelColor } from './chart-fallback.js';
export { chartMapMatch, type ChartMapId, type ChartMapMatch } from './chart-map.js';
export type { ChartDrawPlan, ChartFallback } from './chart-fallback.js';
export type { DataCellValue, DataColumn, DatasetColumn, DataColumnType, DataColumnRole, DataSource, DataGenerator, DataProvenance, Dataset, DatasetRef, ChartMapping, ChartComboSeries, DataTextRun, DataTableValue, DataStyledCell, DataTableCell, DataTableHeader, DataDiagnostic, DataDiagnosticCode, DataResolveOptions, ResolvedChartData, ResolvedTableData, ChartNumberFix, ChartNumberFixOperation, ChartNumberFixOptions } from './chart-data.js';

export { FONT_POLICY, applyFontPolicyDecisions, fontPolicyFor, fontAvailabilityDiagnostics } from './font-policy.js';
export { resolveDrawnFontFamilies } from './drawn-font-families.js';
export type {
  FontAvailability,
  FontAvailabilityCode,
  FontAvailabilityDiagnostic,
  FontLicenseClass,
  FontPolicyDecision,
  FontPolicyEntry,
  FontPolicyTable,
  FontReplacement,
  FontReplacementCompatibility,
  FontReplacementMeasurement,
  FontScriptReplacement,
} from './font-policy.js';
// A font scheme's `scriptGroup` catalog value, read as one of the three OOXML script slots.
export { normalizeScriptGroup } from './script-fonts.js';
export type { ScriptGroupName } from './script-fonts.js';
