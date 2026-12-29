/**
 * opf#1957: the diagrams OPF draws from a list with shapes of its own (`arrangement: "stairs" | "hub" | ...`), and the paint of every
 * diagram's nodes when a list styles them (`design.list.nodeStyle`, an entry's `color` or `highlight`).
 *
 * PowerPoint has no matching live SmartArt for these, so the PPTX export writes them as native, editable shapes. This module is pure
 * geometry and paint, as arrangements.ts: composeSlide places the text (SlideComposition.arrangements, `drawing`) and both engines draw
 * the shapes in order. Everything is laid out left to right; mirrorDiagram turns a drawing about its area for a right-to-left deck.
 */
import { applyLuminance, colorContrast, softTint } from './color.js';
import type { IconCommand, IconPaint } from './icons.js';
import type { ArrangementArrow, ArrangementNode, ListDiagram } from './arrangements.js';

interface Box { x: number; y: number; width: number; height: number }
type Point = [number, number];

/** The fewest entries each diagram says something with; a shorter list stays a list. */
export const LIST_DIAGRAM_MIN: Readonly<Record<ListDiagram, number>> = Object.freeze({ stairs: 2, hub: 3, 'nested-circles': 2, 'linked-rings': 2, converging: 3, honeycomb: 3, path: 2, funnel: 2 });
/** The entry a diagram singles out (the center of a hub or a honeycomb, the result of a converging diagram), by its index; -1: none. */
export const diagramFocus = (kind: string, count: number): number => kind === 'hub' || kind === 'honeycomb' ? 0 : kind === 'converging' ? count - 1 : -1;

/** `design.list.nodeStyle`: how a diagram fills its nodes. */
export const NODE_STYLES = ['filled', 'pale', 'outline', 'tints'] as const;
export type NodeStyle = typeof NODE_STYLES[number];
/** The share a pale node's color is lightened by, and the lightest and darkest node of `tints`. */
export const NODE_PALE = .84, NODE_TINT = .8;

/**
 * One shape of a diagram's drawing, in canvas pixels, drawn in order: a `node` (the shape of the entry `index`; `path` is the entry's text)
 * or a `mark` (a link, a road, a phase bar, a leader line). Its outline is a DrawingML `preset` in `box`, a polygon (`points`), or
 * `commands` (an open or closed path); an `arrow` is arrangements.ts's block arrow.
 */
export interface DiagramShape {
  role: 'node' | 'mark';
  index: number;
  path?: string;
  box: Box;
  preset?: ArrangementNode['preset'];
  adjust?: number;
  radius?: number;
  points?: Point[];
  commands?: IconCommand[];
  flip?: true;
  flipV?: true;
  arrow?: ArrangementArrow;
  fill?: IconPaint;
  /** The fill's opacity (a Venn's circles). */
  opacity?: number;
  line?: { color: IconPaint; width: number; dash?: [number, number]; round?: true };
}
/** One text a diagram draws beside its entries: a phase's name or a stop's number, centered in `box` at `baseline`. */
export interface DiagramLabel { role: 'phase' | 'number'; index: number; text: string; box: Box; baseline: number; fontSize: number; color: IconPaint }
export interface DiagramDrawing { shapes: DiagramShape[]; labels: DiagramLabel[] }

/** A node of a list diagram: an arrangement node whose outline may be a path, with the way its text is set. */
export type DiagramNode = ArrangementNode & {
  /** The outline as a path (a ribbon). */
  commands?: IconCommand[];
  /** Where the text sits in its rectangle: in the middle (the default), at the top or at the bottom. */
  anchor?: 'top' | 'bottom';
  /** The text starts at the rectangle's start edge, in a diagram whose other entries are centered. */
  start?: true;
};
/** A mark before its paint: `tone` says what it is painted with. */
export interface DiagramMark { box: Box; points?: Point[]; commands?: IconCommand[]; preset?: ArrangementNode['preset']; tone: 'link' | 'road' | 'dash' | 'leader' | 'dot' | 'ring'; index: number; width?: number; over?: true }
export interface DiagramGeometry { nodes: DiagramNode[]; marks: DiagramMark[]; numbers?: { index: number; cx: number; cy: number; radius: number }[] }
/** Measures an entry's text at the size being tried in a column `width` wide; undefined when it breaks a word there. */
export type DiagramMeasure = (index: number, width: number) => { width: number; height: number } | undefined;

