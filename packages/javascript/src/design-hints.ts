/** The `design` keys that a layout record, the deck and a slide all share and that composition resolves per key. */
export const DESIGN_HINT_KEYS = ['titleAlignment', 'titlePosition', 'align', 'surface', 'imageFit', 'listBullet', 'listStyle', 'mirror'] as const;
export type DesignHintKey = typeof DESIGN_HINT_KEYS[number];
/** The design keys a theme record may carry (`theme.design`), so a house style such as boxed content is set once. */
export const THEME_DESIGN_KEYS = ['titleAlignment', 'titlePosition', 'align', 'surface', 'imageFit', 'listBullet', 'listStyle'] as const;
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

/** The values of design.surface (OPF 0.38): every body block on a card, or on the slide. */
export const DESIGN_SURFACES = ['card', 'none'] as const;
export type DesignSurface = typeof DESIGN_SURFACES[number];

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
  /** OPF 0.38 (FR-17; renamed from contentAlignment): the default horizontal alignment of the body text, not the title. */
  align?: DesignAlignment;
  /**
   * OPF 0.38 (renamed from contentBox): the surface of the body blocks, `card` (each body block on a card) or `none`. A block's or a layout
   * region's own `surface` replaces it there.
   */
  surface?: DesignSurface;
  imageFit?: 'cover' | 'contain' | 'stretch' | 'auto';
  /** The list marker as written: a type, or FR-12's object form (read it with listBulletStyle). */
  listBullet?: ListBulletType | ListBulletObject;
  /** LH-08: how list entries are arranged: stacked (`stack`) or as ruled rows (`rows`). Absent: automatic (rows for a list of short labels with descriptions). */
  listStyle?: 'stack' | 'rows';
  /** A layout template drawn mirrored: each row's cells and the column sizes reversed (OPF 0.19). Logical, so a right-to-left deck mirrors on top. */
  mirror?: boolean;
}

/** The types of a list marker (design.listBullet). */
export const LIST_BULLET_TYPES = ['character', 'image', 'none'] as const;
export type ListBulletType = typeof LIST_BULLET_TYPES[number];
/** FR-12: design.listBullet's object form, a styled character bullet: its character, ColorRef and size (a multiple of the text size). */
export interface ListBulletObject { character?: string; color?: unknown; size?: number }
/** FR-12: a list marker with its type (`character` for the object form). */
export interface ListBulletStyle { type: ListBulletType; character?: string; color?: unknown; size?: number }
/** The least and largest bullet size (design.listBullet.size), as multiples of the entry's text size. */
export const LIST_BULLET_SIZE = { min: .25, max: 4 } as const;
const bulletCharacter = (value: unknown): value is string => typeof value === 'string' && [...value].length === 1 && /\S/u.test(value);
/**
 * FR-12: design.chip, the default icon chip, field by field (the one cascade of the design keys, 2026-12-16): the levels that write one,
 * the nearest first: the slide's design, the slide's layout record's design, the deck's design, then the theme's; each with the path it
 * was read at. A value that is neither 'none' nor an object is skipped. composeSlide's chipAt merges them field by field (mergeIconChips)
 * under a list's, a group's, an entry's or a metric's own `chip`.
 */
