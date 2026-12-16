import { isTitleRule, type RulePosition } from './title-rule.js';

/** The `design` keys that a layout record, the deck and a slide all share and that composition resolves per key. */
export const DESIGN_HINT_KEYS = ['contentAlignment', 'contentBox', 'imageFit', 'listBullet', 'listStyle', 'mirror'] as const;
export type DesignHintKey = typeof DESIGN_HINT_KEYS[number];
/**
 * The design keys a theme record may carry (`theme.design`), so a house style such as boxed content is set once. The style objects
 * (STYLE_OBJECTS: title, displayTitle, subtitle, tag) are theme keys too.
 */
export const THEME_DESIGN_KEYS = ['contentAlignment', 'contentBox', 'imageFit', 'listBullet', 'listStyle'] as const;
/**
 * The design keys OPF 0.35 removed: `contentDirection` and `chartPrimary`. The engine composes the slide; a specific arrangement is the
 * slide's `composition` (mode, weights), or in a layout record a region's `flow`. A deck, slide, theme or layout `design` that still sets
 * one fails its schema; validate says what replaced it and offers the safe fix that deletes the key (marked `changesDrawing`).
 */
export const REMOVED_DESIGN_KEYS: Readonly<Record<string, string>> = Object.freeze({
  contentDirection: 'OPF 0.35 removed design.contentDirection. Delete it: the engine now composes the slide. For a specific arrangement, set the slide\'s composition (mode "row" or "column", and weights); in a layout record, a region\'s flow "row" or "column" says it.',
  chartPrimary: 'OPF 0.35 removed design.chartPrimary. Delete it: the engine now composes the slide. For a specific arrangement, set the slide\'s composition (mode and weights), such as a chart on one side: mode "row", weights [3, 2], the chart first in blocks.',
});
/**
 * OPF 0.38: the flat title keys that moved into design.title, each with its field there. `opf fix` moves the value (flatTitleKeyOperations
 * in schema-fixes.ts), with no alias. `titleSize` and `titleRule` never shipped in a release; the fix moves them too, for decks a prerelease
 * build wrote (FR-19's `titleSize: "display"`, the display size on openers only, becomes `displayTitle.fontSize: 56.25`).
 */
export const FLAT_TITLE_KEYS: Readonly<Record<string, string>> = Object.freeze({ titleAlignment: 'align', titlePosition: 'position', titleSize: 'fontSize', titleRule: 'rule' });
/** FR-19's display size in points, which `titleSize: "display"` asked for (HEADING_DISPLAY_SIZES.title reference pixels). */
export const DISPLAY_TITLE_POINTS = 56.25;
/** Where an effective design hint came from: the slide's own `design`, the deck's `design`, the resolved theme record, or the slide's layout record. */
export type DesignHintSource = 'slide' | 'deck' | 'theme' | 'layout';

/** Where a slide's heading group sits (design.title.position): above the body, or beside it on the reading side. */
export type DesignTitlePosition = 'top' | 'start';
/** The values of design.title.position. */
export const TITLE_POSITIONS = ['top', 'start'] as const;

/**
 * OPF 0.38 design.title.fontSize (FR-19): the size a slide title requests when no run of it sets one. `auto`: the engine's (the role size,
 * a content title stepped down to one line, an opener's title grown by the type scale while it keeps its line count); a number: that many
 * points. A requested size is honored: the heading box grows to hold it and the fit sets it smaller only when the slide cannot hold it
 * (opf/text-shrunk names both sizes). design.displayTitle.fontSize sets the size of an opener's title.
 */
export type DesignTitleSize = 'auto' | number;
/** The keyword of design.title.fontSize; a number of points is the other form. */
export const TITLE_SIZES = ['auto'] as const;
/** The largest title or subtitle fontSize in points: PowerPoint's largest run size. */
export const TITLE_SIZE_MAX = 4000;

/** A value of a title or subtitle rule as the document writes it (title-rule.ts `normalizeTitleRule` reads it). */
export type DesignTitleRule = 'above' | 'below' | 'none' | { position: RulePosition; width?: number | 'full'; thickness?: number; color?: unknown; gap?: number };

