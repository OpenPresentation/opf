/**
 * OPF 0.38: one order for every shared design key (slide, layout record, deck, theme). Until 0.37 a deck's and a theme's value of
 * contentAlignment (0.38: align, FR-17), contentBox (0.38: surface, FR-14), imageFit, listBullet, listStyle, mirror, titleAlignment (0.38: design.title.align) and
 * titlePosition (design.title.position) beat the layout record (slide > deck > theme > record); from 0.38 the record beats them. This
 * module finds, for each slide, the deck or theme values that no longer reach it because its layout record sets the key, and writes the
 * slide override that keeps the deck's value: the one keep mechanism, for the plain keys and the two title fields alike.
 *
 * Validation always reports such a value (opf/design-precedence, info, once per deck key), with a fix that is not marked safe: a deck
 * written for 0.38 may want the record's value. `fix` writes the overrides by itself only for a deck written for 0.37 or earlier: when it
 * carries a key only 0.37 could write (legacyMarkers, an explicit list), or when the caller says so (FixOptions.writtenFor "0.37",
 * `opf fix --written-for 0.37`); a document carries no version, so nothing else tells the two apart. A slide whose layout or theme does
 * not resolve is not guessed: under the same gate validation reports it and `fix` lists it in `manual`. Internal module.
 */
import type { JsonPatchOperation } from "./generated/types/finding.js";
import { isRecord, pointerOf } from "./finding-text-util.js";
import { CARD_STYLE_KEYS, DESIGN_HINT_KEYS, designHintPath, FLAT_TITLE_KEYS, layoutType, MOVED_DESIGN_KEYS, resolveDesignHints, resolveFurnitureContent, SUBTITLE_STYLE_KEYS, TAG_STYLE_KEYS, TITLE_STYLE_KEYS } from "./design-hints.js";
import { shapeNameOf } from "./block-settings.js";
import { layoutVariantApplies } from "./color.js";
import { type CatalogOptions, resolveReference } from "./catalog-refs.js";
import { layoutDefault, slideTheme } from "./title-keys.js";

/** The fields of design.tag.chip (a Chip, "none" or an object), compared field by field on a slide. */
const CHIP_FIELDS = ["shape", "fill", "color"] as const;
const styleKeys = (owner: string, keys: readonly string[], chipFields = false) => keys.flatMap((key) => (key === "chip" && chipFields ? CHIP_FIELDS.map((field) => `${owner}.chip.${field}`) : [`${owner}.${key}`]));
/** design.advance and design.transition (opf#1865), each with the field its string form sets; their fields resolve each on its own. */
const PLAYBACK_KEYS = { advance: "on", transition: "type" } as const;
/** Whether a dotted key is one of PRECEDENCE_KEYS or a field of one (a chip's `tag.chip.fill`). */
const precedenceKey = (key: string) => PRECEDENCE_KEYS.some((known) => key === known || key.startsWith(`${known}.`));
/**
 * Every design key a layout record and a deck can both set (dotted down to a style field), which resolves slide, layout record, deck,
 * theme: the shared keys, the variant, header and footer visibility, FR-12's design.icon, and each field of design.title, design.subtitle, design.titleSlide.{title, subtitle}
 * design.tag (its chip one key, compared field by field) and FR-14's design.card and 0.40's design.table (one key, compared field by field). test/precedence-keys.test.mjs derives the same set from the two schemas. Validation reports a deck or theme value
 * a record beats for any of them (opf/design-precedence, info).
 */
export const PRECEDENCE_KEYS: readonly string[] = Object.freeze([
  ...DESIGN_HINT_KEYS.map(designHintPath), "variant", "header", "footer", "decoration", "icon.color", "icon.size", "icon.chip", ...styleKeys("title", TITLE_STYLE_KEYS), ...styleKeys("subtitle", SUBTITLE_STYLE_KEYS),
  ...styleKeys("titleSlide.title", TITLE_STYLE_KEYS.filter((key) => key !== "position" && key !== "width" && key !== "hidden")), ...styleKeys("titleSlide.subtitle", SUBTITLE_STYLE_KEYS), ...styleKeys("tag", TAG_STYLE_KEYS),
  ...styleKeys("card", CARD_STYLE_KEYS.filter((key) => key !== "adjust")), "advance", "transition", "table",
]);
/**
 * The keys whose winner the 0.38 order changed against 0.37 (slide > deck > theme > record then): the shared keys and the title's align and
 * position. Only these are kept by `fix` for a deck written for 0.37; 0.37 had no deck value of the other keys a record could beat (the
 * title style objects are 0.38's), and a record's variant already beat the deck's (LH-01).
 */
