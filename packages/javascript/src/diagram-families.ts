// OPF's own diagram families: chord, circle packing (circlepack), arc and tile map. pele has no family for any of them, and PowerPoint has no
// native chart for any of them, so OPF reads their small Mermaid-style text and lays them out itself. The drawing is written in pele's
// own SVG dialect (its CSS variables, its `pele-node` and `pele-label` classes, one root style declaring the private aliases), so core's
// painter, the renderer's preview, the PPTX shape writer and the picture fallback treat it exactly as a drawing of pele's.
//
// This module is loaded with core in Node and edge runtimes and on demand in a browser (diagram-engine-*.ts), as the PlantUML reader is.
import { OPF_DIAGRAM_FAMILIES, opfFamilyOf, type OpfDiagramFamily } from './diagram-family-names.js';
import { DIAGRAM_MAX_EDGES, DIAGRAM_MAX_FAMILY_NODES, DIAGRAM_MAX_NESTING, DIAGRAM_MAX_TILE_GRID, DIAGRAM_SOURCE_LIMIT } from './diagram-limits.js';

export { OPF_DIAGRAM_FAMILIES, opfFamilyOf, type OpfDiagramFamily };

export interface FamilyIssue {
  code: 'diagram-syntax' | 'diagram-limit';
  message: string;
  line?: number;
  column?: number;
}

// --- reading -------------------------------------------------------------------------------------------------------------------------

interface Line { text: string; line: number; indent: number }
class ReadError extends Error { constructor(readonly issue: FamilyIssue) { super(issue.message); } }
const fail = (message: string, line?: number, column?: number, code: FamilyIssue['code'] = 'diagram-syntax'): never => {
  throw new ReadError({ code, message, ...(line ? { line, column: column ?? 1 } : {}) });
};

/** The body lines after the header, without blank lines and `%%` comments, with their 1-based line numbers and indentation. */
function bodyLines(source: string): Line[] {
  const out: Line[] = [];
  let header = false;
  source.split(/\r?\n/).forEach((raw, index) => {
    const text = raw.trim();
    if (!text || text.startsWith('%%')) return;
    if (!header) { header = true; return; }
    const indent = /^[ \t]*/.exec(raw)![0].replace(/\t/g, '    ').length;
    out.push({ text, line: index + 1, indent });
  });
  return out;
}

/** The comma-separated fields of a line, double quotes around a field as in CSV (`""` is a quote), with each field's column. */
function fields(line: Line): { value: string; column: number }[] {
  const text = line.text, out: { value: string; column: number }[] = [];
  let at = 0;
  for (;;) {
    while (text[at] === ' ' || text[at] === '\t') at++;
    const column = at + 1;
    let value = '';
    if (text[at] === '"') {
      at++;
      for (;;) {
        if (at >= text.length) fail('A quoted field is not closed with ".', line.line, column);
        if (text[at] === '"') {
          if (text[at + 1] === '"') { value += '"'; at += 2; continue; }
          at++;
          break;
        }
        value += text[at++];
      }
      while (text[at] === ' ' || text[at] === '\t') at++;
      if (at < text.length && text[at] !== ',') fail('A quoted field is followed by text before the next comma.', line.line, at + 1);
    } else {
      const end = text.indexOf(',', at);
      value = (end < 0 ? text.slice(at) : text.slice(at, end)).trim();
      at = end < 0 ? text.length : end;
    }
    out.push({ value, column });
    if (at >= text.length) return out;
    at++;
  }
}

const NUMBER = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i;
function numberOf(field: { value: string; column: number }, line: Line, what: string, positive: boolean): number {
  const value = field.value.replace(/[\s_]/g, '');
  const number = NUMBER.test(value) ? Number(value) : Number.NaN;
  if (!Number.isFinite(number)) fail(`${what} is a number: ${JSON.stringify(field.value)}.`, line.line, field.column);
  if (positive && !(number > 0)) fail(`${what} is a number above 0: ${JSON.stringify(field.value)}.`, line.line, field.column);
  return number;
}
const nameOf = (field: { value: string; column: number } | undefined, line: Line, what: string): string => {
  if (!field || !field.value.trim()) return fail(`${what} has no name.`, line.line, field?.column ?? 1);
  return field.value.trim();
};

/** A flow between two named groups or nodes. */
export interface FamilyLink { source: string; target: string; value: number }
export interface ChordModel { family: 'chord'; groups: string[]; links: FamilyLink[] }
export interface ArcModel { family: 'arc'; nodes: string[]; links: FamilyLink[]; weighted: boolean }
export interface CirclePackNode { name: string; value: number; children: CirclePackNode[] }
export interface CirclePackModel { family: 'circlepack'; roots: CirclePackNode[] }
export interface Tile { label: string; column: number; row: number; value?: number; text?: string }
export interface TilemapModel { family: 'tilemap'; tiles: Tile[] }
export type FamilyModel = ChordModel | ArcModel | CirclePackModel | TilemapModel;

