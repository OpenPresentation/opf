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
import { DESIGN_HINT_KEYS, FLAT_TITLE_KEYS, isOpenerLayout, resolveDesignHints } from "./design-hints.js";
import { type CatalogOptions, resolveReference } from "./catalog-refs.js";
import { layoutDefault, slideTheme } from "./title-keys.js";

/** The keys whose winner the 0.38 order changes: every shared design key, and the title's align and position (dotted: style object and field). */
export const PRECEDENCE_KEYS: readonly string[] = Object.freeze([...DESIGN_HINT_KEYS, "title.align", "title.position"]);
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
 * that never shipped, and FR-14's contentBox (0.38: surface). contentAlignment joins them once FR-17 renames it (it is then no longer a
 * design key of this version). Not every key of renamed-keys.ts: a later version may bring one of those names back (FR-15's cell verticalAlign).
 */
const MARKER_DESIGN_KEYS: readonly string[] = Object.freeze(["titleAlignment", "titlePosition", "displayTitle", "titleSize", "titleRule", "contentBox"]);
/** FR-15 sets this when a layout region's anchor stops being a string: a string region anchor is then a 0.37 key. */
const STRING_REGION_ANCHOR_REMOVED = false;

/** Whether a document carries a key only OPF 0.37 or earlier wrote (the explicit lists above), so it was written for 0.37 or earlier. */
export function legacyMarkers(document: unknown): boolean {
  const renamedAlign = !(DESIGN_HINT_KEYS as readonly string[]).includes("contentAlignment");
  const walk = (value: unknown, segments: string[], depth: number): boolean => {
    if (depth > 48 || value === null || typeof value !== "object") return false;
    if (Array.isArray(value)) return value.some((item, index) => walk(item, [...segments, String(index)], depth + 1));
    for (const [key, child] of Object.entries(value)) {
      if (key === "extensions" || key === "datasets") continue;
      if (segments.at(-1) === "design" && (MARKER_DESIGN_KEYS.includes(key) || (renamedAlign && key === "contentAlignment"))) return true;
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

/** Whether `fix` keeps a deck's 0.37 values: `writtenFor` names a version up to 0.37, or the deck carries a 0.37 key. Throws on a version it cannot read. */
export function keepsLegacyOrder(document: unknown, writtenFor: string | undefined): boolean {
  if (writtenFor === undefined) return legacyMarkers(document);
  const match = /^0\.(\d+)(?:\.\d+)?$/.exec(writtenFor);
  if (!match) throw new TypeError(`fix: writtenFor must be an OPF version such as "0.37" (got ${JSON.stringify(writtenFor)}).`);
  return Number(match[1]) <= 37 || legacyMarkers(document);
}

/** A design as the order reads it: its keys with a 0.37 spelling read as the current key, and the flat title keys read into design.title. */
function designOf(owner: unknown, layout = false): Record<string, unknown> {
  const design: Record<string, unknown> = isRecord(owner) && isRecord(owner.design) ? { ...owner.design } : {};
  for (const [key, { old, value }] of Object.entries(OLD_SPELLING))
    if (PRECEDENCE_KEYS.includes(key) && design[key] === undefined && design[old] !== undefined) design[key] = value ? value(design[old]) : design[old];
  const title: Record<string, unknown> = isRecord(design.title) ? { ...design.title } : {};
  for (const [flat, field] of Object.entries(FLAT_TITLE_KEYS)) {
    const value = design[flat];
    // A layout record's titleAlignment "start" was the engine default at the lowest level; 0.38 removes it (title-keys.ts layoutDefault).
    if (value !== undefined && title[field] === undefined && !layoutDefault(flat, value, layout)) title[field] = value;
  }
  if (Object.keys(title).length) design.title = title;
  return design;
}

/** A resolved value of a key (dotted for a style field). */
const resolvedValue = (resolved: unknown, key: string): unknown => {
  if (!isRecord(resolved)) return undefined;
  const dot = key.indexOf(".");
  if (dot < 0) return resolved[key];
  const style = resolved[key.slice(0, dot)];
  return isRecord(style) ? style[key.slice(dot + 1)] : undefined;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const resolve = (document: unknown, kind: "layouts" | "themes", reference: string, options: CatalogOptions) => {
  try { return resolveReference(document, kind, reference, options); } catch { return undefined; }
};

/** One deck or theme value that no longer reaches a slide: its layout record sets the key (`record`, its value). */
export interface DesignOverride { slide: number; key: string; value: unknown; from: "deck" | "theme"; theme?: string; layout: string; record: unknown }
/** One slide the order cannot decide offline: its layout or its theme does not resolve. `keys`: the values to keep (layout) or the record's (theme). */
export interface UnresolvedDesign { slide: number; kind: "layout" | "theme"; reference: string; keys: Record<string, unknown> }

/** For one slide: the deck and theme values its layout record now overrides, or why it cannot be decided. */
export function slidePrecedence(document: unknown, index: number, options: CatalogOptions = {}): { overrides: DesignOverride[] } | { unresolved: UnresolvedDesign } | undefined {
  const deck = isRecord(document) ? document : {}, slides = Array.isArray(deck.slides) ? deck.slides : [], slide = slides[index];
  if (!isRecord(slide) || typeof slide.layout !== "string") return undefined;
  const own = designOf(slide), deckDesign = designOf(deck), keys = PRECEDENCE_KEYS.filter((key) => resolvedValue(own, key) === undefined);
  if (!keys.length) return undefined;
  const themeReference = own.theme ?? deckDesign.theme, theme = typeof themeReference === "string" ? slideTheme(document, slide, options) : undefined;
  const themeDesign = theme ? designOf(theme.record) : {};
  const layout = resolve(document, "layouts", slide.layout, options), opener = layout ? isOpenerLayout(layout.record) : false;
  const above = resolveDesignHints({ slide: { design: own }, presentation: { design: deckDesign }, theme: { design: themeDesign }, opener });
  if (!layout) {
    const kept = Object.fromEntries(keys.filter((key) => resolvedValue(above, key) !== undefined).map((key) => [key, resolvedValue(above, key)]));
    return Object.keys(kept).length ? { unresolved: { slide: index, kind: "layout", reference: slide.layout, keys: kept } } : undefined;
  }
  const record = designOf(layout.record, true);
  const now = resolveDesignHints({ slide: { design: own }, layout: { design: record }, presentation: { design: deckDesign }, theme: { design: themeDesign }, opener });
  const recordOnly = resolveDesignHints({ layout: { design: record }, opener });
  // A theme that does not resolve might have set what the record sets (until 0.37 the theme beat the record); the deck's value beat both.
  if (typeof themeReference === "string" && !theme) {
    const open = keys.filter((key) => resolvedValue(recordOnly, key) !== undefined && resolvedValue(deckDesign, key) === undefined);
    if (open.length) return { unresolved: { slide: index, kind: "theme", reference: themeReference, keys: Object.fromEntries(open.map((key) => [key, resolvedValue(recordOnly, key)])) } };
  }
  const overrides: DesignOverride[] = [];
  for (const key of keys) {
    const value = resolvedValue(above, key), from = (above.sources as Record<string, unknown>)[key];
    if (value === undefined || same(value, resolvedValue(now, key)) || (from !== "deck" && from !== "theme")) continue;
    overrides.push({ slide: index, key, value, from, ...(from === "theme" ? { theme: String(themeReference) } : {}), layout: slide.layout, record: resolvedValue(recordOnly, key) });
  }
  return overrides.length ? { overrides } : undefined;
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
    const dot = key.indexOf(".");
    if (dot < 0) nested[key] = value;
    else nested[key.slice(0, dot)] = { ...(isRecord(nested[key.slice(0, dot)]) ? (nested[key.slice(0, dot)] as Record<string, unknown>) : {}), [key.slice(dot + 1)]: value };
  }
  if (!design) return [{ op: "add", path: pointerOf(at), value: nested }];
  return Object.entries(nested).flatMap(([key, value]): JsonPatchOperation[] => isRecord(value) && isRecord(design[key])
    ? Object.entries(value).map(([field, inner]) => ({ op: "add", path: pointerOf([...at, key, field]), value: inner }))
    : [{ op: "add", path: pointerOf([...at, key]), value }]);
}

/** The keys of an undecided slide as the JSON to add to its design. */
export function precedenceJson(keys: Record<string, unknown>): string {
  const [operation] = keepOperations({ slides: [{}] }, 0, keys);
  return JSON.stringify({ design: operation && "value" in operation ? operation.value : {} });
}
