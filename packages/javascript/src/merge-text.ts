// Three-way merge of one text: a string, or runs of formatted text. Both sides' changes are kept when they are in different words; when they
// touch the same or neighboring characters the text is one decision, so the result is undefined and the caller reports a conflict.
import { jsonEqual } from "./patch.js";

type Run = string | ({ text: string } & Record<string, unknown>);
interface Piece { text: string; run?: Record<string, unknown>; /** What makes two pieces the same: the text and its formatting. */ key: string }
interface Edit { start: number; end: number; pieces: Piece[] }

// Spaces, letters of scripts written without spaces (one each), words, and everything else (punctuation, emoji sequences).
const UNSPACED = "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}\\p{Script=Lao}\\p{Script=Khmer}\\p{Script=Myanmar}";
const PIECES = new RegExp(`\\s+|[${UNSPACED}]\\p{M}*|(?:(?![${UNSPACED}])[\\p{L}\\p{N}\\p{M}])+|[^\\p{L}\\p{N}\\p{M}\\s]\\p{M}*(?:[^\\p{L}\\p{N}\\s])*`, "gu");
/** Above this many comparisons a changed stretch is taken as one change, so a very long text cannot make a merge slow. */
const COMPARISONS = 4_000_000;

const isRuns = (value: unknown): value is Run[] =>
  Array.isArray(value) && value.every((run) => typeof run === "string" || (!!run && typeof run === "object" && typeof (run as { text?: unknown }).text === "string"));

function piecesOf(value: string | Run[]): Piece[] {
  return (typeof value === "string" ? [value] : value).flatMap((run) => {
    const { text, ...format } = typeof run === "string" ? { text: run } : run;
    const plain = typeof run === "string" || !Object.keys(format).length;
    const style = plain ? "" : JSON.stringify(Object.entries(format).sort(([a], [b]) => (a < b ? -1 : 1)));
    return (text.match(PIECES) ?? []).map((part) => ({ text: part, ...(plain ? {} : { run: format }), key: `${style}\u0000${part}` }));
  });
}

/** The changes from `base` to `next`, as replaced stretches of `base` in order. */
function editsOf(base: Piece[], next: Piece[]): Edit[] {
  let head = 0, tail = 0;
  while (head < base.length && head < next.length && base[head]!.key === next[head]!.key) head++;
  while (tail < base.length - head && tail < next.length - head && base[base.length - 1 - tail]!.key === next[next.length - 1 - tail]!.key) tail++;
  const rows = base.length - head - tail, columns = next.length - head - tail;
  if (!rows && !columns) return [];
  if (rows * columns > COMPARISONS) return [{ start: head, end: head + rows, pieces: next.slice(head, head + columns) }];
  // The longest common sequence of the middle part.
  const width = columns + 1, longest = new Uint32Array((rows + 1) * width);
  for (let i = rows - 1; i >= 0; i--) for (let j = columns - 1; j >= 0; j--)
    longest[i * width + j] = base[head + i]!.key === next[head + j]!.key ? longest[(i + 1) * width + j + 1]! + 1 : Math.max(longest[(i + 1) * width + j]!, longest[i * width + j + 1]!);
  const edits: Edit[] = [];
  let open: Edit | undefined;
  for (let i = 0, j = 0; i < rows || j < columns;) {
    if (i < rows && j < columns && base[head + i]!.key === next[head + j]!.key) { open = undefined; i++; j++; continue; }
    if (!open) {
      open = { start: head + i, end: head + i, pieces: [] };
      edits.push(open);
    }
    if (j >= columns || (i < rows && longest[(i + 1) * width + j]! >= longest[i * width + j + 1]!)) { i++; open.end = head + i; }
    else open.pieces.push(next[head + j++]!);
  }
  return edits;
}

/** Put pieces back together: neighbors with the same formatting are one run. */
function textOf(pieces: Piece[], asRuns: boolean): string | Run[] {
  const runs: Run[] = [];
  let last: Piece | undefined;
  for (const piece of pieces) {
    const run = runs[runs.length - 1];
    if (last && run !== undefined && jsonEqual(last.run, piece.run)) runs[runs.length - 1] = typeof run === "string" ? run + piece.text : { ...run, text: run.text + piece.text };
    else runs.push(piece.run ? { text: piece.text, ...piece.run } : piece.text);
    last = piece;
  }
  return asRuns || runs.some((run) => typeof run !== "string") ? runs : (runs as string[]).join("");
}

/**
 * Merge two edits of one text (`string` or `TextRun[]`): both sides' changes are kept when they are in different words. Returns the merged text, or
 * undefined when the changes meet (the same word, the same place) or a value is not text. A word whose formatting changed counts as changed.
 */
export function mergeText(base: unknown, ours: unknown, theirs: unknown): string | Run[] | undefined {
  const sides = [base, ours, theirs];
  if (!sides.every((side) => typeof side === "string" || isRuns(side))) return undefined;
  if (jsonEqual(ours, theirs) || jsonEqual(theirs, base)) return ours as string | Run[];
  if (jsonEqual(ours, base)) return theirs as string | Run[];
  const [from, mine, other] = (sides as (string | Run[])[]).map(piecesOf) as [Piece[], Piece[], Piece[]];
  const left = editsOf(from, mine), right = editsOf(from, other), merged: Piece[] = [];
  let at = 0;
  const apply = (edit: Edit) => { merged.push(...from.slice(at, edit.start), ...edit.pieces); at = edit.end; };
  while (left.length || right.length) {
    const l = left[0], r = right[0];
    if (l && r && l.start <= r.end && r.start <= l.end) {
      // The same change on both sides is one change; any other two that meet are a conflict.
      if (l.start !== r.start || l.end !== r.end || l.pieces.length !== r.pieces.length || l.pieces.some((piece, index) => piece.key !== r.pieces[index]!.key)) return undefined;
      apply(l); left.shift(); right.shift();
    } else apply(!r || (l && l.start < r.start) ? left.shift()! : right.shift()!);
  }
  merged.push(...from.slice(at));
  return textOf(merged, Array.isArray(ours) && Array.isArray(theirs));
}

/** Fields that hold prose, which merges word by word. Ids, colors, addresses, code and data stay whole values. */
const PROSE = new Set(["text", "title", "subtitle", "tag", "caption", "notes", "description", "summary", "bio", "tagline", "attribution", "alt", "what"]);
const NOT_PROSE = new Set(["datasets", "datasources", "catalogs", "extensions", "assets", "design"]);

/** Whether the value at `path` (tokens of a document path) is prose. */
export function isProsePath(path: readonly (string | number)[]): boolean {
  if (typeof path[0] !== "string" || NOT_PROSE.has(path[0])) return false;
  let end = path.length;
  while (end && typeof path[end - 1] === "number") end--;
  const name = path[end - 1], depth = path.length - end, inTable = path.includes("table");
  if (depth === 0) return PROSE.has(name as string) || (name === "value" && inTable && path.includes("rows"));
  if (depth === 1) return name === "bullets" || name === "list" || (name === "columns" && inTable);
  return depth === 2 && name === "rows" && inTable;
}
