import { isTitleRule, type RulePosition } from './title-rule.js';
import { PRESET_NAMES } from './generated/preset-names.js';

/** The `design` keys that a layout record, the deck and a slide all share and that composition resolves per key. */
export const DESIGN_HINT_KEYS = ['align', 'surface', 'imageFit', 'listBullet', 'listStyle', 'mirror'] as const;
export type DesignHintKey = typeof DESIGN_HINT_KEYS[number];
/**
 * The design keys a theme record may carry (`theme.design`), so a house style such as boxed content is set once. The style objects
 * (design.title, design.subtitle, design.tag and design.opener's title and subtitle) are theme keys too.
 */
export const THEME_DESIGN_KEYS = ['align', 'surface', 'imageFit', 'listBullet', 'listStyle'] as const;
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
 * OPF 0.38: the released flat title keys (0.35 to 0.37) that moved into design.title, each with its field there. `opf fix` moves the value
 * (flatTitleKeyOperations in title-keys.ts), with no alias. FR-19's `titleSize` and FR-18's flat `titleRule` never shipped in a release,
 * so they have no rewrite: a document that writes one fails its schema like any unknown key.
 */
export const FLAT_TITLE_KEYS: Readonly<Record<string, string>> = Object.freeze({ titleAlignment: 'align', titlePosition: 'position' });
/** Where an effective design hint came from: the slide's own `design`, the deck's `design`, the resolved theme record, or the slide's layout record. */
export type DesignHintSource = 'slide' | 'deck' | 'theme' | 'layout';

/**
 * How a slide's heading group is arranged against its body (design.title.position): above it, or beside it on the reading side. It is
 * not text alignment (design.title.align) and not an object's anchor. TITLE_POSITIONS is the one list of its values.
 */
export const TITLE_POSITIONS = ['top', 'start'] as const;
export type DesignTitlePosition = typeof TITLE_POSITIONS[number];

/**
 * OPF 0.38 design.title.fontSize (FR-19): the size a slide title requests when no run of it sets one. `auto`: the engine's (the role size,
 * a content title stepped down to one line, an opener's title grown by the type scale while it keeps its line count); a number: that many
 * points. A requested size is honored: the heading box grows to hold it and the fit sets it smaller only when the slide cannot hold it
 * (opf/text-shrunk names both sizes). design.opener.title.fontSize sets the size of an opener's title: design.title.fontSize never reaches one.
 */
export type DesignTitleSize = 'auto' | number;
/** The keyword of design.title.fontSize; a number of points is the other form. */
export const TITLE_SIZES = ['auto'] as const;
/** The largest title or subtitle fontSize in points: PowerPoint's largest run size. */
export const TITLE_SIZE_MAX = 4000;

/** A value of a title or subtitle rule as the document writes it (title-rule.ts `normalizeTitleRule` reads it). */
export type DesignTitleRule = 'above' | 'below' | 'none' | { position: RulePosition; length?: number | 'full'; thickness?: number; color?: unknown; gap?: number };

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

/** The type keys design.title, design.subtitle, design.tag and design.opener's title and subtitle share: a run's keys in a run's units. */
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
/** OPF 0.38: a slide title's look and place (design.title; design.opener.title without position); every field optional. */
export interface TitleStyle extends TextLook {
  fontSize?: DesignTitleSize;
  align?: DesignAlignment;
  position?: DesignTitlePosition;
  rule?: DesignTitleRule;
}
/** OPF 0.38: a slide subtitle's look (design.subtitle, design.opener.subtitle) and an opener title's (design.opener.title): design.title's keys without position. */
export type SubtitleStyle = Omit<TitleStyle, 'position'>;
/** FR-13: the slide tag's look as a document writes it (design.tag); every field optional. */
/** OPF 0.38: the chip behind the slide tag (design.tag.chip), as the document gives it; the engines resolve its colors. */
export interface TagChip { shape?: string; fill?: unknown; color?: unknown }
export interface TagStyle extends TextLook { fontSize?: number; chip?: TagChip }

