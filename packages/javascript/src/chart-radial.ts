// OPF 0.40 (opf#1955): the `radial-bar` chart type: one ring per category, filled clockwise from the top up to its value.
//
// Three quarters of a turn are the full value. The last quarter stays empty, and the names and values of the rings stand there, each beside the
// start of its ring. The first category is the outermost ring. Core places the rings and labels once: the preview draws them there, and the
// PowerPoint export writes a native doughnut chart of one ring per category (the value, the rest and the empty quarter) with the labels as text
// boxes in one group with it.
import { chartTextSize, niceScale } from './chart-axis.js';
import { chartNumber, type ResolvedChartData } from './chart-data.js';
import { columnValueLabel } from './chart-layer.js';
import { chartOptionTarget, resolveChartOptions } from './chart-options.js';
import type { ChartPlotGeometry } from './chart-plot.js';

interface Box { x: number; y: number; width: number; height: number }

export const RADIAL_BAR_CHART_TYPE = 'radial-bar';
/** The part of a turn that the full value takes. */
export const RADIAL_BAR_SWEEP = 0.75;
/** A ring's thickness is at most this share of the radius, and the hole is within RADIAL_BAR_HOLE of it. */
const RADIAL_BAR_RING = 0.175;
const RADIAL_BAR_HOLE = [0.3, 0.85] as const;
/** The line in the color of the surface around each ring, which sets the rings apart: a share of the ring's thickness, at most this many reference pixels. */
const RADIAL_BAR_GAP = 0.16, RADIAL_BAR_GAP_MAX = 6;

/** The rings of a radial bar chart, in slide pixels. */
export interface ChartLayerRadialBars {
  cx: number; cy: number;
  /** The outer radius of the first ring, and the radius of the hole as a share of it (a whole percent). */
  radius: number; hole: number;
  /** The thickness of one ring, the line around it included, and that line's width. */
  step: number; gap: number;
  /** The value of a full ring. */
  full: number;
  /** The value of each row, null for a gap; a value below zero draws no bar, and one past `full` a full one. */
  values: (number | null)[];
  labels: { row: number; name: string; value: string; box: Box }[];
  fontSize: number;
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Whether a chart is a radial bar chart. */
export const isRadialBarChart = (chart: unknown): boolean => record(chart) && typeof chart.type === 'string' && chart.type.trim().toLowerCase() === RADIAL_BAR_CHART_TYPE;

/** The text of a ring's label: the name and its value. */
export const radialBarLabel = ({ name, value }: { name: string; value: string }): string => name && value ? `${name}  ${value}` : name || value;

/** The value of a full ring: 100% for a column in percent, 100 where the largest value is over 10 and up to 100, else the round number an axis of the values would end on. */
export function radialBarFull(values: readonly (number | null)[], format: unknown): number {
  const largest = Math.max(0, ...values.map((value) => value ?? 0));
  if (typeof format === 'string' && format.includes('%') && largest <= 1) return 1;
  return largest > 10 && largest <= 100 ? 100 : largest > 0 ? niceScale(0, largest).max : 1;
}

/** The rings and labels of a radial bar chart in its box, or undefined for any other chart. `small`: the names are smaller than the chart's text. */
export function chartRadialBars(chart: unknown, data: ResolvedChartData, box: Box, geometry: Omit<ChartPlotGeometry, 'box'> & { measureBold?: (text: string, size: number) => number }): { bars: ChartLayerRadialBars; small: boolean } | undefined {
  if (!isRadialBarChart(chart) || !data.ok || !data.rows.length || data.columns.length < 2) return undefined;
  const { scale } = geometry, count = data.rows.length;
  if (![box.width, box.height, scale].every(Number.isFinite) || box.width <= 0 || box.height <= 0 || scale <= 0) return undefined;
  const values = data.rows.map((row) => chartNumber(row[1])), radius = Math.min(box.width, box.height) / 2;
  const hole = Math.round(Math.min(RADIAL_BAR_HOLE[1], Math.max(RADIAL_BAR_HOLE[0], 1 - count * RADIAL_BAR_RING)) * 100) / 100, step = radius * (1 - hole) / count;
  const requested = chartTextSize({ width: box.width, height: box.height, scale, minFontSizePx: geometry.minFontSizePx }) * scale, fontSize = Math.min(requested, step / 1.3);
  // Names as bold as a highlight makes them.
  const width = (text: string) => (geometry.measureBold ?? geometry.measure)(text, fontSize), space = fontSize * 0.5;
  const labeled = resolveChartOptions(chart, chartOptionTarget(RADIAL_BAR_CHART_TYPE)).dataLabelsOff !== true;
  const texts = data.rows.map((row, index) => ({
    name: row[0] === null || row[0] === undefined ? '' : String(row[0]).replace(/[\r\n]+/g, ' '),
    value: labeled && values[index] !== null ? columnValueLabel(data, 1, values[index]!, geometry.language) : '',
  }));
  // Long names push the rings to the right, up to the edge of the box; what still does not fit is cut.
  const longest = Math.max(0, ...texts.map((entry) => width(radialBarLabel(entry)))), cx = Math.max(box.x + box.width / 2, Math.min(box.x + box.width - radius, box.x + longest + space)), room = Math.max(0, cx - space - box.x);
  const fitted = texts.map((entry) => {
    if (width(radialBarLabel(entry)) <= room) return entry;
    let name = [...entry.name];
    while (name.length && width(radialBarLabel({ ...entry, name: `${name.join('').trimEnd()}…` })) > room) name = name.slice(0, -1);
    return { ...entry, name: name.length ? `${name.join('').trimEnd()}…` : '' };
  });
  const cy = box.y + box.height / 2;
  return {
    small: fontSize < requested * 0.7,
    bars: {
      cx, cy, radius, hole, step, gap: Math.min(step * RADIAL_BAR_GAP, RADIAL_BAR_GAP_MAX * scale), full: radialBarFull(values, data.formats[1]), values, fontSize,
      labels: fitted.flatMap((entry, row) => radialBarLabel(entry) ? [{ row, ...entry, box: { x: cx - space - room, y: cy - radius + step * row, width: room, height: step } }] : []),
    },
  };
}