/** `source,target,value` rows (the value optional where `optional`), merged per unordered pair in first-seen orientation. */
function readLinks(lines: Line[], optional: boolean): { links: FamilyLink[]; order: string[]; weighted: boolean } {
  const order: string[] = [], seen = new Set<string>(), byPair = new Map<string, FamilyLink>();
  let weighted = false;
  for (const line of lines) {
    const row = fields(line);
    if (row.length < (optional ? 2 : 3) || row.length > 3) fail(optional ? 'A link is written source,target or source,target,value.' : 'A row is written source,target,value.', line.line, 1);
    const source = nameOf(row[0], line, 'The source'), target = nameOf(row[1], line, 'The target');
    const value = row[2] ? numberOf(row[2], line, 'The value', true) : 1;
    if (row[2]) weighted = true;
    for (const name of [source, target]) if (!seen.has(name)) { seen.add(name); order.push(name); }
    const key = [source, target].sort().join('\u0000');
    const link = byPair.get(key);
    if (link) link.value += value; else byPair.set(key, { source, target, value });
    if (byPair.size > DIAGRAM_MAX_EDGES) fail(`The diagram has more than ${DIAGRAM_MAX_EDGES} links.`, line.line, 1, 'diagram-limit');
  }
  if (order.length > DIAGRAM_MAX_FAMILY_NODES) fail(`The diagram has more than ${DIAGRAM_MAX_FAMILY_NODES} nodes.`, undefined, undefined, 'diagram-limit');
  return { links: [...byPair.values()], order, weighted };
}

function readChord(lines: Line[]): ChordModel {
  const { links, order } = readLinks(lines, false);
  if (!links.length) fail('The chord diagram has no rows; write source,target,value on each line.');
  return { family: 'chord', groups: order, links };
}

function readArc(lines: Line[]): ArcModel {
  const declared: string[] = [], rows: Line[] = [];
  for (const line of lines) {
    const match = /^nodes(?:[ \t]*:[ \t]*|[ \t]+)(.*)$/.exec(line.text);
    if (!match) { rows.push(line); continue; }
    if (rows.length || declared.length) fail('The nodes line comes first, before any link, and once.', line.line, 1);
    const shifted = { ...line, text: match[1]! };
    for (const field of fields(shifted)) {
      const name = nameOf({ value: field.value, column: field.column + line.text.length - match[1]!.length }, line, 'A node');
      if (declared.includes(name)) fail(`The node ${JSON.stringify(name)} is listed twice.`, line.line, field.column + line.text.length - match[1]!.length);
      declared.push(name);
    }
  }
  const { links, order, weighted } = readLinks(rows, true);
  const nodes = [...declared, ...order.filter(name => !declared.includes(name))];
  if (!nodes.length) fail('The arc diagram has no nodes; write source,target or source,target,value on each line.');
  if (nodes.length > DIAGRAM_MAX_FAMILY_NODES) fail(`The diagram has more than ${DIAGRAM_MAX_FAMILY_NODES} nodes.`, undefined, undefined, 'diagram-limit');
  return { family: 'arc', nodes, links, weighted };
}

/** `"Parent"` and indented `"Leaf": 12` lines, as Mermaid's treemap writes them; the quotes are optional. */
function readCirclePack(lines: Line[]): CirclePackModel {
  const roots: CirclePackNode[] = [], stack: { indent: number; node: CirclePackNode; line: Line }[] = [];
  let count = 0;
  for (const line of lines) {
    let name: string, rest: string;
    if (line.text.startsWith('"')) {
      const end = line.text.indexOf('"', 1);
      if (end < 0) fail('A quoted name is not closed with ".', line.line, 1);
      name = line.text.slice(1, end).trim();
      rest = line.text.slice(end + 1).trim();
    } else {
      const colon = line.text.lastIndexOf(':');
      name = (colon < 0 ? line.text : line.text.slice(0, colon)).trim();
      rest = colon < 0 ? '' : line.text.slice(colon).trim();
    }
    if (!name) fail('A circle has no name.', line.line, 1);
    let value = 0;
    if (rest) {
      if (!rest.startsWith(':')) fail(`Write a value after a colon: "${name}": 12.`, line.line, line.text.length - rest.length + 1);
      value = numberOf({ value: rest.slice(1).trim(), column: line.text.length - rest.length + 2 }, line, 'The value', true);
    }
    while (stack.length && stack.at(-1)!.indent >= line.indent) {
      const closed = stack.pop()!;
      if (!closed.node.children.length && !closed.node.value) fail(`${JSON.stringify(closed.node.name)} has neither a value nor indented circles inside it.`, closed.line.line, 1);
    }
    const parent = stack.at(-1);
    if (parent?.node.value) fail(`${JSON.stringify(parent.node.name)} has a value, so it cannot hold circles; give the value to the circles inside it.`, line.line, 1);
    if (stack.length >= DIAGRAM_MAX_NESTING) fail(`The circles nest more than ${DIAGRAM_MAX_NESTING} levels deep.`, line.line, 1, 'diagram-limit');
    const node: CirclePackNode = { name, value, children: [] };
    (parent ? parent.node.children : roots).push(node);
    stack.push({ indent: line.indent, node, line });
    if (++count > DIAGRAM_MAX_FAMILY_NODES) fail(`The circle packing has more than ${DIAGRAM_MAX_FAMILY_NODES} circles.`, line.line, 1, 'diagram-limit');
  }
  for (const open of stack) if (!open.node.children.length && !open.node.value) fail(`${JSON.stringify(open.node.name)} has neither a value nor indented circles inside it.`, open.line.line, 1);
  if (!roots.length) fail('The circle packing has no circles; write "Name": value on each line, indented under its group.');
  const total = (node: CirclePackNode): number => {
    if (node.children.length) node.value = node.children.reduce((sum, child) => sum + total(child), 0);
    return node.value;
  };
  roots.forEach(total);
  return { family: 'circlepack', roots };
}

