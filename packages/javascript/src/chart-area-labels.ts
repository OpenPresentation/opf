// opf#1895: where the value labels of an area chart stand. A label is centered on its point, halfway up the area. At the first and last point
// of an area half of it lay outside, in the color that reads on the area, and could not be read there. Those two labels now stand inside the
// area. A lone value between two gaps has no area at all: its label takes the chart's text color.
//
// The preview draws the labels at these offsets and the PPTX export writes them as each label's manual layout.

export interface ChartAreaLabel {
  /** How far the label moves from its point along the category axis, in the unit of `widths`: positive toward the later categories. */
  shift: number;
  /** The value stands alone between gaps: no area is drawn behind its label. */
  lone: boolean;
}

/**
 * The placement of each point's label in one area series, or null for a gap. `values` holds the area's points (null for a gap; in a stacked
 * area any number, since its layers do not cross zero), `widths` how wide their labels are, `band` how far apart two points are and `inset`
 * the room between a label and the side of the area. Where the area crosses zero beside a point it ends there for the label too: on that side
 * a loss's minus sign stood outside the area and could not be read. A label never moves so far that it meets the next one.
 */
export function chartAreaLabels(values: readonly (number | null)[], widths: readonly number[], band: number, inset: number): (ChartAreaLabel | null)[] {
  const drawn = (i: number) => typeof values[i] === 'number';
  const crosses = (i: number, k: number) => values[i]! * values[k]! < 0;
  // Which way a point's label moves: away from the area's end, else away from the side where the area crosses zero.
  const way = (i: number) => {
    const before = drawn(i - 1), after = drawn(i + 1);
    if (!drawn(i) || !before && !after) return 0;
    if (before !== after) return after ? 1 : -1;
    return Number(crosses(i, i - 1)) - Number(crosses(i, i + 1));
  };
  return values.map((value, i) => {
    if (value === null) return null;
    const step = way(i), next = i + step;
    if (step === 0) return {shift: 0, lone: !drawn(i - 1) && !drawn(i + 1)};
    // The room to the next label; when that one moves this way too, both share it.
    const room = Math.max(0, band - (widths[i]! + widths[next]!) / 2) / (way(next) === -step ? 2 : 1);
    return {shift: step * Math.min(widths[i]! / 2 + inset, room), lone: false};
  });
}

export interface ChartAreaLabelSpan {
  /** The part of the axis the label is centered on, in axis units. */
  from: number;
  to: number;
  /** The series whose area lies behind the label, or null where no area does. */
  behind: number | null;
}

/**
 * opf#1900: which part of an unstacked area each value label is centered on, per series and point (null for a gap). A later series is drawn in
 * front of an earlier one and hid the part of it where its label stood, so the label stood on the other series' color, often on its label. The
 * label now stands in the part of its own area that shows. Where that part is lower than `height` (`size` gives the height of a part of the
 * axis) it stands below the upper edge of the area in front, or halfway up its own area where the other label is in the way, and `behind`
 * names the area in front there.
 */
export function chartAreaLabelSpans(values: readonly (readonly (number | null)[])[], size: (from: number, to: number) => number, height: number): (ChartAreaLabelSpan | null)[][] {
  const drawn = (k: number, i: number) => typeof values[k]![i] === 'number' && (typeof values[k]![i - 1] === 'number' || typeof values[k]![i + 1] === 'number');
  return values.map((points, j) => points.map((value, i) => {
    if (value === null) return null;
    const side = value < 0 ? -1 : 1, own = drawn(j, i) ? j : null, reach = Math.abs(value);
    // How far each area in front of this one reaches at this point, on the same side of zero, the frontmost last.
    const fronts = values.slice(j + 1).flatMap((_, n) => drawn(j + 1 + n, i) && values[j + 1 + n]![i]! * side > 0 ? [{k: j + 1 + n, reach: values[j + 1 + n]![i]! * side}] : []);
    const highest = Math.max(0, ...fronts.map(front => front.reach));
    if (highest === 0) return {from: 0, to: value, behind: own};
    if (highest < reach && size(highest * side, value) >= height) return {from: highest * side, to: value, behind: own};
    const top = Math.min(highest, reach), room = size(0, top * side), step = room > 0 ? height * top / room : top;
    const free = (at: number) => at > step / 2 && fronts.every(front => Math.abs(front.reach / 2 - at) >= step);
    const under = top - step / 2, middle = reach / 2, at = free(under) || !free(middle) && under > 0 ? under : middle;
    const behind = fronts.reduce<number | null>((found, front) => front.reach >= at ? front.k : found, own);
    return at === middle ? {from: 0, to: value, behind} : {from: (top - step) * side, to: top * side, behind};
  }));
}
