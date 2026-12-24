/**
 * Pure geometry of OPF 0.19 layout templates: the grid sequence of a flowing region, track sizing, the collapse of empty
 * areas and the column breaks of a long list. `composeSlide` measures content and calls these; nothing here measures text.
 */
import type { LayoutBox } from './composition.js';

/** How a region's blocks are arranged on one slide. */
export interface FlowShape {
  /** Columns of the full rows. */
  columns: number;
  rows: number;
  /** Blocks in each row, top to bottom; only the last row can be short. */
  perRow: number[];
}

/**
 * The `grid` flow by block count. In a landscape region: 1 fills it; 2 side by side; 3 in a row; 4 as 2 x 2; 5 as 3 + 2;
 * 6 as 3 x 2; 7 to 12 in rows of at most four. In a portrait region (taller than wide) rows and columns swap: 2 and 3
 * stacked, 4 as 2 x 2, 5 as 2 + 2 + 1, 6 as 2 x 3, 7 to 12 in three rows.
 * LH-47: the rows are balanced: as many rows as the widest row needs, filled evenly with the fuller rows first, so no row is
 * more than one cell short of another (9 as 3 x 3 instead of 4 + 4 + 1, 10 as 4 + 3 + 3; portrait 7 as 3 + 2 + 2).
 */
export function gridFlowShape(count: number, landscape: boolean): FlowShape {
  if (!Number.isInteger(count) || count < 1) return { columns: 1, rows: 0, perRow: [] };
  let columns: number;
  if (landscape) columns = count <= 3 ? count : count === 4 ? 2 : count <= 6 ? 3 : 4;
  else columns = count <= 3 ? 1 : count <= 6 ? 2 : Math.ceil(count / 3);
  const rows = Math.ceil(count / columns), base = Math.floor(count / rows), extra = count % rows;
  const perRow = Array.from({ length: rows }, (_, row) => base + (row < extra ? 1 : 0));
  return { columns: perRow[0]!, rows, perRow };
}

/** LH-42: `listColumns: "auto"` never deals a list of this many entries or fewer across columns. */
export const LIST_WHOLE_ENTRIES = 6;

/**
 * LH-42: the grid of a region that holds 2 or more lists, one list per cell: `count` columns for up to 4 lists, 3 columns when
 * the count is a multiple of 3, otherwise 4. When the region is too narrow for that many (`maxColumns`), the rows the widest
 * allowed count needs are filled evenly instead (4 lists in 3 columns are 2 x 2, not 3 + 1). The rows are balanced (TEA-1): no row is
 * more than one list short of another (5 lists are 3 + 2, 10 are 4 + 3 + 3).
 */
export function listGridShape(count: number, maxColumns = 4): FlowShape {
  if (!Number.isInteger(count) || count < 1) return { columns: 1, rows: 0, perRow: [] };
  const wanted = count <= 4 ? count : count % 3 === 0 ? 3 : 4, limit = Math.max(1, Math.floor(maxColumns));
  const columns = wanted <= limit ? wanted : Math.ceil(count / Math.ceil(count / limit));
  // TEA-1: the rows are balanced (LH-47), so no row is more than one list short of another: 5 lists are 3 + 2, not 4 + 1.
  const rows = Math.ceil(count / columns), base = Math.floor(count / rows), extra = count % rows;
  const perRow = Array.from({ length: rows }, (_, row) => base + (row < extra ? 1 : 0));
  return { columns: perRow[0]!, rows, perRow };
}

/** One row (`row`), one column (`column`) or the grid sequence (`grid`) for `count` blocks. */
export function flowShape(arrangement: 'grid' | 'row' | 'column', count: number, landscape: boolean): FlowShape {
  if (count < 1) return { columns: 1, rows: 0, perRow: [] };
  if (arrangement === 'row') return { columns: count, rows: 1, perRow: [count] };
  if (arrangement === 'column') return { columns: 1, rows: count, perRow: Array.from({ length: count }, () => 1) };
  return gridFlowShape(count, landscape);
}

/**
 * The cells of a flow shape inside `box`, in block order (row by row). Rows have equal heights and full rows equal
 * widths; a short row keeps the column width of the full rows and is centered, or, with `stretch` (LH-47), its cells share
 * the full width. `gap` is clamped so no cell is thinner than the gaps around it.
 */
