// opf#1733: where a sunburst's rings lie and which segments are labeled, as PowerPoint draws the exported chart (measured in PowerPoint
// 16.0.20625 with one to four rings): the hole and every ring take the same share of the radius, a label runs along the radius, turned
// the right way up on the left half, and PowerPoint picks white or black by the segment's fill, whatever color the file writes
// (funnelLabelColor's rule). PowerPoint breaks a label that is longer than its ring inside a word, so core decides which labels fit:
// both engines draw those, wrapped between words, and the export hides the others.

import {chartNumber, type ResolvedChartData} from './chart-data.js';
import {chartTextSize} from './chart-axis.js';
import {columnGroups, valueLabel, type ChartLayerGeometry} from './chart-layer.js';
import {chartLabelText, chartNumberLanguage, chartOptionTarget, resolveChartOptions} from './chart-options.js';
import {chartSunburstHole, chartSunburstPlan, type ChartSunburstNode} from './chart-sunburst.js';

/**
 * The share of its ring's depth a line may take, and the pitch of the lines. PowerPoint moves a word to the next line only when the line
 * would be longer than the whole ring, so a line between RING_SHARE and RING_FULL (its depth and a margin for the measurer) would touch
 * the ring's edges and the name in the next ring.
 */
const RING_SHARE = 0.9, RING_FULL = 1.03, LINE_PITCH = 1.22;
/** How far above the chart's text size (px at a 720 px slide side) a size is tried that labels more segments. */
const SIZE_ABOVE = 2;

/** One segment's label. */
export interface ChartSunburstLabel {
  /** The index of the segment among the plan's nodes (chartSunburstPlan). */
  node: number;
  /** The label's lines, broken between words. */
  lines: string[];
  /** The label's rotation in degrees, clockwise, -90 to 90: along the radius at the segment's middle, never upside down. */
  rotation: number;
}

/** opf#1733: a sunburst's label size (px at a 720 px slide side) and the labels that fit their segments. */
export interface ChartLayerSunburst {
  fontSizePx: number;
  labels: ChartSunburstLabel[];
}

/** The rotation of a label along the radius at `node`'s middle, turned the right way up on the left half. */
export function chartSunburstLabelRotation(node: Pick<ChartSunburstNode, 'start' | 'end'>): number {
  const turn = (node.start + node.end) / 2 * 360;
  return Math.round((turn < 180 ? turn - 90 : turn - 270) * 100) / 100;
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The lines PowerPoint breaks a label into in a ring of depth `ring`, or undefined when one of them would come too near the ring's edges. */
function wrapped(text: string, ring: number, measure: (text: string) => number): string[] | undefined {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (measure(word) > ring * RING_SHARE) return undefined;
    const joined = lines.length ? `${lines.at(-1)!} ${word}` : word, width = lines.length ? measure(joined) : Infinity;
    if (width <= ring * RING_SHARE) lines[lines.length - 1] = joined;
    else if (width <= ring * RING_FULL) return undefined;
    else lines.push(word);
  }
  return lines.length ? lines : undefined;
}

/** opf#1733: the label layer of a sunburst, or undefined for any other chart and one that draws no labels. `chart` is the drawn chart. */
export function chartSunburstLabels(chart: unknown, data: ResolvedChartData, geometry: ChartLayerGeometry): ChartLayerSunburst | undefined {
  if (!record(chart) || !data.ok || data.combo) return undefined;
  const target = chartOptionTarget(chart.type);
  if (target?.kind !== 'sunburst') return undefined;
  const {box, scale} = geometry;
  if (![box.width, box.height, scale].every(Number.isFinite) || box.width <= 0 || box.height <= 0 || scale <= 0) return undefined;
  const options = resolveChartOptions(chart, target);
  if (options.dataLabelsOff) return undefined;
  const named = data.columns.length > 1, column = named ? 1 : 0;
  const values = data.rows.map(row => chartNumber(row[column]));
  const plan = chartSunburstPlan(data.rows.map((row, index) => named ? row[0] : index + 1), data.levels?.values ?? [], values);
  if (!(plan.total > 0) || !Number.isFinite(plan.total)) return undefined;
  const pad = 10 * scale, radius = Math.max(1, Math.min(box.width, box.height) - 2 * pad) / 2;
  const hole = radius * chartSunburstHole(plan.depth), ring = hole;
  const language = chartNumberLanguage(chart, geometry.language), format = typeof data.formats[column] === 'string' && data.formats[column] !== '' ? data.formats[column] : undefined;
  const group = columnGroups(data, column);
  const texts = plan.nodes.map(node => options.dataLabels
    ? chartLabelText({category: node.name, value: valueLabel(node.value, format, group ? {language} : undefined, language)}, options.dataLabels.content, options.dataLabels.separator)
    : node.name);
  const fitting = (size: number): ChartSunburstLabel[] => {
    const measured = new Map<string, number>();
    const measure = (text: string): number => {
      const width = measured.get(text) ?? geometry.measure(text, size * scale, 400);
      measured.set(text, width);
      return width;
    };
    return plan.nodes.flatMap((node, index) => {
      if (!(node.end > node.start)) return [];
      const lines = wrapped(texts[index]!, ring, measure);
      // The segment is narrowest where the label starts, nearest the center.
      const from = hole + node.level * ring + ring * (1 - RING_SHARE) / 2;
      const chord = 2 * from * Math.sin(Math.min((node.end - node.start) * Math.PI, Math.PI / 2));
      return lines && lines.length * size * scale * LINE_PITCH <= chord ? [{node: index, lines, rotation: chartSunburstLabelRotation(node)}] : [];
    });
  };
  // The chart's text size, or the size nearest to it that labels more segments: a little larger, or smaller down to the text floor.
  const full = chartTextSize({width: box.width, height: box.height, scale, minFontSizePx: geometry.minFontSizePx}), floor = Math.min(full, geometry.minFontSizePx ?? 16);
  let best = {fontSizePx: full, labels: fitting(full)};
  const sizes = [...Array.from({length: SIZE_ABOVE}, (_, step) => Math.floor(full) + 1 + step), ...Array.from({length: Math.max(0, Math.ceil(full) - Math.ceil(floor))}, (_, step) => Math.ceil(full) - 1 - step)];
  for (const size of sizes) {
    const labels = fitting(size);
    if (labels.length > best.labels.length) best = {fontSizePx: size, labels};
  }
  return best;
}
