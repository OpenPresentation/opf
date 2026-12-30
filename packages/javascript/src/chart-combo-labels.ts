// opf#1905: where the value labels of a combo chart stand. The columns' labels and the lines' labels were placed without knowing of each
// other, so a line, its markers or its values ran through the values of the columns, and a line's value could lie across a column's edge.
//
// The columns' labels take the first position at which no line runs through them, one position for the whole chart where one serves every
// column. Each line label then stands above, below, right or left of its point, clear of every other label, of the lines and of the columns'
// edges. Where no side is clear the label stands on a plate of the chart's surface. The preview draws this plan and the PPTX export writes it
// as each label's own position.

import {chartStrokeMeets, type ChartStroke} from './chart-label-places.js';

/** A column label's place, by the names of `dataLabels.position`. */
export type ChartComboColumnPosition = 'outside-end' | 'inside-end' | 'center' | 'inside-base';
/** A line label's place beside its point. */
export type ChartComboPointPosition = 'above' | 'below' | 'right' | 'left';

/** A drawn column: its horizontal center and width, its end and its base (y grows downward) and the width of its label (0 for no label). */
export interface ChartComboColumn {x: number; width: number; end: number; base: number; label: number}
/** A line's point and the width of its label (0 for no label). */
export interface ChartComboPoint {x: number; y: number; label: number}

export interface ChartComboLabelsInput {
  /** Per column series and category; null for a gap. */
  columns: readonly (readonly (ChartComboColumn | null)[])[];
  /** Per line series and category; null for a gap. */
  lines: readonly (readonly (ChartComboPoint | null)[])[];
  /** OPF 0.40: the columns stand on one another, so a label stands inside its own part. */
  stacked?: boolean;
  fontPx: number;
  /** The height of a label's line box. */
  lineHeight: number;
  /** The radius of a line's markers. */
  marker: number;
  /** opf#2092: the other lines over the plot, the trendlines, which no label may stand under. */
  strokes?: readonly ChartStroke[];
  /** The reference lines, which the labels of the line series keep off too. */
  references?: readonly ChartStroke[];
  /** The upper and lower ends of the room the labels have. */
  top: number;
  bottom: number;
}

export interface ChartComboLineLabel {
  position: ChartComboPointPosition;
  /** The column the label lies on (its series and category), whose color its text contrasts with, or null. */
  ground: {series: number; point: number} | null;
  /** No side is clear: the label stands on a plate of the chart's surface. */
  plate: boolean;
}

export interface ChartComboLabels {
  columns: (ChartComboColumnPosition | null)[][];
  lines: (ChartComboLineLabel | null)[][];
}

interface Rect {left: number; right: number; top: number; bottom: number}

const COLUMN_POSITIONS: readonly ChartComboColumnPosition[] = ['outside-end', 'inside-end', 'inside-base', 'center'];
const STACKED_POSITIONS: readonly ChartComboColumnPosition[] = ['center', 'inside-end', 'inside-base'];
const POINT_POSITIONS: readonly ChartComboPointPosition[] = ['above', 'below', 'right', 'left'];

const meets = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const within = (a: Rect, b: Rect) => a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;

