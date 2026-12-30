import { OPFUnresolvedReferenceError, checkCatalogsOption, provenanceOf, resolveReference, unresolvedReference, type CatalogOptions, type RecordProvenance, type UnresolvedReferenceDiagnostic } from './catalog-refs.js';
import { composeSlide, resolveCanvasDimensions, resolveFontFamilies, type ComposeSlideOptions, type Fonts, type MessageSurface } from './composition.js';
import { NAMED_COLOR_TEXT_CONTRAST, invalidNamedColors, layoutVariantApplies, themeDesignFor, withThemeBackground, resolveColorRef, resolveColorRoles, type ColorVariant, type NamedColor, type ResolvedColorRoles } from './color.js';
import { resolveDesignRecords } from './design-records.js';
import { deckForThisVersion } from './file-version.js';
import { drawsAccentByDesign, messageDisplayed, resolveMessageSurface } from './message-surface.js';
import { colorChoice, colorLevels } from './rule-design.js';
import { slideScriptMeasurement } from './script-measurement.js';
import { resolveSlideVariables } from './slide-variables.js';

/**
 * One slide's composition context: the layout, canvas, theme and font families that `composeSlide` needs,
 * resolved the one way every engine must resolve them (slide design, then deck design, then theme, then the
 * engine default, per field). Core pagination, the layout checks, the renderer, the exporter and the editor
 * all call this, with the same `catalogs` option, so preview and export resolve the same records.
 */

// biome-ignore lint/suspicious/noExplicitAny: authored JSON is walked untyped; every read is guarded.
type Rec = Record<string, any>;
const rec = (value: unknown): Rec => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Rec) : {});

/**
 * A named color (positive, negative, neutral, highlight, muted) that the effective color scheme sets to a value it cannot take: another named color,
 * a `var:` reference or any other string that is not a hex color, a slot or a role. The schema refuses such a value in a document; a
 * record can still carry one (`validate` reports it as `opf/catalog-record`). Engines draw the name's default and report this warning.
 */
export interface NamedColorIgnoredDiagnostic {
  code: 'named-color-ignored';
  severity: 'warning';
  /** Where the value is written, dotted: `design.colorScheme.positive` for an inline scheme, else the color-scheme reference (`design.colorScheme`). */
  path: string;
  /** The named color. */
  name: NamedColor;
  /** The value as written. */
  value: unknown;
  message: string;
}

/** A reference that resolves nowhere (the slide composes with the automatic layout or the engine default), or a named color that is ignored. */
export type SlideContextDiagnostic = UnresolvedReferenceDiagnostic | NamedColorIgnoredDiagnostic;

export interface SlideContextOptions extends CatalogOptions {
  /** The fonts handle; core reads its `textMeasurement`. Without it composition uses core's portable estimate. */
  fonts?: Fonts;
  /** One-based displayed slide number. Default: index + 1. */
  slideNumber?: number;
  /** Displayed slide count for `{{deck.slideCount}}`. Default: the deck's slide count. */
  slideCount?: number;
  /** Host-supplied current calendar date (ISO YYYY-MM-DD) for `date: true` header/footer fields. */
  date?: string;
  /** Throw OPFUnresolvedReferenceError for a reference that resolves nowhere, instead of falling back (strict export). */
  strictReferences?: boolean;
}