export const LEGACY_PRECEDENCE_KEYS: readonly string[] = Object.freeze([...DESIGN_HINT_KEYS.map(designHintPath), "title.align", "title.position"]);
/** A design key (`list.bullet`) as the resolved hints name it (listBullet); a style field is the same in both. */
const hintField = (key: string): string => DESIGN_HINT_KEYS.find((hint) => designHintPath(hint) === key) ?? key;
/** A resolved hint (listBullet) as a design writes it (`list.bullet`); a style field is the same in both. */
const designKey = (field: string): string => (DESIGN_HINT_KEYS as readonly string[]).includes(field) ? designHintPath(field as (typeof DESIGN_HINT_KEYS)[number]) : field;
/**
 * 0.37's spelling of a key 0.38 renamed, read where the current spelling is absent: FR-17's align was contentAlignment, FR-14's surface was
 * contentBox (true is "card", false "none", as renamed-keys.ts maps it).
 */
const OLD_SPELLING: Readonly<Record<string, { old: string; value?: (old: unknown) => unknown }>> = Object.freeze({
  align: { old: "contentAlignment" },
  surface: { old: "contentBox", value: (old: unknown) => (old === true ? "card" : old === false ? "none" : undefined) },
});

/**
 * The keys only a deck written for OPF 0.37 or earlier carries under a `design`: the released flat title keys, and the 0.38 prototypes
 * that never shipped, FR-14's contentBox (0.38: surface) and FR-17's contentAlignment (0.38: align). Not every key of renamed-keys.ts: a
 * later version may bring one of those names back (FR-15's cell verticalAlign).
 */
const MARKER_DESIGN_KEYS: readonly string[] = Object.freeze(["titleAlignment", "titlePosition", "displayTitle", "titleSize", "titleRule", "contentBox", "contentAlignment"]);
/** FR-15 sets this when a layout region's anchor stops being a string: a string region anchor is then a 0.37 key. */
const STRING_REGION_ANCHOR_REMOVED = false;

/** Whether a document carries a key only OPF 0.37 or earlier wrote (the explicit lists above), so it was written for 0.37 or earlier. */
export function legacyMarkers(document: unknown): boolean {
  const walk = (value: unknown, segments: string[], depth: number): boolean => {
    if (depth > 48 || value === null || typeof value !== "object") return false;
    if (Array.isArray(value)) return value.some((item, index) => walk(item, [...segments, String(index)], depth + 1));
    for (const [key, child] of Object.entries(value)) {
      if (key === "extensions" || key === "datasets") continue;
      if (segments.at(-1) === "design" && MARKER_DESIGN_KEYS.includes(key)) return true;
      // FR-13's working name of letterSpacing, on a run, a block default or design.tag.
      if (key === "tracking") return true;
      // A block's or group's 0.37 emphasis (FR-14: surface), always a boolean.
      if (key === "emphasis" && typeof child === "boolean" && segments.at(-1) !== "design") return true;
      if (segments.at(-2) === "regions" && ((key === "rule" && typeof child === "boolean") || (STRING_REGION_ANCHOR_REMOVED && key === "anchor" && typeof child === "string"))) return true;
      if (walk(child, [...segments, key], depth + 1)) return true;
    }
    return false;
  };
  return walk(document, [], 0);
}

