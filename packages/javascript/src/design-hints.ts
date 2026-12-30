import { isTitleRule, mergeTitleRules, type RulePosition } from './title-rule.js';
import { isShapeName, surfaceSettings } from './block-settings.js';
import { PRESET_NAMES } from './generated/preset-names.js';
import { NODE_STYLES, type NodeStyle } from './list-diagrams.js';
import { TIMELINE_MARKERS, TIMELINE_STYLES, type TimelineMarkerKind, type TimelineStyle } from './timeline-looks.js';

/** Repeated content and its source. Style fields cascade separately. Only a slide or deck supplies zones. */
export function resolveFurnitureContent(slide: unknown, layout: unknown, deck: unknown, theme: unknown) {
  const local = slide === 'none' || (slide !== null && typeof slide === 'object' && !Array.isArray(slide) &&
    ['start', 'center', 'end'].some(zone => (slide as Record<string, unknown>)[zone] !== undefined));
  if (local) return { source: 'slide' as const, value: slide };
  if (layout === 'none') return { source: 'layout' as const, value: 'none' };
  if (deck !== undefined) return { source: 'deck' as const, value: deck };
  return { source: 'theme' as const, value: theme === 'none' ? 'none' : undefined };
}

/** The `design` keys that a layout record, the deck and a slide all share and that composition resolves per key. */
export const DESIGN_HINT_KEYS = ['align', 'surface', 'imageFit', 'imageRadius', 'listBullet', 'listStyle', 'nodeStyle', 'timelineStyle', 'timelineMarker', 'timelineBleed', 'mirror'] as const;
export type DesignHintKey = typeof DESIGN_HINT_KEYS[number];
/**
 * OPF 0.38 (cleanup B): where a design object writes each shared key, as its path of keys. 0.37's flat keys moved into objects: listBullet
 * is design.list.bullet, listStyle design.list.style, imageFit design.image.fit. `opf fix` moves the old key (MOVED_DESIGN_KEYS); the engine reads only these paths.
 */
export const DESIGN_HINT_PATHS: Readonly<Record<DesignHintKey, readonly string[]>> = Object.freeze({
  align: ['align'], surface: ['surface'], imageFit: ['image', 'fit'], imageRadius: ['image', 'radius'], listBullet: ['list', 'bullet'], listStyle: ['list', 'style'], nodeStyle: ['list', 'nodeStyle'], timelineStyle: ['timeline', 'style'], timelineMarker: ['timeline', 'marker'], timelineBleed: ['timeline', 'bleed'], mirror: ['mirror'],
});
/** The dotted path of a shared key in a design object: `list.bullet` for listBullet. */
export const designHintPath = (key: DesignHintKey): string => DESIGN_HINT_PATHS[key].join('.');
/** The value a design object writes for a shared key (at its DESIGN_HINT_PATHS path), or undefined. */
export function designHintValue(design: unknown, key: DesignHintKey): unknown {
  let value: unknown = design;
  for (const segment of DESIGN_HINT_PATHS[key]) value = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>)[segment] : undefined;
  return value;
}
/**
 * OPF 0.38 (cleanup B): the flat design keys 0.37 shipped that moved into an object, each with its new path. A design that still writes
 * one fails its schema; `opf fix` moves the value (merging into an object already there), with no alias.
 */
export const MOVED_DESIGN_KEYS: Readonly<Record<string, readonly [string, string]>> = Object.freeze({ imageFit: ['image', 'fit'], listBullet: ['list', 'bullet'], listStyle: ['list', 'style'] });
/**
 * The design keys a theme record may carry (`theme.design`), so a house style such as boxed content is set once. The style objects
 * (design.title, design.subtitle, design.tag and design.titleSlide's title and subtitle) are theme keys too.
 */
export const THEME_DESIGN_KEYS = ['align', 'surface', 'imageFit', 'imageRadius', 'listBullet', 'listStyle', 'nodeStyle', 'timelineStyle', 'timelineMarker', 'timelineBleed'] as const;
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
 * How a slide's heading group is arranged against its body (design.title.position): above it, beside it on the reading side or under it (OPF 0.40). It is
 * not text alignment (design.title.align) and not an object's anchor. TITLE_POSITIONS is the one list of its values.
 */