export interface SlideContext {
  /**
   * The slide to compose and draw: slide `index` with `{{slide.number}}`, `{{slide.section}}` and
   * `{{deck.slideCount}}` substituted (`resolveSlideVariables`) for `options.slideNumber` and `options.slideCount`, and its
   * logo references (`var:organization.logo.icon` in an image field) resolved for `options.darkBackground`.
   * Its own header and footer text keeps the tokens: `layoutFurniture` substitutes them and marks each slide number
   * as a live field. The source slide object itself when it carries no slide-scoped token.
   */
  slide: Rec;
  /** Ready for `composeSlide(slide, options)`. */
  options: ComposeSlideOptions;
  diagnostics: SlideContextDiagnostic[];
  /** The records `options` was resolved from, for hosts that also need the theme's or color scheme's own fields. */
  resolved: {
    theme: Rec;
    colorScheme: Rec;
    /** RR-96: the slide's color roles (its variant's map over the scheme, the accents in order, and the scheme-derived neutrals), as the engines and the validator resolve them. */
    roles: ResolvedColorRoles;
    fontScheme: Rec;
    /** Where the font scheme reference is written, dotted. */
    fontSchemePath: string;
    /** The families `fontScheme.type` describes: not a `heading` or `body` the deck sets beside a record's `id` without a `type`. */
    fontSchemeFamilies: string[];
    /** The layout record, when the slide names one that resolves. */
    layout?: Rec;
    /**
     * LH-01: the layout record's `design.variant` (normalized, with the deck's accent order when it names none) when it decides the slide's
     * background: the slide's own design sets neither a variant nor a background. It outranks the deck's and the theme's, so it hides their
     * background (the slide is the variant's bg1); `roles` already follows it.
     */
    layoutVariant?: ColorVariant;
    /**
     * LH-164: set when the slide's whole body is one display message and it takes the accent surface (resolveMessageSurface): `kind` is the LH-09
     * rule that made the body one message and `variant` the accent variant the slide is drawn on, which `roles` and `layoutVariant` already
     * follow (as for a layout's variant, the slide's own design and a fixed deck background win, and no two accent surfaces follow each other).
     */
    messageSurface?: MessageSurface;
    /**
     * Where each resolved record came from: `{ kind, reference, id, group, source?, origin }` (origin `document` for an
     * embedded record, `host` for a registered catalog's). A kind is absent when nothing resolved for it (the engine
     * default, or automatic composition for a layout), so engines record provenance without resolving again.
     */
    provenance: { layout?: RecordProvenance; theme?: RecordProvenance; colorScheme?: RecordProvenance; fontScheme?: RecordProvenance };
  };
}

/**
 * LH-164: the host's measurement as the check composition uses it: the same widths, without the style paths, so a host that records the
 * fonts it resolved per path (the renderer's substitution registry) records nothing more for the check than for the slide's own composition.
 */
function unpathed(measurement: NonNullable<ComposeSlideOptions['textMeasurement']>): NonNullable<ComposeSlideOptions['textMeasurement']> {
  const bare = <T extends { path?: string }>(style: T): T => ({ ...style, path: undefined });
  return {
    ...measurement,
    measure: (text, size, style) => measurement.measure(text, size, bare(style)),
    ...(measurement.resolveStyle ? { resolveStyle: (style) => measurement.resolveStyle!(bare(style)) } : {}),
    ...(measurement.outlineBounds ? { outlineBounds: (text, size, style) => measurement.outlineBounds!(text, size, bare(style)) } : {}),
    ...(measurement.forScripts ? { forScripts: (profile) => unpathed(measurement.forScripts!(profile)) } : {}),
  };
}

/**
 * Resolve slide `index` of `presentation` into the slide and the options `composeSlide` takes: engines compose and draw
 * `composeSlide(context.slide, context.options)`, so the slide-scoped built-ins carry the same number and count as the
 * header and footer. Never throws for an unresolved reference unless `strictReferences` is set: the engine default (or
 * automatic composition, for a layout) applies and `diagnostics` holds one `unresolved-reference` per reference. Throws a RangeError for an index outside the deck or
 * non-positive canvas dimensions, which a schema-valid deck cannot have.
 */