/** The minor version of a `writtenFor` such as "0.37" or "0.37.1". Throws on a version it cannot read. */
export function writtenForMinor(writtenFor: string): number {
  const match = /^0\.(\d+)(?:\.\d+)?$/.exec(writtenFor);
  if (!match) throw new TypeError(`fix: writtenFor must be an OPF version such as "0.37" (got ${JSON.stringify(writtenFor)}).`);
  return Number(match[1]);
}

/** Whether `fix` keeps a deck's 0.37 values: `writtenFor` names a version up to 0.37, or the deck carries a 0.37 key. Throws on a version it cannot read. */
export function keepsLegacyOrder(document: unknown, writtenFor: string | undefined): boolean {
  return writtenFor !== undefined && writtenForMinor(writtenFor) <= 37 || legacyMarkers(document);
}

/** A design as the order reads it: its keys with a 0.37 spelling read as the current key, and the flat title keys read into design.title. */
function designOf(owner: unknown, layout = false): Record<string, unknown> {
  const design: Record<string, unknown> = isRecord(owner) && isRecord(owner.design) ? { ...owner.design } : {};
  for (const [key, { old, value }] of Object.entries(OLD_SPELLING))
    if (PRECEDENCE_KEYS.includes(key) && design[key] === undefined && design[old] !== undefined) design[key] = value ? value(design[old]) : design[old];
  // Cleanup B: 0.37's flat listBullet (and the other moved keys) read at their 0.38 path, a value already there winning.
  for (const [old, [object, field]] of Object.entries(MOVED_DESIGN_KEYS)) {
    if (design[old] === undefined) continue;
    const target: Record<string, unknown> = isRecord(design[object]) ? { ...(design[object] as Record<string, unknown>) } : {};
    if (target[field] === undefined) target[field] = design[old];
    design[object] = target;
  }
  const title: Record<string, unknown> = isRecord(design.title) ? { ...design.title } : {};
  for (const [flat, field] of Object.entries(FLAT_TITLE_KEYS)) {
    const value = design[flat];
    // A layout record's titleAlignment "start" was the engine default at the lowest level; 0.38 removes it (title-keys.ts layoutDefault).
    if (value !== undefined && title[field] === undefined && !layoutDefault(flat, value, layout)) title[field] = value;
  }
  if (Object.keys(title).length) design.title = title;
  return design;
}

/** A value at a dotted key (a style field, or a chip field), undefined where a level is missing. */
const valueAt = (resolved: unknown, key: string): unknown => key.split(".").reduce<unknown>((value, segment) => (isRecord(value) ? value[segment] : undefined), resolved);
/** The same, with a card's outline as a document writes it: a shape name, or { name, adjust }. */
const resolvedValue = (resolved: unknown, key: string): unknown => {
  const value = valueAt(resolved, key);
  if (key !== "card.shape" || typeof value !== "string") return value;
  const adjust = valueAt(resolved, "card.adjust");
  return adjust === undefined ? shapeNameOf(value) : { name: shapeNameOf(value), adjust };
};
/** The resolved fields the order decides on a slide: the shared keys, then each field of the resolved title, subtitle and tag (the chip by field). */
const RESOLVED_FIELDS: readonly string[] = Object.freeze([...DESIGN_HINT_KEYS, ...styleKeys("title", TITLE_STYLE_KEYS), ...styleKeys("subtitle", SUBTITLE_STYLE_KEYS), ...styleKeys("tag", TAG_STYLE_KEYS, true), ...styleKeys("card", CARD_STYLE_KEYS.filter((key) => key !== "adjust"))]);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const resolve = (document: unknown, kind: "layouts" | "themes", reference: string, options: CatalogOptions) => {
  try { return resolveReference(document, kind, reference, options); } catch { return undefined; }
};

/**
 * One deck or theme value that no longer reaches a slide: its layout record sets the key (`record`, its value). `keep`: what the slide
 * writes to keep it (the key and value, or for a chip field the deck's whole chip, which resolves as one value).
 */
export interface DesignOverride { slide: number; key: string; value: unknown; from: "deck" | "theme"; theme?: string; layout: string; record: unknown; keep: Record<string, unknown> }
/** One slide the order cannot decide offline: its layout or its theme does not resolve. `keys`: the values to keep (layout) or the record's (theme). */
export interface UnresolvedDesign { slide: number; kind: "layout" | "theme"; reference: string; keys: Record<string, unknown> }

