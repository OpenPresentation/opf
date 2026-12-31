// What a file reader found, as an OPF deck, in the shapes fromPptx gives an imported deck: a title and subtitle per slide, list and
// text blocks, tables, pictures, charts with their data, decorative shapes as overlay shapes, speaker notes, backgrounds and hidden
// slides. Every file format's reader hands over the same description: `{ slides, size, meta }`, in points. A slide is
// `{ items, behind, notes, background, hidden, playback }`; an item's `kind` is text, table, chart, image, video, shape or line.
import { patternOf } from './chart-numbers.js';
import { floats, withChartParts } from './chart-parts.js';
import { readableDocument, renameRecordKeys, validate } from '@openpresentation/opf';
import { PRESET_SHAPES } from '@openpresentation/opf/shape-geometry';
import { arrangement } from './arrange.js';

const CANONICAL_SCHEMA = 'https://openpresentation.org/schema/opf/v1';
/** The presets a shape can have, by DrawingML's names, which the readers use; `deckFrom` writes the names of the format at the end. */
export const PRESETS = new Set(PRESET_SHAPES);

const TITLE_CLASSES = new Set(['title']);
const SUBTITLE_CLASSES = new Set(['subtitle']);
const FURNITURE_CLASSES = new Set(['page-number', 'header', 'footer', 'date-time', 'handout', 'notes']);

const RUN_KEYS = ['bold', 'italic', 'underline', 'strikethrough', 'color', 'fontSize', 'fontFamily', 'superscript', 'subscript'];
/** One read run as an OPF TextRun: only what is set, offs left out (the default). */
function textRun(run) {
  if (run.math) return { math: run.math };
  const out = { text: run.text };
  for (const key of RUN_KEYS) {
    const value = run.format[key];
    if (value === undefined || value === false) continue;
    out[key] = value;
  }
  if (run.link && /^(https?:|mailto:)/i.test(run.link)) out.link = run.link;
  return out;
}
const plain = (runs) => runs.every((run) => Object.keys(run).length === 1 && run.text !== undefined);
/** Runs as OPF text: a string when nothing is formatted, else TextRun[]. */
const textValue = (runs) => (plain(runs) ? runs.map((run) => run.text).join('') : runs);
const paragraphText = (paragraph) => paragraph.runs.map((run) => run.text).join('');

/**
 * Paragraphs as one text value, paragraphs joined by line breaks. With aligns (one per paragraph) and the text's own
 * align, a paragraph aligned otherwise carries its align on its first run, as OPF takes mixed alignment.
 */
function joinParagraphs(paragraphs, aligns, textAlign = 'center') {
  const runs = [];
  paragraphs.forEach((paragraph, i) => {
    if (i > 0) runs.push({ text: '\n' });
    const own = paragraph.runs.map(textRun);
    if (aligns && aligns[i] !== textAlign && own.length) own[0].align = aligns[i];
    runs.push(...own);
  });
  const merged = [];
  for (const run of runs) {
    const last = merged[merged.length - 1];
    if (last && plain([last, run])) last.text += run.text;
    else merged.push({ ...run });
  }
  return textValue(merged);
}

/** A frame's paragraphs as a block: a list when they are list items that show a bullet or number, else text. */
function textBlock(paragraphs) {
  const kept = paragraphs.filter((paragraph) => paragraphText(paragraph).trim());
  if (!kept.length) return undefined;
  const listed = kept.every((paragraph) => paragraph.list && paragraph.list.kind !== 'none');
  if (!listed) return { type: 'text', text: joinParagraphs(kept) };
  const items = kept.map((paragraph) => {
    const runs = paragraph.runs.map(textRun);
    const text = textValue(runs);
    return paragraph.list.level > 0 ? { text, level: Math.min(paragraph.list.level, 8) } : text;
  });
  const block = { type: 'list', list: items };
  if (kept[0].list.kind === 'ordered') block.numbering = 'numbers';
  return block;
}

/** A table: the header row as columns when the table marks one. Each cell is its text. */
function tableBlock(item) {
  const cell = (paragraphs) => paragraphs.map(paragraphText).join('\n');
  const rows = item.rows.map((row) => row.map(cell));
  // Trailing empty columns and rows (a repeated empty cell at a row's end) are not the table's.
  let width = 0;
  for (const row of rows) for (let i = row.length; i > 0; i--) if (row[i - 1] !== '') { width = Math.max(width, i); break; }
  while (rows.length && rows[rows.length - 1].every((value) => value === '')) rows.pop();
  if (!rows.length || !width) return undefined;
  const sized = rows.map((row) => Array.from({ length: width }, (_, i) => row[i] ?? ''));
  if (item.header && sized.length > 1) return { type: 'table', table: { columns: sized[0], rows: sized.slice(1) } };
  return { type: 'table', table: { rows: sized } };
}

/** A chart's kind and flags as an OPF chart type. */
function chartType(chart, kind = chart.kind) {
  const stack = (base) => (chart.percentage ? `100pct-stacked-${base}` : chart.stacked ? `stacked-${base}` : base);
  switch (kind) {
    case 'bar': return stack(chart.horizontal ? 'bar' : 'column');
    case 'line': return chart.percentage ? (chart.markers ? '100pct-stacked-line-with-markers' : '100pct-stacked-line') : chart.stacked ? (chart.markers ? 'stacked-line-with-markers' : 'stacked-line') : chart.markers ? 'line-with-markers' : 'line';
    case 'area': return stack('area');
    case 'pie': return 'pie';
    case 'doughnut': return 'doughnut';
    case 'scatter': return chart.joined ? (chart.markers ? 'scatter-straight-lines-with-markers' : 'scatter-straight-lines') : 'scatter';
    case 'radar': return chart.markers ? 'radar-with-markers' : 'radar';
    case 'filled-radar': return 'filled-radar';
    default: return undefined;
  }
}