export function flowCells(shape: FlowShape, box: LayoutBox, requestedGap: number, stretch = false): { cells: LayoutBox[]; gap: number } {
  if (!shape.rows) return { cells: [], gap: requestedGap };
  const gap = Math.max(0, Math.min(requestedGap, box.width / (shape.columns * 2), box.height / (shape.rows * 2)));
  const width = (box.width - gap * (shape.columns - 1)) / shape.columns;
  const height = (box.height - gap * (shape.rows - 1)) / shape.rows;
  const cells: LayoutBox[] = [];
  shape.perRow.forEach((count, row) => {
    const own = stretch ? (box.width - gap * (count - 1)) / count : width;
    const used = count * own + (count - 1) * gap, start = box.x + (box.width - used) / 2;
    for (let column = 0; column < count; column++) cells.push({ x: count === shape.columns ? box.x + column * (width + gap) : start + column * (own + gap), y: box.y + row * (height + gap), width: own, height });
  });
  return { cells, gap };
}

/**
 * Row heights: `auto` rows take the height they need (`needs`, capped at half of `total`; 0 for a row whose areas are
 * all empty), and the numeric rows share the rest in proportion. Gaps separate the rows that have height.
 */
export function rowHeights(sizes: readonly (number | 'auto')[], needs: readonly number[], total: number, gap: number): number[] {
  const auto = sizes.map((size, index) => size === 'auto' ? Math.max(0, Math.min(needs[index] ?? 0, total / 2)) : 0);
  const visible = sizes.filter((size, index) => size !== 'auto' || auto[index]! > 0).length;
  const numeric = sizes.reduce<number>((sum, size) => sum + (size === 'auto' ? 0 : size), 0);
  const rest = Math.max(0, total - auto.reduce((a, b) => a + b, 0) - Math.max(0, visible - 1) * gap);
  return sizes.map((size, index) => size === 'auto' ? auto[index]! : numeric > 0 ? rest * size / numeric : 0);
}

/** Column widths: the columns share `total` minus the gaps in proportion. */
export function columnWidths(sizes: readonly number[], total: number, gap: number): number[] {
  const sum = sizes.reduce((a, b) => a + b, 0);
  const rest = Math.max(0, total - Math.max(0, sizes.length - 1) * gap);
  return sizes.map(size => sum > 0 ? rest * size / sum : 0);
}

/** A rectangle of cells. */
export interface CellRect { row: number; column: number; rowSpan: number; columnSpan: number }

/**
 * Collapse empty areas into neighbors (design section 3). `grid[row][column]` is an area name or `.`; `empty` names the
 * areas with nothing to show; `heading` tells heading areas apart. Each empty area joins a neighbor that shares the full
 * length of one of its edges and is not itself empty, trying the start side, the end side, below and above, a body area
 * before a heading area. `absorbs` can rule an area out as a target. Returns the new owner grid and, for each collapsed area, the area it joined. Never changes `grid`.
 */
export function collapseAreas(grid: readonly (readonly string[])[], empty: ReadonlySet<string>, heading: (name: string) => boolean, absorbs: (name: string) => boolean = () => true): { grid: string[][]; joined: Map<string, string> } {
  const owner = grid.map(row => [...row]);
  const joined = new Map<string, string>();
  const rect = (name: string): CellRect | undefined => {
    let top = Infinity, left = Infinity, bottom = -1, right = -1;
    owner.forEach((row, r) => { row.forEach((cell, c) => { if (cell === name) { top = Math.min(top, r); left = Math.min(left, c); bottom = Math.max(bottom, r); right = Math.max(right, c); } }); });
    return bottom < 0 ? undefined : { row: top, column: left, rowSpan: bottom - top + 1, columnSpan: right - left + 1 };
  };
  const order: string[] = [];
  for (const row of owner) for (const cell of row) if (cell !== '.' && !order.includes(cell)) order.push(cell);
  const pending = order.filter(name => empty.has(name));
  let changed = true;
  while (changed) {
    changed = false;
    for (const name of pending) {
      if (joined.has(name)) continue;
      const own = rect(name);
      if (!own) continue;
      const neighbor = (side: 'start' | 'end' | 'below' | 'above'): string | undefined => {
        const cells: string[] = [];
        if (side === 'start' || side === 'end') {
          const column = side === 'start' ? own.column - 1 : own.column + own.columnSpan;
          if (column < 0 || column >= (owner[0]?.length ?? 0)) return undefined;
          for (let r = own.row; r < own.row + own.rowSpan; r++) cells.push(owner[r]![column]!);
        } else {
          const row = side === 'above' ? own.row - 1 : own.row + own.rowSpan;
          if (row < 0 || row >= owner.length) return undefined;
          for (let c = own.column; c < own.column + own.columnSpan; c++) cells.push(owner[row]![c]!);
        }
        const candidate = cells[0];
        if (candidate === undefined || candidate === '.' || candidate === name || cells.some(cell => cell !== candidate)) return undefined;
        if (empty.has(candidate) || !absorbs(candidate)) return undefined;
        const other = rect(candidate)!;
        const fits = side === 'start' || side === 'end' ? other.row === own.row && other.rowSpan === own.rowSpan : other.column === own.column && other.columnSpan === own.columnSpan;
        return fits ? candidate : undefined;
      };
      const sides = ['start', 'end', 'below', 'above'] as const;
      let target: string | undefined;
      for (const body of [true, false]) {
        for (const side of sides) {
          const candidate = neighbor(side);
          if (candidate !== undefined && heading(candidate) !== body) { target = candidate; break; }
        }
        if (target !== undefined) break;
      }
      if (target === undefined) continue;
      for (const row of owner) row.forEach((cell, c) => { if (cell === name) row[c] = target!; });
      joined.set(name, target);
      changed = true;
    }
  }
  return { grid: owner, joined };
}