/** For one slide: the deck and theme values its layout record now overrides, or why it cannot be decided. */
export function slidePrecedence(document: unknown, index: number, options: CatalogOptions = {}): { overrides: DesignOverride[] } | { unresolved: UnresolvedDesign } | undefined {
  const deck = isRecord(document) ? document : {}, slides = Array.isArray(deck.slides) ? deck.slides : [], slide = slides[index];
  if (!isRecord(slide) || typeof slide.layout !== "string") return undefined;
  const own = designOf(slide), deckDesign = designOf(deck), keys = LEGACY_PRECEDENCE_KEYS.filter((key) => resolvedValue(own, key) === undefined);
  const themeReference = own.theme ?? deckDesign.theme, theme = typeof themeReference === "string" ? slideTheme(document, slide, options) : undefined;
  const themeDesign = theme ? designOf(theme.record) : {};
  const layout = resolve(document, "layouts", slide.layout, options), type = layout ? layoutType(layout.record) : undefined, titleSlide = type === "title" || type === "section";
  const above = resolveDesignHints({ slide: { design: own }, presentation: { design: deckDesign }, theme: { design: themeDesign }, type });
  if (!layout) {
    const kept = Object.fromEntries(keys.filter((key) => resolvedValue(above, hintField(key)) !== undefined).map((key) => [key, resolvedValue(above, hintField(key))]));
    return Object.keys(kept).length ? { unresolved: { slide: index, kind: "layout", reference: slide.layout, keys: kept } } : undefined;
  }
  const record = designOf(layout.record, true);
  const now = resolveDesignHints({ slide: { design: own }, layout: { design: record }, presentation: { design: deckDesign }, theme: { design: themeDesign }, type });
  const recordOnly = resolveDesignHints({ layout: { design: record }, type });
  // A theme that does not resolve might have set what the record sets (until 0.37 the theme beat the record); the deck's value beat both.
  if (typeof themeReference === "string" && !theme) {
    const open = keys.filter((key) => resolvedValue(recordOnly, hintField(key)) !== undefined && resolvedValue(deckDesign, key) === undefined);
    if (open.length) return { unresolved: { slide: index, kind: "theme", reference: themeReference, keys: Object.fromEntries(open.map((key) => [key, resolvedValue(recordOnly, hintField(key))])) } };
  }
  const overrides: DesignOverride[] = [];
  const sources = above.sources as Record<string, unknown>, paths = above.paths as Record<string, string>, layoutId = slide.layout;
  const push = (key: string, value: unknown, from: "deck" | "theme", recordValue: unknown, keep: Record<string, unknown> = { [key]: value }) =>
    overrides.push({ slide: index, key, value, from, ...(from === "theme" ? { theme: String(themeReference) } : {}), layout: layoutId, record: recordValue, keep });
  for (const field of RESOLVED_FIELDS) {
    // A chip resolves as one value: its source and path are the chip's.
    // OPF 0.38 (A7): a chip field names the level it came from; a chip resolved whole ("none") names the chip's.
    const chip = field.startsWith("tag.chip.") && sources[field] === undefined ? "tag.chip" : field, from = sources[chip], value = resolvedValue(above, field);
    if (value === undefined || same(value, resolvedValue(now, field)) || (from !== "deck" && from !== "theme")) continue;
    // design.card.padding resolves side by side: a record that adds sides the deck leaves out takes nothing from it.
    if (field === "card.padding" && paddingKept(value, resolvedValue(now, field))) continue;
    // A card's stroke and shadow objects merge field by field: a record that only adds fields takes nothing from the deck's.
    if ((field === "card.stroke" || field === "card.shadow") && fieldsKept(value, resolvedValue(now, field))) continue;
    // The deck key the value came from: on a title slide, design.titleSlide.title's field or design.title's (the path names it); a theme's alike.
    const style = field.split(".")[0]!;
    const titleSlideKey = titleSlide && (style === "title" || style === "subtitle") ? `titleSlide.${field}` : undefined;
    const key = from === "deck" ? paths[chip]!.replace(/^design\./, "") + field.slice(chip.length) : titleSlideKey && resolvedValue(themeDesign, titleSlideKey) !== undefined ? titleSlideKey : designKey(field);
    if (from === "deck" && !precedenceKey(key)) continue;
    const chipKey = key.slice(0, key.length - (field.length - chip.length));
    push(key, value, from, resolvedValue(recordOnly, field), chip === field ? { [key]: value } : { [chipKey]: resolvedValue(above, chip) });
  }
  // A layout can hide the deck's zones. Restore only the content so the slide keeps its own style.
  for (const kind of ["header", "footer"] as const) {
    const inherited = deckDesign[kind];
    if (!isRecord(inherited) || resolveFurnitureContent(own[kind], record[kind], inherited, themeDesign[kind]).source !== "layout") continue;
    const zones = Object.fromEntries(["start", "center", "end"].filter(zone => inherited[zone] !== undefined).map(zone => [zone, inherited[zone]]));
    if (Object.keys(zones).length) push(kind, zones, "deck", "none");
  }
  // The variant (LH-01): a record's variant decides the slide's ground when the slide sets neither a variant nor a background and the deck's
  // background is not fixed; it already beat the deck's and the theme's variant before 0.38, so only validation tells of it.
  const deckVariant = deckDesign.variant ?? themeDesign.variant;
  if (deckVariant !== undefined && record.variant !== undefined && !same(deckVariant, record.variant) && layoutVariantApplies(own, layout.record, deckDesign, themeDesign.background))
    push("variant", deckVariant, deckDesign.variant !== undefined ? "deck" : "theme", record.variant);
  // FR-12's design.icon resolves field by field (slide, record, deck, theme; designIconLevels), new in 0.38, so only validation tells of it:
  // the deck's (else the theme's) icon look loses a field where the record sets that field (its color, size, or a field of its chip) and the
  // slide does not, and loses its chip whole where the record writes "none" or the deck "none" under a record's chip.
  const outerIcon = deckDesign.icon !== undefined ? { value: deckDesign.icon, from: "deck" as const } : themeDesign.icon !== undefined ? { value: themeDesign.icon, from: "theme" as const } : undefined;
  if (outerIcon && record.icon !== undefined && own.icon === undefined && iconLoses(outerIcon.value, record.icon)) push("icon", outerIcon.value, outerIcon.from, record.icon);
  // OPF 0.40: design.table resolves field by field as design.icon does (a look written as a word is its `preset`).
  const outerTable = deckDesign.table ?? themeDesign.table, look = (value: unknown) => (typeof value === "string" ? { preset: value } : value);
  if (outerTable !== undefined && record.table !== undefined && own.table === undefined && tableLoses(look(outerTable), look(record.table))) push("table", outerTable, deckDesign.table !== undefined ? "deck" : "theme", record.table);
  // opf#1865: design.advance and design.transition are new in 0.39.0, so only validation tells of one that loses a field to the record's.
  for (const [key, short] of Object.entries(PLAYBACK_KEYS)) {
    const fields = (value: unknown): Record<string, unknown> => (typeof value === "string" ? { [short]: value } : isRecord(value) ? value : {});
    const outer = deckDesign[key] ?? themeDesign[key], mine = fields(own[key]), records = fields(record[key]);
    const lost = Object.entries(fields(outer)).some(([field, value]) => mine[field] === undefined && records[field] !== undefined && !same(records[field], value));
    if (lost && own[key] === undefined) push(key, outer, deckDesign[key] !== undefined ? "deck" : "theme", record[key]);
  }
  return overrides.length ? { overrides } : undefined;
}