export const TITLE_POSITIONS = ['top', 'start', 'bottom'] as const;
export type DesignTitlePosition = typeof TITLE_POSITIONS[number];
/** OPF 0.40 design.title.width: the least and the largest share of the content width a title beside the body takes. */
export const TITLE_WIDTH = { min: .15, max: .6 } as const;

/**
 * OPF 0.38 design.title.fontSize (FR-19): the size a slide title requests when no run of it sets one. `auto`: the engine's (the role size,
 * a content title stepped down to one line, a title slide's title grown by the type scale while it keeps its line count); a number: that many
 * points. A requested size is honored: the heading box grows to hold it and the fit sets it smaller only when the slide cannot hold it
 * (opf/text-shrunk names both sizes). design.titleSlide.title.fontSize sets the size of a title slide's title: design.title.fontSize never reaches one.
 */
export type DesignTitleSize = 'auto' | number;
/** The keyword of design.title.fontSize; a number of points is the other form. */
export const TITLE_SIZES = ['auto'] as const;
/** The largest title or subtitle fontSize in points: PowerPoint's largest run size. */
export const TITLE_SIZE_MAX = 4000;

/** A value of a title or subtitle rule as the document writes it (title-rule.ts `normalizeTitleRule` reads it). */
export type DesignTitleRule = 'above' | 'below' | 'none' | { position?: RulePosition; length?: number | 'full'; width?: number; color?: unknown; gap?: number };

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

/** The type keys design.title, design.subtitle, design.tag and design.titleSlide's title and subtitle share: a run's keys in a run's units. */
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
/** OPF 0.38: a slide title's look and place (design.title; design.titleSlide.title without position, width and hidden); every field optional. */
export interface TitleStyle extends TextLook {
  fontSize?: DesignTitleSize;
  align?: DesignAlignment;
  position?: DesignTitlePosition;
  /** OPF 0.40: the share of the content width a title beside the body takes (position `start`); two fifths when absent. */
  width?: number;
  /** OPF 0.40: the heading group is not drawn; the title still names the slide in the outline, in navigation and for assistive technology. */
  hidden?: boolean;
  rule?: DesignTitleRule;
}
/** OPF 0.38: a slide subtitle's look (design.subtitle, design.titleSlide.subtitle) and a title slide title's (design.titleSlide.title): design.title's keys without position, width and hidden. */
export type SubtitleStyle = Omit<TitleStyle, 'position' | 'width' | 'hidden'>;
/** FR-13: the slide tag's look as a document writes it (design.tag); every field optional. */
/** OPF 0.38: the chip behind the slide tag (design.tag.chip), as the document gives it; the engines resolve its colors. */
export interface TagChip { shape?: string; fill?: unknown; color?: unknown }
export interface TagStyle extends TextLook { fontSize?: number; chip?: TagChip | 'none' }
/**
 * OPF 0.38 (FR-18): the look of header or footer text (design.header, design.footer; a layout record's and a theme's design.header and
 * design.footer hold only these fields): one style for every zone, the slide number and the date inside a zone included.
 */
export interface HeaderFooterStyle extends TextLook { fontSize?: number }

/** The fields of design.title. */
export const TITLE_STYLE_KEYS = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'caps', 'align', 'position', 'width', 'hidden', 'rule'] as const;
/** The fields of design.subtitle, design.titleSlide.title and design.titleSlide.subtitle. */
export const SUBTITLE_STYLE_KEYS = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'caps', 'align', 'rule'] as const;
/** FR-13: the fields of design.tag. */
export const TAG_STYLE_KEYS = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'caps', 'chip'] as const;
/** OPF 0.38 (FR-18): the text fields of design.header and design.footer (HeaderFooterStyle); the zones beside them are not style fields. */
export const HEADER_FOOTER_STYLE_KEYS = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'caps'] as const;
/**
 * FR-14 (OPF 0.38): the fields of design.card, what a card looks like: a surface object's frame fields (opf.schema.json CardStyle) with
 * `radius`, the rounded box's corner in reference pixels.
 */
