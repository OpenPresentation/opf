/**
 * OPF 0.38: the move of the flat title keys into the style objects, in one module that validation, `fix` and the stale-copy check read.
 * Before 1.0 OPF keeps no alias, so a deck, slide, theme or layout `design` that still writes the released `titleAlignment` or
 * `titlePosition` (0.35 to 0.37) fails its schema, and a layout record's `title` region that still writes the boolean `rule` (0.37) fails
 * the layout schema. Validation says where each moved, and the safe fix `move-to-title` moves it:
 *
 *   design.titleAlignment       -> design.title.align
 *   design.titlePosition        -> design.title.position
 *   title region rule true      -> the record's design.title.rule "above" (false: removed)
 *   a layout record's titleAlignment "start" -> removed (see layoutDefault)
 *
 * The fix is idempotent: a moved key is gone, so a second run finds nothing, and a field the style object already sets keeps its value.
 *
 * The move changes no drawing by itself. A deck's or theme's value that 0.37 drew over a layout record that sets another (0.38: the
 * record wins) is the one keep mechanism of design-precedence.ts, for design.title.align and design.title.position as for the other
 * design keys (opf/design-precedence).
 * FR-19's `titleSize` and FR-18's flat `titleRule` never shipped in a release and have no rewrite. Internal module.
 */
import type { JsonPatchOperation } from "./generated/types/finding.js";
import { isRecord, pointerOf, readAt } from "./finding-text-util.js";
import { FLAT_TITLE_KEYS, MOVED_DESIGN_KEYS } from "./design-hints.js";
import { type CatalogOptions, resolveReference } from "./catalog-refs.js";

/** Where a flat key's value goes: the style object, its field and the value written there. */
export function flatTitleTarget(key: string, value: unknown): { object: "title"; field: string; value: unknown } | undefined {
  const field = FLAT_TITLE_KEYS[key];
  if (field === undefined) return undefined;
  return { object: "title", field, value };
}

/**
 * Until 0.37 a layout record's design was the lowest level (slide, deck, theme, layout); from 0.38 its style objects stand above the
 * deck and the theme. A layout record's `titleAlignment: "start"` (eight gallery records wrote it) is the engine default at the lowest
 * level, so it is removed rather than moved: the deck's and the theme's alignment reach the layout's slides exactly as before. Any other
 * value moves, and then beats the deck. `designAt` is the path of the design (`[..., "layouts", id, "design"]`, or `["design"]` of a
 * layout record validated on its own).
 */
export function layoutDefault(key: string, value: unknown, layout: boolean): boolean {
  return layout && key === "titleAlignment" && value === "start";
}

/** Whether the design at `designAt` is a layout record's. */
export function isLayoutDesign(document: unknown, designAt: readonly string[]): boolean {
  if (designAt.length >= 3 && designAt.at(-3) === "layouts") return true;
  return designAt.length === 1 && isRecord(document) && Array.isArray(document.regions);
}

/** The help of a flat key's finding. */
export function flatTitleHelp(key: string, value: unknown): string {
  const target = flatTitleTarget(key, value);
  if (!target) return "";
  const where = `design.${target.object}.${target.field}`;
  return `OPF 0.38 moved design.${key} into ${where}: the title's settings are one object, design.title (design.subtitle for the subtitle, design.titleSlide for a title slide's title and subtitle). Write ${JSON.stringify(target.value)} at ${where}; the fix moves it.`;
}

/**
 * The operations that move the flat key at `segments` (a `design` key) into its style object: the flat key removed and the field added,
 * the object created where it is missing. A field the object already sets keeps its value, and the flat key is only removed.
 */
export function flatTitleKeyOperations(document: unknown, segments: readonly string[]): JsonPatchOperation[] {
  const key = segments.at(-1) ?? "", designAt = segments.slice(0, -1), design = readAt(document, designAt);
  const target = flatTitleTarget(key, readAt(document, segments));
  if (!target || !isRecord(design)) return [];
  const remove: JsonPatchOperation = { op: "remove", path: pointerOf(segments) };
  if (layoutDefault(key, target.value, isLayoutDesign(document, designAt))) return [remove];
  const style = design[target.object];
  if (isRecord(style)) return style[target.field] !== undefined ? [remove] : [remove, { op: "add", path: pointerOf([...designAt, target.object, target.field]), value: target.value }];
  return [remove, { op: "add", path: pointerOf([...designAt, target.object]), value: { [target.field]: target.value } }];
}