/** `label,column,row` or `label,column,row,value` rows; columns and rows count from 1 at the top left. */
function readTilemap(lines: Line[]): TilemapModel {
  const tiles: Tile[] = [], cells = new Map<string, string>();
  for (const line of lines) {
    const row = fields(line);
    if (row.length < 3 || row.length > 4) fail('A tile is written label,column,row or label,column,row,value.', line.line, 1);
    const label = nameOf(row[0], line, 'The tile');
    const grid = (field: { value: string; column: number }, what: string) => {
      const number = numberOf(field, line, `The ${what}`, true);
      if (!Number.isInteger(number) || number > DIAGRAM_MAX_TILE_GRID) fail(`The ${what} is a whole number from 1 to ${DIAGRAM_MAX_TILE_GRID}: ${JSON.stringify(field.value)}.`, line.line, field.column);
      return number;
    };
    const column = grid(row[1]!, 'column'), rowNumber = grid(row[2]!, 'row');
    const key = `${column},${rowNumber}`;
    if (cells.has(key)) fail(`The tile ${JSON.stringify(label)} is on the cell of ${JSON.stringify(cells.get(key))} (column ${column}, row ${rowNumber}).`, line.line, row[1]!.column);
    cells.set(key, label);
    const tile: Tile = { label, column, row: rowNumber };
    if (row[3] && row[3].value.trim()) { tile.value = numberOf(row[3], line, 'The value', false); tile.text = row[3].value.trim(); }
    tiles.push(tile);
    if (tiles.length > DIAGRAM_MAX_FAMILY_NODES) fail(`The tile map has more than ${DIAGRAM_MAX_FAMILY_NODES} tiles.`, line.line, 1, 'diagram-limit');
  }
  if (!tiles.length) fail('The tile map has no tiles; write label,column,row on each line.');
  return { family: 'tilemap', tiles };
}

/** Read an OPF family's source: its model, or the issue that stops it with its line and column. */
export function readFamily(source: string): { ok: true; model: FamilyModel } | { ok: false; issue: FamilyIssue } {
  if (source.length > DIAGRAM_SOURCE_LIMIT) return { ok: false, issue: { code: 'diagram-limit', message: `The diagram source is longer than ${DIAGRAM_SOURCE_LIMIT} characters.` } };
  const family = opfFamilyOf(source);
  if (!family) return { ok: false, issue: { code: 'diagram-syntax', message: `The first line names the diagram: ${OPF_DIAGRAM_FAMILIES.join(', ')}.`, line: 1, column: 1 } };
  try {
    const lines = bodyLines(source);
    const model = family === 'chord' ? readChord(lines) : family === 'arc' ? readArc(lines) : family === 'circlepack' ? readCirclePack(lines) : readTilemap(lines);
    return { ok: true, model };
  } catch (error) {
    if (error instanceof ReadError) return { ok: false, issue: error.issue };
    throw error;
  }
}

// --- drawing -------------------------------------------------------------------------------------------------------------------------

/** How the drawing measures a label: its width at `size` diagram units. */
export type FamilyMeasure = (text: string, size: number, bold: boolean) => number;

export interface FamilyDrawing {
  svg: string;
  width: number;
  height: number;
  /** The drawing's labels in reading order, for the derived alt text (every name, drawn or not). */
  labels: string[];
}

/** Node labels are drawn at pele's base size; values and secondary labels at its smaller size, inside DIAGRAM_SECONDARY_FLOOR. */
const LABEL = 16, SMALL = 13, MARGIN = 8;
/** The share of a circle's diameter a label inside it may take. */
const ROOM = 0.86;
/** The radius of a whole circle packing, in diagram units: large enough to read, small enough to fit a slide's body at the floor. */
const LEAST_RADIUS = 110, MOST_RADIUS = 200;
const SERIES = (index: number) => `var(--pele-series-${(index % 8) + 1})`;
const ROOT_STYLE = '--_bg:var(--pele-bg,#fff);--_fg:var(--pele-fg,#1f1f1f);--_m:var(--pele-muted,#6e6e6e);--_l:var(--pele-line,#1f1f1f);--_s:var(--pele-surface,#f3f3f3);--_a:var(--pele-surface-alt,#e6e6e6);--_b:var(--pele-border,#8a8a8a);--_c:var(--pele-accent,#5b7bd5);color:var(--_fg);--_fm:var(--pele-font-mono,monospace);font:16px sans-serif;letter-spacing:normal;word-spacing:normal;text-transform:none;direction:ltr;font-family:var(--pele-font,sans-serif)';
const escapeText = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (value: number) => String(Math.round(value * 100) / 100);

/** The bounds the drawing grows to hold, and the SVG document translated to start at the margin. */
class Canvas {
  x0 = Infinity; y0 = Infinity; x1 = -Infinity; y1 = -Infinity;
  parts: string[] = [];
  add(x: number, y: number, width = 0, height = 0) {
    this.x0 = Math.min(this.x0, x); this.y0 = Math.min(this.y0, y); this.x1 = Math.max(this.x1, x + width); this.y1 = Math.max(this.y1, y + height);
  }
  /** A label's box: `x` at its anchor, `baseline` its baseline (an em is about 0.8 above and 0.25 below it). */
  addText(x: number, baseline: number, width: number, size: number, anchor: 'start' | 'middle' | 'end') {
    const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
    this.add(left, baseline - size * 0.8, width, size * 1.05);
  }
  finish(family: OpfDiagramFamily, labels: string[]): FamilyDrawing {
    const width = Math.ceil(this.x1 - this.x0 + 2 * MARGIN), height = Math.ceil(this.y1 - this.y0 + 2 * MARGIN);
    const dx = MARGIN - this.x0, dy = MARGIN - this.y0;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="pele pele-${family}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="${ROOT_STYLE}" fill="var(--_fg)" role="graphics-document document" aria-roledescription="${family}"><g transform="translate(${n(dx)},${n(dy)})">${this.parts.join('')}</g></svg>`;
    return { svg, width, height, labels };
  }
}

