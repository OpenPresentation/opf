import {isArrangement,isRegionArrangement,isSequenceArrangement,type Arrangement,type RegionArrangement,type SequenceArrangement} from './arrangements.js';
/**
 * OPF layout templates (`opf-layout/v1`, FA-33): a layout record is one ordered list of regions, nested for two
 * dimensions. `direction` says whether the record's `regions` are placed side by side (`row`) or stacked (`column`); an
 * entry is a region (`name`, `size`, the content rules) or a split (`direction`, `regions`, `size`) that lays its own
 * regions out the other way. The list is the reading order. This module parses and checks a record and compiles the tree
 * into the grid the engine composes with (rows, columns, a cell grid of area names and the region rules); binding content
 * to regions is `bindRegions` (bind-regions.ts) and the geometry is `composeSlide`.
 *
 * A record is a template when it has `regions`.
 */

/** The content kinds a region can accept: the body content kinds and `group` for a content group. */
export const REGION_KINDS = ['text', 'list', 'image', 'video', 'embed', 'model', 'chart', 'table', 'code', 'metric', 'quote', 'timeline', 'diagram', 'shape', 'group'] as const;
export type RegionKind = typeof REGION_KINDS[number];
/**
 * A kind a region accepts because it accepts another (FR-08): an embed sits where a video would, so a region that lists `video` takes an embed
 * and no layout record has to list `embed`. Everything that asks "does this region take this kind" reads this one table (`kindAccepted`).
 * A record may still list the implied kind itself; no default layout does.
 */
export const IMPLIED_REGION_KINDS: Readonly<Record<string, RegionKind>> = Object.freeze({ embed: 'video', model: 'video' });
/** Whether a region that lists `accepts` takes content of `kind`: it lists the kind, or the kind it is implied by (`IMPLIED_REGION_KINDS`). */
export function kindAccepted(accepts: readonly string[], kind: string): boolean {
  const implied = IMPLIED_REGION_KINDS[kind];
  return accepts.includes(kind) || (implied !== undefined && accepts.includes(implied));
}
/** Which content a region wants first (content binding, step 2). */
export const REGION_ROLES = ['primary', 'media', 'supporting'] as const;
export type RegionRole = typeof REGION_ROLES[number];
/** How several blocks share a region, in the words of `composition.mode` (OPF 0.35: `none` is `max: 1`, singleBlockRegion). */
export const REGION_FLOWS = ['auto', 'grid', 'row', 'column'] as const;
export type RegionFlow = typeof REGION_FLOWS[number];
/** FR-15 (anchor): the up-and-down place of a region's content, `anchor.y` (`stretch` fills the region from its top: anchorFills). */
export const REGION_ANCHORS = ['top', 'middle', 'bottom'] as const;
export type RegionAnchor = typeof REGION_ANCHORS[number];
/** FR-15 (anchor): the side-to-side place of a region's pictures shown whole and videos, `anchor.x` (logical; `stretch` fills the region's width). */
export const REGION_ANCHORS_X = ['start', 'center', 'end'] as const;
export type RegionAnchorX = typeof REGION_ANCHORS_X[number];
/** FR-15 (anchor): the values an `anchor` object takes (schema Anchor). Text up and down inside a box is `verticalAlign` (0.38). */
export const ANCHOR_X_VALUES = ['start', 'center', 'end', 'stretch'] as const;
export const ANCHOR_Y_VALUES = ['top', 'middle', 'bottom', 'stretch'] as const;
/** The anchor's y as a region reads it: top, middle or bottom (`stretch` starts at the top and fills: anchorFills); undefined without one. */
export const anchorY = (value: unknown): RegionAnchor | undefined => {
  const y = record(value).y;
  return y === 'stretch' ? 'top' : (REGION_ANCHORS as readonly unknown[]).includes(y) ? y as RegionAnchor : undefined;
};
/** The anchor's x as a region reads it: start, center or end; undefined without one, and for `stretch`, which keeps the region's whole width. */
export const anchorX = (value: unknown): RegionAnchorX | undefined => {
  const x = record(value).x;
  return (REGION_ANCHORS_X as readonly unknown[]).includes(x) ? x as RegionAnchorX : undefined;
};
/**
 * FR-15 (lone): the regions whose `anchor.y` the record wrote (on the region, a split above it or the record), not the default top.
 * A written anchor places a short body, which LH-48 grows, where the engine otherwise centers it (composition.ts, writtenPlace). Kept
 * out of LayoutRegion's own keys, so the compiled region reads as the record describes it; keepAnchorWritten carries it to a copy.
 */
const writtenAnchors = new WeakSet<LayoutRegion>();
/** Whether the record wrote the region's `anchor.y` (its own, a split's or the record's). */
export const anchorWritten = (region: LayoutRegion): boolean => writtenAnchors.has(region);
/**
 * FR-15 (stretch fills): the regions whose effective `anchor.y` is `stretch` (their own, else a split's or the record's). Their content
 * fills the region up and down: a lone body takes its whole height, a stack shares it. Kept out of LayoutRegion's keys, as writtenAnchors.
 */