/** The cell rectangle of every area in an owner grid. */
export function areaRects(grid: readonly (readonly string[])[]): Map<string, CellRect> {
  const rects = new Map<string, CellRect>();
  grid.forEach((row, r) => { row.forEach((name, c) => {
    if (name === '.') return;
    const found = rects.get(name);
    if (!found) rects.set(name, { row: r, column: c, rowSpan: 1, columnSpan: 1 });
    else { found.rowSpan = Math.max(found.rowSpan, r - found.row + 1); found.columnSpan = Math.max(found.columnSpan, c - found.column + 1); }
  }); });
  return rects;
}

/**
 * Column breaks of a list laid out in `count` columns: indexes where a column starts after the first, chosen between
 * items (never inside one, and never before a nested item, which stays with its parent) so the tallest column is as short
 * as possible. `heights` are the items' heights in one column; `levels` their nesting levels.
 */
export function listColumnBreaks(heights: readonly number[], levels: readonly number[], count: number): number[] {
  const n = heights.length;
  if (count <= 1 || n < 2) return [];
  const allowed = Array.from({ length: n }, (_, index) => index > 0 && (levels[index] ?? 0) === 0);
  const prefix = [0];
  for (const height of heights) prefix.push(prefix.at(-1)! + height);
  const span = (from: number, to: number) => prefix[to]! - prefix[from]!;
  // best[k][i]: the smallest tallest column for items i.. in k columns, with the break that achieves it.
  const memo = new Map<string, { cost: number; breaks: number[] }>();
  const solve = (start: number, columns: number): { cost: number; breaks: number[] } => {
    const key = `${start}:${columns}`;
    const found = memo.get(key);
    if (found) return found;
    let best = { cost: span(start, n), breaks: [] as number[] };
    if (columns > 1) for (let next = start + 1; next < n; next++) {
      if (!allowed[next]) continue;
      const rest = solve(next, columns - 1);
      const cost = Math.max(span(start, next), rest.cost);
      // C09: of breaks that keep the tallest column as short, the later one wins, so the first columns are the longer (7 as 4 + 3).
      if (cost < best.cost - 1e-9 || (best.breaks.length && cost <= best.cost + 1e-9)) best = { cost, breaks: [next, ...rest.breaks] };
    }
    memo.set(key, best);
    return best;
  };
  return solve(0, count).breaks;
}

/** What a row of a slide's grid holds, for `allocateRows`. */
export interface RowDemand {
  size: number | 'auto';
  /** The height the row's content needs at the starting size (0 for an empty row). */
  need: number;
  /** The height it needs at the smallest size it may take (WI-1); 0 or absent: it can shrink to nothing (a numeric row: no more than `need` is known). */
  floor?: number;
  /** `heading`: an auto row sized by a heading area; `below`: the implicit row of content no region took; `body`: anything else. */
  kind: 'heading' | 'body' | 'below';
  /** FR-19: a heading row whose headings stand alone and request a size of their own takes what they need up to the whole content box. */
  whole?: true;
}