const round = (value: number) => Math.round(value * 1000) / 1000;
const roundBox = (box: Box): Box => ({ x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height) });
const point = (x: number, y: number): Point => [round(x), round(y)];
const command = (name: 'M' | 'L' | 'C', ...values: number[]): IconCommand => [name, ...values.map(round)] as unknown as IconCommand;
const CLOSE = ['Z'] as unknown as IconCommand;
const circle = (cx: number, cy: number, r: number): Box => roundBox({ x: cx - r, y: cy - r, width: 2 * r, height: 2 * r });

/** The text rectangle of a circle: wider than its inscribed square, since every line is also held to the outline (nodeWidthAt). */
const circleText = (cx: number, cy: number, r: number): Box => roundBox({ x: cx - .88 * r, y: cy - .74 * r, width: 1.76 * r, height: 1.48 * r });

/** Rising steps: `lowest` is the first step's share of the height; the text sits at the top of each. */
export function stairsGeometry(area: Box, count: number, gap: number, radius: number, lowest = .24): DiagramGeometry {
  const width = (area.width - gap * (count - 1)) / count;
  return { marks: [], nodes: Array.from({ length: count }, (_, index) => {
    const height = area.height * (lowest + (1 - lowest) * index / Math.max(1, count - 1)), x = area.x + index * (width + gap), box = roundBox({ x, y: area.y + area.height - height, width, height }), r = Math.min(radius, width / 2, height / 2);
    return { index, box, preset: 'roundRect' as const, adjust: Math.round(r / Math.min(width, height) * 100000), radius: round(r), textBox: { ...box }, anchor: 'top' as const };
  }) };
}

/** A center and the entries around it, clockwise from the top, each joined to the center: as large as neighbors leave room for. */
export function hubGeometry(area: Box, count: number, gap: number): DiagramGeometry {
  const around = count - 1, cx = area.x + area.width / 2, cy = area.y + area.height / 2;
  const angle = (k: number) => (around === 2 ? Math.PI : -Math.PI / 2) + 2 * Math.PI * k / around;
  for (let r = .21 * Math.min(area.width, area.height); r > 1; r *= .97) {
    const middle = 1.3 * r, ry = area.height / 2 - r, rx = Math.min(area.width / 2 - r, 1.7 * Math.max(ry, middle + r + gap));
    const spots = Array.from({ length: around }, (_, k) => point(cx + rx * Math.cos(angle(k)), cy + (around === 2 ? 0 : ry * Math.sin(angle(k)))));
    if (spots.some(([x, y]) => Math.hypot(x - cx, y - cy) < middle + r + 1.5 * gap)) continue;
    if (spots.some(([x, y], k) => spots.some(([u, v], j) => j > k && Math.hypot(x - u, y - v) < 2 * r + .75 * gap))) continue;
    const node = (index: number, x: number, y: number, radius: number): DiagramNode => ({ index, box: circle(x, y, radius), preset: 'ellipse', adjust: 0, textBox: circleText(x, y, radius) });
    return {
      nodes: [node(0, cx, cy, middle), ...spots.map(([x, y], k) => node(k + 1, x, y, r))],
      marks: spots.map(([x, y], k) => {
        // From edge to edge, so an outlined circle stays clear.
        const reach = Math.hypot(x - cx, y - cy), u = (x - cx) / reach, v = (y - cy) / reach, from = point(cx + middle * u, cy + middle * v), to = point(x - r * u, y - r * v);
        return { index: k + 1, tone: 'link' as const, points: [from, to], box: roundBox({ x: Math.min(from[0], to[0]), y: Math.min(from[1], to[1]), width: Math.abs(to[0] - from[0]), height: Math.abs(to[1] - from[1]) }) };
      }),
    };
  }
  return { nodes: [], marks: [] };
}