const fillAnchors = new WeakSet<LayoutRegion>();
/** Whether the region's content fills it up and down (`anchor.y` `stretch`). */
export const anchorFills = (region: LayoutRegion): boolean => fillAnchors.has(region);
/** `copy` of `region` (a region with a rule changed) keeps whether its anchor was written, and whether it fills. */
export const keepAnchorWritten = <T extends LayoutRegion>(region: LayoutRegion, copy: T): T => { if (writtenAnchors.has(region)) writtenAnchors.add(copy); if (fillAnchors.has(region)) fillAnchors.add(copy); return copy; };
/** An inherited anchor: each direction by itself (`fill`: the y written is `stretch`). */
interface InheritedAnchor { y?: RegionAnchor; x?: RegionAnchorX; fill?: boolean }
const inheritAnchor = (value: unknown, outer: InheritedAnchor | undefined): InheritedAnchor | undefined => {
  const own = anchorY(value), y = own ?? outer?.y, x = anchorX(value) ?? outer?.x, fill = own !== undefined ? record(value).y === 'stretch' : outer?.fill === true;
  return y === undefined && x === undefined ? undefined : { ...(y !== undefined ? { y } : {}), ...(x !== undefined ? { x } : {}), ...(fill ? { fill } : {}) };
};
/** The two heading regions. They hold the slide's headings, take a `size` and an `anchor` (the `title` also a `rule`), and have no content rules. */
export const HEADING_AREAS = ['title', 'subtitle'] as const;
/**
 * Names a body region may not take: the heading words, `auto`, and the six promoted-region words, so `region=` in the
 * Markdown dialect stays unambiguous. `title` and `subtitle` name the heading regions.
 */
export const RESERVED_REGION_NAMES = ['title', 'subtitle', 'tag', 'auto', 'start', 'center', 'end', 'top', 'middle', 'bottom'] as const;
/** The compiled grid has at most this many rows and this many columns. */
export const MAX_TEMPLATE_TRACKS = 12;
/** A list of regions (the record's, or a split's) holds at most this many entries. */
export const MAX_REGION_ENTRIES = 12;
/** Region lists nest at most this deep: the record's own list is level 1, a split's list level 2, a split inside it level 3, and one more inside that level 4. */
export const MAX_REGION_DEPTH = 4;
/** A region holds at most this many blocks on one slide. */
export const MAX_REGION_BLOCKS = 12;

/** One region of a template with every default applied (an inherited `anchor` included). */
export interface LayoutRegion {
  name: string;
  accepts: RegionKind[];
  role: RegionRole;
  flow: RegionFlow;
  /** Blocks the region holds on one slide (6 unless set); 1 is a single-block region (singleBlockRegion). */
  max: number;
  bleed: boolean;
  /** LH-68: `tile` when a metric in the region is laid out from its whole card; absent for the default `stack` (value, label and the rest as one block). */
  metrics?: 'tile';
  /**
   * What the region draws its content as (`regionSequence` and `regionDiagram` read the two families). LH-07, a sequence: `steps` (its
   * blocks, or a lone list's entries, are steps under numbered badges joined by a connector, and a lone list of 2 to 8 entries of one or two words
   * draws as Basic Process where it holds them at the steps' size, OPF 0.35) or `numbered` (an agenda: every list draws its entries beside badges, numbered or not; an unnumbered one is
   * counted as drawing only). A diagram of the region's lone list of one level, in PowerPoint's geometry or OPF's own (composition.ts):
   * SH-09 `pyramid` (stacked levels, the first entry at the apex), SH-24 `inverted-pyramid` (the widest level first, the entries still
   * top to bottom), SH-09 `matrix` (four quadrants; another count draws a grid of cards), SH-18 `cycle` (nodes on a ring with an arrow
   * to the next), SH-17 `chevrons` (a row of chevrons), `process` (a row of boxes with arrows between them) or `vertical-process` (a
   * column of them), SH-21 `org-chart` and `hierarchy` (a tree) and `venn` (overlapping sets). Absent: the region's content draws as any other.
   */
  arrangement?: RegionArrangement;
  /** `anchor.y`: where content shorter than the region sits. */
  anchor: RegionAnchor;
  /** FR-15 (anchor): `anchor.x`, where a picture shown whole or a video sits side to side; absent: the middle. */
  anchorX?: RegionAnchorX;
  empty: 'collapse' | 'keep';
  /**
   * FR-14: the region's own surface (opf.schema.json Surface), drawn over its whole cell behind its content: a preset (`card`, `emphasis`,
   * `none`) or a SurfaceStyle object. Absent: the design's cards decide. A bled region has none.
   */
  surface?: unknown;
}

/** One named area of the compiled grid: its top-left cell and its span, in logical (left-to-right) columns. */
export interface LayoutArea {
  name: string;
  row: number;
  column: number;
  rowSpan: number;
  columnSpan: number;
  /** `title` or `subtitle`. */
  heading: boolean;
}