/** The colors a file gives a chart, where it gives them all: one for each series (or slice), or the few that stand out among the others. */
function chartColors({ paint, series: columns, skip = 0, labels, kind }, type) {
  const series = columns.slice(skip);
  if (!paint || paint.length !== series.length || !labels.length) return {};
  const slices = kind === 'pie' || kind === 'doughnut', used = paint.map((points, i) => {
    const colors = points.filter((_, row) => series[i].values[row] !== null).map(({ color }) => color);
    // A line is one color, whatever point of it stands out.
    return /line|scatter|radar/.test(type) ? [mostCommon(colors)] : colors;
  });
  if (used.some((colors) => !colors.length || colors.some((color) => !color))) return {};
  if (slices) return series.length === 1 && paint[0].length <= 24 ? { colors: paint[0].map(({ color }, row) => color ?? paint[0].find((point, other) => other !== row && point.color).color) } : {};
  if (used.every((colors) => new Set(colors).size === 1)) return used.length <= 24 ? { colors: used.map(([color]) => color) } : {};
  // One series in two colors: the fewer marks are the ones to look at.
  const [first] = used, tones = [...new Set(first)].sort((a, b) => first.filter((color) => color === a).length - first.filter((color) => color === b).length);
  if (series.length !== 1 || tones.length !== 2 || !/^(?:column|bar)$/.test(type)) return {};
  return { highlight: { categories: labels.filter((_, row) => paint[0][row].color === tones[0]).map(String), color: tones[0], mutedColor: tones[1] } };
}

/** Whether a file writes the values at a chart's marks. Names at the ends of lines are OPF's own way to label a line chart: they are left to it. */
function chartLabels({ paint, series: columns, skip = 0, ends, partLabels }) {
  const series = columns.slice(skip);
  if (partLabels) return { dataLabels: partLabels };
  if (!paint?.length || ends) return {};
  const shown = paint.flatMap((points, i) => points.filter((_, row) => series[i]?.values[row] !== null).map(({ label }) => label));
  return shown.every(Boolean) ? { dataLabels: 'all' } : shown.some(Boolean) ? {} : { dataLabels: 'none' };
}

function chartBlock(item, diagnose, slideNumber) {
  const { chart } = item;
  // Columns with lines over them are one chart in OPF too, with some lines on an axis of their own.
  const kinds = chart.series.map((_, i) => chart.seriesKinds[i] ?? chart.kind), combo = !chart.horizontal && !chart.stacked && !chart.percentage && kinds.includes('bar') && kinds.includes('line') && kinds.every((kind) => kind === 'bar' || kind === 'line');
  const type = combo ? 'combo' : chartType(chart);
  if (!type || !chart.series.length || !chart.labels.length) {
    diagnose({ code: 'chart-skipped', slide: slideNumber, message: `Slide ${slideNumber}: a ${chart.kind ?? 'chart'} chart OPF cannot draw, or one with no data, was left out.` });
    return undefined;
  }
  const mixed = !combo && chart.seriesKinds.some((kind) => kind && kind !== chart.kind);
  if (mixed) diagnose({ code: 'chart-combo-flattened', slide: slideNumber, message: `Slide ${slideNumber}: a chart that mixes series types was imported as one ${type} chart.` });
  const column = (name, format, values) => { const pattern = patternOf(format, values); return pattern ? { name, format: pattern } : name; };
  const out = {
    type,
    data: {
      columns: [column(chart.categories ?? 'Category', chart.kind === 'scatter' && !chart.skip ? chart.formatX : undefined, chart.labels), ...chart.series.map((series, i) => column(series.name, i < (chart.skip ?? 0) ? chart.formatX : chart.formats?.[i - (chart.skip ?? 0)], series.values))],
      rows: chart.labels.map((label, point) => [label, ...chart.series.map((series) => series.values[point] ?? null)]),
    },
  };
  if (combo) {
    const named = (test) => chart.series.filter((_, i) => kinds[i] === 'line' && test(i)).map((series) => series.name), second = named((i) => chart.secondary?.[i]);
    out.lineSeries = named(() => true);
    if (second.length) out.secondaryAxis = second;
  }
  // OPF charts have no title of their own (the slide's title names them): the chart's title is its alternative text.
  const alt = item.alt ?? chart.title;
  if (alt) out.alt = alt;
  // A pie or a chart of several series names its parts unless the file draws none (then text of its own often does).
  if (chart.legend && (chart.legend !== 'none' || chart.series.length - (chart.skip ?? 0) > 1 || type === 'pie' || type === 'doughnut')) out.legend = chart.legend;
  // Stacked bars on ones nobody sees float: the unseen series is where each bar starts.
  const floating = floats(chart);
  if (floating) out.mapping = { offset: chart.series[0].name, series: chart.series.slice(1).map((series) => series.name) };
  const seen = floating ? { ...chart, series: chart.series.slice(1), paint: chart.paint.slice(1) } : chart;
  Object.assign(out, chartColors(seen, floating && seen.series.length === 1 ? type.replace('stacked-', '') : type), chartLabels(seen), chart.marks);
  const titles = {};
  // The X axis carries the categories (a horizontal bar chart's too), and Y the values.
  if (chart.axisTitles.x) titles.category = chart.axisTitles.x;
  if (chart.axisTitles.y) titles.value = chart.axisTitles.y;
  if (out.secondaryAxis && chart.axisTitles.second) titles.secondary = chart.axisTitles.second;
  if (Object.keys(titles).length && !['pie', 'doughnut', 'scatter', 'radar', 'radar-with-markers', 'filled-radar'].includes(type)) out.axisTitles = titles;
  return { type: 'chart', chart: out };
}