/** Circles inside each other on one floor, the first the largest, each with its label in a column at the end, joined by a leader line. */
export function nestedGeometry(area: Box, count: number, gap: number, labelWidth?: number): DiagramGeometry {
  const outer = Math.min(area.height, .5 * area.width) / 2, least = count === 2 ? .56 : .38, floor = area.y + (area.height + 2 * outer) / 2;
  const radius = (k: number) => outer * (1 - (1 - least) * k / Math.max(1, count - 1)), lead = .28 * outer;
  const label = labelWidth ?? area.width - 2 * outer - lead, start = area.x + Math.max(0, (area.width - 2 * outer - lead - label) / 2), cx = start + outer, column = start + 2 * outer + lead;
  const top = (k: number) => floor - 2 * radius(k), at = Array.from({ length: count }, (_, k) => k === count - 1 ? floor - radius(k) : (top(k) + top(k + 1)) / 2);
  const room = Math.min(...at.map((y, k) => k ? y - at[k - 1]! : 2 * (y - area.y)), 2 * (area.y + area.height - at.at(-1)!));
  const marks: DiagramMark[] = [];
  const nodes = at.map((y, index): DiagramNode => {
    const r = radius(index), cy = floor - r, edge = cx + Math.sqrt(Math.max(0, r * r - (y - cy) ** 2)) - Math.min(.16 * r, gap * .75), dot = Math.max(2, outer * .02);
    marks.push({ index, tone: 'leader', over: true, points: [point(edge, y), point(column - gap * .75, y)], box: roundBox({ x: edge, y, width: column - gap * .75 - edge, height: 0 }) }, { index, tone: 'dot', over: true, preset: 'ellipse', box: circle(edge, y, dot) });
    return { index, box: circle(cx, cy, r), preset: 'ellipse', adjust: 0, beside: true, textBox: roundBox({ x: column, y: y - room / 2, width: area.x + area.width - column, height: room }) };
  });
  return { nodes, marks };
}

/** Rings in a row, each passing over one side of the next and under the other, so they read as links of a chain. */
export function ringsGeometry(area: Box, count: number): DiagramGeometry {
  const step = 1.76, band = .2, r = Math.min(.42 * area.height, area.width / (2 + step * (count - 1) + band)), width = r * (2 + step * (count - 1)), cy = area.y + area.height / 2;
  const at = (k: number) => area.x + (area.width - width) / 2 + r + k * step * r, cross = Math.acos(step / 2), marks: DiagramMark[] = [];
  const nodes = Array.from({ length: count }, (_, index): DiagramNode => {
    const cx = at(index), half = (step - 1 - band / 2) * r;
    if (index < count - 1) {
      // The upper crossing with the next ring, drawn again over it: a cubic arc.
      const spread = .27, from = -cross - spread, to = -cross + spread, k = 4 / 3 * Math.tan((to - from) / 4) * r, x = (a: number) => cx + r * Math.cos(a), y = (a: number) => cy + r * Math.sin(a);
      marks.push({ index, tone: 'ring', over: true, width: band * r, box: roundBox({ x: x(from), y: y(from), width: x(to) - x(from), height: y(to) - y(from) }),
        commands: [command('M', x(from), y(from)), command('C', x(from) - k * Math.sin(from), y(from) + k * Math.cos(from), x(to) + k * Math.sin(to), y(to) - k * Math.cos(to), x(to), y(to))] });
    }
    return { index, box: circle(cx, cy, r), preset: 'ellipse', adjust: 0, textBox: roundBox({ x: cx - half, y: cy - .6 * r, width: 2 * half, height: 1.2 * r }) };
  });
  return { nodes, marks };
}
/** The thickness of a linked ring's band, from its box. */
export const ringBand = (box: Box): number => round(box.width * .1);

/** Ribbons from the start that narrow into the last entry's box. */
export function convergingGeometry(area: Box, count: number, gap: number, radius: number): DiagramGeometry {
  const sources = count - 1, height = Math.min((area.height - gap * (sources - 1)) / sources, .3 * area.height), space = sources > 1 ? Math.min((area.height - sources * height) / (sources - 1), 1.5 * gap) : 0;
  const top = area.y + (area.height - sources * height - (sources - 1) * space) / 2, bend = area.x + .3 * area.width, end = area.x + .655 * area.width, result = area.x + .67 * area.width;
  const boxHeight = Math.min(.55 * area.height, area.height), boxTop = area.y + (area.height - boxHeight) / 2, inner = boxHeight * .86 / sources, thin = inner * .92, r = Math.min(radius * 2, boxHeight / 4);
  const nodes = Array.from({ length: sources }, (_, index): DiagramNode => {
    const y = top + index * (height + space), ty = boxTop + boxHeight * .07 + index * inner + (inner - thin) / 2, middle = (bend + end) / 2;
    return { index, preset: 'rect', adjust: 0, start: true, box: roundBox({ x: area.x, y: Math.min(y, ty), width: end - area.x, height: Math.max(y + height, ty + thin) - Math.min(y, ty) }),
      textBox: roundBox({ x: area.x + gap * .6, y, width: bend - area.x + .04 * area.width - gap * .6, height }),
      commands: [command('M', area.x, y), command('L', bend, y), command('C', middle, y, middle, ty, end, ty), command('L', end, ty + thin), command('C', middle, ty + thin, middle, y + height, bend, y + height), command('L', area.x, y + height), CLOSE] };
  });
  const box = roundBox({ x: result, y: boxTop, width: area.x + area.width - result, height: boxHeight });
  nodes.push({ index: sources, box, preset: 'roundRect', adjust: Math.round(r / Math.min(box.width, box.height) * 100000), radius: round(r), textBox: { ...box } });
  return { nodes, marks: [] };
}