/** A parsed, checked and compiled template. */
export interface LayoutTemplate {
  /** Row track sizes: relative numbers, or `auto` for the height the row's content needs. */
  rows: (number | 'auto')[];
  /** Column track sizes, relative. */
  columns: number[];
  /** The cell grid: `grid[row][column]` is an area name. */
  grid: string[][];
  /** Every area, headings included, in reading order (the order of the record's region list, depth first). */
  areas: LayoutArea[];
  /** The body regions in reading order, with defaults applied. */
  regions: LayoutRegion[];
  /**
   * Where content no region accepts goes: `overflowRegion`, else the first primary region whose flow is not `none`.
   * Absent when the record names none and has no such region (the slide then draws it in an implicit row below the grid).
   */
  overflowRegion?: string;
  /** Whether the template has a `title` region and a `subtitle` region. */
  title: boolean;
  subtitle: boolean;
  /**
   * The record's `anchor` when it places the whole stack: the record is a column whose entries are all sized `auto` and its
   * `anchor` is `middle` or `bottom`. The stack, headings included, then sits in the content box's leftover height. Absent
   * otherwise (including `top`, where the stack starts at the top as it always did).
   */
  stack?: 'middle' | 'bottom';
  /**
   * LH-130: a heading region's own `anchor`, which places the heading group in its area: a sized area centers it when the region
   * sets none, as before; an `auto` area is as tall as the group. Absent when no heading region sets one.
   */
  headingAnchors?: Partial<Record<'title' | 'subtitle', RegionAnchor>>;
}

/** A problem with a template: `layout-template` for the tree itself, `layout-region` for the regions. */
export interface LayoutTemplateIssue {
  code: 'layout-template' | 'layout-region';
  /** JSON Pointer inside the record (`/regions/1/regions/0/size`). */
  path: string;
  message: string;
}

/** Thrown by `layoutTemplate` (and so by `composeSlide`) for a record with a `layout-template` or `layout-region` finding. */
export class OPFLayoutTemplateError extends RangeError {
  readonly code = 'layout-template';
  constructor(public readonly issues: LayoutTemplateIssue[]) {
    super(`The layout template is invalid: ${issues.map(issue => `${issue.path || '/'}: ${issue.message}`).join('; ')}`);
    this.name = 'OPFLayoutTemplateError';
  }
}

const NAME = /^[a-z][a-z0-9-]*$/;
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const list = (value: unknown): readonly unknown[] => Array.isArray(value) ? value : [];
const reserved: ReadonlySet<string> = new Set(RESERVED_REGION_NAMES);
const headingNames: ReadonlySet<string> = new Set(HEADING_AREAS);
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const validSize = (value: unknown): value is number | 'auto' => value === 'auto' || (positive(value) && value <= 100);
const EPSILON = 1e-9;

/**
 * OPF 0.35: a region of `max: 1` (what `flow: "none"` was) is a single-block region. Its one block fills it and stacks as a column; blocks
 * no region had room for still join it, up to JOINED_FIXED_MAX, and then flow by its `flow`; it is never the default overflow region nor the
 * region a slide's own composition arranges, and fixed regions of one role side by side share their joined blocks (block-grouping.ts).
 */
export const singleBlockRegion = (region: Pick<LayoutRegion, 'max'>): boolean => region.max === 1;
/**
 * OPF 0.35: whether a long list in the region may flow into columns (composition's listColumnsFor, in `auto` mode). Every region may,
 * except one whose `arrangement` draws its list as a figure or as steps: a diagram, or the `steps` sequence. A `numbered` sequence (the
 * agenda's) keeps its columns, its badges numbered across them. A list payload's own `columns` chooses in every region.
 */
export const regionListColumns = (region: Pick<LayoutRegion, 'arrangement'>): boolean => region.arrangement === undefined || region.arrangement === 'numbered';

/** Whether a layout record is a template (it has a `regions` list). */
export function isLayoutTemplate(layout: unknown): boolean {
  return Object.hasOwn(record(layout), 'regions');
}

/**
 * The region of `name` with every default applied; `value` is its entry in a `regions` list, `inherited` the `anchor` of the record or
 * split it sits in (each direction by itself).
 */
export function layoutRegion(name: string, value: unknown, inherited?: InheritedAnchor): LayoutRegion {
  const entry = record(value);
  // No `accepts` means every body content kind and `group`.
  const accepts = Array.isArray(entry.accepts) ? [...new Set(entry.accepts.filter((kind): kind is RegionKind => (REGION_KINDS as readonly unknown[]).includes(kind)))] : [...REGION_KINDS];
  const flow = (REGION_FLOWS as readonly unknown[]).includes(entry.flow) ? entry.flow as RegionFlow : 'auto';
  const max = Number.isInteger(entry.max) && (entry.max as number) >= 1 && (entry.max as number) <= MAX_REGION_BLOCKS ? entry.max as number : 6;
  const region: LayoutRegion = {
    name,
    accepts,
    role: (REGION_ROLES as readonly unknown[]).includes(entry.role) ? entry.role as RegionRole : 'primary',
    flow,
    max,
    bleed: entry.bleed === true,
    ...(entry.metrics === 'tile' ? { metrics: 'tile' as const } : {}),
    ...(isRegionArrangement(entry.arrangement) ? { arrangement: entry.arrangement } : {}),
    anchor: anchorY(entry.anchor) ?? inherited?.y ?? 'top',
    ...(anchorX(entry.anchor) ?? inherited?.x ? { anchorX: (anchorX(entry.anchor) ?? inherited?.x)! } : {}),
    empty: entry.empty === 'keep' ? 'keep' : 'collapse',
    ...(entry.bleed !== true && (['card', 'emphasis', 'none'].includes(entry.surface as string) || (entry.surface !== null && typeof entry.surface === 'object' && !Array.isArray(entry.surface))) ? { surface: entry.surface } : {}),
  };
  if ((anchorY(entry.anchor) ?? inherited?.y) !== undefined) writtenAnchors.add(region);
  if (anchorY(entry.anchor) !== undefined ? record(entry.anchor).y === 'stretch' : inherited?.fill === true) fillAnchors.add(region);
  return region;
}