const round = (value) => Math.round(value * 10000) / 10000;

/** A read line as an OPF stroke: its width in reference pixels (a hairline, width 0, keeps OPF's default). */
function strokeOf(stroke, size, arrows = {}) {
  if (!stroke) return 'none';
  const shortEdge = Math.min(size.width, size.height);
  const out = { color: stroke.color };
  if (stroke.width > 0) out.width = Math.min(round(stroke.width * 720 / shortEdge), 64);
  if (stroke.dash) out.dash = 'dash';
  if (arrows.start) out.start = { type: 'triangle' };
  if (arrows.end) out.end = { type: 'triangle' };
  return out;
}

/**
 * Where a paragraph sits across its frame or shape, as OPF aligns text (start, center or end): its own alignment, else
 * where the text area sits, else start. Justified text is drawn from the start edge.
 */
function paragraphAlign(paragraph, item) {
  const align = paragraph.align ?? item.textAlign ?? 'start';
  return align === 'justify' ? 'start' : align;
}
/** The value most of the list holds, the earliest on a tie. */
function mostCommon(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
}

/** A read fill (a color, or a gradient's angle and stops) as OPF writes it. */
function fillOf(fill, mirror) {
  if (!fill?.stops) return fill;
  // A file turns only the outline of a mirrored shape, OPF its gradient too.
  const across = mirror === 'both' || mirror === 'horizontal' ? 180 - fill.angle : fill.angle, angle = mirror === 'both' || mirror === 'vertical' ? -across : across;
  return { gradient: { ...fill, angle: (angle + 360) % 360 } };
}

/** A slide's background as OPF writes it. */
function backgroundOf(look) {
  if (look.gradient) return { type: 'gradient', gradient: look.gradient };
  if (look.picture) return { type: 'image', src: look.picture, fit: look.repeat ? 'tile' : 'stretch', overlay: 'none' };
  return { type: 'solid', color: look.color };
}

/** A master page's own drawing as decoration: shapes, pictures, lines and fixed words behind the content. */
function decorationOf(items, size) {
  if (!size.width || !size.height) return [];
  return items.flatMap((item) => {
    let entry;
    if (item.kind === 'image' && item.box) entry = pictureShape({ ...item, alt: undefined }, size);
    else if (item.kind === 'shape' && (item.fill || item.stroke) && (!item.custom || item.path)) entry = overlayShape(item, size);
    else if (item.kind === 'text') entry = overlayShape({ ...item, ...item.look, geometry: 'rect', anchor: item.look?.anchor ?? 'top' }, size);
    else if (item.kind === 'line') entry = item.path ? routeShape(item, size) : lineShape(item, size);
    if (!entry || !(entry.width > 0 || entry.height > 0) || (item.kind === 'text' && !entry.text && entry.fill === 'none' && entry.stroke === 'none')) return [];
    delete entry.layer;
    return [entry];
  });
}

/** The size of a title style is in points on a slide whose short edge is 7.5 inches, and grows and shrinks with the slide; a run's is in points on the page. */
const styleSize = (points, size) => (size.width > 0 && size.height > 0 ? Math.round((points * 5400) / Math.min(size.width, size.height)) / 10 : points);

/** What the words of a title have in common, as a title style: their size, color, weight and side. */
function titleLook(item, size) {
  const runs = item?.paragraphs.flatMap((paragraph) => paragraph.runs).filter((run) => run.text.trim()) ?? [];
  if (!runs.length) return undefined;
  const shared = (key) => (runs.every((run) => run.format[key] === runs[0].format[key]) ? runs[0].format[key] : undefined), align = mostCommon(item.paragraphs.map((paragraph) => paragraphAlign(paragraph, item)));
  return { family: shared('fontFamily'), style: { ...(shared('fontSize') ? { fontSize: styleSize(shared('fontSize'), size) } : {}), ...(shared('color') ? { color: shared('color') } : {}), ...(shared('bold') !== undefined ? { fontWeight: shared('bold') ? 700 : 400 } : {}), align } };
}

/** OPF's own room between a shape's outline and its text, in reference pixels. */
const PADDING = { top: 4.8, end: 9.6, bottom: 4.8, start: 9.6 };
/** A file's insets (points) as OPF's `padding` in reference pixels: one number when the sides agree, only the sides that differ from OPF's own otherwise. */
function insetsOf(padding, size) {
  if (!padding) return undefined;
  const scale = 720 / Math.min(size.width, size.height), read = Object.entries({ top: padding.top, end: padding.right, bottom: padding.bottom, start: padding.left }).filter(([, value]) => value !== undefined).map(([side, value]) => [side, Math.min(Math.max(Math.round(value * scale * 10) / 10, 0), 200)]);
  if (read.every(([side, value]) => Math.abs(value - PADDING[side]) < 1)) return undefined;
  return read.length === 4 && read.every(([, value]) => value === read[0][1]) ? read[0][1] : Object.fromEntries(read);
}

