// 0.38: the sunburst chart (chart.type 'sunburst', a chartex cx:series layoutId="sunburst") and the stock chart's shared constants (chart.type
// 'stock', a c:stockChart). Core owns the hierarchy a sunburst draws, so the preview and the PPTX export agree on its segments, their order,
// their colors and which of them a highlight names.
//
// A sunburst's rows are paths through a hierarchy: the category column is the innermost ring, each level column (mapping.levels) the next
// ring outwards, and the value column the size of the row's leaf. A row whose deeper level cells are empty ends at the last level it fills
// (its leaf is on an inner ring, as PowerPoint draws it). Each segment's angle is in proportion to the summed positive values below it;
// rows whose value is not a positive number add nothing. The segments inside one parent run from the largest to the smallest, clockwise from
// twelve o'clock, equals in the order of the rows, as PowerPoint lays them out (opf#1733); their colors keep the order of the rows.

/**
 * opf#1733: the share of the radius the hole of a sunburst of `depth` rings takes. Every ring takes the same share, as PowerPoint draws them
 * (measured 2026-12-24 with one to four rings: 1/2, 1/3, 1/4 and 1/5 of the radius).
 */
export function chartSunburstHole(depth: number): number {
  return 1 / (Math.max(1, depth) + 1);
}
/** How far a segment one ring further out is mixed toward the surface from its parent's color, per ring (tints of the branch's color). */
export const CHART_SUNBURST_TINT_STEP = 0.28;
/** The most a segment is mixed toward the surface, however deep its ring. */
export const CHART_SUNBURST_TINT_MAX = 0.7;

/** 0.38: the stock chart's up/down bars: c:upDownBars/c:gapWidth, the chart designer's candlestick bodies. */
export const CHART_STOCK_GAP_WIDTH = 70;
/** The width of the stock chart's high-low wick, in points (c:hiLowLines a:ln w 19050). */
export const CHART_STOCK_WICK_WIDTH = 1.5;
/** OPF 0.41: the length of the dash at the close of a stock chart without an opening price, in points (a c:marker dash of this size). */
export const CHART_STOCK_CLOSE_WIDTH = 10;

/** One segment of a sunburst. */
export interface ChartSunburstNode {
  /** The cell text that names the segment. */
  name: string;
  /** The ring, 0 for the innermost (the category column). */
  level: number;
  /** The names from the innermost ring to this segment. */
  path: string[];
  /** The summed positive values of the rows below the segment. */
  value: number;
  /** Where the segment starts and ends, as shares of the full turn (0 is twelve o'clock, clockwise). */
  start: number;
  end: number;
  /** The index of its innermost ancestor (its own index for a top-level segment) among the top-level segments: its palette color. */
  branch: number;
  /** The index of its parent segment in the plan's nodes, or -1 for a top-level segment. */
  parent: number;
  /** The rows the segment sums (in row order). */
  rows: number[];
  /** True when no segment lies outside it. */
  leaf: boolean;
}

/** The segments of a sunburst, parents before their children, and the number of rings. */
export interface ChartSunburstPlan {
  nodes: ChartSunburstNode[];
  depth: number;
  total: number;
}

const cellText = (cell: unknown): string => cell === null || cell === undefined ? '' : String(cell);

/**
 * The sunburst's segments for `categories` (the category column's cells), `levels` (one array of cells per level column, from the inner rings
 * outwards) and `values` (the value column, already numbers or null). A row with an empty category is not drawn.
 */
export function chartSunburstPlan(categories: readonly unknown[], levels: readonly (readonly unknown[])[], values: readonly (number | null)[]): ChartSunburstPlan {
  const nodes: ChartSunburstNode[] = [];
  const children = new Map<number, Map<string, number>>();
  const childList = new Map<number, number[]>();
  let depth = 0;
  categories.forEach((category, row) => {
    const names = [cellText(category)];
    for (const level of levels) {
      const name = cellText(level[row]);
      if (name === '') break;
      names.push(name);
    }
    if (names[0] === '') return;
    const raw = values[row];
    const value = typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
    let parent = -1;
    names.forEach((name, level) => {
      let byName = children.get(parent);
      if (!byName) {
        byName = new Map();
        children.set(parent, byName);
      }
      let index = byName.get(name);
      if (index === undefined) {
        index = nodes.length;
        byName.set(name, index);
        const list = childList.get(parent) ?? [];
        list.push(index);
        childList.set(parent, list);
        const branch = parent < 0 ? (childList.get(-1)!.length - 1) : nodes[parent]!.branch;
        nodes.push({name, level, path: names.slice(0, level + 1), value: 0, start: 0, end: 0, branch, parent, rows: [], leaf: true});
        if (parent >= 0) nodes[parent]!.leaf = false;
      }
      const node = nodes[index]!;
      node.value += value;
      node.rows.push(row);
      parent = index;
    });
    depth = Math.max(depth, names.length);
  });
  const total = (childList.get(-1) ?? []).reduce((sum, index) => sum + nodes[index]!.value, 0);
  const place = (parent: number, start: number, span: number, sum: number) => {
    let at = start;
    // The largest first; segments of equal size stand in the reverse of their order in the data, as PowerPoint draws them (16.0.20625).
    for (const index of [...childList.get(parent) ?? []].reverse().sort((a, b) => nodes[b]!.value - nodes[a]!.value)) {
      const node = nodes[index]!;
      const share = sum > 0 ? span * node.value / sum : 0;
      node.start = at;
      node.end = at + share;
      at += share;
      place(index, node.start, share, node.value);
    }
  };
  place(-1, 0, 1, total);
  return {nodes, depth, total};
}

/**
 * Which segments a highlight names: a segment whose own name is in `names`, and every segment inside it. With no named segment, undefined
 * (the chart draws its ordinary colors).
 */
export function chartSunburstHighlight(plan: ChartSunburstPlan, names: readonly string[]): boolean[] | undefined {
  if (!names.length) return undefined;
  const marked = plan.nodes.map(() => false);
  plan.nodes.forEach((node, index) => {
    marked[index] = names.includes(node.name) || (node.parent >= 0 && marked[node.parent] === true);
  });
  return marked.some(Boolean) ? marked : undefined;
}

/** How far a segment on `level` is mixed from its branch's color toward the surface. */
export function chartSunburstTint(level: number): number {
  return Math.min(CHART_SUNBURST_TINT_MAX, Math.max(0, level) * CHART_SUNBURST_TINT_STEP);
}

const channels = (hex: string): number[] | undefined => {
  const match = /^#?([0-9a-f]{6})/i.exec(hex.trim());
  if (!match) return undefined;
  return [0, 2, 4].map(at => parseInt(match[1]!.slice(at, at + 2), 16));
};

/**
 * Each segment's fill as #RRGGBB: its branch's palette color (`palette`, cycling), mixed toward `surface` by its ring (chartSunburstTint).
 * With `highlight` (chartSunburstHighlight), a named segment takes `accent` and every other segment `muted`.
 */
export function chartSunburstColors(plan: ChartSunburstPlan, palette: readonly string[], surface: string, highlight?: {marked: readonly boolean[]; accent: string; muted: string}): string[] {
  const ground = channels(surface) ?? [255, 255, 255];
  return plan.nodes.map((node, index) => {
    if (highlight) return (highlight.marked[index] ? highlight.accent : highlight.muted).toUpperCase().replace(/^#?/, '#').slice(0, 7);
    const base = channels(palette.length ? palette[node.branch % palette.length]! : '#000000') ?? [0, 0, 0];
    const t = chartSunburstTint(node.level);
    return `#${base.map((value, at) => Math.round(value + (ground[at]! - value) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  });
}
