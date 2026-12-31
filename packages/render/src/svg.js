// The layout engine lives in core's `/composition` entry. Every name is a static import, so a core without one fails to
// load instead of switching a feature (script fonts, right-to-left, patterns, code colors, trend arrows) off.
import { isFrozenWhole } from "./frozen-whole.js";
import {
  drawingSource,
  layoutTable, fitList, fitRichText, composeSlide, resolveFurnitureContent, emphasisSurface, blockSurfaceLayers, slideChartBackdrop, chartItemBackdrop, chartTextBackdrop, resolveTextStyle, textWidthMeasurer, fitText, styledText, smallCapsParts, SMALL_CAPS_SCALE, LIST_RULE_WIDTH, LIST_ACCENT_RULE_WIDTH, textColorForFill, chartColorForFill,
  resolveColorRef as resolveCoreColorRef, NAMED_COLOR_MARK_CONTRAST, NAMED_COLOR_TEXT_CONTRAST, colorTransform, applyColorTransform, stackedText, resolveScriptFonts, paragraphDirection, physicalAlignment, itemAlignment, patternRuns, isolateNumbers,
  metricTrendMark as coreMetricTrendMark, metricSentimentColors, metricPillFill, metricValueColor, metricGaugeDrawing, tokenizeCode, codeLineRuns, codeSyntaxPaletteForRoles, readableSchemeColor, resolveChartData,
  timelineBlockShape, timelineMarkerShapes, timelineTextColor, layoutWatermark, chartHighlightScheme, 
  arrangementPaint, arrangementText, HIERARCHY_CARD_OPACITY, colorContrast, hairlineColor,
  tableCellFill,
  codeHighlightLines, codeLineNumbers, codeHighlightBands, codeHighlightColors, fitImage, pictureOverlay, intrinsicImageAspect, intrinsicImageSize, diagramPalette, paintDiagramGroup, iconPathData,
  ENGINE_DEFAULT_THEME, ENGINE_DEFAULT_COLOR_SCHEME, ENGINE_DEFAULT_FONT_SCHEME, ENGINE_DEFAULT_CHART_TYPES,
  minFontPx, backgroundSettings,
  mathBox,
} from "@openpresentation/opf/composition";
// The renderer is a library: it never imports a catalog. Hosts register theirs (`options.catalogs`, core `Catalog[]`, for
// example `defaultCatalog` from `@openpresentation/gallery`) and core resolves every reference against them.
import {
  collectSlideLinks,
  embedCardLayout,
  embedSite,
  embedTitle,
  deckForThisVersion,
  embedValue,
  hasContentVariables,
  isTemplate,
  resolveDrawnFontFamilies,
  resolveSlideContext,
  resolveVariables,
  validate,
  assetSource, clipValue,
  MODEL_LABEL, modelValue, placeModelLabels,
  morphKey,
  revealPlace,
  slideMorph,
  slideReveal
} from "@openpresentation/opf";
import { adjustedFontSize, createScriptFonts, nativeFirstBaseline } from "./script-fonts.js";
import { isSymbolEncodedFamily } from "./symbol-fonts.js";
import { hasPolicyWeightFaces } from "./weight-faces.js";
import { fontPolicyFor } from "@openpresentation/opf/font-policy";
import { disabledFeaturesStyle, FONT_COMPATIBILITY } from "./font-compatibility.js";
import { isDatasetChart, isDatasetTable, renderCatalogChart } from "./charts.js";
import { renderCaption, renderFootnotes } from "./annotations.js";
import { drawEffects, gradientBackdrop, linkAnchorAttrs, renderConnector, renderShapeBlock, strokeElements } from "./shapes.js";
import { drawnFaces } from "./drawn-faces.js";
import { dataUrlFsType, fsTypeOf, embeddingAllowed } from "./font-fstype.js";
import { embeddedSource, withFields } from "./embedded-face.js";
import { rejectRenamedOptions, selectSlides } from "./slide-sources.js";
import { deckInternals } from "./svg-internals.js";

export const packageName = "@openpresentation/opf-render";
// LH-145: the picture sampler of the automatic scrim (the canvas decoder; the Node entry replaces it with the sharp one).
export { measurePictures } from "./measure-pictures.js";

export const releaseLane = Object.freeze({
  githubRepository: "OpenPresentation/opf",
  directory: "packages/render",
  npmPackage: "@openpresentation/opf-render",
  compatibilityPackage: "@openpresentation/opf"
});

export const runtimePolicy = Object.freeze({
  hostedServiceInCriticalPath: false,
  telemetry: false,
  commercialSdkInCriticalPath: false,
  requiredNetworkCalls: false,
  deterministicLocalExecution: true
});

// What draws when nothing resolves: core's engine defaults (OPF 0.15 ships no catalog records), and the chart type a chart
// without one previews as.
export const engineDefaults = Object.freeze({
  theme: ENGINE_DEFAULT_THEME,
  colorScheme: ENGINE_DEFAULT_COLOR_SCHEME,
  fontScheme: ENGINE_DEFAULT_FONT_SCHEME,
  chartType: ENGINE_DEFAULT_CHART_TYPES[0]
});

/**
 * `details.findings` (`invalid-opf`) are the error findings of core `validate`; `details.diagnostics` hold the
 * layout or variable diagnostics that explain the other codes. `findings` and `path` are also set on the error.
 */
export class OPFRenderError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "OPFRenderError";
    this.code = code;
    this.details = details;
    if (details.findings) this.findings = details.findings;
    if (details.path) this.path = details.path;
  }
}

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
  "timeline"
];

const FIELD_TYPE = Object.freeze({
  text: "text",
  list: "list",
  bullets: "list",
  image: "image",
  video: "video",
  model: "model",
  embed: "embed",
  chart: "chart",
  table: "table",
  code: "code",
  metric: "metric",
  quote: "quote",
  timeline: "timeline"
});

const DEFAULT_DIMENSIONS = { width: 1280, height: 720 };


function parseInput(input) {
  if (typeof input === "string") {
    try {
      return JSON.parse(input);
    } catch (error) {
      throw new OPFRenderError("invalid-json", "OPF input is not valid JSON.", {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  if (input instanceof Uint8Array) {
    return parseInput(new TextDecoder().decode(input));
  }

  if (input && typeof input === "object") {
    return input;
  }

  throw new OPFRenderError("invalid-input", "OPF input must be a parsed object, JSON string, or Uint8Array.");
}

// Template variables (core resolveVariables, RR-32): a deck that uses content variables, or a template, is resolved
// to a concrete deck before composition, so the preview and the PPTX exporter see the same text, numbers, dates and
// images. A template previews with each unfilled variable's example; a normal deck with an unfilled required
// variable is refused. Decks without content variables are returned untouched.
function resolveTemplateInput(presentation, options) {
  if (!isPlainObject(presentation)) return presentation;
  const values = options.variables;
  // variables: false draws the document as authored, tokens and var: references included (the template editing view).
  if (values === false) return presentation;
  if (values !== undefined && !isPlainObject(values)) {
    throw new OPFRenderError("invalid-variables", "The variables option must be an object keyed by variable id.", { path: "options.variables" });
  }
  const template = isTemplate(presentation);
  if (!template && !hasContentVariables(presentation) && !(values && Object.keys(values).length)) return presentation;
  const result = resolveVariables(presentation, values ?? {}, { examples: template });
  const errors = result.diagnostics.filter((entry) => entry.severity === "error");
  if (errors.length) {
    const unfilled = errors.some((entry) => entry.code === "variable-unfilled");
    throw new OPFRenderError(unfilled ? "unfilled-variables" : "invalid-variables", errors[0].message, {
      diagnostics: errors,
      path: errors[0].path
    });
  }
  for (const entry of result.diagnostics) {
    if (entry.code === "variable-example-used" || entry.code === "variable-builtin-missing") options.onDiagnostic?.({ code: entry.code, path: entry.path, message: entry.message, id: entry.id });
  }
  return result.presentation;
}

// A file for a later version of OPF is drawn as this version can: what it does not know is left out or becomes a labeled box (core).
const readableHere = (input) => deckForThisVersion(parseInput(input)).presentation;

// The boundary check is the format check only (schema and the cross-field rules a schema cannot say), plus the layout records the
// document embeds: composition cannot read a layout record with a reserved region name, a size outside 0 to 100 or regions nested
// four deep (it throws OPFLayoutTemplateError), so such a record is refused here as the invalid document it is. Layout,
// accessibility and content findings are otherwise `validate`'s job, and drawing a slide reports what it cannot fit.
const TEMPLATE_RULES = new Set(["opf/layout-template", "opf/layout-region"]);
// Documents frozen whole that passed the check below, with the catalogs they passed it with: an editor draws, measures and prepares
// fonts from one snapshot, and each asks for the same check of the whole deck.
const passedBoundary = new WeakMap();
const sameCatalogs = (a, b) => a === b || Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((catalog, index) => catalog === b[index]);

function assertValidBoundary(presentation, options) {
  const known = presentation !== null && typeof presentation === "object" ? passedBoundary.get(presentation) : undefined;
  if (known && sameCatalogs(known.catalogs, options.catalogs)) return;
  const full = validate(presentation, { only: ["format", "opf/layout-template", "opf/layout-region"], ...(options.catalogs !== undefined ? { catalogs: options.catalogs } : {}) });
  const refused = (finding) => finding.category === "format" || TEMPLATE_RULES.has(finding.ruleId);
  const findings = full.findings.filter(refused);
  if (findings.some((finding) => finding.severity === "error")) {
    const counts = { error: 0, warning: 0, info: 0 };
    for (const finding of findings) counts[finding.severity] += 1;
    const report = { ...full, valid: false, findings, counts };
    throw new OPFRenderError("invalid-opf", "OPF validation failed.", {
      findings: findings.filter((finding) => finding.severity === "error"),
      report
    });
  }
  if (presentation !== null && typeof presentation === "object" && isFrozenWhole(presentation)) passedBoundary.set(presentation, { catalogs: Array.isArray(options.catalogs) ? [...options.catalogs] : options.catalogs });
}

function stableJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => stableJson(item)).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
}

function cloneWithSortedKeys(value) {
  if (Array.isArray(value)) return value.map((item) => cloneWithSortedKeys(item));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, cloneWithSortedKeys(value[key])]));
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeColor(value, fallback) {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) return "#" + [...trimmed.slice(1)].map(char => char + char).join("").toUpperCase();
  if (/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(trimmed)) return trimmed.toUpperCase();
  return fallback;
}

/** Resolve content ColorRef via core; keep authored #RRGGBB / #RRGGBBAA casing. */
function resolveColorRef(value, bound, fallback) {
  return resolveColorRefIn(value, bound.design, fallback);
}

/** The color of a chart's mark, band or line: a named color of the scheme keeps 3:1 against the slide or panel, as chart.colors does. */
function resolveMarkColorRef(value, bound, fallback) {
  return resolveColorRefIn(value, bound.design, fallback, {namedColorContrast: NAMED_COLOR_MARK_CONTRAST});
}

/**
 * The color of text: a named color of the scheme (positive, negative, ...) keeps 4.5:1 against the slide or panel, where a chart mark keeps 3:1.
 * `ground` is the fill the text stands on where it has one of its own (a table cell, a chip); on a diagram's nodes it is the design's `textGround`.
 */
function resolveTextColorRef(value, bound, fallback, ground) {
  return resolveColorRefIn(value, bound.design, fallback, {namedColorContrast: NAMED_COLOR_TEXT_CONTRAST, namedColorGround: ground ?? bound.design.textGround});
}

// `design` supplies colorScheme, colors (roles) and variables; resolveDesign passes a
// partial one for the background, before the text-dependent roles exist.
function resolveColorRefIn(value, design, fallback, named) {
  if (value == null || value === "") return fallback;
  // SH-02: { color, lighten } or { color, darken } resolves its base, then applies core's transform (an alpha byte is kept).
  const transform = colorTransform(value);
  if (transform) {
    const base = resolveColorRefIn(transform.color, design, fallback, named);
    return typeof base === "string" ? applyColorTransform(base, transform) : base;
  }
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  // Core normalizeHexColor uppercases literals and strips #RRGGBBAA alpha.
  // Packed-browser editor checks keep toolbar hex like #2563eb as authored.
  if (/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) return normalizeColor(trimmed, fallback);
  const colors = design.colors ?? {};
  return resolveCoreColorRef(trimmed, {
    colorScheme: design.colorScheme ?? {},
    roles: {
      primary: colors.primary,
      secondary: colors.secondary,
      accent: colors.accent,
      background: colors.background,
      surface: colors.surface,
      text: colors.text,
      textSecondary: colors.mutedText
    },
    variables: design.variables,
    ...named,
    fallback
  });
}

// Background fills: a literal hex keeps normalizeColor's behavior (uppercase, alpha kept);
// anything else is a ColorRef (var:id, scheme slot or role) resolved like table fills and run
// colors, falling back exactly as an unparseable literal did.
// Roles resolve through the color scheme only: background, surface and text are derived from the
// background itself (the contrast text), so a reference must not see them.
function resolveBackgroundColor(value, design, fallback) {
  const literal = normalizeColor(value, null);
  if (literal) return literal;
  const { primary, secondary, accent } = design.colors ?? {};
  return resolveColorRefIn(value, { colorScheme: design.colorScheme, colors: { primary, secondary, accent }, variables: design.variables }, fallback);
}

// The slide's single background color, or null when there is none (a gradient, or no color the engine can read).
// With no definition, or a picture, the scheme's default slide background (core defaultSlideBackground) is the canvas.
function resolveBackground(background, colorScheme, design, canvas) {
  if (!background) return canvas;
  if (background.type === "theme") return normalizeColor(colorScheme[background.slot], canvas);
  if (background.type === "solid") return resolveBackgroundColor(background.color, design, canvas);
  if (background.type === "gradient") return null;
  if (background.type === "pattern") return resolveBackgroundColor(background.pattern?.backgroundColor, design, canvas);
  return canvas;
}