export const CARD_STYLE_KEYS = ['shape', 'adjust', 'radius', 'fill', 'stroke', 'opacity', 'shadow', 'bar', 'padding', 'variant'] as const;
/** FR-14: design.card as resolveDesignHints resolves it; every field optional. A document writes `adjust` inside `shape` ({ name, adjust }). */
export interface CardStyle {
  /** The DrawingML preset of the card's shape. */
  shape?: string;
  adjust?: Record<string, number>;
  /** The rounded box's corner radius in reference pixels at a 720-pixel short edge. */
  radius?: number;
  fill?: unknown;
  stroke?: unknown;
  opacity?: number;
  /** A Shadow, or 'none'. */
  shadow?: unknown;
  /** #1782: a bar along one edge, `{ edge, width, color }`, or 'none'; objects merge field by field. */
  bar?: unknown;
  /** A Padding: a number, or { top, bottom, start, end }; resolved side by side. */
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
    case 'bar': return value === 'none' || plainObject(value);
    case 'opacity': return typeof value === 'number' && value >= 0 && value <= 1;
    case 'padding': return reachPixels(value) || (plainObject(value) && PADDING_SIDES.some(side => reachPixels(value[side])));
    default: return false;
  }
}
/**
 * FR-14: a card's `stroke` or `shadow` at a nearer level over a farther one (framework rule 7, as design.title's rule and design.icon):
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
 * (a side a nearer level leaves out comes from a farther one), `stroke`, `shadow` and `bar` objects field by field (mergeCardLine). The corner is one decision: the nearest level that writes `radius` or
 * `adjust` sets it, and a level that writes `shape` drops the corner of the levels beyond it (an adjust belongs to its shape); `radius`
 * is dropped where the resolved shape is not the rounded box. `at` is told the level each field came from. Undefined when no level
 * writes a field.
 */