/** A filled or outlined shape as an overlay shape, in fractions of the slide. */
function overlayShape(item, size, { inPlace = false } = {}) {
  if (!item.box || !size.width || !size.height) return undefined;
  const kept = item.paragraphs.filter((paragraph) => paragraphText(paragraph).trim());
  const out = {
    x: round(item.box.x / size.width), y: round(item.box.y / size.height),
    width: Math.min(round(item.box.width / size.width), 8), height: Math.min(round(item.box.height / size.height), 8),
    ...(item.path ? { path: { d: item.path.d, viewBox: item.path.viewBox } } : { shape: item.geometry ?? 'rect' }),
    fill: item.path && !item.path.closed ? 'none' : fillOf(item.fill, item.mirror) ?? 'none',
    ...(item.opacity !== undefined ? { opacity: item.opacity } : {}), ...(item.mirror ? { flip: item.mirror } : {}),
    // Arrowheads draw only at the ends of an open outline.
    stroke: strokeOf(item.stroke, size, item.path && !item.path.closed ? item.arrows : undefined),
  };
  if (item.picture && !kept.length && (!item.path || item.path.closed)) {
    // Filled with a picture: the picture in the shape's outline.
    delete out.fill;
    delete out.flip;
    Object.assign(out, { image: item.picture, fit: 'stretch' });
    if (out.stroke === 'none') delete out.stroke;
  } else Object.assign(out, turned(item.box));
  if (kept.length) {
    const aligns = kept.map((paragraph) => paragraphAlign(paragraph, item));
    const align = mostCommon(aligns);
    out.text = joinParagraphs(kept, aligns, align);
    if (align !== 'center') out.align = align;
    // OPF 0.38: the text sits up and down in its shape by verticalAlign (anchor places objects).
    if (item.anchor) out.verticalAlign = item.anchor;
    const padding = insetsOf(item.padding, size);
    if (padding !== undefined) out.padding = padding;
  } else if (!inPlace) {
    // Behind the slide's content: a panel, band or mark the text sits on.
    out.layer = 'back';
    out.decorative = true;
  } else out.decorative = true;
  return out;
}

/**
 * A line or connector that joins no two shapes OPF holds, as a line shape: its box spans the two ends, a flip turns
 * the preset's top-left to bottom-right diagonal to run the right way, and the arrowheads go to the ends they were at.
 */
function lineShape(line, size) {
  const left = Math.min(line.x1, line.x2), top = Math.min(line.y1, line.y2);
  const rightward = line.x2 >= line.x1, downward = line.y2 >= line.y1;
  // The preset runs from its start (top left, or top right when flipped horizontally) to its end; a line drawn the
  // other way round swaps its arrowheads.
  const reversed = !downward;
  const out = {
    x: round(left / size.width), y: round(top / size.height),
    width: Math.min(round(Math.abs(line.x2 - line.x1) / size.width), 8), height: Math.min(round(Math.abs(line.y2 - line.y1) / size.height), 8),
    shape: 'line',
    stroke: strokeOf(line.stroke, size, reversed ? { start: line.stroke.end, end: line.stroke.start } : line.stroke),
    decorative: true,
  };
  if (rightward !== downward) out.flip = 'horizontal';
  return out;
}

/** The site of a rectangle whose middle a connector's end is at (within 3 pt), or undefined. */
function siteAt(box, x, y) {
  if (!box || box.rotation) return undefined;
  const sites = [[box.x + box.width / 2, box.y], [box.x, box.y + box.height / 2], [box.x + box.width / 2, box.y + box.height], [box.x + box.width, box.y + box.height / 2]];
  const index = sites.findIndex(([sx, sy]) => Math.hypot(sx - x, sy - y) <= 3);
  return index < 0 ? undefined : index;
}

/** A bent or curved connector drawn along its own route (svg:d), as an open path with its arrowheads. */
function routeShape(line, size) {
  const { viewBox, box } = line.path;
  // A route that runs straight across or down has no width or height: its viewBox keeps one unit, centred on it.
  const vw = Math.max(viewBox.width, 1), vh = Math.max(viewBox.height, 1);
  const vx = viewBox.x - (vw - viewBox.width) / 2, vy = viewBox.y - (vh - viewBox.height) / 2;
  const unit = box.width > 0 ? box.width / viewBox.width : box.height > 0 ? box.height / viewBox.height : 72 / 2540;
  return {
    x: round((box.x - (vw - viewBox.width) / 2 * unit) / size.width), y: round((box.y - (vh - viewBox.height) / 2 * unit) / size.height),
    width: Math.min(round(vw * unit / size.width), 8), height: Math.min(round(vh * unit / size.height), 8),
    path: { d: line.path.d, viewBox: [vx, vy, vw, vh].map((value) => round(value)).join(' ') },
    fill: 'none',
    stroke: strokeOf(line.stroke, size, line.stroke),
    decorative: true,
  };
}

/** A connector's or line's own text, as a text box on the middle of its route (OPF connectors carry no text). */
function connectorLabel(line, size) {
  const kept = (line.paragraphs ?? []).filter((paragraph) => paragraphText(paragraph).trim());
  if (!kept.length) return undefined;
  const box = line.path?.box ?? { x: Math.min(line.x1, line.x2), y: Math.min(line.y1, line.y2), width: Math.abs(line.x2 - line.x1), height: Math.abs(line.y2 - line.y1) };
  const fontSize = kept.flatMap((paragraph) => paragraph.runs).map((run) => run.format.fontSize).find(Boolean) ?? 18;
  const longest = Math.max(...kept.map((paragraph) => paragraphText(paragraph).length));
  const width = longest * fontSize * 0.6 + 14.4, height = kept.length * fontSize * 1.3 + 7.2;
  // Beside the middle of the route, not over the line: below a line that runs across, left of one that runs down.
  const across = box.width >= box.height;
  const cx = box.x + box.width / 2 - (across ? 0 : width / 2 + 2), cy = box.y + box.height / 2 + (across ? height / 2 : 0);
  return {
    x: round((cx - width / 2) / size.width), y: round((cy - height / 2) / size.height),
    width: round(width / size.width), height: round(height / size.height),
    shape: 'rect', fill: 'none', stroke: 'none', text: joinParagraphs(kept), verticalAlign: 'middle',
  };
}

const PLACEHOLDER_CLASSES = new Set(['title', 'subtitle', 'outline', 'notes', 'page-number', 'header', 'footer', 'date-time', 'handout', 'chart', 'table', 'graphic', 'object', 'orgchart']);
const safeId = (value) => value.replace(/[^A-Za-z0-9_-]+/g, '-');

