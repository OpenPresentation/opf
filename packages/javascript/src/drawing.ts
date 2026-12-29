// A drawing: a picture whose colors are the deck's. An asset holds it as SVG text (`assets.<id>.drawing`), once for light slides and once
// for dark ones, and its colors are written as the names of the color scheme: `fill="var(--accent1)"`. The preview draws the version
// that suits the slide with the slide's own colors, and the PowerPoint export writes its marks as native shapes in theme colors.
//
// The marks are the few an engine can turn into native shapes without changing their look: filled and stroked paths, plain colors and
// linear gradients from corner to corner of a shape's own box. Anything else is refused, and the asset's `src` is drawn instead.
import { type IconCommand, iconPathCommands, iconPathData } from './icons.js';
import { type PictureLuminance, luminanceGrid } from './picture-scrim.js';

/** The names a drawing's colors have: the slots of a color scheme, and the slide's own background and text color. */
export const DRAWING_COLORS = Object.freeze(['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'light1', 'light2', 'dark1', 'dark2', 'background', 'text'] as const);
export type DrawingColor = (typeof DRAWING_COLORS)[number];

export interface DrawingStop { position: number; color: DrawingColor; opacity: number }
/** A plain color, or a linear gradient between two points of the mark's own box (0 to 1 on each axis). */
export type DrawingPaint = { color: DrawingColor; opacity: number } | { from: [number, number]; to: [number, number]; stops: DrawingStop[] };
export interface DrawingMark {
  commands: IconCommand[];
  fill?: DrawingPaint;
  evenOdd?: boolean;
  stroke?: { color: DrawingColor; opacity: number; width: number; cap: 'butt' | 'round' | 'square'; join: 'miter' | 'round' | 'bevel' };
}
export interface Drawing { width: number; height: number; marks: DrawingMark[] }

/** The drawing of a picture background as composed: the version for this slide and the slide's color for each name in it. */
export interface ComposedDrawing { svg: string; version: 'light' | 'dark'; colors: Partial<Record<DrawingColor, string>> }

const MAX_LENGTH = 512 * 1024, MAX_MARKS = 400;
const TAG = /<(\/?)([a-zA-Z]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y;
const ATTRIBUTE = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const COLOR = /^var\(\s*--([a-z]+\d?)\s*(?:,\s*[^()]*)?\)$/;
const TEXT_ONLY: ReadonlySet<string> = new Set(['title', 'desc', 'metadata']);
/** The attributes each element may have. What is not listed changes the look in a way a native shape would not follow. */
const PAINT = ['fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin'];
const ALLOWED: Readonly<Record<string, ReadonlySet<string>>> = {
  svg: new Set(['xmlns', 'viewBox', 'width', 'height', 'role', ...PAINT]),
  g: new Set(PAINT), defs: new Set(), linearGradient: new Set(['id', 'x1', 'y1', 'x2', 'y2']), stop: new Set(['offset', 'stop-color', 'stop-opacity']),
  path: new Set(['d', 'opacity', ...PAINT]), rect: new Set(['x', 'y', 'width', 'height', 'opacity', ...PAINT]),
};

type Attributes = Record<string, string>;
const refuse = (message: string): never => { throw new RangeError(message); };
function number(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  const read = /^\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?\s*$/i.test(value) ? Number(value) : Number.NaN;
  return Number.isFinite(read) ? read : refuse(`${name} ${JSON.stringify(value)} is not a plain number.`);
}
const share = (value: string | undefined, name: string) => {
  const read = number(value, 1, name);
  return read >= 0 && read <= 1 ? read : refuse(`${name} ${read} is not between 0 and 1.`);
};
function colorName(value: string, name: string): DrawingColor {
  const slot = COLOR.exec(value.trim())?.[1];
  return (DRAWING_COLORS as readonly (string | undefined)[]).includes(slot) ? slot as DrawingColor : refuse(`${name} ${JSON.stringify(value)} is not a scheme color, such as var(--accent1).`);
}

function readDrawing(text: string): Drawing {
  if (text.length > MAX_LENGTH) refuse(`It is longer than ${MAX_LENGTH / 1024} KB.`);
  const source = text.trim(), open: { name: string; paint: Attributes }[] = [], marks: DrawingMark[] = [];
  const gradients = new Map<string, Extract<DrawingPaint, { stops: unknown }>>(), wanted: { mark: DrawingMark; id: string; opacity: number }[] = [];
  let at = 0, size: { width: number; height: number } | undefined, stops: DrawingStop[] | undefined;
  while (at < source.length) {
    const parent = open.at(-1);
    if (source[at] !== '<') {
      const next = source.indexOf('<', at), end = next < 0 ? source.length : next;
      if (source.slice(at, end).trim() && !(parent && TEXT_ONLY.has(parent.name))) refuse('It has text between its elements.');
      at = end;
      continue;
    }
    TAG.lastIndex = at;
    const tag = TAG.exec(source);
    if (!tag) return refuse(`The markup at ${JSON.stringify(source.slice(at, at + 24))} is not an element a drawing can have.`);
    at = TAG.lastIndex;
    const name = tag[2]!;
    if (tag[1]) {
      if (parent?.name !== name) refuse(`</${name}> closes nothing.`);
      open.pop();
      if (name === 'linearGradient') stops = undefined;
      if (!open.length && at < source.length) refuse('It goes on after </svg>.');
      continue;
    }
    if ((name === 'svg') !== !parent) refuse(parent ? 'An svg element stands inside another.' : 'It does not start with <svg>.');
    if (parent && TEXT_ONLY.has(parent.name)) refuse(`<${parent.name}> holds an element.`);
    const attributes: Attributes = {};
    for (const [, key, double, single] of tag[3]!.matchAll(ATTRIBUTE)) attributes[key!] = double ?? single ?? '';
    if (!TEXT_ONLY.has(name)) {
      const allowed = Object.hasOwn(ALLOWED, name) ? ALLOWED[name]! : refuse(`<${name}> has no native shape that looks the same.`);
      for (const key of Object.keys(attributes)) if (!allowed.has(key)) refuse(`<${name}> cannot have ${key}.`);
    }
    const paint: Attributes = { ...parent?.paint };
    for (const key of PAINT) if (attributes[key] !== undefined) paint[key] = attributes[key]!;
    if (!tag[4]) open.push({ name, paint });
    if (name === 'svg') {
      const box = (attributes.viewBox ?? '').trim().split(/[\s,]+/).map(Number);
      if (box.length !== 4 || box[0] !== 0 || box[1] !== 0 || !(box[2]! > 0 && box[3]! > 0 && box[2]! < 1e5 && box[3]! < 1e5)) refuse('Its viewBox is not "0 0 width height".');
      size = { width: box[2]!, height: box[3]! };
    } else if (name === 'linearGradient') {
      stops = [];
      gradients.set(attributes.id ?? refuse('A gradient has no id.'), { from: [number(attributes.x1, 0, 'x1'), number(attributes.y1, 0, 'y1')], to: [number(attributes.x2, 1, 'x2'), number(attributes.y2, 0, 'y2')], stops });
    } else if (name === 'stop') {
      if (!stops) return refuse('A stop stands outside a gradient.');
      stops.push({ position: share(attributes.offset, 'offset'), color: colorName(attributes['stop-color'] ?? '', 'stop-color'), opacity: share(attributes['stop-opacity'], 'stop-opacity') });
    } else if (name === 'path' || name === 'rect') {
      if (parent!.name === 'defs') refuse(`A <${name}> stands inside <defs>.`);
      if (name === 'path' && !attributes.d?.trim()) continue;
      const mark: DrawingMark = { commands: iconPathCommands(name === 'path' ? attributes.d ?? '' : rectangle(attributes)) }, opacity = share(attributes.opacity, 'opacity');
      if (mark.commands[0]?.[0] !== 'M') refuse(`A <${name}> draws nothing.`);
      const fill = paint.fill ?? 'none', stroke = paint.stroke ?? 'none', url = /^url\(#([\w-]+)\)$/.exec(fill.trim());
      if (fill !== 'none' && stroke !== 'none' && opacity < 1) refuse('A path with a fill and a line has an opacity of its own; give each its opacity.');
      if (url) wanted.push({ mark, id: url[1]!, opacity: opacity * share(paint['fill-opacity'], 'fill-opacity') });
      else if (fill !== 'none') mark.fill = { color: colorName(fill, 'fill'), opacity: opacity * share(paint['fill-opacity'], 'fill-opacity') };
      if (paint['fill-rule'] === 'evenodd') mark.evenOdd = true;
      if (stroke !== 'none') mark.stroke = {
        color: colorName(stroke, 'stroke'), opacity: opacity * share(paint['stroke-opacity'], 'stroke-opacity'), width: number(paint['stroke-width'], 1, 'stroke-width'),
        cap: paint['stroke-linecap'] === 'round' || paint['stroke-linecap'] === 'square' ? paint['stroke-linecap'] : 'butt', join: paint['stroke-linejoin'] === 'round' || paint['stroke-linejoin'] === 'bevel' ? paint['stroke-linejoin'] : 'miter',
      };
      if (!url && !mark.fill && !mark.stroke) continue;
      if (marks.push(mark) > MAX_MARKS) refuse(`It has more than ${MAX_MARKS} shapes.`);
    }
  }
  if (!size || open.length) return refuse('It is not closed.');
  for (const { mark, id, opacity } of wanted) {
    const gradient = gradients.get(id);
    if (!gradient || gradient.stops.length < 2) return refuse(`The gradient ${id} is missing or has fewer than two stops.`);
    mark.fill = { ...gradient, stops: gradient.stops.map((stop) => ({ ...stop, opacity: stop.opacity * opacity })) };
  }
  return marks.length ? { ...size, marks } : refuse('It draws nothing.');
}
function rectangle(attributes: Attributes): string {
  const [x, y, width, height] = [number(attributes.x, 0, 'x'), number(attributes.y, 0, 'y'), number(attributes.width, 0, 'width'), number(attributes.height, 0, 'height')];
  return width > 0 && height > 0 ? `M${x} ${y}H${x + width}V${y + height}H${x}Z` : refuse('A rectangle has no size.');
}

/** The last answers by argument, so that a slide drawn many times reads its drawing once. */
function remembered<T>(limit: number, make: (key: string) => T): (key: string) => T {
  const kept = new Map<string, T>();
  return (key) => {
    let value = kept.get(key);
    if (value === undefined) {
      value = make(key);
      if (kept.size >= limit) kept.delete(kept.keys().next().value!);
      kept.set(key, value);
    }
    return value;
  };
}
const parsed = remembered(48, (text): { drawing: Drawing } | { problem: string } => {
  try { return { drawing: readDrawing(text) }; } catch (error) { return { problem: error instanceof Error ? error.message : String(error) }; }
});

/** Read a drawing's SVG text; undefined when it has something a drawing cannot have (drawingProblem says what). */
export function parseDrawing(svg: unknown): Drawing | undefined {
  const read = typeof svg === 'string' ? parsed(svg) : undefined;
  return read && 'drawing' in read ? read.drawing : undefined;
}
/** Why a drawing's SVG text cannot be drawn in the deck's colors; undefined when it can. */
export function drawingProblem(svg: unknown): string | undefined {
  if (typeof svg !== 'string') return 'It is not SVG text.';
  const read = parsed(svg);
  return 'problem' in read ? read.problem : undefined;
}

const paintColors = (paint: DrawingPaint | undefined): DrawingColor[] => !paint ? [] : 'stops' in paint ? paint.stops.map((stop) => stop.color) : [paint.color];

/**
 * The drawing of an asset for a slide: its dark version on a dark slide (the light one when it has no other), and the slide's color for each
 * name in it. Undefined when the asset has no drawing or one that cannot be read; its `src` is then drawn.
 */
export function composeDrawing(value: unknown, dark: boolean, colorOf: (name: DrawingColor) => string | undefined): ComposedDrawing | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { light, dark: night } = value as { light?: unknown; dark?: unknown }, version = dark && parseDrawing(night) ? 'dark' : 'light', svg = version === 'dark' ? night : light, drawing = parseDrawing(svg);
  if (!drawing) return undefined;
  const colors: ComposedDrawing['colors'] = {};
  for (const mark of drawing.marks) for (const name of [...paintColors(mark.fill), ...(mark.stroke ? [mark.stroke.color] : [])]) {
    if (colors[name] !== undefined) continue;
    const color = colorOf(name);
    if (!color || !/^#[0-9a-f]{6}/i.test(color)) return undefined;
    colors[name] = color.slice(0, 7).toUpperCase();
  }
  return { svg: svg as string, version, colors };
}

const plain = (value: number) => String(Math.round(value * 1000) / 1000);
const pictures = remembered(48, (key) => {
  const { svg, colors } = JSON.parse(key) as ComposedDrawing, { width, height, marks } = parseDrawing(svg)!, color = (name: DrawingColor) => colors[name]!;
  const drawn = marks.map(({ commands, fill, evenOdd, stroke }, index) => {
    const gradient = fill && 'stops' in fill ? `<linearGradient id="d${index}" x1="${plain(fill.from[0])}" y1="${plain(fill.from[1])}" x2="${plain(fill.to[0])}" y2="${plain(fill.to[1])}">${fill.stops.map((stop) => `<stop offset="${plain(stop.position)}" stop-color="${color(stop.color)}" stop-opacity="${plain(stop.opacity)}"/>`).join('')}</linearGradient>` : '';
    const filled = !fill ? ' fill="none"' : gradient ? ` fill="url(#d${index})"` : ` fill="${color((fill as { color: DrawingColor }).color)}" fill-opacity="${plain((fill as { opacity: number }).opacity)}"`;
    const line = stroke ? ` stroke="${color(stroke.color)}" stroke-opacity="${plain(stroke.opacity)}" stroke-width="${plain(stroke.width)}" stroke-linecap="${stroke.cap}" stroke-linejoin="${stroke.join}"` : '';
    return `${gradient}<path d="${iconPathData(commands)}"${filled}${fill && evenOdd ? ' fill-rule="evenodd"' : ''}${line}/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${plain(width)} ${plain(height)}" width="${plain(width)}" height="${plain(height)}">${drawn.join('')}</svg>`;
});
/** The drawing as an SVG picture in the slide's colors. */
export const drawingSvg = ({ svg, version, colors }: ComposedDrawing): string => pictures(JSON.stringify({ svg, version, colors }));
/** The same picture as a data URI, for whatever draws an ordinary picture. */
export const drawingSource = (drawing: ComposedDrawing): string => `data:image/svg+xml,${encodeURIComponent(drawingSvg(drawing))}`;

/** A path as straight lines, one list of points per subpath. (shape-geometry.ts has another, in a module a browser loads only for shapes.) */
function flatten(commands: readonly IconCommand[]): { x: number; y: number }[][] {
  const lines: { x: number; y: number }[][] = [];
  for (const command of commands) {
    const line = lines.at(-1) ?? [];
    if (command[0] === 'M') lines.push([{ x: command[1], y: command[2] }]);
    else if (command[0] === 'L') line.push({ x: command[1], y: command[2] });
    else if (command[0] === 'Z') { line.push(line[0]!); lines.push([line[0]!]); }
    else {
      const from = line.at(-1)!, [, x1, y1, x2, y2, x3, y3] = command;
      for (let step = 1; step <= 12; step++) {
        const t = step / 12, u = 1 - t, a = u ** 3, b = 3 * u * u * t, c = 3 * u * t * t, d = t ** 3;
        line.push({ x: a * from.x + b * x1 + c * x2 + d * x3, y: a * from.y + b * y1 + c * y2 + d * y3 });
      }
    }
  }
  return lines.filter((points) => points.length > 1);
}

const COLUMNS = 128, ROWS = 72;
const rgb = (hex: string) => [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
const grids = remembered(48, (key) => {
  const { ground, svg, colors } = JSON.parse(key) as ComposedDrawing & { ground: string }, { width, height, marks } = parseDrawing(svg)!;
  const pixels = new Float32Array(COLUMNS * ROWS * 3), base = rgb(ground), stamp = new Uint16Array(COLUMNS * ROWS);
  for (let index = 0; index < pixels.length; index++) pixels[index] = base[index % 3]!;
  const over = (at: number, color: number[], opacity: number) => { for (let channel = 0; channel < 3; channel++) pixels[at * 3 + channel] = pixels[at * 3 + channel]! * (1 - opacity) + color[channel]! * opacity; };
  const x = (column: number) => (column + 0.5) * width / COLUMNS, y = (row: number) => (row + 0.5) * height / ROWS;
  marks.forEach(({ commands, fill, evenOdd, stroke }, index) => {
    const lines = flatten(commands), points = lines.flat();
    if (fill) {
      const left = Math.min(...points.map((point) => point.x)), top = Math.min(...points.map((point) => point.y)), wide = Math.max(...points.map((point) => point.x)) - left || 1, high = Math.max(...points.map((point) => point.y)) - top || 1;
      const paint = 'stops' in fill ? fill.stops.map((stop) => ({ ...stop, rgb: rgb(colors[stop.color]!) })) : undefined, flat = 'stops' in fill ? undefined : { rgb: rgb(colors[fill.color]!), opacity: fill.opacity };
      const run = 'stops' in fill ? [fill.to[0] - fill.from[0], fill.to[1] - fill.from[1]] as const : [1, 0] as const, length = run[0] ** 2 + run[1] ** 2 || 1;
      const paintAt = (px: number, py: number) => {
        if (flat || !paint || !('stops' in fill)) return flat!;
        const along = (((px - left) / wide - fill.from[0]) * run[0] + ((py - top) / high - fill.from[1]) * run[1]) / length, next = paint.findIndex((stop) => stop.position >= along);
        if (next <= 0) return next === 0 ? paint[0]! : paint.at(-1)!;
        const a = paint[next - 1]!, b = paint[next]!, t = (along - a.position) / (b.position - a.position || 1);
        return { rgb: a.rgb.map((value, channel) => value + (b.rgb[channel]! - value) * t), opacity: a.opacity + (b.opacity - a.opacity) * t };
      };
      for (let row = 0; row < ROWS; row++) {
        const cy = y(row), crossings: { x: number; way: number }[] = [];
        for (const line of lines) for (let k = 0; k < line.length; k++) {
          const a = line[k]!, b = line[(k + 1) % line.length]!;
          if ((a.y <= cy) !== (b.y <= cy)) crossings.push({ x: a.x + (cy - a.y) / (b.y - a.y) * (b.x - a.x), way: a.y < b.y ? 1 : -1 });
        }
        crossings.sort((a, b) => a.x - b.x);
        let winding = 0;
        for (let k = 0; k < crossings.length - 1; k++) {
          winding += crossings[k]!.way;
          if (evenOdd ? k % 2 : winding === 0) continue;
          for (let column = Math.max(0, Math.ceil(crossings[k]!.x * COLUMNS / width - 0.5)); column < COLUMNS && x(column) < crossings[k + 1]!.x; column++) { const { rgb: color, opacity } = paintAt(x(column), cy); over(row * COLUMNS + column, color, opacity); }
        }
      }
    }
    // A line or a dot is narrower than a cell, so every cell it touches holds its full color: the bound that text has to read on.
    if (stroke) for (const line of lines) for (let k = 0; k < Math.max(1, line.length - 1); k++) {
      const a = line[k]!, b = line[k + 1] ?? a, steps = Math.max(1, Math.ceil(Math.hypot((b.x - a.x) * COLUMNS / width, (b.y - a.y) * ROWS / height) * 2));
      for (let step = 0; step <= steps; step++) {
        const column = Math.floor((a.x + (b.x - a.x) * step / steps) * COLUMNS / width), row = Math.floor((a.y + (b.y - a.y) * step / steps) * ROWS / height), cell = row * COLUMNS + column;
        if (column < 0 || column >= COLUMNS || row < 0 || row >= ROWS || stamp[cell] === index + 1) continue;
        stamp[cell] = index + 1;
        over(cell, rgb(colors[stroke.color]!), stroke.opacity);
      }
    }
  });
  return luminanceGrid(Uint8ClampedArray.from(pixels), COLUMNS, ROWS, { channels: 3 });
});
/** How light and dark the drawing is over the slide's background, in the grid a host measures a picture in. */
export const drawingLuminance = ({ svg, version, colors }: ComposedDrawing, ground: string): PictureLuminance => grids(JSON.stringify({ ground: ground.slice(0, 7).toUpperCase(), svg, version, colors }));