/** LH-07: the sequence a region draws (its `arrangement` when that is `steps` or `numbered`). */
export const regionSequence = (region: Pick<LayoutRegion, 'arrangement'>): SequenceArrangement | undefined => isSequenceArrangement(region.arrangement) ? region.arrangement : undefined;
/** The diagram a region draws its lone list as (its `arrangement` when that is not a sequence). */
export const regionDiagram = (region: Pick<LayoutRegion, 'arrangement'>): Arrangement | undefined => isArrangement(region.arrangement) ? region.arrangement : undefined;

const isSplitEntry = (entry: Record<string, unknown>) => entry.name === undefined && (entry.regions !== undefined || entry.direction !== undefined);

/** A region of the record in reading order, as `layoutEntries` lists it. */
export interface LayoutEntry {
  name: string;
  /** `title` or `subtitle`. */
  heading: boolean;
  /** The body region with its defaults and inherited `anchor` applied; absent for a heading. */
  region?: LayoutRegion;
}

/**
 * The regions of a record in reading order, read without checking the record (a tolerant walk for tools that describe a
 * record): headings and body regions with their rules, `anchor` inherited from the record and its splits.
 */
export function layoutEntries(layout: unknown): LayoutEntry[] {
  const value = record(layout), out: LayoutEntry[] = [], seen = new Set<string>();
  const walk = (list: unknown, inherited: InheritedAnchor | undefined, depth: number) => {
    if (!Array.isArray(list) || depth > MAX_REGION_DEPTH) return;
    for (const raw of list) {
      const entry = record(raw);
      if (typeof entry.name === 'string') {
        if (seen.has(entry.name)) continue;
        seen.add(entry.name);
        out.push(headingNames.has(entry.name) ? { name: entry.name, heading: true } : { name: entry.name, heading: false, region: layoutRegion(entry.name, entry, inherited) });
      } else if (isSplitEntry(entry)) walk(entry.regions, inheritAnchor(entry.anchor, inherited), depth + 1);
    }
  };
  walk(value.regions, inheritAnchor(value.anchor, undefined), 1);
  return out;
}

/** The record with `rules` merged into every body region entry (a copy; the record is not changed). */
export function withRegionRules(layout: unknown, rules: Record<string, unknown>): Record<string, unknown> {
  const rewrite = (list: unknown): unknown => Array.isArray(list) ? list.map(raw => {
    const entry = record(raw);
    if (typeof entry.name === 'string') return headingNames.has(entry.name) ? entry : { ...entry, ...rules };
    return isSplitEntry(entry) ? { ...entry, regions: rewrite(entry.regions) } : raw;
  }) : list;
  const value = record(layout);
  return { ...value, regions: rewrite(value.regions) };
}

/** The tree of a checked record: leaves are regions and headings, inner nodes are splits. */
type Node = { kind: 'leaf'; name: string; size: number | 'auto' } | { kind: 'split'; direction: 'row' | 'column'; size: number | 'auto'; children: Node[] };

interface Parsed { template?: LayoutTemplate; issues: LayoutTemplateIssue[] }

