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
 * The placement of each point's label in one area series, or null for a gap. `drawn` says which points the area has, `widths` how wide their
 * labels are, `band` how far apart two points are and `inset` the room between a label and the side of the area. A label never moves so far
 * that it meets the next one.
 */
export function chartAreaLabels(drawn: readonly boolean[], widths: readonly number[], band: number, inset: number): (ChartAreaLabel | null)[] {
  return drawn.map((present, i) => {
    if (!present) return null;
    const before = i > 0 && drawn[i - 1] === true, after = i < drawn.length - 1 && drawn[i + 1] === true;
    if (!before && !after) return {shift: 0, lone: true};
    if (before && after) return {shift: 0, lone: false};
    const next = after ? i + 1 : i - 1, beyond = after ? drawn[i + 2] === true : drawn[i - 2] === true;
    // The room to the next label; when that one ends the area too, both move and share it.
    const room = Math.max(0, band - (widths[i]! + widths[next]!) / 2) / (beyond ? 1 : 2);
    const shift = Math.min(widths[i]! / 2 + inset, room);
    return {shift: after ? shift : -shift, lone: false};
  });
}
