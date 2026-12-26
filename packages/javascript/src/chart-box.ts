// opf#1641: the value labels of a box-and-whisker chart of one series, decided once for the preview and the PPTX export.
//
// PowerPoint labels every value it draws (the quartiles, the median, the mean, the whisker ends and the outliers), at the right or the left
// of its line, and does not move labels that meet; the mean's stands inside the box, in dark text on the fill (measured in PowerPoint
// 16.0.20625, 2026-12-24). Core keeps the median, then the whisker ends, the outliers and the quartiles, as far as each stands clear of
// those kept before it, and leaves the mean to its cross. The export hides the others by PowerPoint's own numbering of a box's points.
import {chartTextSize} from './chart-axis.js';
import {chartNumber, formatDataNumber, type ResolvedChartData} from './chart-data.js';
import {columnGroups, valueLabel, type ChartLayer, type ChartLayerGeometry} from './chart-layer.js';
import {chartNumberLanguage, chartOptionTarget, resolveChartOptions} from './chart-options.js';

/** The statistics of one box, as PowerPoint computes them with `quartileMethod="exclusive"`; the whiskers end at the last value within 1.5 interquartile ranges. */
export interface ChartBoxStatistics { q1: number; median: number; q3: number; mean: number; low: number; high: number; outliers: number[] }

/** The statistics of `values` (blanks are left out), or undefined without a value or when a statistic leaves the finite range. */
export function chartBoxStatistics(values: readonly (number | null)[]): ChartBoxStatistics | undefined {
  const sorted = values.filter((value): value is number => value !== null && Number.isFinite(value)).sort((a, b) => a - b), n = sorted.length;
  if (!n) return undefined;
  const quantile = (p: number): number => {
    const rank = p * (n + 1);
    if (rank <= 1) return sorted[0]!;
    if (rank >= n) return sorted[n - 1]!;
    const lower = Math.floor(rank);
    return sorted[lower - 1]! + (rank - lower) * (sorted[lower]! - sorted[lower - 1]!);
  };
  const q1 = quantile(0.25), median = quantile(0.5), q3 = quantile(0.75), iqr = q3 - q1, mean = sorted.reduce((sum, value) => sum + value, 0) / n;
  if (![q1, median, q3, iqr, mean].every(Number.isFinite)) return undefined;
  const inside = sorted.filter(value => value >= q1 - 1.5 * iqr && value <= q3 + 1.5 * iqr);
  return {q1, median, q3, mean, low: inside[0] ?? q1, high: inside.at(-1) ?? q3, outliers: sorted.filter(value => value < q1 - 1.5 * iqr || value > q3 + 1.5 * iqr)};
}

/** One label: the value `value` of the box of category `group` (first appearance order), at the end of its line. */
export interface ChartBoxLabel { group: number; part: 'median' | 'q1' | 'q3' | 'low' | 'high' | 'outlier'; value: number; text: string }

/** opf#1641: the labels a box-and-whisker chart draws, and the points whose label the export hides (`cx:dataLabelHidden idx`). */
export interface ChartLayerBoxLabels { side: 'left' | 'right'; labels: ChartBoxLabel[]; hidden: number[] }

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The label layer of a box-and-whisker chart with `dataLabels`, or undefined for any other chart. More than one series leaves no room beside a box: every label is hidden. */
export function chartBoxLabels(chart: unknown, data: ResolvedChartData, layer: ChartLayer | undefined, geometry: ChartLayerGeometry): ChartLayerBoxLabels | undefined {
  if (!record(chart) || !data.ok || data.combo) return undefined;
  const target = chartOptionTarget(chart.type), axis = layer?.numericAxes?.value;
  if (target?.kind !== 'box' || !axis || !(axis.max > axis.min)) return undefined;
  const options = resolveChartOptions(chart, target);
  if (!options.dataLabels) return undefined;
  const {box, scale} = geometry, fontPx = chartTextSize({width: box.width, height: box.height, scale, minFontSizePx: geometry.minFontSizePx}) * scale, pad = 10 * scale;
  const lone = data.columns.length === 1, column = lone ? 0 : 1, single = data.columns.length <= 2;
  const groups = new Map<string, (number | null)[]>();
  data.rows.forEach((row, index) => {
    const name = lone ? String(index + 1) : row[0] === null || row[0] === undefined ? '' : String(row[0]);
    groups.set(name, [...groups.get(name) ?? [], chartNumber(row[column])]);
  });
  const format = typeof data.formats[column] === 'string' && data.formats[column] !== '' ? data.formats[column] : undefined;
  const language = chartNumberLanguage(chart, geometry.language), grouped = format === undefined && columnGroups(data, column);
  // The export writes `#,##0` for a column that groups its thousands, so a quartile between two whole numbers is rounded there too.
  const text = (value: number) => grouped ? formatDataNumber(value, '#,##0', language) : valueLabel(value, format, undefined, language);
  // The plot as the preview lays it out, near enough to tell which labels meet: a box takes half its slot, so a quarter of one stands free at each side of it.
  const height = Math.max(1, box.height - 2 * pad - fontPx * 2.25 - (options.axisTitles.category ? fontPx * 1.5 : 0)), room = Math.max(1, box.width - 2 * pad - fontPx * 4) / Math.max(1, groups.size) / 2 - fontPx * 0.5;
  const at = (value: number) => (axis.max - value) / (axis.max - axis.min) * height;
  const side = options.dataLabels.position === 'left' ? 'left' : 'right', labels: ChartBoxLabel[] = [], hidden: number[] = [];
  let first = 0;
  [...groups.values()].forEach((values, group) => {
    const sorted = values.filter((value): value is number => value !== null && Number.isFinite(value)).sort((a, b) => a - b), n = sorted.length, stats = chartBoxStatistics(values);
    if (!stats) { first += n ? n + 4 : 0; return; }
    const kept: number[] = [];
    const show = (part: ChartBoxLabel['part'], value: number): boolean => {
      const label = text(value), y = at(value);
      if (!single || geometry.measure(label, fontPx, 400) > room || kept.some(other => Math.abs(other - y) < fontPx * 1.2)) return false;
      kept.push(y);
      labels.push({group, part, value, text: label});
      return true;
    };
    // A whisker end stands over the middle of its box, so its label needs a whisker longer than half a line; without one its end is (nearly) the quartile's.
    const clear = (value: number, quartile: number) => value !== quartile && Math.abs(at(value) - at(quartile)) > fontPx * 0.6;
    const shown = {median: show('median', stats.median), low: clear(stats.low, stats.q1) && show('low', stats.low), high: clear(stats.high, stats.q3) && show('high', stats.high)};
    // The points of a box are its values from the lowest to the highest, then the first quartile, the median, the third quartile and the mean.
    const drawn = new Set<number>();
    sorted.forEach((value, index) => { if ((value === stats.low && shown.low && sorted.indexOf(value) === index) || (value === stats.high && shown.high && sorted.lastIndexOf(value) === index) || (stats.outliers.includes(value) && show('outlier', value))) drawn.add(index); });
    const quartiles = {q1: show('q1', stats.q1), q3: show('q3', stats.q3)};
    sorted.forEach((value, index) => { if (!drawn.has(index) && (value === stats.low || value === stats.high || stats.outliers.includes(value))) hidden.push(first + index); });
    if (!quartiles.q1) hidden.push(first + n);
    if (!shown.median) hidden.push(first + n + 1);
    if (!quartiles.q3) hidden.push(first + n + 2);
    hidden.push(first + n + 3);
    first += n + 4;
  });
  return {side, labels, hidden};
}