/** The fields of design.title. */
export const TITLE_STYLE_KEYS = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'caps', 'align', 'position', 'rule'] as const;
/** The fields of design.subtitle, design.opener.title and design.opener.subtitle. */
export const SUBTITLE_STYLE_KEYS = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'caps', 'align', 'rule'] as const;
/** FR-13: the fields of design.tag. */
export const TAG_STYLE_KEYS = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'caps', 'chip'] as const;
/**
 * FR-14 (OPF 0.38): the fields of design.card, what a card looks like: a surface object's frame fields (opf.schema.json CardStyle) with
 * `radius`, the rounded box's corner in reference pixels.
 */
export const CARD_STYLE_KEYS = ['shape', 'adjust', 'radius', 'fill', 'stroke', 'opacity', 'shadow', 'padding', 'variant'] as const;
/** FR-14: design.card as a document writes it (and as resolveDesignHints resolves it); every field optional. */
export interface CardStyle {
  shape?: string;
  adjust?: Record<string, number>;
  /** The rounded box's corner radius in reference pixels at a 720-pixel short edge. */
  radius?: number;
  fill?: unknown;
  stroke?: unknown;
  opacity?: number;
  /** A Shadow, or 'none'. */
  shadow?: unknown;
  /** A BoxPadding: a number, or { top, bottom, start, end }; resolved side by side. */
  padding?: number | { top?: number; bottom?: number; start?: number; end?: number };
  variant?: unknown;
}
const PADDING_SIDES = ['top', 'bottom', 'start', 'end'] as const;
const plainObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const reachPixels = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 200;
/** FR-14: a value the schema allows for a field of design.card (CardStyle); anything else is skipped, so the next level answers. */
export function cardValueAllowed(key: string, value: unknown): boolean {
  switch (key) {
    case 'shape': return (PRESET_NAMES as readonly unknown[]).includes(value);
    case 'adjust': return plainObject(value) && Object.values(value).every(entry => typeof entry === 'number' && Number.isFinite(entry));
    case 'radius': return reachPixels(value);
    case 'fill': case 'stroke': case 'shadow': case 'variant': return (typeof value === 'string' && value !== '') || plainObject(value);
    case 'opacity': return typeof value === 'number' && value >= 0 && value <= 1;
    case 'padding': return reachPixels(value) || (plainObject(value) && PADDING_SIDES.some(side => reachPixels(value[side])));
    default: return false;
  }
}
/**
 * FR-14: a card's `stroke` or `shadow` at a nearer level over a farther one (framework rule 7, as design.title's rule and design.chip):
 * two objects merge field by field (a stroke's color and gradient are one paint, so a nearer one replaces the farther one's); 'none', a
 * shadow preset name, or a change of kind replaces the farther value whole. `fill` is not merged: it changes kind (a color, a gradient,
 * a pattern) and a nearer one replaces a farther one whole.
 */
export function mergeCardLine(far: unknown, near: unknown): unknown {
  if (near === undefined) return far;
  if (!plainObject(far) || !plainObject(near)) return near;
  const merged: Record<string, unknown> = { ...far };
  if (near.gradient !== undefined) delete merged.color;
  if (near.color !== undefined) delete merged.gradient;
  return { ...merged, ...near };
}
/**
 * FR-14: design.card resolved over `levels` (the nearest first): each field from the nearest level that writes it, `padding` side by side
 * (a side a nearer level leaves out comes from a farther one), `stroke` and `shadow` objects field by field (mergeCardLine). The corner is one decision: the nearest level that writes `radius` or
 * `adjust` sets it, and a level that writes `shape` drops the corner of the levels beyond it (an adjust belongs to its shape); `radius`
 * is dropped where the resolved shape is not the rounded box. `at` is told the level each field came from. Undefined when no level
 * writes a field.
 */