const textTag = (x: number, y: number, text: string, attributes = '') => `<text x="${n(x)}" y="${n(y)}"${attributes}>${escapeText(text)}</text>`;

// Chord: the groups are arcs of one ring in first-seen order from the top, clockwise, each as long as the flows it takes part in; a
// ribbon joins the two groups of each row, as wide as its value at both ends, in the color of its source.
function drawChord(model: ChordModel, measure: FamilyMeasure): FamilyDrawing {
  const count = model.groups.length, index = new Map(model.groups.map((name, at) => [name, at]));
  const totals = new Array<number>(count).fill(0);
  for (const link of model.links) { totals[index.get(link.source)!]! += link.value; totals[index.get(link.target)!]! += link.value; }
  const sum = totals.reduce((a, b) => a + b, 0);
  const radius = Math.max(120, Math.min(220, 60 + count * 16)), band = Math.max(8, Math.round(radius * 0.06)), outer = radius + band;
  const gap = count > 1 ? Math.min(0.06, Math.PI * 0.3 / count) : 0, scale = (2 * Math.PI - gap * count) / sum;
  const starts: number[] = [];
  let angle = -Math.PI / 2;
  for (let at = 0; at < count; at++) { starts.push(angle); angle += totals[at]! * scale + gap; }
  // Each group's ribbons in the order of their other ends counterclockwise from it, so ribbons to the next group clockwise end there.
  const cursor = [...starts], ends = new Map<FamilyLink, { source: [number, number]; target: [number, number] }>();
  const slots: { link: FamilyLink; group: number; other: number; end: 'source' | 'target' }[] = [];
  for (const link of model.links) {
    const s = index.get(link.source)!, t = index.get(link.target)!;
    slots.push({ link, group: s, other: t, end: 'source' }, { link, group: t, other: s, end: 'target' });
  }
  slots.sort((a, b) => a.group - b.group || ((a.group - a.other + count) % count) - ((b.group - b.other + count) % count) || (a.end === 'source' ? -1 : 1));
  for (const slot of slots) {
    const from = cursor[slot.group]!, to = from + slot.link.value * scale;
    cursor[slot.group] = to;
    const entry = ends.get(slot.link) ?? { source: [0, 0], target: [0, 0] };
    entry[slot.end] = [from, to];
    ends.set(slot.link, entry);
  }
  const at = (r: number, a: number) => `${n(r * Math.cos(a))},${n(r * Math.sin(a))}`;
  const arc = (r: number, a0: number, a1: number, sweep = 1) => `A${n(r)},${n(r)} 0 ${Math.abs(a1 - a0) > Math.PI ? 1 : 0} ${sweep} ${at(r, sweep ? a1 : a0)}`;
  const canvas = new Canvas();
  canvas.add(-outer, -outer, 2 * outer, 2 * outer);
  const inner = radius - 1;
  const ribbons = model.links.map(link => {
    const { source: [s0, s1], target: [t0, t1] } = ends.get(link)!;
    const d = `M${at(inner, s0)}${arc(inner, s0, s1)}Q0,0 ${at(inner, t0)}${arc(inner, t0, t1)}Q0,0 ${at(inner, s0)}Z`;
    return `<path class="pele-chord-ribbon" data-id="${escapeText(`${link.source}->${link.target}`)}" data-from="${escapeText(link.source)}" data-to="${escapeText(link.target)}" d="${d}" fill="${SERIES(index.get(link.source)!)}" fill-opacity="0.62"><title>${escapeText(`${link.source} – ${link.target}: ${link.value}`)}</title></path>`;
  });
  canvas.parts.push(`<g class="pele-chord-ribbons">${ribbons.join('')}</g>`);
  const groups: string[] = [], labels: string[] = [];
  model.groups.forEach((name, group) => {
    const a0 = starts[group]!, a1 = a0 + totals[group]! * scale;
    const d = `M${at(outer, a0)}${arc(outer, a0, a1)}L${at(radius, a1)}${arc(radius, a0, a1, 0)}Z`;
    groups.push(`<g class="pele-node pele-chord-group" data-id="${escapeText(name)}"><path d="${d}" fill="${SERIES(group)}"/></g>`);
    const middle = (a0 + a1) / 2, cos = Math.cos(middle), sin = Math.sin(middle), r = outer + 8;
    const anchor = cos > 0.2 ? 'start' : cos < -0.2 ? 'end' : 'middle';
    const x = r * cos, baseline = r * sin + LABEL * (0.35 + 0.45 * sin), width = measure(name, LABEL, false);
    canvas.addText(x, baseline, width, LABEL, anchor);
    labels.push(`<g class="pele-label" data-id="${escapeText(name)}">${textTag(x, baseline, name, ` text-anchor="${anchor}"`)}</g>`);
  });
  canvas.parts.push(`<g class="pele-chord-groups">${groups.join('')}</g><g class="pele-labels">${labels.join('')}</g>`);
  return canvas.finish('chord', model.groups);
}