/** The theme a slide draws with: its own design.theme, else the deck's, resolved as the engine resolves it. */
export function slideTheme(document: unknown, slide: unknown, options: CatalogOptions = {}): ReturnType<typeof resolveReference> {
  const deck = isRecord(document) && isRecord(document.design) ? document.design : {}, own = isRecord(slide) && isRecord(slide.design) ? slide.design : {};
  const reference = own.theme ?? deck.theme;
  if (typeof reference !== "string") return undefined;
  try { return resolveReference(document, "themes", reference, options); } catch { return undefined; }
}

/**
 * The operations that move a layout record's title region `rule` at `segments` into the record's design.title.rule: `true` is "above"
 * (the short accent rule above the title, drawn where the headings are the slide's message, as before: a rule from the layout record keeps
 * that guard), `false` is removed.
 * `recordAt` is the record's own path.
 */
export function regionRuleOperations(document: unknown, segments: readonly string[], recordAt: readonly string[]): JsonPatchOperation[] {
  const value = readAt(document, segments), record = readAt(document, recordAt);
  if (typeof value !== "boolean" || !isRecord(record)) return [];
  const remove: JsonPatchOperation = { op: "remove", path: pointerOf(segments) };
  if (!value) return [remove];
  const design = record.design;
  if (!isRecord(design)) return [remove, { op: "add", path: pointerOf([...recordAt, "design"]), value: { title: { rule: "above" } } }];
  const style = design.title;
  if (isRecord(style)) return style.rule !== undefined ? [remove] : [remove, { op: "add", path: pointerOf([...recordAt, "design", "title", "rule"]), value: "above" }];
  return [remove, { op: "add", path: pointerOf([...recordAt, "design", "title"]), value: { rule: "above" } }];
}

/**
 * A `design` object with its flat title keys moved (a copy), and cleanup B's flat keys moved into their objects (MOVED_DESIGN_KEYS:
 * listBullet into list.bullet), or undefined when it has none. A value the object already holds wins.
 */
export function movedDesign(design: unknown, layout = false): Record<string, unknown> | undefined {
  if (!isRecord(design) || !Object.keys(design).some((key) => Object.hasOwn(FLAT_TITLE_KEYS, key) || Object.hasOwn(MOVED_DESIGN_KEYS, key))) return undefined;
  const next: Record<string, unknown> = {};
  const moved: Record<string, Record<string, unknown>> = {};
  for (const [key, value] of Object.entries(design)) {
    if (Object.hasOwn(MOVED_DESIGN_KEYS, key)) {
      const [object, field] = MOVED_DESIGN_KEYS[key]!;
      moved[object] = { ...moved[object], [field]: value };
      continue;
    }
    const target = flatTitleTarget(key, value);
    if (!target) { next[key] = value; continue; }
    if (layoutDefault(key, value, layout)) continue;
    moved[target.object] = { ...moved[target.object], [target.field]: target.value };
  }
  for (const [object, fields] of Object.entries(moved)) next[object] = { ...fields, ...(isRecord(design[object]) ? design[object] : {}) };
  return next;
}

/**
 * A layout or theme record written before OPF 0.38 in the 0.38 form (a copy): its design's flat title keys moved, and a layout's title
 * region `rule` moved into design.title.rule. Undefined when it has nothing to move.
 */
export function titleKeysMoved(record: unknown): Record<string, unknown> | undefined {
  if (!isRecord(record)) return undefined;
  let found = false, rule = false;
  const walk = (regions: unknown): unknown => Array.isArray(regions) ? regions.map((region) => {
    if (!isRecord(region)) return region;
    if (typeof region.rule === "boolean" && (region.name === "title" || region.name === "subtitle")) {
      found = true;
      rule ||= region.rule;
      const { rule: _rule, ...rest } = region;
      return rest;
    }
    return Array.isArray(region.regions) ? { ...region, regions: walk(region.regions) } : region;
  }) : regions;
  const regions = walk(record.regions);
  let design = movedDesign(record.design, Array.isArray(record.regions));
  if (design) found = true;
  if (rule) {
    const base = design ?? (isRecord(record.design) ? { ...record.design } : {});
    const style = isRecord(base.title) ? base.title : {};
    design = { ...base, title: { rule: "above", ...style } };
  }
  if (!found) return undefined;
  return { ...record, ...(design ? { design } : {}), ...(Array.isArray(record.regions) ? { regions } : {}) };
}