function parse(layout: unknown): Parsed {
  const value = record(layout);
  const issues: LayoutTemplateIssue[] = [];
  const add = (code: LayoutTemplateIssue['code'], path: string, message: string) => issues.push({ code, path, message });
  const regions: LayoutRegion[] = [];
  const names = new Set<string>();
  const headingAnchors: Partial<Record<'title' | 'subtitle', RegionAnchor>> = {};

  const directionOf = (path: string, raw: unknown, fallback: 'row' | 'column'): 'row' | 'column' => {
    if (raw === undefined) return fallback;
    if (raw === 'row' || raw === 'column') return raw;
    add('layout-template', path, `direction is "row" or "column", not ${JSON.stringify(raw)}`);
    return fallback;
  };
  // FR-15: an anchor is an object of two named directions, { x?, y? }; a heading region's takes y only (top, middle or bottom).
  const anchorCheck = (path: string, raw: unknown, heading = false) => {
    if (raw === undefined) return;
    const ys = heading ? REGION_ANCHORS : ANCHOR_Y_VALUES, keys = heading ? ['y'] : ['x', 'y'];
    const words = heading ? `{ "y": ${ys.map(value => `"${value}"`).join(' | ')} }` : `{ "x"?: ${ANCHOR_X_VALUES.map(value => `"${value}"`).join(' | ')}, "y"?: ${ys.map(value => `"${value}"`).join(' | ')} }`;
    const value = record(raw);
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw) || !Object.keys(value).length || Object.keys(value).some(key => !keys.includes(key))
      || (value.y !== undefined && !(ys as readonly unknown[]).includes(value.y)) || (value.x !== undefined && !(ANCHOR_X_VALUES as readonly unknown[]).includes(value.x)))
      add('layout-template', path, `anchor is ${words}, not ${JSON.stringify(raw)}`);
  };

  const walk = (list: unknown, path: string, depth: number, direction: 'row' | 'column', inherited: InheritedAnchor | undefined): Node[] => {
    if (!Array.isArray(list) || !list.length || list.length > MAX_REGION_ENTRIES) {
      add('layout-template', path, `regions is a list of 1 to ${MAX_REGION_ENTRIES} regions and splits${Array.isArray(list) ? `; this one has ${list.length}` : ''}`);
      return [];
    }
    const out: Node[] = [];
    list.forEach((raw, index) => {
      const at = `${path}/${index}`;
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) { add('layout-template', at, 'each entry is a region ({ "name": ... }) or a split ({ "direction": ..., "regions": [...] })'); return; }
      const entry = raw as Record<string, unknown>;
      const split = isSplitEntry(entry);
      if (!split && typeof entry.name !== 'string') { add('layout-template', at, 'a region needs a name; a split needs direction and regions'); return; }
      const heading = typeof entry.name === 'string' && headingNames.has(entry.name);
      let size: number | 'auto' = split || !heading || direction === 'row' ? 1 : 'auto';
      if (entry.size !== undefined) {
        if (validSize(entry.size)) size = entry.size;
        else add('layout-template', `${at}/size`, `size is a number above 0 and up to 100, or "auto"; not ${JSON.stringify(entry.size)}`);
      }
      if (size === 'auto' && direction !== 'column') add('layout-template', `${at}/size`, '"auto" is allowed only in a column: a region or split in a row has a numeric size');
      if (split) {
        if (entry.name !== undefined) add('layout-template', `${at}/name`, 'a split has no name');
        const inner = directionOf(`${at}/direction`, entry.direction, 'column');
        if (entry.direction === undefined) add('layout-template', `${at}/direction`, 'a split needs a direction, "row" or "column"');
        anchorCheck(`${at}/anchor`, entry.anchor);
        if (depth >= MAX_REGION_DEPTH) { add('layout-template', `${at}/regions`, `region lists nest at most ${MAX_REGION_DEPTH} levels: the record's own list is level 1, so splits nest at most ${MAX_REGION_DEPTH - 1} deep; this split would be level ${depth + 1}`); return; }
        out.push({ kind: 'split', direction: inner, size, children: walk(entry.regions, `${at}/regions`, depth + 1, inner, inheritAnchor(entry.anchor, inherited)) });
        return;
      }
      const name = entry.name as string;
      if (names.has(name)) add('layout-region', `${at}/name`, `region name '${name}' is used twice; names are unique across the whole record`);
      names.add(name);
      if (heading) {
        // LH-130: a heading region takes a size and an anchor for its group; content rules belong on a body region. OPF 0.38: the title's rule
        // is the record's design.title.rule (or design.titleSlide.title.rule; the region's boolean `rule` is gone; opf fix moves it).
        const own = ['name', 'size', 'anchor'];
        for (const key of Object.keys(entry)) if (!own.includes(key)) add('layout-region', `${at}/${key}`, key === 'rule' ? `OPF 0.38 moved the title region's rule into the record's design.title.rule ("above" for true); 'rule' is no region key` : `'${name}' is a heading region and takes only a size and an anchor; '${key}' belongs on a body region`);
        anchorCheck(`${at}/anchor`, entry.anchor, true);
        const anchor = anchorY(entry.anchor);
        if (anchor) headingAnchors[name as 'title' | 'subtitle'] = anchor;
      } else {
        if (reserved.has(name)) add('layout-region', `${at}/name`, `'${name}' is reserved and cannot name a body region (reserved: ${RESERVED_REGION_NAMES.join(', ')})`);
        else if (!NAME.test(name)) add('layout-region', `${at}/name`, `'${name}' is not a region name (lowercase letters, digits and hyphens, starting with a letter)`);
        anchorCheck(`${at}/anchor`, entry.anchor);
        const found = layoutRegion(name, entry, inherited);
        if (!found.accepts.length) add('layout-region', `${at}/accepts`, `region '${name}' accepts no content kind`);
        regions.push(found);
      }
      out.push({ kind: 'leaf', name, size });
    });
    return out;
  };

  if (!Array.isArray(value.regions)) { add('layout-template', '/regions', `a template needs a regions list of 1 to ${MAX_REGION_ENTRIES} regions and splits`); return { issues }; }
  const direction = directionOf('/direction', value.direction, 'column');
  anchorCheck('/anchor', value.anchor);
  const children = walk(value.regions, '/regions', 1, direction, inheritAnchor(value.anchor, undefined));
  if (names.has('subtitle') && !names.has('title')) add('layout-region', '/regions', "a 'subtitle' region needs a 'title' region");
  if (value.overflowRegion !== undefined && !regions.some(entry => entry.name === value.overflowRegion)) add('layout-region', '/overflowRegion', `overflowRegion ${JSON.stringify(value.overflowRegion)} is not a region of this layout`);
  if (issues.length) return { issues };

  const grid = compile({ kind: 'split', direction, size: 1, children });
  if (grid.rows.length > MAX_TEMPLATE_TRACKS || grid.columns.length > MAX_TEMPLATE_TRACKS) {
    add('layout-template', '/regions', `the regions compile to a grid of at most ${MAX_TEMPLATE_TRACKS} rows and ${MAX_TEMPLATE_TRACKS} columns; this one has ${grid.rows.length} rows and ${grid.columns.length} columns`);
    return { issues };
  }
  const bounds = new Map<string, { top: number; left: number; bottom: number; right: number }>();
  for (const [r, row] of grid.cells.entries()) for (const [c, name] of row.entries()) {
    const found = bounds.get(name);
    if (!found) bounds.set(name, { top: r, left: c, bottom: r, right: c });
    else { found.bottom = r; found.right = c; }
  }
  const areas: LayoutArea[] = [];
  const order = (nodes: Node[]) => { for (const node of nodes) { if (node.kind === 'split') order(node.children); else {
    const box = bounds.get(node.name) ?? { top: 0, left: 0, bottom: 0, right: 0 };
    areas.push({ name: node.name, row: box.top, column: box.left, rowSpan: box.bottom - box.top + 1, columnSpan: box.right - box.left + 1, heading: headingNames.has(node.name) });
  } } };
  order(children);
  // A column of nothing but auto entries has no numeric track to hold the leftover height: the record's anchor places the stack.
  const stackAnchor = anchorY(value.anchor);
  const stack = direction === 'column' && children.length > 0 && children.every(node => node.size === 'auto') && stackAnchor !== undefined && stackAnchor !== 'top' ? stackAnchor : undefined;
  const overflowRegion = typeof value.overflowRegion === 'string' ? value.overflowRegion : regions.find(entry => entry.role === 'primary' && !singleBlockRegion(entry))?.name;
  return {
    issues,
    template: {
      rows: grid.rows,
      columns: grid.columns,
      grid: grid.cells,
      areas,
      regions,
      ...(overflowRegion !== undefined ? { overflowRegion } : {}),
      title: names.has('title'),
      subtitle: names.has('subtitle'),
      ...(stack ? { stack } : {}),
      ...(Object.keys(headingAnchors).length ? { headingAnchors } : {}),
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The compile. Every tree is a guillotine partition, so it becomes a grid exactly: a fragment is the grid of one node
// (its row and column tracks and a cell per track pair); a split puts its children's fragments side by side (a row) or one
// above the other (a column) along its own axis and aligns them on the other axis by the cut positions each fragment has.

type Track = number | 'auto';
interface Fragment { rows: Track[]; columns: number[]; cells: string[][] }
interface Position { w: number; a: number }

/** Compare positions: numeric share first, then the autos passed (an auto track has no numeric length). */
const comparePositions = (x: Position, y: Position) => Math.abs(x.w - y.w) > EPSILON ? x.w - y.w : x.a - y.a;

/** The cut positions between tracks: numeric share of the fragment's numeric total (0 when it has none) and autos passed. */
function cutsOf(tracks: readonly Track[]): Position[] {
  const total = tracks.reduce<number>((sum, size) => sum + (size === 'auto' ? 0 : size), 0);
  const cuts: Position[] = [];
  let w = 0, a = 0;
  tracks.forEach((size, index) => {
    if (size === 'auto') a++; else w += size;
    if (index < tracks.length - 1) cuts.push({ w: total > 0 ? w / total : 0, a });
  });
  return cuts;
}

const endOf = (tracks: readonly Track[]): Position => ({ w: tracks.some(size => size !== 'auto') ? 1 : 0, a: tracks.filter(size => size === 'auto').length });

/** Align fragments on one axis: the union of their cuts, as tracks, and for each fragment the track each union track lies in. */
function align(axes: readonly (readonly Track[])[]): { tracks: Track[]; owner: number[][] } {
  const cuts: Position[] = [];
  for (const axis of axes) for (const cut of cutsOf(axis)) if (!cuts.some(found => comparePositions(found, cut) === 0)) cuts.push(cut);
  cuts.sort(comparePositions);
  const ends = axes.map(endOf);
  const end = ends.reduce((best, found) => comparePositions(found, best) > 0 ? found : best);
  const bounds: Position[] = [{ w: 0, a: 0 }, ...cuts.filter(cut => comparePositions(cut, end) < 0), end];
  const tracks: Track[] = [];
  for (let index = 1; index < bounds.length; index++) {
    const share = (bounds[index]?.w ?? 0) - (bounds[index - 1]?.w ?? 0);
    tracks.push(share > EPSILON ? share : 'auto');
  }
  const owner = axes.map(axis => {
    const own = cutsOf(axis);
    return tracks.map((_, index) => own.filter(cut => comparePositions(cut, bounds[index] ?? cut) <= 0).length);
  });
  return { tracks, owner };
}

/** The numeric tracks scaled to sum to `size`; every track `auto` for an `auto` size. */
function scale(tracks: readonly Track[], size: Track): Track[] {
  if (size === 'auto') return tracks.map(() => 'auto' as const);
  const total = tracks.reduce<number>((sum, track) => sum + (track === 'auto' ? 0 : track), 0);
  return total > 0 ? tracks.map(track => track === 'auto' ? track : track * size / total) : [...tracks];
}

function fragmentOf(node: Node): Fragment {
  if (node.kind === 'leaf') return { rows: [1], columns: [1], cells: [[node.name]] };
  const kids = node.children.map(child => ({ size: child.size, fragment: fragmentOf(child) }));
  if (node.direction === 'column') {
    const { tracks, owner } = align(kids.map(kid => kid.fragment.columns));
    const rows: Track[] = [], cells: string[][] = [];
    kids.forEach((kid, index) => {
      rows.push(...scale(kid.fragment.rows, kid.size));
      for (const row of kid.fragment.cells) cells.push(tracks.map((_, column) => row[owner[index]?.[column] ?? 0] ?? ''));
    });
    return { rows, columns: tracks.map(track => track as number), cells };
  }
  const { tracks, owner } = align(kids.map(kid => kid.fragment.rows));
  const columns: number[] = [];
  for (const kid of kids) columns.push(...scale(kid.fragment.columns, kid.size) as number[]);
  const cells = tracks.map((_, row) => kids.flatMap((kid, index) => kid.fragment.cells[owner[index]?.[row] ?? 0] ?? []));
  return { rows: tracks, columns, cells };
}

/** Weights as the smallest whole numbers with the same proportions (`[0.6, 0.4]` is `[3, 2]`), when there are any. */
function wholeWeights(tracks: readonly Track[]): Track[] {
  const total = tracks.reduce<number>((sum, track) => sum + (track === 'auto' ? 0 : track), 0);
  if (!(total > 0)) return [...tracks];
  for (let k = 1; k <= 1000; k++) {
    const scaled = tracks.map(track => track === 'auto' ? track : track / total * k);
    if (scaled.every(track => track === 'auto' || (Math.abs(track - Math.round(track)) < 1e-6 && Math.round(track) >= 1))) return scaled.map(track => track === 'auto' ? track : Math.round(track));
  }
  return tracks.map(track => track === 'auto' ? track : Math.round(track / total * 1e6) / 1e4);
}

function compile(root: Node): { rows: Track[]; columns: number[]; cells: string[][] } {
  const fragment = fragmentOf(root);
  return { rows: wholeWeights(fragment.rows), columns: wholeWeights(fragment.columns) as number[], cells: fragment.cells };
}

/**
 * The problems `validate` reports for a template record (`opf/layout-template`, `opf/layout-region`): a `regions` list
 * that is not 1 to 12 entries, an entry that is neither a region nor a split, a bad `direction` or `size`, `auto` outside
 * a column, splits nested too deep, regions that compile to more than 12 rows or columns; a name used twice, a reserved
 * name, a heading region with content rules, a `subtitle` without `title`,
 * a region that accepts nothing, an `overflowRegion` that is not a region. Empty for a valid template and for a record
 * that is not a template.
 */
export function layoutTemplateIssues(layout: unknown): LayoutTemplateIssue[] {
  return isLayoutTemplate(layout) ? parse(layout).issues : [];
}

/** OPF 0.35 design.title.position `start`: the title column and the body beside it share the content width 2 : 3. */
export const TITLE_BESIDE_SHARE = [2, 3] as const;

/** Whether no heading region shares a row with a body region, so the heading group can stand beside the body or under it (design.title.position). */
export function headingRowsAlone(plan: LayoutTemplate): boolean {
  return plan.grid.every(row => row.every(name => headingNames.has(name)) || !row.some(name => headingNames.has(name)));
}

/**
 * OPF 0.35 design.title.position `start`: the template with its heading group beside the body instead of above it. The rows that hold
 * only headings (the title row, and a subtitle row, of a record that stacks its headings over the body) are removed, and a title
 * column of `share` (design.title.width, OPF 0.40; by default TITLE_BESIDE_SHARE, two fifths of the content width) spans every remaining row at the logical start; the body keeps its
 * own grid in the rest. A `subtitle` region joins the title: the subtitle is part of the one heading group in the
 * column (`subtitle` is false). A template without a title region gets the column too, for the implicit title. The record's
 * `stack`, heading anchors and title rule are kept, so a stacked record (a quote) centers its row beside its title. A column is
 * logical: composition draws it at the right in a right-to-left deck, and `design.mirror` swaps it, as for every column.
 *
 * Undefined when the record cannot put its title beside the body: a heading shares a row with a body region (the record already
 * places its title beside or over a part of the body), or no row holds a body region.
 */
export function titleBesideTemplate(plan: LayoutTemplate, share: number = TITLE_BESIDE_SHARE[0] / (TITLE_BESIDE_SHARE[0] + TITLE_BESIDE_SHARE[1])): LayoutTemplate | undefined {
  const heading = (name: string) => headingNames.has(name);
  const headingRow = plan.grid.map(row => row.every(heading));
  if (!headingRowsAlone(plan)) return undefined;
  const body = plan.grid.filter((_, index) => !headingRow[index]);
  if (!body.length) return undefined;
  const total = plan.columns.reduce((sum, size) => sum + size, 0);
  const columns = wholeWeights([total * share / (1 - share), ...plan.columns]) as number[];
  const grid = body.map(row => ['title', ...row]);
  const bounds = new Map<string, { top: number; left: number; bottom: number; right: number }>();
  for (const [r, row] of grid.entries()) for (const [c, name] of row.entries()) {
    const found = bounds.get(name);
    if (!found) bounds.set(name, { top: r, left: c, bottom: r, right: c });
    else { found.top = Math.min(found.top, r); found.left = Math.min(found.left, c); found.bottom = Math.max(found.bottom, r); found.right = Math.max(found.right, c); }
  }
  const areaOf = (name: string): LayoutArea => {
    const box = bounds.get(name)!;
    return { name, row: box.top, column: box.left, rowSpan: box.bottom - box.top + 1, columnSpan: box.right - box.left + 1, heading: heading(name) };
  };
  // Reading order: the title where the record lists it (first, without a title region), then the body regions as before.
  const order = plan.title ? plan.areas.map(area => area.name).filter(name => name !== 'subtitle') : ['title', ...plan.areas.map(area => area.name)];
  const { headingAnchors, ...rest2 } = plan;
  const anchors = headingAnchors?.title !== undefined ? { title: headingAnchors.title } : undefined;
  return {
    ...rest2,
    rows: plan.rows.filter((_, index) => !headingRow[index]),
    columns,
    grid,
    areas: order.map(areaOf),
    title: true,
    subtitle: false,
    ...(anchors ? { headingAnchors: anchors } : {}),
  };
}

/** The kinds that fill the cell they get; every other kind has a height of its own. */
export const FILLING_KINDS: ReadonlySet<string> = new Set(['image', 'video', 'embed', 'model', 'chart', 'diagram', 'shape', 'group']);

/**
 * OPF 0.38.2: the record as a slide taller than it is wide composes it. What a record sets side by side (a split of `direction: "row"`, a
 * region of `flow: "row"`) stacks from the top at the slide's full width, as automatic composition does on such a slide: two columns of a
 * 720 px wide slide leave text two or three words a line and pictures a stamp. The regions, their names and what they accept stay, so
 * every block keeps its region.
 *
 *  - A picture that bleeds beside the heading (a cover, a hero) goes to the top, over the text, whichever side it had.
 *  - A heading beside a body takes the height it needs, as a heading above a body does; over or under a bled picture it keeps its share.
 *  - A picture region over a text region keeps its share, its picture at the foot of it and the text at the top of its own, so they meet.
 *  - Elsewhere a region whose content has a height of its own (text, a table, figures: `fills` says no) takes that height,
 *    and a chart or another region that fills its cell takes the rest, so a note sits under its chart. Without `fills` (an empty slide)
 *    a region is judged by the kinds it accepts.
 *
 * The same object for a record that sets nothing side by side, and for a value that is no template record.
 */
export function stackedLayout(layout: unknown, fills: (region: LayoutRegion) => boolean = region => region.accepts.some(kind => FILLING_KINDS.has(kind))): unknown {
  if (!isLayoutTemplate(layout)) return layout;
  let turned = false;
  const bled = (entry: unknown) => record(entry).bleed === true && !Array.isArray(record(entry).regions);
  const heads = (entry: unknown): boolean => headingNames.has(record(entry).name as string) || list(record(entry).regions).some(heads);
  const stack = (entry: unknown): unknown => {
    const own = record(entry);
    if (!Array.isArray(own.regions)) {
      if (own.flow !== 'row') return entry;
      turned = true;
      return { ...own, flow: 'column' };
    }
    const children = own.regions.map(stack);
    if (own.direction !== 'row') return { ...own, regions: children };
    turned = true;
    const picture = children.some(heads) ? children.filter(bled) : [], rest = children.filter(child => !picture.includes(child));
    const media = !picture.length && children[0] !== undefined && record(children[0]).role === 'media' && !bled(children[0]);
    const sized = rest.map(child => {
      const region = record(child);
      if (headingNames.has(region.name as string) && !picture.length) return { ...region, size: 'auto' };
      if (media) return { ...region, anchor: { ...record(region.anchor), y: region.role === 'media' ? 'bottom' : 'top' } };
      return typeof region.name === 'string' && !headingNames.has(region.name) && !fills(layoutRegion(region.name, region)) ? { ...region, size: 'auto' } : child;
    });
    return { ...own, direction: 'column', regions: [...picture, ...sized] };
  };
  const next = stack(layout);
  // A grid of many cells would stack to more rows than a template may have: it stays a grid.
  return turned && !layoutTemplateIssues(next).length ? next : layout;
}

/** Parse, check and compile a template record. Throws OPFLayoutTemplateError for a record with a `layout-template` or `layout-region` issue. */
export function layoutTemplate(layout: unknown): LayoutTemplate {
  const parsed = parse(layout);
  if (!parsed.template) throw new OPFLayoutTemplateError(parsed.issues);
  return parsed.template;
}