const hasWords = (item) => item.paragraphs?.some((paragraph) => paragraphText(paragraph).trim()) ?? false;
/** The title frames after the slide's title (the first one read): words the slide lays out in a title's style. */
const moreTitles = (items) => readingOrder(items).filter((item) => item.kind === 'text' && item.box && TITLE_CLASSES.has(item.cls) && hasWords(item)).slice(1);
/** The placeholder frames that are part of what a slide lays out: any title after the first or turned on its side, and outlines and subtitles when there are several. */
function laidFrames(items) {
  const turnedTitle = (item) => TITLE_CLASSES.has(item.cls) && item.kind === 'text' && item.box?.rotation && hasWords(item);
  const titles = [...new Set([...items.filter(turnedTitle), ...moreTitles(items)])], outlines = items.filter((item) => item.kind === 'text' && item.box && (item.cls === 'outline' || SUBTITLE_CLASSES.has(item.cls)) && hasWords(item));
  return titles.length || outlines.length > 2 ? [...titles, ...outlines] : outlines.filter((item) => item.cls === 'outline' && standsOn(item, items));
}

/** Whether most of a text frame lies on a filled shape or a picture of the slide. */
function standsOn({ box }, items) {
  const area = box.width * box.height;
  return area > 0 && items.some(({ kind, fill, box: other }) => other && (kind === 'image' || (kind === 'shape' && fill)) && Math.max(0, Math.min(box.x + box.width, other.x + other.width) - Math.max(box.x, other.x)) * Math.max(0, Math.min(box.y + box.height, other.y + other.height) - Math.max(box.y, other.y)) > area / 2);
}

/**
 * Whether a slide is drawn rather than written, so that composition would move its words apart: text stands on a shape or picture (a label
 * on a panel, words on a card), several loose text boxes stand side by side, among shapes or without a title, or the slide has more titles than one or more
 * outlines than two columns. Tables and charts have no overlay form, so a slide with one is composed, unless words of a chart's own stand at it.
 */
function isDrawing({ items, behind = [], beside }, size) {
  if (items.some((item) => item.kind === 'table' || item.kind === 'chart')) return Boolean(beside);
  if (laidFrames(items).length) return true;
  const loose = items.filter((item) => item.box && hasWords(item) && (item.kind === 'text' ? !PLACEHOLDER_CLASSES.has(item.cls ?? '') : item.kind === 'shape' && !item.fill && !item.stroke));
  const titled = items.some((item) => TITLE_CLASSES.has(item.cls) && hasWords(item));
  // The artwork of the master page counts, a picture that fills the page does not. Loose lines in one column under a title are its text.
  const under = [...items, ...behind.filter(({ box }) => box && box.width * box.height < (size.width * size.height) / 2)];
  const drawn = items.filter((item) => item.box && item.kind === 'shape' && (item.fill || item.stroke)), columns = new Set(loose.map(({ box }) => Math.round((box.x / size.width) * 10)));
  if (titled ? loose.length > 1 && (drawn.length > 1 || (columns.size > 1 && (drawn.length || items.some(({ kind }) => kind === 'image')))) : loose.length > 1 || (loose.length && drawn.some(hasWords))) return true;
  return loose.some((item) => item.kind === 'text' && standsOn(item, under));
}

/** A box's turn, in degrees clockwise from -180 to 180. */
const turned = ({ rotation }) => (rotation ? { rotate: rotation > 180 ? round(rotation - 360) : rotation } : {});

/** A picture where it was, as an overlay picture. OPF pictures do not turn, so a turned one is drawn turned inside an SVG picture of its upright box. */
function pictureShape(item, size) {
  let { box, src } = item;
  if (box.rotation && src.startsWith('data:')) {
    const angle = (box.rotation * Math.PI) / 180, cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle)), { width: w, height: h } = box;
    const width = round(w * cos + h * sin), height = round(w * sin + h * cos);
    src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><image href="${src}" x="${round((width - w) / 2)}" y="${round((height - h) / 2)}" width="${round(w)}" height="${round(h)}" preserveAspectRatio="none" transform="rotate(${round(box.rotation)} ${width / 2} ${height / 2})"/></svg>`)}`;
    box = { x: box.x + (w - width) / 2, y: box.y + (h - height) / 2, width, height };
  }
  return {
    x: round(box.x / size.width), y: round(box.y / size.height), width: Math.min(round(box.width / size.width), 8), height: Math.min(round(box.height / size.height), 8),
    image: src, fit: 'stretch', ...(item.alt ? { alt: item.alt } : { decorative: true }),
  };
}

/**
 * Puts the shapes that the file stacks under content they meet behind the content (a band behind a chart, a panel behind text), and with
 * them the shapes under those: a shape never comes to stand over one it lay under.
 */
function layerOf(items, placed) {
  const boxed = ({ kind, path, box, x1, y1, x2, y2 }) => box ?? path?.box ?? (kind === 'line' ? { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) } : undefined);
  const meet = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height, over = [], back = new Set();
  for (const item of [...items].reverse()) {
    const box = boxed(item);
    if (!box) continue;
    if (!placed.has(item)) { if (item.kind !== 'text' || hasWords(item)) over.push(box); } else if (over.some((other) => meet(box, other))) { back.add(item); over.push(box); }
  }
  return (entry, source) => (back.has(source) ? { ...entry, layer: 'back' } : entry);
}

/**
 * A diagram slide (one with lines or connectors) keeps its drawing: every text frame that is not a placeholder and every
 * shape becomes an overlay shape where it was, in the order the package stacks them, and a connector glued to two of
 * them becomes an OPF connector between them, which follows them when they move; any other line is a line shape.
 * Returns the overlay entries and the items it placed, which the slide's blocks then leave out.
 */
