/**
 * The cut of an overlay shape along the edges of the block it belongs to (`at.clip`, opf#1954). The result is an outline in the shape's own
 * frame, before its rotation and flips, so both engines draw it as they draw any outline and PowerPoint keeps the shape's text editable.
 *
 * The cut box is turned back into the shape's frame, where it is a convex quadrilateral. A path that lies inside it keeps its exact
 * geometry. A path that crosses it becomes its filled area inside the box, without a line, and the pieces of its own outline that lie
 * inside the box, as open lines: the cut edge itself has no line, as an edge covered by something else has none.
 */
import { flattenShapePath, type ShapePath, type ShapePathCommand } from './shape-geometry.js';

interface Box { x: number; y: number; width: number; height: number }
type Point = [number, number];
const round = (value: number) => Math.round(value * 1e6) / 1e6 || 0;
/** Points per curve of a flattened outline: under a tenth of a pixel from the curve at slide sizes. */
const SEGMENTS = 24;
const EDGE = 1e-6;

/** Signed distance of a point to the inside of each edge of a convex polygon (positive is inside). */
type Edge = (point: Point) => number;

/** The cut box in the shape's own frame (its top left corner at 0, 0), as the edges of a convex polygon. */
function cutEdges(clip: Box, box: Box, turn: { rotate?: number; flipH?: boolean; flipV?: boolean }): Edge[] {
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2, angle = -(turn.rotate ?? 0) * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  const local = ([x, y]: Point): Point => {
    const dx = x - cx, dy = y - cy, u = dx * cos - dy * sin, v = dx * sin + dy * cos;
    return [(turn.flipH ? -u : u) + box.width / 2, (turn.flipV ? -v : v) + box.height / 2];
  };
  const corners = ([[clip.x, clip.y], [clip.x + clip.width, clip.y], [clip.x + clip.width, clip.y + clip.height], [clip.x, clip.y + clip.height]] as Point[]).map(local);
  const middle: Point = [corners.reduce((sum, point) => sum + point[0], 0) / 4, corners.reduce((sum, point) => sum + point[1], 0) / 4];
  return corners.map((from, index) => {
    const to = corners[(index + 1) % 4]!, length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1, nx = -(to[1] - from[1]) / length, ny = (to[0] - from[0]) / length;
    const side = (middle[0] - from[0]) * nx + (middle[1] - from[1]) * ny < 0 ? -1 : 1;
    return ([x, y]) => side * ((x - from[0]) * nx + (y - from[1]) * ny);
  });
}

const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The part of a closed ring inside the polygon (Sutherland and Hodgman). */
function cutRing(ring: Point[], edges: Edge[]): Point[] {
  let points = ring;
  for (const edge of edges) {
    const kept: Point[] = [];
    points.forEach((to, index) => {
      const from = points[(index + points.length - 1) % points.length]!, a = edge(from), b = edge(to);
      if ((a >= 0) !== (b >= 0)) kept.push(between(from, to, a / (a - b)));
      if (b >= 0) kept.push(to);
    });
    points = kept;
    if (!points.length) break;
  }
  return points;
}

/** The pieces of a line inside the polygon, joined where they meet; a ring that starts inside is joined across its start. */
function cutLine(line: Point[], edges: Edge[], closed: boolean): Point[][] {
  const pieces: Point[][] = [];
  let current: Point[] | undefined;
  for (let index = 1; index < line.length; index++) {
    const from = line[index - 1]!, to = line[index]!;
    let start = 0, end = 1;
    for (const edge of edges) {
      const a = edge(from), b = edge(to);
      if (a < 0 && b < 0) { end = -1; break; }
      if (a < 0) start = Math.max(start, a / (a - b)); else if (b < 0) end = Math.min(end, a / (a - b));
    }
    if (end - start <= EDGE) { current = undefined; continue; }
    if (!current || start > 0) {
      current = [between(from, to, start)];
      pieces.push(current);
    }
    current.push(between(from, to, end));
    if (end < 1) current = undefined;
  }
  const first = pieces[0], last = pieces[pieces.length - 1];
  const same = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3;
  if (closed && first && last && first !== last && same(last[last.length - 1]!, first[0]!)) { pieces.pop(); first.unshift(...last.slice(0, -1)); }
  return pieces;
}

const commandsOf = (points: Point[], close: boolean): ShapePathCommand[] => [...points.map(([x, y], index): ShapePathCommand => [index ? 'L' : 'M', round(x), round(y)]), ...(close ? [['Z'] as ShapePathCommand] : [])];
const dataOf = (commands: readonly ShapePathCommand[]): string => commands.map(command => command.join(' ')).join(' ');
const pathOf = (commands: ShapePathCommand[], fill: ShapePath['fill'], stroke: boolean): ShapePath => ({ d: dataOf(commands), fill, stroke, commands });

/**
 * The paths of a shape (in its frame) cut along `clip` (in slide coordinates). Undefined when the whole outline lies inside, so the shape
 * keeps its own geometry; an empty list when all of it lies outside.
 */
export function clipShapePaths(paths: readonly ShapePath[], box: Box, turn: { rotate?: number; flipH?: boolean; flipV?: boolean }, clip: Box): ShapePath[] | undefined {
  const edges = cutEdges(clip, box, turn);
  let cut = false;
  const out: ShapePath[] = [];
  for (const path of paths) {
    const rings = flattenShapePath(path.commands, SEGMENTS).map(ring => ring.map(({ x, y }) => [x, y] as Point)).filter(ring => ring.length > 1);
    if (rings.every(ring => ring.every(point => edges.every(edge => edge(point) >= -.01)))) { out.push(path); continue; }
    cut = true;
    const closed = path.commands[path.commands.length - 1]?.[0] === 'Z';
    if (path.fill !== 'none') {
      const area = rings.map(ring => cutRing(ring, edges)).filter(ring => ring.length > 2).flatMap(ring => commandsOf(ring, true));
      if (area.length) out.push(pathOf(area, path.fill, false));
    }
    if (path.stroke) for (const piece of rings.flatMap(ring => cutLine(ring, edges, closed))) out.push(pathOf(commandsOf(piece, false), 'none', true));
  }
  return cut ? out : undefined;
}