// Arc: the nodes on one line in their order, each link an arc above the line from its source to its target, as thick as its value; the
// labels are under the line, alternating over two rows when more than eight are too wide for one row in the width the drawing has.
function drawArc(model: ArcModel, measure: FamilyMeasure, maxWidth: number): FamilyDrawing {
  const count = model.nodes.length, index = new Map(model.nodes.map((name, at) => [name, at]));
  const totals = new Array<number>(count).fill(0);
  for (const link of model.links) { totals[index.get(link.source)!]! += link.value; totals[index.get(link.target)!]! += link.value; }
  const most = Math.max(1, ...totals), widest = Math.max(...model.links.map(link => link.value), 0);
  const radii = totals.map(total => 4 + 4 * Math.sqrt(total / most));
  const widths = model.nodes.map(name => measure(name, LABEL, false)), gap = 14, least = 36;
  const place = (stagger: boolean) => {
    const xs: number[] = [];
    for (let at = 0; at < count; at++) {
      if (at === 0) { xs.push(0); continue; }
      const previous = xs[at - 1]!, beside = stagger ? least : Math.max(least, (widths[at - 1]! + widths[at]!) / 2 + gap);
      const two = stagger && at >= 2 ? xs[at - 2]! + (widths[at - 2]! + widths[at]!) / 2 + gap : -Infinity;
      xs.push(Math.max(previous + beside, two));
    }
    return xs;
  };
  const span = (xs: number[]) => (xs.at(-1) ?? 0) + (widths[0]! + widths.at(-1)!) / 2 + 2 * MARGIN;
  let xs = place(false), stagger = false;
  // A second row of labels only for many nodes: a few nodes read better in one row at a smaller size.
  if (count > 8 && span(xs) > maxWidth) {
    const staggered = place(true);
    if (span(staggered) < span(xs)) { xs = staggered; stagger = true; }
  }
  const spacing = count > 1 ? Math.min(...xs.slice(1).map((x, at) => x - xs[at]!)) : least;
  const thickest = Math.max(2.5, Math.min(14, spacing * 0.35));
  const stroke = (value: number) => model.weighted && widest > 0 ? Math.max(1.5, thickest * value / widest) : 2.5;
  const canvas = new Canvas();
  const arcs = model.links.map(link => {
    const a = xs[index.get(link.source)!]!, b = xs[index.get(link.target)!]!, width = stroke(link.value);
    return { link, a, b, width, reach: Math.abs(b - a) };
  }).sort((p, q) => q.reach - p.reach);
  const paths = arcs.map(({ link, a, b, width, reach }) => {
    const r = reach / 2, left = Math.min(a, b), right = Math.max(a, b);
    canvas.add(left - width / 2, -r - width / 2, reach + width, r + width / 2);
    // A link from a node to itself is a small loop above it.
    const d = reach ? `M${n(left)},0A${n(r)},${n(r)} 0 0 1 ${n(right)},0` : `M${n(a - 6)},0A6,6 0 1 1 ${n(a + 6)},0`;
    if (!reach) canvas.add(a - 6 - width, -12 - width, 12 + 2 * width, 12 + width);
    return `<path class="pele-arc-link" data-id="${escapeText(`${link.source}->${link.target}`)}" data-from="${escapeText(link.source)}" data-to="${escapeText(link.target)}" d="${d}" fill="none" stroke="${SERIES(index.get(link.source)!)}" stroke-opacity="0.7" stroke-width="${n(width)}"><title>${escapeText(`${link.source} – ${link.target}${model.weighted ? `: ${link.value}` : ''}`)}</title></path>`;
  });
  canvas.parts.push(`<g class="pele-arc-links">${paths.join('')}</g>`);
  const largest = Math.max(...radii);
  const nodes: string[] = [], labels: string[] = [];
  model.nodes.forEach((name, at) => {
    const x = xs[at]!, r = radii[at]!;
    canvas.add(x - r, -r, 2 * r, 2 * r);
    nodes.push(`<g class="pele-node pele-arc-node" data-id="${escapeText(name)}"><circle cx="${n(x)}" cy="0" r="${n(r)}" fill="${SERIES(at)}"/></g>`);
    const baseline = largest + 6 + LABEL * 0.8 + (stagger && at % 2 ? LABEL * 1.3 : 0);
    canvas.addText(x, baseline, widths[at]!, LABEL, 'middle');
    labels.push(`<g class="pele-label" data-id="${escapeText(name)}">${textTag(x, baseline, name, ' text-anchor="middle"')}</g>`);
  });
  canvas.parts.push(`<g class="pele-arc-nodes">${nodes.join('')}</g><g class="pele-labels">${labels.join('')}</g>`);
  return canvas.finish('arc', model.nodes);
}

// --- circle packing --------------------------------------------------------------------------------------------------------------------

interface Disc { x: number; y: number; r: number }

// Sibling circles packed around the first by the front-chain method (Wang, Wang, Dai and Wang, "Visualization of large hierarchical data
// by circle packing", CHI 2006): each next circle is placed tangent to the pair of the front chain nearest the centroid; when it would
// overlap a circle of the chain, that circle replaces one end of the pair and the placement is tried again.
function placeTangent(a: Disc, b: Disc, c: Disc) {
  const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
  if (!d2) { c.x = a.x + a.r + c.r; c.y = a.y; return; }
  // c's center lies on the circles around a (radius a.r + c.r) and around b (radius b.r + c.r), to the left of a to b.
  const ra = a.r + c.r, rb = b.r + c.r, along = (d2 + ra * ra - rb * rb) / (2 * d2), across = Math.sqrt(Math.max(0, ra * ra / d2 - along * along));
  c.x = a.x + along * dx - across * dy;
  c.y = a.y + along * dy + across * dx;
}
const overlaps = (a: Disc, b: Disc) => { const reach = a.r + b.r - 1e-6, dx = b.x - a.x, dy = b.y - a.y; return reach > 0 && reach * reach > dx * dx + dy * dy; };