function diagramOf(read, { size, slideNumber, diagnose, format }) {
  const placed = new Set(), entries = [], sources = [], ids = new Map(), boxes = new Map();
  for (const item of read.items) if (item.id && item.box) boxes.set(item.id, item.box);
  const referenced = new Set(read.items.filter((item) => item.kind === 'line').flatMap((line) => [line.from, line.to]).filter(Boolean));
  const idFor = (item) => {
    if (!item.id || !referenced.has(item.id)) return undefined;
    const id = `${format}-${slideNumber}-${safeId(item.id)}`;
    ids.set(item.id, id);
    return id;
  };
  const add = (entry, source) => { entries.push(entry); sources.push(source); };
  // One outline beside a drawing is the slide's text; several are part of what is laid out.
  const laid = !read.items.some((item) => item.kind === 'table' || item.kind === 'chart') ? new Set(laidFrames(read.items)) : new Set();
  for (const item of read.items) {
    if (item.kind === 'text' && item.box && (laid.has(item) || !PLACEHOLDER_CLASSES.has(item.cls ?? ''))) {
      const shape = overlayShape({ ...item, ...item.look, geometry: 'rect', anchor: item.look?.anchor ?? 'top' }, size, { inPlace: true });
      if (!shape) continue;
      const id = idFor(item);
      add(id ? { id, ...shape } : shape, item);
      placed.add(item);
    } else if (item.kind === 'image' && item.box) {
      add(pictureShape(item, size), item);
      placed.add(item);
    } else if (item.kind === 'shape' && item.box) {
      const custom = item.custom && !item.path && (item.fill || item.stroke);
      if (custom) diagnose({ code: 'custom-shape-skipped', slide: slideNumber, message: `Slide ${slideNumber}: a shape with an outline of its own was left out; its text was kept.` });
      const shape = overlayShape(custom ? { ...item, geometry: 'rect', fill: undefined, stroke: undefined } : item, size, { inPlace: true });
      placed.add(item);
      // A freeform with no text leaves nothing to place.
      if (!shape || (custom && !shape.text)) continue;
      const id = idFor(item);
      add(id ? { id, ...shape } : shape, item);
    }
  }
  for (const line of read.items) {
    if (line.kind !== 'line') continue;
    placed.add(line);
    const from = ids.get(line.from), to = ids.get(line.to);
    // A connector OPF routes between the shapes it joins, from the middle of one side of each (a rectangle's sites:
    // 0 top, 1 left, 2 bottom, 3 right). Kept glued only where it is drawn so in the file: each end at a side's
    // middle (where a file's glue points are) and the route straight, else drawn where it runs.
    const fromSite = siteAt(boxes.get(line.from), line.x1, line.y1), toSite = siteAt(boxes.get(line.to), line.x2, line.y2);
    if (from && to && from !== to && fromSite !== undefined && toSite !== undefined && (line.route === 'straight' || !line.path)) {
      add({ connector: { from: { id: from, site: fromSite }, to: { id: to, site: toSite }, route: line.route }, stroke: strokeOf(line.stroke, size, line.stroke) }, line);
    } else if (line.path) add(routeShape(line, size), line);
    else add(lineShape(line, size), line);
    const label = connectorLabel(line, size);
    if (label) add(label, line);
  }
  // Which items stay with the content is known only now.
  const layer = layerOf(read.items, placed), order = new Map(read.items.map((item, i) => [item, i]));
  return { entries: entries.map((entry, i) => ({ entry: layer(entry, sources[i]), source: sources[i], at: order.get(sources[i]) })).sort((a, b) => a.at - b.at), placed };
}

/** Reading order: top to bottom, then left to right, by each item's box (an item with none keeps its place). */
function readingOrder(items) {
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => {
      if (!a.item.box || !b.item.box) return a.i - b.i;
      const dy = a.item.box.y - b.item.box.y;
      return Math.abs(dy) > 12 ? dy : a.item.box.x - b.item.box.x || a.i - b.i;
    })
    .map(({ item }) => item);
}

