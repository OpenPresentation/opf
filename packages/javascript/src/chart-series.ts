// OPF 0.40: one place for a chart's axes and series. `chart.axes` names each axis and can fix its ends; `chart.series` says how one
// series is drawn, by the name of its data column. Every engine reads both through these functions.

type Rec = Record<string, unknown>;
const record = (value: unknown): value is Rec => typeof value === 'object' && value !== null && !Array.isArray(value);

export type ChartAxisName = 'category' | 'value' | 'secondary';
export const CHART_AXIS_NAMES: readonly ChartAxisName[] = ['category', 'value', 'secondary'];

/** The ends an author fixed on an axis. An absent end follows the data. */
export interface ChartAxisLimits { min?: number; max?: number }

const axisOf = (chart: unknown, name: ChartAxisName): Rec | undefined => {
  const axes = record(chart) ? chart.axes : undefined, axis = record(axes) ? axes[name] : undefined;
  return record(axis) ? axis : undefined;
};

/** The title of one axis of a chart, trimmed; undefined without one. */
export function chartAxisTitle(chart: unknown, name: ChartAxisName): string | undefined {
  const title = axisOf(chart, name)?.title;
  return typeof title === 'string' && title.trim() ? title.trim() : undefined;
}

/** The `min` and `max` of one axis as authored; an end that is not a finite number, or a pair out of order, is left out. */
export function chartAxisLimits(chart: unknown, name: ChartAxisName): ChartAxisLimits {
  const axis = axisOf(chart, name);
  const end = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  const min = end(axis?.min), max = end(axis?.max);
  if (min !== undefined && max !== undefined && min >= max) return {};
  return { ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
}

/** One entry of `chart.series` that names a series, with its place in the list. */
export interface ChartSeriesEntry { index: number; name: string; draw?: 'column' | 'line'; axis?: 'value' | 'secondary' }

/** The entries of `chart.series` that name a series. */
export function chartSeriesEntries(chart: unknown): ChartSeriesEntry[] {
  if (!record(chart) || !Array.isArray(chart.series)) return [];
  return chart.series.flatMap((entry, index) => {
    if (!record(entry) || typeof entry.name !== 'string') return [];
    return [{
      index,
      name: entry.name,
      ...(entry.draw === 'column' || entry.draw === 'line' ? { draw: entry.draw } : {}),
      ...(entry.axis === 'value' || entry.axis === 'secondary' ? { axis: entry.axis } : {}),
    }];
  });
}

/**
 * `chart.series` with the lines and the secondary axis of a combo chart set to `lines` and `secondary` (series names), and every other
 * setting of the entries kept. `lines` undefined leaves which series are lines to the default (the last one). Undefined when no entry is left.
 */
export function withComboSeries(series: unknown, { lines, secondary = [] }: { lines?: readonly string[]; secondary?: readonly string[] } = {}): Rec[] | undefined {
  const entries: Rec[] = Array.isArray(series) ? series.filter(record).map(({ draw: _draw, axis: _axis, ...rest }) => rest) : [];
  for (const name of new Set([...lines ?? [], ...secondary])) if (!entries.some(entry => entry.name === name)) entries.push({ name });
  const out = entries.map(({ name, ...rest }) => ({
    name,
    ...(lines?.includes(name as string) ? { draw: 'line' } : {}),
    ...(secondary.includes(name as string) ? { axis: 'secondary' } : {}),
    ...rest,
  })).filter(entry => Object.keys(entry).length > 1);
  return out.length ? out : undefined;
}

/** `chart.axes` with the titles set to `titles` (an absent one is removed) and every other setting kept. Undefined when nothing is left. */
export function withAxisTitles(axes: unknown, titles: Partial<Record<ChartAxisName, string>>): Rec | undefined {
  const out: Rec = {};
  for (const name of CHART_AXIS_NAMES) {
    const { title: _title, ...rest } = record(axes) && record(axes[name]) ? axes[name] as Rec : {} as Rec, title = titles[name]?.trim();
    const axis = { ...(title ? { title } : {}), ...rest };
    if (Object.keys(axis).length) out[name] = axis;
  }
  return Object.keys(out).length ? out : undefined;
}
