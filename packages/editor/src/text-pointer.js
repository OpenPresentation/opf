import {textInputMap} from './text-input.js';

// Pointer -> caret mapping for the plain-text inline input.
//
// The user clicks the canonical SVG glyphs; the native textarea supplies the caret. Offsets are resolved from the SVG
// text geometry (each rendered line carries its exact source range in `data-opf-source-start/end` or
// `data-opf-text-start/end`) and converted to textarea offsets with `textInputMap`, so CRLF sources, tabs, collapsed
// whitespace at wraps and direction marks all resolve to the input value's offsets, never to a glyph index. A line
// whose text does not match its traced source range falls back to a hidden mirror of the positioned textarea.
const SEGMENTER = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, {granularity: 'grapheme'}) : null;
const STRONG_RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u;
const STRONG_LTR = /[\p{L}\p{N}]/u;
// The direction marks the renderer writes into right-to-left text (embeddings, and isolates before 0.39.2): no width, no source character.
const MARK = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;
const graphemes = (text) => SEGMENTER ? [...SEGMENTER.segment(text)].map((part) => ({index: part.index, text: part.segment})) : [...text].map((char, i, all) => ({index: all.slice(0, i).join('').length, text: char}));

const numeric = (node, ...names) => {
  for (const name of names) {
    const value = node.getAttribute(name);
    if (value !== null && value !== '' && Number.isFinite(Number(value))) return Number(value);
  }
  return null;
};

const rangeOf = (node) => {
  const start = numeric(node, 'data-opf-source-start', 'data-opf-text-start'), end = numeric(node, 'data-opf-source-end', 'data-opf-text-end');
  return start === null || end === null || end < start ? null : {node, start, end};
};

/**
 * Rendered text lines of a target with their source ranges, in document order. A line is a traced `text` element; its
 * segments are the traced `tspan`s inside it (tabs, script or direction runs) or the element itself.
 */
export function traceLines(target, path) {
  const lines = [];
  // A target, or the list of groups a path draws (both parts of a split "Topic: qualifier" title, LH-76).
  for (const node of [target].flat().filter(Boolean).flatMap((root) => [...root.querySelectorAll('text')])) {
    const own = node.getAttribute('data-opf-path');
    if (own !== null && own !== path) continue;
    const line = rangeOf(node);
    if (!line) continue;
    const nested = [...node.querySelectorAll('tspan')].map(rangeOf).filter(Boolean);
    lines.push({node, start: line.start, end: line.end, segments: nested.length ? nested : [line]});
  }
  return lines;
}

/** Source offset of every UTF-16 index of a rendered line, or null when the line is not its traced source slice. */
export function alignLine(text, source, start, end) {
  const slice = source.slice(start, end), positions = [];
  let at = 0;
  for (let i = 0; i < text.length; i++) {
    if (slice[at] === text[i]) { positions.push(start + at); at++; }
    else if (MARK.test(text[i])) positions.push(start + at);
    else return null;
  }
  return at === slice.length ? positions : null;
}

/**
 * How a traced rich-text node maps to its source: `sourceAt(index)` for a UTF-16 index of its text, `indexAt(offset)` for a source offset.
 * The direction marks of right-to-left text count in the node, not in the source. Text that is not its traced source slice (a quote's
 * drawn quotation marks) counts one to one from its start.
 */
export function richNodeMap(node, source) {
  const text = node.textContent, start = Number(node.dataset.opfTextStart), end = Number(node.dataset.opfTextEnd);
  const positions = alignLine(text, source, start, end);
  if (!positions) return {sourceAt: index => start + index, indexAt: offset => Math.max(0, Math.min(text.length, offset - start)), marked: () => false};
  return {
    sourceAt: index => positions[index] ?? end,
    // The character at the offset, not the marks before it.
    indexAt: offset => { const index = positions.findLastIndex(position => position === offset); return index >= 0 ? index : offset < start ? 0 : text.length; },
    marked: index => MARK.test(text[index]),
  };
}

function isRtl(win, node, segment) {
  if (STRONG_RTL.test(segment)) return true;
  if (STRONG_LTR.test(segment)) return false;
  return win.getComputedStyle(node).direction === 'rtl';
}

/** Caret boundaries of one traced line: `{offset, x}` in client pixels, offsets in source coordinates. */
function lineBoundaries(doc, win, line, source) {
  const result = [], range = doc.createRange();
  for (const segment of line.segments) {
    const {node} = segment, text = node.textContent, positions = alignLine(text, source, segment.start, segment.end);
    if (!positions) return null;
    if (!text) {
      const matrix = node.getScreenCTM?.();
      if (!matrix) return null;
      result.push({offset: segment.start, x: new win.DOMPoint(Number(node.getAttribute('x')) || 0, 0).matrixTransform(matrix).x});
      continue;
    }
    const child = node.firstChild;
    if (child?.nodeType !== 3) return null;
    for (const part of graphemes(text)) {
      // Direction marks are zero-width and not source characters; their rects are not caret positions.
      if (MARK.test(part.text)) continue;
      range.setStart(child, part.index);
      range.setEnd(child, part.index + part.text.length);
      const box = range.getBoundingClientRect(), rtl = isRtl(win, node, part.text), after = part.index + part.text.length;
      result.push({offset: positions[part.index], x: rtl ? box.right : box.left});
      result.push({offset: after < positions.length ? positions[after] : segment.end, x: rtl ? box.left : box.right});
    }
  }
  return result.length ? result : null;
}