function packSiblings(discs: Disc[]) {
  if (!discs.length) return;
  const [first, second, third] = discs;
  first!.x = 0; first!.y = 0;
  if (!second) return;
  first!.x = -second.r; second.x = first!.r; second.y = 0;
  if (!third) return;
  placeTangent(first!, second, third);
  // The front chain as a ring: next and previous by index into `discs`.
  const next = new Map<number, number>([[0, 2], [2, 1], [1, 0]]), previous = new Map<number, number>([[0, 1], [1, 2], [2, 0]]);
  const weight = (i: number) => {
    const p = discs[i]!, q = discs[next.get(i)!]!, sum = p.r + q.r;
    const x = (p.x * q.r + q.x * p.r) / sum, y = (p.y * q.r + q.y * p.r) / sum;
    return x * x + y * y;
  };
  // b follows a on the chain, and a circle placed tangent to a then b is outside it: the next circle goes between them.
  let a = 1, b = next.get(1)!;
  for (let i = 3; i < discs.length; i++) {
    const c = discs[i]!;
    for (;;) {
      placeTangent(discs[a]!, discs[b]!, c);
      let j = next.get(b)!, k = previous.get(a)!, sj = discs[b]!.r, sk = discs[a]!.r, moved = false;
      while (j !== next.get(k)) {
        if (sj <= sk) {
          if (overlaps(discs[j]!, c)) { next.set(a, j); previous.set(j, a); b = j; moved = true; break; }
          sj += discs[j]!.r; j = next.get(j)!;
        } else {
          if (overlaps(discs[k]!, c)) { next.set(k, b); previous.set(b, k); a = k; moved = true; break; }
          sk += discs[k]!.r; k = previous.get(k)!;
        }
      }
      if (!moved) break;
    }
    next.set(a, i); previous.set(i, a); next.set(i, b); previous.set(b, i);
    // The new pair: the chain's pair whose weighted midpoint is nearest the centroid.
    let best = i, score = weight(i);
    for (let step = next.get(i)!; step !== i; step = next.get(step)!) { const s = weight(step); if (s < score) { best = step; score = s; } }
    a = best; b = next.get(best)!;
  }
}

/** The smallest circle around circles (Welzl's incremental method, with the circles in a fixed order so the drawing is the same each time). */
function enclose(discs: Disc[]): Disc {
  const inside = (e: Disc, c: Disc) => { const d = Math.hypot(c.x - e.x, c.y - e.y); return d + c.r <= e.r + 1e-6 * Math.max(1, e.r); };
  const two = (p: Disc, q: Disc): Disc => {
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d + q.r <= p.r) return { ...p };
    if (d + p.r <= q.r) return { ...q };
    const r = (d + p.r + q.r) / 2, t = (r - p.r) / d;
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, r };
  };
  const three = (p: Disc, q: Disc, s: Disc): Disc => {
    // |center - each| = r - its radius: two linear equations in x and y for each r, then the quadratic in r.
    const a1 = 2 * (q.x - p.x), b1 = 2 * (q.y - p.y), c1 = 2 * (q.r - p.r), k1 = (q.x * q.x + q.y * q.y - q.r * q.r) - (p.x * p.x + p.y * p.y - p.r * p.r);
    const a2 = 2 * (s.x - p.x), b2 = 2 * (s.y - p.y), c2 = 2 * (s.r - p.r), k2 = (s.x * s.x + s.y * s.y - s.r * s.r) - (p.x * p.x + p.y * p.y - p.r * p.r);
    const det = a1 * b2 - a2 * b1;
    const fallback = () => [two(p, q), two(p, s), two(q, s)].filter(e => inside(e, p) && inside(e, q) && inside(e, s)).sort((u, v) => u.r - v.r)[0] ?? two(two(p, q), s);
    if (Math.abs(det) < 1e-9) return fallback();
    // x = px + qx r, y = py + qy r, from a x + b y = k + c r.
    const px = (k1 * b2 - k2 * b1) / det, qx = (c1 * b2 - c2 * b1) / det, py = (a1 * k2 - a2 * k1) / det, qy = (a1 * c2 - a2 * c1) / det;
    const ux = px - p.x, uy = py - p.y;
    const A = qx * qx + qy * qy - 1, B = 2 * (ux * qx + uy * qy + p.r), C = ux * ux + uy * uy - p.r * p.r;
    let r: number;
    if (Math.abs(A) < 1e-9) r = -C / B;
    else {
      const disc = B * B - 4 * A * C;
      if (disc < 0) return fallback();
      const roots = [(-B + Math.sqrt(disc)) / (2 * A), (-B - Math.sqrt(disc)) / (2 * A)].filter(root => root >= Math.max(p.r, q.r, s.r) - 1e-9);
      if (!roots.length) return fallback();
      r = Math.min(...roots);
    }
    const e = { x: px + qx * r, y: py + qy * r, r };
    return inside(e, p) && inside(e, q) && inside(e, s) ? e : fallback();
  };
  let e: Disc = { ...discs[0]! };
  for (let i = 1; i < discs.length; i++) {
    if (inside(e, discs[i]!)) continue;
    e = { ...discs[i]! };
    for (let j = 0; j < i; j++) {
      if (inside(e, discs[j]!)) continue;
      e = two(discs[i]!, discs[j]!);
      for (let k = 0; k < j; k++) if (!inside(e, discs[k]!)) e = three(discs[i]!, discs[j]!, discs[k]!);
    }
  }
  return e;
}

