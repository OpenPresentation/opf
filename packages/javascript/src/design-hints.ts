/** The `design` keys that a layout record, the deck and a slide all share and that composition resolves per key. */
export const DESIGN_HINT_KEYS = ['titleAlignment', 'titlePosition', 'titleSize', 'contentAlignment', 'contentBox', 'imageFit', 'listBullet', 'listStyle', 'mirror'] as const;
export type DesignHintKey = typeof DESIGN_HINT_KEYS[number];
/** The design keys a theme record may carry (`theme.design`), so a house style such as boxed content is set once. */
export const THEME_DESIGN_KEYS = ['titleAlignment', 'titlePosition', 'titleSize', 'contentAlignment', 'contentBox', 'imageFit', 'listBullet', 'listStyle'] as const;
/**
 * The design keys OPF 0.35 removed: `contentDirection` and `chartPrimary`. The engine composes the slide; a specific arrangement is the
 * slide's `composition` (mode, weights), or in a layout record a region's `flow`. A deck, slide, theme or layout `design` that still sets
 * one fails its schema; validate says what replaced it and offers the safe fix that deletes the key (marked `changesDrawing`).
 */
export const REMOVED_DESIGN_KEYS: Readonly<Record<string, string>> = Object.freeze({
  contentDirection: 'OPF 0.35 removed design.contentDirection. Delete it: the engine now composes the slide. For a specific arrangement, set the slide\'s composition (mode "row" or "column", and weights); in a layout record, a region\'s flow "row" or "column" says it.',
  chartPrimary: 'OPF 0.35 removed design.chartPrimary. Delete it: the engine now composes the slide. For a specific arrangement, set the slide\'s composition (mode and weights), such as a chart on one side: mode "row", weights [3, 2], the chart first in blocks.',
});
/** Where an effective design hint came from: the slide's own `design`, the deck's `design`, the resolved theme record, or the slide's layout record. */
export type DesignHintSource = 'slide' | 'deck' | 'theme' | 'layout';

/** Where a slide's heading group sits (design.titlePosition): above the body, or beside it on the reading side. */
export type DesignTitlePosition = 'top' | 'start';
/** The values of design.titlePosition. */
export const TITLE_POSITIONS = ['top', 'start'] as const;

/**
 * FR-19 (OPF 0.38) design.titleSize: the size a slide title requests when no run of it sets one. `auto`: the engine's (the role size, a
 * content title stepped down to one line, the title of a slide without body content grown by the type scale while it keeps its line
 * count); `display`: the display size (HEADING_DISPLAY_SIZES.title, 56.25 pt) on a slide without body content (a cover, a section, a
 * closing) and on a statement layout's title, even when it takes more lines; every other slide keeps `auto` (opf/title-size-display-ignored
 * reports the slide's own key there); a number: that many points on every slide. A requested size is honored: the heading box grows to
 * hold it and the fit sets it smaller only when the slide cannot hold it (opf/text-shrunk names both sizes).
 */
export type DesignTitleSize = 'auto' | 'display' | number;
/** The keywords of design.titleSize; a number of points is the other form. */
export const TITLE_SIZES = ['auto', 'display'] as const;
/** The largest design.titleSize in points: PowerPoint's largest run size. */
export const TITLE_SIZE_MAX = 4000;

/** A design alignment as a document writes it: logical, so `start` is the left edge of a left-to-right deck and the right edge of a right-to-left one. */
export type DesignAlignment = 'start' | 'center' | 'end';
/**
 * The engine's word for a design alignment. Composed items keep `left` for the start edge and `right` for the end edge
 * (`physicalAlignment` resolves them against each paragraph's direction), so a consumer of `SlideComposition.design`
 * that needs an item alignment converts with this. Any other value is `undefined`.
 */
export const itemAlignment = (value: unknown): 'left' | 'center' | 'right' | undefined => value === 'start' ? 'left' : value === 'end' ? 'right' : value === 'center' ? 'center' : undefined;

/** The effective value of every shared design key, in the document's words. A key nobody sets is absent, so the engine default applies. */
export interface DesignHints {
  titleAlignment?: DesignAlignment;
  /**
   * OPF 0.35: where the heading group (tag, title, subtitle) sits: `top`, above the body (the engine default), or `start`, beside the
   * body in a column of two fifths of the content width on the reading side (titleBesideTemplate, TITLE_BESIDE_SHARE).
   */
  titlePosition?: DesignTitlePosition;
  /** FR-19: the size a slide title requests when no run of it sets one (DesignTitleSize). */
  titleSize?: DesignTitleSize;
  contentAlignment?: DesignAlignment;
  contentBox?: boolean;
  imageFit?: 'cover' | 'contain' | 'stretch' | 'auto';
  listBullet?: 'character' | 'image' | 'none';
  /** LH-08: how list entries are arranged: stacked (`stack`) or as ruled rows (`rows`). Absent: automatic (rows for a list of short labels with descriptions). */
  listStyle?: 'stack' | 'rows';
  /** A layout template drawn mirrored: each row's cells and the column sizes reversed (OPF 0.19). Logical, so a right-to-left deck mirrors on top. */
  mirror?: boolean;
}

