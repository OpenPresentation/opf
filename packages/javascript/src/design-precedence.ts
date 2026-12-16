/**
 * OPF 0.38: the one order of the shared design keys (slide, layout record, deck, theme) as a legacy fix. Until 0.37 a deck's and a
 * theme's value of contentAlignment (0.38: align, FR-17), contentBox, imageFit, listBullet, listStyle and mirror beat the layout
 * record (slide > deck > theme > record); from 0.38 the record beats them. A 0.37 deck that set one of them on purpose would silently lose
 * it on a layout whose record sets the key itself, so `fix` keeps the 0.37 drawing: on each slide whose 0.37 value (the old order) differs
 * from the 0.38 one, it writes the old value in the slide's own design. A slide's own value is never changed, and nothing else is written.
 *
 * A deck written for 0.38 looks the same as a 0.37 one (no key tells them apart), so this runs only as the legacy fix: when the deck
 * still carries a key 0.38 removed or renamed (legacyMarkers: the flat title keys, a title region's boolean rule, a 0.36 key that 0.37
 * renamed, or 0.37's contentAlignment once FR-17 renamed it), or when the caller says so (FixOptions.legacy, `opf fix --legacy`). A slide
 * whose layout or theme does not resolve is not guessed: validation reports it (opf/design-precedence, info) and `fix` lists it in
 * `manual`. Internal module.
 */
import type { JsonPatchOperation } from "./generated/types/finding.js";
import { isRecord, pointerOf } from "./finding-text-util.js";
import { DESIGN_HINT_KEYS, FLAT_TITLE_KEYS, resolveDesignHints } from "./design-hints.js";
import { type CatalogOptions, resolveReference } from "./catalog-refs.js";
import { renamedKeyAt } from "./renamed-keys.js";
import { slideTheme } from "./title-keys.js";

/** The keys whose winner the 0.38 order changes: every shared design key of this version (contentAlignment or FR-17's align). */
export const PRECEDENCE_KEYS: readonly string[] = DESIGN_HINT_KEYS;
/** 0.37's spelling of a key 0.38 renamed (FR-17: align was contentAlignment), read where the current spelling is absent. */
const OLD_SPELLING: Readonly<Record<string, string>> = Object.freeze({ align: "contentAlignment" });

/** A design as the order reads it: its own keys, with a 0.37 spelling read as the current key. */
function designOf(owner: unknown): Record<string, unknown> {
  const design = isRecord(owner) && isRecord(owner.design) ? { ...owner.design } : {};
  for (const [key, old] of Object.entries(OLD_SPELLING)) if (PRECEDENCE_KEYS.includes(key) && design[key] === undefined && design[old] !== undefined) design[key] = design[old];
  return design;
}

/** Whether a document still carries a key 0.38 removed or renamed, so it was written for 0.37 or earlier. */
export function legacyMarkers(document: unknown): boolean {
  const renamedAlign = !PRECEDENCE_KEYS.includes("contentAlignment");
  const walk = (value: unknown, segments: string[], depth: number): boolean => {
    if (depth > 48 || value === null || typeof value !== "object") return false;
    if (Array.isArray(value)) return value.some((item, index) => walk(item, [...segments, String(index)], depth + 1));
    for (const [key, child] of Object.entries(value)) {
      if (key === "extensions" || key === "datasets") continue;
      const path = [...segments, key];
      if (segments.at(-1) === "design" && (Object.hasOwn(FLAT_TITLE_KEYS, key) || (renamedAlign && key === "contentAlignment"))) return true;
      if (key === "rule" && typeof child === "boolean" && segments.at(-2) === "regions") return true;
      if (renamedKeyAt(path)) return true;
      if (walk(child, path, depth + 1)) return true;
    }
    return false;
  };
  return walk(document, [], 0);
}

/** One slide the order cannot decide offline: its layout or its theme does not resolve. `keys` are the values to keep (layout) or at stake (theme). */
export interface UnresolvedDesign { slide: number; kind: "layout" | "theme"; reference: string; keys: Record<string, unknown> }