export function designChipLevels(options: { slide?: unknown; layout?: unknown; presentation?: unknown; theme?: unknown; slideIndex?: number }): [unknown, string][] {
  const index = options.slideIndex ?? 0, slideDesign = object(object(options.slide).design);
  const levels: [unknown, string][] = [
    [slideDesign.chip, `slides.${index}.design.chip`],
    [object(object(options.layout).design).chip, `slides.${index}.layout`],
    [object(object(options.presentation).design).chip, 'design.chip'],
    [object(object(options.theme).design).chip, slideDesign.theme !== undefined ? `slides.${index}.design.theme` : 'design.theme'],
  ];
  return levels.filter(([value]) => value === 'none' || (value !== null && typeof value === 'object' && !Array.isArray(value)));
}
/** FR-12: whether a value is a design.listBullet the schema accepts (a type, or the object form with valid fields). */
export function isListBullet(value: unknown): value is ListBulletType | ListBulletObject {
  if (typeof value === 'string') return (LIST_BULLET_TYPES as readonly string[]).includes(value);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const own = value as Record<string, unknown>, keys = Object.keys(own);
  if (!keys.length || keys.some(key => !['character', 'color', 'size'].includes(key))) return false;
  if (own.character !== undefined && !bulletCharacter(own.character)) return false;
  if (own.size !== undefined && !(typeof own.size === 'number' && own.size >= LIST_BULLET_SIZE.min && own.size <= LIST_BULLET_SIZE.max)) return false;
  return own.color === undefined || typeof own.color === 'string' || (typeof own.color === 'object' && own.color !== null && !Array.isArray(own.color));
}
/** FR-12: the effective list marker of a design.listBullet value (string or object), or undefined for a value the schema rejects. */
export function listBulletStyle(value: unknown): ListBulletStyle | undefined {
  if (!isListBullet(value)) return undefined;
  if (typeof value === 'string') return { type: value };
  return { type: 'character', ...(value.character !== undefined ? { character: value.character } : {}), ...(value.color !== undefined ? { color: value.color } : {}), ...(value.size !== undefined ? { size: value.size } : {}) };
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
const VALUES: { [K in DesignHintKey]: readonly unknown[] | 'boolean' | ((value: unknown) => boolean) } = {
  titleAlignment: ALIGNMENTS, titlePosition: TITLE_POSITIONS, align: ALIGNMENTS, surface: DESIGN_SURFACES, imageFit: ['cover', 'contain', 'stretch', 'auto'], listBullet: isListBullet, listStyle: ['stack', 'rows'], mirror: 'boolean',
};
const themeKeys: ReadonlySet<string> = new Set(THEME_DESIGN_KEYS);
/** A value the schema allows for the key; anything else is skipped, so the next level answers. */
const accepts = (key: DesignHintKey, value: unknown) => { const allowed = VALUES[key]; return allowed === 'boolean' ? typeof value === 'boolean' : typeof allowed === 'function' ? allowed(value) : allowed.includes(value); };

const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

/**
 * Resolves the shared design keys with one merge, per key, the slide winning: the slide's `design`, then the
 * deck's `design` (or the host's `deck` values), then the resolved theme record's `design` (THEME_DESIGN_KEYS only;
 * new in 0.19), then the resolved layout record's `design`. `align` (FR-17) takes the layout record's second: the slide's,
 * the layout record's, the deck's (or the host's), then the theme's. A key none of them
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
    // FR-17: design.align resolves slide > layout record > deck > theme (Codex, 2026-12-16, on the owner's delegation), so a layout
    // record that sets align wins over the deck's and the theme's.
    else if (key === 'align' && accepts(key, layout[key])) set(key, layout[key], 'layout', `slides.${index}.layout`);
    else if (accepts(key, host[key])) set(key, host[key], 'deck', `design.${key}`);
    else if (accepts(key, deck[key])) set(key, deck[key], 'deck', `design.${key}`);
    else if (themeKeys.has(key) && accepts(key, theme[key])) set(key, theme[key], 'theme', slide.theme !== undefined ? `slides.${index}.design.theme` : 'design.theme');
    else if (accepts(key, layout[key])) set(key, layout[key], 'layout', `slides.${index}.layout`);
  }
  // FR-12: the object form of listBullet resolves field by field (the one cascade of the design keys, 2026-12-16): a farther level's
  // object fills the fields a nearer one leaves out, down to the first level that writes the string form, which sets the type whole.
  if (result.listBullet !== undefined && typeof result.listBullet === 'object') {
    const merged: ListBulletObject = {};
    for (const value of [slide.listBullet, host.listBullet, deck.listBullet, theme.listBullet, layout.listBullet]) {
      if (!accepts('listBullet', value)) continue;
      if (typeof value === 'string') break;
      for (const [field, own] of Object.entries(value as ListBulletObject)) if (own !== undefined && !(field in merged)) (merged as Record<string, unknown>)[field] = own;
    }
    result.listBullet = merged;
  }
  return result;
}