/** A design alignment as a document writes it: logical, so `start` is the left edge of a left-to-right deck and the right edge of a right-to-left one. */
export type DesignAlignment = 'start' | 'center' | 'end';
/**
 * The engine's word for a design alignment. Composed items keep `left` for the start edge and `right` for the end edge
 * (`physicalAlignment` resolves them against each paragraph's direction), so a consumer of `SlideComposition.design`
 * that needs an item alignment converts with this. Any other value is `undefined`.
 */
export const itemAlignment = (value: unknown): 'left' | 'center' | 'right' | undefined => value === 'start' ? 'left' : value === 'end' ? 'right' : value === 'center' ? 'center' : undefined;

/** The type keys design.title, design.displayTitle, design.subtitle and design.tag share: a run's keys in a run's units. */
export interface TextLook {
  /** Points; for a title or subtitle also 'auto'. */
  fontSize?: number | 'auto';
  /** A CSS weight, 100 to 900 in steps of 100. */
  fontWeight?: number;
  /** A ColorRef the engines resolve against the slide's scheme. */
  color?: unknown;
  /** Letter spacing in em. */
  letterSpacing?: number;
  /** Capitals: all, small or none. */
  caps?: 'all' | 'small' | 'none';
}
/** OPF 0.38: a slide title's look and place (design.title, design.displayTitle); every field optional. */
export interface TitleStyle extends TextLook {
  fontSize?: DesignTitleSize;
  align?: DesignAlignment;
  position?: DesignTitlePosition;
  rule?: DesignTitleRule;
}
/** OPF 0.38: a slide subtitle's look (design.subtitle): design.title's keys without position. */
export type SubtitleStyle = Omit<TitleStyle, 'position'>;
/** FR-13: the slide tag's look as a document writes it (design.tag); every field optional. */
export interface TagStyle extends TextLook { fontSize?: number }

/** The fields of design.title and design.displayTitle. */
export const TITLE_STYLE_KEYS = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'caps', 'align', 'position', 'rule'] as const;
/** The fields of design.subtitle. */
export const SUBTITLE_STYLE_KEYS = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'caps', 'align', 'rule'] as const;
/** FR-13: the fields of design.tag. */
export const TAG_STYLE_KEYS = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'caps'] as const;
/** The style objects of a design, each resolved per field: the slide, the layout record, the deck, the theme. */
export const STYLE_OBJECTS = ['title', 'displayTitle', 'subtitle', 'tag'] as const;
export type StyleObject = typeof STYLE_OBJECTS[number];
/**
 * OPF 0.38: the layouts whose slides are openers: their title is the slide's message, and design.displayTitle styles it. A slide without
 * body content is an opener too (resolveDesignHints' `opener`). LH-200's cover-top, cover-middle and section-centered join the list when
 * they land.
 */
export const OPENER_LAYOUTS = ['cover', 'cover-split', 'section', 'section-picture', 'closing', 'statement'] as const;
/**
 * Whether a layout is an opener: its id, or the slide's reference to it (`closing`, `default:closing`), is one of OPENER_LAYOUTS,
 * or the record's own design sets `displayTitle` (a record of the deck's own declares itself an opener that way).
 */
export const isOpenerLayout = (layout: unknown, reference?: unknown): boolean => {
  const named = (value: unknown) => typeof value === 'string' && (OPENER_LAYOUTS as readonly string[]).includes(value.slice(value.lastIndexOf(':') + 1));
  if (typeof layout === 'string') return named(layout);
  const record = object(layout);
  return named(record.id) || named(reference) || Object.keys(object(object(record.design).displayTitle)).length > 0;
};