/** Vertical center of a rendered line in client pixels. */
function lineCenter(win, line) {
  const box = line.node.getBoundingClientRect();
  if (box.height > 0 || box.width > 0) return box.top + box.height / 2;
  const matrix = line.node.getScreenCTM?.(), size = Number(line.node.getAttribute('font-size')) || 16;
  if (!matrix) return Infinity;
  const point = new win.DOMPoint(0, (Number(line.node.getAttribute('y')) || 0) - size * 0.3).matrixTransform(matrix);
  return point.y;
}

function nearestOffset(points, clientX) {
  let best = null, distance = Infinity;
  for (const point of points) {
    const gap = Math.abs(point.x - clientX);
    if (gap < distance) { best = point; distance = gap; }
  }
  return best?.offset ?? null;
}

function traceOffset({doc, win, target, path, source, clientX, clientY}) {
  const lines = traceLines(target, path);
  if (!lines.length) return null;
  let line = null, gap = Infinity;
  for (const candidate of lines) {
    const distance = Math.abs(lineCenter(win, candidate) - clientY);
    if (distance < gap) { line = candidate; gap = distance; }
  }
  if (!line) return null;
  const points = lineBoundaries(doc, win, line, source);
  return points ? nearestOffset(points, clientX) : null;
}

/** Nearest caret offset in a hidden copy of the positioned textarea (line breaks, wrapping and alignment included). */
function mirrorOffset({doc, win, input, clientX, clientY}) {
  const parent = input.parentNode, host = parent?.getBoundingClientRect?.();
  if (!parent || !host) return null;
  const box = input.getBoundingClientRect(), style = win.getComputedStyle(input), mirror = doc.createElement('div');
  mirror.setAttribute('aria-hidden', 'true');
  // The input's side padding narrows its lines to the drawn line breaks (input-wrap.js): the copy takes the same content box.
  const padLeft = parseFloat(style.paddingLeft) || 0, padRight = parseFloat(style.paddingRight) || 0;
  mirror.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;margin:0;padding:0;border:0;overflow:hidden;box-sizing:border-box;white-space:pre-wrap;overflow-wrap:break-word;left:${box.left - host.left + padLeft}px;top:${box.top - host.top}px;width:${box.width - padLeft - padRight}px`;
  for (const name of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontStretch', 'fontKerning', 'fontVariantLigatures', 'lineHeight', 'letterSpacing', 'wordSpacing', 'textAlign', 'tabSize', 'direction', 'textTransform', 'textIndent', 'textRendering'])
    mirror.style[name] = style[name];
  const value = input.value;
  mirror.textContent = value;
  parent.append(mirror);
  try {
    const child = mirror.firstChild;
    if (!child) return 0;
    const range = doc.createRange(), flat = [], align = style.textAlign;
    const lineStart = align === 'right' || align === 'end' ? box.right - padRight : align === 'center' ? (box.left + padLeft + box.right - padRight) / 2 : box.left + padLeft;
    const pitch = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
    for (const part of graphemes(value)) {
      range.setStart(child, part.index);
      range.setEnd(child, part.index + part.text.length);
      const rect = range.getBoundingClientRect(), rtl = isRtl(win, mirror, part.text), newline = part.text === '\n' || part.text === '\r\n';
      if (!rect.height && !rect.width) continue;
      const cy = rect.top + rect.height / 2;
      flat.push({offset: part.index, x: rtl ? rect.right : rect.left, cy});
      if (!newline) flat.push({offset: part.index + part.text.length, x: rtl ? rect.left : rect.right, cy});
    }
    if (value.endsWith('\n')) {
      const last = flat.findLast((point) => point.offset === value.length - 1);
      flat.push({offset: value.length, x: lineStart, cy: (last?.cy ?? box.top) + pitch});
    }
    let cy = null, gap = Infinity;
    for (const point of flat) {
      const distance = Math.abs(point.cy - clientY);
      if (distance < gap - 0.5) { cy = point.cy; gap = distance; }
    }
    const row = flat.filter((point) => Math.abs(point.cy - cy) <= pitch / 2);
    return nearestOffset(row, clientX);
  } finally {
    mirror.remove();
  }
}

/**
 * Textarea offset (LF-normalized, the coordinates `selectionStart` uses) nearest to a client point.
 * `source` is the canonical string the SVG was rendered from; `target` is the traced canvas target of `path`.
 */
export function textInputOffsetAtPoint({doc, win, target, path, source, input, clientX, clientY}) {
  const map = textInputMap(source);
  const clamp = (offset) => Math.max(0, Math.min(input.value.length, offset));
  let sourceOffset = null;
  try {
    if (target) sourceOffset = traceOffset({doc, win, target, path, source, clientX, clientY});
  } catch { sourceOffset = null; }
  if (sourceOffset !== null && sourceOffset >= 0 && sourceOffset <= source.length) return clamp(map.toInput(sourceOffset));
  const mirrored = mirrorOffset({doc, win, input, clientX, clientY});
  return clamp(mirrored ?? input.value.length);
}

/**
 * Where a range of the text at `path` is drawn: one client rectangle per rendered line, or a rectangle without width for a caret (`start === end`).
 * Empty when the text is not drawn, or not as its source says.
 */
export function textRangeRects({doc, win, target, path, source, start, end}) {
  const rects = [];
  for (const line of traceLines(target, path)) {
    const from = Math.max(start, line.start), to = Math.min(end, line.end);
    if (from > to || (from === to && start !== end)) continue;
    const points = lineBoundaries(doc, win, line, source)?.filter((point) => point.offset >= from && point.offset <= to);
    if (!points?.length) continue;
    const box = line.node.getBoundingClientRect(), xs = points.map((point) => point.x), left = Math.min(...xs);
    // A caret at a wrap belongs to the line it starts.
    if (start === end) rects.length = 0;
    rects.push({left, top: box.top, width: start === end ? 0 : Math.max(...xs) - left, height: box.height});
  }
  return rects;
}