export function resolveSlideContext(presentation: unknown, index: number, options: SlideContextOptions = {}): SlideContext {
  // A slide of a file for a later version of OPF is resolved as this version can draw it.
  presentation = deckForThisVersion(presentation).presentation;
  const deck = rec(presentation);
  const slides = Array.isArray(deck.slides) ? deck.slides : [];
  if (!Number.isInteger(index) || index < 0 || index >= slides.length) throw new RangeError(`Slide index ${String(index)} is outside the presentation's ${slides.length} slides.`);
  const slide = rec(slides[index]);
  const catalogs = { catalogs: checkCatalogsOption(options.catalogs, 'resolveSlideContext') };
  const records = resolveDesignRecords(presentation, index, catalogs);
  const diagnostics: SlideContextDiagnostic[] = [...records.diagnostics];
  const { theme, colorScheme, fontScheme } = records;
  const design = { ...rec(deck.design), ...rec(slide.design) };

  let layout: Rec | undefined;
  let layoutProvenance: RecordProvenance | undefined;
  if (typeof slide.layout === 'string') {
    const found = resolveReference(presentation, 'layouts', slide.layout, catalogs);
    if (found) {
      // opf#1961: a theme may give covers, sections, quotes and closings a background of their own, in place of the layout's variant.
      layout = { ...withThemeBackground(slide.layout, found.record as Rec, theme) };
      layoutProvenance = provenanceOf(found);
    }
    else diagnostics.push(unresolvedReference(presentation, 'layouts', slide.layout, `slides.${index}.layout`, catalogs));
  }
  if (options.strictReferences && diagnostics.length) throw new OPFUnresolvedReferenceError(diagnostics as UnresolvedReferenceDiagnostic[]);
  // A named color the scheme sets to a value it cannot take is ignored (its default applies), and said so: never silently.
  const writtenScheme = rec(slide.design).colorScheme ?? rec(deck.design).colorScheme ?? theme.colorScheme;
  for (const { name, value } of invalidNamedColors(colorScheme)) {
    const inline = Object.hasOwn(rec(writtenScheme), name);
    diagnostics.push({ code: 'named-color-ignored', severity: 'warning', path: inline ? `${records.colorSchemePath}.${name}` : records.colorSchemePath, name, value,
      message: `The color scheme's named color '${name}' is ${JSON.stringify(value)}, which a named color cannot take (a hex color, or a slot or role name); the default of '${name}' is drawn instead.` });
  }

  // RR-96: the roles of this slide, from its variant or background (slide, layout variant, deck, then theme; LH-01); the same record the engines draw with.
  // LH-164: a slide whose whole body is one display message takes the accent surface (the variant of its own, where its layout names none).
  const candidate = resolveMessageSurface(presentation, slide, layout, { theme, colorScheme, variables: rec(deck.variables), themeChosen: records.provenance.theme !== undefined });
  const build = (surface: MessageSurface | undefined) => {
    const levels = colorLevels(rec(slide.design), layout, rec(deck.design), theme, colorScheme, rec(deck.variables), surface?.variant);
    const roles = resolveColorRoles(colorScheme, colorChoice(levels, colorScheme, rec(deck.variables)));
    // LH-01: the layout's variant when it decides the background (the slide sets neither a variant nor a background of its own).
    const layoutVariant = levels.length > 3 && layoutVariantApplies(slide.design, layout, deck.design, theme.background, surface) ? (levels[1]!.variant as ColorVariant) : undefined;
    const composeOptions: ComposeSlideOptions = {
      ...resolveCanvasDimensions(design.dimensions ?? theme.dimensions),
      ...(layout ? { layout } : {}),
      presentation: presentation as ComposeSlideOptions['presentation'],
      slideIndex: index,
      slideNumber: options.slideNumber ?? index + 1,
      slideCount: options.slideCount ?? slides.length,
      fontFamilies: resolveFontFamilies(fontScheme),
      darkBackground: roles.dark,
      ...(surface ? { messageSurface: surface, resolveRunColor: (reference: unknown) => resolveColorRef(reference, { colorScheme, roles, variables: rec(deck.variables), fallback: '', namedColorContrast: NAMED_COLOR_TEXT_CONTRAST }) || undefined } : {}),
      resolveColor: (reference: unknown) => resolveColorRef(reference, { colorScheme, roles, variables: rec(deck.variables), fallback: '' }) || undefined,
      // LH-02: the colors the automatic scrim of a picture background is sized for. #1698: all of them, for the fills of the slide's surfaces.
      roles: { ...roles },
      ...(theme.background !== undefined ? { themeBackground: theme.background } : {}),
      // OPF 0.19: a theme may carry the shared design keys (between the deck's design and the layout record's).
      ...(theme.design !== undefined && rec(theme.design) === theme.design ? { themeDesign: themeDesignFor(slide.layout, layout, theme) as Rec } : {}),
      ...(options.fonts?.textMeasurement ? { textMeasurement: options.fonts.textMeasurement } : {}),
      ...(options.date !== undefined ? { date: options.date } : {}),
    };
    return { levels, roles, layoutVariant, composeOptions };
  };
  const variablesOf = (made: { composeOptions: ComposeSlideOptions }) => resolveSlideVariables(slide, { slideNumber: made.composeOptions.slideNumber as number, slideCount: made.composeOptions.slideCount as number, presentation, darkBackground: made.composeOptions.darkBackground === true });
  // LH-164: the content says the body is one message; the slide is composed once as it is on the plain surface (a candidate is rare) and takes
  // the accent only when LH-09 really draws the message at display size (a deck whose texts sit on cards, for one, keeps its body text).
  // LH-180: that composition measures what the engines draw: a host measurement that plans scripts (`forScripts`, the renderer's loadFonts()
  // measurement, which the preview passes) is planned with the slide's script fonts, as the renderer composes the slide and as the PPTX
  // exporter's measurement already is (its own planner, which has no `forScripts`, so it is used as it is). Measured in the one Latin face, an
  // Arabic message or a symbol font's private-use codes failed this composition in the preview alone, which kept the plain surface where the
  // export took the accent.
  let messageSurface = candidate, built = build(candidate);
  if (candidate) {
    const plain = build(undefined);
    const host = plain.composeOptions.textMeasurement;
    const measurement = host ? unpathed(slideScriptMeasurement(presentation, index, host, { ...catalogs, fontFamilies: resolveFontFamilies(fontScheme), serif: fontScheme.type === 'serif' })) : host;
    let displayed = false;
    try { displayed = messageDisplayed(composeSlide(variablesOf(plain), { ...plain.composeOptions, ...(measurement ? { textMeasurement: measurement } : {}) }), candidate.kind); } catch { displayed = false; }
    // Never two accent surfaces in a row: judged by whether the slide before really is on one (its own composition decides, recursively).
    if (displayed && index > 0) {
      const before = rec(slides[index - 1]), record = (typeof before.layout === 'string' ? resolveReference(presentation, 'layouts', before.layout, catalogs)?.record : undefined) as Rec | undefined;
      if (drawsAccentByDesign(presentation, before, withThemeBackground(before.layout, record, theme), theme) || resolveSlideContext(presentation, index - 1, { ...options, slideNumber: undefined }).resolved.messageSurface !== undefined) displayed = false;
    }
    if (!displayed) { messageSurface = undefined; built = plain; }
  }
  const { roles, layoutVariant, composeOptions } = built;
  const resolvedSlide = variablesOf(built);
  return { slide: resolvedSlide, options: composeOptions, diagnostics, resolved: { theme, colorScheme, roles, fontScheme, fontSchemePath: records.fontSchemePath, fontSchemeFamilies: records.fontSchemeFamilies, ...(layout ? { layout } : {}), ...(layoutVariant ? { layoutVariant } : {}), ...(messageSurface ? { messageSurface } : {}), provenance: { ...(layoutProvenance ? { layout: layoutProvenance } : {}), ...records.provenance } } };
}