interface Placed { node: CirclePackNode; x: number; y: number; r: number; depth: number; color: number; children: Placed[] }

// Circle packing: each leaf a circle whose area is its value, siblings packed around the largest, each group the smallest circle around
// its own. Groups at the first level are labeled outside their circle, deeper groups inside at the top; a leaf's label and value are
// drawn inside it when they fit.
function drawCirclePack(model: CirclePackModel, measure: FamilyMeasure): FamilyDrawing {
  const PAD = 4;
  const root: CirclePackNode = model.roots.length === 1 ? model.roots[0]! : { name: '', value: model.roots.reduce((sum, node) => sum + node.value, 0), children: model.roots };
  const implicit = model.roots.length !== 1;
  const leaves: CirclePackNode[] = [];
  const collect = (node: CirclePackNode) => { if (node.children.length) node.children.forEach(collect); else leaves.push(node); };
  collect(root);
  // The scale (radius per square root of value) at which most leaf labels fit inside their circles, within a readable drawing.
  const needs = leaves.map(leaf => (measure(leaf.name, LABEL, false) / (2 * ROOM) + 2) / Math.sqrt(leaf.value)).sort((a, b) => a - b);
  let k = needs[Math.min(needs.length - 1, Math.floor(needs.length * 0.9))] ?? 1;
  const totalRadius = (scale: number) => scale * Math.sqrt(root.value / 0.55);
  k = Math.max(k, LEAST_RADIUS / totalRadius(1), 14 / Math.sqrt(Math.min(...leaves.map(leaf => leaf.value))));
  k = Math.min(k, MOST_RADIUS / totalRadius(1));
  // Every leaf at least a few units across, so a small value is still a visible circle.
  const leafRadius = (value: number) => Math.max(3, k * Math.sqrt(value));
  const layout = (node: CirclePackNode, depth: number): { placed: Placed; r: number } => {
    if (!node.children.length) { const r = leafRadius(node.value); return { placed: { node, x: 0, y: 0, r, depth, color: 0, children: [] }, r }; }
    const children = node.children.map(child => layout(child, depth + 1));
    const order = children.map((child, at) => ({ child, at })).sort((p, q) => q.child.r - p.child.r || p.at - q.at);
    const discs = order.map(({ child }) => ({ x: 0, y: 0, r: child.r + PAD }));
    packSiblings(discs);
    const around = enclose(discs);
    order.forEach(({ child }, at) => { child.placed.x = discs[at]!.x - around.x; child.placed.y = discs[at]!.y - around.y; });
    return { placed: { node, x: 0, y: 0, r: around.r, depth, color: 0, children: children.map(child => child.placed) }, r: around.r };
  };
  // Padding and grouping make the packing larger than the estimate: lay it out again at a scale that brings it inside the bounds.
  let top = layout(root, 0).placed;
  for (let attempt = 0; attempt < 4 && (top.r > MOST_RADIUS * 1.01 || top.r < LEAST_RADIUS * 0.99); attempt++) {
    k *= (top.r > MOST_RADIUS ? MOST_RADIUS : LEAST_RADIUS) / top.r;
    top = layout(root, 0).placed;
  }
  // Absolute positions, and the color of each circle: its first-level group's series (leaves at the first level take the first).
  const all: Placed[] = [];
  let groups = 0;
  const absolute = (placed: Placed, x: number, y: number, color: number) => {
    placed.x += x; placed.y += y;
    if (placed.depth === 1 && placed.children.length) color = groups++;
    placed.color = color;
    all.push(placed);
    for (const child of placed.children) absolute(child, placed.x, placed.y, color);
  };
  absolute(top, 0, 0, 0);
  const canvas = new Canvas();
  const circles: string[] = [], outside: string[] = [];
  for (const placed of all) {
    if (placed === top && implicit) continue;
    canvas.add(placed.x - placed.r, placed.y - placed.r, 2 * placed.r, 2 * placed.r);
    const id = escapeText(placed.node.name);
    if (placed.children.length) {
      const fill = placed.depth === 0 ? 'var(--_s)' : SERIES(placed.color);
      circles.push(`<g class="pele-node pele-circlepack-group${placed.depth === 0 ? ' pele-circlepack-root' : ''}" data-id="${id}"><circle cx="${n(placed.x)}" cy="${n(placed.y)}" r="${n(placed.r)}" fill="${fill}"${placed.depth === 0 ? '' : ' fill-opacity="0.12"'}/></g>`);
      const width = measure(placed.node.name, placed.depth <= 1 ? LABEL : SMALL, placed.depth <= 1);
      if (placed.depth === 0) {
        // The drawn root: its label above it.
        const baseline = placed.y - placed.r - 8;
        canvas.addText(placed.x, baseline, width, LABEL, 'middle');
        outside.push(`<g class="pele-label" data-id="${id}">${textTag(placed.x, baseline, placed.node.name, ' text-anchor="middle" font-weight="bold" fill="var(--_m)"')}</g>`);
      } else if (placed.depth === 1) {
        // A first-level group: its label outside its circle, away from the center of the whole drawing.
        const dx = placed.x - top.x, dy = placed.y - top.y, length = Math.hypot(dx, dy);
        const [ux, uy] = length > 1e-6 ? [dx / length, dy / length] : [0, -1];
        const reach = placed.r + 6, x = placed.x + ux * reach, y = placed.y + uy * reach;
        const anchor = ux > 0.35 ? 'start' : ux < -0.35 ? 'end' : 'middle';
        const baseline = y + LABEL * (0.35 + 0.45 * uy);
        canvas.addText(x, baseline, width, LABEL, anchor);
        outside.push(`<g class="pele-label" data-id="${id}">${textTag(x, baseline, placed.node.name, ` text-anchor="${anchor}" font-weight="bold" fill="${SERIES(placed.color)}"`)}</g>`);
      } else if (width + 8 <= placed.r * 1.4) {
        outside.push(`<g class="pele-label" data-id="${id}">${textTag(placed.x, placed.y - placed.r + SMALL * 1.1, placed.node.name, ` text-anchor="middle" font-size="${SMALL}" fill="var(--_m)"`)}</g>`);
      }
      continue;
    }
    // A leaf: its label and its value inside when they fit (the alt text names every leaf).
    const fill = SERIES(placed.color), text = `contrast-color(${fill})`;
    const label = measure(placed.node.name, LABEL, false), valueText = formatValue(placed.node.value), value = measure(valueText, SMALL, false);
    let inner = '';
    const room = placed.r * 2 * ROOM;
    if (label <= room && placed.r * 2 >= LABEL * 1.3) {
      const both = value <= room && placed.r * 2 >= (LABEL + SMALL) * 1.25;
      const baseline = placed.y + (both ? -0.1 * LABEL : 0.35 * LABEL);
      inner = textTag(placed.x, baseline, placed.node.name, ` text-anchor="middle" fill="${text}"`);
      if (both) inner += textTag(placed.x, baseline + SMALL * 1.15, valueText, ` class="pele-value" text-anchor="middle" font-size="${SMALL}" fill="${text}"`);
    }
    circles.push(`<g class="pele-node pele-circlepack-leaf" data-id="${id}"><circle cx="${n(placed.x)}" cy="${n(placed.y)}" r="${n(placed.r)}" fill="${fill}"/>${inner}</g>`);
  }
  canvas.parts.push(`<g class="pele-circlepack-circles">${circles.join('')}</g><g class="pele-labels">${outside.join('')}</g>`);
  const names: string[] = [];
  const name = (node: CirclePackNode) => { if (node.name) names.push(node.name); node.children.forEach(name); };
  name(root);
  return canvas.finish('circlepack', names);
}

