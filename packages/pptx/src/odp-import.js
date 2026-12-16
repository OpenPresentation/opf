// fromOdp: an OpenDocument presentation (.odp, as LibreOffice Impress and others save it) to OPF.
// odp-read.js reads the package (adapted from officeParser, MIT; see DEPENDENCY-NOTES.md); this module maps what it
// read to OPF in the shapes fromPptx gives an imported deck: a title and subtitle per slide, list and text blocks,
// tables, pictures, charts with their data, decorative shapes as overlay shapes, speaker notes, solid backgrounds and
// hidden slides. Pure JS on a Uint8Array: no file system, network, LibreOffice or Node-only API.
import { schemas } from '@openpresentation/opf';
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

/** Paragraphs as one text value, paragraphs joined by line breaks. */
function joinParagraphs(paragraphs) {
  const runs = [];
  paragraphs.forEach((paragraph, i) => {
    if (i > 0) runs.push({ text: '\n' });
    runs.push(...paragraph.runs.map(textRun));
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
  const block = { type: 'list', items };
  if (kept[0].list.kind === 'ordered') block.numbering = 'arabic';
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

/** A filled or outlined shape as an overlay shape, in fractions of the slide. */
function overlayShape(item, size) {
  if (!item.box || !size.width || !size.height) return undefined;
  const shortEdge = Math.min(size.width, size.height);
  const out = {
    x: round(item.box.x / size.width), y: round(item.box.y / size.height),
    width: Math.min(round(item.box.width / size.width), 8), height: Math.min(round(item.box.height / size.height), 8),
    shape: item.geometry ?? 'rect',
    fill: item.fill ?? 'none',
    stroke: item.stroke ? { color: item.stroke.color, ...(item.stroke.width !== undefined ? { width: Math.min(round(item.stroke.width * 720 / shortEdge), 64) } : {}) } : 'none',
  };
  if (item.box.rotation) out.rotate = item.box.rotation > 180 ? round(item.box.rotation - 360) : item.box.rotation;
  const kept = item.paragraphs.filter((paragraph) => paragraphText(paragraph).trim());
  if (kept.length) {
    out.text = joinParagraphs(kept);
    if (item.anchor) out.anchor = item.anchor;
  } else {
    // Behind the slide's content: a panel, band or mark the text sits on.
    out.layer = 'back';
    out.decorative = true;
  }
  return out;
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
  for (const item of readingOrder(read.items)) {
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
      if ((item.fill || item.stroke) && !item.custom) continue;
      if (item.custom && (item.fill || item.stroke)) diagnose({ code: 'odp-custom-shape-skipped', slide: slideNumber, message: `Slide ${slideNumber}: a shape with an outline of its own was left out; its text was kept.` });
      const block = textBlock(item.paragraphs);
      if (block) blocks.push(block);
    }
  }
  // Shapes stack in document order, as the package does: later entries on top.
  for (const item of read.items) {
    if (item.kind !== 'shape' || item.custom || !(item.fill || item.stroke)) continue;
    const shape = overlayShape(item, size);
    if (shape) shapes.push(shape);
  }
  // Lists one line to a shape (as decks exported line by line are) are one list: adjacent list blocks of the same
  // numbering join.
  const joined = [];
  for (const block of blocks) {
    const last = joined[joined.length - 1];
    if (block.type === 'list' && last?.type === 'list' && last.numbering === block.numbering) last.items.push(...block.items);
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
  const validation = checkFormat(doc);
  if (!validation.valid) {
    throw new OPFPptxError('invalid-import-opf', 'Imported ODP did not produce valid OPF.', { findings: validation.findings.filter((finding) => finding.severity === 'error'), report: validation });
  }
  return doc;
}