/** Whether every side of a resolved card padding `outer` is still the side of `nearer` (a number is every side). */
function paddingKept(outer: unknown, nearer: unknown): boolean {
  const sides = (value: unknown): Record<string, unknown> => typeof value === "number" ? { top: value, bottom: value, start: value, end: value } : isRecord(value) ? value : {};
  const a = sides(outer), b = sides(nearer);
  return Object.entries(a).every(([side, size]) => b[side] === size);
}

/** Whether every field of a resolved card stroke or shadow object `outer` is still the field of `nearer`. */
function fieldsKept(outer: unknown, nearer: unknown): boolean {
  return isRecord(outer) && isRecord(nearer) && Object.entries(outer).every(([field, value]) => same(nearer[field], value));
}

/** Whether a deck's or theme's design.table loses a field to a layout record's: its preset, or a color of the header or the body. */
function tableLoses(outer: unknown, record: unknown): boolean {
  if (!isRecord(outer) || !isRecord(record)) return false;
  return Object.entries(outer).some(([field, value]) => isRecord(value) ? tableLoses(value, record[field]) : record[field] !== undefined && !same(record[field], value));
}

/** Whether a deck's or theme's design.icon loses a field (or its whole chip) to a layout record's (the record nearer, field by field). */
function iconLoses(outer: unknown, record: unknown): boolean {
  if (same(outer, record)) return false;
  if (!isRecord(outer) || !isRecord(record)) return false;
  const loses = (a: Record<string, unknown>, b: Record<string, unknown>) => Object.entries(a).some(([field, value]) => b[field] !== undefined && !same(b[field], value));
  const { chip: outerChip, ...outerLook } = outer, { chip: recordChip, ...recordLook } = record;
  if (loses(outerLook, recordLook)) return true;
  if (outerChip === undefined || recordChip === undefined || same(outerChip, recordChip)) return false;
  if (outerChip === "none" || recordChip === "none") return true;
  return isRecord(outerChip) && isRecord(recordChip) && loses(outerChip, recordChip);
}