/** The labels of a combo chart whose author names no position. */
export function chartComboLabels(input: ChartComboLabelsInput): ChartComboLabels {
  const {columns, lines, fontPx, lineHeight, marker} = input;
  // A label's ink: its digits, not the line box they stand in.
  const ink = (x: number, y: number, width: number): Rect => ({left: x - width / 2 - fontPx * 0.1, right: x + width / 2 + fontPx * 0.1, top: y - fontPx * 0.45, bottom: y + fontPx * 0.45});
  const bars = columns.flatMap((points, series) => points.flatMap((column, point) => column ? [{series, point, box: {
    left: column.x - column.width / 2, right: column.x + column.width / 2, top: Math.min(column.end, column.base), bottom: Math.max(column.end, column.base),
  }}] : []));

  // The lines' marks: a box for each marker, and each stroke between two points.
  const markers = lines.flatMap(points => points.flatMap(point => point ? [{left: point.x - marker, right: point.x + marker, top: point.y - marker, bottom: point.y + marker}] : []));
  const strokes = lines.flatMap(points => points.flatMap((point, i) => {
    const next = points[i + 1];
    return point && next ? [point.x <= next.x ? [point, next] as const : [next, point] as const] : [];
  }));
  const crossed = (box: Rect) => markers.some(mark => meets(box, mark)) || (input.strokes ?? []).some(stroke => chartStrokeMeets(stroke, box)) || strokes.some(([from, to]) => {
    const left = Math.max(box.left, from.x), right = Math.min(box.right, to.x);
    if (left >= right) return false;
    const at = (x: number) => from.y + (to.y - from.y) * (x - from.x) / (to.x - from.x), a = at(left), b = at(right);
    return Math.min(a, b) < box.bottom && Math.max(a, b) > box.top;
  });

  // (A column's label at a reference line keeps its place, and the line stops beside it.)
  const referred = (box: Rect) => (input.references ?? []).some(stroke => chartStrokeMeets(stroke, box));

  const columnInk = (column: ChartComboColumn, position: ChartComboColumnPosition) => {
    const up = column.end <= column.base ? -1 : 1, half = lineHeight / 2;
    const y = position === 'outside-end' ? column.end + up * half : position === 'inside-end' ? column.end - up * half
      : position === 'inside-base' ? column.base + up * half : (column.end + column.base) / 2;
    return ink(column.x, y, column.label);
  };
  const columnClear = (column: ChartComboColumn, position: ChartComboColumnPosition) => {
    const box = columnInk(column, position);
    if (position !== 'outside-end' && (column.label > column.width || Math.abs(column.end - column.base) < lineHeight)) return false;
    return !crossed(box);
  };
  const labeled = columns.flatMap(points => points.filter((column): column is ChartComboColumn => !!column && column.label > 0));

  const place = (positions: (ChartComboColumnPosition | null)[][]) => {
    const taken = columns.flatMap((points, series) => points.flatMap((column, i) => column && positions[series]![i] ? [columnInk(column, positions[series]![i]!)] : []));
    let cost = 0;
    const placed = lines.map(points => points.map((point): ChartComboLineLabel | null => {
      if (!point || point.label <= 0) return null;
      const away = marker + fontPx * 0.25;
      const boxOf = (position: ChartComboPointPosition) => position === 'above' ? ink(point.x, point.y - away - lineHeight / 2, point.label)
        : position === 'below' ? ink(point.x, point.y + away + lineHeight / 2, point.label)
          : ink(point.x + (position === 'right' ? 1 : -1) * (away + point.label / 2 + fontPx * 0.25), point.y, point.label);
      const free = (box: Rect) => box.top >= input.top && box.bottom <= input.bottom && !taken.some(other => meets(box, other));
      for (const [rank, position] of POINT_POSITIONS.entries()) {
        const box = boxOf(position), touched = bars.filter(bar => meets(box, bar.box)), ground = touched.length === 1 && within(box, touched[0]!.box) ? touched[0]! : null;
        if (!free(box) || crossed(box) || referred(box) || touched.length > 0 && !ground) continue;
        taken.push(box);
        cost += rank;
        return {position, ground: ground ? {series: ground.series, point: ground.point} : null, plate: false};
      }
      const position = POINT_POSITIONS.find(side => free(boxOf(side)) && !markers.some(mark => meets(boxOf(side), mark))) ?? 'above';
      taken.push(boxOf(position));
      cost += 6;
      return {position, ground: null, plate: true};
    }));
    return {lines: placed, cost};
  };

  // One position for every column where one is clear, else each column's own first clear one.
  const allowed = input.stacked ? STACKED_POSITIONS : COLUMN_POSITIONS;
  const shared = allowed.filter(position => labeled.every(column => columnClear(column, position)));
  const choices = shared.length ? shared.map(position => columns.map(points => points.map(column => column && column.label > 0 ? position : null)))
    : [columns.map(points => points.map(column => column && column.label > 0 ? allowed.find(position => columnClear(column, position)) ?? (input.stacked ? 'center' : 'outside-end') : null))];
  const plans = choices.map((positions, rank) => ({columns: positions, rank, ...place(positions)}));
  const best = plans.reduce((found, plan) => plan.cost + plan.rank * 3 < found.cost + found.rank * 3 ? plan : found);
  return {columns: best.columns, lines: best.lines};
}