/** The cells around a honeycomb's center for 2 to 6 of them, clockwise from the top start one. */
const HONEYCOMB_CELLS: Readonly<Record<number, readonly number[]>> = Object.freeze({ 2: [5, 2], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 5], 6: [0, 1, 2, 3, 4, 5] });
/** Hexagons around a center one. */
export function honeycombGeometry(area: Box, count: number): DiagramGeometry {
  const pitch = Math.sqrt(3) + .1, cells: Point[] = [[0, 0], ...(HONEYCOMB_CELLS[count - 1] ?? []).map((slot): Point => { const a = -2 * Math.PI / 3 + slot * Math.PI / 3; return [pitch * Math.cos(a), pitch * Math.sin(a)]; })];
  const half = Math.sqrt(3) / 2, left = Math.min(...cells.map(([x]) => x)) - half, right = Math.max(...cells.map(([x]) => x)) + half, top = Math.min(...cells.map(([, y]) => y)) - 1, bottom = Math.max(...cells.map(([, y]) => y)) + 1;
  const r = Math.min(area.width / (right - left), area.height / (bottom - top)), x0 = area.x + (area.width - r * (right - left)) / 2 - r * left, y0 = area.y + (area.height - r * (bottom - top)) / 2 - r * top;
  return { marks: [], nodes: cells.map(([u, v], index): DiagramNode => {
    const cx = x0 + r * u, cy = y0 + r * v;
    return { index, preset: 'rect', adjust: 0, box: roundBox({ x: cx - half * r, y: cy - r, width: 2 * half * r, height: 2 * r }), textBox: roundBox({ x: cx - half * r * .94, y: cy - .7 * r, width: 1.88 * half * r, height: 1.4 * r }),
      points: Array.from({ length: 6 }, (_, k) => { const a = -Math.PI / 2 + k * Math.PI / 3; return point(cx + r * Math.cos(a), cy + r * Math.sin(a)); }) };
  }) };
}

/** The share of the area's height a path climbs: the first at which every text finds a place beside the road. */
const PATH_CLIMBS = [.5, .4, .3] as const;
/**
 * A winding road that climbs to the end, a numbered stop for each entry, its text over the stop, or under it where the road is in the way.
 * A text wider than the road leaves room for moves toward the start over its stop, or toward the end under it, where a climbing road is clear.
 */