/** Every override and every undecided slide of a deck. */
export function designPrecedence(document: unknown, options: CatalogOptions = {}): { overrides: DesignOverride[]; unresolved: UnresolvedDesign[] } {
  const overrides: DesignOverride[] = [], unresolved: UnresolvedDesign[] = [];
  const slides = isRecord(document) && Array.isArray(document.slides) ? document.slides : [];
  slides.forEach((_, index) => {
    const found = slidePrecedence(document, index, options);
    if (!found) return;
    if ("unresolved" in found) unresolved.push(found.unresolved);
    else overrides.push(...found.overrides);
  });
  return { overrides, unresolved };
}

/**
 * The operations that write `keys` (dotted for a style field) in slide `index`'s own design, as `document` stands: the design or the style
 * object created where it is missing. The slide sets none of the keys (they are the ones it inherits).
 */
export function keepOperations(document: unknown, index: number, keys: Record<string, unknown>): JsonPatchOperation[] {
  const slides = isRecord(document) && Array.isArray(document.slides) ? document.slides : [], slide = slides[index];
  const design = isRecord(slide) && isRecord(slide.design) ? slide.design : undefined, at = ["slides", String(index), "design"];
  const nested: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(keys)) {
    const segments = key.split("."), last = segments.pop()!;
    let level = nested;
    for (const segment of segments) {
      if (!isRecord(level[segment])) level[segment] = {};
      level = level[segment] as Record<string, unknown>;
    }
    level[last] = value;
  }
  if (!design) return [{ op: "add", path: pointerOf(at), value: nested }];
  // Into what the slide already has, an object at a time: a missing object is added whole.
  const into = (existing: Record<string, unknown>, values: Record<string, unknown>, path: string[]): JsonPatchOperation[] =>
    Object.entries(values).flatMap(([key, value]): JsonPatchOperation[] => isRecord(value) && isRecord(existing[key])
      ? into(existing[key] as Record<string, unknown>, value, [...path, key])
      : [{ op: "add", path: pointerOf([...path, key]), value }]);
  return into(design, nested, at);
}

/** The keys of an undecided slide as the JSON to add to its design. */
export function precedenceJson(keys: Record<string, unknown>): string {
  const [operation] = keepOperations({ slides: [{}] }, 0, keys);
  return JSON.stringify({ design: operation && "value" in operation ? operation.value : {} });
}