/** The effective value of every shared design key, in the document's words. A key nobody sets is absent, so the engine default applies. */
export interface DesignHints {
  contentAlignment?: DesignAlignment;
  contentBox?: boolean;
  imageFit?: 'cover' | 'contain' | 'stretch' | 'auto';
  listBullet?: 'character' | 'image' | 'none';
  /** LH-08: how list entries are arranged: stacked (`stack`) or as ruled rows (`rows`). Absent: automatic (rows for a list of short labels with descriptions). */
  listStyle?: 'stack' | 'rows';
  /** A layout template drawn mirrored: each row's cells and the column sizes reversed (OPF 0.19). Logical, so a right-to-left deck mirrors on top. */
  mirror?: boolean;
  /**
   * OPF 0.38: the slide title's effective look and place, each field resolved on its own (resolveDesignHints): design.displayTitle's field
   * before design.title's on each level of an opener. Absent when no level sets any field.
   */
  title?: TitleStyle;
  /** OPF 0.38: the subtitle's effective look (design.subtitle), each field on its own. Absent when no level sets any field. */
  subtitle?: SubtitleStyle;
  /**
   * FR-13: the look of the slide tag (design.tag), each field resolved on its own. Absent when no level sets any field, so the engine
   * default applies (EYEBROW_TAG_SIZE, weight 700, the primary, capitals tracked EYEBROW_TRACKING where the script has case).
   */
  tag?: TagStyle;
  /** OPF 0.38: whether the slide is an opener (OPENER_LAYOUTS, or no body content), so design.displayTitle styles its title. */
  opener?: boolean;
}

/** A style field's name in `sources` and `paths`: `title.align`, `subtitle.fontSize`, `tag.color`. */
export type StyleField = `${'title' | 'subtitle' | 'tag'}.${string}`;

/** The effective hints plus which level supplied each key and the document path that names it. */
export interface ResolvedDesignHints extends DesignHints {
  /** The level that supplied each key that is set; a style field by its StyleField name. */
  sources: { [K in DesignHintKey | StyleField]?: DesignHintSource };
  /**
   * Path of the supplying value: `slides.N.design.key`, `design.key`, for a theme the reference that selected it (`slides.N.design.theme`
   * or `design.theme`), or for a layout `slides.N.layout` (the reference that selected the record). A style field names the object it was
   * read from: `slides.N.design.displayTitle.fontSize`, `design.title.align`.
   */
  paths: { [K in DesignHintKey | StyleField]?: string };
}

export interface ResolveDesignHintsOptions {
  /** The slide, for its own `design`. */
  slide?: unknown;
  /** The slide's resolved layout record, for its `design`. */
  layout?: unknown;
  /** The slide's resolved theme record, for its `design` (THEME_DESIGN_KEYS and the style objects only). */
  theme?: unknown;
  /** The document, for the deck's `design`. */
  presentation?: unknown;
  /** Index used in the reported paths; defaults to 0. */
  slideIndex?: number;
  /** Host-resolved deck-level values. They rank with the deck's `design`, above it, and below the slide's. */
  deck?: DesignHints;
  /** Whether the slide is an opener (composition knows whether it has body content); default: whether its layout is an opener layout. */
  opener?: boolean;
}

const ALIGNMENTS = ['start', 'center', 'end'];
const VALUES: { [K in DesignHintKey]: readonly unknown[] | 'boolean' } = {
  contentAlignment: ALIGNMENTS, contentBox: 'boolean', imageFit: ['cover', 'contain', 'stretch', 'auto'], listBullet: ['character', 'image', 'none'], listStyle: ['stack', 'rows'], mirror: 'boolean',
};
const themeKeys: ReadonlySet<string> = new Set(THEME_DESIGN_KEYS);
/** A value the schema allows for the key; anything else is skipped, so the next level answers. */
const accepts = (key: DesignHintKey, value: unknown) => VALUES[key] === 'boolean' ? typeof value === 'boolean' : (VALUES[key] as readonly unknown[]).includes(value);

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
/** A value the schema allows for a field of a style object (`tag` takes no `auto` size, align or rule); anything else is skipped. */
export function styleValueAllowed(owner: StyleObject, key: string, value: unknown): boolean {
  switch (key) {
    case 'fontSize': return (owner !== 'tag' && value === 'auto') || (finite(value) && value > 0 && value <= TITLE_SIZE_MAX);
    case 'fontWeight': return Number.isInteger(value) && (value as number) >= 100 && (value as number) <= 900 && (value as number) % 100 === 0;
    case 'color': return (typeof value === 'string' && value !== '') || (!!value && typeof value === 'object' && !Array.isArray(value));
    case 'letterSpacing': return finite(value) && value >= -0.1 && value <= 0.5;
    case 'caps': return value === 'all' || value === 'small' || value === 'none';
    case 'align': return owner !== 'tag' && ALIGNMENTS.includes(value as string);
    case 'position': return (owner === 'title' || owner === 'displayTitle') && (TITLE_POSITIONS as readonly unknown[]).includes(value);
    case 'rule': return owner !== 'tag' && isTitleRule(value);
    default: return false;
  }
}