export function resolveCardStyle(levels: readonly unknown[], at?: (key: string, level: number) => void): CardStyle | undefined {
  const card: Record<string, unknown> = {};
  const own = levels.map(level => object(level));
  for (const key of ['fill', 'opacity', 'variant', 'shape'] as const) {
    const index = own.findIndex(level => level[key] !== undefined && cardValueAllowed(key, level[key]));
    if (index >= 0) { card[key] = own[index]![key]; at?.(key, index); }
  }
  // A stroke or a shadow merges object over object, from the farthest level in (mergeCardLine); `at` names the nearest level writing it.
  for (const key of ['stroke', 'shadow'] as const) {
    let value: unknown, nearest = -1;
    for (let index = own.length - 1; index >= 0; index -= 1) {
      const given = own[index]![key];
      if (given === undefined || !cardValueAllowed(key, given)) continue;
      value = mergeCardLine(value, given); nearest = index;
    }
    if (nearest >= 0) { card[key] = value; at?.(key, nearest); }
  }
  const shapeAt = own.findIndex(level => level.shape !== undefined && cardValueAllowed('shape', level.shape));
  const corner = own.findIndex((level, index) => (shapeAt < 0 || index <= shapeAt) && ((level.radius !== undefined && cardValueAllowed('radius', level.radius)) || (level.adjust !== undefined && cardValueAllowed('adjust', level.adjust))));
  if (corner >= 0) {
    const level = own[corner]!;
    if (level.radius !== undefined && cardValueAllowed('radius', level.radius)) { card.radius = level.radius; at?.('radius', corner); }
    else { card.adjust = level.adjust; at?.('adjust', corner); }
  }
  if (card.radius !== undefined && card.shape !== undefined && card.shape !== 'roundRect') delete card.radius;
  const padding: Record<string, number> = {};
  let padFrom = -1;
  for (const side of PADDING_SIDES) for (const [index, level] of own.entries()) {
    const value = level.padding;
    const given = reachPixels(value) ? value : plainObject(value) && reachPixels(value[side]) ? value[side] as number : undefined;
    if (given !== undefined) { padding[side] = given; if (padFrom < 0 || index < padFrom) padFrom = index; break; }
  }
  if (padFrom >= 0) {
    const sides = Object.values(padding);
    card.padding = sides.length === 4 && sides.every(side => side === sides[0]) ? sides[0] : padding;
    at?.('padding', padFrom);
  }
  return Object.keys(card).length ? card as CardStyle : undefined;
}
/**
 * The style objects of a design, each resolved per field: the slide, the layout record, the deck, the theme. `opener.title` and
 * `opener.subtitle` are design.opener's two objects, read only on an opener.
 */
export const STYLE_OBJECTS = ['title', 'subtitle', 'tag', 'opener.title', 'opener.subtitle'] as const;
export type StyleObject = typeof STYLE_OBJECTS[number];
/**
 * OPF 0.38: the fields of the deck's and the theme's design.title and design.subtitle that do not reach an opener. Those levels describe the
 * supporting slides: their title size is not an opener's, and their color can vanish on an opener's own ground (a primary title on a primary
 * section, a dark title on a dark cover). On an opener design.opener.title.fontSize and .color (design.opener.subtitle's) set them there, else
 * the engine's opener size and the text color of the opener's ground. A value written for the opener itself does reach it: the slide's own
 * design.title (and design.subtitle), and its layout record's, which belongs to that layout only. Every other field flows from design.title
 * (design.subtitle) to an opener on every level unless design.opener.title (design.opener.subtitle) sets it on the same level or a nearer
 * one: OPENER_FLOW_FIELDS.
 */
export const OPENER_OWN_FIELDS = ['fontSize', 'color'] as const;
/** OPF 0.38: the fields that flow from design.title and design.subtitle to an opener's title and subtitle. */
export const OPENER_FLOW_FIELDS = ['fontWeight', 'letterSpacing', 'caps', 'align', 'rule'] as const;
/**
 * OPF 0.38 (FR-18): the fields of a layout record's design.title and design.subtitle (and design.opener's) that are a default: any value the
 * author writes on the slide, the deck or the theme replaces the record's, so a deck has one rule and a record's accent bar gives way to it
 * ("none" removes it). The one exception to "the layout record beats the deck and the theme"; every other field keeps that order.
 */
export const RECORD_DEFAULT_FIELDS = ['rule'] as const;
/**
 * OPF 0.38: whether a layout is an opener's: its record says `opener: true`. An opener is a slide whose title is its message (a cover, a
 * section, a statement, a closing). The gallery's opener records say it, a copy keeps it, and a deck's own record joins by setting it.
 * A slide without body content on any other layout is a supporting slide: no name list and no content test decide it.
 */
export const isOpenerLayout = (layout: unknown): boolean => object(layout).opener === true;

