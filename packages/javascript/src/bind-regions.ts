import { isPlacedPicture } from './block-settings.js';
import { isShapeBlock } from './shape-block.js';
import { cellBlocks, isGridCell } from './grid-cells.js';
import { kindAccepted, layoutTemplate, type LayoutRegion, type LayoutTemplate, type RegionKind } from './layout-template.js';

/** A diagnostic of content binding, in the `LayoutDiagnostic` shape composition reports. */
export interface RegionBindingDiagnostic {
  /** `region-unknown`, `region-kind` or `region-full` for an ignored pin; `layout-unplaced` for a block drawn beyond every region's room. */
  code: 'region-unknown' | 'region-kind' | 'region-full' | 'layout-unplaced';
  path: string;
  message: string;
  /** The region the block was drawn in (`layout-unplaced`), or the pinned region (the pin codes). */
  region?: string;
}

/** One root node of the slide as binding sees it. */
export interface BoundBlock {
  /** OPF path of the node: `slides.N.blocks.I` for a block, `slides.N.<field>` for a root payload field. */
  path: string;
  /** Its content kind; a content group is `group`. */
  kind: RegionKind;
  /** The block's index in `blocks`; absent for a root payload. */
  block?: number;
  /** Root payload fields the node holds (a root payload only). */
  fields?: string[];
  /** The block named this region with `region` and the pin was honored. */
  pinned?: boolean;
}

export interface RegionBinding {
  /** The region's name. */
  name: string;
  /** The blocks bound to the region within its `max`, in source order. */
  blocks: BoundBlock[];
  /** Blocks no region had room for, drawn here beyond `max` (the overflow region only). */
  overflow: BoundBlock[];
}

export interface RegionBindingResult {
  /** Every region of the template in reading order, with what it holds. */
  regions: RegionBinding[];
  /** Blocks drawn in an implicit row below the grid: the layout has no overflow region. */
  below: BoundBlock[];
  diagnostics: RegionBindingDiagnostic[];
}

export interface BindRegionsOptions {
  /** Index used in the reported paths; defaults to 0. */
  slideIndex?: number;
}

const FIELDS = ['text', 'list', 'bullets', 'image', 'video', 'views', 'embed', 'model', 'chart', 'table', 'code', 'metric', 'quote', 'timeline', 'diagram', 'math', 'shape', 'path'] as const;
const FIELD_KINDS: Readonly<Record<string, RegionKind>> = { text: 'text', math: 'text', bullets: 'text', list: 'list', image: 'image', video: 'video', embed: 'embed', model: 'model', chart: 'chart', table: 'table', code: 'code', metric: 'metric', quote: 'quote', shape: 'shape', path: 'shape', timeline: 'timeline', diagram: 'diagram' };
const IMAGE_EDGES = ['start', 'end', 'top', 'bottom'];
const record = (value: unknown): Record<string, any> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {};
const empty = (value: unknown) => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);

/** opf#1865: a block of views is what its first view is, the one that is drawn. */
const fieldKind = (field: string, value: Record<string, any>): RegionKind =>
  field !== 'views' ? FIELD_KINDS[field]! : blockKind(Array.isArray(value.views) ? value.views[0] : undefined);

/** The content kind of a block: `group` for a content group, else its `type` or the kind of its first payload field. */
export function blockKind(block: unknown): RegionKind {
  const value = record(block);
  if (Array.isArray(value.blocks)) return 'group';
  // SH-02: a preset without an image, or a custom path, is a shape block (with its text inside).
  if (isShapeBlock(value)) return 'shape';
  if (typeof value.type === 'string' && value.type !== 'group' && Object.values(FIELD_KINDS).includes(value.type as RegionKind)) return value.type as RegionKind;
  const field = FIELDS.find(name => value[name] !== undefined);
  return field ? fieldKind(field, value) : 'text';
}

/** The leaf kinds of a content group, recursively. */
function leafKinds(block: Record<string, any>, into = new Set<RegionKind>(), depth = 0): Set<RegionKind> {
  if (depth > 32) return into;
  for (const child of Array.isArray(block.blocks) ? block.blocks : []) {
    const value = record(child);
    if (Array.isArray(value.blocks)) leafKinds(value, into, depth + 1);
    else into.add(blockKind(value));
  }
  return into;
}

/** Whether a region takes a block: its kind is accepted, or a group whose every leaf kind is accepted. */
export function regionAccepts(region: { readonly accepts: readonly string[] }, block: unknown): boolean {
  const kind = blockKind(block);
  // FR-08: kindAccepted reads the implied kinds (an embed where a video is accepted); no layout record has to list 'embed'.
  if (kindAccepted(region.accepts, kind)) return true;
  // SH-02: a shape is a figure, so a region that takes pictures takes it too.
  if (kind === 'shape' && region.accepts.includes('image')) return true;
  if (kind !== 'group') return false;
  const kinds = leafKinds(record(block));
  return kinds.size > 0 && [...kinds].every(leaf => kindAccepted(region.accepts, leaf));
}

