import {nativeBodyReader, joinNativeParagraphs} from './body-text-import.js';
import {paragraphLevel} from './xml-text.js';
import {addNativeBody, nativeBodyDefaults, nativeSubtitles, nativeTitleAutofit, nativeTitleEndMarks, nativeTitleWrapBox, planNativeBody} from './native-body.js';
import {attachNumberChipTags, autoNumScheme, deriveListNumbering, importNumberChips, restoreNumberChips, withDisplayedNumbers} from './numbered-list.js';
import {applyNumeralShapes, stripNumeralShape} from './numeral-shapes.js';
import {isFaceStyleSuffix, policyWeightFace, splitWeightFace, weightFace} from './font-weights.js';
import {tableFrameReader} from './table-import.js';
import {applyChartFonts, applyPitchFamilies, finalizeFontsUsed, fontPitchFamilies} from './package-fonts.js';
import {embedOpenFonts, embeddedTypefacesIn, openFaceRequests} from './embed-fonts.js';
import {createNativeLatinSlots} from './native-latin-slots.js';
import {createNativeTextFragments,planNativeTextFragments,importNativeTextFragments,adoptNativeFragmentGroups} from './native-text-fragments.js';
import {createNativeScalarFragments,readNativeScalarGroups,adoptNativeScalarGroups} from './native-scalar-fragments.js';
import {officeSafeTypeface, safeMeasurement, sameMetrics, typefaceClasses, unsafeTypefacesIn, writeSafeTypefaces} from './safe-typefaces.js';
import {PICTURE_SCALE, defaultSlideRasterizer, pictureDeck} from './picture-slides.js';
import {giveNotesMastersOwnThemes, giveSlidesScriptMasters} from './master-themes.js';
import {PACKAGE_WRITER,PackageWriter} from './package-writer.js';
import {pointSeriesWorkbookReader,readChartCategoryHeading,writeChartCategoryHeading,writeChartWorkbookFormats,writeChartWorkbookFormulas,repairChartWorkbookRanges} from './chart-workbook.js';
import {applyChartNumberFormats,chartNumber,groupsThousands,excelCode,formattedColumns,inlineChartData,inlineTableData,isDatasetRef,numericRanges,resolveChartData} from './chart-data.js';
import {attachDataProvenance,chartDataRecord,chartEvidence,readDataTag,readDatasetsTag,readDatasourcesTag,recordedSeriesCodes,restoreChartData,restoreTableData,seriesCodesFromRecord,seriesInOrder,tableDataRecord,tableCellEvidence,tableEnvironments} from './data-provenance.js';
import {restoreChartLook} from './chart-look.js';
import {foreignChartNotes,nearestPlot,smoothScatterSeries} from './chart-foreign.js';
import {CHARTEX_FALLBACK,resolveChartType,chartTypeFromNative,applyChartConstruct,comboFromNative,NATIVE_CHART_ELEMENTS} from './chart-types.js';
import {chartAxisFraction, drawingSource, minFontPx, paragraphDirection, paragraphDirectionAt, paretoPlan, categoryLabelPlan, chartSunburstPlan, chartSunburstHighlight, chartSunburstColors, chartHighlightColors as coreChartHighlightColors} from '@openpresentation/opf/composition';
import {attachChartexFallbacks,attachChartexParts,chartexFallbackName,chartFromChartex,CHARTEX_GRAPHIC_DATA_URI,funnelLabel} from './chartex.js';
import {backgroundRegionSvg, chartRegionSvg, mathRegionSvg} from './preview-region.js';
import {mapChartSlideSvg} from './map-chart.js';
import {applyDoughnutRings,applyRingLabels,chartDrawPlan,chartFallbackAdaptation} from './chart-fallback.js';
import {applyFrameAlt,readFrameAlt,writeFrameAlt} from './frame-alt.js';
import {authoredChartAlt,authoredTableAlt,chartAlt,generatedChartAlts,logoAlt,photoAlt,tableAlt} from './default-alt.js';
import {applyPictogramPictures,applyPictogramSeries,pictogramPoints,readNativePictogram,readPictogramPictures,totalSeries} from './chart-pictogram.js';
import {applyChartStyle, applySeriesLabels, chartStyleFromClassic, withoutTrendlineEntries} from './chart-style.js';
import {applyLabelStyle,applyRoundedBars,applySliceForm,chartFormFromClassic,pictureRelationships,readRoundedBars} from './chart-form.js';
import {applyDataLabels,chartOptionsFromClassic,chartTargetFor,classicColorBy,classicChartOptions,noWrapDataLabels,reportChartOptionDiagnostics,resolveChartOptionsFor} from './chart-options.js';
import {applyChartLayerLayout,chartEmphasisPlan,chartFocusPlan,chartLayerOptions,withoutLayerDefaults} from './chart-layer.js';
import {applyEndLabels,applySliceLabels,directLabelDefaults} from './chart-direct-labels.js';
import {applyRadialRings,radialFormulas,radialSeries,readRadialRings,withRadialRings} from './chart-radial.js';
import {addChartOverlays,groupChartCallouts,groupChartOverlays,readChartOverlays,ungroupChartOverlays} from './chart-overlays.js';
import {addChartMarks,applyStackValueDeletes,attachChartMarkTags,importChartMarks} from './chart-marks.js';
import {assertReferenceExportBudget,referenceChartTypes,applyReferenceSeries,readNativeReferences,addReferenceOverlays,attachReferenceTags,importReferenceOverlays,ordinaryMixedGroups,sealReferenceBindings,coalesceOrdinaryLines,REFERENCE_URI} from './chart-references.js';
import {addSteps,addStepMarks,attachStepTags,importStepShapes,restoreStepNumbers,stepFrames} from './step-badges.js';
import {addArrangements,addDrawnShape,attachArrangementTags,attachSmartArt,attachSmartArtFallbacks,exportPaint,importArrangementShapes,importSmartArt,importSmartArtFallbacks,restoreArrangementEntries,restoreArrangementPaint,smartArtBleed,smartArtRegionSvg,smartArtSlideSvg,writeArrangementAdjustments} from './smart-art.js';
import {importSmartArtShapes} from './smart-art-import.js';
import {tableSections,tableStyle} from './table-styles.js';
import {addIcons,attachIconTags,groupShapeIcons,groupTableIcons,iconChipLevels,iconColor,importIconShapes,isShapeIconGroup,restoreIcons,ungroupTableIcons,writtenIcon} from './icons.js';
import {addBlockRules,addTagChip,addTitleRule,attachBlockRuleTags,attachTitleRuleTags,importBlockRules,importTitleRules} from './title-rule.js';
import {attachCodeTags, attachTextTags, codeManifest, importCodeGroups, nativeShapeParagraphs, nativeTextShapes} from './code-provenance.js';
import {attachMetricTags,metricManifest,importMetricGroups} from './metric-provenance.js';
import {attachCardTags,importCardFrames} from './card-provenance.js';
import {attachSurfaceTags,importSurfaceShapes,surfaceName} from './surface-provenance.js';
import {attachMediaTags,importMediaGroups,mediaCaption,mediaFrameRecord,mediaTextFingerprint} from './media-provenance.js';
import {embedName, groupEmbedCards, importEmbeds, isEmbedCardGroup, tagEmbeds} from './embed-provenance.js';
import {embedCardLayout, embedSite, embedTitle, embedValue, deckForThisVersion, hasLocks, readableDocument} from '@openpresentation/opf';
// RR-34: captions and footnote areas as tagged text boxes; citation markers round-trip through the tags and the marker runs.
import {addCaption, addFootnotes, droppedHang, glyphAnchor, paragraphAnchor, withoutTrailingCharacters} from './annotation-export.js';
import {attachAnnotationTags, captionValue, importAnnotations, restoreCitations} from './annotation-provenance.js';
import {attachHeadingTags,importHeadingGroups} from './heading-provenance.js';
import {writeThemeFontReferences} from './theme-font-references.js';
import {cleanBase,headingValue,joinRichLines,mappedLook,settleHeadingLook} from './rich-heading.js';
import {attachPlainTextTags,importPlainTextGroups} from './text-provenance.js';
import {attachNativeLanguageTags,nativeLanguageReadView,onlyNativeLanguageTags} from './native-language-provenance.js';
import {attachTimelineTags,timelineManifest,timelineTexts,importTimelineGroups} from './timeline-provenance.js';
import {attachImageCalloutTags,importImageCallouts} from './image-callout-provenance.js';
import {importNamedGroups, tagsAreGone, themeInks} from './names-import.js';
import {unwrapQuote, attachQuoteTags, quoteManifest, importQuoteGroups, quotePhotoName, quoteLogoName} from './quote-provenance.js';
import {attachFurnitureTags, furnitureManifest, importFurniture, logoShape, staticDateFallback, stampFurnitureImageKeys} from './furniture-provenance.js';
import {restoreRunColors} from './run-colors.js';
import {followOwnText, followSignal, followStyles, inheritPlainBackgrounds, pinChartLabels, pinTableStyle, pinToGrounds, withDerivedColors} from './color-map-follow.js';
import {curvedTexts, drawsLook, exportedShape, lostTextShape, reportDropped, overlayGroups, pictureShadow, importNativeShape, importNativeConnectors, importOverlayPicture, loadShapeGeometry, nativeColorResolver, nativeShapeNames, readDrawnShapes, settleLayers, shapeAlign, shapeRole, shapeText, readColor} from './shape-import.js';
import {assembleOverlayShapes, restoreShapes} from './shape-restore.js';
import {joinWrappedText, rejoinDetachedSpace} from './content-topology.js';
import {restoreEntryIds, usedIdsOf} from './entry-ids.js';
import {restoreUndrawnIcons} from './undrawn-icons.js';
import {applyDocumentProvenance, attachDocumentProvenance, documentProvenance, omitRecoveredVariants, recordContentTopology, recordEntryIds, recordUndrawnIcons, recordListRuns, recordListScalars, recordOverlays, opfSlideOwnership, restoreDocumentProvenance, joinAuthors, splitAuthors, slideListRecord, storedMetadata, exportedThemeView, DEFAULT_AUTHOR, DEFAULT_TITLE, storedSlideIds} from './document-provenance.js';
import {INVALID_XML_CHARACTER, nativeSections, writeSectionList} from './sections.js';
import {DEFAULT_DATE_FORMAT, attachFurnitureFields, zoneDateParts, dateFormatOfField, furniturePartFields, isBareSlideNumber, lineFields, nativeDateField, nativeFieldType} from './furniture-fields.js';
import {attachNativePlaceholders, defaultPlaceholderGeometry, nativeDateText, nativeFurnitureParts, nativePlaceholderForPart, writeNativeMasters} from './native-furniture.js';
import {liftMasterFurniture} from './master-furniture.js';
import {addBackgroundDrawing, addImageDrawing, nativeDrawing, nativeImageDrawing, shownDrawingShapes} from './background-drawing.js';
import {decorationName, decorationReader, settleDecoration} from './master-decoration.js';
import {nameLayouts} from './layout-names.js';
import {gallery} from '@openpresentation/gallery';
import {readTemplate} from './template-import.js';
import {sampleDeck, templatePackage, templateTypes} from './template-export.js';
import {applyTemplateLayouts, deckTemplates, foreignLayoutReference, layoutHasSubtitle, placeholderRegion, readLayoutTag, slideTemplate, writeTemplateLayouts} from './template-layouts.js';
import {importImageOrientation, pictureSource} from './image-import.js';
import {resolveSlideLinks, extractSignals, inheritedTextFormatting, normalizeSignalOptions, themeFactsFor, slideShapeBoxes} from './import-signals.js';
import {arrangeSlide} from './source-arrangement.js';
import {floatText, placeholderFrames, keepShapeSizes, mayFloat, pictureBackground, sizedShapeText, textRoom} from './floating-text.js';
import {applyInherited, listSize, takeInherited, withoutInherited} from './source-formatting.js';
import {currentListPath, currentTags} from './legacy-tags.js';
import {cutPicturesAsShapes, picturesFromCutShapes, OVERLAY_PICTURE_KEYS, recordableImageSource, importDecorationPictures, placeImages, pictureFrame, importImages, importImagePlaceholders, isImagePlaceholderGroup, samePictureAspect, imageName, imageOverlayName, imagePlaceholderGroupName, backgroundImageName, backgroundOverlayName, IMAGE_TREATMENT_KEYS, BACKGROUND_IMAGE_KEYS, IMAGE_PLACEHOLDER_TAG} from './image-provenance.js';
import {dedupeMedia, mediaKey} from './media-dedupe.js';
import {placeWatermarks, importWatermark, importTextWatermark, tagTextWatermarks, watermarkName, watermarkTextName, watermarkBox, watermarkOpacity} from './watermark-provenance.js';
import {placeLogos, importLogo, importLogoPlaceholders, logoName, LOGO_TAG} from './logo-provenance.js';
import {nativeBackgroundFill, opaqueBackgroundFill, nativeImageBackgroundFill, nativePatternPreset, readBackgroundColor} from './background.js';
import {importBackground, readSlideTheme} from './background-import.js';
import {chartHighlightPlan, applyChartHighlight} from './chart-highlight.js';
import {applyBubbleOpacity, applyFilledRadarOpacity, applyPointNameLabels, deleteUnmarkedLabels} from './chart-xy.js';
import {applyStockConstruct} from './chart-stock.js';
import {applyChartErrorBars, applyChartOffset, designerErrorColor, readNativeErrorBars, readNativeOffset, withErrorBarGray} from './chart-error-bars.js';
import {joinPointSeries, splitPointSeries, writePointSeriesWorkbook} from './chart-point-series.js';
import {attachChartPictures, drawnWrongInKeynote, hasChangeBracket, radarLinesOnly, readChartPictures, writeTableFallbacks} from './chart-pictures.js';
import {attachMath, raiseMath, readMath, signMath, withEquations} from './math.js';
import {orderChartSeries} from './chart-order.js';
import {markLoneLinePoints} from './chart-lone-points.js';
import {curvedTextName, curvedTextRecord, drawEffects, lineXml, linkShapeBlocks, shapeBlockRecord, writeShapeBlocks} from './shape-blocks.js';
import {groupOverlays, overlayGroupMembers} from './overlay-groups.js';
import {connectorName, connectorRecord, writeConnectors} from './connectors.js';
import {themeSlotColors, schemeColorTable, surfaceSchemeColors, addTransformedColors, writeSchemeColors, writeChartexSchemeColors, authoredLiteralColors, writeThemeColors, schemeColorValue, schemeBackgroundFill, schemeBackgroundValue, defaultTextSchemeValues, tableTextSchemeValue, solidColorXml, writeMasterBackground, inheritLayoutBackground, readThemeSlotColors, recoverColorScheme, recoverTheme, presentationThemePath, variantFromColorMap} from './theme-colors.js';
import {dropLanguagesReadFromText, languageDiagnostics, leftToRightPieces, observeLanguage, observedRtl, partScriptFonts, physicalAlignment, planScriptFonts, planSlideThemes, reconcileLanguage, reportPerSlideNotesScriptFonts, runLanguageFonts, runLanguageTag, stripRunScriptFonts, themeEastAsianFromLatin} from './script-fonts.js';
import { webpToPng, svgToPng, readLocalFile, readImageFile } from '#image-fallback';
import { prepareSvg, svgDataUriBytes, svgRasterScale, attachSvgPictures, svgBlipRelationship } from './svg-image.js';
import { DIAGRAM_UNAVAILABLE, diagramName, diagramPlaceholderName, importDiagramGroups, importDiagrams, mapChartName, tagDiagrams } from './diagram-provenance.js';
import { DIAGRAM_BASELINE_SHARE, DIAGRAM_MIN_PITCH, diagramShapes, writeDiagramGroups } from './diagram-shapes.js';
import { chartPaletteSchemes, applyChartSchemeColors, chartPaletteAlphas, applyChartSeriesAlpha } from './chart-scheme-colors.js';
import { rasterMetadata, pictureTransform, normalizeImageOrientation } from './image-geometry.js';
import {
  backgroundSettings, isPlacedPicture, resolveDecoration, catalogRecords, clrMapAttributes, DIAGRAM_SHAPE_FAMILIES, diagramPalette, documentIcons, hasMath, mathEngine, ensureDiagrams, ensureIcons, expandPictures, parseIconReference, resolveIcon, ensureShapes, groupsAxisTicks, groupsDataRange, GROUPED_LABEL_CODE, paintDiagram, ENGINE_DEFAULT_COLOR_SCHEME, normalizeColorVariant, chartSchemeSeries, chartSlicePlan, CHART_SLICE_SEPARATOR_PX, chartPaletteForFill, chartColorsAsWritten, funnelPointColorCount, funnelLabelContrastDiagnostic, funnelStepColors, chartHighlightAuthored, chartHighlightScheme, chartLabelMarks, chartSeriesLabelColor, chartSoftColors, chartSeriesPalette, chartLayerDataLabels, chartTextSize as coreChartTextSize, codeHighlightBands, codeHighlightColors, codeHighlightLines, codeSyntaxPaletteForRoles, readableSchemeColor, codeLineNumbers, codeLineRuns, codeSyntaxPaletteForScheme, composeSlide, resolveFurnitureContent, emphasisSurface, blockSurfaceLayers,
  ENGINE_DEFAULT_FONT_SCHEME, arrangementText, bindNoBreak, unbindNoBreak, defaultSlideBackground, fitImage, fitText, intrinsicImageAspect, itemAlignment, pictureOverlay, layoutTable, layoutWatermark, metricPillFill, metricSentimentColors, metricTrendMark, metricValueColor, metricGaugeDrawing, resolveCanvasDimensions, resolveColorRoles, resolveFontFamilies,
  chartCircleSquare, chartNumberLanguage, chartPlotInset, chartRadarPlotInset, chartXyPlotInset, chartAreaLabels, chartAreaLabelSpans, chartBarGeometry, chartBarSeriesOffset, chartComboLabels, chartLabelPlaces, chartTrendStrokes, chartLabelText, columnValueLabel, stackCategoryValues, chartBubbleExportScale, chartBubbleRadii, horizontalBarPlot, LIST_RULE_WIDTH, LIST_ACCENT_RULE_WIDTH, languageInEffect, quoteLanguage, resolveChartColors, resolveReference, resolveScriptFonts, resolveTextStyle, shapeTextColor, textColorForFill, textWidthMeasurer, timelineBlockShape, timelineMarkerShapes, timelineTextColor, tokenizeCode, TABLE_CELL_PADDING, chartWaterfallColors, hairlineColor, chartTextColor, chartItemBackdrop, chartTextBackdrop, slideChartBackdrop,
  timelineStatusWordsFor,
  tableGap, tableCellFill,
  colorContrast, metricGaugeTrackFill, pictogramIconShare, CHART_PULLED_SLICE, CHART_SERIES_OUTLINE_WIDTH, chartAxisFontPx, chartAxisStyle, chartSeriesColors, chartSeriesStyles, chartTakesStyle, chartBarCorner, chartBarGapWidth, chartBarGrouping, chartBarRadius, chartLabelFontPx, chartSliceForm, chartSliceRadius, formatChartLabelPercent,
} from "@openpresentation/opf/composition";
import { chartBands, chartBandRanges, chartBandFill, chartBandMutedColor, bandLabelColor, BULLET_GAP_WIDTH, BULLET_TARGET_SHARE, BULLET_TARGET_WIDTH_PX } from "@openpresentation/opf/composition";
import { chartErrorBarColor, chartErrorBarsSupported, chartMapPlan, chartOffsetSupported, chartSeriesEntries, withComboSeries } from "@openpresentation/opf/composition";
import { bandPlan, bandChartType, bandAxisOptions, applyChartBands, applyBulletTarget, readNativeBands } from "./chart-bands.js";
import { colorContext, markColorContext, textColorContext, resolveColorRefValue, resolveExportColor, resolveVariableColors } from "./color-ref.js";
import { strToU8, unzipSync, zipSync } from "fflate";
import { clipPosterPng } from './clip-poster.js';
import { readPlainCharacters } from './plain-characters-import.js';
import { XMLParser, keepParsedXml } from "./xml.js";
import {
  hasContentVariables,
  isTemplate,
  OPFCatalogsOptionError,
  resolveSlideContext as resolveCoreSlideContext,
  resolveSlideVariables,
  resolveVariables,
  validate
} from "@openpresentation/opf";
import {MODEL_LABEL, assetSource, clipLength, clipValue, modelValue, placeModelLabels, selectViews, slideAdvance, slideClips, slideReveal, slideTransition} from "@openpresentation/opf";
import {readModelFile} from "@openpresentation/opf/model-file";
import {omittedComments, planComments, readComments, writeComments} from './comments.js';
import {writeLocks} from './locks.js';
import {nameMorphObjects, restoreMorphNames} from "./morph.js";
import {animatedSteps, clickSignature, importReveals, partsOf} from "./reveals.js";
import {importClips, mp4Seconds, mp4Size, readPlayback, tagClips, writePlayback} from "./playback-parts.js";
import {importModels, modelRecord, planModelMoves, tagModels, writeModels} from "./model-parts.js";
import {checkFormat, checkImportedFormat, isValidFormat} from "./format-check.js";
import {backgroundInFormat, inFormat, pictureItself} from './format-form.js';
import {OPFPptxError} from './errors.js';
import {exportHyperlink, slideLinkNumber, slideLinkResolver, slideLinkTargets} from './slide-links.js';
import {readInputZip} from './input-safety.js';
const V2_CURRENT_RICH=Symbol('current native scalar rich paragraph');
export {OPFPptxError} from './errors.js';

export {checkTypefaces, inventoryTypefaces, packageFontsUsed, THEME_SCRIPT_SUPPLEMENTS} from './typeface-inventory.js';
export {OFFICE_SAFE_TYPEFACES, officeSafeTypeface} from './safe-typefaces.js';

/**
 * LH-28: the Latin text typefaces a finished PPTX names that are not Office-safe (on every Windows and macOS machine and
 * measured exactly by OPF): a viewer without one substitutes another font and can break lines differently. Export with
 * `typefaces: 'safe'` to write their Office-safe equivalents instead.
 */
export function typefacesNotOfficeSafe(input) {
  // DD-30: a typeface the file embeds is drawn from its own face wherever it opens.
  const entries = readInputZip(input), embedded = embeddedTypefacesIn(entries);
  return unsafeTypefacesIn(entries).filter(family => !embedded.has(family));
}

/**
 * The note an export shows for `families` (the result of typefacesNotOfficeSafe): the one sentence the command line reports as
 * `pptx/typeface-not-office-safe` and the MCP viewer lists with its other export notes. Empty families give no note.
 */
export function typefacesNotOfficeSafeMessage(families) {
  if (!families?.length) return undefined;
  const one = families.length === 1;
  return `The PPTX names ${families.join(', ')}, which ${one ? 'is' : 'are'} not on every Windows and macOS machine or not measured exactly by OPF. A viewer without ${one ? 'it' : 'them'} substitutes another font, and lines can break differently from the preview.`;
}

// opf#1297: the deck before a view was chosen, for a comment on a block of another view.
const COMMENTED_DECK = Symbol('commented deck');

// LH-20: draw each slide with `options.slideRasterizer` (default: opf-render's toPng, an optional peer) and export the picture
// deck: no layout, fonts or provenance of the source deck reach the file, only the pictures, their alt text and the notes.
async function pictureSlidesPptx(presentation, options) {
  const scale = options.scale ?? PICTURE_SCALE, rasterizer = options.slideRasterizer ?? defaultSlideRasterizer;
  let deck;
  try {
    deck = await pictureDeck(presentation, slide => rasterizer(presentation, slide, {scale, fonts: options.fonts, catalogs: options.catalogs, date: options.date, onDiagnostic: options.onDiagnostic}));
  } catch (error) {
    if (error instanceof OPFPptxError) throw error;
    const code = error?.code === 'slide-rasterizer-unavailable' ? 'slide-rasterizer-unavailable' : 'slide-render-failed';
    throw new OPFPptxError(code, code === 'slide-rasterizer-unavailable' ? errorMessage(error) : `A slide could not be drawn for the pictures-only PPTX: ${errorMessage(error)}`, {cause: errorMessage(error), ...(error?.path ? {path: error.path} : {})});
  }
  if (options.comments && presentation.comments) {
    // A picture has no blocks: each comment goes on its slide.
    deck.slides.forEach((slide, index) => { slide.id = `slide-${index + 1}`; });
    deck.comments = planComments(presentation, options[COMMENTED_DECK]).map(({comment, slide}) => { const {block, ...rest} = comment; return {...rest, slide: deck.slides[slide].id}; });
  } else if (omittedComments(presentation)) options.onDiagnostic?.(omittedComments(presentation));
  const {as, scale: _scale, slideRasterizer, typefaces, embedFonts, variables, svgRasters, ...rest} = options;
  return toPptx(deck, {...rest, provenance: false, bodyText: undefined});
}
export {DEFAULT_SIGNAL_LIMITS, SIGNALS_VERSION, isMonospaceFamily} from './import-signals.js';

export const packageName = "@openpresentation/opf-pptx";

export const releaseLane = Object.freeze({
  githubRepository: "OpenPresentation/opf",
  directory: "packages/pptx",
  npmPackage: "@openpresentation/opf-pptx",
  compatibilityPackage: "@openpresentation/opf",
  rendererPackage: "@openpresentation/opf-render"
});

export const runtimePolicy = Object.freeze({
  hostedServiceInCriticalPath: false,
  telemetry: false,
  commercialSdkInCriticalPath: false,
  requiredAiDependency: false,
  requiredLibreOfficeDependency: false,
  requiredNetworkCalls: false,
  deterministicLocalExecution: true
});

const FIXED_TIMESTAMP = "1980-01-01T00:00:00Z";
// RR-105 (#1290): the neutral author and application name of the parts OPF writes instead of the package writer's own.
// fflate derives the DOS zip date from local-time fields, so build this from
// local components: a UTC instant rolls back to 1979 west of UTC (below
// fflate's 1980 floor) and would otherwise yield timezone-dependent bytes.
const FIXED_ZIP_DATE = new Date(1980, 0, 1, 0, 0, 0);
// Explicit stamps overwrite these fields after ZIP generation. Keep the
// temporary instant well inside fflate's range even if the host changes TZ.
const EXPLICIT_ZIP_SENTINEL = new Date('2000-01-01T12:00:00Z');
const CANONICAL_SCHEMA = "https://openpresentation.org/schema/opf/v1";
const EMUS_PER_INCH = 914400;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  textNodeName: "#text",
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: false
});
// Keep numeric character references (notably CR) in native core text. This is
// scoped to properties; the ordinary slide/relationship parser is unchanged.
const coreTextParser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: "", textNodeName: "#text",
  parseAttributeValue: false, parseTagValue: false, trimValues: false, htmlEntities: true
});

const ROOT_PAYLOAD_FIELDS = [
  "text",
  "list",
  "bullets",
  "image",
  "video",
  "model",
  "embed",
  "chart",
  "table",
  "code",
  "metric",
  "quote",
  "timeline",
  "diagram"
];

const DIMENSION_PRESETS = Object.freeze({
  widescreen: Object.freeze({ widthInches: 13.333333, heightInches: 7.5 }),
  "16:9": Object.freeze({ widthInches: 13.333333, heightInches: 7.5 }),
  standard: Object.freeze({ widthInches: 10, heightInches: 7.5 }),
  "4:3": Object.freeze({ widthInches: 10, heightInches: 7.5 }),
  "16:10": Object.freeze({ widthInches: 10, heightInches: 6.25 }),
  letter: Object.freeze({ widthInches: 11, heightInches: 8.5 }),
  "1:1": Object.freeze({ widthInches: 7.5, heightInches: 7.5 }),
  "4:5": Object.freeze({ widthInches: 7.5, heightInches: 9.375 }),
  "9:16": Object.freeze({ widthInches: 7.5, heightInches: 40 / 3 }),
  a4: Object.freeze({ widthInches: 11.69, heightInches: 8.27 })
});

// The `catalogs` option is core's registered catalogs (`Catalog[]`). A value that is no array is core's
// OPFCatalogsOptionError (code `invalid-catalogs`) up front; core checks each entry where it resolves a reference.
function checkCatalogs(entry, catalogs) {
  if (catalogs !== undefined && !Array.isArray(catalogs)) throw new OPFCatalogsOptionError(entry, `got ${catalogs === null ? 'null' : typeof catalogs}`);
}

// NT-09: `reader` names the application the file is written for and stands for a set of the options below (src/reader-options.js).
import {withReader} from './reader-options.js';
export {READERS, readerOptions} from './reader-options.js';


export async function toPptx(input, options = {}) {
  return keepParsedXml(() => writeDeck(input, options));
}

/** The deck's design as a PowerPoint template (.potx): its colors, fonts, slide master and every layout it can use, with one empty title slide or, with `slides: 'keep'`, the deck's own slides (src/template-export.js). */
export async function toPotx(input, options = {}) {
  const {slides = 'none', catalogs = [gallery], ...rest} = options, settings = {...rest, catalogs};
  if (!['none', 'keep'].includes(slides)) throw new OPFPptxError('invalid-slides-option', "toPotx: `slides` is 'none' or 'keep'.", {path: 'options.slides'});
  if (settings.as === 'images') throw new OPFPptxError('invalid-as-option', "as: 'images' makes pictures of slides, and a template has none to keep.", {path: 'options.as'});
  checkCatalogs('toPotx', settings.catalogs);
  return keepParsedXml(async () => {
    const zipped = entries => zipSync(Object.fromEntries(Object.entries(entries).map(([path, bytes]) => [path, [bytes, {level: 6, mtime: settings.zipDate ?? FIXED_ZIP_DATE}]])));
    if (slides === 'keep') {
      const entries = unzipSync(await writeDeck(input, settings)), types = '[Content_Types].xml';
      return zipped({...entries, [types]: encodeText(templateTypes(decodeText(entries[types])))});
    }
    const document = parseInput(input);
    const {deck, layouts} = sampleDeck(document, settings.catalogs);
    // A finding on a sample slide says nothing the author can act on.
    const written = await writeDeck(deck, {...settings, provenance: 'full', onDiagnostic: diagnostic => { if (!/^slides\b/.test(diagnostic.path ?? '')) settings.onDiagnostic?.(diagnostic); }});
    return zipped(templatePackage(unzipSync(written), layouts, deck.design));
  });
}

async function writeDeck(input, options) {
  options = withReader(options);
  if (options.bodyText !== undefined && !['measured', 'native'].includes(options.bodyText)) {
    throw new OPFPptxError('invalid-body-text-mode', 'bodyText must be measured or native.', {path: 'options.bodyText'});
  }
  if (options.imageFormat !== undefined && !['compatible', 'preserve'].includes(options.imageFormat)) {
    throw new OPFPptxError('invalid-image-format', 'imageFormat must be compatible or preserve.', {path: 'options.imageFormat'});
  }
  if (options.slideNumberFields !== undefined && !['static', 'live'].includes(options.slideNumberFields)) {
    throw new OPFPptxError('invalid-slide-number-option', "slideNumberFields must be 'static' or 'live'.", {path: 'options.slideNumberFields'});
  }
  if (options.provenance !== undefined && !['full', 'references-only', false].includes(options.provenance)) {
    throw new OPFPptxError('invalid-provenance-option', "provenance must be 'full', 'references-only' or false.", {path: 'options.provenance'});
  }
  if (options.footerText !== undefined && !['native', 'shape'].includes(options.footerText)) {
    throw new OPFPptxError('invalid-footer-text-option', "footerText must be 'native' or 'shape'.", {path: 'options.footerText'});
  }
  if (options.typefaces !== undefined && !['selected', 'safe'].includes(options.typefaces)) {
    throw new OPFPptxError('invalid-typefaces-option', "typefaces must be 'selected' or 'safe'.", {path: 'options.typefaces'});
  }
  if (options.embedFonts !== undefined && !['none', 'open'].includes(options.embedFonts)) {
    throw new OPFPptxError('invalid-embed-fonts-option', "embedFonts must be 'none' or 'open'.", {path: 'options.embedFonts'});
  }
  if (options.diagrams !== undefined && !['picture', 'shapes'].includes(options.diagrams)) {
    throw new OPFPptxError('invalid-diagrams-option', "diagrams must be 'picture' or 'shapes'.", {path: 'options.diagrams'});
  }
  if (options.comments !== undefined && typeof options.comments !== 'boolean') {
    throw new OPFPptxError('invalid-comments-option', 'comments must be true or false.', {path: 'options.comments'});
  }
  if (options.as !== undefined && !['native', 'images'].includes(options.as)) {
    throw new OPFPptxError('invalid-as-option', "as must be 'native' or 'images'.", {path: 'options.as'});
  }
  if (options.scale !== undefined && (options.as !== 'images' || typeof options.scale !== 'number' || !(options.scale >= 0.1 && options.scale <= 8))) {
    throw new OPFPptxError('invalid-scale-option', "scale applies to as: 'images' and is a number from 0.1 to 8.", {path: 'options.scale'});
  }
  // OPF 0.15 (FA-23): the host's registered catalogs (core `Catalog[]`, matched by `source`, never fetched) reach every core
  // call that resolves a reference. Strict export (`strictReferences`, default `strictAssets`) fails on a reference that
  // resolves nowhere instead of composing automatically or drawing with the engine default.
  checkCatalogs('toPptx', options.catalogs);
  options = {...options, strictReferences: options.strictReferences ?? options.strictAssets === true};
  // The document as given, before the deck-wide variable pass: the furniture manifest records the authored header and footer text.
  // The pictures it names from registered libraries are entries of its assets from here on.
  const {document: authored, missing: missingPictures} = await expandPictures(parseInput(input), {catalogs: options.catalogs});
  // A file for a later version of OPF is written as this version can draw it (validation names what that leaves out).
  let presentation = firstViews(resolveTemplateInput(deckForThisVersion(authored).presentation, options), options);
  assertValidBoundary(presentation);
  options[COMMENTED_DECK] = authored;
  for (const {path, code, message, suggestions} of missingPictures) options.onDiagnostic?.({code, path: path.slice(1).replaceAll('/', '.'), message: `${message}${suggestions ? ` Did you mean ${suggestions.slice(0, 3).join(', ')}?` : ''}`});
  // In a browser core loads each diagram type on demand: load the deck's before anything composes it (a no-op in Node).
  await ensureDiagrams(presentation);
  // SH-02: and the preset geometry when the deck has shapes (a no-op in Node); SH-07: and when it writes its diagrams as shapes.
  await ensureShapes(presentation, {diagrams: (options.diagrams ?? 'shapes') === 'shapes', catalogs: options.catalogs});
  // LH-14: and the icon sets it names (the gallery loads each set on first use) and the SVG files of its icons, when the host reads files.
  await ensureIcons(presentation, {catalogs: options.catalogs, ...(options.readIconSource ? {readSource: options.readIconSource} : {})});
  // opf#509: the engine that measures and draws equations, from opf-render (an optional peer).
  if (hasMath(presentation) && !mathEngine()) {
    try { await (await import('@openpresentation/opf-render/math')).loadMath(); }
    catch (error) { options.onDiagnostic?.({code: 'math-not-loaded', path: 'slides', message: `The equations are placed by an estimate of their size: @openpresentation/opf-render, which measures them, is not installed (${errorMessage(error)}).`}); }
  }
  // LH-20: a pictures-only PPTX is the picture deck of the drawn slides, exported like any deck (src/picture-slides.js).
  if (options.as === 'images') { if(options.fonts?.registry?.fontNames)await options.fonts?.ensure?.(presentation,{catalogs:options.catalogs,...(options.date?{date:options.date}:{}),renderOptions:{catalogs:options.catalogs,...(options.date?{date:options.date}:{})}}); return pictureSlidesPptx(presentation, options); }
  // `options.fonts` is the fonts handle (the renderer's loadFonts()); the exporter reads its measurement, wrapped so the package names the
  // chosen family (FF-31). Internally `options.textMeasurement` is that wrapped measurement; it is not a public option.
  options = {...options, textMeasurement: chosenFamilyMeasurement(options.fonts?.textMeasurement,options.fonts?.registry?.fontNames), svgRasters: new Map(), nativeMeasurementRequests: new Set()};
  // LH-28: safe mode measures each Latin text family as the Office-safe family it is written as, so composition lays out the
  // text PowerPoint draws on any machine. The design class of a family (sans-serif, serif, monospace) comes from the font
  // scheme records the slides resolve.
  const safeTypeface = options.typefaces === 'safe' ? (() => {
    const classes = typefaceClasses(presentation.slides.flatMap((slide, index) => {
      const core = coreContext(presentation, index, {...options, textMeasurement: undefined});
      const {fontScheme, fontSchemeFamilies: [heading, body]} = core.resolved;
      return [{...fontScheme, heading, body}, {code: core.options.fontFamilies?.code}];
    }));
    const cache = new Map(), replaced = new Map();
    const safe = family => {
      if (!cache.has(family)) {
        const target = officeSafeTypeface(family, classes);
        cache.set(family, target);
        if (target !== family && !/^(?:sans-serif|serif|monospace)$/i.test(family)) replaced.set(family, target);
      }
      return cache.get(family);
    };
    return Object.assign(safe, {replaced});
  })() : undefined;
  // Demand handles prepare the families this export actually measures, including an explicit Office-safe mapping.
  if(options.fonts?.registry?.fontNames)await options.fonts?.ensure?.(presentation,{catalogs:options.catalogs,...(options.date?{date:options.date}:{}),renderOptions:{catalogs:options.catalogs,...(options.date?{date:options.date}:{})},preserveChosenFamilies:true,...(safeTypeface?{mapFamily:safeTypeface}:{})});
  if (safeTypeface) options = {...options, safeTypeface, textMeasurement: safeMeasurement(options.textMeasurement, safeTypeface)};
  // The renderer remains optional for custom measurement providers. Its public script planner supplies the same
  // shaping/measurement segmentation as preview when installed; the selected native family wrapper stays outside it.
  if (options.textMeasurement) {
    try { options.createScriptFonts = (await import("@openpresentation/opf-render/fonts")).createScriptFonts; }
    catch (error) { if (error?.code !== "ERR_MODULE_NOT_FOUND") throw error; }
  }

  // opf#509: from here on one private character stands for each equation (src/math.js); the finished package gets PowerPoint's own.
  const signed = signMath(presentation);
  if (signed) presentation = signed.presentation;
  const context = resolvePresentationContext(presentation, {...options,textMeasurement:undefined});
  if (signed) context.math = {equations: signed.equations, picture: mathPictures(presentation, options)};
  context.listMarkers = new Map();
  context.imagePlaceholders = new Map();
  // opf-pptx#221: the placeholder panels written as one native group, and the OPF_IMAGE_PLACEHOLDER_V1 records of image blocks.
  context.imagePlaceholderGroups = new Set();
  context.imagePlaceholderTags = new Map();
  context.imageCalloutTags = new Map();
  context.tableHeaders = new Map();
  // The names of the tables with a color scale and of the tile maps, whose fills form one ramp (color-map-follow.js pinToGrounds).
  context.colorRamps = new Set();
  // FA-23: every exported image picture (image blocks, the alt-text form of an image background, timeline pictures) and
  // every image overlay shape, by object name (src/image-provenance.js).
  context.images = new Map();
  context.imageOverlays = new Map();
  // LH-02: the gradient scrims of each slide part, by shape name (attachScrims).
  context.scrims = {};
  context.svgPictures = new Map();
  context.pictureText = new Map();
  // Diagrams: every generated diagram picture and placeholder name, and their OPF_DIAGRAM_V1 records (full provenance only).
  context.diagrams = new Set();
  context.diagramTags = new Map();
  // SH-07: `diagrams: "shapes"`: each diagram group's children (src/diagram-shapes.js), by the name of the shape that stands in for it.
  context.diagramMode = options.diagrams ?? 'shapes';
  context.diagramGroups = new Map();
  // 0.38: the preview of each slide that draws a map chart (text as text), and the names of the map charts written as shapes.
  context.mapPreviews = new Map();
  context.mapCharts = new Set();
  context.watermarks = new Map();
  context.textWatermarks = new Map();
  context.logos = new Map();
  context.logoPlaceholderTags = new Map();
  context.bulletImages = new Map();
  context.backgroundFills = new Map();
  // The shapes of each slide's background drawing (src/background-drawing.js).
  context.backgroundDrawings = [];
  context.cardTags = new Map();
  context.surfaceTags = new Map();
  context.mediaTags = new Map();
  // opf#1865: the clips embedded as native videos, by the name of their picture.
  context.clips = new Map();
  context.clipTags = new Map();
  // The 3D models, by the name of their still picture, and the OPF_MODEL_V1 records of that picture and of their labels.
  context.models = new Map();
  context.modelTags = new Map();
  context.playback = {presentation, options};
  // opf#1297: the comments to write, and for each slide the names of the objects drawn for each payload, which a comment on a block sits on.
  context.comments = options.comments ? planComments(presentation, options[COMMENTED_DECK]) : [];
  context.drawnObjects = presentation.slides.map(() => []);
  // opf#250: the objects that are one point of a list or timeline, or one series of a chart, by name.
  context.revealParts = new Map();
  const omitted = options.comments ? undefined : omittedComments(presentation);
  if (omitted) options.onDiagnostic?.(omitted);
  // FR-08: the OPF_EMBED_V1 records of the embeds' pictures and card panels (full provenance), and each card panel's description (its group's alt text).
  context.embedTags = new Map();
  context.embedCards = new Map();
  context.provenanceMode = options.provenance ?? "full";
  context.headingTags = new Map();
  context.plainTextTags = new Map();
  context.nativeBodies = new Map();
  context.nativeTitles = new Set();
  // FR-13 C: the subtitles bound to a Subtitle placeholder (nativeSubtitles), and per template key whether its layout declares one.
  context.nativeSubtitles = new Set();
  context.subtitleLayouts = new Map();
  // RR-105: a fixed-break title whose first line starts apart from the others: its paragraph margins (px), written by nativeTitleAutofit.
  context.titleMargins = new Map();
  // RR-105 (opf#1291, PowerPoint probe 4): bound titles that 0.33.0 wrote as free boxes; their end-of-paragraph marks take the body face.
  context.titleEndMarks = new Set();
  context.timelineTags = new Map();
  // LH-108 to LH-110: the shapes a chart's value list, stacked names and reference marks are drawn with (src/chart-marks.js).
  context.chartMarkTags = new Map();
  context.referenceTags = new Map();
  // LH-07: the shapes of the step badges, connectors and flows of a layout's sequence regions (src/step-badges.js).
  context.stepTags = new Map();
  // SH-09: the pyramids and matrices of a layout's arrangement regions: live SmartArt frames and their tags, or native shapes (src/smart-art.js).
  context.smartArt = new Map();
  context.smartArtTags = new Map();
  context.arrangementTags = new Map();
  context.iconTags = new Map();
  // FR-12: the number chips of numbered lists (numbering[].chip), tagged for the import.
  context.numberChipTags = new Map();
  // LH-130: the accent rule core sets above a cover's or section's title (src/title-rule.js).
  context.titleRuleTags = new Map();
  // FR-18: the native lines of block rules (src/title-rule.js).
  context.blockRuleTags = new Map();
  context.quoteTags = new Map();
  context.quotePhotos = new Map();
  context.furnitureTags = new Map();
  context.furnitureImages = new Map();
  context.furnitureFields = new Map();
  context.furnitureManifests = new Map();
  context.nativeFurniture = new Map();
  context.nativeFurnitureBands = new Map();
  context.nativeParts = new Map();
  context.footerText = options.footerText ?? 'native';
  // RR-72: each slide's furniture parts and the object names of their shapes, for the slide master and layouts.
  context.furnitureParts = [];
  // RR-81: the 0.19 template each slide uses (its native slide layout) and the objects bound to a region placeholder.
  context.templateSlides = [];
  // RR-102: 'live' is the default (the Slide number box is checked and PowerPoint renumbers); 'static' is for Keynote targets (RR-91).
  context.staticSlideNumbers = options.slideNumberFields === 'static';
  context.automaticSlides = [];
  context.placeholderBindings = new Map();
  context.hostDate = options.date;
  context.authored = authored;
  context.codeTags = new Map();
  context.captionTags = new Map();
  context.footnoteTags = new Map();
  context.metricTags = new Map();
  context.metricDescriptions = new Map();
  context.chartHeadings = new Map();
  context.roundedBars = new Map();
  // OPF 0.40: the icons of the pictogram charts, per chart part (src/chart-pictogram.js).
  context.pictograms = new Map();
  context.frameAlts = new Map();
  context.chartFonts = new Map();
  context.chartPalettes = new Map();
  context.chartex = new Map();
  // opf#1541, opf#1494: each classic chart's frame name with its slide and frame, for the pictures of `mixedCharts: "picture"`.
  context.classicCharts = new Map();
  // RR-54: the authored data form of charts and tables (OPF_DATA_V1) and the datasets map (OPF_DATASETS_V1), `full` mode only.
  context.dataRecords = new Map();
  context.dataRecordPaths = new Map();
  context.datasets = presentation.datasets;
  context.datasources = presentation.datasources;
  context.reportDiagnostic = options.onDiagnostic;
  context.safeTypeface = safeTypeface;
  // DD-30: embedFonts "open" writes the open faces the package names (src/embed-fonts.js), from the caller's fonts handle.
  context.embedFonts = options.embedFonts === 'open' ? {fonts: options.fonts, presentation, renderOptions: {catalogs: options.catalogs, ...(options.date ? {date: options.date} : {})}, safeTypeface} : undefined;
  context.imageFormat = options.imageFormat ?? "compatible";
  context.svgRasterizer = options.svgRasterizer;
  // Chartex export mode (FF-22b): 'auto' (default) writes native chartex parts for the constructs the native PowerPoint
  // check confirmed (treemap, histogram, pareto, box-and-whisker, waterfall, funnel) and the clustered column fallback
  // for the unconfirmed map; 'native' writes every supported chartex part; 'fallback' writes clustered columns only.
  // Data-domain fallbacks still apply in every mode (negative categorical histograms and core's multi-series Pareto).
  if (options.chartex !== undefined && !['auto', 'native', 'fallback'].includes(options.chartex)) {
    throw new OPFPptxError('invalid-chartex-mode', 'chartex must be auto, native or fallback.', {path: 'options.chartex'});
  }
  context.chartexMode = options.chartex ?? 'auto';
  // SH-09: 'live' (default) writes a pyramid or matrix as live SmartArt where PowerPoint draws it as the preview does; 'shapes' as native shapes.
  if (options.smartArt !== undefined && !['live', 'shapes'].includes(options.smartArt)) {
    throw new OPFPptxError('invalid-smart-art-mode', 'smartArt must be live or shapes.', {path: 'options.smartArt'});
  }
  context.smartArtMode = options.smartArt ?? 'live';
  if (options.backgroundOpacity !== undefined && !['live', 'mixed'].includes(options.backgroundOpacity)) {
    throw new OPFPptxError('invalid-background-opacity', 'backgroundOpacity must be live or mixed.', {path: 'options.backgroundOpacity'});
  }
  context.mixBackgrounds = options.backgroundOpacity === 'mixed';
  if (options.mixedCharts !== undefined && !['live', 'picture'].includes(options.mixedCharts)) {
    throw new OPFPptxError('invalid-mixed-charts', 'mixedCharts must be live or picture.', {path: 'options.mixedCharts'});
  }
  context.mixedCharts = options.mixedCharts ?? 'live';
  Object.assign(context, exportTheme(presentation, context, options));
  context.reportedReferences = new Set();
  // I4: the relative image sources this export resolves, by source (filled by resolveImage).
  context.resolvedImageSources = new Map();
  resolvedSources.set(presentation, context.resolvedImageSources);
  // Document references and metadata tags (FF-32, docs/document-roundtrip.md).
  context.documentProvenance = options.provenance === false ? null : documentProvenance(presentation, {
    mode: options.provenance ?? "full",
    // Core's provenance of each slide's resolved layout (resolveSlideContext().resolved.provenance.layout) with its record.
    layoutOf: index => {
      const {resolved} = coreContext(presentation, index, options);
      return resolved.provenance?.layout && resolved.layout ? {...resolved.provenance.layout, record: resolved.layout} : undefined;
    },
    report: diagnostic => options.onDiagnostic?.(diagnostic)
  });
  // CR 7: the document id lives only in the OPF_DOCUMENT_V1 tag, so an export without provenance drops it and says so.
  if (options.provenance === false && typeof presentation.id === 'string' && presentation.id !== '') {
    options.onDiagnostic?.({code: 'document-provenance-omitted', path: 'id', message: 'id is not stored in the PPTX because provenance is off; reimport has no document id.'});
  }
  context.scriptFonts = planScriptFonts(presentation, options.onDiagnostic, {catalogs: options.catalogs});
  context.nativeLatinSlots = createNativeLatinSlots(context.scriptFonts, (language, slideIndex) => resolveScriptFonts(presentation, {slideIndex, ...(language ? {language} : {}), ...(options.catalogs !== undefined ? {catalogs:options.catalogs} : {})}), options.onDiagnostic);
  context.nativeTextFragments = createNativeTextFragments(options.onDiagnostic);
  context.nativeFragmentProfile = (language,slideIndex) => resolveScriptFonts(presentation,{slideIndex,...(language?{language}:{}),...(options.catalogs!==undefined?{catalogs:options.catalogs}:{})});
  context.nativeScalarFragments = createNativeScalarFragments(options.onDiagnostic);
  // RR-102: the deck language every run is written in (lang); a date field that shows English words says en-US instead.
  context.deckLang = context.scriptFonts?.lang ?? 'en-US';
  // Slide section labels become PowerPoint's native section list (src/sections.js).
  // A label is an XML attribute: the characters text runs reject are rejected here too.
  context.sections = presentation.slides.map((slide, index) => {
    if (typeof slide.section !== 'string') return undefined;
    const invalid = INVALID_XML_CHARACTER.exec(slide.section);
    if (invalid) throw new OPFPptxError('invalid-text', `Text contains U+${invalid[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0')} at UTF-16 offset ${invalid.index}, which DrawingML XML cannot represent.`, {path: `slides.${index}.section`});
    return slide.section;
  });
  context.masterBackground = masterBackground(context);
  // RR-96: the master's clrMap is the deck variant's map (a dark deck is the dark map, not hand-inverted colors); a slide whose variant
  // differs writes its own override (exportSlideContext).
  context.clrMap = context.roles.map ? clrMapAttributes(context.roles.map) : undefined;
  context.clrMapOverrides = new Map();
  // RR-96: the scheme-derived colors of the deck (master and layouts) and of each slide (its parts and charts), rewritten to schemeClr in the finished parts.
  const authoredLiterals = authoredLiteralColors(presentation.variables, {...presentation.design, colorScheme: undefined, theme: undefined});
  context.deckSchemeColors = {table: schemeColorTable(context), keep: authoredLiterals};
  context.slideSchemeColors = [];
  // FR-14: per slide, the theme colors its surfaces' items add to its scheme table (surfaceSchemeColors), for the slide part only.
  context.surfaceSchemeColors = [];
  // The chart parts that stand on a fill that stays whatever the background style (followSlideColors).
  context.pinnedCharts = new Set();
  // SH-02: the native parts of each shape block, by object name (src/shape-blocks.js), written into the finished slide parts.
  context.shapeBlocks = new Map();
  // FR-12: the shapes (by path) written with an icon, grouped with its glyph in the finished slide part.
  context.shapeIconGroups = new Set();
  context.overlayGroups = [];
  // OPF 0.40: the tables with icons in their cells, frame name to table path, and what each icon says, by its path (groupTableIcons).
  context.tableIconGroups = new Map();
  context.tableIconLines = new Map();
  context.chartOverlayGroups = new Map();
  // OPF 0.40 (opf#1955): the frame of each chart by its path, and the overlay shapes that stand at a point of a chart, by name.
  context.chartFrames = new Map();
  context.chartCallouts = new Map();
  context.iconAlts = new Map();
  // opf#1415: text boxes whose whole text is one link (a footer social line), by object name: the link is the shape's click link.
  context.linkedTextShapes = new Map();
  context.shapeSchemeColors = new Map();
  // SH-04: the native connectors of the slides' overlays, by object name (src/connectors.js), written into the finished slide parts.
  context.connectors = new Map();
  context.linkSentinels = linkSentinels(presentation);
  // FR-03: the slide number of each slide id, for a `slide:<id>` link (PowerPoint's slide jump).
  context.slideLinkTargets = slideLinkTargets(presentation);
  const properties = packageProperties(presentation, {...context,fonts:exportSlideContext(presentation,0,context,options).fonts});
  const pptx = options[PACKAGE_WRITER]?.(properties) ?? new PackageWriter(properties);

  for (let index = 0; index < presentation.slides.length; index += 1) {
    await addSlide(pptx, presentation, presentation.slides[index], index, context, options);
  }

  // RR-81: when a slide uses a template, every template the deck reaches gets its native layout (registered catalogs, then embedded).
  // A template's placeholders are composed with the options of the first slide that uses it; a template no slide uses, with the
  // options of a slide that would (the deck's header and footer, the template's own design) and no placed-image band.
  const reachableTemplates = deckTemplates(presentation, options.catalogs, reference => resolveReference(presentation, 'layouts', reference, options.catalogs !== undefined ? {catalogs: options.catalogs} : {}));
  if (context.templateSlides.some(Boolean) || reachableTemplates.length || context.automaticSlides.some(Boolean)) {
    const plans = context.templateSlides.filter(Boolean), first = plans[0] ?? context.automaticSlides.find(Boolean) ?? {areaOptions: context.firstSlideOptions};
    const reachable = reachableTemplates;
    for (const plan of plans) if (!reachable.some(template => template.key === plan.template.key)) reachable.push(plan.template);
    context.deckTemplates = reachable.map(template => {
      const used = plans.find(plan => plan.template.key === template.key);
      const colorMap = layoutColorMap(presentation, template, context, options);
      if (used) return {...template, ...(colorMap ? {colorMap} : {}), areaOptions: used.areaOptions};
      // v0.35: a deck that declares no language is read from its text (a slide in a right-to-left script is laid out as Arabic or
      // Hebrew). A template no slide uses has no text to read, so it takes the reading of the first slide, as the theme does:
      // without it the spare layouts of such a deck were left to right while its slides were right to left.
      const read = presentation.language === undefined && context.scriptFonts?.deck?.languageSource === 'text' ? {language: context.scriptFonts.deck.bcp47} : {};
      const core = coreContext({...presentation, ...read, slides: [{layout: template.reference}]}, 0, options).options;
      return {...template, ...(colorMap ? {colorMap} : {}), areaOptions: {...core, fontFamilies: first.areaOptions.fontFamilies, textRasterPadding: options.textRasterPadding, placements: []}};
    });
  }

  // FF-08: pitchFamily per exported family, from each slide's resolved scheme, then the font schemes the document embeds
  // and the registered catalogs its groups name (core catalogRecords).
  context.fontPitch = fontPitchFamilies(presentation.slides.map((slide, index) => exportSlideContext(presentation, index, context, options).fonts),
    catalogRecords(presentation, "fontSchemes", {catalogs: options.catalogs}).map(entry => entry.record));
  // I1: a stated variant the written color maps give back on import needs no record.
  omitRecoveredVariants(context.documentProvenance, index => recoveredVariant(presentation, index, context, options));

  let entries;
  try {
    entries = await pptx.entries({mtime: context.zipDate});
  } catch (error) {
    throw new OPFPptxError("pptxgen-failed", "PPTX generation failed.", {
      cause: errorMessage(error)
    });
  }

  return normalizePptxZip(entries, context);
}

export async function fromPptx(input, options = {}) {
  return keepParsedXml(() => readDeck(input, options));
}

const BAR_RADII = Symbol('rounded bars'), CHART_OVERLAYS = Symbol('chart overlays');

/** A PowerPoint template (.potx) as a deck that starts from it: its design, its slide layouts as embedded layouts, and a title slide (src/template-import.js). */
export async function fromPotx(input, options = {}) {
  if (options.slides !== undefined && !['none', 'keep'].includes(options.slides)) throw new OPFPptxError('invalid-slides-option', "fromPotx: `slides` is 'none' or 'keep'.", {path: 'options.slides'});
  checkCatalogs('fromPotx', options.catalogs);
  return keepParsedXml(() => readTemplate(readPptxZip(input), options, {
    readDeck: (entries, settings) => readPackage({...entries}, settings),
    finish: deck => checkedImport(readableDocument(deck)),
    fail: message => new OPFPptxError('invalid-pptx', message)
  }));
}

const readDeck = (input, options) => readPackage(readPptxZip(input), options);

function checkedImport(presentation) {
  const validation = checkFormat(presentation);
  if (!validation.valid) {
    throw new OPFPptxError("invalid-import-opf", "Imported PPTX did not produce valid OPF.", {
      findings: validation.findings.filter(finding => finding.severity === "error"),
      report: validation
    });
  }
  return presentation;
}

async function readPackage(entries, options) {
  // Opt-in raw shape signals (import-signals.js). Validated first so a bad option fails before any work.
  const signalLimits = normalizeSignalOptions(options.signals, (code, message, details) => new OPFPptxError(code, message, details));
  const arrangement = options.arrangement ?? 'keep';
  if (!ARRANGEMENT_MODES.includes(arrangement)) throw new OPFPptxError('invalid-arrangement-option', `fromPptx: \`arrangement\` is ${ARRANGEMENT_MODES.map(mode => `'${mode}'`).join(' or ')}.`);
  // OPF 0.15 (FA-23): catalogs the host registered (core `Catalog[]`, never fetched). Theme and color-scheme recovery and
  // stored layout ids resolve against them; with none, a color scheme imports inline and no theme id is recovered.
  checkCatalogs('fromPptx', options.catalogs);
  // OPF 0.41: the objects of a Morph have their own names again.
  for (const path of Object.keys(entries)) if (/^ppt\/slides\/slide\d+\.xml$/.test(path)) {
    const xml = decodeText(entries[path]), read = restoreMorphNames(xml);
    if (read !== xml) entries[path] = encodeText(read);
  }
  // opf#1541: the pictures an export for Keynote put beside its live charts are taken off first, so the slides read as they were sealed.
  readChartPictures(entries, decodeText, encodeText);
  // opf#509: and its equations are characters of their texts again.
  const equations = readMath(entries, decodeText, encodeText);
  // OPF 0.40: rounded bars, which an OPF export fills with pictures, are read as the plain bars they stand for (src/chart-form.js).
  const barRadii = new Map();
  for (const path of Object.keys(entries)) {
    if (!/^ppt\/charts\/chart\d+\.xml$/.test(path)) continue;
    const xml = decodeText(entries[path]);
    if (!xml.includes('<c:pictureOptions>')) continue;
    const relationships = parseRelationships(entries, path), pictureOf = id => entries[relationships.get(id)?.path], plain = readRoundedBars(readPictogramPictures(xml, pictureOf), pictureOf);
    if (plain.xml !== xml) entries[path] = encodeText(plain.xml);
    if (plain.radius !== undefined) barRadii.set(path, plain.radius);
  }
  // A symbol key: it is no part of the package, so nothing that walks the parts meets it.
  entries[BAR_RADII] = barRadii;
  // opf#1415: series an OPF export split off for the legend are joined back first, so every later step reads the authored chart.
  for (const path of Object.keys(entries)) {
    if (!/^ppt\/charts\/chart\d+\.xml$/.test(path)) continue;
    const xml = decodeText(entries[path]), joined = joinPointSeries(xml, diagnostic => options.onDiagnostic?.({...diagnostic, path}), () => pointSeriesWorkbookReader(entries, path));
    if (joined !== xml) entries[path] = encodeText(joined);
  }
  // opf#1954: a cut picture the export wrote as a shape is read as the picture it is.
  for (const path of Object.keys(entries)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(path)) continue;
    const xml = decodeText(entries[path]), read = picturesFromCutShapes(xml);
    if (read !== xml) entries[path] = encodeText(read);
  }
  readPlainCharacters(entries, decodeText, encodeText);
  // OPF 0.40: a table exported in one group with the icons of its cells is read as a table on the slide, and a chart with its overlays as a chart.
  const overlays = new Map(), grouped = new Map();
  entries[CHART_OVERLAYS] = overlays;
  for (const path of Object.keys(entries)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(path)) continue;
    const xml = decodeText(entries[path]), loose = ungroupChartOverlays(ungroupTableIcons(xml));
    // opf#250: the animations name these groups.
    if (loose.xml !== xml) { grouped.set(path, xml); entries[path] = encodeText(loose.xml); }
    for (const [name, overlay] of loose.overlays) overlays.set(`${path} ${name}`, overlay);
  }
  const presentationDoc = parseRequiredXml(entries, "ppt/presentation.xml");
  const presentationRoot = presentationDoc["p:presentation"];
  if (!presentationRoot) {
    throw new OPFPptxError("invalid-pptx", "PPTX is missing ppt/presentation.xml.");
  }

  const presentationRels = parseRelationships(entries, "ppt/presentation.xml");
  const slidePaths = resolveSlidePaths(entries, presentationRoot, presentationRels);
  if (entries['ppt/vbaProject.bin']) options.onDiagnostic?.({code: 'macros-left-out', path: 'ppt/vbaProject.bin', message: 'The macros of the file were left out: a presentation has no form for them, and they were not run.'});
  if (slidePaths.length === 0) {
    throw new OPFPptxError("invalid-pptx", /\.(?:template\.main|template\.macroEnabled\.main)\+xml/.test(decodeText(entries['[Content_Types].xml'] ?? new Uint8Array())) ? "PPTX does not contain any slides: it is a template. Read it with fromPotx." : "PPTX does not contain any slides.");
  }

  const core = readCoreProperties(entries);
  const dimensions = dimensionsFromPresentation(presentationRoot);
  let imported = {
    $schema: options.schema ?? CANONICAL_SCHEMA,
    name: core.title || options.fallbackName || "Imported PPTX",
    slides: []
  };

  // FF-07: the language the runs carry. A stored FF-32 reference can still win below.
  const languageThemePath = presentationThemePath(presentationRoot, presentationRels, path => parseRelationships(entries, path), entries);
  // opf-pptx#168: each slide's theme, through its layout and master (several masters carry per-slide script fonts).
  const relatedPart = (path, type) => path ? [...parseRelationships(entries, path).values()].find(rel => rel.type?.endsWith(`/${type}`) && rel.path && entries[rel.path])?.path : undefined;
  // Preserve the legacy package-level inline-code font gate; language votes use
  // the independently validated current-slide ownership below.
  const hasOpfTags = Object.keys(entries).some(path => /^ppt\/tags\/opf/i.test(path));
  const ownedSlides = opfSlideOwnership(entries, slidePaths);
  const hasNativeScalars=Object.entries(entries).some(([path,bytes])=>/^ppt\/tags\//.test(path)&&/\bname\s*=\s*(['"])(?:OPF_TEXT_V2|OPF_NATIVE_FRAGMENTS_V2)\1/i.test(decodeText(bytes)));
  const nativeScalars=new Map(hasNativeScalars?slidePaths.map(path=>[path,readNativeScalarGroups(entries,path,options.onDiagnostic)]):[]);
  const nativeLanguages = nativeLanguageReadView(entries, parseRelationships, options.onDiagnostic,new Map([...nativeScalars].map(([path,scan])=>[path,scan.names])));
  const observedLanguage = observeLanguage({
    preferBaseRuns: ownedSlides,
    slides: slidePaths.map(path => decodeText(nativeLanguages.get(path) ?? entries[path])),
    theme: languageThemePath && entries[languageThemePath] ? decodeText(entries[languageThemePath]) : null,
    themePath: languageThemePath,
    slideThemes: slidePaths.map(path => {
      const theme = relatedPart(relatedPart(relatedPart(path, 'slideLayout'), 'slideMaster'), 'theme');
      return theme ? {path: theme, xml: decodeText(entries[theme])} : null;
    }),
    catalogs: options.catalogs
  });
  if (observedLanguage.language !== undefined) imported.language = observedLanguage.language;
  // RR-105 (#1290): cp:keywords are the deck's keywords (File > Info > Tags in PowerPoint), split on ";".
  if (core.keywords) {
    const keywords = core.keywords.split(";").map(word => word.trim()).filter(Boolean);
    if (keywords.length) imported.keywords = keywords;
  }
  if (core.description) imported.description = core.description;
  if (core.author) imported.author = splitAuthors(core.author);
  const themeDesign = importThemeDesign(entries, presentationRoot, presentationRels, options.catalogs);
  const design = {...themeDesign.design, ...(dimensions ? {dimensions} : {})};
  if (Object.keys(design).length) imported.design = design;

  // Layouts and the master are read once however many slides inherit a placeholder from them (RR-11).
  const cached = read => { const memo = new Map(); return path => { if (!memo.has(path)) memo.set(path, read(path)); return memo.get(path); }; };
  const cachedRelationships = cached(path => parseRelationships(entries, path)), cachedPart = cached(path => parseOptionalXml(entries, path));
  // RR-72: the furniture a slide shows from its layout and slide master (src/master-furniture.js), read once per part.
  const inheritedParts = new Map();
  const inheritedPart = path => {
    if (!path) return undefined;
    if (!inheritedParts.has(path)) {
      const element = /slideMaster/.test(path) ? 'p:sldMaster' : 'p:sldLayout', root = cachedPart(path)?.[element];
      const tree = root?.['p:cSld']?.['p:spTree'];
      inheritedParts.set(path, root ? {path, root, relationships: cachedRelationships(path), shapes: nativeTextShapes(tree), pictures: nativePictures(tree),
        paragraphs: nativeShapeParagraphs(decodeText(entries[path]), element)} : undefined);
    }
    return inheritedParts.get(path);
  };
  const relatedPath = (path, type) => path ? [...cachedRelationships(path).values()].find(rel => rel.type === `http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}` && rel.targetMode !== 'External' && entries[rel.path])?.path : undefined;
  // RR-81: the OPF_LAYOUT_V1 tag of each slide's layout (a 0.19 template layout), read once per layout part.
  const layoutTags = new Map();
  const layoutTagOf = (layoutPath, index) => {
    if (!layoutPath) return undefined;
    if (!layoutTags.has(layoutPath)) layoutTags.set(layoutPath, readLayoutTag(entries, layoutPath, message => options.onDiagnostic?.({code: 'invalid-layout-provenance', path: `slides.${index}.layout`, message})));
    return layoutTags.get(layoutPath);
  };
  // FR-03: a slide jump is `slide:<id>` again: the target's stored id, else `slide-<n>` for a slide a link names.
  const slideLinks = slideLinkResolver({slidePaths, storedIds: storedSlideIds(entries, slidePaths)});
  const furnitureContexts = slidePaths.map((slidePath, index) => {
    const root = parseRequiredXml(entries, slidePath)['p:sld'];
    if (!root) throw new OPFPptxError('invalid-pptx', `PPTX slide is not a PresentationML slide: ${slidePath}.`, {path: slidePath});
    const tree = root['p:cSld']?.['p:spTree'], relationships = slideLinks.attach(parseRelationships(entries, slidePath));
    const layoutPath = relatedPath(slidePath, 'slideLayout'), layoutTag = layoutTagOf(layoutPath, index);
    return {root, relationships, shapes: nativeTextShapes(tree), pictures: nativePictures(tree), layoutTag, nativeLayoutType: cachedPart(layoutPath)?.['p:sldLayout']?.type,
      // opf#1828: a slide PowerPoint made. A slide OPF exported whose tags no longer read is still OPF's own.
      foreignSlide: !layoutTag && ![...relationships.values()].some(({path}) => /^ppt\/tags\/opf/i.test(path ?? '')), foreignLayout: layoutTag ? undefined : foreignLayoutReference(cachedPart(layoutPath)?.['p:sldLayout'], options.catalogs),
      // RR-81: a region placeholder typed into in PowerPoint has no xfrm of its own; it sits where the template layout puts it.
      layoutBounds: layoutTag ? shape => {
        const ph = shape?.['p:nvSpPr']?.['p:nvPr']?.['p:ph'];
        if (ph?.idx === undefined) return undefined;
        const match = asArray(cachedPart(layoutPath)?.['p:sldLayout']?.['p:cSld']?.['p:spTree']?.['p:sp']).find(candidate => candidate?.['p:nvSpPr']?.['p:nvPr']?.['p:ph']?.idx === ph.idx);
        return match ? shapeBounds(match['p:spPr']?.['a:xfrm']) ?? undefined : undefined;
      } : undefined,
      // RR-11: native footer placeholders resolve their position through the layout and master.
      path: slidePath, slideWidth: Number(presentationRoot['p:sldSz']?.cx), slideHeight: Number(presentationRoot['p:sldSz']?.cy), defaultTextStyle: presentationRoot['p:defaultTextStyle'], relationshipsOf: cachedRelationships, readPart: cachedPart,
      paragraphs: nativeShapeParagraphs(decodeText(entries[slidePath])),
      readPicture: picture => importPicture(entries, picture, slidePath, relationships,
        diagnostic => options.onDiagnostic?.({...diagnostic, path: `slides.${index}.design`})),
      inherited: () => {
        const layout = relatedPath(slidePath, 'slideLayout'), master = relatedPath(layout, 'slideMaster');
        return Object.fromEntries([['layout', inheritedPart(layout)], ['master', inheritedPart(master)]].filter(([, part]) => part).map(([on, part]) => [on, {...part,
          readPicture: picture => importPicture(entries, picture, part.path, part.relationships, diagnostic => options.onDiagnostic?.({...diagnostic, path: `slides.${index}.design`}))}]));
      }};
  });
  // Native sections (PowerPoint's own section list, `Default Section` = none) name each slide's `{{slide.section}}` for the footer text check
  // and, after the slides, are reconciled with the stored value in restoreDocumentProvenance.
  const slideSections = nativeSections(presentationRoot, slideIdsInOrder(presentationRoot, presentationRels, entries, slidePaths));
  const stored = storedMetadata(entries, presentationRoot, presentationRels);
  // A stored zone text with built-in variables is drawn from the document's own metadata, as toPptx resolved it: the stored record
  // (organization, speaker ...) and the observed name, description and author (a default the exporter writes is no value).
  const importedMetadata = {
    ...(imported.name && imported.name !== DEFAULT_TITLE ? {name: imported.name} : {}),
    ...(imported.description ? {description: imported.description} : {}),
    ...(imported.author && joinAuthors(imported.author) !== DEFAULT_AUTHOR ? {author: imported.author} : {}),
    ...(stored.organization !== undefined ? {organization: stored.organization} : {}),
    ...(stored.speaker !== undefined ? {speaker: stored.speaker} : {}),
  };
  const furniture = importFurniture(furnitureContexts, entries, options.onDiagnostic, {sections: slideSections ?? [], organizations: asArray(stored.organization).filter(item => isPlainObject(item) && typeof item.id === 'string' && typeof item.name === 'string').map(item => ({id: item.id, name: item.name, ...(typeof item.role === 'string' ? {role: item.role} : {}), ...(logoShape(item.logo) !== undefined ? {logo: logoShape(item.logo)} : {})})),
    draw: (template, {index, count, section}) => drawFurnitureText(template, {index, count, section}, importedMetadata)});
  if (Object.keys(furniture.design).length) imported.design = {...imported.design, ...furniture.design};
  if (furniture.organization) imported.organization = furniture.organization;

  // RR-54: the datasets recorded at export (OPF_DATASETS_V1). Chart and table frames restore their dataset references against
  // them, so the document carries them before document provenance validates the restored document.
  const datasources = readDatasourcesTag(entries, presentationRoot, presentationRels, options.onDiagnostic);
  const datasets = readDatasetsTag(entries, presentationRoot, presentationRels, options.onDiagnostic, datasources);
  const mediaRegistry = Object.create(null);
  // SH-05: shape readers are synchronous; the preset geometry they read (SH-01) loads here, when a slide has a shape other than a rectangle.
  // SH-08: a SmartArt's drawing (ppt/diagrams/drawingN.xml) is read as shapes when its layout has no OPF form.
  if (Object.keys(entries).some(path => /^ppt\/(?:slides|slideLayouts|slideMasters)\/[^/]+\.xml$/.test(path) && /<a:prstGeom\s+prst="(?!rect")|<a:custGeom\b/.test(decodeText(entries[path]))) || Object.keys(entries).some(path => /^ppt\/diagrams\/drawing\d+\.xml$/.test(path))) await loadShapeGeometry();
  for (let index = 0; index < slidePaths.length; index += 1) {
    furnitureContexts[index].mediaRegistry = mediaRegistry;
    const slideLanguage = observedLanguage.slides?.[index] ?? observedLanguage;
    furnitureContexts[index].keepFormatting = arrangement === 'keep' && furnitureContexts[index].foreignSlide;
    furnitureContexts[index].rtlSlide = observedRtl(slideLanguage) === true;
    imported.slides.push(importSlide(entries, slidePaths[index], index, dimensions, {...options, deckColors: themeDesign.colors, hasOpfTags, nativeScalars,nativeLanguages, rtlDeck: observedRtl(slideLanguage), deckLang: slideLanguage.lang, codeFamily: hasOpfTags ? importedCodeFamily(imported, options.catalogs) : undefined, dataProvenance: {datasets, datasources}}, furniture.slides[index], furnitureContexts[index]));
    if (slideLanguage.language !== undefined && slideLanguage.language !== observedLanguage.language) imported.slides[index].language = slideLanguage.language;
  }
  // FR-26: what each slide shows of its layout and master. 'restyle' puts the content of a slide PowerPoint made on a standard layout, which those drawings do not fit.
  const readDecoration = decorationReader({entries, size: {width: dimensions.widthInches * 96, height: dimensions.heightInches * 96}, readers: decorationReaders(cachedPart, slidePaths), report: options.onDiagnostic ?? (() => {})});
  for (const [index, context] of furnitureContexts.entries()) {
    const layout = relatedPath(slidePaths[index], 'slideLayout');
    context.decoration = context.shapeImport?.coversMaster ? [] : readDecoration(index, {root: context.root, layout, master: relatedPath(layout, 'slideMaster'), rtl: context.rtlSlide, ownOnly: context.foreignSlide && arrangement === 'restyle'});
  }
  if (datasets) imported.datasets = datasets;
  if (datasources) imported.datasources = datasources;
  // A watermark carried identically by every slide is the deck's design.watermark.
  const carried = imported.slides.map(slide => slide.design?.watermark);
  if (carried.length && carried[0] && carried.every(value => JSON.stringify(value) === JSON.stringify(carried[0]))) {
    imported.design = {...imported.design, watermark: carried[0]};
    for (const slide of imported.slides) { delete slide.design.watermark; if (!Object.keys(slide.design).length) delete slide.design; }
  }
  // Conflicting media asset IDs fall back to their current native URLs during import.
  for (const context of furnitureContexts) for (const [id, asset] of Object.entries(context.mediaAssets ?? {})) if (!Object.hasOwn(imported.assets ?? {}, id)) imported.assets = {...imported.assets, [id]: asset};
  // Report after the slides so slide diagnostics keep their established order.
  // A theme name FF-24 could not verify is not reported when the stored reference restores the theme.
  for (const diagnostic of themeDesign.diagnostics) if (diagnostic.code !== "theme-unverified") options.onDiagnostic?.(diagnostic);

  // Catalog references, layout ids and authoring metadata recorded at export
  // (FF-32). Stored references win while the package still matches them;
  // otherwise the observed values (including FF-24's theme recovery) stay and
  // a diagnostic names the reference. A restored field that does not validate
  // is dropped on its own.
  const report = diagnostic => options.onDiagnostic?.(diagnostic);
  // Per slide: {layout, structure: 'match' | 'changed' | 'untagged', record, catalogRecord}.
  // Layout-structure recovery (FF-29) reads the stored OPF_SLIDE_V1 record from
  // here instead of writing a second slide tag.
  let slideProvenance = slidePaths.map(() => ({structure: "untagged"}));
  let restoredGroups = [], statedVariants = {};
  const unrestored = [];
  const reportRestoration = diagnostic => { unrestored.push(diagnostic.path); report(diagnostic); };
  const statedLabelKeys = takeStatedLabels(imported);
  try {
    const restored = restoreDocumentProvenance(imported, {entries, presentationRoot, presentationRels,
      // Stored layout ids also resolve in the host's registered catalogs (FA-23).
      catalogs: options.catalogs,
      nativeSections: slideSections,
      // An importer `schema` option names the document's $schema, so an absent source $schema does not remove it (RR-59).
      schemaOption: options.schema !== undefined,
      slides: slidePaths.map((path, index) => ({path, root: furnitureContexts[index].root, relationships: furnitureContexts[index].relationships, contentBounds: furnitureContexts[index].contentBounds}))}, reportRestoration);
    // The stored language wins while the runs still carry its tag (FF-07).
    restored.groups = reconcileLanguage(restored.groups, observedLanguage, report, imported);
    imported = applyDocumentProvenance(imported, restored, checkImportedFormat, reportRestoration);
    dropLanguagesReadFromText(imported, options.catalogs, restored.slides);
    dropCodeReadFromFonts(imported, options.catalogs);
    slideProvenance = restored.slides;
    restoredGroups = restored.groups;
    statedVariants = restored.variants ?? {};
  } catch (error) {
    reportRestoration({code: "invalid-document-provenance", path: "", message: `${errorMessage(error)} Ordinary import keeps the values observed in the PPTX.`});
  }
  reportLostCards(furnitureContexts, restoredGroups, unrestored, report);
  if (slideProvenance.length !== imported.slides.length) throw new OPFPptxError("invalid-import-opf", "Slide provenance does not match the imported slides.");
  // RR-81: a slide on a 0.19 template layout takes that layout's reference (a slide added in PowerPoint, Change Layout), and a
  // block read from a region placeholder keeps its region with a pin where plain binding would move it (src/template-layouts.js).
  // Every tagged layout of the package, used or not: an embedded template no slide uses comes back from its tag.
  const packageLayoutTags = Object.keys(entries).filter(path => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(path)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))
    .map(path => layoutTagOf(path, 0)).filter(Boolean);
  if (packageLayoutTags.length) {
    const restoredContent = new Set(restoredGroups.filter(group => group.applied && group.contentPaths).map(group => group.contentPaths.slide));
    applyTemplateLayouts(imported, furnitureContexts.map((context, index) => ({tag: context.layoutTag, blockRegions: context.blockRegions, restored: restoredContent.has(index), preservedAutomatic: slideProvenance[index]?.structure !== 'untagged', storedLayout: slideProvenance[index]?.layout})),
      index => resolveCoreSlideContext(imported, index, options.catalogs !== undefined ? {catalogs: options.catalogs} : {}).resolved.layout, report, packageLayoutTags);
  }
  // opf#1828: a slide PowerPoint made keeps its own arrangement, as an embedded layout with its blocks pinned to the regions.
  if (arrangement === 'keep') keepArrangements(imported, {contexts: furnitureContexts, slideProvenance, entries, slidePaths, dimensions, options, report});
  for (const [index, context] of furnitureContexts.entries()) {
    // SH-09: an untagged slide whose content is a Basic Pyramid, Basic Matrix or (SH-18) Basic Cycle SmartArt takes the pyramid, matrix or cycle layout.
    if (!context.layoutTag && context.smartArtLayout !== undefined && imported.slides[index].layout === undefined) context.foreignLayout = context.smartArtLayout;
    if (!context.layoutTag && slideProvenance[index]?.structure === 'untagged' && context.foreignLayout !== undefined && imported.slides[index].layout === undefined)
      {
        if (context.foreignLayout.startsWith('default:')) {
          const found = resolveReference({}, 'layouts', context.foreignLayout, {catalogs: options.catalogs ?? [gallery]});
          const existing = imported.catalogs?.default;
          if (existing === 'none' || (existing?.source !== undefined && existing.source !== found?.source)) continue;
          if (found?.source) imported.catalogs = {...imported.catalogs, default: {...imported.catalogs?.default, source: found.source}};
        }
        imported.slides[index].layout = context.foreignLayout;
      }
  }
  // RR-34: marker runs become cite/footnote on the runs before them, and the references list is rebuilt
  // from the stored record and the footnote boxes (an edited note keeps its edited text).
  restoreCitations(imported, furnitureContexts.map(context => context.annotations?.notes ?? []), report, furnitureContexts.map(context => context.annotations?.detached ?? []));
  restoreLogoFallback(imported, furnitureContexts);
  // The overlay joins its slide before the run colors, so the text of its shapes is settled with the rest.
  applyShapes(imported, furnitureContexts, restoredGroups, slideProvenance, options.onDiagnostic);
  applyRunColors(imported, slideProvenance, restoredGroups, report, options, furnitureContexts);
  settleShapes(imported, furnitureContexts, options);
  const contexts = furnitureContexts.map((_, index) => resolveCoreSlideContext(imported, index, options.catalogs !== undefined ? {catalogs: options.catalogs} : {}));
  const records = contexts.map(({options: core}) => [core.layout?.design, core.themeDesign]);
  settleHeadingLook(imported, contexts);
  settleDecoration(imported, furnitureContexts.map(context => inFormat({slides: [{design: {decoration: context.decoration}}]}).slides[0].design.decoration), index => {
    const {source, entries = []} = resolveDecoration(undefined, records[index][0], imported.design, records[index][1]) ?? {};
    // opf#1961: the decoration of a theme with its titles beside the body is not drawn where a slide's content crosses it, as core composes the slide.
    return source === 'theme' && records[index][1].title?.position === 'start' && !composeSlide(contexts[index].slide, contexts[index].options).decoration ? [] : entries;
  });
  restoreSlotFills(imported, slideProvenance, options);
  restoreDeckBackgroundStyle(imported, entries, presentationRels);
  dropImpliedVariants(imported, options, statedVariants);
  applyNativeImageFits(imported, furnitureContexts, restoredGroups, options);
  // LH-14: each tagged icon's reference goes back on the entry, metric or group it marked (src/icons.js).
  restoreIcons(imported, new Map(furnitureContexts.flatMap(context => [...(context.iconReferences ?? [])])));
  restoreNumberChips(imported, furnitureContexts.flatMap(context => context.numberChipRecords ?? []));
  // An org chart's assistants and a Venn's overlap label, kept on their nodes' tags (src/smart-art.js).
  restoreArrangementEntries(imported, new Map(furnitureContexts.flatMap(context => [...(context.arrangementEntries ?? [])])));
  // OPF 0.35: a list drawn on native arrangement nodes comes back without the node text color the export wrote on its runs.
  restoreArrangementPaint(imported, new Map(furnitureContexts.flatMap(context => [...(context.arrangementPaint ?? [])])));
  // opf#1431: a chart without labels keeps `dataLabels: "none"` only where the next export would draw default labels without it.
  settleDefaultLabels(imported, options, statedLabelKeys);
  // FR-02: the ids of list items, bullets, timeline events and table rows return while their entries are still recognizable.
  restoreItemIds(imported, slideProvenance, restoredGroups, report);
  giveUndrawnIconsBack(imported, slideProvenance, restoredGroups, report);
  // Links can come from overlays, and a generated destination must leave room for every restored id.
  slideLinks.assignIds(imported.slides);
  if (imported.design?.theme === undefined) for (const diagnostic of themeDesign.diagnostics) if (diagnostic.code === "theme-unverified") report(diagnostic);
  languageDiagnostics(imported, observedLanguage, options.onDiagnostic && report);

  const contentPathsBySlide = slidePaths.map(() => undefined);
  for (const group of restoredGroups) if (group.applied && group.contentPaths?.paths) contentPathsBySlide[group.contentPaths.slide] = group.contentPaths.paths;
  const importArchive = {part: (path, parser) => parseRequiredXml(entries, path, parser), relationships: path => parseRelationships(entries, path), bytes: path => entries[path]};
  const contentPathsOf = index => contentPathsBySlide[index];
  // opf#250: the clicks of each slide: the authored `reveal` while they are the ones it exported, else what they say now.
  for (const [index, path] of slidePaths.entries()) importReveals(imported, index, grouped.get(path) ?? decodeText(entries[path]), {
    clicks: slideProvenance[index]?.clicks, timed: imported.slides[index].design?.advance?.on !== undefined && imported.slides[index].design.advance.on !== 'click', report,
    objects: () => { const links = resolveSlideLinks(index, furnitureContexts[index].signalSources, contentPathsOf(index)); return [...(furnitureContexts[index].nativeBoxes ??= slideShapeBoxes(slidePaths[index], importArchive))].flatMap(([key, box]) => (links.get(key)?.role === 'block' ? [[String(box.id), links.get(key).path]] : [])); },
  });

  // opf#1297: the comments, on the blocks their objects became.
  const comments = readComments(entries, {slides: imported.slides, slidePaths, presentationRels, relationshipsOf: cachedRelationships, contexts: furnitureContexts,
    boxesOf: index => (furnitureContexts[index].nativeBoxes ??= slideShapeBoxes(slidePaths[index], importArchive)), contentPaths: contentPathsBySlide, taken: usedIdsOf(imported), report});
  if (comments) imported.comments = comments;

  // OPF 0.39: the pictures go to `assets`, once each, and `assets` closes the document.
  const presentation = checkedImport(readableDocument(inFormat(raiseMath(imported, equations))));

  if (!signalLimits) return presentation;
  // Where document provenance rebuilt the authored structure, flat block indexes map to their rebuilt paths.
  const contentPaths = slidePaths.map(() => null);
  for (const group of restoredGroups) if (group.applied && group.contentPaths?.paths) contentPaths[group.contentPaths.slide] = group.contentPaths.paths;
  const archive = {part: (path, parser) => parseRequiredXml(entries, path, parser), relationships: path => parseRelationships(entries, path), bytes: path => entries[path]};
  const signals = extractSignals({archive, presentationRoot, slidePaths, themeFacts: themeFactsFor(slidePaths[0], archive), limits: signalLimits,
    recorded: furnitureContexts.map(context => context.signalSources), slideProvenance, contentPaths});
  return {presentation, signals};
}

// opf#1968: a card frame is drawn from its slide's content, `surface` settings, layout and theme. Where all of these returned as
// authored, the next export draws the same frame and nothing was lost; otherwise each frame of the slide is reported.
function reportLostCards(contexts, groups, unrestored, report) {
  const restored = new Set(groups.filter(group => group.applied && group.contentPaths).map(group => group.contentPaths.slide));
  const deckIntact = !unrestored.some(path => !path?.startsWith('slides.') && (!path || /^(?:design|catalogs|assets)(?:\.|$)/.test(path)));
  for (const [index, {cardFrames = []}] of contexts.entries()) {
    const slide = `slides.${index}`;
    if (deckIntact && restored.has(index) && !unrestored.some(path => path === slide || path?.startsWith(`${slide}.`))) continue;
    for (const diagnostic of cardFrames) report(diagnostic);
  }
}

// What master-decoration.js reads a layout or master with: the readers of a slide, on a package that holds the part as one.
const decorationReaders = (cachedPart, slidePaths) => {
  const archive = entries => ({part: (path, parser) => parseRequiredXml(entries, path, parser), relationships: path => parseRelationships(entries, path), bytes: path => entries[path]});
  const tree = (entries, path) => parseRequiredXml(entries, path)['p:sld']['p:cSld']?.['p:spTree'];
  return {
    slidePath: index => slidePaths[index], root: path => cachedPart(path)?.['p:sldLayout'], relationshipsPath: relationshipsPathForPart, relationships: parseRelationships,
    theme: (entries, path) => readSlideTheme(path, archive(entries)), colors: nativeColorResolver, bodyFont: theme => theme.fonts?.['a:minorFont']?.['a:latin']?.typeface,
    pictures: (entries, path) => nativePictures(tree(entries, path)), picture: (entries, picture, path, relationships, report) => importPicture(entries, picture, path, relationships, report),
    treatments: (entries, pictures, relationships) => importDecorationPictures({pictures, relationships, entries, mediaKeyOf: picture => pictureKey(entries, relationships, picture)}),
    body: (entries, path, relationships) => nativeBodyReader(path, archive(entries), relationships, () => {}, {inherited: inheritedTextFormatting(path, archive(entries))}),
    boxes: (entries, path) => slideShapeBoxes(path, archive(entries))
  };
};

// opf#1828: 'keep' (the default) draws a slide PowerPoint made where its objects were; 'restyle' puts its content on a standard layout.
const ARRANGEMENT_MODES = ['keep', 'restyle'];
const SUPERSCRIPT = 600, SUBSCRIPT = -500; // a native baseline of 30% and -25%, in the writer's fiftieths
const FILLS_ITS_BOX = /^(?:rect|ellipse|round\w*Rect|snip\w*Rect|flowChartProcess)$/;
const LIST_SIZE_PX = 37; // the largest size the engine gives a list that names none
const LIST_ONE_COLUMN = 6; // the engine keeps a list of this many entries or fewer in one column

// Whether a heading with a size of its own could be taller than its frame, by a generous estimate, so that only such a slide is composed to know.
function mayOverflow(slide, field, box, scale) {
  const runs = asArray(slide[field]), size = Math.max((slide.design?.[field]?.fontSize ?? 0) * scale, ...runs.map(run => run?.fontSize ?? 0)) * 4 / 3;
  if (!size || !box) return false;
  const text = runs.map(run => run?.text ?? run).join('');
  const lines = text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil([...line].reduce((width, char) => width + (char.codePointAt(0) >= 0x2e80 ? 1 : 0.65), 0) * size / Math.max(1, box.w - 19))), 0);
  return lines * size * 1.25 > box.h - 9;
}

function withoutTrailingLines(heading) {
  if (!Array.isArray(heading)) return heading.trimEnd();
  const runs = [...heading], text = run => run?.text ?? run;
  while (runs.length > 1 && !text(runs.at(-1)).trim()) runs.pop();
  const last = runs.at(-1);
  return [...runs.slice(0, -1), typeof last === 'string' ? last.trimEnd() : {...last, text: last.text.trimEnd()}];
}

// The fill of an overlay shape: its own, or its style's.
const drawnFill = shape => shape.fill ?? (shape.style === 'none' ? 'none' : shape.style === undefined ? 'accent1' : undefined);

function keepArrangements(imported, {contexts, slideProvenance, entries, slidePaths, dimensions, options, report}) {
  const taken = new Set(Object.keys(imported.catalogs?.custom?.layouts ?? {})), layouts = {}, idOf = new Map();
  if (imported.catalogs?.custom === false || imported.catalogs?.custom?.source !== undefined) return;
  const archive = {part: (path, parser) => parseRequiredXml(entries, path, parser), relationships: path => parseRelationships(entries, path), bytes: path => entries[path]};
  const size = {width: dimensions.widthInches * 96, height: dimensions.heightInches * 96}, scale = Math.min(size.width, size.height) / 720, kept = [];
  const contextOf = (index, deck = imported) => resolveCoreSlideContext(deck, index, options.catalogs !== undefined ? {catalogs: options.catalogs} : {});
  const boxesOf = index => (contexts[index].nativeBoxes ??= slideShapeBoxes(slidePaths[index], archive));
  const arrange = (index, core, heights, floating) => arrangeSlide(imported.slides[index], {sources: contexts[index].signalSources, boxes: boxesOf(index), size, core, floating, behind: contexts[index].behind, room: (block, width) => textRoom(contexts[index].inheritedTexts, imported.slides[index], block, width),
    mayFloat: contexts[index].keepFormatting && !floating ? mayFloat(imported.slides[index], {sources: contexts[index].signalSources, boxes: boxesOf(index), texts: contexts[index].inheritedTexts}) : undefined,
    type: {title: 'title', secHead: 'section'}[contexts[index].nativeLayoutType], rtl: contexts[index].rtlSlide, heights});
  // Slides with the same arrangement share one embedded record.
  const use = (slide, record) => {
    const key = JSON.stringify(record);
    if (!idOf.has(key)) {
      let number = idOf.size + 1;
      while (taken.has(`arrangement-${number}`)) number += 1;
      taken.add(`arrangement-${number}`);
      idOf.set(key, `arrangement-${number}`);
      layouts[`arrangement-${number}`] = {name: `Arrangement ${number}`, ...record};
      imported.catalogs = {...imported.catalogs, custom: {...imported.catalogs?.custom, layouts: {...imported.catalogs?.custom?.layouts, ...layouts}}};
    }
    slide.layout = `custom:${idOf.get(key)}`;
  };
  for (const [index, context] of contexts.entries()) {
    const slide = imported.slides[index];
    // A slide with OPF's own tags, or on OPF's own PowerPoint layout, is read by them; a SmartArt that is a layout of its own keeps that layout.
    if (!context.foreignSlide || context.smartArtLayout !== undefined || slideProvenance[index]?.structure !== 'untagged' || slide.layout !== undefined) continue;
    if (slide.title === undefined && slide.subtitle === undefined && !slide.blocks?.length) continue;
    const ground = context.keepFormatting ? pictureBackground(slide, {sources: context.signalSources, boxes: boxesOf(index), size}) : undefined;
    context.behind = ground?.index;
    const core = contextOf(index);
    const result = arrange(index, core);
    if (!result.record) {
      report({code: 'arrangement-not-kept', path: `slides.${index}.layout`, message: `The slide does not keep its PowerPoint arrangement because ${result.reason}; its content is on a standard layout instead.`});
      continue;
    }
    use(slide, result.record);
    context.floating = result.floating;
    if (ground) slide.design = {...slide.design, background: ground.background};
    if (context.keepFormatting) {
      // PowerPoint draws nothing between a picture background and the text on it, so the slide takes no automatic scrim.
      const {background} = slide.design ?? {};
      const picture = backgroundSettings(background);
      if (picture?.type === 'image' && picture.overlay === undefined) slide.design = {...slide.design, background: {...(isPlainObject(background) ? background : {}), image: {...(isPlainObject(background?.image) ? background.image : {src: picture.src}), overlay: 'none'}}};
      if (context.shapeImport) placeholderFrames(context, {boxes: boxesOf(index), size, rtl: context.rtlSlide, ...readSlideTheme(slidePaths[index], archive)});
    }
    slide.blocks?.forEach((block, position) => {
      if (result.regions[position]) block.region = result.regions[position];
      // A long list would flow into columns of its own accord; it keeps the columns its text box has.
      const columns = Math.min(3, result.columns[position] ?? 1);
      if (block.type === 'list' && block.columns === undefined && (columns > 1 || block.list?.length > LIST_ONE_COLUMN)) block.columns = columns;
    });
    kept.push(index);
  }
  // Part 2: the kept slides take their inherited text formatting; the others import without it, for a standard layout has other sizes and grounds.
  const theme = kept.length ? readSlideTheme(slidePaths[kept[0]], archive).fonts : undefined;
  const [major, minor] = ['a:majorFont', 'a:minorFont'].map(font => theme?.[font]?.['a:latin']?.typeface?.trim()).map(font => (font && !font.startsWith('+') ? font : undefined));
  if ((major || minor) && imported.design?.theme === undefined && imported.design?.fontScheme === undefined) imported.design = {...imported.design, fontScheme: {...(major ? {heading: major} : {}), ...(minor ? {body: minor} : {})}};
  const colorOf = colorResolver(imported, options);
  for (const [index, context] of contexts.entries()) {
    const slide = imported.slides[index];
    if (!context.keepFormatting || !kept.includes(index)) continue;
    const core = contextOf(index), boxes = boxesOf(index), sources = context.signalSources, overlays = context.shapeImport?.overlays ?? [];
    const floating = new Set(context.floating), pictures = sources.blocks.flatMap((block, at) => (block.type !== 'text' ? block.sources.map(key => boxes.get(key)).filter(Boolean) : []));
    const plain = {...slide, design: slide.design && {...slide.design}}; // the slide's colors before a title color is written
    const resolve = name => colorOf(plain, name);
    // The solid color a text stands on: the nearest filled shape drawn under its middle, else the slide's background.
    const backdrop = field => {
      const box = boxes.get((typeof field === 'number' ? sources.blocks[field]?.sources : sources[field])?.[0]);
      // Text over a picture or a chart stands on whatever that shows.
      if (floating.has(field) && pictures.some(other => other.z < box.z && box.x + box.w / 2 >= other.x && box.x + box.w / 2 <= other.x + other.w && box.y + box.h / 2 >= other.y && box.y + box.h / 2 <= other.y + other.h)) return undefined;
      const x = box && (box.x + box.w / 2) / size.width, y = box && (box.y + box.h / 2) / size.height;
      const under = box && [...context.decoration, ...overlays.map(overlay => overlay.entry)].filter(shape => (shape.image !== undefined || FILLS_ITS_BOX.test(shape.shape ?? '') && drawnFill(shape) !== 'none') && x >= shape.x && x <= shape.x + shape.width && y >= shape.y && y <= shape.y + shape.height).at(-1);
      if (under?.image !== undefined) return undefined;
      const fill = under ? drawnFill(under) : backgroundSettings(slide.design?.background ?? imported.design?.background);
      if (under ? typeof fill === 'object' && fill.color === undefined : fill !== undefined && !['solid', 'theme'].includes(fill?.type)) return undefined;
      return under ? resolve(fill) : resolve(fill?.color ?? fill?.slot ?? 'background');
    };
    let lost = false;
    applyInherited(slide, {texts: context.inheritedTexts, headings: context.headingRuns, families: core.options.fontFamilies ?? {}, scale, resolve, backdrop, lost: () => { lost = true; }});
    const largest = listSize(slide);
    if (largest !== undefined && largest * 4 / 3 < LIST_SIZE_PX) slide.composition = {...slide.composition, maxFontSize: Math.max(6, Math.round(largest * 100) / 100)};
    // A title in its own size can be taller than its frame: PowerPoint draws it past the frame. It gets that room, or the size that fits.
    const sized = ['title', 'subtitle'].filter(field => mayOverflow(slide, field, boxes.get(sources[field]?.[0]), scale));
    const tall = (lines = 1) => {
      // Its blocks have no part in the size of a heading: a word stands for each, so that measuring costs a heading and not a slide.
      // Empty lines after a heading take room in neither program.
      const light = {...slide, ...Object.fromEntries(sized.map(field => [field, withoutTrailingLines(slide[field])])), blocks: slide.blocks?.filter((_, at) => !floating.has(at) && at !== context.behind).map(block => (block.region ? {type: 'text', text: 'x', region: block.region} : block))};
      const {slide: composed, options: composeOptions} = contextOf(index, {...imported, slides: imported.slides.map((other, at) => (at === index ? light : other))}), drawn = composeSlide(composed, {...composeOptions, fill: false}), pixels = size.height / drawn.height;
      return Object.fromEntries(sized.flatMap(field => {
        const item = drawn.items.find(entry => entry.path === `slides.${index}.${field}`), area = drawn.headingAreas?.find(entry => entry.name === field);
        return item && area && item.box.height > area.box.height + 1 && (item.text?.richLines ?? item.text?.lines ?? []).length >= lines ? [[field, item.box.height * pixels * 1.02]] : [];
      }));
    };
    const heights = sized.length ? tall() : {};
    if (Object.keys(heights).length) {
      const roomier = arrange(index, core, heights, context.floating), before = slide.layout;
      if (roomier.record) use(slide, roomier.record);
      if (!roomier.record || Object.keys(tall()).length) slide.layout = before;
      let left = Object.keys(tall(2)); // one line a little taller than its frame reads as it does in PowerPoint
      // No room: the largest size that fits, down to six tenths. OPF's own size for a heading is no way out, for it does not shrink to a frame.
      const whole = Object.fromEntries(left.map(field => [field, {look: slide.design?.[field]?.fontSize, runs: slide[field]}]));
      for (const share of [0.9, 0.8, 0.7, 0.6]) {
        if (!left.length) break;
        const scaled = value => Math.round(value * share * 2) / 2;
        for (const field of left) {
          const {look, runs} = whole[field];
          if (look !== undefined) slide.design[field].fontSize = scaled(look);
          if (Array.isArray(runs)) slide[field] = runs.map(run => (run?.fontSize ? {...run, fontSize: scaled(run.fontSize)} : run));
        }
        const over = tall(2);
        left = left.filter(field => over[field]);
      }
    }
    keepShapeSizes(context.shapeImport);
    floatText(slide, context, context.floating, {boxes, size, rtl: context.rtlSlide, behind: context.behind});
    if (lost) report({code: 'inherited-color-not-kept', path: `slides.${index}`, message: 'A text color of the slide layout or master would not be readable on what the import has behind the text (something its layout or master draws there is not imported), so the text takes the slide\'s own text color.'});
  }
  // A record only a first try used is not part of the deck.
  const used = new Set(imported.slides.map(slide => slide.layout));
  for (const id of idOf.values()) if (!used.has(`custom:${id}`)) delete imported.catalogs.custom.layouts[id];
}

// RR-08: run colors named by a ColorRef (variable, scheme slot, role) come back as that name where the document's own
// color resolution still gives the run's color; see run-colors.js.
function applyRunColors(imported, slideProvenance, restoredGroups, report, options, contexts) {
  const restoredContent = new Set(restoredGroups.filter(group => group.applied && group.contentPaths).map(group => group.contentPaths.slide));
  const protectedValues=(index)=>{
    const values=new Set(),context=contexts?.[index];if(!context?.v2ProtectedBlocks?.size)return values;
    const add=value=>{if(Array.isArray(value)){values.add(value);for(const item of value)add(item);}else if(value&&typeof value==='object'){values.add(value);for(const item of Object.values(value))add(item);}};
    if(restoredContent.has(index)){
      for(const field of context.v2ProtectedPaths??[]){let value=imported;for(const key of field.replace(/^slides\.\d+/,`slides.${index}`).split('.'))value=value?.[key];add(value);}
      for(const group of restoredGroups.filter(group=>group.applied&&group.contentPaths?.slide===index))for(const [block,fields]of context.v2ProtectedFlatFields??[]){const relative=group.contentPaths.paths?.get(block);if(!relative)continue;let leaf=imported.slides[index];for(const key of relative.split('.'))leaf=leaf?.[key];for(const field of fields){let value=leaf;for(const key of field.split('.'))value=value?.[key];add(value);}}
    }else for(const [block,fields]of context.v2ProtectedFlatFields??[])for(const field of fields){let value=imported.slides[index]?.blocks?.[block];for(const key of field.split('.'))value=value?.[key];add(value);}
    return values;
  };
  const info = slideProvenance.map((entry, index) => entry.structure === "untagged" ? contexts?.[index]?.v2ProtectedBlocks?.size?{protectedValues:protectedValues(index)}:undefined : {record: entry.record, structure: entry.structure === "match", content: restoredContent.has(index), scalars: contexts?.[index]?.listScalars,protectedValues:protectedValues(index)});
  restoreRunColors(imported.slides, info, colorResolver(imported, options, (context, ground) => textColorContext(context, undefined, ground)), report);
}

// The color a ColorRef is in a slide of the imported document ('#RRGGBB', or undefined), through the document's own color resolution.
function colorResolver(imported, options, contextOf = colorContext) {
  const contexts = new Map();
  return (slide, name, ground) => {
    try {
      const key = slide.design ?? imported.design ?? null;
      if (!contexts.has(key)) contexts.set(key, resolvePresentationContext(slide.design ? {...imported, design: {...imported.design, ...slide.design}} : imported, options));
      return resolveColorRefValue(name, contextOf(contexts.get(key), ground));
    } catch {
      return undefined;
    }
  };
}

// FR-02: the stored entry ids go back on the entries PowerPoint still shows (src/entry-ids.js). A slide whose native structure or content
// topology no longer matches its export restores none; ONE finding names how many ids were not restored.
function restoreItemIds(imported, slideProvenance, restoredGroups, report) {
  const restoredContent = new Set(restoredGroups.filter(group => group.applied && group.contentPaths).map(group => group.contentPaths.slide));
  const taken = usedIdsOf(imported);
  let lost = 0;
  slideProvenance.forEach((entry, index) => {
    const record = entry?.record?.entryIds;
    if (!record) return;
    lost += restoreEntryIds(imported.slides[index], record, {changed: entry.structure !== 'match' || !restoredContent.has(index), taken});
  });
  if (lost) report({code: 'entry-ids-not-restored', path: '', message: `${lost} list item, bullet, timeline event or table row ${lost === 1 ? 'id was' : 'ids were'} not restored: PowerPoint no longer shows the entry ${lost === 1 ? 'it' : 'they'} belonged to (entries were added or removed, or the slide's objects changed), so ${lost === 1 ? 'that entry comes' : 'those entries come'} back without ${lost === 1 ? 'an id' : 'ids'}.`});
}

// opf#1307: the icons the export did not draw go back on their list items, metrics and blocks, under the same rule as the entry ids.
function giveUndrawnIconsBack(imported, slideProvenance, restoredGroups, report) {
  const restoredContent = new Set(restoredGroups.filter(group => group.applied && group.contentPaths).map(group => group.contentPaths.slide));
  let lost = 0;
  slideProvenance.forEach((entry, index) => {
    const record = entry?.record?.undrawnIcons;
    if (record) lost += restoreUndrawnIcons(imported.slides[index], record, {changed: entry.structure !== 'match' || !restoredContent.has(index)});
  });
  if (lost) report({code: 'icons-not-restored', path: '', message: `${lost} ${lost === 1 ? 'icon the export could not draw was' : 'icons the export could not draw were'} not restored: PowerPoint no longer shows the entry or block ${lost === 1 ? 'it' : 'they'} belonged to as it was exported.`});
}

// SH-05: the overlay shapes and connectors of each slide join it, in the order they were drawn.
function applyShapes(imported, furnitureContexts, restoredGroups, slideProvenance, report) {
  const restoredContent = new Set(restoredGroups.filter(group => group.applied && group.contentPaths).map(group => group.contentPaths.slide));
  // The stored ids and anchors of the overlay count while the slide's native structure is as it was exported (an edited slide keeps what PowerPoint now shows).
  const paths = imported.slides.map(() => null);
  for (const group of restoredGroups) if (group.applied && group.contentPaths?.paths) paths[group.contentPaths.slide] = group.contentPaths.paths;
  assembleOverlayShapes(imported, furnitureContexts, imported.slides.map((_, index) => restoredContent.has(index)), slideProvenance.map(entry => entry.structure === 'match' ? entry.record?.overlays : undefined), paths, report);
}

// SH-05: what only the theme style gave a shape (its fill, line, shadow and text color) is not the shape's own.
function settleShapes(imported, furnitureContexts, options) {
  const fallback = colorResolver(imported, options);
  restoreShapes(imported, (slide, index) => furnitureContexts[index]?.shapeImport?.resolve ?? (name => fallback(slide, name)));
}

// I1: the variant the import reads from the color maps this export writes when no record states one: the master's map for the deck and a
// slide's own override for the slide, each dropped where the design gives that map anyway (the rule of dropImpliedVariants below).
function recoveredVariant(presentation, index, context, options) {
  const withoutVariant = design => { const {variant, ...rest} = design ?? {}; return rest; };
  const implied = (variant, design, slides, at) => {
    try {
      return JSON.stringify(coreContext({...presentation, design, slides}, at, {...options, textMeasurement: undefined}).resolved.roles?.variant) === JSON.stringify(normalizeColorVariant(variant));
    } catch { return false; }
  };
  if (index === undefined) {
    const variant = context.clrMap ? variantFromColorMap(context.clrMap, {explicit: true}).variant : undefined;
    return variant === undefined || implied(variant, withoutVariant(presentation.design), [{}], 0) ? undefined : variant;
  }
  const override = context.clrMapOverrides.get(`ppt/slides/slide${index + 1}.xml`);
  const variant = override ? variantFromColorMap(override, {explicit: true}).variant : undefined;
  const tone = presentation.slides[index].design?.background?.appearance;
  if (variant === undefined || (tone && variant === (tone === 'dark' ? 'dark1' : 'light1'))) return undefined;
  const slides = presentation.slides.map((slide, at) => at === index ? {...slide, design: withoutVariant(slide.design)} : slide);
  return implied(variant, presentation.design, slides, index) ? undefined : variant;
}

// PowerPoint applies Background Style 2 or 3 to a whole deck by painting the master with bg2 (p:bgRef) under its light or dark map. That is the
// deck's light2 or dark2 variant, so it is stated once on the deck instead of as a background on every slide. A slide that draws the map's own
// bg1 then says so; dropImpliedVariants removes what the deck and the slide's layout already give.
function restoreDeckBackgroundStyle(imported, entries, presentationRels) {
  const masters = [...presentationRels.values()].filter(relationship => relationship.type?.endsWith('/slideMaster'));
  const own = imported.design?.variant, style = {light1: 'light2', dark1: 'dark2'}[own];
  if (masters.length !== 1 || !style || !entries[masters[0].path]) return;
  const reference = parseOptionalXml(entries, masters[0].path)?.['p:sldMaster']?.['p:cSld']?.['p:bg']?.['p:bgRef'], color = reference?.['a:schemeClr'];
  if (reference?.idx !== '1001' || color?.val !== 'bg2' || Object.keys(color).some(key => key.startsWith('a:'))) return;
  imported.design.variant = style;
  for (const slide of imported.slides) {
    const {background, ...design} = slide.design ?? {};
    if (design.variant !== undefined) continue;
    if (background === undefined) slide.design = {...design, variant: own};
    else if (background === style) slide.design = {...design, variant: style};
  }
}

// RR-96: the variant a color map imports as is dropped where the document's own design already gives that map: core picks light1 or dark1 from the
// slide background (a dark theme is the dark map), so a deck that is dark by its theme, and a slide that is dark by its own background, need no `variant`.
// I1: a variant the source stated (stored in the document and slide records) comes back while the imported deck or slide still resolves
// to it, so a stated variant the design also implies is kept; a map changed in PowerPoint is imported as observed.
function dropImpliedVariants(imported, options, stated = {}) {
  // LH-01: a slide's implied variant includes its layout's (a section imports its accent clrMapOvr as a variant its layout already gives).
  // LH-164: a message-only slide's accent surface is implied by its content (and by the slide before it), so the slide is resolved inside the imported deck.
  const rolesVariant = (design, slide = {}, at) => {
    try {
      const slides = at === undefined ? [slide] : imported.slides.map((other, index) => index === at ? slide : other);
      return JSON.stringify(coreContext({...imported, design, slides}, at ?? 0, {...options, textMeasurement: undefined}).resolved.roles?.variant);
    } catch { return undefined; }
  };
  const withoutVariant = design => { const {variant, ...rest} = design ?? {}; return rest; };
  const sameVariant = (a, b) => a !== undefined && JSON.stringify(normalizeColorVariant(a)) === JSON.stringify(b === undefined ? undefined : normalizeColorVariant(b));
  const resolvedAs = value => value === undefined ? undefined : JSON.parse(value);
  // The maps the package holds: the master's, and a slide's own override or else the master's. A stated variant returns while its map is
  // still the one in force (or while core resolves the imported slide to it anyway).
  const deckMap = imported.design?.variant;
  if (stated.deck !== undefined && (sameVariant(stated.deck, deckMap) || sameVariant(stated.deck, resolvedAs(rolesVariant(withoutVariant(imported.design)))))) {
    imported.design = {...imported.design, variant: structuredClone(stated.deck)};
  } else if (imported.design?.variant !== undefined) {
    const implied = rolesVariant(withoutVariant(imported.design));
    if (implied !== undefined && implied === JSON.stringify(normalizeColorVariant(imported.design.variant))) {
      const {variant, ...rest} = imported.design;
      if (Object.keys(rest).length) imported.design = rest; else delete imported.design;
    }
  }
  for (const [index, slide] of imported.slides.entries()) {
    const statedOwn = stated.slides?.[index];
    if (statedOwn !== undefined && (sameVariant(statedOwn, slide.design?.variant ?? deckMap) || sameVariant(statedOwn, resolvedAs(rolesVariant(imported.design, {...slide, design: withoutVariant(slide.design)}, index))))) {
      slide.design = {...slide.design, variant: structuredClone(statedOwn)};
      continue;
    }
    if (slide.design?.variant === undefined) continue;
    const rest = withoutVariant(slide.design);
    const implied = rolesVariant(imported.design, {...slide, design: rest}, index);
    if (implied !== undefined && implied === JSON.stringify(normalizeColorVariant(slide.design.variant))) {
      if (Object.keys(rest).length) slide.design = rest; else delete slide.design;
    }
  }
}

// RR-96: a fill that is exactly a slot of the slide's color scheme comes back as that slot (`accent1`, `light2`, ...), the way a PowerPoint scheme
// fill is a theme color. Table cell and column fills only; a literal that is not a slot stays a literal.
const FILL_SLOT_ORDER = ['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'dark1', 'light1', 'dark2', 'light2'];
function restoreSlotFills(imported, slideProvenance, options) {
  const names = new Map();
  const slotsOf = slide => {
    const key = slide.design ?? imported.design ?? null;
    if (!names.has(key)) {
      let table = new Map();
      try {
        const context = resolvePresentationContext(slide.design ? {...imported, design: {...imported.design, ...slide.design}} : imported, options);
        const slots = themeSlotColors(context.colorScheme);
        for (const slot of FILL_SLOT_ORDER) if (slots[slot] && !table.has(slots[slot])) table.set(slots[slot], slot);
      } catch { table = new Map(); }
      names.set(key, table);
    }
    return names.get(key);
  };
  const visit = (value, table) => {
    if (Array.isArray(value)) { value.forEach(item => visit(item, table)); return; }
    if (!isPlainObject(value)) return;
    if (typeof value.fill === 'string') {
      const hex = value.fill.match(/^#([0-9a-f]{6})$/i)?.[1]?.toUpperCase();
      const slot = hex && table.get(hex);
      if (slot) value.fill = slot;
    }
    for (const child of Object.values(value)) visit(child, table);
  };
  // A slide restored from provenance keeps its authored values (a literal that happens to equal a slot stays the literal).
  for (const [index, slide] of imported.slides.entries()) {
    if (slideProvenance[index]?.structure !== 'untagged') continue;
    const containers = [slide.table, ...asArray(slide.blocks).map(block => block?.table), ...Object.values(slide).flatMap(region => isPlainObject(region) ? [region.table] : [])].filter(Boolean);
    if (containers.length) { const table = slotsOf(slide); if (table.size) containers.forEach(container => visit(container, table)); }
  }
}

// A consumed logo picture (OPF_LOGO_V1) never becomes content. Its own image restores the organization's logo only when the
// stored document did not (RR-71: logos live on the organization), so a package exported without provenance still keeps its
// logo: on the primary organization, else on a new one named after the deck. The picture is one drawn asset, so it becomes the
// organization's single logo for every shape.
function restoreLogoFallback(imported, contexts) {
  const organizations = asArray(imported.organization);
  if (organizations.some(item => item?.logo !== undefined)) return;
  const image = contexts.map(context => context.logoFallback?.image).find(Boolean);
  if (!image) return;
  const primary = organizations.find(item => item?.role === 'primary') ?? organizations[0];
  if (!primary) { imported.organization = {id: 'brand', name: imported.name ?? 'Brand', logo: image}; return; }
  const index = organizations.indexOf(primary), withLogo = {...primary, logo: image};
  imported.organization = Array.isArray(imported.organization) ? imported.organization.map((item, at) => at === index ? withLogo : item) : withLogo;
}

function readPptxZip(input) {
  let bytes;
  if (input instanceof Uint8Array) {
    bytes = input;
  } else if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else {
    throw new OPFPptxError("invalid-input", "PPTX input must be a Uint8Array or ArrayBuffer.");
  }

  try {
    return readInputZip(bytes);
  } catch (error) {
    if (error instanceof OPFPptxError) throw error;
    throw new OPFPptxError("invalid-pptx", "PPTX input is not a readable ZIP archive.", {
      cause: errorMessage(error)
    });
  }
}

function parseRequiredXml(entries, path, parser = xmlParser) {
  const bytes = entries[path];
  if (!bytes) {
    throw new OPFPptxError("invalid-pptx", `PPTX is missing ${path}.`, { path });
  }
  try {
    return parser.parse(decodeText(bytes));
  } catch (error) {
    throw new OPFPptxError("invalid-pptx", `PPTX XML part could not be parsed: ${path}.`, {
      path,
      cause: errorMessage(error)
    });
  }
}

function parseOptionalXml(entries, path) {
  if (!entries[path]) return null;
  return parseRequiredXml(entries, path);
}

function parseRelationships(entries, sourcePartPath) {
  const relsPath = relationshipsPathForPart(sourcePartPath);
  const doc = parseOptionalXml(entries, relsPath);
  const relationships = asArray(doc?.Relationships?.Relationship);
  const map = new Map();
  for (const relationship of relationships) {
    if (!relationship?.Id) continue;
    map.set(relationship.Id, {
      id: relationship.Id,
      type: relationship.Type ?? "",
      target: relationship.Target ?? "",
      targetMode: relationship.TargetMode ?? "Internal",
      path: resolveRelationshipTarget(sourcePartPath, relationship.Target ?? "")
    });
  }
  return map;
}

function relationshipsPathForPart(partPath) {
  const slash = partPath.lastIndexOf("/");
  const dir = slash >= 0 ? partPath.slice(0, slash + 1) : "";
  const file = slash >= 0 ? partPath.slice(slash + 1) : partPath;
  return `${dir}_rels/${file}.rels`;
}

function resolveRelationshipTarget(sourcePartPath, target) {
  if (!target || /^https?:\/\//i.test(target)) return target;
  const raw = target.startsWith("/")
    ? target.slice(1)
    : `${sourcePartPath.slice(0, sourcePartPath.lastIndexOf("/") + 1)}${target}`;
  const parts = [];
  for (const part of raw.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join("/");
}

// A header or footer text as the exporter drew it for one slide: deck-wide built-ins resolved from `metadata` (core
// resolveVariables), then the slide-scoped tokens for the slide's position, count and section. undefined when core refuses.
function drawFurnitureText(template, {index, count, section}, metadata) {
  try {
    const slide = resolveVariables({...metadata, slides: [{...(section !== undefined ? {section} : {}), text: template}]}).presentation.slides[0];
    return resolveSlideVariables(slide, {slideNumber: index + 1, slideCount: count}).text;
  } catch {
    return undefined;
  }
}

function resolveSlidePaths(entries, presentationRoot, relationships) {
  const slideIds = asArray(presentationRoot["p:sldIdLst"]?.["p:sldId"]);
  const paths = [];
  for (const slideId of slideIds) {
    const relId = slideId?.["r:id"];
    const relationship = relationships.get(relId);
    if (relationship?.type.endsWith("/slide") && entries[relationship.path]) {
      paths.push(relationship.path);
    }
  }

  if (paths.length > 0) return paths;
  return Object.keys(entries)
    .filter((path) => /^ppt\/slides\/slide\d+\.xml$/.test(path))
    .sort(compareSlidePaths);
}

// The `p:sldId` ids of the imported slides, aligned with `slidePaths`; empty
// when the slides were listed from the package rather than `p:sldIdLst`.
function slideIdsInOrder(presentationRoot, relationships, entries, slidePaths) {
  const ids = [];
  for (const slideId of asArray(presentationRoot["p:sldIdLst"]?.["p:sldId"])) {
    const relationship = relationships.get(slideId?.["r:id"]);
    if (relationship?.type.endsWith("/slide") && entries[relationship.path]) ids.push(String(slideId?.id ?? ""));
  }
  return ids.length === slidePaths.length ? ids : slidePaths.map(() => "");
}

function compareSlidePaths(left, right) {
  return slideNumber(left) - slideNumber(right) || (left < right ? -1 : left > right ? 1 : 0);
}

function slideNumber(path) {
  return Number(path.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
}

function readCoreProperties(entries) {
  const doc = entries["docProps/core.xml"] ? parseRequiredXml(entries, "docProps/core.xml", coreTextParser) : null;
  const core = doc?.["cp:coreProperties"] ?? {};
  return {
    title: scalarText(core["dc:title"]),
    description: scalarText(core["dc:description"] ?? core["dc:subject"]),
    author: scalarText(core["dc:creator"]),
    keywords: scalarText(core["cp:keywords"])
  };
}

// FA-13: the code family of the imported design's font scheme (a run in it is an inline code run). The scheme's own `code` role,
// else that of the record the reference resolves to (in the imported document or the host's registered catalogs), else the
// engine default's; heading and body families are never code. Only a package the exporter wrote (it carries OPF tag parts) is
// read this way; a deck from another tool keeps its runs' font families as they are.
function importedCodeFamily(imported, catalogs) {
  return importedFontFamilies(imported.design?.fontScheme, imported, catalogs).code;
}

// A slide whose own font scheme sets its headings or body in the code family has no code there (opf#1316): the family is known only once the
// slide's design is restored, after its text was read.
function dropCodeReadFromFonts(imported, catalogs) {
  const deckCode = importedCodeFamily(imported, catalogs);
  for (const slide of imported.slides) {
    if (slide.design?.fontScheme === undefined) continue;
    const families = importedFontFamilies(slide.design.fontScheme, imported, catalogs);
    for (const [key, role] of [['title', 'heading'], ['subtitle', 'heading'], ['text', 'body']]) {
      const value = slide[key];
      if ([deckCode, families.code].includes(families[role]) && Array.isArray(value) && value.length === 1 && value[0]?.code === true && Object.keys(value[0]).length === 2) slide[key] = value[0].text;
    }
  }
}

function importedFontFamilies(reference, imported, catalogs) {
  const id = referenceId(reference);
  const found = id ? resolveReference(imported, "fontSchemes", id, {catalogs: catalogs ?? []}) : undefined;
  return resolveFontFamilies({...(found ? found.record : ENGINE_DEFAULT_FONT_SCHEME), ...(isPlainObject(reference) ? reference : {})});
}

function dimensionsFromPresentation(presentationRoot) {
  const size = presentationRoot["p:sldSz"];
  const width = emuToInches(size?.cx);
  const height = emuToInches(size?.cy);
  if (!width || !height) return null;
  return {
    widthInches: width,
    heightInches: height
  };
}

function importSlide(entries, slidePath, slideIndex, presentationDimensions, options, furniture, nativeContext) {
  const slideRoot = nativeContext.root;
  const relationships = nativeContext.relationships;
  const dimensions = presentationDimensions ?? DIMENSION_PRESETS.widescreen;
  const slide = {};
  if (slideRoot.show === "0") slide.hidden = true;

  const background = importBackground(slidePath, resolveCanvasDimensions(dimensions), {
    part: (path, parser) => parseRequiredXml(entries, path, parser), relationships: path => parseRelationships(entries, path), bytes: path => entries[path]
  }, diagnostic => options.onDiagnostic?.({...diagnostic, path: `slides.${slideIndex}.design.background`}), options.deckColors);
  nativeContext.slideBackground = background;
  // FA-23: tagged image pictures and overlays (OPF_IMAGE_V1, OPF_IMAGE_OVERLAY_V1). An unchanged full-slide back picture is
  // the slide's image background (its native fill is then only the canvas color); an unchanged overlay of a native image
  // background fill joins that background; an unchanged image block picture returns its treatment and placement.
  const images = importImages({pictures: nativeContext.pictures, shapes: nativeContext.shapes, relationships, entries, slideIndex,
    readPicture: picture => importPicture(entries, picture, slidePath, relationships, diagnostic => {
      // The recorded crop, fit and focus are re-derived from the restored background.
      if (diagnostic.code !== 'unsupported-image-crop') options.onDiagnostic?.({...diagnostic, path: `slides.${slideIndex}.design.background`});
    }),
    mediaKeyOf: picture => pictureKey(entries, relationships, picture),
    valid: (kind, value) => isValidFormat({slides: [kind === 'overlay' ? {shapes: [value]} : kind === 'background' ? {design: {background: value}} : {blocks: [value]}]}),
    report: diagnostic => options.onDiagnostic?.(diagnostic)});
  // The slide's background as read ({type: ...}) becomes design.background once everything that belongs to it is known.
  const imageBackground = images.background ?? (background?.type === 'image' && images.backgroundOverlay ? {...background, overlay: images.backgroundOverlay} : background);
  // A background drawing is the layout's shapes, and the deck's record gives it back with its overlay.
  const drawing = shownDrawingShapes(entries, slidePath, path => parseRelationships(entries, path)) > 0;
  if (images.backgroundOverlay && imageBackground === background && !drawing) {
    images.consumedShapes.delete(images.backgroundOverlayShape);
    options.onDiagnostic?.({code: 'invalid-image-provenance', path: `slides.${slideIndex}.design.background.image.overlay`, message: 'The tagged OPF background overlay no longer sits on an image background; it was imported as an ordinary shape.'});
  }
  // RR-96, LH-02: core's automatic scrims of a picture background are no content; under RR-96's name it restores the background's tone.
  let toned = imageBackground;
  if (imageBackground?.type === 'image') {
    const opfSlide = `slides.${slideIndex}`;
    nativeContext.shapes.forEach((shape, index) => {
      const name = shape['p:nvSpPr']?.['p:cNvPr']?.name;
      if (typeof name !== 'string') return;
      if (isScrimName(name, scrimName(opfSlide))) images.consumedShapes.add(index);
      for (const tone of ['dark', 'light']) if (isScrimName(name, toneScrimName(opfSlide, tone))) { images.consumedShapes.add(index); toned = {...imageBackground, appearance: tone}; }
    });
  }
  // opf#1783: so are its scrims over a gradient background, and over a background drawing.
  if (imageBackground?.type === 'gradient' || drawing) nativeContext.shapes.forEach((shape, index) => {
    const name = shape['p:nvSpPr']?.['p:cNvPr']?.name;
    if (typeof name === 'string' && isScrimName(name, scrimName(`slides.${slideIndex}`))) images.consumedShapes.add(index);
  });
  if (toned) slide.design = {background: backgroundInFormat(toned)};
  // RR-96: a slide's own color map override (accents included) is its variant. An override that is the master's map imports nothing, one that is
  // the default map on a dark master is the explicit `light1`.
  const slideTheme = readSlideTheme(slidePath, {
    part: (path, parser) => parseRequiredXml(entries, path, parser), relationships: path => parseRelationships(entries, path), bytes: path => entries[path]
  });
  {
    const {mapping, masterMapping} = slideTheme;
    const sameMap = [...new Set([...Object.keys(mapping), ...Object.keys(masterMapping)])].every(key => mapping[key] === masterMapping[key]);
    if (!sameMap) {
      const mapped = variantFromColorMap(mapping, {explicit: true});
      // The variant a tone names is the tone's, not a second statement of it.
      const tone = toned?.appearance, impliedByTone = tone && mapped.variant === (tone === 'dark' ? 'dark1' : 'light1');
      if (impliedByTone) { /* the tone names this variant */ }
      else if (mapped.variant) {
        // PowerPoint has one light and one dark map and paints Background Styles 2 and 3 with bg2: that slide is the light2 or dark2 variant.
        const alternate = {light1: 'light2', dark1: 'dark2'}[mapped.variant];
        if (alternate && toned?.type === 'theme' && toned.slot === alternate && toned.opacity === undefined) {
          const {background: painted, ...design} = slide.design;
          slide.design = {...design, variant: alternate};
        } else {
          // A variant draws its own theme background; any other slot is a color of its own.
          const fill = toned?.type === 'theme' && toned.slot !== mapped.variant ? {background: backgroundInFormat({...toned, type: 'solid', slot: undefined, color: toned.slot})} : {};
          slide.design = {...slide.design, ...fill, variant: mapped.variant};
        }
      }
      else if (mapped.unsupported) options.onDiagnostic?.({code: "unsupported-color-map", path: `slides.${slideIndex}.design.variant`, message: "The slide's color map override is not a variant OPF can name, so slides[n].design.variant was not imported."});
    }
  }
  if (Object.keys(furniture.design).length) slide.design = {...slide.design, ...furniture.design};
  const callouts = importImageCallouts({shapes: nativeContext.shapes, paragraphs: nativeContext.paragraphs, pictures: nativeContext.pictures, relationships, entries, validPictures: images.blocks, report: diagnostic => options.onDiagnostic?.({...diagnostic, path: `slides.${slideIndex}.image.callouts`})});
  for (const index of callouts.consumed) images.consumedShapes.add(index);
  // FR-14: a block's, group's or region's surface drawing (OPF_SURFACE_V1) is no content: its surface returns with the stored structure.
  const surfaces = importSurfaceShapes({shapes: nativeContext.shapes, pictures: nativeContext.pictures}, relationships, entries, diagnostic => options.onDiagnostic?.({...diagnostic, path: `slides.${slideIndex}`}));
  for (const index of surfaces.shapes) images.consumedShapes.add(index);
  for (const index of surfaces.pictures) images.consumed.add(index);
  nativeContext.imageCallouts = callouts.values;
  nativeContext.imageBlocks = images.blocks;
  nativeContext.imageSources = images.sources;
  nativeContext.overlayPictures = images.overlayPictures;
  nativeContext.imagePictures = images.consumed;
  // An overlay of a background that was not recovered stays an ordinary shape.
  nativeContext.imageShapes = images.consumedShapes;
  const watermarkPath = `slides.${slideIndex}.design.watermark`;
  // FA-13: a text watermark is a tagged native text box; it is not content and never imports as a text block.
  const textWatermark = importTextWatermark(nativeContext.shapes, nativeContext.paragraphs.map(shapeParagraphs => shapeParagraphs.map(paragraph => ({text: paragraph.text}))), relationships, entries, slideIndex,
    diagnostic => options.onDiagnostic?.({...diagnostic, path: watermarkPath}));
  if (textWatermark.design) slide.design = {...slide.design, ...textWatermark.design};
  nativeContext.watermarkShapes = textWatermark.consumed;
  const watermark = importWatermark(nativeContext.pictures, relationships, entries, slideIndex,
    picture => importPicture(entries, picture, slidePath, relationships, diagnostic => {
      // The recorded fit is re-derived from design.watermark.
      if (diagnostic.code !== 'unsupported-image-crop') options.onDiagnostic?.({...diagnostic, path: watermarkPath});
    }),
    diagnostic => options.onDiagnostic?.({...diagnostic, path: watermarkPath}));
  if (watermark.design) slide.design = {...slide.design, ...watermark.design};
  // opf#1865: when the slide moves on and how it arrives.
  const {changed, ...playback} = readPlayback(decodeText(entries[slidePath]));
  if (changed) options.onDiagnostic?.({code: 'slide-transition-changed', path: `slides.${slideIndex}.design.transition`, transition: changed, message: `OPF has no ${changed} transition; ${playback.transition ? `the slide arrives with ${playback.transition.type}, the file's own second choice` : 'the slide arrives without one'}.`});
  if (Object.keys(playback).length) slide.design = {...slide.design, ...playback};
  nativeContext.watermarkPictures = watermark.consumed;
  // The generated cover logo picture is not content; the logo returns from the stored organization (or, without one, from the picture).
  const logoPath = `slides.${slideIndex}.design.logo`;
  const logo = importLogo(nativeContext.pictures, relationships, entries, slideIndex,
    picture => importPicture(entries, picture, slidePath, relationships, diagnostic => {
      if (diagnostic.code !== 'unsupported-image-crop') options.onDiagnostic?.({...diagnostic, path: logoPath});
    }),
    diagnostic => options.onDiagnostic?.({...diagnostic, path: logoPath}));
  nativeContext.logoPictures = logo.consumed;
  nativeContext.logoPlaceholderShapes = importLogoPlaceholders(nativeContext.shapes, relationships, entries, slideIndex);
  nativeContext.logoFallback = logo.fallback;

  const items = collectSlideItems(entries, slideRoot, slidePath, relationships, dimensions, options, slideIndex, furniture, nativeContext)
    .sort(comparePositionedItems);
  // Complete OPF heading roles are authoritative. Nearby body lines must not
  // fill an absent role by geometry; explicit native placeholders still apply.
  const inferHeadings = !items.some(item => item.heading||item.sourceText);
  const heading = field => {const index=items.findIndex(item=>item.heading===field);return index<0?null:items.splice(index,1)[0];};
  // FA-10: a heading is its plain text, or TextRun[] when its native runs are formatted differently from one another (the way
  // body text reads current native runs). A tagged line group brings its own value; one native shape (a title placeholder, or the
  // shape the importer took for the title) is read through the native body reader.
  const headingText = (item, field) => {
    const key = item.sources?.length === 1 ? /^sp:(\d+)$/.exec(item.sources[0]) : null;
    const read = item.richText === undefined && key ? joinRichLines([{index: Number(key[1])}], index => nativeContext.readBody(index, {formatting: nativeContext.keepFormatting}), () => '') : undefined;
    if (field && read && nativeContext.keepFormatting) (nativeContext.headingRuns ??= {})[field] = read;
    const parts = read && nativeContext.keepFormatting ? withoutInherited(read) : read;
    const value = item.richText ?? (parts ? headingValue(parts) : undefined);
    // Only when it reads as the same words as the plain path: the native text is authoritative.
    return Array.isArray(value) && value.map(run => typeof run === 'string' ? run : run.text).join('') === item.text ? value : item.text;
  };
  const tagItem=heading('tag');
  if(tagItem)slide.tag=headingText(tagItem);
  const titleItem = heading('title')??takeTitleItem(items, dimensions, inferHeadings);
  if (titleItem) slide.title = headingText(titleItem, 'title');
  const subtitleItem = heading('subtitle')??takeSubtitleItem(items, titleItem, dimensions, inferHeadings);
  if (subtitleItem) slide.subtitle = headingText(subtitleItem, 'subtitle');
  // OPF 0.38: a foreign file's title placeholder (title or ctrTitle) maps back to design.title: its fields other than the size reach an
  // title slide too, so a centered ctrTitle stays centered on any layout.
  const titleStyle = !options.hasOpfTags ? titleStyleOf(titleItem, options.rtlDeck, dimensions) : undefined;

  // Heading inference keeps its existing scalar/native metrics. Only remaining
  // ordinary body shapes gain current rich values; tagged recovery is separate.
  for (const item of items) if (item.readNativeBody) {
    const current = item.readNativeBody();
    if (current) {
      item.paragraphs = withDisplayedNumbers(current.map((paragraph, index) => ({...item.paragraphs[index], ...paragraph})));
      if(item.v2Fallback)for(const paragraph of item.paragraphs)paragraph[V2_CURRENT_RICH]=true;
      // PowerPoint draws no bullet on an empty paragraph, so empty ones alone make no list.
      if (item.paragraphs.every(paragraph => !paragraph.bullet || !paragraph.text.trim())) for (const paragraph of item.paragraphs) paragraph.bullet = false;
      item.text = current.map(paragraph => paragraph.text).join('\n');
      item.plainLines = item.paragraphs.some(paragraph => paragraph.bullet) && item.paragraphs.some(paragraph => !paragraph.bullet && paragraph.text.trim());
    }
  }
  const listRecord = slideListRecord(entries, slidePath, slideRoot, relationships, diagnostic => options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}`}));
  nativeContext.listScalars = listRecord.scalars&&new Map([...listRecord.scalars].map(([path,roles])=>[path,roles.filter(([index,role])=>!nativeContext.v2ProtectedPaths?.has(currentListPath(path+'.'+index+(role==='description'?'.description':''))))]).filter(([,roles])=>roles.length));
  const content = mergeAdjacentBulletShapes(restoreStepNumbers(mergeOpfListShapes(items, listRecord.breaks, diagnostic => options.onDiagnostic?.({...diagnostic, path: `slides.${slideIndex}`}), listRecord.runs, listRecord.roles, slideTheme), nativeContext.stepNumbers))
    .map((item) => {const payload=payloadFromSlideItem(item,diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}`})),protectedFields=[];if(payload?.type==='text'&&item.paragraphs?.some(paragraph=>paragraph[V2_CURRENT_RICH]))protectedFields.push('text');if(payload?.type==='list'&&Array.isArray(item.paragraphs))for(const [index,paragraph]of item.paragraphs.entries())if(paragraph[V2_CURRENT_RICH]){protectedFields.push('list.'+index+(payload.list[index]&&!Array.isArray(payload.list[index])&&typeof payload.list[index]==='object'?'.text':''));if(paragraph.description!==undefined)protectedFields.push('list.'+index+'.description');}return {payload,protectedFields,bounds:item.visualBounds??item.bounds,sources:item.sources??[],inferredStretch:item.inferredStretch};})
    .filter((entry) => entry.payload);
  const blocks = content.map((entry) => entry.payload);
  if (titleStyle) {
    slide.design = {...(slide.design ?? {}), title: titleStyle};
  }
  nativeContext.v2ProtectedBlocks=new Set(content.flatMap((entry,index)=>entry.sources.some(source=>nativeContext.v2ProtectedSources?.has(source))?[index]:[]));
  nativeContext.v2ProtectedFlatFields=new Map(content.flatMap((entry,index)=>entry.protectedFields.length?[[index,entry.protectedFields]]:[]));
  // RR-81: the region of each block read from one region placeholder of the slide's 0.19 template layout (its p:ph idx).
  if (nativeContext.layoutTag) {
    const frames = asArray(slideRoot['p:cSld']?.['p:spTree']?.['p:graphicFrame']);
    const nodeOf = source => {
      const [kind, position] = source.split(':');
      return kind === 'sp' ? nativeContext.shapes[position] : kind === 'pic' ? nativeContext.pictures[position] : kind === 'frame' ? frames[position] : undefined;
    };
    nativeContext.blockRegions = content.map(entry => {
      const regions = new Set(entry.sources.map(source => placeholderRegion(nodeOf(source), nativeContext.layoutTag)));
      return regions.size === 1 ? [...regions][0] : undefined;
    });
  }
  // RR-34: a tagged caption re-attaches to the block whose native media shape it names (never by position).
  const annotations = nativeContext.annotations;
  if (annotations?.captions.size) {
    const tree = slideRoot['p:cSld']?.['p:spTree'];
    const shapeName = node => scalarText(node?.['p:nvSpPr']?.['p:cNvPr']?.name ?? node?.['p:nvPicPr']?.['p:cNvPr']?.name ?? node?.['p:nvGraphicFramePr']?.['p:cNvPr']?.name).trim();
    const keyByName = new Map();
    nativeContext.shapes.forEach((shape, index) => keyByName.set(shapeName(shape), `sp:${index}`));
    nativeContext.pictures.forEach((picture, index) => keyByName.set(shapeName(picture), `pic:${index}`));
    asArray(tree?.['p:graphicFrame']).forEach((frame, index) => keyByName.set(shapeName(frame), `frame:${index}`));
    asArray(tree?.['mc:AlternateContent']).forEach((alternate, index) => { for (const node of [...asArray(alternate?.['mc:Choice']), ...asArray(alternate?.['mc:Fallback'])]) if (node?.['p:graphicFrame']) keyByName.set(shapeName(node['p:graphicFrame']), `alt:${index}`); });
    for (const [name, source] of nativeContext.modelNames ?? []) keyByName.set(name, source);
    for (const [mediaName, caption] of annotations.captions) {
      const key = keyByName.get(mediaName);
      const entry = key === undefined ? undefined : content.find(item => item.sources.includes(key));
      if (!entry || !['image', 'chart', 'table', 'video', 'model', 'embed', 'diagram'].includes(inferPayloadKind(entry.payload))) {
        options.onDiagnostic?.({code: 'caption-detached', path: `slides.${slideIndex}`, message: `The caption of ${caption.path} no longer has its media shape (${mediaName}); its text is imported as an ordinary text block.`});
        blocks.push({type: 'text', text: caption.value});
        continue;
      }
      entry.payload.caption = captionValue(caption);
    }
  }
  if (blocks.length > 0) slide.blocks = blocks;
  if (nativeContext.keepFormatting) nativeContext.inheritedTexts = takeInherited(slide);
  // Native bounds of each block in reference px, for content topology matching (document provenance).
  // Which native shapes fed each field and block (import signals); never part of the document.
  nativeContext.signalSources = {tag: tagItem?.sources ?? [], title: titleItem?.sources ?? [], subtitle: subtitleItem?.sources ?? [],
    blocks: content.map(entry => ({sources: entry.sources, type: entry.payload.type})), roles: nativeContext.signalRoles ?? new Map()};
  nativeContext.inferredImageFits = content.flatMap((entry,index)=>entry.inferredStretch?[index]:[]);
  nativeContext.contentBounds = content.map((entry) => entry.bounds ? {x: entry.bounds.x * 96, y: entry.bounds.y * 96, width: entry.bounds.w * 96, height: entry.bounds.h * 96} : null);

  const notes = readSlideNotes(entries, relationships);
  if (notes) slide.notes = notes;

  return slide;
}

const nativePictures = tree => [...asArray(tree?.['p:pic']), ...asArray(tree?.['p:grpSp']).flatMap(nativePictures)];

function collectSlideItems(entries, slideRoot, slidePath, relationships, dimensions, options, slideIndex, furniture, nativeContext) {
  const tree = slideRoot["p:cSld"]?.["p:spTree"];
  const items = [];
  const shapes = nativeContext.shapes;
  // opf-pptx#221: an exported image placeholder group (identity transform) is not a reflow risk.
  const paragraphs = nativeContext.paragraphs;
  // FF-45: readMath (math.js) has taken the OMML equations (a14:m math zones) OPF can write in LaTeX. What is left here is read by its
  // fallback text, and the lost layout is diagnosed per shape instead of passing silently.
  paragraphs.forEach((list, index) => {
    const zones = list.reduce((count, paragraph) => count + (paragraph.math?.zones ?? 0), 0);
    if (zones) options.onDiagnostic?.({code: 'math-equation-flattened', path: `slides.${slideIndex}`, message: `Native shape ${index} holds ${zones} OMML equation${zones === 1 ? '' : 's'} (a14:m) that OPF cannot write in LaTeX, so its text is imported as words and the equation layout is not represented.`});
  });
  // Native shape keys (indexes in nativeTextShapes / nativePictures / frame order) for import signals.
  const shapeKeys = new Map(shapes.map((shape, index) => [shape, `sp:${index}`]));
  const sourcesOf = group => group.flatMap(shape => shapeKeys.has(shape) ? [shapeKeys.get(shape)] : []);
  const roles = new Map();
  nativeContext.signalRoles = roles;
  const readBody = nativeBodyReader(slidePath, {
    part: (path, parser) => options.nativeLanguages?.has(path) ? parser.parse(decodeText(options.nativeLanguages.get(path))) : parseRequiredXml(entries, path, parser), relationships: path => parseRelationships(entries, path), bytes: path => entries[path]
  }, relationships, diagnostic => options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}.${diagnostic.path}`}), {deckLang: options.deckLang, codeFamily: options.codeFamily, rtlDeck: options.rtlDeck === true,
    inherited: inheritedTextFormatting(slidePath, {part: (path, parser) => parseRequiredXml(entries, path, parser), relationships: path => parseRelationships(entries, path), bytes: path => entries[path]})});
  const scalarScan=options.nativeScalars?.get(slidePath);let rawScalarReader;
  const rawBody=(...args)=>{if(!scalarScan?.tagged.size)return undefined;rawScalarReader??=nativeBodyReader(slidePath,{part:(path,parser)=>parseRequiredXml(entries,path,parser),relationships:path=>parseRelationships(entries,path),bytes:path=>entries[path]},relationships,diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}.${diagnostic.path}`}),{deckLang:options.deckLang,codeFamily:options.codeFamily,rtlDeck:options.rtlDeck===true});return rawScalarReader(...args);};
  const adoptedScalars=adoptNativeScalarGroups(scalarScan,shapes,rawBody,({group,indexes,carrier,value})=>{
    const first=paragraphs[carrier]?.[0];if(!first)return;
    const paragraph={...first,text:group.text,...(group.exact?{}:{richText:value,[V2_CURRENT_RICH]:true})};
    const item=importShape(shapes[carrier],dimensions,[paragraph],true);if(!item)return;
    const bounds=indexes.map(index=>shapeBounds(shapes[index]['p:spPr']?.['a:xfrm'])).filter(Boolean);
    if(bounds.length){const x=Math.min(...bounds.map(box=>box.x)),y=Math.min(...bounds.map(box=>box.y));item.bounds={x,y,w:Math.max(...bounds.map(box=>box.x+box.w))-x,h:Math.max(...bounds.map(box=>box.y+box.h))-y};}
    return {...item,...(group.header.kind==='text'?{sourceText:true}:{}),sources:indexes.map(index=>'sp:'+index)};
  },(kind,value,item)=>{const payload=item?payloadFromSlideItem(item,diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}`})):kind==='text'?{type:'text',text:value}:{type:'list',list:[value]};return payload&&checkImportedFormat({slides:[{blocks:[payload]}]},value).valid;},diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}`}));
  items.push(...adoptedScalars.items);nativeContext.v2ProtectedSources=adoptedScalars.protectedSources;nativeContext.v2ProtectedPaths=adoptedScalars.protectedPaths;
  const fragments=importNativeTextFragments(shapes,paragraphs,relationships,entries,readBody,diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}`}),decodeText(entries[slidePath]));
  const code = importCodeGroups(shapes, paragraphs, relationships, entries, diagnostic => options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}.code`}));
  const slideTheme = readSlideTheme(slidePath, {part: (path, parser) => parseRequiredXml(entries, path, parser), relationships: path => parseRelationships(entries, path), bytes: path => entries[path]});
  // FR-07, part 3: a gauge arc's fill as a color (a literal, or the scheme color RR-96 wrote for it, read through the slide's theme and color map).
  const metric = importMetricGroups(shapes, paragraphs, relationships, entries, diagnostic => options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}.metric`}), shape => gaugeFills(shape?.['p:spPr']?.['a:solidFill'], slideTheme), readBody, slideTheme);
  // opf#1968: whether an unchanged card frame is lost is known only once the slide's stored content was restored (reportLostCards).
  nativeContext.cardFrames = [];
  const cards = importCardFrames(shapes, paragraphs, relationships, entries, diagnostic => {
    const located = {...diagnostic, path: `slides.${slideIndex}`};
    if (diagnostic.code === 'content-card-reflow') nativeContext.cardFrames.push(located);
    else options.onDiagnostic?.(located);
  });
  const media = importMediaGroups(shapes, paragraphs, relationships, entries, slideIndex, diagnostic => options.onDiagnostic?.(diagnostic), nativeContext.mediaRegistry);
  nativeContext.mediaAssets = media.assets;
  nativeContext.readBody=readBody;
  const headings=importHeadingGroups(shapes,paragraphs,relationships,entries,diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}`}),readBody,slideTheme);
  const plainText=importPlainTextGroups(shapes,paragraphs,relationships,entries,diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}`}),readBody);
  const timelines=importTimelineGroups(shapes,paragraphs,relationships,entries,diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}`}),readBody, slideTheme);
  // LH-108 to LH-110: a chart's value list, stacked names and reference marks are its defaults, not content.
  const generatedTextOf=index=>(paragraphs[index]??[]).map(paragraph=>paragraph.text??'').join('\n');
  const chartMarks=importChartMarks(shapes,relationships,entries,diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}`}),generatedTextOf);
  const referenceContext={scale:Math.min(dimensions.widthInches,dimensions.heightInches)*96/720,colors:slideTheme};
  // RR-105: a chart part is untrusted input; one the overlay reader cannot parse leaves every overlay an ordinary drawing.
  let referenceOverlays;
  try{referenceOverlays=importReferenceOverlays(shapes,asArray(tree?.['p:graphicFrame']),relationships,entries,{...referenceContext,slideXml:decodeText(entries[slidePath]),report:diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}`})});}
  catch(error){if(error instanceof OPFPptxError)throw error;referenceOverlays={consumed:new Set(),byPart:new Map(),preserved:new Set()};options.onDiagnostic?.({code:'chart-reference-overlay-uncertain',path:`slides.${slideIndex}`,message:`A chart part could not be read for reference overlays (${error instanceof Error?error.name:'error'}); every overlay is kept as an ordinary drawing.`});}
  // LH-07: a sequence region's badges, connectors, chips and arrows are its layout's drawing, not content.
  const stepShapes=importStepShapes(shapes,relationships,entries,generatedTextOf);
  nativeContext.stepNumbers=stepShapes.numbers;
  // SH-09: a pyramid's or matrix's native nodes (OPF_ARRANGEMENT_V1) are its layout's drawing, not content.
  const {shapes:arrangementShapes,entries:arrangementEntries,painted:arrangementPaint}=importArrangementShapes(shapes,relationships,entries,nativeContext.pictures,
    picture=>importPicture(entries,picture,slidePath,relationships,diagnostic=>{
      // The recorded crop is re-derived from the entry's frame.
      if(diagnostic.code!=='unsupported-image-crop')options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}.list`});
    }));
  nativeContext.arrangementEntries=arrangementEntries;nativeContext.arrangementPaint=arrangementPaint;
  // LH-14: an icon's chip, glyph and picture are the drawing of its `icon`, not content; the references go back on the document.
  const iconShapes=importIconShapes([...shapes,...(nativeContext.pictures??[])],relationships,entries);
  nativeContext.iconReferences=iconShapes.references;
  // FR-12: a number's chip (OPF_NUMBER_CHIP_V1) is the drawing of its level's numbering[].chip, not content.
  const numberChips=importNumberChips(shapes,relationships,entries,generatedTextOf);
  nativeContext.numberChipRecords=numberChips.records;
  // LH-130: a cover's or section's title rule is its layout's drawing, not content.
  const titleRules=importTitleRules(shapes,relationships,entries);
  // FR-18: a block's rule is its block's drawing, not content; the block's `rule` returns with the slide's content record.
  const blockRules=importBlockRules(shapes,relationships,entries);
  const quotes=importQuoteGroups(shapes,paragraphs,relationships,entries,diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}.quote`}),nativeContext.pictures,
    picture=>importPicture(entries,picture,slidePath,relationships,diagnostic=>{
      // The recorded crop is re-derived from the circular frame of the quote photo.
      if(diagnostic.code!=='unsupported-image-crop')options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}.quote.photo`});
    }),readBody,slideTheme);
  // opf#1480: a program that drops every tag part but keeps the shape names (Keynote) leaves the names as the record of the blocks.
  const named=tagsAreGone(entries)?importNamedGroups({shapes,paragraphs,pictures:nativeContext.pictures,readBody,readPicture:picture=>importPicture(entries,picture,slidePath,relationships,()=>{}),unwrapQuote,
    statusOf:word=>['en',options.deckLang].flatMap(language=>Object.entries(timelineStatusWordsFor(language)??{})).find(([,text])=>text===word)?.[0],
    inks:themeInks(entries['ppt/theme/theme1.xml']&&decodeText(entries['ppt/theme/theme1.xml'])),
    valid:payload=>isValidFormat({slides:[{blocks:[payload]}]}),report:diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}`})}):{consumed:new Set(),consumedPictures:new Set(),items:[],retyped:new Set()};
  // RR-34: tagged caption and footnote lines are not content; captions re-attach to their media block and notes rebuild cite/footnote.
  const annotations=importAnnotations({shapes,paragraphs,relationships,entries,slideIndex,readBody,report:diagnostic=>options.onDiagnostic?.(diagnostic)});
  nativeContext.annotations=annotations;
  for(const group of [...headings.items,...plainText.items,...named.items.filter(entry=>!entry.payload)]) {
    const item=importShape(group.shapes[0],dimensions,group.paragraphs,true);
    if(item){
      if(group.list)delete item.name;
      const bounds=group.shapes.map(shape=>shapeBounds(shape['p:spPr']?.['a:xfrm'])).filter(Boolean);
      if(bounds.length){const x=Math.min(...bounds.map(b=>b.x)),y=Math.min(...bounds.map(b=>b.y));item.bounds={x,y,w:Math.max(...bounds.map(b=>b.x+b.w))-x,h:Math.max(...bounds.map(b=>b.y+b.h))-y};}
      items.push({...item,heading:group.field,sourceText:!group.field&&!group.list,sources:sourcesOf(group.shapes),...(group.richText!==undefined?{richText:group.richText}:{})});
    }
  }
  for(const group of timelines.items){
    const bounds=group.shapes.map(shape=>shapeBounds(shape['p:spPr']?.['a:xfrm'])).filter(Boolean);
    let union;for(const bound of bounds){if(!union)union={...bound};else{const x=Math.min(union.x,bound.x),y=Math.min(union.y,bound.y);union={x,y,w:Math.max(union.x+union.w,bound.x+bound.w)-x,h:Math.max(union.y+union.h,bound.y+bound.h)-y};}}
    items.push({kind:'timeline',sourceText:true,bounds:union,payload:group.payload,sources:sourcesOf(group.shapes)});
  }
  for(const group of [...quotes.items,...named.items.filter(entry=>entry.payload)]){
    const bounds=[...group.shapes.map(shape=>shapeBounds(shape['p:spPr']?.['a:xfrm'])),...group.pictures.map(picture=>shapeBounds(picture['p:spPr']?.['a:xfrm']))].filter(Boolean);
    let union;for(const bound of bounds){if(!union)union={...bound};else{const x=Math.min(union.x,bound.x),y=Math.min(union.y,bound.y);union={x,y,w:Math.max(union.x+union.w,bound.x+bound.w)-x,h:Math.max(union.y+union.h,bound.y+bound.h)-y};}}
    items.push({kind:group.payload.type,bounds:union,payload:group.payload,sources:[...sourcesOf(group.shapes),...group.pictures.map(picture=>`pic:${nativeContext.pictures.indexOf(picture)}`)]});
  }
  for (const item of code.items) items.push({kind:'code',bounds:shapeBounds(item.shape['p:spPr']?.['a:xfrm']),payload:item.payload,sources:sourcesOf([item.shape])});
  for (const item of metric.items) items.push({kind:'metric',bounds:shapeBounds(item.shape['p:spPr']?.['a:xfrm']),payload:item.payload,sources:sourcesOf([item.shape])});
  for (const item of media.items) items.push({kind:'media',sourceText:item.payload.type==='text',bounds:shapeBounds(item.shape['p:spPr']?.['a:xfrm']),payload:item.payload,sources:sourcesOf([item.shape])});
  // opf-pptx#221: a tagged unavailable-image placeholder is its image block again; its panel and label shapes are consumed.
  const placeholders = importImagePlaceholders({shapes, relationships, entries, slideIndex, valid: payload => isValidFormat({slides: [{blocks: [payload]}]}), report: diagnostic => options.onDiagnostic?.(diagnostic)});
  for (const item of placeholders.items) {
    for (const member of item.members) roles.set(`sp:${member}`, 'image');
    items.push({kind: 'image', bounds: shapeBounds(shapes[item.panel]['p:spPr']?.['a:xfrm']), payload: item.payload, sources: item.members.map(member => `sp:${member}`)});
  }
  // A tagged, unchanged diagram picture (or an intact unavailable-diagram placeholder) is its diagram block again (OPF_DIAGRAM_V1).
  const diagrams = importDiagrams({pictures: nativeContext.pictures, shapes, paragraphs, relationships, entries, slideIndex,
    valid: payload => isValidFormat({slides: [{blocks: [payload]}]}), report: diagnostic => options.onDiagnostic?.(diagnostic)});
  for (const [index, payload] of diagrams.shapes) {
    items.push({kind: 'diagram', bounds: shapeBounds(shapes[index]['p:spPr']?.['a:xfrm']), payload, sources: [`sp:${index}`]});
  }
  // FR-08: a tagged embed picture or card (OPF_EMBED_V1) whose link and picture or title text are as exported is its embed block again; the card's shapes are its drawing.
  const embeds = importEmbeds({pictures: nativeContext.pictures, shapes, paragraphs, relationships, entries, slideIndex,
    mediaKeyOf: picture => pictureKey(entries, relationships, picture),
    readPicture: picture => importPicture(entries, picture, slidePath, relationships, () => {}),
    valid: payload => isValidFormat({slides: [{blocks: [payload]}]}), report: diagnostic => options.onDiagnostic?.(diagnostic)});
  // opf#1865: a tagged clip whose file and picture are as exported is its video block again.
  const clips = importClips({pictures: nativeContext.pictures, registry: nativeContext.mediaRegistry, relationships, entries, slideIndex,
    keyOf: id => { const bytes = entries[relationships.get(id)?.path]; return bytes ? mediaKey(bytes) : undefined; },
    valid: (payload, assets) => isValidFormat({assets, slides: [{blocks: [payload]}]}), report: diagnostic => options.onDiagnostic?.(diagnostic)});
  const models = importModels({alternates: asArray(tree?.['mc:AlternateContent']), pictures: nativeContext.pictures, shapes, textOf: index => paragraphs[index].map(paragraph => paragraph.text).join(' '), registry: nativeContext.mediaRegistry, relationships, entries, slideIndex,
    keyOf: id => { const bytes = entries[relationships.get(id)?.path]; return bytes ? mediaKey(bytes) : undefined; }, readable: bytes => { try { return Boolean(readModelFile(bytes)); } catch { return false; } },
    valid: (payload, assets) => isValidFormat({assets, slides: [{blocks: [payload]}]}), report: diagnostic => options.onDiagnostic?.(diagnostic)});
  for (const index of models.shapes) roles.set(`sp:${index}`, 'model');
  for (const [index, payload] of models.signs) {
    models.shapes.add(index);
    items.push({kind: 'model', bounds: shapeBounds(shapes[index]['p:spPr']?.['a:xfrm']), payload, sources: [`sp:${index}`]});
  }
  nativeContext.modelNames = models.names;
  nativeContext.mediaAssets = {...nativeContext.mediaAssets, ...clips.assets, ...models.assets};
  const embedShapes = new Set();
  for (const card of embeds.cards) {
    for (const member of card.members) { embedShapes.add(member); roles.set(`sp:${member}`, 'embed'); }
    items.push({kind: 'embed', bounds: shapeBounds(shapes[card.panel]['p:spPr']?.['a:xfrm']), payload: card.payload, sources: card.members.map(member => `sp:${member}`)});
  }
  // SH-05: the drawn shapes in z order, with their frames on the slide (groups flattened); shapes and connectors the importer keeps as OPF shapes.
  const drawnAll = readDrawnShapes(decodeText(entries[slidePath]));
  const drawnShapes = new Map(drawnAll.filter(entry => entry.tag === 'p:sp').map(entry => [entry.index, entry]));
  const drawnPictures = new Map(drawnAll.filter(entry => entry.tag === 'p:pic').map(entry => [entry.nativeId, entry]));

  const shapeContext = {width: nativeContext.slideWidth, height: nativeContext.slideHeight, scale: Math.min(nativeContext.slideWidth, nativeContext.slideHeight) / 9525 / 720, rtl: options.rtlDeck === true,
    mapping: slideTheme.mapping, colors: slideTheme.colors, format: slideTheme.format, relationships, report: diagnostic => options.onDiagnostic?.(diagnostic), slideIndex, keepsPlace: nativeContext.keepFormatting === true, background: nativeContext.slideBackground, state: nativeContext.shapeImport = {overlays: [], connectors: [], resolve: nativeColorResolver(slideTheme), ...nativeShapeNames(shapes, nativeContext.pictures ?? [])}};
  shapeContext.state.groups = overlayGroups(drawnAll, asArray(tree?.['p:grpSp']).map(group => scalarText(group?.['p:nvGrpSpPr']?.['p:cNvPr']?.name).trim()));
  const curved = curvedTexts([...drawnShapes.values()]), curvedParts = new Set([...curved.values()].map(text => text.index));
  // SH-07: an intact diagram group (diagrams: "shapes") is its diagram block again; its member shapes are its drawing, not content.
  const diagramMembers = new Set(), intactDiagramGroups = new Set();
  for (const {group, payload} of importDiagramGroups({groups: asArray(tree?.['p:grpSp']), relationships, entries, slideIndex,
    valid: candidate => isValidFormat({slides: [{blocks: [candidate]}]}), report: diagnostic => options.onDiagnostic?.(diagnostic)})) {
    intactDiagramGroups.add(group);
    const members = nativeTextShapes(group);
    for (const member of members) { diagramMembers.add(member); roles.set(shapeKeys.get(member), 'diagram'); }
    items.push({kind: payload.type === 'chart' ? 'chart' : 'diagram', bounds: shapeBounds(group['p:grpSpPr']?.['a:xfrm']), payload, sources: sourcesOf(members)});
  }
  const adoptedFragments=adoptNativeFragmentGroups(fragments.items,group=>{
    const item=importShape(group.carrier,dimensions,group.paragraphs,true);
    return item?{...item,sources:sourcesOf(group.shapes)}:undefined;
  },diagnostic=>options.onDiagnostic?.({...diagnostic,path:`slides.${slideIndex}`}));
  items.push(...adoptedFragments.items);
  for (const [index,shape] of shapes.entries()) {
    const role = furniture.text.has(index) ? 'furniture' : nativeContext.imageShapes?.has(index) ? 'image-overlay' : nativeContext.watermarkShapes?.has(index) ? 'watermark' : nativeContext.logoPlaceholderShapes?.has(index) ? 'logo' : cards.has(shape) ? 'card-frame'
      : code.consumed.has(shape) ? 'code' : metric.consumed.has(shape) ? 'metric' : media.consumed.has(shape) ? 'media' : timelines.consumed.has(shape) ? 'timeline' : quotes.consumed.has(shape) ? 'quote' : undefined;
    if (role) roles.set(shapeKeys.get(shape), role);
    if(adoptedScalars.consumed.has(shape)){roles.set(shapeKeys.get(shape),'native-scalar-fragment');continue;}
    if(adoptedFragments.consumed.has(shape)){roles.set(shapeKeys.get(shape),'native-fragment');continue;}
    if(named.consumed.has(shape)){roles.set(shapeKeys.get(shape),'opf-name');continue;}
    if (furniture.text.has(index) || nativeContext.imageShapes?.has(index) || nativeContext.watermarkShapes?.has(index) || nativeContext.logoPlaceholderShapes?.has(index) || placeholders.consumed.has(index) || models.shapes.has(index) || diagrams.shapes.has(index) || diagramMembers.has(shape) || embedShapes.has(index)) continue;
    if (annotations.consumed.has(shape)) { roles.set(shapeKeys.get(shape), 'annotation'); continue; }
    if (referenceOverlays.consumed.has(shape)) { roles.set(shapeKeys.get(shape), 'chart-mark'); continue; }
    if (chartMarks.consumed.has(shape)) { roles.set(shapeKeys.get(shape), 'chart-mark'); continue; }
    if (stepShapes.consumed.has(shape)) { roles.set(shapeKeys.get(shape), 'step-badge'); continue; }
    if (arrangementShapes.has(shape)) { roles.set(shapeKeys.get(shape), 'arrangement'); continue; }
    if (iconShapes.consumed.has(shape)) { roles.set(shapeKeys.get(shape), 'icon'); continue; }
    if (curvedParts.has(index)) { roles.set(shapeKeys.get(shape), 'shape'); continue; }
    if (numberChips.consumed.has(shape)) { roles.set(shapeKeys.get(shape), 'number-chip'); continue; }
    if (titleRules.has(shape)) { roles.set(shapeKeys.get(shape), 'title-rule'); continue; }
    if (blockRules.has(shape)) { roles.set(shapeKeys.get(shape), 'block-rule'); continue; }
    if (code.consumed.has(shape)||metric.consumed.has(shape)||cards.has(shape)||media.consumed.has(shape)||headings.consumed.has(shape)||plainText.consumed.has(shape)||timelines.consumed.has(shape)||quotes.consumed.has(shape)) continue;
    // RR-81: a placeholder with no text (no runs, or only empty paragraphs) is PowerPoint's prompt ("Click to add text" on a slide
    // added from a layout), not content. A picture, chart or table in a placeholder is a p:pic or p:graphicFrame, read below.
    if (shape['p:nvSpPr']?.['p:nvPr']?.['p:ph'] !== undefined && !(paragraphs[index] ?? []).some(paragraph => paragraph.text)) { roles.set(shapeKeys.get(shape), 'prompt'); continue; }
    // SH-05: a shape that draws something (or that the exporter wrote as a shape block or overlay) is an OPF shape, not text.
    const drawnShape = drawnShapes.get(index);
    const referenceDrawing=/^OPF chart \d+(?::\d+ (?:line|label)| mark (?:under|over) \d+ (?:reference|reference-label|band))$/.test(String(shape['p:nvSpPr']?.['p:cNvPr']?.name??''));
    // Names may preserve an ordinary drawing after all provenance is stripped; they NEVER identify a semantic reference.
    const shapeKind = drawnShape&&(referenceDrawing||referenceOverlays.preserved.has(shape)||chartMarks.preserved.has(shape)||(stepShapes.retyped.has(shape)||numberChips.retyped.has(shape)||named.retyped.has(shape))&&drawsLook(drawnShape.props).visible)?'overlay':drawnShape ? shapeRole(drawnShape, {hasText: (paragraphs[index] ?? []).some(paragraph => paragraph.text)}) : 'text';
    if (shapeKind === 'decoration') { roles.set(shapeKeys.get(shape), 'decoration'); continue; }
    if (shapeKind !== 'text') {
      // Text along a curve is read from the shape that holds it.
      const text = curved.get(index), textIndex = text?.index ?? index, shapeBody = readBody(textIndex, {shapeLink: false});
      // Text with sizes and faces as the file has them, for a slide that keeps its arrangement and for an exported shape whose text states them.
      shapeContext.sizedText = shapeKind === 'overlay' ? () => sizedShapeText(nativeContext.keepFormatting ? readBody(textIndex, {shapeLink: false, formatting: true}) : shapeBody) : undefined;
      const imported = importNativeShape(drawnShape, shapeKind, {...shapeContext, ...(text ? {curve: text.curve} : {}), text: shapeText(shapeBody, diagnostic => options.onDiagnostic?.({...diagnostic, path: `slides.${slideIndex}.shapes.${index}.text`})), align: shapeAlign(shapeBody), alignStated: shapeBody?.some(paragraph => paragraph.algn !== undefined)});
      roles.set(shapeKeys.get(shape), shapeKind === 'block' ? 'shape' : 'overlay');
      if (imported) items.push({...imported, sources: [`sp:${index}`]});
      continue;
    }
    // opf#2059: a text block runs straight across, so a text effect or a direction of its own is lost here.
    if (drawnShape && (paragraphs[index] ?? []).some(paragraph => paragraph.text)) reportDropped(lostTextShape(drawnShape), String(shape['p:nvSpPr']?.['p:cNvPr']?.name ?? ''), slideIndex, diagnostic => options.onDiagnostic?.(diagnostic));
    const scalarFallback=scalarScan?.tagged.has(Number(shape['p:nvSpPr']?.['p:cNvPr']?.id)+'|'+shape['p:nvSpPr']?.['p:cNvPr']?.name);
    if(scalarFallback)nativeContext.v2ProtectedSources.add('sp:'+index);
    const ordinaryBody = scalarFallback || fragments.tagged.has(shape) || Object.hasOwn(shape, 'p:txBody') && (!shape['p:nvSpPr']?.['p:nvPr']?.['p:custDataLst']?.['p:tags'] || onlyNativeLanguageTags(shape, relationships, entries));
    const item = importShape(shape, dimensions, paragraphs[index], ordinaryBody || furniture.taggedText.has(index) || media.captionShapes.has(shape));
    if(item&&scalarFallback){item.v2Fallback=true;item.sourceText=true;}
    if (item && ordinaryBody) {
      const bodyReader=scalarFallback?rawBody:readBody,currentBody = bodyReader(index, {onlyScaled: true});
      item.readNativeBody = () => (nativeContext.keepFormatting && !scalarFallback ? bodyReader(index, {formatting: true}) : currentBody ?? bodyReader(index));
      // A saved scale also governs native heading/list size comparisons. Only
      // scaled bodies use resolved sizes here; ordinary classification is unchanged.
      if (currentBody?.some(paragraph => paragraph.nativeFontScale !== undefined)) {
        const pointSize = paragraph => Math.max(0, ...asArray(paragraph?.richText).filter(run => run && typeof run === 'object' && run.text?.trim()).map(run => run.fontSize ?? 0));
        item.paragraphs = item.paragraphs.map((paragraph, paragraphIndex) => ({...paragraph, maxFontSize: pointSize(currentBody[paragraphIndex])}));
        item.maxFontSize = Math.max(0, ...item.paragraphs.map(paragraph => paragraph.maxFontSize));
      }
    }
    if (item && !item.bounds && nativeContext.layoutBounds) item.bounds = nativeContext.layoutBounds(shape) ?? item.bounds;
    // A damaged/edited furniture group falls back to current native text,
    // including cleared text boxes, without inventing a title or shape label.
    if (item && (furniture.taggedText.has(index) || media.captionShapes.has(shape))) item.sourceText = true;
    if (item) items.push({...item, sources: [`sp:${index}`]});
  }

  // SH-07 with SH-05: the glued edges of an intact diagram group are the diagram's drawing, not overlay connectors.
  const intactDiagramIndexes = new Set([...intactDiagramGroups].map(group => asArray(tree?.['p:grpSp']).indexOf(group)));
  const drawnOutsideDiagrams = drawnAll.filter(entry => entry.group === undefined || !intactDiagramIndexes.has(entry.group));
  importNativeConnectors(drawnOutsideDiagrams, shapeContext);
  // SH-05: an overlay shape PowerPoint drew behind a text box or a picture is in the back layer.
  const drawnContent = drawnOutsideDiagrams.flatMap(entry => {
    if (entry.tag === 'p:pic' && exportedShape(shapeContext.state.names.get(entry.nativeId))) return [];
    if (entry.tag === 'p:pic' || entry.tag === 'p:graphicFrame') return [{z: entry.z, frame: entry.frame, name: entry.tag === 'p:pic' ? 'picture' : 'table or chart'}];
    const index = entry.tag === 'p:sp' ? entry.index : undefined;
    return index !== undefined && !curvedParts.has(index) && (paragraphs[index] ?? []).some(paragraph => paragraph.text) && shapeRole(entry, {hasText: true}) === 'text' ? [{z: entry.z, frame: entry.frame, name: String(entry.props?.['p:nvSpPr']?.['p:cNvPr']?.name ?? 'text')}] : [];
  });
  settleLayers(drawnContent, shapeContext);
  // opf-pptx#221, SH-05: an exported image placeholder group (identity transform) is not a reflow risk, and nor is a group of shapes and connectors, which are
  // imported with their transforms applied; grouped text and pictures keep their untransformed bounds.
  // An exported overlay picture (opf#1954: a member of a `group`) keeps its place as those shapes do.
  const groupAtRisk = group => !['p:sp', 'p:cxnSp', 'p:pic', 'p:graphicFrame', 'p:grpSp'].some(tag => asArray(group?.[tag]).length) || asArray(group?.['p:graphicFrame']).length > 0 || asArray(group?.['p:pic']).some(picture => exportedShape(scalarText(picture?.['p:nvPicPr']?.['p:cNvPr']?.name))?.kind !== 'overlay') || asArray(group?.['p:sp']).some(member => {
    const index = shapes.indexOf(member), drawnMember = drawnShapes.get(index);
    if (curvedParts.has(index)) return false;
    return !drawnMember || shapeRole(drawnMember, {hasText: (paragraphs[index] ?? []).some(paragraph => paragraph.text)}) === 'text';
  }) || asArray(group?.['p:grpSp']).some(inner => !isShapeIconGroup(inner) && groupAtRisk(inner));
  if (asArray(tree?.['p:grpSp']).some(group => !isImagePlaceholderGroup(group) && !isEmbedCardGroup(group) && !isShapeIconGroup(group) && !intactDiagramGroups.has(group) && groupAtRisk(group))) options.onDiagnostic?.({code:'grouped-text-reflow',path:`slides.${slideIndex}`,message:'Grouped native text and pictures are retained, but group transforms and unsupported group members are not reconstructed; review the reflowed OPF.'});
  const frames = asArray(tree?.["p:graphicFrame"]);
  // RR-35: what a chart's axis titles, legend and data labels cannot express in OPF is reported on the chart's path.
  const chartReport = label => diagnostic => options.onDiagnostic?.({code: 'chart-option-adapted', ...diagnostic, path: `slides.${slideIndex}.${label}.${diagnostic.option}`});
  let readTable;
  const tableAt = (frame, index, branch) => {
    if (!frame['a:graphic']?.['a:graphicData']?.['a:tbl']) return undefined;
    readTable ??= tableFrameReader(slidePath, {
      part: (path, parser) => parseRequiredXml(entries, path, parser), relationships: path => parseRelationships(entries, path), bytes: path => entries[path]
    }, relationships, (frame, cell, code, message) => options.onDiagnostic?.({code, message, path: `slides.${slideIndex}.tables.${frame}${cell ? '.' + cell : ''}`}), dimensions, {rtlDeck: options.rtlDeck === true, deckLang: options.deckLang});
    return readTable(index, branch);
  };
  const tables = frames.map((frame, index) => tableAt(frame, index));
  // RR-54: chart and table data records (OPF_DATA_V1) restore against the stored datasets; their diagnostics name the frame.
  const dataContext = label => ({iconReferences: nativeContext.iconReferences, datasets: options.dataProvenance?.datasets, datasources: options.dataProvenance?.datasources, markedCharts: chartMarks.charts, referenceContext, referenceOverlays: referenceOverlays.byPart, report: (kind, diagnostic) => options.onDiagnostic?.({...diagnostic, path: `slides.${slideIndex}.${kind === 'table' ? 'tables' : 'charts'}.${label}`})});
  // SH-09: a Basic Pyramid or Basic Matrix SmartArt (OPF's or PowerPoint's) is its list again, on the pyramid or matrix layout (src/smart-art.js);
  // SH-08: any SmartArt is a list (an arrangement's layout, the list or the process layout), a Mermaid hierarchy, or its drawing as overlay shapes.
  const smartArt = importSmartArt({frames, relationships, entries, slideIndex, report: diagnostic => options.onDiagnostic?.(diagnostic)});
  const addSmartArt = (found, xfrm, source) => {
    if (found.type === 'list') {
      if (!nativeContext.layoutTag && nativeContext.smartArtLayout === undefined) nativeContext.smartArtLayout = found.layout;
      items.push({kind: 'list', bounds: shapeBounds(xfrm), payload: found.payload, sources: [source]});
    } else if (found.type === 'diagram') items.push({kind: 'diagram', bounds: shapeBounds(xfrm), payload: found.payload, sources: [source]});
    else if (found.type === 'shapes') {
      // The drawing takes the frame's place in the slide's z order.
      const at = drawnAll.find(entry => entry.tag === 'p:graphicFrame' && entry.frame && ['x', 'y', 'cx', 'cy'].every(key => entry.frame[key] === found.frame[key]));
      // A drawing part is untrusted input: one that cannot be read adds no shapes and never fails the import.
      const before = shapeContext.state.overlays.length;
      try { importSmartArtShapes(found, {context: shapeContext, z: at?.z ?? Math.max(0, ...drawnAll.map(entry => entry.z)) + 1}); } catch (error) {
        shapeContext.state.overlays.length = before;
        options.onDiagnostic?.({code: 'smartart-unreadable', path: `slides.${slideIndex}`, message: `The drawing of the SmartArt ${JSON.stringify(found.name)} could not be read (${error instanceof Error ? error.name : 'error'}); its shapes are not imported.`});
      }
    }
  };
  for (const [index, frame] of frames.entries()) {
    if (smartArt.has(index)) {
      roles.set(`frame:${index}`, 'smartart');
      addSmartArt(smartArt.get(index), frame['p:xfrm'], `frame:${index}`);
      continue;
    }
    const item = importGraphicFrame(entries, frame, slidePath, relationships, tables[index], chartReport(`charts.${index}`), dataContext(index));
    if (item) items.push({...item, sources: [`frame:${index}`]});
  }
  // A chartex chart is an mc:AlternateContent: the choice frame references the cx:chartSpace part; the fallback is a picture of OPF's
  // preview (this exporter, RR-105), a classic chart frame (this exporter without that picture, and earlier versions) or a text shape
  // (PowerPoint). The choice is read first and a fallback frame only when the choice names no OPF chart type; a fallback picture is never read.
  for (const [alternateIndex, alternate] of asArray(tree?.["mc:AlternateContent"]).entries()) {
    if (models.frames.has(alternateIndex)) {
      items.push({kind: 'model', bounds: shapeBounds(asArray(alternate['mc:Choice'])[0]['p:graphicFrame']['p:xfrm']), payload: models.frames.get(alternateIndex), sources: [`alt:${alternateIndex}`]});
      continue;
    }
    const choice = asArray(alternate?.["mc:Choice"]).map((node) => node?.["p:graphicFrame"]).find(Boolean);
    // SH-16: a SmartArt frame wrapped with its fallback picture is read from the mc:Choice, as an unwrapped frame (SH-09).
    const wrapped = choice ? importSmartArt({frames: [choice], relationships, entries, slideIndex, report: diagnostic => options.onDiagnostic?.(diagnostic)}).get(0) : undefined;
    if (wrapped) {
      roles.set(`alt:${alternateIndex}`, 'smartart');
      addSmartArt(wrapped, choice['p:xfrm'], `alt:${alternateIndex}`);
      continue;
    }
    const fallback = asArray(alternate?.["mc:Fallback"]).map((node) => node?.["p:graphicFrame"]).find(Boolean);
    if (!choice && !fallback) {
      // Only picture alternatives. Never import the preview of a chart or SmartArt as a second image.
      const pictures = [...asArray(alternate?.['mc:Choice']), ...asArray(alternate?.['mc:Fallback'])]
        .map(node => node?.['p:pic']).filter(Boolean);
      if (pictures.length) {
        const report = diagnostic => options.onDiagnostic?.({...diagnostic, path: `slides.${slideIndex}.pictures.alt${alternateIndex}`});
        const picture = importPicture(entries, pictures[0], slidePath, relationships, report, pictures.slice(1));
        if (picture.payload) items.push({...picture, sources: [`alt:${alternateIndex}`]});
      }
      continue;
    }
    // PowerPoint also wraps a whole table for an a14:m equation. Prefer the readable
    // Choice over a picture fill, using the same branch for bounds and cell data.
    const readFrame = (frame, branch) => importGraphicFrame(entries, frame, slidePath, relationships,
      tableAt(frame, alternateIndex, branch), chartReport(`charts.alt${alternateIndex}`), dataContext(`alt${alternateIndex}`));
    const chosen = choice ? readFrame(choice, 'mc:Choice') : null;
    const item = chosen?.payload?.type === 'chart' || chosen?.kind === 'table' || !fallback ? chosen : readFrame(fallback, 'mc:Fallback');
    if (item && item.kind !== "unknown") items.push({...item, sources: [`alt:${alternateIndex}`]});
  }

  // SH-16: a SmartArt's fallback picture without its frame (a file another app saved) is its list again, through its OPF_SMARTART_V1 record.
  const smartArtPictures = importSmartArtFallbacks({pictures: nativeContext.pictures, relationships, entries, slideIndex, report: diagnostic => options.onDiagnostic?.(diagnostic)});
  for (const [index, picture] of nativeContext.pictures.entries()) {
    if (smartArtPictures.has(index)) {
      const found = smartArtPictures.get(index);
      roles.set(`pic:${index}`, 'smartart');
      if (!nativeContext.layoutTag && nativeContext.smartArtLayout === undefined) nativeContext.smartArtLayout = found.layout;
      items.push({kind: 'list', bounds: shapeBounds(found.frame), payload: found.payload, sources: [`pic:${index}`]});
      continue;
    }
    const pictureRole = furniture.pictures.has(index) ? 'furniture' : nativeContext.imagePictures?.has(index) ? 'background' : nativeContext.watermarkPictures?.has(index) ? 'watermark' : nativeContext.logoPictures?.has(index) ? 'logo' : quotes.consumedPictures.has(picture) || named.consumedPictures.has(picture) ? 'quote' : iconShapes.consumed.has(picture) ? 'icon' : arrangementShapes.has(picture) ? 'arrangement' : undefined;
    if (pictureRole ?? (decorationName(picture['p:nvPicPr']?.['p:cNvPr']?.name) ? 'decoration' : undefined)) { roles.set(`pic:${index}`, pictureRole ?? 'decoration'); continue; }
    if (diagrams.pictures.has(index)) {
      items.push({kind: 'diagram', bounds: shapeBounds(picture['p:spPr']?.['a:xfrm']), visualBounds: visualBounds(picture['p:spPr']?.['a:xfrm']), payload: diagrams.pictures.get(index), sources: [`pic:${index}`]});
      continue;
    }
    if (models.pictures.has(index)) {
      items.push({kind: 'model', bounds: shapeBounds(picture['p:spPr']?.['a:xfrm']), visualBounds: visualBounds(picture['p:spPr']?.['a:xfrm']), payload: models.pictures.get(index), sources: [`pic:${index}`]});
      continue;
    }
    if (clips.pictures.has(index)) {
      items.push({kind: 'video', bounds: shapeBounds(picture['p:spPr']?.['a:xfrm']), visualBounds: visualBounds(picture['p:spPr']?.['a:xfrm']), payload: clips.pictures.get(index), sources: [`pic:${index}`]});
      continue;
    }
    if (embeds.pictures.has(index)) {
      items.push({kind: 'embed', bounds: shapeBounds(picture['p:spPr']?.['a:xfrm']), visualBounds: visualBounds(picture['p:spPr']?.['a:xfrm']), payload: embeds.pictures.get(index), sources: [`pic:${index}`]});
      continue;
    }
    // FR-24: a picture the export wrote for the overlay is on the overlay again, with what it stated when it is unchanged.
    const pictureName = scalarText(picture['p:nvPicPr']?.['p:cNvPr']?.name), drawnPicture = exportedShape(pictureName)?.kind === 'overlay' ? drawnPictures.get(Number(picture['p:nvPicPr']['p:cNvPr'].id)) : undefined;
    if (drawnPicture?.frame) {
      const treatment = nativeContext.overlayPictures?.get(index), read = importPicture(entries, picture, slidePath, relationships, diagnostic => { if (!(treatment && diagnostic.code === 'unsupported-image-crop')) options.onDiagnostic?.({...diagnostic, path: `slides.${slideIndex}.pictures.${index}`}); });
      if (read?.payload) {
        const shadow = pictureShadow(picture['p:spPr']?.['a:effectLst'], shapeContext);
        const {alt, ...image} = {...read.payload.image, ...(shadow !== undefined ? {shadow} : {})}, source = nativeContext.imageSources?.get(index);
        // An alt text on the entry names the native picture too; it is the entry's, not the image's.
        const overlay = importOverlayPicture({drawn: drawnPicture, name: pictureName, image: {...image, ...(alt && treatment?.alt !== alt ? {alt} : {}), ...(source !== undefined ? {src: source} : {})}, treatment, stretch: !treatment && read.nativeStretch}, shapeContext);
        settleLayers(drawnContent, {...shapeContext, state: {overlays: [overlay]}});
        roles.set(`pic:${index}`, 'overlay');
        continue;
      }
    }
    // A tagged, unchanged image block brings back its own fields (fit, focus, treatment, placement); its crop is theirs.
    const treatment = nativeContext.imageBlocks?.get(index);
    const report = diagnostic => { if (!(treatment && diagnostic.code === 'unsupported-image-crop')) options.onDiagnostic?.({...diagnostic, path: `slides.${slideIndex}.pictures.${index}`}); };
    const item = importPicture(entries, picture, slidePath, relationships, report), shadow = pictureShadow(picture['p:spPr']?.['a:effectLst'], shapeContext);
    if (item?.payload?.image && shadow !== undefined) item.payload.image.shadow = shadow;
    if (item?.payload && treatment) item.payload = {...item.payload, ...structuredClone(treatment), ...(nativeContext.imageSources?.has(index) ? {image: {...item.payload.image, src: nativeContext.imageSources.get(index)}} : {})};
    else if (item?.nativeStretch) { item.payload.fit='stretch'; item.inferredStretch=true; }
    else if (item?.nativeFitUnsupported) report({code:'unsupported-image-fit',message:'Native picture tiling or an offset stretch fill is not represented by the imported image block; review the reflowed image.'});
    if (item?.payload && nativeContext.imageCallouts?.has(index)) item.payload.image = {...item.payload.image, callouts: nativeContext.imageCallouts.get(index)};
    if (item) items.push({...item, sources: [`pic:${index}`]});
  }

  return items;
}

function importShape(shape, dimensions, paragraphs = readParagraphs(shape["p:txBody"]), allowEmptyText = false) {
  const text = paragraphs.map((paragraph) => paragraph.text).join("\n");
  const placeholder = shapePlaceholderType(shape);
  const bounds = shapeBounds(shape["p:spPr"]?.["a:xfrm"]);
  const name = scalarText(shape["p:nvSpPr"]?.["p:cNvPr"]?.name).trim();

  if (text || allowEmptyText) {
    return {
      kind: "text",
      text,
      paragraphs,
      bounds,
      placeholder,
      name,
      // OPF 0.38: a title placeholder's paragraph alignments (a:pPr algn), read from its own XML, for design.title.align on import.
      ...(placeholder === 'title' || placeholder === 'ctrTitle' ? {alignments: readParagraphs(shape["p:txBody"]).filter(paragraph => paragraph.text).map(({align, rtl}) => ({align, rtl}))} : {}),
      maxFontSize: Math.max(0, ...paragraphs.map((paragraph) => paragraph.maxFontSize))
    };
  }

  if (placeholder || !bounds || isFullSlide(bounds, dimensions)) return null;
  return {
    kind: "unknown",
    bounds,
    name,
    text: `PowerPoint shape: ${name || "unsupported shape"}`
  };
}

function importGraphicFrame(entries, frame, slidePath, relationships, importedTable, report, data = {}) {
  const bounds = shapeBounds(frame["p:xfrm"]);
  const name = scalarText(frame["p:nvGraphicFramePr"]?.["p:cNvPr"]?.name).trim();
  const graphicData = frame["a:graphic"]?.["a:graphicData"];
  const table = graphicData?.["a:tbl"];
  // RR-54: the frame's chart or table data record (src/data-provenance.js); an unreadable record is reported and ignored.
  const record = kind => {
    try {
      const value = readDataTag(entries, frame, relationships);
      return value?.kind === kind ? value : undefined;
    } catch (error) {
      data.report?.(kind, {code: 'invalid-data-provenance', message: `${errorMessage(error)} The ${kind} imports the values it shows.`});
      return undefined;
    }
  };
  // A record that passed its checks but cannot be restored (it fails validation in a way that throws) is reported too.
  const restore = (kind, imported, apply) => {
    try {
      return apply();
    } catch (error) {
      data.report?.(kind, {code: 'invalid-data-provenance', message: `${errorMessage(error)} The ${kind} imports the values it shows.`});
      return imported;
    }
  };
  if (table) {
    const stored = importedTable && record('table');
    const restoredTable = stored ? restore('table', importedTable, () => restoreTableData(importedTable, stored, {evidence: tableCellEvidence(table, relationships), olderEvidence: [tableCellEvidence(table, relationships, {form: 'shared'}), tableCellEvidence(table, relationships, {form: 'links'}), tableCellEvidence(table, relationships, {form: 'raw'}), tableCellEvidence(table, relationships, {form: 'saved'})], environment: tableEnvironments(entries, exportedThemeView(entries), parseRelationships), datasets: data.datasets, datasources: data.datasources, icons: data.iconReferences, report: diagnostic => data.report?.('table', diagnostic)})) : importedTable;
    // FA-27: the frame's descr (or PowerPoint's decorative marker) is the table's text alternative.
    // RR-105 (#1290): the description OPF generates when no alt was authored is not an alt (src/default-alt.js).
    const alt = restoredTable && typeof restoredTable === 'object' ? authoredTableAlt(readFrameAlt(frame["p:nvGraphicFramePr"]?.["p:cNvPr"]), tableAlt(restoredTable, {datasets: data.datasets})) : undefined;
    return {
      kind: "table",
      bounds,
      name,
      payload: {
        type: "table",
        // RR-59: an authored table restored from provenance takes its alt from the frame too, so an alt removed in PowerPoint stays removed.
        table: restoredTable && typeof restoredTable === 'object' ? (({alt: _recorded, ...rest}) => alt === undefined ? rest : {...rest, alt})(restoredTable) : restoredTable
      }
    };
  }

  const chartExRelId = graphicData?.uri === CHARTEX_GRAPHIC_DATA_URI ? graphicData?.["cx:chart"]?.["r:id"] : undefined;
  const chartRelId = graphicData?.["c:chart"]?.["r:id"] ?? chartExRelId;
  if (chartRelId) {
    const referenceState={};
    // opf#1847: what the reading adapted is reported once it is known whether the chart's stated colors return: a line series' own paint is
    // then no loss.
    const notes = [];
    const flushNotes = keep => notes.splice(0).filter(keep).forEach(note => report?.(note));
    // opf#1477, opf#1478: a chart part is untrusted input; one that cannot be read costs that chart (its placeholder and a diagnostic), never the deck.
    let imported;
    try {
      imported = chartExRelId
        ? chartexFromRelationship(entries, relationships, chartExRelId, report)
        : chartFromRelationship(entries, slidePath, relationships, chartRelId, note => notes.push(note), {marked: data.markedCharts?.has(name) === true, referenceContext:data.referenceContext, referenceState});
      imported = imported && validChart(imported, note => notes.push(note));
    } catch (error) {
      flushNotes(() => true);
      data.report?.('chart', {code: 'chart-unreadable', reason: error instanceof OPFPptxError ? error.code : 'error', ...(error instanceof OPFPptxError && error.path ? {location: error.path} : {}), detail: errorMessage(error), message: `The chart ${JSON.stringify(name || chartRelId)} could not be read (${errorMessage(error)}${error instanceof OPFPptxError && error.path ? ` at ${error.path}` : ''}); it imports as a text placeholder and the rest of the deck is unchanged.`});
      imported = null;
    }
    const stored = imported && record('chart');
    if (!stored?.options) flushNotes(() => true);
    const part = relationships.get(chartRelId)?.path;
    const restored = stored && !stored.lookOnly && part && entries[part]
      ? restore('chart', imported, () => restoreChartData(imported, stored, chartDataEvidence(decodeText(entries[part]), referenceState.xml, data.referenceContext, recordedSeriesCodes(stored, {type: imported.type, datasets: data.datasets})), {datasets: data.datasets, datasources: data.datasources, report: diagnostic => data.report?.('chart', diagnostic)}))
      : imported;
    // opf#1847: the stated colors, data labels and legend return while the part shows them as exported (src/chart-look.js).
    let keptLook = [];
    const looked = stored?.options && restored && part && entries[part] ? restore('chart', restored, () => {
      // On the data the part shows, without the mapping, which names the recorded columns.
      const {mapping, ...shown} = restored;
      const {chart: next, kept} = restoreChartLook({...shown, data: imported.data}, stored, decodeText(entries[part]), {report: diagnostic => data.report?.('chart', diagnostic), mapping: data.referenceContext?.colors?.mapping, authored: isDatasetRef(restored.data) ? undefined : restored.data});
      keptLook = kept;
      return {...next, data: restored.data, ...(mapping === undefined ? {} : {mapping}), ...(kept.includes('dataLabels') ? {[statedLabels]: true} : {})};
    }) : restored;
    flushNotes(({option}) => !keptLook.includes(/^series\.\d+\.line\.color$/.test(String(option)) ? 'colors' : String(option).split('.')[0]));
    let chart = looked?.type === 'combo' ? elideComboDefault(looked, data.datasets) : looked;
    const references=[...(referenceState.references??[]),...(data.referenceOverlays?.get(part)??[])].sort((a,b)=>a.index-b.index).map(({index:_index,...ref})=>ref);
    if(chart&&references.length)chart={...chart,referenceLines:references};
    // OPF 0.40: the quadrants and comparisons its group shows, over the data the part shows (src/chart-overlays.js).
    if(chart&&part&&entries[part])chart={...chart,...readChartOverlays(entries[CHART_OVERLAYS]?.get(`${slidePath} ${name}`),decodeText(entries[part]),{...chart,data:imported.data,mapping:undefined},stored?.options)};
    // FA-09: the frame's descr (or PowerPoint's decorative marker) is the chart's text alternative.
    // RR-105 (#1290): the description OPF generates when no alt was authored is not an alt (src/default-alt.js).
    const alt = chart ? authoredChartAlt(readFrameAlt(frame["p:nvGraphicFramePr"]?.["p:cNvPr"]), [...generatedChartAlts(chart, {datasets: data.datasets}), ...(stored?.data ? generatedChartAlts({...chart, data: stored.data}, {datasets: data.datasets}) : [])]) : undefined;
    return {
      kind: "chart",
      bounds,
      name,
      payload: chart
        ? { type: "chart", chart: alt === undefined ? chart : { ...chart, alt } }
        : { type: "text", text: `PowerPoint chart: ${name || chartRelId}` }
    };
  }

  return {
    kind: "unknown",
    bounds,
    name,
    text: `PowerPoint object: ${name || "unsupported object"}`
  };
}

// The box a quarter-turned picture occupies on the slide: `a:xfrm` describes the
// frame before rotation, so a 90 or 270 degree turn swaps its width and height
// around the same center. Content topology matching compares this visual box.
function visualBounds(xfrm) {
  const bounds = shapeBounds(xfrm);
  const rotation = Number(xfrm?.rot ?? 0);
  if (!bounds || !Number.isFinite(rotation) || ((rotation % 10800000) + 10800000) % 10800000 !== 5400000) return bounds;
  return { x: bounds.x + bounds.w / 2 - bounds.h / 2, y: bounds.y + bounds.h / 2 - bounds.w / 2, w: bounds.h, h: bounds.w };
}

// The key of a picture's bytes: its raster's, or its SVG's when that is all the file has (PowerPoint drops the raster beside an SVG).
function pictureKey(entries, relationships, picture) {
  const blip = picture?.["p:blipFill"]?.["a:blip"], bytes = entries[relationships.get(blip?.["r:embed"] ?? svgBlipRelationship(blip))?.path];
  return bytes ? mediaKey(bytes) : undefined;
}

function importPicture(entries, picture, slidePath, relationships, report, alternatives = []) {
  const bounds = shapeBounds(picture["p:spPr"]?.["a:xfrm"]);
  const name = scalarText(picture["p:nvPicPr"]?.["p:cNvPr"]?.name).trim();
  // PptxGenJS (and so exports before this fix) wrote `preencoded.<ext>` for a picture with no alt text; that is no authored description.
  const authoredAlt = scalarText(picture["p:nvPicPr"]?.["p:cNvPr"]?.descr);
  // opf#1479: Keynote writes the object's name as its description too, with the title (if any) in front: the name OPF gave the picture is no
  // authored description either.
  const nameAsAlt = authoredAlt.trim() !== '' && authoredAlt.trim() === name && /OPF (?:image \d+|smartart (?:fallback )?slides\.\d+\.\S+)$/.test(name);
  if (nameAsAlt) report({code: 'generated-alt-dropped', message: `The description of the picture ${JSON.stringify(name)} is only the object name OPF gave it, which another app copied there (Keynote does); it is not imported as alt text. Write the picture's alt text again.`});
  const alt = nameAsAlt || /^preencoded\.[a-z0-9]+$/i.test(authoredAlt.trim()) ? "" : authoredAlt;
  const title = scalarText(picture["p:nvPicPr"]?.["p:cNvPr"]?.title);
  const source = pictureSource(entries, relationships, [picture, ...alternatives], bounds, report);
  if (!source) {
    return {
      kind: "unknown",
      bounds,
      name,
      text: `PowerPoint image: ${alt || name || "unresolved image"}`
    };
  }

  const crop = picture["p:blipFill"]?.["a:srcRect"];
  if (!source.placeholder && crop && ['l','r','t','b'].some(key => Number(crop[key] ?? 0) !== 0)) {
    report({code: 'unsupported-image-crop', message: 'Native picture crop is not represented by the imported OPF asset; the full image was retained.'});
  }
  const bytes = source.placeholder ? source.bytes : importImageOrientation(source.bytes, picture["p:spPr"]?.["a:xfrm"], report);

  return {
    kind: "image",
    ...(source.placeholder ? {placeholder: true} : {}),
    nativeStretch: nativePictureStretch(picture, bytes, bounds, source.mediaType === 'image/svg+xml'),
    nativeFitUnsupported: picture['p:blipFill']?.['a:tile']!==undefined || ['l','r','t','b'].some(key=>Number(picture['p:blipFill']?.['a:stretch']?.['a:fillRect']?.[key]??0)!==0),
    bounds,
    visualBounds: visualBounds(picture["p:spPr"]?.["a:xfrm"]),
    name,
    payload: {
      type: "image",
      image: {
        src: `data:${source.mediaType};base64,${bytesToBase64(bytes)}`,
        ...(alt ? { alt } : {}),
        ...(title && alt ? { title } : {})
      }
    }
  };
}

// A full-source native stretch is distinguishable from cover only when the
// intrinsic aspect differs from its frame. No crop, tile, offset fill or turn is
// inferred; those require their existing diagnostics/separate fidelity review.
function nativePictureStretch(picture,bytes,bounds,svg) {
  const fill=picture['p:blipFill'],crop=fill?.['a:srcRect'],stretch=fill?.['a:stretch'];
  const rect=stretch?.['a:fillRect'],transform=picture['p:spPr']?.['a:xfrm'];
  const metadata=svg?null:rasterMetadata(bytes);
  if(!bounds||!(bounds.w>0&&bounds.h>0)||!metadata||!(metadata.width>0&&metadata.height>0)||metadata.orientation>1) return false;
  if(stretch===undefined||fill?.['a:tile']!==undefined||Number(transform?.rot??0)!==0) return false;
  if([crop,rect].some(value=>value&&['l','r','t','b'].some(key=>Number(value[key]??0)!==0)))return false;
  // Compare the current raster and current native frame, including only the
  // exporter's representable rounding cells (not a visual geometry tolerance).
  const ext=transform?.['a:ext'];
  const cx=Number(ext?.cx),cy=Number(ext?.cy);
  if(!Number.isFinite(cx)||!Number.isFinite(cy))return false;
  return !samePictureAspect(cx,cy,metadata.width,metadata.height);
}

// Provenance may rebuild flat blocks into groups or scalar fields. Remove only
// our inferred fit when restored design already supplies stretch, preserving an
// unchanged authored default rather than adding an unsolicited block override.
function applyNativeImageFits(imported,contexts,groups,options) {
  for(const [slideIndex,context] of contexts.entries()) {
    if(!context.inferredImageFits?.length)continue;
    const slide=imported.slides[slideIndex];
    const resolved=resolveCoreSlideContext(imported,slideIndex,options.catalogs!==undefined?{catalogs:options.catalogs}:{}).resolved;
    // OPF 0.38: one cascade for every design key: the slide, the layout record, the deck, the theme.
    const fit=slide.design?.image?.fit??resolved.layout?.design?.image?.fit??imported.design?.image?.fit??resolved.theme?.design?.image?.fit??'cover';
    const restored=groups.find(group=>group.applied&&group.contentPaths?.slide===slideIndex)?.contentPaths?.paths;
    for(const index of context.inferredImageFits) {
      const path=restored?.get(index)??`blocks.${index}`;
      const value=path.split('.').reduce((item,key)=>item?.[key],slide);
      if(value&&typeof value==='object'&&value.image!==undefined) {
        if(fit==='stretch')delete value.fit;
        else value.fit='stretch';
      }
    }
  }
}

// OPF 0.38: a paragraph's own alignment (a:pPr algn), read for the title placeholder of a file OPF did not write (titleStyleOf).
const PARAGRAPH_ALIGNMENTS = {l: 'start', ctr: 'center', r: 'end'};
/**
 * OPF 0.38: the heading style a PowerPoint title placeholder of a file OPF did not write maps back to: its alignment, when every
 * paragraph sets the same one (its size stays on the runs), as design.title, for a title and a centered title (ctrTitle) alike. A file OPF
 * wrote restores its design from its provenance instead. A title that stands off the slide is also `hidden`.
 */
function titleStyleOf(item, rtl, dimensions) {
  if (!item || !['title', 'ctrTitle'].includes(item.placeholder)) return undefined;
  // `l` is the start of a left-to-right paragraph and the end of a right-to-left one: its own direction, else the deck's.
  const logical = paragraph => (paragraph.rtl ?? rtl) ? {start: 'end', end: 'start'}[paragraph.align] ?? paragraph.align : paragraph.align;
  const aligns = new Set((item.alignments ?? item.paragraphs).map(logical));
  const align = aligns.size === 1 ? [...aligns][0] : undefined;
  const style = align && align !== 'start' ? {align} : {};
  // OPF 0.40: a title moved off the slide, the usual way to keep a slide's title without showing it, is a hidden title.
  const box = item.bounds;
  if (box && (box.y + box.h <= 0 || box.x + box.w <= 0 || box.y >= dimensions.heightInches || box.x >= dimensions.widthInches)) style.hidden = true;
  return Object.keys(style).length ? style : undefined;
}
function readParagraphs(txBody) {
  return withDisplayedNumbers(asArray(txBody?.["a:p"])
    .map((paragraph) => {
      // FF-45: an a14:m math zone (OMML equation) that readMath left inside mc:AlternateContent: its mc:Fallback runs are read as
      // text (or, without them, the equation's m:t text), and `math` records the zones so the importer can diagnose the loss.
      const alternates = asArray(paragraph?.["mc:AlternateContent"]);
      const zones = alternates.flatMap(alternate => asArray(alternate?.["mc:Choice"])).filter(choice => choice?.["a14:m"] !== undefined);
      const fallbackRuns = alternates.flatMap(alternate => asArray(alternate?.["mc:Fallback"])).flatMap(fallback => [...asArray(fallback?.["a:r"]), ...asArray(fallback?.["a:fld"])]);
      const runs = [
        ...asArray(paragraph?.["a:r"]),
        ...asArray(paragraph?.["a:fld"]),
        ...fallbackRuns
      ];
      const texts = [];
      const sizes = [];
      for (const run of runs) {
        const text = scalarText(run?.["a:t"]);
        if (text) texts.push(text);
        const size = Number(run?.["a:rPr"]?.sz);
        if (Number.isFinite(size)) sizes.push(size / 100);
      }
      const linear = zones.map(choice => keyedMathText(choice["a14:m"])).join("");
      if (zones.length && !fallbackRuns.some(run => scalarText(run?.["a:t"]))) texts.push(linear);
      return {
        // LH-11: a no-break space the exporter wrote where core's line breaker never breaks is the space again.
        text: unbindNoBreak(texts.join("")),
        bullet: asArray(paragraph?.["a:pPr"]).some(props => props?.["a:buChar"] !== undefined || props?.["a:buBlip"] !== undefined || props?.["a:buAutoNum"] !== undefined),
        level: paragraphLevel(asArray(paragraph?.["a:pPr"])[0]?.lvl),
        ...(asArray(paragraph?.["a:pPr"])[0]?.rtl !== undefined ? {rtl: ["1", "true"].includes(String(asArray(paragraph["a:pPr"])[0].rtl))} : {}),
        ...(PARAGRAPH_ALIGNMENTS[asArray(paragraph?.["a:pPr"])[0]?.algn] ? {align: PARAGRAPH_ALIGNMENTS[asArray(paragraph?.["a:pPr"])[0].algn]} : {}),
        maxFontSize: sizes.length > 0 ? Math.max(...sizes) : 0,
        ...(zones.length ? {math: {zones: zones.length, text: linear}} : {}),
        ...autoNumberOf(asArray(paragraph?.["a:pPr"])[0])
      };
    }));
}
// RR-33: the native auto-number of a paragraph's properties, when its last bullet element is one.
function autoNumberOf(properties) {
  if (properties?.["a:buAutoNum"] === undefined) return {};
  const attributes = asArray(properties["a:buAutoNum"])[0] ?? {};
  return {autoNum: {type: attributes.type, startAt: attributes.startAt}};
}
/** The m:t text of a keyed OMML tree (an a14:m zone) in document order: the equation's linear reading without its layout. */
function keyedMathText(node) {
  if (Array.isArray(node)) return node.map(keyedMathText).join("");
  if (!node || typeof node !== "object") return "";
  return Object.entries(node).map(([key, value]) => key === "m:t" ? asArray(value).map(scalarText).join("") : keyedMathText(value)).join("");
}

function shapePlaceholderType(shape) {
  return shape["p:nvSpPr"]?.["p:nvPr"]?.["p:ph"]?.type ?? null;
}

function shapeBounds(xfrm) {
  if (!xfrm) return null;
  const x = emuToInches(xfrm["a:off"]?.x);
  const y = emuToInches(xfrm["a:off"]?.y);
  const w = emuToInches(xfrm["a:ext"]?.cx);
  const h = emuToInches(xfrm["a:ext"]?.cy);
  if ([x, y, w, h].some((value) => value === null)) return null;
  return { x, y, w, h };
}

function takeTitleItem(items, dimensions, inferHeadings) {
  const explicitIndex = items.findIndex((item) => ["title", "ctrTitle"].includes(item.placeholder));
  if (explicitIndex >= 0) return items.splice(explicitIndex, 1)[0];
  if (!inferHeadings) return null;

  const titleLimit = dimensions.heightInches * 0.28;
  const candidateIndex = items.findIndex((item) => {
    if (item.heading || item.placeholder === 'body' || item.kind !== "text" || !item.text || item.paragraphs.some(p=>p.bullet)) return false;
    const y = item.bounds?.y ?? 0;
    return y <= titleLimit && (item.maxFontSize >= 20 || /^title\b/i.test(item.name ?? ""));
  });
  if (candidateIndex >= 0) return items.splice(candidateIndex, 1)[0];
  return null;
}

function takeSubtitleItem(items, titleItem, dimensions, inferHeadings) {
  const explicitIndex = items.findIndex((item) => item.placeholder === "subTitle");
  if (explicitIndex >= 0) return items.splice(explicitIndex, 1)[0];
  if (!inferHeadings || !titleItem) return null;

  const titleBottom = (titleItem.bounds?.y ?? 0) + (titleItem.bounds?.h ?? 0);
  const subtitleLimit = Math.min(dimensions.heightInches * 0.34, 1.45);
  const candidateIndex = items.findIndex((item) => {
    if (item.heading || item.placeholder === 'body' || item.kind !== "text" || !item.text || item.paragraphs.some(p=>p.bullet)) return false;
    const y = item.bounds?.y ?? 0;
    const h = item.bounds?.h ?? 0;
    return y >= titleBottom - 0.05
      && y <= subtitleLimit
      && h <= 0.75
      && item.paragraphs.length === 1
      && item.maxFontSize <= Math.max(22, titleItem.maxFontSize);
  });
  if (candidateIndex >= 0) return items.splice(candidateIndex, 1)[0];
  return null;
}

// The export writes every native line of a list as its own shape named "OPF list <path> line N". The lines of one list
// import as one list: a bulleted line starts an entry, an unbulleted line of the entry's own size continues it (a wrapped
// entry) and a smaller one is its description. Without a bulleted first line the shapes stay as they are.
const richRuns = value => typeof value === 'string' ? [{text: value}] : value;
function joinRich(a, b) {
  if (typeof a === 'string' && typeof b === 'string') return a + b;
  const copy = value => richRuns(value).map(run => typeof run === 'string' ? {text: run} : {...run});
  const left = copy(a), right = copy(b);
  // RR-105: a decorated run's space that ended the earlier line joins the run again (rejoinDetachedSpace).
  rejoinDetachedSpace(left, right[0]);
  const last = left.at(-1), first = right[0];
  // Only the line seam can be an artificial wrap boundary. Interior current
  // run boundaries in either input must survive an unrelated continuation.
  if (last && first && JSON.stringify({...last, text: ''}) === JSON.stringify({...first, text: ''})) {
    last.text += first.text;
    right.shift();
  }
  return [...left, ...right];
}
// `breaks` (slideListRecord) holds the whitespace of the hard breaks the export recorded, by list path and line number: the
// continuation line after a break joins with it, so a newline inside an item (or a description) returns. A blank line is a
// native shape with no text: it is never a description. Without a record the lines join without a separator, as before.
// `runs` (opf-pptx#212) holds the look export wrote on every run of a list ({text, description?}): a run value still equal to
// it is inherited formatting, not authored run style, and is removed (as for a tagged heading), so an untouched round trip
// adds no explicit sizes, families or colors; a value edited in PowerPoint differs and is kept. Without it runs are as read.
function mergeOpfListShapes(items, breaks = null, report = () => {}, runs = null, roles = null, theme = undefined) {
  const lists = new Map();
  for (const item of items) {
    const match = /^OPF list (.+) line (\d+)$/.exec(item.name ?? '');
    if (match && item.kind === 'text' && (item.paragraphs?.length === 1 || item.paragraphs?.length > 1 && !item.v2Scalar && !item.paragraphs.some(paragraph => paragraph[V2_CURRENT_RICH]))) {
      if (!lists.has(match[1])) lists.set(match[1], []);
      lists.get(match[1]).push({item, line: Number(match[2])});
    }
  }
  const merged = new Map(), consumed = new Set();
  for (const [path, entries] of lists) {
    entries.sort((a, b) => a.line - b.line);
    const hasV2=entries.some(({item})=>item.v2Scalar),protectedParagraphs=new Set(),coveredLines=new Set(entries.filter(({item})=>item.v2Scalar).flatMap(({item})=>item.v2Scalar.lines??[]));
    const expectedRoles = roles?.get(path);
    // design.list.bullet: none writes no bullet at all (a:buNone): the list is unambiguous only through its recorded roles, whose
    // first lines start the entries. Without that record the shapes stay as they are.
    const unbulleted = entries.every(({item}) => !item.paragraphs[0].bullet);
    // RR-105: so does an entry drawn beside an icon chip in a list whose other entries keep their bullets (LH-174, a nested icon list):
    // the record names those markerless entries, whose first lines are the only ones without a bullet.
    const markerless = line => expectedRoles?.[line]?.[2] === true && expectedRoles.markerless?.has(expectedRoles[line][0]) === true;
    const bulleted = line => expectedRoles?.[line]?.[2] === true && !markerless(line);
    if (!hasV2&&!entries[0].item.paragraphs[0].bullet && !((unbulleted || markerless(0)) && expectedRoles?.[0]?.[2])) continue;
    // An entry's own `bullet: "none"`.
    const unmarked = line => expectedRoles?.plain?.has(expectedRoles[line]?.[0]) ? {plain: true} : {};
    const projected=new Set();
    const validRoles = expectedRoles && (hasV2?entries.every(({item,line})=>{
      const lines=item.v2Scalar?.lines??[line],first=expectedRoles[line];if(!first||lines[0]!==line)return false;
      if(!unbulleted&&Boolean(item.paragraphs[0].bullet)!==bulleted(line))return false;
      for(const [index,original]of lines.entries()){const role=expectedRoles[original];if(projected.has(original)||original!==line+index||!role||item.v2Scalar&&(role[0]!==first[0]||role[1]!=='text'||role[2]!==!index))return false;projected.add(original);}
      return true;
    })&&projected.size===expectedRoles.length:expectedRoles.length === entries.length && entries.every(({item, line}, index) => line === index && (unbulleted || Boolean(item.paragraphs[0].bullet) === bulleted(index))));
    const lineRoles = validRoles ? expectedRoles : null;
    if (expectedRoles && !validRoles) report({code: 'list-line-role-changed', message: `The line topology of ${path} changed; list roles were not restored.`});
    if(hasV2&&!entries[0].item.paragraphs[0].bullet&&!((unbulleted||markerless(entries[0].line))&&lineRoles?.[entries[0].line]?.[2]))continue;
    if ((unbulleted || !entries[0].item.paragraphs[0].bullet) && !validRoles) continue;
    const look = runs?.get(path), textLook = mappedLook(cleanBase(look?.text), theme), descriptionLook = mappedLook(cleanBase(look?.description), theme);
    // The line's runs without the inherited look, or the paragraph's own richText when there is no record for this kind of line.
    // Each run is cleaned on its own and none merge, so the runs stay the slots the run color record counts (src/run-colors.js);
    // they stay run objects until the lines are joined (as before), then `plain` gives the authored form back.
    const own = (paragraph, base) => {
      if(paragraph[V2_CURRENT_RICH])return paragraph.richText;
      if (!base) return paragraph.richText;
      return richRuns(paragraph.richText ?? paragraph.text).flatMap(run => {
        const value = headingValue([run], base);
        const parts = value === '' ? [] : typeof value === 'string' ? [{text: value}] : value.map(part => typeof part === 'string' ? {text: part} : part);
        // A removed color stays known until the run color references are restored (restoreRunColors): an authored `text`
        // role equals the inherited color natively.
        if (typeof run === 'object' && typeof run.color === 'string' && parts.length === 1 && parts[0].color === undefined) parts[0]._opfInherited = run.color;
        return parts;
      });
    };
    const plain = value => {
      if (!Array.isArray(value)) return value;
      const runs = value.map(run => typeof run === 'object' && Object.keys(run).length === 1 ? run.text : run);
      return runs.length === 0 ? '' : runs.length === 1 && typeof runs[0] === 'string' ? runs[0] : runs;
    };
    const paragraphs = [];
    const recorded = breaks?.get(path), applied = new Set();
    let bounds, size = 0, added = [];
    // Paragraphs typed into the box of one line are entries of their own. They follow the whole entry that line belongs to; where the line
    // was cut short, the rest of its text moved into them, so the entry's next line continues the last of them.
    const longest = Math.max(...entries.map(({item}) => item.paragraphs[0].text.length));
    const flush = () => { paragraphs.push(...added); added = []; };
    const typed = ({item}, position) => {
      const lines = item.paragraphs.slice(1).filter(paragraph => paragraph.text.trim() !== '');
      if (!lines.length) return;
      added.push(...lines.map(paragraph => ({...paragraph, bullet: true, richText: own(paragraph, textLook)})));
      const next = entries[position + 1]?.item.paragraphs[0];
      if (next && !next.bullet && item.paragraphs[0].text.trimEnd().length + 1 + next.text.trimStart().split(/\s/)[0].length <= longest * 0.8) flush();
    };
    for (const [position, entry] of entries.entries()) {
      const {item, line} = entry;
      const [paragraph] = item.paragraphs;
      const starts = item.v2Scalar || (unbulleted || (lineRoles && !paragraph.bullet) ? lineRoles?.[line][2] : paragraph.bullet);
      if (starts) flush();
      const current = paragraphs.at(-1);
      if(item.v2Scalar){const copy={...paragraph,...unmarked(line)};paragraphs.push(copy);protectedParagraphs.add(copy);size=paragraph.maxFontSize;consumed.add(item);const b=item.visualBounds??item.bounds;if(b){const x=Math.min(bounds?.x??b.x,b.x),y=Math.min(bounds?.y??b.y,b.y);bounds={x,y,w:Math.max((bounds?bounds.x+bounds.w:-Infinity),b.x+b.w)-x,h:Math.max((bounds?bounds.y+bounds.h:-Infinity),b.y+b.h)-y};}continue;}
      if(paragraph[V2_CURRENT_RICH]&&current&&!paragraph.bullet)current[V2_CURRENT_RICH]=true;
      const gap = recorded?.get(line);
      const join = (a, b) => gap === undefined ? joinRich(a, b) : joinWrappedText([a, b], [gap]);
      if (starts) { paragraphs.push({...paragraph, bullet: true, ...unmarked(line), richText: own(paragraph, textLook)}); size = paragraph.maxFontSize; }
      else if (paragraph.text === '') { /* a blank line of the entry: no text, no description */ }
      else if (lineRoles ? lineRoles[line][1] === 'description' : paragraph.maxFontSize < size - 0.01) {
        const text = own(paragraph, descriptionLook) ?? paragraph.text;
        if (current.description === undefined) current.description = text;
        else { current.description = join(current.description, text); applied.add(line); }
      } else {
        const before = current.text, rich = own(paragraph, textLook);
        current.text += (gap === undefined ? '' : Array.isArray(gap) ? gap[0] : gap) + paragraph.text;
        if (current.richText !== undefined || rich !== undefined) current.richText = join(current.richText ?? before, rich ?? paragraph.text);
        applied.add(line);
      }
      const b = item.visualBounds ?? item.bounds;
      if (b) {
        const x = Math.min(bounds?.x ?? b.x, b.x), y = Math.min(bounds?.y ?? b.y, b.y);
        bounds = {x, y, w: Math.max((bounds ? bounds.x + bounds.w : -Infinity), b.x + b.w) - x, h: Math.max((bounds ? bounds.y + bounds.h : -Infinity), b.y + b.h) - y};
      }
      consumed.add(item);
      typed(entry, position);
    }
    flush();
    if (recorded && [...recorded.keys()].some(line => !applied.has(line)&&!coveredLines.has(line))) report({code: 'list-line-break-changed', message: `A hard line break recorded at export inside the list ${path} no longer has the continuation line it belonged to (a line was edited away, or became an entry), so that break was not restored; the list keeps the lines it has.`});
    if (textLook) for (const paragraph of paragraphs) if(!protectedParagraphs.has(paragraph)&&!paragraph[V2_CURRENT_RICH])paragraph.richText = plain(paragraph.richText);
    if (descriptionLook) for (const paragraph of paragraphs) if (paragraph.description !== undefined&&!paragraph[V2_CURRENT_RICH]) paragraph.description = plain(paragraph.description);
    const first = entries[0].item;
    merged.set(first, {...first, paragraphs, text: paragraphs.map(paragraph => paragraph.text).join('\n'), bounds, visualBounds: undefined, sources: entries.flatMap(({item}) => item.sources ?? [])});
    // LH-08: the hairlines the export drew between the rows of this list (`OPF list rule <path> N`, no text) are part of its drawing,
    // not content: the export draws them again from the list.
    const rulePrefix = `OPF list rule ${path} `;
    for (const other of items) if (other.kind === 'unknown' && other.name?.startsWith(rulePrefix) && /^\d+$/.test(other.name.slice(rulePrefix.length))) consumed.add(other);
  }
  return items.flatMap(item => merged.has(item) ? [merged.get(item)] : consumed.has(item) ? [] : [item]);
}

// Adjacent native bullet boxes on the same text column form one imported list.
// This is a geometry heuristic, not a lossless reconstruction of arbitrary PPTX.
// LH-133: two lists the export named (`OPF list <path> line N`, merged by mergeOpfListShapes) are the lists their names say, so they
// stay apart however close they sit (one-question blocks of a FAQ stacked as ruled rows).
function mergeAdjacentBulletShapes(items) {
  const result=[];
  const named=value=>/^OPF list (.+) line \d+$/.test(value?.name??'');
  for(const item of items){
    const previous=result.at(-1);
    const bullets=value=>value?.kind==='text'&&value.paragraphs.length&&value.paragraphs.every(p=>p.bullet);
    if(bullets(previous)&&bullets(item)&&!(named(previous)&&named(item))&&previous.bounds&&item.bounds
      &&Math.abs(previous.bounds.x-item.bounds.x)<.05
      &&item.bounds.y>=previous.bounds.y+previous.bounds.h-.02
      &&item.bounds.y-(previous.bounds.y+previous.bounds.h)<.3){
      previous.paragraphs.push(...item.paragraphs);
      previous.text+='\n'+item.text;
      previous.sources=[...(previous.sources??[]),...(item.sources??[])];
      previous.bounds.h=item.bounds.y+item.bounds.h-previous.bounds.y;
    }else result.push({...item,paragraphs:item.paragraphs?[...item.paragraphs]:undefined,bounds:item.bounds?{...item.bounds}:undefined});
  }
  return result;
}

function payloadFromSlideItem(item, report) {
  if (item.payload) return item.payload;
  if (item.kind === "text") {
    if (item.paragraphs.some(p=>p.bullet)) {
      // RR-33: native auto-numbers come back as `numbering` and the entry `start` values that restore their numbers.
      // A line without a bullet among bulleted ones is an entry without one. Empty lines between them keep their room; those at the ends go.
      const written = item.paragraphs.map(paragraph => Boolean(paragraph.text?.trim()));
      const entries = !item.plainLines ? item.paragraphs : item.paragraphs.slice(written.indexOf(true), written.lastIndexOf(true) + 1)
        .map(paragraph => (paragraph.bullet && paragraph.text.trim() ? paragraph : {...paragraph, plain: true}));
      const {numbering, starts, diagnostics} = deriveListNumbering(entries);
      for (const diagnostic of diagnostics) report?.(diagnostic);
      const payload = {
        type: "list",
        list: entries.map((paragraph, index) => {
          const text = paragraph.richText ?? paragraph.text, start = starts.get(index);
          const fields = {
            ...(paragraph.level > 0 ? {level: paragraph.level} : {}),
            ...(paragraph.description !== undefined ? {description: paragraph.description} : {}),
            ...(paragraph.plain ? {bullet: 'none'} : {}),
            ...(start !== undefined ? {start} : {})
          };
          return Object.keys(fields).length ? {text, ...fields} : text;
        }),
        ...(numbering !== undefined ? {numbering} : {})
      };
      // The circles a layout drew its numbers in, read from a file without tags (names-import.js).
      return entries[0]?.numberChip ? restoreNumberChips(payload, [{path: 'list.0', level: 0, chip: entries[0].numberChip}]) : payload;
    }
    return { type: "text", text: joinNativeParagraphs(item.paragraphs) };
  }
  if (item.kind === "unknown" && item.text) return { type: "text", text: item.text };
  return null;
}

// opf#1431: the evidence a chart's data record is compared with. The import reads reference helpers with the slide theme's colors, so a
// helper drawn in a theme color (accent2) is a reference and leaves the hashed part. The export hashes the part as attachDataProvenance's
// `chartXml` reads it, with the deck's scale and no colors, where such a helper's paint is unreadable and it stays an ordinary series.
// Both forms are deterministic functions of the current part, so a change to any plotted value or format still changes both.
// I6: each form is also hashed with the `General` cache codes a PowerPoint save writes on series without value labels read back as the
// record's own codes (`codes`, src/data-provenance.js seriesCodesFromRecord); any other code change still changes every form.
function chartDataEvidence(xml, referenceXml, referenceContext, codes) {
  const exported = !xml.includes(REFERENCE_URI) ? xml : readNativeReferences(xml, {scale: referenceContext?.scale ?? 1}).xml;
  const forms = [referenceXml ?? xml, exported];
  return [...new Set([...forms, ...forms.map(form => seriesCodesFromRecord(form, codes))].flatMap(form => [form, seriesInOrder(form)]).map(chartEvidence))];
}

// opf#1431: the classic chart types (chart-types.js chartTypeFromNative, and combo). Their export can label the marks by default (core's
// small chart, LH-03; a stacked chart's segment values, LH-109; a pie's or doughnut's value list, LH-108), so a file without labels may
// hold an authored `dataLabels: "none"`. The chartex types read their own `"none"` (chart-options.js chartOptionsFromChartex).
const DEFAULT_LABEL_TYPES = new Set(['column', 'bar', 'line', 'line-with-markers', 'area', 'stacked-column', 'stacked-bar', 'stacked-area', '100pct-stacked-column', '100pct-stacked-bar', '100pct-stacked-area', 'stacked-line', 'stacked-line-with-markers', '100pct-stacked-line', '100pct-stacked-line-with-markers', 'pie', 'doughnut', 'scatter', 'radar', 'radar-with-markers', 'filled-radar', 'combo', 'bullet']);
// Whether any series or chart group of the plot area shows a data label (a value, category, percent or series name) that is not deleted.
function showsNativeLabels(plotArea) {
  const shown = node => node !== undefined && node?.val !== '0' && node?.val !== 'false' && node?.val !== 0;
  const showing = label => !shown(label?.['c:delete']) && ['c:showVal', 'c:showCatName', 'c:showPercent', 'c:showSerName'].some(name => shown(label?.[name]));
  const block = labels => labels !== undefined && !shown(labels?.['c:delete']) && (showing(labels) || asArray(labels?.['c:dLbl']).some(showing));
  return Object.entries(plotArea ?? {}).some(([name, groups]) => /^c:\w+Chart$/.test(name) && asArray(groups).some(group => block(group?.['c:dLbls']) || asArray(group?.['c:ser']).some(ser => block(ser?.['c:dLbls']))));
}

// opf#1431: keep "none" when leaving it out would change the chart. Start with the default.
// A small chart's labels, a stack, slice labels or a value list cannot be composed with "none"
// (core's smallChart, stackCandidate, chartSliceLabels and chartValueList). These layers prove a
// difference without a second slide layout. Otherwise compare both full compositions as before:
// e.g. bar labels can affect row alignment with a neighboring table.
// opf#1847: a chart whose stated data labels returned keeps them as written. It is marked where it is read; the document records copy the
// slides, so the marks are taken off first and kept as keys, per slide, of the chart's type and data.
const statedLabels = Symbol('statedLabels');
const statedLabelKey = chart => JSON.stringify([chart.type, chart.data]);
function takeStatedLabels(imported) {
  const take = (value, keys) => {
    if (Array.isArray(value)) value.forEach(item => take(item, keys));
    else if (isPlainObject(value)) {
      if (value[statedLabels]) { delete value[statedLabels]; keys.add(statedLabelKey(value)); }
      Object.values(value).forEach(item => take(item, keys));
    }
    return keys;
  };
  return imported.slides.map(slide => take(slide, new Set()));
}
function settleDefaultLabels(imported, options, stated = []) {
  const at = path => String(path).split('.').reduce((value, key) => value?.[key], imported);
  const chartsIn = (value, kept) => {
    if (Array.isArray(value)) return value.flatMap(item => chartsIn(item, kept));
    if (!isPlainObject(value)) return [];
    if (value.dataLabels === 'none' && DEFAULT_LABEL_TYPES.has(value.type) && value.data !== undefined) return kept?.has(statedLabelKey(value)) ? [] : [value];
    return Object.values(value).flatMap(item => chartsIn(item, kept));
  };
  for (const [index, slide] of imported.slides.entries()) {
    const charts = chartsIn(slide, stated[index]);
    if (!charts.length) continue;
    const layers = () => {
      const core = resolveCoreSlideContext(imported, index, options.catalogs !== undefined ? {catalogs: options.catalogs} : {});
      return new Map(composeSlide(core.slide, core.options).items.filter(item => item.field === 'chart' || item.chart).map(item => [at(item.path), item.chart ?? null]));
    };
    try {
      for (const chart of charts) delete chart.dataLabels;
      const plain = layers();
      for (const chart of charts) chart.dataLabels = 'none';
      const uncertain = charts.filter(chart => {
        const layer = plain.get(chart)?.layer;
        return plain.has(chart) && !(layer?.small || layer?.stack || layer?.slices || layer?.valueList);
      });
      if (!uncertain.length) continue;
      const off = layers();
      for (const chart of uncertain) {
        if (off.has(chart) && JSON.stringify(off.get(chart)) === JSON.stringify(plain.get(chart))) delete chart.dataLabels;
      }
    } catch {
      // When either layout fails, preserve the file's hidden labels.
      for (const chart of charts) chart.dataLabels = 'none';
    }
  }
}

// opf#2046: a chart whose imported form is not valid OPF costs its options, then its type, never the deck. Its values stay.
function validChart(chart, report) {
  const fits = candidate => checkFormat({slides: [{title: 'Chart', chart: candidate}]}).valid;
  if (fits(chart)) return chart;
  const plain = [chart.type, 'column'].map(type => ({type, data: chart.data})).find(fits);
  if (!plain) throw new OPFPptxError('invalid-import-opf', 'The chart is not valid OPF');
  report({option: 'type', message: `The chart's own settings are not valid in OPF, so it imports as a plain ${plain.type} chart of the same values.`});
  return plain;
}

function chartFromRelationship(entries, slidePath, relationships, relId, report, {marked = false,referenceContext,referenceState={}} = {}) {
  const relationship = relationships.get(relId);
  if (!relationship?.path || !entries[relationship.path]) return null;
  // FR-07: the owned band group and bullet target are read (and set aside) first; the rest is an ordinary chart.
  const banded=readNativeBands(decodeText(entries[relationship.path]));
  // OPF 0.40: so are the total's series and the icons of a pictogram chart.
  // And the rings of a radial bar chart are read as the bars of their values.
  const rings=readRadialRings(banded.xml);
  const icons=readNativePictogram(rings.xml);
  const parsed=icons.xml===decodeText(entries[relationship.path])?parseRequiredXml(entries, relationship.path):undefined;
  const refs=readNativeReferences(icons.xml,{...referenceContext,report,...(parsed?{parsed}:{})});
  Object.assign(referenceState,{xml:refs.xml,references:refs.references,barRadius:entries[BAR_RADII]?.get(relationship.path)});
  // opf#2046: a chart OPF has no type for is read as the nearest one, and what it loses is reported.
  const nearest=nearestPlot(refs.doc),doc=nearest.doc;
  const plotArea = doc["c:chartSpace"]?.["c:chart"]?.["c:plotArea"];
  if (!plotArea) return null;

  // FA-15: a clustered column group with one or two line groups is a combo chart; its series are read in c:order.
  const combo = comboFromNative(plotArea);
  const coalesced=combo?undefined:coalesceOrdinaryLines(plotArea);
  const mixed=combo||coalesced?undefined:ordinaryMixedGroups(plotArea);
  const comboSeries = combo ? comboSeriesOf(combo) : mixed;
  const chartNode = combo ? {node: combo.bar, type: 'combo'} : coalesced?{node:coalesced,type:chartTypeFromNative('lineChart',coalesced)}:mixed?{node:asArray(plotArea['c:barChart'])[0]??asArray(plotArea['c:areaChart'])[0]??asArray(plotArea['c:lineChart'])[0],type:'combo'}:firstChartNode(plotArea);
  if(mixed)report?.({option:'type',message:mixed.some(e=>e.area)?'Every current area/line group is retained as a combo chart; OPF combo cannot represent area series, so area series become columns. Current values, names and source order are retained; this changes the representation.':'All ordinary native groups are retained as a combo chart rather than selecting only the first group.'});
  if (!chartNode) return null;
  const series = comboSeries ? comboSeries.map(entry => entry.ser) : asArray(chartNode.node["c:ser"]);
  if (series.length === 0) return null;
  for(const note of [...nearest.notes,...foreignChartNotes(plotArea,new Set(series))])report?.(note);
  if(coalesced&&new Set(series.map(s=>s['c:marker']?.['c:symbol']?.val??'circle')).size>1)report?.({option:'type',message:'Same-axis native line groups keep every data series in one line chart. OPF has one marker mode for that chart, so mixed native marker choices import with markers on every line.'});
  if (series.length > MAX_CHART_CACHE_POINTS) {
    throw new OPFPptxError('invalid-chart-cache', 'Chart cache exceeds the 100,000-series import limit; reduce its series before importing.', {path: relationship.path});
  }

  const budget = { cells: 0 };
  const cachePath = (index, role) => `${relationship.path}#c:ser[${index}]/${role}`;
  // RR-54: each series' number format code (c:numCache or c:numLit formatCode); core maps the codes it can back to column formats.
  const valueCodes = series.map(entry => cacheFormatCode(entry?.["c:val"] ?? entry?.["c:yVal"]));
  // 0.38: a connected scatter and a bubble chart are XY charts too (an X column, then the Y series).
  const xyChart = ['scatter', 'scatter-straight-lines', 'scatter-straight-lines-with-markers', 'bubble'].includes(chartNode.type);
  const xCode = xyChart ? cacheFormatCode(series[0]?.["c:xVal"]) : undefined;
  // RR-35: axis titles, legend position and data labels read back into the chart's option fields.
  // LH-81: what an export of the header row left in the part: a caption title or a top legend at a manual position.
  const nativeLegend = doc["c:chartSpace"]?.["c:chart"]?.["c:legend"];
  const headerLegend = nativeLegend?.["c:legendPos"]?.val === 't' && nativeLegend?.["c:layout"]?.["c:manualLayout"] !== undefined;
  const headerCaption = doc["c:chartSpace"]?.["c:chart"]?.["c:title"]?.["c:layout"]?.["c:manualLayout"] !== undefined;
  // RR-105: a radar's default legend under its web (core chart-radar.ts) is written at a manual position, as the header legend is.
  const radarLegend = /radar/.test(String(chartNode.type)) && nativeLegend?.["c:legendPos"]?.val === 'b' && nativeLegend?.["c:layout"]?.["c:manualLayout"] !== undefined;
  const withOptions = chart => {
    // LH-105: series names at the line ends or category names on the slices, without a legend, are the default direct labels.
    // LH-109: a stacked chart's values inside its segments are the default whether its names stand beside it or its legend stayed.
    // LH-108, LH-109: a chart whose value list or series names were drawn as tagged shapes (`marked`) has no legend by default.
    const stacked = {'stacked-column': 'bar', '100pct-stacked-column': 'bar', 'stacked-area': 'area', '100pct-stacked-area': 'area'}[chartNode.type];
    const direct = marked || ((!nativeLegend || stacked !== undefined) && directLabelDefaults(chartNode.node, stacked ?? (String(chartNode.type).includes('line') ? 'line' : chartNode.type)));
    const {options, notes} = chartOptionsFromClassic(doc["c:chartSpace"], {readColor: solid => readColor(solid, {mapping: referenceContext?.colors?.mapping}),layer: {header: headerCaption || headerLegend, headerLegend, radarLegend, direct},chartNode: chartNode.node, target: chartTargetFor(chartNode.type), seriesCount: series.length, circular: chartNode.type === 'pie' || chartNode.type === 'doughnut', scatter: xyChart, seriesFormats: valueCodes,
      ...(combo ? {combo: {lineNode: combo.lines[0]?.node, secondaryValueAxis: secondaryValueAxisOf(plotArea, combo)}} : {})});
    for (const note of notes) report?.(note);
    // FR-20: a one-series column or bar chart colored by category (c:varyColors with a c:dPt per bar).
    Object.assign(options, classicColorBy(chartNode.node, {target: chartTargetFor(chartNode.type), seriesCount: series.length}) ?? {});
    // OPF 0.40: the form of the bars and slices (src/chart-form.js).
    if (!mixed) Object.assign(options, chartFormFromClassic(chartNode.node, {type: chartNode.type, combo: Boolean(combo), seriesCount: combo ? asArray(combo.bar['c:ser']).length : series.length, gapWidth: chartBarGapWidth, radius: referenceState.barRadius,
      names: (chart?.data?.rows ?? []).map(row => row[0] === null || row[0] === undefined ? '' : String(row[0]))}));
    // OPF 0.40: the form of the axes and of single series (src/chart-style.js).
    if (!mixed && !coalesced && chartTakesStyle(chartNode.type) && (chart?.data?.columns?.length ?? 0) > series.length) {
      const lined = new Set((combo ? combo.lines : /line/.test(chartNode.type) || xyChart ? [chartNode] : []).flatMap(({node}) => asArray(node['c:ser']))), width = chartNode.type === 'bubble' ? 2 : 1, columns = chart.data.columns.slice(-series.length * width).filter((_, index) => index % width === 0).map(column => column?.name ?? column); // a column with a number format is {name, format}
      const looks = chartStyleFromClassic(plotArea, {series: series.map((ser, index) => ({ser, name: columns[index], line: chartNode.type !== 'bubble' && lined.has(ser)})), axisIds: asArray(chartNode.node['c:axId']).map(axis => axis?.val),
        categories: chart.data.rows.map(row => row[0] === null || row[0] === undefined ? '' : String(row[0])), xy: xyChart, type: combo ? 'combo' : chartNode.type, smooth: ser => xyChart ? /lines/.test(chartNode.type) && smoothScatterSeries(chartNode.node, ser) : ser['c:smooth']?.val === '1', markers: Boolean(combo) || /markers$/.test(chartNode.type), scale: referenceContext?.scale ?? 1});
      // Beside the titles the axes show and the lines a combo chart names.
      if (looks.axes) options.axes = Object.fromEntries(['category', 'value', 'secondary'].map(name => [name, {...options.axes?.[name], ...looks.axes[name]}]).filter(([, axis]) => Object.keys(axis).length));
      if (looks.series) options.series = withComboSeries([...looks.series, ...(chart.series ?? []).filter(entry => !looks.series.some(({name}) => name === entry.name))], {lines: namesOf(chart, 'draw', 'line'), secondary: namesOf(chart, 'axis', 'secondary')});
    }
    for (const note of budget.notes?.values() ?? []) report?.(note);
    if (budget.rejected?.length) report?.({code: 'chart-value-not-numeric', option: 'data', message: `${budget.rejected.length} cached chart ${budget.rejected.length === 1 ? 'value is' : 'values are'} not a number (first at ${budget.rejected[0]}) and ${budget.rejected.length === 1 ? 'imports as a gap' : 'import as gaps'}, never as a guessed value.`});
    // LH-03: the value labels an export of a small chart writes by default are not an option. LH-105: every chart area is unfilled now, so
    // the small chart is told by its deleted value axis (a small chart whose value axis has a title keeps its labels as an option).
    const unfilled = asArray(plotArea?.["c:valAx"])[0]?.["c:delete"]?.val === '1' || asArray(plotArea?.["c:valAx"])[0]?.["c:delete"]?.val === 1;
    const read = chart && Object.keys(options).length ? withoutLayerDefaults({...chart, ...options}, {unfilled}) : chart;
    // opf#1431: a chart of a type whose export can label its marks by default (a small chart's values, LH-03; a stacked chart's
    // segment values, LH-109) that shows no label at all was exported with `dataLabels: "none"`, or its default labels did not fit.
    // It imports as `"none"`; settleDefaultLabels (after the whole deck is read) drops it where the next export would draw no labels without it.
    return read && !marked && !direct && read.dataLabels === undefined && DEFAULT_LABEL_TYPES.has(read.type) && !showsNativeLabels(plotArea) ? {...read, dataLabels: 'none'} : read;
  };
  if (xyChart) {
    const read = withOptions(scatterFromSeries(entries, relationship.path, series, budget, cachePath, {codes: valueCodes, xCode, report, type: chartNode.type}));
    return read ? withNativeErrorBarsAndOffset(read, series, {xy: true, scale: referenceContext?.scale ?? 1, report}) : read;
  }
  const labels = cachedValues(series[0]?.["c:cat"], cachePath(0, 'c:cat'), budget);
  const names = series.map((entry, index) => firstCachedValue(entry?.["c:tx"], cachePath(index, 'c:tx'), budget) ?? `Series ${index + 1}`);
  if(mixed||coalesced)for(let index=1;index<series.length;index++){
    const categories=cachedValues(series[index]?.['c:cat'],cachePath(index,'c:cat'),budget);
    if(categories.length!==labels.length||categories.some((value,row)=>value!==labels[row])){report?.({option:'category',message:'Ordinary native groups have divergent category caches. The single OPF category axis uses the first series\' labels; every numeric series and its source order is retained, but independent foreign category-label parity is not representable.'});break;}
  }
  // RR-86: explicit current line paint has no per-series OPF field. Report the native locator without
  // inferring semantic highlight, rewriting the theme or claiming that these colors differ visually.
  for (const [index, entry] of series.entries()) {
    const line = comboSeries ? comboSeries[index].role === 'line' : asArray(plotArea['c:lineChart']).includes(chartNode.node);
    const solid = line && entry?.['c:spPr']?.['a:ln']?.['a:solidFill'];
    if (solid && ['a:srgbClr', 'a:schemeClr', 'a:sysClr', 'a:prstClr', 'a:scrgbClr', 'a:hslClr'].some(color => Object.hasOwn(solid, color))) {
      report?.({option: `series.${index}.line.color`, message: `Line series '${names[index]}' has explicit native solid paint that is not retained as per-series formatting in OPF; imported chart colors follow its design and semantic highlight.`});
    }
  }
  const values = series.map((entry, index) => {
    const role = entry?.["c:val"] !== undefined ? 'c:val' : 'c:yVal';
    return cachedValues(entry?.[role], cachePath(index, role), budget, strictCacheValue(budget));
  });
  const rowCount = values.reduce((count, row) => Math.max(count, row.length), labels.length);
  if (rowCount === 0) return null;
  if (rowCount * (series.length + 1) > MAX_CHART_CACHE_CELLS) {
    throw new OPFPptxError('invalid-chart-cache', 'Chart cache exceeds the 1,000,000-cell import limit; reduce its rows or series before importing.', {path: relationship.path});
  }

  const rows = [];
  for (let index = 0; index < rowCount; index += 1) {
    rows.push([
      labels[index] ?? null,
      ...values.map((row) => row[index] ?? null)
    ]);
  }

  const read = withOptions({
    type: chartNode.type,
    data: {
      columns: formattedColumns([readChartCategoryHeading(entries,relationship.path,undefined,rings.categories) ?? "Category", ...names], [undefined, ...valueCodes], report),
      rows
    },
    ...(comboSeries ? comboFields(comboSeries, names, report, Boolean(mixed)) : {})
  });
  const extended = read && !comboSeries ? withNativeErrorBarsAndOffset(read, series, {xy: false, group: chartNode.node, legend: nativeLegend, scale: referenceContext?.scale ?? 1, report}) : read;
  return !extended ? extended : rings.radial ? withRadialRings(extended) : icons.pictogram ? withNativePictogram(extended, icons.pictogram) : withNativeBands(extended, banded, report);
}

/**
 * 0.38: chart.errorBars and mapping.offset as the part holds them (src/chart-error-bars.js). The offset is the first series of a stacked
 * group with no fill, no line and a deleted legend entry. Each series' c:errBars become an entry: a fixed or percentage amount as written,
 * custom lengths as a column of the data (one per side when the sides differ), named after the series. A recorded chart whose caches are
 * unchanged is restored from its record instead.
 */
function withNativeErrorBarsAndOffset(chart, series, {xy, group, legend, scale = 1, report}) {
  let next = chart;
  const first = xy ? 2 : 1;
  const names = next.data.columns.map((column) => dataColumnName(column));
  let offsetName;
  if (!xy && chartOffsetSupported(next.type)) {
    offsetName = readNativeOffset(group, legend, names.slice(first));
    if (offsetName !== undefined) next = {...next, mapping: {...(next.mapping ?? {}), offset: offsetName}};
  }
  if (!chartErrorBarsSupported(next.type) || !series.some((ser) => ser?.['c:errBars'] !== undefined)) return next;
  const columns = [...next.data.columns], rows = next.data.rows.map((row) => [...row]);
  const taken = new Set(names);
  // A bubble chart's size is its last column (core's default), so the error columns go before it.
  const insertAt = next.type === 'bubble' && columns.length > first + series.length ? columns.length - 1 : columns.length;
  const added = [];
  const unique = (base) => { let name = base, n = 2; while (taken.has(name)) name = `${base} (${n++})`; taken.add(name); return name; };
  const column = (label, values) => { const name = unique(label); added.push({name, values}); return {column: name}; };
  const entries = [];
  series.forEach((ser, index) => {
    const name = names[first + index];
    if (name === undefined || name === offsetName) return;
    for (const {entry, columns: amounts, type} of readNativeErrorBars(ser, {xy, scale, report})) {
      let plus = entry.plus, minus = entry.minus;
      if (amounts.plus || amounts.minus) {
        const same = amounts.plus && amounts.minus && amounts.plus.length === amounts.minus.length && amounts.plus.every((value, row) => value === amounts.minus[row]);
        if (amounts.plus && amounts.minus && !same) { plus = column(`${name} error plus`, amounts.plus); minus = column(`${name} error minus`, amounts.minus); }
        else {
          const amount = column(`${name} error`, amounts.plus ?? amounts.minus);
          if (type === 'both') plus = amount;
          else if (type === 'plus') { plus = amount; minus = 0; }
          else { plus = 0; minus = amount; }
        }
      }
      const defaultSeries = names.slice(first).find((candidate) => candidate !== offsetName);
      entries.push({...(name !== defaultSeries ? {series: name} : {}), ...(entry.axis ? {axis: entry.axis} : {}), ...(plus !== undefined ? {plus} : {}), ...(minus !== undefined ? {minus} : {}),
        ...(entry.endCap === false ? {endCap: false} : {}), ...(entry.stroke !== undefined ? {stroke: entry.stroke} : {})});
    }
  });
  if (!entries.length) return next;
  if (entries.length > 8) report?.({option: 'errorBars', message: `The chart has ${entries.length} native error bar sets; OPF keeps 8, so the first 8 are imported.`});
  if (added.length) {
    columns.splice(insertAt, 0, ...added.map((entry) => entry.name));
    rows.forEach((row, index) => row.splice(insertAt, 0, ...added.map((entry) => entry.values[index] ?? null)));
    next = {...next, data: {...next.data, columns, rows}};
  }
  return {...next, errorBars: entries.slice(0, 8)};
}

// OPF 0.40: a pictogram chart is read as the bar chart of its values; its bars, labels and hidden axis are the type's own. The labels come back as
// they were written, or as `none` where the part shows no value.
function withNativePictogram(chart, {options, labels, shown}) {
  const {bars: _bars, dataLabels: _labels, legend: _legend, type: _type, ...rest} = chart;
  return {type: 'pictogram', ...rest, ...(Object.keys(options).length ? {pictogram: options} : {}), ...(!shown ? {dataLabels: 'none'} : labels === undefined || labels === 'none' ? {} : {dataLabels: labels})};
}

// FR-07: the bands and a bullet chart's target as the part now holds them (readNativeBands): a horizontal bar chart with a target scatter is a
// bullet chart whose target column follows its measure. A recorded chart whose caches are unchanged is restored from its record instead.
function withNativeBands(chart, banded, report) {
  let next = chart;
  if (banded.target && next.type === 'bar') {
    const name = banded.target.name;
    const columns = [...next.data.columns, ...formattedColumns([name], [banded.target.code === undefined ? undefined : stripNumeralShape(scalarText(banded.target.code))], report)];
    const rows = next.data.rows.map((row, index) => [...row, banded.target.values[index] ?? null]);
    next = {...next, type: 'bullet', data: {...next.data, columns, rows}, mapping: {...(next.mapping ?? {}), target: name}};
  }
  if (banded.bands?.length) next = {...next, bands: banded.bands.map(({record: _record, ...band}) => band)};
  return next;
}

// FA-15: the series of a combo plot area with their role and axis, in c:order (document order breaks ties).
function comboSeriesOf(combo) {
  const entries = [
    ...asArray(combo.bar["c:ser"]).map(ser => ({ser, role: 'bar', secondary: false})),
    ...combo.lines.flatMap(group => asArray(group.node["c:ser"]).map(ser => ({ser, role: 'line', secondary: group.secondary}))),
  ];
  const order = (entry, index) => {
    const value = Number(entry.ser?.["c:order"]?.val);
    return Number.isFinite(value) ? value : index;
  };
  return entries.map((entry, index) => ({...entry, key: order(entry, index), index})).sort((a, b) => a.key - b.key || a.index - b.index);
}

// The c:valAx a secondary line group plots against (its axis that the column group does not use), or undefined.
function secondaryValueAxisOf(plotArea, combo) {
  const group = combo.lines.find(entry => entry.secondary);
  if (!group) return undefined;
  const ids = new Set(asArray(group.node["c:axId"]).map(axis => String(axis?.val)));
  return asArray(plotArea["c:valAx"]).find(axis => ids.has(String(axis?.["c:axId"]?.val)));
}

const namesOf = (chart, key, value) => chartSeriesEntries(chart).filter(entry => entry[key] === value).map(entry => entry.name);
// `series` of an imported combo chart: its lines and its secondary axis by series name (elideComboDefault drops an entry that only states the default).
// A combo of ordinary native lines keeps `marker: "none"` (src/chart-style.js); groups that only become a combo (`mixed`) do not, and say so.
function comboFields(comboSeries, names, report, mixed) {
  const allLines=comboSeries.every(e=>e.role==='line');
  const line = names.filter((_, index) => comboSeries[index].role === 'line'&&(!allLines||index>0));
  const secondaryAxis = names.filter((_, index) => comboSeries[index].secondary&&(!allLines||index>0));
  const unmarked = names.filter((_, index) => comboSeries[index].role === 'line' && comboSeries[index].ser?.["c:marker"]?.["c:symbol"]?.val === 'none');
  if (mixed && unmarked.length) report?.({option: 'line', message: `The combo chart's line ${unmarked.length === 1 ? 'series' : 'series'} ${unmarked.map(name => `'${name}'`).join(', ')} ${unmarked.length === 1 ? 'has' : 'have'} no markers; this combo's lines draw markers, so ${unmarked.length === 1 ? 'it imports' : 'they import'} with markers.`});
  if(comboSeries.every(e=>e.role==='line'))report?.({option:'type',message:`Native line groups with incompatible axes/grouping require an OPF combo: the first current series '${names[0]}' becomes primary-axis columns to satisfy its required column role; remaining line/axis roles are retained where expressible. All current data columns and source order are preserved.`});
  if (new Set(line).size !== line.length || new Set(names).size !== names.length) {
    report?.({option: 'series', message: 'Two series of the combo chart share a name, so which of them is a line cannot be said by name; the chart imports with its default line (the last series).'});
    return {};
  }
  const entries = withComboSeries(undefined, {lines: line, secondary: secondaryAxis});
  return entries ? {series: entries} : {};
}

// An imported combo chart says which series are lines only when they differ from the default (the last plotted series) or use the
// secondary axis, judged on the final data (a restored data record can order the columns differently from the native series).
function elideComboDefault(chart, datasets) {
  const entries = chartSeriesEntries(chart), line = entries.filter(entry => entry.draw === 'line').map(entry => entry.name);
  if (!line.length || entries.some(entry => entry.axis === 'secondary')) return chart;
  const {series, ...rest} = chart, others = withComboSeries(series);
  if (others) rest.series = others;
  const resolved = resolveChartData(rest, {datasets: datasets ?? {}});
  if (!resolved.ok || !Array.isArray(resolved.combo)) return chart;
  const defaults = resolved.columns.slice(1).filter((_, index) => resolved.combo[index]?.role === 'line');
  return defaults.length === line.length && defaults.every(name => line.includes(name)) ? rest : chart;
}

// The format code of a numeric cache (c:numRef/c:numCache or c:numLit), or undefined.
function cacheFormatCode(node) {
  const cache = node?.["c:numRef"]?.["c:numCache"] ?? node?.["c:numLit"];
  const code = cache?.["c:formatCode"];
  // LH-106: a numeral-shape prefix the export wrote for the slide language is not part of the column format.
  return code === undefined ? undefined : stripNumeralShape(scalarText(code));
}

// RR-54: a cached value is a number in strict decimal syntax (core chartNumber) or another XML number form (a leading '+',
// leading zeros, '.5'); anything else is a gap, counted for one chart-value-not-numeric diagnostic. Exponent tokens keep their
// own range checks (numericCacheValue).
function strictCacheValue(budget) {
  return (value, path) => {
    const number = numericCacheValue(value, path);
    if (number === null && value !== null && value.trim() !== '') (budget.rejected ??= []).push(path);
    return number;
  };
}

// Scatter charts share X values (c:xVal) across Y series (c:yVal). OPF keeps
// them category-major: [point label, X, Y1, Y2, ...]; native charts carry no
// point labels, so points are numbered.
function scatterFromSeries(entries, chartPart, series, budget, cachePath, {codes = [], xCode, report, type = 'scatter'} = {}) {
  // The same cache helpers as every other chart: bounded, indexed by c:pt@idx, with gaps kept as null (never plotted as 0).
  const xRole = series[0]?.["c:xVal"];
  const xs = cachedValues(xRole, cachePath(0, "c:xVal"), budget, strictCacheValue(budget));
  const names = series.map((entry, index) => firstCachedValue(entry?.["c:tx"], cachePath(index, "c:tx"), budget) ?? `Series ${index + 1}`);
  const values = series.map((entry, index) => cachedValues(entry?.["c:yVal"], cachePath(index, "c:yVal"), budget, strictCacheValue(budget)));
  const rowCount = values.reduce((count, row) => Math.max(count, row.length), xs.length);
  if (rowCount === 0) return null;
  if (rowCount * (series.length + 2) > MAX_CHART_CACHE_CELLS) {
    throw new OPFPptxError('invalid-chart-cache', 'Chart cache exceeds the 1,000,000-cell import limit; reduce its rows or series before importing.', {path: chartPart});
  }
  // 0.38: a bubble chart's sizes (c:bubbleSize of its first series) are its last column, which core reads as mapping.size.
  const sizeRole = type === 'bubble' ? series[0]?.["c:bubbleSize"] : undefined;
  const sizes = sizeRole === undefined ? undefined : cachedValues(sizeRole, cachePath(0, "c:bubbleSize"), budget, strictCacheValue(budget));
  // 0.38: a point named in its label (the static text an export of a bubble or connected scatter writes, src/chart-xy.js) keeps its name.
  const pointNames = type === 'scatter' ? new Map() : xyPointNames(series);
  const rows = [];
  // A chart without c:xVal plots against 1..n natively; a c:xVal gap stays a gap.
  for (let index = 0; index < rowCount; index += 1) rows.push([pointNames.get(index) ?? String(index + 1), xRole === undefined ? index + 1 : xs[index] ?? null, ...values.map((row) => row[index] ?? null), ...(sizes ? [sizes[index] ?? null] : [])]);
  return { type, data: { columns: formattedColumns(["Point", readChartCategoryHeading(entries, chartPart) ?? "X", ...names, ...(sizes ? ["Size"] : [])], [undefined, xCode, ...codes, ...(sizes ? [cacheFormatCode(sizeRole)] : [])], report), rows } };
}

// The names of the points of a bubble chart or connected scatter: the text of each point label that shows its category name
// (c:dLbl with c:showCatName 1 and a c:tx c:rich run), by point index, from the first series that names the point.
function xyPointNames(series) {
  const names = new Map();
  for (const ser of series) {
    for (const label of asArray(ser?.["c:dLbls"]?.["c:dLbl"])) {
      const show = label?.["c:showCatName"]?.val;
      if (show !== '1' && show !== 1 && show !== 'true') continue;
      const index = Number(label?.["c:idx"]?.val);
      const text = asArray(label?.["c:tx"]?.["c:rich"]?.["a:p"]).flatMap(paragraph => asArray(paragraph?.["a:r"]).map(run => run?.["a:t"])).map(value => typeof value === 'object' ? value?.['#text'] ?? '' : value ?? '').join('');
      if (Number.isSafeInteger(index) && index >= 0 && text && !names.has(index)) names.set(index, String(text));
    }
  }
  return names;
}

// A chartex part (cx:chartSpace): the series layoutIds name the kept OPF chart
// type and the cached dimensions restore the category-major data, under the
// same bounds as the classic chart cache.
function chartexFromRelationship(entries, relationships, relId, report) {
  const relationship = relationships.get(relId);
  if (!relationship?.path || !entries[relationship.path]) return null;
  const doc = parseRequiredXml(entries, relationship.path);
  return chartFromChartex(doc, {
    heading: readChartCategoryHeading(entries, relationship.path),
    // 0.38: a sunburst's level columns, named in the workbook's header row (the category column's name first).
    levelHeading: (level) => readChartCategoryHeading(entries, relationship.path, level),
    limits: {points: MAX_CHART_CACHE_POINTS, cells: MAX_CHART_CACHE_CELLS},
    path: relationship.path,
    report,
    invalid: (message, location) => {
      throw new OPFPptxError('invalid-chart-cache', `Invalid chart cache: ${message}. Repair the chart data before importing.`, {path: location ?? relationship.path});
    }
  });
}

function firstChartNode(plotArea) {
  // Map the native construct back to the kept OPF chart type id (FF-22).
  for (const element of NATIVE_CHART_ELEMENTS) {
    const node = asArray(plotArea[`c:${element}`])[0];
    if (node) return { node, type: chartTypeFromNative(element, node) };
  }
  return null;
}

const MAX_CHART_CACHE_POINTS = 100_000;
const MAX_CHART_CACHE_CELLS = 1_000_000;

// Import complete decimal exponent tokens with their range checks. RR-54: every other token is an XML decimal (xsd:double
// without an exponent: a leading '+', leading zeros, '.5', '5.', and any number of digits, so 1e20, which the exporter
// writes as "100000000000000000000", reads back); anything else is a gap, never a stripped or guessed value.
function numericCacheValue(value, path) {
  if (value === null || value.trim() === '') return null;
  const token = value.trim();
  const exponent = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))[eE][+-]?\d+$/.exec(token);
  if (!exponent) {
    const number = /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(token) ? Number(token) : NaN;
    return Number.isFinite(number) ? number : null;
  }
  const parsed = Number(token);
  if (!Number.isFinite(parsed) || (parsed === 0 && /[1-9]/.test(exponent[1]))) {
    const reason = Number.isFinite(parsed) ? 'underflows to zero' : 'overflows';
    throw new OPFPptxError('unsupported-chart-cache', `Scientific-notation chart value is outside the supported finite numeric range (${reason}); use a representable value before importing.`, {path});
  }
  return parsed;
}

// c:pt is sparse and its XML order does not determine the data row. Keep
// explicit empty strings distinct from missing points, and bound native
// metadata before allocating a dense OPF table. Only numeric roles convert values.
function cachedValues(node, path, budget, readValue) {
  const invalid = (message, suffix = '') => {
    throw new OPFPptxError('invalid-chart-cache', `Invalid chart cache: ${message}. Repair the chart data before importing.`, {path: path + suffix});
  };
  const single = (value, location) => {
    if (value !== undefined && value !== '' && (!value || typeof value !== 'object' || Array.isArray(value))) {
      invalid('cache container must be a single element', location);
    }
  };
  single(node, '');
  for (const reference of ['c:strRef', 'c:numRef', 'c:multiLvlStrRef']) single(node?.[reference], `/${reference}`);
  const candidates = [
    ['c:strRef/c:strCache', node?.['c:strRef']?.['c:strCache']],
    ['c:numRef/c:numCache', node?.['c:numRef']?.['c:numCache']],
    ['c:multiLvlStrRef/c:multiLvlStrCache', node?.['c:multiLvlStrRef']?.['c:multiLvlStrCache']],
    ['c:numLit', node?.['c:numLit']],
    ['c:strLit', node?.['c:strLit']],
  ].filter(([, cache]) => cache !== undefined);
  if (candidates.length === 0) return [];
  if (candidates.length > 1) invalid('multiple competing cache sources');
  const [kind, cache] = candidates[0];
  path += `/${kind}`;
  if (cache !== '' && (!cache || typeof cache !== 'object' || Array.isArray(cache))) invalid('cache must be a single element');
  const integer = (raw, limit, location) => {
    // XML Schema unsigned integers allow an optional sign and whitespace;
    // their value must still be nonnegative, integral and bounded.
    if (typeof raw !== 'string' || !/^[+-]?\d+$/.test(raw.trim())) invalid('expected an unsigned integer', location);
    const value = Number(raw.trim());
    if (!Number.isSafeInteger(value) || value < 0 || value > limit) invalid(`integer exceeds the supported range 0–${limit}`, location);
    return value;
  };
  const count = cache?.['c:ptCount'] === undefined ? undefined
    : integer(cache['c:ptCount']?.val, MAX_CHART_CACHE_POINTS, '/c:ptCount@val');
  let data = cache;
  if (kind.startsWith('c:multiLvlStrRef')) {
    const levels = asArray(cache?.['c:lvl']);
    // opf#1478: a cache of several levels reads as the single-level labels it was split from.
    if (levels.length > 1) return flattenedLevels(levels, count, path, budget, integer, invalid);
    data = levels[0];
  }
  const points = asArray(data?.['c:pt']);
  if (points.length > MAX_CHART_CACHE_POINTS) invalid('too many points');
  const indexed = new Map();
  let extent = count ?? 0;
  for (const [position, point] of points.entries()) {
    const location = `/c:pt[${position}]@idx`;
    const index = integer(point?.idx, MAX_CHART_CACHE_POINTS - 1, location);
    // opf#1477: a point past the declared count (a writer that counts the points present, not the positions) extends the cache.
    if (count !== undefined && index >= count) (budget.notes ??= new Map()).set('count', {code: 'chart-cache-repaired', option: 'data', message: 'A cached chart series declares fewer points (c:ptCount) than its highest point index needs, as a writer that counts only the points present does; the chart imports with the points at their own indexes and the positions without a point as gaps.'});
    if (indexed.has(index)) invalid('duplicate point index', location);
    if (Array.isArray(point?.['c:v'])) invalid('point has multiple values', `/c:pt[${position}]/c:v`);
    indexed.set(index, point?.['c:v'] === undefined ? null : scalarText(point['c:v']));
    extent = Math.max(extent, index + 1);
  }
  if (budget.cells + extent > MAX_CHART_CACHE_CELLS) invalid('combined caches exceed the 1,000,000-cell import limit');
  budget.cells += extent;
  const result = new Array(extent).fill(null);
  for (const [index, value] of indexed) {
    result[index] = readValue ? readValue(value, `${path}/c:pt[@idx="${index}"]/c:v`) : value;
  }
  return result;
}

// opf#1478: a multi-level category cache (c:lvl, innermost first) read back to the single-level labels it came from. A writer that
// splits "Month: place" labels at the colon writes the part after it and the whole label at each index of the inner level and the part
// before it in the outer level: the whole label is the label. Without one, the levels join outer to inner with ": " (the separator
// such a writer splits at); the cache then reports it.
function flattenedLevels(levels, count, path, budget, integer, invalid) {
  const perLevel = levels.map((level, levelIndex) => {
    const points = asArray(level?.['c:pt']);
    if (points.length > MAX_CHART_CACHE_POINTS) invalid('too many points');
    const byIndex = new Map();
    for (const [position, point] of points.entries()) {
      const index = integer(point?.idx, MAX_CHART_CACHE_POINTS - 1, `/c:lvl[${levelIndex}]/c:pt[${position}]@idx`);
      if (Array.isArray(point?.['c:v'])) invalid('point has multiple values', `/c:lvl[${levelIndex}]/c:pt[${position}]/c:v`);
      if (point?.['c:v'] === undefined) continue;
      (byIndex.get(index) ?? byIndex.set(index, []).get(index)).push(scalarText(point['c:v']));
    }
    return byIndex;
  });
  let extent = count ?? 0;
  for (const byIndex of perLevel) for (const index of byIndex.keys()) extent = Math.max(extent, index + 1);
  if (budget.cells + extent > MAX_CHART_CACHE_CELLS) invalid('combined caches exceed the 1,000,000-cell import limit');
  budget.cells += extent;
  const result = new Array(extent).fill(null);
  let guessed = false;
  for (let index = 0; index < extent; index += 1) {
    const inner = perLevel[0].get(index) ?? [];
    const outer = perLevel.slice(1).map(byIndex => byIndex.get(index)?.[0]).reverse();
    const joined = [...outer, inner[0]];
    const parts = joined.every(part => part !== undefined) ? joined.join(': ') : undefined;
    if (parts !== undefined && inner.includes(parts)) result[index] = parts;
    else if (inner.length > 1) result[index] = [...inner].reverse().find(text => inner.every(other => text.includes(other))) ?? (guessed = true, parts ?? inner.at(-1));
    else if (parts !== undefined) { result[index] = parts; guessed = true; }
    else if (inner.length === 1) result[index] = inner[0];
  }
  (budget.notes ??= new Map()).set('levels', {code: 'chart-categories-flattened', option: 'category', message: `The chart's category cache has ${levels.length} levels (a writer that splits labels at a colon does this); it imports as one label per category${guessed ? ', joining the levels with ": " where no whole label was cached' : ' from the whole label each point cached'}.`});
  return result;
}

// SeriesText is a choice between a cached reference and a direct c:v string.
// Current literal text must not fall back to the old OPF/workbook header.
function firstCachedValue(node, path, budget) {
  const values = cachedValues(node, path, budget);
  const literal = node?.['c:v'];
  if (literal === undefined) return values.find(value => value !== null);
  const invalid = message => {
    throw new OPFPptxError('invalid-chart-cache', `Invalid chart cache: ${message}. Repair the chart data before importing.`, {path: path + '/c:v'});
  };
  if (['c:strRef', 'c:numRef', 'c:multiLvlStrRef', 'c:numLit', 'c:strLit'].some(key => node[key] !== undefined)) invalid('multiple competing series-name sources');
  if (typeof literal !== 'string' && (literal === null || typeof literal !== 'object' || Array.isArray(literal)
    || Object.keys(literal).some(key => key !== '#text' && key !== 'xml:space' && key !== 'xmlns' && !key.startsWith('xmlns:'))
    || (literal['#text'] !== undefined && typeof literal['#text'] !== 'string'))) invalid('literal series name must be one simple text value');
  if (budget.cells + 1 > MAX_CHART_CACHE_CELLS) invalid('combined caches exceed the 1,000,000-cell import limit');
  budget.cells += 1;
  return scalarText(literal);
}

function readSlideNotes(entries, relationships) {
  const notesRel = [...relationships.values()].find((relationship) => relationship.type.endsWith("/notesSlide"));
  if (!notesRel?.path || !entries[notesRel.path]) return "";
  const doc = parseRequiredXml(entries, notesRel.path);
  const shapes = nativeTextShapes(doc["p:notes"]?.["p:cSld"]?.["p:spTree"]);
  const paragraphs = nativeShapeParagraphs(decodeText(entries[notesRel.path]), 'p:notes');
  return shapes.flatMap((shape, index) => shapePlaceholderType(shape) === "body"
    ? paragraphs[index].map(paragraph => paragraph.text) : []).join("\n");
}

function comparePositionedItems(left, right) {
  const leftY = left.bounds?.y ?? Number.MAX_SAFE_INTEGER;
  const rightY = right.bounds?.y ?? Number.MAX_SAFE_INTEGER;
  const leftX = left.bounds?.x ?? Number.MAX_SAFE_INTEGER;
  const rightX = right.bounds?.x ?? Number.MAX_SAFE_INTEGER;
  return leftY - rightY || leftX - rightX;
}

function firstLine(value) {
  return String(value ?? "").split(/\r?\n/).find((line) => line.trim())?.trim() ?? "";
}

function mediaTypeForPath(path) {
  const ext = path.toLowerCase().split(".").pop();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  if (ext === "webp") return "image/webp";
  if (ext === "svg") return "image/svg+xml";
  return "image/png";
}

function isFullSlide(bounds, dimensions) {
  return bounds.x <= 0.02
    && bounds.y <= 0.02
    && bounds.w >= dimensions.widthInches - 0.04
    && bounds.h >= dimensions.heightInches - 0.04;
}

function emuToInches(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  // Keep native precision through layout/rendering. Rounding inches to six
  // decimals turns a 1280-pixel canvas into 1279.999968 and changes raster edges.
  return number / EMUS_PER_INCH;
}

function asArray(value) {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function scalarText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(scalarText).join("");
  if (typeof value === "object" && value["#text"] !== undefined) return scalarText(value["#text"]);
  return "";
}

function parseInput(input) {
  if (typeof input === "string") {
    try {
      return JSON.parse(input);
    } catch (error) {
      throw new OPFPptxError("invalid-json", "OPF input is not valid JSON.", {
        cause: errorMessage(error)
      });
    }
  }

  if (input instanceof Uint8Array) {
    return parseInput(new TextDecoder().decode(input));
  }

  if (input && typeof input === "object" && !Array.isArray(input)) {
    return input;
  }

  throw new OPFPptxError("invalid-input", "OPF input must be a parsed object, JSON string, or Uint8Array.");
}

// Template variables (core resolveVariables, RR-32): a deck that uses content variables, or a template, is resolved to a
// concrete deck before export, so the PPTX holds exactly the text, numbers, dates and images the preview shows. A template
// exports with each unfilled variable's example (reported as variable-example-used); a normal deck with an unfilled
// required variable is refused. Decks without content variables are returned untouched. The package stores the resolved
// deck, not the template form, so fromPptx returns the filled deck.
// opf#1865: PowerPoint has no switch between views, so the first is exported, as in every other file.
function firstViews(presentation, options) {
  const shown = selectViews(presentation);
  if (shown !== presentation) (presentation.slides ?? []).forEach((slide, index) => {
    if (JSON.stringify(slide)?.includes('"views":')) options.onDiagnostic?.({code: "views-first-only", path: `slides.${index}`, message: "PowerPoint shows one view: the first is exported and the others are left out."});
  });
  return shown;
}

function resolveTemplateInput(presentation, options) {
  if (!isPlainObject(presentation)) return presentation;
  const values = options.variables;
  if (values !== undefined && !isPlainObject(values)) {
    throw new OPFPptxError("invalid-variables", "The variables option must be an object keyed by variable id.", {path: "options.variables"});
  }
  const template = isTemplate(presentation);
  if (!template && !hasContentVariables(presentation) && !(values && Object.keys(values).length)) return presentation;
  const result = resolveVariables(presentation, values ?? {}, {examples: template});
  const errors = result.diagnostics.filter(entry => entry.severity === "error");
  if (errors.length) {
    throw new OPFPptxError(errors.some(entry => entry.code === "variable-unfilled") ? "unfilled-variables" : "invalid-variables", errors[0].message, {findings: errors, path: errors[0].path});
  }
  for (const entry of result.diagnostics) {
    if (entry.code === "variable-example-used" || entry.code === "variable-builtin-missing") options.onDiagnostic?.({code: entry.code, path: entry.path, message: entry.message, id: entry.id});
  }
  return result.presentation;
}

function assertValidBoundary(presentation) {
  const report = checkFormat(presentation);
  if (!report.valid) {
    throw new OPFPptxError("invalid-opf", "OPF validation failed.", {
      findings: report.findings.filter(finding => finding.severity === "error"),
      report
    });
  }
}

// RR-55: what a slide (or, for the deck level, an empty slide) resolves to in core, the one chain every engine shares: canvas,
// layout, font families, alignment and content box as composeSlide's options, plus the theme, color scheme and font scheme
// records they came from. `diagnostics` names references that matched no record.
// Core's slide context with the host's registered catalogs. Under strict export core throws OPFUnresolvedReferenceError for a
// reference that resolves nowhere; the export fails with `unresolved-reference` naming the first one (its path and every diagnostic).
function coreContext(presentation, index, options) {
  try {
    return resolveCoreSlideContext(presentation, index, {fonts: options.textMeasurement ? {textMeasurement: options.textMeasurement} : undefined, date: options.date,
      ...(options.catalogs !== undefined ? {catalogs: options.catalogs} : {}), strictReferences: options.strictReferences === true});
  } catch (error) {
    if (error?.name !== "OPFUnresolvedReferenceError" || !Array.isArray(error.diagnostics)) throw error;
    const [first] = error.diagnostics;
    throw new OPFPptxError("unresolved-reference", `Strict export: ${error.message}`, {path: first?.path, diagnostics: error.diagnostics});
  }
}

// The families composition and the package use: core's, with the measurement provider's own resolution of the chosen family
// (FF-31) applied to the three roles the exporter writes.
function exportFonts(core, textMeasurement) {
  const {fontFamilies} = core.options, {fontScheme: scheme, fontSchemeFamilies} = core.resolved;
  const fonts = {id: scheme.id, ...fontFamilies, scheme: {type: scheme.type, families: fontSchemeFamilies}};
  for (const role of ["heading", "body", "code"]) fonts[role] = resolveTextStyle({fontFamily: fonts[role], fontWeight: role === "heading" ? 700 : 400}, textMeasurement).fontFamily;
  return fonts;
}

function resolvePresentationContext(presentation, options, core = coreContext({...presentation, slides: [{}]}, 0, {...options, textMeasurement: undefined})) {
  const design = presentation.design ?? {};
  // `core` defaults to the deck level: the resolution of a slide that sets nothing of its own.
  // The theme and color scheme records come from core, which falls back to the engine defaults (reporting unresolved-reference)
  // for a reference that resolves nowhere.
  const {theme, colorScheme} = core.resolved;
  const dimensions = {widthInches: core.options.width / 96, heightInches: core.options.height / 96};
  const variables = resolveVariableColors(presentation.variables);
  const written = design.background ?? theme?.background, definition = backgroundSettings(written);
  const metadata = options.fonts?.registry?.fontNames;
  const roleNames = metadata ? chosenFamilyMeasurement(metadata) : options.textMeasurement;
  const fonts = exportFonts(core, metadata && options.safeTypeface ? safeMeasurement(roleNames, options.safeTypeface) : roleNames);
  // One resolution for every color role, shared with the SVG preview and the audit: core's, which maps the roles through the slide's
  // variant (RR-96: bg1, tx1, bg2, tx2 and the accent order over the one scheme, the neutrals as slot plus luminance transform).
  // A core older than the variants has no `resolved.roles`; its roles are resolved from the background as before.
  let background = resolveBackground(definition, colorScheme, variables);
  let roles = core.resolved.roles ?? resolveColorRoles(colorScheme, {background: `#${background}`});
  // A single-color background is the slide's bg1 under its variant, which can differ from the background definition (a deck
  // variant hides the theme's background); a pattern keeps its own base color.
  // A theme-slot background (the theme's own, or a slot name) with no variant keeps the slot's color: the scheme's `background` role does not
  // restyle it, as the preview draws it.
  const slotBackground = design.variant === undefined && ((typeof written === 'string' && definition?.type === 'solid') || definition?.type === 'theme');
  // The base color of a picture or a gradient is the variant's bg1 too, as the preview's canvas (its contrast backdrop, and the color of the automatic scrim, LH-02):
  // the tag and an eyebrow are judged against it, so a section on a photo writes the tag in the color the preview draws.
  if (core.resolved.roles && (isSingleColorBackground(definition) || definition?.type === 'image' || definition?.type === 'gradient') && !slotBackground) background = normalizeHex(roles.background);
  else if (slotBackground && roles.background !== `#${background}`) roles = {...roles, background: `#${background}`};
  const textColor = normalizeHex(roles.text);

  return {
    timestamp: options.timestamp ?? FIXED_TIMESTAMP,
    zipDate: options.zipDate === undefined ? FIXED_ZIP_DATE : EXPLICIT_ZIP_SENTINEL,
    zipDateStamp: resolveZipDateStamp(options.zipDate),
    compressionLevel: Number.isInteger(options.compressionLevel) ? options.compressionLevel : 6,
    layoutName: "OPF_CANVAS",
    dimensions,
    theme,
    colorScheme,
    // The background as core's settings tell it apart (`type`), undefined for none.
    backgroundDefinition: definition,
    fonts,
    // The color roles a ColorRef names (primary, secondary, accent, background, surface, text, textSecondary, hyperlink).
    roles,
    colors: {
      background,
      text: textColor,
      mutedText: normalizeHex(roles.textSecondary),
      // The primary color, which the exporter draws accent fills (table headers, tag, media badge) in. The `accent` ColorRef role is roles.accent.
      accent: normalizeHex(roles.primary),
      surface: normalizeHex(roles.surface),
      border: normalizeHex(roles.border)
    },
    variables
  };
}

function exportColor(entry, context, fallback) {
  return resolveExportColor(entry, colorContext(context, fallback));
}

function exportTextColor(entry, context, fallback, ground) {
  return resolveExportColor(entry, textColorContext(context, fallback, ground));
}

// The package writer's color for a document color reference: a theme scheme value when the
// reference names a scheme slot or role that the deck theme holds exactly,
// otherwise the resolved literal RRGGBB. Alpha stays in the caller's transparency.
function nativeColor(reference, hex, context, fallback) {
  if (fallback !== undefined && (reference === undefined || reference === null || reference === '')) return pptxColor(fallback);
  const value = schemeColorValue(reference, hex, context, {vendor: true});
  if (value) return value;
  // The package writer cannot write hlink or folHlink: a reserved literal stands in and
  // is rewritten to the scheme color in the finished slide part.
  const link = schemeColorValue(reference, hex, context);
  return (link && context.linkSentinels?.[link]) ?? normalizeHex(hex);
}

// FF-59: the slide tag is the eyebrow label. It is written in the deck primary color, the scheme accent1 slot the
// preview draws it from: a:schemeClr accent1 where the deck theme holds that exact color, the literal otherwise.
// FF-61: unless that primary is under 4.5:1 (WCAG 2.x) against the slide background, in which case the tag takes the
// slide text color, the value the title and body text get (the scheme text slot where the theme holds it). opf-render
// applies the same rule with the same arithmetic (test/tag-colour.mjs in both repositories pins the same color pairs).
const TAG_MIN_CONTRAST = 4.5;
function relativeLuminance(hex) {
  const [red, green, blue] = [0, 2, 4].map(offset => {
    const value = Number.parseInt(normalizeHex(hex).slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}
function contrastRatio(first, second) {
  const a = relativeLuminance(first), b = relativeLuminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
// The tag's color as a literal (the one tagColor writes, resolved).
function tagHex(context) {
  return contrastRatio(context.colors.accent, context.colors.background) < TAG_MIN_CONTRAST ? context.colors.text : context.colors.accent;
}
// FR-13: the slide tag's own color: design.tag.color (a scheme slot or role where the deck theme holds it, the literal otherwise),
// else the primary with its contrast fallback (tagColor). slideTagHex is its literal.
// OPF 0.38 (F5): the tag chip's fill and the tag's text color on it (core geometry.tagChip), as the preview resolves them (render
// tagChipColors): the chip's own fill, else the primary; its own color, else design.tag.color where it reads 4.5:1 on the fill, else the
// scheme's light or dark color that reads better there (core readableSchemeColor). Native scheme colors where the reference names one.
function tagChipColors(context) {
  const chip = context.tagChip;
  if (!chip) return undefined;
  const primary = normalizeHex(context.colors.accent);
  const fillHex = chip.fill === undefined ? primary : normalizeHex(exportColor(chip.fill, context, primary));
  const fill = nativeColor(chip.fill === undefined ? 'primary' : chip.fill, fillHex, context);
  if (chip.color !== undefined) {
    const textHex = normalizeHex(exportTextColor(chip.color, context, normalizeHex(context.colors.text), fillHex));
    return {fill, fillHex, text: nativeColor(chip.color, textHex, context), textHex};
  }
  const scheme = context.roles ? normalizeHex(readableSchemeColor(`#${fillHex}`, context.roles).hex) : 'FFFFFF', own = context.tagLook?.color;
  if (own === undefined) return {fill, fillHex, text: scheme, textHex: scheme};
  const ownHex = normalizeHex(exportTextColor(own, context, scheme, fillHex)), textHex = normalizeHex(textColorForFill(`#${fillHex}`, `#${ownHex}`, `#${scheme}`));
  return {fill, fillHex, text: textHex === ownHex ? nativeColor(own, ownHex, context) : textHex, textHex};
}
function slideTagHex(context) {
  const chip = tagChipColors(context);
  if (chip) return chip.textHex;
  const own = context.tagLook?.color;
  return own === undefined ? tagHex(context) : normalizeHex(exportTextColor(own, context, tagHex(context)));
}
function slideTagColor(context) {
  const chip = tagChipColors(context);
  if (chip) return chip.text;
  const own = context.tagLook?.color;
  return own === undefined ? tagColor(context) : nativeColor(own, slideTagHex(context), context);
}
// OPF 0.38: a title's or subtitle's own color (design.title.color, design.titleSlide.title.color on a title slide, design.subtitle.color: core's
// SlideComposition.design.title and .subtitle), else the text color. headingHex is its literal, undefined without one.
function headingHex(context, field) {
  const own = field === 'title' || field === 'subtitle' ? context.headingLooks?.[field]?.color : undefined;
  return own === undefined ? undefined : normalizeHex(exportTextColor(own, context, context.colors.text));
}
// FR-18: the header's or footer's own color (design.footer.color, design.header.color: core's part.color), else the muted text color.
// A scheme slot or role the deck theme holds is written as that scheme color, as a title's is.
function furnitureColor(part, context) {
  if (part.color === undefined) return context.mutedColor;
  return nativeColor(part.color, normalizeHex(exportTextColor(part.color, context, context.colors.mutedText)), context);
}
function headingColor(context, field) {
  const own = field === 'title' || field === 'subtitle' ? context.headingLooks?.[field]?.color : undefined;
  return own === undefined ? context.textColor : nativeColor(own, headingHex(context, field), context);
}

// The defaults a rich heading or quote body is exported with on every run (weight, color, size, family). The tag records them so that
// import can tell the heading's own look from run formatting the author chose.
function richBase(fit, style, color) {
  const font = nativeFontOptions(style);
  return {bold: font.bold === true, color: `#${normalizeHex(color)}`, fontSize: Math.round(fit.fontSize * .75 * 100) / 100, fontFamily: font.fontFace};
}

function tagColor(context) {
  if (contrastRatio(context.colors.accent, context.colors.background) < TAG_MIN_CONTRAST) return context.textColor;
  return nativeColor('primary', context.colors.accent, context);
}
// LH-50: a label core draws as an eyebrow (item.eyebrow) takes the tag's color on its backdrop: the card's fill when it is on one.
function eyebrowColor(context) {
  const backdrop = context.cardFill ? normalizeHex(context.cardFill) : context.colors.background;
  if (contrastRatio(context.colors.accent, backdrop) < TAG_MIN_CONTRAST) return context.textColor;
  return nativeColor('primary', context.colors.accent, context);
}
// LH-133: the literal of eyebrowColor (a glossary's term, an accent rule), for the run look import compares with and for line shapes.
function eyebrowHex(context) {
  const backdrop = context.cardFill ? normalizeHex(context.cardFill) : context.colors.background;
  return contrastRatio(context.colors.accent, backdrop) < TAG_MIN_CONTRAST ? context.colors.text : context.colors.accent;
}
const sameBox = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

// A link run with no color of its own is written in the theme hyperlink color (a:schemeClr hlink where the deck theme
// holds that exact color, else the literal), underlined by PowerPoint, as the preview draws it. A run color is kept.
function linkColor(run, color, context) {
  const link = exportHyperlink(run?.link, context) !== undefined;
  if (!link || !(run.color === undefined || run.color === null || run.color === '')) return color;
  return nativeColor('hyperlink', normalizeHex(context.roles.hyperlink), context);
}

// FF-24c: two literals no document color uses stand in for hlink and folHlink
// (see nativeColor). When the document uses every candidate, those colors stay literal.
const LINK_SENTINELS = [['FE01A0', 'FE01A1'], ['FE02B0', 'FE02B1'], ['FE03C0', 'FE03C1']];
function linkSentinels(presentation) {
  const text = JSON.stringify(presentation).toUpperCase();
  const pair = LINK_SENTINELS.find(hexes => hexes.every(hex => !text.includes(hex)));
  return pair ? {hlink: pair[0], folHlink: pair[1]} : {};
}

function writeLinkSentinels(xml, sentinels) {
  const values = Object.entries(sentinels ?? {});
  if (!values.length) return xml;
  return xml.replace(/<a:srgbClr val="([0-9A-F]{6})"(\/>|>[\s\S]*?<\/a:srgbClr>)/g, (node, hex, rest) => {
    const link = values.find(([, value]) => value === hex)?.[0];
    return link ? `<a:schemeClr val="${link}"${rest.replace(/<\/a:srgbClr>$/, '</a:schemeClr>')}` : node;
  });
}

// LH-96: the color map of a template's layout variant, as clrMap attributes: the roles of a slide that only names the layout (core's
// resolved.layoutVariant is set where the layout names a variant and the deck draws no fixed background, LH-103). Undefined where the
// layout has none or its map is the master's, so the layout stays as it was.
function layoutColorMap(presentation, template, context, options) {
  const {resolved} = coreContext({...presentation, slides: [{layout: template.reference}]}, 0, {...options, textMeasurement: undefined});
  const attributes = resolved.layoutVariant && resolved.roles?.map ? clrMapAttributes(resolved.roles.map) : undefined;
  return attributes && JSON.stringify(attributes) !== JSON.stringify(context.clrMap) ? attributes : undefined;
}

// RR-96: the master's clrMap from the deck variant's map (core clrMapAttributes: bg1, tx1, bg2, tx2, the six accents and the two link slots).
function writeColorMap(xml, attributes) {
  return xml.replace(/<p:clrMap\b[^>]*\/>/, `<p:clrMap${Object.entries(attributes).map(([role, slot]) => ` ${role}="${slot}"`).join('')}/>`);
}

// The package writer's color option: a scheme value it can emit (tx1, bg2, ...) or RRGGBB.
function pptxColor(value) {
  return /^(?:tx[12]|bg[12]|accent[1-6])$/.test(value) ? value : normalizeHex(value);
}

// FR-12: a core IconPaint (a list marker's or a chip's color) as DrawingML color XML: the theme slot it names where the theme holds it
// (with core's saturation and luminance transforms), else the literal color (iconColor of src/icons.js).
function paintXml(paint, context) {
  const value = iconColor(paint, context);
  if (typeof value === 'string') return solidColorXml(value);
  return `<a:schemeClr val="${value.baseColor}">${value.satMod !== undefined ? `<a:satMod val="${Math.round(value.satMod * 1000)}"/>` : ''}${value.lumMod !== undefined ? `<a:lumMod val="${Math.round(value.lumMod * 1000)}"/>` : ''}${value.lumOff !== undefined ? `<a:lumOff val="${Math.round(value.lumOff * 1000)}"/>` : ''}</a:schemeClr>`;
}

// Deck-level background for the slide master, so slides added in PowerPoint match. The written layout already uses bg1, so a theme
// background on another slot (dark themes, light2, accents) changes the master, and so does a fixed background (LH-139): a hex color, a
// gradient or a pattern is the same native fill the slides write (a slide's own background still overrides it), and a picture is a picture
// fill of the media a slide of the deck embeds (`image`, completed at packaging by masterPictureBackground). The layouts then inherit the
// master's background; a layout variant (LH-01) writes its own bg1 background after this pass and stays per layout.
// opf#1418: with backgroundOpacity "mixed" a see-through background is written as the color it shows on white.
function slideBackgroundFill(definition, slideContext, mix, fixed) {
  if (definition === undefined) return null;
  const write = named => nativeBackgroundFill(definition, {width: slideContext.dimensions.widthInches, height: slideContext.dimensions.heightInches},
    slideContext.colors.background, slideContext.colors.text, (reference, hex) => named ? schemeColorValue(reference, hex, slideContext) : undefined,
    reference => resolveBackgroundColorRef(reference, slideContext.colorScheme, slideContext.variables));
  // The slide's background color is a see-through one already laid on its ground, so the color itself is looked up.
  const fill = ((definition?.opacity ?? 1) < 1 ? undefined : schemeBackgroundFill(definition, slideContext)) ?? write(true);
  // opf#2065: PowerPoint lays a see-through background on white. On a slide that names a dark variant it lies on the variant's color, so the
  // finished color is written.
  const ground = slideContext.roles?.ground ?? '#FFFFFF';
  if (!(mix || ground.toUpperCase() !== '#FFFFFF') || !fill?.includes('<a:alpha ')) return fill;
  const finished = opaqueBackgroundFill(write(false), ground);
  // A mix is no theme color: it stays the color it is, whatever scheme color it comes near.
  for (const [, hex] of finished.matchAll(/<a:srgbClr val="([\dA-F]{6})"/gi)) fixed?.add(hex.toUpperCase());
  return finished;
}

function masterBackground(context) {
  const deck = {...context, schemeOverride: false}, definition = deck.backgroundDefinition;
  const text = defaultTextSchemeValues(deck).text ?? normalizeHex(context.colors.text);
  if (definition?.type === 'image') return {fill: undefined, image: true, text};
  if (definition?.type === 'solid' && (definition.opacity ?? 1) < 1 && !String(definition.color).startsWith('#')) return null;
  const value = schemeBackgroundValue(definition, deck);
  if (value === 'bg1' || definition === undefined) return null;
  if (value) {
    const fill = schemeBackgroundFill(definition, deck);
    return !fill || fill.includes('<a:alpha') ? null : {fill, text};
  }
  const fill = slideBackgroundFill(definition, deck, context.mixBackgrounds);
  return fill ? {fill, text} : null;
}

// LH-139: the picture fill of the master for a deck whose background is a picture (masterBackground `image`). It reuses the media the first slide
// that draws the deck's picture embeds (its native background fill, or the full-slide picture of one with alt text), related to the master too,
// with the same fit, focus, opacity and recolor. A deck whose picture no slide drew (it could not be read) keeps the master as it was.
function masterPictureBackground(entries, context, imageMetadata) {
  const wanted = context.masterBackground, picture = context.masterPicture;
  if (!wanted?.image) return;
  context.masterBackground = null;
  const master = 'ppt/slideMasters/slideMaster1.xml', rels = 'ppt/slideMasters/_rels/slideMaster1.xml.rels';
  if (!picture || !entries[master] || !entries[rels]) return;
  const xml = decodeText(entries[picture.part]);
  const shape = picture.name ? xml.match(/<p:pic>[\s\S]*?<\/p:pic>/g)?.find(pic => pic.match(/<p:cNvPr\b[^>]*\bname="([^"]*)"/)?.[1] === picture.name) : xml.match(/<p:bg>[\s\S]*?<\/p:bg>/)?.[0];
  const embed = shape?.match(/<a:blip\b[^>]*r:embed="([^"]+)"/)?.[1];
  const target = embed && parseRelationships(entries, picture.part).get(embed)?.path, metadata = target && imageMetadata.get(target);
  if (!metadata) return;
  const relsXml = decodeText(entries[rels]);
  const id = `rId${Math.max(0, ...[...relsXml.matchAll(/\bId="rId(\d+)"/g)].map(match => Number(match[1]))) + 1}`;
  entries[rels] = encodeText(relsXml.replace('</Relationships>', `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../${target.slice('ppt/'.length)}"/></Relationships>`));
  context.masterBackground = {fill: nativeImageBackgroundFill(id, metadata, {...picture.fit, fitImage}), text: wanted.text};
}

// The theme part carries the deck-level scheme (slide overrides stay literal)
// and, for a theme reference that resolves (embedded or in a registered catalog), that theme's name, which import
// recovery matches against the registered catalogs (FF-24). Without an authored theme,
// brand the generated theme: PowerPoint uses it for the Home > Layout category.
function exportTheme(presentation, context, options) {
  const reference = presentation.design?.theme;
  const theme = typeof reference === "string" ? resolveReference(presentation, "themes", reference, {catalogs: options.catalogs}) : undefined;
  const scheme = context.colorScheme;
  return {
    themeColors: themeSlotColors(scheme),
    schemeName: scheme.name ?? scheme.id ?? "OpenPresentation",
    themeName: theme ? theme.record.name ?? theme.id : "pptx.gallery"
  };
}

// FF-24 recovery against the host's registered catalogs (FA-23). Only the first registered catalog, the host default, can be
// named by a bare id in a document that declares no catalogs, so only its records are matched: an exact match imports as
// that bare id. Everything else (no catalog registered, a scheme from another registered catalog, no exact match) imports
// as an inline color scheme, and no theme id is recovered.
function hostDefaultRecords(kind, catalogs) {
  return catalogRecords({}, kind, {catalogs: catalogs ?? []}).filter(entry => entry.group === "default").map(entry => ({...entry.record, id: entry.id}));
}

function importThemeDesign(entries, presentationRoot, presentationRels, catalogs) {
  const diagnostics = [], design = {};
  const report = (code, path, message) => diagnostics.push({code, path, message});
  // RR-96: the first slide master's clrMap is the deck's variant (a dark deck is bg1 on dk1 and tx1 on lt1), as design.variant: the background slot
  // alone, or {background, accents} when the map re-points the accents. The default map is `light1` (I1: a light deck whose theme or scheme
  // would otherwise resolve dark came back dark); dropImpliedVariants removes it again where the imported design gives that map anyway.
  const masterId = asArray(presentationRoot?.["p:sldMasterIdLst"]?.["p:sldMasterId"]).map(node => node?.["r:id"]).find(id => presentationRels.get(id)?.type?.endsWith("/slideMaster"));
  const masterPart = masterId ? presentationRels.get(masterId).path : undefined;
  const masterMap = masterPart && entries[masterPart] ? parseOptionalXml(entries, masterPart)?.["p:sldMaster"]?.["p:clrMap"] : undefined;
  if (masterMap) {
    const mapped = variantFromColorMap(masterMap, {explicit: true});
    if (mapped.variant) design.variant = mapped.variant;
    else if (mapped.unsupported) report("unsupported-color-map", "design.variant", "The slide master's color map is not a variant OPF can name (a background and text on the light and dark slots, with an accent order that is a permutation of accent1 to accent6), so design.variant was not imported.");
  }
  const themePath = presentationThemePath(presentationRoot, presentationRels, path => parseRelationships(entries, path), entries);
  const theme = themePath ? parseOptionalXml(entries, themePath)?.["a:theme"] : undefined;
  const elements = theme?.["a:themeElements"];
  const clrScheme = elements?.["a:clrScheme"];
  if (!clrScheme || Array.isArray(clrScheme)) {
    report("unsupported-theme-colors", "design.colorScheme", "The PPTX has no readable theme color scheme, so design.colorScheme was not imported.");
    return {design, diagnostics};
  }
  const {colors, unreadable} = readThemeSlotColors(clrScheme);
  const records = hostDefaultRecords("colorSchemes", catalogs);
  if (Object.keys(colors).length) design.colorScheme = recoverColorScheme({colors, unreadable, name: scalarText(clrScheme.name)}, records).value;
  if (unreadable.length) report("unsupported-theme-colors", "design.colorScheme", `Theme color slot(s) ${unreadable.join(", ")} do not resolve to an opaque sRGB color and were not imported.`);
  const latin = font => scalarText(elements?.["a:fontScheme"]?.[font]?.["a:latin"]?.typeface);
  // A theme's own color and font scheme references resolve in the theme's group first (core resolveReference).
  const themeReference = (kind, reference) => {
    const id = referenceId(reference);
    const found = id ? resolveReference({}, kind, id, {catalogs: catalogs ?? [], group: "default"}) : undefined;
    return found ? {...found.record, ...(isPlainObject(reference) ? reference : {})} : null;
  };
  const recoveredTheme = recoverTheme({themeName: scalarText(theme?.name), colors, majorFont: latin("a:majorFont"), minorFont: latin("a:minorFont")}, {
    themes: hostDefaultRecords("themes", catalogs),
    colorScheme: record => themeReference("colorSchemes", record.colorScheme),
    fontFamilies: record => {
      const scheme = themeReference("fontSchemes", record.fontScheme);
      return scheme ? resolveFontFamilies(scheme) : null;
    }
  });
  if (recoveredTheme.unverified) report("theme-unverified", "design.theme", `The native theme has the name of OPF catalog theme '${recoveredTheme.unverified}', but neither its color scheme nor its heading/body fonts match that theme, so design.theme was not set.`);
  return {design: recoveredTheme.id ? {theme: recoveredTheme.id, ...design} : design, diagnostics, colors};
}

// What the package says about the deck itself: its size, its file properties and the theme's fonts.
function packageProperties(presentation, context) {
  // RR-105 (#1290): File > Info > Company is the deck's primary organization (role 'primary', else the first, as a logo
  // reference picks it), not a fixed name; a deck with no organization name writes no Company.
  const organizations = asArray(presentation.organization).filter(isPlainObject);
  const company = (organizations.find(item => item.role === "primary") ?? organizations[0])?.name;
  return {
    width: context.dimensions.widthInches,
    height: context.dimensions.heightInches,
    author: normalizeAuthor(presentation.author) ?? DEFAULT_AUTHOR,
    // RR-105 (#1290): the embedded chart workbooks name the deck's author, else the application.
    workbookAuthor: normalizeAuthor(presentation.author) || undefined,
    timestamp: context.timestamp,
    company: typeof company === "string" ? company : "",
    subject: presentation.description ?? "",
    title: presentation.name ?? presentation.filename ?? "OPF Presentation",
    // RR-105 (#1290): File > Info > Tags and Language. Tags join with "; " (import splits on ";"); the language is the BCP-47 tag
    // of an authored language only, so an unstated language stays the engine's default and is not written.
    keywords: Array.isArray(presentation.keywords) ? presentation.keywords.filter(word => typeof word === "string" && word.trim()).join("; ") : "",
    language: typeof presentation.language === "string" ? presentation.language : typeof presentation.language?.bcp47 === "string" ? presentation.language.bcp47 : "",
    headingFont: context.fonts.heading,
    bodyFont: context.fonts.body
  };
}

// Requests are already resolved through the chosen/safe measurement wrappers. One export never prepares the same request twice.
async function prepareNativeMeasurements(presentation, options, requests) {
  const key = ({text, style}) => JSON.stringify([text, style.fontFamily, style.fontWeight ?? 400, !!style.italic]);
  const pending = requests.filter(request => !options.nativeMeasurementRequests.has(key(request)));
  if (!pending.length) return;
  await options.fonts.ensure(withEquations(presentation), {renderOptions: {catalogs: options.catalogs, ...(options.date ? {date: options.date} : {})}, preserveChosenFamilies: true, ...(options.safeTypeface ? {mapFamily: options.safeTypeface} : {}), measurementRequests: pending});
  for (const request of pending) options.nativeMeasurementRequests.add(key(request));
}

// opf#1307, opf#1328: an icon that does not resolve (no such set or name, a set the caller registered no catalog for, a file nobody read) is
// missing from the file, so the export says so; core already reports the icons it had no room for (`icon-dropped`). Both kinds are recorded.
function reportUndrawnIcons(geometry, presentation, slide, slideIndex, context, options) {
  const path = `slides.${slideIndex}`, undrawn = new Set(geometry.diagnostics.filter(entry => entry.code === 'icon-dropped').map(entry => entry.path.replace(/\.icon\.name$/, '.icon')));
  for (const {path: iconPath, value} of documentIcons(slide)) {
    if (parseIconReference(value)?.kind === 'logo' || resolveIcon(presentation, value).ok) continue;
    const at = path + iconPath.slice('slide'.length), found = resolveIcon(presentation, value, {catalogs: options.catalogs});
    undrawn.add(at.replace(/\.icon\.name$/, '.icon'));
    options.onDiagnostic?.({code: found.code ?? 'icon-unloaded', path: at, message: `The icon is not drawn. ${found.message ?? `${value} is not loaded.`}`});
  }
  if (undrawn.size) recordUndrawnIcons(context.documentProvenance, slide, slideIndex, iconPath => undrawn.has(`${path}.${iconPath}`));
}

async function addSlide(pptx, presentation, authoredSlide, slideIndex, context, options) {
  options = {...options, textMeasurement: slideTextMeasurement(presentation, slideIndex, options)};
  const slide = pptx.addSlide();
  const slideContext = exportSlideContext(presentation, slideIndex, context, options);
  // FA-31: the slide is composed and drawn with its slide-scoped variables substituted ({{slide.number}}, {{slide.section}},
  // {{deck.slideCount}} for this position in the exported deck, in body text as fixed text). The authored slide still holds the
  // tokens: header and footer text is substituted by core's furniture layout (a slide number stays a native field), and the
  // furniture manifest records the authored text.
  const opfSlide = slideContext.core.slide;
  const { widthInches, heightInches } = slideContext.dimensions;
  // A slide with no layout, or one whose layout resolves nowhere, is composed with no layout record (automatic composition),
  // as in the preview; core reports the reference as unresolved-reference.
  // Core's resolved options (canvas, layout, families, alignment, content box, darkBackground), with the exporter's own additions:
  // the families after the measurement provider's resolution of the chosen family and the raster padding. Core formats socials
  // handles from its own SOCIAL_PLATFORMS vocabulary.
  const composeOptions = { ...slideContext.core.options, fontFamilies: slideContext.composeFonts, textRasterPadding:options.textRasterPadding, ...(typeof options.pictureLuminance === "function" ? {pictureLuminance: options.pictureLuminance} : {}), ...(typeof options.pictureSizes === "function" ? {pictureSizes: options.pictureSizes} : {}) };
  // Core resolves every shared design key once (slide design, deck design, then the layout record's design): the text alignment of
  // each item (item.alignment), and each image item's own fit and treatment (item.image).
  const composed = composeSlide(opfSlide, composeOptions);
  // OPF 0.40 design.title.hidden: the heading group core composed off the slide is written there, as the slide's title: it names the slide in
  // the outline, in navigation and for a screen reader, and no program draws it (LibreOffice draws a placeholder marked hidden).
  const geometry = composed.hiddenHeadings ? {...composed, items: [...composed.hiddenHeadings, ...composed.items]} : composed;
  if (slideIndex === 0) context.firstSlideOptions = composeOptions;
  // RR-81: a list core broke into columns (listColumns) is drawn as one measured list whose lines sit in their columns: each line
  // is its own shape at core's geometry, as in every list, and line names, numbering and provenance run across the columns.
  // Core's item.text is the whole list (every entry at its column's position); the lines are taken from listColumns, which replace
  // the entries rather than add to them, so each entry is drawn once.
  for (const item of geometry.items) if (item.listColumns?.length > 1 && item.text?.listEntries) item.text = {...item.text, listEntries: item.listColumns.flatMap(column => column.text?.listEntries ?? [])};
  // RR-81: a slide on a 0.19 template uses that template's native slide layout (src/template-layouts.js), whose placeholders
  // core composes with this slide's options (canvas, the deck's header and footer, direction) and its placed-image bands.
  let template = slideTemplate(slideContext.core);
  // LH-91: a slide recomposed at the readability floor (LH-83, geometry.recomposed) is drawn as the automatic grid and has no
  // regions, so its native body is planned as an automatic slide's is. It keeps its template's slide layout (the layout tag is
  // what import reads the slide's layout from), in a variant whose Body placeholder sits at the recomposed body's box.
  const recomposed = template !== undefined && geometry.recomposed !== undefined;
  const automatic = opfSlide.layout === undefined || recomposed;
  // Native wrap measures an undrawn base alphabet after the ordinary SVG demand analysis.
  // Collect at the planner's actual request boundary; prepare asynchronously before its unchanged synchronous plan.
  if (options.bodyText === 'native' && options.fonts?.registry?.fontNames && options.fonts?.ensure) {
    const measurementRequests = [];
    planNativeBody(opfSlide, geometry, {automatic, textMeasurement: options.textMeasurement, collectMeasurement: request => measurementRequests.push(request)});
    await prepareNativeMeasurements(presentation, options, measurementRequests);
  }
  const nativeBody = options.bodyText === 'native' ? planNativeBody(opfSlide, geometry, {automatic, report: options.onDiagnostic, textMeasurement: options.textMeasurement}) : undefined;
  if (template && nativeBody) template = recomposed
    ? {...template, key: `${template.key}\u0000recomposed-native-body`, recomposedBody: {box: nativeBody.box, anchor: nativeBody.anchor, style: {...nativeBody.item.textStyle, fontSize: nativeBody.item.text.fontSize, alignment: nativeBody.item.alignment}}}
    : {...template, key: `${template.key}\u0000native-body:${nativeBody.region}`, nativeBodyRegion: nativeBody.region};
  if (template) context.templateSlides[slideIndex] = {template, areaOptions: {...composeOptions, placements: placedImageBands(opfSlide)}};
  else if (automatic) context.automaticSlides[slideIndex] = {areaOptions: composeOptions, title: composed.items.find(item => item.field === 'title'), ...(nativeBody ? {nativeBody} : {})};
  // The default footer band (date left, text center, number right): where a footer added natively lands (RR-11).
  if (slideIndex === 0) context.defaultFooterOptions = composeOptions;
  slideContext.zoneBand = zoneBands(composeOptions);
  slide.background = { color: slideContext.colors.background };
  // An image background is core's geometry.backgroundImage (slide, deck, then theme background); every other kind is the
  // effective design or theme background definition.
  const backgroundDefinition = geometry.backgroundImage ? undefined : slideContext.backgroundDefinition;
  const backgroundPath = `${opfSlide.design?.background !== undefined ? `slides.${slideIndex}.` : ''}design.background`;
  const backgroundFill = slideBackgroundFill(backgroundDefinition, slideContext, context.mixBackgrounds, context.slideSchemeColors[slideIndex]?.fixed);
  if (backgroundFill) context.backgroundFills.set(`ppt/slides/slide${slideIndex + 1}.xml`, backgroundFill);
  if (backgroundDefinition?.type === 'pattern' && !nativePatternPreset(backgroundDefinition.pattern?.preset)) {
    options.onDiagnostic?.({code: 'unsupported-pattern', path: `${backgroundPath}.pattern.preset`, message: `Pattern ${backgroundDefinition.pattern?.preset} has no DrawingML preset; only its background color was exported.`});
  } else if (backgroundDefinition?.type === 'pattern' && nativePatternPreset(backgroundDefinition.pattern?.preset) !== backgroundDefinition.pattern?.preset) {
    // LH-29: an engine-defined preset the preview draws itself exports as its closest DrawingML preset.
    const preset = backgroundDefinition.pattern.preset, native = nativePatternPreset(preset);
    options.onDiagnostic?.({code: 'export-lossy', feature: 'pattern-preset', path: `${backgroundPath}.pattern.preset`, message: `Pattern ${preset} has no DrawingML preset and exports as the closest one, ${native}, whose marks can differ in size and spacing from the preview.`});
  }
  slide.color = slideContext.textColor;
  // FR-13: design.tag as core resolved it (slide, deck, theme, layout record); its color is the tag's, the other fields are in the tag's textStyle.
  slideContext.tagLook = geometry.design?.tag;
  slideContext.tagChip = geometry.tagChip;
  slideContext.headingLooks = {title: geometry.design?.title, subtitle: geometry.design?.subtitle};
  reportWeightLoss(geometry, context, options);
  if (opfSlide.hidden === true) slide.hidden = true;

  for (const diagnostic of geometry.diagnostics) options.onDiagnostic?.(diagnostic);
  // The content topology (groups, regions, root form, block ids) with the leaf boxes this geometry draws.
  const nativePlans = nativeBody ? [nativeBody, ...nativeBody.others] : [];
  recordContentTopology(context.documentProvenance, opfSlide, slideIndex, nativeBody ? geometry.items.map(item => { const plan = nativePlans.find(plan => plan.item === item); return plan ? {...item, box: plan.box, text: undefined} : item; }) : geometry.items);
  recordOverlays(context.documentProvenance, authoredSlide, slideIndex);
  recordEntryIds(context.documentProvenance, opfSlide, slideIndex);
  reportUndrawnIcons(geometry, presentation, opfSlide, slideIndex, context, options);
  // Paint order, as in the preview (FA-22 contract): canvas color, the background picture and its overlay, design.watermark,
  // the logo, then the items in core's order: the headings, the placed image blocks at their bands, then the flowed body.
  if (geometry.backgroundImage) await addBackgroundImage(slide, presentation, geometry.backgroundImage, slideIndex, slideContext, context, options);
  // opf#1783: core's automatic scrims over a gradient no chart text reads on.
  addScrims(slide, geometry.backgroundScrims, scrimName(`slides.${slideIndex}`), slideIndex, context);
  // RR-34: a captioned image's caption band follows its picture as tagged text boxes linked to the picture by name.
  const drawImage = async (item, itemContext) => {
    const name = await addImageItem(slide, presentation, item, slideIndex, itemContext, options);
    if (item.caption) addCaption(slide, item, name, itemContext, exportHelpers, (code, message) => new OPFPptxError(code, message, {path: item.caption.path}));
  };
  // FR-24: a picture of the overlay.
  const overlayPicture = entry => addOverlayPicture(slide, presentation, entry, slideIndex, slideContext, options);
  // LH-14: a multicolor icon is an SVG picture with its PNG fallback, contained in the chip's square at the SVG's own aspect, as an SVG image block is.
  const iconPicture = async (icon, box, name) => {
    const aspect = icon.picture.width / icon.picture.height, w = aspect >= 1 ? box.w : box.h * aspect, h = aspect >= 1 ? box.w / aspect : box.h;
    const area = {x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h}, outcome = {box: area};
    const resolved = await resolveSvgImage(encodeText(icon.picture.svg), options, icon.path, outcome);
    if (!resolved) return false;
    if (outcome.svg) context.svgPictures.set(name, outcome.svg);
    slide.addImage({...resolved, objectName: name, ...area, altText: ''});
    return true;
  };
  // FR-12: an icon's tag carries the looks of its levels as authored (iconChipLevels) for the import, and the icon as written (OPF 0.38: its
  // object form { name, color, size, chip }, writtenIcon).
  const withChips = icon => { const looks = iconChipLevels(authoredSlide, slideIndex, icon.path), written = writtenIcon(authoredSlide, slideIndex, icon.path); return looks || written ? {...icon, ...(looks ? {looks} : {}), ...(written ? {written} : {})} : icon; };
  // FR-26: design.decoration, on the background and below everything else. Every slide draws it and liftMasterFurniture then writes it once.
  await addOverlayShapes(slide, {overlayShapes: decorationOf(geometry, slideIndex)}, slideIndex, slideContext, context, 'back', iconPicture, overlayPicture);
  await addWatermark(slide, presentation, opfSlide, slideIndex, slideContext, context, options, geometry.surface !== undefined);
  // Cover and section slides: the deck logo core composed at the top-left of the free area, after the watermark and before content.
  if (geometry.logo) await addLogo(slide, presentation, geometry.logo, slideIndex, slideContext, context, options);
  // SH-04: the back layer of the overlay, after the background, watermark and logo and before every content shape, as the preview draws it.
  await addOverlayShapes(slide, geometry, slideIndex, slideContext, context, 'back', iconPicture, overlayPicture);
  const emphasisContext = geometry.emphasis ? emphasisExportContext(slideContext, emphasisSurface(slideContext.colorScheme, slideContext.roles)) : undefined;
  let emphasisDrawn = false, previousFrame;
  // FR-14: the authored surfaces of blocks, groups and regions (core geometry.blockSurfaces, outer first), each drawn under the first item on
  // it with every outer surface not drawn yet, as the preview draws them: a preset as a card frame (`card` in the card neutrals, `emphasis`
  // in the emphasis fill), a SurfaceStyle as its native shape (a shape block's p:sp) and picture (p:pic) with the scrim as a p:sp above it.
  // Each is tagged OPF_SURFACE_V1 (src/surface-provenance.js), so import reads it as the drawing of its block's surface, not content. Items on
  // a surface are colored with core blockSurfaceLayers (literal, as card text is): a surface on another is read over that one, and one with
  // no fill keeps the colors of what it lies on (the outer surface's, else the slide's).
  const blockSurfaces = geometry.blockSurfaces ?? [];
  // FR-20 (owner, 2026-12-19): a chart on a surface carries what it stands on (every color of its gradient, pattern, translucent fill or
  // scrim, or 'unmeasurable' for a picture), which colorContrast: adjust shades an authored color against, as the preview does.
  const surfaceLayers = blockSurfaceLayers(slideContext.colorScheme, slideContext.roles, blockSurfaces, slideContext.variables);
  const surfaceContexts = surfaceLayers.map(({ on }) => on ? emphasisExportContext(slideContext, on) : undefined);
  // FR-20 (release lead, 2026-12-19): every color of the slide background a chart on the slide stands on (core slideChartBackdrop).
  const slideChartText = slideChartBackdrop(slideChartPaint(geometry, slideContext));
  // The theme colors the surfaces' items use that the slide's map does not reach are written as that theme color on this slide's part.
  const schemeEntry = context.slideSchemeColors[slideIndex];
  // So is the text on a hierarchy's front cards, which are light1 on every background.
  const cardText = geometry.arrangements?.some(entry => entry.kind === 'hierarchy') ? [{roles: {text: exportPaint(slideContext).cardText.hex}}] : [];
  if (schemeEntry) context.surfaceSchemeColors[slideIndex] = surfaceSchemeColors(schemeEntry.table, [emphasisContext, ...surfaceContexts, ...cardText], slideContext.colorScheme);
  const usedSurfaces = new Set(geometry.items.map(item => item.blockSurface).filter(index => index !== undefined));
  let surfacesDrawn = 0;
  // A surface no item is on is drawn first, under the sequences; one with items on it holds its sequences as a card does (drawFramedSteps).
  const drawSurface = async index => { await addBlockSurface(slide, presentation, blockSurfaces[index], surfaceContexts[index], slideIndex, slideContext, context, options, {widthInches, heightInches}); if (usedSurfaces.has(index)) drawFramedSteps(blockSurfaces[index].box); };
  // LH-07: core's step badges, connectors and flows, under the text they number (src/step-badges.js). DD-26: a sequence whose badges sit
  // on a card, on the emphasis surface or on an authored surface with items on it (FR-14) draws its connector, badges and arrows right
  // after that frame (stepFrames, drawFramedSteps), so the frame does not cover them, as the preview draws them.
  const stepContext = {...slideContext, stepNumeral: tagColor(slideContext)}, framedSteps = stepFrames(geometry.steps, [...(geometry.emphasis ? [geometry.emphasis.box] : []), ...geometry.items.flatMap(item => item.frameBox && item.blockSurface === undefined ? [item.frameBox] : []), ...blockSurfaces.filter((_, index) => usedSurfaces.has(index)).map(entry => entry.box)]);
  const drawFramedSteps = frame => { for (const [sequence, held] of framedSteps) if (sameBox(held, frame)) { framedSteps.delete(sequence); addStepMarks(slide, geometry.steps, sequence, stepContext, context.stepTags, geometry.direction === 'rtl'); } };
  for (const [index] of blockSurfaces.entries()) if (!usedSurfaces.has(index)) await drawSurface(index);
  addSteps(slide, geometry.steps, stepContext, context.stepTags, geometry.direction === 'rtl', new Map(framedSteps));
  // SH-09: core's pyramids and matrices, under their entries: live SmartArt (the entries are its nodes) or native shapes (src/smart-art.js).
  // SH-16: each live frame's fallback picture is cut from this slide's preview, drawn once.
  let preview;
  const liveArrangements = await addArrangements(slide, geometry.arrangements, {context: {...slideContext, direction: geometry.direction, deckLang: context.scriptFonts?.slides?.[slideIndex]?.lang ?? context.deckLang}, mode: slideReveal(presentation, slideIndex).steps.some(({targets}) => targets.some(target => target.kind === 'item')) ? 'shapes' : context.smartArtMode, items: geometry.items, slideIndex,
    records: context.smartArt, tags: context.arrangementTags, smartArtTags: context.smartArtTags, provenance: context.provenanceMode, report: options.onDiagnostic, fontOf: nativeFontOptions,
    // opf#1957: a path's numbers and the phases' names, and the pictures on a diagram's nodes.
    addLabel: (label, objectName) => slide.addText(label.text, {...textBoxOptions({x: label.box.x / 96, y: label.box.y / 96, w: label.box.width / 96, h: label.box.height / 96}, slideContext, label.fontSize * .75), lineSpacingMultiple: 1, bold: true, color: iconColor(label.color, slideContext), align: 'center', wrap: false, objectName}),
    addPicture: (picture, objectName) => addFramedPhoto(slide, presentation, picture, objectName, slideContext, options, assetAlt(picture.value, presentation) ?? ''),
    fallback: (arrangement, picture) => smartArtFallback(slide, arrangement, picture, () => (preview ??= smartArtSlideSvg(presentation, slideIndex + 1, options)), context, options)});
  const arranged = new Set((geometry.arrangements ?? []).map(arrangement => arrangement.path));
  // RR-105: the chartex charts this slide adds get their fallback pictures once the slide is drawn (below).
  const chartexBefore = context.chartex.size, classicBefore = context.classicCharts.size;
  // 0.38: a `world` chart drawn as a map is written as the shapes of its preview (addMapChartShapes), so the slide's preview is drawn
  // before its items when one of them is a map chart. Without opf-render the chart stays PowerPoint's own map chart.
  if (context.chartexMode === 'auto' && geometry.items.some(item => item.field === 'chart' && mapChartPlanFor(item.payload?.chart, presentation, item.path))) {
    try { context.mapPreviews.set(slideIndex, {svg: await mapChartSlideSvg(presentation, slideIndex + 1, options)}); }
    catch (error) { context.mapPreviews.set(slideIndex, {reason: errorMessage(error)}); }
  }
  // LH-130: core's accent rule above the title, in the tag's color (src/title-rule.js).
  // OPF 0.38 (FR-18 folded in): a rule in its own color (design.title.rule's `color`), else the tag's color; the subtitle's too.
  const ruleColor = (reference, fallback) => reference === undefined ? fallback : nativeColor(reference, exportColor(reference, slideContext, fallback), slideContext, fallback);
  addTitleRule(slide, geometry.titleRule, ruleColor(geometry.titleRule?.color, tagColor(slideContext)), context.titleRuleTags);
  addTitleRule(slide, geometry.subtitleRule, ruleColor(geometry.subtitleRule?.color, tagColor(slideContext)), context.titleRuleTags);
  // OPF 0.38 (F5): the tag's chip under its text (src/title-rule.js).
  addTagChip(slide, geometry.tagChip, tagChipColors(slideContext)?.fill, context.titleRuleTags);
  // FR-18: the blocks' rules as native lines, in their own color or the scheme's border neutral, as list rows' rules.
  const ruleBorder = normalizeHex(slideContext.roles?.neutrals?.border?.hex ?? `#${slideContext.colors.border}`);
  addBlockRules(slide, geometry.blockRules, rule => ruleColor(rule.color, ruleBorder), context.blockRuleTags);
  for (const [itemIndex, item] of geometry.items.entries()) {
    // RR-81: the lone picture, chart or table of a single-block region (`max: 1`, OPF 0.35; `flow: none` before) binds to that region's placeholder on the slide layout. A captioned
    // object or one drawn on a card stays a free shape: Change Layout would move it away from its caption or card.
    const firstObject = slide.names?.length ?? 0;
    const boundRegion = template && item.region !== undefined && ['image', 'chart', 'table'].includes(item.field) && !item.caption && !item.frameBox
      ? geometry.regions?.find(region => region.name === item.region && region.max === 1 && region.content?.length === 1 && !region.overflow?.length) : undefined;
    // RR-88, RR-105 (opf#1291): on a slide with a native layout every title is the layout's Title placeholder, in every body-text mode:
    // PowerPoint's Accessibility Checker and Outline view, and Keynote's `title showing`, read only a bound title. Three tiers, each
    // keeping core's lines: a one-line title is its measured line, bound; a wrapped title whose lines PowerPoint's own wrap is shown to
    // keep is one native wrapped box (soft wrap, nativeTitleWrapBox); any other wrapped title is one box with core's lines separated by
    // line breaks (`a:br`, no wrap: fixed breaks). Plain and rich, left-to-right and right-to-left. Only a title the fixed tier cannot
    // place either keeps its per-line boxes, and says why (native-body-fallback).
    // FR-13 C: a cover's subtitle is the layout's Subtitle placeholder (`subTitle`) as the title is its Title placeholder, by the same
    // three tiers and fallbacks, on a slide whose layout declares one (an opener: the cover and section layouts).
    const subtitleSlide = item.field === 'subtitle' && Boolean(template) && layoutHasSubtitle(context.templateSlides[slideIndex], context.subtitleLayouts);
    const titleSlide = Boolean(template || context.automaticSlides[slideIndex]) && (item.field !== 'subtitle' || subtitleSlide);
    const titleCandidate = titleSlide ? nativeTitleCandidate(item) : undefined;
    const wantsNativeTitle = titleCandidate !== undefined && !titleCandidate.reject;
    const titleFace = wantsNativeTitle ? nativeFontOptions(item.textStyle) : undefined;
    const titleItem = wantsNativeTitle ? {...item, value: titleCandidate.value} : undefined;
    const titleStyle = wantsNativeTitle ? {fontFamily: options.safeTypeface ? options.safeTypeface(titleFace.fontFace) : titleFace.fontFace, fontWeight: titleFace.bold ? 700 : 400, italic: titleFace.italic === true} : undefined;
    if (wantsNativeTitle && options.fonts?.registry?.fontNames && options.fonts?.ensure) {
      const measurementRequests = [];
      nativeTitleWrapBox(titleItem, geometry, options.textMeasurement, {nativeStyle: titleStyle, collectMeasurement: request => measurementRequests.push(request)});
      await prepareNativeMeasurements(presentation, options, measurementRequests);
    }
    let softReason = titleCandidate?.reject;
    const titleWrap = wantsNativeTitle ? nativeTitleWrapBox(titleItem, geometry, options.textMeasurement, {nativeStyle: titleStyle, report: reason => { softReason = reason; }}) : undefined;
    // RR-105: a line core placed apart from where one wrapped box starts it (its ink) keeps its place in the fixed-break tier.
    if (titleWrap && !nativeTitleAnchorsHold(item, titleWrap)) softReason = 'line-placement';
    // RR-105: and its single-spaced lines (the face's own pitch) stay within 1 px at 960 of the measured ones (TITLE_LINE_HEIGHTS).
    else if (titleWrap && !nativeTitlePitchHolds(item, titleStyle.fontFamily, titleCandidate.runs ? item.text.richLines[0].baseline - item.text.richLines[0].y : item.text.fontSize,
      titleCandidate.runs ? item.text.richLines[0].height : item.text.lineHeight)) softReason = 'line-pitch';
    const nativeTitle = titleWrap && !['line-placement', 'line-pitch'].includes(softReason) && {...titleWrap, candidate: titleCandidate};
    const titleFamily = titleSlide && (item.field === 'title' || subtitleSlide) ? (options.safeTypeface ? options.safeTypeface(nativeFontOptions(item.textStyle).fontFace) : nativeFontOptions(item.textStyle).fontFace) : undefined;
    const fixedPlan = titleCandidate && !nativeTitle ? fixedTitlePlan(item, titleFamily) : undefined;
    const fixedTitle = fixedPlan && !fixedPlan.reject ? fixedPlan : undefined;
    if (fixedPlan?.reject) options.onDiagnostic?.({code: 'native-body-fallback', path: item.path, reason: fixedPlan.reject,
      message: `This wrapped ${item.field} cannot be one ${item.field} box (${fixedPlan.reject.replaceAll('-', ' ')}${softReason && softReason !== fixedPlan.reject ? `; native wrap: ${softReason.replaceAll('-', ' ')}` : ''}); its measured lines were exported as separate text boxes, so it is not the slide's ${item.field === 'title' ? 'Title' : 'Subtitle'} placeholder.`});
    // A one-line title, plain or rich, is its one measured line; the line binds as the whole title.
    if (titleSlide && item.field === 'title' && !item.text?.overflow && (nativeTitle || fixedTitle || (item.text?.richLines ?? item.text?.lines)?.length === 1 && (typeof item.value === 'string' || item.text.richLines && !item.runs))) {
      // FR-13: a title with an author's weight writes b="0" on its unbolded runs once bound, as the Title placeholder's level style is bold.
      context.placeholderBindings.set(`OPF heading ${item.path} line 0`, {slide: slideIndex, region: 'Title', object: 'title',
        ...(Array.isArray(item.value) && item.value.some(run => run && typeof run === 'object' && Number.isInteger(run.fontWeight)) ? {explicitWeight: true} : {})});
      // RR-105 (opf#1291, PowerPoint probe 4): the end-of-paragraph mark's face sets where a bound title's first line sits. A title 0.33.0
      // wrote as free text boxes (wrapped, or rich on one line) inherited the body face there; written with it, each lands where its old
      // box did. A plain one-line title, bound in 0.33.0 with a faceless mark (the title style's heading face), stays as it was.
      const boundIn033 = !nativeTitle && !fixedTitle && typeof item.value === 'string' && !item.text.richLines;
      if (!boundIn033) context.titleEndMarks.add(`OPF heading ${item.path} line 0`);
    }
    // FR-13 C: the subtitle, bound to the Subtitle placeholder on the same terms. Its end-of-paragraph mark needs no face: the master's body
    // style, which the placeholder follows, names the body face a free text box's mark inherits. It is written with no autofit and no space
    // before or after a paragraph (nativeSubtitles), as a free text box draws it, not with the body style's space before.
    if (subtitleSlide && !item.text?.overflow && (nativeTitle || fixedTitle || (item.text?.richLines ?? item.text?.lines)?.length === 1 && (typeof item.value === 'string' || item.text.richLines && !item.runs))) {
      context.placeholderBindings.set(`OPF heading ${item.path} line 0`, {slide: slideIndex, region: 'Subtitle', object: 'subtitle',
        ...(Array.isArray(item.value) && item.value.some(run => run && typeof run === 'object' && Number.isInteger(run.fontWeight)) ? {explicitWeight: true} : {})});
      context.nativeSubtitles.add(`OPF heading ${item.path} line 0`);
    }
    const drawnBefore = boundRegion && {images: context.images.size, placeholders: context.imagePlaceholders.size, charts: context.chartHeadings.size, tables: context.tableHeaders.size};
    // Card text sits on a literal card fill, not the slide background: keep it literal.
    // LH-54: the card fill is core's card neutral (a filled surface on a dark slide whose scheme surface is the background), which a metric is colored against.
    const cardNeutral = slideContext.roles.neutrals?.card;
    // LH-06: an item on the emphasis surface is colored with the surface's roles (literal, as card text is), and the surface, a tagged
    // card frame in core's fill and radius with no line, is drawn under the first of them, as the preview draws it.
    if (item.blockSurface !== undefined && usedSurfaces.has(item.blockSurface)) for (; surfacesDrawn <= item.blockSurface && surfacesDrawn < blockSurfaces.length; surfacesDrawn++) if (usedSurfaces.has(surfacesDrawn)) await drawSurface(surfacesDrawn);
    const isChart = item.field === 'chart' || item.type === 'chart';
    const surfaceBackdrop = item.blockSurface !== undefined && isChart ? surfaceLayers[item.blockSurface]?.backdrop : undefined;
    // FR-20 (release lead, 2026-12-19): a chart stands on every color of its surface, else of the slide background (slideChartText); in a card
    // or on the emphasis surface on the one fill (core chartItemBackdrop, as the preview decides it). Its text reads on all of them (core
    // chartTextColor) and adjust shades its authored colors against all of them (or keeps them as written on a picture it cannot measure).
    const chartBackdrop = isChart ? chartItemBackdrop(item, surfaceBackdrop, slideChartText) : undefined;
    const baseContext = item.blockSurface !== undefined ? surfaceContexts[item.blockSurface] ?? slideContext : item.emphasis && emphasisContext ? emphasisContext : item.frameBox ? {...slideContext, textColor: slideContext.colors.text, mutedColor: slideContext.colors.mutedText, ...(cardNeutral ? {cardFill: cardNeutral.hex} : {})} : slideContext;
    const itemContext = chartBackdrop !== undefined ? {...baseContext, chartBackdrop, chartTextBackdrop: chartTextBackdrop(item, chartBackdrop, geometry.backgroundScrims ?? geometry.backgroundImage?.scrims)} : baseContext;
    if (item.emphasis && emphasisContext && !emphasisDrawn) {
      emphasisDrawn = true;
      const {box, radius, path: emphasisPath} = geometry.emphasis;
      context.cardTags.set(`OPF card ${emphasisPath}`, emphasisPath);
      slide.addShape('roundRect', {x: box.x / 96, y: box.y / 96, w: box.width / 96, h: box.height / 96, rectRadius: radius / 96,
        fill: {color: emphasisContext.colors.background, transparency: 0}, line: {type: 'none'}, objectName: `OPF card ${emphasisPath}`});
      // LH-131: a featured before and after pair's arrow, drawn and tagged as LH-07's flow arrows are (OPF_STEPS_V1, consumed on import:
      // the layout's drawing, not content), in the accent where core placed it, with the surface as the preview draws it.
      const arrow = geometry.emphasis.arrow;
      if (arrow) {
        const objectName = `OPF steps ${emphasisPath} arrow`;
        slide.addShape(arrow.direction === 'left' ? 'leftArrow' : 'rightArrow', {x: arrow.box.x / 96, y: arrow.box.y / 96, w: arrow.box.width / 96, h: arrow.box.height / 96,
          fill: {color: normalizeHex(slideContext.colors.accent)}, line: {type: 'none'}, objectName});
        context.stepTags.set(objectName, {v: 1, path: emphasisPath, form: 'pair', sequence: 0, role: 'arrow'});
      }
      drawFramedSteps(box);
    }
    const region = { x: item.box.x / 96, y: item.box.y / 96, w: item.box.width / 96, h: item.box.height / 96 };
    if(options.bodyText!=='native'&&!nativeTitle&&!fixedTitle&&!nativePlans.some(plan=>plan.item===item))context.nativeScalarFragments.rememberItem(slideIndex,item,geometry,options.textMeasurement,language=>context.nativeFragmentProfile(language,slideIndex));
    // LH-50: a label drawn as an eyebrow shares its paragraph's card (the same frameBox): the card is drawn once, under the eyebrow, and
    // named for the paragraph (the next item), whose block it is.
    const sharedCard = sameBox(item.frameBox, previousFrame);
    previousFrame = item.frameBox;
    if (item.frameBox && !sharedCard && item.blockSurface === undefined) {
      const frame=item.frameBox, owner=item.eyebrow&&sameBox(geometry.items[itemIndex+1]?.frameBox,frame)?geometry.items[itemIndex+1]:item;
      context.cardTags.set(`OPF card ${owner.path}`,owner.path);
      const paint=value=>({color:normalizeHex(value),transparency:/^#[0-9a-f]{8}$/i.test(value)?(1-parseInt(value.slice(7),16)/255)*100:0});
      const surface=cardNeutral?.hex??itemContext.colorScheme[itemContext.roles.dark?'dark2':'light2']??`#${itemContext.colors.surface}`;
      slide.addShape('roundRect',{x:frame.x/96,y:frame.y/96,w:frame.width/96,h:frame.height/96,
        rectRadius:8*Math.min(widthInches,heightInches)/720,
        fill:paint(surface),line:{...paint(itemContext.roles.neutrals?.cardBorder?.hex??`#${itemContext.colors.border}`),width:.75},objectName:`OPF card ${owner.path}`});
      drawFramedSteps(frame);
    }
    if (nativeTitle) {
      addNativeTitle(slide, item, itemContext, options, context, nativeTitle);
    } else if (fixedTitle) {
      addFixedTitle(slide, item, itemContext, options, context, fixedTitle);
    } else if (nativePlans.some(plan => plan.item === item)) {
      // RR-88: the first native body is the Body placeholder; every further one is an ordinary native text box at its region.
      const plan = nativePlans.find(plan => plan.item === item);
      const body = addNativeBody(slide, plan, itemContext, options, {textBoxOptions, nativeFontOptions, eyebrowOptions, exportColor, nativeColor, linkColor, langOptions, solidColorXml, listMarker});
      context.nativeBodies.set(body.objectName, body.defaults);
      if (plan === nativeBody && !plan.carded) context.placeholderBindings.set(body.objectName, {slide: slideIndex, region: nativeBody.region, object: 'body'});
    } else if(['text','title','subtitle','tag'].includes(item.field)&&(item.text?.placement||item.text?.sourceLines)&&!item.text.richLines) {
      addMeasuredPayloadText(slide,item.value,item.box,itemContext,options,{path:item.path,fit:item.text,textStyle:item.textStyle,sourceText:item.field==='text'&&!!item.text.sourceLines,align:item.alignment,diagnosticsHandled:true,heading:['title','subtitle','tag'].includes(item.field)?(item.titleSplit?'title':item.field):undefined,headingLines:titleSplitLines(item,geometry.items,opfSlide.title),color:item.field==='tag'?slideTagColor(itemContext):item.eyebrow?eyebrowColor(itemContext):headingColor(itemContext,item.field)});
    } else if (["title", "subtitle", "tag"].includes(item.field) && !item.text?.richLines) {
      // Estimated-font headings use one native text box, which still needs a
      // role tag. Role recovery must not depend on outline measurement support.
      const split = titleSplitLines(item, geometry.items, opfSlide.title), objectName = `OPF heading ${item.path} line ${split?.offset ?? 0}`;
      context.headingTags.set(objectName,{v:1,group:item.path,field:split?'title':item.field,line:split?.offset??0,count:split?.count??1});
      context.nativeLatinSlots.rememberLines(slideIndex,objectName,item.text.lines,String(item.value),item.textStyle,item.path);
      slide.addText(item.text.lines.join("\n"), {
        ...textBoxOptions(region, itemContext, item.text.fontSize * 0.75),
        ...nativeFontOptions(item.textStyle), ...eyebrowOptions(item.textStyle, item.text.fontSize),
        color: item.field === "tag" ? slideTagColor(itemContext) : headingColor(itemContext, item.field),
        align: physicalAlignment(item.alignment, item.text.directions?.[0]),
        ...(item.text.directions?.[0] === 'rtl' ? {rtlMode: true} : {}),
        objectName,
        breakLine: false
      });
    } else if ((item.field === "list" || item.field === "bullets") && item.text?.listEntries && liveArrangements.has(item.path)) {
      // SH-09: the entries are the live SmartArt's nodes.
    } else if ((item.field === "list" || item.field === "bullets") && item.text?.listEntries && arranged.has(item.path)) {
      // SH-09: a pyramid's or matrix's entries on its native shapes, as core placed them.
      // On its node in the color that reads on the primary, centered (a hierarchy's on its light cards in dark1); beside a level or on a card in the slide's text color, at the start edge.
      const arrangement = geometry.arrangements.find(entry => entry.path === item.path), written = arrangementText(arrangement, exportPaint(itemContext)), text = written?.color.hex.slice(1);
      const lineContext = written ? {...itemContext,textGround:written.ground,colors:{...itemContext.colors,text},textColor:text} : itemContext;
      await addMeasuredList(slide,item.text,lineContext,item.path,item.bulletImage,presentation,slideIndex,options,false,arrangement.align === 'center' ? 'center' : undefined,['org-chart','hierarchy'].includes(arrangement.kind));
      if(item.textStyle){
        const look = listRunLook(item.text,item.textStyle,itemContext);
        recordListRuns(context.documentProvenance,slideIndex,item.path,look);
        if(look?.text)recordListScalars(context.documentProvenance,slideIndex,item.path,scriptSplitListScalars(item.text,itemContext));
      }
    } else if ((item.field === "list" || item.field === "bullets") && item.text?.listEntries) {
      // LH-168: a list numbered by core's step badges carries its numbers on the badges, not as list markers.
      const badgeNumbered=(geometry.steps??[]).some(step=>step.badges?.some(badge=>badge.list?.path===item.path));
      await addMeasuredList(slide,item.text,itemContext,item.path,item.bulletImage,presentation,slideIndex,options,item.payload?.numbering!==undefined&&!badgeNumbered);
      // opf-pptx#212: the look every run of the list is written with where its source states none (full provenance only).
      if(item.textStyle){
        const look = listRunLook(item.text,item.textStyle,itemContext);
        recordListRuns(context.documentProvenance,slideIndex,item.path,look);
        if(look?.text)recordListScalars(context.documentProvenance,slideIndex,item.path,scriptSplitListScalars(item.text,itemContext));
      }
    } else if (["text", "title", "subtitle", "tag"].includes(item.field) && item.text?.richLines) {
      // FA-10: a TextRun[] heading draws and exports like rich body text; its lines are named and tagged as a heading (the body's are not).
      const heading = item.field !== 'text';
      // FR-13: a plain text whose block sets lineHeight or paragraphSpacing is one run laid out with its lines' own positions; like a
      // run-in body its lines are tagged as plain text, so an unchanged export imports back as the authored string.
      const plain = !!item.runs || (item.field === 'text' && typeof item.value === 'string');
      addRichFitLines(slide, item.text, item.box, itemContext, {
        value: item.runs ?? item.value, path: item.path, alignment: item.text.placement?.alignment ?? item.alignment ?? 'left', dropHang: heading || !!item.runs,
        fallback: item.field === 'tag' ? slideTagColor(itemContext) : item.eyebrow ? eyebrowColor(itemContext) : headingColor(itemContext, item.field),
        ...(heading ? {
          // Every line receives a heading tag, including a blank line between runs.
          keepEmpty: true,
          objectName: index => `OPF heading ${item.path} line ${index}`,
          tag: (name, index, count, boundary) => context.headingTags.set(name, {v: 1, group: item.path, field: item.field, line: index, count, ...boundary, base: richBase(item.text, item.textStyle, item.field === 'tag' ? slideTagHex(itemContext) : headingHex(itemContext, item.field) ?? itemContext.colors.text)})
        } : {}),
        // LH-63: a run-in heading's bold run is core's, not the author's: the lines are tagged as plain text (as an unformatted body's are), so an
        // unchanged export imports back as the authored string.
        ...(plain ? {objectName: index => `OPF text ${item.path} line ${index}`, tag: (name, index, count, boundary) => context.plainTextTags.set(name, {v: 1, group: item.path, line: index, count, ...boundary}), keepEmpty: true} : {})
      });
    } else if (item.field === "text" && typeof item.value === "string") {
      slide.addText(item.text.lines.join("\n"), {...textBoxOptions(region, itemContext, item.text.fontSize * 0.75),...nativeFontOptions(item.textStyle),...eyebrowOptions(item.textStyle, item.text.fontSize),...(item.eyebrow ? {color: pptxColor(eyebrowColor(itemContext))} : {}),align:physicalAlignment(item.alignment, item.text.directions?.[0])});
    } else if (item.field === "shape" && item.shape) {
      await addShapeItem(slide, item, slideIndex, itemContext, context, iconPicture, withChips);
    } else if (item.field === "image" && item.image) {
      await drawImage(item, itemContext);
    } else if (item.field === "diagram") {
      // A diagram is one native SVG picture over its PNG fallback (or the unavailable-diagram placeholder); its caption follows it.
      const name = await addDiagramItem(slide, item, slideIndex, itemContext, options);
      if (item.caption) addCaption(slide, item, name, itemContext, exportHelpers, (code, message) => new OPFPptxError(code, message, {path: item.caption.path}));
    } else {
      // RR-34: a captioned item draws its media in item.box; the caption band follows as tagged text boxes linked to the media shape by name.
      const mediaNames = item.caption ? new Set([...context.images.keys(), ...context.imagePlaceholders.keys(), ...context.chartHeadings.keys(), ...context.mapCharts, ...context.tableHeaders.keys()]) : undefined;
      await addPayload(slide, presentation, item.payload, region, item.path, { ...itemContext, composition: item.composition, contentAlignment: item.alignment ?? "left", tableAlignment: itemAlignment(geometry.design.align), direction: geometry.direction, tableGrowth: item.tableGrowth, tableRowHeight: item.tableRowHeight, tableHighlight: item.tableHighlight, tableHighlightColumns: item.tableHighlightColumns, tableLook: item.tableLook, unevenGround: Boolean(geometry.backgroundImage) || !['solid', undefined].includes(backgroundDefinition?.type), metricRecord: item.metricRecord }, options, item.quoteLayout, item.codeLayout,item.metricLayout,item.timelineLayout, item.chart);
      if (item.caption) {
        const mediaName = item.field === 'video' || item.field === 'model' ? `OPF media ${item.path} frame` : item.field === 'embed' ? embedName(item.path) : [...context.images.keys(), ...context.imagePlaceholders.keys(), ...context.chartHeadings.keys(), ...context.mapCharts, ...context.tableHeaders.keys()].find(name => !mediaNames.has(name));
        addCaption(slide, item, mediaName, itemContext, exportHelpers, (code, message) => new OPFPptxError(code, message, {path: item.caption.path}));
      }
    }
    if (drawnBefore) {
      const added = (map, size) => [...map.keys()].slice(size);
      const names = item.field === 'image' ? (context.imagePlaceholders.size === drawnBefore.placeholders ? added(context.images, drawnBefore.images) : [])
        : item.field === 'chart' ? added(context.chartHeadings, drawnBefore.charts).filter(name => !context.chartex.has(name)) : added(context.tableHeaders, drawnBefore.tables);
      if (names.length === 1) context.placeholderBindings.set(names[0], {slide: slideIndex, region: boundRegion.name, object: item.field === 'image' ? 'picture' : item.field});
    }
    context.drawnObjects[slideIndex].push({path: item.path, names: slide.names?.slice(firstObject) ?? []});
  }
  // LH-14: core's icons on their chips, over the cards and surfaces they sit on (src/icons.js).
  await addIcons(slide, geometry.icons?.map(withChips), slideContext, context.iconTags, iconPicture);
  for (const icon of geometry.icons ?? []) if (icon.alt !== undefined) context.iconAlts.set(icon.path, icon.alt);
  // RR-34: the footnote area core reserved above the footer band (rule plus one tagged text box per listed line).
  addFootnotes(slide, geometry.footnotes, slideIndex, slideContext, exportHelpers, (code, message) => new OPFPptxError(code, message, {path: `slides.${slideIndex}`}), opfSlide);
  // Core composes furniture above all content and opf-render paints it last, so
  // spTree order (PowerPoint's z-order) matches: header/footer parts come after
  // every content item, and an overlapping footer stays visible over content.
  // A layout can hide the deck's zones. Preserve that omission as a local override
  // in the exported furniture record even when the imported deck has no such layout.
  const hidden = {};
  for (const kind of ['header', 'footer']) {
    const {source} = resolveFurnitureContent(authoredSlide.design?.[kind], composeOptions.layout?.design?.[kind], presentation.design?.[kind], composeOptions.themeDesign?.[kind]);
    if (source === 'layout' && presentation.design?.[kind] !== undefined) hidden[kind] = 'none';
  }
  const furnitureSlide = Object.keys(hidden).length ? {...authoredSlide, design: {...authoredSlide.design, ...hidden}} : authoredSlide;
  await addFurniture(slide,presentation,furnitureSlide,geometry.furniture,{...slideContext,direction:geometry.direction},options,slideIndex);
  // A background drawing moves to the master or a layout too; a scrim or an overlay on it stays on the slide, and so does a decoration above that.
  const drawn = context.backgroundDrawings[slideIndex] ?? [], covered = drawn.length && (geometry.backgroundImage.overlay || geometry.backgroundImage.scrims?.length || geometry.backgroundScrims?.length);
  context.furnitureParts[slideIndex].decoration = [...drawn, ...(covered ? [] : decorationOf(geometry, slideIndex).map(entry => `OPF shape ${entry.path}`))];
  // SH-04: the slide's overlay (core geometry.overlayShapes) over everything else, in array order, as the preview draws it.
  await addOverlayShapes(slide, geometry, slideIndex, slideContext, context, 'front', iconPicture, overlayPicture);
  // RR-105: each chartex chart's fallback picture, cut from this slide's preview (drawn once, shared with the SmartArt fallbacks). It is
  // added after every other object, so no other object's id moves; attachChartexParts puts it in the chart's mc:Fallback.
  for (const [name, chart] of [...context.chartex].slice(chartexBefore))
    await chartexFallback(slide, name, chart, () => (preview ??= smartArtSlideSvg(presentation, slideIndex + 1, options)), context, options);
  // opf#1541, opf#1494: the picture is drawn once the finished chart part says whether it needs one (attachMixedChartPictures).
  for (const [, chart] of [...context.classicCharts].slice(classicBefore))
    Object.assign(chart, {part: `ppt/slides/slide${slideIndex + 1}.xml`, draw: () => chartPicture(chart, () => (preview ??= smartArtSlideSvg(presentation, slideIndex + 1, options)), options)});

  if (opfSlide.notes) {
    slide.addNotes(String(opfSlide.notes));
  }
}

// FR-14: one authored surface (core ComposedBlockSurface) as native shapes, each tagged OPF_SURFACE_V1 with its role: a preset as one
// rounded frame (`card` in the card neutrals with their line, `emphasis` in the emphasis fill), a SurfaceStyle's drawing items as a shape
// block (frame, scrim) and a picture (core's fit, focus, mask and line; never an image block's tag, so it never imports as one).
async function addBlockSurface(slide, presentation, entry, surfaceContext, slideIndex, slideContext, context, options, {widthInches, heightInches}) {
  const {box, path} = entry;
  if (entry.surface === 'card' || entry.surface === 'emphasis') {
    const paint = value => ({color: normalizeHex(value), transparency: /^#[0-9a-f]{8}$/i.test(value) ? (1 - parseInt(value.slice(7), 16) / 255) * 100 : 0});
    const card = entry.surface === 'card', name = surfaceName(path);
    const fill = card ? slideContext.roles.neutrals?.card?.hex ?? `#${slideContext.colors.surface}` : `#${surfaceContext?.colors.background ?? slideContext.colors.surface}`;
    slide.addShape('roundRect', {x: box.x / 96, y: box.y / 96, w: box.width / 96, h: box.height / 96, rectRadius: entry.radius !== undefined ? entry.radius / 96 : 8 * Math.min(widthInches, heightInches) / 720,
      fill: paint(fill), line: card ? {...paint(slideContext.roles.neutrals?.cardBorder?.hex ?? `#${slideContext.colors.border}`), width: .75} : {type: 'none'}, objectName: name});
    context.surfaceTags.set(name, {v: 1, path, role: entry.surface});
    return;
  }
  for (const item of entry.items) {
    if (item.field === 'shape') {
      const name = await addShapeItem(slide, item, slideIndex, slideContext, context);
      context.surfaceTags.set(name, {v: 1, path, role: item.path.endsWith('.scrim') ? 'scrim' : item.path.endsWith('.surface.bar') ? 'bar' : 'frame'});
      continue;
    }
    const image = item.image, effects = imageEffects(image, slideContext);
    const treated = Boolean(effects.strokeXml || effects.opacity !== null || effects.recolor || (effects.shape && effects.shape.preset !== 'rect'));
    const name = await addImagePicture(slide, presentation, item.value, {x: image.box.x / 96, y: image.box.y / 96, w: image.box.width / 96, h: image.box.height / 96}, item.path,
      {...slideContext, slidePath: `slides.${slideIndex}`}, options, {fit: image.fit, focus: image.focus, effects: treated ? effects : null, shrink: false, role: 'surface', objectName: surfaceName(path, 'picture'), drawing: image.drawing});
    if (name) context.surfaceTags.set(name, {v: 1, path, role: 'picture'});
  }
}

// A finished slide part with its scheme colors, then everything on a fill that stays pinned to its slots (color-map-follow.js), so the slide
// follows PowerPoint's background styles. Running it again changes nothing. `entries` tells the chart parts that stand on such a fill.
function followSlideColors(xml, index, context, entries, path, shapeColors) {
  const entry = context.slideSchemeColors[index];
  if (!entry) return xml;
  const base = entry.ownText?.size ? entry.ownText : slidePartSchemeTable(entry, context.surfaceSchemeColors[index]);
  const table = shapeColors?.size ? new Map([...base, ...[...shapeColors].filter(([hex]) => !base.has(hex))]) : base;
  if (!table.size) return xml;
  const written = entry.ownText?.size ? writeOwnText(xml, entry) : writeSchemeColors(xml, withDerivedColors(table, xml, entry.styles, [entry.keep, entry.fixed]), entry.keep);
  const map = entry.styles?.map ?? (entry.ownText?.size ? entry.map : undefined);
  if (!map) return written;
  return pinToGrounds(written, map, id => { const chart = parseRelationships(entries, path).get(id)?.path; if (chart) context.pinnedCharts.add(chart); }, {inverse: entry.styles?.inverse, keep: entry.keep, signals: entry.signals, ramps: context.colorRamps});
}

// OPF 0.40: the parts of a table's PowerPoint style with the slide's scheme colors, as followSlideColors writes the cells of any other table.
function followTableStyle(parts, context) {
  const entry = context.schemeOverride ? undefined : context.slideSchemeColors[context.slideIndex];
  if (!entry?.table.size) return parts;
  const written = writeSchemeColors(parts, withDerivedColors(entry.table, parts, entry.styles, [entry.keep, entry.fixed]), entry.keep);
  return entry.styles?.map ? pinTableStyle(written, entry.styles.map) : written;
}

// The text of a slide with a color scheme of its own (followOwnText): only what colors characters, since its fills and lines stay literal.
const writeOwnText = (xml, entry) => xml.replace(/<a:(rPr|endParaRPr|defRPr)\b(?:[^>]*[^>/])?>[\s\S]*?<\/a:\1>/g, part => writeSchemeColors(part, entry.ownText, entry.keep));

// FR-14: a slide part's scheme table: the slide's, then the theme colors its surfaces add (surfaceSchemeColors), which chart parts do not take.
function slidePartSchemeTable(entry, surfaces) {
  return surfaces?.size ? new Map([...entry.table, ...surfaces]) : entry.table;
}

// LH-06: the export context of an item on the emphasis surface (core's emphasisSurface): the surface fill is its background and the surface's
// roles its colors, written literal (a slide-scheme color they equal becomes a scheme color again in writeSchemeColors).
function emphasisExportContext(context, surface) {
  const roles = surface.roles, fill = normalizeHex(surface.fill);
  const colors = {...context.colors, background: fill, text: normalizeHex(roles.text), mutedText: normalizeHex(roles.textSecondary), accent: normalizeHex(roles.primary), surface: normalizeHex(roles.surface), border: normalizeHex(roles.border)};
  return {...context, schemeOverride: true, roles, colors, textColor: colors.text, mutedColor: colors.mutedText, cardFill: `#${fill}`};
}

// RR-81: the placed-image bands of a slide (its image blocks with a `placement`), which a template layout reserves as the slide does.
function placedImageBands(slide) {
  return (Array.isArray(slide?.blocks) ? slide.blocks : [])
    .filter(block => isPlacedPicture(block) && isPlainObject(block.image.placement) && typeof block.image.placement.edge === 'string')
    .map(({image: {placement}}) => ({edge: placement.edge, ...(placement.size !== undefined ? {size: placement.size} : {}), ...(placement.inset !== undefined ? {inset: placement.inset} : {})}));
}

// One slide's export context: core's resolveSlideContext (`core`: composeSlide's options, the records and the diagnostics) and
// the exporter's colors and measurement-resolved families derived from it.
// RR-97: the deck's own background stays literal on a slide whose picture background is unreadable and falls back to it (useFallbackBackground).
const geometryFallbackBackground = presentation => presentation.design?.background;

function exportSlideContext(presentation, slideIndex, baseContext, options) {
  const slide = presentation.slides[slideIndex];
  const core = coreContext(presentation, slideIndex, options);
  // LH-01: a layout's variant (core's resolved.layoutVariant, set only where the slide names neither a variant nor a background) replaces
  // the deck's variant and hides the deck's background, as a slide variant over the theme's does.
  const layoutVariant = core.resolved.layoutVariant;
  const effective = { ...presentation, design: { ...presentation.design, ...(layoutVariant ? {variant: layoutVariant, background: undefined} : {}), ...slide.design } };
  const resolved = resolvePresentationContext(effective, options, core);
  // A diagnostic is reported once per place it is written (and per named color: a record's ignored named colors share its path).
  for (const diagnostic of core.diagnostics) {
    const key = `${diagnostic.code}:${diagnostic.path}:${diagnostic.name ?? ''}`;
    if (baseContext.reportedReferences?.has(key)) continue;
    baseContext.reportedReferences?.add(key);
    options.onDiagnostic?.(diagnostic);
  }
  if (Math.abs(resolved.dimensions.widthInches - baseContext.dimensions.widthInches) > 1e-6
    || Math.abs(resolved.dimensions.heightInches - baseContext.dimensions.heightInches) > 1e-6) {
    throw new OPFPptxError("mixed-slide-dimensions", "PowerPoint requires one canvas size per presentation. Set dimensions on the deck or export this slide separately.");
  }
  const slideContext = { ...baseContext, slideIndex, core, composeFonts: {...core.options.fontFamilies, heading: resolved.fonts.heading, body: resolved.fonts.body, code: resolved.fonts.code}, backgroundDefinition: resolved.backgroundDefinition, colorScheme: resolved.colorScheme, fonts: resolved.fonts, colors: resolved.colors, roles: resolved.roles, variables: resolved.variables };
  // RR-96: a slide whose variant differs from the deck's writes its own clrMapOvr (accent order included).
  if (resolved.roles.map && baseContext.clrMap) {
    const attributes = clrMapAttributes(resolved.roles.map);
    if (JSON.stringify(attributes) !== JSON.stringify(baseContext.clrMap)) baseContext.clrMapOverrides.set(`ppt/slides/slide${slideIndex + 1}.xml`, attributes);
  }
  // A slide-level color scheme (directly or through a slide theme) pins every
  // named color on that slide to literal sRGB; see schemeColorValue().
  const slideScheme = themeSlotColors(resolved.colorScheme), deckScheme = baseContext.themeColors ?? {};
  slideContext.schemeOverride = slide.design?.colorScheme !== undefined
    || Object.keys({...slideScheme, ...deckScheme}).some(slot => slideScheme[slot] !== deckScheme[slot]);
  // Default and muted text follow the theme only where the background does.
  const text = defaultTextSchemeValues(slideContext);
  slideContext.textColor = text.text ?? resolved.colors.text;
  slideContext.mutedColor = text.muted ?? resolved.colors.mutedText;
  // SH-02: the slide's lighter and darker ColorRefs are written as their base with a:lumMod and a:lumOff.
  const slideTable = addTransformedColors(schemeColorTable(slideContext), reference => exportColor(reference, slideContext, slideContext.colors?.text), slide, effective.design?.background);
  // opf#2065: the color a see-through background shows is a mix, no theme color.
  if (['solid', 'pattern'].includes(resolved.backgroundDefinition?.type) && (resolved.backgroundDefinition.opacity ?? 1) < 1) slideTable.delete(normalizeHex(resolved.roles.background).toUpperCase());
  // DD-31: with the slide's color map, which a chartex part applies itself (writeChartexSchemeColors).
  // The context is resolved more than once per slide; what drawing the slide added (its trend and code colors) stays.
  const earlier = baseContext.slideSchemeColors[slideIndex];
  baseContext.slideSchemeColors[slideIndex] = {table: slideTable, styles: followStyles(slideContext), signals: earlier?.signals ?? new Map(), ...(slideContext.schemeOverride ? {ownText: followOwnText(slideContext, baseContext.colorScheme)} : {}), fixed: new Set([...earlier?.fixed ?? [], ...authoredLiteralColors(slideContext.colorScheme)]), keep: authoredLiteralColors(slide, presentation.variables, {...effective.design, colorScheme: undefined, theme: undefined}, geometryFallbackBackground(presentation)), ...(resolved.roles.map ? {map: clrMapAttributes(resolved.roles.map)} : {})};
  return slideContext;
}

function fieldToType(field) {
  return field === "list" || field === "bullets" ? "list" : field;
}

async function addPayload(slide, presentation, payload, region, path, context, options, quoteLayout, codeLayout,metricLayout,timelineLayout,chartLayout) {
  const kind = inferPayloadKind(payload);
  switch (kind) {
    case "text":
      addTextPayload(slide, payload.text ?? payload.bullets, region, context, path);
      break;
    case "list":
      addListPayload(slide, payload.list ?? payload.bullets, region, context);
      break;
    case "image":
      await addImagePayload(slide, presentation, payload.image, region, path, context, options);
      break;
    case "video":
      if (!await addClipPicture(slide, presentation, payload.video, region, path, context, options)) addMediaPayload(slide, presentation, payload.video, region, path, context, options);
      break;
    case "model":
      await addModelPayload(slide, presentation, payload.model, region, path, context, options);
      break;
    case "embed":
      await addEmbedPayload(slide, presentation, payload.embed, region, path, context, options);
      break;
    case "chart":
      addChartPayload(slide, payload.chart, region, context, options, path, presentation, chartLayout);
      break;
    case "table":
      addTablePayload(slide, payload.table, region, context, options, path, presentation);
      break;
    case "code":
      addCodePayload(slide, payload.code, codeLayout, region, context, path, options);
      break;
    case "metric":
      addMetricPayload(slide, payload.metric,metricLayout,context,path,options,presentation);
      break;
    case "quote":
      await addQuotePayload(slide, presentation, payload.quote, quoteLayout, context, options, path);
      break;
    case "timeline":
      addTimelinePayload(slide, payload.timeline, timelineLayout, context, options, path);
      break;
    case "diagram":
      // Core draws every diagram item (item.diagram, handled before addPayload); a payload reaching here has no drawing.
      options.onDiagnostic?.({code: "content-placeholder", path, reason: "diagram-unavailable", message: "The diagram has no drawing; the unavailable-diagram placeholder stands in for it."});
      addDiagramPlaceholder(slide, region, context, undefined);
      break;
    default:
      options.onDiagnostic?.({code: "content-placeholder", path, reason: "unsupported-payload", message: "This content has no PowerPoint export; a placeholder frame stands in for it."});
      addPlaceholderPayload(slide, "Unsupported content", "This content has no PowerPoint export.", region, context);
  }
}

function inferPayloadKind(payload) {
  if (payload?.type === "list") return "list";
  if (payload?.type && ROOT_PAYLOAD_FIELDS.includes(payload.type)) return fieldToType(payload.type);
  if (payload?.list !== undefined) return "list";
  for (const field of ROOT_PAYLOAD_FIELDS) {
    if (payload?.[field] !== undefined) return fieldToType(field);
  }
  return "unknown";
}

function addTextPayload(slide, value, region, context, path) {
  if (Array.isArray(value)) {
    slide.addText(textRuns(value, context, 18, path), textBoxOptions(region, context, 18));
    return;
  }
  if (Array.isArray(value?.bullets)) {
    addListPayload(slide, value.bullets, region, context);
    return;
  }
  slide.addText(stringifyText(value), textBoxOptions(region, context, 18));
}

// opf-pptx#212: the look (richBase) the runs of a measured list are written with where the source states none: {text,
// description?}, or undefined when its entries do not share one (import then reads every run value as observed).
// LH-77: the entry of a heading list is written bold, so its look is the style core gave a run that states no weight of its own.
function listRunLook(fit,style,context){
  // LH-08: the label of a ruled row with a description is written bold, as a heading list's entry is.
  const entryStyle=(entry,kind)=>kind==='text'&&(entry.heading||entry.text.richLines.some(line=>line.fragments.some(fragment=>fragment.run?.bold===undefined&&fragment.style.fontWeight!==style.fontWeight)))?entry.text.richLines.flatMap(line=>line.fragments).find(fragment=>fragment.run?.bold===undefined)?.style??{...style,fontWeight:700}:style;
  // LH-133: a glossary's term is written in the accent (eyebrowHex), so that is its look.
  const looks=kind=>new Set(fit.listEntries.filter(entry=>entry[kind]).map(entry=>JSON.stringify(richBase(entry[kind],entryStyle(entry,kind),kind==='text'?entry.accent?eyebrowHex(context):context.colors.text:context.colors.mutedText))));
  const text=looks('text'),description=looks('description');
  if(text.size!==1||description.size>1)return undefined;
  return {text:JSON.parse([...text][0]),...(description.size?{description:JSON.parse([...description][0])}:{})};
}
// Follow the same paragraph direction and LTR ranges as native bidi splitting.
// No source strings or flags for ordinary LTR/rich values enter the record.
function scriptSplitListScalars(fit, context) {
  const plan = context.scriptFonts?.slides?.[context.slideIndex ?? 0] ?? context.scriptFonts?.deck;
  if (!plan?.rtl) return undefined;
  const result = [];
  fit.listEntries.forEach((entry, item) => {
    for (const [role, value] of [['text', entry.value], ['description', entry.descriptionValue]]) {
      if (typeof value !== 'string' || !entry[role]) continue;
      const text = entry[role], split = text.richLines.some((line, index) => {
        if ((text.directions?.[index] ?? entry.direction) !== 'rtl') return false;
        return line.fragments.some(fragment => {
          const ranges = leftToRightPieces(fragment.text);
          return ranges.length > 0 && (line.fragments.length > 1 || ranges.some(([from, to]) => from > 0 || to < fragment.text.length));
        });
      });
      if (split) result.push([item, role]);
    }
  });
  return result.length ? result : undefined;
}
/**
 * RR-105: an underline, link or strikethrough ends with a line's last visible character, as the preview draws it: the trailing white space of
 * the last visible run of a native line, when that run is decorated, is a run of its own without the decoration (or the hyperlink, which
 * PowerPoint underlines), and white space after it carries none. The text of the line is unchanged. `colors[i]` is run i's color without
 * a link (a link takes the hyperlink color). Import joins such a space back into its run when the run goes on in the next line (joinRich,
 * joinWrappedText, joinRichLines: rejoinDetachedSpace).
 */
function undecoratedLineEnd(runs, colors = []) {
  const decorated = options => options.hyperlink || options.underline || options.strike;
  const plain = (options, index) => ({...options, hyperlink: undefined, underline: undefined, strike: undefined, ...(colors[index] !== undefined ? {color: colors[index]} : {})});
  let last = -1;
  runs.forEach((run, index) => { if (/\S/u.test(run.text)) last = index; });
  for (let index = last + 1; index < runs.length; index++) if (decorated(runs[index].options)) runs[index] = {...runs[index], options: plain(runs[index].options, index)};
  const run = runs[last], trail = run && decorated(run.options) ? /\S(\s+)$/u.exec(run.text)?.[1] : undefined;
  if (trail) runs.splice(last, 1, {...run, text: run.text.slice(0, -trail.length)}, {text: trail, options: plain(run.options, last)});
  return runs;
}
function richLineRuns(line,color,native,context,path) {
  const fallback=color.replace(/^#/,''),colors=[];
  return undecoratedLineEnd(line.fragments.map(fragment=>{
    assertXmlText(fragment.run.text ?? fragment.text, path);
    const runColor=exportTextColor(fragment.run.color,context,fallback),color=nativeColor(fragment.run.color,runColor,context,native);
    colors.push(color);
    return {text:fragment.text,options:{...nativeFontOptions(fragment.style),...eyebrowOptions(fragment.style,fragment.nominalSize??fragment.fontSize),fontSize:(fragment.nominalSize??fragment.fontSize)*.75,color:linkColor(fragment.run,color,context),underline:fragment.run.underline?{style:'sng',color:linkColor(fragment.run,color,context)}:undefined,strike:fragment.run.strikethrough?'sngStrike':undefined,baseline:fragment.baselineShift?-fragment.baselineShift/(fragment.nominalSize??fragment.fontSize)*2000:undefined,hyperlink:exportHyperlink(fragment.run.link, context),...langOptions(context,fragment.style.lang)}};
  }),colors);
}
// Every native line of a list, marker paragraph or not, is named for the list's
// composed path (`OPF list <path> line N`, N counting across the whole list) like
// the other measured text shapes. A reader maps lines to their list by name, not
// by geometry, so lines of an overflowing list that fall below its box still
// belong to it.
// design.list.bullet: image (core's item.bulletImage, the deck's icon logo) makes every entry marker a native picture bullet.
// The package writer embeds the media and its relationship through one picture per slide (OPF bullet image); packaging removes
// that picture and points each marker paragraph at the relationship with a:buBlip. An icon that cannot be embedded
// keeps the character bullets, as the preview does.
async function addMeasuredList(slide,fit,context,path,bulletImage,presentation,slideIndex,options,numbered=false,align,keepLevels=false) {
  // RR-33: a numbered list writes native auto-numbers (a:buAutoNum) at core's marker geometry. Core older than the numbering
  // release composes bullet markers, so nothing numbered can be written; say so instead of exporting bullets silently.
  if(numbered&&!fit.listEntries.some(entry=>entry.marker.number))options.onDiagnostic?.({code:'numbering-unsupported-core',path,message:'The installed @openpresentation/opf does not compose numbered lists (numbering), so the list is exported with bullets. Use a core release that supports numbering.'});
  let picture=false;
  if(bulletImage){
    const part=`ppt/slides/slide${slideIndex+1}.xml`;
    if(context.bulletImages.has(part))picture=context.bulletImages.get(part);
    else{
      // A picture bullet (a:buBlip) can only reference a raster: an SVG icon is its PNG fallback.
      const outcome={box:{w:.5,h:.5}};
      const resolved=await resolveImage(bulletImage.source,presentation,options,bulletImage.path,outcome);
      if(resolved){
        slide.addImage({...resolved,objectName:bulletImageName(),x:0,y:0,w:.1,h:.1,altText:''});
        picture=true;
        // LH-29: the preview draws the SVG icon as vectors; PowerPoint's picture bullet is that PNG.
        if(outcome.svg)options.onDiagnostic?.({code:'export-lossy',feature:'svg-rasterized',path:bulletImage.path,message:'A picture bullet can only be a raster in PowerPoint (a:buBlip), so the SVG icon exports as its PNG; it can look soft when the slide is enlarged.'});
      }else if(!outcome.reported)options.onDiagnostic?.({code:'unresolved-asset',path:bulletImage.path,message:'A picture bullet needs an embedded raster, a declared asset or a host imageResolver; the character bullets were exported instead.'});
      context.bulletImages.set(part,picture);
    }
  }
  let lineNumber=0;
  for(const entry of fit.listEntries){
    // opf#1957: an entry on a diagram's node: its own alignment, and its text in the color that reads on the node.
    const entryAlign=entry.align??align,ink=entry.paint&&{hex:normalizeHex(entry.paint.hex),color:iconColor(entry.paint,context)};
    // FR-12: a number's chip (core entry.numberChip, numbering[].chip): a native preset shape behind the paragraph's auto-number, named and
    // tagged for the import, which reads it back as the level's chip.
    if(entry.numberChip){
      const chip=entry.numberChip,name=`OPF number chip ${path} ${entry.index}`,radius=chip.diameter/2;
      slide.addShape(chip.shape??'ellipse',{x:(chip.cx-radius)/96,y:(chip.cy-radius)/96,w:chip.diameter/96,h:chip.diameter/96,fill:{color:iconColor(chip.colors.chip,context)},line:{type:'none'},objectName:name});
      context.numberChipTags?.set(name,{v:1,path:`${path}.${entry.index}`,level:entry.level,chip:entry.marker.number?.chip??{}});
    }
    const addLines=(text,box,color,native,withBullet)=>{
      text.richLines.forEach((line,index)=>{
        // design.list.bullet: none (entry.marker.none): the first line has no marker, no inset and no hanging indent (a:buNone); core
        // already moved a nested level's text box, so the paragraph carries no indent level.
        const first=withBullet&&index===0,markerless=first&&entry.marker.none===true,level=Math.min(8,entry.level),inset=first&&!markerless?entry.marker.indent*(level+1):0;
        // Right to left (RR-05): the bullet column is at the right, so the first line's box extends right to hold it and the paragraph
        // is rtl with its text aligned to the right; marL/indent are the start-side margin and hanging indent in PowerPoint.
        const entryRtl=entry.direction==='rtl';
        const lineDirection=(text.directions?.[index])??entry.direction;
        // SH-09: a centered line (an entry on a pyramid's or matrix's node) is its own width, centered in the entry's box, as core measured it
        // without the space it broke at; it starts at its start edge.
        // A line whose whitespace hangs at its soft wrap is centered by its glyphs, its box as wide as its text with that whitespace.
        const hang=line.hang>0?line.hang:0,glyphs=hang?line.advance-hang:line.width;
        // (PowerPoint puts the whitespace of a line whose text is right to left on its left, before its glyphs: annotation-export.js.)
        const textRtl=hang>0&&paragraphDirection(line.fragments.map(fragment=>fragment.text).join(''),'rtl')==='rtl';
        const centered=entryAlign==='center'&&!inset,offset=centered?Math.max(0,(box.width-glyphs)/2)-(textRtl?hang:0):0;
        const region=centered?{x:(box.x+offset)/96,y:(box.y+line.y)/96,w:Math.max(1,hang?line.advance:line.width)/96,h:line.height/96}:{x:(entryRtl?box.x:box.x-inset)/96,y:(box.y+line.y)/96,w:(box.width+inset)/96,h:line.height/96};
        const lineAlign=physicalAlignment('left',lineDirection);
        const objectName=`OPF list ${path} line ${lineNumber++}`;
        context.revealParts?.set(objectName,{path:`${path}.${entry.index}`});
        const fragmentPlan=planNativeTextFragments(line,{rtl:lineDirection==='rtl',originX:box.x+(lineAlign==='right'?box.width-line.width:lineAlign==='center'?(box.width-line.width)/2:0),measurement:options.textMeasurement,profile:language=>context.nativeFragmentProfile(language,context.slideIndex)});
        context.nativeTextFragments.remember(context.slideIndex,objectName,fragmentPlan);
        const number=first?entry.marker.number:undefined;
        // FR-12: a level's numbering color without a chip, as written, on the entry's first line (its a:buClr holds the resolved color).
        if(number&&number.color!==undefined&&!entry.numberChip)context.numberChipTags?.set(objectName,{v:1,path:`${path}.${entry.index}`,level:entry.level,color:number.color});
        context.nativeLatinSlots.remember(context.slideIndex,objectName,line.fragments.map(fragment=>({text:fragment.text,source:fragment.run.text,start:fragment.start,end:fragment.end,style:fragment.style,sourceRun:fragment.runIndex,marker:fragment.kind==='marker'})),path);
        // FR-12: a marker's own color (core entry.marker.paint: design.list.bullet's color, a level's numbering color, a number chip's digit color).
        if(first&&!markerless)context.listMarkers.set(objectName,{...listMarker(entry.marker,context,options),picture:number?false:picture});
        const paragraph=first&&!markerless?{bullet:number?{type:'number',style:autoNumScheme(number.style,number.suffix),startAt:number.value,indent:entry.marker.indent*.75}:{characterCode:entry.marker.text.codePointAt(0).toString(16).padStart(4,'0'),indent:entry.marker.indent*.75},indentLevel:level}:{bullet:false,...(keepLevels||entry.plain&&level?{indentLevel:level}:{})};
        const runs=richLineRuns(line,color,native,context,path);
        if(!runs.length)runs.push({text:'',options:{}});
        // Keep paragraph intent identical across runs. ZIP normalization below
        // removes the duplicate paragraph-property nodes emitted by the package writer.
        for(const run of runs)Object.assign(run.options,paragraph,lineDirection==='rtl'?{rtlMode:true}:{});
        slide.addText(runs,{...textBoxOptions(region,context,text.fontSize*.75),fontFace:nativeFontOptions(entry.marker.style).fontFace,objectName,align:lineAlign,fit:'none',wrap:false,lineSpacingMultiple:1,...paragraph});
      });
    };
    // LH-133: a glossary's term (entry.accent) is written in the tag's color on its backdrop, as the preview draws it.
    if(entry.accent)addLines(entry.text,entry.textBox,eyebrowHex(context),eyebrowColor(context),true);
    else addLines(entry.text,entry.textBox,ink?.hex??context.colors.text,ink?.color??context.textColor,true);
    if(entry.description)addLines(entry.description,entry.descriptionBox,ink?.hex??context.colors.mutedText,ink?.color??context.mutedColor,false);
  }
  // LH-08: a list drawn as ruled rows (design.list.style: rows): core's hairlines between its rows as native lines, LIST_RULE_WIDTH thick in
  // the scheme's border neutral, as the preview draws them. The export draws them again from the list, so import reads them as no content.
  // DD-28: on a dark ground (the item's card, else the slide) the neutral is a tint of the text over it (core hairlineColor), as the preview.
  // LH-133: an accent rule (over a cell of a grid of questions) is LIST_ACCENT_RULE_WIDTH thick in the tag's color on its backdrop.
  if(fit.rules?.length){
    const scale=Math.min(context.dimensions.widthInches,context.dimensions.heightInches)*96/720,color=normalizeHex(context.roles?.neutrals?hairlineColor('border',context.cardFill??`#${normalizeHex(context.colors.background)}`,context.roles):`#${context.colors.border}`);
    // LH-136: the accent rule over a display heading is a native line of core's thickness; LH-133's accent rules over question cells are
    // LIST_ACCENT_RULE_WIDTH thick. Both are in the tag's color on their backdrop.
    fit.rules.forEach((rule,index)=>slide.addShape('line',{x:rule.x/96,y:rule.y/96,w:rule.width/96,h:0,line:{color:rule.accent?normalizeHex(eyebrowHex(context)):color,width:(rule.thickness??(rule.accent?LIST_ACCENT_RULE_WIDTH:LIST_RULE_WIDTH)*scale)*.75},objectName:`OPF list rule ${path} ${index}`}));
  }
}

function addListPayload(slide, items, region, context) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) {
    slide.addText("", textBoxOptions(region, context, 16));
    return;
  }

  const runs = [];
  for (let index = 0; index < list.length; index += 1) {
    const item = list[index];
    const level = isPlainObject(item) && Number.isInteger(item.level) ? item.level : 0;
    runs.push({
      text: stringifyText(isPlainObject(item) ? item.text : item),
      options: {
        bullet: { type: "bullet", indent: 14 + level * 14 },
        breakLine: index < list.length - 1 || Boolean(isPlainObject(item) && item.description),
        color: context.textColor,
        fontFace: context.fonts.body,
        fontSize: 15
      }
    });
    if (isPlainObject(item) && item.description) {
      runs.push({
        text: stringifyText(item.description),
        options: {
          breakLine: index < list.length - 1,
          color: context.mutedColor,
          fontFace: context.fonts.body,
          fontSize: 11,
          margin: [0, 0, 0, 18 + level * 14]
        }
      });
    }
  }

  slide.addText(runs, textBoxOptions(region, context, 15));
}

// A content picture outside an image block (a timeline event image): one native picture contained in its region.
// Generated furniture is never grouped (src/master-furniture.js), so a furniture part passes {group: false}.
async function addImagePayload(slide, presentation, asset, region, path, context, options, {group = true, alt} = {}) {
  const name = await addImagePicture(slide, presentation, asset, region, path, context, options, {fit: 'contain', ...(alt === undefined ? {} : {alt})});
  if (!name) addImagePlaceholder(slide, presentation, asset, region, path, context, options, {group});
  return name;
}

// One native image picture at `box` (inches), fitted at packaging (src/image-provenance.js placeImages). `treatment` is
// what OPF_IMAGE_V1 stores (the authored block fields); without it the picture is untagged. Returns the picture's object
// name, or undefined when the source could not be embedded (the caller draws the unavailable-image panel).
async function addImagePicture(slide, presentation, asset, box, path, context, options, {fit, focus, effects = null, shrink = true, treatment, alt, role = 'block', objectName, src, measured, hyperlink, unresolved, drawing} = {}) {
  const outcome = { box, cover: fit === 'cover' };
  // A drawing in the deck's colors is drawn in place of the asset's file (background-drawing.js); the asset still names and describes it.
  const resolved = await resolveImage(drawing ? drawingSource(drawing) : asset, presentation, options, path, outcome);
  // RR-105: the picture's aspect ratio, read from the embedded source, for a caller that places something on the drawn picture.
  if (measured && typeof resolved?.data === 'string') measured.aspect = intrinsicImageAspect(resolved.data);
  if (!resolved) {
    // RR-59 (AUTO-26): a content picture never vanishes silently. A background names its own fallback (the slide color).
    if (!outcome.reported) options.onDiagnostic?.(role === 'background' ? backgroundUnresolved(path) : {code: "unresolved-asset", path, reason: "unresolved-source", message: unresolved ?? "The image needs an embedded raster, a declared asset or a host imageResolver; the image exports as the unavailable-image placeholder. Remote images are never fetched."});
    return undefined;
  }
  const name = objectName ?? imageName(1 + [...context.images.keys()].filter(key => /^OPF image \d+$/.test(key)).length);
  // PowerPoint applies opacity (a:alphaModFix), grayscale (a:grayscl) and the border (a:ln) to an SVG picture (native check
  // 2026-10-01). A duotone recolor and a non-rectangular mask are not confirmed on an SVG picture, and a tiled picture fill
  // cannot carry an SVG: with any of them the SVG stays its PNG raster, so the effect applies as in the preview.
  if (outcome.svg) {
    const treated = [effects?.recolor?.type === 'duotone' && 'duotone recolor', effects?.shape && effects.shape.preset !== 'rect' && 'shape', fit === 'tile' && 'tile fit'].filter(Boolean);
    if (treated.length) options.onDiagnostic?.({ code: 'export-lossy', feature: 'svg-rasterized', path, message: `An SVG image with ${treated.join(', ')} exports as its PNG raster, so the effect applies as in the preview; PowerPoint has not been confirmed to apply it to an SVG picture.` });
    else context.svgPictures.set(name, outcome.svg);
  }
  const text = alt !== undefined ? alt : assetAlt(asset, presentation);
  // RR-94: the authored relative path or URL is recorded with the picture's media key; an SVG imports from its own part, so it is not.
  context.images.set(name, { slide: context.slidePath, role, path, box, fit, focus, shrink, effects, ...(treatment !== undefined ? {treatment} : {}), ...(src !== undefined && !outcome.svg ? {src} : {}) });
  context.pictureText.set(name, pictureText(text, asset, presentation));
  slide.addImage({ ...resolved, objectName: name, x: box.x, y: box.y, w: box.w, h: box.h, altText: text, ...(hyperlink ? { hyperlink } : {}) });
  return name;
}

// The native effects of an image treatment, resolved in the slide's color context: core's mask (item.image.shape), the
// stroke (SH-02: every stroke property, src/shape-blocks.js lineXml), opacity and recolor.
function imageEffects(image, context) {
  const paint = (entry, fallback) => {
    const raw = exportColor(entry, context, fallback).replace(/^#/, '');
    return { hex: normalizeHex(raw, fallback), alpha: /^[0-9a-f]{8}$/i.test(raw) ? parseInt(raw.slice(6), 16) / 255 : 1 };
  };
  return {
    shape: image.shape ?? null,
    strokeXml: image.stroke ? lineXml(image.stroke, shapePaint(context), shapePalette(context), image.box) : null,
    // image.shadow (core image.effects), after the line as a shape's effects are.
    effectXml: image.effects ? drawEffects({effects: {shadow: image.effects.shadow}, effectScale: image.effects.scale}, shapePaint(context)) : null,
    opacity: image.opacity ?? null,
    recolor: image.recolor?.type === 'grayscale' ? { type: 'grayscale' }
      : image.recolor?.type === 'duotone' ? { type: 'duotone', dark: paint(image.recolor.dark, '000000'), light: paint(image.recolor.light, 'FFFFFF') } : null,
    paint
  };
}

const sixDigit = value => typeof value === 'string' && /^#?[0-9a-f]{6}$/i.test(value.trim()) ? value.trim().replace(/^#/, '').toUpperCase() : undefined;
const THEME_SLOT_VALUES = Object.freeze({dark1: 'dk1', light1: 'lt1', dark2: 'dk2', light2: 'lt2'});
// SH-02: a ColorRef as a shape's or picture line's DrawingML color: its RRGGBB and alpha, and the slide's scheme value where the reference
// names a slot or role the deck theme holds exactly (schemeColorValue), so it is written as a theme color.
function shapePaint(context) {
  return (entry, fallback) => {
    const raw = exportColor(entry, context, fallback).replace(/^#/, ''), hex = normalizeHex(raw.slice(0, 6), fallback);
    const alpha = /^[0-9a-f]{8}$/i.test(raw) ? parseInt(raw.slice(6), 16) / 255 : 1;
    // A slot the slide's color map does not reach (dark1 on a dark variant's slide) is written by its own name (dk1), which PowerPoint
    // reads from the theme directly, where the deck theme holds exactly that color.
    const slot = typeof entry === 'string' && !context.schemeOverride ? THEME_SLOT_VALUES[entry.trim()] : undefined;
    const scheme = typeof entry === 'string' ? schemeColorValue(entry, `#${hex}`, context) ?? (slot && sixDigit(context.themeColors?.[entry.trim()]) === hex && sixDigit(themeSlotColors(context.colorScheme)[entry.trim()]) === hex ? slot : undefined) : undefined;
    return { hex, alpha, ...(scheme ? {scheme} : {}) };
  };
}

// SH-02: the colors a shape's drawing falls back to: the primary (a style's accent1), the slide background and the neutral line.
function shapePalette(context) {
  return { primary: normalizeHex(context.roles?.primary ?? context.colors.accent), background: normalizeHex(context.colors.background), border: normalizeHex(context.roles?.neutrals?.border?.hex ?? `#${context.colors.border}`) };
}

// SH-02: a shape block (core ComposedItem.shape) as one native shape (src/shape-blocks.js): the package writer writes the shape and its runs at
// core's fitted size, centered, with the text color that reads on the drawn fill; writeShapeBlocks then writes core's geometry, fill,
// line, style and text body. The style's derived colors (a darker accent line, a lighter fill) are written as theme colors with
// a:lumMod and a:lumOff, as the authored ones are.
async function addShapeItem(slide, item, slideIndex, context, deck, addPicture, withChips = icon => icon) {
  const shape = item.shape, name = `OPF shape ${item.path}`, palette = shapePalette(context);
  const paint = shapePaint(context);
  // The slide's table is built again with its context, so the shape's derived colors are kept apart and merged when the part is written.
  const table = deck.slideSchemeColors?.[slideIndex]?.table;
  if (table) {
    const own = deck.shapeSchemeColors.get(slideIndex) ?? new Map(), view = new Map([...table, ...own]);
    addTransformedColors(view, reference => exportColor(reference, context, '000000'), shape.fill, shape.stroke, shape.styleRef, shape.textColor, shape.textBackdrop, shape.effects);
    for (const [hex, entry] of view) if (!table.has(hex)) own.set(hex, entry);
    deck.shapeSchemeColors.set(slideIndex, own);
  }
  const backdrop = shape.textBackdrop === undefined ? `#${normalizeHex(context.colors.background)}` : `#${paint(shape.textBackdrop, palette.background).hex}`;
  const preferred = `#${paint(shape.textColor, normalizeHex(context.colors.text)).hex}`, slideText = `#${normalizeHex(context.colors.text)}`, slideBackground = `#${normalizeHex(context.colors.background)}`;
  const drawn = shapeTextColor(backdrop, preferred, slideText, slideBackground);
  // The color as a theme color where the reference names one (the style's, else the slide's text or background role).
  const textHex = nativeColor(drawn === preferred ? shape.textColor : drawn === slideText ? 'text' : 'background', drawn, context);
  const fit = item.text, size = fit ? fit.fontSize * .75 : 18;
  const lineHeight = fit ? (fit.richLines?.[0]?.height ?? fit.lineHeight ?? fit.fontSize * 1.22) * .75 : undefined;
  const value = item.payload?.text, runs = [];
  // FR-17: a shape's text is centered unless the shape or a run asks otherwise (`align`). Then every run carries its paragraph's alignment
  // (the package writer starts a paragraph where the alignment changes, so the runs of one paragraph must agree): the physical edge of the logical
  // alignment, with rtl="1" for a right-to-left paragraph of a right-to-left deck. A shape with none of them is written as before.
  const aligned = item.payload?.align !== undefined || (Array.isArray(value) && value.some(run => run && typeof run === 'object' && run.align !== undefined));
  const paragraphAligns = [], paragraphStarts = [];
  if (aligned) {
    let offset = 0, open = true, taken = false;
    for (const run of Array.isArray(value) ? value : [value ?? '']) {
      const text = typeof run === 'string' ? run : run?.text ?? '', own = typeof run === 'object' ? run?.align : undefined;
      text.split(/(\r\n|\r|\n)/).forEach((part, index) => {
        if (index % 2 === 1) { open = true; taken = false; offset += part.length; return; }
        if (open) { paragraphStarts.push(offset); paragraphAligns.push(undefined); open = false; taken = false; }
        if (part.length && own !== undefined && !taken) { paragraphAligns[paragraphAligns.length - 1] = own; taken = true; }
        offset += part.length;
      });
    }
  }
  const wholeText = Array.isArray(value) ? value.map(run => typeof run === 'string' ? run : run?.text ?? '').join('') : String(value ?? '');
  const directionAt = aligned && item.text?.directions ? paragraphDirectionAt(wholeText, 'rtl') : undefined;
  let paragraph = 0;
  const alignOf = index => {
    const logical = {start: 'left', center: 'center', end: 'right'}[paragraphAligns[index]] ?? item.alignment ?? 'center', rtl = directionAt?.(paragraphStarts[index] ?? 0) === 'rtl';
    return {align: physicalAlignment(logical, rtl ? 'rtl' : 'ltr'), ...(rtl ? {rtlMode: true} : {})};
  };
  const style = item.textStyle ?? {fontFamily: context.fonts.body, fontWeight: 400};
  const base = {...nativeFontOptions(style), ...eyebrowOptions(style, fit?.fontSize ?? 24), ...(shape.textBold ? {bold: true} : {}), fontSize: size, color: textHex};
  // FR-13: the shape's or overlay's paragraphSpacing (a multiple of the size) as space before every paragraph after the first; its
  // lineSpacing is already in the exact pitch (core's line height).
  const paragraphGap = typeof item.payload?.paragraphSpacing === 'number' && fit ? Math.round(item.payload.paragraphSpacing * fit.fontSize * .75 * 100) / 100 : 0;
  let paragraphStart = false;
  // E3: a written run size is written as the preview drew it (core fitShapeText): as written, or scaled with the whole text when its lines
  // did not fit the shape. A run's own fragment gives its size; a run without one (empty, or a superscript, drawn smaller) takes the text's
  // scale, read from a run drawn at its normal size.
  const fragments = (fit?.richLines ?? []).flatMap(line => line.fragments).filter(fragment => !fragment.kind && !fragment.run?.superscript && !fragment.run?.subscript);
  const writtenAt = index => Array.isArray(value) && typeof value[index]?.fontSize === 'number' && value[index].fontSize > 0 ? value[index].fontSize : undefined;
  const scaled = fragments.find(fragment => writtenAt(fragment.runIndex) !== undefined), factor = scaled ? scaled.fontSize * .75 / writtenAt(scaled.runIndex) : 1;
  const drawnSize = index => {
    const own = fragments.find(fragment => fragment.runIndex === index);
    return Math.round((own ? own.fontSize * .75 : writtenAt(index) * factor) * 100) / 100;
  };
  const push = (text, run = {}, at = -1) => {
    const lines = String(text).split(/\r\n|\r|\n/);
    lines.forEach((line, index) => {
      const own = {...base, ...runTypography(run, style, fit?.fontSize ?? 24), ...(run.bold !== undefined && run.fontWeight === undefined ? {bold: run.bold} : {}), ...(run.italic !== undefined ? {italic: run.italic} : {}), ...(run.underline ? {underline: {style: 'sng'}} : {}), ...(run.strikethrough ? {strike: 'sngStrike'} : {}),
        ...(run.color !== undefined && run.color !== '' ? {color: exportTextColor(run.color, context, textHex, backdrop).slice(0, 6)} : {}), ...(exportHyperlink(run.link, context) ? {hyperlink: exportHyperlink(run.link, context), color: linkColor(run, run.color !== undefined && run.color !== '' ? exportTextColor(run.color, context, textHex, backdrop).slice(0, 6) : textHex, context)} : {}),
        ...(typeof run.fontFamily === 'string' ? {fontFace: run.fontFamily} : {}), ...(writtenAt(at) !== undefined ? {fontSize: drawnSize(at)} : {}), ...(run.superscript ? {baseline: SUPERSCRIPT} : run.subscript ? {baseline: SUBSCRIPT} : {}),
        ...(aligned ? alignOf(Math.min(paragraph, Math.max(0, paragraphAligns.length - 1))) : {}),
        ...(index < lines.length - 1 ? {breakLine: true} : {}), ...(paragraphStart && paragraphGap ? {paraSpaceBefore: paragraphGap} : {})};
      paragraphStart = index < lines.length - 1;
      if (index < lines.length - 1) paragraph += 1;
      // LH-11: a space core's line breaker never breaks at ("16 px") is written as a no-break space, so PowerPoint wraps the shape's text as the preview does.
      runs.push({text: bindNoBreak(line), options: own});
    });
  };
  if (typeof value === 'string') push(value);
  else if (Array.isArray(value)) value.forEach((run, index) => typeof run === 'string' ? push(run) : push(run?.text ?? '', run ?? {}, index));
  if (runs.length) assertXmlText(runs.map(run => run.text).join(''), `${item.path}.text`);
  const box = shape.box;
  // Text on a curve (core shape.curve) is a shape of its own right after this one, grouped with it in the finished part (groupShapeIcons).
  slide.addText(runs.length && !shape.curve ? runs : '', {x: box.x / 96, y: box.y / 96, w: box.width / 96, h: box.height / 96, objectName: name, ...base, align: aligned ? alignOf(0).align : 'center', valign: 'middle', margin: 0, paraSpaceAfter: 0, paraSpaceBefore: 0,
    ...(lineHeight ? {lineSpacing: Math.round(lineHeight * 100) / 100} : {}), fit: 'none'});
  deck.shapeBlocks.set(name, {...shapeBlockRecord(shape, paint, palette), ...(shape.link ? (slideLinkNumber(shape.link, context) !== undefined ? {slide: slideLinkNumber(shape.link, context)} : /^slide:/.test(shape.link) ? {} : {link: shape.link}) : {})});
  if (shape.curve && runs.length) {
    const warp = shape.curve.warp.box, curved = curvedTextName(item.path);
    slide.addText(runs, {x: warp.x / 96, y: warp.y / 96, w: warp.width / 96, h: warp.height / 96, objectName: curved, ...base, align: aligned ? alignOf(0).align : 'center', valign: 'middle', margin: 0, paraSpaceAfter: 0, paraSpaceBefore: 0, fit: 'none', isTextBox: true});
    deck.shapeBlocks.set(curved, curvedTextRecord(shape));
    deck.shapeIconGroups.add(item.path);
  }
  // FR-12: the shape's icon (core item.shapeIcon): its glyph shapes (or picture) right after the shape, grouped with it in the finished part
  // (groupShapeIcons); the tag also carries the shape's icon and its padding as written (null: none), since the text body's insets
  // hold the room core made for the glyph, which import must not read as the author's padding.
  if (item.shapeIcon) {
    await addIcons(slide, [{...withChips(item.shapeIcon), written: item.payload?.icon, shapePadding: item.payload?.padding ?? null}], context, deck.iconTags, addPicture);
    deck.shapeIconGroups.add(item.path);
  }
  return name;
}

// SH-04: one layer of the slide's overlay. An overlay shape is a shape block item (core ComposedOverlayShape), written as one: `OPF shape slides.N.shapes.I`.
// A connector (core ComposedConnector) is a placeholder line named `OPF connector slides.N.shapes.I` that writeConnectors replaces by its
// p:cxnSp in the finished slide part, glued to the native shapes at its ends (src/connectors.js).
/** A slide's decoration (core geometry.decoration) as entries of the slide, so that the native names of every slide's shapes are its own. */
const decorationOf = (geometry, slideIndex) => (geometry.decoration ?? []).map((entry, index) => ({...entry, path: `slides.${slideIndex}.design.decoration.${index}`}));
async function addOverlayShapes(slide, geometry, slideIndex, context, deck, layer, addPicture, overlayPicture) {
  deck.overlayGroups.push(...overlayGroupMembers(geometry.overlayShapes ?? [], layer));
  // The back layer (overlay shapes with layer back) goes before the content shapes in the shape tree; the front layer and every connector after.
  for (const entry of (geometry.overlayShapes ?? []).filter(entry => (entry.kind === 'shape' && entry.layer === 'back' ? 'back' : 'front') === layer)) {
    // A shape at a point of a chart moves with it, in one group. One with an icon is a group of its own already.
    if (entry.attachedTo?.chartPoint && !entry.shapeIcon) deck.chartCallouts.set(`OPF shape ${entry.path}`, entry.attachedTo.ref);
    if (entry.picture) { await overlayPicture(entry); continue; }
    if (entry.kind === 'shape') { await addShapeItem(slide, entry, slideIndex, context, deck, addPicture); continue; }
    if (!entry.paths?.length) continue;
    const name = connectorName(entry.path), paint = shapePaint(context), palette = shapePalette(context);
    const table = deck.slideSchemeColors?.[slideIndex]?.table;
    if (table) {
      const own = deck.shapeSchemeColors.get(slideIndex) ?? new Map(), view = new Map([...table, ...own]);
      addTransformedColors(view, reference => exportColor(reference, context, '000000'), entry.stroke);
      for (const [hex, value] of view) if (!table.has(hex)) own.set(hex, value);
      deck.shapeSchemeColors.set(slideIndex, own);
    }
    deck.connectors.set(name, connectorRecord(entry, paint, palette, {from: connectorGlue(entry.from, geometry, slideIndex, deck), to: connectorGlue(entry.to, geometry, slideIndex, deck)}));
    slide.addShape('line', {x: entry.box.x / 96, y: entry.box.y / 96, w: entry.box.width / 96, h: entry.box.height / 96, objectName: name, line: {color: '000000', width: 1}});
  }
}

// SH-04: the native shape a connector end glues to (its object name and core's site index): an overlay shape or shape block, a block's
// picture, or the card of a block drawn on one; a group, or a block drawn as several native shapes (a text's line boxes), glues to none.
function connectorGlue(end, geometry, slideIndex, deck) {
  if (end.target === 'shape') return {name: `OPF shape ${end.ref}`, site: end.site};
  if (end.target !== 'block') return undefined;
  const block = end.ref.slice(0, end.ref.lastIndexOf('.')), items = geometry.items.filter(item => item.path.startsWith(`${block}.`) && !item.path.slice(block.length + 1).startsWith('blocks.'));
  const item = items.length === 1 ? items[0] : undefined;
  if (!item) return undefined;
  if (item.shape) return {name: `OPF shape ${item.path}`, site: end.site};
  if (item.frameBox && item.blockSurface === undefined) return {name: `OPF card ${item.path}`, site: end.site};
  if (item.image) {
    const name = [...deck.images].find(([, record]) => record.slide === `slides.${slideIndex}` && record.path === item.path)?.[0];
    return name === undefined ? undefined : {name, site: end.site};
  }
  return undefined;
}

// An overlay (core ComposedOverlay) as one native shape directly above its picture: the frame's shape, or an edge band.
function addImageOverlay(slide, overlay, authored, name, owner, context, effects) {
  const {hex, alpha} = effects.paint(overlay.color, context.colors.text);
  context.imageOverlays.set(name, { slide: context.slidePath, owner, box: overlay.box, shape: overlay.shape, hex, alpha, opacity: overlay.opacity, overlay: authored });
  slide.addShape('rect', { x: overlay.box.x / 96, y: overlay.box.y / 96, w: overlay.box.width / 96, h: overlay.box.height / 96, objectName: name, fill: { color: hex } });
}

// The authored value at an OPF path the composition names (`slides.N.blocks.I`, `slides.N.design.background`,
// `design.background`); `theme` is the resolved theme record's background.
function authoredAt(presentation, path, slideContext) {
  if (path === 'theme') return slideContext.core?.resolved?.theme?.background;
  let value = presentation;
  for (const key of path.split('.')) value = value?.[/^\d+$/.test(key) ? Number(key) : key];
  return value;
}

// An image block (core ComposedItem.image): the picture at core's frame with its fit, focus and treatment, then its
// overlay directly above. An unchanged picture and overlay import back as the same block (OPF_IMAGE_V1).
async function addImageItem(slide, presentation, item, slideIndex, context, options) {
  const image = item.image;
  const box = { x: image.box.x / 96, y: image.box.y / 96, w: image.box.width / 96, h: image.box.height / 96 };
  const block = isPlainObject(item.payload) ? item.payload : {};
  const treatment = Object.fromEntries(IMAGE_TREATMENT_KEYS.filter(key => key !== 'overlay' && block[key] !== undefined).map(key => [key, structuredClone(block[key])]));
  const effects = imageEffects(image, context);
  const treated = Boolean(effects.strokeXml || effects.opacity !== null || effects.recolor || image.overlay || (effects.shape && effects.shape.preset !== 'rect'));
  // RR-94: every image block is tagged (an empty treatment when it has none), so an unchanged picture re-imports without a crop
  // diagnostic, and one authored from a relative path or URL records that source to give it back.
  const source = recordableImageSource(item.value);
  // A drawing in the deck's colors is its marks as native shapes, grouped, unless a treatment applies to it as one picture.
  const drawing = treated || effects.effectXml || image.callouts?.length ? undefined : nativeImageDrawing(image);
  if (drawing) {
    const panel = `OPF image drawing ${context.imagePlaceholders.size + 1}`;
    context.imagePlaceholders.set(panel, assetAlt(item.value, presentation));
    context.imagePlaceholderGroups.add(panel);
    addImageDrawing(slide, drawing, image, panel, context);
    recordImageBlock(panel, item, slideIndex, context);
    return panel;
  }
  const measured = {};
  // A plain contained picture in the flow is framed by the picture itself (0.14 content images); a treated or placed one
  // keeps core's frame (0.14 slide images), so its mask, line and overlay apply to that frame.
  const name = await addImagePicture(slide, presentation, item.value, box, item.path, { ...context, slidePath: `slides.${slideIndex}` }, options, {
    fit: image.fit, focus: image.focus, effects: treated || effects.effectXml ? effects : null, shrink: !treated && !image.placement, treatment, src: source, measured, drawing: image.drawing
  });
  if (!name) {
    const panel = addImagePlaceholder(slide, presentation, item.value, box, item.path, context, options);
    // opf-pptx#221: in full mode the panel records the authored image and the block's own fields, so import restores the block.
    recordImageBlock(panel, item, slideIndex, context);
    // Unavailable pixels have no trustworthy native picture owner. Keep labels as ordinary editable text, without stale source restoration.
    const recorded = context.imagePlaceholderTags.get(panel);
    if (recorded?.image && typeof recorded.image === 'object') delete recorded.image.callouts;
    addImageCalloutItems(slide, item, undefined, context, options);
    return panel;
  }
  // RR-105: the overlay covers the drawn picture, also when core could not read the picture's aspect (the preview measures it the same way).
  const overlay = image.overlay && !image.picture && image.fit === 'contain' ? pictureOverlay(image, measured.aspect) : image.overlay;
  if (overlay) addImageOverlay(slide, overlay, structuredClone(block.overlay), imageOverlayName(name), name, { ...context, slidePath: `slides.${slideIndex}` }, effects);
  addImageCalloutItems(slide, item, name, context, options);
  return name;
}

function recordImageBlock(panel, item, slideIndex, context) {
  if (context.provenanceMode !== 'full') return;
  const block = isPlainObject(item.payload) ? item.payload : {}, fields = Object.fromEntries(IMAGE_TREATMENT_KEYS.filter(key => block[key] !== undefined).map(key => [key, structuredClone(block[key])]));
  context.imagePlaceholderTags.set(panel, {v: 1, slide: `slides.${slideIndex}`, path: item.path, image: structuredClone(pictureItself(item.value)), ...(Object.keys(fields).length ? {treatment: fields} : {})});
}

// FR-24: an overlay picture (core ComposedOverlayShape.picture): a native p:pic with the image block's treatment, named as an overlay shape is.
async function addOverlayPicture(slide, presentation, entry, slideIndex, context, options) {
  // The entry's own keys over its picture's settings (`shape` and `adjust` are the entry's here: core lays the mask out as the frame's preset).
  const {image, value, path} = entry.picture, settings = entry.payload.image, authored = {...(isPlainObject(settings) ? settings : {}), ...entry.payload}, effects = imageEffects(image, context);
  const box = {x: image.box.x / 96, y: image.box.y / 96, w: image.box.width / 96, h: image.box.height / 96};
  const name = await addImagePicture(slide, presentation, value, box, entry.path, {...context, slidePath: `slides.${slideIndex}`}, options, {
    fit: image.fit, focus: image.focus, effects: effects.strokeXml || effects.effectXml || effects.opacity !== null || effects.recolor || (effects.shape && effects.shape.preset !== 'rect') ? effects : null, shrink: false, role: 'overlay', objectName: `OPF shape ${entry.path}`, drawing: image.drawing,
    treatment: Object.fromEntries(OVERLAY_PICTURE_KEYS.filter(key => authored[key] !== undefined).map(key => [key, structuredClone(authored[key])])), src: recordableImageSource(value), ...(authored.alt !== undefined ? {alt: authored.alt} : {})
  });
  if (!name) return addImagePlaceholder(slide, presentation, value, box, path, context, options);
  Object.assign(context.images.get(name), {hidden: authored.hidden === true, decorative: authored.alt === ''});
  return name;
}

// Text panels are independent native rectangles and measured line boxes, painted above the picture mask/overlay.
function addImageCalloutItems(slide, item, owner, context, options) {
  for (const [index, callout] of (item.image.callouts ?? []).entries()) {
    const objectName = `OPF image callout ${owner ?? item.path} ${index}`;
    const box = callout.box;
    slide.addShape('rect', {x: box.x / 96, y: box.y / 96, w: box.width / 96, h: box.height / 96, fill: {color: pptxColor(context.colors.background)}, line: {transparency: 100}, objectName});
    if (owner) {
      // Core leaves out a callout it cannot draw, so the source is the one the composed path names.
      const source = item.value.callouts[Number(callout.path.slice(callout.path.lastIndexOf('.') + 1))];
      context.imageCalloutTags.set(objectName, {v: 1, owner, index, total: item.image.callouts.length, role: 'panel', frame: {x: source.x, y: source.y, width: source.width, height: source.height}, lines: callout.fit.lines.length});
    }
    addMeasuredPayloadText(slide, callout.text, callout.textBox, context, options, {color: context.colors.text, path: callout.path + '.text', fit: callout.fit, textStyle: callout.textStyle, align: 'center', keepEmpty: true, diagnosticsHandled: true, objectName, ...(owner ? {imageCallout: {owner, index}} : {})});
  }
}

// The palette a diagram is painted in: core's diagramPalette from the slide's resolved design, with the inputs opf-render's
// slideDiagramPalette uses, so the picture has the preview's colors: the surface it stands on (its card's fill, else the slide
// background, or the emphasis surface), the slide's text and muted text, the scheme and the variant's accent order, the scheme's
// dark1 and light1, and the body and code families the slide was composed in.
function exportDiagramPalette(item, context) {
  const scheme = context.colorScheme ?? {};
  const card = item.frameBox && item.blockSurface === undefined ? context.roles?.neutrals?.card?.hex : undefined;
  return diagramPalette({
    surface: card ?? context.cardFill ?? `#${normalizeHex(context.colors.background)}`,
    text: `#${normalizeHex(context.colors.text)}`, mutedText: `#${normalizeHex(context.colors.mutedText)}`, colorScheme: scheme,
    context: {accents: context.roles?.map?.accents, roles: context.roles, variables: context.variables},
    dark: scheme.dark1 ?? ENGINE_DEFAULT_COLOR_SCHEME.dark1, light: scheme.light1 ?? ENGINE_DEFAULT_COLOR_SCHEME.light1,
    fonts: {body: context.fonts.body, code: context.fonts.code ?? context.fonts.body},
    // OPF 0.38: a highlighted diagram's drawing names the highlight and muted colors (core diagram-highlight.ts), which the palette carries.
    ...(item.diagram?.highlight ? {highlight: item.diagram.highlight} : {})
  });
}

// A diagram item (core ComposedItem.diagram): core's drawing painted by paintDiagram in the slide's palette, sized to the drawn box,
// as one native SVG picture over its PNG fallback (resolveSvgImage, the SVG picture path images use) with the diagram's alt text as
// its description. A diagram core could not draw, or one whose fallback could not be rasterized, is the unavailable-diagram
// placeholder, as the preview draws it. Returns the object name (a caption names its media by it).
async function addDiagramItem(slide, item, slideIndex, context, options) {
  const diagram = item.diagram, area = diagram?.box ?? item.box;
  const box = {x: area.x / 96, y: area.y / 96, w: area.width / 96, h: area.height / 96};
  // Full provenance: OPF_DIAGRAM_V1 records the authored value, so import gives back the source (src/diagram-provenance.js).
  const record = context.provenanceMode === 'full' ? {v: 1, slide: `slides.${slideIndex}`, path: item.path, diagram: structuredClone(item.value)} : undefined;
  if (!diagram?.svg || diagram.issue) {
    const reason = diagram?.issue?.message;
    options.onDiagnostic?.({code: "content-placeholder", path: item.path, reason: "diagram-unavailable", message: `The diagram cannot be drawn${reason ? ` (${reason})` : ""}; the unavailable-diagram placeholder stands in for it.`});
    return addDiagramPlaceholder(slide, box, context, record);
  }
  // SH-07: with `diagrams: "shapes"` a diagram of a family that passed its PowerPoint comparison is native shapes and connectors.
  if (context.diagramMode === 'shapes') {
    const name = addDiagramShapes(slide, item, slideIndex, context, options, record);
    if (name) return name;
  }
  const svg = paintDiagram(diagram, exportDiagramPalette(item, context), {width: area.width, height: area.height});
  const outcome = {box};
  // resolveSvgImage reports an SVG it cannot export (no rasterizer for the fallback) as an image; this one is a diagram.
  const onDiagnostic = options.onDiagnostic && (entry => options.onDiagnostic(entry.code === "unresolved-asset" ? {...entry, message: entry.message.replace(/An SVG image needs/, "A diagram needs").replace(/The image exports as the unavailable-image placeholder\.$/, "The diagram exports as the unavailable-diagram placeholder.")} : entry));
  const resolved = await resolveSvgImage(encodeText(svg), {...options, onDiagnostic}, item.path, outcome);
  if (!resolved) return addDiagramPlaceholder(slide, box, context, record);
  const name = diagramName(1 + [...context.diagrams].filter(entry => /^OPF diagram \d+$/.test(entry)).length);
  context.diagrams.add(name);
  context.svgPictures.set(name, outcome.svg);
  context.pictureText.set(name, {alt: diagram.alt || undefined});
  if (record) context.diagramTags.set(name, {...record, alt: diagram.alt ?? ""});
  slide.addImage({...resolved, objectName: name, x: box.x, y: box.y, w: box.w, h: box.h, altText: diagram.alt ?? ""});
  return name;
}

// SH-16: the fallback picture of a live SmartArt frame, for every app that does not lay SmartArt out: OPF's preview of the frame
// (smartArtRegionSvg of the slide's preview) as an SVG picture over its PNG raster, the diagram picture's path (resolveSvgImage, 192 dpi
// of the frame). Returns the function that places it after the frame's placeholder (and returns its bleed), or why it cannot be drawn (the arrangement is then
// native shapes, smartart-unavailable).
async function smartArtFallback(slide, arrangement, {name, alt}, preview, context, options) {
  // The frame grown by the preview's ink outside it (the nodes' outlines and miters), so the picture draws all the preview draws.
  const {frame} = arrangement, bleed = smartArtBleed(arrangement);
  const box = {x: (frame.x - bleed) / 96, y: (frame.y - bleed) / 96, w: (frame.width + 2 * bleed) / 96, h: (frame.height + 2 * bleed) / 96};
  const unavailable = reason => `no fallback picture can be drawn for apps without SmartArt (${reason})`;
  let svg;
  try {
    svg = smartArtRegionSvg(await preview(), arrangement, bleed);
  } catch (error) {
    return unavailable(errorMessage(error));
  }
  const outcome = {box}, problems = [];
  const resolved = await resolveSvgImage(encodeText(svg), {...options, strictAssets: false, onDiagnostic: entry => problems.push(entry)}, arrangement.path, outcome);
  if (!resolved) return unavailable(problems.find(entry => entry.code === 'unresolved-asset')?.message.replace(/ The image exports as the unavailable-image placeholder.$/, '') ?? 'its SVG could not be drawn');
  return () => {
    context.svgPictures.set(name, outcome.svg);
    slide.addImage({...resolved, objectName: name, ...box, altText: alt});
    return bleed;
  };
}

// RR-105: the fallback picture of a chartex chart, for every app that cannot draw extended charts (Keynote and older
// PowerPoint read the mc:Fallback): OPF's preview of the chart (chartRegionSvg of the slide's preview, cropped to the chart's frame)
// as an SVG picture over its PNG raster, the SmartArt fallback's path (resolveSvgImage, 192 dpi of the frame). The picture is added
// under its own name; attachChartexParts moves it into the frame's mc:Fallback in place of the classic chart, and attachChartexFallbacks
// gives it the frame's name and alt text (it keeps its own id, as the classic fallback frame did). When it cannot be drawn (no opf-render or rasterizer) the classic chart stays the
// fallback and chartex-fallback-picture-unavailable says why.
async function chartexFallback(slide, name, chart, preview, context, options) {
  const {frame, path} = chart;
  let svg;
  const problems = [], unavailable = reason => {
    options.onDiagnostic?.({code: 'chartex-fallback-picture-unavailable', path, reason, message: `The chart's fallback for apps without extended charts is the clustered column chart of its data, not a picture of its preview: ${reason}.`});
  };
  try {
    svg = chartRegionSvg(await preview(), path, {x: frame.x * 96, y: frame.y * 96, width: frame.w * 96, height: frame.h * 96});
  } catch (error) {
    return unavailable(errorMessage(error));
  }
  const outcome = {box: frame};
  const resolved = await resolveSvgImage(encodeText(svg), {...options, strictAssets: false, onDiagnostic: entry => problems.push(entry)}, path, outcome);
  if (!resolved) return unavailable(problems.find(entry => entry.code === 'unresolved-asset')?.message.replace(/ The image exports as the unavailable-image placeholder.$/, '') ?? 'its SVG could not be drawn');
  const pictureName = chartexFallbackName(name);
  context.svgPictures.set(pictureName, outcome.svg);
  chart.fallback = pictureName;
  slide.addImage({...resolved, objectName: pictureName, x: frame.x, y: frame.y, w: frame.w, h: frame.h, altText: ''});
}

// opf#1541, opf#1494: the PNG of OPF's preview of a classic chart, cropped to its frame at 192 dpi, for the apps that draw the live chart
// wrong; undefined, with chart-picture-unavailable, when it cannot be drawn (no opf-render or rasterizer): the live chart then stands alone.
async function chartPicture({path, frame}, preview, options) {
  const problems = [], unavailable = reason => {
    options.onDiagnostic?.({code: 'chart-picture-unavailable', path, reason, message: `The chart has no picture for apps that draw its live form wrong, so Keynote shows the live chart: ${reason}.`});
  };
  let svg;
  try {
    svg = chartRegionSvg(await preview(), path, {x: frame.x * 96, y: frame.y * 96, width: frame.w * 96, height: frame.h * 96});
  } catch (error) {
    return unavailable(errorMessage(error));
  }
  const resolved = await resolveSvgImage(encodeText(svg), {...options, strictAssets: false, onDiagnostic: entry => problems.push(entry)}, path, {box: frame});
  if (!resolved) return unavailable(problems.find(entry => entry.code === 'unresolved-asset')?.message.replace(/ The image exports as the unavailable-image placeholder.$/, '') ?? 'its SVG could not be drawn');
  return dataUriBytes(resolved.data);
}

// opf#509: draws the picture of a text with an equation, from the preview, for the apps without equations: `box` in inches.
// Without opf-render or a rasterizer such an app shows the equation in words.
function mathPictures(presentation, options) {
  const previews = new Map();
  return async (index, box) => {
    try {
      if (!previews.has(index)) previews.set(index, smartArtSlideSvg(presentation, index + 1, options));
      const svg = mathRegionSvg(await previews.get(index), {x: box.x * 96, y: box.y * 96, width: box.w * 96, height: box.h * 96});
      const resolved = svg && await resolveSvgImage(encodeText(svg), {...options, strictAssets: false, onDiagnostic: () => {}}, `slides.${index}`, {box});
      return resolved ? dataUriBytes(resolved.data) : undefined;
    } catch { return undefined; }
  };
}

// The chart part the frame `name` of a finished slide shows.
function chartPartOf(output, slidePart, name) {
  const frame = decodeText(output[slidePart][0]).split('<p:graphicFrame>').find(text => text.includes(` name="${name}"`));
  const id = /<c:chart\b[^>]*\br:id="([^"]+)"/.exec(frame ?? '')?.[1], relationships = relationshipsPathForPart(slidePart);
  return parseRelationships({[relationships]: output[relationships]?.[0]}, slidePart).get(id)?.path;
}

// SH-07: a diagram as one group of native shapes (src/diagram-shapes.js), built from the drawing the preview shows (paintDiagram in the
// slide's palette, pele's classes kept). Only a family in core's DIAGRAM_SHAPE_FAMILIES (each passed its comparison of PowerPoint's drawing
// with the preview) is written so, and only when every part of its drawing has a native form; otherwise the diagram stays the picture
// and reports diagram-shapes-unavailable (info). A rectangle stands in for the group until the slide part is written (writeDiagramGroups).
// Returns the group's name, or undefined for the picture.
function addDiagramShapes(slide, item, slideIndex, context, options, record) {
  const diagram = item.diagram, area = diagram.box ?? item.box;
  const family = diagram.type;
  const unavailable = reason => {
    options.onDiagnostic?.({code: 'diagram-shapes-unavailable', path: item.path, family, message: `The ${family} diagram exports as a picture: ${reason}.`});
    return undefined;
  };
  if (!DIAGRAM_SHAPE_FAMILIES.includes(family)) return unavailable('its native shapes have not passed the comparison with the preview in PowerPoint yet');
  const svg = paintDiagram(diagram, exportDiagramPalette(item, context), {width: area.width, height: area.height}, {classes: true});
  const name = diagramName(1 + [...context.diagrams].filter(entry => /^OPF diagram \d+$/.test(entry)).length);
  if (family === 'tilemap') context.colorRamps.add(name);
  const measurers = new Map();
  const styleOf = (family, bold, italic) => resolveTextStyle({fontFamily: family, fontWeight: bold ? 700 : 400, italic, path: item.path}, options.textMeasurement);
  const converted = diagramShapes(svg, {
    box: area, name, alt: diagram.alt ?? '', lang: context.deckLang,
    measure: (text, size, style) => {
      const key = `${style.family}|${style.bold}|${style.italic}`;
      if (!measurers.has(key)) measurers.set(key, textWidthMeasurer(styleOf(style.family, style.bold, style.italic), options.textMeasurement));
      return measurers.get(key)(text, size);
    },
    font: (family, bold, italic) => nativeFontOptions(styleOf(family, bold, italic)),
  });
  if (converted.unsupported) return unavailable(`its drawing uses ${converted.unsupported}, which has no native form`);
  context.diagrams.add(name);
  context.diagramGroups.set(name, {...converted, box: area, alt: diagram.alt ?? ''});
  if (record) context.diagramTags.set(name, {...record, alt: diagram.alt ?? '', shapes: true});
  slide.addShape('rect', {x: area.x / 96, y: area.y / 96, w: area.width / 96, h: area.height / 96, objectName: name});
  return name;
}

// 0.38: the map core's chartMapPlan draws for a chart (`world` over US states or countries), or undefined.
function mapChartPlanFor(chart, presentation, path) {
  if (!isPlainObject(chart) || chartTargetFor(chart.type)?.kind !== 'map') return undefined;
  const source = isDatasetRef(chart.data) ? inlineChartData(chart, presentation) : chart;
  if (!source?.data || isDatasetRef(source.data)) return undefined;
  const resolved = resolveChartData(source, presentation);
  if (!resolved.ok || resolved.columns.length < 2) return undefined;
  const slideIndex = /^slides\.(\d+)\./.exec(String(path))?.[1];
  const language = quoteLanguage(presentation, slideIndex === undefined ? undefined : Number(slideIndex));
  if (chartDrawPlan(source, resolved, {language}).kind !== 'map') return undefined;
  return chartMapPlan(resolved.rows.map(row => row[0]), language);
}

// 0.38: a map chart as one group of native shapes (`OPF map chart N`): the chart's drawing in the slide's preview (its regions, labels,
// value scale and header; core chartMapPlan and opf-render's renderGeoMap), converted as a diagram's drawing is (src/diagram-shapes.js).
// Every region is a freeform a designer can recolor or move, the same in every app and offline. In full provenance the group carries the
// authored chart (OPF_DIAGRAM_V1 with `chart`), so an unchanged group imports as the chart again. Returns the group's name, or undefined
// when the chart is not such a map or its drawing cannot be converted: it is then PowerPoint's own map chart, as before.
function addMapChartShapes(slide, chart, region, context, options, path, presentation) {
  // Only the default `chartex: "auto"`: "fallback" asks for the classic chart of every construct (the map's clustered columns) and
  // "native" for PowerPoint's own map chart (chartex regionMap).
  if (context.chartexMode !== 'auto' || !mapChartPlanFor(chart, presentation, path)) return undefined;
  const slideIndex = Number(/^slides\.(\d+)\./.exec(path)?.[1]);
  const preview = context.mapPreviews.get(slideIndex);
  const unavailable = reason => {
    options.onDiagnostic?.({code: 'chart-map-shapes-unavailable', path, reason, message: `The map chart is exported as a clustered column chart, not as the shapes of the map: ${reason}.`});
    return undefined;
  };
  if (!preview?.svg) return unavailable(preview?.reason ?? 'the preview of its slide was not drawn');
  const box = {x: region.x * 96, y: region.y * 96, width: region.w * 96, height: region.h * 96};
  let svg;
  try { svg = chartRegionSvg(preview.svg, path, box); } catch (error) { return unavailable(errorMessage(error)); }
  const name = mapChartName(context.mapCharts.size + 1), alt = typeof chart.alt === 'string' ? chart.alt : '';
  const measurers = new Map();
  const styleOf = (family, bold, italic) => resolveTextStyle({fontFamily: family, fontWeight: bold ? 700 : 400, italic, path}, options.textMeasurement);
  const converted = diagramShapes(svg, {
    box, name, alt, lang: context.deckLang,
    measure: (text, size, style) => {
      const key = `${style.family}|${style.bold}|${style.italic}`;
      if (!measurers.has(key)) measurers.set(key, textWidthMeasurer(styleOf(style.family, style.bold, style.italic), options.textMeasurement));
      return measurers.get(key)(text, size);
    },
    font: (family, bold, italic) => nativeFontOptions(styleOf(family, bold, italic)),
  });
  if (converted.unsupported) return unavailable(`its drawing uses ${converted.unsupported}, which has no native form`);
  context.mapCharts.add(name);
  context.diagramGroups.set(name, {...converted, box, alt});
  if (context.provenanceMode === 'full' && presentation) {
    let authored = presentation;
    for (const key of String(path).split('.')) authored = authored !== null && typeof authored === 'object' ? authored[Array.isArray(authored) ? Number(key) : key] : undefined;
    if (isPlainObject(authored)) context.diagramTags.set(name, {v: 1, slide: `slides.${slideIndex}`, path, chart: structuredClone(authored), alt, shapes: true});
  }
  slide.addShape('rect', {x: region.x, y: region.y, w: region.w, h: region.h, objectName: name});
  return name;
}

// The unavailable-diagram placeholder, as the preview draws it: an unfilled dashed outline in the border neutral at the drawn box,
// reading "Diagram unavailable" centered in the muted text color at 20 reference px. One native shape, so it moves as one object.
function addDiagramPlaceholder(slide, box, context, record) {
  const name = diagramPlaceholderName(1 + [...context.diagrams].filter(entry => /^OPF diagram placeholder \d+$/.test(entry)).length);
  context.diagrams.add(name);
  if (record) context.diagramTags.set(name, {...record, alt: ""});
  const scale = Math.min(context.dimensions.widthInches, context.dimensions.heightInches) * 96 / 720;
  slide.addText(DIAGRAM_UNAVAILABLE, {
    shape: "rect", x: box.x, y: box.y, w: box.w, h: box.h, objectName: name, margin: 0,
    line: {color: normalizeHex(context.roles?.neutrals?.border?.hex ?? `#${context.colors.border}`), width: scale * .75, dashType: "dash"},
    fontFace: context.fonts.body, fontSize: 20 * scale * .75, color: context.mutedColor, align: "center", valign: "middle"
  });
  return name;
}

// LH-02: core's automatic scrims of a picture background (backgroundImage.scrims). They keep RR-96's name on a picture that names its
// tone, which import reads the tone back from; any other picture's scrims are named for the slide alone. The second and third (the
// header's and the footer's) add their number. None is content.
const toneScrimName = (slidePath, tone) => `OPF background tone ${tone} ${slidePath}`;
const scrimName = slidePath => `OPF background scrim ${slidePath}`;
const isScrimName = (name, base) => name === base || name === `${base} 2` || name === `${base} 3`;

// `backgroundOpacity: "mixed"` (opf#1416): Keynote 16.0 draws a tiled picture as one stretched tile, and drops the opacity and the recolor of
// the slide's own background fill. Such a picture background is written as one picture of what the preview draws, as a data URI; undefined
// when the background needs none, or when it cannot be drawn (background-picture-unavailable): it is then written as in every other file.
async function flatBackground(presentation, background, slideIndex, slideContext, options) {
  const picture = typeof background.alt === 'string' && background.alt;
  if (background.drawing || !(background.fit === 'tile' || !picture && ((background.opacity ?? 1) < 1 || background.recolor))) return undefined;
  const quiet = {...options, strictAssets: false, onDiagnostic: () => {}}, path = background.path;
  const size = {width: slideContext.dimensions.widthInches, height: slideContext.dimensions.heightInches};
  const source = await resolveImage(background.src, presentation, quiet, path, {box: {w: size.width, h: size.height}});
  // The export reports a picture that cannot be read, and writes the background without it.
  if (!source) return undefined;
  const {recolor} = background, hex = color => `#${normalizeHex(color.hex)}`;
  const image = {src: /^data:/.test(source.data) ? source.data : `data:${source.data}`, fit: background.fit, ...(background.focus ? {focus: background.focus} : {}), ...(background.opacity === undefined ? {} : {opacity: background.opacity}),
    ...(recolor ? {recolor: recolor.type === 'grayscale' ? 'grayscale' : {dark: hex(recolor.dark), light: hex(recolor.light)}} : {})};
  const slides = presentation.slides.map((entry, index) => index === slideIndex ? {...entry, design: {...entry.design, background: {image}}} : entry);
  const unavailable = reason => { options.onDiagnostic?.({code: 'background-picture-unavailable', path, reason, message: `The background has no finished picture for Keynote, which draws it otherwise: ${reason}.`}); };
  try {
    const svg = backgroundRegionSvg(await smartArtSlideSvg({...presentation, slides}, slideIndex + 1, options), {x: 0, y: 0, width: size.width * 96, height: size.height * 96});
    const resolved = await resolveSvgImage(encodeText(svg), {...quiet, onDiagnostic: entry => { if (entry.code === 'unresolved-asset') unavailable(entry.message); }}, path, {box: {w: size.width, h: size.height}});
    return resolved?.data === undefined ? undefined : /^data:/.test(resolved.data) ? resolved.data : `data:${resolved.data}`;
  } catch (error) { unavailable(errorMessage(error)); return undefined; }
}

// PowerPoint shows white behind a see-through background fill, not the slide's color. On a near-white slide that is the same picture; on a dark
// one a faded picture would turn pale under light text, so it is written as the full-slide picture over the slide's color.
const fadesToWhite = (background, slideContext) => (background.opacity ?? 1) < 1 && contrastRatio(slideContext.colors.background, 'FFFFFF') > 1.25;

// An image background (core SlideComposition.backgroundImage). With alt text it is a full-slide picture at the back of
// the slide over the canvas color, carrying the alt text as its descr; without alt it is the native slide background
// fill (written at packaging). A drawing in the deck's colors is native shapes over the plain background instead
// (background-drawing.js), or that full-slide picture when a setting applies to it as a whole: PowerPoint shows white behind a clear
// background fill, not the slide's color. Its overlay is one shape directly above the picture.
async function addBackgroundImage(slide, presentation, background, slideIndex, slideContext, context, options) {
  const flat = context.mixBackgrounds ? await flatBackground(presentation, background, slideIndex, slideContext, options) : undefined;
  if (flat) background = { path: background.path, alt: background.alt, overlay: background.overlay, scrims: background.scrims, src: flat, fit: 'stretch' };
  const slidePath = `slides.${slideIndex}`, part = `ppt/slides/slide${slideIndex + 1}.xml`;
  const box = { x: 0, y: 0, w: slideContext.dimensions.widthInches, h: slideContext.dimensions.heightInches };
  const written = authoredAt(presentation, background.path, slideContext), authored = written?.image;
  const effects = imageEffects({ opacity: background.opacity, recolor: background.recolor }, slideContext);
  let owner = 'background', overlayName = backgroundOverlayName(slidePath);
  // Only the background's own alt text makes it meaningful (FA-22): a referenced asset's alt does not count.
  const alt = background.alt, drawing = nativeDrawing(background), source = background.src;
  if (drawing) context.backgroundDrawings[slideIndex] = addBackgroundDrawing(slide, drawing, background, slideIndex, slideContext);
  else if (background.drawing || (typeof alt === 'string' && alt) || fadesToWhite(background, slideContext)) {
    const treatment = isPlainObject(authored) && !flat ? Object.fromEntries(BACKGROUND_IMAGE_KEYS.filter(key => key !== 'overlay' && authored[key] !== undefined).map(key => [key, structuredClone(authored[key])])) : {};
    const name = await addImagePicture(slide, presentation, source, box, background.path, { ...slideContext, slidePath }, options, {
      fit: background.fit, focus: background.focus, effects: background.opacity === undefined && !background.recolor ? null : effects, shrink: false,
      treatment, alt: alt ?? '', role: 'background', objectName: backgroundImageName(slidePath), drawing: background.drawing
    });
    // addImagePicture reported the unresolved source once (opf-pptx#210).
    if (!name) { useFallbackBackground(slide, presentation, background, slideIndex, slideContext, context, options); return; }
    owner = name;
    overlayName = imageOverlayName(name);
    recordMasterPicture(context, background, part, effects, box, name);
  } else {
    // An SVG background is its PNG raster at the slide's size: a slide background picture fill carries no SVG.
    const outcome = { box, cover: background.fit === 'cover' };
    const resolved = await resolveImage(source, presentation, options, background.path, outcome);
    if (!resolved) {
      if (!outcome.reported) options.onDiagnostic?.(backgroundUnresolved(background.path));
      useFallbackBackground(slide, presentation, background, slideIndex, slideContext, context, options);
      return;
    }
    // The package writer embeds the raster and its relationship; packaging replaces its stretched fill with the fitted native fill.
    slide.background = { ...resolved };
    context.backgroundFills.set(part, { image: {
      fit: background.fit, focus: background.focus, opacity: background.opacity ?? 1, recolor: effects.recolor, path: background.path,
      width: box.w * 96, height: box.h * 96, report: options.onDiagnostic
    } });
    recordMasterPicture(context, background, part, effects, box);
  }
  // LH-02: core's automatic scrims under the text (no overlay of the author's): each one native rectangle in the slide background color (bg1 of the
  // slide's variant once scheme colors are written), whose fill packaging turns into a linear gradient with alpha stops (attachScrims)
  // unless it is a band of one opacity. It replaces RR-96's 40% scrim of a picture that names its tone, whose name it keeps.
  const tone = written?.appearance;
  if (!background.overlay) addScrims(slide, background.scrims, tone === 'dark' || tone === 'light' ? toneScrimName(slidePath, tone) : scrimName(slidePath), slideIndex, context);
  if (background.overlay) addImageOverlay(slide, background.overlay, structuredClone(isPlainObject(authored) ? authored.overlay : undefined) ?? {color: background.overlay.color, opacity: background.overlay.opacity}, overlayName, owner, { ...slideContext, slidePath }, effects);
}

// One native rectangle per scrim, beneath the content.
function addScrims(slide, scrims, base, slideIndex, context) {
  (scrims ?? []).forEach((scrim, index) => {
    const name = index ? `${base} ${index + 1}` : base;
    slide.addShape('rect', { x: scrim.box.x / 96, y: scrim.box.y / 96, w: scrim.box.width / 96, h: scrim.box.height / 96, objectName: name, fill: { color: normalizeHex(scrim.color), transparency: Math.round(100 - scrim.opacity * 100) }, line: { type: 'none' } });
    if (scrim.stops.some(stop => stop.opacity !== scrim.opacity)) (context.scrims[`ppt/slides/slide${slideIndex + 1}.xml`] ??= new Map()).set(name, scrim);
  });
}

// LH-139: the first slide that draws the deck's own picture background (not a slide's) is the media the slide master's picture fill reuses.
function recordMasterPicture(context, background, part, effects, box, shapeName) {
  if (context.masterPicture || !context.masterBackground?.image || /^slides\./.test(background.path ?? '')) return;
  context.masterPicture = {part, name: shapeName,
    fit: {fit: background.fit, focus: background.focus, opacity: background.opacity ?? 1, recolor: effects.recolor, width: box.w * 96, height: box.h * 96}};
}

// LH-02: a gradient scrim's solid fill becomes a linear gradient along core's axis (90 degrees down a vertical scrim, 0 across a
// horizontal one) whose stops carry the scrim color at each stop's alpha, the stops the preview's SVG gradient draws. The color stays as
// the solid fill wrote it (a scheme color, bg1, once scheme colors are written), so the gradient follows the slide's color map.
function attachScrims(entries, scrims) {
  for (const [part, shapes] of Object.entries(scrims)) {
    if (!entries[part]) continue;
    const xml = decodeText(entries[part]).replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*<\/p:sp>/g, shape => {
      const scrim = shapes.get(shape.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1]);
      if (!scrim) return shape;
      return shape.replace(/<a:solidFill><a:(srgbClr|schemeClr) val="([^"]+)">[\s\S]*?<\/a:\1><\/a:solidFill>/, (_fill, kind, value) => {
        const stops = scrim.stops.map(stop => `<a:gs pos="${Math.round(stop.position * 100000)}"><a:${kind} val="${value}"><a:alpha val="${Math.round(stop.opacity * 100000)}"/></a:${kind}></a:gs>`).join('');
        return `<a:gradFill rotWithShape="1"><a:gsLst>${stops}</a:gsLst><a:lin ang="${scrim.axis === 'vertical' ? 5400000 : 0}" scaled="0"/></a:gradFill>`;
      });
    });
    entries[part] = encodeText(xml);
  }
}

// RR-97: a background picture that cannot be read leaves the background the slide would have without it: the deck's own
// background (or the theme's) when the slide's was the picture, and the variant's bg1 when the picture is the only background,
// written as the same native fill (a scheme color through the slide's map, a solid color, a gradient or a pattern) a slide with
// that background has. It is not the literal canvas color core falls back to for a picture, which is the light default and so
// white behind the light text of a dark variant. A picture that comes from the theme's own background keeps that canvas color.
// Only the fill is replaced: the text color was chosen for the picture and is unchanged.
function useFallbackBackground(slide, presentation, background, slideIndex, slideContext, context, options) {
  const without = design => Object.fromEntries(Object.entries(design ?? {}).filter(([key]) => key !== 'background'));
  let twin;
  if (/^slides\.\d+\.design\.background(\.|$)/.test(background.path ?? '')) twin = {...presentation, slides: presentation.slides.map((entry, index) => index === slideIndex ? {...entry, design: without(entry.design)} : entry)};
  else if (/^design\.background(\.|$)/.test(background.path ?? '')) twin = {...presentation, design: without(presentation.design)};
  if (!twin) return;
  const effective = {...twin, design: {...twin.design, ...twin.slides[slideIndex].design}};
  const resolved = resolvePresentationContext(effective, options, coreContext(twin, slideIndex, options));
  const fallback = {...slideContext, backgroundDefinition: resolved.backgroundDefinition, colors: resolved.colors, roles: resolved.roles, colorScheme: resolved.colorScheme, variables: resolved.variables};
  slide.background = {color: resolved.colors.background};
  const definition = resolved.backgroundDefinition;
  const fill = slideBackgroundFill(definition, fallback, context.mixBackgrounds, context.slideSchemeColors[slideIndex]?.fixed);
  if (fill) context.backgroundFills.set(`ppt/slides/slide${slideIndex + 1}.xml`, fill);
}

const backgroundUnresolved = path => ({code: 'unresolved-asset', path, reason: 'unresolved-source', message: 'The background image needs an embedded raster, a declared asset or a host imageResolver; the slide background color was exported instead.'});

// design.watermark: one native picture per slide, added after the slide image
// (and its overlay) and before all content, the preview's paint order. The
// slide's own design.watermark replaces the deck's, and "none" suppresses it.
// Frame, fit and opacity are written after the package writer embeds the bytes.
// LH-164: on the accent surface of a message-only slide an image watermark is drawn in the slide's text color (a duotone of one color on the
// blip, the preview's feColorMatrix), so a mark made for the deck's plain surface still reads there.
async function addWatermark(slide, presentation, opfSlide, slideIndex, slideContext, context, options, onSurface = false) {
  const local = opfSlide.design?.watermark !== undefined;
  const watermark = local ? opfSlide.design.watermark : presentation.design?.watermark;
  if (watermark === undefined || watermark === null || watermark === 'none') return;
  const path = local ? `slides.${slideIndex}.design.watermark` : 'design.watermark';
  // The schema requires exactly one of src and text, so there is no source-less watermark to report.
  const asset = watermark;
  const {widthInches, heightInches} = slideContext.dimensions;
  // FA-13: a text watermark is one native text box with the opacity as text alpha, centered and rotated as core's layoutWatermark says.
  if (isPlainObject(asset) && typeof asset.text === 'string') {
    addTextWatermark(slide, asset, slideIndex, {width: widthInches * 96, height: heightInches * 96}, slideContext, context, options, path);
    return;
  }
  const box = watermarkBox(widthInches, heightInches);
  const outcome = {box};
  const resolved = await resolveImage(asset, presentation, options, path, outcome);
  if (!resolved) {
    if (!outcome.reported) options.onDiagnostic?.({code: 'unresolved-asset', path, message: 'The watermark image needs an embedded raster, a declared asset or a host imageResolver; no watermark was exported for this slide.'});
    return;
  }
  const opacity = watermarkOpacity(watermark);
  context.watermarks.set(`ppt/slides/slide${slideIndex + 1}.xml`, {slide: `slides.${slideIndex}`, box, opacity, path, ...(onSurface ? {recolor: normalizeHex(slideContext.colors.text)} : {})});
  // Opacity is an a:alphaModFix on the blip, which PowerPoint applies to an SVG picture (native check 2026-10-01).
  if (outcome.svg) context.svgPictures.set(`ppt/slides/slide${slideIndex + 1}.xml|${watermarkName()}`, outcome.svg);
  slide.addImage({...resolved, objectName: watermarkName(), ...box, altText: assetAlt(asset, presentation) ?? 'Watermark'});
}

// The stamp takes the slide's own resolved fonts and default text color (readable on that slide's background), as the preview does.
function addTextWatermark(slide, watermark, slideIndex, size, slideContext, context, options, path) {
  const layout = layoutWatermark(watermark.text, size, {fontFamily: slideContext.fonts.heading, fontWeight: 700, textMeasurement: options.textMeasurement});
  // The schema requires text, so this is null only for text that draws nothing (the preview draws nothing either).
  if (!layout) return;
  const opacity = watermarkOpacity(watermark);
  const {box} = layout;
  slide.addText(layout.text, {
    ...textBoxOptions({x: box.x / 96, y: box.y / 96, w: box.width / 96, h: box.height / 96}, slideContext, layout.fontSize * .75),
    ...nativeFontOptions(layout.style), bold: true,
    color: slideContext.textColor, transparency: Math.round((1 - opacity) * 100000) / 1000,
    align: 'center', valign: 'middle', fit: 'none', wrap: false, lineSpacingMultiple: 1,
    rotate: (layout.rotation + 360) % 360, objectName: watermarkTextName()
  });
  context.textWatermarks.set(`ppt/slides/slide${slideIndex + 1}.xml`, {slide: `slides.${slideIndex}`, text: layout.text, opacity});
}

// The deck logo (design.logo, a slide's own logo or the primary organization's) on a cover or section slide: one native
// picture per slide at core's geometry.logo box, fitted without cropping, anchored left and vertically centered, after
// the watermark and before content (the preview's paint order). The frame and the provenance tag are written after
// The package writer embeds the bytes. An unresolved source draws the preview's "Image unavailable" panel in the logo box.
async function addLogo(slide, presentation, logo, slideIndex, slideContext, context, options) {
  const region = {x: logo.box.x / 96, y: logo.box.y / 96, w: logo.box.width / 96, h: logo.box.height / 96};
  const outcome = {box: region};
  const resolved = await resolveImage(logo.source, presentation, options, logo.path, outcome);
  if (!resolved) {
    if (!outcome.reported) options.onDiagnostic?.({code: 'unresolved-asset', path: logo.path, message: 'The logo needs an embedded raster, a declared asset or a host imageResolver; the logo panel shows "Image unavailable" instead.'});
    const prefix = addImagePlaceholder(slide, presentation, logo.source, region, logo.path, slideContext, options, {logo: true});
    if (prefix) context.logoPlaceholderTags.set(prefix, {v: 1, role: 'placeholder', slide: `slides.${slideIndex}`, path: logo.path});
    return;
  }
  context.logos.set(`ppt/slides/slide${slideIndex + 1}.xml`, {slide: `slides.${slideIndex}`, box: region, path: logo.path, variant: logo.variant, anchor: logo.anchor ?? 'left'});
  if (outcome.svg) context.svgPictures.set(`ppt/slides/slide${slideIndex + 1}.xml|${logoName()}`, outcome.svg);
  // RR-105 (#1290): with no asset alt, the organization's name ("Acme logo"), else "Logo" as before.
  slide.addImage({...resolved, objectName: logoName(), ...region, altText: assetAlt(logo.source, presentation) ?? logoAlt(organizationNameAt(presentation, logo.path))});
}

// FF-62, RR-90: chart text is one size, core's `chartTextSize` for the chart's box: 20 px at the 1280 x 720 reference (15 pt on a 13.33 x 7.5 in
// slide), shrunk only when the box is small (at most 1/18 of its height and 1/30 of its width, whole pixels) and never below
// `composition.minFontSize` (default 12 points, 16 px), scaled by the slide's shorter side over 720 px. The preview (opf-render charts.js) and core's value-axis
// density call the same function with the same inputs, so the axis core composed matches the text drawn. The export writes the size in hundredths
// of a point (DrawingML `sz`) on core's 0.01 pt grid, as core composes every font size (RR-16): the request rounds down, never below the
// grid-rounded floor (core `gridFontSize`, `snapFontSizeUp(floor)` against `snapFontSizeDown(request)`).
function chartTextHundredths(context, region, size) {
  const scale = Math.min(context.dimensions.widthInches, context.dimensions.heightInches) * 96 / 720;
  const floor = minFontPx(context.composition);
  const px = size ?? coreChartTextSize({width: region.w * 96, height: region.h * 96, scale, minFontSizePx: floor});
  return Math.max(Math.ceil(floor * scale * 75 - 1e-6), Math.floor(px * scale * 75 + 1e-6));
}

// Every c:txPr of a generated classic chart carries the chart text size: the package writer writes no size on the legend (PowerPoint's
// 18 pt default) and hardcodes 18 pt on pie and doughnut data labels. Only the size changes; faces and colors stay as written.
function applyChartTextSize(xml, size) {
  return xml.replace(/<c:txPr>[\s\S]*?<\/c:txPr>/g, properties => properties.replace(/<a:defRPr\b([^>]*?)(\/?)>/g, (match, attributes, close) =>
    `<a:defRPr${/\bsz="[^"]*"/.test(attributes) ? attributes.replace(/\bsz="[^"]*"/, `sz="${size}"`) : `${attributes} sz="${size}"`}${close}>`));
}

// The lines a series name takes in a legend that is `room` wide, broken at spaces (a longer word is broken where the room ends).
function legendNameLines(name, room, measure) {
  let lines = 1, line = '';
  for (const word of name.split(/\s+/)) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined) <= room) { line = joined; continue; }
    if (line) lines++;
    lines += Math.max(0, Math.ceil(measure(word) / room) - 1);
    line = word;
  }
  return lines;
}

// The names cut with "…" to `room`: at their end as the preview does, or at their start where names that begin alike would then look the same.
function shortenedNames(names, room, measure, whole = room) {
  const cut = (name, keep) => {
    if (measure(name) <= whole) return name;
    const letters = Array.from(name);
    let length = letters.length - 1;
    // A very long name is halved until its half fits, and only then shortened letter by letter.
    while (length > 256 && measure(keep(letters, length >> 1)) > room) length >>= 1;
    while (length > 1 && measure(keep(letters, length)) > room) length--;
    return keep(letters, length);
  };
  const distinct = list => new Set(list).size;
  const ends = names.map(name => cut(name, (letters, length) => `${letters.slice(0, length).join('').trimEnd()}…`));
  if (distinct(ends) === distinct(names)) return ends;
  const starts = names.map(name => cut(name, (letters, length) => `…${letters.slice(-length).join('').replace(/^\S*\s+(?=\S)/, '')}`));
  return distinct(starts) > distinct(ends) ? starts : ends;
}

// How the preview sets the category names under this plot (core categoryLabelPlan): undefined where they lie flat and each one is drawn, which
// PowerPoint does on its own; else the turn, every how many names one is drawn, and the plot height that leaves them their room.
function categoryNamePlan(chartData, plot, layer, region, {fontPx, pad, context, options}) {
  const measure = textWidthMeasurer(resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, italic: false}, options.textMeasurement), options.textMeasurement);
  const names = (chartData.series[0]?.labels ?? []).map(String), frameW = region.w * 96, frameH = region.h * 96, lineHeight = fontPx * 1.5;
  const inner = frameH - (layer?.header?.height ?? 0), edge = layer?.stack?.edge === true && names.length >= 2;
  const band = edge ? plot.w * frameW / (names.length - 1) : 0;
  const {reserve, every, angle} = categoryLabelPlan(names, {x: plot.x * frameW - band / 2, width: plot.w * frameW + band}, Math.max(lineHeight + fontPx * 1.22, inner * 0.4), pad, {width: text => measure(text, fontPx), fontPx, lineHeight});
  if (every === 1 && angle === 0) return undefined;
  // Names that would look the same once cut stay flat in the preview, one every few columns. PowerPoint breaks and places such names its own way
  // and moves the plot under the legend to make room (measured), so they are written upright too, at up to 40% of the chart's height.
  const flat = angle === 0, pitch = plot.w * frameW / names.length, widest = Math.max(...names.map(name => measure(name, fontPx))), longest = widest + fontPx * 0.25;
  const room = flat ? Math.max(lineHeight, Math.min(longest, inner * 0.4)) : reserve;
  // Keynote draws an upright name in full, over the text below the chart or past the slide, whatever room the plot leaves it. So a name longer
  // than the room is written shortened (applyChartLayerLayout); the workbook and the data record keep it whole.
  // It ends one text size short of the room: with a wider substitute font PowerPoint cut names again that filled it, and those stood over the axis line.
  // A name the preview shows whole stays whole: PowerPoint, with its substitute font, at most breaks it into two lines (PowerPoint 2026-12-26).
  const shorten = flat ? widest > room - fontPx : angle === 90 && widest > reserve;
  const shown = shorten ? shortenedNames(names.map(name => name.replace(/\s+/g, ' ')), room - fontPx, text => measure(text, fontPx), flat ? room - fontPx : reserve) : names;
  return {shown: shown.some((name, index) => name !== names[index]) ? shown : undefined, every: flat ? Math.max(1, Math.ceil(fontPx * 0.95 / pitch - 1e-9)) : every, angle: flat ? 90 : angle, turned: !flat, height: Number(Math.max(0.1, 1 - plot.y - (pad + room + (edge ? fontPx * 0.2 : 0)) / frameH).toFixed(4))};
}

// The plot area of a bar, line or area chart as the preview draws it, written as the plot itself (layoutTarget inner, fractions of the chart
// frame); undefined when core lays out no plot.
//
// opf#1415: below a header row the export wrote an outer plot area from the header's bottom edge (src/chart-layer.js), and PowerPoint
// started the plot right there: higher and taller than the preview, which keeps its padding and half a text line (the top tick label's
// half) under the heading, or a whole line for the value label of a small chart's tallest column (core chartPlotInset). Since a small
// column chart's axis ends at its tallest column (0.35.2, the column plot gap), that label stood on the heading's line, or over the heading
// on a narrow chart. PowerPoint also keeps no room in an outer or automatic plot area for a label outside a mark, so a small column or bar
// chart (no value axis, labeled marks) without a header gets the preview's plot too, a horizontal bar chart with the widest label's room
// beyond its end (core horizontalBarPlot's labelRoom).
//
// Negative values: the category names stand at the low edge of the plot (c:catAx c:tickLblPos low), not at the zero line. PowerPoint takes
// the room for those names out of an outer box, but Keynote leaves none and draws them past the chart frame, cut off ("Cranes" read
// "ranes"); outside an inner plot both draw them whole. opf#1554: the plot of such a chart ended at the outer box on the sides without axis
// labels, so its bars were about 5% longer (columns 10% taller) than the preview's, which keeps the value labels' room there.
function previewPlot(chart, chartData, layer, valueAxis, region, {scale, secondaryValueAxis, context, options, presentation}) {
  const data = resolveChartData(isDatasetRef(chart?.data) ? inlineChartData(chart, presentation) : chart, presentation);
  if (!data.ok) return undefined;
  const box = {x: region.x * 96, y: region.y * 96, width: region.w * 96, height: region.h * 96};
  const measure = textWidthMeasurer(resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, italic: false}, options.textMeasurement), options.textMeasurement);
  const deckLanguage = typeof presentation?.language === 'string' ? presentation.language : presentation?.language?.bcp47;
  const language = chartNumberLanguage(chart, deckLanguage), rtl = context.direction === 'rtl', horizontal = chartData.barDir === 'bar';
  const geometry = {scale, minFontSizePx: minFontPx(context.composition), measure, direction: rtl ? 'rtl' : 'ltr', ...(language === undefined ? {} : {language})};
  const barInset = horizontal ? horizontalBarPlot(chart, data, layer, valueAxis, box, geometry) : undefined;
  // A whole horizontal plot without its value axis needs the label room only horizontalBarPlot keeps (chartPlotInset's bar branch, the
  // preview's plot of a bar chart with options, keeps none).
  // (An outer plot area written below a header row is replaced by the preview's plot all the same, opf#1492: Keynote reads a manual box as the
  // inner plot, and cuts the category names of a chart left on the outer box.)
  // opf#1904: a stock chart has the plot of a line chart without a legend (its four series are one candlestick).
  const inset = barInset ?? chartPlotInset(chartData.spec.stock ? {...chart, type: 'line', legend: chart.legend ?? 'none'} : chart, data, {valueAxis, ...(secondaryValueAxis ? {secondaryValueAxis} : {}), ...(layer ? {layer} : {})}, {...geometry, box});
  if (!inset) return undefined;
  return innerPlot(inset, box);
}

// An inset from the chart's box as the plot area's manual layout (layoutTarget inner, fractions of the chart frame).
function innerPlot(inset, box) {
  const fraction = value => Number(Math.min(1, Math.max(0, value)).toFixed(4));
  const left = inset.left / box.width, top = inset.top / box.height, right = 1 - inset.right / box.width, bottom = 1 - inset.bottom / box.height;
  if (!(right > left && bottom > top)) return undefined;
  return {x: fraction(left), y: fraction(top), w: fraction(right - left), h: fraction(bottom - top), target: 'inner'};
}

// opf#1895 and opf#1900: the place of each value label of an area chart (core chartAreaLabels and chartAreaLabelSpans): its shift as a
// fraction of the chart's width and its rise as one of its height, and the series whose area lies behind it.
function areaLabels(chart, chartData, {content, separator}, plot, region, edge, valueAxis, textSize, {context, options, presentation}) {
  const data = resolveChartData(isDatasetRef(chart?.data) ? inlineChartData(chart, presentation) : chart, presentation);
  if (!data.ok) return undefined;
  const width = region.w * 96, fontPx = textSize / 75, count = data.rows.length, first = data.columns.length - chartData.series.length;
  const measure = textWidthMeasurer(resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, italic: false}, options.textMeasurement), options.textMeasurement);
  const language = chartNumberLanguage(chart, typeof presentation?.language === 'string' ? presentation.language : presentation?.language?.bcp47);
  const values = chartData.series.map(entry => ({values: Array.from({length: count}, (_, row) => entry.values[row] ?? null)}));
  const band = plot.w * width / Math.max(1, edge ? count - 1 : count), side = context.direction === 'rtl' ? -1 : 1;
  const grouping = chartData.spec.grouping ?? 'standard';
  const edgeOf = value => chartAxisFraction(Math.min(valueAxis.max, Math.max(valueAxis.min, value)), valueAxis, true) * plot.h;
  const spans = grouping === 'standard' && valueAxis && values.length > 1 ? chartAreaLabelSpans(values.map(entry => entry.values), (from, to) => Math.abs(edgeOf(from) - edgeOf(to)) * region.h * 96, fontPx * 1.4) : undefined;
  return stackCategoryValues(values, count, 'area', grouping).map((points, j) => {
    const widths = points.map((point, row) => values[j].values[row] === null ? 0 : measure(chartLabelText({category: String(data.rows[row][0] ?? ''), value: columnValueLabel(data, first + j, values[j].values[row], language)}, content, separator), fontPx));
    return chartAreaLabels(points.map(point => point ? grouping === 'standard' ? point.to : 1 : null), widths, band, fontPx * 0.4).map((place, row) => place && values[j].values[row] !== null ? {
      lone: spans ? spans[j][row].behind === null : place.lone, shift: Number((side * place.shift / width).toFixed(5)),
      ...(spans && spans[j][row].behind !== null && spans[j][row].behind !== j ? {behind: spans[j][row].behind} : {}),
      ...(spans && spans[j][row].from !== 0 ? {drop: Number(((edgeOf(spans[j][row].from) + edgeOf(spans[j][row].to) - edgeOf(0) - edgeOf(values[j].values[row])) / 2).toFixed(5))} : {}),
    } : null);
  });
}

// opf#1905: the place of each value label of a combo chart (core chartComboLabels) on the plot the export writes, per series in chart order:
// its position, the color of the column it lies on (`on`) and the plate behind it. As the preview draws them.
function comboLabels(chart, chartData, {content, separator}, plot, region, {valueAxis, secondaryValueAxis}, textSize, {scale, fill, surface, references, context, options, presentation}) {
  const data = resolveChartData(isDatasetRef(chart?.data) ? inlineChartData(chart, presentation) : chart, presentation);
  if (!data.ok || !valueAxis) return undefined;
  const width = plot.w * region.w * 96, height = plot.h * region.h * 96, fontPx = chartLabelFontPx(chart, scale) ?? textSize / 75, lineHeight = fontPx * 1.5, count = data.rows.length, first = data.columns.length - chartData.series.length;
  const measure = textWidthMeasurer(resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, italic: false}, options.textMeasurement), options.textMeasurement);
  const language = chartNumberLanguage(chart, typeof presentation?.language === 'string' ? presentation.language : presentation?.language?.bcp47);
  const origin = {x: (region.x + plot.x * region.w) * 96, y: (region.y + plot.y * region.h) * 96};
  const rtl = context.direction === 'rtl', band = width / Math.max(1, count), left = row => (rtl ? count - 1 - row : row) * band;
  const at = (value, axis) => chartAxisFraction(value, axis, true) * height;
  const indexes = role => chartData.series.flatMap((_, index) => chartData.combo[index].role === role ? [index] : []);
  const bars = indexes('bar'), lines = indexes('line'), grouping = chartBarGrouping(chart, 'clustered'), geometry = chartBarGeometry(band, bars.length, grouping, chartBarGapWidth(chart, bars.length, grouping));
  const stacks = stackCategoryValues(bars.map(index => chartData.series[index]), count, 'bar', grouping), clamp = value => Math.min(valueAxis.max, Math.max(valueAxis.min, value));
  const points = (index, make) => Array.from({length: count}, (_, row) => {
    const value = chartData.series[index].values[row];
    return typeof value === 'number' ? make(value, row, measure(chartLabelText({category: String(data.rows[row][0] ?? ''), value: columnValueLabel(data, first + index, value, language)}, content, separator), fontPx)) : null;
  });
  const placed = chartComboLabels({
    columns: bars.map((index, j) => points(index, (value, row, label) => ({x: left(row) + geometry.offset + chartBarSeriesOffset(geometry, j, bars.length, rtl) + geometry.width / 2, width: geometry.width, end: at(stacks[j][row].to, valueAxis), base: at(clamp(stacks[j][row].from), valueAxis), label}))),
    lines: lines.map(index => points(index, (value, row, label) => ({x: left(row) + band / 2, y: at(value, chartData.combo[index].axis === 'secondary' ? secondaryValueAxis ?? valueAxis : valueAxis), label}))),
    stacked: grouping === 'stacked', fontPx, lineHeight, marker: 4 * scale, top: -lineHeight, bottom: height,
    // opf#2092: the trendlines, in the plot's own coordinates.
    strokes: chartTrendStrokes(chart, data, (index, x, y) => {
      const axis = chartData.combo[index]?.role === 'line' && chartData.combo[index].axis === 'secondary' ? secondaryValueAxis ?? valueAxis : valueAxis;
      return [(rtl ? count - x + 0.5 : x - 0.5) * band, at(Math.min(axis.max, Math.max(axis.min, y)), axis)];
    }, scale),
    references: references.filter(line => line.strokeWidth > 0).map(line => ({x1: line.x1 - origin.x, x2: line.x2 - origin.x, y1: line.y1 - origin.y, y2: line.y2 - origin.y, pad: line.strokeWidth / 2})),
  });
  return chartData.series.map((_, index) => {
    const bar = bars.indexOf(index);
    return bar >= 0 ? placed.columns[bar].map((position, row) => position && {position, ...(position === 'outside-end' ? {} : {on: fill(index, row)})})
      : placed.lines[lines.indexOf(index)].map(place => place && {position: place.position, ...(place.ground ? {on: fill(bars[place.ground.series], place.ground.point)} : {}), ...(place.plate ? {plate: surface} : {})});
  });
}

// opf#2092: the places core gives the value labels no author placed, off the lines the chart draws (core chartLabelPlaces, as the preview draws
// them), `[series][row]`: a position and a move from it as fractions of the chart's width and height, or null for a label at its usual place.
function movedLabels(chart, chartData, labels, plot, region, {layer, valueAxis}, textSize, {scale, labeled, context, options, presentation}) {
  const data = resolveChartData(isDatasetRef(chart?.data) ? inlineChartData(chart, presentation) : chart, presentation), xy = chartData.spec.family === 'xy';
  const value = xy ? layer?.numericAxes?.value : valueAxis;
  if (!data.ok || !value || plot?.target !== 'inner') return undefined;
  const measure = textWidthMeasurer(resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, italic: false}, options.textMeasurement), options.textMeasurement);
  const language = chartNumberLanguage(chart, typeof presentation?.language === 'string' ? presentation.language : presentation?.language?.bcp47);
  const first = data.columns.length === 1 ? 0 : data.hasX ? 2 : 1, names = data.columns.slice(first), styles = chartSeriesStyles(chart, names.map(name => String(name ?? '')), data.rows.map(row => row[0]));
  const fontPx = textSize / 75, labelPx = series => { const own = styles?.[series]?.dataLabels?.fontSize; return own === undefined ? chartLabelFontPx(chart, scale) ?? fontPx : own * 4 / 3 * scale; };
  const named = !xy || chartData.xy;
  const frame = {x: region.x * 96, y: region.y * 96, width: region.w * 96, height: region.h * 96};
  const places = chartLabelPlaces({
    chart, data, ...(layer ? {layer} : {}), value, ...(xy ? {category: layer.numericAxes.category} : {}), position: labels.position ?? 'center', labelPx, fontPx, scale, frame,
    plot: {x: frame.x + plot.x * frame.width, y: frame.y + plot.y * frame.height, width: plot.w * frame.width, height: plot.h * frame.height}, direction: context.direction === 'rtl' ? 'rtl' : 'ltr',
    width: (series, row) => {
      const amount = chartNumber(data.rows[row][first + series]);
      if (amount === null || layer?.stack?.values?.[series]?.[row] === false || labeled && labeled[series]?.[row] !== true) return 0;
      const category = named ? String(data.rows[row][0] ?? '') : data.hasX ? columnValueLabel(data, 1, chartNumber(data.rows[row][1]), language) : String(row + 1);
      return measure(chartLabelText({category: first ? category : '', value: columnValueLabel(data, first + series, amount, language)}, labels.content, labels.separator), labelPx(series));
    },
  });
  const part = (amount, size) => amount ? Number((amount / size).toFixed(5)) : 0;
  return places?.map(list => list.map(place => place && {position: place.position, shift: part(place.dx, frame.width), drop: part(place.dy, frame.height), ...(place.plate ? {plate: true} : {})}));
}

// The value labels a native reference line runs through, per series: a function from a label's position (c:dLblPos) to the points whose label
// needs a plate (`row`), or a move off the line as a fraction of the chart's height (`lift`), by the rectangle the preview gives the label (render drawPointLabel and drawBarLabel).
function crossedLabels(chart, chartData, labels, lines, plot, region, axes, textSize, {scale, moved, context, options, presentation}) {
  const data = resolveChartData(isDatasetRef(chart?.data) ? inlineChartData(chart, presentation) : chart, presentation);
  if (!data.ok || !axes?.valueAxis || plot?.target !== 'inner') return undefined;
  const count = data.rows.length, first = data.columns.length - chartData.series.length, fontPx = chartLabelFontPx(chart, scale) ?? textSize / 75;
  const measure = textWidthMeasurer(resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, italic: false}, options.textMeasurement), options.textMeasurement);
  const language = chartNumberLanguage(chart, typeof presentation?.language === 'string' ? presentation.language : presentation?.language?.bcp47);
  const box = {x: (region.x + plot.x * region.w) * 96, y: (region.y + plot.y * region.h) * 96, width: plot.w * region.w * 96, height: plot.h * region.h * 96};
  const rtl = context.direction === 'rtl', band = box.width / count, height = fontPx * 1.5, gap = 4 * scale + fontPx * 0.25;
  const native = lines.filter(line => line.native && line.strokeWidth > 0);
  const roles = chartData.series.map((_, j) => chartData.combo?.[j]?.role ?? (chartData.type === 'bar' ? 'bar' : 'line'));
  const bars = roles.flatMap((role, j) => role === 'bar' ? [j] : []), grouping = chartBarGrouping(chart, 'clustered'), bar = bars.length ? chartBarGeometry(band, bars.length, grouping, chartBarGapWidth(chart, bars.length, grouping)) : undefined;
  const stacks = stackCategoryValues(bars.map(index => chartData.series[index]), count, 'bar', grouping);
  return chartData.series.map((entry, j) => position => {
    const axis = chartData.combo?.[j]?.axis === 'secondary' ? axes.secondaryValueAxis : axes.valueAxis;
    if (!axis) return [];
    return Array.from({length: count}, (_, row) => row).flatMap(row => {
      const value = entry.values[row];
      // A label core moved stands clear of the lines already (movedLabels).
      if (typeof value !== 'number' || moved?.[j]?.[row]?.shift || moved?.[j]?.[row]?.drop) return [];
      const end = roles[j] === 'bar' ? stacks[bars.indexOf(j)][row].to : value;
      const text = chartLabelText({category: String(data.rows[row][0] ?? ''), value: columnValueLabel(data, first + j, value, language)}, labels?.content ?? ['value'], labels?.separator ?? ', ');
      const width = measure(text, fontPx) + fontPx * 0.5, slot = (rtl ? count - 1 - row : row) * band + box.x;
      const at = box.y + chartAxisFraction(Math.min(axis.max, Math.max(axis.min, end)), axis, true) * box.height;
      const center = roles[j] === 'bar' ? slot + bar.offset + chartBarSeriesOffset(bar, bars.indexOf(j), bars.length, rtl) + bar.width / 2 : slot + band / 2;
      const x = position === 'l' ? center - gap - width : position === 'r' ? center + gap : center - width / 2;
      const y = position === 'outEnd' ? value < 0 ? at : at - height : position === 'b' ? at + gap : position === 't' ? at - gap - height : at - height / 2;
      // Half a pixel of tolerance: a label that stands on the line of its own value is not crossed.
      const through = native.filter(line => y + 0.5 < line.y1 && line.y1 < y + height - 0.5 && x < line.x2 && line.x1 < x + width);
      if (!through.length) return [];
      // opf#1944: a full-width line is a trendline, which PowerPoint draws over the labels, so a fill would not hold it off. The label goes just
      // above the topmost line it meets, unless it would leave the chart or cover a reference line's name.
      const over = through.filter(line => line.span === 'plot');
      if (!over.length) return [{row}];
      // A line that only touches the top of the text: the text comes down by that little where it still stands clear of its bar or point.
      // Digits end 4.8 px (the label's inset) and the descenders' 0.28 em above it, and are 0.72 em high (measured in PowerPoint).
      const ink = at - 4.8 - fontPx * 0.28, down = Math.max(...through.map(line => line.y1 + line.strokeWidth / 2)) + 3 * scale - (ink - fontPx * 0.72);
      const above = position === 'outEnd' && value >= 0 ? 2 * scale : position === 't' ? 5 * scale : Infinity;
      if (ink + down <= at - above) return down > 0 ? [{row, lift: down / (region.h * 96)}] : [];
      const top = Math.min(...through.map(line => line.y1 - line.strokeWidth / 2)) - 2 * scale - height;
      const meets = other => other && x < other.x + other.width && other.x < x + width && top < other.y + other.height && other.y < top + height;
      const blocked = top < region.y * 96 || lines.some(line => meets(line.labelBox)) || native.some(line => top + 0.5 < line.y1 && line.y1 < top + height - 0.5 && x < line.x2 && line.x1 < x + width);
      return [{row, ...(blocked ? {} : {lift: (top - y) / (region.h * 96)})}];
    });
  });
}

// OPF 0.40: the bars of a chart with rounded ones, `{radius, corner, bars}` (src/chart-form.js applyRoundedBars), on the plot the export
// writes. `fill(series, row)` is the color of a bar as the slide draws it (RRGGBB or RRGGBBAA).
function roundedBars(chart, chartData, plot, region, valueAxis, {scale, fill}) {
  const radius = chartBarRadius(chart, chartData.combo ? 'clustered' : chartData.spec.grouping ?? 'clustered');
  if (!radius || !valueAxis || chartData.type !== 'bar' && !chartData.combo) return undefined;
  const horizontal = chartData.barDir === 'bar' && !chartData.combo, count = chartData.pointCount, width = (plot?.w ?? 0.9) * region.w * 96, height = (plot?.h ?? 0.8) * region.h * 96;
  const roles = chartData.series.map((_, index) => chartData.combo?.[index]?.role ?? 'bar'), series = roles.filter(role => role === 'bar').length;
  const {width: thickness} = chartBarGeometry((horizontal ? height : width) / Math.max(1, count), series, 'clustered', chartBarGapWidth(chart, series, 'clustered'));
  const share = value => chartAxisFraction(Math.min(valueAxis.max, Math.max(valueAxis.min, value)), valueAxis);
  const bars = chartData.series.map((entry, index) => roles[index] !== 'bar' ? null : entry.values.map((value, row) => {
    if (typeof value !== 'number') return null;
    const length = Math.abs(share(value) - share(0)) * (horizontal ? width : height), box = horizontal ? {width: length, height: thickness} : {width: thickness, height: length};
    const corner = chartBarCorner(radius * scale, box, horizontal), color = fill(index, row);
    if (!(corner > 0.05)) return null;
    return {...box, corner, direction: horizontal ? value < 0 ? 'left' : 'right' : value < 0 ? 'down' : 'up', hex: color.slice(0, 6), alpha: color.length === 8 ? Number.parseInt(color.slice(6), 16) / 255 : 1};
  }));
  return bars.some(entry => entry?.some(Boolean)) ? {radius, bars} : undefined;
}

// OPF 0.40: the labels around a ring (`dataLabels.position: "outside-end"` on a doughnut), as the shift of each label from the middle of its
// slice, where PowerPoint sets it, to the place the preview gives it (render drawSliceLabel), in fractions of the chart's frame.
function ringLabelShifts(chart, chartData, labels, form, plot, region, textSize, {scale, context, options, presentation}) {
  const data = resolveChartData(isDatasetRef(chart?.data) ? inlineChartData(chart, presentation) : chart, presentation);
  if (!data.ok || !plot) return undefined;
  const measure = textWidthMeasurer(resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, italic: false}, options.textMeasurement), options.textMeasurement);
  const language = chartNumberLanguage(chart, typeof presentation?.language === 'string' ? presentation.language : presentation?.language?.bcp47);
  const width = region.w * 96, height = region.h * 96, fontPx = chartLabelFontPx(chart, scale) ?? textSize / 75, radius = plot.h * height / 2;
  const values = chartData.series[0].values.map(value => Math.abs(typeof value === 'number' ? value : 0)), total = values.reduce((sum, value) => sum + value, 0);
  let start = (form.startAngle - 90) * Math.PI / 180;
  return values.map((value, row) => {
    const share = total ? value / total : 0, middle = start + share * Math.PI, cos = Math.cos(middle), sin = Math.sin(middle);
    start += share * Math.PI * 2;
    const text = chartLabelText({category: String(data.rows[row][0] ?? ''), value: columnValueLabel(data, 1, typeof chartData.series[0].values[row] === 'number' ? chartData.series[0].values[row] : 0, language), percent: formatChartLabelPercent(share, language)}, labels.content, labels.separator);
    const half = ((measure(text, fontPx) + fontPx * 0.5) * Math.abs(cos) + fontPx * 1.5 * Math.abs(sin)) / 2, away = radius * (1 - form.hole) / 2 + half + fontPx * 0.25;
    return {shift: Number((away * cos / width).toFixed(4)), drop: Number((away * sin / height).toFixed(4))};
  });
}

// opf#1904: the plot of a scatter, bubble or radar chart as the preview lays it out, an inset from the chart's box in pixels. A radar's is
// the square around its web.
function ownPlotInset(chart, chartData, layer, valueAxis, region, {scale, context, options, presentation}) {
  const data = resolveChartData(isDatasetRef(chart?.data) ? inlineChartData(chart, presentation) : chart, presentation);
  if (!data.ok) return undefined;
  const box = {x: region.x * 96, y: region.y * 96, width: region.w * 96, height: region.h * 96};
  const measure = textWidthMeasurer(resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, italic: false}, options.textMeasurement), options.textMeasurement);
  const deckLanguage = typeof presentation?.language === 'string' ? presentation.language : presentation?.language?.bcp47;
  const language = chartNumberLanguage(chart, deckLanguage);
  const geometry = {box, scale, minFontSizePx: minFontPx(context.composition), measure, direction: context.direction === 'rtl' ? 'rtl' : 'ltr', ...(language === undefined ? {} : {language})};
  if (chartData.spec.radarStyle) return chartRadarPlotInset(chart, data, layer, geometry);
  return chartXyPlotInset(chart, data, chartData.series.slice(1).map(entry => String(entry.name ?? '')), {valueAxis, ...(layer ? {layer} : {})}, geometry);
}

// opf#1734: the bubble scale with which PowerPoint draws the preview's bubbles. The preview sizes them by its plot, PowerPoint by the chart's
// frame, which made them about 15% larger there.
function bubbleScale(chart, chartData, layer, valueAxis, region, tools) {
  const inset = ownPlotInset(chart, chartData, layer, valueAxis, region, tools), width = region.w * 96, height = region.h * 96;
  if (!inset) return undefined;
  const [radius] = chartBubbleRadii(undefined, 1, width - inset.left - inset.right, height - inset.top - inset.bottom);
  // OPF 0.40: PowerPoint draws an outline inside the bubble's size, the preview centered on its edge.
  const outline = Math.max(0, ...(chartTakesStyle(chart?.type) ? chartSeriesStyles(chart, chartData.series.map(entry => String(entry.name ?? '')), []) ?? [] : []).map(style => !style || style.stroke === false || (style.stroke === undefined && !style.hollow) ? 0 : (style.stroke?.width ?? CHART_SERIES_OUTLINE_WIDTH) * tools.scale));
  return chartBubbleExportScale(radius * 2 + outline, width, height);
}

// opf#1430: a pie's or doughnut's plot area is the square the preview draws it in (layoutTarget inner), as a doughnut's and a pie's beside
// its value list already were (LH-182, LH-108). With an automatic plot area (or an outer one below a header row) PowerPoint drew the pie about
// a tenth larger than the preview and higher. The square is core's (chartCircleSquare: the box less the padding, the header, the legend at
// its position and the room of the names or labels outside the slices, 0.9 of the half side), or the centered square of a plot core pinned
// (layer.plot, which the preview fills). `plot` is the inner plot the layer already wrote, if any; fractions of the chart frame.
function circularPlot(chart, chartData, layer, plot, region, {scale, context, options, presentation}) {
  const fraction = value => Number(Math.min(1, Math.max(0, value)).toFixed(4));
  const box = {x: region.x * 96, y: region.y * 96, width: region.w * 96, height: region.h * 96};
  let square;
  if (plot?.target === 'inner') {
    // A value list's or a doughnut's square is already square; a pinned plot is centered on its shorter side, as the preview draws it.
    const width = plot.w * box.width, height = plot.h * box.height, side = Math.min(width, height);
    square = {x: box.x + plot.x * box.width + (width - side) / 2, y: box.y + plot.y * box.height + (height - side) / 2, width: side, height: side};
  } else {
    const data = resolveChartData(isDatasetRef(chart?.data) ? inlineChartData(chart, presentation) : chart, presentation);
    if (!data.ok) return undefined;
    const measure = textWidthMeasurer(resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, italic: false}, options.textMeasurement), options.textMeasurement);
    const deckLanguage = typeof presentation?.language === 'string' ? presentation.language : presentation?.language?.bcp47;
    const language = chartNumberLanguage(chart, deckLanguage);
    const geometry = {box, scale, minFontSizePx: minFontPx(context.composition), measure, direction: context.direction === 'rtl' ? 'rtl' : 'ltr', ...(language === undefined ? {} : {language})};
    square = chartCircleSquare({...chart, type: chartData.type}, data, geometry, layer, {labels: true});
  }
  if (!square || !(square.width > 0)) return undefined;
  return {x: fraction((square.x - box.x) / box.width), y: fraction((square.y - box.y) / box.height), w: fraction(square.width / box.width), h: fraction(square.height / box.height), target: 'inner'};
}

function addChartPayload(slide, chart, region, context, options = {}, path = "chart", presentation, chartLayout) {
  const chartData = toPptxChartData(chart, context.chartexMode, presentation, path);
  if (!chartData.series) {
    // Never lose a chart silently: the placeholder frame stands in for it, and a diagnostic names the reason.
    options.onDiagnostic?.({code: "chart-data-unplottable", path, message: chartData.message, reason: chartData.reason});
    addPlaceholderPayload(slide, "Chart", chartData.summary, region, context);
    return;
  }
  // 0.38: a `world` chart whose labels are US states or countries is the map the preview draws, as native shapes.
  if (addMapChartShapes(slide, chart, region, context, options, path, presentation)) return;
  // RR-54: one strict-number diagnostic per chart, and core's mapping warnings (chart-mapping-adapted) on the chart's path.
  if (chartData.notNumeric) options.onDiagnostic?.({code: "chart-value-not-numeric", path, message: chartData.notNumeric.message, count: chartData.notNumeric.count});
  for (const entry of chartData.diagnostics ?? []) options.onDiagnostic?.({code: entry.code, path, message: entry.message, pointer: entry.path});
  for (const {adaptation, message} of chartData.adaptations ?? []) options.onDiagnostic?.({code: "chart-data-adapted", path, message, adaptation});
  // RR-35: axis titles, legend position and data labels (core resolves them against what the chart type can show).
  // LH-03, LH-81: the chart layer composition decided (src/chart-layer.js); a small chart's default value labels count as data labels.
  // LH-107: a waterfall's layer (roles, labels, caption) belongs to the native waterfall; its clustered-column fallback takes none of it.
  const layer = chartData.chartex || chartLayout?.layer?.waterfall ? undefined : chartLayout?.layer;
  let authoredOptions = resolveChartOptionsFor(chart);
  reportChartOptionDiagnostics(authoredOptions, path, options.onDiagnostic);
  // 0.38: a map's highlight and data labels belong to the map drawn as shapes (addMapChartShapes); the chart parts take neither.
  if (chartTargetFor(chart.type)?.kind === 'map') authoredOptions = {...authoredOptions, active: false, dataLabels: undefined, highlight: undefined};
  let chartOptions = chartLayerDataLabels(authoredOptions, layer, chartTargetFor(chart.type)?.kind);
  const fit = layer?.doughnut?.labels;
  if (fit && authoredOptions.dataLabels) options.onDiagnostic?.({code: 'chart-option-adapted', option: 'dataLabels.content', reason: 'unsupported-content', path: `${path}.dataLabels.content`, message: `The labels of a doughnut sit inside their slices, and '${fit.from.join(', ')}' does not fit the ring, so ${fit.content ? `they show '${fit.content.join(', ')}' instead (the legend names the slices)` : 'no labels are drawn (the legend names the slices)'}.`});
  // LH-160: a histogram or Pareto chart whose data labels would not fit beside each other draws none (core `layer.histogram`), in the classic fallback too.
  const histogram = chartLayout?.layer?.histogram;
  const histogramClassic = !chartData.chartex && chartTargetFor(chart.type)?.kind === 'histogram' && chartData.resolved?.columns?.length > 1;
  const classicValueAxis = (histogramClassic || chartData.paretoCombo ? histogram?.valueAxis : undefined) ?? chartLayout?.valueAxis;
  if (histogram?.valueLabels === false) chartOptions = {...chartOptions, dataLabels: undefined};
  // LH-109: a stacked column or area chart labels its segments with their values by default (in the middle of a column; an area point
  // has no position); the values that do not fit are hidden per point after the labels are written (src/chart-marks.js).
  const stackLabels = Boolean(layer?.stack?.values.some(row => row.some(Boolean)) && !chartOptions.dataLabels);
  if (stackLabels) chartOptions = {...chartOptions, active: true, dataLabels: {content: ['value'], position: chartTargetFor(chart.type)?.kind === 'area' ? null : 'center', separator: ', '}};

  // LH-03, LH-105: no chart has a panel (the chart and plot areas are unfilled); its colors are judged against the card or the slide
  // background it stands on, as the preview does. FR-20: on a gradient that is the variant's bg1 (the preview's canvas), not the
  // scheme's default background the slide context keeps for a gradient, so the export writes the colors and the text color the preview draws.
  const panelFill = context.cardFill ?? `#${normalizeHex(context.backgroundDefinition?.type === 'gradient' && context.roles?.background ? context.roles.background : context.colors.background)}`;
  // RR-96: chart text, gridlines and axis lines are core's scheme-derived neutrals (tx1 mixed into bg1 at 65%, 15% and 25%), which the finished
  // part writes as schemeClr with lumMod/lumOff, so a variant or background style change in PowerPoint recolors them.
  const neutrals = context.roles.neutrals;
  // DD-01: a chart-text neutral under 4.5:1 on the surface gives way to the scheme's primary text color, not to pure black or white (as the preview).
  // FR-20 (release lead, 2026-12-19): on a gradient, pattern or scrimmed picture (context.chartTextBackdrop) it reads on every color of it
  // (core chartTextColor, as the preview and opf/text-contrast choose it).
  const labelColor = normalizeHex(chartTextColor(panelFill, context.chartTextBackdrop, neutrals?.chartText?.hex ?? `#${context.colors.text}`, `#${normalizeHex(context.colors.text).slice(0, 6)}`));
  const labelBackground = `#${normalizeHex(context.colors.background).slice(0, 6)}`;
  // Data labels and highlighted marks contrast with their own mark, from the full text color (the chart-text neutral is for axes and legends).
  // FR-20 (schema review L5): the chart-text neutral is a candidate too, so on a backdrop no color reads on the labels are no weaker than the axis.
  const markLabelColor = normalizeHex(chartTextColor(panelFill, context.chartTextBackdrop, `#${context.colors.text}`, [neutrals?.chartText?.hex]));
  // DD-28: on a dark surface (the slide, or a card that is not its background) the gridlines and axis lines are a tint of the text over it.
  const gridColor = normalizeHex(neutrals ? hairlineColor('gridline', panelFill, context.roles) : `#${context.colors.border}`), axisLineColor = normalizeHex(neutrals ? hairlineColor('axisLine', panelFill, context.roles) : `#${context.colors.border}`);
  const transparency = /^#[0-9a-f]{8}$/i.test(panelFill) ? (1 - parseInt(panelFill.slice(7), 16) / 255) * 100 : 0;
  // LH-105: no chart has a panel; the chart area (and a chartex chart's) is unfilled.
  const fill = {color:null,transparency};
  const objectName = `OPF chart ${context.chartHeadings.size + 1}`;
  context.chartFrames?.set(path, objectName);
  const circular = chartData.type === 'pie' || chartData.type === 'doughnut';
  const textSize = chartTextHundredths(context, region);
  // RR-54: the columns' number formats (Excel codes per exported series) for the caches, labels, value axis and workbook.
  // The value axis shows the first plotted series' format (General when it has none), as the preview does.
  // A combo chart's secondary value axis shows its first series' format (FA-15).
  const secondaryIndex = chartData.combo?.findIndex((entry) => entry.axis === 'secondary') ?? -1;
  // LH-141: a value axis with no format whose ticks (core's composed axis) are whole numbers of four digits takes `#,##0`, as the preview groups them.
  // LH-153: the axes core does not compose (a combo chart's two, a scatter chart's X and Y) decide from their data (core `groupsDataRange`, as the preview does); a scatter chart's X axis only over a span of 1000 or more, so years stay years.
  const numbers = (entry) => entry.values.map(chartNumber);
  const comboValues = chartData.spec.family === 'combo' && chartData.combo?.length === chartData.series.length ? (axis) => chartData.series.flatMap((entry, index) => chartData.combo[index].axis === axis ? numbers(entry) : []) : undefined;
  const scatterGroups = chartData.spec.family === 'xy' && chartData.series.length > 1;
  const axisGroups = !chartData.chartex && chartData.spec.grouping !== 'percentStacked' && chartData.formats?.series?.[0] === undefined && (comboValues ? groupsDataRange(comboValues('primary'), {zeroBased: chartData.combo.some((entry) => entry.role === 'bar')})
    : scatterGroups ? groupsDataRange(chartData.series.slice(1).flatMap(numbers), {zeroBased: false})
    : chartLayout?.valueAxis && groupsAxisTicks(chartLayout.valueAxis));
  const secondaryGroups = comboValues && secondaryIndex >= 0 && chartData.formats?.series?.[secondaryIndex] === undefined && groupsDataRange(comboValues('secondary'), {zeroBased: false});
  const xAxisGroups = scatterGroups && chartData.resolved?.hasX && chartData.formats?.x === undefined && groupsDataRange(numbers(chartData.series[0]), {zeroBased: false, minRange: 1000});
  const numberFormats = (chartData.formats ?? (axisGroups || secondaryGroups || xAxisGroups ? {series: []} : undefined)) && {...(chartData.formats ?? {series: []}), axis: chartData.spec.grouping === 'percentStacked' ? undefined : axisGroups ? GROUPED_LABEL_CODE : chartData.formats?.series[0],
    ...(secondaryIndex >= 0 && (chartData.formats || secondaryGroups) ? {secondaryAxis: secondaryGroups ? GROUPED_LABEL_CODE : chartData.formats.series[secondaryIndex]} : {}),
    ...(xAxisGroups ? {xAxis: GROUPED_LABEL_CODE} : {}),
    labels: !chartOptions?.dataLabels?.content?.includes('percent'), scatter: chartData.type === 'scatter'};
  context.chartHeadings.set(objectName,{heading:chartData.type === 'scatter' ? undefined : chartData.heading,labelColor,markLabelColor,labelBackground,spec:chartData.spec,textSize,
    options:chartOptions,kind:chartTargetFor(chart.type)?.kind,pointCount:chartData.pointCount,numberFormats,...(chartData.levelHeadings?{levelHeadings:chartData.levelHeadings}:{}),...(chartData.xy?{xy:{...chartData.xy,values:chartData.series.slice(1).map(entry=>entry.values.map(chartNumber))}}:{})});
  // Synthetic row-number categories are a native adaptation, not an authored
  // data column. Full provenance restores the source form only on unchanged caches.
  // A signed Pareto combo imports its actual sorted/derived data; restoring the source data would erase its cumulative series.
  if (!chartData.paretoCombo) recordPayloadData(context, objectName, 'chart', presentation, path, undefined, {rowNumbers: chart.data?.columns?.length === 1 && chartData.adaptations?.some(entry => entry.adaptation === 'row-numbers') === true,
    fallback: chartData.adaptations?.some(entry => entry.adaptation === 'chart-fallback') === true});
  context.chartFonts.set(objectName,{heading:context.fonts.heading,body:context.fonts.body});
  // FA-09: the chart's text alternative (the frame's descr; the empty string is PowerPoint's decorative marker), applied before the chartex frame copies the head.
  // RR-105 (#1290): with no authored alt, the generated description (src/default-alt.js), so the frame is never without alt text.
  if (typeof chart.alt === 'string') context.frameAlts.set(objectName, chart.alt);
  else { const generated = chartAlt(chart, presentation); if (generated) context.frameAlts.set(objectName, generated); }
  // RR-89: the series colors are core's chartSeriesPalette (accent1 to accent6 of the deck scheme, then their tints, with the chart's own
  // `colors` over them), adjusted for the chart panel like the preview does. A color that is still an unadjusted theme accent (or a
  // `chart.colors` scheme slot or role) is written as a schemeClr, so re-theming in PowerPoint recolors the series.
  const colorContext = {roles: context.roles, variables: context.variables, accents: context.roles.map?.accents};
  // OPF 0.40: a series' own color (series[].fill, a line's series[].stroke.color) takes its entry in the chart's colors.
  const plottedNames = (chartData.type === 'scatter' ? chartData.series.slice(1) : chartData.series).map(entry => String(entry.name ?? '')), statedColors = chartSeriesColors(chart, plottedNames);
  const preferredPalette = chartSeriesPalette(context.colorScheme, statedColors, colorContext);
  // WI-5 (P18, D3) and LH-55: every series from the scheme reaches 4.5:1 on a dark panel, as the preview draws it; a lifted color is written as srgbClr.
  // LH-105: ordinary series are softened towards the backdrop (core softenChartPalette), written as srgbClr; the full-strength palette is
  // kept for the emphasis and the names at the line ends.
  const legibleSeries = chartSchemeSeries(statedColors, context.colorScheme, colorContext);
  // FR-20: authored colors are written as written unless the chart asks for colorContrast: adjust.
  const asWritten = chartColorsAsWritten(chart);
  // FR-20 (owner, 2026-12-19): on a surface of several colors (or a picture) adjust shades against every one of them (or keeps the color).
  const backdrop = context.chartBackdrop !== undefined ? {backdrop: context.chartBackdrop} : {};
  const adjustedPalette = chartPaletteForFill(panelFill, preferredPalette, {legible: legibleSeries, soften: true, asWritten, ...backdrop});
  const strongPalette = chartPaletteForFill(panelFill, preferredPalette, {legible: legibleSeries, asWritten, ...backdrop}).map(color=>normalizeHex(color));
  // LH-161: a pie's or doughnut's last slice is moved off the first (at most 20 L*) when they would read as one tone, else every slice gets a
  // surface-colored border (core chartSlicePlan), as the preview draws it; a moved color is an sRGB literal, never the scheme accent it came from.
  const slicePlan = circular ? chartSlicePlan(panelFill, adjustedPalette, chartData.pointCount, {legible: legibleSeries}) : undefined;
  // DD-41: a funnel step the scheme colors leaves the band where PowerPoint's white label reads under 4.5:1 (core funnelStepColors), as the
  // preview draws it; a moved step is an sRGB literal (the paletteSchemes reset below).
  const slicePalette = slicePlan?.colors ?? (chartData.chartex?.layoutId === 'funnel' ? funnelStepColors(panelFill, adjustedPalette, legibleSeries) : adjustedPalette);
  const palette = slicePalette.map(color=>normalizeHex(color));
  const paletteSchemes = chartPaletteSchemes(statedColors, preferredPalette, strongPalette.map(hex => `#${hex}`), (reference, hex) => schemeColorValue(reference, `#${hex}`, context), context.roles.map?.accents,
    chartSoftColors(panelFill, preferredPalette, {legible: legibleSeries, asWritten, ...backdrop}));
  slicePalette.forEach((color, index) => { if (color !== adjustedPalette[index]) paletteSchemes[index] = undefined; });
  Object.assign(context.chartHeadings.get(objectName), {palette, paletteSchemes, circular, ...(layer?.rings ? {ringNames: layer.rings} : {}),
    // FR-20 (E5): the alpha of a series color written with one ('#FFFFFF00'), added to its fill after the package writer wrote the part.
    ...(chartPaletteAlphas(slicePalette) ? {paletteAlphas: chartPaletteAlphas(slicePalette)} : {}),
    // LH-105: the series names at the line ends and the category names on the slices (src/chart-direct-labels.js).
    ...(layer?.slices && !chartOptions.dataLabels ? {sliceLabels: layer.slices} : {}),
    ...(stackLabels ? {stackValues: layer.stack.values} : {}),
    // LH-125: a stacked area runs edge to edge (the value axis crosses on the tick marks).
    ...(layer?.stack?.edge ? {stackEdge: true} : {})});
  // LH-60: a doughnut of several series (core's nested rings) gets its further rings after the package writer wrote the first.
  if (chartData.type === 'doughnut' && chartData.series.length > 1) context.chartHeadings.get(objectName).rings = chartData.series.map((entry) => ({name: entry.name, values: [...entry.values]}));
  // FA-14: chart.highlight. A highlighted chart writes accent and muted colors over the series palette, and its data labels
  // contrast with those colors (src/chart-highlight.js).
  // FR-07 (supervisor, 2026-11-26): in a chart with bands, a highlight's muted marks take the neutral at 1.5:1 from the strongest band, away
  // from the surface (core chartBandMutedColor, called with the colors the preview passes); without bands the muted color stays as it was.
  const bandColorsFor = {surface: `#${normalizeHex(panelFill).slice(0, 6)}`, text: `#${context.colors.text}`, resolve: name => `#${resolveExportColor(name, markColorContext({...context, fallback: context.colors.text})).slice(0, 6)}`};
  const bandMuted = chartData.chartex || chartData.combo || !chartLayout?.valueAxis ? undefined
    : chartBandMutedColor(chartBandRanges(chartBands(chart), chartLayout.valueAxis).map(band => chartBandFill(band, bandColorsFor)), bandColorsFor.surface, bandColorsFor.text);
  // FR-20: highlight.color and highlight.mutedColor, as written (the accent at 3:1 with colorContrast: adjust); a scheme name stays a theme color.
  // 0.38: the highlight's accent starts from the scheme's highlight named color and its muted color is the scheme's own muted when it
  // sets one (core chartHighlightScheme), as the preview draws them.
  const highlightScheme = chartHighlightScheme(context.colorScheme, colorContext);
  const highlightWritten = chartHighlightAuthored(chart, context.colorScheme, colorContext, context.chartBackdrop);
  const highlightAuthored = {...highlightWritten, ...(!highlightWritten.mutedColor && highlightScheme.muted ? {mutedColor: highlightScheme.muted} : {})};
  const highlightPrimary = highlightScheme.highlight ?? `#${context.colors.accent}`;
  const highlightColorRef = typeof chart.highlight?.color === 'string' ? chart.highlight.color.trim() : undefined;
  const relatedColorRef = typeof chart.highlight?.relatedColor === 'string' ? chart.highlight.relatedColor.trim() : highlightAuthored.relatedColor ? 'related' : undefined;
  // FR-20: a column or bar chart of one series colored by category (chart.colorBy): one color per bar, c:varyColors with a c:dPt each, and no derived emphasis.
  const colorByCategory = chartOptions.colorBy === 'category' && !chartData.chartex && !chartData.combo && chartData.type === 'bar' && chartData.series.length === 1;
  // 0.38: a stock chart's up and down bars have one fill each (CT_UpDownBars has no c:dPt), so it takes no highlight in either engine
  // (core drops it with chart-option-adapted) and no derived emphasis.
  const stockChart = chartData.spec.stock === true;
  const highlightPlan = chartData.chartex || stockChart ? undefined : chartHighlightPlan({options: chartOptions, data: chartData.resolved, kind: chartData.spec.pictogram || chartData.spec.radial ? 'bar' : chartTargetFor(chart.type)?.kind, panelFill, labelColor: markLabelColor, primary: highlightPrimary, ...(bandMuted && !highlightAuthored.mutedColor ? {muted: bandMuted} : {}), authored: highlightAuthored,
    schemeFor: hex => highlightAuthored.color ? (highlightColorRef && /^[A-Za-z]/.test(highlightColorRef) && normalizeHex(hex) === normalizeHex(highlightAuthored.color) ? schemeColorValue(highlightColorRef, hex, context) : undefined) : schemeColorValue(highlightScheme.highlight ? 'highlight' : 'primary', hex, context),
    // 0.38: the related color as a theme color when highlight.relatedColor, or the scheme's own `related`, names a slot or role.
    relatedSchemeFor: hex => relatedColorRef && /^[A-Za-z]/.test(relatedColorRef) && normalizeHex(hex) === normalizeHex(highlightAuthored.relatedColor) ? schemeColorValue(relatedColorRef, hex, context) : undefined});
  const highlight = highlightPlan
    ?? (colorByCategory || stockChart ? undefined : chartFocusPlan({layer, data: chartData.resolved, kind: chartTargetFor(chart.type)?.kind, panelFill, labelColor: markLabelColor, strong: strongPalette}) ?? chartEmphasisPlan({layer, data: chartData.resolved, panelFill, palette, strong: strongPalette, schemes: paletteSchemes}));
  if (colorByCategory && !highlight) context.chartHeadings.get(objectName).colorBy = 'category';
  context.chartPalettes.set(objectName,highlight ? highlight.seriesFills : palette);
  if (highlight) context.chartHeadings.get(objectName).highlight = highlight;
  // 0.38: dataLabels.marks 'highlighted' follows the authored highlight only (then `highlight` is that plan), as the preview does.
  if (highlightPlan) context.chartHeadings.get(objectName).authoredHighlight = true;
  // 0.38: dataLabels.marks: which marks carry a label (core chartLabelMarks; undefined: all of them). Chartex kinds label every mark.
  if (!chartData.chartex && !stockChart) { const labeled = chartLabelMarks(chartOptions, chartData.resolved); if (labeled) context.chartHeadings.get(objectName).labeled = labeled; }
  // 0.38: chart.errorBars (src/chart-error-bars.js), each entry's stroke color: as written (a theme color stays one); else, with an authored
  // highlight, the accent for a highlighted series and the muted color for the rest; else core's chartErrorBarColor, the chart designer's
  // gray (the theme's text color with lumMod 33508 and lumOff 66492) on a light chart, as the preview draws them.
  if (chartData.errorBars) {
    const literal = (hex) => { const value = normalizeHex(hex); return value.length === 8 ? `<a:srgbClr val="${value.slice(0, 6)}"><a:alpha val="${Math.round(parseInt(value.slice(6), 16) / 255 * 100000)}"/></a:srgbClr>` : `<a:srgbClr val="${value.slice(0, 6)}"/>`; };
    const colors = chartData.errorBars.map((bar) => {
      const authored = bar.stroke.color;
      if (authored !== undefined) {
        const hex = resolveChartColors([authored], context.colorScheme, colorContext)[0];
        if (hex) {
          const reference = typeof authored === 'string' && /^[A-Za-z]/.test(authored.trim()) && normalizeHex(hex).length === 6 ? schemeColorValue(authored.trim(), hex, context) : undefined;
          return reference ? `<a:schemeClr val="${reference}"/>` : literal(hex);
        }
      }
      if (highlightPlan) return highlightPlan.seriesColor(bar.series).xml;
      const gray = chartErrorBarColor(panelFill, `#${context.colors.text}`);
      const slot = gray.designer ? schemeColorValue('text', `#${normalizeHex(context.colors.text).slice(0, 6)}`, context) : undefined;
      return slot ? designerErrorColor(slot) : literal(gray.hex);
    });
    // The stroke width is in reference pixels: the slide's scale (short edge in pixels over 720) turns it into slide pixels, as a reference line's.
    const scale = Math.min(context.dimensions.widthInches, context.dimensions.heightInches) * 96 / 720;
    context.chartHeadings.get(objectName).errorBars = {bars: chartData.errorBars, xy: chartData.spec.family === 'xy', colors, scale};
  }
  if (chartData.offset) context.chartHeadings.get(objectName).offset = true;
  // 0.38: a stock chart's up bars, down bars and wicks (src/chart-stock.js): the named colors positive, negative and neutral, each a theme color
  // where the name points at a scheme slot, as the preview draws them.
  if (stockChart) {
    const fillOf = (name, fallback) => {
      const hex = resolveExportColor(name, markColorContext({...context, fallback})).slice(0, 6);
      const reference = schemeColorValue(name, `#${hex}`, context);
      return reference ? `<a:schemeClr val="${reference}"/>` : `<a:srgbClr val="${hex}"/>`;
    };
    Object.assign(context.chartHeadings.get(objectName), {stock: {up: fillOf('positive', palette[0]), down: fillOf('negative', palette[1 % palette.length]), wick: fillOf('neutral', labelColor)}, paletteSchemes: undefined, paletteAlphas: undefined});
  }
  // LH-105: each series named at its line end in its color (the highlight's, else full strength) made legible as text, as the preview does.
  if (layer?.endLabels) {
    const fills = highlight ? highlight.seriesFills : strongPalette;
    context.chartHeadings.get(objectName).endLabels = {...layer.endLabels, region, rtl: context.direction === 'rtl',
      colors: layer.endLabels.entries.map(entry => normalizeHex(chartSeriesLabelColor(panelFill, `#${fills[entry.series % fills.length]}`)))};
  }
  if (chartData.chartex) {
    // The native chartex part is added when the package is normalized (attachChartexParts). RR-105: its mc:Fallback is a picture of
    // OPF's preview of the chart (chartexFallback), and the classic chart below is dropped then, its embedded workbook kept for the
    // chartex part; only when that picture cannot be drawn does the classic chart stay as the fallback.
    // The package writer rewrites the series it is given (labels become nested levels), so the chartex part keeps its own copy.
    const series = chartData.series.map((entry) => ({name: entry.name, labels: [...entry.labels], values: [...entry.values]}));
    // LH-107: core's waterfall roles, signed labels, dropped value axis and caption (src/chartex.js), in the role colors the preview draws.
    const waterfall = chartLayout?.layer?.waterfall;
    const waterfallInfo = waterfall ? {...waterfall, connector: axisLineColor, caption: chartLayout.layer.header?.caption?.text, colors: waterfall.colors
      ? Object.fromEntries(Object.entries(chartWaterfallColors(panelFill, `#${strongPalette[0]}`, `#${markLabelColor}`, context.colorScheme?.dark2, {labeled: waterfall.labels})).map(([role, color]) => [role, normalizeHex(color)])) : undefined} : undefined;
    // 0.38: a sunburst's segments (core chartSunburstPlan) and their fills: a tint of the branch's palette color, or with a highlight the
    // accent for the named segments and the muted color for the rest (core chartSunburstColors), as the preview draws them.
    const sunburst = chartData.chartex.layoutId === 'sunburst' ? (() => {
      const levels = chartData.levels ?? [series[0]?.labels ?? []];
      // opf#1733: core's labels that fit their segments and their size (layer.sunburst).
      const fitted = chartLayout?.layer?.sunburst;
      const plan = chartSunburstPlan(levels[0], levels.slice(1), (series[0]?.values ?? []).map(chartNumber));
      const names = chartOptions.highlight?.categories ?? [];
      const marked = chartSunburstHighlight(plan, names);
      const surface = `#${normalizeHex(panelFill).slice(0, 6)}`;
      const colors = marked ? coreChartHighlightColors(surface, highlightPrimary, `#${markLabelColor}`, highlightAuthored) : undefined;
      return {levels, plan, fills: chartSunburstColors(plan, palette, surface, marked ? {marked, accent: colors.accent, muted: colors.muted} : undefined).map((hex) => hex.slice(1)),
        ...(fitted ? {labeled: new Set(fitted.labels.map(entry => entry.node)), textSize: chartTextHundredths(context, region, fitted.fontSizePx)} : {})};
    })() : undefined;
    context.chartex.set(objectName, {path, frame: region, spec: chartData.chartex, series, hasCategories: chartData.hasCategories, ...(sunburst ? {sunburst} : {}), ...(chartLayout?.layer?.boxLabels ? {boxLabels: chartLayout.layer.boxLabels} : {}), fill, labelColor, markLabelColor, markLabelBackground: normalizeHex(`#${context.colors.background}`), gridColor, font: context.fonts.body, palette, textSize, options: chartOptions, ...(histogram ? {histogram} : {}), ...(chartLayout?.layer?.numericAxes ? {numericAxes: chartLayout.layer.numericAxes} : {}), ...(numberFormats ? {formats: numberFormats.series, groups: numberFormats.groups} : {}), ...(waterfallInfo ? {waterfall: waterfallInfo, rtl: context.direction === 'rtl'} : {}), ...(chartData.chartex?.layoutId === 'funnel' && funnelPointColorCount(chart) > 1 ? {funnelColors: funnelPointColorCount(chart)} : {})});
    // DD-31 (opf#1628): PowerPoint draws a funnel label white on a dark bar and dark on a light one, whatever the file writes (chartex.js
    // funnelLabel); a stage on which that label reads under 4.5:1 (only a color the deck writes) is reported (funnel-label-contrast, info), as the preview does.
    if (chartData.chartex.layoutId === 'funnel' && !chartOptions.dataLabelsOff) {
      for (const stage of funnelLabel(series[0]?.values ?? [], palette[0], context.chartex.get(objectName)).stages) {
        const note = funnelLabelContrastDiagnostic(String(series[0].labels[stage.row] ?? ''), stage.fill, stage.label, `${path}.data.rows.${stage.row}`);
        if (note) options.onDiagnostic?.(note);
      }
    }
    if (chartData.chartex.layoutId === 'regionMap') {
      options.onDiagnostic?.({code: "chart-map-geodata", path, message: `The '${stringifyText(chart.type)}' chart is exported as a native PowerPoint map (chartex regionMap) without cached geography (no cx:geoCache; provider data is never fabricated): PowerPoint must fetch the region shapes from its online map service when the deck is opened, and until it does it shows "There was a problem getting the information for your map chart" and draws nothing. Readers without chartex support show its fallback, a picture of OPF's preview of the chart.`});
    }
  }
  const percent = chartData.spec.grouping === 'percentStacked';
  // RR-36: a series has one color, as the preview draws it (opf-render paints series j with palette color j; only pie,
  // doughnut and treemap slices take a color per category). The package writer writes a c:dPt per point, cycling the palette, for a
  // bar chart with one series whenever chartColors is a custom array of more than one color, so PowerPoint drew each
  // column of a single-series column or bar chart in a different color. One color for that series writes no c:dPt.
  // FR-20: colorBy category asks for exactly those points: the package writer writes a c:dPt per bar in palette order.
  const chartColors = chartData.type === 'bar' && chartData.series.length === 1 && !context.chartHeadings.get(objectName).colorBy ? palette.slice(0, 1) : palette;
  const scale = Math.min(context.dimensions.widthInches, context.dimensions.heightInches) * 96 / 720;
  const layerXml = chartLayerOptions(layer, {region, scale, textSize, labelColor: markLabelColor, font: context.fonts.body, chart, rtl: context.direction === 'rtl'});
  // A scatter chart's X values and a stack's invisible offset are not legend entries.
  const plottedCount = chartData.series.length - (chartData.type === 'scatter' || chartData.offset ? 1 : 0);
  // LH-105: a line chart that names its series at the line ends and a pie that names its slices draw no legend.
  // LH-108, LH-109: nor does a pie with its value list, or a stacked chart that names its series beside the last column.
  const showLegend = !chartData.paretoCombo && !chartData.spec.stock && !layer?.endLabels && !(layer?.slices && !chartOptions.dataLabels) && !layer?.valueList && !layer?.stack?.names && (circular || plottedCount > 1);
  // The side of the preview's legend beside a bar or column chart: the author's, or the right, where a chart whose series do not fit a header
  // row keeps its own (opf#1874). Bands, references and an invisible offset add or hide entries, so those charts keep PowerPoint's own box.
  const plainLegend = chart?.legend === undefined && showLegend && !layer?.header?.legend && !chartData.combo && !chartData.offset && !layer?.bandLabels && !layer?.references && !chart?.bands;
  const sideLegend = circular || context.direction === 'rtl' || chartData.series.length < 2 ? undefined
    : !['bar', 'line', 'area'].includes(chartData.type) ? undefined
    : ['left', 'right'].includes(chart?.legend) && !chartData.combo && !chartData.offset && showLegend ? chart.legend
    : plainLegend ? 'right' : undefined;
  let categoryNames, previewed = false;
  // OPF 0.40: the category names' own size (axes.category.labels); 0 where the axis has none.
  const namePx = chartAxisFontPx(chart, 'category', textSize / 75, scale);
  // opf#1415: a column, bar, line or area chart below a header row, and a small column or bar chart (no value axis, labeled marks) with or
  // without one, has the preview's plot (previewPlot): the plot starts where the preview's does under the heading, and the label of
  // the tallest column (or longest bar) keeps the room the preview gives it. opf#1554: so does a chart with negative values, whose category
  // names stand at the low edge, outside the inner plot (Keynote reads them so too).
  if (!layerXml.layout.plot?.target && ['bar', 'line', 'area'].includes(chartData.type) && !chartData.combo
    // opf#1277: with or without a header row, a legend or data labels, whatever its options (opf#1536).
  ) {
    const plotBox = previewPlot(chart, chartData, layer, chartLayout?.valueAxis, region, {scale, context, options, presentation});
    if (plotBox) {
      layerXml.layout.plot = plotBox;
      previewed = true;
    }
  }
  // opf#1563: so has a combo chart, whose outer or automatic plot PowerPoint sized itself, and below which Keynote drew the category names.
  // (A Pareto chart drawn as a combo keeps its own axes, which core does not compose.)
  else if (!layerXml.layout.plot?.target && chartData.combo && !chartData.paretoCombo && chartLayout?.valueAxis) {
    const plotBox = previewPlot(chart, chartData, layer, chartLayout.valueAxis, region, {scale, secondaryValueAxis: chartLayout.secondaryValueAxis, context, options, presentation});
    if (plotBox) layerXml.layout.plot = plotBox;
  }
  // opf#1904: so have a scatter, bubble and radar chart (and a stock chart above), whose automatic plot PowerPoint sized itself, 3 to 17 px off the preview's.
  else if (!layerXml.layout.plot?.target && (chartData.spec.radarStyle || chartData.type === 'scatter')) {
    const inset = ownPlotInset(chart, chartData, layer, chartLayout?.valueAxis, region, {scale, context, options, presentation});
    const plotBox = inset && innerPlot(inset, {width: region.w * 96, height: region.h * 96});
    if (plotBox) layerXml.layout.plot = plotBox;
  }
  // opf#1430: a pie or doughnut has the preview's square (circularPlot).
  else if (circular) {
    const plotBox = circularPlot(chart, chartData, layer, layerXml.layout.plot, region, {scale, context, options, presentation});
    if (plotBox) layerXml.layout.plot = plotBox;
    // OPF 0.40: PowerPoint fills a written plot with the ring and draws a pulled slice outside it (16.0 build 20625), so the plot is the
    // smaller ring the preview draws.
    const pulled = chart.slices?.pulled !== undefined && layerXml.layout.plot ? chartSliceForm(chart, chartData.resolved.rows, chartData.series.length) : undefined;
    if (pulled?.pulled.length) {
      const {x, y, w, h} = layerXml.layout.plot, share = chartSliceRadius(1, pulled), cut = value => Number(value.toFixed(4));
      layerXml.layout.plot = {...layerXml.layout.plot, x: cut(x + w * (1 - share) / 2), y: cut(y + h * (1 - share) / 2), w: cut(w * share), h: cut(h * share)};
    }
  }
  // opf#1492 (PowerPoint 2026-11-25): a 100% stacked bar chart's inner plot ends with the axis label "100%" centered on its right edge, and
  // PowerPoint keeps that label inside the chart frame with a margin of its own (about 8 px at 1280 wide) by moving the whole plot left (2.3 px
  // on the preview's box, which keeps only the padding and a text size). The right edge is pulled in by what the label lacks, so the plot's left
  // edge and its bars start where the preview's do; the preview itself is unchanged (its end label is not reserved room, and the golden corpus pins it).
  // A slide with several charts keeps its plots as they are: charts that share a plot width (LH-93) must stay equal, and each would need its own cut.
  // Nor does a slide with a shape attached to a chart point (SH-04): the anchor is computed on the composed plot.
  const slideJson = JSON.stringify(presentation?.slides?.[context.slideIndex] ?? {});
  const alone = (slideJson.match(/"chart":/g) ?? []).length <= 1 && !/"point":/.test(slideJson);
  if (alone && percent && chartData.barDir === 'bar' && layerXml.layout.plot?.target === 'inner' && layerXml.options.valAxisHidden !== true) {
    const frame = region.w * 96, plot = layerXml.layout.plot, fontPx = textSize / 75;
    const measure = textWidthMeasurer(resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, italic: false}, options.textMeasurement), options.textMeasurement);
    const room = frame * (1 - plot.x - plot.w), needed = measure('100%', fontPx) / 2 + 8;
    if (needed > room) layerXml.layout.plot = {...plot, w: Number(Math.max(0, plot.w - (needed - room) / frame).toFixed(4))};
  }
  // opf#1525 (PowerPoint 2026-11-26): a legend at the side of a bar or column chart stands where the preview has it, not against the chart frame
  // (where PowerPoint puts an unplaced one, 6 to 80 px from the preview's key). PowerPoint keeps a written legend box exactly, gives every
  // entry the width of the longest name in its own font plus about 26 px (at 15 pt) and centers the entries in the box, its key 5.5 px inside
  // the entry (and 1 px for the entry's own margin). The box therefore hugs what is drawn: the longest name as the preview draws it plus
  // those 26 px, placed so PowerPoint's key lands on the preview's: 6.5 px left of it (the preview's key is a pad in from the frame's edge
  // on the left, and the legend's width and a pad in from the right edge on the right). An error in the name's width moves the key by half of
  // it. y and height are the preview's rows (a line and a half tall each, centered on the frame below its header row). A name wider than the preview's legend
  // (at most 45% of the chart) is wrapped or cut there; the box keeps that width. Top and bottom legends are PowerPoint's own, as before.
  // opf#1874: the legend a chart keeps at the right without a `legend` option is written the same way, centered below the header row's caption.
  // Without a box PowerPoint wrapped its names in a small chart and left the last one out. A line's key is 0.8 text sizes longer than a swatch.
  if (sideLegend && layerXml.layout.plot?.target === 'inner') {
    const frameW = region.w * 96, frameH = region.h * 96, fontPx = textSize / 75, pad = 10 * scale, k = fontPx / 20;
    const measure = textWidthMeasurer(resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, italic: false}, options.textMeasurement), options.textMeasurement);
    // The labeled bands the legend lists take rows too: without them the last series found no room in the box.
    const banded = chartLayout?.valueAxis && !(layer?.bandLabels && !layer.bandLabels.legend) ? chartBandRanges(chartBands(chart), chartLayout.valueAxis).filter(band => band.label !== undefined) : [];
    const names = [...banded.map(band => String(band.label)), ...chartData.series.map(entry => String(entry.name ?? ''))];
    const longest = Math.max(0, ...names.map(name => measure(name, fontPx)));
    const nameWidth = Math.min(longest, frameW * 0.45 - fontPx * 1.5);
    const lineKey = chartData.type === 'line' ? fontPx * 0.8 : 0;
    const drawn = Math.min(frameW * 0.45, lineKey + fontPx * 0.6 + fontPx * 0.4 + nameWidth + fontPx * 0.5), top = layer?.header?.height ?? 0;
    const key = sideLegend === 'left' ? pad : frameW - pad - drawn;
    // PowerPoint needs 25.7 px + 1.0115 x the name for an entry (measured), and wraps one that does not fit: so 6% of the name and 4 px of slack. The entries
    // are centered, so the slack moves the box left by half of it; the frame's edges cut it to what they hold.
    const slack = Math.max(0, Math.min(0.06 * nameWidth + 4 * k, 2 * (key - 6.5 * k), 2 * (frameW - key - nameWidth - 19.5 * k)));
    const boxed = nameWidth + lineKey + 26 * k + slack;
    // A name that needs more than this box, because the preview cuts it at 45% of the chart or the frame's edge cuts the slack, would wrap, and the
    // last names would find no room. The box then takes what the longest name needs, up to half the chart. PowerPoint gives every entry the
    // height of the one with the most lines (measured on 192 charts), so names that wrap even there make every row taller; where the chart
    // is too low for that, the box takes up to 60% of its width.
    const need = longest * 1.06 + lineKey + 30 * k, long = longest * 1.03 + lineKey + 26 * k > boxed, onLeft = sideLegend === 'left';
    const box = share => {
      const width = long ? Math.max(boxed, Math.min(need, frameW * share)) : boxed;
      const lines = long ? Math.max(...names.map(name => legendNameLines(name, width - lineKey - 26 * k, text => measure(text, fontPx)))) : 1;
      return {width, height: names.length * Math.max(1.5, lines > 1 ? lines * 1.25 : 0) * fontPx};
    };
    const {width, height: rows} = [0.5, 0.55].map(box).find(({height}) => height <= frameH - top) ?? box(0.6), height = Math.min(rows, frameH - top);
    const left = onLeft ? Math.max(0, key - 6.5 * k - slack / 2) : Math.min(key - 6.5 * k - slack / 2, frameW - width);
    // The plot ends where such a box starts (a line's entry can be wider than the preview's legend too). At the left it moves by what the box
    // is wider than the preview's legend, so the axis labels keep their room.
    const plot = layerXml.layout.plot, end = left - (long ? fontPx * 0.4 : 0), moved = long || lineKey ? Math.max(0, left + width - key - drawn) / frameW : 0;
    if (onLeft && moved) Object.assign(plot, {x: Number((plot.x + moved).toFixed(4)), w: Number(Math.max(0.1, plot.w - moved).toFixed(4))});
    if (!onLeft && (lineKey || long) && (plot.x + plot.w) * frameW > end) plot.w = Number(Math.max(0.1, end / frameW - plot.x).toFixed(4));
    // Under its own plot PowerPoint makes room for the category names; under this fixed one it slants, cuts or drops them. They are written
    // as the preview sets them.
    if (previewed && chartData.barDir !== 'bar') {
      categoryNames = categoryNamePlan(chartData, plot, layer, region, {fontPx: namePx, pad, context, options});
      if (categoryNames) plot.h = categoryNames.height;
    }
    layerXml.layout.legend = {x: Number((left / frameW).toFixed(4)), y: Number(((frameH + top - height) / 2 / frameH).toFixed(4)), w: Number((width / frameW).toFixed(4)), h: Number((height / frameH).toFixed(4))};
  }
  // opf#1910: without a side legend too, names the preview turns are written turned. Left to itself under the fixed plot, Keynote drew three of
  // twelve such names, flat, the first cut off at the slide's edge (Keynote 16.0, 2026-12-26). Names the preview keeps flat stay PowerPoint's own.
  else if (['bar', 'line', 'area'].includes(chartData.type) && !chartData.combo && chartData.barDir !== 'bar' && layerXml.layout.plot?.target === 'inner') {
    const plan = categoryNamePlan(chartData, layerXml.layout.plot, layer, region, {fontPx: namePx, pad: 10 * scale, context, options});
    if (plan?.turned) {
      categoryNames = plan;
      // Charts side by side share the lower edge of their plots: a plot only gets shorter here.
      layerXml.layout.plot = {...layerXml.layout.plot, h: Math.min(layerXml.layout.plot.h, plan.height)};
    }
  }
  // A combo chart, and a chart on an invisible offset, with an authored side legend: the preview's box for its series alone.
  else if (chartData.type === 'bar' && !circular && ['left', 'right'].includes(chart?.legend) && layerXml.layout.plot?.target === 'inner' && context.direction !== 'rtl' && chartData.series.length >= 2) {
    const frameW = region.w * 96, frameH = region.h * 96, fontPx = textSize / 75, pad = 10 * scale, k = fontPx / 20;
    const measure = textWidthMeasurer(resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, italic: false}, options.textMeasurement), options.textMeasurement);
    const names = chartData.series.map(entry => String(entry.name ?? ''));
    const nameWidth = Math.min(Math.max(0, ...names.map(name => measure(name, fontPx))), frameW * 0.45 - fontPx * 1.5);
    const drawn = Math.min(frameW * 0.45, fontPx * 0.6 + fontPx * 0.4 + nameWidth + fontPx * 0.5), height = names.length * fontPx * 1.5;
    const key = chart.legend === 'left' ? pad : frameW - pad - drawn;
    // A combo chart's keys are as wide as its line's, 26 px at every text size, 5 px inside the entry and 4 px before the name: an entry needs
    // 1.0115 x the name and 36 px (PowerPoint 16.0 build 20625). In the narrower box a name was broken and the next one left out.
    const [before, room] = chartData.combo ? [5, 38] : [6.5 * k, 26 * k];
    const slack = Math.max(0, Math.min(0.06 * nameWidth + 4 * k, 2 * (key - before), 2 * (frameW - key - nameWidth - room + before)));
    // (The wider key moves the box in from the right edge where the preview's legend leaves no room for it.)
    const width = Math.min(frameW, nameWidth * (chartData.combo ? 1.0115 : 1) + room + slack), left = Math.max(0, Math.min(key - before - slack / 2, frameW - width));
    layerXml.layout.legend = {x: Number((left / frameW).toFixed(4)), y: Number(((frameH - height) / 2 / frameH).toFixed(4)), w: Number((width / frameW).toFixed(4)), h: Number((height / frameH).toFixed(4))};
  }
  // PowerPoint's own gap (c:lblOffset 100) puts the names 7 to 9 px lower than the preview under a plot written as the preview draws it (measured).
  // Names that stand upright keep it.
  const flatNames = ['bar', 'line', 'area'].includes(chartData.type) && chartData.barDir !== 'bar' && !chartData.combo && !circular && layerXml.layout.plot?.target === 'inner'
    && !categoryNames && !categoryNamePlan(chartData, layerXml.layout.plot, layer, region, {fontPx: namePx, pad: 10 * scale, context, options});
  if (flatNames) layerXml.layout.nameGap = 0;
  // Without a full data record the import could not give the whole names back: then they are written whole.
  if (categoryNames?.shown && context.dataRecords && context.provenanceMode === 'full') {
    layerXml.layout.names = categoryNames.shown;
    recordPayloadData(context, objectName, 'chart', presentation, path, undefined, {fallback: true});
  }
  if (Object.keys(layerXml.layout).length) context.chartHeadings.get(objectName).layerLayout = layerXml.layout;
  if (chartData.type === 'area' && chartOptions.dataLabels && layerXml.layout.plot?.target === 'inner') context.chartHeadings.get(objectName).areaLabels = areaLabels(chart, chartData, chartOptions.dataLabels, layerXml.layout.plot, region, layer?.stack?.edge === true, chartLayout?.valueAxis, textSize, {context, options, presentation});
  if (chartData.combo?.length === chartData.series.length && !chartData.paretoCombo && chartOptions.dataLabels?.placed && layerXml.layout.plot?.target === 'inner') context.chartHeadings.get(objectName).comboLabels = comboLabels(chart, chartData, chartOptions.dataLabels, layerXml.layout.plot, region, chartLayout ?? {}, textSize, {
    scale, fill: (index, row) => normalizeHex(highlight?.pointFills(index)?.[row] ?? palette[index % palette.length]).slice(0, 6), surface: normalizeHex(panelFill).slice(0, 6), references: layer?.references?.lines ?? [], context, options, presentation});
  if (chartOptions.dataLabels && !circular && !chartData.combo && !chartData.chartex && ['bar', 'line', 'area', 'scatter'].includes(chartData.type)) {
    const moved = movedLabels(chart, chartData, chartOptions.dataLabels, layerXml.layout.plot, region, chartLayout ?? {}, textSize, {scale, labeled: context.chartHeadings.get(objectName).labeled, context, options, presentation});
    if (moved) Object.assign(context.chartHeadings.get(objectName), {movedLabels: moved, labelSurface: normalizeHex(panelFill).slice(0, 6)});
  }
  // OPF 0.40: the form of bars and slices, and the labels' own size, color and box (src/chart-form.js).
  const heading = context.chartHeadings.get(objectName), chartRef = (value, contrast) => value === undefined ? undefined : resolveExportColor(value, {...textColorContext(context), roles: context.roles, namedColorContrast: undefined, ...contrast}).slice(0, 6);
  // A named color keeps 4.5:1 as text, on the panel or on the box behind the label; as the box it is drawn as it is.
  const chartInk = (value, ground = normalizeHex(panelFill).slice(0, 6)) => chartRef(value, {namedColorContrast: 4.5, namedColorGround: ground});
  if (circular) {
    const form = chartSliceForm(chart, chartData.resolved.rows, chartData.series.length);
    if (chart.slices !== undefined) heading.slices = {...form, explosion: Math.round(CHART_PULLED_SLICE * 100)};
    if (chartData.type === 'doughnut' && chartData.series.length === 1 && chartOptions.dataLabels?.position === 'outside-end')
      heading.ringPlaces = ringLabelShifts(chart, chartData, chartOptions.dataLabels, form, layerXml.layout.plot, region, textSize, {scale, context, options, presentation});
  }
  const rounded = roundedBars(chart, chartData, layerXml.layout.plot, region, chartLayout?.valueAxis, {scale, fill: (index, row) => normalizeHex(highlight?.pointFills(index)?.[row] ?? palette[(colorByCategory ? row : index) % palette.length])});
  if (rounded) heading.rounded = rounded;
  const labelStyleOf = ({fontSize, color, chip}) => {
    const box = chartRef(chip);
    return fontSize === undefined && color === undefined && chip === undefined ? undefined : {
      ...(fontSize === undefined ? {} : {size: Math.round(fontSize * 100 * scale)}), ...(box === undefined ? {} : {chip: box}),
      ...(color !== undefined ? {color: chartInk(color, box)} : box === undefined ? {} : {color: normalizeHex(textColorForFill(`#${box}`, `#${markLabelColor}`, labelBackground))}),
    };
  };
  if (chartOptions.dataLabels) {
    const labelStyle = labelStyleOf(chartOptions.dataLabels);
    if (labelStyle) heading.labelStyle = labelStyle;
  }
  // OPF 0.40: the look of the axes and of single series (src/chart-style.js).
  if (chartTakesStyle(chart.type) && !chartData.chartex && !chartData.paretoCombo) {
    const axes = Object.fromEntries(['category', 'value', 'secondary'].map(axis => [axis, chartAxisStyle(chart, axis)])), series = chartSeriesStyles(chart, plottedNames, chartData.series[0]?.labels ?? []);
    if (series || Object.values(axes).some(Boolean)) {
      const hexColor = value => value.length === 8 ? `<a:srgbClr val="${value.slice(0, 6)}"><a:alpha val="${Math.round(parseInt(value.slice(6), 16) / 255 * 100000)}"/></a:srgbClr>` : `<a:srgbClr val="${value}"/>`;
      const paint = reference => {
        const hex = resolveChartColors([reference], context.colorScheme, colorContext)[0], value = hex && normalizeHex(hex);
        const name = value?.length === 6 && typeof reference === 'string' && /^[A-Za-z]/.test(reference.trim()) ? schemeColorValue(reference.trim(), hex, context) : undefined;
        return name ? `<a:schemeClr val="${name}"/>` : value ? hexColor(value) : undefined;
      };
      const labels = chartOptions.dataLabels ? series?.map(style => style?.dataLabels && labelStyleOf({...chartOptions.dataLabels, ...style.dataLabels})) : undefined;
      heading.chartStyle = {axes, series, gridColor: hexColor(gridColor), lineColor: hexColor(axisLineColor), paint, ink: reference => { const own = paint(reference), text = chartInk(reference); return own && text === normalizeHex(resolveChartColors([reference], context.colorScheme, colorContext)[0] ?? '').slice(0, 6) ? own : hexColor(text); }, scale};
      if (labels?.some(Boolean)) heading.seriesLabels = labels;
      // A label on a bar or area contrasts with what is seen there: a see-through fill over the chart's surface, or the surface alone.
      if (series?.some(style => style && (style.hollow || style.opacity !== undefined || style.forecastFrom !== undefined))) {
        const surface = normalizeHex(panelFill).slice(0, 6), channel = (hex, at) => Number.parseInt(hex.slice(at, at + 2), 16);
        const seen = (hex, style) => style?.hollow ? surface : style?.opacity === undefined ? hex : [0, 2, 4].map(at => Math.round(channel(hex, at) * style.opacity + channel(surface, at) * (1 - style.opacity)).toString(16).padStart(2, '0')).join('').toUpperCase();
        const fills = highlight ? highlight.seriesFills : palette;
        heading.seenFills = plottedNames.map((_, index) => seen(fills[index % fills.length].slice(0, 6), series[index]));
        heading.seenPoints = index => {
          const style = series[index], own = highlight?.pointFills(index);
          return !own && style?.forecastFrom === undefined ? undefined : Array.from({length: chartData.pointCount}, (_, row) => row >= (style?.forecastFrom ?? Infinity) ? surface : own ? seen(own[row], style) : heading.seenFills[index]);
        };
      }
    }
  }
  // OPF 0.40: a pictogram chart's rows of icons (src/chart-pictogram.js).
  const icons = chartData.spec.pictogram ? layer?.pictogram : undefined;
  if (icons) {
    const values = chartData.series[0].values.map(value => typeof value === 'number' ? value : null), width = region.w * 96, height = (layerXml.layout.plot?.h ?? 1) * region.h * 96;
    const rowColor = row => normalizeHex(highlight?.pointFills(0)?.[row] ?? palette[(colorByCategory ? row : 0) % palette.length]), rest = icons.rest ? normalizeHex(metricGaugeTrackFill({surface: `#${normalizeHex(panelFill).slice(0, 6)}`, text: `#${markLabelColor}`})) : undefined;
    const strong = strongPalette[0].slice(0, 6), readable = !highlight && !colorByCategory && (colorContrast(`#${strong}`, `#${normalizeHex(panelFill).slice(0, 6)}`) ?? 0) >= 4.5;
    // PowerPoint sets a label about a quarter of the chart text size after the bar's end.
    const beyond = icons.labels ? icons.labels.gap - textSize / 75 * 0.25 : 0, toward = context.direction === 'rtl' ? -1 : 1;
    heading.pictogram = {
      record: {unit: icons.per, icons: icons.icons, ...(typeof chart.pictogram?.icon === 'string' ? {icon: chart.pictogram.icon} : {}), ...(typeof chart.pictogram?.per === 'number' ? {per: chart.pictogram.per} : {}),
        ...(typeof chart.pictogram?.total === 'number' ? {total: chart.pictogram.total} : {}), ...(chart.dataLabels === undefined ? {} : {labels: chart.dataLabels})},
      gapWidth: Math.min(500, Math.max(0, Math.round((height / Math.max(1, values.length) / icons.step - 1) * 100))), ...(rest ? {rest: rest.slice(0, 6)} : {}),
      ...(colorByCategory ? {points: values.map((_, row) => rowColor(row).slice(0, 6))} : {}),
      ...(icons.labels ? {labels: {size: Math.round(icons.labels.fontSize * 75), color: heading.labelStyle?.color ?? (readable ? strong : markLabelColor.slice(0, 6)),
        // The values stand after the full row, which starts from where PowerPoint sets them: the end of the row's own bar.
        ...(icons.rest ? {shifts: values.map(value => value === null ? 0 : Number((toward * ((icons.icons - Math.max(0, value) / icons.per) * icons.step + beyond) / width).toFixed(4)))} : {})}} : {}),
    };
    // PowerPoint's widest gap leaves a bar a sixth of its row: over an icon's height in a long row of small icons.
    const thick = height / Math.max(1, values.length) / 6 / icons.step;
    heading.icons = {step: icons.step, ...(thick > 1 ? {tall: Number(thick.toFixed(4))} : {}), parts: icons.parts, share: pictogramIconShare(icons), per: icons.per, colors: values.map((_, row) => rowColor(row)), ...(rest ? {rest} : {})};
    if (heading.numberFormats && icons.rest) heading.numberFormats = {...heading.numberFormats, series: [heading.numberFormats.series[0], heading.numberFormats.series[0]]};
  }
  // OPF 0.40: a radial bar chart's rings (src/chart-radial.js); their labels stand in one group with the chart.
  const rings = chartData.spec.radial ? layer?.radialBars : undefined;
  if (rings) {
    const share = value => Number(value.toFixed(5)), width = region.w * 96, height = region.h * 96, surface = normalizeHex(panelFill).slice(0, 6);
    heading.radial = {full: rings.full, ...(colorByCategory ? {points: rings.values.map((_, row) => normalizeHex(palette[row % palette.length]).slice(0, 6))} : {}), values: rings.values, plot: {x: share((rings.cx - rings.radius) / width - region.x / region.w), y: share((rings.cy - rings.radius) / height - region.y / region.h), w: share(2 * rings.radius / width), h: share(2 * rings.radius / height)},
      hole: rings.hole, gap: Math.round(rings.gap * 9525), track: normalizeHex(metricGaugeTrackFill({surface: `#${surface}`, text: `#${markLabelColor}`})).slice(0, 6), surface};
    if (heading.numberFormats) heading.numberFormats = {...heading.numberFormats, series: [0, 1, 2].map(() => heading.numberFormats.series[0])};
  }
  if (chartData.spec.bubble) context.chartHeadings.get(objectName).bubbleScale = bubbleScale(chart, chartData, layer, chartLayout?.valueAxis, region, {scale, context, options, presentation});
  const chartOptionsXml = {
    objectName,
    x: region.x,
    y: region.y,
    w: region.w,
    h: region.h,
    showLegend,
    ...classicChartOptions(chartOptions, {labelColor, font: context.fonts.body, textSize}),
    showTitle: false,
    chartColors,
    chartArea: {fill:{color:null},roundedCorners:false},
    // Paint alpha once in the chart area, rather than stacking two alpha fills.
    plotArea: {fill:{color:null}},
    catAxisLabelFontFace: context.fonts.body,
    catAxisLabelFontSize: textSize / 100,
    ...(categoryNames ? {catAxisLabelAngle: categoryNames.angle, catAxisLabelEvery: categoryNames.every} : {}),
    catAxisLabelColor: labelColor,
    valAxisLabelFontFace: context.fonts.body,
    valAxisLabelFontSize: textSize / 100,
    valAxisLabelColor: labelColor,
    legendColor: labelColor,
    legendFontFace: context.fonts.body,
    legendFontSize: textSize / 100,
    dataLabelColor: markLabelColor,
    dataLabelFontSize: textSize / 100,
    showValue: false,
    // opf#1430: the outline between slices at the preview's width, which scales with the slide (CHART_SLICE_SEPARATOR_PX slide pixels, or
    // 0.75 of the slide's point).
    ...(circular ? {dataBorder: slicePlan?.bordered ? {color: normalizeHex(panelFill).slice(0, 6), pt: CHART_SLICE_SEPARATOR_PX * scale * 0.75} : {color: normalizeHex(neutrals?.outline?.hex ?? `#${context.colors.background}`), pt: 0.75 * scale}} : {}),
    valGridLine: { color: gridColor, size: 1 },
    // LH-105: no tick marks: the gridlines carry the value scale and the category labels name their bands (Few: few gridlines and ticks).
    catAxisMajorTickMark: 'none',
    valAxisMajorTickMark: 'none',
    catAxisLineColor: axisLineColor,
    valAxisLineColor: axisLineColor,
    // Magnitude bars/columns/areas must not let Office auto-truncate a near-equal range.
    ...(chartData.spec.family === "category" && ["bar", "area"].includes(chartData.type) && chartData.spec.grouping !== "percentStacked" ? {
      ...(chartData.series.every(entry => entry.values.every(value => value == null || value >= 0)) ? {valAxisMinVal: 0} : {}),
      ...(chartData.series.some(entry => entry.values.some(value => value < 0)) && chartData.series.every(entry => entry.values.every(value => value == null || value <= 0)) ? {valAxisMaxVal: 0} : {})
    } : {}),
    // RR-92: the value axis core composed (column, bar, line and area charts), as the preview draws it: PowerPoint and Keynote
    // otherwise choose their own bounds and major unit. A 100% stacked chart's axis is a fraction.
    ...(classicValueAxis ? {valAxisMinVal: classicValueAxis.min, valAxisMaxVal: classicValueAxis.max, valAxisMajorUnit: classicValueAxis.majorUnit, ...(classicValueAxis.log ? {valAxisLog: true} : {})} : {}),
    barDir: chartData.barDir,
    barGrouping: chartData.barGrouping,
    // LH-176: core's gap width (clustered 150%, stacked 50%), the preview's bar geometry (chartBarGeometry), written explicitly.
    ...(chartData.type === "bar" ? {barGapWidthPct: chartData.spec.bullet ? BULLET_GAP_WIDTH : histogramClassic || chartData.paretoCombo ? 6 : chartBarGapWidth(chart, chartData.combo ? chartData.combo.filter(entry => entry.role === 'bar').length : chartData.series.length, chartData.combo ? chartBarGrouping(chart, 'clustered') : /tacked/.test(chartData.barGrouping ?? "") ? 'stacked' : 'clustered')} : {}),
    // FR-07: a right-to-left bullet chart runs its value axis from the right, so its category names stand at the right.
    ...((chartData.spec.bullet || chartData.spec.pictogram) && context.direction === 'rtl' ? {valAxisOrientation: 'maxMin'} : {}),
    // Right to left (RR-05): column, line and area charts reverse their categories (c:catAx orientation maxMin), which also moves the
    // value axis to the right, as the preview draws them. Bar charts keep their vertical category axis.
    ...(context.direction === 'rtl' && !chartData.paretoCombo && ((chartData.type === 'bar' && chartData.barDir === 'col') || chartData.type === 'line' || chartData.type === 'area') ? { catAxisOrientation: 'maxMin' } : {}),
    // LH-59: a horizontal bar chart lists its categories top to bottom in data order, as the preview draws it: the category axis runs
    // from the top (c:catAx orientation maxMin) and the value axis crosses it at the last category (c:valAx crosses max), so the value
    // labels stay at the bottom.
    // LH-125: its value labels sit next to that axis (the bottom), not 'low' (the package writer's default for a bar chart), which on a reversed category axis is the top.
    // LH-93: preview category names sit at the low-value edge. On a negative range Office's nextTo default attaches them to zero.
    // Low moves only the labels to the reserved gutter; it preserves the axis crossing, numeric bounds, data and authored options.
    ...(chartData.type === 'bar' && chartData.barDir === 'bar' ? { catAxisOrientation: 'maxMin', catAxisCrossesAt: 'max', valAxisLabelPos: 'nextTo',
      ...(chartLayout?.valueAxis?.min < 0 ? {catAxisLabelPos: 'low'} : {}) } : {}),
    // RR-105: explicit negative references keep vertical category names in the preview's lower gutter.
    // Labels move independently of the unchanged zero crossing, bounds and hidden secondary category axis.
    // OPF 0.40: with quadrants, the numbers stay at the edges of the plot, as the preview draws them, not on a line at zero inside it.
    ...(layer?.quadrants ? {...(layer.numericAxes?.value.min < 0 ? {catAxisLabelPos: 'low'} : {}), ...(layer.numericAxes?.category?.min < 0 ? {valAxisLabelPos: 'low'} : {})} : {}),
    ...(layer?.references?.lines?.length && ['category', 'combo'].includes(chartData.spec.family) && chartData.barDir !== 'bar' && chartLayout?.valueAxis?.min < 0 ? {catAxisLabelPos: 'low'} : {}),
    ...(percent ? { valAxisLabelFormatCode: '0%' } : {}),
    ...(chartData.spec.markers === undefined ? {} : { lineDataSymbol: chartData.spec.markers ? 'circle' : 'none' }),
    // RR-105: a gap (an empty c:pt) breaks a line and ends an area at its neighbors, as the preview draws it (the package writer defaults to span,
    // which joins the neighbors across the gap). A stacked area draws its blank as a layer of zero thickness.
    ...(chartData.type === 'line' || chartData.type === 'area' ? { displayBlanksAs: 'gap' } : {}),
    ...(chartData.spec.radarStyle ? { radarStyle: chartData.spec.radarStyle } : {}),
    // ScatterWithMarkers: markers only, no connecting line.
    ...(chartData.type === 'scatter' ? { lineSize: 0, lineDataSymbol: 'circle', catGridLine: {style: 'none'},
      ...(chartLayout?.layer?.numericAxes ? {valAxisMinVal: chartLayout.layer.numericAxes.value.min, valAxisMaxVal: chartLayout.layer.numericAxes.value.max, valAxisMajorUnit: chartLayout.layer.numericAxes.value.majorUnit, valAxisLog: chartLayout.layer.numericAxes.value.log, catAxisLog: chartLayout.layer.numericAxes.category.log,
        catAxisMinVal: chartLayout.layer.numericAxes.category.min, catAxisMaxVal: chartLayout.layer.numericAxes.category.max, catAxisMajorUnit: chartLayout.layer.numericAxes.category.majorUnit} : {})} : {}),
    // LH-03, LH-81: no chart area fill, no value axis or gridlines, the caption and the header legend (their positions are written below).
    ...layerXml.options
  };
  // FR-07: bands (core's sorted, clamped ranges over the composed value axis, in core's colors) and a bullet chart's target.
  const bands = chartData.chartex || chartData.combo || !chartLayout?.valueAxis ? undefined : bandPlan(
    chartBandRanges(chartBands(chart), chartLayout.valueAxis),
    chartBandRanges(chartBands(chart), chartLayout.valueAxis).map(band => chartBandFill(band, {surface: `#${normalizeHex(panelFill).slice(0, 6)}`, text: `#${context.colors.text}`, resolve: name => `#${resolveExportColor(name, markColorContext({...context, fallback: context.colors.text})).slice(0, 6)}`})),
    chartLayout.valueAxis, {kind: chartData.type === 'bar' ? 'bar' : 'area', reserved: [chartData.heading, ...chartData.series.map(entry => entry.name), ...(chartData.target ? [chartData.target.column] : [])]});
  const target = chartData.spec.bullet && chartData.target && chartLayout?.valueAxis ? chartData.target : undefined;
  const targetSeries = target ? {name: target.column, labels: [...chartData.series[0].labels], values: target.values.map(value => value ?? null)} : undefined;
  const bandTypes = (types) => [...types, ...(bands ? [bandChartType(bands, chartData.series[0].labels, {kind: chartData.type === 'bar' ? 'bar' : 'area', barDir: chartData.barDir})] : [])];
  const bandOptions = (options) => bands ? {...options, ...bandAxisOptions(bands, {catAxisOrientation: options.catAxisOrientation, valAxisOrientation: options.valAxisOrientation})} : options;
  if (bands || target) {
    const heading = context.chartHeadings.get(objectName);
    // FR-07 (owner, '1B'): the band labels inside their bands as data labels at composition's boxes (fractions of the chart frame); in its
    // fallback (labels in the legend) none.
    const inside = layer?.bandLabels && !layer.bandLabels.legend ? layer.bandLabels.labels : undefined;
    // One color for every band label (core bandLabelColor, as the preview): the secondary text color when it reads at 4.5:1 on every labeled
    // band, else the primary text color; a band on which even that fails is reported, its label still written. DD-01: the secondary color judged
    // is the chart-text neutral itself, not its black or white stand-in when it misses 4.5:1 on the surface (as the preview).
    // FR-07d: labels beside the plot stand on the surface, in the secondary text color.
    const labelPaint = inside && bands && layer.bandLabels.beside ? {color: `#${normalizeHex(labelColor).slice(0, 6)}`, failing: []} : inside && bands ? bandLabelColor(inside.map(label => `#${bands.bands.find(band => band.index === label.index)?.fill ?? normalizeHex(panelFill).slice(0, 6)}`), `#${normalizeHex(neutrals?.chartText?.hex ?? labelColor).slice(0, 6)}`, `#${normalizeHex(markLabelColor).slice(0, 6)}`) : undefined;
    for (const at of labelPaint?.failing ?? []) options.onDiagnostic?.({code: 'text-contrast', path: `${path}.bands.${inside[at].index}.label`, message: `The band label "${inside[at].text}" stays below 4.5:1 on its band in the text color; choose a lighter band color.`});
    // A header legend of the bands alone (composition's fallback for a chart that names its series beside its marks): the data series'
    // entries, listed after the band parts, are deleted, so the series stay named once.
    const bandsOnly = bands && layer?.header?.legend?.entries.length && layer.header.legend.entries.every(entry => entry.band !== undefined);
    if (bands) heading.bands = {plan: bands, edge: Boolean(layer?.stack?.edge), ...(bandsOnly ? {hiddenLegend: chartData.series.map((_, k) => bands.series.length + k)} : {}), ...(inside ? {labels: inside.map(label => ({...label, x: (label.box.x - region.x * 96) / (region.w * 96), y: (label.box.y - region.y * 96) / (region.h * 96)})), text: {size: textSize, color: normalizeHex(labelPaint.color).slice(0, 6), font: context.fonts.body}} : {})};
    if (target) heading.bullet = {half: BULLET_TARGET_SHARE / 2, gapWidth: BULLET_GAP_WIDTH, color: normalizeHex(markLabelColor).slice(0, 6), widthEmu: Math.round(BULLET_TARGET_WIDTH_PX * scale * 0.75 * 12700)};
    // The number formats of the extra series: the target its column's, each band the value axis's.
    if (heading.numberFormats || target?.format !== undefined) {
      const formats = heading.numberFormats ?? {series: chartData.series.map(() => undefined), labels: true};
      heading.numberFormats = {...formats, series: [...formats.series.slice(0, chartData.series.length), ...(target ? [target.format === undefined ? undefined : excelCode(target.format)] : []), ...(bands ? bands.series.map(() => formats.axis) : [])]};
    }
  }
  const referenceLines=layer?.references?.lines??[];
  if (context.mixedCharts === 'picture') context.classicCharts.set(objectName, {path, frame: region, mixed: Boolean(bands || targetSeries || referenceLines.length)});
  if(referenceLines.some(l=>!l.native))options.onDiagnostic?.({code:'chart-reference-overlay',path,message:'Horizontal bars, stacked lines, 100% stacked charts and charts with one category use explicit line/text overlays. These editable shapes do not follow independent chart moves or data/axis edits; edited or uncertain bindings import as visible ordinary shapes.'});
  const platedLabels = referenceLines.some(line => line.native && line.strokeWidth > 0) && !bands ? crossedLabels(chart, chartData, chartOptions.dataLabels, referenceLines, layerXml.layout.plot, region, chartLayout, textSize, {scale, moved: context.chartHeadings.get(objectName).movedLabels, context, options, presentation}) : undefined;
  const refInfo=referenceLines.length?{key:objectName,width:region.w*96,height:region.h*96,lines:referenceLines,primaryCount:chartData.series.length,...(platedLabels?{platedLabels}:{}),...(bands?{bandCount:bands.series.length}:{}),color:labelColor,labelColor:markLabelColor,surface:normalizeHex(panelFill).slice(0,6),font:context.fonts.body,context:{...context},textSize,hidden:[]}:undefined;
  if(refInfo&&!referenceLines.some(l=>l.native))assertReferenceExportBudget(chartData.series,referenceLines,{key:objectName,path:path+'.referenceLines',multiAxisOverlays:chartData.combo?.some(entry=>entry.axis==='secondary')??false});
  if(refInfo)context.chartHeadings.get(objectName).references=refInfo;
  const comboArgs=chartData.combo?.length&&chartData.combo.length===chartData.series.length?comboChart(chartData,chartOptionsXml,{palette,chartOptions,labelColor,font:context.fonts.body,textSize,grouping:chartBarGrouping(chart,'clustered')}):undefined;
  if (comboArgs && chartData.paretoCombo) comboArgs[1].valAxes = [
    {valAxisMinVal: histogram?.valueAxis?.min, valAxisMaxVal: histogram?.valueAxis?.max, valAxisMajorUnit: histogram?.valueAxis?.majorUnit},
    {...comboArgs[1].valAxes?.[1], valAxisMinVal: 0, valAxisMaxVal: 1, ...(histogram?.percentUnit ? {valAxisMajorUnit: histogram.percentUnit} : {})},
  ];
  const secondary=chartLayout?.secondaryValueAxis;
  if(comboArgs&&secondary)comboArgs[1].valAxes=[{valAxisMinVal:chartLayout.valueAxis.min,valAxisMaxVal:chartLayout.valueAxis.max,valAxisMajorUnit:chartLayout.valueAxis.majorUnit},{...comboArgs[1].valAxes?.[1],valAxisMinVal:secondary.min,valAxisMaxVal:secondary.max,valAxisMajorUnit:secondary.majorUnit}];
  // opf#250: what stands beside the marks and belongs to one series or category arrives with it.
  const ofPart = (name, mark) => context.revealParts?.set(name, {path, mark});
  // OPF 0.40: quadrants and comparisons, in one group with the chart (src/chart-overlays.js).
  const addOverlays = phase => addChartOverlays(slide, chart, layer, phase, {name: objectName, font: context.fonts.body, groups: context.chartOverlayGroups, ofPart,
    grid: {x: chartOptionsXml.catGridLine?.style !== 'none', y: chartOptionsXml.valGridLine?.style !== 'none'},
    paint: {text: markLabelColor, strong: row => highlight?.marks.categories[row] === true, surface: panelFill.slice(0, 7), varied: context.chartTextBackdrop !== undefined, accent: palette[0], onAccent: normalizeHex(textColorForFill(`#${normalizeHex(palette[0]).slice(0, 6)}`, `#${markLabelColor}`, labelBackground))}});
  // LH-108 to LH-110: the period band under the chart frame, then the chart, then its reference lines, value list and stacked names over it.
  const marks = layer && (layer.references || layer.valueList || layer.doughnut || layer.stack?.names || layer.stack?.ends) ? {chart: objectName, font: context.fonts.body, size: textSize / 100, scale, rtl: context.direction === 'rtl', tags: context.chartMarkTags, ofPart,
    paint: {text: markLabelColor, chartText: labelColor, grid: gridColor, surface: panelFill.slice(0, 7),
      slice: row => (highlight?.pointFills(0) ?? palette)[row % (highlight?.pointFills(0) ?? palette).length],
      series: index => (highlight ? highlight.seriesFills : palette)[index % (highlight ? highlight.seriesFills : palette).length],
      // LH-125: the text over a series' fill (an area's end values), and the focused slice's value in a doughnut's hole in its color made legible.
      onSeries: index => normalizeHex(textColorForFill(`#${(highlight ? highlight.seriesFills : palette)[index % (highlight ? highlight.seriesFills : palette).length]}`, `#${markLabelColor}`, labelBackground)),
      hole: row => normalizeHex(chartSeriesLabelColor(panelFill, `#${(highlight?.pointFills(0) ?? palette)[row % (highlight?.pointFills(0) ?? palette).length]}`))}} : undefined;
  if(referenceLines.some(l=>l.native)){
    // opf#1276: a stacked chart with references keeps its series names and end values.
    if (marks) addChartMarks(slide, layer, 'under', marks);
    addOverlays('under');
    // LH-110: an absent option is left out, not written as undefined: the package writer spreads the first type's options over the chart's for
    // the axes, so barDir undefined on a line chart replaced the chart's 'col' and laid the axes out as for a horizontal bar (category
    // axis left, value axis bottom), which Keynote refuses to open.
    const base=comboArgs?.[0]??[{type:chartData.type,data:chartData.series,options:Object.fromEntries(Object.entries({lineDataSymbol:chartOptionsXml.lineDataSymbol,barDir:chartData.barDir,barGrouping:chartData.barGrouping}).filter(([,value])=>value!==undefined))}];
    slide.addChart(bandTypes(referenceChartTypes(base,chartData.series,referenceLines,{key:objectName,path:path+'.referenceLines',reserved:[chartData.heading]})),bandOptions(comboArgs?.[1]??chartOptionsXml));
    if (marks) addChartMarks(slide, layer, 'over', marks);
    addReferenceOverlays(slide,referenceLines,{key:objectName,tags:context.referenceTags,context:{...context},color:labelColor,labelColor:markLabelColor,font:context.fonts.body,size:textSize/100,surface:normalizeHex(panelFill).slice(0,6)});
    addOverlays('over');
    return;
  }
  if(comboArgs){slide.addChart(...comboArgs);addReferenceOverlays(slide,referenceLines,{key:objectName,tags:context.referenceTags,context:{...context},color:labelColor,labelColor:markLabelColor,font:context.fonts.body,size:textSize/100,surface:normalizeHex(panelFill).slice(0,6)});return;}
  if (marks) addChartMarks(slide, layer, 'under', marks);
  addOverlays('under');
  if (bands || targetSeries) slide.addChart(bandTypes([{type: chartData.type, data: targetSeries ? [...chartData.series, targetSeries] : chartData.series, options: Object.fromEntries(Object.entries({barDir: chartData.barDir, barGrouping: chartData.barGrouping, lineDataSymbol: chartOptionsXml.lineDataSymbol}).filter(([, value]) => value !== undefined))}]), bandOptions(chartOptionsXml));
  // 0.38: a bubble chart is generated as the package writer's bubble type from the same scatter data, with each Y series' sizes.
  else slide.addChart(chartData.spec.bubble ? 'bubble' : chartData.type, chartData.levels ? chartData.series.map((entry) => ({...entry, labels: [...chartData.levels].reverse()})) : rings ? radialSeries(chartData.series, rings.full) : icons?.rest ? [chartData.series[0], totalSeries(chartData.series, icons.icons * icons.per)] : chartData.series, chartOptionsXml);
  if (marks) addChartMarks(slide, layer, 'over', marks);
  addOverlays('over');
  addReferenceOverlays(slide,referenceLines,{key:objectName,tags:context.referenceTags,context:{...context},color:labelColor,labelColor:markLabelColor,font:context.fonts.body,size:textSize/100,surface:normalizeHex(panelFill).slice(0,6)});
}

// FA-15: a combo chart is one multi-type chart: a clustered column c:barChart on the primary axes, a c:lineChart with
// markers for the primary-axis lines, and one for the secondary-axis lines on a second c:valAx (at the right, crossing at the
// maximum of a deleted second c:catAx). Each series keeps its palette color by its index in the whole chart (the package writer restarts
// the color cycle per chart type), and the embedded workbook holds every series. The secondary axis has no gridlines and only
// its own title; applyComboConstruct puts the line groups into schema order afterwards.
function comboChart(chartData, options, {palette, chartOptions, labelColor, font, textSize, grouping = 'clustered'}) {
  const series = chartData.series.map((entry, index) => ({...entry, color: palette[index % palette.length]}));
  const part = (role, axis) => series.filter((_, index) => chartData.combo[index].role === role && (role === 'bar' || chartData.combo[index].axis === axis));
  const bars = part('bar'), primaryLines = part('line', 'primary'), secondaryLines = part('line', 'secondary');
  const lineOptions = {lineDataSymbol: chartData.paretoCombo ? 'none' : 'circle'};
  const types = [
    // The column group's own color list: with one column series, a longer list would make the package writer color each column (c:dPt, RR-36).
    ...(bars.length ? [{type: 'bar', data: bars, options: {barDir: 'col', barGrouping: grouping, chartColors: bars.map((entry) => entry.color)}}] : []),
    ...(primaryLines.length ? [{type: 'line', data: primaryLines, options: lineOptions}] : []),
    ...(secondaryLines.length ? [{type: 'line', data: secondaryLines, options: {...lineOptions, secondaryValAxis: true, secondaryCatAxis: true}}] : []),
  ];
  // A gap in a line series breaks the line, as the preview draws it (the package writer defaults to span).
  const {barGrouping: _grouping, ...rest} = options;
  const shared = {...rest, displayBlanksAs: 'gap'};
  if (!secondaryLines.length) return [types, {...shared, barDir: 'col'}];
  const title = chartOptions?.axisTitles?.secondary;
  const secondaryValue = {valGridLine: {style: 'none'}, showValAxisTitle: Boolean(title), ...(title ? {valAxisTitle: title, valAxisTitleColor: labelColor, valAxisTitleFontFace: font, valAxisTitleFontSize: textSize / 100} : {})};
  return [types, {...shared, barDir: 'col', valAxes: [{}, secondaryValue], catAxes: [{}, {catAxisHidden: true, showCatAxisTitle: false}]}];
}

// RR-54: a chart or table that uses a dataset, DataColumn objects, a mapping, a data source or number formats records its
// authored data form on its native frame (src/data-provenance.js), in `full` provenance mode only. `path` is the composed
// item's path ("slides.0.blocks.1.chart"), which names the authored value (composition hands over the inline copy).
function recordPayloadData(context, objectName, kind, presentation, path, layout, chartRecordOptions) {
  if (context.provenanceMode !== 'full' || !context.dataRecords || !presentation) return;
  let authored = presentation;
  for (const key of String(path).split('.')) authored = authored !== null && typeof authored === 'object' ? authored[Array.isArray(authored) ? Number(key) : key] : undefined;
  const record = kind === 'chart' ? chartDataRecord(authored, presentation.datasets, chartRecordOptions) : tableDataRecord(authored, layout, tableNumberLanguage(presentation, path).language);
  if (record) {
    context.dataRecords.set(objectName, record);
    context.dataRecordPaths.set(objectName, String(path));
  }
}

/** LH-106: the `language` layoutTable shows a table's number cells in: the language in effect on the slide its path (`slides.N...`) names. */
function tableNumberLanguage(presentation, path) {
  const index = /^slides\.(\d+)(?:\.|$)/.exec(String(path ?? ''))?.[1];
  const language = languageInEffect(presentation, index === undefined ? undefined : Number(index));
  return language === undefined ? {} : {language};
}

function addTablePayload(slide, authoredTable, region, context, options, path, presentation) {
  // RR-54: a dataset-backed table is laid out as its inline copy (composition normally hands that over already); core's
  // layout gives each body cell its display text (a number with a format becomes its formatted text) and each DataColumn
  // header its name.
  const table = inlineTableData(authoredTable, presentation);
  const scale = Math.min(context.dimensions.widthInches * 96, context.dimensions.heightInches * 96) / 720;
  const hasHeaders = Array.isArray(table?.columns) && table.columns.length > 0;
  const sourceRows = [...(hasHeaders ? [table.columns] : []), ...(table?.rows ?? [])];
  if (sourceRows.length === 0) {
    options?.onDiagnostic?.({code: "content-placeholder", path, reason: "table-has-no-rows", message: "The table has no rows and no header; a placeholder frame stands in for it."});
    addPlaceholderPayload(slide, "Table", "The table has no rows.", region, context);
    return;
  }

  const layout = layoutTable(table, {x:region.x*96,y:region.y*96,width:region.w*96,height:region.h*96}, {
    scale, minFontSizePx:minFontPx(context.composition), fontFamily:context.fonts.body, textMeasurement:options.textMeasurement, path, alignment:context.tableAlignment,
    ...(context.direction === 'rtl' ? {direction: 'rtl'} : {}), ...(presentation ? {presentation} : {}),
    // LH-106: number cells are shown in the numbering system of the slide's language (its own, else the deck's), as the preview shows them.
    ...tableNumberLanguage(presentation, path),
    // LH-48: a lone table that composition grew is laid out at the same growth as the preview.
    ...(context.tableGrowth ? {growth: context.tableGrowth} : {}),
    // DD-23: a main-block table's stretched rows, as composition decided them: PowerPoint gets native rows of the same heights (rowH).
    ...(context.tableRowHeight ? {rowHeight: context.tableRowHeight} : {}),
    // LH-113: the highlighted body rows composition gave the table (table.highlight, or the rows the slide's texts name).
    ...(context.tableHighlight ? {highlight: context.tableHighlight} : {}),
    // OPF 0.40: the highlighted columns and the look (table.style over design.table) composition gave the table.
    ...(context.tableHighlightColumns ? {highlightColumns: context.tableHighlightColumns} : {}), ...(context.tableLook ? {look: context.tableLook} : {}),
    // FR-07: the color scale's fills and text colors, resolved on the slide's colors as the preview resolves them.
    ...(table?.colorScale ? {colorScale: {resolve: name => `#${exportColor(name, context, '000000')}`.slice(0, 7).toUpperCase(), text: `#${context.colors.text}`, background: `#${context.colors.background}`}} : {})
  });
  const columnCount = layout.columnCount;
  // DD-23: the ground the table sits on (its card's fill, else the slide background), as the preview takes it.
  const groundHex = normalizeHex(context.cardFill ?? `#${normalizeHex(context.colors.background)}`).slice(0, 6).toUpperCase();
  // DD-28: the default rules are the border neutral, on a dark card a tint of the text over it (core hairlineColor), as the preview draws them.
  const ruleHex = context.roles?.neutrals ? normalizeHex(hairlineColor('border', `#${groundHex}`, context.roles)) : context.colors.border;
  // LH-113: a highlighted row's cells take the accent tint of the ground the preview draws (core tableHighlightColor); DD-23: the header row is
  // the ground mixed toward the text (core tableHeaderColor); its text keeps the text color. Both are sRGB literals, as core tableCellFill gives them.
  const highlighting = layout.rows.some(row => row.cells.some(cell => cell.highlighted));
  const paint = {ground: `#${groundHex}`, text: `#${context.colors.text}`,
    highlight: (highlighting ? chartHighlightScheme(context.colorScheme, {roles: context.roles, variables: context.variables, accents: context.roles?.map?.accents}).highlight : undefined) ?? `#${context.colors.accent}`};
  const literal = hex => hex.replace(/^#/, '').toUpperCase();
  // OPF 0.40: a table with a look, a gap or both is drawn by a PowerPoint table style (src/table-styles.js).
  const gap = tableGap(table), looked = Boolean(context.tableLook) || gap > 0;
  const sections = looked ? tableSections(context.tableLook, gap, paint) : undefined;
  // The fill and text color of a part of the table as the look gives them: hex values, and the forms the package writer takes.
  const sectionColors = section => {
    const {fill: {ref, hex}, look} = section, base = ref !== undefined ? exportColor(ref, context, groundHex).slice(0, 6) : hex ? literal(hex) : undefined;
    const reference = ref ?? (hex ? `#${literal(hex)}` : undefined), readable = literal(textColorForFill(`#${base ?? groundHex}`, `#${context.colors.text}`));
    const text = look.color === undefined ? readable : exportTextColor(look.color, context, readable, base ?? groundHex).slice(0, 6);
    const value = (name, color) => (name === undefined ? undefined : schemeColorValue(name, color, context, {vendor: true})) || normalizeHex(color);
    return {base, text, written: {...(reference === undefined ? {} : {fill: value(reference, base)}), color: (look.color === undefined ? [context.roles?.map?.tx1, context.roles?.map?.bg1].map(slot => slot && schemeColorValue(slot, text, context, {vendor: true})).find(Boolean) : undefined) ?? value(look.color, text)}};
  };
  const styled = sections && Object.fromEntries(Object.entries(sections).map(([name, section]) => [name, sectionColors(section)]));
  const headerRows = Number(hasHeaders), banded = context.tableLook?.preset === 'banded';
  const rows = layout.rows.map(row => row.cells.map(cell => {
    const {header,rich,fit} = cell;
    const cellStyle = cell.style ?? {};
    // FR-07: a number cell of a color scale is filled with the computed sRGB color and its text takes the computed color (a fill of its own wins).
    const scaled = !header && cell.scaled && cellStyle.fill === undefined ? cell.scaled : undefined;
    const scaledFill = scaled?.fill.replace(/^#/, '').toUpperCase();
    // OPF 0.40: what core gives a cell with no fill of its own: the highlight, the look's fill or the header's soft fill.
    const painted = scaled || cellStyle.fill !== undefined ? {} : tableCellFill(cell, paint);
    const tinted = painted.source === 'tint' || painted.source === 'highlight', drawnHex = painted.hex && literal(painted.hex);
    const section = styled?.[header ? 'header' : banded && (cell.row - headerRows) % 2 === 0 ? 'shaded' : 'body'];
    // DD-23: a body cell with no fill of its own, no color scale and no highlight writes no fill (the ground shows); its text is read
    // against the ground.
    const defaultFillHex = scaled ? scaledFill : drawnHex ?? groundHex;
    const baseFill = exportColor(cellStyle.fill ?? painted.ref ?? defaultFillHex, context, defaultFillHex);
    const fillReference = cellStyle.fill ?? painted.ref ?? (scaled ? `#${scaledFill}` : drawnHex ? `#${drawnHex}` : undefined);
    const fillValue = fillReference === undefined ? undefined : schemeColorValue(fillReference, baseFill, context);
    const inheritedText = scaled ? scaled.text : textColorForFill(`#${baseFill}`, `#${context.colors.text}`);
    const ownGround = fillReference === undefined ? undefined : baseFill.slice(0, 6);
    const lookColor = scaled || cell.highlighted ? undefined : cell.look?.color, ownColor = cellStyle.color ?? lookColor;
    const baseColor = exportTextColor(ownColor ?? inheritedText.replace(/^#/, ""), context, inheritedText.replace(/^#/, ""), ownGround);
    // Default cell text follows the theme only with a theme-referenced fill: paired slot on a light or dark fill, light1/dark1 on an accent fill.
    // FR-07: a scaled cell's computed text color is named as a color reference, so a theme color it equals is written as that theme color.
    const scaledTextHex = scaled ? scaled.text.replace(/^#/, '').toUpperCase() : undefined;
    const textReference = ownColor ?? (scaled ? [context.roles?.map?.tx1, context.roles?.map?.bg1].find(slot => slot && schemeColorValue(slot, scaledTextHex, context, {vendor: true})) ?? scaled.text : undefined);
    // Default text on a theme fill pairs with it (tableTextSchemeValue). DD-23: on the engine's own soft header band or on no fill it is the
    // text slot where it is that color; on an authored literal fill it stays literal.
    const engineGround = cellStyle.fill === undefined && (header || fillReference === undefined);
    const defaultText = ownColor === undefined && !scaled ? (fillValue ? tableTextSchemeValue(fillValue, baseColor, context) : engineGround ? schemeColorValue('text', baseColor, context, {vendor: true}) : undefined) : undefined;
    const alpha = value => value.length === 8 ? (1 - parseInt(value.slice(6), 16) / 255) * 100 : 0;
    // A cell drawn as its table style says writes no fill or text color, so PowerPoint's own table switches keep working on it.
    const inheritsFill = section !== undefined && cellStyle.fill === undefined && (fillReference === undefined ? undefined : baseFill.slice(0, 6)) === section.base;
    const inheritsColor = inheritsFill && cellStyle.color === undefined && baseColor === section.text;
    const text = stringifyText(cell.value), style = cell.textStyle;
    assertXmlText(text, cell.path ?? path);
    // OPF 0.40: a cell of paragraphs (one run each) keeps each paragraph's own line height.
    const paragraphs = Array.isArray(cell.input?.paragraphs), paragraphHeight = index => paragraphs ? fit.richLines.find(line => line.fragments.some(fragment => fragment.runIndex === index))?.height : undefined;
    const fragments = rich ? fit.richLines.flatMap(line => line.fragments) : [];
    const runs = rich ? cell.value.flatMap((value, index) => {
      const run = typeof value === 'string' ? {text:value} : value;
      const fragment = fragments.find(item => item.runIndex === index);
      const runStyle = fragment?.style ?? resolveTextStyle({...style,fontFamily:run.fontFamily ?? style.fontFamily,fontWeight:run.bold === undefined ? style.fontWeight : run.bold ? 700 : 400,italic:run.italic ?? style.italic}, options.textMeasurement);
      const rawColor = run.color !== undefined && run.color !== '' ? exportTextColor(run.color, context, baseColor, ownGround) : baseColor;
      const color = nativeColor(run.color !== undefined && run.color !== '' ? run.color : textReference, rawColor, context, defaultText), transparency = rawColor.length === 8 ? (1 - parseInt(rawColor.slice(6), 16) / 255) * 100 : 0;
      const runOptions = {
        // FR-13: a run's capitals and letterSpacing (core's fragment style) as cap and spc, as every other text path writes them.
        ...nativeFontOptions(runStyle),...eyebrowOptions(runStyle, fragment?.nominalSize ?? fragment?.fontSize ?? fit.fontSize),fontSize:(fragment?.nominalSize ?? fragment?.fontSize ?? fit.fontSize) * .75,
        underline:run.underline ? {style:'sng',color:linkColor(run,color,context)} : undefined,strike:run.strikethrough ? 'sngStrike' : undefined,
        color:inheritsColor && (run.color === undefined || run.color === '') && !run.link ? undefined : linkColor(run,color,context),transparency,baseline:fragment?.baselineShift ? -fragment.baselineShift / (fragment.nominalSize ?? fragment.fontSize) * 2000 : undefined,
        hyperlink:exportHyperlink(run.link, context),
        ...langOptions(context, run.language),
        // The table's style sets its header row in bold.
        ...(section && header && !(runStyle.fontWeight >= 600) ? {regular: true} : {}),
        ...(paragraphs && run.align !== undefined ? {align: physicalAlignment({start: 'left', center: 'center', end: 'right'}[run.align] ?? cell.alignment, cell.direction)} : {}),
        ...(paragraphHeight(index) ? {lineSpacing: paragraphHeight(index) * .75} : {}),
      };
      // The package writer marks every part of a newline-containing run as a paragraph
      // break, including its final part. Split explicitly so the next styled
      // run stays on that final line, and preserve empty/trailing lines.
      // LH-11: PowerPoint wraps a table cell itself, so the spaces core's line breaker never breaks at are no-break spaces (import writes them back).
      const parts = bindNoBreak(run.text).split(/\r*\n/);
      const pieces = parts.map((text, part) => ({text,options:{...runOptions,breakLine:part < parts.length - 1}}));
      return paragraphs && pieces.length > 1 && pieces.at(-1).text === '' ? pieces.slice(0, -1) : pieces;
    }) : null;
    return {
      // Keep native wrapping and the original cell value: inserting measured
      // soft wraps into the text would change a later import or copy operation.
      text: rich ? runs : bindNoBreak(text),
      options: {
        ...nativeFontOptions(style),
        fontSize: fit.fontSize * 0.75,
        // The package writer fills falsy run options from cell defaults. Rich runs
        // carry their resolved weight, so a bold header default must not turn
        // an explicit bold:false run back on.
        ...(rich ? {bold:false,italic:false} : {}),
        // A header cell the author set to regular weight says so: PowerPoint's first-row flag and any table style bold a header.
        ...(header && cellStyle.bold === false ? {regular:true} : {}),
        lineSpacing: fit.lineHeight * 0.75,
        paraSpaceAfter: 0,
        align: physicalAlignment(cell.alignment, cell.direction),
        // DD-23: text with no anchor of its own sits in the middle of its row, as the preview sets it.
        valign: cellStyle.anchor ?? 'middle',
        ...(cell.colSpan > 1 ? {colspan:cell.colSpan} : {}),
        ...(cell.rowSpan > 1 ? {rowspan:cell.rowSpan} : {}),
        ...(inheritsColor ? {} : {color: nativeColor(textReference, baseColor, context, defaultText)}),
        // Rich runs carry resolved alpha. A translucent cell default would
        // overwrite an explicit opaque run because the package writer inherits falsy 0.
        ...(cellStyle.color && !rich ? {transparency:alpha(baseColor)} : {}),
        ...(inheritsFill ? {} : {fill: fillReference === undefined ? {type: 'none'} : { color: tinted ? drawnHex : nativeColor(fillReference, baseFill, context), ...(cellStyle.fill ? {transparency:alpha(baseFill)} : {}) }}),
      },
    };
  }));
  const objectName = `OPF table ${context.tableHeaders.size + 1}`;
  context.tableHeaders.set(objectName, hasHeaders);
  if (layout.rows.some(row => row.cells.some(cell => cell.icon))) {
    context.tableIconGroups.set(objectName, String(path));
    context.tableIconLines.set(objectName, layout.rows.flatMap(row => row.cells).filter(cell => cell.icon && cell.fit?.lines?.length > 1).map(cell => cell.fit.lines.map(line => String(line.text ?? line))));
  }
  if (table?.colorScale) context.colorRamps.add(objectName);
  recordPayloadData(context, objectName, 'table', presentation, path, layout);
  // FA-27: the table's text alternative (the frame's descr; the empty string is PowerPoint's decorative marker).
  if (typeof authoredTable?.alt === 'string') context.frameAlts.set(objectName, authoredTable.alt);
  // RR-105 (#1290): with no authored alt, the generated description (src/default-alt.js).
  else { const generated = tableAlt(authoredTable, presentation); if (generated) context.frameAlts.set(objectName, generated); }
  // LH-29: the preview draws a dotted cell border as dots one line width long and two apart; PowerPoint has no such preset and
  // its square dot (sysDot) is one on, one off. A dashed border (four on, three off) is PowerPoint's dash exactly.
  if (layout.rows.some(row => row.cells.some(cell => Object.values(cell.style?.borders ?? {}).some(border => border?.dash === 'dot' && (border.width ?? 1) > 0))))
    options.onDiagnostic?.({code: 'export-lossy', feature: 'border-dot', path, message: 'A dotted table border exports as PowerPoint\'s square dot, one line width on and one off; the preview leaves two widths between dots, so the dots sit closer together in PowerPoint.'});
  // OPF 0.40: a native table has no room between its cells: a gap is a line as wide as it, in the color of the ground.
  const ownBorders = layout.rows.some(row => row.cells.some(cell => Object.keys(cell.style?.borders ?? {}).length));
  if (gap > 0 && ownBorders) options.onDiagnostic?.({code: 'export-lossy', feature: 'table-gap-borders', path, message: 'A PowerPoint table has no gap between its cells, so the gap is a wide line in the background color; a border a cell sets on a shared edge takes the place of that line.'});
  if (gap > 0 && !context.cardFill && context.unevenGround) options.onDiagnostic?.({code: 'export-lossy', feature: 'table-gap-ground', path, message: 'A PowerPoint table has no gap between its cells, so the gap is a wide line in the background color; over a background picture or gradient that line shows.'});
  const drawnLine = tableLine({scale, ruleHex, context}), look = context.tableLook;
  const nativeStyle = styled && tableStyle(`OPF ${{lines: 'Lines', banded: 'Banded', grid: 'Grid', plain: 'Plain'}[look?.preset ?? 'lines']}${gap ? ' Tiles' : ''}`, Object.fromEntries(Object.entries(styled).map(([name, section]) => [name, section.written])),
    tableStyleLines(sections, gap, drawnLine, `#${groundHex}`), banded, parts => followTableStyle(parts, context));
  const edges = layout.rows.some(row => row.cells.some(cell => cell.inset || Object.keys(cell.style ?? {}).length || (nativeStyle && (cell.rowSpan > 1 || cell.colSpan > 1)))) ? tableCellEdges(layout, {line: drawnLine, scale, ruleHex, styled: Boolean(nativeStyle)}) : undefined;
  const cellEdges = tableLineRoom(layout, edges, {scale, measure: style => textWidthMeasurer(style, options.textMeasurement)});
  const narrowTable = Boolean(layout.rows[0]) && layout.rows[0].box.width < region.w * 96 - .01;
  slide.addTable(rows, {
    objectName,
    // Viewers and later imports tell the column labels from the data rows by it.
    firstRow: hasHeaders,
    ...(nativeStyle ? {tableStyle: nativeStyle} : {}),
    ...(cellEdges ? {cellEdges} : {}),
    // FR-25 (0.38): a table of fixed columns (table.columnWidth) is as wide as their total and sits where core placed it.
    // A table that fills its region keeps the region's own numbers, so its bytes are as before.
    x: narrowTable ? layout.rows[0].box.x / 96 : region.x,
    y: region.y,
    w: narrowTable ? layout.rows[0].box.width / 96 : region.w,
    // PowerPoint derives a table's height from its rows, and the preview draws
    // the rows (layout.height, never more than the composed box). The declared
    // frame height is the row total so the XML matches what both engines draw.
    h: layout.height / 96,
    rowH: layout.rows.map(row => row.box.height / 96),
    // WI-5 (P20): the column widths core sized from content, the same ones the preview draws (logical column order, as a:tblGrid lists them).
    colW: layout.columnWidths.map(width => width / 96),
    autoPage: false,
    fontFace: context.fonts.body,
    fontSize: 15 * scale * 0.75,
    color: context.colors.text,
    // WI-5 (P20): horizontal rules only (top and bottom of every cell), as the preview draws them; an explicit cell border is written over this.
    border: [{ type: "solid", color: ruleHex, pt: 0.75 }, { type: "none" }, { type: "solid", color: ruleHex, pt: 0.75 }, { type: "none" }],
    // core TABLE_CELL_PADDING (reference pixels) in points.
    margin: [TABLE_CELL_PADDING.top * .75 * scale, TABLE_CELL_PADDING.right * .75 * scale, TABLE_CELL_PADDING.bottom * .75 * scale, TABLE_CELL_PADDING.left * .75 * scale],
    valign: "middle"
  });
}

// opf#1916: PowerPoint breaks a line up to 2.5 px before it fills its cell (measured on bold words at 29 and 32 px, 2026-12-25), and core sizes
// a column to its longest word: the last letter of a header moved to a line of its own. A cell whose longest line leaves less than this share
// of its text size takes the rest out of the margin its text does not stand against (both margins of centered text), so the text keeps its place.
const TABLE_LINE_ROOM = 0.09;
function tableLineRoom(layout, edges, {scale, measure}) {
  let result = edges;
  layout.rows.forEach(({cells}, row) => cells.forEach(cell => {
    const {fit} = cell, width = measure(cell.textStyle);
    const widest = Math.max(0, ...(cell.rich ? fit.richLines.map(line => line.width) : fit.lines.map(line => width(line.trimEnd(), fit.fontSize))));
    const short = widest + fit.fontSize * TABLE_LINE_ROOM - cell.textBox.width;
    if (!widest || short <= 0.01 || widest > cell.textBox.width + 0.01) return;
    const own = {...TABLE_CELL_PADDING, ...cell.style?.padding, ...cell.inset}, side = physicalAlignment(cell.alignment, cell.direction);
    const take = (edge, amount) => { own[edge] = Math.max(0, own[edge] - amount / scale); };
    if (side === 'center') { take('left', short / 2); take('right', short / 2); } else take(side === 'right' ? 'left' : 'right', short);
    result ??= layout.rows.map(() => Array.from({length: layout.columnCount}, () => ({})));
    result[row][cell.column] = {...result[row][cell.column], margins: ['top', 'right', 'bottom', 'left'].map(edge => Math.round(own[edge] * scale * 9525))};
  }));
  return result;
}

// The lines of a look (core TableCellLook `borders`: absent, a rule under every row) as a table style states them; with a gap, the ground's color between the cells.
function tableStyleLines({header, body}, gap, line, ground) {
  if (gap) { const room = line({color: ground, width: gap}); return {insideH: room, insideV: room, header: room}; }
  const rule = line({});
  if (!body.look.borders) return {top: rule, bottom: rule, insideH: rule, header: rule};
  const side = body.look.borders.right && line(body.look.borders.right), under = body.look.borders.bottom && line(body.look.borders.bottom), head = header.look.borders?.bottom && line(header.look.borders.bottom);
  return {...(side ? {left: side, right: side, insideV: side} : {}), ...(under ? {top: under, bottom: under, insideH: under} : {}), ...(head ? {header: head} : {})};
}

// A table border (core TableBorder) as the package writer's line.
function tableLine({scale, ruleHex, context}) {
  const pixels = value => Math.round(value * scale * 9525);
  // A border without a color or a width keeps the table rule's own (the scheme's border neutral, one slide pixel).
  return border => {
    const width = border.width ?? 1 / scale, hex = border.color == null ? ruleHex ?? context.colors.border : exportColor(border.color, context, ruleHex ?? context.colors.border);
    const opacity = hex.length === 8 ? parseInt(hex.slice(6), 16) / 255 : 1, scheme = opacity === 1 ? schemeColorValue(border.color, hex, context) : undefined;
    const fill = width === 0 ? '<a:noFill/>' : scheme ? `<a:solidFill><a:schemeClr val="${scheme}"/></a:solidFill>` : nativeBackgroundFill({type: 'solid', color: `#${hex.slice(0, 6)}`, opacity}, {width: 1, height: 1}, context.colors.border);
    return {width: pixels(width), fill, dash: {solid: 'solid', dash: 'dash', dot: 'sysDot'}[border.dash ?? 'solid']};
  };
}

// The margins and lines of a table whose cells have styles of their own, by grid row and column (table-writer.js `cellEdges`). In a table
// with a style of its own (`styled`) an edge no cell sets is the style's, so it is not written.
function tableCellEdges(layout, {line, scale, ruleHex, styled}) {
  const anchors = layout.rows.flatMap(row => row.cells), pixels = value => Math.round(value * scale * 9525);
  const ownerAt = (row, column) => anchors.find(anchor => row >= anchor.row && row < anchor.row + anchor.rowSpan && column >= anchor.column && column < anchor.column + anchor.colSpan);
  const defaultBorder = styled ? undefined : {color: `#${ruleHex}`, width: 1 / scale}, hidden = {color: '#000000', width: 0}, side = styled ? undefined : hidden;
  return layout.rows.map(({cells}, row) => Array.from({length: layout.columnCount}, (_, column) => {
    const cell = cells.find(entry => entry.column === column), owner = cell ?? ownerAt(row, column);
    if (!owner) return {};
    // PowerPoint reads each physical continuation's perimeter border. Anchor-only styling truncates dashes and restores hidden segments.
    const perimeter = {left: column === owner.column, right: column === owner.column + owner.colSpan - 1, top: row === owner.row, bottom: row === owner.row + owner.rowSpan - 1};
    const borders = cell ? {...cell.style?.borders} : Object.fromEntries(Object.keys(perimeter).map(edge => [edge, perimeter[edge] ? owner.style?.borders?.[edge] ?? (edge === 'left' || edge === 'right' ? side : defaultBorder) : hidden]));
    // Native shared-edge precedence can let an implicit neighbor cover an explicit merge border. Give both physical sides that border.
    for (const [edge, opposite, down, across] of [['left', 'right', 0, -1], ['right', 'left', 0, 1], ['top', 'bottom', -1, 0], ['bottom', 'top', 1, 0]]) {
      if (!perimeter[edge] || borders[edge] || owner.rowSpan > 1 || owner.colSpan > 1) continue;
      const neighbor = ownerAt(row + down, column + across)?.style?.borders?.[opposite];
      if (neighbor) borders[edge] = neighbor;
    }
    const padding = cell?.inset ?? (cell?.style?.padding && {...TABLE_CELL_PADDING, ...cell.style.padding});
    return {
      ...(padding ? {margins: ['top', 'right', 'bottom', 'left'].map(edge => pixels(padding[edge]))} : {}),
      lines: Object.fromEntries(Object.entries(borders).filter(([, border]) => border).map(([edge, border]) => [edge, line(border)])),
    };
  }));
}

function pixelBox(region) {
  return {x: region.x * 96, y: region.y * 96, width: region.w * 96, height: region.h * 96};
}

// One native text box per laid-out rich line (core's richLines), each carrying its runs: run color, size, weight, underline, strike,
// super/subscript (a citation marker is a baseline run) and http(s)/mailto links. The body's lines stay untagged; a heading or quote
// body passes `objectName` and `tag`, which name and tag every line with the boundary between wrapped lines (a soft wrap inserts
// nothing, a hard line break keeps its separator), recovered from the flattened text. `fallback` is the color of runs without one.
// The native runs of one laid-out rich line (core's fragments): color, size, weight, decoration, baseline shift, link and language.
function richFitLineRuns(line, context, fallback) {
  const colors = [];
  return undecoratedLineEnd(line.fragments.map(fragment => {
    const runColor = exportTextColor(fragment.run.color, context, context.colors.text);
    const color = nativeColor(fragment.run.color, runColor, context, fallback);
    colors.push(color);
    return {text: fragment.text, options: {...nativeFontOptions(fragment.style), ...eyebrowOptions(fragment.style, fragment.nominalSize ?? fragment.fontSize), fontSize: (fragment.nominalSize ?? fragment.fontSize) * .75, color: linkColor(fragment.run, color, context), underline: fragment.run.underline ? {style: 'sng', color: linkColor(fragment.run, color, context)} : undefined, strike: fragment.run.strikethrough ? 'sngStrike' : undefined, baseline: fragment.baselineShift ? -fragment.baselineShift / (fragment.nominalSize ?? fragment.fontSize) * 2000 : undefined, hyperlink: (fragment.kind !== 'marker' ? exportHyperlink(fragment.run.link, context) : undefined), ...langOptions(context, fragment.style.lang)}};
  }), colors);
}

function addRichFitLines(slide, fit, box, context, {value, path, alignment: logicalAlignment, fallback, objectName, tag, keepEmpty = false, dropHang = false}) {
  const region = {x: box.x / 96, y: box.y / 96, w: box.width / 96, h: box.height / 96};
  const runText = run => typeof run === 'string' ? run : run.text;
  const whole = typeof value === 'string' ? value : value.map(runText).join('');
  assertXmlText(whole, path);
  const count = fit.richLines.length;
  let cursor = 0;
  for (const [index, line] of fit.richLines.entries()) {
    const runs = richFitLineRuns(line, context, fallback);
    // Logical alignment (RR-05): a right-to-left paragraph starts at the right edge; every wrapped line shares its paragraph's direction.
    const placed = fit.placement?.lines[index], alignment = placed?.alignment ?? physicalAlignment(fit.alignments?.[index] ?? logicalAlignment, fit.directions?.[index]), factor = alignment === 'right' ? 1 : alignment === 'center' ? .5 : 0;
    // PowerPoint counts the whitespace at the end of a paragraph in its alignment, so a line whose whitespace hangs at a soft wrap is
    // anchored that much past its glyphs (core's placement does it for a placed line, RichTextLine.hang for one it did not place).
    // opf#1493: a left-to-right line is written without the whitespace that hangs at its soft wrap (which the tag keeps as the separator), so
    // there is nothing for PowerPoint to count and its box is not shifted (droppedHang).
    const lineText = fit.lines?.[index] ?? line.fragments.map(fragment => fragment.text).join('');
    const lineWhole = fit.lines?.[index] ?? '';
    const hardBreak = tag && index < count - 1 && whole.startsWith(lineWhole, cursor) && /^(\r\n|\r|\n)/.test(whole.slice(cursor + lineWhole.length));
    const dropped = dropHang && tag && index < count - 1 && !hardBreak ? droppedHang(lineText, {hang: placed ? placed.hang : line.hang, rtlDeck: !!fit.directions}) : '';
    const anchor = paragraphAnchor({placed, line, text: lineText, box, factor, directions: fit.directions, index, dropHang: dropped !== ''});
    const area = placed ? {...region, x: (anchor - box.width * factor) / 96, y: placed.y / 96, h: placed.height / 96} : {...region, x: (anchor - box.width * factor) / 96, y: region.y + line.y / 96, h: line.height / 96};
    // The package writer reads the paragraph direction from the first run's options, not from the shape options.
    if (fit.directions?.[index] === 'rtl') for (const run of runs) run.options.rtlMode = true;
    let name;
    if (tag) {
      const text = fit.lines[index] ?? '', end = cursor + text.length;
      const newline = index < count - 1 && whole.startsWith(text, cursor) ? /^(\r\n|\r|\n)/.exec(whole.slice(end)) : null;
      name = objectName(index);
      tag(name, index, count, {boundary: index === count - 1 ? 'end' : newline ? 'hard' : 'soft', separator: newline ? newline[0] : dropped});
      cursor = end + (newline ? newline[0].length : 0);
    }
    // LH-12: an untagged body line is still named for its block (`OPF text <path> line N`), never PowerPoint's generic "Text N".
    // LH-63: a plain-text group has a shape for every line, a blank one included (keepEmpty), as an unformatted body's lines do.
    context.nativeLatinSlots.remember(context.slideIndex,name ?? `OPF text ${path} line ${index}`,withoutTrailingCharacters(line.fragments.map(fragment=>({text:fragment.text,source:fragment.run.text,start:fragment.start,end:fragment.end,style:fragment.style,sourceRun:fragment.runIndex,marker:fragment.kind==='marker'})),dropped).map(fragment=>fragment.marker?fragment:{...fragment,end:fragment.start+fragment.text.length}),path);
    const written = dropped ? withoutTrailingCharacters(runs, dropped) : runs;
    if (written.length || keepEmpty) slide.addText(written.length ? written : '', {...textBoxOptions(area, context, fit.fontSize * .75), align: alignment, fit: 'none', wrap: false, ...smallRunSpacing(line, placed), objectName: name ?? `OPF text ${path} line ${index}`});
  }
}

// RR-105 (opf#1091): core puts a rich line's baseline one fit size below its top (the role size, say a title's 54 px) even when every run
// is smaller, as an eyebrow-like title of 20 pt runs is. At single spacing PowerPoint takes the first baseline from the runs it draws, so
// such a line drew about 22 pt above the preview. With exact spacing PowerPoint puts the first baseline DIAGRAM_BASELINE_SHARE of the pitch
// below the top whatever the runs (SH-07's measurement, valid from DIAGRAM_MIN_PITCH sizes), so the line gets the pitch that puts it on
// core's baseline. A line whose largest run is the fit size (nearly every line) keeps single spacing, byte for byte.
function smallRunSpacing(line, placed) {
  const ascent = placed ? placed.baseline - placed.y : line.baseline - line.y;
  const largest = Math.max(0, ...line.fragments.map(fragment => fragment.nominalSize ?? fragment.fontSize));
  const pitch = ascent / DIAGRAM_BASELINE_SHARE;
  return largest > 0 && pitch >= DIAGRAM_MIN_PITCH * largest ? {lineSpacing: pitch * .75, lineSpacingMultiple: undefined} : {lineSpacingMultiple: 1};
}

function assertXmlText(text, path) {
  const invalid=/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u.exec(String(text??''));
  if(invalid)throw new OPFPptxError('invalid-text',`Text contains U+${invalid[0].codePointAt(0).toString(16).toUpperCase().padStart(4,'0')} at UTF-16 offset ${invalid.index}, which DrawingML XML cannot represent.`,{path});
}

// LH-76: core draws a "Topic: qualifier" title that would wrap as two items with the title's path (`titleSplit`): the topic as the
// title and the qualifier as a subtitle. Their lines are tagged as one title group, the topic's first, its last line joined to the
// qualifier by the authored colon (boundary `split`), so import restores the whole authored title. The Title placeholder holds the topic.
function titleSplitLines(item, items, title) {
  if (!item.titleSplit || typeof title !== 'string') return undefined;
  const part = name => items.find(other => other.path === item.path && other.titleSplit?.part === name);
  const topic = part('topic'), qualifier = part('qualifier');
  if (!topic?.text?.lines || !qualifier?.text?.lines) return undefined;
  const count = topic.text.lines.length + qualifier.text.lines.length;
  return item === topic ? {offset: 0, count, join: {boundary: 'split', separator: title.slice(topic.titleSplit.end, qualifier.titleSplit.start)}} : {offset: topic.text.lines.length, count};
}

// Match the published renderer's payload geometry and shared core text fitting.
// Each fitted line remains native editable text, without PowerPoint rewrapping it.
// RR-88, RR-105 (opf#1291): whether a title is written as one native wrapped box. Undefined for a title that is not wrapped (a one-line
// title is its measured line, bound as it is); `{reject: reason}` for a wrapped title whose lines native text cannot be shown to keep;
// otherwise `{value, runs}`: the value the wrap is verified on (a rich title's runs at the sizes core drew them) and, for a rich title,
// each run with its measured fragment (the look the measured lines write).
const TITLE_RUN_KEYS = new Set(['text', 'bold', 'italic', 'underline', 'strikethrough', 'color', 'fontFamily', 'fontSize', 'language', 'link']);
// Letters of these scripts, and script-neutral letters (Common, Inherited: the Japanese prolonged sound mark, modifier letters).
const SOFT_WRAP_SCRIPTS = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Common}\p{Script=Inherited}]/u;
function nativeTitleCandidate(item) {
  const fit = item.text;
  if (!['title', 'subtitle'].includes(item.field) || !fit || (fit.richLines ?? fit.lines)?.length < 2 || item.runs) return undefined;
  if (fit.overflow) return {reject: 'overflow'};
  const runs = typeof item.value === 'string' ? [{text: item.value}] : Array.isArray(item.value) ? item.value.map(run => typeof run === 'string' ? {text: run} : run) : undefined;
  if (!runs?.every(run => run && typeof run.text === 'string')) return {reject: 'unsupported-text'};
  const whole = runs.map(run => run.text).join('');
  if (!whole.trim()) return undefined;
  if (runs.some(run => run.cite !== undefined || run.footnote !== undefined)) return {reject: 'annotated-text'};
  if (/[\r\n\u2028\u2029]/.test(whole) || fit.sourceLines?.some(line => line.boundary === 'hard')) return {reject: 'hard-break'};
  if (/\t|[\u0000-\u0008\u000B\u000C\u000E-\u001F\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(whole) || fit.sourceLines?.some(line => line.segments?.some(segment => segment.kind === 'tab'))) return {reject: 'unsupported-text'};
  // RR-105 (opf#1291, PowerPoint 2026-11-12): PowerPoint's own wrap kept the measured lines of Latin and Japanese titles and broke both
  // right-to-left (Arabic) ones a word later: its shaped Arabic line was narrower than the measured one. So PowerPoint wraps only a
  // left-to-right title whose letters all belong to scripts drawn without contextual shaping; any other keeps core's lines (fixed breaks).
  if ((fit.directions ?? []).includes('rtl')) return {reject: 'right-to-left'};
  if ([...whole].some(char => /\p{L}/u.test(char) && !SOFT_WRAP_SCRIPTS.test(char))) return {reject: 'shaped-script'};
  if (typeof item.value === 'string') return {value: item.value};
  if (runs.some(run => Object.keys(run).some(key => !TITLE_RUN_KEYS.has(key)))) return {reject: 'unsupported-text'};
  // Every run drawn in one face and size (a run split over fonts by script, or shrunk unevenly, is not one native run).
  const fragments = fit.richLines.flatMap(line => line.fragments);
  if (fragments.some(fragment => fragment.kind === 'marker' || fragment.baselineShift)) return {reject: 'annotated-text'};
  const sizeOf = fragment => fragment.nominalSize ?? fragment.fontSize;
  const look = fragment => {
    const font = nativeFontOptions(fragment.style);
    return `${font.fontFace}|${font.bold === true}|${font.italic === true}|${sizeOf(fragment)}|${fragment.style.lang ?? ''}|${fragment.style.caps ? 1 : 0}|${fragment.style.letterSpacing ?? 0}`;
  };
  const measured = runs.map((run, index) => fragments.filter(fragment => fragment.runIndex === index));
  if (measured.some((list, index) => !list.length ? runs[index].text.length > 0 : list.some(fragment => look(fragment) !== look(list[0])))) return {reject: 'mixed-fonts'};
  if (runs.some(run => run.fontFamily !== undefined && run.fontFamily !== item.textStyle.fontFamily)) return {reject: 'mixed-fonts'};
  // PowerPoint spaces native lines evenly and puts the first baseline by the largest run, as a measured line drawn at single spacing
  // does. A line whose runs are all smaller than its slot (core's baseline below them) is drawn at its own exact pitch (smallRunSpacing).
  const pitch = fit.richLines[0].height;
  if (fit.richLines.some(line => Math.abs(line.height - pitch) > .01 || Math.abs(line.baseline - line.y - Math.max(...line.fragments.map(sizeOf))) > .01)) return {reject: 'line-pitch'};
  const value = runs.map((run, index) => {
    const {fontFamily, ...rest} = run;
    return measured[index].length ? {...rest, fontSize: sizeOf(measured[index][0]) * .75} : rest;
  });
  return {value, runs: runs.map((run, index) => ({run, text: run.text, fragment: measured[index][0]}))};
}

// RR-105 (opf#1291, PowerPoint 2026-11-12). Core places each measured line by its ink, so the lines of one title can start up to about
// 3 px (at 1280 px wide) apart; PowerPoint aligns the lines of one paragraph by their advance. A title may move a line at most this far
// from its measured place (1 px at 960 px wide), vertically as well.
const TITLE_LINE_TOLERANCE = 4 / 3;
// Where each measured line box anchors its line horizontally (addMeasuredPayloadText, addRichFitLines): the start edge, the center or the
// end edge of the line, by its physical alignment. Undefined for a line without a placement (it sits at the item's box).
// `x` is the anchor of the line's text, whitespace that hangs at its soft wrap included (PowerPoint counts it at a paragraph end), and
// `glyphs` the anchor of its glyphs, where a natively wrapped paragraph (which hangs that whitespace) puts them.
function measuredLineAnchors(item, drops = []) {
  const fit = item.text, rich = fit.richLines, placed = fit.placement?.lines;
  const logical = fit.placement?.alignment ?? item.alignment ?? 'left';
  return (rich ?? fit.lines).map((_, index) => {
    const align = placed?.[index]?.alignment ?? physicalAlignment(logical, fit.directions?.[index]), factor = align === 'right' ? 1 : align === 'center' ? .5 : 0;
    const text = fit.lines?.[index], args = {placed: placed?.[index], line: (rich ?? fit.sourceLines)?.[index], text, box: item.box, factor, directions: fit.directions, index};
    return {align, factor, x: text ? paragraphAnchor({...args, dropHang: drops[index] === true}) : undefined, glyphs: text ? glyphAnchor({...args, direction: fit.directions?.[index]}) : undefined};
  });
}

// RR-105 (opf#1291, PowerPoint 2026-11-12, probe of six faces, two-line titles). At exactly single spacing (spcPct 100%) PowerPoint draws
// a title's first line where the measured line box drew it, bound or free, one paragraph or several; any other spacing (a multiple or
// exact points) drew it up to 4 px (at 960) higher, more on faces whose own line is shorter. So a title is written at single spacing,
// at the first measured line's top. A single-spaced line is a face's line height in sizes: PowerPoint reported 1.2 for every face it was
// measured on (the bound height of one-line titles and the line positions of two-line ones, at 100%). A natively wrapped title gets
// that pitch, so it is written only for those faces and where the difference from core's pitch stays within TITLE_LINE_TOLERANCE on its
// last line; a title of fixed lines sets its pitch itself (space before each later line), taking 1.2 for a face not measured.
// Probe 2 (PowerPoint 2026-11-13, 40.5 pt, two paragraphs at 100%) measured the line from the slide images (cap top of line 2 less cap
// top of line 1: 48 or 49 px at 960 for every Latin face, PowerPoint placing each line on a whole pixel; 1.2 sizes is 48.6 px) and kept
// only the faces PowerPoint drew in their own font (each line's ink width within 2 px of the same text set in the face's file): Raleway
// and Work Sans were drawn about 3 px wider and stay out, as do the East Asian faces (their lines measured 1.18 to 1.28 sizes).
const TITLE_LINE_HEIGHTS = new Map(['Aptos', 'Aptos Display', 'Arial', 'Arial Black', 'Bookman Old Style', 'Calibri', 'Calibri Light', 'Century Schoolbook', 'Consolas',
  'Constantia', 'Courier New', 'Garamond', 'Georgia', 'Grandview', 'Grandview Display', 'Impact', 'Lucida Sans', 'Montserrat', 'Noto Sans', 'Open Sans', 'PT Serif',
  'Poppins', 'Roboto', 'Roboto Mono', 'Rockwell', 'Seaford', 'Seaford Display', 'Segoe UI', 'Segoe UI Light', 'Segoe UI Semilight', 'Skeena', 'Skeena Display',
  'Tahoma', 'Tenorite', 'Tenorite Display', 'Times New Roman', 'Trebuchet MS', 'Verdana'].map(face => [face.toLowerCase(), 1.2]));
const SINGLE_LINE_HEIGHT = 1.2;
// RR-105 (opf#1291 x LH-189, PowerPoint 2026-11-13, probe 3: six faces, a bound two-paragraph title at a 1.0 em pitch). A pitch under
// PowerPoint's single line (LH-189's two-line display titles) is reached by a later paragraph at a line spacing under 100% (paragraph 1
// stays at 100%, which keeps line 1 exactly where a single line draws it). At spcPct = pitch / (1.2 sizes) PowerPoint drew line 2 lower
// than the pitch by a residual per face, the same with exact spacing (variant M) on five of the six faces, so it is an offset, not a
// scale: here in sizes (ink centroid of line 2 against two free boxes one pitch apart, px at 960 over the size in points).
const TITLE_TIGHT_RESIDUALS = new Map([['Impact', .24 / 63.75], ['Bookman Old Style', 1.75 / 56.25], ['Roboto', 1.24 / 48.75], ['Arial Black', .49 / 40.5],
  ['Aptos Display', 1.25 / 48.75], ['Montserrat', 1 / 40]].map(([face, residual]) => [face.toLowerCase(), residual]));
// The worst measured residual: a face not measured takes the uncorrected spacing only on a two-line title where that residual stays
// within 1 px at 960 (TITLE_LINE_TOLERANCE).
const TITLE_TIGHT_WORST_RESIDUAL = Math.max(...TITLE_TIGHT_RESIDUALS.values());
// Text that a measured face draws itself: a title with letters a fallback face draws (Japanese in Aptos Display took 1.204) is not measured.
const MEASURED_LINE_SCRIPTS = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]/u;

/** Whether each line of a natively wrapped title starts where its measured box put it, within TITLE_LINE_TOLERANCE. */
function nativeTitleAnchorsHold(item, wrap) {
  return measuredLineAnchors(item).every(line => line.glyphs === undefined || Math.abs(line.glyphs - (wrap.x + wrap.width * line.factor)) <= TITLE_LINE_TOLERANCE);
}

/** Whether a natively wrapped title at single spacing in `family` keeps its last line within TITLE_LINE_TOLERANCE of the measured one. */
function nativeTitlePitchHolds(item, family, size, pitch) {
  const height = TITLE_LINE_HEIGHTS.get(String(family ?? '').toLowerCase());
  const text = typeof item.value === 'string' ? item.value : (item.value ?? []).map(run => typeof run === 'string' ? run : run?.text ?? '').join('');
  if (!height || [...text].some(char => /\p{L}/u.test(char) && !MEASURED_LINE_SCRIPTS.test(char))) return false;
  return ((item.text.richLines ?? item.text.lines).length - 1) * Math.abs(pitch - height * size) <= TITLE_LINE_TOLERANCE;
}

// RR-88: the wrapped title as one native text box: the whole string, native wrap, no autofit, at the block its measured lines fill
// (top of the first line to the bottom of the last). Tagged as one heading line, so import reads the current words as the title. The
// caller binds it to the Title placeholder.
// RR-105 (opf#1291): a rich title's runs keep the look its measured lines write (tagged with the heading's base look, as those lines
// are); single spacing at the first measured line's top (see TITLE_LINE_HEIGHTS).
function addNativeTitle(slide, item, context, options, deckContext, wrap) {
  const fit = item.text, box = {...item.box, x: wrap.x, width: wrap.width}, lines = fit.placement?.lines;
  const rich = wrap.candidate?.runs, offset = rich ? fit.richLines[0].baseline - fit.richLines[0].y : fit.fontSize;
  const pitch = rich ? fit.richLines[0].height : fit.lineHeight, count = (fit.richLines ?? fit.lines).length;
  const tops = Array.from({length: count}, (_, index) => lines?.[index] ? lines[index].baseline - offset : box.y + index * pitch);
  const bottoms = Array.from({length: count}, (_, index) => lines?.[index] ? lines[index].baseline - offset + lines[index].height : box.y + (index + 1) * pitch);
  const top = tops[0], height = Math.max(...bottoms) - top;
  const objectName = `OPF heading ${item.path} line 0`;
  const color = context.textColor;
  deckContext.headingTags.set(objectName, {v: 1, group: item.path, field: item.field, line: 0, count: 1, boundary: 'end', separator: '', ...(rich ? {base: richBase(fit, item.textStyle, context.colors.text)} : {})});
  deckContext.nativeTitles.add(objectName);
  const style = item.textStyle ?? resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, path: item.path}, options.textMeasurement);
  const align = physicalAlignment(fit.placement?.alignment ?? item.alignment ?? 'left', fit.directions?.[0]);
  const frame = {...textBoxOptions({x: box.x / 96, y: top / 96, w: box.width / 96, h: height / 96}, context, offset * .75), align, objectName, fit: 'none', wrap: true, lineSpacing: undefined, lineSpacingMultiple: 1};
  if (!rich) {
    context.nativeLatinSlots.remember(context.slideIndex,objectName,[{text:bindNoBreak(item.value),source:item.value,style:item.textStyle}],item.path);
    slide.addText(bindNoBreak(item.value), {...frame, ...nativeFontOptions(style), ...eyebrowOptions(style, fit.fontSize), color: pptxColor(color)});
    return;
  }
  // Each run as its measured line writes it (addRichFitLines): its fragment's face, size, color, decoration, link and language.
  const runs = [], fragments = [];
  for (const [index, {run, text, fragment}] of rich.entries()) {
    if (!text) continue;
    const size = (fragment.nominalSize ?? fragment.fontSize), runColor = exportTextColor(run.color, context, context.colors.text);
    const written = linkColor(run, nativeColor(run.color, runColor, context, color), context);
    runs.push({text: bindNoBreak(text), options: {...nativeFontOptions(fragment.style), ...eyebrowOptions(fragment.style, size), fontSize: size * .75, color: written,
      underline: run.underline ? {style: 'sng', color: written} : undefined, strike: run.strikethrough ? 'sngStrike' : undefined,
      hyperlink: exportHyperlink(run.link, context), ...langOptions(context, fragment.style.lang)}});
    fragments.push({text: bindNoBreak(text), source: text, start: 0, end: text.length, sourceRun: index, style: fragment.style});
  }
  context.nativeLatinSlots.remember(context.slideIndex, objectName, fragments, item.path);
  slide.addText(runs, frame);
}

// RR-105 (opf#1291): the fixed-break title tier. Core's lines in one box at the title's frame, one paragraph per line at single spacing
// (PowerPoint's probe variant that drew both lines where the measured boxes did): the first at the first measured line's top, each later
// one with the space before it that makes up core's pitch, and each with the margins that start it where core placed it. Tagged
// `lineBreaks: "paragraphs"` with the paragraphs an authored hard break starts (`hard`), so import reads the other paragraph breaks as
// soft wraps. `{reject: reason}` when the box cannot draw the lines where their boxes are: lines in more than one direction or alignment,
// right-to-left lines placed apart, tabs, citation markers, or a rich first line drawn at its own exact pitch.
function fixedTitlePlan(item, family) {
  const fit = item.text, rich = fit.richLines, count = (rich ?? fit.lines).length;
  const whole = typeof item.value === 'string' ? item.value : Array.isArray(item.value) ? item.value.map(run => typeof run === 'string' ? run : run?.text ?? '').join('') : undefined;
  if (whole === undefined || item.runs) return {reject: 'unsupported-text'};
  const directions = new Set(fit.directions ?? []);
  if (directions.size > 1) return {reject: 'mixed-direction'};
  if (rich?.some(line => line.fragments.some(fragment => fragment.kind === 'marker' || fragment.baselineShift))) return {reject: 'annotated-text'};
  if (/\t/.test(whole) || fit.sourceLines?.some(line => line.segments?.some(segment => segment.kind === 'tab'))) return {reject: 'unsupported-text'};
  // Core's lines are slices of the authored text; between two lines a soft wrap adds nothing and a hard break is one "\n".
  const texts = fit.lines ?? [], hard = [];
  let cursor = 0;
  for (let index = 0; index < count; index++) {
    const text = texts[index] ?? '';
    if (!whole.startsWith(text, cursor)) return {reject: 'unsupported-text'};
    cursor += text.length;
    if (index === count - 1) break;
    const newline = /^(?:\r\n|\r|\n)/.exec(whole.slice(cursor));
    if (newline && newline[0] !== '\n') return {reject: 'hard-break'};
    hard.push(!!newline);
    cursor += newline ? 1 : 0;
  }
  if (cursor !== whole.length) return {reject: 'unsupported-text'};
  const placed = fit.placement?.lines, sizeOf = fragment => fragment.nominalSize ?? fragment.fontSize;
  const baseline = index => placed?.[index] ? placed[index].baseline : item.box.y + (rich ? rich[index].baseline : index * fit.lineHeight + fit.fontSize);
  // opf#1493: a left-to-right line that ends in a soft wrap is written without the whitespace that hangs there (droppedHang), so its paragraph
  // is its glyphs; the tag keeps the whitespace (`trailing`), and import joins the paragraphs with it.
  const trailing = texts.map((text, index) => index === count - 1 || hard[index] ? '' : droppedHang(text, {hang: placed?.[index] ? placed[index].hang : (rich ? rich[index] : fit.sourceLines?.[index])?.hang, rtlDeck: !!fit.directions}));
  // One alignment; each line starts where its measured box put it.
  const anchors = measuredLineAnchors(item, trailing.map(Boolean)), align = anchors[0].align, rtl = directions.has('rtl');
  if (anchors.some(line => line.align !== align)) return {reject: 'line-placement'};
  const drawn = anchors.map(line => line.x).filter(value => value !== undefined);
  // A right-to-left title whose paragraphs would need margins (a centered or left-aligned one whose lines hang a space at their wraps: each
  // paragraph is anchored with its space) keeps its measured line boxes: paragraph margins in a right-to-left title are not measured.
  if (rtl && drawn.some(value => Math.abs(value - drawn[0]) > TITLE_LINE_TOLERANCE)) return {reject: 'line-placement'};
  const width = item.box.width, factor = anchors[0].factor;
  // The box's anchor edge: the leftmost start (left), the rightmost end (right), the first line's center (center).
  const edge = !drawn.length ? item.box.x + width * factor : align === 'left' ? Math.min(...drawn) : align === 'right' ? Math.max(...drawn) : drawn[0];
  const marginsOf = x => {
    if (x === undefined || rtl) return {marL: 0, marR: 0};
    const offset = x - edge;
    return align === 'left' ? {marL: offset, marR: 0} : align === 'right' ? {marL: 0, marR: -offset} : {marL: Math.max(0, 2 * offset), marR: Math.max(0, -2 * offset)};
  };
  // Each paragraph's single line is as tall as its largest run or its end-of-paragraph mark (the fit size, as in the measured boxes).
  const lineSize = index => Math.max(fit.fontSize, rich ? Math.max(0, ...rich[index].fragments.map(sizeOf)) : 0);
  const lineTop = rich ? placed?.[0] ? placed[0].y : item.box.y + rich[0].y : baseline(0) - fit.fontSize;
  const largest = rich ? Math.max(0, ...rich[0].fragments.map(sizeOf)) : fit.fontSize;
  if (rich && largest > 0 && (baseline(0) - lineTop) / DIAGRAM_BASELINE_SHARE >= DIAGRAM_MIN_PITCH * largest) return {reject: 'line-pitch'};
  const face = String(family ?? '').toLowerCase(), height = TITLE_LINE_HEIGHTS.get(face) ?? SINGLE_LINE_HEIGHT, residual = TITLE_TIGHT_RESIDUALS.get(face);
  const paragraphs = anchors.map((line, index) => {
    const pitch = index ? baseline(index) - baseline(index - 1) : 0, size = lineSize(index), spaceBefore = index ? pitch - height * size : 0;
    if (spaceBefore >= -.01) return {spaceBefore: Math.max(0, spaceBefore), ...marginsOf(line.x)};
    // A pitch under the single line (LH-189's display pitch): this paragraph's own line spacing under 100% (TITLE_TIGHT_RESIDUALS),
    // corrected by the face's measured residual; a face not measured is uncorrected, accepted below only where that is within 1 px.
    return {spaceBefore: 0, lineSpacing: (pitch - (residual ?? 0) * size) / (height * size), ...marginsOf(line.x)};
  });
  const tight = paragraphs.filter(paragraph => paragraph.lineSpacing !== undefined);
  if (tight.some(paragraph => !(paragraph.lineSpacing > 0 && paragraph.lineSpacing < 1))) return {reject: 'line-pitch'};
  if (tight.length && residual === undefined && (count !== 2 || TITLE_TIGHT_WORST_RESIDUAL * lineSize(1) > TITLE_LINE_TOLERANCE)) return {reject: 'line-pitch'};
  const x = edge - width * factor;
  // The box holds its lines: the first paragraph's single line, then each later one a pitch below it (its space before plus its line).
  // FR-19: before, it added the first line's ascent once more, so a 96 pt two-line cover title ran past the slide's bottom edge.
  return {x, top: lineTop, width, height: baseline(count - 1) - baseline(0) + height * lineSize(0), size: fit.fontSize, paragraphs, align, hard, rtl, whole, trailing};
}

function addFixedTitle(slide, item, context, options, deckContext, plan) {
  const fit = item.text, rich = fit.richLines, objectName = `OPF heading ${item.path} line 0`, color = context.textColor;
  const style = item.textStyle ?? resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 400, path: item.path}, options.textMeasurement);
  const plainLook = {...nativeFontOptions(style), ...eyebrowOptions(style, fit.fontSize), ...langOptions(context, undefined), color: pptxColor(color)};
  const runs = [], fragments = [];
  let start = 0;
  for (const [index, line] of (rich ?? fit.lines).entries()) {
    let lineRuns;
    const dropped = plan.trailing[index] ?? '';
    if (rich) {
      lineRuns = richFitLineRuns(line, context, color);
      if (dropped) lineRuns = withoutTrailingCharacters(lineRuns, dropped);
      fragments.push(...withoutTrailingCharacters(line.fragments.map(fragment => ({text: fragment.text, source: fragment.run.text, start: fragment.start, end: fragment.end, style: fragment.style, sourceRun: fragment.runIndex, marker: false})), dropped)
        .map(fragment => ({...fragment, end: fragment.start + fragment.text.length})));
    } else {
      const written = dropped ? line.slice(0, -dropped.length) : line;
      lineRuns = written ? [{text: written, options: {...plainLook}}] : [];
      fragments.push({text: written, source: plan.whole, start, end: start + written.length, style});
      start += line.length + (plan.hard[index] ? 1 : 0);
    }
    if (!lineRuns.length) lineRuns = [{text: '', options: {...plainLook, fontSize: fit.fontSize * .75}}];
    if (plan.rtl) for (const run of lineRuns) run.options = {...run.options, rtlMode: true};
    // One paragraph per line, its space before (in points) making up core's pitch.
    const spaceBefore = Math.round(plan.paragraphs[index].spaceBefore * .75 * 100) / 100;
    if (spaceBefore > 0) lineRuns[0].options = {...lineRuns[0].options, paraSpaceBefore: spaceBefore};
    // A pitch under the single line: this paragraph's own line spacing under 100% (fixedTitlePlan); the first stays at 100%.
    if (plan.paragraphs[index].lineSpacing !== undefined) lineRuns[0].options = {...lineRuns[0].options, lineSpacingMultiple: plan.paragraphs[index].lineSpacing};
    if (index < plan.paragraphs.length - 1) lineRuns[lineRuns.length - 1].options = {...lineRuns[lineRuns.length - 1].options, breakLine: true};
    runs.push(...lineRuns);
  }
  const hard = plan.hard.flatMap((value, index) => value ? [index + 1] : []);
  deckContext.headingTags.set(objectName, {v: 1, group: item.path, field: item.field, line: 0, count: 1, boundary: 'end', separator: '', lineBreaks: 'paragraphs', lines: plan.paragraphs.length, hard,
    ...(plan.trailing.some(Boolean) ? {trailing: plan.trailing} : {}),
    ...(rich ? {base: richBase(fit, item.textStyle, context.colors.text)} : {})});
  deckContext.nativeTitles.add(objectName);
  context.nativeLatinSlots.remember(context.slideIndex, objectName, fragments, item.path);
  if (plan.paragraphs.some(paragraph => Math.abs(paragraph.marL) > .01 || Math.abs(paragraph.marR) > .01)) deckContext.titleMargins.set(objectName, plan.paragraphs);
  // The runs carry the look; the frame names none, so no frame default (a bold title) overrides a run's own.
  slide.addText(runs, {...textBoxOptions({x: plan.x / 96, y: plan.top / 96, w: plan.width / 96, h: plan.height / 96}, context, plan.size * .75),
    align: plan.align, objectName, fit: 'none', wrap: false, lineSpacing: undefined, lineSpacingMultiple: 1});
}

function addMeasuredPayloadText(slide, text, box, context, options, config) {
  assertXmlText(text, config.path);
  const scale = Math.min(context.dimensions.widthInches, context.dimensions.heightInches) * 96 / 720;
  const style = config.textStyle ?? resolveTextStyle({fontFamily: config.fontFamily ?? context.fonts.body, fontWeight: config.fontWeight ?? 400, path: config.path}, options.textMeasurement);
  const fit = config.fit ?? fitText(String(text ?? ''), box, config.fontSize * scale, minFontPx(context.composition) * scale, textWidthMeasurer(style, options.textMeasurement));
  if (fit.overflow && !config.diagnosticsHandled) {
    const diagnostic = {code: 'text-overflow', path: config.path, message: 'Text exceeds its cell at the minimum font size; shorten it, increase its space, or split the slide.'};
    options.onDiagnostic?.(diagnostic);
    if (context.composition?.overflow === 'error') throw new OPFPptxError('layout-overflow', diagnostic.message, {path: config.path, diagnostics: [diagnostic]});
  }
  // Generated socials carry one link per explicit source line; wrapped lines share it.
  let sourceLineIndex = 0, latinSourceOffset = 0;
  for (const [index, line] of fit.lines.entries()) {
    const link = config.links?.[sourceLineIndex];
    if (fit.sourceLines?.[index]?.boundary === 'hard') sourceLineIndex += 1;
    if (!line&&!config.heading&&!config.sourceText&&!config.timeline&&!config.quote&&!config.keepEmpty) continue;
    // Logical alignment (RR-05): a right-to-left line starts at the right edge; furniture and metrics pass physical alignments and report no line directions.
    const placed=fit.placement?.lines[index],alignment=placed?.alignment??physicalAlignment(fit.alignments?.[index]??fit.placement?.alignment??config.align??context.contentAlignment??'left',fit.directions?.[index]),factor=alignment==='right'?1:alignment==='center'?.5:0;
    const sourceLine=fit.sourceLines?.[index],boundary=sourceLine?{boundary:sourceLine.boundary,separator:String(text).slice(sourceLine.end,sourceLine.nextStart)}:{};
    const rtlDeck=!!fit.directions||context.direction==='rtl';
    const headingLine=(config.headingLines?.offset??0)+index,headingJoin=config.headingLines?.join&&index===fit.lines.length-1,headingBoundary=headingJoin?config.headingLines.join:boundary;
    // opf#1493: a left-to-right line of a text block or a heading is written without the whitespace that hangs at its soft wrap (droppedHang);
    // its tag keeps the whitespace as the soft boundary's separator, so import joins the lines as they were authored.
    const dropped=(config.heading||config.sourceText)&&!headingJoin&&!link?.href&&!config.hyperlink&&sourceLine?.boundary==='soft'?droppedHang(line,{hang:placed?placed.hang:sourceLine.hang,rtlDeck:rtlDeck}):'',written=dropped?line.slice(0,-dropped.length):line;
    const droppedBoundary=value=>dropped?{...value,separator:dropped+(value.separator??'')}:value;
    const objectName=config.heading?`OPF heading ${config.path} line ${headingLine}`:config.timeline?`OPF timeline ${config.timeline.group} part ${config.timeline.part} line ${index}`:config.quote?`OPF quote ${config.quote.group} part ${config.quote.part} line ${index}`:config.sourceText?`OPF text ${config.path} line ${index}`:config.objectName?`${config.objectName} line ${index}`:undefined;
    if(config.timeline)context.revealParts?.set(objectName,{path:config.timeline.event});
    if(config.imageCallout)context.imageCalloutTags.set(objectName,{v:1,...config.imageCallout,role:'text',line:index,count:fit.lines.length,...boundary});
    else if(config.heading)context.headingTags.set(objectName,{v:1,group:config.path,field:config.heading,line:headingLine,count:config.headingLines?.count??fit.lines.length,...droppedBoundary(headingBoundary)});
    else if(config.timeline)context.timelineTags.set(objectName,{v:1,role:'text',group:config.timeline.group,part:config.timeline.part,line:index,count:fit.lines.length,...boundary,...(config.timeline.part===0&&index===0?{anchor:config.timeline.anchor}:{})});
    else if(config.quote)context.quoteTags.set(objectName,{v:1,role:'text',group:config.quote.group,part:config.quote.part,line:index,count:fit.lines.length,...boundary,...(config.quote.part===0&&index===0?{anchor:config.quote.anchor}:{})});
    else if(config.furniture){
      context.furnitureTags.set(objectName,{v:1,role:'text',...config.furniture,line:index,count:fit.lines.length,...boundary});
      if(config.liveFields?.[index]?.length)context.furnitureFields.set(objectName,{text:line,fields:config.liveFields[index]});
    }
    else if(config.media&&context.provenanceMode!==false)context.mediaTags.set(objectName,{v:1,role:'caption',path:config.path,line:index,count:fit.lines.length,boundary:sourceLine?.boundary??'end',...(context.provenanceMode==='full'?{fingerprint:mediaTextFingerprint(line),...boundary}:{})});
    else if(config.sourceText)context.plainTextTags.set(objectName,{v:1,group:config.path,line:index,count:fit.lines.length,...droppedBoundary(boundary)});
    // PowerPoint counts the whitespace at the end of a paragraph in its alignment: a line whose whitespace hangs at a soft wrap is
    // anchored that much past its glyphs (core's placement does it for a placed line, TextLineSource.hang for one it did not place).
    const anchor=paragraphAnchor({placed,line:sourceLine,text:line,box,factor,directions:fit.directions,index,dropHang:dropped!=='',rtlDeck});
    const area=placed?{x:(anchor-box.width*factor)/96,y:(placed.baseline-fit.fontSize)/96,w:box.width/96,h:placed.height/96}:{x:(anchor-box.width*factor)/96,y:(box.y+index*fit.lineHeight)/96,w:box.width/96,h:fit.lineHeight/96};
    // opf#1415: a linked line (a footer social account) is a text box whose whole text is the link, so the link is the shape's click link
    // (a:hlinkClick in its p:cNvPr, linkShapeBlocks): PowerPoint underlines every run that is a link, and the preview draws this line in
    // its muted color without an underline. The run keeps that color and u="none".
    const lineColor = pptxColor(config.color ?? context.textColor);
    const latinStart = sourceLine?.start ?? String(text ?? '').indexOf(line,latinSourceOffset);
    context.nativeLatinSlots.remember(context.slideIndex,objectName,[{text:written,source:String(text ?? ''),start:latinStart,end:latinStart+written.length,style:{...style,...(config.lang?{lang:config.lang}:{})}}],config.path);
    latinSourceOffset = latinStart+line.length;
    if (link?.href && line) context.linkedTextShapes.set(objectName, {link: link.href});
    // A linked caption box (a video placeholder's) links as a whole the same way, blank caption boxes included; its text keeps u="none".
    else if (config.hyperlink?.url) context.linkedTextShapes.set(objectName, {link: config.hyperlink.url});
    slide.addText(link?.href && line ? [{text: line, options: {color: lineColor, underline: {style: 'none'}}}] : written, {
      ...textBoxOptions(area, context, fit.fontSize * .75),
      ...nativeFontOptions(style), ...eyebrowOptions(style, fit.fontSize), ...langOptions(context, config.lang),
      color: lineColor, align: alignment,
      ...(fit.directions?.[index]==='rtl'?{rtlMode:true}:{}),
      underline: config.hyperlink ? {style: 'none'} : undefined,
      tabStops:sourceLine?.segments.filter(segment=>segment.kind==='tab').map(segment=>({position:(segment.x+segment.width)/96,alignment:'l'})),
      objectName,
      fit: 'none', wrap: false, lineSpacingMultiple: 1,
    });
  }
}

// The default footer band core composes for a deck with no footer of its own: where a footer added natively lands.
function defaultFooterParts(composeOptions) {
  try {
    const slide = {design: {footer: {start: {date: '2026-01-01'}, center: {text: 'Footer'}, end: {text: '{{slide.number}}'}}}};
    // Only the zone boxes and line height are used, and they do not depend on text widths: estimated measurement keeps the host's measurer (and its call count) out of this.
    return (composeSlide(slide, {...composeOptions, textMeasurement: undefined}).furniture?.parts ?? []).filter(part => part.kind === 'footer' && part.type === 'text');
  } catch {
    return undefined;
  }
}

// The band core gives a lone text part in a zone (x and width in pixels): where a footer added natively sits.
function zoneBands(composeOptions) {
  let bands;
  return zone => (bands ??= new Map((defaultFooterParts(composeOptions) ?? []).map(part => [part.zone, {x: part.box.x, width: part.box.width}]))).get(zone);
}

// RR-102: where Insert > Header & Footer puts a date, footer text or slide number a slide does not have yet: the slide master's
// placeholders (the layouts inherit them). Each sits where core draws that part if the author added it to the deck's footer (the
// deck's own, else the first slide's): a type the footer already has is composed where it is; a missing one is added to the first
// empty zone in PowerPoint's order for it, else (a date) to the first zone's row that takes it clear of what the slides draw, or
// one gap after the start zone's words, so turning it on never covers a part.
// All three share one baseline (the deck's own date, footer text or number, in that order) and take the slide shapes' box from
// core's line placement; a part in a row is as wide as its words and does not wrap (`noWrap`), and a text in a zone with a picture spans the
// zone (RR-71). Returns {geometry: Map<'dt'|'ftr'|'sldNum', {x, y, cx, cy, algn, noWrap, sz}> in EMU, present: the deck footer's own
// native parts by type}, or undefined when core cannot compose it.
const ADD_ZONES = {dt: ['start', 'center', 'end'], ftr: ['center', 'start', 'end'], sldNum: ['end', 'center', 'start']};
// The widest digits of the year, for the width of a date placed beside other parts.
const SAMPLE_DATE = '2026-12-28';
const EMU_PER_PIXEL = 9525;
const plainObject = value => value && typeof value === 'object' && !Array.isArray(value) ? value : undefined;
// The footer a slide added in PowerPoint would have: the deck's, else the first slide's own.
const deckFooter = presentation => plainObject(presentation?.design?.footer) ?? (Array.isArray(presentation?.slides) ? presentation.slides : []).map(slide => plainObject(slide?.design?.footer)).find(Boolean) ?? {};
// The date pattern of the deck footer's date (the default when it has none or a literal one).
const deckDateFormat = footer => Object.values(footer).map(plainObject).find(zone => zone && zoneDateParts(zone.date).flag !== undefined && zoneDateParts(zone.date).format !== undefined)?.date.format ?? DEFAULT_DATE_FORMAT;
function masterFooterGeometry(composeOptions, {staticNumbers, dateFormat}) {
  const presentation = composeOptions?.presentation;
  if (!presentation) return undefined;
  const base = deckFooter(presentation);
  const footer = Object.fromEntries(['start', 'center', 'end'].filter(zone => plainObject(base[zone])).map(zone => [zone, {...base[zone]}]));
  const filled = item => item !== undefined && (item.image !== undefined || (typeof item.text === 'string' ? item.text.trim() !== '' : item.text !== undefined) || item.socials === true || zoneDateParts(item.date).flag !== undefined);
  // Text widths matter only beside other parts: a deck without a footer (every part alone in its zone) keeps the host's measurer,
  // and its call count, out of this.
  const measurement = Object.keys(footer).length ? composeOptions.textMeasurement : undefined;
  const compose = value => (composeSlide({design: {footer: value}}, {...composeOptions, textMeasurement: measurement}).furniture?.parts ?? []).filter(part => part.kind === 'footer');
  const typed = parts => new Map([...nativeFurnitureParts({parts}, {staticNumbers})].map(([index, ph]) => [ph, parts[index]]));
  try {
    // The deck footer as drawn (a type it has sits there), then with the missing types added (where they would go).
    const drawnParts = compose(footer), present = typed(drawnParts);
    // What a part covers across the slide: its first line's ink (else its words), a picture its box.
    const span = part => {
      if (part.type === 'image') return [part.box.x, part.box.x + part.box.width];
      const placed = part.fit.placement?.lines?.[0];
      if (placed?.outline) return [placed.outline.x, placed.outline.x + placed.outline.width];
      if (placed) return [placed.x, placed.x + placed.width];
      const width = part.fit.sourceLines?.[0]?.width ?? part.box.width, factor = part.alignment === 'right' ? 1 : part.alignment === 'center' ? .5 : 0;
      const x = part.box.x + (part.box.width - width) * factor;
      return [x, x + width];
    };
    const clear = ([start, end]) => drawnParts.every(other => { const [left, right] = span(other); return end <= left || start >= right; });
    const dateFields = zone => ({...footer[zone], date: {value: SAMPLE_DATE, format: dateFormat}});
    const datePart = parts => parts.find(part => part.type === 'text' && part.field === 'date');
    let dateAt;
    for (const ph of ['dt', 'ftr', 'sldNum']) {
      if (present.has(ph)) continue;
      let zone = ADD_ZONES[ph].find(candidate => !filled(footer[candidate]));
      if (!zone && ph === 'dt') {
        // Every zone holds a part: the first zone whose row takes the date without it touching what the slides draw. In a narrow
        // zone (a 4:3 deck) the row would wrap the text beside it instead: the date then follows the start zone's words, one gap
        // after their ink, where nothing is drawn.
        const zones = ADD_ZONES.dt.filter(candidate => footer[candidate]?.date === undefined);
        // A date that would wrap beside the words is still the date part (one line once it has the room after them).
        const trials = zones.map(candidate => ({zone: candidate, part: datePart(compose({...footer, [candidate]: dateFields(candidate)}))}));
        const fits = trials.find(trial => trial.part && trial.part.fit.lines.length === 1 && clear(span(trial.part)));
        zone = fits?.zone ?? zones[0];
        const first = trials[0]?.part;
        if (!fits && first) {
          const start = drawnParts.filter(part => part.zone === first.zone && part.type === 'text');
          const width = span(first)[1] - span(first)[0], gap = 12 * Math.min(composeOptions.width ?? 1280, composeOptions.height ?? 720) / 720;
          const x = first.alignment === 'right' ? Math.min(...start.map(part => span(part)[0])) - gap - width : Math.max(...start.map(part => span(part)[1])) + gap;
          if (start.length && clear([x, x + width])) dateAt = {x: x - (span(first)[0] - first.box.x), width: first.box.width, algn: first.alignment === 'right' ? 'r' : 'l'};
        }
      } else if (!zone) zone = ADD_ZONES[ph].find(candidate => footer[candidate]?.text === undefined);
      if (!zone) continue;
      footer[zone] = ph === 'dt' ? dateFields(zone) : {...footer[zone], text: ph === 'ftr' ? 'Footer' : '{{slide.number}}'};
    }
    const addedParts = compose(footer), added = typed(addedParts);
    // The box the slide's shape for the part's first line has (addMeasuredPayloadText): core's placed line when outlines are measured.
    const area = part => {
      const placed = part.fit.placement?.lines?.[0];
      if (!placed) return {x: part.box.x, y: part.box.y, width: part.box.width, height: part.fit.lineHeight};
      const alignment = placed.alignment ?? part.fit.placement.alignment, factor = alignment === 'right' ? 1 : alignment === 'center' ? .5 : 0;
      return {x: placed.x + placed.width * factor - part.box.width * factor, y: placed.baseline - part.fit.fontSize, width: part.box.width, height: placed.height};
    };
    // One baseline: the deck's own date, footer text or number, in that order (a date added beside the footer text then lines up
    // with it), else the first added one.
    const reference = ['dt', 'ftr', 'sldNum'].map(ph => present.get(ph)).find(Boolean) ?? ['dt', 'ftr', 'sldNum'].map(ph => added.get(ph)).find(Boolean);
    const line = reference && area(reference);
    const geometry = new Map();
    for (const ph of ['dt', 'ftr', 'sldNum']) {
      const own = present.has(ph), part = own ? present.get(ph) : added.get(ph) ?? (ph === 'dt' && dateAt ? datePart(addedParts) : undefined);
      if (!part) continue;
      const parts = own ? drawnParts : addedParts, row = parts.filter(other => other.zone === part.zone);
      let box = area(part), noWrap = row.length > 1;
      if (noWrap && ph !== 'dt' && row.some(other => other.type === 'image')) {
        // RR-71: beside a logo the footer text is as wide as its words on the slide; the master placeholder spans the zone.
        const alone = compose({...footer, [part.zone]: {text: part.text}}).find(other => other.zone === part.zone && other.type === 'text');
        if (alone) { box = {...box, x: area(alone).x, width: area(alone).width}; noWrap = false; }
      }
      if (ph === 'dt' && !own && dateAt) { box = {...box, x: dateAt.x, width: dateAt.width}; noWrap = true; }
      geometry.set(ph, {x: Math.round(box.x * EMU_PER_PIXEL), y: Math.round((line ?? box).y * EMU_PER_PIXEL), cx: Math.round(box.width * EMU_PER_PIXEL), cy: Math.round((line ?? box).height * EMU_PER_PIXEL),
        algn: ph === 'dt' && !own && dateAt ? dateAt.algn : {left: 'l', center: 'ctr', right: 'r'}[part.alignment] ?? 'l', noWrap, sz: Math.round(part.fit.fontSize * 75)});
    }
    return {geometry, present};
  } catch {
    return undefined;
  }
}

// The slide and deck as given to toPptx (variables not yet resolved), for the furniture manifest's authored header and footer text.
const authoredFurniture =(context, slideIndex) => ({presentation: context.authored, slide: context.authored?.slides?.[slideIndex]});

async function addFurniture(slide,presentation,source,layout,context,options,slideIndex) {
  // RR-72: every slide is listed, a slide without furniture too (it may need a layout that hides the master's).
  const drawn = [];
  context.furnitureParts[slideIndex] = {path: `ppt/slides/slide${slideIndex + 1}.xml`, parts: drawn};
  if(!layout){
    const coreOptions = context.core.options;
    const visible = ['header', 'footer'].some(kind => {
      const {value} = resolveFurnitureContent(source.design?.[kind], coreOptions.layout?.design?.[kind], presentation.design?.[kind], coreOptions.themeDesign?.[kind]);
      return value && value !== 'none';
    });
    if (visible) throw new OPFPptxError('missing-furniture-layout','Header/footer export requires coordinated core furniture geometry.',{path:`slides.${slideIndex}.design`});
    const manifest = furnitureManifest(presentation, source, {parts: []}, slideIndex, undefined, undefined, authoredFurniture(context, slideIndex));
    if (manifest) context.furnitureManifests.set(`ppt/slides/slide${slideIndex + 1}.xml`, manifest);
    return;
  }
  const staticDates = new Map();
  // RR-11: the first footer text, date and slide number that fit one line are native placeholders (src/native-furniture.js).
  const natives = nativeFurnitureParts(layout, {staticNumbers: context.staticSlideNumbers});
  for(const [index,part]of layout.parts.entries()){
    const entry = {index, kind: part.kind, zone: part.zone, field: part.field, type: part.type, path: part.path, native: natives.has(index), names: []};
    drawn.push(entry);
    if(part.type==='image'){
      const region={x:part.box.x/96,y:part.box.y/96,w:part.box.width/96,h:part.box.height/96};
      // A logo reference draws the organization's asset: a source that cannot be drawn is reported where the asset is written.
      // RR-105 (#1290): a logo drawn from an organization, with no asset alt, is described by the organization's name.
      const logoPath = part.reference!==undefined?part.sourcePath:undefined, logoText = logoPath && assetAlt(part.image, presentation) === undefined ? logoAlt(organizationNameAt(presentation, logoPath)) : undefined;
      const objectName = await addImagePayload(slide,presentation,part.image,region,part.reference!==undefined?part.sourcePath:part.path,context,options,{group:false,alt:logoText});
      if (objectName) {
        entry.names.push(objectName);
        context.furnitureTags.set(objectName, {v:1, role:'image', group:String(slideIndex), part:index});
        // RR-71: a part drawn from a logo reference (var:organization.logo.icon) records its picture, so import can tell it is unchanged.
        if (part.reference !== undefined) context.furnitureImages.set(`ppt/slides/slide${slideIndex + 1}.xml|${part.kind}.${part.zone}`, objectName);
      }
    }else{
      if(!part.fit?.sourceLines)throw new OPFPptxError('missing-furniture-layout','Repeated text requires accepted source lines from core.',{path:part.path});
      // Slide numbers ({{slide.number}}) and current dates become native PowerPoint fields; {{deck.slideCount}},
      // {{slide.section}} and fixed dates stay fixed text. A current date whose pattern no PowerPoint
      // date field shows, in the deck's language or en-US, is written as its laid-out text.
      const fields=[];
      for(const field of furniturePartFields(part)){
        // RR-91: with slideNumberFields 'static' a number with words around it is fixed text; Keynote drops the words next to a live number.
        if(field.type==='slideNumber'&&context.staticSlideNumbers&&!isBareSlideNumber(part))continue;
        // FR-10: PowerPoint formats a date field by the language of its run, which is the slide's (its declared language, else the deck's), so
        // the field is looked up in that language: a deck footer drawn on a French slide in a German deck is a French field or fixed text.
        const fieldLang=context.scriptFonts?.slides?.[slideIndex]?.lang??context.deckLang;
        const nativeType=nativeFieldType(field,fieldLang);
        // RR-102: a date field whose words are English (United States), not the slide's language, says so in its own `lang`.
        const date=field.type==='date'?nativeDateField(field.format??DEFAULT_DATE_FORMAT,fieldLang):undefined;
        if(nativeType)fields.push({...field,nativeType,...(date&&date.lang!==fieldLang?{lang:date.lang}:{})});
        else options.onDiagnostic?.({code:'furniture-date-fixed',path:part.path,message:`The date format '${field.format}' is not a PowerPoint date field format in ${fieldLang==='en-US'?'en-US':`${fieldLang} or en-US`}; the current date is exported as fixed text that PowerPoint will not update.`});
      }
      const liveFields=fields.length?lineFields(part.text,fields,part.fit.sourceLines,part.fit.lines):undefined;
      for(const field of fields.filter(field => !lineFields(part.text,[field],part.fit.sourceLines,part.fit.lines).some(line => line.length))) {
        options.onDiagnostic?.({code:'furniture-field-fixed',path:part.path,message:`The ${field.type} field range ${field.start}..${field.end} does not fit one accepted text line. It is exported as static text that PowerPoint will not update; native compatibility remains a separate gate.`});
        if(context.provenanceMode === 'full') {
          const marker = staticDateFallback(part,field);
          if(marker) staticDates.set(index,marker);
        }
      }
      addMeasuredPayloadText(slide,part.text,part.box,context,options,{path:part.path,fit:part.fit,textStyle:part.style,align:part.alignment,diagnosticsHandled:true,color:furnitureColor(part,context),keepEmpty:true,objectName:`OPF furniture ${slideIndex} part ${index}`,furniture:{group:String(slideIndex),part:index},liveFields,links:part.links});
      entry.names.push(...part.fit.lines.map((line, number) => `OPF furniture ${slideIndex} part ${index} line ${number}`));
      if(natives.has(index)){
        const name=`OPF furniture ${slideIndex} part ${index} line 0`;
        context.nativeFurniture.set(name,natives.get(index));
        // RR-102: the first slide part of each type, which the notes pages repeat.
        if(!context.nativeParts.has(natives.get(index)))context.nativeParts.set(natives.get(index),part);
        // RR-71: a part in a row with other parts is as wide as its text; the master's placeholder spans the zone.
        const band=context.zoneBand?.(part.zone);
        if(band&&part.box.width<band.width-.5)context.nativeFurnitureBands.set(name,band);
      }
    }
  }
  const manifest = furnitureManifest(presentation, source, layout, slideIndex, staticDates, natives, authoredFurniture(context, slideIndex));
  if (manifest) context.furnitureManifests.set(`ppt/slides/slide${slideIndex + 1}.xml`, manifest);
}

const bulletImageName = () => 'OPF bullet image';

function addCodePayload(slide, value, layout, region, context, path, options) {
  if (!layout) throw new OPFPptxError('missing-code-layout', 'Code export requires a coordinated core build with shared code geometry.', {path});
  for (const part of layout.parts) {
    // XML 1.0 Char excludes controls and unpaired UTF-16 surrogates. The u flag
    // keeps valid supplementary characters (surrogate pairs) accepted.
    const invalid = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u.exec(part.text);
    if (invalid) throw new OPFPptxError('invalid-code-text', `Code text contains U+${invalid[0].codePointAt(0).toString(16).toUpperCase().padStart(4,'0')} at UTF-16 offset ${invalid.index}, which XML cannot represent; edit that character before exporting.`, {path:part.path});
  }
  const group = String(context.codeTags.size + 1), panelName = `OPF code ${group} panel`;
  for (const part of layout.parts) if (!part.fit) throw new OPFPptxError('layout-overflow', 'Code content has no usable internal space; increase its cell size before exporting.', {path:part.path,diagnostics:layout.diagnostics});
  // FA-13: code.highlight is one native rectangle per run of marked lines, between the panel and the line text boxes; marked
  // lines keep the syntax colors, the others are dimmed, from the same core helpers the preview calls.
  const highlight = codeHighlight(value, layout, context);
  context.codeTags.set(panelName,codeManifest(value,layout,group,highlight?.bands.length));
  const syntax = codeSyntax(value, layout, context, path, options);
  const palette = codePalette(context);
  // A token color belongs to its kind of token on the dark panel, not to the accent whose hue it may share.
  for (const color of Object.values(palette)) if (typeof color === 'string') context.slideSchemeColors[Number(/^slides\.(\d+)/.exec(path)?.[1])]?.fixed.add(normalizeHex(color));
  slide.addShape('rect', {...region, fill: {color: codePanelColor(context).slice(1)}, line: {color: context.roles.neutrals?.codePanel ? context.colors.border : '334155', width: .75}, objectName:panelName});
  if (highlight) {
    const bodyPart = layout.parts.find(part => part.role === 'body');
    highlight.bands.forEach((band, bandIndex) => {
      const lineHeight = bodyPart.fit.lineHeight;
      const bandName = `OPF code ${group} highlight ${bandIndex + 1}`;
      context.codeTags.set(bandName, {v:1, group, role:'highlight', index:bandIndex});
      slide.addShape('rect', {x: region.x + .01, y: (bodyPart.box.y + band.first * lineHeight) / 96, w: region.w - .02, h: (band.last - band.first + 1) * lineHeight / 96,
        fill: {color: highlight.colors.band.slice(1)}, line: {type: 'none'}, objectName: bandName});
    });
  }
  for (const [partIndex,part] of layout.parts.entries()) {
    if (!part.fit) throw new OPFPptxError('layout-overflow', 'Code content has no usable internal space; increase its cell size before exporting.', {path:part.path,diagnostics:layout.diagnostics});
    for (const [index,line] of part.fit.sourceLines.entries()) {
      const tabStops=line.segments.filter(segment=>segment.kind==='tab').map(segment=>({position:(segment.x+segment.width)/96,alignment:'l'}));
      const objectName = `OPF code ${group} ${part.role} line ${index+1}`;
      context.codeTags.set(objectName,{v:1,group,role:'line',part:partIndex,line:index});
      // RR-07: the same token ranges and palette the preview paints; the text of the runs is the line text, unchanged.
      const runs = syntax && part.role==='body' ? codeLineRuns(syntax.tokens,line.start,line.end,part.text) : undefined;
      const lineColors = highlight && part.role==='body' ? (highlight.marked.has(highlight.numbers[index]) ? highlight.colors.lit : highlight.colors.dim) : undefined;
      const lineText = part.text.slice(line.start,line.end);
      const lineOptions = {
        ...textBoxOptions({x:part.box.x/96,y:(part.box.y+index*part.fit.lineHeight)/96,w:part.box.width/96,h:part.fit.lineHeight/96},context,part.fit.fontSize*.75),
        ...nativeFontOptions(part.style),
        color:part.role==='body'?(lineColors?.plain.slice(1)??palette.plain.slice(1)):palette.keyword.slice(1),align:'left',fit:'none',wrap:false,lineSpacingMultiple:1,
        tabStops:tabStops.length?tabStops:undefined,objectName,
      };
      // A run's own options replace the line's, so every run repeats the font, size, alignment and tab stops and differs only in color.
      slide.addText(runs?.some(run=>run.kind) ? runs.map(run=>({text:part.text.slice(run.start,run.end),options:{...lineOptions,color:(lineColors??syntax.palette)[run.kind??'plain'].slice(1)}})) : lineText,lineOptions);
    }
  }
}

// FA-13: the marked lines of code.highlight, their bands (runs of displayed lines) and the lit/dimmed colors, from core (the preview
// calls the same functions); undefined when the code marks no line.
function codeHighlight(value, layout, context) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.highlight?.lines)) return undefined;
  const body = layout.parts.find(part => part.role === 'body');
  if (!body?.fit) return undefined;
  const lines = codeHighlightLines(value.highlight.lines, body.text).lines;
  if (!lines.length) return undefined;
  return {marked: new Set(lines), numbers: codeLineNumbers(body.fit.sourceLines), bands: codeHighlightBands(body.fit.sourceLines, lines), colors: codeHighlightColors(context.colorScheme, codePalette(context), codePanelColor(context))};
}

// Token ranges and palette for the code body, from core (the preview calls the same functions); undefined for plain code.
function codeSyntax(value, layout, context, path, options) {
  const body = layout.parts.find(part => part.role === 'body');
  const language = typeof value?.language === 'string' ? value.language : layout.parts.find(part => part.role === 'language')?.text;
  if (!body || !language) return undefined;
  const tokens = tokenizeCode(body.text, language);
  return tokens.length ? {tokens, palette: codePalette(context)} : undefined;
}

// RR-96: the code panel, plain text, comment and syntax colors are the slide's own roles through its variant (core codeSyntaxPaletteForRoles, the
// panel `roles.neutrals.codePanel`), written as scheme colors in the finished slide; an older core keeps the fixed palette.
function codePalette(context) {
  return context.roles.neutrals?.codePanel ? codeSyntaxPaletteForRoles(context.roles) : codeSyntaxPaletteForScheme(context.colorScheme);
}
function codePanelColor(context) {
  return context.roles.neutrals?.codePanel?.hex ?? '#111827';
}

function addMetricPayload(slide,value,layout,context,path,options,presentation) {
  if (!layout) throw new OPFPptxError('missing-metric-layout','Metric export requires coordinated core metric geometry.',{path});
  // FR-06: the 0.37 part of a computed or formatted metric is stored only with full provenance (the datasets it links to are stored then too).
  const record=context.metricRecord,link=record&&context.provenanceMode==='full'?record:undefined;
  if (record&&!link) options.onDiagnostic?.({code:'metric-link-omitted',path,message:"The metric's data link, format and direction are not stored in the PPTX because provenance is not full; reimport has the numbers as drawn."});
  const group=String(context.metricTags.size+1);
  // FR-07, part 3: a gauge's native parts (core metricGaugeDrawing), drawn under the text; the manifest records their evidence.
  const backdropHex=context.cardFill??`#${normalizeHex(context.colors.background)}`;
  // OPF 0.40: the metric's own color, for the value and the filled part of its gauge.
  const own=value?.color,ownHex=own===undefined?undefined:`#${normalizeHex(exportTextColor(own,context,normalizeHex(context.colors.accent),normalizeHex(backdropHex)))}`;
  const gauge=layout.gauge?addMetricGauge(slide,layout.gauge,group,context,backdropHex,ownHex):undefined;
  const manifest=metricManifest(value,layout,group,link,gauge?.evidence);
  // RR-07, LH-53: a trend adds one native arrow shape where core placed it (before the delta; the trend word is not drawn) and colors
  // the delta text. LH-54: a metric in a card is colored against the card fill (context.cardFill), as the preview does.
  const backdrop=context.cardFill??`#${normalizeHex(context.colors.background)}`;
  // LH-137: a delta pill (layout.deltaPill), a native rounded rectangle in core metricPillFill under the delta and its arrow, which are
  // colored against it; tagged into the metric's group as decoration (role 'pill'), as the preview draws it.
  const pillFill=layout.deltaPill?metricPillFill(backdrop,`#${normalizeHex(context.colors.text)}`):undefined;
  if (layout.deltaPill) {
    const pill=layout.deltaPill.box,objectName=`OPF metric ${group} pill`;
    slide.addShape('roundRect',{objectName,x:pill.x/96,y:pill.y/96,w:pill.width/96,h:pill.height/96,rectRadius:layout.deltaPill.radius/96,fill:{color:normalizeHex(pillFill)},line:{type:'none'}});
  }
  // The sentiment draws in the scheme's positive, negative or neutral where the scheme sets it (core metricSentimentColors), else in the engine's color, as the preview does.
  const ownSentiment=metricSentimentColors(context.colorScheme??{},name=>resolveColorRefValue(name,colorContext(context)));
  const neutral=ownSentiment.neutral??context.roles.neutrals?.trendNeutral?.hex;
  const trendMark=metricTrendMark(layout,{background:pillFill??backdrop,...ownSentiment,...(neutral ? {neutral} : {})});
  // The value is written in the slide's text color, so it reads on every background style of PowerPoint; an accent stays the same on all four. OPF 0.40: its own
  // `color` replaces it, also for a unit on its line (LH-53).
  const valueColor=ownHex!==undefined?nativeColor(own,ownHex,context):context.textColor;
  // LH-135: a label drawn as the metric's eyebrow is written in the eyebrow's color (eyebrowColor), capitals and letterSpacing as the tag's.
  const partColor=part=>trendMark&&(part.role==='trend'||part.role==='delta')?trendMark.color.slice(1):part.role==='value'||part.role==='unit'&&layout.arrangement==='inline-unit'?valueColor:layout.eyebrow&&part.role==='label'?pptxColor(eyebrowColor(context)):context.textColor;
  for (const [partIndex,part] of layout.parts.entries()) {
    const invalid=/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u.exec(part.text);
    if (invalid) throw new OPFPptxError('invalid-metric-text',`Metric text contains U+${invalid[0].codePointAt(0).toString(16).toUpperCase().padStart(4,'0')} at UTF-16 offset ${invalid.index}, which XML cannot represent; edit that character before exporting.`,{path:part.path});
    if (!part.visible) continue;
    if (!part.fit||part.linePositions?.length!==part.fit.sourceLines.length) throw new OPFPptxError('layout-overflow','Metric content has no accepted internal line positions; increase its cell size or coordinate package versions.',{path:part.path,diagnostics:layout.diagnostics});
    // A label or description of runs is exported line by line like a quote's runs, each line tagged into the metric's group.
    if (part.runs) {
      const color=partColor(part),base=richBase(part.fit,part.style,layout.eyebrow&&part.role==='label'?eyebrowHex(context):context.colors.text);
      addRichFitLines(slide,part.fit,part.box,context,{value:part.text,path:part.path,alignment:layout.alignment,fallback:color,objectName:line=>`OPF metric ${group} ${part.role} line ${line+1}`,
        tag:(name,line)=>context.metricTags.set(name,{v:1,group,role:'line',part:partIndex,line,...(line===0?{base}:{})})});
      continue;
    }
    for (const [index,line] of part.fit.sourceLines.entries()) {
      const origin=part.linePositions[index],objectName=`OPF metric ${group} ${part.role} line ${index+1}`;
      context.metricTags.set(objectName,partIndex===0&&index===0?manifest:{v:1,group,role:'line',part:partIndex,line:index});
      const tabStops=line.segments.filter(segment=>segment.kind==='tab').map(segment=>({position:(segment.x+segment.width)/96,alignment:'l'}));
      // Anchor the native paragraph to the same accepted left/center/right point.
      // Left-aligning at a measured glyph origin loses the intended edge when the
      // native shaper has a slightly different advance. No re-fitting is needed.
      const factor=layout.alignment==='right'?1:layout.alignment==='center'?.5:0;
      const anchor=origin.x+line.width*factor;
      slide.addText(part.text.slice(line.start,line.end),{
        ...textBoxOptions({x:(anchor-part.box.width*factor)/96,y:(origin.baseline-part.fit.fontSize)/96,w:part.box.width/96,h:part.fit.lineHeight/96},context,part.fit.fontSize*.75),
        ...nativeFontOptions(part.style),...eyebrowOptions(part.style,part.fit.fontSize),
        color:partColor(part),align:layout.alignment,...(part.fit.directions?.[index]==='rtl'?{rtlMode:true}:{}),fit:'none',wrap:false,lineSpacingMultiple:1,
        tabStops:tabStops.length?tabStops:undefined,objectName,
      });
    }
  }
  // LH-137: the pill's tag follows the text's, so the metric's manifest stays its first tag (the pill shape is drawn first, under the text).
  if (layout.deltaPill) context.metricTags.set(`OPF metric ${group} pill`,{v:1,group,role:'pill'});
  if (gauge) for (const [objectName,part] of gauge.parts) context.metricTags.set(objectName,{v:1,group,role:'mark',part});
  if(trendMark) {
    // Green and red mean good and bad: they never follow the scheme, even where they share an accent's hue.
    const slideColors=trendMark.sentiment==='neutral'?undefined:context.slideSchemeColors[Number(/^slides\.(\d+)/.exec(path)?.[1])];
    if(slideColors) {
      const color=trendMark.color.slice(1).toUpperCase(),other=slideColors.styles?.candidates[0].other;
      slideColors.fixed.add(color);
      // On the slide itself the green or red takes the shade of the other side when a background style turns the slide dark or light; on its pill it stays.
      const signal=other&&!layout.deltaPill?followSignal(color,metricTrendMark(layout,{background:`#${other}`,...ownSentiment})?.color,slideColors.styles):undefined;
      if(signal)slideColors.signals.set(color,signal);
    }
    const objectName=`OPF metric ${group} trend mark`;
    context.metricTags.set(objectName,{v:1,group,role:'mark'});
    context.metricDescriptions.set(objectName,trendMark.ariaLabel);
    slide.addShape(trendMark.shape,{objectName,x:trendMark.box.x/96,y:trendMark.box.y/96,w:trendMark.box.width/96,h:trendMark.box.height/96,fill:{color:trendMark.color.slice(1)},line:{transparency:100},altText:trendMark.ariaLabel});
  }
}

// The colors a gauge arc's fill has on its slide and on each background style (Design > Variants > Background Styles): a slide whose style was
// changed in PowerPoint swaps its background and text colors, which edits no arc.
function gaugeFills(fill, theme) {
  const maps = [theme.mapping, ...[['lt1', 'dk1', 'lt2', 'dk2'], ['dk1', 'lt1', 'dk2', 'lt2'], ['dk2', 'lt1', 'dk2', 'lt2'], ['lt2', 'dk1', 'lt2', 'dk2']]
    .map(([bg1, tx1, bg2, tx2]) => ({...theme.mapping, bg1, tx1, bg2, tx2}))];
  return maps.map(mapping => readBackgroundColor(fill, {...theme, mapping})?.hex);
}

// FR-07, part 3: a metric's gauge as native, editable parts: each arc a blockArc preset shape on the arc's square frame with core's three
// adjustments (adj1 and adj2 the start and end angles in 60000ths of a degree, adj3 the thickness in 100000ths of the frame), filled with its
// computed color, the value arc with a light1 outline and the others without one; the target a straight line from the track's inner to its outer edge at the target's angle, in the text
// color; the ends' labels text boxes centered under the track's ends in the secondary text color. Each is named `OPF metric <group> <part>`
// and tagged into the metric's group as generated decoration (role 'mark' with its part name). Returns the tags to set and the evidence the
// manifest records: [part, preset, adj1, adj2, fill] for each arc, and the target's two end points in EMU.
function addMetricGauge(slide,gauge,group,context,backdrop,own) {
  const text=`#${normalizeHex(context.colors.text)}`,resolve=name=>`#${resolveExportColor(name, markColorContext({...context, fallback: context.colors.text})).slice(0,6)}`.toUpperCase();
  const drawing=metricGaugeDrawing(gauge,{surface:backdrop,text,primary:own??`#${normalizeHex(context.colors.accent)}`,muted:`#${normalizeHex(context.colors.mutedText)}`,light:context.colorScheme.light1??ENGINE_DEFAULT_COLOR_SCHEME.light1,resolve});
  const parts=[],arcs=[],angle=degrees=>Math.round((degrees>360?degrees-360:degrees)*60000);
  for (const arc of drawing.arcs) {
    const objectName=`OPF metric ${group} ${arc.part}`,fill=arc.fill.slice(1).toUpperCase();
    // OPF 0.40: a whole ring, a bar's parts and a circle. The evidence of one is its adjustment and its width by its height, in thousandths.
    if (arc.shape) {
      slide.addShape(arc.shape,{objectName,x:arc.frame.x/96,y:arc.frame.y/96,w:arc.frame.width/96,h:arc.frame.height/96,...(arc.shape==='donut'?{adjust:{adj:Math.round(arc.adj*100000)}}:arc.shape==='roundRect'?{rectRadius:arc.adj*Math.min(arc.frame.width,arc.frame.height)/96}:{}),fill:{color:fill},line:{type:'none'}});
      parts.push([objectName,arc.part]);arcs.push([arc.part,arc.shape,arc.adj===undefined?0:Math.round(arc.adj*100000),Math.round(arc.frame.width/arc.frame.height*1000),fill]);
      continue;
    }
    slide.addShape('blockArc',{objectName,x:arc.frame.x/96,y:arc.frame.y/96,w:arc.frame.width/96,h:arc.frame.height/96,angleRange:[arc.adjust.adj1,arc.adjust.adj2],arcThicknessRatio:arc.adjust.adj3*2,fill:{color:fill},line:arc.line?{color:arc.line.color.slice(1),width:arc.line.width*.75}:{type:'none'}});
    parts.push([objectName,arc.part]);arcs.push([arc.part,'blockArc',angle(arc.adjust.adj1),angle(arc.adjust.adj2),fill]);
  }
  let target;
  if (drawing.target) {
    const t=drawing.target,objectName=`OPF metric ${group} ${t.part}`;
    const x=Math.min(t.x1,t.x2),y=Math.min(t.y1,t.y2),flipH=(t.x2-t.x1)*(t.y2-t.y1)<0;
    slide.addShape('line',{objectName,x:x/96,y:y/96,w:Math.abs(t.x2-t.x1)/96,h:Math.abs(t.y2-t.y1)/96,...(flipH?{flipH:true}:{}),line:{color:t.color.slice(1),width:t.width*.75}});
    parts.push([objectName,t.part]);target=[t.x1,t.y1,t.x2,t.y2].map(value=>Math.round(value*9525));
  }
  for (const {part,color,end} of drawing.ends) {
    const objectName=`OPF metric ${group} ${part}`;
    slide.addText(end.text,{...textBoxOptions({x:end.box.x/96,y:(end.baseline-end.fontSize)/96,w:end.box.width/96,h:end.box.height/96},context,end.fontSize*.75),
      ...nativeFontOptions(gauge.endStyle),color:color.slice(1),align:'center',fit:'none',wrap:false,lineSpacingMultiple:1,objectName});
    parts.push([objectName,part]);
  }
  return {parts,evidence:{arcs,...(gauge.glyph?{icons:gauge.cells.length}:{}),...(target?{target}:{})}};
}

async function addQuotePayload(slide, presentation, value, layout, context, options, path) {
  if (!layout) throw new OPFPptxError('missing-quote-layout', 'Quote export requires a coordinated core build with shared quote geometry.', {path});
  for (const part of layout.parts) if (!part.fit) throw new OPFPptxError('layout-overflow', 'Quote content has no usable internal space; increase its cell size before exporting.', {path:part.path,diagnostics:layout.diagnostics});
  // Every line shape is tagged (OPF_QUOTE_V1) so an unchanged export re-imports as a quote payload (FF-57).
  const group=String(context.quoteTags.size),anchor=quoteManifest(value,layout);
  for (const [index,part] of layout.parts.entries()) {
    // FA-10: a TextRun[] quote body (core's rich lines, quotation marks joined to its first and last run), or a footer whose attribution,
    // role or source is a TextRun[], is exported line by line like rich body text, with the same quote tags.
    if (part.runs && part.fit.richLines) {
      addRichFitLines(slide, part.fit, part.box, context, {
        value: part.text, path: part.path, alignment: part.fit.placement?.alignment ?? context.contentAlignment ?? 'left', fallback: part.role === 'footer' ? context.mutedColor : context.textColor,
        objectName: line => `OPF quote ${group} part ${index} line ${line}`,
        tag: (name, line, count, boundary) => context.quoteTags.set(name, {v: 1, role: 'text', group, part: index, line, count, ...boundary, base: richBase(part.fit, part.style, part.role === 'footer' ? context.colors.mutedText : context.colors.text), ...(index === 0 && line === 0 ? {anchor} : {})})
      });
      continue;
    }
    addMeasuredPayloadText(slide,part.text,part.box,context,options,{
      path:part.path,fit:part.fit,textStyle:part.style,diagnosticsHandled:true,
      color:part.role==='footer'?context.mutedColor:context.textColor,
      quote:{group,part:index,anchor},
    });
  }
  if (layout.photo) await addQuotePhoto(slide, presentation, layout.photo, group, context, options, value?.attribution);
  if (layout.logo) await addQuoteLogo(slide, presentation, layout.logo, group, context, options);
  // LH-78: a quote card's decorative mark (OPF 0.40: or the one large mark of `marks`), one native text box in the primary color (against the card, as a metric's value is) where core placed it,
  // tagged into the quote's group as decoration (role 'mark') so an unchanged export imports back with the quote.
  if (layout.mark) {
    const mark = layout.mark, backdrop = context.cardFill ?? `#${normalizeHex(context.colors.background)}`, textHex = `#${normalizeHex(context.colors.text)}`;
    const markHex = metricValueColor(`#${normalizeHex(context.colors.accent)}`, backdrop, textHex).toUpperCase();
    addMeasuredPayloadText(slide, mark.text, mark.box, context, options, {path: mark.path, fit: mark.fit, textStyle: mark.style, diagnosticsHandled: true, color: markHex === textHex.toUpperCase() ? context.textColor : markHex.slice(1), quote: {group, part: layout.parts.length}});
    context.quoteTags.set(`OPF quote ${group} part ${layout.parts.length} line 0`, {v: 1, role: 'mark', group});
  }
  // LH-114: a pull line's accent rule, a native rectangle in the primary color where core placed it (as the preview draws it), tagged
  // into the quote's group so an unchanged export imports back with the quote.
  if (layout.rule) {
    const objectName = `OPF quote rule ${group}`, rule = layout.rule;
    slide.addShape('rect', {objectName, x: rule.x / 96, y: rule.y / 96, w: rule.width / 96, h: rule.height / 96, fill: {color: context.colors.accent}, line: {transparency: 100}});
    context.quoteTags.set(objectName, {v: 1, role: 'rule', group});
  }
}

// FA-12: the attributed person's headshot is a native picture in the core circle frame: cropped to fill it (a:srcRect after the bytes
// are embedded) with the `ellipse` preset geometry, the alt text as its description, tagged into the quote's provenance group.
async function addQuotePhoto(slide, presentation, photo, group, context, options, attribution) {
  const objectName = quotePhotoName(group);
  // RR-105 (#1290): with no asset alt, the attribution ("Photo of Ada Lovelace"); import leaves that generated text out (quote-provenance.js).
  if (await addFramedPhoto(slide, presentation, photo, objectName, context, options, assetAlt(photo.value, presentation) ?? photoAlt(attribution === undefined ? undefined : stringifyText(attribution)))) context.quoteTags.set(objectName, { v: 1, role: 'photo', group });
}

/** A picture cropped to core's frame and its preset outline (a quote's headshot, opf#1957: a diagram entry's picture); false when it cannot be embedded. */
async function addFramedPhoto(slide, presentation, photo, objectName, context, options, alt) {
  const box = { x: photo.box.x / 96, y: photo.box.y / 96, w: photo.box.width / 96, h: photo.box.height / 96 };
  const outcome = { box, cover: true };
  const resolved = await resolveImage(photo.value, presentation, options, photo.path, outcome);
  if (!resolved) {
    // opf-pptx#210: the headshot placeholder reports its cause like every other picture, so strict export (--fail-on warning) gates it.
    if (!outcome.reported) options.onDiagnostic?.({code: 'unresolved-asset', path: photo.path, reason: 'unresolved-source', message: 'The quote photo needs an embedded raster, a declared asset or a host imageResolver; the photo exports as the unavailable-image placeholder. Remote images are never fetched.'});
    addImagePlaceholder(slide, presentation, photo.value, box, photo.path, context, options);
    return false;
  }
  // PowerPoint is not confirmed to apply a non-rectangular mask to an SVG picture, so an SVG photo exports as its PNG raster (as a masked slide image does).
  if (outcome.svg) options.onDiagnostic?.({ code: 'export-lossy', feature: 'svg-rasterized', path: photo.path, message: 'An SVG quote photo exports as its PNG raster so the circular mask applies as in the preview; PowerPoint has not been confirmed to apply it to an SVG picture.' });
  context.quotePhotos.set(objectName, { region: box, mode: 'crop', path: photo.path, shape: photo.shape, ...(photo.focus ? { focus: photo.focus } : {}) });
  context.pictureText.set(objectName, pictureText(alt, photo.value, presentation));
  slide.addImage({ ...resolved, objectName, ...box, altText: alt });
  return true;
}

// opf#1958: a timeline with a look (stems, badges, rings, phases, colors, a gantt) is core's own drawing: every line, marker and bar a native
// shape in its theme color, then the texts, each line tagged with its field. The icons of its badges are written with the slide's icons.
function addDrawnTimeline(slide, value, layout, context, options) {
  const group=String(context.timelineTags.size),texts=timelineTexts(layout),anchor=timelineManifest(value,layout);
  const box=area=>({x:area.x/96,y:area.y/96,w:area.width/96,h:area.height/96});
  // opf#250: a shape comes with its event, and the line and the grid, which have none, are there from the start.
  const ofEvent=(name,at)=>{if(at!==undefined)context.revealParts?.set(name,{path:at});return true;},eventPath=index=>layout.parts.find(part=>part.eventIndex===index)?.path;
  for(const [order,shape] of layout.drawing.shapes.entries()){
    const objectName=`OPF timeline ${group} shape ${order}`,bar=layout.look.style==='gantt'&&shape.role==='node';
    addDrawnShape(slide,shape,objectName,context,box);
    ofEvent(objectName,eventPath(shape.index));
    // A line that runs to the slide's edges says nothing about where the timeline's block is.
    const bleeds=layout.look.bleed&&shape.points?.length===2&&shape.box.height===0;
    context.timelineTags.set(objectName,{v:1,group,role:bar?'bar':'drawn',...(bleeds?{bleed:true}:{}),...(bar?{eventIndex:shape.index,box:[shape.box.x,shape.box.width].map(edge=>Math.round(edge*9525))}:{})});
  }
  for(const [order,label] of layout.drawing.labels.entries()){
    const objectName=`OPF timeline ${group} number ${order}`;
    slide.addText(label.text,{...textBoxOptions(box(label.box),context,label.fontSize*.75),lineSpacingMultiple:1,bold:true,color:iconColor(label.color,context),align:'center',wrap:false,objectName});
    ofEvent(objectName,eventPath(label.index));
    context.timelineTags.set(objectName,{v:1,group,role:'drawn'});
  }
  for(const [index,part] of texts.entries()){
    const color=part.paint?iconColor(part.paint,context):undefined;
    if(part.runs){
      const base=richBase(part.fit,part.style,part.paint?normalizeHex(part.paint.hex):context.colors.text);
      addRichFitLines(slide,part.fit,part.box,context,{value:part.text,path:part.path,alignment:part.alignment,fallback:color??context.textColor,objectName:line=>`OPF timeline ${group} part ${index} line ${line}`,
        tag:(name,line,count,boundary)=>ofEvent(name,part.path)&&context.timelineTags.set(name,{v:1,role:'text',group,part:index,line,count,...boundary,base,...(index===0&&line===0?{anchor}:{})})});
      continue;
    }
    addMeasuredPayloadText(slide,part.text,part.box,context,options,{path:part.path,fit:part.fit,textStyle:part.style,align:part.alignment,diagnosticsHandled:true,timeline:{group,part:index,anchor,event:part.path},...(color?{color}:{})});
  }
  const statusColors={background:`#${normalizeHex(context.colors.background)}`,primary:`#${context.colors.accent}`,text:`#${normalizeHex(context.colors.text)}`,mutedText:`#${context.colors.mutedText}`};
  for(const label of layout.statusLabels??[]){
    if(!label.fit)continue;
    const objectName=`OPF timeline ${group} status ${label.eventIndex}`;
    addMeasuredPayloadText(slide,label.text,label.box,context,options,{path:label.path,fit:label.fit,textStyle:label.style,align:label.alignment,diagnosticsHandled:true,objectName,color:normalizeHex(timelineTextColor(label,statusColors))});
    for(let line=0;line<label.fit.lines.length;line++){ofEvent(`${objectName} line ${line}`,label.path);context.timelineTags.set(`${objectName} line ${line}`,{v:1,group,role:'drawn'});}
  }
}

// OPF 0.40: the organization's logo is a native picture in core's box, whole (an SVG as a picture over its PNG), tagged into the quote's group.
async function addQuoteLogo(slide, presentation, logo, group, context, options) {
  const box = { x: logo.box.x / 96, y: logo.box.y / 96, w: logo.box.width / 96, h: logo.box.height / 96 }, outcome = { box };
  const resolved = await resolveImage(logo.value, presentation, options, logo.path, outcome);
  if (!resolved) {
    if (!outcome.reported) options.onDiagnostic?.({code: 'unresolved-asset', path: logo.path, reason: 'unresolved-source', message: 'The quote logo needs an embedded raster, a declared asset or a host imageResolver; the logo exports as the unavailable-image placeholder. Remote images are never fetched.'});
    addImagePlaceholder(slide, presentation, logo.value, box, logo.path, context, options);
    return;
  }
  const objectName = quoteLogoName(group), alt = assetAlt(logo.value, presentation) ?? logoAlt(undefined);
  if (outcome.svg) context.svgPictures.set(objectName, outcome.svg);
  context.quotePhotos.set(objectName, { region: box, mode: 'contain', path: logo.path });
  context.quoteTags.set(objectName, { v: 1, role: 'logo', group });
  context.pictureText.set(objectName, pictureText(alt, logo.value, presentation));
  slide.addImage({ ...resolved, objectName, ...box, altText: alt });
}

function addTimelinePayload(slide, value, layout, context, options, path) {
  if(!layout)throw new OPFPptxError('missing-timeline-layout','Timeline export requires a coordinated core build with shared timeline geometry.',{path});
  // Validate optional field fits before the provenance manifest dereferences
  // source lines or any drawing/tag mutation is performed.
  for(const part of layout.parts)if(!part.fit)throw new OPFPptxError('layout-overflow','Timeline field has no usable space; change the arrangement or paginate events.',{path:part.path,diagnostics:layout.diagnostics});
  if(layout.drawing)return addDrawnTimeline(slide,value,layout,context,options);
  const scale=Math.min(context.dimensions.widthInches,context.dimensions.heightInches)*96/720;
  const group=String(context.timelineTags.size),anchor=timelineManifest(value,layout),connectorName=`OPF timeline ${group} connector`;
  if(layout.connector){
    const {x1,y1,x2,y2}=layout.connector;
    slide.addShape('line',{objectName:connectorName,x:x1/96,y:y1/96,w:(x2-x1)/96,h:(y2-y1)/96,line:{color:context.colors.border,width:(layout.lineWidth??3*scale)*.75}});
    context.timelineTags.set(connectorName,{v:1,group,role:'connector'});
  }
  // FA-11: a status draws from the deck's colors through core's shared shapes: native ellipses (solid fill, or the
  // background fill plus a line for a hollow marker or a ring) and a muted text color for a planned event.
  const ofEvent=(name,at)=>context.revealParts?.set(name,{path:at})??true;
  const statusColors={background:`#${normalizeHex(context.colors.background)}`,primary:`#${context.colors.accent}`,text:`#${normalizeHex(context.colors.text)}`,mutedText:`#${context.colors.mutedText}`};
  // #1304: the periods of a timeline with durations are native rectangles, as the preview draws them.
  const blockText=new Map();
  for(const range of layout.ranges??[]){
    const name=`OPF timeline ${group} range ${range.eventIndex}`,shape=timelineBlockShape(range,statusColors),box=shape.box;
    blockText.set(range.eventIndex,normalizeHex(shape.text));
    slide.addShape('rect',{objectName:name,x:box.x/96,y:box.y/96,w:box.width/96,h:box.height/96,fill:{color:shape.stroke?normalizeHex(shape.fill):context.colors.accent},line:shape.stroke?{color:normalizeHex(shape.stroke.color),width:shape.stroke.width*.75}:{transparency:100}});
    ofEvent(name,range.path);
    context.timelineTags.set(name,{v:1,group,role:'range',eventIndex:range.eventIndex,...(range.status?{status:range.status}:{})});
  }
  for(const link of layout.rangeLinks??[]){
    const name=`OPF timeline ${group} range link ${link.eventIndex}`,dx=link.x2-link.x1,dy=link.y2-link.y1;
    slide.addShape('line',{objectName:name,x:Math.min(link.x1,link.x2)/96,y:Math.min(link.y1,link.y2)/96,w:Math.abs(dx)/96,h:Math.abs(dy)/96,flipV:dx*dy<0,line:{color:context.colors.border,width:scale*.75}});
    ofEvent(name,link.path);
    context.timelineTags.set(name,{v:1,group,role:'range-link',eventIndex:link.eventIndex});
  }
  // LH-121: the connector up to the current event, a second native line in the primary color over the first.
  if(layout.progress){
    const progressName=`OPF timeline ${group} progress`,{x1,y1,x2,y2}=layout.progress;
    slide.addShape('line',{objectName:progressName,x:x1/96,y:y1/96,w:(x2-x1)/96,h:(y2-y1)/96,line:{color:context.colors.accent,width:(layout.lineWidth??3*scale)*.75}});
    context.timelineTags.set(progressName,{v:1,group,role:'progress'});
  }
  for(const marker of layout.markers){
    if(!marker.status){
      const objectName=`OPF timeline ${group} marker ${marker.eventIndex}`;
      slide.addShape('ellipse',{objectName,x:(marker.x-marker.radius)/96,y:(marker.y-marker.radius)/96,w:marker.radius*2/96,h:marker.radius*2/96,fill:{color:context.colors.accent},line:{transparency:100}});
      ofEvent(objectName,marker.path);
      context.timelineTags.set(objectName,{v:1,group,role:'marker',eventIndex:marker.eventIndex});
      continue;
    }
    for(const shape of timelineMarkerShapes(marker,statusColors)){
      const objectName=`OPF timeline ${group} ${shape.role} ${marker.eventIndex}`;
      slide.addShape(shape.shape,{objectName,x:(shape.cx-shape.radius)/96,y:(shape.cy-shape.radius)/96,w:shape.radius*2/96,h:shape.radius*2/96,
        fill:{color:normalizeHex(shape.fill)},line:shape.stroke?{color:normalizeHex(shape.stroke.color),width:shape.stroke.width*.75}:{transparency:100}});
      ofEvent(objectName,marker.path);
      context.timelineTags.set(objectName,{v:1,group,role:shape.role,eventIndex:marker.eventIndex,...(shape.role==='marker'?{status:marker.status}:{})});
    }
  }
  for(const [index,part]of layout.parts.entries()){
    const statusColor=part.onBlock?blockText.get(part.eventIndex):part.status==='planned'?normalizeHex(timelineTextColor(part,statusColors)):undefined;
    // Native RTL proofing reorders Latin date digits even when the paragraph is LTR.
    // Keep a wholly Latin date as one English run, as the existing bidi writer does
    // for Latin phrases, without parsing dates or changing any text or geometry.
    const latinDate=context.direction==='rtl'&&part.role==='when'&&/\p{Script=Latin}/u.test(part.text)&&/^[\p{Script=Latin}0-9\p{P}\p{S}\p{Z}]*$/u.test(part.text);
    if(part.runs){
      const base=richBase(part.fit,part.style,statusColor??context.colors.text);
      addRichFitLines(slide,part.fit,part.box,context,{value:part.text,path:part.path,alignment:part.alignment,fallback:statusColor??context.textColor,objectName:line=>`OPF timeline ${group} part ${index} line ${line}`,
        tag:(name,line,count,boundary)=>ofEvent(name,part.path)&&context.timelineTags.set(name,{v:1,role:'text',group,part:index,line,count,...boundary,base,...(index===0&&line===0?{anchor}:{})})});
      continue;
    }
    addMeasuredPayloadText(slide,part.text,part.box,context,options,{path:part.path,fit:part.fit,textStyle:part.style,align:part.alignment,diagnosticsHandled:true,timeline:{group,part:index,anchor,event:part.path},...(latinDate?{lang:'en-US'}:{}),...(statusColor?{color:statusColor}:{})});
  }
  // LH-121: the generated status words, tagged into the group as `status` so import consumes them (the status comes from the markers).
  for(const label of layout.statusLabels??[]){
    if(!label.fit)continue;
    const objectName=`OPF timeline ${group} status ${label.eventIndex}`;
    addMeasuredPayloadText(slide,label.text,label.box,context,options,{path:label.path,fit:label.fit,textStyle:label.style,align:label.alignment,diagnosticsHandled:true,objectName,color:normalizeHex(timelineTextColor(label,statusColors))});
    for(let line=0;line<label.fit.lines.length;line++){ofEvent(`${objectName} line ${line}`,label.path);context.timelineTags.set(`${objectName} line ${line}`,{v:1,group,role:'status',eventIndex:label.eventIndex});}
  }
}

// The color of the play triangle on the accent badge of a clip's placeholder.
const playColor = context => context.roles ? normalizeHex(readableSchemeColor(`#${context.colors.accent}`, context.roles).hex) : 'FFFFFF';

// opf#1865: a clip whose file the host supplies (`clipResolver`) is a native PowerPoint video: a picture of its preview, in the shape of the
// clip, that plays the embedded file (src/playback-parts.js). Without the file, or when it is no MP4, the linked placeholder below stands for it.
async function addClipPicture(slide, presentation, value, region, path, context, options) {
  const clip = clipValue(value);
  if (!clip || typeof options.clipResolver !== 'function') return false;
  const source = assetSource(presentation, clip.src);
  let bytes;
  try { bytes = await options.clipResolver(source, {presentation, path}); }
  catch (error) {
    if (error?.name === 'AbortError') throw error;
    options.onDiagnostic?.({code: 'clip-not-embedded', path, message: `${errorMessage(error)} The placeholder links to the clip instead.`});
    return false;
  }
  if (!bytes) return false;
  const seconds = mp4Seconds(bytes), size = seconds && mp4Size(bytes);
  if (!size) { options.onDiagnostic?.({code: 'clip-not-embedded', path, message: 'The clip is not an MP4 file with a picture, so PowerPoint could not play it. The placeholder links to it instead.'}); return false; }
  const scale = Math.min(region.w / size.width, region.h / size.height), w = size.width * scale, h = size.height * scale;
  const box = {...region, x: region.x + (region.w - w) / 2, y: region.y + (region.h - h) / 2, w, h};
  const name = `OPF media ${path} frame`, alt = clip.alt ?? mediaCaption(value, presentation.assets ?? {});
  const draw = picture => addImagePicture(slide, presentation, picture, box, path, context, options, {fit: 'cover', shrink: false, objectName: name, alt,
    unresolved: 'The clip\'s preview could not be read; PowerPoint shows a play button until the clip plays.'});
  const poster = () => clipPosterPng({width: w * 96, height: h * 96, surface: normalizeHex(context.colors.surface), border: normalizeHex(context.colors.border), badge: normalizeHex(context.colors.accent), play: playColor(context)});
  if (!(clip.preview !== undefined && await draw(clip.preview)) && !await draw({src: `data:image/png;base64,${bytesToBase64(poster())}`})) return false;
  if (clip.speed !== 1) options.onDiagnostic?.({code: 'clip-speed-dropped', path, message: 'PowerPoint plays the clip at its own speed.'});
  if (clip.captions !== undefined) options.onDiagnostic?.({code: 'clip-captions-dropped', path, message: 'The clip\'s captions are not written to PowerPoint; add the file there with Insert Captions.'});
  context.clips.set(name, {...clip, bytes, seconds});
  if (context.provenanceMode === 'full') {
    const {video, assets, omitted} = mediaFrameRecord(value, path, presentation, 'full', options.onDiagnostic);
    if (!omitted) context.clipTags.set(name, {v: 1, path, video, ...(assets ? {assets} : {})});
  }
  return true;
}

// A 3D model whose file the exporter has (`options.models`, prepareModels) is its still picture here; src/model-parts.js puts PowerPoint's own
// 3D model over it. Without the file its preview or a sign with its name stands for it.
async function addModelPayload(slide, presentation, value, region, path, context, options) {
  const model = modelValue(value), source = model && assetSource(presentation, model.src);
  if (!model) return;
  const frame = pixelBox(region), slideHeight = context.dimensions.heightInches * 96, scale = Math.min(context.dimensions.widthInches, context.dimensions.heightInches) * 96 / 720;
  const alt = model.alt ?? (assetAlt(value, presentation) || '3D model'), name = `OPF media ${path} frame`;
  const still = options.models?.still(source, model, frame, {slideHeight, scale}), file = options.models?.file(source), report = (code, message, extra = {}) => options.onDiagnostic?.({code, path, message, ...extra});
  const draw = picture => addImagePicture(slide, presentation, picture, region, path, context, options, {fit: 'contain', shrink: false, objectName: name, alt, unresolved: "The model's preview could not be read."});
  let live = false, seen = [];
  if (still?.href) {
    for (const note of still.notes) report('model-adapted', note);
    // PowerPoint moves only parts with a bone, so a model without them stays the picture of its parts.
    live = !still.apart || file.rigged;
    if (!live) report('model-adapted', "PowerPoint can take a model apart only when each part has a bone of its own, so this one is a picture of its parts.");
    if (live && model.spin) report('model-adapted', 'PowerPoint shows the model without its slow turn. It can be turned by hand.');
    if (!await draw({src: still.href})) return;
    seen = addModelLabels(slide, model, still, frame, path, context, options, scale);
    context.models.set(name, {path, source, live, bytes: options.models.bytes(source), file, camera: still.camera, frame, slideHeight, apart: still.apart, click: model.apart === 'click', labels: seen.flatMap(part => modelLabelNames(path, part))});
  } else {
    const problem = options.models?.problem(source) ?? {problem: 'The export was given no 3D files (the `models` option, from prepareModels).'};
    report('model-not-drawn', `The 3D model "${source.startsWith('data:') ? 'data:...' : source}" is not in the file; ${model.preview ? 'its preview' : 'a sign'} stands in its place. ${problem.problem}`, {reason: problem.code ?? 'model-missing'});
    if (!(model.preview !== undefined && await draw({src: model.preview}))) {
      const style = resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 600, path}, options.textMeasurement);
      slide.addText(alt, {...textBoxOptions(region, context, 18 * scale * .75), ...nativeFontOptions(style), shape: 'rect', color: pptxColor(context.mutedColor), align: 'center', valign: 'middle', fill: {color: normalizeHex(context.colors.surface)}, line: {color: normalizeHex(context.colors.border), width: .75}, objectName: name});
    }
  }
  if (context.provenanceMode !== 'full') return;
  const record = modelRecord(value, path, presentation.assets, {seen, ...model.view});
  if (!record || (record.embedded && !live)) { options.onDiagnostic?.({code: 'media-provenance-omitted', path, message: 'The 3D model value is not stored in the PPTX; import keeps the picture.'}); return; }
  context.modelTags.set(name, record);
  for (const part of seen) for (const [index, shape] of ['line', 'dot', 'text'].entries()) context.modelTags.set(modelLabelNames(path, part)[index], {v: 1, role: 'label', shape, path, part});
}

const modelLabelNames = (path, part) => ['line', 'dot', 'text'].map(shape => `OPF model ${path} ${mediaTextFingerprint(part)} ${shape}`);

// The names of a model's parts, as the preview draws them: a line from the part to a rounded box with the text. Gives the parts whose name is drawn.
function addModelLabels(slide, model, still, frame, path, context, options, scale) {
  const size = MODEL_LABEL.fontSize * scale, style = resolveTextStyle({fontFamily: context.fonts.body, fontWeight: 600, path}, options.textMeasurement), measure = textWidthMeasurer(style, options.textMeasurement);
  const shown = model.labels.flatMap((label, index) => {
    const pin = still.pins[index], own = `${path}.labels.${label.part}`;
    if (!pin) { options.onDiagnostic?.({code: 'model-part-missing', path: own, message: `The model has no part named '${label.part}', so its label '${label.text}' is not drawn.`}); return []; }
    if (!pin.seen) { options.onDiagnostic?.({code: 'model-label-hidden', path: own, message: `The part '${label.part}' is behind others from this side, so its label '${label.text}' is not drawn.`}); return []; }
    return [{...label, own, above: pin.above, x: frame.x + pin.x, y: frame.y + pin.y, textWidth: Math.min(measure(label.text, size), frame.width * .8)}];
  });
  const card = context.roles.neutrals?.card?.hex ?? `#${normalizeHex(context.colors.surface)}`, border = context.roles.neutrals?.cardBorder?.hex ?? `#${normalizeHex(context.colors.border)}`, line = normalizeHex(context.mutedColor), color = normalizeHex(textColorForFill(card, `#${normalizeHex(context.colors.text)}`));
  for (const [index, place] of placeModelLabels(shown, frame, scale).entries()) {
    const label = shown[index], [lineName, dotName, textName] = modelLabelNames(path, label.part), {x1, y1, x2, y2} = place.line, r = MODEL_LABEL.dot * scale;
    assertXmlText(label.text, label.own);
    slide.addShape('line', {objectName: lineName, x: Math.min(x1, x2) / 96, y: Math.min(y1, y2) / 96, w: Math.abs(x2 - x1) / 96, h: Math.abs(y2 - y1) / 96, flipV: (x2 - x1) * (y2 - y1) < 0, line: {color: line, width: 1.5 * scale * .75}});
    slide.addShape('ellipse', {objectName: dotName, x: (x2 - r) / 96, y: (y2 - r) / 96, w: r / 48, h: r / 48, fill: {color: line}, line: {color: normalizeHex(card), width: 1.5 * scale * .75}});
    context.nativeLatinSlots.remember(context.slideIndex, textName, [{text: label.text, source: label.text, start: 0, end: label.text.length, style}], label.own);
    slide.addText(label.text, {...textBoxOptions({x: place.x / 96, y: place.y / 96, w: place.width / 96, h: place.height / 96}, context, size * .75), ...nativeFontOptions(style), shape: 'roundRect', rectRadius: place.height / 192, fill: {color: normalizeHex(card)}, line: {color: normalizeHex(border), width: scale * .75}, color, align: 'center', valign: 'middle', objectName: textName, fit: 'none', wrap: false});
  }
  return shown.map(label => label.part);
}

/** When each slide moves on and how it arrives, for PowerPoint. A slide that waits for a clip PowerPoint does not have waits for a click. */
/** opf#250: what each click of each slide shows, on the finished slide parts. */
function slideReveals(entries, context) {
  const {presentation} = context.playback, parts = partsOf(context);
  return presentation.slides.map((_slide, index) => {
    const path = `ppt/slides/slide${index + 1}.xml`;
    return entries[path] ? animatedSteps(decodeText(entries[path]), presentation, index, {drawn: context.drawnObjects[index], parts, seriesOf: (object, series) => chartSeriesIndex(entries, path, object, series)}) : [];
  });
}
/** The number PowerPoint knows a chart's series by: `c:idx` of the one that reads column `series` + 2 of the workbook (the first holds the categories). */
function chartSeriesIndex(entries, slidePath, object, series) {
  const id = /<c:chart\b[^>]*r:id="([^"]+)"/.exec(object.xml)?.[1], chart = entries[parseRelationships(entries, slidePath).get(id)?.path];
  for (const [, item] of chart ? decodeText(chart).matchAll(/<c:ser>([\s\S]*?)<\/c:ser>/g) : []) {
    const column = /<c:tx>[\s\S]*?<c:f>[^<]*?\$([A-Z]+)\$\d+<\/c:f>/.exec(item)?.[1];
    if (column && [...column].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) === series + 2) return Number(/<c:idx val="(\d+)"/.exec(item)?.[1]);
  }
  return series;
}

function slidePlayback({presentation, options}, clips) {
  return (presentation.slides ?? []).map((_slide, index) => {
    const {on, after, hold} = slideAdvance(presentation, index, {catalogs: options.catalogs}), transition = slideTransition(presentation, index, {catalogs: options.catalogs});
    const first = after === 'video' ? [...clips].find(([name]) => name.startsWith(`OPF media slides.${index}.`))?.[1] : undefined;
    const milliseconds = on === 'click' || after === undefined ? undefined : typeof after === 'number' ? (after + hold) * 1000
      : first && !first.loop ? clipLength({...first, speed: 1}, first.seconds) + hold * 1000 : undefined;
    if (on !== 'click' && after === 'video' && milliseconds === undefined) options.onDiagnostic?.({code: 'slide-timing-dropped', path: `slides.${index}`, message: 'The slide waits for a clip that is not embedded, so in PowerPoint it waits for a click.'});
    return {advance: {on: milliseconds === undefined ? 'click' : on, milliseconds, ...(after === 'video' && milliseconds !== undefined ? {hold: hold * 1000} : {})}, transition};
  });
}

// Mirror the renderer's media placeholder: a bordered surface, a centered 72px
// play badge and a centered caption (title, then source): a clip that is not embedded.
function addMediaPayload(slide, presentation, value, region, path, context, options) {
  const box = pixelBox(region);
  const icon = {x: box.x + (box.width - 72) / 2, y: box.y + (box.height - 72) / 2};
  // The frame links to a web source (after asset dereferencing), so the
  // reference stays usable in PowerPoint; OPF_MEDIA_V1 keeps the OPF value.
  const resolved = dereferenceAsset(value, presentation, path), source = typeof resolved === "string" ? resolved : resolved?.src;
  const hyperlink = typeof source === "string" && /^https?:\/\//i.test(source) ? {url: source} : undefined;
  const names = {frame: `OPF media ${path} frame`, badge: `OPF media ${path} badge`, play: `OPF media ${path} play`};
  if (context.provenanceMode !== false) {
    context.mediaTags.set(names.frame, mediaFrameRecord(value, path, presentation, context.provenanceMode, options.onDiagnostic));
    context.mediaTags.set(names.badge, {v: 1, role: "badge", path});
    context.mediaTags.set(names.play, {v: 1, role: "play", path});
  }
  slide.addShape("rect", {x: region.x, y: region.y, w: region.w, h: region.h, fill: {color: context.colors.surface}, line: {color: context.colors.border, width: 0.75}, hyperlink, objectName: names.frame});
  slide.addShape("ellipse", {x: icon.x / 96, y: icon.y / 96, w: 72 / 96, h: 72 / 96, fill: {color: context.colors.accent}, line: {transparency: 100}, hyperlink: hyperlink && {url: source}, objectName: names.badge});
  slide.addShape("triangle", {x: (icon.x + 28) / 96, y: (icon.y + 22) / 96, w: 28 / 96, h: 28 / 96, rotate: 90, fill: {color: playColor(context)}, line: {transparency: 100}, hyperlink: hyperlink && {url: source}, objectName: names.play});
  addMeasuredPayloadText(slide, mediaCaption(value, presentation.assets ?? {}), {...box, y: icon.y + 72 + 20, height: 50}, context, options,
    {path, fontSize: 18, fontFamily: context.fonts.body, fontWeight: 600, align: "center", color: context.colors.mutedText, objectName: `OPF media ${path} caption`, media: true, keepEmpty: true, hyperlink});
}

// FR-08: an embed is exported as its static form, linked to `src` (the preview draws the same): the `preview` picture contained in the frame on the
// scheme's surface color, or the card (core embedCardLayout) as one native group. PowerPoint has no live page; OPF_EMBED_V1 (src/embed-provenance.js)
// keeps the authored embed while its link and picture or title text stay as written.
async function addEmbedPayload(slide, presentation, value, region, path, context, options) {
  const embed = embedValue(value);
  if (!embed) return;
  const box = pixelBox(region), name = embedName(path), link = {url: embed.src}, title = embedTitle(value);
  const authored = {src: embed.src, ...(embed.title !== undefined ? {title: embed.title} : {}), ...(embed.aspectRatio !== undefined ? {aspectRatio: embed.aspectRatio} : {})};
  const preview = embed.preview !== undefined ? recordableImageSource(embed.preview) : undefined;
  const tagged = context.provenanceMode === 'full';
  const record = {v: 1, path, embed: authored, written: title, ...(preview !== undefined ? {preview} : {})};
  if (embed.preview !== undefined) {
    const surface = normalizeHex(context.colors.surface);
    const picture = await addImagePicture(slide, presentation, embed.preview, region, path, context, options, {fit: 'contain', shrink: false, objectName: name, alt: title, hyperlink: link,
      effects: {shape: null, strokeXml: null, opacity: null, recolor: null, fillXml: `<a:solidFill><a:srgbClr val="${surface}"/></a:solidFill>`},
      unresolved: 'The embed\'s preview needs an embedded raster, a declared asset or a host imageResolver; the embed exports as its card. Remote images are never fetched.'});
    if (picture) {
      if (tagged) context.embedTags.set(name, {...record, evidence: {href: embed.src}});
      return;
    }
  }
  const scale = Math.min(context.dimensions.widthInches, context.dimensions.heightInches) * 96 / 720;
  const card = embedCardLayout({frame: box, title, site: embedSite(embed.src), headingFamily: context.fonts.heading, bodyFamily: context.fonts.body, scale,
    minFontSizePx: minFontPx(context.composition), measurement: options.textMeasurement});
  const inches = value => value / 96, ink = context.roles ? normalizeHex(readableSchemeColor(`#${context.colors.accent}`, context.roles).hex) : 'FFFFFF';
  context.embedCards.set(name, title);
  slide.addShape('roundRect', {x: region.x, y: region.y, w: region.w, h: region.h, rectRadius: inches(card.radius), fill: {color: context.colors.surface}, line: {color: context.colors.border, width: 0.75}, hyperlink: link, objectName: name});
  const {badge, arrow} = card.icon;
  slide.addShape('ellipse', {x: inches(badge.x), y: inches(badge.y), w: inches(badge.width), h: inches(badge.height), fill: {color: context.colors.accent}, line: {transparency: 100}, hyperlink: link, objectName: `${name} badge`});
  // PowerPoint's right arrow, turned 45 degrees about its center to point up and right (core embedArrowPoints draws the same).
  slide.addShape('rightArrow', {x: inches(arrow.x), y: inches(arrow.y), w: inches(arrow.width), h: inches(arrow.height), rotate: 315, fill: {color: ink}, line: {transparency: 100}, hyperlink: link, objectName: `${name} arrow`});
  for (const [text, part, color] of [[card.title, 'title', context.colors.text], [card.site, 'site', context.colors.mutedText]]) {
    if (!text) continue;
    addMeasuredPayloadText(slide, text.lines.join(' '), text.box, context, options, {path, fit: {lines: text.lines, fontSize: text.fontSize, lineHeight: text.lineHeight, overflow: false}, textStyle: text.style, align: text.align, color,
      objectName: `${name} ${part}`, diagnosticsHandled: true, hyperlink: link});
  }
  if (tagged) context.embedTags.set(name, {...record, evidence: {href: embed.src, text: (card.title?.lines ?? []).join('\n')}});
}

// The asset an image block names, layered as the preview layers it: fields on the
// block win over the registry entry it references, and an unknown reference keeps
// the block's own fields.
function placeholderAsset(asset, presentation) {
  const plain = value => typeof value === "string" ? { src: value } : isPlainObject(value) ? value : { src: "" };
  let current = plain(asset);
  const seen = new Set();
  while (typeof current.src === "string" && current.src.startsWith("asset:")) {
    const id = current.src.slice(6);
    if (seen.has(id) || !Object.hasOwn(presentation.assets ?? {}, id)) break;
    seen.add(id);
    const { src: _source, ...overrides } = current;
    current = { ...plain(presentation.assets[id]), ...overrides };
  }
  return current;
}

// An image that cannot be embedded exports the preview's placeholder, not a second
// design: a dashed panel with a centered "Image unavailable" over the asset's alt
// text (else title, else "Image"), set bold at 20 px (shrinking to the composition
// minimum) in the readable text color for the panel, or a cross when the label
// cannot fit even at that minimum. The panel carries the accessible name the
// preview gives its group, "Image unavailable: <description>".
// The panel's other shapes are named after it (OPF image placeholder N text line i / icon i) and the panel's name is returned,
// so a logo placeholder can be tagged and consumed on import. opf-pptx#221: unless it is a logo's ({logo: true}) or furniture's
// ({group: false}) placeholder, packaging writes the panel and those shapes as one native group carrying the accessible name.
function addImagePlaceholder(slide, presentation, asset, region, path, context, options, {logo = false, group = !logo} = {}) {
  const layered = placeholderAsset(asset, presentation);
  const description = String(layered.alt ?? layered.title ?? "Image");
  const label = `Image unavailable\n${description}`;
  // The preview rejects characters DrawingML/SVG XML cannot represent when it draws the label.
  // The cross and the accessible name would otherwise carry them into the slide XML, so check
  // up front and fail the same way whichever form the placeholder takes.
  const invalid = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF￾￿]/u.exec(label);
  if (invalid) throw new OPFPptxError("invalid-text", `Text contains U+${invalid[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0")} at UTF-16 offset ${invalid.index}, which DrawingML XML cannot represent.`, { path });
  const scale = Math.min(context.dimensions.widthInches, context.dimensions.heightInches) * 96 / 720;
  const box = pixelBox(region);
  const padding = Math.min(24 * scale, box.width * .06, box.height * .1);
  const inner = { x: box.x + padding, y: box.y + padding, width: Math.max(1, box.width - padding * 2), height: Math.max(1, box.height - padding * 2) };
  const surface = normalizeHex(context.colors.surface);
  const textColor = normalizeHex(textColorForFill(`#${surface}`, `#${context.colors.text}`));
  const style = resolveTextStyle({ fontFamily: context.fonts.body, fontWeight: 600, path }, options.textMeasurement);
  const measurer = textWidthMeasurer(style, options.textMeasurement);
  const minimum = minFontPx(context.composition) * scale;
  const fit = fitText(label, inner, 20 * scale, minimum, measurer);
  const objectName = `OPF image placeholder ${context.imagePlaceholders.size + 1}`;
  context.imagePlaceholders.set(objectName, `Image unavailable: ${description}`);
  if (group) context.imagePlaceholderGroups.add(objectName);
  const named = logo || group;
  slide.addShape("rect", {
    x: region.x, y: region.y, w: region.w, h: region.h,
    fill: { color: surface },
    line: { color: context.colors.border, width: .75, dashType: "dash" },
    objectName
  });
  if (!fit.overflow) {
    // The lines are centered vertically in the padded box. Fit against the shifted
    // box so any per-line placement carries the same offset.
    const offset = Math.max(0, (inner.height - fit.lines.length * fit.lineHeight) / 2);
    const centered = { ...inner, y: inner.y + offset };
    addMeasuredPayloadText(slide, label, centered, context, options, {
      path, fit: fitText(label, centered, 20 * scale, minimum, measurer), textStyle: style,
      diagnosticsHandled: true, align: "center", color: textColor, ...(named ? {objectName: `${objectName} text`} : {})
    });
    return objectName;
  }
  // A status indicator, not shortened authored content: the full description stays
  // in the panel's accessible name.
  const size = Math.max(0, Math.min(inner.width, inner.height, 24 * scale));
  if (!size) return objectName;
  const icon = { x: inner.x + (inner.width - size) / 2, y: inner.y + (inner.height - size) / 2 };
  const line = { color: textColor, width: Math.min(2 * scale, size / 8) * .75 };
  for (const flipV of [false, true]) slide.addShape("line", { x: icon.x / 96, y: icon.y / 96, w: size / 96, h: size / 96, line, flipV, ...(named ? {objectName: `${objectName} icon ${flipV ? 2 : 1}`} : {}) });
  return objectName;
}

// A placeholder names what is missing in plain words. It never dumps the source value, so no data or URL lands in slide text.
function addPlaceholderPayload(slide, label, description, region, context) {
  slide.addShape("rect", {
    x: region.x,
    y: region.y,
    w: region.w,
    h: region.h,
    fill: { color: context.colors.surface, transparency: 10 },
    line: { color: context.colors.border, width: 0.75 },
    objectName: "OPF placeholder panel"
  });
  slide.addText(`${label}\n${description}`, {
    isTextBox: true,
    objectName: "OPF placeholder text",
    x: region.x + 0.12,
    y: region.y + 0.12,
    w: Math.max(0.2, region.w - 0.24),
    h: Math.max(0.2, region.h - 0.24),
    margin: 0,
    fontFace: context.fonts.body,
    fontSize: 11,
    color: context.mutedColor,
    // RR-104: OPF writes explicit sizes and never asks PowerPoint to shrink text on overflow (no a:normAutofit).
    fit: "none",
    valign: "middle",
    align: "center"
  });
}

// FF-31: a measurement provider may preview a chosen family with another face
// (Carlito for Aptos or Calibri, Gelasio for Georgia, a caller alias, a generic
// fallback). That substitute changes measurement and drawing only. The package
// always names the developer's chosen family. Measurement still uses the
// substitute, because the provider resolves the chosen family again on every
// measure/outline call, so layout is unchanged.
function sameTypeface(requested, resolved) {
  if (typeof resolved !== 'string') return false;
  const want = requested.trim().toLowerCase(), got = resolved.trim().toLowerCase();
  // A legacy four-style family such as "Roboto Medium" is the chosen typeface.
  return got === want || got.startsWith(`${want} `) && isFaceStyleSuffix(got.slice(want.length + 1));
}
// Use each slide's core script profile, including a rich run's own language, for every fitting path.
// Latin roles follow that slide's scheme; explicit run families remain under the planner's strict glyph policy.
function slideTextMeasurement(presentation, index, options) {
  const measurement = options.fonts?.textMeasurement;
  if (!measurement || !options.createScriptFonts) return options.textMeasurement;
  const core = coreContext(presentation, index, {...options, textMeasurement: undefined});
  const languages = new Map();
  const planner = language => {
    const key = language ?? '';
    if (!languages.has(key)) {
      const resolved = resolveScriptFonts(presentation, {slideIndex: index, ...(options.catalogs !== undefined ? {catalogs: options.catalogs} : {}), ...(language ? {language} : {})});
      const slots = role => {
        // LH-28: in safe mode the Latin slot is the safe family the text is measured and written in.
        const latin = options.safeTypeface ? options.safeTypeface(core.options.fontFamilies[role]) : core.options.fontFamilies[role];
        const slot = name => ['latin', 'schemeFamily'].includes(resolved.sources?.[name]) ? latin : resolved[role]?.[name] ?? latin;
        return {latin, eastAsian: slot('eastAsian'), complexScript: slot('complexScript')};
      };
      languages.set(key, options.createScriptFonts({...resolved, heading: slots('heading'), body: slots('body'), serif: core.resolved.fontScheme.type === 'serif'}, measurement).textMeasurement);
    }
    return languages.get(key);
  };
  const base = planner(), pick = style => planner(style?.lang) ?? base;
  const adapted = {...base, measure: (text, size, style) => pick(style).measure(text, size, style)};
  // The planner's measurement object spreads its provider; inherited class methods must keep their receiver.
  if (typeof measurement.resolveStyle === 'function') adapted.resolveStyle = style => measurement.resolveStyle(style);
  if (typeof measurement.resolveFont === 'function') adapted.resolveFont = style => measurement.resolveFont(style);
  if (typeof base.outlineBounds === 'function') adapted.outlineBounds = (text, size, style) => pick(style).outlineBounds(text, size, style);
  return options.safeTypeface ? safeMeasurement(chosenFamilyMeasurement(adapted,options.fonts?.registry?.fontNames), options.safeTypeface) : chosenFamilyMeasurement(adapted,options.fonts?.registry?.fontNames);
}

// DrawingML has only a bold flag: a run written for the chosen family (no provider face such as Roboto SemiBold) draws that
// family's bold face at 600 and above and its regular face below, whatever weight the engine asked for.
const nativeDrawnWeight = weight => weight >= 600 ? 700 : 400;
const FACE_WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900];
const styleName = (weight, italic) => `weight ${weight} ${italic ? 'italic' : 'upright'}`;

// RR-59 (opf-pptx#214): a provider's font-unavailable for a family whose faces are loaded, only not at the requested weight and
// style, names the family, weight and style that are missing and the ones that are loaded. Any other error is returned unchanged.
function missingFaceError(error, style, measurement, drawn) {
  if (error?.code !== 'font-unavailable' || typeof style?.fontFamily !== 'string') return error;
  const weight = style.fontWeight ?? 400, italic = !!style.italic, loaded = [];
  for (const candidateItalic of [false, true]) for (const candidate of FACE_WEIGHTS) {
    if (candidate === weight && candidateItalic === italic) continue;
    try { const face = measurement.resolveStyle({...style, fontWeight: candidate, italic: candidateItalic}); loaded.push({weight: candidate, italic: candidateItalic, family: face?.fontFace?.family ?? face?.fontFamily}); }
    catch { /* not loaded at this weight and style */ }
  }
  if (!loaded.length) return error;
  const policy = error.details?.substitutionPolicy, replacement = error.details?.replacement;
  const families = [...new Set(loaded.map(face => face.family).filter(Boolean))], wanted = styleName(drawn ?? weight, italic);
  const message = `No local font face for '${style.fontFamily}' at ${styleName(weight, italic)}${policy ? ` under substitutionPolicy '${policy}'` : ''}`
    + `${drawn !== undefined && drawn !== weight ? `, nor at ${wanted}, the face PowerPoint draws the run with` : ''}. '${style.fontFamily}' resolves only at ${loaded.map(face => styleName(face.weight, face.italic)).join(', ')}`
    + `${families.length ? ` (${families.join(', ')})` : ''}. Load ${typeof replacement === 'string' ? `its replacement '${replacement}' or licensed '${style.fontFamily}' files` : `a '${style.fontFamily}' face`} at ${wanted} (loadFonts({faces})).`;
  const Type = typeof error.constructor === 'function' && error.constructor !== Error ? error.constructor : undefined;
  const details = {...error.details, fontFamily: style.fontFamily, fontWeight: weight, italic, loadedStyles: loaded.map(({weight, italic}) => ({weight, italic})), cause: error.message};
  let improved;
  try { improved = Type ? new Type('font-unavailable', message, details) : undefined; } catch { improved = undefined; }
  if (!(improved instanceof Error) || improved.code !== 'font-unavailable') improved = Object.assign(new Error(message), {name: error.name, code: 'font-unavailable', details});
  improved.cause = error;
  return improved;
}

// FR-12: how a list's bullet or number is written over the paragraph's own: its face, size (points) and color.
const listMarker=(marker,context,options)=>({fontFamily:bulletFontFamily(marker,options),fontSize:marker.fontSize*.75,color:pptxColor(context.textColor),...(marker.paint?{colorXml:paintXml(marker.paint,context)}:{})});
// DD-29 (opf#1636): the a:buFont of a character bullet. A bullet the marker's face lacks (■ in Figtree) is written in the face the
// preview draws it in (opf-render's bulletFace: Arial, then the glyph fallback chain), so PowerPoint draws the same glyph instead of a face
// of its own choosing. A number, a bullet its face has, and a measurement without bulletFace keep the marker's family.
function bulletFontFamily(marker,options) {
  if(marker.number)return marker.style.fontFamily;
  return options.textMeasurement?.bulletFace?.(marker.text,marker.style)?.family??marker.style.fontFamily;
}

function chosenFamilyMeasurement(measurement,metadata) {
  if (!measurement || typeof measurement.resolveStyle !== 'function') return measurement;
  // An official demand handle can name an undrawn role before its actual
  // measurement dependency is prepared. Keep this fallback inside the exporter;
  // ordinary SVG measurement and custom providers retain their own behavior.
  const unresolved=error=>['font-unavailable','font-style-unavailable'].includes(error?.code);
  // A nominal resolver may return the unchanged request when it has no match.
  // That is not a prepared-name result: preserve the existing drawn-weight retry.
  const nominal=style=>{const found=metadata?.resolveFont?.(style);return Number.isFinite(found?.resolvedWeight)?found:undefined;};
  // A handle that has not loaded a face the chosen family serves (nothing draws it) answers with the nearest one it holds; the name written is the chosen face's.
  const unloaded=(style,resolved)=>{if(!metadata||typeof style?.fontFamily!=='string'||style.fontFamily.startsWith('+'))return false;const found=nominal(style);return !!found&&found.substitute===false&&Number.isFinite(resolved?.fontWeight)&&(found.resolvedWeight!==resolved.fontWeight||!!found.italic!==!!resolved.italic);};
  const resolveStyle=style=>{try{const resolved=measurement.resolveStyle(style);return unloaded(style,resolved)?metadata.resolveStyle(style):resolved;}catch(error){if(unresolved(error)&&nominal(style))return metadata.resolveStyle(style);throw error;}};
  const resolveFont = typeof measurement.resolveFont === 'function' ? style => {try{return measurement.resolveFont(style);}catch(error){if(unresolved(error)){const found=nominal(style);if(found)return found;}throw error;}} : undefined;
  const wrapped = {
    measure: (text, size, style) => measurement.measure(text, size, style),
    resolveStyle: input => {
      // RR-59 (opf-pptx#214): engine-chosen weights (the image placeholder label and media caption at 600, core's metric value at
      // 800, metric labels and timeline event text at 500) are not always loaded: a metric replacement holds at 400 and 700 only
      // (Aptos -> Intos). The run is written for the chosen family with a bold flag, so it is measured at the weight PowerPoint
      // draws it in, which the policy does resolve. A family the policy cannot resolve at that weight either still fails, and
      // a style that resolves keeps its own resolution, so no output that exported before changes.
      let style = input, resolved;
      try { resolved = resolveStyle(style); }
      catch (error) {
        const weight = style?.fontWeight ?? 400, drawn = nativeDrawnWeight(weight);
        if (error?.code !== 'font-unavailable' || drawn === weight) throw missingFaceError(error, style, measurement);
        style = {...style, fontWeight: drawn};
        try { resolved = resolveStyle(style); }
        catch { throw missingFaceError(error, input, measurement, drawn); }
      }
      const requested = style?.fontFamily;
      // Theme tokens are provider business; the exporter always passes concrete families.
      if (typeof requested !== 'string' || requested.startsWith('+')) return resolved;
      // opf-render reports whether a face came from the chosen family or a substitute;
      // other providers are judged by family name.
      const resolution = resolveFont?.(style);
      const faceFamily = resolved?.fontFace?.family;
      const substituted = typeof resolution?.substitute === 'boolean'
        ? resolution.substitute
        : !sameTypeface(requested, resolved?.fontFamily) || typeof faceFamily === 'string' && !sameTypeface(requested, faceFamily);
      if (!substituted) return resolved;
      const chosen = {...style};
      delete chosen.fontFace;
      return chosen;
    },
  };
  if (typeof measurement.outlineBounds === 'function') wrapped.outlineBounds = (text, size, style) => measurement.outlineBounds(text, size, style);
  if (resolveFont) wrapped.resolveFont = resolveFont;
  // DD-29: the bullet's face (opf-render's script planner), for the list marker's a:buFont.
  if (typeof measurement.bulletFace === 'function') wrapped.bulletFace = (text, style) => measurement.bulletFace(text, style);
  return wrapped;
}

// FA-13: TextRun.language as the run's own proofing language (a:rPr lang), when it differs from the deck language.
function langOptions(context, tag) {
  const lang = runLanguageTag(context.scriptFonts, tag, context.slideIndex ?? 0);
  return lang ? {lang} : {};
}

// LH-32: an eyebrow (core's style.caps and style.letterSpacing: the slide tag, a label core sets as one) is written as PowerPoint draws
// one, the authored text with cap="all" and the letterSpacing as spc (points), so it stays editable as written and import reads its words.
// FR-13: the same for the author's typography keys: caps "all" is cap="all", "small" cap="small" (core's style.smallCaps), and letterSpacing
// (em, negative allowed) is spc in points. Letter spacing 0 writes nothing (PowerPoint's default).
function eyebrowOptions(style, fontSize) {
  const caps = style?.caps ? 'all' : style?.smallCaps ? 'small' : undefined;
  return caps || style?.letterSpacing ? {...(caps ? {caps} : {}), ...(style.letterSpacing ? {charSpacing: Math.round(style.letterSpacing * fontSize * .75 * 100) / 100} : {})} : {};
}

// FR-13: a weight the author asked for (a composed style's requestedWeight, at any depth of the slide's geometry: its items, their rich
// fragments and list entries, its overlay shapes) that the PPTX cannot keep: no face of that weight is in OPF's font policy, so the family
// is written regular (under 600) or bold (from 600) and PowerPoint draws 400 or 700. Reported once per deck, family and weight.
function reportWeightLoss(geometry, context, options) {
  const reported = context.weightLoss ??= new Set(), seen = new Set();
  const visit = (value, depth) => {
    if (!value || typeof value !== 'object' || depth > 24 || seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) { for (const entry of value) visit(entry, depth + 1); return; }
    const weight = value.requestedWeight;
    if (Number.isInteger(weight) && weight !== 400 && weight !== 700 && typeof value.fontFamily === 'string') {
      const family = typeof value.fontFace?.family === 'string' ? value.fontFace.family : value.fontFamily;
      // A named face the policy or the font provider chose ("Segoe UI Light", "Raleway Light" of a bundled family) carries the weight.
      const kept = weightFace(family, weight) || policyWeightFace(family)?.weight === weight || splitWeightFace(family)?.weight === weight;
      const key = `${family.toLowerCase()}\u0000${weight}`;
      if (!kept && !reported.has(key)) {
        reported.add(key);
        const drawn = weight >= 600 ? 700 : 400;
        options.onDiagnostic?.({code: 'export-lossy', feature: 'font-weight', ...(typeof value.path === 'string' ? {path: value.path} : {}), fontFamily: family, weight, drawnWeight: drawn,
          message: `OPF's font policy names no ${family} face of weight ${weight}, so the PPTX writes ${family} ${drawn === 700 ? 'bold' : 'regular'} and PowerPoint draws it at weight ${drawn}; the preview draws weight ${weight} (or its nearest face). Line widths can differ where the two faces are not metric-compatible.`});
      }
    }
    for (const entry of Object.values(value)) visit(entry, depth + 1);
  };
  visit(geometry.items, 0);
  visit(geometry.decoration, 0);
  visit(geometry.overlayShapes, 0);
}

// FR-13: a shape text run's own weight, letterSpacing and caps over the text's style (the block's or overlay's defaults, core's textStyle).
function runTypography(run, style, fontSize) {
  const caps = run.caps, weighted = Number.isInteger(run.fontWeight), tracked = typeof run.letterSpacing === 'number';
  if (!weighted && caps === undefined && !tracked) return {};
  const own = {...style, ...(weighted ? {requestedWeight: run.fontWeight, fontWeight: run.fontWeight} : {}),
    ...(typeof run.fontFamily === 'string' ? {fontFamily: run.fontFamily} : {}),
    ...(caps !== undefined ? {caps: caps === 'all', smallCaps: caps === 'small'} : {}), ...(tracked ? {letterSpacing: run.letterSpacing} : {})};
  const font = nativeFontOptions(own);
  return {...(weighted ? {fontFace: font.fontFace, bold: font.bold} : {}), ...(caps === 'none' ? {caps: 'none'} : {}), ...eyebrowOptions(own, fontSize)};
}

function nativeFontOptions(style) {
  const face=style.fontFace;
  if(face!==undefined) {
    if(!face || typeof face.family!=='string' || !face.family.trim() || typeof face.bold!=='boolean' || typeof face.italic!=='boolean')
      throw new OPFPptxError('invalid-font-selection','The font provider must supply a family and explicit bold/italic style-link flags.',{path:style.path});
    // FR-13: an asked weight decides the face's bold flag too (the provider picks the nearest face it holds); a named weight face the
    // provider chose ("Segoe UI Light", "Roboto SemiBold") already carries its weight, so the bold flag stays the face's own.
    if(style.requestedWeight!==undefined){
      const named=weightFace(face.family,style.requestedWeight);
      return named?{fontFace:named,bold:false,italic:face.italic}:{fontFace:face.family,bold:policyWeightFace(face.family)?false:splitWeightFace(face.family)?face.bold:style.requestedWeight>=600,italic:face.italic};
    }
    return {fontFace:face.family,bold:face.bold,italic:face.italic};
  }
  // FR-13: a weight the author asked for (style.requestedWeight) decides b: 600 and up is bold. A weight other than 400 and 700 writes
  // the family's named face where the font policy knows it ("Segoe UI Semibold" for Segoe UI 600), which carries the weight itself (b="0").
  const weight=style.requestedWeight??style.fontWeight;
  const named=style.requestedWeight!==undefined?weightFace(style.fontFamily,style.requestedWeight):undefined;
  if(named) return {fontFace:named,bold:false,italic:style.italic};
  return {fontFace:style.fontFamily,bold:weight>=600,italic:style.italic};
}

// LH-12: every OPF text shape is a native text box (`txBox="1"`), so a screen reader announces text, not a graphic; a shape
// later bound to a layout placeholder drops the flag (native-furniture.js, template-layouts.js). The zero margin is the
// composition's own geometry: each box already is the composed line or text box, so PowerPoint adds no inset of its own.
function textBoxOptions(region, context, fontSize) {
  return {
    isTextBox: true,
    x: region.x,
    y: region.y,
    w: region.w,
    h: region.h,
    margin: 0,
    paraSpaceAfter: 0,
    lineSpacingMultiple: 1.22,
    fontFace: context.fonts.body,
    fontSize,
    color: context.textColor,
    breakLine: false,
    // RR-104: autofit off (the package writer writes no autofit element, which is off): PowerPoint never refits OPF text.
    fit: "none",
    valign: "top"
  };
}

// The private text helpers annotation-export.js writes captions and footnote lines with (RR-34).
const exportHelpers = {textBoxOptions, nativeFontOptions, eyebrowOptions, exportColor, nativeColor};

function textRuns(value, context, fallbackFontSize, path) {
  const runs = Array.isArray(value) ? value : [value];
  return runs.map((run) => {
    assertXmlText(typeof run === "string" ? run : run?.text, path);
    if (typeof run === "string") {
      return {
        text: run,
        options: {
          color: context.textColor,
          fontFace: context.fonts.body,
          fontSize: fallbackFontSize
        }
      };
    }
    return {
      text: String(run?.text ?? ""),
      options: {
        bold: run?.bold,
        italic: run?.italic,
        underline: run?.underline ? { style: "sng", color: linkColor(run, nativeColor(run?.color, exportTextColor(run?.color, context, context.colors.text), context, context.textColor), context) } : undefined,
        strike: run?.strikethrough ? "sngStrike" : undefined,
        color: linkColor(run, nativeColor(run?.color, exportTextColor(run?.color, context, context.colors.text), context, context.textColor), context),
        fontFace: run?.fontFamily ?? context.fonts.body,
        fontSize: run?.fontSize ?? fallbackFontSize,
        superscript: run?.superscript,
        subscript: !run?.superscript && run?.subscript,
        hyperlink: exportHyperlink(run?.link, context),
        ...langOptions(context, run?.language)
      }
    };
  });
}

/**
 * Series for a native chart, or `{reason, message}` when the data cannot be plotted (the caller reports it).
 * A first column that holds categories is the usual shape. Chart types whose data is one column of values
 * (histogram, dot plot) have no category column, so their values are plotted directly: a histogram is binned
 * into equal-width bins and exported as a column chart of the counts, every other type plots the values against
 * their row numbers. `adapted` names that transformation so it is reported, never silent.
 *
 * RR-54: the data is resolved by core (`resolveChartData`, docs/chart-table-data.md): a dataset reference, DataColumn
 * objects and `chart.mapping` become the canonical positional table [category, (x,) ...series], and every value cell
 * goes through core's strict `chartNumber` (a string that is not a plain decimal is a gap, reported once per chart as
 * `chart-value-not-numeric`). `formats` holds the Excel codes of the columns' number formats per exported series.
 */
function toPptxChartData(chart, chartexMode = 'auto', presentation, path = 'chart') {
  const unplottable = (reason, summary, message) => ({reason, summary, message: `${message} No native chart was exported; a placeholder frame stands in for it.`});
  // A dataset reference is inlined from the document first (composition normally hands over the inline copy already).
  const source = isDatasetRef(chart?.data) ? inlineChartData(chart, presentation) : chart;
  const authored = source?.data;
  if (isDatasetRef(authored)) {
    return unplottable("dataset-unknown", "The chart's dataset is missing, so it cannot be drawn here.", `The chart references dataset '${stringifyText(authored.dataset)}', which the document does not hold (or a field it names).`);
  }
  if (!authored || !Array.isArray(authored.columns) || !Array.isArray(authored.rows)) {
    return unplottable("no-columns", "The chart has no inline data, so it cannot be drawn here.", "The chart data is not inline columns and rows. Supply inline columns and rows or a dataset.");
  }
  if (authored.rows.length === 0) return unplottable("no-rows", "The chart has no data rows.", "The chart data has no rows.");
  if (authored.columns.length === 0) return unplottable("no-columns", "The chart has no data columns.", "The chart data has no columns.");
  const resolvedData = resolveChartData(source, presentation);
  if (!resolvedData.ok) return unplottable(resolvedData.reason, "The chart data cannot be drawn here.", resolvedData.message);
  // LH-60: core's draw plan: the construct both engines draw (a map over categories that are not places as columns, a pie of several
  // series as a doughnut of rings, a box per series, a scatter by position) and the data as drawn.
  const slideIndex = /^slides\.(\d+)\./.exec(path)?.[1];
  const language = quoteLanguage(presentation, slideIndex === undefined ? undefined : Number(slideIndex));
  const plan = chartDrawPlan(source, resolvedData, {language});
  const data = {columns: plan.columns, rows: plan.rows};
  const columnCodes = (plan.formats ?? []).map(excelCode);
  const diagnostics = resolvedData.diagnostics.filter((entry) => entry.severity === 'warning' && entry.code !== 'chart-value-not-numeric');
  const rejected = resolvedData.diagnostics.filter((entry) => entry.code === 'chart-value-not-numeric');
  const {id: resolvedType, spec: resolved} = resolveChartType(plan.fallback ? plan.type : chart.type);
  // A chartex type (treemap, histogram, pareto, box & whisker, waterfall, funnel, map) has no classic construct. Natively
  // it is written as its cx:chartSpace part over the workbook of the clustered column chart of the same data, with a picture of the
  // preview as its mc:Fallback (src/chartex.js, RR-105; the clustered column chart when the picture cannot be drawn). 'auto' (the default) does that for the constructs the native PowerPoint check confirmed and keeps
  // the unconfirmed map on the clustered column chart alone; 'fallback' keeps every chartex id there. The fallback is
  // reported as chartex-fallback, never silent. LH-175: a Pareto chart of several series is core's pareto-as-columns fallback (a
  // clustered column chart of every series, as the preview draws it), so it reaches here as a column chart in every mode.
  // RR-105: native category aggregation omits negative categories in PowerPoint, even though its cache retains them.
  // Keep the editable classic representation in every mode; negative raw samples in one column still use native binning.
  const negativeCategoricalHistogram = resolvedType === 'histogram' && data.columns.length > 1 && data.rows.some(row => row.slice(1).some(value => typeof value === 'number' && value < 0));
  const signedParetoCombo = resolvedType === 'pareto' && data.columns.length === 2 && data.rows.some(row => typeof row[1] === 'number' && row[1] < 0) && chartexMode !== 'fallback';
  const native = !negativeCategoricalHistogram && !signedParetoCombo && (chartexMode === 'native' || (chartexMode === 'auto' && resolved.family === 'chartex' && !resolved.unconfirmed));
  const chartex = resolved.family === 'chartex' && native ? resolved : null;
  const spec = resolved.family === 'chartex' ? CHARTEX_FALLBACK : resolved;
  const typeName = stringifyText(chart.type);
  const adaptations = [];
  if (signedParetoCombo) {
    adaptations.push({adaptation: 'signed-pareto-combo', message: "PowerPoint's native categorical Pareto aggregation can omit negative categories. Every numeric category is exported in descending order as editable signed columns with an explicit positive-only cumulative-share line on a secondary 0–1 axis. The cumulative values are static: native bar edits do not recalculate them. Import returns this combo and its sorted/derived data, not the original Pareto data form."});
  } else if (negativeCategoricalHistogram) {
    adaptations.push({adaptation: "chartex-fallback", message: "PowerPoint's native categorical histogram aggregation does not display negative category values; every category and value is exported as an editable native clustered column chart instead. This data-domain fallback applies in every chartex mode."});
  } else if (resolved.family === 'chartex' && !native) {
    const reason = chartexMode === 'fallback'
      ? 'that this exporter does not write'
      : 'that PowerPoint has not yet accepted natively from this exporter (pass chartex: \'native\' to write its chartex part)';
    adaptations.push({adaptation: "chartex-fallback", message: `The '${typeName}' chart is a PowerPoint extension (chartex) chart ${reason}; its data is exported as a native clustered column chart instead.`});
  }
  if (plan.fallback) adaptations.push(chartFallbackAdaptation(plan, typeName));
  // FA-14: the resolved table (category, X, series columns), which chart.highlight names its series and categories in.
  const mapped = {resolved: {columns: data.columns, hasX: plan.hasX === true, rows: data.rows}, type: spec.pptx, spec, chartex, barDir: spec.barDir, barGrouping: spec.pptx === 'bar' || spec.pptx === 'area' ? spec.grouping : undefined, diagnostics, heading: data.columns[0], pointCount: data.rows.length,
    // FA-15: core's combo plan (column series, then the primary-axis lines, then the secondary-axis lines), aligned with the series.
    ...(spec.family === 'combo' ? {combo: comboPlanOf(resolvedData, data.columns.length - 1)} : {}),
    // FR-07: a bullet chart's target column (core resolveChartData), written as a scatter series after the measure.
    ...(spec.bullet && resolvedData.target ? {target: resolvedData.target} : {})};
  // Number formats only when a column has one: a chart without formats carries no `formats` and is written as before.
  // LH-141: `groups` flags the series whose default value labels group their thousands (PowerPoint's own labels take `#,##0`).
  const withFormats = (result, formats) => formats.series.some((code) => code !== undefined) || formats.x !== undefined || formats.groups?.some(Boolean) ? {...result, formats} : result;
  if (data.columns.length === 1) {
    const heading = data.columns[0];
    // The lone column holds the chart's values. Each cell is read with chartNumber and each non-numeric cell is counted
    // as rejected. A cell that holds no number is skipped, never plotted as 0.
    const points = data.rows.map((row, index) => ({row: index + 1, value: chartNumber(row?.[0]), cell: row?.[0]}));
    for (const point of points) if (point.value === null && point.cell !== null && point.cell !== undefined && point.cell !== '') rejected.push({path: `/data/rows/${point.row - 1}/0`, cell: point.cell});
    const plottedPoints = points.filter((point) => point.value !== null);
    const notNumeric = notNumericDiagnostic(rejected);
    if (plottedPoints.length === 0) {
      return unplottable("single-column-not-numeric", "The chart's data column has no numbers.", `The only chart data column '${heading}' holds no numbers, and a chart needs values to plot.`);
    }
    const skipped = data.rows.length - plottedPoints.length;
    const skippedNote = skipped ? ` (${skipped} non-numeric ${skipped === 1 ? "cell was" : "cells were"} skipped)` : "";
    if (!native && String(chart.type ?? "").toLowerCase() === "histogram") {
      const bins = histogramBins(plottedPoints.map((point) => point.value));
      return {
        type: "bar", spec: CHARTEX_FALLBACK, barDir: "col", barGrouping: "clustered", heading: "Bin", diagnostics, notNumeric, pointCount: bins.length,
        series: [{name: "Frequency", labels: bins.map((bin) => bin.label), values: bins.map((bin) => bin.count)}],
        adaptations: [{
          adaptation: "histogram-binned",
          message: `The histogram's single data column '${heading}' (${plottedPoints.length} values${skippedNote}) was binned into ${bins.length} equal-width bins and exported as a column chart of the counts; PowerPoint's own histogram chart is not exported, and the binned counts do not restore the raw values on re-import.`
        }]
      };
    }
    // Rows keep their own row numbers, so a skipped cell leaves a gap in the numbering.
    const labels = plottedPoints.map((point) => String(point.row));
    const numbers = plottedPoints.map((point) => point.value);
    const scatter = mapped.type === "scatter";
    // A bubble chart has no size column here either: every bubble is drawn at one size, as below.
    const series = scatter
      ? [{name: "Row", labels, values: plottedPoints.map((point) => point.row)}, {name: heading, labels, values: numbers, ...(mapped.spec.bubble ? {sizes: numbers.map(() => 1)} : {})}]
      : [{name: heading, labels, values: numbers}];
    const formats = {series: [columnCodes[0]]};
    // A native histogram or Pareto chart bins the values themselves (PowerPoint's automatic bins); only its classic fallback plots them against row numbers.
    if (chartex?.binning) return withFormats({...mapped, series, heading: "Row", hasCategories: false, adaptations, notNumeric}, formats);
    adaptations.push({adaptation: "row-numbers", message: `The chart's single data column '${heading}' has no category column, so its ${plottedPoints.length} values${skippedNote} are plotted against their row numbers.`});
    return withFormats({...mapped, series, heading: "Row", hasCategories: true, adaptations, notNumeric}, formats);
  }

  const labels = data.rows.map((row) => stringifyText(row?.[0]));
  if (signedParetoCombo) {
    const planned = paretoPlan(data.rows.map((row, index) => ({label: labels[index], value: chartNumber(row[1])})).filter(point => point.value !== null));
    if (!Number.isFinite(planned.total)) throw new RangeError('The signed Pareto cumulative total must be finite.');
    const sortedLabels = planned.bars.map(point => point.label);
    const values = planned.bars.map(point => point.value);
    const cumulativeBase = `${data.columns[1]} — cumulative share`;
    let cumulativeName = cumulativeBase, suffix = 2;
    while (data.columns.includes(cumulativeName)) cumulativeName = `${cumulativeBase} (${suffix++})`;
    const series = [{name: data.columns[1], labels: sortedLabels, values}, {name: cumulativeName, labels: sortedLabels, values: planned.cumulative}];
    return withFormats({...mapped, spec: resolveChartType('combo').spec, paretoCombo: true,
      resolved: {columns: [data.columns[0], data.columns[1], cumulativeName], rows: planned.bars.map((point, index) => [point.label, point.value, planned.cumulative[index]])},
      combo: [{role: 'bar', axis: 'primary'}, {role: 'line', axis: 'secondary'}], series, hasCategories: true, pointCount: values.length,
      adaptations, notNumeric: notNumericDiagnostic(rejected)}, {series: [columnCodes[1], '0%'], groups: [columnCodes[1] === undefined && groupsThousands(values), false]});
  }
  let series = data.columns.slice(1).map((name, seriesIndex) => ({
    name,
    labels,
    // A cell that holds no number (null, an empty or non-numeric string, a boolean) is a gap, as in the preview and the single-column
    // path above: it is neither plotted as a zero nor written into the cache as one. Core already passed it through chartNumber.
    values: data.rows.map((row) => row?.[seriesIndex + 1] ?? null)
  }));
  let codes = columnCodes.slice(1);
  // LH-60: a pie plots one series (core draws a pie of several as a doughnut, whose rings plot every series).
  const plotted = spec.pptx === 'pie' || spec.bullet ? 1 : chartex ? chartex.series : Infinity;
  if (series.length > plotted) {
    // A pie, doughnut or single-series chartex construct plots one series; name the ones left out instead of dropping them silently.
    const dropped = series.slice(plotted).map((entry) => `'${entry.name}'`);
    adaptations.push({adaptation: "series-dropped", message: `The ${typeName} chart plots one series, so its first series '${series[0].name}' is exported and the other ${dropped.length} (${dropped.join(", ")}) ${dropped.length === 1 ? "is" : "are"} not.`});
    series = series.slice(0, plotted);
    codes = codes.slice(0, plotted);
  }
  // 0.38: a stock chart draws its candles from four series (core reports chart-stock-series when it has fewer).
  if (spec.stock && series.length < 3) return unplottable('stock-series', 'The stock chart needs open, high, low and close columns, or high, low and close columns.', `The stock chart has ${series.length} value ${series.length === 1 ? 'column' : 'columns'}; it needs four, open, high, low and close, or three, high, low and close, in that order.`);
  // Only the exported cells count. Core reports a cell at its authored column, which is its resolved position (1 for the
  // first series) unless a mapping reorders the columns; a series that a pie or a single-series construct drops is not counted.
  const position = (entry) => {
    const column = Number(/\/(\d+)$/.exec(entry.path ?? '')?.[1]);
    return source.mapping === undefined ? column : data.columns.indexOf(dataColumnName(authored.columns[column]));
  };
  const notNumeric = notNumericDiagnostic(rejected.filter((entry) => !(position(entry) > plotted)));
  if (spec.family === 'xy' && !plan.hasX) {
    // [Point, X, Y...] carries its own X column; a lone value column (or, LH-60, series beside an X column without numbers) is plotted against the row numbers.
    series = [{name: 'X', labels, values: data.rows.map((_, index) => index + 1)}, ...series];
    codes = [undefined, ...codes];
    if (plan.fallback !== 'scatter-by-position') adaptations.push({adaptation: "row-numbers", message: `The scatter chart has no X column (a point label column and one value column), so its ${data.rows.length} values are plotted against their row numbers.`});
  }
  // 0.38: mapping.offset (core resolveChartData offset, stacked column, bar and area only) is written as a series after the plotted ones,
  // which the finished part moves to the bottom of the stack with no fill, line, labels or legend entry (src/chart-error-bars.js).
  const offset = resolvedData.offset && spec.family !== 'xy' && (spec.pptx === 'bar' || spec.pptx === 'area') ? resolvedData.offset : undefined;
  if (offset) {
    series = [...series, {name: offset.column, labels, values: offset.values}];
    codes = [...codes, offset.format === undefined ? undefined : excelCode(offset.format)];
  }
  // A scatter chart's first series is its X values (the package writer writes one c:ser per Y series, each with c:xVal).
  const formats = spec.family === 'xy' ? {series: codes.slice(1), x: codes[0]} : {series: codes};
  const plottedSeries = spec.family === 'xy' ? series.slice(1) : series;
  formats.groups = formats.series.map((code, index) => code === undefined && groupsThousands(plottedSeries[index].values.map(chartNumber)));
  // 0.38: a bubble chart's sizes (core's mapping.size column) go with every Y series, as c:bubbleSize; without a size column every
  // bubble is drawn at one size (1, so the largest bubble takes the bubble scale), as the preview draws them.
  const sizes = spec.bubble ? data.rows.map((_, row) => resolvedData.size ? resolvedData.size.values[row] ?? null : 1) : undefined;
  if (sizes) series = series.map((entry, index) => index === 0 ? entry : {...entry, sizes});
  // 0.38: a bubble or connected scatter names its points (the category column) in its labels; src/chart-xy.js writes them as text.
  const xy = spec.bubble || spec.lines ? {names: labels, formats: (plan.formats ?? []).slice(plan.hasX ? 2 : 1), language, ...(sizes ? {sizes} : {})} : undefined;
  // 0.38: a sunburst's hierarchy (the category column, then mapping.levels outwards), one array of cell texts per level, '' for an empty cell.
  // The workbook writes them as its first columns (the package writer's multi-level categories, leaf level first) and the chartex part as one cx:strDim.
  const levels = chartex?.levels ? [labels, ...(resolvedData.levels?.values ?? []).map((cells) => cells.map((cell) => cell === null || cell === undefined ? '' : stringifyText(cell)))] : undefined;
  // chartSunburstPlan stops at the first blank. Clear cells below that gap in the plotted
  // workbook and cache so PowerPoint cannot create a new branch from an orphaned name.
  if (levels) {
    for (let row = 0; row < labels.length; row++) {
      if (labels[row] === '') for (const entry of series) entry.values[row] = null;
      for (let level = 1; level < levels.length; level++) {
        if (levels[level - 1][row] === '') levels[level][row] = '';
      }
    }
  }
  return withFormats({...mapped, series, hasCategories: true, adaptations, notNumeric, ...(spec.bubble && resolvedData.size ? {size: resolvedData.size} : {}), ...(xy ? {xy} : {}), ...(levels && levels.length > 1 ? {levels, levelHeadings: [data.columns[0], ...resolvedData.levels.columns]} : {}),
    ...(offset ? {offset: true} : {}), ...(resolvedData.errorBars?.length && !chartex && !plan.fallback ? {errorBars: resolvedData.errorBars} : {})}, formats);
}

/** Core's combo plan; a core without one draws every series as columns except the last, a line on the primary axis (the preview's rule). */
function comboPlanOf(resolved, count) {
  if (Array.isArray(resolved.combo) && resolved.combo.length === count) return resolved.combo;
  return Array.from({length: count}, (_, index) => ({role: count > 1 && index === count - 1 ? 'line' : 'bar', axis: 'primary'}));
}

/** A chart column's name: the string, or a DataColumn's `name`. */
function dataColumnName(column) {
  return typeof column === 'string' ? column : column !== null && typeof column === 'object' && typeof column.name === 'string' ? column.name : undefined;
}

/** One chart-value-not-numeric diagnostic per chart (core reports one per cell), or undefined. */
function notNumericDiagnostic(rejected) {
  if (!rejected.length) return undefined;
  const first = rejected[0];
  const shown = Object.hasOwn(first, 'cell') ? JSON.stringify(first.cell) : /chart value (.*) is not a number/.exec(first.message ?? '')?.[1] ?? 'a value';
  return {count: rejected.length, pointer: first.path, message: `${rejected.length} chart ${rejected.length === 1 ? 'value is' : 'values are'} not ${rejected.length === 1 ? 'a number' : 'numbers'} (first: ${shown} at ${first.path}) and ${rejected.length === 1 ? 'is' : 'are'} exported as ${rejected.length === 1 ? 'a gap' : 'gaps'}. Chart values are numbers, or strings in plain decimal syntax (12, -3.5, 1e6); put units, currency and percent in the column's number format.`};
}


/**
 * Equal-width bins (Sturges' count, at most 50) from the minimum to the maximum; every bin but the last is [low, high).
 * Arithmetic stays finite for any finite input (values of +-1e308 and denormals included): the bin edges are
 * computed by interpolating the edges rather than from a width, and a value is placed by comparing it with the edges.
 * Used by the default (fallback) histogram export only; the native chartex histogram bins in PowerPoint.
 */
function histogramBins(values) {
  const min = values.reduce((a, b) => Math.min(a, b)), max = values.reduce((a, b) => Math.max(a, b));
  const count = min === max ? 1 : Math.min(50, Math.ceil(Math.log2(values.length)) + 1);
  const edge = (index) => index === 0 ? min : index === count ? max : min / count * (count - index) + max / count * index;
  const bins = Array.from({length: count}, (_, index) => ({low: edge(index), high: edge(index + 1), count: 0}));
  // A value belongs to the last bin whose lower edge it reaches, so counts always agree with the labeled edges.
  for (const value of values) {
    let index = 0;
    while (index + 1 < count && value >= bins[index + 1].low) index++;
    bins[index].count++;
  }
  // Labels carry six significant digits, and more when that would make two bins read alike.
  for (let precision = 6; ; precision++) {
    const format = (value) => String(Number(value.toPrecision(precision)));
    const labels = bins.map((bin) => min === max ? format(min) : `${format(bin.low)}–${format(bin.high)}`);
    if (new Set(labels).size === labels.length) return bins.map((bin, index) => ({...bin, label: labels[index]}));
    if (precision === 17) return bins.map((bin, index) => ({...bin, label: `${labels[index]} (bin ${index + 1})`}));
  }
}

// Embedded bytes must be a raster the exporter can measure and the package writer can embed (PNG, JPEG, GIF, WebP), or an SVG,
// which exports as a native SVG picture over a PNG fallback raster (see resolveSvgImage). Bytes that are no readable
// image would otherwise fail deep inside packaging. Like an unresolved asset they are not exported as a picture: the
// caller draws the preview's placeholder (or omits the picture) and one `unresolved-asset` diagnostic names the cause;
// `strictAssets` keeps the `unsupported-image-dimensions` error. `outcome.reported` tells a caller that the diagnostic
// was already emitted. `outcome.box` (inches, in) sizes an SVG's fallback raster; `outcome.svg` (out) carries the SVG to
// attach to the picture the caller adds. Local paths are read here.
async function resolveImage(asset, presentation, options, path, outcome = {}) {
  const result = await resolveImageBytes(asset, presentation, options, path, outcome);
  // I4 (decks study): the bytes a relative source resolved to, so the document records store the picture, not a path that resolves
  // only beside the source deck (src/document-provenance.js `storable`).
  const source = dereferenceAsset(asset, presentation, path);
  const src = typeof source === 'string' ? source : source?.src;
  if (typeof src === 'string' && relativeImageSource(src) && !outcome.localFile && typeof result?.data === 'string') {
    const data = outcome.svg ? `data:image/svg+xml;base64,${bytesToBase64(outcome.svg.bytes)}` : result.data;
    resolvedSources.get(presentation)?.set(src, data);
  }
  return result;
}
// I4: per exported document, each relative image source and the data URI its picture was written from.
const resolvedSources = new WeakMap();
const relativeImageSource = src => !/^[A-Za-z][A-Za-z0-9+.-]*:/.test(src) && src.length > 0;

async function resolveImageBytes(asset, presentation, options, path, outcome = {}) {
  let resolved = await resolveImageSource(asset, presentation, options, path, outcome);
  if (resolved?.path && /\.svg$/i.test(resolved.path)) {
    let file;
    try { file = await readLocalFile(resolved.path); }
    catch (error) {
      if (options.strictAssets) throw new OPFPptxError("invalid-svg-image", `The SVG file could not be read (${errorMessage(error)}).`, { path, reason: "svg-unreadable" });
      options.onDiagnostic?.({ code: "unresolved-asset", path, reason: "svg-unreadable", message: `The SVG file could not be read (${errorMessage(error)}). The image exports as the unavailable-image placeholder.` });
      outcome.reported = true;
      return null;
    }
    return resolveSvgImage(file, options, path, outcome);
  }
  // opf-pptx#210: a local file that cannot be read is unresolved like any other source: the placeholder (or the path's own fallback) and
  // one diagnostic.
  if (resolved?.path) {
    let file;
    try { file = await readImageFile(resolved.path); }
    catch {
      if (options.strictAssets) throw new OPFPptxError("missing-asset", "The local image file could not be read.", { path, src: resolved.path, reason: "file-unreadable" });
      options.onDiagnostic?.({ code: "unresolved-asset", path, reason: "file-unreadable", message: "The local image file could not be read; the image exports as the unavailable-image placeholder (or the picture's fallback)." });
      outcome.reported = true;
      return null;
    }
    // The document records keep the path, not the bytes.
    outcome.localFile = true;
    resolved = {data: `data:${mediaTypeForPath(resolved.path)};base64,${bytesToBase64(file)}`};
  }
  if (!resolved?.data) return resolved;
  const bytes = dataUriBytes(resolved.data);
  const raster = bytes && rasterMetadata(bytes);
  // A raster declared as another type (for example a host that resolves an SVG asset to PNG bytes) is embedded as the
  // raster it is. An SVG picture takes another way (resolveSvgImage).
  if (raster) return dataUriMediaType(resolved.data) === raster.mediaType ? resolved : {...resolved, data: `data:${raster.mediaType};base64,${bytesToBase64(bytes)}`};
  const svg = svgDataUriBytes(resolved.data);
  if (svg) return resolveSvgImage(svg, options, path, outcome);
  const message = `The image is not a readable PNG, JPEG, GIF or WebP (${dataUriMediaType(resolved.data) ?? "unknown type"}); supply a raster through imageResolver (for example opf-render toPng).`;
  if (options.strictAssets) throw new OPFPptxError("unsupported-image-dimensions", `Image fitting requires readable PNG, JPEG, GIF or WebP dimensions. ${message}`, { path });
  options.onDiagnostic?.({ code: "unresolved-asset", path, reason: "unsupported-format", message });
  outcome.reported = true;
  return null;
}

// An SVG picture is PowerPoint 2016's native form: the SVG itself (sanitized, never executed or fetched) plus a PNG
// fallback raster drawn from it at 192 dpi of the displayed size by options.svgRasterizer (default: opf-render's resvg,
// deterministic, with its bundled fonts). The caller adds the PNG as the picture and attaches `outcome.svg` at packaging.
// A malformed SVG, an SVG without an intrinsic size or without a rasterizer exports like any unreadable image.
async function resolveSvgImage(source, options, path, outcome) {
  const unresolved = (code, reason, message) => {
    if (options.strictAssets) throw new OPFPptxError(code, message, { path, reason });
    options.onDiagnostic?.({ code: "unresolved-asset", path, reason, message: `${message} The image exports as the unavailable-image placeholder.` });
    outcome.reported = true;
    return null;
  };
  if (source.error) return unresolved("invalid-svg-image", "svg-malformed", source.error);
  const prepared = prepareSvg(source);
  if (prepared.error) return unresolved("invalid-svg-image", prepared.error.reason, prepared.error.message);
  if (prepared.removed.length) {
    options.onDiagnostic?.({ code: "svg-sanitized", path, message: `The SVG had ${prepared.removed.join(", ")} removed before it was embedded: an exported SVG never runs code or refers to anything outside the file.` });
  }
  const scale = svgRasterScale(prepared, outcome.box, outcome.cover === true);
  const width = Math.max(1, Math.round(prepared.width * scale)), height = Math.max(1, Math.round(prepared.height * scale));
  const cacheKey = `${scale}|${prepared.text}`;
  let png = options.svgRasters.get(cacheKey);
  if (!png) {
    try {
      const rasterize = options.svgRasterizer ?? ((svg, hint) => svgToPng(svg, hint));
      png = await rasterize(prepared.text, { width, height, scale, text: prepared.hasText });
      if (!(png instanceof Uint8Array) || rasterMetadata(png)?.mediaType !== "image/png") throw Object.assign(new Error("The rasterizer did not return a PNG."), { code: "svg-render-failed" });
    } catch (error) {
      const reason = error?.code === "svg-rasterizer-unavailable" ? "svg-rasterizer-unavailable" : "svg-render-failed";
      return unresolved(reason, reason, reason === "svg-rasterizer-unavailable"
        ? `An SVG image needs a rasterizer for its PNG fallback: install the optional peer @openpresentation/opf-render${typeof error.install === "string" ? ` and its PNG converter (\`${error.install}\`)` : ""}, or pass options.svgRasterizer (or an imageResolver that returns a raster).`
        : `The SVG image could not be rasterized for its PNG fallback (${errorMessage(error)}).`);
    }
    options.svgRasters.set(cacheKey, png);
  }
  outcome.svg = { bytes: prepared.bytes, width: prepared.width, height: prepared.height };
  return { data: `data:image/png;base64,${bytesToBase64(png)}` };
}

function dataUriMediaType(uri) {
  return /^data:([^;,]+)/i.exec(uri)?.[1]?.toLowerCase();
}

// Only base64 data URIs carry bytes the exporter can read; any other encoding is not a readable raster.
function dataUriBytes(uri) {
  const match = /^data:[^,]*;base64,/i.exec(uri);
  if (!match) return null;
  try {
    if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(uri.slice(match[0].length), "base64"));
    const binary = atob(uri.slice(match[0].length));
    return Uint8Array.from(binary, char => char.charCodeAt(0));
  } catch {
    return null;
  }
}

async function resolveImageSource(asset, presentation, options, path, outcome = {}) {
  const assetObject = dereferenceAsset(asset, presentation, path);
  const src = typeof assetObject === "string" ? assetObject : assetObject?.src;
  if (!src) {
    if (options.strictAssets) {
      throw new OPFPptxError("missing-asset", "Image asset is missing a source.", { path });
    }
    return null;
  }

  let resolvedByHost = null;
  if (options.imageResolver) {
    try { resolvedByHost = await options.imageResolver(src, { asset: assetObject, presentation, path }); }
    catch (error) {
      // RR-97: a resolver that throws (the CLI's does for an image it cannot read) is an unresolved image, not a failed export: the
      // picture's own fallback and one `unresolved-asset` warning that carries the resolver's message. A canceled export and an
      // exporter error still propagate, and `strictAssets` turns the failure into a `missing-asset` error.
      if (error instanceof OPFPptxError || error?.name === "AbortError") throw error;
      const cause = errorMessage(error).trim();
      if (options.strictAssets) throw new OPFPptxError("missing-asset", cause || "The imageResolver could not read the image.", { path, src, reason: "resolver-failed" });
      options.onDiagnostic?.({ code: "unresolved-asset", path, reason: "resolver-failed", message: `${cause ? `${/[.!?]$/.test(cause) ? cause : `${cause}.`} ` : "The imageResolver could not read the image. "}The image was left out of the export; the preview's fallback is exported instead (the unavailable-image placeholder, the slide background color, the character bullets, or no watermark).` });
      outcome.reported = true;
      return null;
    }
  }
  if (resolvedByHost) return normalizeResolvedImage(resolvedByHost, assetObject);

  if (src.startsWith("data:")) return { data: src };
  if (/^https?:\/\//i.test(src)) {
    if (options.strictAssets) {
      throw new OPFPptxError("unsupported-asset", "Remote image assets require an imageResolver; network fetch is not used.", {
        path,
        src
      });
    }
    return null;
  }
  if (src.startsWith("asset:")) {
    if (options.strictAssets) {
      throw new OPFPptxError("missing-asset", "Image asset reference could not be resolved.", { path, src });
    }
    return null;
  }

  const pathValue = options.baseDir && !isAbsolutePath(src) ? joinPath(options.baseDir, src) : src;
  return { path: pathValue };
}

function normalizeResolvedImage(value, asset) {
  if (typeof value === "string") {
    if (value.startsWith("data:")) return { data: value };
    return { path: value };
  }
  if (value instanceof Uint8Array) {
    const mediaType = asset?.mediaType ?? "image/png";
    return { data: `data:${mediaType};base64,${bytesToBase64(value)}` };
  }
  if (value && typeof value === "object") {
    if (typeof value.data === "string") return { data: value.data };
    if (value.data instanceof Uint8Array) {
      const mediaType = value.mediaType ?? asset?.mediaType ?? "image/png";
      return { data: `data:${mediaType};base64,${bytesToBase64(value.data)}` };
    }
    if (typeof value.path === "string") return { path: value.path };
  }
  throw new OPFPptxError("invalid-image-resolution", "imageResolver must return a data URI, path, Uint8Array, or { data | path } object.");
}

function dereferenceAsset(asset, presentation, path, seen = new Set()) {
  const source = typeof asset === "string" ? asset : asset?.src;
  if (typeof source === "string" && source.startsWith("asset:")) {
    const id = source.slice("asset:".length);
    if (seen.has(id)) {
      throw new OPFPptxError("invalid-asset-reference", "Circular asset reference detected.", { path, assetId: id });
    }
    seen.add(id);
    const target = presentation.assets?.[id];
    if (!target) return asset;
    return dereferenceAsset(target, presentation, path, seen);
  }
  return asset;
}

// The package writer writes its own stand-in (`preencoded.png`, or the local file path) as the picture's description when it is
// given no alt text. The package writes only what the document authored: the alt text as `descr`, and a distinct asset
// `title` as the native `title` attribute (a picture's tooltip and Alt Text title).
function pictureText(alt, asset, presentation) {
  const named = assetDescriptions(asset, presentation).find(item => typeof item.title === "string" && item.title)?.title;
  const title = named !== alt ? named : undefined;
  return { alt: typeof alt === "string" && alt ? alt : undefined, title: alt ? title : undefined };
}

function writePictureText(picture, text) {
  const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;", "\r": "&#13;", "\n": "&#10;", "\t": "&#9;" };
  const escape = value => value.replace(/[&<>"'\r\n\t]/g, char => escapes[char]);
  return picture.replace(/<p:cNvPr\b([^>]*?)(\/?)>/, (tag, attributes, close) => {
    attributes = attributes.replace(/\sdescr="[^"]*"/, "").replace(/\stitle="[^"]*"/, "");
    return `<p:cNvPr${attributes}${text.alt ? ` descr="${escape(text.alt)}"` : ""}${text.title ? ` title="${escape(text.title)}"` : ""}${close}>`;
  });
}

// RR-105 (#1290): the name of the organization an OPF logo path (`organization.logo`, `organization.1.logo.icon`) belongs to.
function organizationNameAt(presentation, path) {
  const match = /^organization(?:\.(\d+))?\.logo\b/.exec(typeof path === "string" ? path : "");
  if (!match) return undefined;
  const organization = Array.isArray(presentation?.organization) ? presentation.organization[Number(match[1] ?? 0)] : presentation?.organization;
  return typeof organization?.name === "string" ? organization.name : undefined;
}

// The objects that describe a picture, nearest first: the object where it is used, then the `assets` entries its `asset:` references
// lead to. The text written where the picture is used wins, as in the preview: `{ src: "asset:photo", alt: "..." }`.
function assetDescriptions(asset, presentation) {
  const found = [], seen = new Set();
  for (let current = asset; current !== undefined;) {
    if (isPlainObject(current)) found.push(current);
    const source = isPlainObject(current) ? current.src : current;
    if (typeof source !== "string" || !source.startsWith("asset:") || seen.has(source)) break;
    seen.add(source);
    current = presentation.assets?.[source.slice("asset:".length)];
  }
  return found;
}

function assetAlt(asset, presentation) {
  const found = assetDescriptions(asset, presentation);
  for (const key of ["alt", "title", "description"]) {
    const holder = found.find(item => item[key] !== undefined && item[key] !== null);
    if (holder) return holder[key];
  }
  return undefined;
}

function referenceId(reference) {
  if (typeof reference === "string") return reference;
  if (isPlainObject(reference) && typeof reference.id === "string") return reference.id;
  return null;
}

// A solid color or pattern background color is a ColorRef (hex, `var:` variable, color-scheme slot or role), resolved
// as for table fills and run colors. Roles resolve through the color scheme alone: the background cannot depend on itself.
// A background (core's backgroundSettings) that is one color, not a picture, gradient or pattern.
function isSingleColorBackground(value) {
  if (value === undefined || value === null) return true;
  return value.type === 'solid' || value.type === 'theme';
}

// FR-20 (release lead, 2026-12-19): the slide background a chart's text stands on (core ChartSlidePaint), in the colors this export
// writes: a gradient's stops and a pattern's colors (nativeBackgroundFill), a picture with its whole-frame overlay (addImageOverlay).
function slideChartPaint(geometry, slideContext) {
  const image = geometry.backgroundImage;
  if (image) {
    const overlay = image.overlay;
    if (!overlay || overlay.edge) return {kind: 'picture'};
    const {hex, alpha} = imageEffects({}, slideContext).paint(overlay.color, slideContext.colors.text);
    return {kind: 'picture', overlay: {color: `#${hex}`, opacity: alpha * overlay.opacity}};
  }
  const background = slideContext.backgroundDefinition;
  if (!isPlainObject(background)) return undefined;
  const resolve = (entry, fallback) => `#${normalizeHex(resolveBackgroundColorRef(entry, slideContext.colorScheme, slideContext.variables) ?? fallback, normalizeHex(fallback)).slice(0, 6)}`;
  const under = slideContext.roles?.ground ?? `#${normalizeHex(slideContext.colors.background)}`, opacity = background.opacity ?? 1;
  if (background.type === 'gradient') {
    const stops = Array.isArray(background.gradient?.stops) ? background.gradient.stops : [];
    return {kind: 'gradient', stops: stops.map((stop, index) => ({color: resolve(stop.color, `#${normalizeHex(slideContext.colors.background)}`), position: stop.position ?? index / Math.max(1, stops.length - 1)})), opacity, under};
  }
  if (background.type === 'pattern') {
    const pattern = background.pattern ?? {}, back = resolve(pattern.backgroundColor, '#FFFFFF');
    return {kind: 'pattern', colors: nativePatternPreset(pattern.preset) ? [back, resolve(pattern.foregroundColor, `#${normalizeHex(slideContext.colors.text)}`)] : [back], opacity, under};
  }
  return undefined;
}

function resolveBackgroundColorRef(entry, colorScheme, variables = {}) {
  return resolveColorRefValue(entry, {colorScheme, colors: {}, variables});
}

function resolveBackground(value, colorScheme, variables = {}) {
  const fallback = "FFFFFF";
  const reference = entry => normalizeHex(resolveBackgroundColorRef(entry, colorScheme, variables) ?? entry, fallback);
  if (isPlainObject(value)) {
    if (value.type === "solid" && value.color) return reference(value.color);
    if (value.type === "theme" && value.slot) {
      return normalizeHex(colorScheme[value.slot] ?? defaultSlideBackground(colorScheme), fallback);
    }
    // Like the SVG preview, text contrast follows a pattern's background color.
    if (value.type === "pattern") return reference(value.pattern?.backgroundColor ?? "#FFFFFF");
  }
  return normalizeHex(defaultSlideBackground(colorScheme), fallback);
}

function normalizeHex(value, fallback = "000000") {
  if (typeof value !== "string") return fallback.replace(/^#/, "").toUpperCase().slice(0, 6);
  const raw = value.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    return raw.split("").map((char) => char + char).join("").toUpperCase();
  }
  if (/^[0-9a-fA-F]{6,8}$/.test(raw)) {
    return raw.slice(0, 6).toUpperCase();
  }
  return fallback.replace(/^#/, "").toUpperCase().slice(0, 6);
}

// The master, layout and notes master half of the native header/footer (RR-11): placeholders and p:hf on the finished parts.
// Every deck gets them (flags off when no slide uses a type), so Insert > Header & Footer works on a deck with no footer too.
function writeNativeFurnitureMasters(output, context) {
  const size = /<p:sldSz\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/.exec(decodeText(output['ppt/presentation.xml'][0]));
  const defaults = new Map((context.defaultFooterOptions ? defaultFooterParts(context.defaultFooterOptions) ?? [] : []).flatMap(part => {
    const ph = nativePlaceholderForPart(part);
    const geometry = ph && defaultPlaceholderGeometry(part);
    return geometry ? [[ph, geometry]] : [];
  }));
  // RR-102: the master placeholders where core draws each part in the deck's footer; a deck whose footer has a current date gives
  // the master and layout date its field (its pattern and language), so a date turned on in the dialog is OPF's (a deck without
  // one keeps PowerPoint's datetimeFigureOut); the notes pages repeat the slides' footer text and date.
  const options = context.defaultFooterOptions, dateFormat = deckDateFormat(deckFooter(options?.presentation));
  const composed = options ? masterFooterGeometry(options, {staticNumbers: context.staticSlideNumbers, dateFormat}) : undefined;
  // The notes pages repeat what the slides draw: the first slide footer text and date that are PowerPoint placeholders.
  const footerPart = context.nativeParts.get('ftr'), datePart = context.nativeParts.get('dt');
  const liveDate = datePart?.fields?.find(entry => entry.type === 'date');
  const liveField = liveDate ? nativeDateField(liveDate.format ?? DEFAULT_DATE_FORMAT, context.deckLang) : null;
  const dateField = liveField ? {type: liveField.type, ownLang: liveField.lang !== context.deckLang} : undefined;
  const notes = {footer: footerPart?.text, date: datePart && (dateField ? {text: datePart.text, ...dateField} : {text: datePart.text})};
  const info = {used: context.nativePlaceholders.used, first: context.nativePlaceholders.first, names: new Set(context.nativeFurniture.keys()), defaults,
    geometry: composed?.geometry, dateField, notes,
    slideSize: {width: size ? Number(size[1]) : 12192000, height: size ? Number(size[2]) : 6858000}, dateText: nativeDateText(context.hostDate, liveField ? dateFormatOfField(liveField.type, liveField.lang) : undefined)};
  const paths = Object.keys(output);
  try {
    // The placeholders carry the deck's language and direction like every other generated part (partScriptFonts is idempotent).
    const written = (path, bytes) => { output[path] = [context.scriptFonts ? encodeText(partScriptFonts(path, decodeText(bytes), context.scriptFonts, 0)) : bytes, output[path][1]]; };
    writeNativeMasters(paths, path => output[path][0], written, info);
  } catch (error) {
    throw new OPFPptxError('packaging-failed', 'Native header/footer placeholders could not be written.', {cause: errorMessage(error)});
  }
}

async function normalizePptxZip(entries, context) {
  // RR-96: slide colors that are scheme colors become schemeClr first, so every fingerprint of a shape's properties (card frames, picture
  // manifests) records the final XML.
  for (const path of Object.keys(entries)) {
    const match = /^ppt\/slides\/slide(\d+)\.xml$/.exec(path), entry = match && context.slideSchemeColors[Number(match[1]) - 1];
    if (entry) entries[path] = encodeText(followSlideColors(decodeText(entries[path]), Number(match[1]) - 1, context, entries, path));
  }
  attachScrims(entries, context.scrims);
  attachCodeTags(entries, context.codeTags);
  attachMetricTags(entries,context.metricTags,context.metricDescriptions);
  attachCardTags(entries,context.cardTags);
  attachSurfaceTags(entries,context.surfaceTags);
  attachMediaTags(entries,context.mediaTags);
  attachHeadingTags(entries,context.headingTags);
  attachPlainTextTags(entries,context.plainTextTags);
  attachTimelineTags(entries,context.timelineTags);
  attachImageCalloutTags(entries,context.imageCalloutTags);
  attachChartMarkTags(entries,context.chartMarkTags);
  attachReferenceTags(entries,context.referenceTags);
  attachStepTags(entries,context.stepTags);
  // SH-09: the trapezoids' adjustments, the arrangement shapes' tags, then each tagged SmartArt placeholder becomes its frame and parts.
  writeArrangementAdjustments(entries,context.arrangementTags);
  attachArrangementTags(entries,context.arrangementTags,context.smartArtTags);
  try{attachSmartArt(entries,context.smartArt);}catch(error){throw new OPFPptxError('packaging-failed',`SmartArt parts could not be attached: ${errorMessage(error)}`);}
  attachIconTags(entries,context.iconTags);
  attachNumberChipTags(entries,context.numberChipTags);
  attachTitleRuleTags(entries,context.titleRuleTags);
  attachBlockRuleTags(entries,context.blockRuleTags);
  attachQuoteTags(entries,context.quoteTags);
  attachAnnotationTags(entries,context);
  attachFurnitureFields(entries,context.furnitureFields);
  attachFurnitureTags(entries,context.furnitureTags,context.furnitureManifests);
  // opf#1865: native videos, timers and transitions.
  // opf#250: an animation names the outermost object, so the slides that have one are grouped first; the others when their part is finished.
  context.groupedSlides = new Set();
  const revealing = slideReveals(entries, context);
  for (const [index, steps] of revealing.entries()) {
    if (!steps.length) continue;
    const path = `ppt/slides/slide${index + 1}.xml`, apart = new Set(steps.flatMap(({targets}) => targets.filter(({chart}) => chart && chart !== 'frame').map(({object}) => object.name)));
    entries[path] = encodeText(groupSlideObjects(decodeText(entries[path]), context, apart));
    context.groupedSlides.add(path);
  }
  const {names: modelNames, arrivals} = planModelMoves(context.models);
  const comingApart = [...context.models].filter(([, model]) => model.live && model.apart).map(([name, model]) => [name, {milliseconds: Math.round(model.file.apartSeconds * 1000), animation: model.file.apartIndex, click: model.click, labels: model.labels}]);
  writePlayback(entries, {clips: context.clips, models: new Map(comingApart), slides: slidePlayback(context.playback, context.clips).map((slide, index) => ({...slide, morph: arrivals.has(index)})), reveals: slideReveals(entries, context), rtl: context.direction === 'rtl'});
  for (const [index, slide] of (context.documentProvenance?.slides ?? []).entries()) {
    const signature = clickSignature(decodeText(entries[`ppt/slides/slide${index + 1}.xml`]));
    if (signature) slide.clicks = signature;
  }
  // RR-11: the recorded footer shapes become PowerPoint's date, footer and slide-number placeholders.
  context.nativePlaceholders = attachNativePlaceholders(entries,context.nativeFurniture,context.nativeFurnitureBands,context.footerText);
  // The "Image unavailable" panel of an unresolved logo: identity only, so import does not read it as content.
  attachTextTags(entries,context.logoPlaceholderTags,LOGO_TAG,'opfLogoPlaceholder','logo placeholder');
  // opf-pptx#221: the image block of an unavailable-image placeholder, on its panel (full provenance).
  attachTextTags(entries,currentTags(context.imagePlaceholderTags),IMAGE_PLACEHOLDER_TAG,'opfImagePlaceholder','image placeholder');
  // OPF 0.41: the chart parts whose series have a trendline of their own.
  const trended=new Set();
  for(const [part,bytes]of Object.entries(entries)){
    if(!/^ppt\/slides\/slide\d+\.xml$/.test(part))continue;
    const relationships=parseRelationships(entries,part);
    for(const [frame]of decodeText(bytes).matchAll(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g)){
      const name=frame.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1];
      if(!context.chartHeadings.has(name))continue;
      const id=frame.match(/<c:chart\b[^>]*\br:id="([^"]+)"/)?.[1],chartPart=relationships.get(id)?.path;
      if(!chartPart)throw new OPFPptxError('packaging-failed','Generated chart relationship is missing.');
      const {heading,labelColor,markLabelColor,labelBackground,spec,textSize,layerLayout}=context.chartHeadings.get(name);
      // 0.38: a sunburst's level columns are named in the workbook's header row too (the category column's name in A1, each level's after it).
      const {levelHeadings}=context.chartHeadings.get(name);
      if(levelHeadings)levelHeadings.forEach((text,level)=>writeChartCategoryHeading(entries,chartPart,text,level));
      else if(heading!==undefined)writeChartCategoryHeading(entries,chartPart,heading);
      // LH-81: the header caption, legend and plot area at the positions core gave them.
      if(layerLayout)entries[chartPart]=encodeText(applyChartLayerLayout(decodeText(entries[chartPart]),layerLayout));
      entries[chartPart]=encodeText(omitEmptyNumberPoints(applyDoughnutRings(applyChartConstruct(decodeText(entries[chartPart]),spec,context.chartHeadings.get(name)),context.chartHeadings.get(name).rings)));
      // OPF 0.40: the hole, the first slice's angle and the pulled slices (src/chart-form.js). The rounded bars follow in the finished part.
      const {slices,rounded,labelStyle,ringPlaces}=context.chartHeadings.get(name);
      if(slices)entries[chartPart]=encodeText(applySliceForm(decodeText(entries[chartPart]),slices));
      if(rounded)context.roundedBars.set(chartPart,rounded);
      // 0.38: a stock chart's line group becomes its c:stockChart (src/chart-stock.js).
      const {stock}=context.chartHeadings.get(name);
      if(stock)entries[chartPart]=encodeText(applyStockConstruct(decodeText(entries[chartPart]),stock));
      const highlight=context.chartHeadings.get(name).highlight;
      if(highlight){
        try{entries[chartPart]=encodeText(applyChartHighlight(decodeText(entries[chartPart]),highlight));}
        catch(error){throw new OPFPptxError('packaging-failed',`Chart highlight could not be written: ${errorMessage(error)}`);}
      }else{
        // RR-89: series that keep a theme accent (or a chart.colors scheme slot) are written as theme colors.
        const {palette,paletteSchemes,circular,colorBy,pictogram,radial}=context.chartHeadings.get(name),points=(pictogram??radial)?.points;
        if(points)entries[chartPart]=encodeText(pictogramPoints(decodeText(entries[chartPart]),points));
        // FR-20: a chart colored by category says so (c:varyColors), and each bar's c:dPt takes its palette color's theme color.
        if(colorBy)entries[chartPart]=encodeText(decodeText(entries[chartPart]).replace(/(<c:barChart>[\s\S]*?)<c:varyColors val="0"\/>/,'$1<c:varyColors val="1"/>'));
        if(paletteSchemes)entries[chartPart]=encodeText(applyChartSchemeColors(decodeText(entries[chartPart]),palette,paletteSchemes,{circular:circular||colorBy==='category'}));
        // FR-20 (E5): a series color with alpha keeps it (a transparent series stays invisible).
        const {paletteAlphas}=context.chartHeadings.get(name);
        if(paletteAlphas)entries[chartPart]=encodeText(applyChartSeriesAlpha(decodeText(entries[chartPart]),palette,paletteAlphas,{byPoint:circular||colorBy==='category'}));
      }
      // The package writer hardcodes a black fallback in pie/doughnut label properties.
      // Normalize only our generated chart text styles; point/series fills stay intact.
      entries[chartPart]=encodeText(decodeText(entries[chartPart]).replace(/<c:txPr>[\s\S]*?<\/c:txPr>/g,properties=>properties.replace(/<a:solidFill>[\s\S]*?<\/a:solidFill>/g,()=>`<a:solidFill><a:srgbClr val="${labelColor}"/></a:solidFill>`)));
      entries[chartPart]=encodeText(applyChartTextSize(decodeText(entries[chartPart]),textSize));
      // 0.38: a bubble chart's fills at the chart designer's opacity, after the highlight and theme colors (src/chart-xy.js).
      if(spec?.bubble)entries[chartPart]=encodeText(applyBubbleOpacity(decodeText(entries[chartPart]),highlight));
      if(spec?.radarStyle==='filled')entries[chartPart]=encodeText(applyFilledRadarOpacity(decodeText(entries[chartPart])));
      // RR-35: data labels last, so their own text colors (contrast inside a mark) are not normalized away.
      const {options:chartOptions,kind:optionKind,pointCount}=context.chartHeadings.get(name);
      // LH-92: a pie drawn as nested rings (LH-60) labels inside its rings, as a doughnut does: no c:dLblPos (a doughnut has none) and the
      // color that contrasts with each slice, as the preview draws them.
      const ringed=optionKind==='pie'&&/<c:doughnutChart>/.test(decodeText(entries[chartPart]));
      // 0.38: a bubble chart's or connected scatter's labels name their points (src/chart-xy.js); every other chart keeps applyDataLabels.
      const {xy}=context.chartHeadings.get(name);
      if(xy&&chartOptions?.dataLabels)entries[chartPart]=encodeText(applyPointNameLabels(decodeText(entries[chartPart]),{...xy,labels:chartOptions.dataLabels,labelColor:markLabelColor,size:textSize,font:context.chartFonts.get(name)?.body??'Arial',plan:highlight,labeled:context.chartHeadings.get(name).labeled,moved:context.chartHeadings.get(name).movedLabels,surface:context.chartHeadings.get(name).labelSurface,...(spec?.bubble?{sizes:xy.sizes}:{})}));
      else if(chartOptions?.dataLabels)entries[chartPart]=encodeText(applyDataLabels(decodeText(entries[chartPart]),{ringPlaces,areaLabels:context.chartHeadings.get(name).areaLabels,comboLabels:context.chartHeadings.get(name).comboLabels,moved:context.chartHeadings.get(name).movedLabels,surface:context.chartHeadings.get(name).labelSurface,resolved:ringed?{...chartOptions,dataLabels:{...chartOptions.dataLabels,position:null}}:chartOptions,kind:ringed?'doughnut':optionKind,palette:context.chartHeadings.get(name).seenFills??context.chartPalettes.get(name),labelColor:markLabelColor,background:labelBackground,font:context.chartFonts.get(name)?.body??'Arial',textSize,pointCount,highlight:context.chartHeadings.get(name).seenPoints?{pointFills:context.chartHeadings.get(name).seenPoints}:highlight}));
      // 0.38: a plain scatter's dataLabels.marks 'highlighted': the labels of the points the highlight does not name are deleted (src/chart-xy.js).
      if(!xy&&chartOptions?.dataLabels&&context.chartHeadings.get(name).labeled)entries[chartPart]=encodeText(deleteUnmarkedLabels(decodeText(entries[chartPart]),{labeled:context.chartHeadings.get(name).labeled,points:pointCount}));
      // LH-109: the segment values that do not fit their segments are hidden, point by point.
      const {stackValues}=context.chartHeadings.get(name);
      if(stackValues&&chartOptions?.dataLabels)entries[chartPart]=encodeText(applyStackValueDeletes(decodeText(entries[chartPart]),stackValues));
      // LH-125: an edge-to-edge stacked area: its categories stand on the tick marks, the first and last on the plot's edges.
      if(context.chartHeadings.get(name).stackEdge)entries[chartPart]=encodeText(decodeText(entries[chartPart]).replace(/<c:crossBetween val="between"\/>/g,'<c:crossBetween val="midCat"/>'));
      // LH-92: each ring of a nested-ring doughnut names its series on the slice core chose, after the data labels it may join.
      const {ringNames,palette:slicePalette}=context.chartHeadings.get(name);
      if(ringNames)entries[chartPart]=encodeText(applyRingLabels(decodeText(entries[chartPart]),ringNames,{labels:chartOptions?.dataLabels,fills:series=>highlight?.pointFills(series)??Array.from({length:pointCount},(_,row)=>slicePalette[row%slicePalette.length]),labelColor:markLabelColor,background:labelBackground,size:textSize,font:context.chartFonts.get(name)?.body??'Arial'}));
      if(labelStyle)entries[chartPart]=encodeText(applyLabelStyle(decodeText(entries[chartPart]),labelStyle,textSize));
      // OPF 0.40: the labels of single series in their own look.
      const {seriesLabels,chartStyle}=context.chartHeadings.get(name);
      if(seriesLabels)entries[chartPart]=encodeText(applySeriesLabels(decodeText(entries[chartPart]),seriesLabels,(block,style)=>applyLabelStyle(block,style,textSize)));
      // LH-105: the series names at the line ends and the category names on the slices, in place of a legend (src/chart-direct-labels.js).
      const {endLabels,sliceLabels}=context.chartHeadings.get(name);
      if(endLabels)entries[chartPart]=encodeText(applyEndLabels(decodeText(entries[chartPart]),{...endLabels,size:textSize,font:context.chartFonts.get(name)?.body??'Arial'}));
      if(sliceLabels)entries[chartPart]=encodeText(applySliceLabels(decodeText(entries[chartPart]),{labels:sliceLabels.labels,fills:highlight?.pointFills(0)??Array.from({length:pointCount},(_,row)=>slicePalette[row%slicePalette.length]),labelColor:markLabelColor,background:labelBackground,size:textSize,font:context.chartFonts.get(name)?.body??'Arial'}));
      // RR-54: the columns' number formats, after the labels: caches, label and value-axis formats, then the workbook cells.
      let numberFormats=context.chartHeadings.get(name).numberFormats;
      const nativeReferences=context.chartHeadings.get(name).references?.lines.filter(l=>l.native)??[];
      // FR-07: the reference helpers' series follow the data series and precede the band series (the writer's order).
      const dataSeries=context.chartHeadings.get(name).references?.primaryCount??numberFormats?.series.length;
      if(numberFormats&&nativeReferences.length)numberFormats={...numberFormats,series:[...numberFormats.series.slice(0,dataSeries),...['value','secondary'].flatMap(axis=>nativeReferences.filter(l=>l.axis===axis).map(()=>axis==='secondary'?numberFormats.secondaryAxis??'General':numberFormats.axis??'General')),...numberFormats.series.slice(dataSeries)]};
      if(numberFormats){
        entries[chartPart]=encodeText(applyChartNumberFormats(decodeText(entries[chartPart]),numberFormats));
        try{writeChartWorkbookFormats(entries,chartPart,numericRanges(decodeText(entries[chartPart]),numberFormats));}
        catch(error){throw new OPFPptxError('packaging-failed',`Chart workbook number formats could not be written: ${errorMessage(error)}`);}
      }
      // 0.38: the error bars and the offset layer, after every other rewrite of the series by position (src/chart-error-bars.js).
      const {errorBars,offset}=context.chartHeadings.get(name);
      const {pictogram,icons,radial}=context.chartHeadings.get(name);
      if(radial){entries[chartPart]=encodeText(applyRadialRings(decodeText(entries[chartPart]),radial));writeChartWorkbookFormulas(entries,chartPart,radialFormulas(radial.values,radial.full));}
      if(pictogram){entries[chartPart]=encodeText(applyPictogramSeries(decodeText(entries[chartPart]),pictogram));context.pictograms.set(chartPart,icons);}
      if(chartStyle)entries[chartPart]=encodeText(applyChartStyle(decodeText(entries[chartPart]),chartStyle));
      if(chartStyle?.series?.some(style=>style?.trendline))trended.add(chartPart);
      if(errorBars)entries[chartPart]=encodeText(applyChartErrorBars(decodeText(entries[chartPart]),errorBars));
      if(offset)entries[chartPart]=encodeText(applyChartOffset(decodeText(entries[chartPart]),{labels:Boolean(chartOptions?.dataLabels)}));
    }
  }
  // A helper's label is written in its slide's language (the script-font plan's; en-US without one).
  const referenceLabelLanguage=part=>{const plan=context.scriptFonts;return (plan?.slides?.[Number(/slide(\d+)\.xml$/.exec(part)[1])-1]??plan?.deck)?.lang??'en-US';};
  for(const [part,bytes]of Object.entries(entries)){
    if(!/^ppt\/slides\/slide\d+\.xml$/.test(part))continue;const rels=parseRelationships(entries,part);
    for(const [frame]of decodeText(bytes).matchAll(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g)){
      const name=/<p:cNvPr\b[^>]*\bname="([^"]+)"/.exec(frame)?.[1],info=context.chartHeadings.get(name)?.references;
      if(!info)continue;const id=/<c:chart\b[^>]*\br:id="([^"]+)"/.exec(frame)?.[1],p=rels.get(id)?.path;
      if(!p||!entries[p])throw Error('Generated reference chart is missing.');entries[p]=encodeText(applyReferenceSeries(decodeText(entries[p]),info,{lang:referenceLabelLanguage(part),frame:new XMLParser({ignoreAttributes:false,attributeNamePrefix:"",parseTagValue:false,trimValues:false}).parse(frame)["p:graphicFrame"],shapes:asArray(parseRequiredXml(entries,part)?.["p:sld"]?.["p:cSld"]?.["p:spTree"]?.["p:sp"])}));
    }
  }
  // FR-07: the band group (drawn first, on deleted axes fixed to the value axis's span) and a bullet chart's target scatter, after every
  // other rewrite of the chart's series (src/chart-bands.js).
  for(const [part,bytes]of Object.entries(entries)){
    if(!/^ppt\/slides\/slide\d+\.xml$/.test(part))continue;const rels=parseRelationships(entries,part);
    for(const [frame]of decodeText(bytes).matchAll(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g)){
      const name=/<p:cNvPr\b[^>]*\bname="([^"]+)"/.exec(frame)?.[1],heading=context.chartHeadings.get(name);
      if(!heading?.bands&&!heading?.bullet)continue;const id=/<c:chart\b[^>]*\br:id="([^"]+)"/.exec(frame)?.[1],p=rels.get(id)?.path;
      if(!p||!entries[p])throw new OPFPptxError('packaging-failed','Generated band chart is missing.');
      try{
        let xml=decodeText(entries[p]);
        if(heading.bands)xml=applyChartBands(xml,heading.bands);
        if(heading.bullet)xml=applyBulletTarget(xml,heading.bullet);
        entries[p]=encodeText(xml);
      }catch(error){throw new OPFPptxError('packaging-failed',`Chart bands could not be written: ${errorMessage(error)}`);}
    }
  }
  // opf-pptx#175: after every chart rewrite, each classic series in its CT_*Ser sequence (src/chart-order.js). opf#1415: every data label
  // on one line, as the preview draws it (chart-options.js noWrapDataLabels).
  for(const part of Object.keys(entries)){
    if(!/^ppt\/charts\/chart\d+\.xml$/.test(part))continue;
    const xml=decodeText(entries[part]),read=orderChartSeries(markLoneLinePoints(noWrapDataLabels(xml))),ordered=trended.has(part)?withoutTrendlineEntries(read):read;
    if(ordered!==xml)entries[part]=encodeText(ordered);
  }
  applyChartFonts(entries,context.chartFonts,parseRelationships);
  // LH-81: the package writer copies a chart title onto its frame's cNvPr as the alt-text title; the header caption is the chart's own text, not
  // the frame's alt text, so the frame keeps only its name and descr (FA-09).
  for (const [part, bytes] of Object.entries(entries)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(part)) continue;
    const xml = decodeText(bytes), next = xml.replace(/(<p:cNvPr\b[^>]*?\bname="([^"]+)"[^>]*?)\s+title="[^"]*"/g, (match, head, name) => context.chartHeadings.get(name)?.layerLayout?.title ? head : match);
    if (next !== xml) entries[part] = encodeText(next);
  }
  if (context.frameAlts.size) for (const [part, bytes] of Object.entries(entries)) if (/^ppt\/slides\/slide\d+\.xml$/.test(part)) { const xml = decodeText(bytes), next = applyFrameAlt(xml, context.frameAlts); if (next !== xml) entries[part] = encodeText(next); }
  // Chartex charts: the native cx:chartSpace part, its style parts and the mc:AlternateContent frame. RR-105: the mc:Fallback is the chart's
  // fallback picture and the classic chart above is removed (its workbook stays, the chartex part's); without a picture the classic chart is the fallback.
  try {
    attachChartexParts(entries, context.chartex, parseRelationships);
  } catch (error) {
    throw new OPFPptxError('packaging-failed', `Chartex chart parts could not be attached: ${errorMessage(error)}`);
  }
  applyPitchFamilies(entries,context.fontPitch);
  // Native PowerPoint sections (p14:sectionLst) from slide `section` labels, written whatever the provenance option.
  if (context.sections.some(section => section !== undefined)) {
    try { entries['ppt/presentation.xml'] = encodeText(writeSectionList(decodeText(entries['ppt/presentation.xml']), context.sections)); }
    catch (error) { throw new OPFPptxError('packaging-failed', 'Section list could not be written.', {cause: errorMessage(error)}); }
  }
  const imageSources = new Map();
  for (const [part, bytes] of Object.entries(entries)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(part)) continue;
    const relationships = parseRelationships(entries, part);
    for (const [picture] of decodeText(bytes).matchAll(/<p:pic>[\s\S]*?<\/p:pic>/g)) {
      const name = picture.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1];
      const placement = context.images.get(name) ?? context.quotePhotos.get(name) ?? (name === watermarkName() ? context.watermarks.get(part) : name === logoName() ? context.logos.get(part) : undefined);
      const id = picture.match(/<a:blip\b[^>]*r:embed="([^"]+)"/)?.[1];
      if (placement) imageSources.set(relationships.get(id)?.path, placement.path);
    }
    const background = context.backgroundFills.get(part)?.image;
    const backgroundId = background && decodeText(bytes).match(/<p:bg>[\s\S]*?<a:blip\b[^>]*r:embed="([^"]+)"/)?.[1];
    if (backgroundId) imageSources.set(relationships.get(backgroundId)?.path, background.path);
  }
  // SVG pictures: the media part, its relationship and the asvg:svgBlip extension beside the PNG fallback blip. Fitting then
  // uses the SVG's own proportions (the fallback raster only approximates them at integer pixels).
  // SH-07: each diagram written as shapes replaces the rectangle that stood in for it (before the diagram tags are attached).
  if (context.diagramGroups.size) for (const [part, bytes] of Object.entries(entries)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(part)) continue;
    const xml = decodeText(bytes), next = writeDiagramGroups(xml, context.diagramGroups);
    if (next !== xml) entries[part] = encodeText(next);
  }
  const svgSizes = attachSvgPictures(entries, context.svgPictures);
  // SH-16: each SmartArt fallback picture takes its frame's name, id and outline, and its OPF_SMARTART_V1 record in full provenance.
  try {
    attachSmartArtFallbacks(entries, context.smartArt, parseRelationships);
  } catch (error) {
    throw new OPFPptxError("packaging-failed", `SmartArt fallback pictures could not be attached: ${errorMessage(error)}`);
  }
  // RR-105: each chartex fallback picture takes its frame's name, alt text and transform (and keeps its own id).
  try {
    attachChartexFallbacks(entries, context.chartex);
  } catch (error) {
    throw new OPFPptxError("packaging-failed", `Chartex fallback pictures could not be attached: ${errorMessage(error)}`);
  }
  // Diagram pictures and placeholders carry OPF_DIAGRAM_V1 in full provenance (src/diagram-provenance.js): the picture's manifest
  // binds its geometry, blip fill and SVG part, so an edited or replaced picture imports as an ordinary picture.
  try {
    tagDiagrams(entries, context.diagramTags, parseRelationships);
  } catch (error) {
    throw new OPFPptxError("packaging-failed", `Diagram tags could not be attached: ${errorMessage(error)}`);
  }
  const imageMetadata = new Map();
  for (const [part, bytes] of Object.entries(entries)) {
    if (!part.startsWith('ppt/media/')) continue;
    let metadata = rasterMetadata(bytes);
    if (metadata && svgSizes.has(part)) metadata = {...metadata, ...svgSizes.get(part)};
    if (metadata?.mediaType === 'image/webp' && context.imageFormat === 'compatible') {
      // LH-29: the compatible PNG of an animated WebP (VP8X chunk with the animation flag) is its first frame.
      if (bytes.length > 20 && decodeText(bytes.subarray(12, 16)) === 'VP8X' && (bytes[20] & 0x02))
        context.reportDiagnostic?.({code: 'export-lossy', feature: 'image-animation', path: imageSources.get(part) ?? part, message: 'An animated WebP image exports as a still PNG of its first frame (images: compatible); export with images: preserve (--images preserve) to keep the animation for viewers that play WebP.'});
      try {
        if (metadata.width * metadata.height > 40_000_000) throw new Error('Image dimensions exceed the 40 megapixel conversion limit.');
        const png = await webpToPng(bytes, context.svgRasterizer?.webpToPng);
        metadata = rasterMetadata(png);
        if (metadata?.mediaType !== 'image/png') throw new Error('The local decoder did not return a PNG.');
        entries[part] = png;
      } catch (error) {
        throw new OPFPptxError('image-conversion-failed', 'WebP could not be converted to a compatible PNG.', {path: imageSources.get(part) ?? part, cause: errorMessage(error)});
      }
    }
    imageMetadata.set(part, metadata);
  }
  // SH-02: a shape block's click link (a:hlinkClick in its p:cNvPr, with its slide's external hyperlink relationship).
  linkShapeBlocks(entries, context.shapeBlocks, {decode: decodeText, encode: encodeText});
  // opf#1415: so is a text box whose whole text is one link.
  linkShapeBlocks(entries, context.linkedTextShapes, {decode: decodeText, encode: encodeText});
  // Image pictures need the embedded dimensions (core's fitImage crops and pads them); document provenance (FF-32)
  // later records the placed frames as slide geometry evidence.
  try {
    placeImages(entries, context.images, context.imageOverlays, {
      metadataFor: (part, id) => imageMetadata.get(parseRelationships(entries, part).get(id)?.path), fitImage,
      finish: (part, xml) => { const slide = /^ppt\/slides\/slide(\d+)\.xml$/.exec(part); return slide ? followSlideColors(xml, Number(slide[1]) - 1, context, entries, part) : xml; },
      // The key of the bytes the package finally holds: the picture's orientation is normalized when the parts are written.
      mediaKeyFor: (part, id) => { const target = parseRelationships(entries, part).get(id)?.path, bytes = entries[target]; return bytes ? mediaKey(imageMetadata.get(target) ? normalizeImageOrientation(bytes, imageMetadata.get(target)) : bytes) : undefined; },
      fail: path => { throw new OPFPptxError("unsupported-image-dimensions", "Image fitting requires readable PNG, JPEG, GIF or WebP dimensions. Supply a supported raster image through imageResolver.", { path }); }
    });
  } catch (error) {
    if (error instanceof OPFPptxError) throw error;
    throw new OPFPptxError("packaging-failed", `Image pictures could not be placed: ${errorMessage(error)}`);
  }
  // FR-08: the embeds' pictures and card panels carry OPF_EMBED_V1 in full provenance: the link and the picture's media key (or the card's title text) are its evidence.
  try {
    const mediaKeyFor = (part, id) => { const target = parseRelationships(entries, part).get(id)?.path, bytes = entries[target]; return bytes ? mediaKey(imageMetadata.get(target) ? normalizeImageOrientation(bytes, imageMetadata.get(target)) : bytes) : undefined; };
    tagEmbeds(entries, context.embedTags, {relationshipsOf: parseRelationships, mediaKeyFor});
    // opf#1865: a clip's picture carries the authored block and the keys of its two files.
    tagClips(entries, context.clipTags, mediaKeyFor);
    tagModels(entries, context.modelTags, mediaKeyFor);
  } catch (error) {
    throw new OPFPptxError("packaging-failed", `Embed tags could not be attached: ${errorMessage(error)}`);
  }
  tagTextWatermarks(entries, context.textWatermarks);
  placeWatermarks(entries, context.watermarks, (part, id) => imageMetadata.get(parseRelationships(entries, part).get(id)?.path), path => {
    throw new OPFPptxError("unsupported-image-dimensions", "Image fitting requires readable PNG, JPEG, GIF or WebP dimensions. Supply a supported raster image through imageResolver.", { path });
  });
  placeLogos(entries, context.logos, (part, id) => imageMetadata.get(parseRelationships(entries, part).get(id)?.path), path => {
    throw new OPFPptxError("unsupported-image-dimensions", "Image fitting requires readable PNG, JPEG, GIF or WebP dimensions. Supply a supported raster image through imageResolver.", { path });
  });
  if (modelNames.size) {
    writeModels(entries, context.models, modelNames);
    for (const drawn of context.drawnObjects) for (const object of drawn) object.names = object.names.map(name => modelNames.get(name) ?? name);
  }
  // A picture repeated across slides embeds once (after fitting, which needs each slide's own relationship).
  dedupeMedia(entries, imageMetadata, resolveRelationshipTarget);
  masterPictureBackground(entries, context, imageMetadata);
  // The media keys of the logo-reference pictures, now that the package holds its final media (src/furniture-provenance.js).
  stampFurnitureImageKeys(entries, context.furnitureManifests, context.furnitureImages, parseRelationships);
  // Charts and notes follow the language and fonts of the slide they belong to.
  context.partSlides = new Map();
  context.styleSlides = new Map();
  // DD-31: the chartex parts and their chart style parts, whose scheme colors writeChartexSchemeColors writes.
  context.chartexParts = new Set();
  context.funnelParts = new Set();
  context.diagramParts = new Map();
  for (const part of Object.keys(entries)) {
    const slide = /^ppt\/slides\/slide(\d+)\.xml$/.exec(part);
    if (!slide) continue;
    context.partSlides.set(part, Number(slide[1]) - 1);
    for (const relationship of parseRelationships(entries, part).values()) {
      if (/\/(?:chart|chartEx|notesSlide)$/.test(relationship.type)) context.partSlides.set(relationship.path, Number(slide[1]) - 1);
      if (/\/diagram(?:Data|Colors|Drawing)$/.test(relationship.type)) context.diagramParts.set(relationship.path, Number(slide[1]) - 1);
      // The chart style and color style parts of a native chart take the scheme colors of their slide.
      if (/\/(?:chart|chartEx)$/.test(relationship.type) && entries[relationship.path]) {
        const chartex = /\/chartEx$/.test(relationship.type);
        const funnel = chartex && /layoutId="funnel"/.test(decodeText(entries[relationship.path]));
        if (chartex) context.chartexParts.add(relationship.path);
        if (funnel) context.funnelParts.add(relationship.path);
        for (const related of parseRelationships(entries, relationship.path).values()) if (/\/chartStyle$/.test(related.type)) {
          context.styleSlides.set(related.path, Number(slide[1]) - 1);
          if (chartex) context.chartexParts.add(related.path);
          if (funnel) context.funnelParts.add(related.path);
        }
      }
    }
  }
  // LH-106: a chart on a slide whose language has digits of its own draws them (numeral-shape prefixes, src/numeral-shapes.js).
  applyNumeralShapes(entries, context.partSlides, index => context.scriptFonts?.slides?.[index]?.bcp47 ?? context.scriptFonts?.deck?.bcp47);
  const output = {};
  // The host may transform assets or supply a filename/MIME hint that no
  // longer matches its bytes. Native package metadata must describe the bytes.
  const mediaRenames = new Map();
  for (const [path, metadata] of imageMetadata) {
    if (!metadata) continue;
    const extension = metadata.mediaType.slice('image/'.length);
    const currentExtension = path.split('.').at(-1).toLowerCase();
    if (currentExtension === extension || (extension === 'jpeg' && currentExtension === 'jpg')) continue;
    const target = path.replace(/\.[^/.]+$/, `.${extension}`);
    if (target !== path && Object.hasOwn(entries, target)) throw new OPFPptxError('packaging-failed', 'Normalized image paths collide.', {path, target});
    mediaRenames.set(path, target);
  }
  // opf#1434: the locks of the deck, its slides and its blocks.
  if (hasLocks(context.playback.presentation)) writeLocks(entries, context.playback.presentation, context.drawnObjects);
  try { writeComments(entries, context.comments, {drawn: context.drawnObjects}); }
  catch (error) { throw new OPFPptxError('packaging-failed', 'Comments could not be written.', {cause: errorMessage(error)}); }
  for (const path of Object.keys(entries).sort()) {
    const bytes = normalizePartBytes(path, entries[path], context, mediaRenames, entries, imageMetadata);
    output[mediaRenames.get(path) ?? path] = [bytes, {
      level: context.compressionLevel,
      mtime: context.zipDate
    }];
  }

  writeNativeFurnitureMasters(output, context);
  giveNotesMastersOwnThemes(output);
  // opf-pptx#168: one slide master and theme per script profile, so each slide's own East Asian / complex-script fonts
  // reach PowerPoint through its master's theme (runs name none, FF-05). One profile: no change.
  if (context.scriptFonts && output['ppt/theme/theme1.xml']) {
    const slideThemes = planSlideThemes(context.scriptFonts, decodeText(output['ppt/theme/theme1.xml'][0]));
    try {
      giveSlidesScriptMasters(output, slideThemes);
    } catch (error) {
      throw new OPFPptxError('packaging-failed', 'Slide masters for per-slide script fonts could not be written.', {cause: errorMessage(error)});
    }
    reportPerSlideNotesScriptFonts(context.scriptFonts, slideThemes);
  }
  // RR-81: one native slide layout per 0.19 template the slides use, under each slide's master, and the objects bound to its
  // placeholders (src/template-layouts.js). Before RR-72, which copies a slide's own layout for a furniture variant.
  if (context.templateSlides.some(Boolean) || context.deckTemplates?.length || context.automaticSlides.some(Boolean)) {
    try {
      writeTemplateLayouts(output, context.templateSlides, context.deckTemplates ?? [], context.placeholderBindings,
        (path, xml) => context.scriptFonts ? partScriptFonts(path, xml, context.scriptFonts, 0) : xml, {records: context.provenanceMode === 'full', automaticSlides: context.automaticSlides, masterColorMap: context.clrMap});
    } catch (error) {
      throw new OPFPptxError('packaging-failed', 'Native slide layouts for the layout templates could not be written.', {cause: errorMessage(error)});
    }
  }
  // RR-72: furniture drawn the same on several slides moves to the slide master or a layout (src/master-furniture.js).
  try {
    liftMasterFurniture(output, context.furnitureParts, diagnostic => context.reportDiagnostic?.(diagnostic));
  } catch (error) {
    throw new OPFPptxError('packaging-failed', 'Header and footer furniture could not be written to the slide master and layouts.', {cause: errorMessage(error)});
  }
  // RR-105 (#1290): user-facing layout names (Home > Layout) once every layout exists; identity stays in the layout tags (src/layout-names.js).
  nameLayouts(output);
  // LH-28: safe mode names the Office-safe family wherever a Latin text family is written (runs, bullets, the themes, charts),
  // after every other part rewrite and before the "Fonts Used" list is read from the parts.
  if (context.safeTypeface) {
    const latinFallback = {ea: context.scriptFonts?.deck?.sources?.eastAsian === 'latin', cs: context.scriptFonts?.deck?.sources?.complexScript === 'latin'};
    for (const path of Object.keys(output)) {
      if (!/^ppt\/.*\.xml$/.test(path)) continue;
      const xml = decodeText(output[path][0]), next = writeSafeTypefaces(xml, context.safeTypeface, {latinFallback});
      if (next !== xml) output[path] = [encodeText(next), output[path][1]];
    }
    // Composition already measured and named most families as their safe family; the pass above caught the rest. Each
    // authored family that was replaced is reported once (generic CSS families are engine defaults, not authored).
    for (const [family, safe] of [...context.safeTypeface.replaced].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) context.reportDiagnostic?.({code: 'typeface-replaced', path: '', family, replacement: safe,
      message: sameMetrics(family, safe)
        ? `${family} is written as ${safe}, which has the same character widths, so the text wraps as in the preview.`
        : `${family} is written as ${safe}, an Office-safe family on every Windows and macOS machine; the text was laid out with ${safe}'s widths, so its line breaks can differ from the preview drawn in ${family}.`});
  }
  // A slide or layout background that repeats the master's is left out, so a background style applied to the whole deck shows on every slide.
  // Before the text records, which take in the backgrounds a slide's text stands on.
  inheritPlainBackgrounds(Object.keys(output), {read: path => decodeText(output[path][0]), write: (path, xml) => { output[path] = [encodeText(xml), output[path][1]]; },
    related: (path, type) => [...parseRelationships({[relationshipsPathForPart(path)]: output[relationshipsPathForPart(path)]?.[0]}, path).values()].find(entry => entry.type.endsWith(`/${type}`))?.path});
  for (const path of Object.keys(output)) {
    const match = /^ppt\/slides\/slide(\d+)\.xml$/.exec(path);
    if (!match) continue;
    const xml = decodeText(output[path][0]), slots = context.nativeLatinSlots.write(xml, Number(match[1])-1), next = context.nativeTextFragments.write(slots,Number(match[1])-1,context.nativeLatinSlots.groups);
    if (next !== xml) output[path] = [encodeText(next), output[path][1]];
  }
  if(context.nativeScalarFragments.hasPlans){const scalarParts=Object.fromEntries(Object.entries(output).map(([path,[bytes]])=>[path,bytes]));context.nativeScalarFragments.write(scalarParts,context.nativeLatinSlots.groups);for(const [path,bytes]of Object.entries(scalarParts))if(output[path]?.[0]!==bytes)output[path]=[bytes,{level:context.compressionLevel,mtime:context.zipDate}];}
  // RR-105 (opf#1293): a run in its theme's heading or body family names the theme font, after every pass that writes or reads a family
  // by name (safe typefaces, script slots, fragments) and before "Fonts Used" and the proofing records read the final parts. The shapes
  // whose exact run properties those records fingerprint keep their names.
  const unescapeName = name => String(name).replace(/&(amp|lt|gt|quot|apos);/g, (_, entity) => ({amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"}[entity]));
  writeThemeFontReferences(output, {owned: new Set([...context.nativeLatinSlots.groups.keys(), ...context.nativeTextFragments.records.keys(), ...context.nativeScalarFragments.committedNames].map(unescapeName))});
  finalizeFontsUsed(output);
  // Structural proofing records are needed even without full source provenance.
  const languageParts = Object.fromEntries(Object.entries(output).map(([path, [bytes]]) => [path, bytes]));
  attachNativeLanguageTags(languageParts,context.nativeLatinSlots.groups,context.nativeScalarFragments.committedNames);
  context.nativeTextFragments.attach(languageParts);
  sealReferenceBindings(languageParts,context.chartHeadings,parseRelationships);
  for (const [path, bytes] of Object.entries(languageParts)) output[path] = [bytes, {level: context.compressionLevel, mtime: context.zipDate}];
  // Document references record evidence from the final normalized parts.
  if (context.documentProvenance) {
    const parts = Object.fromEntries(Object.entries(output).map(([path, [bytes]]) => [path, bytes]));
    try {
      attachDocumentProvenance(parts, {...context.documentProvenance, sources: context.resolvedImageSources});
    } catch (error) {
      throw new OPFPptxError("packaging-failed", "Document provenance tags could not be attached.", {cause: errorMessage(error)});
    }
    // RR-54: chart and table data records (on the final chart parts, so their cache evidence is what import reads) and the
    // datasets map beside the document tag.
    if (context.provenanceMode === 'full') {
      try {
        attachDataProvenance(parts, {records: context.dataRecords, paths: context.dataRecordPaths, datasets: context.datasets, datasources: context.datasources, parseRelationships, report: context.reportDiagnostic, chartXml: xml=>!xml.includes(REFERENCE_URI)?xml:readNativeReferences(xml,{scale:Math.min(context.dimensions.widthInches,context.dimensions.heightInches)*96/720}).xml});
      } catch (error) {
        throw new OPFPptxError("packaging-failed", "Chart and table data tags could not be attached.", {cause: errorMessage(error)});
      }
    }
    for (const [path, bytes] of Object.entries(parts)) output[path] = [bytes, {level: context.compressionLevel, mtime: context.zipDate}];
  }
  // opf#1415: a lone series whose points have their own colors names the series in PowerPoint's legend: its colored points become
  // series of their own, with their workbook columns (src/chart-point-series.js). Last, after every record has sealed the authored form.
  const splitCharts = new Set();
  for (const path of Object.keys(output)) {
    const match = /^ppt\/charts\/(chart\d+\.xml)$/.exec(path);
    if (!match) continue;
    const split = splitPointSeries(decodeText(output[path][0]));
    if (!split.workbook) continue;
    const target = /<Relationship\b(?=[^>]*\bType="[^"]*\/package")[^>]*\bTarget="\.\.\/embeddings\/([^"/]+)"/.exec(decodeText(output[`ppt/charts/_rels/${match[1]}.rels`]?.[0] ?? new Uint8Array()))?.[1];
    const workbookPath = target && `ppt/embeddings/${target}`;
    if (!workbookPath || !output[workbookPath]) throw new OPFPptxError('packaging-failed', 'A split chart series has no embedded workbook.', {path});
    try {
      const workbook = repairChartWorkbookRanges(writePointSeriesWorkbook(unzipSync(output[workbookPath][0]), split.workbook));
      output[workbookPath] = [packWorkbook(workbook, context), output[workbookPath][1]];
    } catch (error) {
      throw new OPFPptxError('packaging-failed', 'The workbook columns of a split chart series could not be written.', {path, cause: errorMessage(error)});
    }
    output[path] = [encodeText(split.xml), output[path][1]];
    splitCharts.add(path);
  }

  // OPF 0.40: rounded bars are pictures (src/chart-form.js), written once every record has sealed the chart's plain bars. A picture two bars
  // share is one part.
  if (context.roundedBars.size || context.pictograms.size) {
    const pictures = new Map();
    const store = bytes => {
      const key = mediaKey(bytes);
      if (!pictures.has(key)) {
        const name = `chart-bar${pictures.size + 1}.png`;
        pictures.set(key, name);
        output[`ppt/media/${name}`] = [bytes, {level: 0, mtime: context.zipDate}];
      }
      return pictures.get(key);
    };
    for (const [part, form] of [...context.roundedBars, ...context.pictograms]) {
      if (!output[part]) continue;
      const relsPath = relationshipsPathForPart(part), rels = pictureRelationships(output[relsPath] && decodeText(output[relsPath][0]), store);
      const xml = (context.pictograms.has(part) ? applyPictogramPictures : applyRoundedBars)(decodeText(output[part][0]), form, bytes => rels.add(bytes));
      output[part] = [encodeText(xml), output[part][1]];
      output[relsPath] = [encodeText(rels.xml()), {level: context.compressionLevel, mtime: context.zipDate}];
    }
    const types = decodeText(output['[Content_Types].xml'][0]);
    if (pictures.size && !/<Default\b[^>]*\bExtension="png"/i.test(types)) output['[Content_Types].xml'] = [encodeText(types.replace(/(<Types\b[^>]*>)/, '$1<Default Extension="png" ContentType="image/png"/>')), output['[Content_Types].xml'][1]];
  }
  // opf#1541, opf#1494: for Keynote, a picture beside each live chart Keynote draws wrong: one that mixes chart groups for its bands,
  // target or reference lines, whose colored points became series of their own (above), or whose finished part Keynote reads otherwise.
  const pictures = new Map();
  for (const [name, chart] of context.classicCharts) {
    const part = chartPartOf(output, chart.part, name);
    if (part) output[part] = [encodeText(radarLinesOnly(decodeText(output[part][0]))), output[part][1]];
    if (!chart.mixed && !splitCharts.has(part) && !(part && drawnWrongInKeynote(decodeText(output[part][0]))) && !hasChangeBracket(decodeText(output[chart.part][0]), name)) continue;
    const png = await chart.draw();
    if (png) pictures.set(name, {part: chart.part, png});
  }
  if (pictures.size) attachChartPictures(pictures, {read: path => decodeText(output[path][0]), write: (path, xml) => { output[path] = [encodeText(xml), output[path][1]]; },
    add: (path, bytes) => { output[path] = [bytes, {level: context.compressionLevel, mtime: context.zipDate}]; }});
  if (context.mixedCharts === 'picture' && context.tableHeaders.size) for (const path of Object.keys(output)) {
    if (/^ppt\/slides\/slide\d+\.xml$/.test(path)) output[path] = [encodeText(writeTableFallbacks(decodeText(output[path][0]), context.tableIconLines)), output[path][1]];
  }

  // opf#509: PowerPoint's equations, over a picture for the apps that have none.
  if (context.math) await attachMath(context.math.equations, Object.keys(output).filter(path => /^ppt\/slides\/slide\d+\.xml$/.test(path)), {picture: context.math.picture, keynote: context.mixedCharts === 'picture', read: path => decodeText(output[path][0]),
    write: (path, xml) => { output[path] = [encodeText(xml), output[path][1]]; }, add: (path, bytes) => { output[path] = [bytes, {level: context.compressionLevel, mtime: context.zipDate}]; }});

  // OPF 0.41: the objects that glide to the next slide, named as PowerPoint pairs them, once every record has read the names above.
  for (const [index] of context.playback.presentation.slides.entries()) {
    const path = `ppt/slides/slide${index + 1}.xml`, xml = output[path] && decodeText(output[path][0]);
    const named = xml && nameMorphObjects(xml, context.playback.presentation, index, {catalogs: context.playback.options.catalogs, drawn: context.drawnObjects[index], parts: partsOf(context)});
    if (named !== xml) output[path] = [encodeText(named), output[path][1]];
  }

  // DD-30: last, once every part names its final fonts and every record is sealed: the open faces those fonts are, as font parts.
  if (context.embedFonts) {
    const {fonts, presentation, renderOptions, safeTypeface} = context.embedFonts, requests = openFaceRequests(output);
    // A handle that loads faces on demand loads every style link of the open typefaces first (embed-fonts.js). Its notes about
    // faces a family does not have are not the deck's: the export already reported what it drew.
    if (requests.length && fonts?.registry?.fontNames && typeof fonts.ensure === 'function') {
      try { await fonts.ensure(withEquations(presentation), {renderOptions, preserveChosenFamilies: true, ...(safeTypeface ? {mapFamily: safeTypeface} : {}), measurementRequests: requests, onDiagnostic: () => {}}); } catch { /* embed what the handle holds */ }
    }
    try {
      embedOpenFonts(output, {fonts: context.embedFonts.fonts, report: context.reportDiagnostic, zipOptions: {level: context.compressionLevel, mtime: context.zipDate}});
    } catch (error) {
      throw new OPFPptxError('packaging-failed', 'The open fonts could not be embedded.', {cause: errorMessage(error)});
    }
  }
  const sortedOutput = Object.fromEntries(Object.keys(output).sort().map(path => [path, output[path]]));
  return stampGeneratedZip(zipSync(sortedOutput, {
    level: context.compressionLevel,
    mtime: context.zipDate
  }), context.zipDateStamp);
}

function normalizePartBytes(path, bytes, context, mediaRenames, entries, imageMetadata) {
  if (imageMetadata.has(path)) return normalizeImageOrientation(bytes, imageMetadata.get(path));
  if (path.endsWith(".xlsx")) return packWorkbook(unzipSync(bytes), context);
  if (isXmlPart(path)) {
    let xml=decodeText(bytes);
    if (path === '[Content_Types].xml') {
      // Explicit per-part types describe the actual bytes.
      const overrides = [...imageMetadata].filter(([, metadata]) => metadata).map(([part, metadata]) =>
        `<Override PartName="/${part}" ContentType="${metadata.mediaType}"/>`).join('');
      xml = xml.replace('</Types>', `${overrides}</Types>`);
    }
    if (context.clrMap && /^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(path)) xml = writeColorMap(xml, context.clrMap);
    if (context.masterBackground && path === 'ppt/slideMasters/slideMaster1.xml') xml = writeMasterBackground(xml, context.masterBackground);
    if (context.masterBackground && /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(path)) xml = inheritLayoutBackground(xml);
    if (path === 'ppt/theme/theme1.xml') xml = writeThemeColors(xml, {colors: context.themeColors, schemeName: context.schemeName, themeName: context.themeName});
    if (/^ppt\/slides\/slide\d+\.xml$/.test(path)) {
      xml = writeLinkSentinels(xml, context.linkSentinels);
      const override = context.clrMapOverrides.get(path);
      if (override) xml = xml.replace('<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>', `<p:clrMapOvr><a:overrideClrMapping${Object.entries(override).map(([role, slot]) => ` ${role}="${slot}"`).join('')}/></p:clrMapOvr>`);
      const fill = context.backgroundFills.get(path);
      if (typeof fill === 'string') xml = xml.replace(/<p:bg>[\s\S]*?<\/p:bg>/, `<p:bg><p:bgPr>${fill}<a:effectLst/></p:bgPr></p:bg>`);
      else if (fill?.image) {
        // Fit the exact raster the package writer embedded for this slide background.
        const backgroundRelationships = parseRelationships(entries, path);
        xml = xml.replace(/<p:bg>[\s\S]*?<\/p:bg>/, background => {
          const id = background.match(/<a:blip\b[^>]*r:embed="([^"]+)"/)?.[1];
          const metadata = imageMetadata.get(backgroundRelationships.get(id)?.path);
          if (!id || !metadata) throw new OPFPptxError("unsupported-image-dimensions", "Background image fitting requires readable PNG, JPEG, GIF or WebP dimensions. Supply a supported raster image through imageResolver.", { path: fill.image.path });
          if ((metadata.orientation ?? 1) !== 1) fill.image.report?.({code: 'unsupported-background-image-orientation', path: fill.image.path, message: 'A slide background picture fill cannot rotate or mirror its image; the JPEG EXIF orientation is not applied in the native background.'});
          return `<p:bg><p:bgPr>${nativeImageBackgroundFill(id, metadata, {...fill.image, fitImage})}<a:effectLst/></p:bgPr></p:bg>`;
        });
      }
      // Image data is already resolved and embedded by the package writer. Read those
      // exact bytes instead of fetching or resolving the source a second time.
      const relationships = parseRelationships(entries, path);
      let bulletRelationship;
      xml = xml.replace(/<p:pic>([\s\S]*?)<\/p:pic>/g, picture => {
        if (picture.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1] === bulletImageName()) {
          // Only its media part and relationship are wanted: every picture-bullet paragraph points at them (a:buBlip).
          bulletRelationship = picture.match(/<a:blip\b[^>]*r:embed="([^"]+)"/)?.[1];
          return '';
        }
        const text = context.pictureText.get(picture.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1]);
        if (text) picture = writePictureText(picture, text);
        // Image pictures were placed with the slide's other pictures (placeImages); quote photos are fitted here.
        const placement = context.quotePhotos.get(picture.match(/name="(OPF quote (?:photo|logo) \d+|OPF arrangement [^"]* picture \d+)"/)?.[1]);
        if (!placement) return picture;
        const id = picture.match(/<a:blip\b[^>]*r:embed="([^"]+)"/)?.[1];
        const dimensions = imageMetadata.get(relationships.get(id)?.path);
        if (!dimensions) throw new OPFPptxError("unsupported-image-dimensions", "Image fitting requires readable PNG, JPEG, GIF or WebP dimensions. Supply a supported raster image through imageResolver.", { path: placement.path });
        // LH-132: a portrait beside the quote crops around the focus core gave it (the upper third), as the preview does.
        const fitted = placement.focus ? pictureFrame(dimensions, { box: placement.region, fit: 'cover', focus: placement.focus }, fitImage) : pictureTransform(dimensions, placement.region, placement.mode);
        const emu = value => Math.round(value * EMUS_PER_INCH);
        const transformAttrs = `${fitted.rotation ? ` rot="${fitted.rotation * 60000}"` : ''}${fitted.flipH ? ' flipH="1"' : ''}${fitted.flipV ? ' flipV="1"' : ''}`;
        picture = picture.replace(/<a:xfrm\b[^>]*>[\s\S]*?<\/a:xfrm>/, `<a:xfrm${transformAttrs}><a:off x="${emu(fitted.x)}" y="${emu(fitted.y)}"/><a:ext cx="${emu(fitted.w)}" cy="${emu(fitted.h)}"/></a:xfrm>`);
        if (fitted.crop) {
          const attrs = Object.entries(fitted.crop).map(([key, value]) => `${key}="${value}"`).join(' ');
          picture = picture.replace('<a:stretch>', `<a:srcRect ${attrs}/><a:stretch>`);
        }
        // The circular headshot mask: the core frame's DrawingML preset (ellipse) instead of the rectangle; LH-132's portrait beside the
        // quote is a roundRect with core's corner (its adjust value).
        const adjust = Object.entries(placement.shape?.adjust ?? {}).map(([name, value]) => `<a:gd name="${name}" fmla="val ${value}"/>`).join('');
        if (placement.shape) picture = picture.replace(/<a:prstGeom\b[\s\S]*?<\/a:prstGeom>/, `<a:prstGeom prst="${placement.shape.preset}">${adjust ? `<a:avLst>${adjust}</a:avLst>` : '<a:avLst/>'}</a:prstGeom>`);
        return picture;
      });
      // SH-02: shape blocks take core's geometry, fill, line, style and text body (src/shape-blocks.js).
      xml=writeShapeBlocks(xml,context.shapeBlocks);
      // SH-04: connectors as native p:cxnSp glued to the shapes at their ends (src/connectors.js).
      xml=writeConnectors(xml,context.connectors);
      // Native bullets otherwise inherit the first rich run's size, font and
      // color, which can differ from the measured list marker.
      xml=xml.replace(/<p:sp>([\s\S]*?)<\/p:sp>/g,(shape)=>{
        const marker=context.listMarkers.get(shape.match(/name="(OPF list [^"]* line \d+|OPF native body [^"]*)"/)?.[1]);
        if(!marker)return shape;
        if(marker.picture&&bulletRelationship)return shape.replace(/<a:buChar\b[^>]*\/>/g,`<a:buBlip><a:blip r:embed="${bulletRelationship}"/></a:buBlip>`);
        const family=marker.fontFamily.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
        // RR-33: an auto-number takes the measured size, color and family like a character bullet, and startAt only when it is not 1.
        const autoNumber=/<a:buSzPct val="100000"\/><a:buFont typeface="\+mj-lt"\/><a:buAutoNum type="([A-Za-z]+)" startAt="(\d+)"\/>/;
        const color=marker.colorXml??solidColorXml(marker.color);
        if(autoNumber.test(shape))return shape.replace(autoNumber,(_,type,startAt)=>`<a:buClr>${color}</a:buClr><a:buSzPts val="${Math.round(marker.fontSize*100)}"/><a:buFont typeface="${family}"/><a:buAutoNum type="${type}"${startAt==='1'?'':` startAt="${startAt}"`}/>`);
        return shape.replace(/<a:buSzPct val="100000"\/>/g,`<a:buClr>${color}</a:buClr><a:buSzPts val="${Math.round(marker.fontSize*100)}"/><a:buFont typeface="${family}"/>`);
      });
      // The package writer gives shapes no alternative text. An unavailable image's panel
      // carries the accessible name the preview gives its group.
      xml=xml.replace(/<p:cNvPr id="(\d+)" name="(OPF image (?:placeholder|drawing) \d+)"(\/?)>/g,(node,id,name,close)=>{
        const description=context.imagePlaceholders.get(name);
        if(!context.imagePlaceholders.has(name))return node;
        // opf-pptx#221: a grouped placeholder's accessible name is on its group (below), as the preview names its <g>. The empty panel
        // then has no alt text of its own, so it is marked decorative (the adec:decorative extension, "Mark as decorative"), or
        // PowerPoint's Accessibility Checker flags it. The text lines carry text and are not marked. The package writer writes this cNvPr self-closing.
        if(context.imagePlaceholderGroups.has(name))return close?writeFrameAlt(node,''):node;
        return `<p:cNvPr id="${id}" name="${name}" descr="${describe(description)}"${close}>`;
      });
      if(!context.groupedSlides.has(path))xml=groupSlideObjects(xml,context);
      xml = nativeSubtitles(nativeTitleEndMarks(nativeTitleAutofit(nativeBodyDefaults(xml, context.nativeBodies), context.nativeTitles, context.titleMargins), context.titleEndMarks), context.nativeSubtitles);
    }
    // theme1.xml: FF-24 colors and names above, then FF-07 fonts here; they touch disjoint elements.
    // RR-96: literal colors that are scheme colors become schemeClr (with lumMod/lumOff for the derived neutrals).
    if (context.diagramParts.has(path)) {
      const entry = context.slideSchemeColors[context.diagramParts.get(path)];
      if (entry) xml = writeSchemeColors(xml, entry.table, entry.keep);
    } else if (/^ppt\/(?:slides\/slide|charts\/chart(?:Ex)?|charts\/style)\d+\.xml$/.test(path)) {
      const index = context.partSlides.get(path) ?? context.styleSlides.get(path), entry = context.slideSchemeColors[index];
      // SH-02: with the derived colors of the slide's shape styles (addShapeItem).
      const shapeColors = context.shapeSchemeColors.get(index);
      if (entry) {
        if (path.startsWith('ppt/slides/')) xml = followSlideColors(xml, index, context, entries, path, shapeColors);
        else {
          const base = shapeColors?.size ? new Map([...entry.table, ...[...shapeColors].filter(([hex]) => !entry.table.has(hex))]) : entry.table;
          // The slices of a pie and the tiles of a sunburst or treemap can be tints of the palette, such as a sunburst's outer rings: all of
          // them stay, or one slice would turn dark beside the others.
          const parted = /<c:(?:pie|doughnut|ofPie)Chart>|layoutId="(?:sunburst|treemap)"/.test(xml);
          const table = withDerivedColors(base, xml, entry.styles, [entry.keep, entry.fixed], {quiet: !parted});
          xml = context.chartexParts.has(path) ? writeChartexSchemeColors(xml, table, entry.keep, entry.map, {funnel: context.funnelParts.has(path)}) : writeSchemeColors(xml, table, entry.keep);
          if (entry.ownText?.size && !context.chartexParts.has(path) && path.startsWith('ppt/charts/chart')) xml = pinChartLabels(writeOwnText(xml, entry), entry.map, context.pinnedCharts.has(path));
          if (entry.styles && !context.chartexParts.has(path) && path.startsWith('ppt/charts/chart')) xml = pinChartLabels(withErrorBarGray(xml, entry.styles), entry.styles.map, context.pinnedCharts.has(path), entry.styles);
        }
      }
    } else if (/^ppt\/(?:slideMasters\/slideMaster|slideLayouts\/slideLayout)\d+\.xml$/.test(path)) xml = writeSchemeColors(xml, context.deckSchemeColors.table, context.deckSchemeColors.keep);
    if (context.scriptFonts) xml = partScriptFonts(path, xml, context.scriptFonts, context.partSlides.get(path) ?? 0);
    else if (/^ppt\/theme\/theme\d+\.xml$/.test(path)) xml = themeEastAsianFromLatin(xml);
    if (/^ppt\/(?:slides\/slide|notesSlides\/notesSlide)\d+\.xml$/.test(path)) xml = stripRunScriptFonts(xml);
    if (context.scriptFonts && /^ppt\/slides\/slide\d+\.xml$/.test(path)) xml = runLanguageFonts(xml, context.scriptFonts, context.partSlides.get(path) ?? 0);
    if (/^ppt\/slides\/slide\d+\.xml$/.test(path)) xml = cutPicturesAsShapes(xml);
    return encodeText(renameMediaReferences(xml, mediaRenames));
  }
  return bytes;
}

// Alternative text as an attribute.
const escapes={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;','\r':'&#13;','\n':'&#10;','\t':'&#9;'};
const describe=description=>description.replace(/[&<>"'\r\n\t]/g,char=>escapes[char]);
/**
 * The objects of a slide that move as one, each set in a group: an unavailable image's panel, a link card, a shape and its icon, a chart with its
 * overlays and callouts, a table with its icons. `apart`: the frames of the charts that arrive in parts, which PowerPoint can animate only outside a group.
 */
function groupSlideObjects(xml,context,apart=new Set()){
  xml=groupImagePlaceholders(xml,context.imagePlaceholderGroups,name=>context.imagePlaceholders.get(name),describe);
  xml=groupEmbedCards(xml,context.embedCards,name=>describe(context.embedCards.get(name)));
  xml=groupShapeIcons(xml,context.shapeIconGroups);
  xml=groupChartOverlays(xml,context.chartOverlayGroups,apart);
  xml=groupChartCallouts(xml,context.chartCallouts,context.chartFrames,apart);
  xml=groupTableIcons(xml,context.tableIconGroups,context.iconAlts);
  // The overlay entries of one `group` as one native group.
  return groupOverlays(xml,context.overlayGroups);
}

// opf-pptx#221: each unavailable-image placeholder (panel, then its label lines or cross strokes, written consecutively) becomes
// one p:grpSp (CT_GroupShape: nvGrpSpPr, grpSpPr, members) named "<panel> group" with the accessible name as its descr. Its
// transform is the identity (chOff/chExt equal off/ext, the members' union), so every member keeps its box and stays an
// editable shape; tags and names stay on the members.
function groupImagePlaceholders(xml,panels,description,escape){
  if(!panels.size)return xml;
  let next=Math.max(0,...[...xml.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map(match=>Number(match[1])))+1;
  const nameOf=shape=>shape.match(/<p:cNvPr\b[^>]*\bname="([^"]*)"/)?.[1]??'';
  const memberOf=(panel,name)=>name.startsWith(`${panel} `)&&/^(?:text line|icon|mark) \d+$/.test(name.slice(panel.length+1));
  return xml.replace(/<p:sp>[\s\S]*?<\/p:sp>(?:<p:sp>[\s\S]*?<\/p:sp>)*/g,run=>{
    const shapes=run.match(/<p:sp>[\s\S]*?<\/p:sp>/g);
    let out='';
    for(let index=0;index<shapes.length;index++){
      const panel=nameOf(shapes[index]);
      if(!panels.has(panel)){out+=shapes[index];continue;}
      const members=[shapes[index]];
      while(index+1<shapes.length&&memberOf(panel,nameOf(shapes[index+1])))members.push(shapes[++index]);
      const boxes=members.map(shape=>shape.match(/<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/)).filter(Boolean).map(match=>match.slice(1).map(Number));
      if(!boxes.length){out+=members.join('');continue;}
      const x=Math.min(...boxes.map(box=>box[0])),y=Math.min(...boxes.map(box=>box[1]));
      const cx=Math.max(...boxes.map(box=>box[0]+box[2]))-x,cy=Math.max(...boxes.map(box=>box[1]+box[3]))-y;
      const text=description(panel),id=next++,name=imagePlaceholderGroupName(panel);
      const named=text===''?writeFrameAlt(`<p:cNvPr id="${id}" name="${name}"/>`,''):`<p:cNvPr id="${id}" name="${name}"${text===undefined?'':` descr="${escape(text)}"`}/>`;
      out+=`<p:grpSp><p:nvGrpSpPr>${named}<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>`+
        `<p:grpSpPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/><a:chOff x="${x}" y="${y}"/><a:chExt cx="${cx}" cy="${cy}"/></a:xfrm></p:grpSpPr>${members.join('')}</p:grpSp>`;
    }
    return out;
  });
}

function isXmlPart(path) {
  return path.endsWith(".xml") || path.endsWith(".rels") || path === "[Content_Types].xml";
}

// Rewrite package references only, not user-visible text containing paths.
function renameMediaReferences(xml, mediaRenames) {
  if (!mediaRenames.size) return xml;
  return xml.replace(/\b(Target|PartName)="(\.\.\/|\/ppt\/)(media\/[^"]+)"/g, (attribute, name, prefix, part) => {
    const target = mediaRenames.get(`ppt/${part}`);
    return target ? `${name}="${prefix}${target.slice('ppt/'.length)}"` : attribute;
  });
}

function packWorkbook(parts, context) {
  const options = {level: context.compressionLevel, mtime: context.zipDate};
  const sorted = Object.fromEntries(Object.keys(parts).sort().map(path => [path, [parts[path], options]]));
  return stampGeneratedZip(zipSync(sorted, options), context.zipDateStamp);
}

// Explicit ZIP dates use UTC calendar fields. fflate clones mtime and reads
// local fields, so passing a Date cannot express this reliably (including DST
// gaps and skipped civil days). Leave the established default path unchanged.
function resolveZipDateStamp(value) {
  if (value === undefined) return null;
  const invalid = () => {
    throw new OPFPptxError('invalid-zip-date', 'zipDate must be a valid Date, finite epoch milliseconds, an ISO date, or an ISO datetime with Z/offset, within UTC years 1980–2099.', {path: 'options.zipDate'});
  };
  let time;
  if (typeof value === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:\d{2}))?$/.exec(value);
    if (!match) invalid();
    const [, year, month, day, hour = '00', minute = '00', second = '00', fraction = '', zone = 'Z'] = match;
    const parts = [year, month, day, hour, minute, second].map(Number);
    if (parts[1] < 1 || parts[1] > 12 || parts[2] < 1 || parts[3] > 23 || parts[4] > 59 || parts[5] > 59) invalid();
    const date = new Date(0);
    date.setUTCFullYear(parts[0], parts[1] - 1, parts[2]);
    date.setUTCHours(parts[3], parts[4], parts[5], Number(fraction.slice(0, 3).padEnd(3, '0')));
    if (date.getUTCFullYear() !== parts[0] || date.getUTCMonth() !== parts[1] - 1 || date.getUTCDate() !== parts[2]) invalid();
    const offsetHours = zone === 'Z' ? 0 : Number(zone.slice(1, 3));
    const offsetMinutes = zone === 'Z' ? 0 : Number(zone.slice(4, 6));
    if (offsetHours > 23 || offsetMinutes > 59) invalid();
    const offset = (offsetHours * 60 + offsetMinutes) * (zone[0] === '-' ? -1 : 1);
    time = date.getTime() - offset * 60000;
  } else if (typeof value === 'number') {
    time = value;
  } else {
    // The native brand check accepts cross-realm Dates without coercing objects.
    try { time = Date.prototype.getTime.call(value); } catch { invalid(); }
  }
  const date = new Date(time);
  const year = date.getUTCFullYear();
  if (!Number.isFinite(time) || !Number.isFinite(year) || year < 1980 || year > 2099) invalid();
  return (((year - 1980) << 25) | ((date.getUTCMonth() + 1) << 21) | (date.getUTCDate() << 16) |
    (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1)) >>> 0;
}

function stampGeneratedZip(bytes, stamp) {
  if (stamp === null) return bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fail = () => { throw new OPFPptxError('packaging-failed', 'Generated ZIP headers could not be timestamped safely.'); };
  const end = bytes.length - 22;
  if (end < 0 || view.getUint32(end, true) !== 0x06054b50 || view.getUint16(end + 4, true) !== 0 ||
    view.getUint16(end + 6, true) !== 0 || view.getUint16(end + 20, true) !== 0) fail();
  const count = view.getUint16(end + 10, true);
  const start = view.getUint32(end + 16, true);
  if (count !== view.getUint16(end + 8, true) || start + view.getUint32(end + 12, true) !== end) fail();
  const positions = [];
  let central = start, localEnd = 0;
  for (let i = 0; i < count; i++) {
    if (central + 46 > end || view.getUint32(central, true) !== 0x02014b50) fail();
    const nameSize = view.getUint16(central + 28, true);
    const next = central + 46 + nameSize + view.getUint16(central + 30, true) + view.getUint16(central + 32, true);
    const local = view.getUint32(central + 42, true);
    if (next > end || local !== localEnd || local + 30 > start || view.getUint32(local, true) !== 0x04034b50 ||
      view.getUint16(local + 26, true) !== nameSize || view.getUint16(central + 34, true) !== 0) fail();
    const content = local + 30 + nameSize + view.getUint16(local + 28, true);
    localEnd = content + view.getUint32(central + 20, true);
    if (content > start || localEnd > start || view.getUint32(local + 18, true) !== view.getUint32(central + 20, true) ||
      view.getUint32(local + 14, true) !== view.getUint32(central + 16, true) ||
      view.getUint32(local + 22, true) !== view.getUint32(central + 24, true) ||
      view.getUint16(local + 6, true) !== view.getUint16(central + 8, true) ||
      view.getUint16(local + 8, true) !== view.getUint16(central + 10, true)) fail();
    for (let j = 0; j < nameSize; j++) if (bytes[local + 30 + j] !== bytes[central + 46 + j]) fail();
    positions.push(local + 10, central + 12);
    central = next;
  }
  if (central !== end || localEnd !== start) fail();
  for (const position of positions) view.setUint32(position, stamp, true);
  return bytes;
}

function asUint8Array(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  throw new OPFPptxError("invalid-output", "PPTX generator returned an unsupported output type.");
}

function stringifyText(value) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(stringifyText).join("");
  if (isPlainObject(value)) {
    if (value.text !== undefined) return stringifyText(value.text);
    if (value.value !== undefined) return stringifyText(value.value);
    return JSON.stringify(value);
  }
  return String(value);
}

// The package writer writes a gap (null) as `<c:pt idx="n"><c:v></c:v></c:pt>`. A native gap is a numeric cache with no point at that
// index (ptCount keeps the row count); an empty value is not a number, so drop those points, leaving the index unwritten.
function omitEmptyNumberPoints(xml) {
  return xml.replace(/<c:numCache>[\s\S]*?<\/c:numCache>/g, cache => cache.replace(/<c:pt idx="\d+"><c:v><\/c:v><\/c:pt>/g, ""));
}

function normalizeAuthor(author) {
  if (typeof author === "string") return author;
  if (Array.isArray(author)) return joinAuthors(author);
  return null;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isAbsolutePath(value) {
  return /^(?:[a-zA-Z]:[\\/]|\/)/.test(value);
}

function joinPath(base, relative) {
  return `${String(base).replace(/[\\/]+$/, "")}/${String(relative).replace(/^[\\/]+/, "")}`;
}

function bytesToBase64(bytes) {
  if (typeof Buffer !== "undefined") return Buffer.from(bytes).toString("base64");
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

function decodeText(bytes) {
  return new TextDecoder().decode(bytes);
}

function encodeText(value) {
  return new TextEncoder().encode(value);
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