// An unparseable color measures as white: this is a luminance for the contrast tests below, never a color that is drawn.
function colorLuminance(color) {
  const hex = normalizeColor(color, "#FFFFFF").replace("#", "");
  const channels = [0, 2, 4].map(offset => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

// FF-61: WCAG 2.x contrast ratio, (L1 + 0.05) / (L2 + 0.05) with L1 the lighter relative luminance. The slide tag
// draws in the primary color unless that is under 4.5:1 against the slide background; opf-pptx applies the same
// rule with the same arithmetic (test/tag-colour.mjs in both repositories pins the same color pairs).
const TAG_MIN_CONTRAST = 4.5;
function contrastRatio(first, second) {
  const a = colorLuminance(first), b = colorLuminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
// The slide background the tag sits on: the resolved solid or pattern color, else (gradient) the scheme light1,
// the color the background rect also falls back to and opf-pptx uses for a background that is not one color.
function tagFill(design) {
  const background = design.backgroundColor ?? design.colors.background;
  return contrastRatio(design.colors.primary, background) < TAG_MIN_CONTRAST ? design.colors.text : design.colors.primary;
}
// FR-13: the slide tag's color: design.tag.color as the author gave it (core's SlideComposition.design.tag), else tagFill. OPF 0.38 (F5):
// on a chip, the color tagChipColors gives it.
function slideTagFill(bound) {
  const chip = tagChipColors(bound);
  if (chip) return chip.text;
  const color = bound.geometry?.design?.tag?.color;
  return color === undefined ? tagFill(bound.design) : resolveTextColorRef(color, bound, tagFill(bound.design));
}
// OPF 0.38 (F5): the tag chip's fill and the tag's text color on it (core geometry.tagChip): the chip's own fill, else the primary; its own
// color, else design.tag.color where it reads 4.5:1 on the fill, else the scheme's light or dark color that reads better there (core
// readableSchemeColor). opf-pptx resolves them the same way.
function tagChipColors(bound) {
  const chip = bound.geometry?.tagChip;
  if (!chip) return undefined;
  const fill = resolveColorRef(chip.fill, bound, bound.design.colors.primary);
  if (chip.color !== undefined) return { fill, text: resolveTextColorRef(chip.color, bound, bound.design.colors.text, fill) };
  const own = bound.geometry?.design?.tag?.color, scheme = readableSchemeColor(fill, bound.design.roles).hex;
  return { fill, text: own === undefined ? scheme : textColorForFill(fill, resolveTextColorRef(own, bound, scheme, fill), scheme) };
}
// OPF 0.38: a title's or subtitle's own color (design.title.color, design.titleSlide.title.color on a title slide, design.subtitle.color: core's
// SlideComposition.design.title and .subtitle), else the text color.
function headingFill(bound, field) {
  const color = field === "title" || field === "subtitle" ? bound.geometry?.design?.[field]?.color : undefined;
  return color === undefined ? bound.design.colors.text : resolveTextColorRef(color, bound, bound.design.colors.text);
}
// FR-13: small capitals as core measures them (TextStyle.smallCaps): each stretch of lower-case letters drawn as its capitals at
// SMALL_CAPS_SCALE of `size` in a tspan, the rest at the text's size. `content` is the escaped capitals of `text` (styledText); content
// the script planner positioned (markup of its own) keeps full-size capitals.
function smallCapsContent(content, text, style, size) {
  if (!style?.smallCaps || typeof content !== "string" || content.includes("<")) return content;
  return smallCapsParts(text).map(part => part.small ? tag("tspan", {"font-size": stableNumber(size * SMALL_CAPS_SCALE)}, escapeText(part.text)) : escapeText(part.text)).join("");
}
// LH-50: a label core draws as an eyebrow (item.eyebrow) takes the tag's color on its backdrop: its card's fill when it is on one.
function eyebrowFill(design, item) {
  const backdrop = onCard(item) ? design.roles.neutrals.card.hex : design.backgroundColor ?? design.colors.background;
  return contrastRatio(design.colors.primary, backdrop) < TAG_MIN_CONTRAST ? design.colors.text : design.colors.primary;
}
// LH-32: the escaped text of a tracked line with its last character in a tspan of no letter spacing: core spaces an eyebrow's letters
// between characters (letterSpacingWidth), and a trailing spacing would move a centered or right-aligned line by a rasterizer's own reading.
function untrackLast(content) {
  if (typeof content !== "string" || content.includes("<")) return content;
  const last = /(&#?\w+;|[\s\S])$/u.exec(content);
  return last && last.index > 0 ? `${content.slice(0, last.index)}<tspan letter-spacing="0">${last[1]}</tspan>` : content;
}
const sameBox = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

const LINK_URL = /^(https?:|mailto:|tel:|slide:)/i;

/**
 * FR-03: whether a link opens outside the deck: the schemes the renderer draws as a link except `slide:<id>` (a viewer shows that slide itself).
 * A host that opens links for a read-only slide view asks this and ignores every other address (a `javascript:` or `data:` link is never opened).
 */
/** FR-13: the role family resolved to an alternate of its policy row, not the row's declared replacement (substitutes[0]). */
function resolvedToAlternate(named, resolved) {
  const row = FONT_COMPATIBILITY.find(entry => entry.requestedFamily.toLowerCase() === named.toLowerCase());
  return !!row && row.substitutes.slice(1).some(family => family.toLowerCase() === resolved.toLowerCase());
}

export function isOpenableLink(href) {
  return typeof href === "string" && LINK_URL.test(href) && !/^slide:/i.test(href);
}

// What the renderer paints with, from the records core's `resolveSlideContext` resolved (slide design, then deck design, then
// theme, then the engine default, per field: the one order every engine uses). The theme and the color scheme keep their
// sorted keys, so the output does not depend on the order a catalog lists a field in. A reference that resolves nowhere never
// throws (unless `strictReferences`): the context falls back to core's engine defaults (ENGINE_DEFAULT_THEME, _COLOR_SCHEME,
// _FONT_SCHEME; a layout to automatic composition) and reports `unresolved-reference`, which is forwarded as a render diagnostic.
// A theme-slot background beside a variant at the same level is not drawn (core colorChoice): the slide is the variant's bg1,
// so `{ background: "light1", variant: "dark1" }` paints dark1 under its light text, as the PPTX export does.
// The background is core's backgroundSettings: what kind it is (`type`), whatever form the deck wrote.
function drawnBackground(levels) {
  for (const level of levels) {
    const background = backgroundSettings(level.background);
    if (level.variant !== undefined) return background?.type === "theme" ? undefined : background;
    if (background) return background;
  }
  return undefined;
}
function resolveDesign(presentation, slide, slideContext) {
  const deckDesign = presentation.design ?? {};
  const slideDesign = slide.design ?? {};
  const { options: composeOptions, diagnostics, resolved } = slideContext;
  const theme = cloneWithSortedKeys(resolved.theme);
  const colorScheme = cloneWithSortedKeys(resolved.colorScheme);
  const fontScheme = cloneWithSortedKeys(resolved.fontScheme);
  const dimensions = { width: composeOptions.width, height: composeOptions.height };
  // RR-96: core resolves the slide's roles (its variant's map over the scheme, the accents in order, the scheme-derived neutrals) once, in
  // the slide context every engine shares. A variant hides the background of a less specific level (the slide is then the variant's bg1).
  const roles = resolved.roles;
  // LH-01: a layout's variant ranks between the slide's design and the deck's (core's resolved.layoutVariant, when it decides).
  const backgroundDefinition = drawnBackground([slideDesign, resolved.layoutVariant ? { variant: resolved.layoutVariant } : {}, deckDesign, theme]);
  const variables = presentation.variables ?? {};
  // opf#2065: a see-through color is judged as the slide shows it, on white or on the color of a dark variant the design names.
  const seeThrough = isPlainObject(backgroundDefinition) && backgroundDefinition.type !== "image" && (backgroundDefinition.opacity ?? 1) < 1;
  // A background reference sees only the scheme and the three accent roles; a picture or no background is the variant's bg1.
  const backgroundColor = resolveBackground(backgroundDefinition, colorScheme, { colorScheme, colors: { primary: roles.primary, secondary: roles.secondary, accent: roles.accent }, variables }, seeThrough ? "#FFFFFF" : roles.background);
  const darkBackground = composeOptions.darkBackground === true;
  const shown = seeThrough && backgroundColor ? roles.background : backgroundColor;

  return {
    ...deckDesign,
    ...slideDesign,
    theme,
    colorScheme,
    fontScheme,
    fontSchemeFamilies: resolved.fontSchemeFamilies,
    dimensions,
    variables,
    background: backgroundDefinition,
    backgroundColor: shown,
    // The color as authored, which is drawn with its opacity.
    backgroundFill: backgroundColor,
    colors: {
      // The slide's drawn single-color background, else the variant's bg1 (a picture, gradient or none).
      background: shown ?? roles.background,
      surface: roles.surface,
      text: roles.text,
      mutedText: roles.textSecondary,
      primary: roles.primary,
      secondary: roles.secondary,
      accent: roles.accent,
      hyperlink: roles.hyperlink,
      followedHyperlink: roles.followedHyperlink,
      border: roles.border
    },
    // RR-96: the variant's map, accent order and scheme-derived neutrals (gridline, axis line, chart text, outline, trend, code panel).
    roles,
    fonts: { ...composeOptions.fontFamilies },
    darkBackground,
    diagnostics: diagnostics.map((entry) => ({ ...entry }))
  };
}

/**
 * Script font slots, language tags and direction for one slide from core
 * `resolveScriptFonts` (FF-18). The latin slot is always the renderer's design
 * font; a script slot that core fills from the latin family follows it too.
 * A language core cannot resolve is reported (`language-preview-unresolved`) and every slot repeats the latin family.
 */
function scriptProfile(presentation, index, design, context, language) {
  let resolved;
  try { resolved = resolveScriptFonts(presentation, { slideIndex: index, ...(context.options.catalogs !== undefined ? { catalogs: context.options.catalogs } : {}), ...(language === undefined ? {} : { language }) }); }
  catch (error) {
    reportLanguageDiagnostic(context, { code: "language-preview-unresolved", path: "language",
      message: "Script fonts could not be resolved (" + (error instanceof Error ? error.message : String(error)) + "), so the preview uses the design font for every script, sets no lang and lays out every paragraph left to right." });
  }
  const slots = role => {
    const latin = design.fonts[role];
    const slot = key => !resolved || resolved.sources?.[key] === "latin" || resolved.sources?.[key] === "schemeFamily" ? latin : resolved[role]?.[key] ?? latin;
    return { latin, eastAsian: slot("eastAsian"), complexScript: slot("complexScript") };
  };
  return {
    heading: slots("heading"),
    body: slots("body"),
    ...(resolved?.supplement ? { supplement: resolved.supplement } : {}),
    script: resolved?.script ?? "Zzzz",
    ...(resolved?.scriptRole ? { scriptRole: resolved.scriptRole } : {}),
    ...(resolved ? { bcp47: resolved.bcp47, lang: resolved.lang, languageSource: resolved.languageSource, direction: resolved.direction } : {}),
    rtl: resolved?.rtl === true,
    serif: design.fontScheme?.type === "serif"
  };
}

/**
 * FR-13: a weight the author asked for (a run's, a block's or an overlay's `weight`, design.tag.weight: core's TextStyle.requestedWeight)
 * that the loaded faces do not hold is drawn with the nearest face they do; reported once per resolvePresentation call, family and weight.
 * The PPTX writes the named face of that weight where OPF's font policy knows one, else the family regular (under 600) or bold (from 600),
 * which the PPTX export reports (export-lossy). Engine-chosen weights are not reported.
 */
function reportWeightSubstitutions(context, geometry, textMeasurement) {
  if (typeof textMeasurement?.resolveFont !== "function") return;
  const styles = [];
  const visit = (style, fit) => {
    if (style?.requestedWeight !== undefined) styles.push(style);
    for (const line of fit?.richLines ?? []) for (const fragment of line.fragments) if (fragment.kind !== "tab" && fragment.style?.requestedWeight !== undefined) styles.push(fragment.style);
  };
  for (const item of geometry.items ?? []) visit(item.textStyle, item.text);
  for (const entry of [...geometry.decoration ?? [], ...geometry.overlayShapes ?? []]) visit(entry.textStyle, entry.text);
  context.weightDiagnostics ??= new Set();
  for (const style of styles) {
    const family = style.sourceFontFamily ?? style.fontFamily, weight = style.requestedWeight, key = `${family} ${weight}`;
    if (context.weightDiagnostics.has(key)) continue;
    let resolution;
    try { resolution = textMeasurement.resolveFont({ ...style, fontFamily: family, fontWeight: weight }); } catch { continue; }
    // FR-13 (Q8, option C): a weight drawn with the stand-in of its named face (Arial 900: Arial Black, drawn as Montserrat Black) is
    // reported with the stand-in's name; the named face itself, where it is loaded, is what PowerPoint draws and is not reported.
    if (resolution?.standIn && resolution.weightFace) {
      context.weightDiagnostics.add(key);
      context.options.onDiagnostic?.({
        code: "font-weight-substituted", ...(style.path ? { path: style.path } : {}), fontFamily: family, weight, drawnWeight: resolution.resolvedWeight,
        weightFace: resolution.weightFace, standIn: resolution.standIn,
        message: `'${family}' at weight ${weight} is the face '${resolution.weightFace}', which the PPTX names and PowerPoint draws. It is not loaded, so the preview draws its stand-in '${resolution.standIn}' at weight ${resolution.resolvedWeight}: about as wide, so lines break as in PowerPoint, but another design. Load '${resolution.weightFace}' (a system font) to preview it exactly.`
      });
      continue;
    }
    if (!Number.isFinite(resolution?.resolvedWeight) || resolution.resolvedWeight === weight) continue;
    context.weightDiagnostics.add(key);
    context.options.onDiagnostic?.({
      code: "font-weight-substituted", ...(style.path ? { path: style.path } : {}), fontFamily: family, weight, drawnWeight: resolution.resolvedWeight,
      message: `No loaded face of '${family}' has weight ${weight}; the preview draws its ${resolution.resolvedWeight} face (${resolution.resolvedFamily}). The PPTX writes the family's named face of weight ${weight} where OPF's font policy knows one (such as Segoe UI Light), else the family ${weight >= 600 ? 'bold' : 'regular'}, so PowerPoint can draw it heavier or lighter than the preview, and its line widths can differ where no metric-compatible face of that weight exists.`
    });
  }
}

/** Report a language diagnostic once per resolvePresentation call. */
function reportLanguageDiagnostic(context, diagnostic) {
  context.languageDiagnostics ??= new Set();
  if (context.languageDiagnostics.has(diagnostic.code)) return;
  context.languageDiagnostics.add(diagnostic.code);
  context.options.onDiagnostic?.(diagnostic);
}

/**
 * Report a glyph fallback once per resolvePresentation call, family pair and path (FF-19).
 * It is a note, not an error: the face the font scheme resolved to lacks glyphs for the text,
 * so a bundled face that has them draws those characters. The PPTX still names the chosen font.
 */
function reportGlyphFallback(context, note) {
  // #1530: a space the face lacks (U+202F in a date or a grouped number) draws nothing, so there is nothing to tell the author.
  if (!Array.isArray(note.codes)) {
    const characters = [...note.characters].filter(character => !/^\p{Zs}$/u.test(character));
    if (!characters.length) return;
    note = { ...note, characters };
  }
  context.glyphFallbackDiagnostics ??= new Set();
  const key = `${note.fontFamily}\u0000${note.fallbackFamily}\u0000${note.placeholder ?? ""}\u0000${note.path ?? ""}`;
  if (context.glyphFallbackDiagnostics.has(key)) return;
  context.glyphFallbackDiagnostics.add(key);
  // FF-45: a symbol-encoded family's note lists the codes drawn as their Unicode equivalents, or as the placeholder.
  const symbol = Array.isArray(note.codes);
  const codes = symbol ? note.codes.slice(0, 8).map(code => `0x${code}`).join(", ") : "";
  context.options.onDiagnostic?.({
    code: "font-glyph-fallback",
    ...(note.path ? { path: note.path } : {}),
    // The note is reported once per family pair and path: it names characters the face lacks, such as these, not every one.
    message: symbol
      ? (note.placeholder
        ? `'${note.fontFamily}' is symbol-encoded; codes such as ${codes} have no Unicode equivalent that a loaded face draws, so the preview draws the placeholder '${note.placeholder}' with '${note.fallbackFamily}'. The PPTX keeps the chosen font and the original codes.`
        : `'${note.fontFamily}' is symbol-encoded and not bundled; the preview draws codes such as ${codes} as their Unicode equivalents with '${note.fallbackFamily}'. The PPTX keeps the chosen font and the original codes.`)
      : `'${note.fontFamily}' lacks glyphs for characters such as ${note.characters.slice(0, 8).map(character => `U+${character.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`).join(", ")}; the preview draws those with '${note.fallbackFamily}'. The PPTX keeps the chosen font.`,
    fontFamily: note.fontFamily,
    fallbackFamily: note.fallbackFamily,
    scripts: [...note.scripts],
    characters: [...note.characters],
    ...(symbol ? { codes: [...note.codes], ...(note.placeholder ? { placeholder: note.placeholder } : {}) } : {})
  });
}

function contentPayloadFromHost(host, path) {
  if (!isPlainObject(host)) {
    return { type: "text", field: "text", value: host, path };
  }

  for (const field of ROOT_PAYLOAD_FIELDS) {
    if (host[field] !== undefined) {
      return {
        type: host.type ?? FIELD_TYPE[field],
        field,
        value: host[field],
        path: `${path}.${field}`
      };
    }
  }

  return {
    type: "text",
    field: "text",
    value: stableJson(host),
    path
  };
}

function slideRootContent(slide, slidePath) {
  const items = [];
  for (const field of ROOT_PAYLOAD_FIELDS) {
    if (slide[field] !== undefined) {
      items.push({
        type: slide.type ?? FIELD_TYPE[field],
        field,
        value: slide[field],
        path: `${slidePath}.${field}`
      });
    }
  }
  return items;
}

function blockContent(slide, slidePath) {
  if (!Array.isArray(slide.blocks)) return [];
  return slide.blocks.map((block, index) => contentPayloadFromHost(block, `${slidePath}.blocks.${index}`));
}

// The core catalog options every resolution takes: the host's catalogs, unchanged, and its strict reference policy.
function catalogOptions(options) {
  return { ...(options.catalogs !== undefined ? { catalogs: options.catalogs } : {}), ...(options.strictReferences === true ? { strictReferences: true } : {}) };
}

function resolveContext(presentation, index, context) {
  try {
    return resolveSlideContext(presentation, index, {
      fonts: { textMeasurement: context.options.textMeasurement },
      ...catalogOptions(context.options),
      date: context.options.date
    });
  } catch (error) {
    // Strict references: core refuses a reference that resolves nowhere (OPFUnresolvedReferenceError) instead of falling back.
    if (Array.isArray(error?.diagnostics) && error.diagnostics.some(entry => entry?.code === "unresolved-reference")) {
      throw new OPFRenderError("unresolved-reference", error.message, { diagnostics: error.diagnostics, path: error.diagnostics[0].path, cause: error.message });
    }
    throw error;
  }
}

function bindSlide(presentation, index, context) {
  const slidePath = `slides.${index}`;
  // Core resolves the slide's canvas, layout, theme, color scheme, font scheme and family names the one way every engine must
  // (slide design, deck design, theme, engine default), from the records the document embeds and the catalogs the host
  // registered (`options.catalogs`, passed unchanged); `fonts` carries the measurement the host loaded. A slide with no
  // `layout` composes automatically; one whose reference resolves nowhere does too, with an `unresolved-reference` diagnostic,
  // or the render fails under `strictReferences`.
  const slideContext = resolveContext(presentation, index, context);
  // FA-31: every string the slide draws (titles, body text, table cells, notes) is the substituted slide: {{slide.number}}, {{slide.section}} and
  // {{deck.slideCount}} hold this slide's number, its section and the deck's slide count, the same values the furniture draws. Core resolved them.
  const slide = slideContext.slide;
  const layout = slideContext.options.layout;
  const contentItems = slideRootContent(slide, slidePath);
  const blocks = blockContent(slide, slidePath);

  const design = resolveDesign(presentation, slide, slideContext);
  // Private native-font analysis maps authored roles before planning; generated fallback names remain raw.
  if (context.mapInputFamily) design.fonts = Object.fromEntries(Object.entries(design.fonts).map(([role, family]) => [role, context.mapInputFamily(family)]));
  // Script fonts (FF-19): each text run is measured and drawn with its script
  // slot's face; the latin slot stays the design font scheme's family.
  // The slots name the authored families. `design.fonts` is replaced below by the families the registry draws (Arabic Typesetting
  // becomes Noto Naskh Arabic), and a run language's profile is built later, on first use: built from the drawn families, a slot that
  // repeats the scheme's family (an `ar` run in an English deck on the arabic-typesetting scheme) named the replacement, whose policy
  // row has no size multiplier, so that run was drawn at full size while the deck's own Arabic was drawn at the multiplier.
  const slotDesign = { ...design };
  const scriptFonts = createScriptFonts(scriptProfile(presentation, index, slotDesign, context), context.options.textMeasurement, {
    glyphFallback: context.options.glyphFallback,
    onFallback: note => reportGlyphFallback(context, note)
  });
  // FA-13: a run with its own language (TextRun.language, which core puts on the fragment style as `lang`) is measured and drawn with the
  // script fonts of that language (the Japanese or the Simplified Chinese face for Han text); every other run uses the deck's.
  const languageScripts = new Map();
  const scriptFontsFor = lang => {
    if (typeof lang !== "string" || !lang) return undefined;
    if (!languageScripts.has(lang)) {
      let own;
      try {
        const profile = scriptProfile(presentation, index, slotDesign, context, lang);
        own = profile.languageSource === "option" && profile.bcp47?.toLowerCase() !== scriptFonts.profile?.bcp47?.toLowerCase()
          ? createScriptFonts(profile, context.options.textMeasurement, { glyphFallback: context.options.glyphFallback, onFallback: note => reportGlyphFallback(context, note) })
          : undefined;
      } catch { own = undefined; }
      languageScripts.set(lang, own);
    }
    return languageScripts.get(lang);
  };
  let textMeasurement = scriptFonts.textMeasurement ?? context.options.textMeasurement;
  if (scriptFonts.textMeasurement) {
    const deckMeasurement = scriptFonts.textMeasurement;
    const pick = style => scriptFontsFor(style?.lang)?.textMeasurement ?? deckMeasurement;
    textMeasurement = { ...deckMeasurement, measure: (text, size, style) => pick(style).measure(text, size, style) };
    if (typeof deckMeasurement.outlineBounds === "function") textMeasurement.outlineBounds = (text, size, style) => (pick(style).outlineBounds ?? deckMeasurement.outlineBounds)(text, size, style);
  }
  // Only the outer native preparation resolver retains substituted chosen families/weights. Raw glyph planning stays physical.
  if (context.resolveInputStyle && textMeasurement) textMeasurement = {...textMeasurement, resolveStyle: context.resolveInputStyle};
  if (context.mapInputFamily && textMeasurement) {
    const raw = textMeasurement, style = value => value && typeof value.fontFamily === "string" ? {...value, fontFamily: context.mapInputFamily(value.fontFamily)} : value;
    textMeasurement = {...raw, measure: (text, size, value) => raw.measure(text, size, style(value))};
    for (const name of ["resolveStyle", "resolveFont"]) if (typeof raw[name] === "function") textMeasurement[name] = (value, ...rest) => raw[name](style(value), ...rest);
    if (typeof raw.outlineBounds === "function") textMeasurement.outlineBounds = (text, size, value) => raw.outlineBounds(text, size, style(value));
  }
  // fontScheme.accent (the tag and quote text) takes the same look-alike policy.
  // RR-17 (FF-41): a family that names its weight (Arial Black, Segoe UI Semibold and Light) keeps its own name through composition, so each run
  // resolves it again and draws the replacement's encoded weight (Montserrat 900, Red Hat Display 600 and 300); resolving the role to the
  // replacement family first would draw every run at 400 or 700 and measure it that way. Every other family resolves once, here.
  // A symbol-encoded family (Symbol, Wingdings, Webdings; FF-45) keeps its name too: each run resolves it again and the script-font planner
  // maps the run's private-use codes through the symbol table (symbol-fonts.js), as it does for a symbol run. Resolving the role to the open
  // symbol face here would drop the encoding, and the codes would reach a face with no glyph for them (missing-glyph).
  // FR-13: a role that resolved to an alternate of its policy row (Aptos Display to Carlito, because the registry holds no Intos Display
  // 700 yet) keeps its name too, so each run resolves it again: a run at an author's weight (a title at 300) then finds the declared
  // replacement's nearest face as a registry holding every face does, and a run at the role's own weight still draws the alternate.
  // The rule is core's resolveDrawnFontFamilies, which validate and paginate compose with too (WI-1, P24); the renderer decides
  // the exceptions from the font policy and symbol tables it already holds.
  // FR-13 (Q8, option C): so does a family the font policy names weight faces of (Arial: Arial Black), so a run at an author's weight
  // (Arial at 900) resolves Arial again and finds Arial Black or its stand-in (font-registry.js pickFace); its other runs draw as before.
  design.fonts = resolveDrawnFontFamilies(design.fonts, textMeasurement, (named, resolved) => isSymbolEncodedFamily(named) || (fontPolicyFor(named)?.replacement?.weight !== undefined || hasPolicyWeightFaces(named)) && resolved.toLowerCase() !== named.toLowerCase() || resolvedToAlternate(named, resolved));
  const geometry = composeSlide(slide, { ...slideContext.options, fontFamilies: design.fonts, textRasterPadding:context.options.textRasterPadding, textMeasurement, ...(typeof context.options.pictureLuminance === "function" ? { pictureLuminance: context.options.pictureLuminance } : {}), ...(typeof context.options.pictureSizes === "function" ? { pictureSizes: context.options.pictureSizes } : {}) });
  reportWeightSubstitutions(context, geometry, textMeasurement);
  return {
    scriptFonts,
    scriptFontsFor,
    textMeasurement,
    geometry,
    assets: presentation.assets ?? {},
    // RR-54: the whole document, so a chart reads its dataset and a trace path can tell a dataset-backed chart from an inline one.
    presentation,
    index,
    path: slidePath,
    slide,
    layout,
    design,
    contentItems,
    blocks
  };
}

// `options.fonts` is the handle `loadFonts()` returns (or any object with a `textMeasurement` and, to embed faces in the SVG, an
// `embeddedFonts` list). The renderer reads the two as plain options from here on. `text` (RR-74) says how the SVG draws text:
// `"fonts"` (default) embeds the faces the slide draws, cut to its glyphs when the handle carries `subsets` (RR-61, RR-65);
// `"system"` embeds no face and names the families, for a host whose page already holds them; `"paths"` draws glyph outlines with
// the handle's `outlines` engine, so the SVG needs no font (RR-64). `subsetFonts: false` embeds whole faces.
const TEXT_MODES = ["fonts", "system", "paths"];
function normalizeOptions(options) {
  rejectRenamedOptions(options, "invalid-render-options");
  const { fonts, text = "fonts", subsetFonts, ...rest } = options ?? {};
  if (!TEXT_MODES.includes(text)) throw new OPFRenderError("invalid-render-options", 'text must be "fonts", "system" or "paths".', { option: "text", value: text });
  if (subsetFonts !== undefined && typeof subsetFonts !== "boolean") throw new OPFRenderError("invalid-render-options", "subsetFonts must be true or false.", { option: "subsetFonts" });
  if (typeof fonts === "string" || Array.isArray(fonts)) throw new OPFRenderError("invalid-render-options", "Drawing a deck needs the fonts handle loadFonts() returns (from /fonts-node or /fonts-browser): it measures the text. Font folders are read by toPng and toPdf for SVG input.", { option: "fonts" });
  if (text === "paths" && typeof fonts?.outlines?.outlineSlideText !== "function") throw new OPFRenderError("text-as-paths-needs-fonts", 'text: "paths" needs the fonts handle loadFonts() returns (from /fonts-node or /fonts-browser), passed as `fonts`.', { option: "text" });
  return { ...rest, textMeasurement: fonts?.textMeasurement, embeddedFonts: text === "system" ? undefined : fonts?.embeddedFonts, ...(text === "paths" ? { outlines: fonts.outlines } : {}), ...(subsetFonts !== false && fonts?.subsets ? { subsets: fonts.subsets } : {}) };
}

/**
 * Resolve a presentation for drawing: template variables filled, the boundary check passed, and every slide bound to its
 * layout, design, script fonts and composed geometry. `toSvg` draws from this.
 */
export function resolvePresentation(input, options = {}, { slides } = {}) {
  return resolveDeck(input, normalizeOptions(options), Array.isArray(slides) ? () => new Set(slides) : undefined);
}

// `wanted(count)` names the 0-based slides to bind (CE-20): a slide is composed on its own, so drawing one slide of a long deck binds that slide
// only, and the others are left undefined. Without it every slide is bound.
function resolveDeck(input, options, wanted) {
  const presentation = resolveTemplateInput(readableHere(input), options);
  if (options.validate !== false) {
    assertValidBoundary(presentation, options);
  }

  const context = { presentation, options };
  const only = wanted?.(presentation.slides.length);
  const slides = presentation.slides.map((_, index) => (only && !only.has(index) ? undefined : bindSlide(presentation, index, context)));

  return {
    presentation,
    engineDefaults,
    slides
  };
}

/**
 * The deck as SVG (RR-73): `toSvg(deck)` gives every slide, in order, as an array; `toSvg(deck, 3)` the third slide as one string
 * (slides count from 1); `toSvg(deck, "1-3")` (`"2,4"`, `"5-"`, the CLI's --slides syntax, or a list such as `[1, 3]`) the selected slides as an array. The
 * second argument may be the options instead, told apart by type. `skipHidden: true` leaves slides marked `hidden` out of the
 * whole deck (the sequence the player presents); a selection draws exactly the slides it names.
 */
export function toSvg(input, slides, options) {
  if (slides !== null && typeof slides === "object" && !Array.isArray(slides)) { options = slides; slides = undefined; }
  const drawn = normalizeOptions(options ?? {});
  // Only the slides drawn are bound (the whole deck when every slide is drawn).
  const resolved = resolveDeck(input, drawn, slides === undefined ? undefined : (count) => {
    if (typeof slides === "number") return new Set([slides - 1]);
    try { return new Set(selectSlides(slides, count).map((number) => number - 1)); } catch { return new Set(); }
  });
  if (typeof slides === "number") return renderNumberedSlide(resolved, slides, drawn);
  const count = resolved.slides.length;
  const numbers = slides === undefined
    ? resolved.slides.map((_, index) => index + 1).filter(number => !(options?.skipHidden === true && resolved.presentation.slides[number - 1]?.hidden === true))
    : selectSlides(slides, count);
  return numbers.map(number => renderResolvedSlide(resolved, number - 1, drawn));
}

/**
 * One slide drawn for an editor: its SVG, byte for byte `toSvg(input, slide, options)`, and the geometry that SVG was drawn from,
 * `resolvePresentation(...).slides[slide - 1].geometry`. The deck is checked and the slide composed once, where the two calls do each twice.
 */
export function drawSlide(input, slide, options) {
  const drawn = normalizeOptions(options ?? {});
  const resolved = resolveDeck(input, drawn, () => new Set([slide - 1]));
  const svg = renderNumberedSlide(resolved, slide, drawn);
  return { svg, geometry: resolved.slides[slide - 1].geometry };
}

// One slide by its public number (from 1).
function renderNumberedSlide(resolved, slide, options) {
  const count = resolved.slides.length;
  if (!Number.isInteger(slide) || slide < 1 || slide > count) throw new OPFRenderError("slide-out-of-range", `Slide ${slide} is not in the presentation, which has ${count} slide${count === 1 ? "" : "s"} (slides count from 1).`, { slide, slideCount: count });
  return renderResolvedSlide(resolved, slide - 1, options);
}

// FR-03: the ids the slide links of the deck name, collected once per resolved deck.
function linkedSlideIds(resolved) {
  return (resolved.slideLinkIds ??= new Set(collectSlideLinks(resolved.presentation.slides).map(entry => entry.id)));
}

function renderResolvedSlide(resolved, slideIndex, options) {
  const bound = resolved.slides[slideIndex];
  // Paint with the same script-aware measurement composition used.
  options = { ...options, ...(bound.textMeasurement ? { textMeasurement: bound.textMeasurement } : {}), _diagnosticPaths: new Set() };
  // opf#250: with `reveals`, what waits for a click says so (`stepped`). Every other output draws the finished slide.
  const reveal = options.reveals === true ? slideReveal(resolved.presentation, slideIndex) : undefined;
  const morph = options.reveals === true ? slideMorph(resolved.presentation, slideIndex, { catalogs: options.catalogs }) : [];
  options._morph = morph.length ? morph : undefined;
  options._reveal = reveal?.steps.length || morph.length ? reveal : undefined;
  const script = bound.scriptFonts?.profile;
  // Only a language the document names sets lang; the renderer default does not.
  const lang = script?.languageSource === "document" || script?.languageSource === "option" ? script.bcp47 : undefined;
  const { width, height } = bound.design.dimensions;
  // The title may be TextRun[] (FA-10): the accessible name is its plain text.
  const title = (Array.isArray(bound.slide.title) ? flattenText(bound.slide.title) : bound.slide.title) ?? resolved.presentation.name ?? `Slide ${slideIndex + 1}`;
  let content = [
    renderBackground(bound, width, height, options),
    // opf#1783: core's automatic scrims over a gradient no chart text reads on.
    ...(bound.geometry.backgroundScrims ?? []).map((scrim, index) => renderPictureScrim(scrim, index, bound, options)),
    // FR-26: design.decoration, on the background and below everything else.
    renderDecoration(bound, options),
    renderBranding(bound, resolved.presentation, width, height, options),
    // SH-04: the back layer of the overlay, above the background and the watermark, below the content and the furniture.
    renderOverlayShapes(bound, options, "back"),
    renderSteps(bound, options),
    renderArrangements(bound, options),
    renderTitleRule(bound, options),
    renderBlockRules(bound, options),
    renderTagChip(bound, options),
    ...renderSlideContent(bound, width, height, options),
    renderIcons(bound, options),
    // RR-34: the footnote area core reserved above the footer band, after the content and before the furniture.
    renderFootnotes(bound, options, drawHelpers),
    renderFurniture(bound, resolved.presentation, width, height, options, "header"),
    renderFurniture(bound, resolved.presentation, width, height, options, "footer"),
    // SH-04: the slide's overlay (geometry.overlayShapes) over everything, in array order.
    renderOverlayShapes(bound, options, "front")
  ].filter(Boolean);
  // RR-64: text as glyph outlines. The used-face rule below then embeds only the faces of text that stays text.
  let glyphs = "";
  if (options.outlines) {
    const outlined = options.outlines.outlineSlideText(content, { rootStyle: lang ? { lang } : {}, report: diagnostic => reportDiagnostic(diagnostic, options), fail: (code, message) => new OPFRenderError(code, message, { slideIndex }) });
    content = outlined.content;
    glyphs = outlined.defs;
  }
  const children = [glyphs, renderEmbeddedFonts(embeddedFontsFor(options.embeddedFonts, content, options.subsets, diagnostic => reportDiagnostic(diagnostic, options))), ...content].filter(Boolean);
  // FF-44: Chromium (123+) trims adjacent fullwidth punctuation by default (CSS text-spacing-trim: normal; a sequence such as
  // 「」。 is up to 10 percent narrower), but measurement and PowerPoint advance every such character by its full width, so the browser
  // would stretch the glyphs back to the pinned textLength. space-all keeps the drawn advances equal to the measured ones. Only slides
  // that draw such punctuation carry it, so other output is unchanged.
  const drawn = content.join("");
  const trimsPunctuation = /[　-〿＀-￯]/.test(drawn) || (script?.scriptRole === "eastAsian" && /[‘-”]/.test(drawn));

  return tag(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      // FA-30: a labeled container, not an image: role="img" makes every text node inside presentational.
      role: "group",
      "aria-roledescription": "slide",
      "aria-label": title,
      // FR-03: the id of a slide another slide links to (`slide:<id>`), so a PDF page knows which slide it is. Other slides stay as they were.
      "data-opf-slide": linkedSlideIds(resolved).has(bound.slide.id) ? bound.slide.id : undefined,
      viewBox: `0 0 ${width} ${height}`,
      width,
      height,
      lang,
      "xml:lang": lang,
      style: trimsPunctuation ? "text-spacing-trim:space-all" : undefined,
      ...traceAttrs(options, bound.path)
    },
    `\n${children.join("\n")}\n`
  );
}

// opf#2065: a see-through background lies on the page, or on the color of a dark variant the design names, so its light text reads.
function renderBackground(bound, width, height, options) {
  const background = bound.design.background, ground = bound.design.roles.ground;
  const drawn = renderBackgroundFill(bound, width, height, options);
  if (bound.geometry.backgroundImage || !isPlainObject(background) || (background.opacity ?? 1) >= 1 || !ground || ground.toUpperCase() === "#FFFFFF") return drawn;
  return `${tag("rect", { ...HIDDEN, x: 0, y: 0, width, height, fill: ground })}\n${drawn}`;
}

function renderBackgroundFill(bound, width, height, options) {
  const background = bound.design.background;
  // An image background (core SlideComposition.backgroundImage) fills the canvas and moves nothing.
  if (bound.geometry.backgroundImage) return renderBackgroundImage(bound.geometry.backgroundImage, bound, width, height, options);
  if (isPlainObject(background) && background.type === "gradient") {
    const id = `opf-s${bound.index + 1}-background`;
    if ((background.gradient.type ?? "linear") !== "linear") {
      // A round or rectangle gradient spreads from the middle of the slide, as in a shape of the slide's size.
      const { defs, elements } = gradientBackdrop(background.gradient, id, { x: 0, y: 0, width, height }, { tag, resolveColorRef: (value, fallback) => resolveBackgroundColor(value, bound.design, fallback) });
      return tag("g", { ...HIDDEN, opacity: background.opacity ?? 1, ...traceAttrs(options, `${bound.path}.design.background`) }, tag("defs", {}, defs) + elements);
    }
    const stops = Array.isArray(background.gradient?.stops) ? background.gradient.stops : [];
    const angle=(Number(background.gradient.angle)*Math.PI)/180;
    const dx=Math.cos(angle)*50,dy=Math.sin(angle)*50;
    const stopTags = stops.map((stop, index) => tag("stop", {
      offset: stableNumber((stop.position ?? index / Math.max(1, stops.length - 1)) * 100) + "%",
      "stop-color": resolveBackgroundColor(stop.color, bound.design, bound.design.colors.background)
    }));
    return [
      tag("defs", traceAttrs(options, `${bound.path}.design.background`), tag("linearGradient", {
        id,
        x1: `${50-dx}%`,
        x2: `${50+dx}%`,
        y1: `${50-dy}%`,
        y2: `${50+dy}%`
      }, stopTags.join(""))),
      tag("rect", {
        ...HIDDEN,
        x: 0,
        y: 0,
        width,
        height,
        fill: `url(#${id})`,
        opacity: background.opacity ?? 1,
        ...traceAttrs(options, `${bound.path}.design.background`)
      })
    ].join("\n");
  }
  if(isPlainObject(background) && background.type==='pattern'){
    const pattern=background.pattern??{},id=`opf-s${bound.index+1}-pattern`,color=resolveBackgroundColor(pattern.foregroundColor,bound.design,bound.design.colors.text),preset=pattern.preset;
    // RR-07: every DrawingML preset (core PATTERN_PRESETS) is an 8x8 bitmap, one unit per 1/96 inch, anchored at the slide origin.
    // diagStripe is the engine id that PPTX export writes as wdUpDiag, so both draw the same rising stripe.
    const runs=patternRuns(preset);
    const mark=runs?tag('path',{d:runs.map(run=>`M${run.x} ${run.y}h${run.width}v1h-${run.width}z`).join(''),fill:color,'shape-rendering':'crispEdges'}):'';
    if(!mark)reportDiagnostic({code:'unsupported-pattern',path:`${bound.path}.design.background.pattern.preset`,message:`Pattern ${preset} is not implemented by the SVG preview.`},options);
    return tag('g',{...HIDDEN,opacity:background.opacity??1},tag('rect',{width,height,fill:bound.design.backgroundFill??bound.design.colors.background})+tag('defs',{},tag('pattern',{id,width:8,height:8,patternUnits:'userSpaceOnUse'},mark))+tag('rect',{width,height,fill:`url(#${id})`}));
  }
  return tag("rect", {
    ...HIDDEN,
    x: 0,
    y: 0,
    width,
    height,
    opacity: isPlainObject(background) && background.type !== 'image' ? background.opacity ?? 1 : 1,
    fill: bound.design.backgroundFill ?? bound.design.colors.background,
    ...traceAttrs(options, `${bound.path}.design.background`)
  });
}

// FA-22 image background, in the paint order of the geometry contract: the canvas color (the color scheme's default slide
// background), the picture (recolor and opacity on its pixels only, as for an image block), then the overlay (the whole canvas
// or an edge band). cover, contain
// and stretch use the shared fit math with the focus point; tile repeats the picture at its intrinsic size (1 picture px = 1
// reference px) from the canvas top-left. alt is the picture's accessible name; without alt the picture is decorative.
function renderBackgroundImage(background, bound, width, height, options) {
  const canvas = tag("rect", { ...HIDDEN, x: 0, y: 0, width, height, fill: bound.design.backgroundColor ?? bound.design.colors.background, ...traceAttrs(options, `${bound.path}.design.background`) });
  // A drawing is its own marks in the slide's colors, whatever the asset's file shows.
  const source = background.drawing ? drawingSource(background.drawing) : background.src;
  const item = { value: background.alt === undefined ? source : { src: source, alt: background.alt }, path: background.path };
  const drawOptions = { ...options, imageDecorative: background.alt === undefined || background.alt === "" };
  const picture = background.fit === "tile"
    ? renderTiledImage(item, background.box, bound, drawOptions)
    : renderImage(item, background.box, bound, { ...drawOptions, imageFit: background.fit, imageFocus: background.focus, imagePicture: background.picture });
  // An unresolved source draws the ordinary placeholder at the background's opacity (as 0.14 did), without recolor or overlay.
  if (isImagePlaceholder(picture)) return [canvas, background.opacity !== undefined ? tag("g", { opacity: background.opacity }, picture) : picture].join("\n");
  const id = `opf-s${bound.index + 1}-background`, matrix = imageRecolorMatrix(background.recolor, bound);
  const defs = matrix ? tag("defs", {}, tag("filter", { id: `${id}-recolor`, "color-interpolation-filters": "sRGB" }, tag("feColorMatrix", { type: "matrix", values: matrix }))) : "";
  const pixels = matrix || background.opacity !== undefined ? tag("g", { filter: matrix ? `url(#${id}-recolor)` : undefined, opacity: background.opacity === undefined ? undefined : preciseNumber(background.opacity) }, picture) : picture;
  return [canvas, defs, pixels, background.overlay ? renderImageOverlay(background.overlay, bound, options) : (background.scrims ?? []).map((scrim, index) => renderPictureScrim(scrim, index, bound, options)).join("\n")].filter(Boolean).join("\n");
}

// LH-02: core's automatic scrims under the text on a picture (backgroundImage.scrims) in the slide background color: each a rectangle filled
// with a linear gradient along its axis whose stops carry the opacity (a band of one opacity is a plain fill), the geometry the PPTX
// export writes as a native gradient fill. It replaces RR-96's renderer-own 40% scrim on a picture that names its tone.
function renderPictureScrim(scrim, index, bound, options) {
  const trace = options.trace ? { "data-opf-scrim": scrim.edge ?? scrim.form } : {};
  const rect = { ...HIDDEN, x: stableNumber(scrim.box.x), y: stableNumber(scrim.box.y), width: stableNumber(scrim.box.width), height: stableNumber(scrim.box.height) };
  if (scrim.stops.every(stop => stop.opacity === scrim.opacity)) return tag("rect", { ...rect, fill: scrim.color, "fill-opacity": preciseNumber(scrim.opacity), ...trace });
  const id = `opf-s${bound.index + 1}-scrim-${index + 1}`, vertical = scrim.axis === "vertical";
  const stops = scrim.stops.map(stop => tag("stop", { offset: preciseNumber(stop.position), "stop-color": scrim.color, "stop-opacity": preciseNumber(stop.opacity) })).join("");
  return tag("defs", {}, tag("linearGradient", { id, x1: 0, y1: 0, x2: vertical ? 0 : 1, y2: vertical ? 1 : 0 }, stops)) + tag("rect", { ...rect, fill: `url(#${id})`, ...trace });
}

// tile: a pattern cell of the picture's intrinsic size, anchored at the canvas origin.
function renderTiledImage(item, box, bound, options) {
  const { source, drawable } = resolveImageSource(item, bound, options);
  if (!drawable) return renderImage(item, box, bound, options);
  const size = intrinsicImageSize(source) ?? { width: Math.min(box.width, box.height) / 4, height: Math.min(box.width, box.height) / 4 };
  const id = `opf-s${bound.index + 1}-background-tile`;
  const cell = tag("image", { x: 0, y: 0, width: stableNumber(size.width), height: stableNumber(size.height), href: source, preserveAspectRatio: "none" });
  return tag("defs", {}, tag("pattern", { id, x: 0, y: 0, width: stableNumber(size.width), height: stableNumber(size.height), patternUnits: "userSpaceOnUse" }, cell))
    + tag("rect", { x: box.x, y: box.y, width: box.width, height: box.height, fill: `url(#${id})`, ...imageAccessibility(normalizeAsset(item.value), options), ...traceAttrs(options, item.path) });
}

// FA-22 image block (core ComposedItem.image): the picture in its frame (image.box) with the block's fit and focus, clipped to
// the frame's shape unless it is a rectangle, with recolor and opacity on the pixels only; then the line centered on the shape
// outline; then the overlay (the frame's shape, or an edge band). The outlines are core's imageShape() paths, so the preview
// draws exactly the native preset geometry, in the paint order the export writes. A placed block (image.placement) arrives
// with its band as the region and needs nothing else. An unresolved source keeps the ordinary placeholder without treatments.
function renderImageBlock(item, bound, options) {
  const image = item.image;
  if (!image) throw new OPFRenderError("missing-image-geometry", "Image rendering requires a coordinated core build with image block geometry (ComposedItem.image).", { path: item.path });
  const picture = renderImage(item, image.box, bound, { ...options, imageFit: image.fit, imageFocus: image.focus, imagePicture: image.picture, imageDrawing: image.drawing });
  const trace = options.trace && image.placement ? { "data-opf-image-placement": image.placement.edge } : {};
  const labels = (image.callouts ?? []).map(callout => tag('g', options.trace ? {'data-opf-image-callout': callout.path} : {},
    tag('rect', {x: stableNumber(callout.box.x), y: stableNumber(callout.box.y), width: stableNumber(callout.box.width), height: stableNumber(callout.box.height), fill: bound.design.colors.background}) +
    renderTextBox(callout.text, callout.textBox, bound, {path: callout.path + '.text', fit: callout.fit, textStyle: callout.textStyle, fill: bound.design.colors.text, align: 'center', diagnosticsHandled: true, options}))).join('');
  if (isImagePlaceholder(picture)) return labels || Object.keys(trace).length ? tag('g', trace, picture + labels) : picture;
  const id = `opf-s${bound.index + 1}-image-${item.path.replace(/[^A-Za-z0-9]+/g, "-")}`, shape = image.shape, defs = [];
  // A sketched stroke (core stroke.sketched) clips the picture to its sketched outline, as PowerPoint draws it.
  const sketched = image.stroke?.sketched?.fills[0];
  const masked = sketched || (shape && shape.preset !== "rect");
  if (masked) defs.push(tag("clipPath", { id: `${id}-clip` }, tag("path", { d: sketched ?? shape.path })));
  const matrix = imageRecolorMatrix(image.recolor, bound);
  if (matrix) defs.push(tag("filter", { id: `${id}-recolor`, "color-interpolation-filters": "sRGB" }, tag("feColorMatrix", { type: "matrix", values: matrix })));
  let pixels = matrix || image.opacity !== undefined ? tag("g", { filter: matrix ? `url(#${id}-recolor)` : undefined, opacity: image.opacity === undefined ? undefined : preciseNumber(image.opacity) }, picture) : picture;
  if (masked) pixels = tag("g", { "clip-path": `url(#${id}-clip)` }, pixels);
  const children = [defs.length ? tag("defs", {}, defs.join("")) : "", pixels];
  // SH-02: the picture's stroke (renamed from border) takes every stroke property, along the frame's preset outline.
  // The cut edge of a picture cut along its block (core image.shape.line) has no line.
  if (image.stroke && shape?.line !== "") {
    const stroke = strokeElements(image.stroke, image.stroke.sketched?.lines[0] ?? shape?.line ?? shape?.path ?? rectanglePath(image.box), `${id}-stroke`, { box: image.box, closed: shape?.line === undefined, helpers: shapeHelpers(item, bound, options) });
    if (stroke.defs) children[0] = (children[0] ? children[0].replace(/<\/defs>$/, "") : "<defs>") + stroke.defs + "</defs>";
    children.push(stroke.elements);
  }
  // RR-105: the overlay covers the drawn picture; a contained picture whose aspect core could not read (a file or a host imageResolver's
  // source) is measured here, from the drawable source, as the PPTX export does.
  const overlay = image.overlay && !image.picture && image.fit === "contain" ? pictureOverlay(image, intrinsicImageAspect(resolveImageSource(item, bound, options).source)) : image.overlay;
  if (overlay) children.push(renderImageOverlay(overlay, bound, options));
  // image.shadow (core image.effects): a shape's shadow, cast by the picture with its line and its overlay as they are drawn.
  if (image.effects) {
    const effects = drawEffects({ effects: { shadow: image.effects.shadow }, effectScale: image.effects.scale, box: image.box }, id, shapeHelpers(item, bound, options));
    return tag("g", trace, (effects.defs ? tag("defs", {}, effects.defs) : "") + effects.wrap(children.filter(Boolean).join(""), "") + labels);
  }
  if (labels) children.push(labels);
  if (children.length === 2 && !children[0] && !Object.keys(trace).length) return pixels;
  return tag("g", trace, children.filter(Boolean).join(""));
}

// SH-02: what the shape drawing (src/shapes.js) needs from the renderer: its tag writer, the slide's colors and ColorRef resolution, and
// the text drawing of a composed item (a shape's text, fitted by core, drawn at the box it was fitted for).
function shapeHelpers(item, bound, options) {
  const colors = bound.design.colors;
  return {
    tag, idPrefix: `opf-s${bound.index + 1}`, trace: traceAttrs(options, item.path),
    colors: { primary: colors.primary, background: bound.design.backgroundColor ?? colors.background, text: colors.text, border: colors.border },
    resolveColorRef: (value, fallback) => resolveColorRef(value, bound, fallback),
    report: diagnostic => reportDiagnostic({ ...diagnostic, path: item.path }, options),
    // Each letter of a text on a curve as a text of its own, its baseline's middle at core's point, turned about it (or slanted, on a wave).
    // The letters are one image to assistive technology, named by the whole text.
    drawCurve: (shapeItem, fill, ground) => {
      const { curve } = shapeItem.shape, fragments = shapeItem.text.richLines[0].fragments, untraced = { ...options, trace: false };
      const letters = curve.glyphs.map(glyph => {
        const { style, run, fontSize } = fragments[glyph.fragment], linked = typeof run.link === "string" && LINK_URL.test(run.link);
        const color = run.color == null ? (linked ? colors.hyperlink : fill) : resolveTextColorRef(run.color, bound, fill, ground);
        const drawn = renderTextBox(glyph.text, { x: glyph.x - glyph.width / 2, y: glyph.y - fontSize, width: glyph.width, height: fontSize }, bound, {
          path: shapeItem.path, align: "center", coreBaseline: true, fit: { lines: [glyph.text], fontSize, lineHeight: fontSize, overflow: false }, textStyle: { ...style, letterSpacing: undefined }, fill: color, fontFamily: style.fontFamily, diagnosticsHandled: true, options: untraced });
        const n = value => preciseNumber(value), transform = glyph.rotate !== undefined ? `rotate(${n(glyph.rotate)} ${n(glyph.x)} ${n(glyph.y)})` : glyph.slant ? `matrix(1 ${n(glyph.slant)} 0 1 0 ${n(-glyph.slant * glyph.x)})` : undefined;
        return transform ? tag("g", { transform }, drawn) : drawn;
      }).join("");
      return tag("g", { role: "img", "aria-label": flattenText(shapeItem.payload.text), ...traceAttrs(options, `${shapeItem.path.replace(/\.(shape|path)$/, "")}.text`) }, letters);
    },
    drawText: (shapeItem, area, fill, ground) => {
      const drawn = shapeItem.shape.textDirection === "stacked" ? stackedText(shapeItem.payload.text) : shapeItem.payload.text;
      // FR-13: a plain text with lineHeight or paragraphSpacing is laid out by core as one run (a rich fit); any other plain shape text
      // keeps the plain text box it always had.
      const spaced = shapeItem.payload.lineHeight !== undefined || shapeItem.payload.paragraphSpacing !== undefined;
      const value = spaced && typeof drawn === "string" && shapeItem.text && "richLines" in shapeItem.text ? [drawn] : drawn;
      const config = { path: `${shapeItem.path.replace(/\.(shape|path)$/, "")}.text`, align: shapeItem.alignment ?? "center", fit: shapeItem.text, textStyle: shapeItem.textStyle, fill, ground, fontSize: 25, fontFamily: bound.design.fonts.body, fontWeight: shapeItem.shape.textBold ? 700 : 400, diagnosticsHandled: true, options };
      return Array.isArray(value) ? renderRichTextBox(value, area, bound, config) : renderTextBox(flattenText(value), area, bound, config);
    },
  };
}

// One overlay (shared by image backgrounds and image blocks): its outline filled with the color, the color's alpha times the
// overlay opacity.
function renderImageOverlay(overlay, bound, options) {
  const paint = imagePaint(overlay.color, bound, bound.design.colors.text);
  return tag("path", { ...HIDDEN, d: overlay.shape?.path ?? rectanglePath(overlay.box), fill: paint.color, "fill-opacity": preciseNumber(paint.alpha * overlay.opacity), ...(options.trace ? { "data-opf-image-overlay": overlay.path } : {}) });
}

// The placeholder renderImage draws for a source it cannot resolve.
const isImagePlaceholder = svg => svg.startsWith("<g") && svg.includes('data-opf-asset-status="unresolved"');

// Native alpha and color-matrix values keep 1/100000 precision; three decimals would drift.
const preciseNumber = value => String(Math.round(value * 1e6) / 1e6);

function rectanglePath(box) {
  return `M${stableNumber(box.x)} ${stableNumber(box.y)}H${stableNumber(box.x + box.width)}V${stableNumber(box.y + box.height)}H${stableNumber(box.x)}Z`;
}

// ColorRef -> opaque #RRGGBB plus the AA byte as alpha, as the native srgbClr + alpha.
// FR-20 (release lead, 2026-12-19): the slide background a chart's text stands on (core ChartSlidePaint), with the colors this preview draws:
// a gradient's stops and a pattern's two colors over the canvas color, or a picture with its whole-frame overlay (renderBackground).
function slideChartPaint(bound) {
  const background = bound.design.background, image = bound.geometry.backgroundImage;
  if (image) {
    const overlay = image.overlay;
    if (!overlay || overlay.edge) return { kind: "picture" };
    const paint = imagePaint(overlay.color, bound, bound.design.colors.text);
    return { kind: "picture", overlay: { color: paint.color, opacity: paint.alpha * overlay.opacity } };
  }
  const under = bound.design.backgroundFill ?? bound.design.colors.background, ground = bound.design.roles.ground, opacity = isPlainObject(background) ? background.opacity ?? 1 : 1;
  if (isPlainObject(background) && background.type === "gradient") {
    const stops = Array.isArray(background.gradient?.stops) ? background.gradient.stops : [];
    return { kind: "gradient", stops: stops.map((stop, index) => ({ color: resolveBackgroundColor(stop.color, bound.design, bound.design.colors.background), position: stop.position ?? index / Math.max(1, stops.length - 1) })), opacity, under: ground ?? under };
  }
  if (isPlainObject(background) && background.type === "pattern") {
    const marks = patternRuns(background.pattern?.preset) ? [resolveBackgroundColor(background.pattern?.foregroundColor, bound.design, bound.design.colors.text)] : [];
    return { kind: "pattern", colors: [under, ...marks], opacity, under: ground ?? under };
  }
  return undefined;
}

function imagePaint(value, bound, fallback) {
  const hex = resolveColorRef(value, bound, fallback) ?? fallback;
  const raw = normalizeColor(hex, fallback).slice(1);
  return { color: `#${raw.slice(0, 6).toUpperCase()}`, alpha: raw.length === 8 ? parseInt(raw.slice(6), 16) / 255 : 1 };
}

// Rec. 601 luminance on sRGB values; duotone maps it linearly from dark to light.
function imageRecolorMatrix(recolor, bound) {
  if (!recolor) return undefined;
  const weights = [0.299, 0.587, 0.114];
  const channels = recolor.type === 'duotone'
    ? [imagePaint(recolor.dark, bound, bound.design.colorScheme.dark1 ?? ENGINE_DEFAULT_COLOR_SCHEME.dark1), imagePaint(recolor.light, bound, bound.design.colorScheme.light1 ?? ENGINE_DEFAULT_COLOR_SCHEME.light1)].map(paint => [1, 3, 5].map(at => parseInt(paint.color.slice(at, at + 2), 16) / 255))
    : [[0, 0, 0], [1, 1, 1]];
  const [dark, light] = channels;
  const rows = [0, 1, 2].map(channel => [...weights.map(weight => preciseNumber((light[channel] - dark[channel]) * weight)), 0, preciseNumber(dark[channel])].join(' '));
  return [...rows, '0 0 0 1 0'].join(' ');
}

// LH-07: core's step badges, connectors and flows (geometry.steps), under the text they number, as the PPTX export draws them: the chips
// (card fill and border), the connector (border color), each badge (a primary circle with its numeral centered in the bold body face, in
// the scheme color readable on the primary) and the arrows (primary block arrows, DrawingML's rightArrow or leftArrow preset). LH-134: a
// numeral (badge.numeral) draws no circle, its label bold in the tag's color (the primary, or the text color where the primary reads under
// 4.5:1 on the slide), as the export writes it.
// With trace each shape names the block or entry it numbers in data-opf-step-path, not data-opf-path: it is the layout's drawing, so
// hit-testing and the region groups still find each item by its own text.
// DD-26: a sequence whose badges sit on a card or on the emphasis surface (stepFrames) draws its connector, badges and arrows right after
// that frame (renderSlideContent), so the card does not cover them: layer `back` draws the chips of every sequence and the marks of the
// others; layer `framed` draws only the marks of sequence `framed`.
function renderSteps(bound, options, layer = 'back', framed) {
  const steps = bound.geometry.steps;
  if (!steps?.length) return '';
  const onFrames = layer === 'back' ? stepFrames(bound) : undefined;
  const primary = bound.design.colors.primary, numeral = readableSchemeColor(primary, bound.design.roles).hex, type = schemeType(bound, bound.design.fonts.body);
  // The numerals are bold: a family the font policy keeps by name for its weights (Calibri, Aptos) resolves to the face drawn for 700, as the text beside them does.
  const family = fontStack(resolveTextStyle({ fontFamily: bound.design.fonts.body, fontWeight: 700, path: bound.path }, options.textMeasurement).fontFamily, type);
  return steps.flatMap((step, sequence) => {
    if (layer === 'framed' && sequence !== framed) return [];
    const parts = [];
    if (layer === 'back') for (const chip of step.chips ?? []) parts.push(stepped(tag('rect', {...HIDDEN, x: chip.box.x, y: chip.box.y, width: chip.box.width, height: chip.box.height, rx: chip.radius, fill: bound.design.roles.neutrals.card.hex, stroke: bound.design.roles.neutrals.cardBorder.hex, ...(options.trace ? {'data-opf-step-path': chip.path} : {})}), options, chip.path));
    const marks = layer === 'framed' || !onFrames.has(sequence);
    if (marks && step.connector) parts.push(stepped(tag('line', {...HIDDEN, ...step.connector, stroke: bound.design.colors.border, 'stroke-width': step.lineWidth, ...(options.trace ? {'data-opf-step-path': step.path} : {})}), options, step.path));
    if (marks) for (const badge of step.badges) {
      const own = [];
      if (!badge.numeral) own.push(tag('circle', {...HIDDEN, cx: badge.cx, cy: badge.cy, r: badge.radius, fill: primary, ...(options.trace ? {'data-opf-step-path': badge.path} : {})}));
      // LH-137: a check-mark badge (a summary list's tile) draws core's check polygon in the numeral's color in place of a numeral.
      if (badge.check) own.push(tag('path', {...HIDDEN, d: `M${badge.check.map(([px, py]) => `${stableNumber(px)} ${stableNumber(py)}`).join(' L')} Z`, fill: numeral}));
      else own.push(tag('text', {x: stableNumber(badge.cx), y: stableNumber(badge.baseline), 'text-anchor': 'middle', 'font-family': family, 'font-size': stableNumber(badge.fontSize), 'font-weight': 700, fill: badge.numeral ? tagFill(bound.design) : numeral, 'aria-hidden': 'true', ...(badge.numeral && options.trace ? {'data-opf-step-path': badge.path} : {})}, escapeText(badge.label)));
      parts.push(...(options._reveal ? [stepped(own.join('\n'), options, badge.path)] : own));
    }
    // An arrow comes with the step it points at.
    if (marks) for (const [index, arrow] of (step.arrows ?? []).entries()) parts.push(stepped(tag('path', {...HIDDEN, d: blockArrowPath(arrow.box, arrow.direction), fill: primary}), options, (step.badges[index + 1] ?? step.chips?.[index + 1] ?? step).path));
    // DD-26: a sequence drawn over its card has nothing left in the back layer (no chips): no empty group.
    if (!parts.length) return [];
    return [tag('g', options.trace ? {'data-opf-steps': step.form, 'data-opf-region': step.region} : {}, parts.join('\n'))];
  }).join('\n');
}
// DD-26: the sequences whose badges sit on a card (an item's frameBox) or on the emphasis surface: for each, by its index in
// geometry.steps, the first such frame (in paint order) that holds one of its badge centers. The PPTX export reads the same frames
// (opf-pptx stepFrames).
function stepFrames(bound) {
  // FR-14: an authored surface with items on it holds its sequences as a card does (its items' frameBox is the surface's, not a card).
  const used = new Set(bound.geometry.items.map(item => item.blockSurface).filter(index => index !== undefined));
  const frames = [...(bound.geometry.emphasis ? [bound.geometry.emphasis.box] : []), ...bound.geometry.items.flatMap(item => item.frameBox && item.blockSurface === undefined ? [item.frameBox] : []), ...(bound.geometry.blockSurfaces ?? []).filter((_, index) => used.has(index)).map(entry => entry.box)];
  const held = new Map(), inside = (frame, x, y) => x >= frame.x && x <= frame.x + frame.width && y >= frame.y && y <= frame.y + frame.height;
  for (const [sequence, step] of (bound.geometry.steps ?? []).entries()) {
    const frame = frames.find(frame => step.badges.some(badge => inside(frame, badge.cx, badge.cy)));
    if (frame) held.set(sequence, frame);
  }
  return held;
}
// SH-09: core's pyramids and matrices (geometry.arrangements; SH-18: cycles, circles or rounded rectangles with an arrow after each; SH-17: chevrons and flows), under the text of their entries, as the PPTX export draws them (live
// SmartArt or native shapes): the matrix's diamond in the primary lightened 80%, then every node (an empty quadrant too) in the primary with
// a centered outline in the background color, core's lineWidth wide. A pyramid level is its trapezoid's polygon (the apex a triangle), a
// quadrant a rounded square of core's corner radius (DrawingML roundRect's circular corners). With trace each shape names the entry it
// holds in data-opf-arrangement-path, not data-opf-path: it is the layout's drawing.
// SH-18: a cycle's circle (DrawingML ellipse) and its arrow (rightArrow, core's outline turned by its rotation), the arrow without an outline.
function cycleCircle(node, fill, stroke, trace) {
  const {x, y, width, height} = node.box, n = stableNumber;
  return tag('ellipse', {...HIDDEN, cx: n(x + width / 2), cy: n(y + height / 2), rx: n(width / 2), ry: n(height / 2), fill, ...stroke, ...trace});
}
function cycleArrowPath(arrow, fill) {
  const n = stableNumber;
  return tag('path', {...HIDDEN, d: `M${arrow.points.map(([px, py]) => `${n(px)} ${n(py)}`).join(' L')} Z`, fill});
}
const boundArrangementPaint = ({design}) => arrangementPaint(design.colors.primary, design.roles.background, design.roles.text, colorContrast, design.colorScheme);
function renderArrangements(bound, options) {
  const arrangements = bound.geometry.arrangements;
  if (!arrangements?.length) return '';
  const roles = bound.design.roles, paint = boundArrangementPaint(bound), n = stableNumber;
  return arrangements.map(arrangement => {
    if (arrangement.drawing) return renderListDiagram(arrangement, bound, options);
    // A card grid (a matrix of other than four entries) is drawn in the card neutral with its border, as every OPF card.
    const card = arrangement.paint === 'card', fill = card ? roles.neutrals.card.hex : paint.fill.hex;
    const all = [], stroke = {stroke: card ? roles.neutrals.cardBorder.hex : paint.line.hex, 'stroke-width': n(arrangement.lineWidth), 'stroke-linejoin': 'miter', 'stroke-miterlimit': 8};
    if (arrangement.background) {
      const {x, y, width, height} = arrangement.background;
      all.push(tag('path', {...HIDDEN, d: `M${n(x + width / 2)} ${n(y)} L${n(x + width)} ${n(y + height / 2)} L${n(x + width / 2)} ${n(y + height)} L${n(x)} ${n(y + height / 2)} Z`, fill: paint.background.hex}));
    }
    // opf#250: a line or an arrow comes with the entry it leads to; the last arrow of a cycle with the last entry.
    const pathOf = index => arrangement.nodes.find(node => node.index === index)?.path ?? arrangement.path;
    for(const edge of arrangement.connectors??[])all.push(stepped(tag('path',{...HIDDEN,d:'M'+edge.points.map(([x,y])=>n(x)+' '+n(y)).join(' L'),fill:'none',stroke:paint.connector.hex,'stroke-width':n(arrangement.lineWidth),'stroke-linecap':'butt','stroke-linejoin':'miter'}),options,pathOf(edge.child)));
    for (const node of arrangement.nodes) {
      const parts = [], arrows = [];
      const trace = options.trace && node.path ? {'data-opf-arrangement-path': node.path} : {};
      if(node.background)parts.push(tag('rect',{...HIDDEN,x:n(node.background.x),y:n(node.background.y),width:n(node.background.width),height:n(node.background.height),rx:n(node.radius??0),fill:paint.fill.hex,...stroke,...trace}));
      // A hierarchy's front card (light1) and a Venn's overlap label (the background) have the primary as their outline.
      const nodeFill=arrangement.kind==='hierarchy'?paint.card.hex:node.overlap?paint.label.hex:fill,nodeStroke=arrangement.kind==='hierarchy'||node.overlap?{...stroke,stroke:paint.fill.hex}:stroke,alpha=arrangement.kind==='venn'&&node.preset==='ellipse'?.5:arrangement.kind==='hierarchy'?HIERARCHY_CARD_OPACITY:1;
      const nodePaint=alpha===1?nodeStroke:{...nodeStroke,'fill-opacity':alpha};
      if (node.points) parts.push(tag('path', {...HIDDEN, d: `M${node.points.map(([px, py]) => `${n(px)} ${n(py)}`).join(' L')} Z`, fill:nodeFill, ...nodePaint, ...trace}));
      else if (node.preset === 'ellipse') parts.push(cycleCircle(node, nodeFill, nodePaint, trace));
      else parts.push(tag('rect', {...HIDDEN, x: n(node.box.x), y: n(node.box.y), width: n(node.box.width), height: n(node.box.height), rx: n(node.radius ?? 0), fill:nodeFill, ...nodePaint, ...trace}));
      // SH-18: a cycle's arrow after its node, as PowerPoint stacks them (an arrow of two entries runs under the next circle).
      for (const arrow of arrangement.arrows?.filter(entry => entry.index === node.index) ?? []) arrows.push(stepped(cycleArrowPath(arrow, paint.arrow.hex), options, pathOf(Math.min(arrow.index + 1, arrangement.nodes.length - 1))));
      all.push(stepped(parts.join(''), options, node.path ?? arrangement.path), ...arrows);
    }
    return tag('g', options.trace ? {'data-opf-arrangement': arrangement.kind, 'data-opf-arrangement-design': arrangement.design, 'data-opf-region': arrangement.region} : {}, all.join(''));
  }).join('\n');
}
// opf#1957: a diagram whose nodes have paints of their own (core arrangement.drawing): its shapes in core's order, then the names of its
// phases and the numbers of its stops, as the PPTX export writes them.
function renderListDiagram(arrangement, bound, options) {
  const at = index => `${arrangement.path}.${index}`, parts = [drawnShapes(arrangement.drawing, bound, options, {path: arrangement.path, at})];
  // The entries' pictures, cropped to core's frame as a quote's photo is.
  for (const picture of arrangement.pictures ?? []) parts.push(stepped(renderQuotePhoto(picture, arrangement, bound, options, 'diagram'), options, picture.path.replace(/\.image$/, ''), undefined, arrangement.path));
  return tag('g', options.trace ? {'data-opf-arrangement': arrangement.kind, 'data-opf-arrangement-design': arrangement.design, 'data-opf-region': arrangement.region} : {}, parts.join(''));
}
// The shapes and labels of a core DiagramDrawing (a list diagram's, opf#1958 a timeline's), in core's order.
// opf#250: `within` is the block, and `at` the path of an entry: a shape comes with its entry, and an arrow with the one it leads to.
function drawnShapes(drawing, bound, options, within) {
  const n = stableNumber, parts = [], family = fontStack(resolveTextStyle({fontFamily: bound.design.fonts.body, fontWeight: 700, path: bound.path}, options.textMeasurement).fontFamily, schemeType(bound, bound.design.fonts.body));
  const last = Math.max(0, ...drawing.shapes.filter(shape => shape.role === 'node').map(shape => shape.index));
  const push = (index, drawn) => parts.push(stepped(drawn, options, within.at(index) ?? within.path, undefined, within.path));
  for (const shape of drawing.shapes) {
    const trace = options.trace && shape.path ? {'data-opf-arrangement-path': shape.path} : {}, {box, line} = shape;
    if (shape.arrow) { push(Math.min(shape.index + 1, last), cycleArrowPath(shape.arrow, shape.fill.hex)); continue; }
    const closed = shape.points && shape.fill || shape.role === 'node', paint = {fill: shape.fill?.hex ?? 'none', ...(shape.opacity !== undefined ? {'fill-opacity': shape.opacity} : {}),
      ...(line ? {stroke: line.color.hex, 'stroke-width': n(line.width), ...(line.dash ? {'stroke-dasharray': line.dash.map(n).join(' ')} : {}), ...(line.round ? {'stroke-linecap': 'round', 'stroke-linejoin': 'round'} : {'stroke-linejoin': 'miter', 'stroke-miterlimit': 8})} : {}), ...trace};
    if (shape.commands) push(shape.index, tag('path', {...HIDDEN, d: iconPathData(shape.commands), ...paint}));
    else if (shape.points) push(shape.index, tag('path', {...HIDDEN, d: `M${shape.points.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L')}${closed ? ' Z' : ''}`, ...paint}));
    else if (shape.preset === 'ellipse') push(shape.index, tag('ellipse', {...HIDDEN, cx: n(box.x + box.width / 2), cy: n(box.y + box.height / 2), rx: n(box.width / 2), ry: n(box.height / 2), ...paint}));
    else push(shape.index, tag('rect', {...HIDDEN, x: n(box.x), y: n(box.y), width: n(box.width), height: n(box.height), rx: n(shape.radius ?? 0), ...paint}));
  }
  for (const label of drawing.labels) push(label.index, tag('text', {x: n(label.box.x + label.box.width / 2), y: n(label.baseline), 'text-anchor': 'middle', 'font-family': family, 'font-size': n(label.fontSize), 'font-weight': 700, fill: label.color.hex, ...(label.role === 'number' ? HIDDEN : {})}, escapeText(label.text)));
  return parts.join('');
}
// LH-14: core's icons (geometry.icons) on their chips, over the cards they sit on, as the PPTX export draws them: the chip a circle in
// core's chip color; a monochrome glyph core's placed path commands in its glyph color, each part filled (nonzero or even-odd), stroked at
// its width with its caps and joins, or both; a multicolor SVG a picture contained in the chip's square, with no chip, in its own colors.
// FR-16: a slide's heading mark (icon.mark) has no chip (core's chip shape `none`) unless its slide's `chip` sets a shape (FR-12): its glyph fills its box. With trace each icon names its path in data-opf-icon (and
// the entry, metric, group or slide it marks in data-opf-icon-owner), not data-opf-path: it is decoration, so hit-testing still finds each
// item by its own text.
function renderIcons(bound, options) {
  const icons = bound.geometry.icons;
  if (!icons?.length) return "";
  return icons.map(icon => stepped(iconSvg(icon, options), options, icon.owner)).join("\n");
}
// FR-12: one icon (core ComposedIcon): its chip (core's circle; another preset's outline, `chip.path`, or its square while the preset
// geometry loads; no chip for `shape: none` and a shape's icon) and its glyph, as the PPTX export writes them.
function iconSvg(icon, options) {
  const parts = [], glyph = icon.colors.glyph.hex, n = stableNumber, chip = icon.chip;
  if (icon.picture) parts.push(tag("image", { ...HIDDEN, x: n(icon.box.x), y: n(icon.box.y), width: n(icon.box.width), height: n(icon.box.height), preserveAspectRatio: "xMidYMid meet", href: svgTextDataUri(icon.picture.svg) }));
  else {
    parts.push(chipSvg(chip, icon.colors.chip.hex));
    for (const part of icon.parts ?? []) parts.push(tag("path", { ...HIDDEN, d: iconPathData(part.commands), fill: part.fill ? glyph : "none", ...(part.fill && part.evenOdd ? { "fill-rule": "evenodd" } : {}),
      ...(part.stroke !== undefined ? { stroke: glyph, "stroke-width": n(part.stroke), "stroke-linecap": part.linecap ?? "butt", "stroke-linejoin": part.linejoin ?? "miter" } : {}) }));
  }
  return tag("g", { ...(icon.alt ? { role: "img", "aria-label": icon.alt } : {}), ...(options.trace ? { "data-opf-icon": icon.path, "data-opf-icon-owner": icon.owner } : {}) }, parts.join(""));
}
// FR-12: a chip of core's (an icon's or a number's): a circle around (cx, cy) of `radius` (or `diameter`), the outline of another preset
// (`path`), the square while that preset's geometry loads, or nothing for `none`.
function chipSvg(chip, fill) {
  const n = stableNumber, radius = chip.radius ?? chip.diameter / 2;
  if (chip.shape === "none") return "";
  if (chip.path) return tag("path", { ...HIDDEN, d: chip.path, fill });
  if (chip.shape) return tag("rect", { ...HIDDEN, x: n(chip.cx - radius), y: n(chip.cy - radius), width: n(2 * radius), height: n(2 * radius), fill });
  return tag("circle", { ...HIDDEN, cx: n(chip.cx), cy: n(chip.cy), r: n(radius), fill });
}
// An SVG text as a base64 data URI (UTF-8), for an icon drawn as a picture.
function svgTextDataUri(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}
// SH-04: core's overlay (geometry.overlayShapes) in one of its layers, in array order, as the PPTX export writes it: the front layer (and
// every connector) over the content and the furniture, the back layer behind the content, over the background and the watermark;
// an overlay shape with the shape block's drawing (it is a shape block item, its text fitted by core), a connector its route stroked with
// the shape stroke drawing. With trace each names its entry (slides.N.shapes.I) in data-opf-path, as a block does.
function renderOverlayShapes(bound, options, layer) {
  const overlay = bound.geometry.overlayShapes?.filter(entry => (entry.kind === "shape" && entry.layer === "back" ? "back" : "front") === layer);
  if (!overlay?.length) return "";
  // FR-12: an overlay shape's icon (entry.shapeIcon) over the shape and its text, as the export groups them.
  return overlay.map(entry => stepped(renderOverlayEntry(entry, bound, options), options, entry.path)).join("\n");
}
function renderOverlayEntry(entry, bound, options) {
  return entry.kind === "connector" ? renderConnector(entry, shapeHelpers(entry, bound, options)) : entry.picture ? renderOverlayPicture(entry, bound, options) : renderShapeBlock(entry, shapeHelpers(entry, bound, options)) + (entry.shapeIcon ? iconSvg(entry.shapeIcon, options) : "");
}
// FR-26: the shapes and pictures behind every slide (core's geometry.decoration). They are the slide's look, not its content: a reader skips
// them unless an entry has alt text, and with trace they name themselves in data-opf-decoration, so an editor's click finds the content.
function renderDecoration(bound, options) {
  const entries = bound.geometry.decoration;
  if (!entries?.length) return "";
  const plain = { ...options, trace: false };
  return entries.map(entry => {
    const drawn = renderOverlayEntry(entry, bound, plain);
    return drawn && tag("g", { ...(entry.payload.alt === undefined && !entry.text ? HIDDEN : {}), ...(options.trace ? { "data-opf-decoration": entry.path } : {}) }, drawn);
  }).join("");
}
// FR-24: an overlay picture: the image block's drawing in the placed frame. Its own alt (or decorative) names it, else the image's.
function renderOverlayPicture(entry, bound, options) {
  if (entry.payload.hidden) return "";
  const {alt, decorative} = entry.payload;
  const picture = renderImageBlock(entry.picture, bound, {...options, ...(decorative ? {imageDecorative: true} : {}), ...(alt !== undefined ? {imageAlt: alt} : {})});
  return options.trace ? tag("g", traceAttrs(options, entry.path), picture) : picture;
}
// LH-130: the short accent rule core sets above a cover's or section's title (geometry.titleRule), filled in the tag's color (tagFill), as
// the PPTX export draws it. With trace it names the title it stands for in data-opf-title-rule, not data-opf-path: it is the layout's
// drawing, so hit-testing still finds the title by its own text.
// OPF 0.38 (FR-18 folded in): the rule's own color (design.title.rule's `color`) when it sets one; the subtitle's rule (geometry.subtitleRule,
// design.subtitle.rule) draws the same way.
function renderTitleRule(bound, options) {
  return [bound.geometry.titleRule, bound.geometry.subtitleRule].filter(Boolean).map(rule => {
    const fill = rule.color === undefined ? tagFill(bound.design) : resolveColorRef(rule.color, bound, tagFill(bound.design));
    return tag('rect', {...HIDDEN, x: stableNumber(rule.box.x), y: stableNumber(rule.box.y), width: stableNumber(rule.box.width), height: stableNumber(rule.box.height), fill, ...(options.trace ? {'data-opf-title-rule': rule.path} : {})});
  }).join("\n");
}
// FR-18: the hairlines core sets before or after the blocks that ask for one (geometry.blockRules), filled boxes in the rule's own color or
// the scheme's border neutral (the color of list rows' rules), as the PPTX export draws them as native lines. With trace each names its
// block in data-opf-block-rule.
function renderBlockRules(bound, options) {
  const rules = bound.geometry.blockRules;
  if (!rules?.length) return '';
  const border = bound.design.roles.neutrals.border.hex;
  return rules.map(rule => stepped(tag('rect', {...HIDDEN, x: stableNumber(rule.box.x), y: stableNumber(rule.box.y), width: stableNumber(rule.box.width), height: stableNumber(rule.box.height), fill: rule.color === undefined ? border : resolveColorRef(rule.color, bound, border), ...(options.trace ? {'data-opf-block-rule': rule.path} : {})}), options, rule.path)).join("\n");
}
// OPF 0.38 (F5): the chip behind the slide tag (geometry.tagChip): core's outline of its preset, filled as tagChipColors says. With trace it
// names the tag in data-opf-tag-chip, as a title rule names its title: it is the heading's drawing, not content.
function renderTagChip(bound, options) {
  const chip = bound.geometry.tagChip;
  if (!chip) return "";
  return tag('path', {...HIDDEN, d: chip.outline, fill: tagChipColors(bound).fill, ...(options.trace ? {'data-opf-tag-chip': chip.path} : {})});
}
// DrawingML's rightArrow preset at its default adjustments (adj1 = adj2 = 50000): a shaft half the box's height and a head as long as
// half its smaller side; leftArrow is its mirror.
function blockArrowPath(box, direction) {
  const {x, y, width, height} = box, head = Math.min(width, height) / 2, top = y + height / 4, bottom = y + height * 3 / 4, middle = y + height / 2, n = stableNumber;
  const points = direction === 'left'
    ? [[x, middle], [x + head, y], [x + head, top], [x + width, top], [x + width, bottom], [x + head, bottom], [x + head, y + height]]
    : [[x, top], [x + width - head, top], [x + width - head, y], [x + width, middle], [x + width - head, y + height], [x + width - head, bottom], [x, bottom]];
  return `M${points.map(([px, py]) => `${n(px)} ${n(py)}`).join(' L')} Z`;
}

function renderSlideContent(bound, width, height, options) {
  for (const diagnostic of [...bound.design.diagnostics, ...bound.geometry.diagnostics]) reportDiagnostic(diagnostic, options);
  // LH-06: core's emphasis surface (geometry.emphasis) is drawn under the first item on it, in the fill core's emphasisSurface gives the
  // slide; every item on it (item.emphasis) is drawn with the surface's roles, whose text reaches 4.5:1 on the fill, as the PPTX export does.
  const emphasis=bound.geometry.emphasis;
  const onSurface=emphasis ? emphasisBound(bound, emphasisSurface(bound.design.colorScheme, bound.design.roles)) : undefined;
  let surfaceDrawn=false,previousFrame;
  // DD-26: the sequences whose badges sit on a frame are drawn right after it, over the card (renderSteps, layer `framed`).
  const framedSteps=stepFrames(bound);
  const overFrame=frame=>[...framedSteps].filter(([,held])=>sameBox(held,frame)).map(([sequence])=>(framedSteps.delete(sequence),renderSteps(bound,options,'framed',sequence))).join('');
  // FR-14: the authored surfaces of blocks, groups and regions (geometry.blockSurfaces, outer first): each is drawn under the first item on
  // it (with every outer surface not drawn yet), a SurfaceStyle as its shape and picture items, a preset as engines draw that preset. Items
  // on one (item.blockSurface) are colored with core blockSurfaceLayers (a surface on another read over that one), as the PPTX export and the
  // contrast check do; their frameBox is the surface's box, not a card. A surface no item is on is drawn first.
  const blockSurfaces=bound.geometry.blockSurfaces??[];
  const surfaceLayers=blockSurfaceLayers(bound.design.colorScheme,bound.design.roles,blockSurfaces,bound.design.variables);
  const surfaceBounds=surfaceLayers.map(({on})=>on?emphasisBound(bound,on):bound);
  // FR-20 (owner, 2026-12-19): what a chart on a surface stands on (every color of its gradient, pattern, translucent fill or scrim, or
  // 'unmeasurable' for a picture), which colorContrast: adjust shades an authored color against (core chartPaletteForFill's backdrop).
  // FR-20 (release lead, 2026-12-19): a chart on the slide itself stands on every color of the slide background (core slideChartBackdrop):
  // its text reads on all of them (core chartTextColor) and adjust shades its authored colors against all of them, or keeps them as written on
  // a picture without a whole-frame scrim, as the PPTX export and the validator do (core chartItemBackdrop).
  const chartBackdropOf=(item)=>{ const backdrop=chartItemBackdrop(item,item.blockSurface!==undefined?surfaceLayers[item.blockSurface]?.backdrop:undefined,slideChartText); return backdrop===undefined?{}:{chartBackdrop:backdrop,chartTextBackdrop:chartTextBackdrop(item,backdrop,bound.geometry.backgroundScrims??bound.geometry.backgroundImage?.scrims)}; };
  const slideChartText=slideChartBackdrop(slideChartPaint(bound));
  let surfacesDrawn=0;
  const drawSurfaces=(upTo)=>{ let drawn=''; for (;surfacesDrawn<=upTo&&surfacesDrawn<blockSurfaces.length;surfacesDrawn++) if (used.has(surfacesDrawn)) drawn+=stepped(renderBlockSurface(blockSurfaces[surfacesDrawn],surfaceBounds[surfacesDrawn],bound,width,height,options),options,blockSurfaces[surfacesDrawn].path)+overFrame(blockSurfaces[surfacesDrawn].box); return drawn; };
  const used=new Set(bound.geometry.items.map(item=>item.blockSurface).filter(index=>index!==undefined));
  const unused=blockSurfaces.map((entry,index)=>used.has(index)?'':stepped(renderBlockSurface(entry,surfaceBounds[index],bound,width,height,options),options,entry.path)).join('');
  // SH-09: the entries of a pyramid or matrix (geometry.arrangements) are drawn on its nodes, in the color arrangementPaint reads on the primary.
  // Entries drawn on their nodes take the color that reads on the primary and a hierarchy's the one of its light cards; beside a level or on a card grid they keep the slide's.
  const arrangementColors=bound.geometry.arrangements?.length?boundArrangementPaint(bound):undefined;
  const arranged=new Map((bound.geometry.arrangements??[]).flatMap(arrangement=>{const written=arrangementText(arrangement,arrangementColors);return written?[[arrangement.path,{...bound,design:{...bound.design,textGround:written.ground,colors:{...bound.design.colors,text:written.color.hex}}}]]:[];}));
  const drawnItems = bound.geometry.items.map(item => {
    const itemBound=item.blockSurface!==undefined ? surfaceBounds[item.blockSurface]??bound : item.emphasis&&onSurface ? onSurface : arranged.get(item.path) ?? bound;
    // LH-131: a featured before and after pair's arrow (emphasis.arrow), a primary block arrow as LH-07's flows draw theirs, with the surface.
    const under=item.emphasis&&onSurface&&!surfaceDrawn ? (surfaceDrawn=true, stepped(tag('rect',{...HIDDEN,x:emphasis.box.x,y:emphasis.box.y,width:emphasis.box.width,height:emphasis.box.height,rx:emphasis.radius,fill:onSurface.design.colors.background,...traceAttrs(options,emphasis.path)})
      +(emphasis.arrow?tag('path',{...HIDDEN,d:blockArrowPath(emphasis.arrow.box,emphasis.arrow.direction),fill:bound.design.colors.primary,...(options.trace?{'data-opf-emphasis-arrow':emphasis.path}:{})}):''),options,emphasis.path)+overFrame(emphasis.box)) : '';
    // Cards come from core's geometry: item.frameBox is the card core allocated in the item's cell (OPF 0.19: a template
    // region's flow cell; core never gives an item of a bled region a card). LH-54: its fill and stroke are core's card neutrals (a filled
    // surface on a dark slide whose scheme surface is the background itself), as the PPTX export draws them.
    // LH-50: a label drawn as an eyebrow shares its paragraph's card (the same frameBox); a card is drawn once, under the first of its items.
    const frame=onCard(item)&&!sameBox(item.frameBox,previousFrame)?item.frameBox:undefined;
    previousFrame=item.frameBox;
    const authored=item.blockSurface!==undefined&&used.has(item.blockSurface)?drawSurfaces(item.blockSurface):'';
    const surface=authored+under+(frame ? stepped(tag('rect',{...HIDDEN,x:frame.x,y:frame.y,width:frame.width,height:frame.height,rx:8*Math.min(width,height)/720,fill:bound.design.roles.neutrals.card.hex,stroke:bound.design.roles.neutrals.cardBorder.hex,...traceAttrs(options,item.path)}),options,item.path)+overFrame(frame) : '');
    // RR-34: a captioned item draws its media in item.box and its caption band after it (src/annotations.js).
    const drawn=surface+stepped(renderPayload(item, item.box, { ...itemBound, composition: item.composition, ...chartBackdropOf(item) }, options)+(item.caption?renderCaption(item,{ ...itemBound, composition: item.composition },options,drawHelpers):''),options,item.path);
    // OPF 0.19 (RR-81): with trace, everything an item of a layout template region draws (card, payload, caption) is
    // grouped under data-opf-region, the region's name (ComposedItem.region). Items outside a template are unchanged.
    return options.trace && item.region !== undefined && drawn ? tag('g',{'data-opf-region':item.region},drawn) : drawn;
  });
  return unused ? [unused, ...drawnItems] : drawnItems;
}
// FR-14: an item drawn on a content card: it has a card frame (item.frameBox) and is not on an authored surface, whose box the frame is.
function onCard(item) {
  return Boolean(item.frameBox) && item.blockSurface === undefined;
}
// FR-14: one authored surface (core ComposedBlockSurface). A preset is drawn as that preset: `card` in the card neutrals with their border,
// `emphasis` in the emphasis fill, both with the card radius. A SurfaceStyle is its drawing items (core's shape and picture blocks). With
// trace the drawing is named by data-opf-surface, the path of the block, group or region it belongs to.
function renderBlockSurface(entry, surfaceBound, bound, width, height, options) {
  const box = entry.box, trace = options.trace ? {'data-opf-surface': entry.path} : {};
  if (entry.surface === 'card' || entry.surface === 'emphasis') {
    const fill = entry.surface === 'card' ? bound.design.roles.neutrals.card.hex : surfaceBound.design.colors.background;
    return tag('rect', {...HIDDEN, x: stableNumber(box.x), y: stableNumber(box.y), width: stableNumber(box.width), height: stableNumber(box.height), rx: stableNumber(entry.radius ?? 8 * Math.min(width, height) / 720), fill, ...(entry.surface === 'card' ? {stroke: bound.design.roles.neutrals.cardBorder.hex} : {}), ...trace});
  }
  const drawn = entry.items.map(item => renderPayload(item, item.box, { ...bound, composition: item.composition }, options)).join('');
  return drawn && options.trace ? tag('g', trace, drawn) : drawn;
}
// LH-06: the slide as an item on the emphasis surface sees it: the surface fill is its background and the surface's roles are its colors.
function emphasisBound(bound, surface) {
  const roles = surface.roles;
  return { ...bound, design: { ...bound.design, backgroundColor: surface.fill, darkBackground: roles.dark, roles, colors: { ...bound.design.colors,
    background: surface.fill, surface: roles.surface, text: roles.text, mutedText: roles.textSecondary, primary: roles.primary, secondary: roles.secondary,
    accent: roles.accent, hyperlink: roles.hyperlink, followedHyperlink: roles.followedHyperlink, border: roles.border } } };
}
// Draw helpers injected into src/annotations.js (captions and footnote areas).
const drawHelpers = { tag, renderTextBox, renderRichLines };

function reportDiagnostic(diagnostic, options) {
  const key = `${diagnostic.code}:${diagnostic.path}:${diagnostic.reason ?? ''}`;
  if (options._diagnosticPaths.has(key)) return;
  options._diagnosticPaths.add(key);
  options.onDiagnostic?.(diagnostic);
}

// FA-09, FA-27: Chart.alt and Table.alt name the drawn payload with an aria-label on a wrapping group. A chart is a picture: role="img",
// which also makes its marks and labels presentational. A table's alt is a summary (the cells are real text and stay readable, as in
// PowerPoint, where descr on a table frame hides nothing): role="group" names it without hiding its children. An empty alt marks the payload
// decorative (aria-hidden) for both. Without alt the SVG is unchanged.
function altText(drawn, alt, role) {
  if (typeof alt !== "string" || !drawn) return drawn;
  return alt === "" ? tag("g", { "aria-hidden": "true" }, drawn) : tag("g", { role, "aria-label": alt }, drawn);
}

function renderPayload(item, box, bound, options) {
  if (!box) return "";
  if (item.field === "list" || item.field === "bullets") return renderList(item, box, bound, options);
  switch (item.type) {
    case "chart":
      return altText(renderChart(item, box, bound, options), item.value?.alt, "img");
    case "table":
      return altText(renderTable(item, box, bound, options), item.value?.alt, "group");
    case "image":
      return renderImageBlock(item, bound, options);
    case "shape":
      // FR-12: a shape block's icon (item.shapeIcon) over the shape and its text.
      return renderShapeBlock(item, shapeHelpers(item, bound, options)) + (item.shapeIcon ? iconSvg(item.shapeIcon, options) : "");
    case "video":
      return renderMedia(item, box, bound, options);
    case "model":
      return renderModel(item, box, bound, options);
    case "embed":
      return renderEmbed(item, box, bound, options);
    case "code":
      return renderCode(item, box, bound, options);
    case "metric":
      return renderMetric(item, box, bound, options);
    case "quote":
      return renderQuote(item, box, bound, options);
    case "timeline":
      return renderTimeline(item, box, bound, options);
    case "diagram":
      return renderDiagram(item, box, bound, options);
    case "list":
      return renderList(item, box, bound, options);
    default:
      return renderTextPayload(item, box, bound, options);
  }
}

function renderTextPayload(item, box, bound, options) {
  // LH-63: a text whose first line is a run-in heading draws core's runs (item.runs: the same characters, the heading bold).
  // The runs draw only with a fit core laid out from them (richLines); a plain fit draws the authored value.
  // FR-13: a plain text whose block sets lineHeight or paragraphSpacing is laid out by core as one run (a rich fit): it draws as that run.
  const value = item.runs && (!item.text || "richLines" in item.text) ? item.runs : typeof item.value === "string" && item.text && "richLines" in item.text ? [item.value] : item.value;
  return (Array.isArray(value) ? renderRichTextBox : renderTextBox)(Array.isArray(value) ? value : flattenText(value), box, bound, {
    path: item.path,
    // Core resolves one alignment per composed item for every engine, from the slide's design, the deck's design
    // and the layout record's design (SlideComposition.design).
    align: item.alignment,
    fontSize: item.field === "title" ? 54 : item.field === "tag" ? 16 : 25,
    // fontScheme.accent draws the tag; core's textStyle (item.textStyle) already carries it, this is the fallback family.
    fontFamily: item.field === "title" ? bound.design.fonts.heading : item.field === "tag" ? bound.design.fonts.accent ?? bound.design.fonts.body : bound.design.fonts.body,
    fontWeight: item.field === "title" ? 700 : 400,
    // The slide tag is the eyebrow label: it draws in the primary color (scheme accent1), as the
    // PPTX export writes it, or in the text color when the primary is under 4.5:1 against the
    // slide background (FF-61). Every other text payload here uses the text color.
    fill: item.field === "tag" ? slideTagFill(bound) : item.eyebrow ? eyebrowFill(bound.design, item) : headingFill(bound, item.field),
    fit: item.text,
    textStyle: item.textStyle,
    diagnosticsHandled: Boolean(item.text),
    ...(item.titleSplit ? { sourceOffset: item.titleSplit.start } : {}),
    options
  });
}

function renderList(item, box, bound, options) {
  // OPF 0.19 (RR-81): a list core laid out in columns (item.listColumns) draws every column's own fit in its own box, and
  // only those: item.text is then the whole list's fit and is never drawn, or the list would draw twice. Core renumbers each
  // column's entries (indexes, paths and markers), so numbering continues across columns. With trace, each column is a
  // group carrying its index, its box and the half-open item range it holds.
  if (Array.isArray(item.listColumns) && item.listColumns.length > 1) {
    const columns=item.listColumns.map((column,index)=>{
      const entries=listEntriesSvg(item,column.text,bound,options).join('\n');
      return options.trace?tag('g',{'data-opf-list-column':index,'data-opf-list-start':column.start,'data-opf-list-end':column.end,
        'data-opf-box-x':column.box.x,'data-opf-box-y':column.box.y,'data-opf-box-width':column.box.width,'data-opf-box-height':column.box.height,
        ...(column.text.overflow?{'data-opf-overflow':'true'}:{})},entries):entries;
    });
    return tag('g',{...traceAttrs(options,item.path),...(item.listColumns.some(column=>column.text.overflow)?{'data-opf-overflow':'true'}:{})},columns.join('\n'));
  }
  const scale=Math.min(bound.design.dimensions.width,bound.design.dimensions.height)/720;
  const fit=item.text?.listEntries?item.text:fitList(item.value,box,25*scale,minFontPx(bound.composition??bound.geometry.composition)*scale,{style:{fontFamily:bound.design.fonts.body,fontWeight:400,path:item.path},...(bound.design.fonts.code?{codeFontFamily:bound.design.fonts.code}:{}),textMeasurement:options.textMeasurement,...(item.payload?.numbering!==undefined?{numbering:item.payload.numbering}:{})});
  return tag('g',{...traceAttrs(options,item.path),...(fit.overflow?{'data-opf-overflow':'true'}:{})},listEntriesSvg(item,fit,bound,options).join('\n'));
}

// The markers, item text and descriptions of one list fit: a whole list, or one column of a list in columns.
function listEntriesSvg(item, fit, bound, options) {
  const all=[];
  // design.list.bullet=image: core attaches the icon logo as item.bulletImage and its box (entry.bulletBox: 0.65 em, as PowerPoint draws a:buBlip). An icon that cannot be drawn keeps the glyph marker.
  const bullet=item.bulletImage?resolveBulletImage(item.bulletImage,bound,options):undefined;
  const arranged=bound.geometry.arrangements?.find(arrangement=>arrangement.path===item.path)?.align==='center';
  for(const entry of fit.listEntries){
    const children=[];
    // FR-12: a number's chip (entry.numberChip, numbering[].chip) under its number.
    if(entry.numberChip)children.push(chipSvg(entry.numberChip,entry.numberChip.colors.chip.hex));
    if(entry.marker.none||(!entry.marker.number&&!bullet&&blankEntry(entry))){/* design.list.bullet: none draws no marker, and a blank entry has no bullet, as in PowerPoint */}
    else if(bullet){const box=entry.bulletBox??{x:entry.marker.x,y:entry.marker.y-entry.marker.fontSize*.65,width:entry.marker.fontSize*.65,height:entry.marker.fontSize*.65};children.push(tag('image',{x:stableNumber(box.x),y:stableNumber(box.y),width:stableNumber(box.width),height:stableNumber(box.height),href:bullet,preserveAspectRatio:'xMidYMid meet','aria-hidden':'true',...(options.trace?{'data-opf-generated':'true'}:{})}));}
    // DD-29 (opf#1636): a bullet character its face lacks is drawn in the face the engines pick for it (scriptFonts.bulletFace), the one the
    // PPTX writes as a:buFont, never in a face the rasterizer or browser would pick itself.
    else children.push(tag('text',{x:stableNumber(entry.marker.x),y:stableNumber(textMarkerBaseline(entry,bound,arranged,options)),'font-family':fontStack((entry.marker.number?undefined:bound.scriptFonts?.bulletFace?.(entry.marker.text,entry.marker.style)?.drawn)??entry.marker.style.fontFamily,schemeType(bound,entry.marker.style)),'font-size':stableNumber(entry.marker.fontSize),...numberMarkerStyle(entry.marker),fill:entry.marker.paint?.hex??bound.design.colors.text,'aria-hidden':'true',...markerDirection(entry)},escapeText(entry.marker.text)));
    // LH-133: a glossary's term (entry.accent) draws in the tag's color on its backdrop, as the export writes it.
    // SH-09: an entry of a pyramid or matrix (geometry.arrangements) is centered on its node, as the export writes it.
    // opf#1957: an entry on a diagram's node takes that node's text color (entry.paint) and may start at its edge (entry.align).
    const config={path:entry.textPath,align:(entry.align??(arranged?'center':'left'))==='center'?'center':'left',fill:entry.paint?.hex??(entry.accent?eyebrowFill(bound.design,item):bound.design.colors.text),rich:Array.isArray(entry.value),options};
    children.push(renderRichLines(typeof entry.value==='string'?[entry.value]:entry.value,entry.text,entry.textBox,bound,config));
    if(entry.description)children.push(renderRichLines(typeof entry.descriptionValue==='string'?[entry.descriptionValue]:entry.descriptionValue,entry.description,entry.descriptionBox,bound,{...config,path:entry.descriptionPath,rich:Array.isArray(entry.descriptionValue),fill:entry.paint?.hex??bound.design.colors.mutedText}));
    all.push(...(options._reveal?[stepped(children.join('\n'),options,entry.textPath,undefined,item.path)]:children));
  }
  // LH-08: a list drawn as ruled rows (design.list.style: rows) draws core's hairlines between its rows, LIST_RULE_WIDTH thick in the
  // scheme's border neutral, as the PPTX export draws them as native lines. DD-28: on a dark ground (its card, else the slide) the neutral is
  // a tint of the text over that ground (core hairlineColor). LH-133: an accent rule (over a cell of a grid of questions) is
  // LIST_ACCENT_RULE_WIDTH thick in the tag's color on its backdrop.
  if(fit.rules?.length){
    // LH-136: the accent rule over a display heading is core's own thickness; LH-133's accent rules over question cells are
    // LIST_ACCENT_RULE_WIDTH thick. Both are in the tag's color on their backdrop.
    const unit=Math.min(bound.design.dimensions.width,bound.design.dimensions.height)/720,border=hairlineColor('border',item.frameBox?bound.design.roles.neutrals.card.hex:bound.design.backgroundColor??bound.design.colors.background,bound.design.roles);
    for(const rule of fit.rules)all.push(tag('line',{x1:stableNumber(rule.x),y1:stableNumber(rule.y),x2:stableNumber(rule.x+rule.width),y2:stableNumber(rule.y),stroke:rule.accent?eyebrowFill(bound.design,item):border,'stroke-width':stableNumber(rule.thickness??(rule.accent?LIST_ACCENT_RULE_WIDTH:LIST_RULE_WIDTH)*unit),'aria-hidden':'true',...(options.trace?{'data-opf-generated':'true'}:{})}));
  }
  return all;
}

const blankEntry = entry => !entry.description && !entry.icon && entry.text.richLines.every(line => line.fragments.every(fragment => !/\S/u.test(fragment.text)));
// A numbered list's marker (numbering) draws the number with the weight and slant core measured it at: PowerPoint draws an
// auto-number in the first run's character formatting. Bullet markers carry no such attributes.
function numberMarkerStyle(marker) {
  if (!marker.number) return {};
  return {'font-weight':marker.style.fontWeight===400?undefined:marker.style.fontWeight,'font-style':marker.style.italic?'italic':undefined};
}

// Text bullets and numbers share the body's first rendered baseline. Image
// bullet boxes keep their existing core geometry; no image metric is inferred.
function textMarkerBaseline(entry, bound, arranged, options) {
  const value=typeof entry.value==='string'?[entry.value]:entry.value,fit=entry.text,line=fit.richLines[0];
  if(!line)return entry.marker.y;
  const context=richLineContext(value,fit,bound,{align:arranged?'center':'left',options});
  const first=line.fragments[0],rtl=fit.directions?fit.directions[0]==='rtl':context.richRtl(first?context.runOffsets[first.runIndex]+first.start:0);
  return richLineGeometry(line,0,fit,entry.textBox,bound,context.lineAlignment(0),rtl,options.textMeasurement).baseline;
}

function markerDirection(entry) {
  // The marker's text is the unchanged logical numbering token. A native RTL
  // auto-number uses its paragraph's base direction; isolate that same token
  // here while keeping core's EXISTING physical anchor, not a new text box.
  if (entry.marker.number && entry.direction === 'rtl') return {'data-opf-number-marker':'rtl',direction:'rtl','unicode-bidi':'isolate','text-anchor':entry.marker.anchor==='end'?'start':'end'};
  return entry.marker.anchor === 'end' ? {'text-anchor':'end'} : {};
}

// Follows asset: references and the host imageResolver to the drawable source of an image value.
function resolveImageSource(item, bound, options) {
  let asset = normalizeAsset(item.value);
  const seen = new Set();
  let missingReference;
  while (asset.src?.startsWith("asset:")) {
    const id = asset.src.slice(6);
    if (seen.has(id)) throw new OPFRenderError("invalid-asset-reference", "Circular asset reference.", { path: item.path });
    seen.add(id);
    if (!Object.hasOwn(bound.assets,id)) { missingReference=id; break; }
    const {src:_source,...overrides}=asset;
    asset = {...normalizeAsset(bound.assets[id]),...overrides};
  }
  const source = options.imageResolver?.(asset.src, { asset, path: item.path }) ?? asset.src;
  // An SVG data URI (base64 or text, any encoding) is drawn as an image too, as a base64 URI: an SVG used as an image never
  // runs scripts or loads anything outside itself, in a browser or in the PNG/PDF rasterizer.
  const svg = typeof source === "string" ? svgImageSource(source) : null;
  // opf#1865: a page that shows the SVG inline (`live`) lets the browser load the pictures: an https address, or whatever address the host resolved.
  const linked = options.live === true && typeof source === "string" && (/^https:/i.test(source) || (source !== asset.src && /^(?:https?|blob):/i.test(source)));
  const drawable = svg !== null || linked || (typeof source === "string" && /^data:image\/(png|jpeg|gif|webp);base64,/i.test(source));
  return { asset, source: svg ?? source, drawable, missingReference };
}

// FA-30: purely decorative drawing is hidden from assistive technology so the slide's text and real pictures are what a reader meets
// (background, overlays, card frames, dividers, table cell fills and borders, accent shapes). SVG-AAM already leaves an unnamed shape
// out of the tree; the attribute states the intent for the readers that do not.
const HIDDEN = Object.freeze({ "aria-hidden": "true" });

// The accessible name of a drawn picture: its alt text, else the caller's label; a decorative picture (an image background
// without alt) is hidden from assistive technology.
function imageAccessibility(asset, options) {
  // An empty alt marks the picture decorative (FA-30), as it does a chart; a picture that is only furniture (a header or footer
  // logo repeated on every slide) is decorative unless the author named it.
  const alt = options.imageAlt ?? asset.alt;
  if (options.imageDecorative || alt === "" || (options.imageUnlabeled && alt === undefined)) return HIDDEN;
  return { role: "img", "aria-label": alt ?? options.imageLabel ?? "Image" };
}

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

// The base64 data URI of a drawable SVG, else null. Drawable: a data URI whose type is image/svg+xml, whose text is
// well-formed XML (and safe: no external or markup entity) with an <svg> root in the SVG namespace and an intrinsic size
// (width and height, or a viewBox) - the same checks opf-pptx makes before it writes a native SVG picture over a PNG
// fallback - so a document the export refuses (malformed, unsafe, no size) is the placeholder in the preview too, and the
// two agree. The scripts, foreign objects and external references a valid document may carry are never run or loaded: an
// SVG used as an image reaches nothing outside itself.
function svgImageSource(uri) {
  const header = /^data:([^;,]*)((?:;[^;,]*)*),/i.exec(uri);
  if (!header || !/^image\/svg\+xml$/i.test(header[1])) return null;
  let bytes;
  try {
    const payload = uri.slice(header[0].length);
    bytes = /;base64/i.test(header[2]) ? Uint8Array.from(atob(payload.replace(/\s+/g, "")), char => char.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(payload));
  } catch { return null; }
  if (bytes.length > SVG_IMAGE_MAX_BYTES) return null;
  let text;
  try { text = decodeSvgText(bytes); } catch { return null; }
  const root = svgRootAttributes(text);
  if (!root || !svgHasIntrinsicSize(root)) return null;
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

const SVG_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

// UTF-8 (with or without a BOM), UTF-16 with a BOM, or the encoding the XML declaration names; throws on bytes the encoding cannot decode.
function decodeSvgText(bytes) {
  let start = 0, label = "utf-8";
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) start = 3;
  else if (bytes[0] === 0xff && bytes[1] === 0xfe) { label = "utf-16le"; start = 2; }
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) { label = "utf-16be"; start = 2; }
  else {
    const declared = /^\s*<\?xml\b[^>]*\bencoding\s*=\s*["']([A-Za-z0-9._-]+)["']/.exec(String.fromCharCode(...bytes.subarray(0, 200)))?.[1];
    if (declared && !/^utf-?8$/i.test(declared)) label = declared;
  }
  return new TextDecoder(label, { fatal: true }).decode(bytes.subarray(start));
}

const SVG_START_TAG = /<([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)((?:\s+[^\s=\/>"'<]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y;
const SVG_ATTRIBUTE = /\s+([^\s=\/>"'<]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
const SVG_END_TAG = /<\/([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)\s*>/y;

// The root element's attributes (references expanded) of a well-formed, safe SVG document in the SVG namespace, else null.
// A small XML check, not a parser: tags nest and close, attributes are quoted and unique, the one root is <svg>, text sits
// inside it, and every reference is one of the five predefined entities, a numeric reference or a plain-text entity the
// DOCTYPE declares. An entity that is external or contains markup, or expansions beyond the size limit, refuse the document.
function svgRootAttributes(text) {
  const stack = [], entities = new Map();
  let index = 0, rootDone = false, rootAttributes = null, expansion = 0;
  const references = value => value.replace(/&([^;\s&<]*);?/g, (all, name) => {
    if (!all.endsWith(";")) throw new Error("reference");
    if (/^(?:amp|lt|gt|quot|apos|#\d{1,7}|#x[0-9a-fA-F]{1,6})$/.test(name)) return all;
    if (!entities.has(name)) throw new Error("undeclared entity");
    const expanded = entities.get(name);
    if ((expansion += expanded.length) > SVG_IMAGE_MAX_BYTES) throw new Error("entity expansion");
    return expanded;
  });
  try {
    while (index < text.length) {
      if (text[index] !== "<") {
        const end = text.indexOf("<", index), chunk = text.slice(index, end < 0 ? text.length : end);
        index += chunk.length;
        if (!stack.length) { if (chunk.trim()) return null; }
        else { if (chunk.includes("]]>")) return null; references(chunk); }
        continue;
      }
      if (text.startsWith("<!--", index)) {
        const end = text.indexOf("-->", index + 4);
        if (end < 0) return null;
        index = end + 3;
      } else if (text.startsWith("<![CDATA[", index)) {
        const end = text.indexOf("]]>", index + 9);
        if (end < 0 || !stack.length) return null;
        index = end + 3;
      } else if (text.startsWith("<?", index)) {
        const end = text.indexOf("?>", index + 2);
        if (end < 0) return null;
        index = end + 2;
      } else if (text.startsWith("<!DOCTYPE", index)) {
        if (rootDone || stack.length || rootAttributes) return null;
        const match = /^<!DOCTYPE\s+[^\[>]*(?:\[([\s\S]*?)\]\s*)?>/.exec(text.slice(index));
        if (!match) return null;
        for (const declaration of (match[1] ?? "").matchAll(/<!ENTITY\b[^>]*>/g)) {
          const entity = /^<!ENTITY\s+([A-Za-z_][\w.-]*)\s+(?:"([^"]*)"|'([^']*)')\s*>$/.exec(declaration[0]);
          const value = entity?.[2] ?? entity?.[3];
          if (!entity || value.includes("&") || value.includes("<")) return null;
          entities.set(entity[1], value);
        }
        index += match[0].length;
      } else if (text.startsWith("</", index)) {
        SVG_END_TAG.lastIndex = index;
        const match = SVG_END_TAG.exec(text);
        if (!match || stack.pop() !== match[1]) return null;
        index = SVG_END_TAG.lastIndex;
        if (!stack.length) rootDone = true;
      } else {
        SVG_START_TAG.lastIndex = index;
        const match = SVG_START_TAG.exec(text);
        if (!match) return null;
        index = SVG_START_TAG.lastIndex;
        const [, qualified, source, selfClosing] = match;
        const attributes = [], names = new Set();
        SVG_ATTRIBUTE.lastIndex = 0;
        for (let attribute; source && (attribute = SVG_ATTRIBUTE.exec(source));) {
          if (names.has(attribute[1])) return null;
          names.add(attribute[1]);
          attributes.push([attribute[1], references(attribute[2] ?? attribute[3])]);
        }
        if (!stack.length) {
          if (rootDone || rootAttributes) return null;
          const colon = qualified.indexOf(":");
          if (qualified.slice(colon + 1) !== "svg") return null;
          const namespace = colon < 0 ? "xmlns" : `xmlns:${qualified.slice(0, colon)}`;
          if (!attributes.some(([key, value]) => key === namespace && value === SVG_NAMESPACE)) return null;
          rootAttributes = Object.fromEntries(attributes);
        }
        if (selfClosing) { if (!stack.length) rootDone = true; }
        else stack.push(qualified);
      }
    }
  } catch { return null; }
  return stack.length || !rootAttributes ? null : rootAttributes;
}

// The root has an intrinsic size: width and height lengths, or a viewBox (the same rule core and opf-pptx use).
function svgHasIntrinsicSize(attributes) {
  const length = value => { const match = value && /^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*(?:(px|pt|pc|mm|cm|in|q)\s*)?$/i.exec(value); return match && Number(match[1]) > 0 ? Number(match[1]) : undefined; };
  const box = (attributes.viewBox ?? "").trim().split(/[\s,]+/).map(Number);
  const view = box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0;
  return Boolean((length(attributes.width) && length(attributes.height)) || view);
}

// RR-97: the message of an `unresolved-asset` diagnostic names the source the author wrote, so a report says which image to fix
// (the diagnostic's `path` says where). The renderer fetches no URL and reads no path: a host resolves a local file to a data URI
// (`imageResolver`, or the CLI's `--asset-dir`), and one that cannot says why in its own finding.
function unresolvedImageMessage(kind, src, missingReference, outcome) {
  if (missingReference) return `${kind} asset "${missingReference}" is not declared in the deck's assets, so ${outcome}. Declare the asset or resolve it in the host.`;
  if (typeof src !== "string" || src === "") return `${kind} has no src, so ${outcome}.`;
  const shown = src.startsWith("data:") ? `${src.slice(0, Math.min(src.indexOf(",") + 1 || 40, 60))}...` : src.length > 120 ? `${src.slice(0, 117)}...` : src;
  return `${kind} "${shown}" was not resolved to an embedded PNG, JPEG, GIF, WebP or SVG data URI, so ${outcome}. Fix the path, embed the image as a data URI, or resolve it in the host (imageResolver, or --asset-dir in the CLI).`;
}

// The drawable data URI of a picture bullet, or undefined (after reporting unresolved-asset once) so the glyph marker stays.
function resolveBulletImage(bulletImage, bound, options) {
  const { drawable, source, asset, missingReference } = resolveImageSource({ value: bulletImage.source, path: bulletImage.path }, bound, options);
  if (drawable) return source;
  const reason=missingReference?'missing-reference':!asset.src?'missing-source':'unsupported-source';
  const message=unresolvedImageMessage('Bullet image',asset.src,missingReference,'the preview draws the character bullet');
  if (options.strictAssets) throw new OPFRenderError("unresolved-asset", message, { path: bulletImage.path,reason });
  reportDiagnostic({code:'unresolved-asset',path:bulletImage.path,message,reason,source:asset.src,assetId:missingReference,description:asset.alt??asset.title??'Bullet image',placeholder:'glyph'},options);
  return undefined;
}

// A drawable picture in `box` with `options.imageFit`: cover (the default for content), contain or stretch. cover takes
// `options.imageFocus`: centered, it is the native center crop; anywhere else the picture is placed by core's fit math
// (`options.imagePicture`, core's ImageFitPlacement when core read the aspect, else fitImage on core's intrinsicImageAspect
// of the resolved source, for pictures a host imageResolver supplies) and
// clipped to the box by a nested viewport. A logo keeps its anchor (`options.imageAnchor`).
function renderImage(item, box, bound, options) {
  const { asset, source: file, drawable, missingReference } = resolveImageSource(item, bound, options), { imageDrawing } = options;
  if (drawable || imageDrawing) {
    const source = imageDrawing ? drawingSource(imageDrawing) : file;
    const fit = options.imageFit ?? "contain", focus = options.imageFocus;
    const attrs = { href: source, ...imageAccessibility(asset, options), ...traceAttrs(options, item.path), ...generatedAttrs(options) };
    if (fit === "cover" && focus && !options.imageAnchor && (focus.x !== 0.5 || focus.y !== 0.5)) {
      // The drawable source (after asset references and the host imageResolver): core reads its size (intrinsicImageAspect).
      const aspect = options.imagePicture ? undefined : intrinsicImageAspect(source);
      const placement = options.imagePicture ?? (aspect ? fitImage(box, "cover", aspect, focus) : undefined);
      if (placement) {
        const picture = placement.image;
        return tag("svg", { x: box.x, y: box.y, width: box.width, height: box.height, overflow: "hidden" },
          tag("image", { x: stableNumber(picture.x - box.x), y: stableNumber(picture.y - box.y), width: stableNumber(picture.width), height: stableNumber(picture.height), preserveAspectRatio: "none", ...attrs }));
      }
    }
    return tag("image", { x: box.x, y: box.y, width: box.width, height: box.height,
      preserveAspectRatio: options.imageAnchor === "left" ? "xMinYMid meet" : options.imageAnchor === "right" ? "xMaxYMid meet" : fit === "cover" ? "xMidYMid slice" : fit === "stretch" ? "none" : "xMidYMid meet",
      ...attrs });
  }
  const reason=missingReference?'missing-reference':!asset.src?'missing-source':'unsupported-source';
  const message=unresolvedImageMessage('Image',asset.src,missingReference,'the preview draws the unavailable-image placeholder');
  if (options.strictAssets) throw new OPFRenderError("unresolved-asset", message, { path: item.path,reason });
  const fill = bound.design.colors.surface;
  const scale=Math.min(bound.design.dimensions.width,bound.design.dimensions.height)/720;
  const padding=Math.min(24*scale,box.width*.06,box.height*.1),inner=inset(box,padding);
  const description=asset.alt??asset.title??'Image';
  const label=`Image unavailable\n${description}`;
  const style=resolveTextStyle({fontFamily:bound.design.fonts.body,fontWeight:600,path:item.path},options.textMeasurement);
  const fit=fitText(label,inner,20*scale,minFontPx(bound.composition??bound.geometry.composition)*scale,textWidthMeasurer(style,options.textMeasurement));
  const textColor=textColorForFill(fill,bound.design.colors.text);
  reportDiagnostic({code:'unresolved-asset',path:item.path,message,reason,source:asset.src,assetId:missingReference,description,placeholder:fit.overflow?'icon':'label'},options);
  const children = [
    tag("rect", {
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      rx: 0,
      fill,
      stroke: bound.design.colors.border,
      "stroke-width": 1,
      "stroke-dasharray": "4 3",
      ...traceAttrs(options, item.path)
    })
  ];
  if(!fit.overflow)children.push(renderTextBox(label, inner, bound, {
      path: item.path,
      fontSize: 20,
      fontFamily: style.fontFamily,
      fontWeight: 600,
      textStyle:style,fit,diagnosticsHandled:true,
      fill: textColor,
      options,
      align: "center",
      verticalAlign: "middle"
    }));
  else {
    // This is a status indicator, not shortened authored content. The complete
    // description remains in the accessible name and the path-specific diagnostic.
    const size=Math.max(0,Math.min(inner.width,inner.height,24*scale)),icon=centeredBox(inner,size,size);
    children.push(tag('path',{d:`M ${icon.x} ${icon.y} L ${icon.x+size} ${icon.y+size} M ${icon.x+size} ${icon.y} L ${icon.x} ${icon.y+size}`,fill:'none',stroke:textColor,'stroke-width':Math.min(2*scale,size/8),'aria-hidden':'true'}));
  }
  return tag("g", {...traceAttrs(options,item.path),...generatedAttrs(options),'data-opf-asset-status':'unresolved',role:'img','aria-label':`Image unavailable: ${description}`},children.join("\n"));
}

// RR-105: the placeholder's caption is the asset's title, never its id: an `asset:` reference is followed through the deck's assets
// (the fields the value writes win, as images layer them); one that does not resolve shows "Media". opf-pptx's mediaCaption is the same.
function mediaAsset(value, assets) {
  let asset = normalizeAsset(value);
  const seen = new Set();
  while (typeof asset.src === "string" && asset.src.startsWith("asset:")) {
    const id = asset.src.slice(6);
    if (seen.has(id) || !Object.hasOwn(assets ?? {}, id)) return { ...asset, src: "" };
    seen.add(id);
    const { src: _source, ...overrides } = asset;
    asset = { ...normalizeAsset(assets[id]), ...overrides };
  }
  return asset;
}

function renderMedia(item, box, bound, options) {
  const asset = mediaAsset(item.value, bound.assets);
  const clip = clipValue(item.value), preview = previewSource(clip, item, bound, options);
  // opf#1865: what a presenter needs to play the clip over this drawing. Only a live page gets it: an exported SVG plays nothing.
  const live = options.live === true && clip ? { "data-opf-video": item.path, "data-opf-video-clip": JSON.stringify({ ...clip, src: assetSource({ assets: bound.assets }, clip.src),
    ...(typeof clip.captions === "string" ? { captions: assetSource({ assets: bound.assets }, clip.captions) } : {}), title: asset.title, alt: asset.alt, fill: bound.design.colors.surface }) } : {};
  const area = options.live === true && clip ? [tag("rect", { ...HIDDEN, "data-opf-video-area": "true", x: box.x, y: box.y, width: box.width, height: box.height, fill: "none", "pointer-events": "all" })] : [];
  if (preview !== undefined) return tag("g", { ...traceAttrs(options, item.path), ...live, role: "img", "aria-label": asset.alt || asset.title || "Video" }, [
    tag("rect", { ...HIDDEN, x: box.x, y: box.y, width: box.width, height: box.height, fill: bound.design.colors.surface, ...traceAttrs(options, item.path) }),
    tag("image", { ...HIDDEN, href: preview, x: box.x, y: box.y, width: box.width, height: box.height, preserveAspectRatio: "xMidYMid meet" }),
    ...area
  ].join("\n"));
  const iconBox = centeredBox(box, 72, 72);
  const children = [
    tag("rect", {
      ...HIDDEN,
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      fill: bound.design.colors.surface,
      stroke: bound.design.colors.border,
      "stroke-width": 1,
      ...traceAttrs(options, item.path)
    }),
    tag("circle", {
      ...HIDDEN,
      cx: iconBox.x + iconBox.width / 2,
      cy: iconBox.y + iconBox.height / 2,
      r: 36,
      fill: bound.design.colors.primary,
      ...traceAttrs(options, item.path)
    }),
    tag("path", {
      ...HIDDEN,
      d: trianglePath(iconBox.x + 28, iconBox.y + 22, 28, 28),
      // The play triangle sits on the primary circle: bg1 or tx1, whichever reads better on it (core readableSchemeColor).
      fill: readableSchemeColor(bound.design.colors.primary, bound.design.roles).hex,
      ...traceAttrs(options, item.path)
    }),
    renderTextBox(asset.title || asset.src || "Media", { ...box, y: iconBox.y + iconBox.height + 20, height: 50 }, bound, {
      path: item.path,
      fontSize: 18,
      fontFamily: bound.design.fonts.body,
      fontWeight: 600,
      fill: bound.design.colors.mutedText,
      options,
      align: "center"
    }),
    ...area
  ];
  return tag("g", { ...traceAttrs(options, item.path), ...live }, children.join("\n"));
}

// The drawable source of a clip's or a model's `preview`, or undefined (reported once) so the media placeholder (a model's own still picture) is drawn.
function previewSource(content, item, bound, options, kind = "video", instead = "the preview draws the video placeholder instead") {
  if (content?.preview === undefined) return undefined;
  const resolved = resolveImageSource({ value: content.preview, path: item.path }, bound, options), name = kind === "video" ? "Video" : "3D model";
  if (resolved.drawable) return resolved.source;
  const reason = resolved.missingReference ? "missing-reference" : "unsupported-source";
  const message = unresolvedImageMessage(`${name} preview`, content.preview, resolved.missingReference, instead);
  if (options.strictAssets) throw new OPFRenderError("unresolved-asset", message, { path: `${item.path}.preview`, reason });
  reportDiagnostic({ code: "unresolved-asset", path: `${item.path}.preview`, message, reason, source: content.preview, assetId: resolved.missingReference, description: content.title ?? content.alt ?? name, placeholder: kind }, options);
  return undefined;
}

// A 3D model: the author's `preview`, or the still picture `options.models` (prepareModels, ./models.js) draws from the file, with the names pinned
// to its parts as text of the slide. A live page (`options.live`) gets what live-models.js needs to put the turning model over it: the value, the
// frame, and every label, those out of sight too.
function renderModel(item, box, bound, options) {
  const value = modelValue(item.value);
  if (!value) return "";
  const live = options.live === true, source = assetSource({ assets: bound.assets }, value.src), asset = mediaAsset(item.value, bound.assets), { width, height } = bound.design.dimensions, scale = Math.min(width, height) / 720;
  const name = asset.alt ?? asset.title ?? "3D model", trace = traceAttrs(options, item.path);
  const preview = previewSource(value, item, bound, options, "model", "a still picture of the model is drawn instead");
  const still = options.models?.still(source, value, box, { slideHeight: height, scale, picture: preview === undefined });
  if (still && !live) for (const note of still.notes) reportDiagnostic({ code: "model-adapted", path: item.path, message: note, reason: note }, options);
  const labels = value.labels.length && (preview === undefined || live) ? renderModelLabels(value, still, box, bound, options, item, scale) : "";
  const href = preview ?? still?.href, picture = [];
  if (href !== undefined) picture.push(tag("image", { href, x: box.x, y: box.y, width: box.width, height: box.height, preserveAspectRatio: preview === undefined ? "none" : "xMidYMid meet", ...(name === "" ? HIDDEN : { role: "img", "aria-label": name }), ...trace }));
  else {
    const problem = options.models?.problem(source) ?? { code: "model-missing", problem: "The drawing was given no 3D files (the `models` option, from prepareModels)." };
    const message = `The 3D model "${source.startsWith("data:") ? "data:..." : source}" is not drawn; its place shows a sign. ${problem.problem}`;
    if (options.strictAssets) throw new OPFRenderError("unresolved-asset", message, { path: item.path, reason: problem.code });
    if (!live) reportDiagnostic({ code: "model-not-drawn", path: item.path, message, reason: problem.code, source: value.src }, options);
    picture.push(renderModelSign(name, box, bound, options, item, scale));
  }
  if (!live) return picture.join("\n") + labels;
  const data = { ...value, src: source, slideHeight: height, scale, name };
  return tag("g", { "data-opf-model": item.path, "data-opf-model-value": JSON.stringify(data) }, [
    tag("g", { "data-opf-model-still": "true" }, picture.join("\n")),
    tag("g", { "data-opf-model-labels": "true" }, labels),
    tag("rect", { ...HIDDEN, "data-opf-model-area": "true", x: box.x, y: box.y, width: box.width, height: box.height, fill: "none", "pointer-events": "all" }),
  ].join("\n"));
}

// The names of a model's parts: a line from the part to a card with the text. A part out of sight has none in a still picture (reported).
function renderModelLabels(value, still, box, bound, options, item, scale) {
  const live = options.live === true, size = MODEL_LABEL.fontSize * scale, { colors, roles } = bound.design;
  const style = resolveTextStyle({ fontFamily: bound.design.fonts.body, fontWeight: 600, path: item.path }, options.textMeasurement), measure = textWidthMeasurer(style, options.textMeasurement);
  const wanted = value.labels.flatMap((label, index) => {
    const pin = still?.pins[index], path = `${item.path}.labels.${label.part}`;
    if (!live && !pin) { reportDiagnostic({ code: "model-part-missing", path, message: `The model has no part named '${label.part}', so its label '${label.text}' is not drawn.`, reason: "missing" }, options); return []; }
    if (!live && !pin.seen) { reportDiagnostic({ code: "model-label-hidden", path, message: `The part '${label.part}' is behind others from this side, so its label '${label.text}' is not drawn in the still picture. Turn the model, take it apart, or drop the label.`, reason: "hidden" }, options); return []; }
    return [{ ...label, path, shown: Boolean(pin?.seen), above: pin?.above ?? index % 2 === 0, x: box.x + (pin?.x ?? box.width / 2), y: box.y + (pin?.y ?? box.height / 2), textWidth: Math.min(measure(label.text, size), box.width * 0.8) }];
  });
  // Only labels in sight push each other aside.
  const shown = wanted.filter((label) => label.shown), places = new Map(placeModelLabels(shown, box, scale).map((place, index) => [shown[index], place]));
  const card = roles.neutrals.card.hex, line = colors.mutedText, n = stableNumber;
  return wanted.map((label) => {
    const place = places.get(label) ?? placeModelLabels([label], box, scale)[0];
    const parts = [
      tag("line", { ...HIDDEN, x1: n(place.line.x1), y1: n(place.line.y1), x2: n(place.line.x2), y2: n(place.line.y2), stroke: line, "stroke-width": n(1.5 * scale) }),
      tag("circle", { ...HIDDEN, cx: n(place.line.x2), cy: n(place.line.y2), r: n(MODEL_LABEL.dot * scale), fill: line, stroke: card, "stroke-width": n(1.5 * scale) }),
      tag("rect", { ...HIDDEN, x: n(place.x), y: n(place.y), width: n(place.width), height: n(place.height), rx: n(place.height / 2), fill: card, stroke: roles.neutrals.cardBorder.hex, "stroke-width": n(scale) }),
      renderTextBox(label.text, { x: place.x + MODEL_LABEL.padding * scale, y: place.y, width: place.width - MODEL_LABEL.padding * 2 * scale + 1, height: place.height }, bound, { path: label.path, fontSize: MODEL_LABEL.fontSize, fontFamily: bound.design.fonts.body, fontWeight: 600, fill: textColorForFill(card, colors.text), options, align: "center", verticalAlign: "middle" }),
    ];
    return live ? tag("g", { "data-opf-model-label": label.part, "data-width": n(place.width), ...(label.shown ? {} : { visibility: "hidden" }) }, parts.join("\n")) : parts.join("\n");
  }).join("\n");
}

// What stands in a model's place when it cannot be drawn: a cube and the model's name.
function renderModelSign(name, box, bound, options, item, scale) {
  const { colors, roles } = bound.design, r = Math.min(40 * scale, box.width / 5, box.height / 5), x = box.x + box.width / 2, y = box.y + box.height / 2 - r * 0.5, w = r * 0.866, n = stableNumber;
  const side = (points) => `M ${points.map(([a, b]) => `${n(x + a)} ${n(y + b)}`).join(" L ")} Z`;
  return tag("g", { role: "img", "aria-label": name || "3D model" }, [
    tag("rect", { ...HIDDEN, x: box.x, y: box.y, width: box.width, height: box.height, fill: colors.surface, stroke: colors.border, "stroke-width": 1, ...traceAttrs(options, item.path) }),
    tag("path", { ...HIDDEN, d: [side([[0, -r], [w, -r / 2], [0, 0], [-w, -r / 2]]), side([[-w, -r / 2], [0, 0], [0, r], [-w, r / 2]]), side([[w, -r / 2], [w, r / 2], [0, r], [0, 0]])].join(" "), fill: "none", stroke: colors.primary, "stroke-width": n(2.5 * scale), "stroke-linejoin": "round" }),
    renderTextBox(name || "3D model", { x: box.x + box.width * 0.05, y: y + r + 16 * scale, width: box.width * 0.9, height: Math.max(1, box.y + box.height - (y + r + 16 * scale)) }, bound, { path: item.path, fontSize: 18, fontFamily: bound.design.fonts.body, fontWeight: 600, fill: textColorForFill(colors.surface, colors.mutedText), options, align: "center" }),
  ].join("\n"));
}

// FR-08: an embed is drawn as its static form, wherever the page is not shown live: the `preview` picture whole (contain) on the scheme's
// surface color, or, without a preview (or one that does not resolve), the card (core embedCardLayout: a link badge, the title and the
// site name). The frame is a link to `src` that opens a new tab; a web presenter whose host allows the page reads the frame's
// data-opf-embed attributes and puts a sandboxed iframe over it (the engines never load `src`). The transparent rect in the link is
// the area a PDF link annotation covers.
function renderEmbed(item, box, bound, options) {
  const embed = embedValue(item.value);
  if (!embed) return "";
  const title = embedTitle(item.value), site = embedSite(embed.src), scale = Math.min(bound.design.dimensions.width, bound.design.dimensions.height) / 720;
  const frame = { x: box.x, y: box.y, width: box.width, height: box.height };
  const children = [];
  let picture;
  if (embed.preview !== undefined) {
    const resolved = resolveImageSource({ value: embed.preview, path: item.path }, bound, options);
    if (resolved.drawable) picture = resolved.source;
    else {
      const reason = resolved.missingReference ? "missing-reference" : "unsupported-source";
      const message = unresolvedImageMessage("Embed preview", embed.preview, resolved.missingReference, "the preview draws the embed's card instead");
      if (options.strictAssets) throw new OPFRenderError("unresolved-asset", message, { path: `${item.path}.preview`, reason });
      reportDiagnostic({ code: "unresolved-asset", path: `${item.path}.preview`, message, reason, source: embed.preview, assetId: resolved.missingReference, description: title, placeholder: "card" }, options);
    }
  }
  if (picture !== undefined) {
    children.push(tag("rect", { ...HIDDEN, x: frame.x, y: frame.y, width: frame.width, height: frame.height, fill: bound.design.colors.surface, ...traceAttrs(options, item.path) }));
    children.push(tag("image", { ...HIDDEN, href: picture, x: frame.x, y: frame.y, width: frame.width, height: frame.height, preserveAspectRatio: "xMidYMid meet" }));
  } else {
    const card = embedCardLayout({ frame, title, site, headingFamily: bound.design.fonts.heading, bodyFamily: bound.design.fonts.body, scale,
      minFontSizePx: minFontPx(bound.composition ?? bound.geometry.composition), measurement: options.textMeasurement });
    children.push(tag("rect", { ...HIDDEN, x: frame.x, y: frame.y, width: frame.width, height: frame.height, rx: stableNumber(card.radius), fill: bound.design.colors.surface, stroke: bound.design.colors.border, "stroke-width": 1, ...traceAttrs(options, item.path) }));
    children.push(tag("circle", { ...HIDDEN, cx: stableNumber(card.icon.badge.x + card.icon.badge.width / 2), cy: stableNumber(card.icon.badge.y + card.icon.badge.height / 2), r: stableNumber(card.icon.badge.width / 2), fill: bound.design.colors.primary }));
    children.push(tag("path", { ...HIDDEN, d: `M ${card.icon.points.map(([x, y]) => `${stableNumber(x)} ${stableNumber(y)}`).join(" L ")} Z`, fill: readableSchemeColor(bound.design.colors.primary, bound.design.roles).hex }));
    for (const [text, fill] of [[card.title, bound.design.colors.text], [card.site, bound.design.colors.mutedText]]) {
      if (!text) continue;
      const family = fontStack(text.style.fontFamily, schemeType(bound, text.style));
      children.push(tag("g", { "data-opf-embed-text": text === card.title ? "title" : "site" }, text.lines.map((line, index) => tag("text", {
        x: stableNumber(text.box.x + text.box.width / 2), y: stableNumber(text.box.y + text.fontSize + index * text.lineHeight), "text-anchor": "middle", "font-family": family, "font-size": stableNumber(text.fontSize),
        "font-weight": text.style.fontWeight === 400 ? undefined : text.style.fontWeight, fill
      }, escapeText(line))).join("\n")));
    }
  }
  // The area a link annotation covers, and what a presenter measures to put a live frame over this one.
  children.push(tag("rect", { ...HIDDEN, "data-opf-link-area": "true", x: frame.x, y: frame.y, width: frame.width, height: frame.height, fill: "none", "pointer-events": "all" }));
  const link = tag("a", { ...linkAnchorAttrs(embed.src, { newTab: true }), "aria-label": title }, children.join("\n"));
  return tag("g", { ...traceAttrs(options, item.path), "data-opf-embed": item.path, "data-opf-embed-src": embed.src, "data-opf-embed-title": title,
    "data-opf-embed-x": stableNumber(frame.x), "data-opf-embed-y": stableNumber(frame.y), "data-opf-embed-width": stableNumber(frame.width), "data-opf-embed-height": stableNumber(frame.height) }, link);
}

function renderCode(item, box, bound, options) {
  const layout = item.codeLayout;
  if (!layout) throw new OPFRenderError('missing-code-layout', 'Code rendering requires a coordinated core build with shared code geometry.', {path:item.path});
  for (const part of layout.parts) {
    // XML 1.0 Char excludes controls and unpaired UTF-16 surrogates. The u flag
    // keeps valid supplementary characters (surrogate pairs) accepted.
    const invalid = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u.exec(part.text);
    if (invalid) throw new OPFRenderError('invalid-code-text', `Code text contains U+${invalid[0].codePointAt(0).toString(16).toUpperCase().padStart(4,'0')} at UTF-16 offset ${invalid.index}, which XML cannot represent; edit that character before rendering.`, {path:part.path});
  }
  const syntax = codeSyntax(item, layout, bound, options);
  const highlight = codeHighlight(item, layout, bound);
  const children = [
    tag("rect", {
      ...HIDDEN,
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      fill: bound.design.roles.neutrals.codePanel.hex,
      stroke: bound.design.colors.border,
      "stroke-width": 1,
      ...traceAttrs(options, item.path)
    })
  ];
  // FA-13: code.highlight is one band per run of marked lines, behind the line text; the marked lines keep the syntax colors and
  // the others are dimmed (core's codeHighlight* helpers, the same ones the PPTX export calls).
  if (highlight) {
    const body = layout.parts.find(part => part.role === "body");
    for (const band of highlight.bands) {
      children.push(tag("rect", {
        ...HIDDEN,
        x: stableNumber(box.x + 1), y: stableNumber(body.box.y + band.first * body.fit.lineHeight), width: stableNumber(box.width - 2),
        height: stableNumber((band.last - band.first + 1) * body.fit.lineHeight), fill: highlight.colors.band,
        ...(options.trace ? { "data-opf-code-highlight": "true" } : {})
      }));
    }
  }
  for (const part of layout.parts) {
    if (!part.fit) throw new OPFRenderError('layout-overflow', 'Code content has no usable internal space; increase its cell size before rendering.', {path:part.path,diagnostics:layout.diagnostics});
    const lines=part.fit.sourceLines.map((line,index)=>{
    const lineColors=highlight&&part.role==='body'?(highlight.marked.has(highlight.numbers[index])?highlight.colors.lit:highlight.colors.dim):undefined;
    return tag('text',{
      x:stableNumber(part.box.x),y:stableNumber(part.box.y+part.fit.fontSize+index*part.fit.lineHeight-nativeRise([{text:part.text.slice(line.start,line.end),style:part.style}],part.fit.fontSize,bound)),
      'text-anchor':'start','font-family':fontStack(part.style.fontFamily,'monospace'),
      'font-size':stableNumber(part.fit.fontSize),'font-weight':part.style.fontWeight,'font-style':part.style.italic?'italic':undefined,
      'xml:space':'preserve',style:'white-space:pre','text-rendering':'geometricPrecision',fill:part.role==='body'?(lineColors?.plain??syntax?.palette.plain??bound.design.roles.neutrals.codeText.hex):codeLabelColor(bound),
      ...traceAttrs(options,part.path),...(options.trace?{'data-opf-code-role':part.role,'data-opf-generated':part.generated?'true':undefined,
        'data-opf-text-start':line.start,'data-opf-text-end':line.end,'data-opf-text-next-start':line.nextStart,'data-opf-line-boundary':line.boundary}:{}),
    },line.segments.map(segment=>segmentSpan({
      x:stableNumber(part.box.x+segment.x),
      // SVG's CSS tab-size does not place literal tabs at their measured stops.
      ...(segment.kind==='tab'?{textLength:stableNumber(segment.width),lengthAdjust:'spacingAndGlyphs'}:{}),
      ...(options.trace?{'data-opf-segment':segment.kind,'data-opf-text-start':segment.start,'data-opf-text-end':segment.end}:{}),
      // Code stays left to right; script runs still take their slot fonts.
    },segment,part.text.slice(segment.start,segment.end),part.style,bound,'monospace',{rtl:false,fontSize:part.fit.fontSize},part.role==='body'?(syntax&&lineColors?{...syntax,palette:lineColors}:syntax):undefined)).join(''));
    });
    children.push(tag('g',{...traceAttrs(options,part.path),...(options.trace?{'data-opf-code-role':part.role,'data-opf-generated':part.generated?'true':undefined,
      'data-opf-box-x':part.box.x,'data-opf-box-y':part.box.y,'data-opf-box-width':part.box.width,'data-opf-box-height':part.box.height}:{}),
      ...(part.fit.overflow?{'data-opf-overflow':'true'}:{})},lines.join('\n')));
  }
  return tag("g", {...traceAttrs(options,item.path),...(options.trace?{'data-opf-code-container':'true'}:{})}, children.join("\n"));
}

function renderMetric(item, box, bound, options) {
  const layout=item.metricLayout;
  if (!layout) throw new OPFRenderError('missing-metric-layout','Metric rendering requires coordinated core metric geometry.',{path:item.path});
  const children=[];
  // RR-07, LH-53: a trend draws core's arrow (before the delta; the trend word is not drawn) and colors the delta text.
  // LH-54: a metric in a card is colored against the card fill, not the slide behind it. LH-57: on a dark one, a value whose accent
  // falls under 4.5:1 takes the text color.
  const backdrop=onCard(item)?bound.design.roles.neutrals.card.hex:bound.design.backgroundColor??bound.design.colors.background;
  // LH-137: a delta pill (layout.deltaPill) is filled with core metricPillFill under the delta and its arrow, which are colored against it.
  const pillFill=layout.deltaPill?metricPillFill(backdrop,bound.design.colors.text):undefined;
  if (layout.deltaPill) { const pill=layout.deltaPill.box; children.push(tag('rect',{...HIDDEN,x:stableNumber(pill.x),y:stableNumber(pill.y),width:stableNumber(pill.width),height:stableNumber(pill.height),rx:stableNumber(layout.deltaPill.radius),fill:pillFill,...(options.trace?{'data-opf-metric-role':'pill'}:{})})); }
  const trendMark=metricTrendMark(layout,bound,pillFill??backdrop);
  // FR-07, part 3: a gauge (layout.gauge) draws core's plan under the text: the arcs as the blockArc preset's outline, the target tick and the ends' labels.
  // OPF 0.40: the metric's own color, for the value and the filled part of its gauge.
  const own=item.value?.color,ownColor=own===undefined?undefined:resolveTextColorRef(own,bound,bound.design.colors.primary,backdrop);
  if (layout.gauge) children.push(renderGauge(item,layout.gauge,bound,backdrop,options,ownColor));
  // LH-53: a unit on its value's line is part of the figure and takes the value's color.
  // LH-135: a label drawn as the metric's eyebrow takes the eyebrow's color on its backdrop (eyebrowFill), in capitals with core's letterSpacing.
  const partFill=part=>trendMark&&(part.role==='trend'||part.role==='delta')?trendMark.color:part.role==='value'||part.role==='unit'&&layout.arrangement==='inline-unit'?ownColor??bound.design.colors.text:layout.eyebrow&&part.role==='label'?eyebrowFill(bound.design,item):bound.design.colors.text;
  for (const part of layout.parts) {
    const invalid=/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u.exec(part.text);
    if (invalid) throw new OPFRenderError('invalid-metric-text',`Metric text contains U+${invalid[0].codePointAt(0).toString(16).toUpperCase().padStart(4,'0')} at UTF-16 offset ${invalid.index}, which XML cannot represent; edit that character before rendering.`,{path:part.path});
    if (!part.visible) continue;
    if (!part.fit||part.linePositions?.length!==part.fit.sourceLines.length) throw new OPFRenderError('layout-overflow','Metric content has no accepted internal line positions; increase its cell size or coordinate package versions.',{path:part.path,diagnostics:layout.diagnostics});
    // A label or description of runs draws like a quote's runs, on the lines and baselines core placed.
    if (part.runs) {
      children.push(tag('g',options.trace?{'data-opf-metric-role':part.role}:{},renderRichLines(part.runs,part.fit,part.box,bound,{path:part.path,fill:partFill(part),fontFamily:part.requestedStyle.fontFamily,align:layout.alignment,diagnosticsHandled:true,options})));
      continue;
    }
    const partRtl=paragraphRtl(bound,part.text);
    // Anchor untabbed lines at the accepted alignment edge, as PPTX export does,
    // so a shaper whose advance differs from the accepted width keeps the edge.
    // Tabbed lines keep their accepted segment origins.
    const factor=layout.alignment==='right'?1:layout.alignment==='center'?.5:0;
    const lines=part.fit.sourceLines.map((line,index)=>{
      const place=part.linePositions[index],origin={...place,baseline:place.baseline-nativeRise([{text:styledText(part.text.slice(line.start,line.end),part.style),style:part.style}],part.fit.fontSize,bound)};
      // opf#1322: a tracked display line measured with the host's real faces starts at core's own position (below), because a browser
      // counts the spacing after the last character toward a middle or end anchor and resvg does not.
      const exactStart=part.style.letterSpacing<0&&!!options.textMeasurement?.measure&&!partRtl(line.start);
      if(factor&&!exactStart&&!line.segments.some(segment=>segment.kind==='tab'))return tag('text',{x:stableNumber(origin.x+line.width*factor),y:stableNumber(origin.baseline),'text-anchor':factor===1?'end':'middle',
        'font-family':fontStack(part.style.fontFamily,schemeType(bound,part.style)),'font-size':stableNumber(part.fit.fontSize),
        'font-weight':part.style.fontWeight,'font-style':part.style.italic?'italic':undefined,'letter-spacing':part.style.letterSpacing?stableNumber(part.style.letterSpacing*part.fit.fontSize):undefined,
        'xml:space':'preserve',style:'white-space:pre','text-rendering':'geometricPrecision',fill:partFill(part),
        ...traceAttrs(options,part.path),...(options.trace?{'data-opf-metric-role':part.role,'data-opf-text-start':line.start,
          'data-opf-text-end':line.end,'data-opf-text-next-start':line.nextStart,'data-opf-line-boundary':line.boundary}:{}),
      },line.segments.map(segment=>segmentSpan({
        ...(options.trace?{'data-opf-segment':segment.kind,'data-opf-text-start':segment.start,'data-opf-text-end':segment.end}:{}),
      },segment,styledText(part.text.slice(segment.start,segment.end),part.style),part.style,bound,schemeType(bound,part.style),{rtl:partRtl(line.start),fontSize:part.fit.fontSize,piece:line.segments.length>1})).join(''));
      return tag('text',{x:stableNumber(origin.x),y:stableNumber(origin.baseline),'text-anchor':'start',
        ...(exactStart&&factor?{'data-opf-anchor':factor===1?'end':'middle','data-opf-anchor-x':stableNumber(origin.x+line.width*factor)}:{}),
        'font-family':fontStack(part.style.fontFamily,schemeType(bound,part.style)),'font-size':stableNumber(part.fit.fontSize),
        'font-weight':part.style.fontWeight,'font-style':part.style.italic?'italic':undefined,'letter-spacing':part.style.letterSpacing?stableNumber(part.style.letterSpacing*part.fit.fontSize):undefined,
        'xml:space':'preserve',style:'white-space:pre','text-rendering':'geometricPrecision',fill:partFill(part),
        ...traceAttrs(options,part.path),...(options.trace?{'data-opf-metric-role':part.role,'data-opf-text-start':line.start,
          'data-opf-text-end':line.end,'data-opf-text-next-start':line.nextStart,'data-opf-line-boundary':line.boundary}:{}),
      },line.segments.map(segment=>segmentSpan({x:stableNumber(origin.x+segment.x),
        ...(segment.kind==='tab'?{textLength:stableNumber(segment.width),lengthAdjust:'spacingAndGlyphs'}:{}),
        ...(options.trace?{'data-opf-segment':segment.kind,'data-opf-text-start':segment.start,'data-opf-text-end':segment.end}:{}),
      },segment,styledText(part.text.slice(segment.start,segment.end),part.style),part.style,bound,schemeType(bound,part.style),{rtl:partRtl(line.start),fontSize:part.fit.fontSize,piece:line.segments.length>1})).join(''));
    });
    children.push(tag('g',{...traceAttrs(options,part.path),...(options.trace?{'data-opf-metric-role':part.role,
      'data-opf-box-x':part.box.x,'data-opf-box-y':part.box.y,'data-opf-box-width':part.box.width,'data-opf-box-height':part.box.height}:{}),
      ...(part.fit.overflow?{'data-opf-overflow':'true'}:{})},lines.join('\n')));
  }
  if (trendMark) children.push(tag('g',{role:'img','aria-label':trendMark.ariaLabel},tag('polygon',{points:trendMark.points.map(([x,y])=>`${stableNumber(x)},${stableNumber(y)}`).join(' '),fill:trendMark.color})));
  return tag('g',{...traceAttrs(options,item.path),...(options.trace?{'data-opf-metric-container':'true'}:{})},children.join('\n'));
}

// FR-07, part 3: the colors a gauge is drawn in (core metricGaugeDrawing), against the metric's backdrop. The PowerPoint export passes the same.
function gaugeColors(bound,backdrop,ownColor) {
  const text=bound.design.colors.text;
  return {surface:backdrop,text,primary:String(ownColor??bound.design.colors.primary),muted:bound.design.colors.mutedText,light:bound.design.colorScheme.light1??ENGINE_DEFAULT_COLOR_SCHEME.light1,resolve:name=>String(resolveMarkColorRef(name,bound,text)??text).slice(0,7).toUpperCase()};
}
// FR-07, part 3: a metric's gauge. Each arc is PowerPoint's blockArc preset at its frame and adjustments (core presetGeometry draws its
// outline), so the preview draws what the native shapes draw; the target is a line, the ends' labels text centered under the arc's ends.
function renderGauge(item,gauge,bound,backdrop,options,ownColor) {
  const drawing=metricGaugeDrawing(gauge,gaugeColors(bound,backdrop,ownColor)),out=[];
  for (const arc of drawing.arcs) out.push(tag('path',{...HIDDEN,d:arc.d,transform:`translate(${stableNumber(arc.frame.x)} ${stableNumber(arc.frame.y)})`,...(arc.shape==='donut'?{'fill-rule':'evenodd'}:{}),fill:arc.fill,...(arc.line?{stroke:arc.line.color,'stroke-width':stableNumber(arc.line.width),'stroke-linejoin':'miter'}:{}),...(options.trace?{'data-opf-metric-role':'mark','data-opf-gauge-part':arc.part}:{})}));
  if (drawing.target) { const t=drawing.target; out.push(tag('line',{...HIDDEN,x1:stableNumber(t.x1),y1:stableNumber(t.y1),x2:stableNumber(t.x2),y2:stableNumber(t.y2),stroke:t.color,'stroke-width':stableNumber(t.width),...(options.trace?{'data-opf-metric-role':'mark','data-opf-gauge-part':t.part}:{})})); }
  for (const {part,color,end} of drawing.ends) out.push(tag('text',{x:stableNumber(end.x),y:stableNumber(end.baseline-nativeRise([{text:end.text,style:gauge.endStyle}],end.fontSize,bound)),'text-anchor':'middle','font-family':fontStack(gauge.endStyle.fontFamily,schemeType(bound,gauge.endStyle)),'font-size':stableNumber(end.fontSize),
    'font-weight':gauge.endStyle.fontWeight,'xml:space':'preserve',style:'white-space:pre','text-rendering':'geometricPrecision',fill:color,direction:'ltr',...(options.trace?{'data-opf-metric-role':'mark','data-opf-gauge-part':part}:{})},escapeText(end.text)));
  return tag('g',{...traceAttrs(options,`${item.path}.gauge`)},out.join('\n'));
}

// The trend arrow and color for a laid-out metric (core metricTrendMark); undefined without a trend. The sentiment draws in the scheme's
// positive, negative or neutral where the scheme sets it (core metricSentimentColors), else in the engine's color, as the PPTX export does.
function metricTrendMark(layout,bound,background) {
  const own=metricSentimentColors(bound.design.colorScheme,name=>resolveColorRef(name,bound,undefined));
  return coreMetricTrendMark(layout,{background,...own,neutral:own.neutral??bound.design.roles.neutrals.trendNeutral.hex});
}

function renderQuote(item, box, bound, options) {
  const layout = item.quoteLayout;
  if (!layout) throw new OPFRenderError('missing-quote-layout', 'Quote rendering requires a coordinated core build with shared quote geometry.', {path:item.path});
  const children = layout.parts.map(part => {
    if (!part.fit) throw new OPFRenderError('layout-overflow', 'Quote content has no usable internal space; increase its cell size before rendering.', {path:part.path,diagnostics:layout.diagnostics});
    const fill=part.role==='footer'?bound.design.colors.mutedText:bound.design.colors.text;
    // FA-10: a TextRun[] quote body is laid out by core's rich-text layouter; its runs (quotation marks joined to the first and last) draw like body runs.
    // FR-17: a quote's lines take the quote's alignment (its own align, its group's, else design.align), as the PPTX export writes them.
    if(part.runs&&part.fit.richLines)return renderRichLines(part.runs,part.fit,part.box,bound,{path:part.path,fill,fontFamily:part.requestedStyle.fontFamily,diagnosticsHandled:true,textOffset:layout.mark?.hidden||item.value?.marks==='none'||item.value?.marks==='large'?0:-1,...(item.alignment?{align:item.alignment}:{}),options});
    return renderTextBox(part.text,part.box,bound,{
      path:part.path,fit:part.fit,textStyle:part.style,fontFamily:part.requestedStyle.fontFamily,
      fill,...(item.alignment?{align:item.alignment}:{}),
      diagnosticsHandled:true,options,
    });
  });
  // FA-12: the attributed person's headshot, cropped to fill the core circle frame (the clip is the outline the native ellipse picture uses).
  if (layout.photo) children.push(renderQuotePhoto(layout.photo, item, bound, options));
  // OPF 0.40: the organization's logo, whole in core's box.
  if (layout.logo) children.push(renderImage({ value: layout.logo.value, path: layout.logo.path }, layout.logo.box, bound, { ...options, imageFit: 'contain' }));
  // LH-78: a quote card's decorative mark (OPF 0.40: or the one large mark of `marks`), in the primary color against the card (as a metric's value is); core places it in the room above the text.
  if (layout.mark) {
    const backdrop = onCard(item) ? bound.design.roles.neutrals.card.hex : bound.design.backgroundColor ?? bound.design.colors.background, mark = layout.mark;
    children.push(tag('g', options.trace ? {'data-opf-quote-mark': 'true'} : {}, renderTextBox(mark.text, mark.box, bound, {
      path: item.path, fit: mark.fit, textStyle: mark.style, fontFamily: mark.requestedStyle.fontFamily,
      fill: metricValueColor(bound.design.colors.primary, backdrop, bound.design.colors.text), diagnosticsHandled: true, options,
    })));
  }
  // LH-114: a pull line's accent rule, in the primary color (core places it; the PPTX export draws the same rectangle).
  if (layout.rule) children.unshift(tag('rect', {...HIDDEN, x: stableNumber(layout.rule.x), y: stableNumber(layout.rule.y), width: stableNumber(layout.rule.width), height: stableNumber(layout.rule.height), fill: bound.design.colors.primary, ...(options.trace ? {'data-opf-quote-rule': 'true'} : {})}));
  return tag("g", traceAttrs(options, item.path), children.join("\n"));
}

function renderQuotePhoto(photo, item, bound, options, kind = 'quote') {
  // LH-132: a portrait beside the quote crops around the focus core gave it (the upper third), as the export does.
  const picture = renderImage({ value: photo.value, path: photo.path }, photo.box, bound, { ...options, imageFit: 'cover', ...(photo.focus ? { imageFocus: photo.focus } : {}) });
  // An unresolved source keeps the ordinary placeholder, unmasked, like the export.
  if (isImagePlaceholder(picture)) return picture;
  const id = `opf-s${bound.index + 1}-${kind}-photo-${(kind === 'quote' ? item : photo).path.replace(/[^A-Za-z0-9]+/g, '-')}`;
  return tag('g', {}, tag('defs', {}, tag('clipPath', { id }, tag('path', { d: photo.shape.path }))) + tag('g', { 'clip-path': `url(#${id})` }, picture));
}

function renderTimeline(item, box, bound, options) {
  const layout=item.timelineLayout;
  if(!layout)throw new OPFRenderError('missing-timeline-layout','Timeline rendering requires a coordinated core build with shared timeline geometry.',{path:item.path});
  const scale=Math.min(bound.design.dimensions.width,bound.design.dimensions.height)/720;
  const background=bound.design.backgroundColor??bound.design.colors.background;
  const statusColors={background,primary:bound.design.colors.primary,text:bound.design.colors.text,mutedText:bound.design.colors.mutedText};
  // opf#250: what a click shows of the timeline is an event.
  const push=(path,part)=>children.push(stepped(part,options,path,undefined,item.path));
  // opf#1958: a timeline with a look is drawn with core's own shapes, under its texts; the icons of its badges follow with the slide's.
  const drawn=layout.drawing!==undefined;
  const children=drawn?[tag('g',{},drawnShapes(layout.drawing,bound,options,{path:item.path,at:index=>layout.parts.find(part=>part.eventIndex===index)?.path}))]:layout.connector?[tag('line',{...HIDDEN,...layout.connector,stroke:bound.design.colors.border,'stroke-width':layout.lineWidth??3*scale,...traceAttrs(options,item.path)})]:[];
  // #1304: the periods of a timeline with durations are solid blocks (core's timelineBlockShape), with the event's name on its block.
  const blockText=new Map();
  for(const range of drawn?[]:layout.ranges??[]){
    const shape=timelineBlockShape(range,statusColors),{x,y,width,height}=shape.box;
    blockText.set(range.eventIndex,shape.text);
    push(range.path,tag('rect',{...HIDDEN,x:stableNumber(x),y:stableNumber(y),width:stableNumber(width),height:stableNumber(height),fill:shape.fill,...(shape.stroke?{stroke:shape.stroke.color,'stroke-width':stableNumber(shape.stroke.width)}:{}),...traceAttrs(options,range.path),...(options.trace?{'data-opf-timeline-range':range.eventIndex,...(range.status?{'data-opf-timeline-status':range.status}:{})}:{})}));
  }
  for(const link of drawn?[]:layout.rangeLinks??[])push(link.path,tag('line',{...HIDDEN,x1:stableNumber(link.x1),y1:stableNumber(link.y1),x2:stableNumber(link.x2),y2:stableNumber(link.y2),stroke:bound.design.colors.border,'stroke-width':stableNumber(scale),...traceAttrs(options,link.path),...(options.trace?{'data-opf-timeline-range-link':link.eventIndex}:{})}));
  // LH-121: the connector up to the current event in the primary color, over the border-colored rest.
  if(layout.progress&&!drawn)children.push(tag('line',{...HIDDEN,...layout.progress,stroke:bound.design.colors.primary,'stroke-width':layout.lineWidth??3*scale,...traceAttrs(options,item.path),...(options.trace?{'data-opf-timeline-progress':'true'}:{})}));
  // FA-11: status colors come from the deck (core's timelineMarkerShapes / timelineTextColor); a marker with no status draws the plain primary circle.
  for(const marker of drawn?[]:layout.markers){
    if(!marker.status){
      push(marker.path,tag('circle',{...HIDDEN,cx:marker.x,cy:marker.y,r:marker.radius,fill:bound.design.colors.primary,...traceAttrs(options,marker.path)}));
      continue;
    }
    for(const shape of timelineMarkerShapes(marker,statusColors))push(marker.path,tag('circle',{...HIDDEN,cx:shape.cx,cy:shape.cy,r:shape.radius,fill:shape.fill??'none',...(shape.stroke?{stroke:shape.stroke.color,'stroke-width':shape.stroke.width}:{}),...traceAttrs(options,marker.path),...(options.trace?{'data-opf-timeline-status':marker.status,'data-opf-timeline-shape':shape.role}:{})}));
  }
  for(const part of [...layout.parts,...(layout.phases??[]).map(phase=>phase.label)]){
    if(!part.fit)throw new OPFRenderError('layout-overflow','Timeline field has no usable space; change the arrangement or paginate events.',{path:part.path,diagnostics:layout.diagnostics});
    const fill=part.paint?part.paint.hex:part.onBlock?blockText.get(part.eventIndex):part.status?timelineTextColor(part,statusColors):bound.design.colors.text;
    push(part.path,tag('g',options.trace?{'data-opf-timeline-role':part.role}:{},part.runs?renderRichLines(part.runs,part.fit,part.box,bound,{
      path:part.path,fill,fontFamily:part.requestedStyle.fontFamily,align:part.alignment,diagnosticsHandled:true,options,
    }):renderTextBox(part.text,part.box,bound,{
      path:part.path,fit:part.fit,textStyle:part.style,fontFamily:part.requestedStyle.fontFamily,align:part.alignment,
      fill,diagnosticsHandled:true,options,
    })));
  }
  // LH-121: the generated status word under each label; it traces to its event, not to a source field.
  for(const label of layout.statusLabels??[]){
    if(!label.fit)continue;
    push(label.path,tag('g',options.trace?{'data-opf-timeline-role':'status'}:{},renderTextBox(label.text,label.box,bound,{
      path:label.path.replace(/\.status$/,''),fit:label.fit,textStyle:label.style,fontFamily:label.requestedStyle.fontFamily,align:label.alignment,
      fill:timelineTextColor(label,statusColors),diagnosticsHandled:true,options,
    })));
  }
  return tag('g',{...traceAttrs(options,item.path),...(options.trace?{'data-opf-timeline-arrangement':layout.arrangement}:{})},children.join('\n'));
}

// FR-07: how a color scale's scheme names resolve on this slide (the same ColorRef resolution fills use), and the slide's text color.
function tableScaleColors(bound) {
  return {resolve:(name) => String(resolveColorRef(name, bound, "#000000")).slice(0, 7).toUpperCase(), text:bound.design.colors.text, background:bound.design.colors.background};
}

function renderTable(item, box, bound, options) {
  const scale = Math.min(bound.design.dimensions.width, bound.design.dimensions.height) / 720;
  const layout = layoutTable(item.value, box, {scale, minFontSizePx:minFontPx(bound.composition ?? bound.geometry.composition), fontFamily:bound.design.fonts.body, ...(bound.design.fonts.code ? {codeFontFamily:bound.design.fonts.code} : {}), textMeasurement:options.textMeasurement, path:item.path, presentation:bound.presentation, ...(typeof bound.scriptFonts?.profile?.bcp47 === "string" ? {language:bound.scriptFonts.profile.bcp47} : {}), alignment:itemAlignment(bound.geometry.design.align), ...(bound.geometry?.direction === "rtl" ? {direction:"rtl"} : {}), ...(item.tableGrowth ? {growth:item.tableGrowth} : {}), ...(item.tableRowHeight ? {rowHeight:item.tableRowHeight} : {}), ...(item.tableHighlight ? {highlight:item.tableHighlight} : {}), ...(item.tableHighlightColumns ? {highlightColumns:item.tableHighlightColumns} : {}), ...(item.tableLook ? {look:item.tableLook} : {}), ...(item.value?.colorScale ? {colorScale:tableScaleColors(bound)} : {})});
  const children = [];
  // DD-23: the ground the table sits on: its card's fill in a card, else the slide (or emphasis surface) background.
  const ground = item.frameBox ? bound.design.roles.neutrals.card.hex : bound.design.backgroundColor ?? bound.design.colors.background;
  // LH-113: a highlighted row (table.highlight, or the rows the slide's texts name) draws on an accent tint of the ground.
  const highlight = layout.rows.some((row) => row.cells.some((cell) => cell.highlighted)) ? chartHighlightScheme(bound.design.colorScheme, { accents: bound.design.roles.map.accents, roles: { ...bound.design.colors, textSecondary: bound.design.colors.mutedText }, variables: bound.design.variables }).highlight ?? bound.design.colors.primary : bound.design.colors.primary;
  // DD-23: the header row is the ground mixed toward the text (core tableHeaderColor); its text keeps the text color. FR-07: a number cell of
  // a color scale takes the scale's fill. A body cell with none of these draws no fill: the ground shows. (core tableCellFill)
  const paint = {ground, text:bound.design.colors.text, highlight};
  // RR-54: a dataset table has no rows or columns of its own to point at; every cell reports the table's authored path.
  const own = isDatasetTable(item, bound) ? () => item.path : (path) => path;
  // WI-5 (P20): a table draws horizontal rules only by default (the header rule and a rule under every row, as the PPTX export writes them).
  // A vertical edge is drawn only where a cell sets that border; an explicit border always wins over the default for its edge.
  const defaultEdges = [], explicitEdges = [];
  for (const row of layout.rows) for (const cell of row.cells) {
    const style = cell.style ?? {};
    const {ref, hex} = tableCellFill(cell, paint), behind = style.fill == null ? undefined : tableCellFill({...cell, style:undefined}, paint).hex;
    const fill = ref === undefined ? hex : resolveColorRef(ref, bound, behind ?? ground);
    const readable = cell.scaled && style.fill == null ? cell.scaled.text : textColorForFill(fill ?? ground, bound.design.colors.text);
    // OPF 0.40: the look's text color (table.style, design.table), under the cell's own; a highlighted cell reads on its own fill.
    const defaultText = cell.look?.color === undefined || cell.scaled || cell.highlighted ? readable : resolveTextColorRef(cell.look.color, bound, readable, fill);
    const area = cell.tile ?? cell.box;
    const textFill = style.color == null
      ? defaultText
      : resolveTextColorRef(style.color, bound, defaultText, fill);
    children.push(tag("rect", {
      ...HIDDEN,
      x: stableNumber(area.x), y: stableNumber(area.y),
      width: stableNumber(area.width), height: stableNumber(area.height),
      fill: fill ?? "none",
      // E7: a filled cell draws with crisp edges, so two filled cells that share a fractional edge leave no anti-aliased seam of the ground between them.
      ...(fill ? {"shape-rendering": "crispEdges"} : {}),
      ...traceAttrs(options, own(cell.sourcePath ?? cell.path))
    }));
    {
      const {x, y, width, height} = area;
      const edges = {top:[x,y,x+width,y],right:[x+width,y,x+width,y+height],bottom:[x,y+height,x+width,y+height],left:[x,y,x,y+height]};
      for (const [edge, coordinates] of Object.entries(edges)) {
        const border = style.borders?.[edge];
        // OPF 0.40: a look draws its own edges in place of the default rules, and an explicit border still wins.
        if (!border && cell.look?.borders) {
          const line = cell.look.borders[edge];
          if (line) defaultEdges.push({coordinates, border:line, path:own(cell.sourcePath ?? cell.path)});
          continue;
        }
        // Default rules: under every cell, and over the first row only (a lower row's top edge is the rule under the row above).
        if (!border && (edge === "left" || edge === "right" || (edge === "top" && cell.row !== 0))) continue;
        (border ? explicitEdges : defaultEdges).push({coordinates, border, path:own(border ? `${cell.sourcePath ?? cell.path}.style.borders.${edge}` : (cell.sourcePath ?? cell.path))});
      }
    }
    // Core layout has already applied vertical alignment to cell.textBox.y.
    children.push((cell.rich ? renderRichTextBox : renderTextBox)(cell.rich ? cell.value : flattenText(cell.value ?? ""), cell.textBox, bound, {
      path:own(cell.path), fontSize:15, fontFamily:bound.design.fonts.body,
      fontWeight:cell.header ? 700 : 400, textStyle:cell.textStyle, fit:cell.fit,
      fill:textFill, ...(fill ? {ground:fill} : {}), align:cell.alignment, options
    }));
  }

  return tag("g", traceAttrs(options, item.path), [...children, ...renderTableBorders(defaultEdges, explicitEdges, scale, bound, options, ground)].join("\n"));
}

// Explicit edges own their shared segment, including invisible/zero-width edges.
// Split implicit neighbors at merge boundaries so they cannot fill dashed gaps,
// cover alpha strokes, or reintroduce a border the author removed.
// DD-28: the default edges are the border neutral, on a dark card a tint of the text over it (core hairlineColor), as the PPTX export draws them.
function renderTableBorders(defaultEdges, explicitEdges, scale, bound, options, ground) {
  const defaultColor = hairlineColor('border', ground, bound.design.roles);
  const epsilon = 1e-7;
  const segment = ({coordinates:[x1,y1,x2,y2]}) => y1 === y2
    ? {horizontal:true, fixed:y1, start:x1, end:x2}
    : {horizontal:false, fixed:x1, start:y1, end:y2};
  const blockers = explicitEdges.map(segment);
  const defaults = defaultEdges.flatMap(edge => {
    const axis = segment(edge);
    let intervals = [[axis.start, axis.end]];
    for (const blocker of blockers) {
      if (axis.horizontal !== blocker.horizontal || Math.abs(axis.fixed - blocker.fixed) > epsilon) continue;
      intervals = intervals.flatMap(([start,end]) => {
        if (blocker.end <= start + epsilon || blocker.start >= end - epsilon) return [[start,end]];
        return [[start,Math.min(end,blocker.start)],[Math.max(start,blocker.end),end]].filter(([a,b]) => b-a > epsilon);
      });
    }
    return intervals.map(([start,end]) => ({...edge,coordinates:axis.horizontal
      ? [start,axis.fixed,end,axis.fixed] : [axis.fixed,start,axis.fixed,end]}));
  });
  return [...defaults,...explicitEdges].flatMap(({coordinates:[x1,y1,x2,y2],border,path}) => {
    // An explicit border without a width keeps the table rule's own (one slide pixel).
    const width = border?.width != null ? border.width * scale : 1;
    if (width === 0) return [];
    const stroke = border?.color == null
      ? defaultColor
      : resolveColorRef(border.color, bound, defaultColor);
    return [tag('line', {
      ...HIDDEN,
      x1:stableNumber(x1), y1:stableNumber(y1), x2:stableNumber(x2), y2:stableNumber(y2),
      stroke, 'stroke-width':stableNumber(width),
      'stroke-dasharray':border?.dash === 'dash' ? `${width*4} ${width*3}` : border?.dash === 'dot' ? `${width} ${width*2}` : undefined,
      ...traceAttrs(options,path)
    })];
  });
}

// A diagram is core's drawing (item.diagram, laid out by composition in the deck's measured fonts), painted by core's paintDiagramGroup in
// the slide's diagram palette: tints of the variant's first accent over the surface it sits on (its card, else the slide background),
// lines and text from the slide's roles, and the chart series of the same slide, so it reads as part of the deck on a light or a dark
// slide and matches the PPTX export. It is a picture: role="img" named by its alt (authored, else derived from its labels). A source that
// cannot be drawn shows the unavailable-content placeholder; composition reported why (unresolved-content).
export function diagramSurface(item, bound) {
  return onCard(item) ? bound.design.roles.neutrals.card.hex : bound.design.backgroundColor ?? bound.design.colors.background;
}
export function slideDiagramPalette(item, bound) {
  const design = bound.design;
  return diagramPalette({
    surface: diagramSurface(item, bound), text: design.colors.text, mutedText: design.colors.mutedText, colorScheme: design.colorScheme,
    context: { accents: design.roles.map.accents, roles: { ...design.colors, textSecondary: design.colors.mutedText }, variables: design.variables },
    dark: design.colorScheme.dark1 ?? ENGINE_DEFAULT_COLOR_SCHEME.dark1, light: design.colorScheme.light1 ?? ENGINE_DEFAULT_COLOR_SCHEME.light1,
    fonts: { body: design.fonts.body, code: design.fonts.code ?? design.fonts.body },
    // OPF 0.38: a highlighted diagram's drawing names the highlight and muted colors (core diagram-highlight.ts), which the palette carries.
    ...(item.diagram?.highlight ? { highlight: item.diagram.highlight } : {}),
  });
}
function renderDiagram(item, box, bound, options) {
  const diagram = item.diagram;
  if (!diagram || diagram.issue || !diagram.svg) {
    // In a browser a diagram type loads on demand (core's ensureDiagrams, which the fonts handle's `ensure` calls): until then the
    // block reads as loading, not as a problem of the document.
    const loading = diagram?.issue?.code === "diagram-unloaded";
    const scale = Math.min(bound.geometry.width, bound.geometry.height) / 720, area = diagram?.box ?? box;
    const label = loading ? "Loading diagram" : "Diagram unavailable";
    const message = loading ? label : diagram?.issue ? `Diagram unavailable: ${diagram.issue.message}` : "Diagram unavailable";
    return tag("g", { ...traceAttrs(options, item.path), "data-opf-diagram-status": loading ? "loading" : "unresolved", role: "img", "aria-label": message }, [
      tag("rect", { x: area.x, y: area.y, width: area.width, height: area.height, fill: "none", stroke: bound.design.roles.neutrals.border.hex, "stroke-width": scale, "stroke-dasharray": `${4 * scale} ${3 * scale}` }),
      tag("text", { x: area.x + area.width / 2, y: area.y + area.height / 2, "text-anchor": "middle", "dominant-baseline": "middle", "font-family": fontStack(resolveTextStyle({ fontFamily: bound.design.fonts.body, fontWeight: 400, path: item.path }, options.textMeasurement).fontFamily), "font-size": 20 * scale, fill: bound.design.colors.mutedText }, label),
    ].join("\n"));
  }
  const painted = paintDiagramGroup(diagram, slideDiagramPalette(item, bound), diagram.box);
  return tag("g", { ...traceAttrs(options, item.path), "data-opf-diagram": diagram.type, role: "img", "aria-label": diagram.alt }, painted);
}

function renderChart(item, box, bound, options) {
  // Catalog chart types preview the native
  // construct opf-pptx exports; other ids keep the legacy single-series preview.
  const rendered = renderCatalogChart(item, box, bound, options, { tag, traceAttrs, stepped, stableNumber, 
    // opf#1556: a chart places its own labels in PowerPoint, so their baselines stay as the chart's geometry sets them.
    renderTextBox: (text, area, own, config) => renderTextBox(text, area, own, { ...config, coreBaseline: true }), reportDiagnostic, resolveColorRef: (value, fallback) => resolveMarkColorRef(value, bound, fallback) });
  if (rendered) return rendered;
  const chart = item.value ?? {};
  const chartType = chart.type ?? engineDefaults.chartType;
  const data = inlineChartRows(legacyChartData(chart, bound));
  // A dataset-backed chart has no data.rows of its own: its parts report the chart's authored path.
  const part = isDatasetChart(item, bound) ? () => item.path : (path) => path;
  const plot = inset(box, 28);
  const max = Math.max(1, ...data.map((row) => Math.abs(row.value)));
  const panelFill = bound.design.colors.surface;
  const labelColor = textColorForFill(panelFill, bound.design.colors.text);
  const primary = chartColorForFill(panelFill, bound.design.colors.primary);
  const secondary = chartColorForFill(panelFill, bound.design.colors.secondary);
  const children = [
    tag("rect", {
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      fill: panelFill,
      stroke: bound.design.colors.border,
      "stroke-width": 1,
      ...traceAttrs(options, item.path)
    })
  ];

  if (!data.length) {
    children.push(renderTextBox("No chart data", plot, bound, {
      path: item.path,
      fontSize: 20,
      fontFamily: bound.design.fonts.body,
      fontWeight: 500,
      fill: labelColor,
      options,
      align: "center",
      verticalAlign: "middle"
    }));
    return tag("g", traceAttrs(options, item.path), children.join("\n"));
  }

  if (chartType.includes("line") || chartType.includes("area")) {
    const points = data.map((row, index) => {
      const x = plot.x + (data.length === 1 ? plot.width / 2 : (plot.width / (data.length - 1)) * index);
      const y = plot.y + plot.height - (Math.abs(row.value) / max) * plot.height;
      return [x, y];
    });
    children.push(tag("polyline", {
      points: points.map(([x, y]) => `${stableNumber(x)},${stableNumber(y)}`).join(" "),
      fill: "none",
      stroke: primary,
      "stroke-width": 4,
      ...traceAttrs(options, part(`${item.path}.data`))
    }));
    points.forEach(([x, y], index) => children.push(tag("circle", {
      cx: stableNumber(x),
      cy: stableNumber(y),
      r: 5,
      fill: primary,
      ...traceAttrs(options, part(`${item.path}.data.rows.${index}`))
    })));
  } else {
    const gap = 10;
    const barWidth = Math.max(6, (plot.width - gap * (data.length - 1)) / data.length);
    data.forEach((row, index) => {
      const barHeight = (Math.abs(row.value) / max) * plot.height;
      const x = plot.x + index * (barWidth + gap);
      const y = plot.y + plot.height - barHeight;
      children.push(tag("rect", {
        x: stableNumber(x),
        y: stableNumber(y),
        width: stableNumber(barWidth),
        height: stableNumber(barHeight),
        fill: index % 2 === 0 ? primary : secondary,
        ...traceAttrs(options, part(`${item.path}.data.rows.${index}`))
      }));
    });
  }

  children.push(renderTextBox(data.map((row) => row.label).join("  "), {
    x: plot.x,
    y: plot.y + plot.height + 8,
    width: plot.width,
    height: 24
  }, bound, {
    path: part(`${item.path}.data`),
    fontSize: 12,
    fontFamily: bound.design.fonts.body,
    fontWeight: 400,
    fill: labelColor,
    options,
    align: "center"
  }));

  return tag("g", traceAttrs(options, item.path), children.join("\n"));
}

// RR-54: the legacy sketch reads the same resolved rows as the catalog charts (mapping, datasets and strict numbers). Data that does
// not resolve is read as authored.
function legacyChartData(chart, bound) {
  const resolved = resolveChartData(chart, bound.presentation);
  return resolved.ok ? { rows: resolved.rows, resolved: true } : chart.data;
}

function inlineChartRows(data) {
  const rows = Array.isArray(data?.rows) ? data.rows : [];
  return rows.map((row, index) => {
    const cells = Array.isArray(row) ? row : [row];
    // Resolved rows already hold strict numbers (a gap is null), so only a number cell is a value: reading a numeric-looking label
    // ("2020") or a boolean as the value of a gap would plot it.
    const value = cells.find((cell) => typeof cell === "number") ?? (data?.resolved ? 0 : Number(cells.find((cell) => Number.isFinite(Number(cell))) ?? 0));
    return {
      label: flattenText(cells.find((cell) => typeof cell === "string") ?? `Row ${index + 1}`),
      value: Number.isFinite(value) ? value : 0
    };
  });
}

function renderFurniture(bound, presentation, width, height, options, kind) {
  const layout=bound.geometry.furniture;
  if(!layout){
    const {value}=resolveFurnitureContent(bound.slide.design?.[kind],bound.layout?.design?.[kind],presentation.design?.[kind],undefined);
    if(value&&value!=='none')throw new OPFRenderError('missing-furniture-layout','Header/footer rendering requires coordinated core furniture geometry.',{path:bound.path});
    return '';
  }
  return tag('g',{},layout.parts.filter(part=>part.kind===kind).map(part=>{
    const trace=options.trace?{'data-opf-furniture-kind':kind,'data-opf-furniture-field':part.field,'data-opf-furniture-generated':String(part.generated),'data-opf-furniture-editable':!part.generated?'true':undefined,'data-opf-furniture-source':part.sourcePath}:{};
    if(part.type==='image')return tag('g',trace,renderImage({value:part.image,path:part.path},part.box,bound,{...options,imageFit:'contain',imageUnlabeled:true}));
    // FR-18: the header's or footer's own color (design.footer.color, core's part.color), else the muted text color; its size, weight,
    // capitals and letter spacing are in part.fit and part.style.
    const fill=part.color===undefined?bound.design.colors.mutedText:resolveTextColorRef(part.color,bound,bound.design.colors.mutedText);
    return tag('g',trace,renderTextBox(part.text,part.box,bound,{path:part.path,fit:part.fit,textStyle:part.style,fontFamily:part.style.fontFamily,align:part.alignment,fill,diagnosticsHandled:true,options}));
  }).join(''));
}
function renderBranding(bound,presentation,width,height,options) {
  const design={...presentation.design,...bound.slide.design}, pieces=[];
  const rootFor=key=>bound.slide.design?.[key]!==undefined?`${bound.path}.design.${key}`:`design.${key}`;
  // FA-13: a text watermark is one line of the heading font in the theme text color, centered and rotated as core's layoutWatermark says.
  if(design.watermark&&typeof design.watermark==='object'&&typeof design.watermark.text==='string'){
    const mark=layoutWatermark(design.watermark.text,{width,height},{fontFamily:bound.design.fonts.heading,fontWeight:700,textMeasurement:options.textMeasurement});
    if(mark){
      const opacity=typeof design.watermark.opacity==='number'&&Number.isFinite(design.watermark.opacity)?Math.min(1,Math.max(0,design.watermark.opacity)):.08;
      const cx=width/2,cy=height/2;
      pieces.push(tag('g',{...HIDDEN,opacity:stableNumber(opacity),transform:`rotate(${stableNumber(mark.rotation)} ${stableNumber(cx)} ${stableNumber(cy)})`,...traceAttrs(options,rootFor('watermark'))},
        tag('text',{x:stableNumber(cx),y:stableNumber(cy+mark.fontSize*.35),'text-anchor':'middle','font-family':fontStack(mark.style.fontFamily,schemeType(bound,mark.style)),'font-size':stableNumber(mark.fontSize),'font-weight':mark.fontWeight,
          fill:bound.design.colors.text,'xml:space':'preserve','text-rendering':'geometricPrecision'},escapeText(mark.text))));
    }
  } else if(design.watermark&&design.watermark!=='none'){
    // The group keeps its bare opacity attribute (opf-pptx's watermark parity test reads it); the picture itself is hidden.
    const mark=renderImage({value:design.watermark,path:rootFor('watermark')},{x:width*.3,y:height*.3,width:width*.4,height:height*.4},bound,{...options,imageFit:'contain',imageDecorative:true});
    // LH-164: on the accent surface of a message-only slide the mark is drawn in the slide's text color (the export's one-color duotone), so a mark made for the plain surface still reads.
    const matrix=bound.geometry?.surface&&!isImagePlaceholder(mark)?imageRecolorMatrix({type:'duotone',dark:bound.design.colors.text,light:bound.design.colors.text},bound):undefined, filterId=`opf-s${bound.index+1}-watermark-recolor`;
    // The filter and the opacity sit on one group: the vector PDF rasterizes a filtered group on its own, without its ancestors' opacity.
    const watermarkOpacity=typeof design.watermark==='object'?design.watermark.opacity??.08:.08;
    pieces.push(matrix?tag('g',{opacity:watermarkOpacity,filter:`url(#${filterId})`},tag('defs',{},tag('filter',{id:filterId,'color-interpolation-filters':'sRGB'},tag('feColorMatrix',{type:'matrix',values:matrix})))+mark):tag('g',{opacity:watermarkOpacity},mark));
  }
  // Cover and section slides: the logo core composed (the primary organization's full logo, or the design.logo override, in the
  // variant for this slide's background) at the top-left of the free area, anchored left. RR-71: the picture is named by its
  // asset's alt text, else by the organization it belongs to ("Acme Corp logo"); an unnamed organization still says "Logo".
  const logo=bound.geometry.logo;
  if(logo)pieces.push(renderImage({value:logo.source,path:logo.path},logo.box,bound,{...options,imageAnchor:logo.anchor??'left',imageLabel:logoLabel(presentation,logo.path),imageGenerated:true}));
  return pieces.join('');
}

// The organization a logo path (`organization.logo.full`, `organization.1.logo.icon.onDark`) belongs to: the record at the index the path
// names, else the single organization object.
function logoOrganization(presentation,path){
  const match=/^organization(?:\.(\d+))?\.logo(?:\.|$)/.exec(path??'');
  if(!match)return undefined;
  const organization=presentation?.organization;
  return Array.isArray(organization)?organization[Number(match[1])]:match[1]===undefined?organization:undefined;
}
function logoLabel(presentation,path){
  const name=logoOrganization(presentation,path)?.name;
  return typeof name==='string'&&name.trim()?`${name.trim()} logo`:'Logo';
}

// A family name is written unquoted only when it is a valid sequence of CSS identifiers; a word that starts with a digit
// ("Source Sans 3", "Noto Sans Symbols 2") or any other non-identifier character makes an unquoted name invalid CSS, which
// drops the whole font-family in a browser (FF-45). Such names are single-quoted (the attribute is double-quoted).
const cssIdentifierSequence = /^(?:-?(?:[A-Za-z_ -￿]|\\.)(?:[\w -￿-]|\\.)*)(?: (?:-?(?:[A-Za-z_ -￿]|\\.)(?:[\w -￿-]|\\.)*))*$/;
const cssFamily = name => cssIdentifierSequence.test(name) && !/^(?:inherit|initial|unset|default|serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i.test(name) ? name : `'${name.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
/**
 * The generic family a font scheme gives `family` (a name, or a text style, whose authored name counts). A record's `type` describes the
 * record's own heading and body faces (core's `fontSchemeFamilies`). A deck that names the record and sets its own `heading` or `body` (the
 * consolas scheme with Aptos text) draws another family, which that type says nothing about, so it falls back to sans-serif, unless the
 * deck writes a `type` too.
 */
function schemeType(bound, family) {
  const { type, heading, body } = bound.design.fontScheme, own = bound.design.fontSchemeFamilies;
  const name = typeof family === "string" ? family : family?.sourceFontFamily ?? family?.fontFamily;
  return !own.includes(name) && (name === heading || name === body) ? "sans-serif" : type;
}
function fontStack(family, type) {
  const fallback = type === "serif" ? "serif" : type === "monospace" ? "monospace" : "sans-serif";
  return `${[family].flat().map(cssFamily).join(", ")}, ${fallback}`;
}

// Unicode directional isolates (FF-19): each paragraph (text between hard line
// breaks) of a right-to-left-language deck takes one base direction from
// paragraphDirection(text, deckDirection), the rule the PPTX export uses for
// a:pPr rtl. Every wrapped line of a right-to-left paragraph is laid out as a
// right-to-left embedding, so its lines never differ in direction. Absolute
// alignment and measured advances are unchanged.
// opf#922: an embedding (U+202B, U+202C), not an isolate (U+2067, U+2069): Safari ignores the isolate marks in SVG text and drew the full
// stop of a Hebrew line at its right edge. On a line of its own the two give the same order.
const RIGHT_TO_LEFT_EMBEDDING = "\u202b", POP_DIRECTIONAL_FORMATTING = "\u202c";
// The pieces of one text element that each have an x of their own each end with a left-to-right mark: without it Safari joins neighboring
// embeddings into one right-to-left run, puts the pieces in the wrong places and mirrors some of their letters.
const LEFT_TO_RIGHT_MARK = "\u200e";
// The left-to-right isolates of a right-to-left line (its numbers) become embeddings too. The right-to-left marks around each keep what
// an isolate gives: the text beside it, such as the dash of a range, still follows the line's direction. An isolate a line break left open ends with the line.
function embedNumbers(text) {
  for (let previous; previous !== text;) { previous = text; text = text.replace(/\u2066([^\u2066-\u2069]*)(?:\u2069|$)/g, "\u200f\u202a$1\u202c\u200f"); }
  return text;
}
// Core owns the rule (paragraphDirection, core #134), so preview and export agree.
// RR-05: authored alignment is logical for right-to-left text, so `left` is the start edge (drawn at the right of a
// right-to-left line) and `right` the end edge. Core owns that rule too (physicalAlignment, imported above).
/** Maps a source offset of the text to whether its paragraph is right to left. */
function paragraphRtl(bound, text) {
  if (bound.scriptFonts?.rtl !== true) return () => false;
  const source = String(text ?? ""), spans = [];
  let start = 0;
  for (const match of source.matchAll(/\r\n|\r|\n/g)) { spans.push([start, match.index]); start = match.index + match[0].length; }
  spans.push([start, source.length]);
  const rtl = spans.map(([from, to]) => paragraphDirection(source.slice(from, to), "rtl") === "rtl");
  return offset => { for (let index = spans.length - 1; index >= 0; index--) if (offset >= spans[index][0]) return rtl[index]; return rtl[0]; };
}

/**
 * SVG content for `text` drawn in `style` (FF-19). Text in the style's own
 * family is emitted unchanged. A single run in another family returns that
 * family for the enclosing element. Several runs become tspans naming their
 * script slot's family. With `placement` ({x, width, fontSize}) the runs are
 * positioned at their measured advances, each with its own textLength, because
 * a textLength spanning differently fonted tspans does not rasterize reliably;
 * the caller then drops its own textLength and anchors at the start.
 */
// Nested script runs of a line drawn with a flagged face (Gelasio) opt back into default shaping,
// unless the run itself uses a flagged family (tag() then adds that family's own style).
function nestedReset(style, run) {
  const parent = disabledFeaturesStyle(style?.fontFamily);
  return parent && !disabledFeaturesStyle([run.stack ?? run.family].flat()[0]) ? RESET_POLICY_FEATURES : undefined;
}

// RR-59 (#175): bidi rule L1 resets white space at the end of a line (with the isolate marks around it) to the paragraph level. A run
// drawn as its own text chunk (a <text>, or a tspan with its own x) is such a line, and its paragraph is left to right, so the trailing
// space of a right-to-left isolate drew at the run's right edge instead of its left, where it separates the run from the next one: at an
// Arabic/Latin boundary the gap closed up (PowerPoint keeps it). A positioned run of a right-to-left line therefore draws without its
// trailing white space, its glyphs starting after that white space's measured advance. Returns the white space ("" when there is none,
// or when the text is all white space).
function rtlTrailingSpace(text) {
  const found = /\S(\s+)$/u.exec(text);
  return found ? found[1] : "";
}

/**
 * `runPlacement` ({x, width, fontSize}) positions the runs like `placement`, but only when the text plans into more than one run
 * (RR-59, #175): a list entry's line has no placed origin from core, and drawn as one chunk of nested tspans resvg shapes the whole
 * chunk with the outer face first and, when a fallback face covers every character, replaces every glyph with that face's (the Latin
 * phrase of an Arabic item took a wider fallback face and ran into the bullet).
 * `piece` says that the text becomes one of several tspans with an x of their own, which each end with a left-to-right mark (opf#922).
 */
function scriptLine(text, style, bound, type, { rtl = false, numbers = rtl, placement, runPlacement, trace, fontSize, piece = false } = {}) {
  const value = String(text ?? "");
  const scripts = (style?.lang && bound.scriptFontsFor?.(style.lang)) || bound.scriptFonts;
  rtl = rtl && value !== "";
  const isolate = content => !rtl ? content : `${RIGHT_TO_LEFT_EMBEDDING}${content}${POP_DIRECTIONAL_FORMATTING}${piece ? LEFT_TO_RIGHT_MARK : ""}`;
  // LH-118: inside a right-to-left line each number is a left-to-right unit, so "+16%" keeps its sign before its digits (core
  // isolateNumbers; the PPTX export writes the same numbers as en-US runs).
  // `numbers` asks for it in a fragment of a flowing right-to-left line, which is one embedding across its fragments.
  const escaped = text => escapeText(numbers && text ? embedNumbers(isolateNumbers(text)) : text);
  const runs = value && scripts ? scripts.plan(value, style) : [{ text: value, own: true }];
  // opf#1472: a tracked line (letter-spacing; a single run draws without textLength) of the line's own face and glyphs replaced at their
  // exact advance flows like the single run it replaces: a rasterizer applies the letter-spacing again inside a positioned tspan's textLength.
  // An untracked line takes the positioned path below, as every multi-face line does.
  const replaced = style?.letterSpacing && runs.some(run => run.advance !== undefined) && runs.every(run => run.own || run.advance !== undefined);
  if (replaced) placement = runPlacement = undefined;
  if (!placement && runPlacement && runs.length > 1) placement = runPlacement;
  // FF-45: symbol runs (Wingdings, Symbol, Webdings codes drawn as their Unicode equivalents) are always positioned when the
  // line is placed, one tspan per glyph at the verified symbol font's advance, so a single mapped glyph is never stretched to it.
  const symbols = runs.some(run => run.symbol);
  if (runs.length === 1 && !replaced && !(symbols && placement && placement.width > 0)) {
    const [run] = runs;
    // RR-38: a replacement the policy scales (Arabic Typesetting -> Noto Naskh Arabic, 0.64) is drawn at the scaled size; the caller applies it.
    return { content: isolate(escaped(run.own ? value : run.text)), family: run.own ? undefined : fontStack(run.stack ?? run.family, type), ...(run.sizeAdjust ? { sizeAdjust: run.sizeAdjust } : {}) };
  }
  const baseSize = placement?.fontSize ?? fontSize;
  const adjusted = run => run.fontScale && baseSize > 0 ? stableNumber(baseSize * run.fontScale) : run.sizeAdjust && baseSize > 0 ? stableNumber(adjustedFontSize(baseSize, run.sizeAdjust)) : undefined;
  const widths = placement && placement.width > 0 ? scripts.runWidths(runs, placement.fontSize, style) : undefined;
  if (!widths) {
    return { content: isolate(runs.map(run => run.own ? escaped(run.text)
      : tag("tspan", { "font-family": fontStack(run.stack ?? run.family, type), "font-size": adjusted(run), style: nestedReset(style, run) }, escaped(run.text))).join("")) };
  }
  piece = true;
  const natural = symbols ? scripts.runWidths(runs, placement.fontSize, style, { natural: true }) : undefined;
  const total = widths.reduce((sum, width) => sum + width, 0), factor = total > 0 ? placement.width / total : 1;
  let advance = 0, offset = 0;
  const content = runs.map((run, index) => {
    const width = widths[index] * factor, left = rtl ? placement.width - advance - width : advance;
    advance += width;
    const start = offset;
    offset += run.symbol ? run.symbol.source.length : run.text.length;
    // RR-59: a right-to-left run's trailing white space sits at its left edge (see rtlTrailingSpace); the glyphs draw after it.
    const trail = rtl && !run.symbol ? rtlTrailingSpace(run.text) : "";
    const drawn = trail ? run.text.slice(0, -trail.length) : run.text;
    const gap = trail ? Math.min(width, Math.max(0, width - scripts.runWidths([{ ...run, text: drawn }], placement.fontSize, style)[0] * factor)) : 0;
    // A symbol glyph keeps the open face's shape: it is compressed to its code's advance only when wider, never stretched.
    const pinned = run.symbol ? natural[index] > width + 1e-6 : width - gap > 0;
    return tag("tspan", {
      x: stableNumber(placement.x + left + gap),
      textLength: pinned ? stableNumber(width - gap) : undefined, lengthAdjust: pinned ? "spacingAndGlyphs" : undefined,
      "font-family": run.own ? undefined : fontStack(run.family, type),
      "font-size": adjusted(run),
      style: run.own ? undefined : nestedReset(style, run),
      ...(trace ? trace(start, offset - trail.length) : {})
    }, isolate(escaped(drawn)));
  }).join("");
  return { content, positioned: true };
}

/** One positioned code/metric segment tspan; its script runs flow inside it (no textLength). */
function segmentSpan(attrs, segment, text, style, bound, type, options, syntax) {
  const scripted = segment.kind === "tab" ? { content: escapeText(text) } : scriptLine(text, style, bound, type, options);
  // Syntax highlighting (RR-07): a colored text segment becomes consecutive sibling tspans, one per run, each a
  // traced segment of its own source range holding one text node (the editor's caret mapping reads that), the first
  // keeping the accepted x and the rest flowing after it. Plain code keeps one tspan per accepted segment.
  const runs = syntax && segment.kind !== "tab" ? codeLineRuns(syntax.tokens, segment.start, segment.end) : undefined;
  if (runs?.some(run => run.kind)) {
    return runs.map((run, index) => {
      const sizeOf = line => line.sizeAdjust && options?.fontSize > 0 ? stableNumber(adjustedFontSize(options.fontSize, line.sizeAdjust)) : undefined;
      const piece = scriptLine(text.slice(run.start - segment.start, run.end - segment.start), style, bound, type, options);
      const own = { ...attrs };
      if (index > 0) delete own.x;
      if (own["data-opf-text-start"] !== undefined) { own["data-opf-text-start"] = run.start; own["data-opf-text-end"] = run.end; }
      return tag("tspan", { ...own, fill: run.kind ? syntax.palette[run.kind] : undefined, "font-family": piece.family, "font-size": sizeOf(piece) }, piece.content);
    }).join("");
  }
  return tag("tspan", { ...attrs, "font-family": scripted.family, "font-size": scripted.sizeAdjust && options?.fontSize > 0 ? stableNumber(adjustedFontSize(options.fontSize, scripted.sizeAdjust)) : undefined }, scripted.content);
}

// FA-13: the marked lines of code.highlight, their bands (runs of displayed lines) and the lit/dimmed colors, from core (the PPTX
// export calls the same functions); undefined when the code marks no line.
function codeHighlight(item, layout, bound) {
  const highlight = item.value?.highlight?.lines;
  if (!Array.isArray(highlight)) return undefined;
  const body = layout.parts.find(part => part.role === "body");
  if (!body?.fit) return undefined;
  const lines = codeHighlightLines(highlight, body.text).lines;
  if (!lines.length) return undefined;
  const palette = codeSyntaxPaletteForRoles(bound.design.roles);
  return { marked: new Set(lines), numbers: codeLineNumbers(body.fit.sourceLines), bands: codeHighlightBands(body.fit.sourceLines, lines), colors: codeHighlightColors(bound.design.colorScheme, palette, bound.design.roles.neutrals.codePanel.hex) };
}

// The code language / filename label: the first accent of the variant, legible on the code panel (RR-96).
function codeLabelColor(bound) {
  return codeSyntaxPaletteForRoles(bound.design.roles).keyword;
}

// Token ranges of the code body and the palette to paint them with; undefined for plain code (an unknown language,
// no language). The preview and the PPTX export read the same tables.
function codeSyntax(item, layout, bound, options) {
  const body = layout.parts.find(part => part.role === "body");
  const language = typeof item.value?.language === "string" ? item.value.language : layout.parts.find(part => part.role === "language")?.text;
  if (!body || !language) return undefined;
  const tokens = tokenizeCode(body.text, language);
  if (!tokens.length) return undefined;
  return { tokens, palette: codeSyntaxPaletteForRoles(bound.design.roles) };
}

// RR-61: a face is embedded only when the slide's own markup draws it: the family in a font-family list, at a font-weight and
// font-style some text of the slide takes (attributes are inherited down the element tree, as in SVG). A drawn family none of
// whose faces matches a drawn weight and style keeps all its faces, so the browser can always choose. A face no font-family of
// the SVG names is one the browser can never select, so leaving it out changes no pixel. Only a face flagged embed:"always" is
// embedded in every SVG. RR-59: each drawn style is checked on its own, so a family keeps an exactly matched face and, for
// a drawn style none of its faces matches (a weight the family lacks), every face the browser could choose from.
function embeddedFontsFor(fonts = [], content, subsets, report = () => {}) {
  if (!fonts.length) return fonts;
  fonts.forEach(assertEmbeddableFont);
  const characters = subsets ? new Map() : undefined;
  const drawn = drawnFaces(content.join("\n"), characters);
  const wanted = font => {
    const triples = drawn.get(String(font.family).toLowerCase());
    if (!triples) return false;
    const family = fonts.filter(other => String(other?.family).toLowerCase() === String(font.family).toLowerCase());
    return [...triples].some(triple => {
      const matching = family.filter(other => triple === `${other.weight}|${other.italic ? "italic" : "normal"}`);
      return matching.length ? matching.includes(font) : true;
    });
  };
  const drawnOrAlways = fonts.filter(font => font?.embed === "always" || wanted(font));
  const used = drawnOrAlways.filter(embeddable);
  const refused = drawnOrAlways.filter(font => !embeddable(font));
  if (refused.length) report({ code: "font-embedding-restricted", faces: refused.map(font => ({ fontFamily: font.family, weight: font.weight, italic: Boolean(font.italic), fsType: embeddingChecked.get(font).fsType })),
    message: `${[...new Set(refused.map(font => `'${font.family}'`))].join(", ")} forbid${refused.length === 1 ? "s" : ""} embedding (OS/2 fsType), so the SVG names ${refused.length === 1 ? "it" : "them"} without the font data; a viewer without the font draws the generic family.` });
  // RR-65: each face cut to the characters the slide draws in its family (the handle's subset engine decides whether the face
  // may be subset at all). A face no text draws (embed: "always") stays whole.
  if (!subsets) return used;
  return used.map(font => {
    const points = characters.get(String(font.family).toLowerCase());
    return points?.size ? withFields(font, { dataUrl: subsets.subsetDataUrl(font, points) }) : font;
  });
}

// RR-76: a face whose OS/2 fsType forbids embedding (restricted, or bitmap-only: an SVG carries outlines) is never written as
// @font-face data. The SVG still names its family, so a viewer without the font draws the generic family; a diagnostic says
// why. The check reads only the font's table directory and its fsType bytes, once per face object and data URL.
const embeddingChecked = new WeakMap();
function embeddable(font) {
  let checked = embeddingChecked.get(font);
  const own = embeddedSource(font);
  if (own) {
    if (checked?.data !== own.data) { const fsType = fsTypeOf(own.data); checked = { data: own.data, fsType, allowed: embeddingAllowed(fsType) }; embeddingChecked.set(font, checked); }
    return checked.allowed;
  }
  if (!checked || checked.dataUrl !== font.dataUrl) { const fsType = dataUrlFsType(font.dataUrl); checked = { dataUrl: font.dataUrl, fsType, allowed: embeddingAllowed(fsType) }; embeddingChecked.set(font, checked); }
  return checked.allowed;
}

// Every supplied face is checked, drawn or not, so a bad entry fails on any slide. The data URI check is remembered per face
// object while its dataUrl is unchanged: the handle's list holds the same objects on every slide, and its URIs run to tens of
// megabytes.
const checkedDataUrls = new WeakMap();
const notBase64 = /[^A-Za-z0-9+/=]/g;
function isFontDataUrl(value) {
  // The MIME prefix has a fixed maximum length. The unbounded payload is searched from there for one character that
  // is not base64: a search for a single character keeps no regexp stack, and nothing is copied.
  // exec's input retains the same coercion (and throwing conversions) as the former whole-URI RegExp.test.
  const prefix = /^data:font\/(ttf|otf|woff|woff2);base64,/.exec(value);
  if (!prefix || prefix[0].length === prefix.input.length) return false;
  notBase64.lastIndex = prefix[0].length;
  const refused = notBase64.test(prefix.input);
  notBase64.lastIndex = 0;
  return !refused;
}
function assertEmbeddableFont(font) {
  // The registry's own face: its URL is a font data URI by construction, encoded only when a slide embeds the whole face.
  const own = embeddedSource(font) !== undefined;
  const valid = typeof font?.family === "string" && !/[\u0000-\u001f"'\\<>;]/.test(font.family) && Number.isInteger(font.weight) && font.weight >= 1 && font.weight <= 1000
    && (own || checkedDataUrls.get(font) === font.dataUrl || isFontDataUrl(font.dataUrl));
  if (!valid) throw new OPFRenderError("invalid-embedded-font", "Embedded fonts require a plain family name, valid weight, and a font data URI.");
  if (!own) checkedDataUrls.set(font, font.dataUrl);
}

function renderEmbeddedFonts(fonts = []) {
  if (!fonts.length) return "";
  const css = fonts.map(font => {
    assertEmbeddableFont(font);
    return `@font-face{font-family:"${font.family}";font-weight:${font.weight};font-style:${font.italic ? "italic" : "normal"};src:url("${font.dataUrl}")}`;
  }).join("\n");
  const licenses = [...new Set(fonts.map(font=>font.license).filter(Boolean))];
  return tag("style",{},css) + (licenses.length ? tag("metadata",{},escapeText(licenses.join("\n\n"))) : "");
}

function renderRichTextBox(value, box, bound, config) {
  const scale=Math.min(bound.design.dimensions.width,bound.design.dimensions.height)/720;
  const fit=config.fit??fitRichText(value,box,config.fontSize*scale,minFontPx(bound.composition??bound.geometry.composition)*scale,{style:{fontFamily:config.fontFamily,fontWeight:config.fontWeight??400,path:config.path},...(bound.design.fonts.code?{codeFontFamily:bound.design.fonts.code}:{}),textMeasurement:config.options.textMeasurement});
  if(fit.overflow&&!config.diagnosticsHandled){const diagnostic={code:'text-overflow',path:config.path,message:'Mixed-style text exceeds its cell at the minimum font size.'};reportDiagnostic(diagnostic,config.options);if((bound.composition??bound.geometry.composition).overflow==='error')throw new OPFRenderError('layout-overflow',diagnostic.message,{diagnostics:[diagnostic]});}
  return renderRichLines(value,fit,box,bound,config);
}

// A rich line without its leading and trailing whitespace: fragments keep their order and styles, positions and widths follow the trimmed text.
// Returns null when there is nothing to trim or the line holds a tab.
function trimRichLineEdges(line,textMeasurement) {
  const fragments=line.fragments.map(fragment=>({...fragment}));
  if(!fragments.length||fragments.some(fragment=>fragment.kind==='tab'))return null;
  const width=(fragment,text)=>text?textWidthMeasurer(fragment.style,textMeasurement)(text,fragment.fontSize):0;
  let changed=false;
  while(fragments.length&&!/\S/.test(fragments[0].text)){fragments.shift();changed=true;}
  while(fragments.length&&!/\S/.test(fragments.at(-1).text)){fragments.pop();changed=true;}
  if(!fragments.length)return null;
  const first=fragments[0],last=fragments.at(-1);
  const lead=/^\s*/.exec(first.text)[0],trail=/\s*$/.exec(last.text)[0];
  if(lead){first.text=first.text.slice(lead.length);first.start+=lead.length;first.width-=width(first,lead);changed=true;}
  if(trail){last.text=last.text.slice(0,-trail.length);last.end-=trail.length;last.width-=width(last,trail);changed=true;}
  if(!changed)return null;
  let x=0;
  for(const fragment of fragments){fragment.x=x;x+=fragment.width;}
  // The trimmed line is its glyphs: no whitespace hangs from it any more.
  return {...line,fragments,width:x,hang:undefined,advance:undefined};
}

function richLineContext(value,fit,bound,config) {
  const logicalAlignment=fit.placement?.alignment??config.align??itemAlignment(bound.geometry.design.align);
  // Each line takes its paragraph's direction from core (every wrapped line shares it) and its physical edge from that.
  const lineAlignment=index=>fit.placement?.lines[index]?.alignment??physicalAlignment(fit.alignments?.[index]??logicalAlignment,fit.directions?.[index]);
  // A rich quote body draws its quotation marks inside the first and last run; config.textOffset (-1) keeps every traced offset on the authored text.
  let textOffset=config.textOffset??0;
  const runOffsets=value.map(run=>{const start=textOffset;textOffset+=(typeof run==='string'?run:run.text).length;return start;});
  const richRtl=paragraphRtl(bound,value.map(run=>typeof run==='string'?run:run.text).join(''));
  // With no measurement provider, fragment advances are estimates. Let SVG
  // shape adjacent runs naturally inside each estimated line instead of turning
  // those estimates into visible gaps. Supplied measurements keep exact origins.
  const naturalFlow=!config.options.textMeasurement?.measure&&!fit.placement;
  return {lineAlignment,runOffsets,richRtl,naturalFlow};
}

// opf#1556: how far (px) a line's baseline moves up from core's (one size below the line's top) to where PowerPoint draws it, for the runs
// `[{text,style}]` of the line. `size` is core's ascent of the line.
function nativeRise(runs,size,bound) {
  if(!(size>0))return 0;
  const drawn=runs.filter(run=>run.text),listed=drawn.length?drawn:runs;
  // Only a line with another script than Latin, Greek or Cyrillic can hold a face the policy moves (RR-38).
  const plans=bound.scriptFonts&&drawn.some(run=>/[\u0590-\u1dff\u2e80-\uffff]/.test(run.text))?drawn.flatMap(run=>bound.scriptFonts.plan(run.text,run.style)):[];
  return size*(1-nativeFirstBaseline(listed.map(({style})=>writtenFamily(style)),plans));
}

// The family the PPTX names for a style: the family a preview face stands for, the provider's selection, or the style's own.
const writtenFamily=style=>style?.sourceFontFamily??style?.fontFace?.family??style?.fontFamily;

// The slot of a line, in sizes of its largest run, from which the export places the line itself (opf-pptx smallRunSpacing: 0.75 of a pitch
// of at least 1.35 sizes).
const SMALL_RUN_SLOT=.75*1.35;

function richLineGeometry(sourceLine,lineIndex,fit,box,bound,alignment,rtl,measurement) {
  const edgeTrim=rtl&&alignment==='right'?trimRichLineEdges(sourceLine,measurement):null;
  const line=edgeTrim??sourceLine,placed=fit.placement?.lines[lineIndex];
  const text=line.fragments.filter(fragment=>fragment.kind!=='tab'&&fragment.kind!=='math'),largest=Math.max(0,...text.map(fragment=>fragment.nominalSize??fragment.fontSize));
  const math=text.length<line.fragments.length&&line.fragments.some(fragment=>fragment.kind==='math');
  const ascent=math?fit.fontSize:sourceLine.baseline-sourceLine.y;
  // RR-105 (opf#1091): a line whose runs are all smaller than its slot is written at the pitch that puts it on core's baseline.
  const smaller=largest>0&&ascent>=largest*SMALL_RUN_SLOT;
  const shiftPx=!text.length||smaller?0:nativeRise(text.filter(fragment=>(fragment.nominalSize??fragment.fontSize)>=largest-.01),ascent,bound);
  return {edgeTrim,line,placed,baseline:(placed?.baseline??box.y+line.baseline)-shiftPx};
}

// opf#509: an equation is one path, named by its words for a screen reader. Without the engine (`loadMath`) its words stand there instead.
function drawEquation(fragment,at,bound,config,trace) {
  const {math,fontSize}=fragment;
  if(math.d!==undefined)return math.d?tag('path',{...trace,role:'img','aria-label':math.words,d:math.d,fill:at.fill,transform:`translate(${stableNumber(at.x)} ${stableNumber(at.y)}) scale(${stableNumber(fontSize)})`}):'';
  reportDiagnostic({code:'math-not-loaded',path:config.path,message:'The equation is written as words: the engine that draws equations is not loaded. Await fonts.ensure(presentation), or loadMath() of @openpresentation/opf-render/math, first.'},config.options);
  return tag('text',{...trace,x:stableNumber(at.x),y:stableNumber(at.y),'xml:space':'preserve',textLength:stableNumber(fragment.width),lengthAdjust:'spacingAndGlyphs','font-family':fontStack(fragment.style.fontFamily,schemeType(bound,fragment.style)),'font-size':stableNumber(fontSize),'font-style':'italic',fill:at.fill},escapeText(math.words));
}

function renderRichLines(value,fit,box,bound,config) {
  for (const run of value) assertXmlText(typeof run === 'string' ? run : run.text, config.path);
  const {lineAlignment,runOffsets,richRtl,naturalFlow}=richLineContext(value,fit,bound,config);
  const hasTabs=fit.richLines.some(line=>line.fragments.some(fragment=>fragment.kind==='tab'));
  const content=fit.richLines.map((sourceLine,lineIndex)=>{
    const alignment=lineAlignment(lineIndex);
    const sourceFirst=sourceLine.fragments[0],rtl=fit.directions?fit.directions[lineIndex]==='rtl':richRtl(sourceFirst?runOffsets[sourceFirst.runIndex]+sourceFirst.start:0);
    // Shared with text list markers, including the actual post-trim policy plan.
    const {edgeTrim,line,placed,baseline}=richLineGeometry(sourceLine,lineIndex,fit,box,bound,alignment,rtl,config.options.textMeasurement);
    const lineHasTab=line.fragments.some(fragment=>fragment.kind==='tab'||fragment.kind==='math');
    const flow=naturalFlow&&!lineHasTab;
    // Whitespace that hangs at a soft wrap (core's RichTextLine.hang) takes no room: the line is aligned by its glyphs and its text,
    // whitespace included, reaches past them on its end side (the left of a right-to-left line). Core placed a measured line so already.
    // `span` is the advance of the text the line draws, from originX.
    const hang=line.hang>0?line.hang:0,span=hang?line.advance:line.width,glyphs=span-hang,hangLead=rtl?hang:0;
    const offset=(alignment==='right'?box.width-glyphs:alignment==='center'?(box.width-glyphs)/2:0)-hangLead;
    const originX=placed?placed.x+(edgeTrim?(sourceLine.hang>0?sourceLine.advance:sourceLine.width)-line.width:0):box.x+offset;
    const firstFragment=line.fragments[0];
    const renderFragment=(fragment,asFlow,edges={})=>{
    const run=fragment.run;
    // Accepted outline placement owns the horizontal advance. Geometric precision
    // avoids hinted browser advances; textLength also removes fractional-size
    // quantization drift. Height and baseline retain the selected font size.
    // A right-to-left line places its fragments from the right edge (FF-19).
    // Estimated (natural-flow) lines keep logical order; the browser reorders them.
    const fragmentX=rtl&&!naturalFlow?span-fragment.x-fragment.width:fragment.x;
    const position=asFlow?{'baseline-shift':fragment.baselineShift?stableNumber(-fragment.baselineShift):undefined}:{x:stableNumber(originX+fragmentX),y:stableNumber(baseline+fragment.baselineShift)};
    // A link run is drawn as PowerPoint draws one: underlined, in the scheme hyperlink color unless the run sets its own color.
    const linked = fragment.kind !== 'marker' && typeof run.link === 'string' && LINK_URL.test(run.link);
    const runFill = run.color == null
      ? (linked ? bound.design.colors.hyperlink : config.fill)
      : resolveTextColorRef(run.color, bound, config.fill, config.ground);
    if(fragment.kind==='math')return drawEquation(fragment,{x:originX+fragmentX,y:baseline+fragment.baselineShift,fill:runFill},bound,config,config.options.trace?{'data-opf-text-start':runOffsets[fragment.runIndex]+fragment.start,'data-opf-text-end':runOffsets[fragment.runIndex]+fragment.end,'data-opf-segment':'math'}:{});
    let fixedAdvance=(fragment.kind==='tab'||placed)&&fragment.width>0;
    // RR-59 (#175): measured fragments of a line core did not place (a list entry) keep their measured origin; a mixed-script one
    // positions its runs (scriptLine runPlacement) as a placed line does.
    const measuredLine=!asFlow&&!naturalFlow&&fragment.kind!=='tab'&&fragment.width>0;
    // A right-to-left fragment draws without its trailing white space, after that white space's measured advance (rtlTrailingSpace).
    const trail=rtl&&measuredLine&&fragment.kind!=='marker'?rtlTrailingSpace(fragment.text):'';
    // RR-105: an underline, link or strikethrough ends with the line's last visible character, as PowerPoint draws it: a decorated fragment
    // at the end of a left-to-right line draws without its trailing white space (it has nothing after it), and white space alone there
    // draws undecorated (measured or flowing: nothing after it is visible).
    const decorated=fragment.kind!=='marker'&&fragment.kind!=='tab'&&(run.underline||linked||run.strikethrough);
    const atLineEnd=decorated&&!rtl&&line.fragments.slice(line.fragments.indexOf(fragment)+1).every(next=>next.kind!=='marker'&&!/\S/u.test(next.text));
    const endTrail=atLineEnd?rtlTrailingSpace(fragment.text):'',blankEnd=atLineEnd&&!/\S/u.test(fragment.text);
    let gap=0,endGap=0;
    if(endTrail){
      const measure=textWidthMeasurer(fragment.style,config.options.textMeasurement),full=measure(fragment.text,fragment.fontSize);
      endGap=full>0?Math.min(fragment.width,Math.max(0,fragment.width*(1-measure(fragment.text.slice(0,-endTrail.length),fragment.fontSize)/full))):0;
    }
    if(trail){
      const measure=textWidthMeasurer(fragment.style,config.options.textMeasurement),full=measure(fragment.text,fragment.fontSize);
      gap=full>0?Math.min(fragment.width,Math.max(0,fragment.width*(1-measure(fragment.text.slice(0,-trail.length),fragment.fontSize)/full))):0;
      if(!asFlow)position.x=stableNumber(originX+fragmentX+gap);
    }
    // LH-32: an eyebrow run (core's style.caps, style.letterSpacing) draws its capitals with core's letter spacing.
    // LH-32: a tracked run (an eyebrow) keeps its natural advance: its letter spacing is in core's width, and a textLength would leave the
    // trailing spacing to each rasterizer's own reading.
    const tracked=fragment.kind!=='tab'&&!!fragment.style.letterSpacing;
    // FR-13: nor does a run in small capitals: its smaller letters are tspans of another size, and resvg garbles a textLength over them.
    const sourceText=trail?fragment.text.slice(0,-trail.length):endTrail?fragment.text.slice(0,-endTrail.length):fragment.text;
    const drawnText=styledText(sourceText,fragment.style),drawnWidth=fragment.width-gap-endGap;
    // FA-13: an inline code run falls back to a monospace face, and a run with its own language declares it.
    const runLang=fragment.kind!=='tab'&&fragment.style.lang?(bound.scriptFontsFor?.(fragment.style.lang)?.profile.bcp47??fragment.style.lang):undefined;
    const scripted=fragment.kind==='tab'?{content:escapeText(fragment.text)}:scriptLine(drawnText,fragment.style,bound,run.code===true?'monospace':schemeType(bound,fragment.style),{rtl:rtl&&!asFlow,numbers:rtl&&run.code!==true,
      placement:fixedAdvance&&!asFlow?{x:originX+fragmentX+gap,width:drawnWidth,fontSize:fragment.fontSize}:undefined,
      runPlacement:measuredLine&&!fixedAdvance?{x:originX+fragmentX+gap,width:drawnWidth,fontSize:fragment.fontSize}:undefined,fontSize:fragment.fontSize});
    if(scripted.positioned)fixedAdvance=false;
    // FR-13: small capitals drawn as core measured them.
    const capitals=fragment.kind==='tab'?scripted.content:smallCapsContent(scripted.content,sourceText,fragment.style,adjustedFontSize(fragment.fontSize,scripted.sizeAdjust));
    const content=`${edges.first?RIGHT_TO_LEFT_EMBEDDING:''}${capitals}${edges.last?POP_DIRECTIONAL_FORMATTING:''}`;
    // RR-34: a citation/footnote marker is generated text (no source range): it is traced as a marker
    // segment without text offsets, so editors never read it as part of the run, and it is not linked.
    const marker=fragment.kind==='marker';
    const rendered=tag(asFlow?'tspan':'text',{...(runLang?{lang:runLang,'xml:lang':runLang}:{}),...(config.options.trace?marker?{'data-opf-segment':'marker','data-opf-marker':fragment.text}:{'data-opf-text-start':runOffsets[fragment.runIndex]+fragment.start,'data-opf-text-end':runOffsets[fragment.runIndex]+fragment.end-trail.length-endTrail.length,'data-opf-segment':fragment.kind}:{}),...position,'xml:space':'preserve','text-rendering':asFlow?undefined:'geometricPrecision',textLength:fixedAdvance&&!tracked&&!fragment.style.smallCaps?stableNumber(drawnWidth):undefined,lengthAdjust:fixedAdvance&&!tracked&&!fragment.style.smallCaps?'spacingAndGlyphs':undefined,'font-family':scripted.family??fontStack(fragment.style.fontFamily,run.code===true?'monospace':schemeType(bound,fragment.style)),'font-size':stableNumber(adjustedFontSize(fragment.fontSize,scripted.sizeAdjust)),'font-weight':fragment.style.fontWeight,'font-style':fragment.style.italic?'italic':asFlow?'normal':undefined,'letter-spacing':fragment.kind!=='tab'&&fragment.style.letterSpacing?stableNumber(fragment.style.letterSpacing*fragment.fontSize):undefined,'text-decoration':marker||blankEnd?undefined:[run.underline||linked?'underline':'',run.strikethrough?'line-through':''].filter(Boolean).join(' ')||undefined,fill:runFill},content);
    // RR-105 (2026-11-13): with a trace, the white space cut from a decorated fragment at a line end keeps a node of its own, undecorated
    // and outside the link, so every source offset still has a traced node whose text is its source text (an editor selects by offset;
    // a selection ending after that space found no node). Without a trace the output is unchanged.
    const cutSpace=config.options.trace&&endTrail&&!marker?tag(asFlow?'tspan':'text',{'data-opf-text-start':runOffsets[fragment.runIndex]+fragment.end-endTrail.length,'data-opf-text-end':runOffsets[fragment.runIndex]+fragment.end,'data-opf-segment':fragment.kind,...(asFlow?{}:{x:stableNumber(originX+fragmentX+gap+drawnWidth),y:position.y}),'xml:space':'preserve','font-family':scripted.family??fontStack(fragment.style.fontFamily,run.code===true?'monospace':schemeType(bound,fragment.style)),'font-size':stableNumber(adjustedFontSize(fragment.fontSize,scripted.sizeAdjust)),'font-weight':fragment.style.fontWeight,'font-style':fragment.style.italic?'italic':asFlow?'normal':undefined,fill:runFill},escapeText(endTrail)):'';
    if(linked)return tag('a',linkAnchorAttrs(run.link,{newTab:true}),rendered)+cutSpace;
    return rendered+cutSpace;
    };
    if(naturalFlow&&lineHasTab) {
      const chunks=[];let textChunk=[];
      const flush=()=>{if(!textChunk.length)return;const first=textChunk[0];chunks.push(tag('text',{x:stableNumber(originX+first.x),y:stableNumber(baseline),'xml:space':'preserve'},textChunk.map((fragment,index)=>renderFragment(fragment,true,{first:rtl&&!index,last:rtl&&index===textChunk.length-1})).join('')));textChunk=[];};
      for(const fragment of line.fragments) {
        if(fragment.kind==='tab'||fragment.kind==='math'){flush();chunks.push(renderFragment(fragment,false));}
        else textChunk.push(fragment);
      }
      flush();return chunks.join('\n');
    }
    // A flowing right-to-left line is one isolate across its fragments.
    const fragments=line.fragments.map((fragment,index)=>renderFragment(fragment,flow,flow?{first:rtl&&!index,last:rtl&&index===line.fragments.length-1}:{}));
    if(!flow)return fragments.join('\n');
    const factor=alignment==='right'?1:alignment==='center'?.5:0;
    const x=(alignment==='right'?box.x+box.width:alignment==='center'?box.x+box.width/2:box.x)+hang*(rtl?factor-1:factor);
    const first=line.fragments[0];
    return tag('text',{x:stableNumber(x),y:stableNumber(baseline),'text-anchor':alignment==='right'?'end':alignment==='center'?'middle':'start','xml:space':'preserve','font-family':fontStack(first?.style.fontFamily??config.fontFamily,schemeType(bound,first?.style??config.fontFamily)),'font-size':stableNumber(first?.fontSize??fit.fontSize),'font-weight':first?.style.fontWeight??config.fontWeight??400,'font-style':first?.style.italic?'italic':undefined,[NO_POLICY_FEATURES]:true},fragments.join(''));
  });
  let cursor=0;
  const whole=value.map(run=>typeof run==='string'?run:run.text).join('');
  const lineTrace=config.options.trace?fit.richLines.map((line,index)=>{
    if(index){const newline=/^(\r\n|\r|\n)/.exec(whole.slice(cursor));if(newline)cursor+=newline[0].length;}
    const start=cursor;cursor+=(fit.lines[index]??'').length;
    const alignment=lineAlignment(index);
    // The line's start: its glyphs aligned, any whitespace hanging at its wrap after them (as drawn above).
    const glyphs=line.hang>0?line.advance-line.hang:line.width,hangLead=line.hang>0&&fit.directions?.[index]==='rtl'?line.hang:0;
    const offset=(alignment==='right'?box.width-glyphs:alignment==='center'?(box.width-glyphs)/2:0)-hangLead;
    const placed=fit.placement?.lines[index];
    return {start,end:cursor,x:placed?.x??box.x+offset,y:placed?.y??box.y+line.y,height:placed?.height??line.height,
      ...(naturalFlow&&line.fragments.some(fragment=>fragment.kind==='tab')?{spacing:'natural-chunks-estimated-tabs'}:{})};
  }):undefined;
  const spacing=naturalFlow?(hasTabs?'mixed-estimated-tabs':'natural'):'measured';
  return tag('g',{...traceAttrs(config.options,config.path),...(config.options.trace?{'data-opf-box-width':box.width,'data-opf-rich-text':config.rich===false?undefined:'true','data-opf-rich-lines':JSON.stringify(lineTrace),'data-opf-rich-spacing':spacing}:{}),...(fit.overflow?{'data-opf-overflow':'true'}:{})},content.join('\n'));
}

function assertXmlText(text, path) {
  const invalid=/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u.exec(String(text??''));
  if(invalid)throw new OPFRenderError('invalid-text',`Text contains U+${invalid[0].codePointAt(0).toString(16).toUpperCase().padStart(4,'0')} at UTF-16 offset ${invalid.index}, which SVG XML cannot represent.`,{path});
}

function renderTextBox(text, box, bound, config) {
  assertXmlText(text, config.path);
  const scale = Math.min(bound.design.dimensions.width, bound.design.dimensions.height) / 720;
  const style = config.textStyle ?? resolveTextStyle({fontFamily:config.fontFamily,fontWeight:config.fontWeight ?? 400,italic:config.italic ?? false,path:config.path},config.options.textMeasurement);
  // `minFontSizePx`: a size core has fixed below the slide's minimum (and reported), which is drawn as it is.
  const fit = config.fit ?? fitText(String(text ?? ""), box, config.fontSize * scale,
    (config.minFontSizePx ?? minFontPx(bound.composition ?? bound.geometry.composition)) * scale, textWidthMeasurer(style,config.options.textMeasurement));
  if (fit.overflow && !config.diagnosticsHandled) {
    const diagnostic = { code: "text-overflow", path: config.path,
      message: "Text exceeds its cell at the minimum font size; shorten it, increase its space, or split the slide." };
    reportDiagnostic(diagnostic, config.options);
    if ((bound.composition ?? bound.geometry.composition).overflow === "error") throw new OPFRenderError("layout-overflow", diagnostic.message, { path: diagnostic.path, diagnostics: [diagnostic] });
  }
  const size = fit.fontSize;
  const totalHeight = fit.lines.length * fit.lineHeight;
  const startY = config.verticalAlign === "middle"
    ? box.y + Math.max(0, (box.height - totalHeight) / 2) + size : box.y + size;
  const logicalAlignment=fit.placement?.alignment??config.align??itemAlignment(bound.geometry.design.align);
  const type = config.fontFamily === bound.design.fonts.code ? "monospace" : schemeType(bound, config.fontFamily);
  const source = String(text ?? ""), boxRtl = paragraphRtl(bound, source);
  // LH-76: one part of a split "Topic: qualifier" title traces its source ranges in the authored title, the value at its path.
  const sourceOffset = config.sourceOffset ?? 0;
  let cursor = 0;
  const lines = fit.lines.map((line, index) => {
    // Logical alignment (RR-05): a right-to-left line starts at the right edge.
    const alignment=fit.placement?.lines[index]?.alignment??physicalAlignment(fit.alignments?.[index]??logicalAlignment,fit.directions?.[index]);
    const anchor = alignment === "center" ? "middle" : alignment === "right" ? "end" : "start";
    const x = alignment === "center" ? box.x + box.width / 2 : alignment === "right" ? box.x + box.width : box.x;
    const sourceLine=fit.sourceLines?.[index],placed=fit.placement?.lines[index],factor=alignment==='right'?1:alignment==='center'?.5:0;
    // The line's paragraph decides its direction: source offsets when layout has them, else the next match.
    const found=sourceLine?sourceLine.start:source.indexOf(line,cursor),lineStart=found>=0?found:cursor;cursor=lineStart+line.length;
    const rtl=fit.directions?fit.directions[index]==='rtl':boxRtl(lineStart);
    // Whitespace that hangs at a soft wrap (core's TextLineSource.hang) takes no room: the glyphs are aligned and the text, its
    // whitespace included, reaches past them on the line's end side (the right of a left-to-right line, the left of a right-to-left
    // one). Core placed a measured line so already (placed.x, placed.width); `shift` is how far the text's anchor is from the glyphs'.
    const hang=placed?placed.hang??0:sourceLine?.hang>0?sourceLine.hang:0,lineRtl=placed?fit.directions?.[index]==='rtl':rtl;
    // A right-to-left line is drawn without its hanging whitespace, by its glyphs (below), as its native paragraph is anchored.
    const hangShift=lineRtl?0:hang*factor,hangLead=lineRtl?hang:0;
    const rise=config.coreBaseline?0:nativeRise([{text:styledText(line,style),style}],size,bound);
    const origin=placed?.x??x-((sourceLine?.advance??sourceLine?.width??0)-hang)*factor-hangLead;
    // The anchor point of the glyphs (the box edge or center), which an editor lays its input on.
    const glyphAnchor=placed?placed.x+hangLead+(placed.width-hang)*factor:x;
    const tabs=sourceLine?.segments.some(segment=>segment.kind==='tab');
    let content,family,positioned=false,trimWidth=0,sizeAdjust;
    if(tabs) content=sourceLine.segments.map(segment=>{
      const segmentText=line.slice(segment.start-sourceLine.start,segment.end-sourceLine.start),fixed=segment.kind==='tab'||placed;
      const traced=(start,end)=>config.options.trace?{'data-opf-source-start':sourceOffset+start,'data-opf-source-end':sourceOffset+end,'data-opf-segment':segment.kind}:{};
      const scripted=segment.kind==='tab'?{content:escapeText(segmentText)}:scriptLine(styledText(segmentText,style),style,bound,type,{rtl,piece:true,
        placement:placed?{x:origin+segment.x,width:segment.width,fontSize:size}:undefined,fontSize:size,
        trace:config.options.trace?(start,end)=>traced(segment.start+start,segment.start+end):undefined});
      if(scripted.positioned)return scripted.content;
      return tag('tspan',{
        x:stableNumber(origin+segment.x),textLength:fixed?stableNumber(segment.width):undefined,
        lengthAdjust:fixed?'spacingAndGlyphs':undefined,'font-family':scripted.family,'font-size':scripted.sizeAdjust?stableNumber(adjustedFontSize(size,scripted.sizeAdjust)):undefined,
        ...traced(segment.start,segment.end),
      },scripted.content);
    }).join('');
    else {
      // PowerPoint ignores whitespace at either edge of a right-aligned right-to-left line (the glyph edge stays on the box edge, native check
      // 2026-10-02), so a soft-wrapped line that keeps its trailing space, or a leading space, draws without it (RR-05).
      // A right-to-left line of any other alignment draws without the whitespace that hangs at its wrap too: the SVG sets it in an isolate
      // in a left-to-right text, where trailing whitespace would go to the right (Unicode bidi L1), while core and PowerPoint hang it on
      // the line's left; the glyphs are drawn where core aligned them (glyphAnchor).
      const edge=rtl&&alignment==='right'?/^(\s*)([\s\S]*?)(\s*)$/.exec(line):rtl&&hang>0?/^()([\s\S]*?)(\s*)$/.exec(line):null,trimmed=edge&&edge[2]&&(edge[1]||edge[3])?edge:null;
      // The whitespace that hangs at the wrap is core's measured hang (the advance its placement leaves for it).
      if(trimmed){const measureEdge=textWidthMeasurer(style,config.options.textMeasurement);trimWidth=measureEdge(trimmed[1],size)+(placed&&hang&&trimmed[3]?hang:measureEdge(trimmed[3],size));}
      ({content,family,positioned=false,sizeAdjust}=scriptLine(styledText(trimmed?trimmed[2]:line,style),style,bound,type,{rtl,placement:placed?.width>0?{x:placed.x+trimWidth,width:placed.width-trimWidth,fontSize:size}:undefined,fontSize:size}));
      // FR-13: small capitals drawn as core measured them.
      content=smallCapsContent(content,trimmed?trimmed[2]:line,style,adjustedFontSize(size,sizeAdjust));
    }
    // Positioned script runs carry their own x and textLength (FF-19).
    const start=tabs||positioned;
    // LH-32: core spaces an eyebrow's letters between characters, so its last character draws with no spacing after it: rasterizers
    // differ on whether a trailing spacing counts toward a middle or end anchor.
    // LH-189: display letterSpacing (negative) keeps the line one run, so its last character keeps its kerning with the one before it (a tspan
    // split there drops the pair's kerning). The spacing after its last character does not count toward its anchor in resvg, and the
    // outlined text and the PDF anchor it the same way (pdf-text).
    if(style.letterSpacing>0&&!start)content=untrackLast(content);
    // opf#1322: a browser counts that trailing spacing, so a centered or end-aligned display line drew half or one spacing to the right
    // there (3.8 px on a 252 px figure). Where the line was measured with the host's real faces, core's own start is exact in every
    // rasterizer, so the line starts there instead of hanging from its middle or end. Estimated widths keep the anchor: the shaper's
    // width differs from core's there, and the anchor keeps the edge.
    const exactStart=!start&&factor>0&&style.letterSpacing<0&&!rtl&&!trimWidth&&!!config.options.textMeasurement?.measure&&(placed?.width>0||sourceLine?.width>0);
    const hung=!start&&hangShift!==0;
    return tag("text", {
    x: stableNumber(tabs||exactStart?origin:positioned?placed.x:trimWidth?glyphAnchor:placed?placed.x+placed.width*factor:x+hangShift), y: stableNumber((placed?.baseline??startY + index * fit.lineHeight) - rise),
    "text-anchor": start||exactStart?'start':anchor, "font-family": family ?? fontStack(style.fontFamily, type),
    "font-size": stableNumber(adjustedFontSize(size,sizeAdjust)), "font-weight": style.fontWeight, "font-style": style.italic ? "italic" : undefined, fill: config.fill,
    // LH-32: an eyebrow (the tag, a label core sets as one) draws its capitals with core's letter spacing, as core measured it, at its
    // natural advance (no textLength: rasterizers differ on whether the spacing after the last letter counts toward it).
    "letter-spacing": style.letterSpacing ? stableNumber(style.letterSpacing * size) : undefined,
    'xml:space':'preserve',style:'white-space:pre','text-rendering':config.options.textMeasurement?.measure?'geometricPrecision':undefined,
    // FR-13: nor does a line in small capitals: its smaller letters are tspans of another size, and resvg garbles a textLength over them.
    textLength:!start&&placed?.width>0&&!style.letterSpacing&&!style.smallCaps?stableNumber(placed.width-trimWidth):undefined,lengthAdjust:!start&&placed?.width>0&&!style.letterSpacing&&!style.smallCaps?'spacingAndGlyphs':undefined,
    ...traceAttrs(config.options, config.path),
    ...(config.options.trace&&sourceLine?{'data-opf-source-start':sourceOffset+sourceLine.start,'data-opf-source-end':sourceOffset+sourceLine.end,'data-opf-source-next-start':sourceOffset+sourceLine.nextStart,'data-opf-line-boundary':sourceLine.boundary}:{}),
    // opf#1322: a line that starts at core's x still says how it is aligned and where its anchor point is (text-anchor no longer does):
    // an editor lays its input over the line from them, and a reader of the SVG compares them with the native export.
    // A line whose whitespace hangs at its wrap is anchored past its glyphs' anchor point, which these name the same way (the anchor of its
    // glyphs, where an editor's input, which hangs the whitespace too, has its own), and data-opf-hang says how far from it the anchor of
    // the text, whitespace included, is (where the native export anchors its paragraph): `hang` times the alignment factor. A
    // right-to-left line is drawn and exported by its glyphs and names nothing.
    // A traced drawing names them for every such line; an untraced one only where it names the anchor anyway (a line that starts at x).
    ...(exactStart||hung&&config.options.trace?{'data-opf-anchor':anchor,'data-opf-anchor-x':stableNumber(glyphAnchor)}:{}),
    ...(hung&&(exactStart||config.options.trace)?{'data-opf-hang':stableNumber(hangShift)}:{}),
  }, content);
  });
  return tag("g", { ...traceAttrs(config.options, config.path),
    ...(config.options.trace&&fit.sourceLines?{'data-opf-source-text':'true','data-opf-box-x':box.x,'data-opf-box-y':box.y,'data-opf-box-width':box.width,'data-opf-box-height':box.height}:{}),
    ...(fit.overflow ? { "data-opf-overflow": "true" } : {}) }, lines.join("\n"));
}

function normalizeList(value) {
  if (!Array.isArray(value)) return [{ text: flattenText(value), level: 0 }];
  return value.map((item) => {
    if (Array.isArray(item)) return { text: flattenText(item), level: 0 };
    if (isPlainObject(item)) {
      return {
        text: flattenText(item.text ?? item.value ?? ""),
        description: item.description ? flattenText(item.description) : "",
        level: Number.isInteger(item.level) ? item.level : 0
      };
    }
    return { text: flattenText(item), level: 0 };
  });
}

function flattenText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map((item) => flattenText(item)).join("");
  if (isPlainObject(value)) {
    if (value.text !== undefined) return flattenText(value.text);
    if (typeof value.math === "string") return mathBox(value.math, false).words;
    if (value.value !== undefined) return flattenText(value.value);
    if (value.source !== undefined) return flattenText(value.source);
  }
  return stableJson(value);
}

function normalizeAsset(value) {
  if (typeof value === "string") return { src: value };
  if (isPlainObject(value)) return value;
  return { src: "" };
}

function inset(box, padding) {
  return {
    x: box.x + padding,
    y: box.y + padding,
    width: Math.max(1, box.width - padding * 2),
    height: Math.max(1, box.height - padding * 2)
  };
}

function centeredBox(box, width, height) {
  return {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height
  };
}

function trianglePath(x, y, width, height) {
  return `M ${stableNumber(x)} ${stableNumber(y)} L ${stableNumber(x)} ${stableNumber(y + height)} L ${stableNumber(x + width)} ${stableNumber(y + height / 2)} Z`;
}

function traceAttrs(options, path) {
  return options.trace ? { "data-opf-path": path } : {};
}

/**
 * opf#250: a drawn part that waits for a click, in a group that names the step (`data-opf-reveal`, from 1) and how it arrives
 * (`data-opf-effect`). `mark` names a chart's mark, and `within` the part this one is drawn inside, whose own group already covers it when
 * both come together. A part that glides to or from the slide beside it carries `data-opf-morph`, the key the two share. Anything else, and every drawing without the `reveals` option, is returned as it is.
 */
function stepped(drawn, options, path, mark, within) {
  if (!options._reveal || !drawn || path === undefined) return drawn;
  const place = revealPlace(options._reveal, path, mark), outer = within === undefined ? undefined : revealPlace(options._reveal, within);
  const waits = place && place.step !== outer?.step, key = options._morph && morphKey(options._morph, path);
  // A part within one that glides moves with it.
  const glides = key !== undefined && !(within !== undefined && morphKey(options._morph, within) === key);
  if (!waits && !glides) return drawn;
  return tag("g", { ...(waits ? { "data-opf-reveal": place.step, "data-opf-effect": place.effect } : {}), ...(glides ? { "data-opf-morph": key } : {}) }, drawn);
}

// Generated pictures (the deck logo) are drawn from design fields, not authored content: editors skip them.
function generatedAttrs(options) {
  return options.trace && options.imageGenerated ? { "data-opf-generated": "true" } : {};
}

function stableNumber(value) {
  if (Number.isInteger(value)) return String(value);
  return Number(value).toFixed(3).replace(/\.?0+$/, "");
}

function escapeText(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeAttr(value) {
  return escapeText(value).replaceAll('"', "&quot;");
}

// FF-31: text drawn with a face whose features the font policy turns off (Gelasio for Georgia) says so, so
// browsers do not ligate what the measurement did not. Only text or tspan elements that name such a family.
// A flow line's outer text element, which only carries the first fragment's family, opts out: each of its
// tspans names its own family and gets its own style, so other faces do not inherit ligatures:none.
const NO_POLICY_FEATURES = Symbol("noPolicyFeatures");
// Text in another script nested in a flagged run (scriptLine tspans) goes back to default shaping.
const RESET_POLICY_FEATURES = "font-variant-ligatures:normal;font-feature-settings:normal";
function withPolicyFeatures(name, attrs) {
  if (attrs[NO_POLICY_FEATURES]) return attrs;
  const family = (name === "text" || name === "tspan") && typeof attrs["font-family"] === "string" ? attrs["font-family"].split(",")[0].trim().replace(/^'(.*)'$/, "$1") : undefined;
  const features = family && disabledFeaturesStyle(family);
  return features ? { ...attrs, style: attrs.style ? `${attrs.style};${features}` : features } : attrs;
}

function tag(name, attrs = {}, children = "") {
  attrs = withPolicyFeatures(name, attrs);
  const serializedAttrs = Object.keys(attrs)
    .filter((key) => attrs[key] !== undefined && attrs[key] !== null && attrs[key] !== false)
    .sort()
    .map((key) => ` ${key}="${escapeAttr(attrs[key])}"`)
    .join("");
  if (children === "") return `<${name}${serializedAttrs}/>`;
  return `<${name}${serializedAttrs}>${children}</${name}>`;
}

// For the renderer's own font analysis (lazy-fonts.js), not part of the package API (index.js re-exports this module): `openDeck`
// opens the deck once (the parsing, template variables and boundary check of `toSvg`) and works on single slides on request, so an
// analysis can redo only the slides that changed. Binding and drawing a slide read the deck and that slide only (its number and
// the slide count included), never another slide's binding.
// - `design(index)` is the slide's design as `bindSlide` resolves it, without composing the slide. Its font families do not depend
//   on composition: without a measurement (the analysis passes none) the drawn families are the scheme's.
// - `bind(index, textMeasurement)` composes the slide with that measurement, which `render(index)` then draws with too, exactly as
//   `toSvg` measures each slide. `release()` drops the bound slides of a deck that is kept.
// - `variablesIdle(deck, variables)`: the `variables` option leaves this deck as it is (a deck that is no template and has no content
//   variables, with `variables` false, absent or empty; see `resolveTemplateInput`), so an analysis need not tell those options apart.
deckInternals.variablesIdle = (input, variables) =>
  isPlainObject(input) && (variables === undefined || variables === false || (isPlainObject(variables) && !Object.keys(variables).length)) && !isTemplate(input) && !hasContentVariables(input);
deckInternals.openDeck = (input, options = {}) => {
  const drawn = normalizeOptions(options);
  const presentation = resolveTemplateInput(readableHere(input), drawn);
  if (drawn.validate !== false) assertValidBoundary(presentation, drawn);
  const resolved = { presentation, engineDefaults, slides: [] }, measurements = [];
  return {
    presentation,
    design(index) {
      const slideContext = resolveContext(presentation, index, { presentation, options: drawn });
      return resolveDesign(presentation, slideContext.slide, slideContext);
    },
    bind(index, textMeasurement = drawn.textMeasurement, {mapInputFamily, resolveInputStyle} = {}) {
      measurements[index] = textMeasurement;
      resolved.slides[index] = bindSlide(presentation, index, { presentation, options: { ...drawn, textMeasurement }, mapInputFamily, resolveInputStyle });
    },
    render(index) { return renderResolvedSlide(resolved, index, { ...drawn, textMeasurement: measurements[index] }); },
    release() { resolved.slides.length = 0; measurements.length = 0; },
  };
};