/**
 * The top-level image blocks that take a band of their own (`placement`): the first on each edge. They never occupy a
 * region. Composition places exactly these.
 */
export function placedImageBlocks(slide: unknown): Set<number> {
  const value = record(slide);
  const placed = new Set<number>();
  // A slide whose blocks name cells of its grid places none of them at an edge (validate reports the placement).
  if (!Array.isArray(value.blocks) || cellBlocks(value)) return placed;
  const used = new Set<string>();
  value.blocks.forEach((block: unknown, index: number) => {
    const host = record(block);
    if (Array.isArray(host.blocks) || !isPlacedPicture(host)) return;
    const edge = record(record(host.image).placement).edge;
    if (!IMAGE_EDGES.includes(edge) || used.has(edge)) return;
    used.add(edge);
    placed.add(index);
  });
  return placed;
}

/**
 * The slide's root nodes in source order, as content binding reads them: each block of `blocks` that is not a placed
 * image (a content group is one node of kind `group`), or the fields of a root payload (`bullets` with `text` are one node).
 * Empty payloads draw nothing and are not nodes.
 */
export function rootNodes(slide: unknown, slideIndex = 0): (BoundBlock & { value: Record<string, any> })[] {
  const value = record(slide), base = `slides.${slideIndex}`;
  if (Array.isArray(value.blocks)) {
    const placed = placedImageBlocks(value);
    return value.blocks.flatMap((block: unknown, index: number) => {
      const host = record(block);
      if (placed.has(index)) return [];
      if (!Array.isArray(host.blocks) && FIELDS.every(field => empty(host[field]))) return [];
      if (Array.isArray(host.blocks) && !host.blocks.length) return [];
      return [{ path: `${base}.blocks.${index}`, kind: blockKind(host), block: index, value: host }];
    });
  }
  const nodes: (BoundBlock & { value: Record<string, any> })[] = [];
  for (const field of FIELDS) {
    if (empty(value[field]) || field === 'bullets' && !empty(value.text)) continue;
    const fields = field === 'text' && !empty(value.bullets) ? ['text', 'bullets'] : [field];
    nodes.push({ path: `${base}.${field}`, kind: fieldKind(field, value), fields, value: Object.fromEntries(fields.map(name => [name, value[name]])) });
  }
  return nodes;
}

/** Role rank of a region for a block kind (content binding, step 2): pictures prefer media regions, everything else primary ones. */
export function regionRoleRank(role: LayoutRegion['role'], kind: RegionKind): number {
  const media = kind === 'image' || kind === 'video' || kind === 'embed' || kind === 'model';
  return media ? { media: 0, primary: 1, supporting: 2 }[role] : { primary: 0, supporting: 1, media: 2 }[role];
}

/**
 * Bind a slide's content to the regions of a template layout (OPF 0.19, design section 3). Pure: no geometry.
 *
 * 1. **Pins.** A block with `region: "<name>"` goes to that region, in source order, when the region exists, accepts the
 *    block's kind and has room; otherwise the pin is ignored with `region-unknown`, `region-kind` or `region-full` and the
 *    block joins step 2.
 * 2. **Everything else, in source order.** Of the regions that accept the block and have room, the block goes to the one
 *    with the lowest role rank (`regionRoleRank`), then the first in reading order.
 * 3. **No candidate.** The block goes to the overflow region whatever its `accepts` while it has room; beyond that it is
 *    drawn there anyway (`layout-unplaced`, which `paginate` resolves with a continuation slide). A layout with no overflow
 *    region draws it in an implicit row below the grid (`layout-unplaced` too).
 *
 * A cell word (`top:start`; the cells of a slide without a layout) names no region of a layout: `region-unknown`, and the block is bound
 * as if it had no pin.
 */