export function pathGeometry(area: Box, count: number, gap: number, measure: DiagramMeasure): DiagramGeometry | undefined {
  for (const climb of PATH_CLIMBS) { const placed = pathAt(area, count, gap, measure, climb); if (placed) return placed; }
  return undefined;
}
function pathAt(area: Box, count: number, gap: number, measure: DiagramMeasure, climb: number): DiagramGeometry | undefined {
  const r = Math.min(.072 * area.height, .3 * area.width / count), road = 1.6 * r, inset = Math.max(r, .5 * area.width / count), step = (area.width - 2 * inset) / Math.max(1, count - 1);
  const stops = Array.from({ length: count }, (_, k): Point => {
    const t = k / Math.max(1, count - 1), wave = k === 0 || k === count - 1 ? 0 : (k % 2 ? -.1 : .13) * (1 - .5 * t);
    return [area.x + inset + k * step, area.y + area.height * (.53 + climb / 2 - climb * t + wave)];
  });
  const start: Point = [area.x, Math.min(area.y + area.height - road / 2, stops[0]![1] + .16 * area.height)], through = [start, ...stops], bends: [Point, Point, Point, Point][] = [];
  for (let k = 1; k < through.length; k++) { const [x, y] = through[k - 1]!, [u, v] = through[k]!, middle = (x + u) / 2; bends.push([[x, y], [middle, y], [middle, v], [u, v]]); }
  const commands = [command('M', ...start), ...bends.map(([, a, b, c]) => command('C', ...a, ...b, ...c))];
  const samples = bends.flatMap(([a, b, c, d]) => Array.from({ length: 41 }, (_, i): Point => { const t = i / 40, s = 1 - t, mix = (axis: 0 | 1) => s ** 3 * a[axis] + 3 * s * s * t * b[axis] + 3 * s * t * t * c[axis] + t ** 3 * d[axis]; return [mix(0), mix(1)]; }));
  const nodes: DiagramNode[] = [], placed: Box[] = [];
  for (const [index, [cx, cy]] of stops.entries()) {
    let box: Box | undefined, anchor: 'top' | 'bottom' = 'bottom';
    for (const share of [1, .8, .62]) {
      const width = Math.min(share * 1.5 * step, 2 * Math.min(cx - area.x, area.x + area.width - cx)), size = width > 0 ? measure(index, width) : undefined;
      if (!size) continue;
      const clear = (candidate: Box) => candidate.y >= area.y - .01 && candidate.y + candidate.height <= area.y + area.height + .01
        && placed.every(other => candidate.x > other.x + other.width + gap / 2 || other.x > candidate.x + candidate.width + gap / 2 || candidate.y > other.y + other.height + gap / 3 || other.y > candidate.y + candidate.height + gap / 3)
        && samples.every(([x, y]) => x < candidate.x - gap / 4 || x > candidate.x + candidate.width + gap / 4 || y - road / 2 > candidate.y + candidate.height || y + road / 2 < candidate.y);
      const above = { x: cx - size.width / 2, y: cy - r - gap / 2 - size.height, width: size.width, height: size.height }, below = { ...above, y: cy + r + gap / 2 };
      for (const shift of [0, .2, .4]) {
        const within = (candidate: Box) => ({ ...candidate, x: Math.max(area.x, Math.min(area.x + area.width - candidate.width, candidate.x)) });
        const over = within({ ...above, x: above.x - shift * size.width }), under = within({ ...below, x: below.x + shift * size.width });
        if (clear(over)) { box = over; break; }
        if (clear(under)) { box = under; anchor = 'top'; break; }
      }
      if (box) break;
    }
    if (!box) return undefined;
    placed.push(box);
    nodes.push({ index, box: circle(cx, cy, r), preset: 'ellipse', adjust: 0, beside: true, anchor, textBox: roundBox({ ...box, y: box.y - .5, height: box.height + 1 }) });
  }
  const box = roundBox({ x: area.x, y: area.y, width: area.width, height: area.height });
  return { nodes, marks: [{ index: 0, tone: 'road', width: road, commands, box }, { index: 0, tone: 'dash', width: Math.max(1.5, road * .075), commands, box }], numbers: stops.map(([cx, cy], index) => ({ index, cx, cy, radius: r })) };
}

/** A funnel of trapezoids on one slope, the first the widest; `narrow` is the last one's lower edge as a share of the funnel's width. */
export function funnelGeometry(area: Box, count: number, gap: number, narrow = .24): DiagramGeometry {
  const height = (area.height - gap * (count - 1)) / count, width = Math.min(.78 * area.width, 2.1 * area.height), cx = area.x + area.width / 2;
  const at = (y: number) => width * (1 - (1 - narrow) * (y - area.y) / area.height);
  return { marks: [], nodes: Array.from({ length: count }, (_, index): DiagramNode => {
    const y = area.y + index * (height + gap), a = at(y), b = at(y + height);
    return { index, preset: 'trapezoid', adjust: Math.round((a - b) / 2 / Math.min(a, height) * 100000), flipV: true, box: roundBox({ x: cx - a / 2, y, width: a, height }), textBox: roundBox({ x: cx - a / 2, y, width: a, height }),
      points: [point(cx - a / 2, y), point(cx + a / 2, y), point(cx + b / 2, y + height), point(cx - b / 2, y + height)] };
  }) };
}

/** Mirror a drawing about its area's vertical axis (a right-to-left deck). */
export function mirrorDiagram(area: Box, drawing: DiagramGeometry): DiagramGeometry {
  const axis = 2 * area.x + area.width, box = (from: Box): Box => roundBox({ ...from, x: axis - from.x - from.width }), points = (from: Point[]) => from.map(([x, y]) => point(axis - x, y));
  const commands = (from: IconCommand[]) => from.map(entry => [entry[0], ...(entry.slice(1) as number[]).map((value, at) => at % 2 ? value : round(axis - value))] as unknown as IconCommand);
  const flip = <T extends { box: Box; points?: Point[]; commands?: IconCommand[] }>(from: T): T => ({ ...from, box: box(from.box), ...(from.points ? { points: points(from.points) } : {}), ...(from.commands ? { commands: commands(from.commands) } : {}) });
  return { nodes: drawing.nodes.map(node => ({ ...flip(node), textBox: box(node.textBox) })), marks: drawing.marks.map(flip), ...(drawing.numbers ? { numbers: drawing.numbers.map(entry => ({ ...entry, cx: round(axis - entry.cx) })) } : {}) };
}

