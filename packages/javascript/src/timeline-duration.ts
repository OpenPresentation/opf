/** The smallest share of the whole range one event can take, so an extreme but schema-valid ratio never produces an empty range. */
const TIMELINE_MIN_DURATION_SHARE = 1e-6;

/** Consecutive relative event ranges. Omission is one unit; no authored duration preserves the ordinary milestone layout. */
export function timelineDurationFractions(values: readonly (number | undefined)[]): {start: number; size: number}[] | undefined {
  if (!values.some(value => value !== undefined)) return undefined;
  if (values.some(value => value !== undefined && (!Number.isFinite(value) || value <= 0))) throw new RangeError('Timeline event duration must be a finite positive number.');
  const weights = values.map(value => value ?? 1), largest = weights.reduce((maximum, value) => Math.max(maximum, value), 0);
  // Divide by the largest first so a duration near the double maximum cannot overflow the sum; a share that then rounds to
  // zero (1e300 beside 1e-300) or vanishes in the total (1 beside 1e-17) takes the minimum share instead of throwing.
  const normalized = weights.map(value => Math.max(value / largest, TIMELINE_MIN_DURATION_SHARE));
  const total = normalized.reduce((sum, value) => sum + value, 0);
  let start = 0;
  return normalized.map((value, index) => {
    const size = index === values.length - 1 ? 1 - start : value / total;
    const interval = {start, size};
    start += size;
    return interval;
  });
}

/**
 * #1304: the row under a bar of consecutive blocks each block's label stands in. A label starts at its block's start; one that would run
 * into a later label stands in a lower row and is tied to its block by a straight line, which passes no label nearer than `clear`. `starts`
 * and `widths` are distances along a bar of `length`; the result has the start of every label (moved back at the bar's end) and its row,
 * or is undefined when a label finds no row.
 */
export function timelineLabelRows(starts: readonly number[], widths: readonly number[], length: number, gap: number, clear: number): {start: number; row: number}[] | undefined {
  const placed: ({start: number; end: number; row: number} | undefined)[] = starts.map(() => undefined);
  for (let index = starts.length - 1; index >= 0; index--) {
    const at = starts[index]!, start = Math.max(0, Math.min(at, length - widths[index]!)), end = start + widths[index]!;
    const free = (row: number) => placed.every((other, from) => other === undefined || (
      other.row === row ? start >= other.end + gap || other.start >= end + gap
        : other.row > row ? starts[from]! >= end + clear || starts[from]! <= start - clear
          : at >= other.end + clear || at <= other.start - clear));
    const row = starts.findIndex((_, candidate) => free(candidate));
    if (row < 0) return undefined;
    placed[index] = {start, end, row};
  }
  return placed.map(entry => ({start: entry!.start, row: entry!.row}));
}