export function bindRegions(slide: unknown, layout: unknown, options: BindRegionsOptions = {}): RegionBindingResult {
  const template: LayoutTemplate = layoutTemplate(layout);
  const value = record(slide), index = options.slideIndex ?? 0;
  const regions: RegionBinding[] = template.regions.map(region => ({ name: region.name, blocks: [], overflow: [] }));
  const result: RegionBindingResult = { regions, below: [], diagnostics: [] };
  const byName = new Map(template.regions.map((region, order) => [region.name, { region, binding: regions[order]!, order }]));
  const room = (name: string) => { const entry = byName.get(name)!; return entry.binding.blocks.length < entry.region.max; };
  const nodes = rootNodes(value, index);
  const rest: typeof nodes = [];
  for (const node of nodes) {
    const pin = node.block !== undefined ? node.value.region : undefined;
    if (typeof pin !== 'string') { rest.push(node); continue; }
    const target = byName.get(pin), pinPath = `${node.path}.region`;
    if (!target) result.diagnostics.push({ code: 'region-unknown', path: pinPath, region: pin, message: `The layout has no region '${pin}'; the block is placed by its kind instead.${isGridCell(pin) ? ` '${pin}' is a cell of a slide without a layout.` : ''}` });
    else if (!regionAccepts(target.region, node.value)) result.diagnostics.push({ code: 'region-kind', path: pinPath, region: pin, message: `Region '${pin}' does not accept ${node.kind} content (it accepts ${target.region.accepts.join(', ')}); the block is placed by its kind instead.` });
    else if (!room(pin)) result.diagnostics.push({ code: 'region-full', path: pinPath, region: pin, message: `Region '${pin}' already holds its ${target.region.max} block${target.region.max === 1 ? '' : 's'}; the block is placed by its kind instead.` });
    else { target.binding.blocks.push({ path: node.path, kind: node.kind, block: node.block!, pinned: true }); continue; }
    rest.push(node);
  }
  const overflowName = template.overflowRegion;
  for (const node of rest) {
    const bound: BoundBlock = { path: node.path, kind: node.kind, ...(node.block !== undefined ? { block: node.block } : {}), ...(node.fields ? { fields: node.fields } : {}) };
    let best: { rank: number; order: number; name: string } | undefined;
    for (const [name, entry] of byName) {
      if (!regionAccepts(entry.region, node.value) || !room(name)) continue;
      const rank = regionRoleRank(entry.region.role, node.kind);
      if (!best || rank < best.rank || rank === best.rank && entry.order < best.order) best = { rank, order: entry.order, name };
    }
    if (best) { byName.get(best.name)!.binding.blocks.push(bound); continue; }
    if (overflowName === undefined) {
      result.below.push(bound);
      result.diagnostics.push({ code: 'layout-unplaced', path: node.path, message: 'No region of the layout takes this block; it is drawn below the layout\'s grid. Choose another layout, pin it to a region, or paginate.' });
      continue;
    }
    const overflow = byName.get(overflowName)!;
    if (room(overflowName)) { overflow.binding.blocks.push(bound); continue; }
    overflow.binding.overflow.push(bound);
    result.diagnostics.push({ code: 'layout-unplaced', path: node.path, region: overflowName, message: `No region of the layout has room for this block; it is drawn in '${overflowName}' beyond its ${overflow.region.max} block${overflow.region.max === 1 ? '' : 's'}. Paginate to move it to a continuation slide, choose another layout, or remove a block.` });
  }
  // LH-122: step 2 keeps source order across regions where the layout allows it. A block it bound to a region on the wrong side of
  // another bound block moves to the equally ranked region that accepts it, has room and leaves it out of order with the fewest blocks.
  // Being drawn before a block it follows in the source (met before its context) weighs more than being drawn after one it precedes, so
  // a block between two others stays after the first. A layout with a lead region over its primary region (the timeline layout's lead
  // and notes) then takes a text authored before the timeline as the lead, and one after it (or between two timelines) as a note.
  const order = new Map(nodes.map((node, position) => [node.path, position]));
  const regionAt = new Map<string, number>();
  for (const { binding, order: at } of byName.values()) for (const block of binding.blocks) regionAt.set(block.path, at);
  const outOfOrder = (path: string, at: number) => {
    let count = 0;
    for (const [other, region] of regionAt) {
      if (other === path || region === at) continue;
      if (order.get(other)! < order.get(path)!) { if (region > at) count += nodes.length + 1; } else if (region < at) count++;
    }
    return count;
  };
  for (const node of rest) {
    const from = regionAt.get(node.path), current = [...byName.values()].find(entry => entry.order === from);
    if (!current || !regionAccepts(current.region, node.value)) continue;
    const rank = regionRoleRank(current.region.role, node.kind);
    let best = { entry: current, count: outOfOrder(node.path, current.order) };
    if (!best.count) continue;
    for (const [name, entry] of byName) {
      if (entry === current || !regionAccepts(entry.region, node.value) || !room(name) || regionRoleRank(entry.region.role, node.kind) !== rank) continue;
      const count = outOfOrder(node.path, entry.order);
      if (count < best.count) best = { entry, count };
    }
    if (best.entry === current) continue;
    const moved = current.binding.blocks.splice(current.binding.blocks.findIndex(block => block.path === node.path), 1)[0]!;
    best.entry.binding.blocks.push(moved);
    regionAt.set(node.path, best.entry.order);
  }
  // Within a region, blocks keep source order whatever step bound them.
  for (const binding of regions) binding.blocks.sort((a, b) => order.get(a.path)! - order.get(b.path)!);
  return result;
}