/** How far a full tint darkens a color on a dark ground: it recedes into the ground as a pale color does on a light one, without vanishing. */
const DARK_TINT = .75;
/** `paint` moved toward its ground by `share` (0 to 1): lighter on a light ground, darker on a dark one, by transforms PowerPoint computes from the theme's color. */
export function groundTint(paint: IconPaint, share: number, ground: string): IconPaint {
  if (share <= 0) return paint;
  const from = paint.role === 'ref' ? { ...paint, base: paint.hex } : paint;
  if ((colorContrast('#FFFFFF', ground) ?? 1) <= (colorContrast('#000000', ground) ?? 1)) return { ...from, ...softTint(paint.hex, share) };
  const lumMod = Math.round((1 - DARK_TINT * share) * 100000);
  return { ...from, hex: applyLuminance(paint.hex, lumMod), lumMod };
}

/** What an entry says about its own node. */
export interface DiagramEntryLook { color?: { hex: string; ref: unknown }; highlight?: boolean }
export interface NodePaint { fill?: IconPaint; line?: IconPaint; ink: IconPaint; /** The node's full color, whatever its style lightens it to. */ base: IconPaint }

/**
 * The paint of each node of a diagram. Without a `nodeStyle` a diagram has its own look: a hub's and a honeycomb's center filled among
 * pale nodes, nested circles from pale to full, a funnel a little lighter toward its end, a converging diagram's sources tinted; the
 * others filled. An entry's `color` replaces the primary in its node, and `highlight` gives a node the full color in any style.
 */
export function nodePaints(kind: string, count: number, looks: readonly DiagramEntryLook[], style: NodeStyle | undefined, roles: { primary: string; background: string; text: string }): NodePaint[] {
  const background: IconPaint = { hex: roles.background, role: 'bg1' }, text: IconPaint = { hex: roles.text, role: 'tx1' }, focus = diagramFocus(kind, count);
  const reads = (on: string): IconPaint => (colorContrast(roles.background, on) ?? 0) >= (colorContrast(roles.text, on) ?? 0) ? background : text;
  return Array.from({ length: count }, (_, index) => {
    const look = looks[index] ?? {}, base: IconPaint = look.color ? { hex: look.color.hex, role: 'ref', ref: look.color.ref } : { hex: roles.primary, role: 'primary' };
    const tint = (share: number) => groundTint(base, share, roles.background);
    const filled = (share = 0): NodePaint => { const fill = tint(share); return { fill, line: background, ink: reads(fill.hex), base }; };
    const last = Math.max(1, count - 1);
    if (look.highlight) return filled();
    if (style === 'filled') return filled();
    if (style === 'pale') return filled(NODE_PALE);
    if (style === 'outline') return { line: base, ink: text, base };
    if (style === 'tints') return filled(NODE_TINT * (1 - index / last));
    if (kind === 'hub') return index === focus ? filled() : { ...filled(NODE_PALE), line: base };
    if (kind === 'honeycomb') return index === focus ? filled() : filled(NODE_PALE);
    if (kind === 'nested-circles') return filled(NODE_PALE * (1 - index / last));
    if (kind === 'funnel') return filled(.28 * index / last);
    if (kind === 'converging') return index === focus ? filled() : filled(.62);
    return filled();
  });
}

/** The width of a polygon or a path's straight outline across the line `y` (a hexagon). */
export function polygonWidthAt(points: readonly Point[], y: number): number {
  const xs: number[] = [];
  for (let k = 0; k < points.length; k++) {
    const [x, v] = points[k]!, [u, w] = points[(k + 1) % points.length]!;
    if (v !== w && Math.min(v, w) <= y && y <= Math.max(v, w)) xs.push(x + (u - x) * (y - v) / (w - v));
  }
  return xs.length < 2 ? 0 : Math.max(...xs) - Math.min(...xs);
}

/** The diagrams that draw their entries' `phase` names, each under the neighboring entries that share it: they run along one row. */
export const DIAGRAM_PHASE_KINDS: readonly string[] = Object.freeze(['process', 'chevrons', 'stairs']);