/** The effective value of every shared design key, in the document's words. A key nobody sets is absent, so the engine default applies. */
export interface DesignHints {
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
  /**
   * OPF 0.38: the slide title's effective look and place, each field resolved on its own (resolveDesignHints): on an opener design.opener.title's
   * field before design.title's on each level, and its fontSize from design.opener.title only. Absent when no level sets any field.
   */
  title?: TitleStyle;
  /** OPF 0.38: the subtitle's effective look (design.subtitle; on an opener design.opener.subtitle first, as for the title), each field on its own. Absent when no level sets any field. */
  subtitle?: SubtitleStyle;
  /**
   * FR-13: the look of the slide tag (design.tag), each field resolved on its own. Absent when no level sets any field, so the engine
   * default applies (EYEBROW_TAG_SIZE, weight 700, the primary, capitals tracked EYEBROW_LETTER_SPACING where the script has case).
   */
  tag?: TagStyle;
  /**
   * FR-14 (OPF 0.38): what a card looks like (design.card), each field resolved on its own (resolveCardStyle). Absent when no level sets a
   * field, so the engine's card is drawn.
   */
  card?: CardStyle;
  /** OPF 0.38: whether the slide is an opener (its layout record says `opener: true`), so design.opener styles its title and subtitle. */
  opener?: boolean;
}

/** A style field's name in `sources` and `paths`: `title.align`, `subtitle.fontSize`, `tag.color`. */
export type StyleField = `${'title' | 'subtitle' | 'tag' | 'card'}.${string}`;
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
  /** The level that supplied each key that is set; a style field by its StyleField name. */
  sources: { [K in DesignHintKey | StyleField]?: DesignHintSource };
  /**
   * Path of the supplying value: `slides.N.design.key`, `design.key`, for a theme the reference that selected it (`slides.N.design.theme`
   * or `design.theme`), or for a layout `slides.N.layout` (the reference that selected the record). A style field names the object it was
   * read from: `slides.N.design.opener.title.fontSize`, `design.title.align`.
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
  /** Whether the slide is an opener; default: whether its layout record says `opener: true` (isOpenerLayout). */
  opener?: boolean;
}

const ALIGNMENTS = ['start', 'center', 'end'];
const VALUES: { [K in DesignHintKey]: readonly unknown[] | 'boolean' | ((value: unknown) => boolean) } = {
  align: ALIGNMENTS, surface: DESIGN_SURFACES, imageFit: ['cover', 'contain', 'stretch', 'auto'], listBullet: isListBullet, listStyle: ['stack', 'rows'], mirror: 'boolean',
};
const themeKeys: ReadonlySet<string> = new Set(THEME_DESIGN_KEYS);
/** A value the schema allows for the key; anything else is skipped, so the next level answers. */
const accepts = (key: DesignHintKey, value: unknown) => { const allowed = VALUES[key]; return allowed === 'boolean' ? typeof value === 'boolean' : typeof allowed === 'function' ? allowed(value) : allowed.includes(value); };

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
/** A value the schema allows for a field of a style object (`tag` takes no `auto` size, align or rule; only `title` takes position); anything else is skipped. */
export function styleValueAllowed(owner: StyleObject, key: string, value: unknown): boolean {
  switch (key) {
    case 'fontSize': return (owner !== 'tag' && value === 'auto') || (finite(value) && value > 0 && value <= TITLE_SIZE_MAX);
    case 'fontWeight': return Number.isInteger(value) && (value as number) >= 100 && (value as number) <= 900 && (value as number) % 100 === 0;
    case 'color': return (typeof value === 'string' && value !== '') || (!!value && typeof value === 'object' && !Array.isArray(value));
    case 'letterSpacing': return finite(value) && value >= -0.1 && value <= 0.5;
    case 'caps': return value === 'all' || value === 'small' || value === 'none';
    case 'align': return owner !== 'tag' && ALIGNMENTS.includes(value as string);
    case 'position': return owner === 'title' && (TITLE_POSITIONS as readonly unknown[]).includes(value);
    case 'rule': return owner !== 'tag' && isTitleRule(value);
    // OPF 0.38: the tag's chip, one value (an object; its shape a preset, its colors as given).
    case 'chip': return owner === 'tag' && !!value && typeof value === 'object' && !Array.isArray(value) && ((value as { shape?: unknown }).shape === undefined || (PRESET_NAMES as readonly unknown[]).includes((value as { shape?: unknown }).shape));
    default: return false;
  }
}