/**
 * Row heights of a slide's template grid, so that no row with content is squeezed to nothing (RR-79, RR-81 review):
 * 1. A heading `auto` row takes what its headings need, at most half the content box (all of it for a row marked `whole`, FR-19).
 * 2. The numeric rows keep at least what their content needs, up to half of the space under the headings, and what it needs at the
 *    smallest size (their `floor`: a dense table) while the other rows keep theirs: a note under the table shrinks before the table spills over it.
 * 3. The other `auto` rows take what they need from what is left (WI-1: no fixed cap, so dense content in an `auto` row
 *    keeps its starting size while the space is there); when that is not enough they shrink together, each giving up the
 *    same fraction of what it can give up above its floor (shareHeights), so a one-line note keeps nearly its need beside
 *    a dense neighbor and no row overflows while the floors fit.
 * 4. The numeric rows share the rest in proportion to their sizes. An `auto` row with nothing in it has no height and no gap.
 */
export function allocateRows(rows: readonly RowDemand[], total: number, gap: number): number[] {
  const auto = rows.map(row => row.size === 'auto' ? Math.max(0, Math.min(row.need, row.kind === 'heading' && row.whole !== true ? total / 2 : total)) : 0);
  const visible = rows.filter((row, index) => row.size !== 'auto' || auto[index]! > 0).length;
  const headings = rows.reduce((sum, row, index) => sum + (row.kind === 'heading' ? auto[index]! : 0), 0);
  const space = Math.max(0, total - headings - Math.max(0, visible - 1) * gap);
  const numeric = rows.reduce<number>((sum, row) => sum + (row.size === 'auto' ? 0 : row.size), 0);
  const numericNeed = rows.reduce((sum, row) => sum + (row.size === 'auto' ? 0 : Math.max(0, row.need)), 0);
  const bodyRows = rows.flatMap((row, index) => row.size === 'auto' && row.kind !== 'heading' ? [index] : []);
  const numericFloor = rows.reduce((sum, row) => sum + (row.size === 'auto' ? 0 : Math.min(Math.max(0, row.floor ?? 0), Math.max(0, row.need))), 0);
  const autoFloor = bodyRows.reduce((sum, index) => sum + Math.min(auto[index]!, Math.max(0, rows[index]!.floor ?? 0)), 0);
  const reserve = numeric > 0 ? Math.max(Math.min(numericNeed, space / 2), Math.min(numericFloor, space - autoFloor)) : 0;
  const fitted = shareHeights(bodyRows.map(index => auto[index]!), bodyRows.map(index => rows[index]!.floor ?? 0), Math.max(0, space - reserve));
  const heights = rows.map((row, index) => row.size === 'auto' ? (row.kind === 'heading' ? auto[index]! : fitted[bodyRows.indexOf(index)]!) : 0);
  const rest = Math.max(0, space - heights.reduce((sum, height, index) => sum + (rows[index]!.kind === 'heading' ? 0 : height), 0));
  return rows.map((row, index) => row.size === 'auto' ? heights[index]! : numeric > 0 ? rest * row.size / numeric : 0);
}

/**
 * Heights for lengths that share `total` (WI-1): `needs[i]` is what entry i needs at its starting size and `floors[i]` what
 * it needs at the smallest size it may take (missing floors are 0). When the needs fit, each entry takes its need and the
 * rest is left over. Otherwise every entry gives up the same fraction of what it can give up (need minus floor), so no
 * entry is squeezed below its floor while the floors fit, and an entry that cannot shrink (a one-line note) keeps nearly
 * its need. When even the floors do not fit, the entries share `total` in proportion to their floors.
 */
export function shareHeights(needs: readonly number[], floors: readonly number[], total: number): number[] {
  const space = Math.max(0, total);
  const need = needs.map(value => Number.isFinite(value) ? Math.max(0, value) : 0);
  const floor = need.map((value, index) => Math.min(value, Math.max(0, Number.isFinite(floors[index]) ? floors[index]! : 0)));
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const needed = sum(need), lowest = sum(floor);
  if (needed <= space) return need;
  if (lowest < space) {
    const give = (needed - space) / (needed - lowest);
    return need.map((value, index) => value - give * (value - floor[index]!));
  }
  return lowest > 0 ? floor.map(value => value * space / lowest) : need.map(() => 0);
}