/** The effective hints plus which level supplied each key and the document path that names it. */
export interface ResolvedDesignHints extends DesignHints {
  /** The level that supplied each key that is set. */
  sources: { [K in DesignHintKey]?: DesignHintSource };
  /** Path of the supplying value: `slides.N.design.key`, `design.key`, for a theme the reference that selected it (`slides.N.design.theme` or `design.theme`), or for a layout `slides.N.layout` (the reference that selected the record). */
  paths: { [K in DesignHintKey]?: string };
}

export interface ResolveDesignHintsOptions {
  /** The slide, for its own `design`. */
  slide?: unknown;
  /** The slide's resolved layout record, for its `design`. */
  layout?: unknown;
  /** The slide's resolved theme record, for its `design` (THEME_DESIGN_KEYS only). */
  theme?: unknown;
  /** The document, for the deck's `design`. */
  presentation?: unknown;
  /** Index used in the reported paths; defaults to 0. */
  slideIndex?: number;
  /** Host-resolved deck-level values. They rank with the deck's `design`, above it, and below the slide's. */
  deck?: DesignHints;
}

const ALIGNMENTS = ['start', 'center', 'end'];
const VALUES: { [K in DesignHintKey]: readonly unknown[] | 'boolean' | 'titleSize' } = {
  titleAlignment: ALIGNMENTS, titlePosition: TITLE_POSITIONS, titleSize: 'titleSize', contentAlignment: ALIGNMENTS, contentBox: 'boolean', imageFit: ['cover', 'contain', 'stretch', 'auto'], listBullet: ['character', 'image', 'none'], listStyle: ['stack', 'rows'], mirror: 'boolean',
};
const themeKeys: ReadonlySet<string> = new Set(THEME_DESIGN_KEYS);
/** A value the schema allows for the key; anything else is skipped, so the next level answers. */
const accepts = (key: DesignHintKey, value: unknown) => VALUES[key] === 'boolean' ? typeof value === 'boolean'
  : VALUES[key] === 'titleSize' ? (TITLE_SIZES as readonly unknown[]).includes(value) || (typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= TITLE_SIZE_MAX)
  : (VALUES[key] as readonly unknown[]).includes(value);

const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

/**
 * Resolves the shared design keys with one merge, per key, the slide winning: the slide's `design`, then the
 * deck's `design` (or the host's `deck` values), then the resolved theme record's `design` (THEME_DESIGN_KEYS only;
 * new in 0.19), then the resolved layout record's `design`. A key none of them
 * sets stays absent. A value the schema does not allow for its key is skipped, so the next level answers. Composition, the renderer, the PPTX exporter and the audit all take their values from here
 * (`SlideComposition.design`), so they cannot disagree.
 */
export function resolveDesignHints(options: ResolveDesignHintsOptions = {}): ResolvedDesignHints {
  const slide = object(object(options.slide).design), host = object(options.deck), deck = object(object(options.presentation).design), theme = object(object(options.theme).design), layout = object(object(options.layout).design);
  const index = options.slideIndex ?? 0;
  const result: ResolvedDesignHints = { sources: {}, paths: {} };
  const set = (key: DesignHintKey, value: unknown, source: DesignHintSource, path: string) => {
    (result as unknown as Record<string, unknown>)[key] = value;
    result.sources[key] = source;
    result.paths[key] = path;
  };
  for (const key of DESIGN_HINT_KEYS) {
    if (accepts(key, slide[key])) set(key, slide[key], 'slide', `slides.${index}.design.${key}`);
    else if (accepts(key, host[key])) set(key, host[key], 'deck', `design.${key}`);
    else if (accepts(key, deck[key])) set(key, deck[key], 'deck', `design.${key}`);
    else if (themeKeys.has(key) && accepts(key, theme[key])) set(key, theme[key], 'theme', slide.theme !== undefined ? `slides.${index}.design.theme` : 'design.theme');
    else if (accepts(key, layout[key])) set(key, layout[key], 'layout', `slides.${index}.layout`);
  }
  return result;
}