function slideOf(source, { size, diagnose, slideNumber, looks, format, applyReveals }) {
  const parts = withChartParts(source.items), read = { ...source, items: parts.items, beside: parts.beside };
  const slide = {};
  const blocks = [], shapes = [], frames = [], made = new Map();
  const frame = (name, item) => frames.push({ name, box: item.box, anchor: item.look?.anchor ?? 'top', align: item.paragraphs && mostCommon(item.paragraphs.map((paragraph) => paragraphAlign(paragraph, item))) });
  const diagram = read.items.some((item) => item.kind === 'line') || isDrawing(read, size) ? diagramOf(read, { size, slideNumber, diagnose, format }) : undefined;
  for (const item of readingOrder(read.items)) {
    if (diagram?.placed.has(item)) continue;
    const before = blocks.length;
    if (item.kind === 'text') {
      if (FURNITURE_CLASSES.has(item.cls)) continue;
      const text = item.paragraphs.map(paragraphText).join(' ').replace(/\s+/g, ' ').trim();
      if (TITLE_CLASSES.has(item.cls) && text && slide.title === undefined) { slide.title = item.paragraphs.some(({ runs }) => runs.some(({ math }) => math)) ? joinParagraphs(item.paragraphs) : text; looks.title = titleLook(item, size); frame('title', item); continue; }
      if (SUBTITLE_CLASSES.has(item.cls) && text && slide.subtitle === undefined) { slide.subtitle = text; looks.subtitle = titleLook(item, size); frame('subtitle', item); continue; }
      const block = textBlock(item.paragraphs);
      if (block) blocks.push(block);
    } else if (item.kind === 'table') {
      const block = tableBlock(item);
      if (block) blocks.push(block);
    } else if (item.kind === 'math') {
      blocks.push({ type: 'math', math: item.tex });
    } else if (item.kind === 'video') {
      blocks.push({ type: 'video', video: item.alt ? { src: item.src, alt: item.alt } : item.src });
    } else if (item.kind === 'image') {
      blocks.push({ type: 'image', image: item.alt ? { src: item.src, alt: item.alt } : item.src });
    } else if (item.kind === 'chart') {
      const block = chartBlock(item, diagnose, slideNumber);
      if (block) blocks.push(block);
    } else if (item.kind === 'shape') {
      // A shape of an outline of its own (a freeform, a polygon, Fontwork) has no preset: its text is kept, the
      // outline is left out rather than drawn as a rectangle it is not.
      // Overlay shapes keep the order they stack in (below); here only their text, where they draw none.
      if ((item.fill || item.stroke) && (!item.custom || item.path)) continue;
      if (item.custom && (item.fill || item.stroke)) diagnose({ code: 'custom-shape-skipped', slide: slideNumber, message: `Slide ${slideNumber}: a shape with an outline of its own was left out; its text was kept.` });
      const block = textBlock(item.paragraphs);
      if (block) blocks.push(block);
    }
    if (blocks.length > before) { frame(`body-${blocks.length}`, item); made.set(blocks.at(-1), [item]); }
  }
  // Shapes stack in document order, as the package does: later entries on top.
  const layer = layerOf(read.items, new Set(read.items.filter((item) => item.kind === 'shape' || item.kind === 'line')));
  if (diagram) for (const { entry, source: item } of diagram.entries) { shapes.push(entry); made.set(entry, [item]); }
  else for (const item of read.items) {
    if (item.kind !== 'shape' || (item.custom && !item.path) || !(item.fill || item.stroke)) continue;
    const shape = overlayShape(item, size);
    if (shape) { shapes.push(layer(shape, item)); made.set(shapes.at(-1), [item]); }
  }
  // Lists one line to a shape (as decks exported line by line are) are one list: adjacent list blocks of the same
  // numbering join.
  const joined = [];
  for (const block of blocks) {
    const last = joined[joined.length - 1];
    if (block.type === 'list' && last?.type === 'list' && last.numbering === block.numbering) { last.list.push(...block.list); made.get(last).push(...made.get(block)); }
    else joined.push(block);
  }
  const record = joined.length === blocks.length ? arrangement(frames, size, { keep: (Boolean(diagram) || parts.taken) && joined.length > 0 }) : undefined;
  if (record) {
    looks.arrangement = record;
    joined.forEach((block, i) => {
      block.region = `body-${i + 1}`;
      const { align } = frames.find(({ name }) => name === block.region);
      if (block.type === 'text' && align && align !== 'start') block.align = align;
    });
  }
  if (joined.length) slide.blocks = joined;
  if (shapes.length) slide.shapes = shapes;
  const design = {};
  if (read.background) {
    design.background = backgroundOf(read.background);
    if (read.background.adapted) diagnose({ code: 'gradient-adapted', slide: slideNumber, message: `Slide ${slideNumber}: a background gradient that is not linear was imported as a linear one.` });
  }
  Object.assign(design, read.playback);
  if (Object.keys(design).length) slide.design = design;
  const whole = lockSlide(slide, joined, made, read.items.filter((item) => !FURNITURE_CLASSES.has(item.cls) && (item.kind !== 'text' || hasWords(item))));
  if (read.animations) {
    const placed = joined.map((block) => ({ block, parts: made.get(block).flatMap((item) => [{ ids: item.ids ?? [] }, ...(item.paragraphs ?? []).map(({ id }) => ({ ids: id ? [id] : [] }))]) }));
    if (applyReveals(slide, read.animations, placed, slide.design?.advance?.after !== undefined)) diagnose({ code: 'animation-adapted', slide: slideNumber, message: `Slide ${slideNumber}: OPF shows the blocks and points of a slide one click at a time with a fade, a wipe or no effect. Its other animations were changed to the nearest of these, or left out.` });
  }
  if (read.notes) slide.notes = read.notes;
  if (read.hidden) slide.hidden = true;
  return { slide, whole, comments: (read.comments ?? []).map(({ comment, x, y }) => ({ comment, block: blockAt([...joined, ...shapes], made, x, y) })) };
}

/** Locks the blocks whose objects are all locked. Returns the lock that every object of the slide has, which is then the slide's own. */
function lockSlide(slide, blocks, made, items) {
  const shared = (list) => (list.length && list.every(({ locked }) => locked) ? (list.every(({ locked }) => locked === true) ? true : 'design') : undefined), whole = shared(items);
  if (whole) { slide.locked = whole; return whole; }
  for (const block of blocks) { const lock = shared(made.get(block)); if (lock) block.locked = lock; }
  return undefined;
}

/** The block a comment's marker (in points) stands on: the smallest one that holds it. A marker at the slide's own corner is about the slide. */
function blockAt(blocks, made, x, y) {
  if (x === undefined || y === undefined) return undefined;
  let found, least = Infinity;
  for (const block of blocks) for (const { box } of made.get(block)) {
    if (!box || x < box.x - 4 || x > box.x + box.width + 4 || y < box.y - 4 || y > box.y + box.height + 4 || box.width * box.height >= least) continue;
    found = block;
    least = box.width * box.height;
  }
  return found;
}

