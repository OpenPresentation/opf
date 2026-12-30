// OPF 0.41: the trendline of a series (`chart.series[].trendline`): a line fitted to its values, as PowerPoint computes it. The preview draws
// it and the PPTX export writes PowerPoint's own c:trendline, which PowerPoint fits again when the data changes.
//
// A category chart counts its categories 1, 2, 3; a scatter or bubble chart uses its X values. Least squares: a straight line in x and y
// (linear), in x and ln y (exponential), in ln x and y (logarithmic) or in ln x and ln y (power), a polynomial of the stated order, and the
// mean of the last `period` values (moving-average).
import { chartNumber, type ResolvedChartData } from './chart-data.js';
import { chartSeriesStyles, type ChartLineStyle } from './chart-style.js';

export const CHART_TRENDLINE_TYPES = ['linear', 'exponential', 'logarithmic', 'polynomial', 'power', 'moving-average'] as const;
export type ChartTrendlineType = (typeof CHART_TRENDLINE_TYPES)[number];
/** The width of a trendline that states none, in reference pixels (1.5 points). */
export const CHART_TRENDLINE_WIDTH = 2;

export interface ChartTrendline {
  type: ChartTrendlineType;
  /** The highest power of a polynomial, 2 to 6. */
  order?: number;
  /** The number of values a moving average takes the mean of. */
  period?: number;
  /** How far past the last and before the first point the line runs, in X units; scatter and bubble charts only. */
  forward?: number;
  backward?: number;
  stroke?: ChartLineStyle | false;
}

type Point = readonly [x: number, y: number];

// The coefficients c0, c1, ... of the polynomial of `order` nearest the points. The x values are centered and scaled first, so high powers of large ones stay exact.
function polynomial(points: readonly Point[], order: number): ((x: number) => number) | undefined {
  const xs = points.map(([x]) => x), middle = xs.reduce((sum, x) => sum + x, 0) / xs.length, reach = Math.max(...xs.map(x => Math.abs(x - middle))) || 1;
  const size = order + 1, rows = Array.from({ length: size }, () => new Array<number>(size + 1).fill(0));
  for (const [x, y] of points) {
    const t = (x - middle) / reach;
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) rows[i]![j]! += t ** (i + j);
      rows[i]![size]! += y * t ** i;
    }
  }
  for (let column = 0; column < size; column++) {
    let pivot = column;
    for (let row = column + 1; row < size; row++) if (Math.abs(rows[row]![column]!) > Math.abs(rows[pivot]![column]!)) pivot = row;
    if (Math.abs(rows[pivot]![column]!) < 1e-10) return undefined;
    [rows[column], rows[pivot]] = [rows[pivot]!, rows[column]!];
    for (let row = 0; row < size; row++) if (row !== column) {
      const factor = rows[row]![column]! / rows[column]![column]!;
      for (let k = column; k <= size; k++) rows[row]![k]! -= factor * rows[column]![k]!;
    }
  }
  const c = rows.map((row, i) => row[size]! / row[i]!);
  return x => { const t = (x - middle) / reach; return c.reduceRight((sum, value) => sum * t + value, 0); };
}

/** The fitted line of `points` (in order), as the points of a polyline in data units; undefined where the values allow none. `curved` draws a straight fit in steps too, for an axis in powers of ten. */
export function chartTrendlinePoints(line: ChartTrendline, points: readonly Point[], curved = false): [number, number][] | undefined {
  if (line.type === 'moving-average') {
    const period = line.period ?? 2;
    if (points.length < period || period < 2) return undefined;
    const means = points.flatMap(([x], index): [number, number][] => index + 1 < period ? [] : [[x, points.slice(index + 1 - period, index + 1).reduce((sum, [, y]) => sum + y, 0) / period]]);
    return means.length > 1 ? means : undefined;
  }
  const xs = points.map(([x]) => x), order = line.type === 'polynomial' ? line.order ?? 2 : 1;
  if (new Set(xs).size <= order) return undefined;
  const logX = line.type === 'logarithmic' || line.type === 'power', logY = line.type === 'exponential' || line.type === 'power';
  if ((logX && xs.some(x => x <= 0)) || (logY && points.some(([, y]) => y <= 0))) return undefined;
  const fit = polynomial(points.map(([x, y]): Point => [logX ? Math.log(x) : x, logY ? Math.log(y) : y]), order);
  if (!fit) return undefined;
  const at = (x: number): number => { const y = fit(logX ? Math.log(x) : x); return logY ? Math.exp(y) : y; };
  let from = Math.min(...xs) - (line.backward ?? 0);
  const to = Math.max(...xs) + (line.forward ?? 0);
  if (logX && from <= 0) from = Math.min(...xs);
  const steps = line.type === 'linear' && !curved ? 1 : 64;
  const drawn = Array.from({ length: steps + 1 }, (_, index): [number, number] => { const x = from + (to - from) * index / steps; return [x, at(x)]; });
  return drawn.every(([, y]) => Number.isFinite(y)) ? drawn : undefined;
}

/** The trendline of each plotted series with the points it is fitted to: `points` of series j, in row order. */
export function chartTrendlines(chart: unknown, data: ResolvedChartData): { series: number; name: string; line: ChartTrendline; points: [number, number][] }[] {
  if (!data.ok) return [];
  const xy = data.hasX === true, first = xy ? 2 : 1, names = data.columns.slice(first).map(name => String(name ?? ''));
  const styles = chartSeriesStyles(chart, names, data.rows.map(row => row[0]));
  return (styles ?? []).flatMap((style, series) => !style?.trendline ? [] : [{
    series, name: names[series]!, line: style.trendline,
    points: data.rows.flatMap((row, index): [number, number][] => { const x = xy ? chartNumber(row[1]) : index + 1, y = chartNumber(row[first + series]); return x === null || y === null ? [] : [[x, y]]; }),
  }]);
}

/** The X and Y values an axis makes room for, so no trendline leaves the plot. A line does not take an axis of positive values below zero. */
export function chartTrendlineExtents(chart: unknown, data: ResolvedChartData, among?: (series: number) => boolean): { x: number[]; y: number[] } {
  const out = { x: [] as number[], y: [] as number[] };
  for (const { series, line, points } of chartTrendlines(chart, data)) {
    const drawn = !among || among(series) ? chartTrendlinePoints(line, points) : undefined;
    if (!drawn) continue;
    const positive = points.every(([, y]) => y >= 0), positiveX = points.every(([x]) => x > 0);
    out.x.push(...drawn.map(([x]) => x).filter(x => !positiveX || x > 0));
    out.y.push(...drawn.map(([, y]) => y).filter(y => !positive || y > 0));
  }
  return out;
}

const WHY: Record<ChartTrendlineType, string> = {
  linear: 'needs two points', polynomial: 'needs more points than its order', 'moving-average': 'needs more values than its period',
  exponential: 'needs two points, all above zero', logarithmic: 'needs two points, their X values above zero', power: 'needs two points, X and Y above zero',
};
/** Why a series has no trendline although one is stated: its position in the plotted series, its name and the reason. */
export const chartTrendlineGaps = (chart: unknown, data: ResolvedChartData): { name: string; reason: string }[] => chartTrendlines(chart, data).flatMap(({ name, line, points }) => chartTrendlinePoints(line, points) ? [] : [{ name, reason: WHY[line.type] }]);
