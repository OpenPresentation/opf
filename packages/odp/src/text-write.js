// Text: the lines OPF drew, put back together as paragraphs that LibreOffice wraps itself, with their first line on the
// baseline OPF drew it on. A line that OPF broke early (a balanced heading) keeps its break.
import { cm, color, element, escapeXml, percent, pt } from './odf.js';
import { descendants, textOf } from './svg-tree.js';

const GENERIC = new Set(['sans-serif', 'serif', 'monospace', 'cursive', 'fantasy', 'system-ui']);
export const familiesOf = (value) => String(value ?? '').split(',').map((name) => name.trim().replace(/^['"]|['"]$/g, '')).filter((name) => name && !GENERIC.has(name));

/** Every drawn piece of text under a node, in order: its characters, look and line. */
function pieces(node) {
  const out = [];
  const visit = (current, state) => {
    if (current.name === '#text') { if (current.text) out.push({ ...state, text: current.text }); return; }
    if (current.name === 'title' || current.name === 'desc') return;
    const a = current.attributes, next = { ...state };
    if (current.name === 'a') next.link = a.href;
    if (current.name === 'text') Object.assign(next, { source: current, x: Number(a.x ?? 0), y: Number(a.y ?? 0), lineY: Number(a.y ?? 0) });
    if (current.name === 'tspan') {
      if (a.x !== undefined) next.x = Number(a.x);
      if (a.y !== undefined) next.y = Number(a.y);
      if (a.dy !== undefined) next.y += Number(a.dy);
    }
    if (current.style) {
      const size = Number(current.style['font-size'] ?? 16);
      Object.assign(next, {
        size, families: familiesOf(current.style['font-family']), weight: current.style['font-weight'] === 'bold' ? 700 : Number(current.style['font-weight'] ?? 400) || 400,
        italic: current.style['font-style'] === 'italic', color: color(current.style.fill), opacity: current.opacity * Number(current.style['fill-opacity'] ?? 1),
        decoration: current.style['text-decoration'] ?? '', spacing: Number(current.style['letter-spacing'] ?? 0) || 0, anchor: current.style['text-anchor'] ?? 'start', direction: current.style.direction,
      });
    }
    for (const child of current.children) visit(child, next);
  };
  visit(node, {});
  return out;
}

const lineOffsets = (text) => {
  const a = text.attributes, value = (...keys) => { for (const key of keys) if (a[key] !== undefined) return Number(a[key]); return undefined; };
  return { boundary: a['data-opf-line-boundary'], start: value('data-opf-source-start', 'data-opf-text-start'), end: value('data-opf-source-end', 'data-opf-text-end'), next: value('data-opf-source-next-start', 'data-opf-text-next-start') };
};

// The marks the renderer puts around right-to-left text; a paragraph's own writing direction says the same in the file.
const ISOLATES = /[\u2066-\u2069]/g;

/** The drawn lines under a node: `{ y, x, anchor, runs, width }`, runs that share a baseline on one line. */
export function linesOf(node, fonts) {
  const lines = [];
  const scale = scaleOf(node.matrix);
  for (const piece of pieces(node)) {
    if (/\u2067/.test(piece.text)) piece.direction = 'rtl';
    piece.text = piece.text.replace(ISOLATES, '');
    if (!piece.text) piece.text = '';
    const last = lines[lines.length - 1], offsets = lineOffsets(piece.source);
    if (!last || Math.abs(last.y - piece.lineY) > 0.6) lines.push({ y: piece.lineY, x: piece.x, anchor: piece.anchor, direction: piece.direction, runs: [piece], ...offsets, textLength: Number(piece.source.attributes.textLength) || undefined });
    else { last.runs.push(piece); last.end = offsets.end ?? last.end; last.next = offsets.next ?? last.next; last.boundary = offsets.boundary ?? last.boundary; last.textLength = undefined; }
  }
  for (const line of lines) {
    // Drawn with its anchor worked out already: the anchor is the point the line is set on.
    const a = line.runs[0].source.attributes;
    if (a['data-opf-anchor']) { line.anchor = a['data-opf-anchor']; line.x = Number(a['data-opf-anchor-x']); }
    line.width = line.textLength ?? (fonts ? line.runs.reduce((sum, run) => sum + measure(run.text.trimEnd() || run.text, run, fonts), 0) : undefined);
    if (scale !== 1) {
      for (const key of ['x', 'y', 'width']) if (line[key] !== undefined) line[key] *= scale;
      for (const run of line.runs) for (const key of ['x', 'y', 'size', 'spacing']) run[key] *= scale;
    }
  }
  return lines;
}
/** How much larger a matrix draws; a frame's own matrix then only moves and turns it. */
export const scaleOf = (matrix) => { const scale = matrix ? Math.sqrt(Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2])) : 1; return Math.abs(scale - 1) < 1e-6 || !scale ? 1 : scale; };
export const unscaled = (matrix) => { const scale = scaleOf(matrix); return scale === 1 ? matrix : [matrix[0] / scale, matrix[1] / scale, matrix[2] / scale, matrix[3] / scale, matrix[4], matrix[5]]; };

/** Which edge the lines of a text share, for text drawn piece by piece from the left: `start`, `middle` or `end`. */
export function anchorOf(lines, box, fallback = 'start') {
  if (lines.some((line) => line.anchor !== 'start' || line.width === undefined)) return undefined;
  const spread = (values) => Math.max(...values) - Math.min(...values), edge = (line, part) => line.x + line.width * part;
  if (box) {
    const line = lines.reduce((a, b) => (b.width < a.width ? b : a)), gaps = { start: Math.abs(line.x - box.x), middle: Math.abs(edge(line, 0.5) - box.x - box.width / 2), end: Math.abs(edge(line, 1) - box.x - box.width) };
    const nearest = Object.entries(gaps).reduce((a, b) => (b[1] < a[1] - 1 ? b : a));
    // Text set in from its box (beside an icon) touches neither edge nor the middle.
    if (nearest[1] <= 3) return nearest[0];
  }
  if (lines.length > 1) {
    const spreads = [['start', spread(lines.map((line) => line.x))], ['middle', spread(lines.map((line) => edge(line, 0.5)))], ['end', spread(lines.map((line) => edge(line, 1)))]];
    if (spreads[0][1] > 6) return spreads.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
    if (spreads.every(([, value]) => value > 1 || value === spreads[0][1])) return 'start';
  }
  return fallback;
}
function measure(text, run, fonts) {
  try {
    return fonts.textMeasurement.measure(text, run.size, { fontFamily: run.families[0], fontWeight: run.weight, italic: run.italic }) + run.spacing * [...text].length;
  } catch { return undefined; }
}

/**
 * Lines as paragraphs: `[{ lines, runs }]`. `source` is the text as authored, for lines whose break the drawing does not
 * name; `width` the room they were wrapped in.
 */
export function paragraphsOf(lines, { source, width, fonts }) {
  const paragraphs = [];
  let open;
  lines.forEach((line, i) => {
    if (!open) paragraphs.push(open = { lines: [], runs: [] });
    open.lines.push(line);
    open.runs.push(...line.runs.map((run) => ({ ...run, shift: line.y - run.y })));
    const next = lines[i + 1];
    if (!next) return;
    const gap = source !== undefined && line.end !== undefined && next.start !== undefined && next.start >= line.end ? source.slice(line.end, next.start) : '';
    if (line.boundary === 'hard' || (line.boundary !== 'soft' && (gap.includes('\n') || (line.boundary === undefined && gap === '' && source === undefined)))) { open = undefined; return; }
    const last = open.runs[open.runs.length - 1], first = next.runs[0];
    const spaced = /\s$/.test(last.text) || /^\s/.test(first.text);
    if (!spaced && /\s/.test(gap)) last.text += ' ';
    // The next word would have fitted here: OPF broke the line on purpose, and so does the file.
    const word = /^\s*\S+/.exec(next.runs.map((run) => run.text).join(''))?.[0].trimStart() ?? '';
    const added = fonts && line.width !== undefined ? measure((spaced || /\s/.test(gap) ? '' : ' ') + word, first, fonts) : undefined;
    if (added !== undefined && width !== undefined && line.width + added < width + slack(width) && word) open.runs.push({ ...last, text: '\n' });
  });
  return paragraphs;
}
/** LibreOffice's own rounding of glyph widths: a line that fills its box is not broken one word earlier. */
export const slack = (width) => Math.max(1.5, width * 0.004);

// ── Font heights ─────────────────────────────────────────────────────────────────────────────────────
const FALLBACK_METRICS = { ascent: 0.95, descent: 0.25 };
const metricsCache = new WeakMap();
/** A face's ascent and descent over its size, from its `hhea` table: what LibreOffice stacks lines by. */
function metricsOf(run, fonts) {
  if (!fonts?.embeddedFonts) return FALLBACK_METRICS;
  let known = metricsCache.get(fonts);
  if (!known) metricsCache.set(fonts, known = new Map());
  const key = `${run.families[0]}/${run.weight}/${run.italic}`;
  if (known.has(key)) return known.get(key);
  let faces = fonts.embeddedFonts.filter((face) => face.family === run.families[0]);
  // The faces of other scripts are not embedded by default (they are large); the handle still has them.
  if (!faces.length) faces = fonts.registry?.selectEmbeddedFonts?.((face) => face.family === run.families[0])?.filter((face) => face.family === run.families[0]) ?? [];
  const distance = (face) => Math.abs((face.weight ?? 400) - run.weight) + (Boolean(face.italic) === run.italic ? 0 : 1000);
  const face = faces.sort((a, b) => distance(a) - distance(b))[0];
  const found = (face && faceMetrics(face.dataUrl)) ?? FALLBACK_METRICS;
  if (found !== FALLBACK_METRICS) known.set(key, found);
  return found;
}
function faceMetrics(dataUrl) {
  const start = String(dataUrl ?? '').indexOf('base64,') + 7;
  if (start < 7) return undefined;
  const read = (offset, length) => {
    const from = Math.floor(offset / 3) * 4, text = atob(dataUrl.slice(start + from, start + from + Math.ceil((length + 3) / 3) * 4)), skip = offset % 3;
    return new DataView(Uint8Array.from({ length: Math.max(0, Math.min(length, text.length - skip)) }, (_, i) => text.charCodeAt(i + skip)).buffer);
  };
  try {
    const count = read(0, 12).getUint16(4), directory = read(12, count * 16), tables = {};
    for (let i = 0; i < count; i++) tables[String.fromCharCode(...[0, 1, 2, 3].map((k) => directory.getUint8(i * 16 + k)))] = directory.getUint32(i * 16 + 8);
    const unit = read(tables.head, 20).getUint16(18), hhea = read(tables.hhea, 8), ascent = hhea.getInt16(4) / unit, descent = -hhea.getInt16(6) / unit;
    return ascent > 0 && ascent < 3 && descent >= 0 && descent < 3 ? { ascent, descent } : undefined;
  } catch { return undefined; }
}

/** The tallest ascent and descent of a line's runs, in pixels. */
function heights(runs, fonts) {
  let ascent = 0, descent = 0;
  for (const run of runs) { const metrics = metricsOf(run, fonts); ascent = Math.max(ascent, metrics.ascent * run.size); descent = Math.max(descent, metrics.descent * run.size); }
  return { ascent, descent, height: ascent + descent };
}
/**
 * Where LibreOffice puts a line's baseline in its share of the paragraph, for proportional spacing `p` (measured in 24.2):
 * under 100% a line keeps four fifths of its height above the baseline, over 100% the room is added above.
 */
const above = ({ ascent, height }, p) => (p < 1 ? 0.8 * height * p : ascent + height * (p - 1));

/**
 * Paragraphs with the spacing that puts every line where OPF drew it: `{ top, bottom, paragraphs }`, each paragraph with
 * `spacing` (line height over the font's own) and `before` (space above it, pixels).
 */
export function stack(paragraphs, fonts, pitch = 1.22) {
  let top, cursor = 0;
  for (const paragraph of paragraphs) {
    const { lines } = paragraph, first = heights(lines[0].runs, fonts), size = Math.max(...lines[0].runs.map((run) => run.size));
    const step = lines.length > 1 ? (lines[lines.length - 1].y - lines[0].y) / (lines.length - 1) : pitch * size;
    paragraph.spacing = Math.round(Math.min(Math.max(step / first.height, 0.5), 3) * 100) / 100;
    const start = lines[0].y - above(first, paragraph.spacing);
    if (top === undefined) { top = start; paragraph.before = 0; }
    else if (start - cursor < 0) { paragraph.before = 0; paragraph.squeezed = true; }
    else paragraph.before = start - cursor;
    cursor = lines[lines.length - 1].y + first.height * paragraph.spacing - above(first, paragraph.spacing);
  }
  return { top, bottom: cursor };
}

// ── Writing ──────────────────────────────────────────────────────────────────────────────────────────
/** A run's text with OpenDocument's own elements for repeated spaces, tabs and line breaks. */
const characters = (text, afterSpace) => escapeXml(text).replace(/ {2,}/g, (spaces) => ` <text:s text:c="${spaces.length - 1}"/>`).replace(/^ /, afterSpace ? '<text:s/>' : ' ').replaceAll('\t', '<text:tab/>').replaceAll('\n', '<text:line-break/>');

export function textProperties(run, styles) {
  const family = styles.font(run.families[0]), other = styles.font(run.families[1]) ?? family, weight = String(run.weight), slant = run.italic ? 'italic' : undefined, size = pt(run.size);
  return {
    'style:font-name': family, 'fo:font-size': size, 'fo:font-weight': weight, 'fo:font-style': slant, 'fo:color': run.color ?? '#000000',
    'loext:opacity': run.opacity < 0.995 ? percent(run.opacity) : undefined,
    'fo:letter-spacing': run.spacing ? pt(run.spacing) : undefined,
    'style:text-underline-style': /underline/.test(run.decoration) ? 'solid' : undefined, 'style:text-underline-color': /underline/.test(run.decoration) ? 'font-color' : undefined,
    'style:text-line-through-style': /line-through/.test(run.decoration) ? 'solid' : undefined,
    'style:text-position': run.shift && Math.abs(run.shift) > 0.5 ? `${Math.round(run.shift / run.size * 100)}% 100%` : undefined,
    'style:font-name-asian': other, 'style:font-size-asian': size, 'style:font-weight-asian': weight, 'style:font-style-asian': slant,
    'style:font-name-complex': other, 'style:font-size-complex': size, 'style:font-weight-complex': weight, 'style:font-style-complex': slant,
  };
}

const ALIGN = { start: 'start', middle: 'center', end: 'end' };
/** One paragraph as `<text:p>`; `link(href)` gives a link's target in the file. */
export function paragraphXml(paragraph, { styles, link, align, indent }) {
  const own = align ?? ALIGN[paragraph.lines[0].anchor] ?? 'start', base = textProperties(paragraph.runs[0], styles), direction = paragraph.lines[0].direction === 'rtl';
  const name = styles.style('P', 'paragraph', {
    paragraph: {
      'fo:text-align': direction ? { start: 'left', end: 'right' }[own] ?? own : own, 'fo:line-height': percent(paragraph.spacing), 'fo:margin-top': cm(paragraph.before ?? 0), 'fo:margin-bottom': '0cm',
      'fo:margin-left': indent ? cm(indent) : undefined, 'fo:text-indent': indent ? '0cm' : undefined, 'style:writing-mode': direction ? 'rl-tb' : undefined,
    },
    text: base,
  });
  const merged = [];
  for (const run of paragraph.runs) {
    const look = JSON.stringify(textProperties(run, styles)), last = merged[merged.length - 1];
    if (last && last.look === look && last.link === run.link) last.text += run.text;
    else merged.push({ look, link: run.link, text: run.text, run });
  }
  const last = merged[merged.length - 1];
  if (last) last.text = last.text.replace(/ +$/, '');
  const same = JSON.stringify(base);
  let spaced = true;
  return element('text:p', { 'text:style-name': name }, merged.map(({ look, link: href, text, run }) => {
    const target = href && link(href), written = characters(text, spaced);
    spaced = /\s$/.test(text);
    // The link goes inside the run's span: LibreOffice drops the text of a span inside a link.
    const body = target ? element('text:a', { 'xlink:type': 'simple', 'xlink:href': target }, written) : written;
    return look === same && !target ? body : element('text:span', { 'text:style-name': styles.style('T', 'text', { text: textProperties(run, styles) }) }, body);
  }).join(''));
}

/** True for a group that draws text and nothing else. */
export function isTextOnly(node) {
  let text = false;
  for (const child of descendants(node)) {
    if (child.name === 'text') text = true;
    else if (!['#text', 'tspan', 'a', 'g', 'title', 'desc'].includes(child.name)) return false;
    if (child.attributes['clip-path'] || child.attributes.mask || child.attributes.filter) return false;
  }
  return text;
}
export const hasInk = (node) => textOf(node).trim() !== '';