const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

/**
 * Resolves the shared design keys with one merge, per key, the slide winning: the slide's `design`, then the deck's `design` (or the
 * host's `deck` values), then the resolved theme record's `design` (THEME_DESIGN_KEYS only; new in 0.19), then the resolved layout record's
 * `design`. A key none of them sets stays absent. A value the schema does not allow for its key is skipped, so the next level answers.
 *
 * OPF 0.38: the style objects (design.title, design.displayTitle, design.subtitle, design.tag) resolve per field in another order, as
 * PowerPoint's slide layout beats its master: the slide, then the layout record, then the deck, then the theme. On an opener (`opener`)
 * each level's displayTitle field comes before its title field, so a slide's own title beats a deck's displayTitle.
 *
 * Composition, the renderer, the PPTX exporter and the audit all take their values from here (`SlideComposition.design`), so they cannot
 * disagree.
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
  const themePath = slide.theme !== undefined ? `slides.${index}.design.theme` : 'design.theme';
  for (const key of DESIGN_HINT_KEYS) {
    if (accepts(key, slide[key])) set(key, slide[key], 'slide', `slides.${index}.design.${key}`);
    else if (accepts(key, host[key])) set(key, host[key], 'deck', `design.${key}`);
    else if (accepts(key, deck[key])) set(key, deck[key], 'deck', `design.${key}`);
    else if (themeKeys.has(key) && accepts(key, theme[key])) set(key, theme[key], 'theme', themePath);
    else if (accepts(key, layout[key])) set(key, layout[key], 'layout', `slides.${index}.layout`);
  }
  const opener = options.opener ?? isOpenerLayout(options.layout);
  if (opener) result.opener = true;
  // The levels of the style objects, nearest first, each with the path a value read from it names.
  const levels: { design: Record<string, unknown>; source: DesignHintSource; at: (name: string, key: string) => string }[] = [
    { design: slide, source: 'slide', at: (name, key) => `slides.${index}.design.${name}.${key}` },
    { design: layout, source: 'layout', at: () => `slides.${index}.layout` },
    { design: host, source: 'deck', at: (name, key) => `design.${name}.${key}` },
    { design: deck, source: 'deck', at: (name, key) => `design.${name}.${key}` },
    { design: theme, source: 'theme', at: () => themePath },
  ];
  const resolveStyle = (target: 'title' | 'subtitle' | 'tag', keys: readonly string[], owners: readonly StyleObject[]) => {
    const style: Record<string, unknown> = {};
    for (const key of keys) {
      search: for (const level of levels) for (const owner of owners) {
        const value = object(level.design[owner])[key];
        if (value === undefined || !styleValueAllowed(owner, key, value)) continue;
        style[key] = value;
        const field = `${target}.${key}` as StyleField;
        result.sources[field] = level.source;
        result.paths[field] = level.at(owner, key);
        break search;
      }
    }
    if (Object.keys(style).length) (result as unknown as Record<string, unknown>)[target] = style;
  };
  resolveStyle('title', TITLE_STYLE_KEYS, opener ? ['displayTitle', 'title'] : ['title']);
  resolveStyle('subtitle', SUBTITLE_STYLE_KEYS, ['subtitle']);
  resolveStyle('tag', TAG_STYLE_KEYS, ['tag']);
  return result;
}

/** FR-13: design.tag resolved per field over `levels` (nearest first). Undefined when no level sets any field. */
export function resolveTagStyle(levels: readonly unknown[]): TagStyle | undefined {
  const result: Record<string, unknown> = {};
  for (const key of TAG_STYLE_KEYS) for (const level of levels) {
    const value = object(level)[key];
    if (value !== undefined && styleValueAllowed('tag', key, value)) { result[key] = value; break; }
  }
  return Object.keys(result).length ? result as TagStyle : undefined;
}