/** A value as the drawing writes it: at most three significant decimals, no exponent for ordinary sizes. */
function formatValue(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toPrecision(Math.max(3, String(Math.trunc(Math.abs(value))).length))));
}

// Tile map: one square per tile at its column and row, its label inside; with values the tiles are shaded from the surface (the lowest)
// to the first series color (the highest), with the value as written under the label.
function drawTilemap(model: TilemapModel, measure: FamilyMeasure): FamilyDrawing {
  const valued = model.tiles.filter(tile => tile.value !== undefined);
  const low = Math.min(...valued.map(tile => tile.value!)), high = Math.max(...valued.map(tile => tile.value!));
  const widest = Math.max(...model.tiles.map(tile => Math.max(measure(tile.label, LABEL, true), tile.text ? measure(tile.text, SMALL, false) : 0)));
  const size = Math.max(valued.length ? 52 : 44, Math.ceil(widest + 14)), gap = 4;
  const canvas = new Canvas();
  const parts = model.tiles.map(tile => {
    const x = (tile.column - 1) * (size + gap), y = (tile.row - 1) * (size + gap);
    canvas.add(x, y, size, size);
    let fill = 'var(--_s)', stroke = ' stroke="var(--_b)"', text = 'var(--_fg)';
    if (tile.value !== undefined) {
      const share = high > low ? 0.12 + 0.88 * (tile.value - low) / (high - low) : 0.6;
      fill = `color-mix(in srgb, var(--pele-series-1) ${Math.round(share * 100)}%, var(--_bg))`;
      stroke = '';
      text = `contrast-color(${fill})`;
    }
    const center = x + size / 2, middle = y + size / 2;
    let inner = textTag(center, tile.text ? middle - 1 : middle + 0.35 * LABEL, tile.label, ` text-anchor="middle" font-weight="bold" fill="${text}"`);
    if (tile.text) inner += textTag(center, middle - 1 + SMALL * 1.2, tile.text, ` class="pele-value" text-anchor="middle" font-size="${SMALL}" fill="${text}"`);
    return `<g class="pele-node pele-tile" data-id="${escapeText(tile.label)}"><rect x="${n(x)}" y="${n(y)}" width="${n(size)}" height="${n(size)}" rx="3" fill="${fill}"${stroke}/>${inner}</g>`;
  });
  canvas.parts.push(`<g class="pele-tiles">${parts.join('')}</g>`);
  return canvas.finish('tilemap', model.tiles.map(tile => tile.label));
}

/** Lay an OPF family out at pele's base size for a width of `maxWidth` diagram units, in pele's SVG dialect. */
export function drawFamily(model: FamilyModel, options: { measure: FamilyMeasure; maxWidth: number }): FamilyDrawing {
  if (model.family === 'chord') return drawChord(model, options.measure);
  if (model.family === 'arc') return drawArc(model, options.measure, options.maxWidth);
  if (model.family === 'circlepack') return drawCirclePack(model, options.measure);
  return drawTilemap(model, options.measure);
}
