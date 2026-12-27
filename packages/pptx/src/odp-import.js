// fromOdp: an OpenDocument presentation (.odp, as LibreOffice Impress and others save it) to OPF.
// odp-read.js reads the package (adapted from officeParser, MIT; see DEPENDENCY-NOTES.md); this module maps what it
// read to OPF in the shapes fromPptx gives an imported deck: a title and subtitle per slide, list and text blocks,
// tables, pictures, charts with their data, decorative shapes as overlay shapes, speaker notes, solid backgrounds and
// hidden slides. Pure JS on a Uint8Array: no file system, network, LibreOffice or Node-only API.
import { readableDocument, schemas } from '@openpresentation/opf';
import { OPFPptxError } from './errors.js';
import { checkFormat } from './format-check.js';
import { readOdp } from './odp-read.js';

const CANONICAL_SCHEMA = 'https://openpresentation.org/schema/opf/v1';
// The presets OPF shapes take, from the schema core ships (ShapePreset).
const PRESETS = new Set(schemas.presentation.$defs.ShapePreset.enum);

const TITLE_CLASSES = new Set(['title']);
const SUBTITLE_CLASSES = new Set(['subtitle']);
const FURNITURE_CLASSES = new Set(['page-number', 'header', 'footer', 'date-time', 'handout', 'notes']);

const RUN_KEYS = ['bold', 'italic', 'underline', 'strikethrough', 'color', 'fontSize', 'fontFamily', 'superscript', 'subscript'];
/** One read run as an OPF TextRun: only what is set, offs left out (the default). */
function textRun(run) {
  const out = { text: run.text };
  for (const key of RUN_KEYS) {
    const value = run.format[key];
    if (value === undefined || value === false) continue;
    out[key] = value;
  }
  if (run.link && /^(https?:|mailto:)/i.test(run.link)) out.link = run.link;
  return out;
}
const plain = (runs) => runs.every((run) => Object.keys(run).length === 1);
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
    if (last && Object.keys(last).length === 1 && Object.keys(run).length === 1) last.text += run.text;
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

/** ODF's chart class and plot-area flags as an OPF chart type. */
function chartType(chart, kind = chart.kind) {
  const stack = (base) => (chart.percentage ? `100pct-stacked-${base}` : chart.stacked ? `stacked-${base}` : base);
  switch (kind) {
    case 'bar': return stack(chart.horizontal ? 'bar' : 'column');
    case 'line': return chart.percentage || chart.stacked ? (chart.markers ? 'stacked-line-with-markers' : 'stacked-line') : chart.markers ? 'line-with-markers' : 'line';
    case 'area': return stack('area');
    case 'pie': return 'pie';
    case 'doughnut': return 'doughnut';
    case 'scatter': return 'scatter';
    case 'radar': return chart.markers ? 'radar-with-markers' : 'radar';
    case 'filled-radar': return 'filled-radar';
    default: return undefined;
  }
}

function chartBlock(item, diagnose, slideNumber) {
  const { chart } = item;
  const type = chartType(chart);
  if (!type || !chart.series.length || !chart.labels.length) {
    diagnose({ code: 'odp-chart-skipped', slide: slideNumber, message: `Slide ${slideNumber}: a ${chart.kind ?? 'chart'} chart OPF cannot draw, or one with no data, was left out.` });
    return undefined;
  }
  const mixed = chart.seriesKinds.some((kind) => kind && kind !== chart.kind);
  if (mixed) diagnose({ code: 'odp-chart-combo-flattened', slide: slideNumber, message: `Slide ${slideNumber}: a chart that mixes series types was imported as one ${type} chart.` });
  const out = {
    type,
    data: {
      columns: ['Category', ...chart.series.map((series) => series.name)],
      rows: chart.labels.map((label, point) => [label, ...chart.series.map((series) => series.values[point] ?? null)]),
    },
  };
  // OPF charts have no title of their own (the slide's title names them): the chart's title is its alternative text.
  const alt = item.alt ?? chart.title;
  if (alt) out.alt = alt;
  const titles = {};
  // ODF's X axis carries the categories (a horizontal bar chart's too), and Y the values.
  if (chart.axisTitles.x) titles.category = chart.axisTitles.x;
  if (chart.axisTitles.y) titles.value = chart.axisTitles.y;
  if (Object.keys(titles).length && !['pie', 'doughnut', 'scatter', 'radar', 'radar-with-markers', 'filled-radar'].includes(type)) out.axisTitles = titles;
  return { type: 'chart', chart: out };
}

const round = (value) => Math.round(value * 10000) / 10000;