const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

/**
 * Resolves every design key and every field of a style object on its own, in one order (OPF 0.38), as PowerPoint's slide layout beats its
 * master: the slide's `design`, then the resolved layout record's `design`, then the deck's `design` (or the host's `deck` values), then
 * the resolved theme record's `design` (THEME_DESIGN_KEYS and the style objects). A key none of them sets stays absent, so the engine default
 * applies. A value the schema does not allow for its key is skipped, so the next level answers. Until 0.37 the layout record ranked last
 * for the plain keys; the gallery records now set only the values that are their layout's choice.
 *
 * On an opener (`opener`) each level's design.opener.title field comes before its design.title field (design.opener.subtitle before
 * design.subtitle), so a slide's own title.fontWeight beats a deck's opener.title.fontWeight; fontSize and color (OPENER_OWN_FIELDS) are read
 * from design.opener only on the deck's and the theme's level: the slide's own design.title and its layout record's apply on the opener. A layout record's rule (RECORD_DEFAULT_FIELDS) is read last, after the theme's: it is a default.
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
    else if (accepts(key, layout[key])) set(key, layout[key], 'layout', `slides.${index}.layout`);
    else if (accepts(key, host[key])) set(key, host[key], 'deck', `design.${key}`);
    else if (accepts(key, deck[key])) set(key, deck[key], 'deck', `design.${key}`);
    else if (themeKeys.has(key) && accepts(key, theme[key])) set(key, theme[key], 'theme', themePath);
  }
  // FR-12: the object form of listBullet resolves field by field (the one cascade of the design keys, 2026-12-16): a farther level's
  // object fills the fields a nearer one leaves out, down to the first level that writes the string form, which sets the type whole.
  if (result.listBullet !== undefined && typeof result.listBullet === 'object') {
    const merged: ListBulletObject = {};
    for (const value of [slide.listBullet, layout.listBullet, host.listBullet, deck.listBullet, theme.listBullet]) {
      if (!accepts('listBullet', value)) continue;
      if (typeof value === 'string') break;
      for (const [field, own] of Object.entries(value as ListBulletObject)) if (own !== undefined && !(field in merged)) (merged as Record<string, unknown>)[field] = own;
    }
    result.listBullet = merged;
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
  const styleAt = (design: Record<string, unknown>, owner: StyleObject) => owner.startsWith('opener.') ? object(object(design.opener)[owner.slice(7)]) : object(design[owner]);
  // FR-18: a layout record's rule is a default (RECORD_DEFAULT_FIELDS): the record's level is read after the theme's.
  const defaultLevels = [...levels.filter(level => level.source !== 'layout'), ...levels.filter(level => level.source === 'layout')];
  const resolveStyle = (target: 'title' | 'subtitle' | 'tag', keys: readonly string[], owners: readonly StyleObject[]) => {
    const style: Record<string, unknown> = {};
    for (const key of keys) {
      // An opener's size and color are its own (OPENER_OWN_FIELDS): the deck's and the theme's design.title.fontSize and .color do not
      // reach it; the slide's own and its layout record's do.
      const own = owners.length > 1 && (OPENER_OWN_FIELDS as readonly string[]).includes(key);
      const order = (RECORD_DEFAULT_FIELDS as readonly string[]).includes(key) ? defaultLevels : levels;
      search: for (const level of order) for (const owner of own && (level.source === 'deck' || level.source === 'theme') ? owners.slice(0, 1) : owners) {
        const value = styleAt(level.design, owner)[key];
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
  resolveStyle('title', TITLE_STYLE_KEYS, opener ? ['opener.title', 'title'] : ['title']);
  resolveStyle('subtitle', SUBTITLE_STYLE_KEYS, opener ? ['opener.subtitle', 'subtitle'] : ['subtitle']);
  resolveStyle('tag', TAG_STYLE_KEYS, ['tag']);
  // FR-14: design.card, field by field in the same order (padding side by side, the corner as one decision).
  const card = resolveCardStyle(levels.map(level => level.design.card), (key, at) => {
    const level = levels[at]!, field = `card.${key}` as StyleField;
    result.sources[field] = level.source;
    result.paths[field] = level.at('card', key);
  });
  if (card) result.card = card;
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