export function resolveCardStyle(levels: readonly unknown[], at?: (key: string, level: number) => void): CardStyle | undefined {
  const card: Record<string, unknown> = {};
  const own = levels.map((level): Record<string, unknown> => surfaceSettings(level));
  for (const key of ['fill', 'opacity', 'variant', 'shape'] as const) {
    const index = own.findIndex(level => level[key] !== undefined && cardValueAllowed(key, level[key]));
    if (index >= 0) { card[key] = own[index]![key]; at?.(key, index); }
  }
  // A stroke or a shadow merges object over object, from the farthest level in (mergeCardLine); `at` names the nearest level writing it.
  for (const key of ['stroke', 'shadow', 'bar'] as const) {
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
 * The style objects of a design, each resolved per field: the slide, the layout record, the deck, the theme. `titleSlide.title` and
 * `titleSlide.subtitle` are design.titleSlide's two objects, read only on a title slide. `header` and `footer` (FR-18) are the text fields of design.header and
 * design.footer, which sit beside its zones; a `"none"` header or footer sets none.
 */
export const STYLE_OBJECTS = ['title', 'subtitle', 'tag', 'titleSlide.title', 'titleSlide.subtitle', 'header', 'footer'] as const;
export type StyleObject = typeof STYLE_OBJECTS[number];
/**
 * OPF 0.38: the fields of the deck's and the theme's design.title and design.subtitle that do not reach a title slide. Those levels describe the
 * supporting slides: their title size is not a title slide's, and their color can vanish on a title slide's own ground (a primary title on a primary
 * section, a dark title on a dark cover). On a title slide design.titleSlide.title.fontSize and .color (design.titleSlide.subtitle's) set them there, else
 * the engine's title slide size and the text color of the title slide's ground. A value written for the title slide itself does reach it: the slide's own
 * design.title (and design.subtitle), and its layout record's, which belongs to that layout only. Every other field flows from design.title
 * (design.subtitle) to a title slide on every level unless design.titleSlide.title (design.titleSlide.subtitle) sets it on the same level or a nearer
 * one: TITLE_SLIDE_FLOW_FIELDS. `hidden` (OPF 0.40) has no field of its own in design.titleSlide.title: a deck or theme that hides its titles still
 * shows a title slide's, whose title is its message.
 */
export const TITLE_SLIDE_OWN_FIELDS = ['fontSize', 'color', 'hidden'] as const;
/** OPF 0.38: the fields that flow from design.title and design.subtitle to a title slide's title and subtitle. */
export const TITLE_SLIDE_FLOW_FIELDS = ['fontWeight', 'letterSpacing', 'caps', 'align', 'rule'] as const;
/**
 * OPF 0.38 (FR-18): the fields of a layout record's design.title and design.subtitle (and design.titleSlide's) that are a default: any value the
 * author writes on the slide, the deck or the theme replaces the record's, so a deck has one rule and a record's accent bar gives way to it
 * ("none" removes it). The one exception to "the layout record beats the deck and the theme"; every other field keeps that order.
 */
export const RECORD_DEFAULT_FIELDS = ['rule'] as const;
/** OPF 0.38: the kinds of slide a layout record names with `type`, in PowerPoint's words; `content` is the default. */
export const LAYOUT_TYPES = ['title', 'section', 'titleOnly', 'content'] as const;
export type LayoutType = typeof LAYOUT_TYPES[number];
/**
 * OPF 0.38: the kind of slide a layout record makes, its `type` (`content` when it says none or a value the schema does not allow). The
 * gallery's covers and closing say `title`, its sections `section`, its statement `titleOnly`; a copy keeps the type and a deck's own record
 * says its own. No name list and no content test decide it (a slide without a layout and without body content is `titleOnly`: composeSlide).
 */
export const layoutType = (layout: unknown): LayoutType => {
  const type = object(layout).type;
  return (LAYOUT_TYPES as readonly unknown[]).includes(type) ? type as LayoutType : 'content';
};
/**
 * OPF 0.38: whether a layout is a title slide's: its record's type is `title` (a cover, a closing) or `section` (a divider). A title slide is a
 * slide whose title is its message; design.titleSlide styles its title and subtitle. A `titleOnly` slide (a statement) is no title slide.
 */
export const isTitleSlideLayout = (layout: unknown): boolean => { const type = layoutType(layout); return type === 'title' || type === 'section'; };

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
  /** OPF 0.40: the corner radius, in reference pixels, of a picture block that sets no shape of its own. */
  imageRadius?: number;
  /** The list marker as written: a type, or FR-12's object form (read it with listBulletStyle). */
  listBullet?: ListBulletType | ListBulletObject;
  /** LH-08: how list entries are arranged: stacked (`stack`) or as ruled rows (`rows`). Absent: automatic (rows for a list of short labels with descriptions). */
  listStyle?: 'stack' | 'rows';
  /** opf#1957: how a diagram drawn from a list fills its nodes (design.list.nodeStyle). Absent: each diagram's own look (filled for most). */
  nodeStyle?: NodeStyle;
  /** opf#1958: the look of a timeline that does not set its own (design.timeline.style, marker, bleed). */
  timelineStyle?: TimelineStyle;
  timelineMarker?: TimelineMarkerKind;
  timelineBleed?: boolean;
  /** A layout template drawn mirrored: each row's cells and the column sizes reversed (OPF 0.19). Logical, so a right-to-left deck mirrors on top. */
  mirror?: boolean;
  /**
   * OPF 0.38: the slide title's effective look and place, each field resolved on its own (resolveDesignHints): on a title slide design.titleSlide.title's
   * field before design.title's on each level, and its fontSize from design.titleSlide.title only. Absent when no level sets any field.
   */
  title?: TitleStyle;
  /** OPF 0.38: the subtitle's effective look (design.subtitle; on a title slide design.titleSlide.subtitle first, as for the title), each field on its own. Absent when no level sets any field. */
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
  /**
   * OPF 0.38 (FR-18): the look of the header and the footer text (design.header, design.footer: fontSize, fontWeight, color, letterSpacing,
   * caps), each field resolved on its own. Absent when no level sets any field, so the engine default applies (layoutFurniture).
   */
  header?: HeaderFooterStyle;
  footer?: HeaderFooterStyle;
  /** OPF 0.38: whether the slide is a title slide (its layout record's type is `title` or `section`), so design.titleSlide styles its title and subtitle. */
  titleSlide?: boolean;
  /**
   * OPF 0.38: whether the slide is a heading that stands alone but is no title slide (its layout record's type is `titleOnly`, or it has no layout
   * and no body content): the deck's and the theme's design.title.fontSize do not reach its title, so it keeps the engine's grown size.
   */
  titleOnly?: boolean;
}

/** A style field's name in `sources` and `paths`: `title.align`, `subtitle.fontSize`, `tag.color`. */
export type StyleField = `${'title' | 'subtitle' | 'tag' | 'card' | 'header' | 'footer'}.${string}`;
/** The types of a list marker (design.list.bullet). */
export const LIST_BULLET_TYPES = ['character', 'image', 'none'] as const;
export type ListBulletType = typeof LIST_BULLET_TYPES[number];
/** FR-12: design.list.bullet's object form, a styled character bullet: its character, ColorRef and size (a multiple of the text size). */
export interface ListBulletObject { character?: string; color?: unknown; size?: number }
/** FR-12: a list marker with its type (`character` for the object form). */
export interface ListBulletStyle { type: ListBulletType; character?: string; color?: unknown; size?: number }
/** The least and largest bullet size (design.list.bullet's size), as multiples of the entry's text size. */
export const LIST_BULLET_SIZE = { min: .25, max: 4 } as const;
const bulletCharacter = (value: unknown): value is string => typeof value === 'string' && [...value].length === 1 && /\S/u.test(value);
/**
 * FR-12, OPF 0.38: design.icon, the default look of the icons (color, size, chip), field by field (the one cascade of the design keys,
 * 2026-12-16): the levels that write one, the nearest first: the slide's design, the slide's layout record's design, the deck's design,
 * then the theme's; each with the path it was read at. A value that is not an object is skipped. composeSlide's chipAt merges them field by
 * field (mergeIconChips) under the `icon` of an entry or a metric and of the lists and groups around it.
 */
export function designIconLevels(options: { slide?: unknown; layout?: unknown; presentation?: unknown; theme?: unknown; slideIndex?: number }): [unknown, string][] {
  const index = options.slideIndex ?? 0, slideDesign = object(object(options.slide).design);
  const levels: [unknown, string][] = [
    [slideDesign.icon, `slides.${index}.design.icon`],
    [object(object(options.layout).design).icon, `slides.${index}.layout`],
    [object(object(options.presentation).design).icon, 'design.icon'],
    [object(object(options.theme).design).icon, slideDesign.theme !== undefined ? `slides.${index}.design.theme` : 'design.theme'],
  ];
  return levels.filter(([value]) => value !== null && typeof value === 'object' && !Array.isArray(value));
}
/** OPF 0.40: the levels of design.table, the nearest first: the slide's design, the layout record's, the deck's, the theme's (resolveTableLook). */
export function designTableLevels(options: { slide?: unknown; layout?: unknown; presentation?: unknown; theme?: unknown }): unknown[] {
  return [options.slide, options.layout, options.presentation, options.theme].map(level => object(object(level).design).table).filter(value => value !== undefined);
}
/** FR-12: whether a value is a design.list.bullet the schema accepts (a type, or the object form with valid fields). */
export function isListBullet(value: unknown): value is ListBulletType | ListBulletObject {
  if (typeof value === 'string') return (LIST_BULLET_TYPES as readonly string[]).includes(value);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const own = value as Record<string, unknown>, keys = Object.keys(own);
  if (!keys.length || keys.some(key => !['character', 'color', 'size'].includes(key))) return false;
  if (own.character !== undefined && !bulletCharacter(own.character)) return false;
  if (own.size !== undefined && !(typeof own.size === 'number' && own.size >= LIST_BULLET_SIZE.min && own.size <= LIST_BULLET_SIZE.max)) return false;
  return own.color === undefined || typeof own.color === 'string' || (typeof own.color === 'object' && own.color !== null && !Array.isArray(own.color));
}
/** FR-12: the effective list marker of a design.list.bullet value (string or object), or undefined for a value the schema rejects. */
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
   * read from: `slides.N.design.titleSlide.title.fontSize`, `design.title.align`.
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
  /** The kind of slide; default: its layout record's type (layoutType). `title` and `section` are title slides. */
  type?: LayoutType;
}