/** A read line as an OPF stroke: its width in reference pixels (a hairline, width 0 in ODF, keeps OPF's default). */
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
 * where the text area sits, else start, the OpenDocument default. Justified text is drawn from the start edge.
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

/** A filled or outlined shape as an overlay shape, in fractions of the slide. */
function overlayShape(item, size, { inPlace = false } = {}) {
  if (!item.box || !size.width || !size.height) return undefined;
  const out = {
    x: round(item.box.x / size.width), y: round(item.box.y / size.height),
    width: Math.min(round(item.box.width / size.width), 8), height: Math.min(round(item.box.height / size.height), 8),
    ...(item.path ? { path: { d: item.path.d, viewBox: item.path.viewBox } } : { shape: item.geometry ?? 'rect' }),
    fill: item.path && !item.path.closed ? 'none' : item.fill ?? 'none',
    // Arrowheads draw only at the ends of an open outline.
    stroke: strokeOf(item.stroke, size, item.path && !item.path.closed ? item.arrows : undefined),
  };
  if (item.box.rotation) out.rotate = item.box.rotation > 180 ? round(item.box.rotation - 360) : item.box.rotation;
  const kept = item.paragraphs.filter((paragraph) => paragraphText(paragraph).trim());
  if (kept.length) {
    const aligns = kept.map((paragraph) => paragraphAlign(paragraph, item));
    const align = mostCommon(aligns);
    out.text = joinParagraphs(kept, aligns, align);
    if (align !== 'center') out.align = align;
    // OPF 0.38: the text sits up and down in its shape by verticalAlign (anchor places objects).
    if (item.anchor) out.verticalAlign = item.anchor;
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

/**
 * A diagram slide (one with lines or connectors) keeps its drawing: every text frame that is not a placeholder and every
 * shape becomes an overlay shape where it was, in the order the package stacks them, and a connector glued to two of
 * them becomes an OPF connector between them, which follows them when they move; any other line is a line shape.
 * Returns the overlay entries and the items it placed, which the slide's blocks then leave out.
 */
function diagramOf(read, size, slideNumber, diagnose) {
  const placed = new Set(), entries = [], ids = new Map(), boxes = new Map();
  for (const item of read.items) if (item.id && item.box) boxes.set(item.id, item.box);
  const referenced = new Set(read.items.filter((item) => item.kind === 'line').flatMap((line) => [line.from, line.to]).filter(Boolean));
  const idFor = (item) => {
    if (!item.id || !referenced.has(item.id)) return undefined;
    const id = `odp-${slideNumber}-${safeId(item.id)}`;
    ids.set(item.id, id);
    return id;
  };
  for (const item of read.items) {
    if (item.kind === 'text' && !PLACEHOLDER_CLASSES.has(item.cls ?? '') && item.box) {
      const shape = overlayShape({ ...item, ...item.look, geometry: 'rect', anchor: item.look?.anchor ?? 'top' }, size, { inPlace: true });
      if (!shape) continue;
      const id = idFor(item);
      entries.push(id ? { id, ...shape } : shape);
      placed.add(item);
    } else if (item.kind === 'shape' && item.box) {
      const custom = item.custom && !item.path && (item.fill || item.stroke);
      if (custom) diagnose({ code: 'odp-custom-shape-skipped', slide: slideNumber, message: `Slide ${slideNumber}: a shape with an outline of its own was left out; its text was kept.` });
      const shape = overlayShape(custom ? { ...item, geometry: 'rect', fill: undefined, stroke: undefined } : item, size, { inPlace: true });
      placed.add(item);
      // A freeform with no text leaves nothing to place.
      if (!shape || (custom && !shape.text)) continue;
      const id = idFor(item);
      entries.push(id ? { id, ...shape } : shape);
    }
  }
  for (const line of read.items) {
    if (line.kind !== 'line') continue;
    placed.add(line);
    const from = ids.get(line.from), to = ids.get(line.to);
    // A connector OPF routes between the shapes it joins, from the middle of one side of each (a rectangle's sites:
    // 0 top, 1 left, 2 bottom, 3 right). Kept glued only where it is drawn so in the file: each end at a side's
    // middle (ODF's standard glue points) and the route straight, else drawn where it runs.
    const fromSite = siteAt(boxes.get(line.from), line.x1, line.y1), toSite = siteAt(boxes.get(line.to), line.x2, line.y2);
    if (from && to && from !== to && fromSite !== undefined && toSite !== undefined && (line.route === 'straight' || !line.path)) {
      entries.push({ connector: { from: { id: from, site: fromSite }, to: { id: to, site: toSite }, route: line.route }, stroke: strokeOf(line.stroke, size, line.stroke) });
    } else if (line.path) entries.push(routeShape(line, size));
    else entries.push(lineShape(line, size));
    const label = connectorLabel(line, size);
    if (label) entries.push(label);
  }
  return { entries, placed };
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

function slideOf(read, size, diagnose, slideNumber) {
  const slide = {};
  const blocks = [], shapes = [];
  const diagram = read.items.some((item) => item.kind === 'line') ? diagramOf(read, size, slideNumber, diagnose) : undefined;
  for (const item of readingOrder(read.items)) {
    if (diagram?.placed.has(item)) continue;
    if (item.kind === 'text') {
      if (FURNITURE_CLASSES.has(item.cls)) continue;
      const text = item.paragraphs.map(paragraphText).join(' ').replace(/\s+/g, ' ').trim();
      if (TITLE_CLASSES.has(item.cls) && text && slide.title === undefined) { slide.title = text; continue; }
      if (SUBTITLE_CLASSES.has(item.cls) && text && slide.subtitle === undefined) { slide.subtitle = text; continue; }
      const block = textBlock(item.paragraphs);
      if (block) blocks.push(block);
    } else if (item.kind === 'table') {
      const block = tableBlock(item);
      if (block) blocks.push(block);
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
      if (item.custom && (item.fill || item.stroke)) diagnose({ code: 'odp-custom-shape-skipped', slide: slideNumber, message: `Slide ${slideNumber}: a shape with an outline of its own was left out; its text was kept.` });
      const block = textBlock(item.paragraphs);
      if (block) blocks.push(block);
    }
  }
  // Shapes stack in document order, as the package does: later entries on top.
  if (diagram) shapes.push(...diagram.entries);
  else for (const item of read.items) {
    if (item.kind !== 'shape' || (item.custom && !item.path) || !(item.fill || item.stroke)) continue;
    const shape = overlayShape(item, size);
    if (shape) shapes.push(shape);
  }
  // Lists one line to a shape (as decks exported line by line are) are one list: adjacent list blocks of the same
  // numbering join.
  const joined = [];
  for (const block of blocks) {
    const last = joined[joined.length - 1];
    if (block.type === 'list' && last?.type === 'list' && last.numbering === block.numbering) last.list.push(...block.list);
    else joined.push(block);
  }
  if (joined.length) slide.blocks = joined;
  if (shapes.length) slide.shapes = shapes;
  if (read.background) slide.design = { background: { type: 'solid', color: read.background } };
  if (read.notes) slide.notes = read.notes;
  if (read.hidden) slide.hidden = true;
  return slide;
}

/**
 * Imports an OpenDocument presentation (.odp, or an .otp template) as an OPF document.
 *
 * @param {Uint8Array | ArrayBuffer} input The package's bytes.
 * @param {{ onDiagnostic?: (diagnostic: { code: string, message: string, slide?: number, path?: string }) => void }} [options]
 * @returns {Promise<object>} A valid OPF document.
 */
export async function fromOdp(input, options = {}) {
  if (options.onDiagnostic !== undefined && typeof options.onDiagnostic !== 'function') {
    throw new OPFPptxError('invalid-options', 'fromOdp onDiagnostic must be a function.');
  }
  const diagnose = (diagnostic) => options.onDiagnostic?.(diagnostic);
  const read = readOdp(input, { presets: PRESETS });
  for (const diagnostic of read.diagnostics) diagnose(diagnostic);
  const slides = read.slides.map((slide, i) => slideOf(slide, read.size, diagnose, i + 1));
  if (!slides.length) throw new OPFPptxError('invalid-odp', 'ODP has no slides.');
  const doc = { $schema: CANONICAL_SCHEMA, name: read.meta.title ?? slides.find((slide) => typeof slide.title === 'string')?.title ?? 'Imported presentation', slides };
  if (read.meta.description) doc.description = read.meta.description;
  if (read.meta.author) doc.author = read.meta.author;
  if (read.meta.language && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(read.meta.language)) doc.language = read.meta.language;
  if (read.size.width && read.size.height) {
    doc.design = { dimensions: { widthInches: round(read.size.width / 72), heightInches: round(read.size.height / 72) } };
  }
  // OPF 0.39: the pictures go to `assets`, once each, and `assets` closes the document.
  const document = readableDocument(doc);
  const validation = checkFormat(document);
  if (!validation.valid) {
    throw new OPFPptxError('invalid-import-opf', 'Imported ODP did not produce valid OPF.', { findings: validation.findings.filter((finding) => finding.severity === 'error'), report: validation });
  }
  return document;
}