const resolve = (document: unknown, kind: "layouts" | "themes", reference: string, options: CatalogOptions) => {
  try { return resolveReference(document, kind, reference, options); } catch { return undefined; }
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** For one slide: the values 0.37 drew that 0.38 would not (to write), or why it cannot be decided. */
export function slidePrecedence(document: unknown, index: number, options: CatalogOptions = {}): { keep: Record<string, unknown> } | { unresolved: UnresolvedDesign } | undefined {
  const deck = isRecord(document) ? document : {}, slides = Array.isArray(deck.slides) ? deck.slides : [], slide = slides[index];
  if (!isRecord(slide)) return undefined;
  const own = designOf(slide), deckDesign = designOf(deck), keys = PRECEDENCE_KEYS.filter((key) => own[key] === undefined);
  if (!keys.length) return undefined;
  const themeReference = own.theme ?? deckDesign.theme, theme = typeof themeReference === "string" ? slideTheme(document, slide, options) : undefined;
  const themeDesign = theme ? designOf(theme.record) : {};
  const above = resolveDesignHints({ slide: { design: own }, presentation: { design: deckDesign }, theme: { design: themeDesign } }) as unknown as Record<string, unknown>;
  if (typeof slide.layout !== "string") return undefined;
  const layout = resolve(document, "layouts", slide.layout, options);
  if (!layout) {
    const kept = Object.fromEntries(keys.filter((key) => above[key] !== undefined).map((key) => [key, above[key]]));
    return Object.keys(kept).length ? { unresolved: { slide: index, kind: "layout", reference: slide.layout, keys: kept } } : undefined;
  }
  const record = designOf(layout.record);
  const now = resolveDesignHints({ slide: { design: own }, layout: { design: record }, presentation: { design: deckDesign }, theme: { design: themeDesign } }) as unknown as Record<string, unknown>;
  const recordOnly = resolveDesignHints({ layout: { design: record } }) as unknown as Record<string, unknown>;
  // A theme that does not resolve might have set what the record sets (0.37: the theme beat the record); the deck's value beat both.
  if (typeof themeReference === "string" && !theme) {
    const open = keys.filter((key) => recordOnly[key] !== undefined && deckDesign[key] === undefined);
    if (open.length) return { unresolved: { slide: index, kind: "theme", reference: themeReference, keys: Object.fromEntries(open.map((key) => [key, recordOnly[key]])) } };
  }
  const keep: Record<string, unknown> = {};
  for (const key of keys) {
    const old = above[key] ?? recordOnly[key];
    if (old !== undefined && !same(old, now[key])) keep[key] = old;
  }
  return Object.keys(keep).length ? { keep } : undefined;
}

/** The legacy fix over a whole deck: one patch per slide that keeps its 0.37 values, and the slides left for a person. */
export function legacyPrecedence(document: unknown, options: CatalogOptions = {}): { operations: JsonPatchOperation[]; unresolved: UnresolvedDesign[] } {
  const operations: JsonPatchOperation[] = [], unresolved: UnresolvedDesign[] = [];
  const slides = isRecord(document) && Array.isArray(document.slides) ? document.slides : [];
  slides.forEach((slide, index) => {
    const found = slidePrecedence(document, index, options);
    if (!found) return;
    if ("unresolved" in found) { unresolved.push(found.unresolved); return; }
    const at = ["slides", String(index), "design"];
    if (!isRecord(isRecord(slide) ? slide.design : undefined)) operations.push({ op: "add", path: pointerOf(at), value: found.keep });
    else for (const [key, value] of Object.entries(found.keep)) operations.push({ op: "add", path: pointerOf([...at, key]), value });
  });
  return { operations, unresolved };
}

/** The keys of an undecided slide as the JSON to add to its design. */
export const precedenceJson = (keys: Record<string, unknown>): string => JSON.stringify({ design: keys });