/** The deck's `comments`. A block or slide that gets one and has no id is given one. */
function commentsOf(slides, found) {
  const taken = new Set(slides.flatMap((slide) => [slide, ...(slide.blocks ?? []), ...(slide.shapes ?? [])]).map(({ id }) => id).filter(Boolean));
  const idFor = (node, name) => {
    if (node.id === undefined) {
      let number = 1;
      while (taken.has(`${name}-${number}`)) number += 1;
      node.id = `${name}-${number}`;
      taken.add(node.id);
    }
    return node.id;
  };
  return found.flatMap((comments, i) => comments.map(({ comment, block }) => ({ ...(block ? { block: idFor(block, block.type ?? 'shape') } : { slide: idFor(slides[i], 'slide') }), ...comment })));
}

/**
 * The deck's own look, read from its slides: the fonts of its titles and text, how titles and subtitles are set, and the drawing of
 * its master page. What most slides share is the deck's design; a slide that differs says so in its own.
 */
function deckLook(read, slides, looks) {
  const design = {}, share = (key, values, none) => {
    const written = values.map((value) => (value === undefined ? undefined : JSON.stringify(value))), known = written.filter((value) => value !== undefined);
    if (!known.length) return;
    const common = mostCommon(known);
    if (written.filter((value) => value === undefined).length <= written.length / 2 || none === undefined) design[key] = JSON.parse(common);
    slides.forEach((slide, i) => {
      const value = values[i] ?? (none !== undefined && design[key] !== undefined ? none : undefined);
      if (value !== undefined && JSON.stringify(value) !== JSON.stringify(design[key])) slide.design = { ...slide.design, [key]: value };
    });
  };
  const words = (item) => item.paragraphs?.flatMap((paragraph) => paragraph.runs).filter((run) => run.format.fontFamily).flatMap((run) => Array(Math.min(run.text.trim().length, 200)).fill(run.format.fontFamily)) ?? [];
  const heading = looks.map((look) => look.title?.family).filter(Boolean), body = read.slides.flatMap((slide) => slide.items.filter((item) => !TITLE_CLASSES.has(item.cls) && !FURNITURE_CLASSES.has(item.cls)).flatMap(words));
  if (heading.length || body.length) design.fontScheme = { heading: mostCommon(heading.length ? heading : body), body: mostCommon(body.length ? body : heading) };
  // The deck's title size and color do not reach a title slide: it says its own.
  for (const key of ['title', 'subtitle']) {
    share(key, looks.map((look) => (look.arrangement?.type === 'title' ? undefined : look[key]?.style)));
    looks.forEach((look, i) => { if (look.arrangement?.type === 'title' && look[key]) slides[i].design = { ...slides[i].design, [key]: look[key].style }; });
  }
  share('decoration', read.slides.map((slide) => { const list = decorationOf(slide.behind, read.size); return list.length ? list : undefined; }), []);
  return design;
}

/**
 * The deck a reader's findings make. `format` is the file's extension: it names the ids and the diagnostics (`odp-…`), which
 * `onDiagnostic` gets; `fail(code, message, details)` throws the package's error.
 */
/** The deck. `applyReveals` gives a slide its clicks, for a format that has animations. */
export function deckFrom(read, { format, onDiagnostic, fail, applyReveals }) {
  const diagnose = ({ code, ...rest }) => onDiagnostic?.({ code: `${format}-${code}`, ...rest });
  const looks = read.slides.map(() => ({})), found = read.slides.map((slide, i) => slideOf(slide, { size: read.size, diagnose, slideNumber: i + 1, looks: looks[i], format, applyReveals })), slides = found.map(({ slide }) => slide);
  if (!slides.length) fail(`invalid-${format}`, `${format.toUpperCase()} has no slides.`);
  const doc = { $schema: CANONICAL_SCHEMA, name: read.meta.title ?? slides.find((slide) => typeof slide.title === 'string')?.title ?? 'Imported presentation', slides };
  // Every slide locked the same way is a locked deck.
  if (found[0].whole && found.every(({ whole }) => whole === found[0].whole)) {
    doc.locked = found[0].whole;
    for (const slide of slides) delete slide.locked;
  }
  const comments = commentsOf(slides, found.map((entry) => entry.comments));
  if (comments.length) doc.comments = comments;
  if (read.meta.description) doc.description = read.meta.description;
  if (read.meta.author) doc.author = read.meta.author;
  if (read.meta.language && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(read.meta.language)) doc.language = read.meta.language;
  if (read.size.width && read.size.height) {
    doc.design = { dimensions: { widthInches: round(read.size.width / 72), heightInches: round(read.size.height / 72) } };
  }
  // A page with no background is white; OPF's own default is a tinted one.
  if (slides.some((slide) => !slide.design?.background)) doc.design = { ...doc.design, background: { type: 'solid', color: '#FFFFFF' } };
  const own = deckLook(read, slides, looks);
  if (Object.keys(own).length) doc.design = { ...doc.design, ...own };
  // Slides with the same arrangement share one record.
  const layouts = {}, idOf = new Map();
  looks.forEach(({ arrangement: record }, i) => {
    if (!record) return;
    const key = JSON.stringify(record);
    if (!idOf.has(key)) {
      const number = idOf.size + 1;
      idOf.set(key, `arrangement-${number}`);
      layouts[`arrangement-${number}`] = { name: `Arrangement ${number}`, ...record };
    }
    slides[i].layout = `custom:${idOf.get(key)}`;
  });
  if (idOf.size) doc.catalogs = { custom: { layouts } };
  // OPF 0.39: the pictures go to `assets`, once each, and `assets` closes the document.
  const document = readableDocument(renameRecordKeys(doc));
  const validation = validate(document, { only: ['format'] });
  if (!validation.valid) {
    fail('invalid-import-opf', `Imported ${format.toUpperCase()} did not produce valid OPF.`, { findings: validation.findings.filter((finding) => finding.severity === 'error'), report: validation });
  }
  return document;
}