const ALIGNMENTS = ['start', 'center', 'end'];
/** The largest corner radius of a card or a picture, in reference pixels (the schema's SurfaceRadius). */
const SURFACE_RADIUS_MAX = 200;
const VALUES: { [K in DesignHintKey]: readonly unknown[] | 'boolean' | ((value: unknown) => boolean) } = {
  align: ALIGNMENTS, surface: DESIGN_SURFACES, imageFit: ['cover', 'contain', 'stretch', 'auto'], imageRadius: value => finite(value) && value >= 0 && value <= SURFACE_RADIUS_MAX, listBullet: isListBullet, listStyle: ['stack', 'rows'], nodeStyle: NODE_STYLES, timelineStyle: TIMELINE_STYLES, timelineMarker: TIMELINE_MARKERS, timelineBleed: 'boolean', mirror: 'boolean',
};
const themeKeys: ReadonlySet<string> = new Set(THEME_DESIGN_KEYS);
/** A value the schema allows for the key; anything else is skipped, so the next level answers. */
const accepts = (key: DesignHintKey, value: unknown) => { const allowed = VALUES[key]; return allowed === 'boolean' ? typeof value === 'boolean' : typeof allowed === 'function' ? allowed(value) : allowed.includes(value); };

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
/** A value the schema allows for a field of a style object (`tag`, `header` and `footer` take no `auto` size, align or rule; only `title` takes position, width and hidden); anything else is skipped. */
export function styleValueAllowed(owner: StyleObject, key: string, value: unknown): boolean {
  switch (key) {
    case 'fontSize': return (owner !== 'tag' && owner !== 'header' && owner !== 'footer' && value === 'auto') || (finite(value) && value > 0 && value <= TITLE_SIZE_MAX);
    case 'fontWeight': return Number.isInteger(value) && (value as number) >= 100 && (value as number) <= 900 && (value as number) % 100 === 0;
    case 'color': return (typeof value === 'string' && value !== '') || (!!value && typeof value === 'object' && !Array.isArray(value));
    case 'letterSpacing': return finite(value) && value >= -0.1 && value <= 0.5;
    case 'caps': return value === 'all' || value === 'small' || value === 'none';
    case 'align': return owner !== 'tag' && owner !== 'header' && owner !== 'footer' && ALIGNMENTS.includes(value as string);
    case 'position': return owner === 'title' && (TITLE_POSITIONS as readonly unknown[]).includes(value);
    case 'width': return owner === 'title' && finite(value) && value >= TITLE_WIDTH.min && value <= TITLE_WIDTH.max;
    case 'hidden': return owner === 'title' && typeof value === 'boolean';
    case 'rule': return owner !== 'tag' && owner !== 'header' && owner !== 'footer' && isTitleRule(value);
    // OPF 0.38: the tag's chip (the schema's Chip): "none", or an object, its shape a preset, its colors as given.
    case 'chip': return owner === 'tag' && (value === 'none' || (!!value && typeof value === 'object' && !Array.isArray(value) && ((value as { shape?: unknown }).shape === undefined || isShapeName((value as { shape?: unknown }).shape))));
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
 * On a title slide (`titleSlide`) each level's design.titleSlide.title field comes before its design.title field (design.titleSlide.subtitle before
 * design.subtitle), so a slide's own title.fontWeight beats a deck's titleSlide.title.fontWeight; fontSize, color and hidden (TITLE_SLIDE_OWN_FIELDS) are read
 * from design.titleSlide only on the deck's and the theme's level: the slide's own design.title and its layout record's apply on the title slide. A layout record's rule (RECORD_DEFAULT_FIELDS) is read last, after the theme's: it is a default.
 * On a `titleOnly` slide the title takes design.title alone and skips the deck's and the theme's fontSize and hidden (design.titleSlide never reaches it).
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
    // The host's values are hints already (its own names); every design object writes the key at its path (design.list.bullet).
    const at = designHintPath(key), own = designHintValue(slide, key), record = designHintValue(layout, key), outer = designHintValue(deck, key), house = designHintValue(theme, key);
    if (accepts(key, own)) set(key, own, 'slide', `slides.${index}.design.${at}`);
    else if (accepts(key, record)) set(key, record, 'layout', `slides.${index}.layout`);
    else if (accepts(key, host[key])) set(key, host[key], 'deck', `design.${at}`);
    else if (accepts(key, outer)) set(key, outer, 'deck', `design.${at}`);
    else if (themeKeys.has(key) && accepts(key, house)) set(key, house, 'theme', themePath);
  }
  // FR-12: the object form of listBullet resolves field by field (the one cascade of the design keys, 2026-12-16): a farther level's
  // object fills the fields a nearer one leaves out, down to the first level that writes the string form, which sets the type whole.
  if (result.listBullet !== undefined && typeof result.listBullet === 'object') {
    const merged: ListBulletObject = {};
    for (const value of [designHintValue(slide, 'listBullet'), designHintValue(layout, 'listBullet'), host.listBullet, designHintValue(deck, 'listBullet'), designHintValue(theme, 'listBullet')]) {
      if (!accepts('listBullet', value)) continue;
      if (typeof value === 'string') break;
      for (const [field, own] of Object.entries(value as ListBulletObject)) if (own !== undefined && !(field in merged)) (merged as Record<string, unknown>)[field] = own;
    }
    result.listBullet = merged;
  }
  const type = options.type ?? layoutType(options.layout);
  const titleSlide = type === 'title' || type === 'section', titleOnly = type === 'titleOnly';
  if (titleSlide) result.titleSlide = true;
  if (titleOnly) result.titleOnly = true;
  // The levels of the style objects, nearest first, each with the path a value read from it names.
  const levels: { design: Record<string, unknown>; source: DesignHintSource; at: (name: string, key: string) => string }[] = [
    { design: slide, source: 'slide', at: (name, key) => `slides.${index}.design.${name}.${key}` },
    { design: layout, source: 'layout', at: () => `slides.${index}.layout` },
    { design: host, source: 'deck', at: (name, key) => `design.${name}.${key}` },
    { design: deck, source: 'deck', at: (name, key) => `design.${name}.${key}` },
    { design: theme, source: 'theme', at: () => themePath },
  ];
  const styleAt = (design: Record<string, unknown>, owner: StyleObject) => owner.startsWith('titleSlide.') ? object(object(design.titleSlide)[owner.slice('titleSlide.'.length)]) : object(design[owner]);
  // FR-18: a layout record's rule is a default (RECORD_DEFAULT_FIELDS): the record's level is read after the theme's.
  const defaultLevels = [...levels.filter(level => level.source !== 'layout'), ...levels.filter(level => level.source === 'layout')];
  const resolveStyle = (target: 'title' | 'subtitle' | 'tag' | 'header' | 'footer', keys: readonly string[], owners: readonly StyleObject[]) => {
    const style: Record<string, unknown> = {};
    for (const key of keys) {
      // A title slide's size and color are its own (TITLE_SLIDE_OWN_FIELDS): the deck's and the theme's design.title.fontSize and .color do not
      // reach it; the slide's own and its layout record's do.
      const own = owners.length > 1 && (TITLE_SLIDE_OWN_FIELDS as readonly string[]).includes(key);
      // A titleOnly slide's title keeps the engine's grown size: the deck's and the theme's design.title.fontSize do not reach it.
      // Nor does their design.title.hidden: a title that stands alone is what the slide says.
      const grown = titleOnly && target === 'title' && (key === 'fontSize' || key === 'hidden');
      const order = (RECORD_DEFAULT_FIELDS as readonly string[]).includes(key) ? defaultLevels : levels;
      // OPF 0.38 (A7): a rule and the tag's chip merge field by field over the levels (mergeLevels); every other field is one value.
      if (key === 'rule' || key === 'chip') {
        const found: { value: unknown; source: DesignHintSource; path: string }[] = [];
        for (const level of order) for (const owner of owners) {
          const value = styleAt(level.design, owner)[key];
          if (value !== undefined && styleValueAllowed(owner, key, value)) found.push({ value, source: level.source, path: level.at(owner, key) });
        }
        const merge = (values: unknown[]) => key === 'rule' ? mergeTitleRules(values) : mergeChips(values);
        let merged = merge(found.map(entry => entry.value));
        if (merged === undefined) continue;
        // What the nearest level writes alone, as written (its short form kept), where no farther level adds a field.
        if (JSON.stringify(merge([found[0]!.value])) === JSON.stringify(merged)) merged = found[0]!.value as typeof merged;
        style[key] = merged;
        const field = `${target}.${key}` as StyleField;
        // A rule's source is the level that says where it stands (its position, or 'none'): a layout record's position keeps LH-130's guard.
        const decides = (key === 'rule' && found.find(entry => typeof entry.value === 'string' || (entry.value as Record<string, unknown>).position !== undefined)) || found[0]!;
        result.sources[field] = decides.source;
        result.paths[field] = decides.path;
        // The tag chip's fields, each with the level it came from (design precedence compares them one by one).
        if (key === 'chip' && merged !== 'none') for (const name of Object.keys(merged)) {
          const from = found.find(entry => entry.value !== null && typeof entry.value === 'object' && (entry.value as Record<string, unknown>)[name] !== undefined);
          if (!from) continue;
          (result.sources as Record<string, DesignHintSource>)[`${field}.${name}`] = from.source;
          (result.paths as Record<string, string>)[`${field}.${name}`] = from.source === 'slide' || from.source === 'deck' ? `${from.path}.${name}` : from.path;
        }
        continue;
      }
      search: for (const level of order) for (const owner of (own || grown) && (level.source === 'deck' || level.source === 'theme') ? owners.slice(0, own ? 1 : 0) : owners) {
        const value = styleAt(level.design, owner)[key];
        if (value === undefined || !styleValueAllowed(owner, key, value)) continue;
        // opf#1961: a theme that sets its titles beside the body means its content slides; a title slide's heading stays on its own.
        if (key === 'position' && level.source === 'theme' && titleSlide) continue;
        style[key] = value;
        const field = `${target}.${key}` as StyleField;
        result.sources[field] = level.source;
        result.paths[field] = level.at(owner, key);
        break search;
      }
    }
    if (Object.keys(style).length) (result as unknown as Record<string, unknown>)[target] = style;
  };
  resolveStyle('title', TITLE_STYLE_KEYS, titleSlide ? ['titleSlide.title', 'title'] : ['title']);
  resolveStyle('subtitle', SUBTITLE_STYLE_KEYS, titleSlide ? ['titleSlide.subtitle', 'subtitle'] : ['subtitle']);
  resolveStyle('tag', TAG_STYLE_KEYS, ['tag']);
  // FR-14: design.card, field by field in the same order (padding side by side, the corner as one decision).
  const card = resolveCardStyle(levels.map(level => level.design.card), (key, at) => {
    const level = levels[at]!, field = `card.${key}` as StyleField;
    result.sources[field] = level.source;
    result.paths[field] = level.at('card', key);
  });
  if (card) result.card = card;
  // FR-18: design.header and design.footer hold zones and text fields side by side; only the text fields resolve here (a "none" header or
  // footer is no object and sets none). resolveFurnitureContent handles visibility and zones.
  resolveStyle('header', HEADER_FOOTER_STYLE_KEYS, ['header']);
  resolveStyle('footer', HEADER_FOOTER_STYLE_KEYS, ['footer']);
  return result;
}

/**
 * OPF 0.38 (A7): the tag's chip the levels resolve to, nearest first, field by field. "none" switches it off where no nearer level has set
 * its shape: a nearer level draws one again only by setting `shape`. `{}` at the nearest level that writes one is the default chip.
 */
export function mergeChips(levels: readonly unknown[]): TagChip | 'none' | undefined {
  const merged: Record<string, unknown> = {};
  let any = false;
  for (const value of levels) {
    if (value === 'none') return merged.shape === undefined ? 'none' : merged as TagChip;
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    any = true;
    for (const [field, own] of Object.entries(value)) if (own !== undefined && !(field in merged)) merged[field] = own;
  }
  return any ? merged as TagChip : undefined;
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
