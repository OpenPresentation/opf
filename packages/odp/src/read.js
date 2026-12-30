// Reads an OpenDocument presentation (.odp) into a plain model that import.js maps to OPF.
//
// Adapted from officeParser 8.9.0 (https://github.com/harshankur/officeParser, commit
// 3c536376ca7f32a458b5644608dda0b80b3bfd47), MIT License, Copyright (c) 2019 Harsh Ankur. The parts taken
// over, rewritten for this package (plain JS on Uint8Array, no DOM, no Buffer):
//   - style lookup through `style:parent-style-name` (OpenOfficeParser.ts drawingStyle, styleProperty) and the
//     run formatting a `style:text-properties` holds (parseStyles);
//   - lengths in points (officeGenUtils.ts lengthToPt) with the sanity bound of odpLength;
//   - a shape's box, its `draw:transform` rotation, fill, line and preset geometry (placeOdpShape,
//     shapeNames.ts presetOfOdfShape);
//   - the slide background (odpBackground), hidden slides, and notes without the notes page's slide number
//     (ODP_NOTES_FURNITURE);
//   - an embedded chart's data table, title and type (chartUtils.ts extractOdfChartData, tableRows,
//     ODF_CHART_TYPES, isBlankOdfValue).
// The full notice is in DEPENDENCY-NOTES.md.
import { parseXml } from '@rgrove/parse-xml';
import { OPFOdpError } from './errors.js';
import { pathBox } from './geometry.js';
import { readInputZip } from './input-safety.js';
import { threadsOf } from './comments.js';
import { readFormula } from './math.js';
import { readPlayback } from './playback.js';
import { readAnimations } from './reveals.js';

export const ODP_MIMETYPE = 'application/vnd.oasis.opendocument.presentation';
const ODP_TEMPLATE_MIMETYPE = 'application/vnd.oasis.opendocument.presentation-template';
// The most cells, rows and series read from one table or chart: a repeated cell can stand for thousands.
const MAX_TABLE_ROWS = 1000, MAX_TABLE_COLUMNS = 64, MAX_CHART_SERIES = 64, MAX_CHART_POINTS = 4096;

// ── XML ────────────────────────────────────────────────────────────────────────────────────────────────
const decoder = new TextDecoder('utf-8');
const elements = (node) => (node?.children ?? []).filter((child) => child.type === 'element');
const childrenNamed = (node, name) => elements(node).filter((child) => child.name === name);
const child = (node, name) => elements(node).find((c) => c.name === name);
const attr = (node, name) => {
  const value = node?.attributes?.[name];
  return typeof value === 'string' ? value : undefined;
};
/** Every element of that name under node, in document order (iterative: no recursion on deep files). */
function descendants(node, name) {
  const found = [], stack = [...elements(node)].reverse();
  while (stack.length) {
    const element = stack.pop();
    if (element.name === name) found.push(element);
    for (let i = element.children.length - 1; i >= 0; i--) if (element.children[i].type === 'element') stack.push(element.children[i]);
  }
  return found;
}
const textOf = (node) => (node ? node.text : '');

function parsePart(entries, path, required) {
  const bytes = entries[path];
  if (!bytes) {
    if (required) throw new OPFOdpError('invalid-odp', `ODP is missing ${path}.`, { path });
    return undefined;
  }
  try {
    return parseXml(decoder.decode(bytes));
  } catch (error) {
    throw new OPFOdpError('invalid-odp', `ODP part ${path} is not well-formed XML.`, { path, cause: error instanceof Error ? error.message : String(error) });
  }
}

// ── Lengths and colors ─────────────────────────────────────────────────────────────────────────────────
const UNIT_POINTS = { pt: 1, in: 72, cm: 72 / 2.54, mm: 72 / 25.4, px: 0.75, pc: 12 };
/** The room a graphic style keeps between an outline and its text, in points; undefined when it says nothing. */
function paddingOf(prop) {
  const all = lengthToPt(prop('fo:padding')), sides = Object.fromEntries(['top', 'right', 'bottom', 'left'].map((side) => [side, lengthToPt(prop(`fo:padding-${side}`)) ?? all]));
  return Object.values(sides).every((value) => value === undefined) ? undefined : sides;
}

/** An ODF length in points (officeGenUtils lengthToPt), or undefined; a percentage is no length. */
export function lengthToPt(value) {
  const match = /^\s*(-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[-+]?\d+)?)\s*(?:(pt|in|cm|mm|px|pc)\s*)?$/i.exec(value ?? '');
  if (!match) return undefined;
  const pt = Number(match[1]) * UNIT_POINTS[(match[2] ?? 'pt').toLowerCase()];
  // odpLength's bound: no page is 224 inches.
  return Number.isFinite(pt) && Math.abs(pt) < 16128 ? pt : undefined;
}
const hexColor = (value) => (/^#[0-9a-f]{6}$/i.test(value ?? '') ? value.toUpperCase() : undefined);

// ── Shape names (shapeNames.ts presetOfOdfShape) ───────────────────────────────────────────────────────
// ODF's own `draw:type` names, as the DrawingML preset they draw; a `draw:type` that already names a preset
// (LibreOffice writes PowerPoint's shapes as `ooxml-<preset>`) is that preset.
const ODF_TO_PRESET = {
  rectangle: 'rect', 'round-rectangle': 'roundRect', ellipse: 'ellipse', circle: 'ellipse', square: 'rect',
  'round-square': 'roundRect', 'isosceles-triangle': 'triangle', 'right-triangle': 'rtTriangle', diamond: 'diamond',
  parallelogram: 'parallelogram', trapezoid: 'trapezoid', pentagon: 'pentagon', hexagon: 'hexagon', octagon: 'octagon',
  'star4': 'star4', 'star5': 'star5', 'star6': 'star6', 'star8': 'star8', 'star12': 'star12', 'star24': 'star24',
  'right-arrow': 'rightArrow', 'left-arrow': 'leftArrow', 'up-arrow': 'upArrow', 'down-arrow': 'downArrow',
  'left-right-arrow': 'leftRightArrow', 'up-down-arrow': 'upDownArrow', 'chevron': 'chevron', 'pentagon-right': 'homePlate',
  'heart': 'heart', 'moon': 'moon', 'sun': 'sun', 'cloud': 'cloud', 'cross': 'plus', 'ring': 'donut',
  'block-arc': 'blockArc', 'can': 'can', 'cube': 'cube', 'paper': 'foldedCorner', 'frame': 'frame',
  'flowchart-process': 'flowChartProcess', 'flowchart-decision': 'flowChartDecision', 'flowchart-terminator': 'flowChartTerminator',
  'flowchart-data': 'flowChartInputOutput', 'flowchart-document': 'flowChartDocument', 'flowchart-connector': 'flowChartConnector',
  'flowchart-alternate-process': 'flowChartAlternateProcess', 'flowchart-predefined-process': 'flowChartPredefinedProcess', 'flowchart-internal-storage': 'flowChartInternalStorage',
  'flowchart-multidocument': 'flowChartMultidocument', 'flowchart-preparation': 'flowChartPreparation', 'flowchart-manual-input': 'flowChartManualInput',
  'flowchart-manual-operation': 'flowChartManualOperation', 'flowchart-off-page-connector': 'flowChartOffpageConnector', 'flowchart-card': 'flowChartPunchedCard',
  'flowchart-punched-tape': 'flowChartPunchedTape', 'flowchart-summing-junction': 'flowChartSummingJunction', 'flowchart-or': 'flowChartOr',
  'flowchart-collate': 'flowChartCollate', 'flowchart-sort': 'flowChartSort', 'flowchart-extract': 'flowChartExtract',
  'flowchart-merge': 'flowChartMerge', 'flowchart-stored-data': 'flowChartOnlineStorage', 'flowchart-delay': 'flowChartDelay',
  'flowchart-sequential-access': 'flowChartMagneticTape', 'flowchart-magnetic-disk': 'flowChartMagneticDisk', 'flowchart-direct-access-storage': 'flowChartMagneticDrum',
  'flowchart-display': 'flowChartDisplay', 'striped-right-arrow': 'stripedRightArrow', 'notched-right-arrow': 'notchedRightArrow',
  'quad-arrow': 'quadArrow', 'right-arrow-callout': 'rightArrowCallout', 'left-arrow-callout': 'leftArrowCallout',
  'up-arrow-callout': 'upArrowCallout', 'down-arrow-callout': 'downArrowCallout', lightning: 'lightningBolt',
  'quad-bevel': 'bevel', smiley: 'smileyFace', forbidden: 'noSmoking', 'vertical-scroll': 'verticalScroll',
  'horizontal-scroll': 'horizontalScroll', 'bracket-pair': 'bracketPair', 'brace-pair': 'bracePair', 'left-bracket': 'leftBracket',
  'right-bracket': 'rightBracket', 'left-brace': 'leftBrace', 'right-brace': 'rightBrace', bang: 'irregularSeal1',
  'rectangular-callout': 'wedgeRectCallout', 'round-rectangular-callout': 'wedgeRoundRectCallout', 'round-callout': 'wedgeEllipseCallout',
  'cloud-callout': 'cloudCallout', 'circular-arrow': 'circularArrow', 'line-callout-1': 'borderCallout1', 'line-callout-2': 'borderCallout2',
  // A text box (mso-spt202) and PowerPoint's rectangle (mso-spt1) as LibreOffice names them.
  'mso-spt1': 'rect', 'mso-spt100': 'rect', 'mso-spt202': 'rect',
};
export function presetOfOdfShape(type, presets) {
  if (!type) return undefined;
  if (Object.hasOwn(ODF_TO_PRESET, type)) return ODF_TO_PRESET[type];
  const ooxml = /^ooxml-(.+)$/.exec(type)?.[1];
  return ooxml && presets.has(ooxml) ? ooxml : presets.has(type) ? type : undefined;
}

// ── Styles (parseStyles, drawingStyle, styleProperty) ──────────────────────────────────────────────────
function styleIndex(parts) {
  const styles = new Map(), fonts = new Map(), listStyles = new Map();
  for (const part of parts) {
    if (!part) continue;
    for (const style of descendants(part, 'style:style')) {
      const name = attr(style, 'style:name');
      if (name && !styles.has(name)) styles.set(name, style);
    }
    for (const face of descendants(part, 'style:font-face')) {
      const name = attr(face, 'style:name'), family = attr(face, 'svg:font-family');
      if (name && family && !fonts.has(name)) fonts.set(name, family.replace(/^['"]|['"]$/g, ''));
    }
    for (const list of descendants(part, 'text:list-style')) {
      const name = attr(list, 'style:name');
      if (name && !listStyles.has(name)) listStyles.set(name, list);
    }
  }
  /** A style and its parents, nearest first (at most 16, as styleProperty walks them). */
  const chain = (name) => {
    const out = [];
    for (let style = styles.get(name ?? ''), depth = 0; style && depth < 16; style = styles.get(attr(style, 'style:parent-style-name') ?? ''), depth++) out.push(style);
    return out;
  };
  const property = (name, tag, key) => {
    for (const style of chain(name)) {
      const value = attr(child(style, tag), key);
      if (value) return value;
    }
    return undefined;
  };
  const defined = (tag) => new Map(parts.flatMap((part) => (part ? descendants(part, tag) : [])).map((element) => [attr(element, 'draw:name'), element]));
  return { styles, fonts, listStyles, chain, property, gradients: defined('draw:gradient'), pictures: defined('draw:fill-image'), opacities: defined('draw:opacity') };
}

/** The run formatting one `style:text-properties` sets (parseStyles), explicit offs kept as false. */
function textProperties(props, fonts) {
  if (!props) return {};
  const out = {};
  const weight = attr(props, 'fo:font-weight');
  if (weight) out.bold = weight === 'bold' || /^[6-9]00$/.test(weight);
  const style = attr(props, 'fo:font-style');
  if (style) out.italic = style === 'italic' || style === 'oblique';
  const underline = attr(props, 'style:text-underline-style');
  if (underline) out.underline = underline !== 'none';
  const through = attr(props, 'style:text-line-through-style');
  if (through) out.strikethrough = through !== 'none';
  const size = lengthToPt(attr(props, 'fo:font-size'));
  if (size && size > 0) out.fontSize = Math.round(size * 10) / 10;
  const color = hexColor(attr(props, 'fo:color'));
  if (color) out.color = color;
  const fontName = attr(props, 'style:font-name');
  const family = (fontName && fonts.get(fontName)) ?? attr(props, 'fo:font-family')?.replace(/^['"]|['"]$/g, '');
  if (family) out.fontFamily = family;
  const position = attr(props, 'style:text-position');
  if (position?.startsWith('super')) out.superscript = true;
  else if (position?.startsWith('sub')) out.subscript = true;
  return out;
}

// ── Text ───────────────────────────────────────────────────────────────────────────────────────────────
/** Formatting from the styles named, nearest first: a nearer style's setting wins. */
function formatting(index, names) {
  const out = {};
  for (const name of names) for (const style of index.chain(name)) {
    const own = textProperties(child(style, 'style:text-properties'), index.fonts);
    for (const [key, value] of Object.entries(own)) if (!(key in out)) out[key] = value;
  }
  return out;
}

/** A paragraph's runs: text with the formatting of its spans, paragraph and frame. */
function paragraphRuns(index, paragraph, inherited) {
  const runs = [];
  const own = attr(paragraph, 'text:style-name');
  const push = (text, styleNames, link) => {
    if (!text) return;
    const format = formatting(index, [...styleNames, own, ...inherited].filter(Boolean));
    const last = runs[runs.length - 1];
    if (last && !link && !last.link && JSON.stringify(last.format) === JSON.stringify(format)) last.text += text;
    else runs.push({ text, format, ...(link ? { link } : {}) });
  };
  const walk = (node, styleNames, link) => {
    for (const part of node.children ?? []) {
      if (part.type === 'text' || part.type === 'cdata') { push(part.text.replace(/[\t\n\r ]+/g, ' '), styleNames, link); continue; }
      if (part.type !== 'element') continue;
      switch (part.name) {
        case 'text:span': walk(part, [attr(part, 'text:style-name'), ...styleNames], link); break;
        case 'text:a': walk(part, styleNames, attr(part, 'xlink:href') ?? link); break;
        case 'text:s': push(' '.repeat(Math.min(Math.max(Number(attr(part, 'text:c')) || 1, 1), 64)), styleNames, link); break;
        case 'text:tab': push('\t', styleNames, link); break;
        case 'text:line-break': push('\n', styleNames, link); break;
        // Fields show their text; annotations, notes and bookmarks are not the paragraph's text.
        case 'office:annotation': case 'office:annotation-end': case 'text:note': case 'text:bookmark': case 'text:bookmark-start': case 'text:bookmark-end': break;
        default: walk(part, styleNames, link);
      }
    }
  };
  walk(paragraph, [], undefined);
  // ODF collapses runs of white space (as XML text) at the paragraph's edges.
  if (runs.length) { runs[0].text = runs[0].text.replace(/^ +/, ''); runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/ +$/, ''); }
  return runs.filter((run) => run.text);
}

/** Whether a paragraph starts or ends with a space it writes as one (`text:s`), which matters where it stands beside an equation. */
function edgeSpaces(paragraph) {
  const at = (last) => { for (let node = paragraph; node; node = last ? node.children?.at(-1) : node.children?.[0]) if (node.name === 'text:s') return true; return false; };
  const starts = at(false), tail = paragraph.text.at(-1) === ' ', ends = tail || at(true);
  return { ...(starts ? { starts } : {}), ...(ends ? { ends } : {}) };
}

/** Whether a list style's level draws a number, a bullet or nothing (listStyleKind, per level). */
function listLevelKind(index, styleName, level) {
  const list = index.listStyles.get(styleName ?? '');
  if (!list) return undefined;
  const levelStyle = elements(list).find((l) => Number(attr(l, 'text:level')) === level + 1);
  if (!levelStyle) return undefined;
  if (levelStyle.name === 'text:list-level-style-number') return attr(levelStyle, 'style:num-format') ? 'ordered' : 'none';
  if (levelStyle.name === 'text:list-level-style-bullet') return attr(levelStyle, 'text:bullet-char') ? 'bullet' : 'none';
  if (levelStyle.name === 'text:list-level-style-image') return 'bullet';
  return undefined;
}

/** The paragraphs of a text box (or a shape's text), lists flattened with their level. */
function textParagraphs(index, box, inherited) {
  const out = [];
  const walk = (node, list) => {
    for (const element of elements(node)) {
      if (element.name === 'text:p' || element.name === 'text:h') {
        const id = attr(element, 'xml:id') ?? attr(element, 'text:id');
        out.push({ runs: paragraphRuns(index, element, inherited), ...(id ? { id } : {}), ...edgeSpaces(element), list, align: alignOf(index, [attr(element, 'text:style-name'), ...inherited]) });
      } else if (element.name === 'text:list') {
        const level = list ? list.level + 1 : 0;
        const styleName = attr(element, 'text:style-name') ?? list?.styleName;
        const kind = listLevelKind(index, styleName, level);
        for (const item of elements(element)) {
          if (item.name !== 'text:list-item' && item.name !== 'text:list-header') continue;
          walk(item, { level, styleName, kind: item.name === 'text:list-header' ? 'none' : kind });
        }
      } else if (element.name === 'text:section') walk(element, list);
    }
  };
  walk(box, undefined);
  return out;
}

/**
 * A paragraph's horizontal alignment, logical (start, center, end or justify): fo:text-align from its own paragraph
 * style chain, else from the styles it inherits (the frame's text style, then its graphic style chain). undefined when
 * none sets it. left and right turn into start and end, swapped in right-to-left text (style:writing-mode rl-tb).
 */
function alignOf(index, styleNames) {
  const first = (key) => styleNames.map((name) => index.property(name, 'style:paragraph-properties', key)).find(Boolean);
  const value = first('fo:text-align');
  const rtl = /^rl/.test(first('style:writing-mode') ?? '');
  return { start: 'start', left: rtl ? 'end' : 'start', center: 'center', end: 'end', right: rtl ? 'start' : 'end', justify: 'justify' }[value ?? ''];
}

/** Where a frame's or shape's text area sits across it (draw:textarea-horizontal-align), as a logical alignment. */
function textAreaAlign(index, styleName) {
  const value = index.property(styleName, 'style:graphic-properties', 'draw:textarea-horizontal-align');
  return { left: 'start', center: 'center', right: 'end' }[value ?? ''];
}

// ── Tables ─────────────────────────────────────────────────────────────────────────────────────────────
const ROW_GROUPS = new Set(['table:table-header-rows', 'table:table-rows', 'table:table-row-group']);
/** A table's rows in document order, those in row groups included (chartUtils.ts tableRows), each with whether it is a header row. */
function tableRows(table) {
  const rows = [], pending = [...elements(table)].reverse().map((element) => ({ element, header: false }));
  while (pending.length) {
    const { element, header } = pending.pop();
    if (element.name === 'table:table-row') rows.push({ row: element, header });
    else if (ROW_GROUPS.has(element.name)) {
      const inHeader = header || element.name === 'table:table-header-rows';
      for (const nested of [...elements(element)].reverse()) pending.push({ element: nested, header: inHeader });
    }
  }
  return rows;
}
const repeats = (value, max) => Math.min(Math.max(Math.floor(Number(value)) || 1, 1), max);

function readTable(index, table, inherited) {
  const rows = [];
  let headerRows = 0;
  for (const { row, header } of tableRows(table)) {
    const count = repeats(attr(row, 'table:number-rows-repeated'), MAX_TABLE_ROWS - rows.length);
    const cells = [];
    for (const cell of elements(row)) {
      if (cell.name !== 'table:table-cell' && cell.name !== 'table:covered-table-cell') continue;
      const width = repeats(attr(cell, 'table:number-columns-repeated'), MAX_TABLE_COLUMNS - cells.length);
      const value = cell.name === 'table:covered-table-cell' ? [] : textParagraphs(index, cell, inherited);
      for (let i = 0; i < width && cells.length < MAX_TABLE_COLUMNS; i++) cells.push(value);
    }
    for (let i = 0; i < count && rows.length < MAX_TABLE_ROWS; i++) rows.push(cells);
    if (header && rows.length === headerRows + count) headerRows = rows.length;
  }
  // LibreOffice Impress marks a table's styled first row on the table (table:use-first-row-styles).
  const firstRowStyled = attr(table, 'table:use-first-row-styles') === 'true';
  return { rows, header: headerRows > 0 || firstRowStyled };
}

// ── Charts (chartUtils.ts extractOdfChartData) ─────────────────────────────────────────────────────────
const ODF_CHART_TYPES = { bar: 'bar', line: 'line', area: 'area', circle: 'pie', ring: 'doughnut', scatter: 'scatter', bubble: 'bubble', radar: 'radar', 'filled-radar': 'filled-radar', stock: 'stock', surface: 'surface' };
const isBlankOdfValue = (value) => { const v = value.trim(); return v === '' || /^[-+]?(?:1\.#)?nan$/i.test(v); };

/** What each mark of each series is painted with, and whether its value stands at it. */
function chartPaint(index, elements, count, plotProperty) {
  return elements.map((series, i) => {
    const kind = (attr(series, 'chart:class') ?? '').replace(/^chart:/, ''), own = attr(series, 'chart:style-name');
    const look = (styles) => {
      const read = (family, key) => styles.map((name) => index.property(name, family, key)).find((value) => value !== undefined), line = kind === 'line' || kind === 'radar' || kind === 'scatter';
      const shown = read('style:chart-properties', 'chart:data-label-number') ?? plotProperty('chart:data-label-number');
      return { color: hexColor(line ? read('style:graphic-properties', 'svg:stroke-color') : read('style:graphic-properties', 'draw:fill') === 'none' ? undefined : read('style:graphic-properties', 'draw:fill-color')), label: Boolean(shown && shown !== 'none') };
    };
    const points = [];
    for (const point of childrenNamed(series, 'chart:data-point')) {
      const style = attr(point, 'chart:style-name'), times = repeats(attr(point, 'chart:repeated'), count - points.length);
      for (let k = 0; k < times && points.length < count; k++) points.push(style ? look([style, own]) : look([own]));
    }
    while (points.length < count) points.push(look([own]));
    return points;
  });
}

export function readOdfChart(doc) {
  const chart = descendants(doc, 'chart:chart')[0];
  if (!chart) return undefined;
  const titleNode = child(chart, 'chart:title');
  const title = titleNode ? descendants(titleNode, 'text:p').map(textOf).join(' ').trim() || undefined : undefined;
  const legend = child(chart, 'chart:legend');
  const chartIndex = styleIndex([doc]);
  const plotArea = child(chart, 'chart:plot-area');
  const plotProperty = (key) => chartIndex.property(attr(plotArea, 'chart:style-name'), 'style:chart-properties', key);
  const kind = ODF_CHART_TYPES[(attr(chart, 'chart:class') ?? '').replace(/^chart:/, '')];
  const seriesElements = plotArea ? childrenNamed(plotArea, 'chart:series') : [];
  const seriesKinds = seriesElements.map((series) => ODF_CHART_TYPES[(attr(series, 'chart:class') ?? '').replace(/^chart:/, '')] ?? kind);
  const axisTitle = (dimension, name) => {
    const axis = (plotArea ? childrenNamed(plotArea, 'chart:axis') : []).find((a) => attr(a, 'chart:dimension') === dimension && (name === undefined || attr(a, 'chart:name') === name));
    const node = axis && child(axis, 'chart:title');
    return node ? descendants(node, 'text:p').map(textOf).join(' ').trim() || undefined : undefined;
  };
  const axisStyle = (name) => attr((plotArea ? childrenNamed(plotArea, 'chart:axis') : []).find((a) => attr(a, 'chart:name') === name), 'chart:style-name');
  /** The number format a chart style writes its labels in. */
  const numberFormat = (style) => {
    const name = attr(descendants(doc, 'style:style').find((entry) => attr(entry, 'style:name') === style), 'style:data-style-name'), found = name && ['number:number-style', 'number:percentage-style', 'number:currency-style'].flatMap((tag) => descendants(doc, tag)).find((entry) => attr(entry, 'style:name') === name), number = found && child(found, 'number:number');
    if (!number) return undefined;
    const words = (entries) => entries.map((entry) => (entry.name === 'number:text' || entry.name === 'number:currency-symbol' ? textOf(entry) : '')).join(''), parts = elements(found), at = parts.indexOf(number), percent = found.name === 'number:percentage-style', places = attr(number, 'number:decimal-places');
    return { prefix: words(parts.slice(0, at)), suffix: words(parts.slice(at + 1)).replace(percent ? /^\s?%/ : /^$/, ''), percent, decimals: places === undefined ? undefined : Number(places), grouped: attr(number, 'number:grouping') === 'true', scaled: Number(attr(number, 'number:display-factor') ?? 1) !== 1 };
  };
  // The numbers a value axis runs between, where the file sets both.
  const axisScale = (name) => {
    const axis = (plotArea ? childrenNamed(plotArea, 'chart:axis') : []).find((a) => attr(a, 'chart:name') === name), [min, max] = ['chart:minimum', 'chart:maximum'].map((key) => Number(chartIndex.property(attr(axis, 'chart:style-name'), 'style:chart-properties', key) ?? Number.NaN));
    return Number.isFinite(min) && Number.isFinite(max) ? { min, max } : undefined;
  };
  const table = descendants(chart, 'table:table')[0];
  const series = [], labels = [];
  if (table) {
    const rows = tableRows(table).map(({ row }) => row);
    if (rows.length) {
      const header = childrenNamed(rows[0], 'table:table-cell');
      for (let j = 1; j < header.length && series.length < MAX_CHART_SERIES; j++) {
        const count = repeats(attr(header[j], 'table:number-columns-repeated'), MAX_CHART_SERIES - series.length);
        const name = descendants(header[j], 'text:p').map(textOf).join(' ').trim();
        for (let k = 0; k < count; k++) series.push({ name: name || `Series ${series.length + 1}`, values: [] });
      }
      for (let i = 1; i < rows.length && labels.length < MAX_CHART_POINTS; i++) {
        const cells = childrenNamed(rows[i], 'table:table-cell');
        if (!cells.length) continue;
        const label = descendants(cells[0], 'text:p').map(textOf).join(' ').trim();
        labels.push(label);
        const point = labels.length - 1;
        let at = 0;
        for (let j = 1; j < cells.length && at < series.length; j++) {
          const count = repeats(attr(cells[j], 'table:number-columns-repeated'), series.length - at);
          const raw = attr(cells[j], 'office:value') ?? (descendants(cells[j], 'text:p').map(textOf).join('') || '');
          const value = isBlankOdfValue(raw) ? null : Number(raw);
          for (let k = 0; k < count; k++) series[at++].values[point] = Number.isFinite(value) ? value : null;
        }
      }
      for (const s of series) for (let p = 0; p < labels.length; p++) if (s.values[p] === undefined) s.values[p] = null;
    }
  }
  // Where the plot stands in the object, without the labels of its axes where the file says so.
  const region = plotArea && (childrenNamed(plotArea, 'chartooo:coordinate-region')[0] ?? plotArea), area = region && Object.fromEntries(['x', 'y', 'width', 'height'].map((key) => [key, lengthToPt(attr(region, `svg:${key}`))]));
  return {
    // The x values of a scatter chart are a column of their own.
    skip: kind === 'scatter' ? Math.max(0, series.length - seriesElements.length) : 0, area: area && Object.values(area).every((value) => value !== undefined) && area.width > 0 && area.height > 0 ? area : undefined,
    kind, seriesKinds, secondary: seriesElements.map((series) => attr(series, 'chart:attached-axis') === 'secondary-y'), title, labels, series,
    // A bar chart draws horizontal bars only with chart:vertical (ODF's "bar" is a column chart otherwise).
    horizontal: plotProperty('chart:vertical') === 'true',
    stacked: plotProperty('chart:stacked') === 'true',
    percentage: plotProperty('chart:percentage') === 'true',
    markers: [plotProperty('chart:symbol-type'), ...seriesElements.map((series) => chartIndex.property(attr(series, 'chart:style-name'), 'style:chart-properties', 'chart:symbol-type'))].some((symbol) => symbol && symbol !== 'none'),
    joined: seriesElements.some((series) => (plotProperty('chart:lines') ?? chartIndex.property(attr(series, 'chart:style-name'), 'style:chart-properties', 'chart:lines')) !== 'false' && chartIndex.property(attr(series, 'chart:style-name'), 'style:graphic-properties', 'draw:stroke') === 'solid'),
    formats: seriesElements.map((series) => numberFormat(attr(series, 'chart:style-name')) ?? numberFormat(axisStyle(attr(series, 'chart:attached-axis') ?? 'primary-y'))), formatX: numberFormat(axisStyle('primary-x')),
    scale: axisScale('primary-y'), second: axisScale('secondary-y'),
    paint: chartPaint(chartIndex, seriesElements, labels.length, plotProperty),
    // A chart drawn without a legend says so: OPF gives a chart of several series one by itself.
    legend: legend ? { start: 'left', end: 'right', top: 'top', bottom: 'bottom' }[attr(legend, 'chart:legend-position')] : 'none',
    axisTitles: { x: axisTitle('x'), y: axisTitle('y'), second: axisTitle('y', 'secondary-y') },
  };
}

// ── Pictures ───────────────────────────────────────────────────────────────────────────────────────────
const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp' };
function base64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
/** A package member a frame names (`./Object 1`, `Pictures/x.png`), as its archive path. */
const memberPath = (href) => {
  if (!href || /^[a-z][a-z0-9+.-]*:/i.test(href)) return undefined;
  const path = decodeURIComponent(href.replace(/^\.\//, '').replace(/\/$/, ''));
  return path.split('/').some((part) => part === '..' || part === '') ? undefined : path;
};
function readPicture(entries, href) {
  const path = memberPath(href);
  if (!path || !entries[path]) return { missing: href ?? '' };
  const type = IMAGE_TYPES[path.split('.').pop().toLowerCase()];
  if (!type) return { unsupported: path };
  return { src: `data:${type};base64,${base64(entries[path])}`, path };
}

// ── Slides ─────────────────────────────────────────────────────────────────────────────────────────────
const SHAPE_ELEMENTS = new Set(['draw:custom-shape', 'draw:rect', 'draw:ellipse', 'draw:circle', 'draw:polygon', 'draw:polyline', 'draw:path', 'draw:regular-polygon']);
const LINE_ELEMENTS = new Set(['draw:line', 'draw:connector', 'draw:measure']);
// The frame a notes page prints its slide number in, which is not a note (ODP_NOTES_FURNITURE).
const NOTES_FURNITURE = new Set(['page-number']);

/** Where a shape is, in points: its box, unturned, and its rotation in degrees clockwise (placeOdpShape). */
function placement(element) {
  const width = lengthToPt(attr(element, 'svg:width')), height = lengthToPt(attr(element, 'svg:height'));
  let x = lengthToPt(attr(element, 'svg:x')), y = lengthToPt(attr(element, 'svg:y'));
  let rotation = 0;
  // `rotate (a) translate (x y)`: turned by a (radians, anticlockwise) about its corner, which the
  // translation then places; its box is about the same centre, unturned.
  const transform = /rotate\s*\(\s*(-?[\d.eE+-]+)\s*\)\s*translate\s*\(\s*([^\s)]+)\s+([^\s)]+)\s*\)/.exec(attr(element, 'draw:transform') ?? '');
  if (transform && width !== undefined && height !== undefined) {
    const angle = Number(transform[1]), tx = lengthToPt(transform[2]), ty = lengthToPt(transform[3]);
    if (Number.isFinite(angle) && tx !== undefined && ty !== undefined) {
      const cos = Math.cos(-angle), sin = Math.sin(-angle);
      const cx = tx + cos * width / 2 - sin * height / 2, cy = ty + sin * width / 2 + cos * height / 2;
      x = cx - width / 2; y = cy - height / 2;
      rotation = ((Math.round(-angle * 180 / Math.PI * 100) / 100) % 360 + 360) % 360;
    }
  }
  if (x === undefined || y === undefined || width === undefined || height === undefined) return undefined;
  return { x, y, width, height, rotation };
}

/**
 * A polyline's, polygon's or path's own outline as an SVG path with its viewBox (`draw:points` or `svg:d` in
 * `svg:viewBox` units), and whether it is closed; undefined for any other shape (a custom shape's enhanced geometry is
 * formulas, not a path).
 */
function outlineOf(element) {
  const viewBox = (attr(element, 'svg:viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  if (viewBox.length !== 4 || viewBox.some((value) => !Number.isFinite(value)) || viewBox[2] <= 0 || viewBox[3] <= 0) return undefined;
  const box = viewBox.join(' ');
  if (element.name === 'draw:polyline' || element.name === 'draw:polygon') {
    const numbers = (attr(element, 'draw:points') ?? '').trim().split(/[\s,]+/).map(Number);
    if (numbers.length < 4 || numbers.length % 2 || numbers.some((value) => !Number.isFinite(value))) return undefined;
    const pairs = [];
    for (let i = 0; i < numbers.length; i += 2) pairs.push(`${numbers[i]} ${numbers[i + 1]}`);
    const closed = element.name === 'draw:polygon';
    return { d: `M${pairs.join(' L')}${closed ? ' Z' : ''}`, viewBox: box, closed };
  }
  if (element.name === 'draw:path') {
    const d = attr(element, 'svg:d');
    return d && pathBox(d) ? { d, viewBox: box, closed: /z\s*$/i.test(d) } : undefined;
  }
  return undefined;
}

/** A custom shape's own outline when it is plain lines and curves in viewBox units; undefined when formulas place its points. */
function customOutline(element) {
  const geometry = child(element, 'draw:enhanced-geometry'), path = (attr(geometry, 'draw:enhanced-path') ?? '').trim(), viewBox = (attr(geometry, 'svg:viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  if (!/^M[MLCZN\d\s,.eE+-]*$/.test(path) || viewBox.length !== 4 || !viewBox.every(Number.isFinite) || !(viewBox[2] > 0 && viewBox[3] > 0)) return undefined;
  const d = path.replace(/\s*N\s*/g, ' ').trim();
  return pathBox(d) ? { d, viewBox: viewBox.join(' '), closed: /Z/.test(d) } : undefined;
}

/**
 * What a style fills with, from its `draw:fill` in the properties `tag`: `{ color }`, `{ gradient: { angle, stops } }` (OPF's angle,
 * 0 left to right, 90 top to bottom), `{ picture, repeat }`, or undefined for none. A gradient that is not linear keeps its colors
 * and runs top to bottom.
 */
function fillLook(index, entries, styleName, tag) {
  const prop = (key) => index.property(styleName, tag, key), kind = prop('draw:fill');
  if (kind === 'solid') { const color = hexColor(prop('draw:fill-color')); return color ? { color } : undefined; }
  if (kind === 'gradient') {
    const gradient = index.gradients.get(prop('draw:fill-gradient-name')), first = hexColor(attr(gradient, 'draw:start-color')), last = hexColor(attr(gradient, 'draw:end-color'));
    if (!first || !last) return undefined;
    const linear = attr(gradient, 'draw:style') === 'linear', written = attr(gradient, 'draw:angle') ?? '0', number = parseFloat(written) || 0;
    // Tenths of a degree, unless the unit is written; anticlockwise, from top to bottom.
    const turned = /deg/.test(written) ? number : /rad/.test(written) ? number * 180 / Math.PI : /grad/.test(written) ? number * 0.9 : number / 10;
    const own = childrenNamed(gradient, 'loext:gradient-stop').map((stop) => ({ color: hexColor(attr(stop, 'loext:color-value')), position: Number(attr(stop, 'svg:offset')) }));
    const stops = own.length > 1 && own.every((stop) => stop.color && stop.position >= 0 && stop.position <= 1) ? own : [{ color: first, position: 0 }, { color: last, position: 1 }];
    // The border: how far the first color holds before the change starts.
    const held = linear ? Math.min(Math.max(parseFloat(attr(gradient, 'draw:border')) || 0, 0), 99) / 100 : 0;
    if (held) stops.splice(0, stops.length, { ...stops[0], position: 0 }, ...stops.map((stop) => ({ ...stop, position: Math.round((held + stop.position * (1 - held)) * 1000) / 1000 })));
    const angle = linear ? ((Math.round(90 - turned) % 360) + 360) % 360 : 90;
    return { gradient: { angle, stops }, adapted: !linear };
  }
  if (kind === 'bitmap') {
    const picture = readPicture(entries, attr(index.pictures.get(prop('draw:fill-image-name')), 'xlink:href'));
    return picture.src ? { picture: picture.src, repeat: (prop('style:repeat') ?? 'repeat') === 'repeat' } : undefined;
  }
  return undefined;
}

/** The id a connector names a shape by (`draw:start-shape`, `draw:end-shape`): its draw:id, else its xml:id. */
const shapeId = (element) => attr(element, 'draw:id') ?? attr(element, 'xml:id');

/**
 * A text frame's own look (a framed text box, as diagrams draw them): its fill and outline only where its graphic
 * style chain sets them solid, and where its text sits. A frame of no fill and no outline draws only its text.
 */
function frameLook(index, styleName) {
  const prop = (key) => index.property(styleName, 'style:graphic-properties', key);
  const fill = prop('draw:fill') === 'solid' ? hexColor(prop('draw:fill-color')) : undefined;
  const stroked = prop('draw:stroke') === 'solid' || prop('draw:stroke') === 'dash';
  const stroke = stroked ? { color: hexColor(prop('svg:stroke-color')) ?? '#000000', width: lengthToPt(prop('svg:stroke-width')) } : undefined;
  const anchor = prop('draw:textarea-vertical-align');
  return { fill, stroke, padding: paddingOf(prop), anchor: anchor === 'middle' || anchor === 'bottom' || anchor === 'top' ? anchor : undefined };
}

// LibreOffice writes a connector's route (svg:d) in hundredths of a millimetre on the page.
const HMM_POINTS = 72 / 2540;

/**
 * A line or connector: its two ends in points, the shapes a connector is glued to (by shapeId), how it runs and its
 * line with any arrowheads (`draw:marker-start`, `draw:marker-end`). Undefined when an end has no position.
 */
function readLine(index, element, styleName) {
  const points = ['svg:x1', 'svg:y1', 'svg:x2', 'svg:y2'].map((key) => lengthToPt(attr(element, key)));
  if (points.some((value) => value === undefined)) return undefined;
  const [x1, y1, x2, y2] = points;
  const prop = (key) => index.property(styleName, 'style:graphic-properties', key);
  if (prop('draw:stroke') === 'none') return undefined;
  const type = attr(element, 'draw:type');
  // The route as drawn (an elbow or curved connector bends): kept when it starts at the connector's own start.
  let route;
  const d = attr(element, 'svg:d'), box = element.name === 'draw:connector' ? pathBox(d) : undefined;
  const first = /^\s*M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(d ?? '');
  if (box && first && Math.abs(Number(first[1]) * HMM_POINTS - x1) < 1 && Math.abs(Number(first[2]) * HMM_POINTS - y1) < 1) {
    route = { d, viewBox: box, box: { x: box.x * HMM_POINTS, y: box.y * HMM_POINTS, width: box.width * HMM_POINTS, height: box.height * HMM_POINTS } };
  }
  const glue = (key) => { const value = Number(attr(element, key)); return Number.isInteger(value) ? value : undefined; };
  return {
    kind: 'line', x1, y1, x2, y2, path: route,
    fromGlue: glue('draw:start-glue-point'), toGlue: glue('draw:end-glue-point'),
    paragraphs: textParagraphs(index, element, [attr(element, 'draw:text-style-name'), styleName]),
    from: element.name === 'draw:connector' ? attr(element, 'draw:start-shape') : undefined,
    to: element.name === 'draw:connector' ? attr(element, 'draw:end-shape') : undefined,
    route: element.name !== 'draw:connector' || type === 'line' ? 'straight' : type === 'curve' ? 'curved' : 'elbow',
    stroke: {
      color: hexColor(prop('svg:stroke-color')) ?? '#000000', width: lengthToPt(prop('svg:stroke-width')),
      dash: prop('draw:stroke') === 'dash', start: !!prop('draw:marker-start'), end: !!prop('draw:marker-end'),
    },
  };
}

/** How a custom shape is mirrored, as OPF's `flip`. */
function mirrored(element) {
  const geometry = child(element, 'draw:enhanced-geometry'), across = attr(geometry, 'draw:mirror-horizontal') === 'true', down = attr(geometry, 'draw:mirror-vertical') === 'true';
  return across && down ? 'both' : across ? 'horizontal' : down ? 'vertical' : undefined;
}

/** How a style locks an object: `true` with its content, `"design"` for its place and size, undefined for one that can be moved. */
function lockOf(index, styleName) {
  const words = (index.property(styleName, 'style:graphic-properties', 'style:protect') ?? '').split(/\s+/);
  return words.includes('position') ? (words.includes('content') ? true : 'design') : undefined;
}

/**
 * The pieces of a text with equations in it, which stand in a group beside one another, as one text: `items` are what the group holds.
 * Undefined for any other group.
 */
function sentenceOf(items, name) {
  if (items.length < 2 || !items.some(({ kind }) => kind === 'math') || !items.some(({ kind }) => kind === 'text')) return undefined;
  if (!items.every((item) => item.box && !item.box.rotation && (item.kind === 'math' || (item.kind === 'text' && !item.cls && !item.look.fill && !item.look.stroke && item.paragraphs.length === 1 && !item.paragraphs[0].list)))) return undefined;
  // Lines of text first; an equation is on the line whose middle is nearest.
  const middle = ({ box }) => box.y + box.height / 2, lines = [];
  for (const item of items.filter(({ kind }) => kind === 'text').sort((a, b) => middle(a) - middle(b))) {
    const last = lines.at(-1);
    if (last && Math.abs(last.middle - middle(item)) < item.box.height / 2) last.items.push(item);
    else lines.push({ middle: middle(item), height: item.box.height, items: [item] });
  }
  for (const item of items.filter(({ kind }) => kind === 'math')) {
    const line = lines.reduce((best, entry) => (Math.abs(entry.middle - middle(item)) < Math.abs(best.middle - middle(item)) ? entry : best));
    if (Math.abs(line.middle - middle(item)) > line.height && (middle(item) < line.middle || line === lines.at(-1))) lines.push({ middle: middle(item), height: item.box.height, items: [item] });
    else line.items.push(item);
  }
  const runs = [];
  lines.sort((a, b) => a.middle - b.middle).forEach((line, at) => {
    line.items.sort((a, b) => a.box.x - b.box.x).forEach((item, i) => {
      const last = runs.at(-1), own = item.kind === 'math' ? [{ text: item.words, math: item.tex, format: {} }] : item.paragraphs[0].runs, before = line.items[i - 1];
      // The gap between two pieces says whether there is a space between them, where neither of them does. A new line of the text is one too.
      const apart = before ? before.paragraphs?.[0].ends || item.paragraphs?.[0].starts || item.box.x - before.box.x - before.box.width > line.height * 0.15 : at > 0;
      if (last && own.length && apart) { if (!last.math) last.text += ' '; else if (own[0].math) runs.push({ text: ' ', format: {} }); else own[0] = { ...own[0], text: ` ${own[0].text}` }; }
      for (const run of own) {
        const open = runs.at(-1);
        if (open && !open.math && !run.math && !open.link && !run.link && JSON.stringify(open.format) === JSON.stringify(run.format)) open.text += run.text;
        else runs.push({ ...run });
      }
    });
  });
  const boxes = items.map(({ box }) => box), x = Math.min(...boxes.map((box) => box.x)), y = Math.min(...boxes.map((box) => box.y)), first = items.find(({ kind }) => kind === 'text');
  return { ...first, cls: name === 'Title' ? 'title' : undefined, ids: items.flatMap(({ ids }) => ids), box: { x, y, width: Math.max(...boxes.map((box) => box.x + box.width)) - x, height: Math.max(...boxes.map((box) => box.y + box.height)) - y, rotation: 0 }, paragraphs: [{ ...first.paragraphs[0], runs }] };
}

function readSlideItems(context, container, into, groupDepth = 0, groups = []) {
  const { index, entries, presets, diagnostics, slideNumber, where = `Slide ${slideNumber}` } = context;
  for (const element of elements(container)) {
    if (element.name === 'draw:g') {
      if (groupDepth < 16) {
        const inside = [], id = shapeId(element);
        readSlideItems(context, element, inside, groupDepth + 1, id ? [...groups, id] : groups);
        const line = sentenceOf(inside, attr(element, 'draw:name'));
        into.push(...(line ? [line] : inside));
      }
      continue;
    }
    if (element.name === 'presentation:notes' || /:annotation$/.test(element.name) || element.name === 'office:forms' || element.name.startsWith('anim:')) continue;
    const box = placement(element);
    const styleName = attr(element, 'presentation:style-name') ?? attr(element, 'draw:style-name');
    const inherited = [attr(element, 'draw:text-style-name'), styleName];
    // Every object knows the names an animation can call it by, and how it is locked.
    const own = shapeId(element), locked = lockOf(index, styleName), out = { push: (item) => into.push({ ...item, ids: own ? [...groups, own] : groups, ...(locked ? { locked } : {}) }) };
    if (element.name === 'draw:frame') {
      const cls = attr(element, 'presentation:class');
      const alt = (textOf(child(element, 'svg:title')) || textOf(child(element, 'svg:desc'))).trim() || undefined;
      const textBox = child(element, 'draw:text-box'), table = child(element, 'table:table'), ole = child(element, 'draw:object-ole'), object = child(element, 'draw:object') ?? (entries[`${memberPath(attr(ole, 'xlink:href'))}/content.xml`] ? ole : undefined), image = child(element, 'draw:image'), plugin = child(element, 'draw:plugin');
      if (plugin && !/^https:\/\//i.test(attr(plugin, 'xlink:href') ?? '')) diagnostics.push({ code: 'odp-clip-skipped', ...(slideNumber ? { slide: slideNumber } : {}), message: `${where}: a sound or video inside the file was left out${image ? '; its picture was imported' : ''}.`, path: memberPath(attr(plugin, 'xlink:href')) });
      if (textBox) out.push({ kind: 'text', cls, box, id: shapeId(element), look: frameLook(index, styleName), textAlign: textAreaAlign(index, styleName), paragraphs: textParagraphs(index, textBox, inherited) });
      else if (table) out.push({ kind: 'table', box, ...readTable(index, table, inherited) });
      else if (object) {
        const path = memberPath(attr(object, 'xlink:href'));
        const doc = path ? parsePart(entries, `${path}/content.xml`, false) : undefined;
        const chart = doc ? readOdfChart(doc) : undefined;
        const formula = doc && !chart ? readFormula(elements(doc)[0]) : undefined;
        if (chart) out.push({ kind: 'chart', box, chart, alt });
        else if (formula) out.push({ kind: 'math', box, ...formula });
        else diagnostics.push({ code: 'odp-object-skipped', ...(slideNumber ? { slide: slideNumber } : {}), message: `${where}: an embedded object that is neither a chart nor an equation was left out.`, ...(path ? { path } : {}) });
      } else if (/^https:\/\//i.test(attr(plugin, 'xlink:href') ?? '') && /^video\//.test(attr(plugin, 'draw:mime-type') ?? 'video/')) out.push({ kind: 'video', box, src: attr(plugin, 'xlink:href'), alt });
      else if (image) {
        const picture = readPicture(entries, attr(image, 'xlink:href'));
        if (picture.src) out.push({ kind: 'image', box, src: picture.src, alt });
        else diagnostics.push({ code: 'odp-picture-skipped', ...(slideNumber ? { slide: slideNumber } : {}), message: picture.unsupported ? `${where}: a picture in a format OPF does not take (${picture.unsupported}) was left out.` : `${where}: a picture whose file is not in the package was left out.`, path: picture.unsupported ?? picture.missing });
      } else if (cls && cls !== 'page-number' && cls !== 'header' && cls !== 'footer' && cls !== 'date-time') {
        // An empty placeholder (the prompt text the master shows): nothing on the slide.
      }
      continue;
    }
    if (SHAPE_ELEMENTS.has(element.name)) {
      const prop = (key) => index.property(styleName, 'style:graphic-properties', key);
      const geometryType = attr(descendants(element, 'draw:enhanced-geometry')[0], 'draw:type');
      const geometry = element.name === 'draw:ellipse' || element.name === 'draw:circle' ? 'ellipse' : element.name === 'draw:rect' ? 'rect' : presetOfOdfShape(geometryType, presets);
      const fill = prop('draw:fill') !== 'none' ? hexColor(prop('draw:fill-color') ?? '#729FCF') : undefined;
      const look = ['gradient', 'bitmap'].includes(prop('draw:fill')) ? fillLook(index, entries, styleName, 'style:graphic-properties') : undefined, fade = index.opacities.get(prop('draw:opacity-name'));
      // A transparency gradient is taken as the middle of its two ends.
      const opacity = fade ? ((parseFloat(attr(fade, 'draw:start')) || 0) + (parseFloat(attr(fade, 'draw:end')) || 0)) / 200 : /%$/.test(prop('draw:opacity') ?? '') ? Math.max(0, parseFloat(prop('draw:opacity')) / 100) : 1;
      const strokeColor = prop('draw:stroke') !== 'none' ? hexColor(prop('svg:stroke-color') ?? '#3465A4') : undefined;
      const strokeWidth = lengthToPt(prop('svg:stroke-width'));
      const anchor = prop('draw:textarea-vertical-align');
      out.push({
        kind: 'shape', box, id: shapeId(element), geometry, custom: !geometry, path: geometry ? undefined : element.name === 'draw:custom-shape' ? customOutline(element) : outlineOf(element), fill: look?.gradient ?? fill, picture: look?.picture,
        opacity: fill && opacity < 1 ? opacity : undefined, mirror: mirrored(element),
        arrows: { start: !!prop('draw:marker-start'), end: !!prop('draw:marker-end') }, stroke: strokeColor ? { color: strokeColor, width: strokeWidth } : undefined,
        padding: paddingOf(prop), anchor: anchor === 'middle' || anchor === 'bottom' || anchor === 'top' ? anchor : undefined,
        textAlign: textAreaAlign(index, styleName), paragraphs: textParagraphs(index, element, inherited),
      });
      continue;
    }
    if (LINE_ELEMENTS.has(element.name)) {
      const line = element.name === 'draw:measure' ? undefined : readLine(index, element, styleName);
      if (line) out.push(line);
      else diagnostics.push({ code: 'odp-line-skipped', ...(slideNumber ? { slide: slideNumber } : {}), message: `${where}: a line or connector was left out.` });
    }
  }
}

/** The comments of a page. LibreOffice writes them with a prefix of its own (`officeooo:annotation`). */
function readComments(page) {
  return threadsOf(elements(page).filter(({ name }) => /^[\w-]+:annotation$/.test(name)).map((note) => {
    const written = textOf(child(note, 'dc:date')).trim(), date = new Date(/(?:Z|[+-]\d\d:?\d\d)$/i.test(written) ? written : `${written.replace(/(\.\d{3})\d+$/, '$1')}Z`);
    return {
      name: attr(note, 'office:name'), parent: attr(note, 'loext:parent-name'), resolved: attr(note, 'loext:resolved') === 'true', x: lengthToPt(attr(note, 'svg:x')), y: lengthToPt(attr(note, 'svg:y')),
      author: textOf(child(note, 'dc:creator')).trim() || 'Unknown', ...(written && !Number.isNaN(date.getTime()) ? { created: date.toISOString().replace(/\.000Z$/, 'Z') } : {}),
      text: descendants(note, 'text:p').map(textOf).join('\n').trim(),
    };
  }));
}

function readNotes(index, page) {
  const notes = child(page, 'presentation:notes');
  if (!notes) return undefined;
  const lines = [];
  for (const frame of childrenNamed(notes, 'draw:frame')) {
    const cls = attr(frame, 'presentation:class');
    if (NOTES_FURNITURE.has(cls ?? '')) continue;
    const box = child(frame, 'draw:text-box');
    if (!box) continue;
    for (const paragraph of textParagraphs(index, box, [])) lines.push(paragraph.runs.map((run) => run.text).join(''));
  }
  const text = lines.join('\n').trim();
  return text || undefined;
}

/**
 * Reads an .odp package: its pages, their items in document order (the order they stack in), notes, backgrounds
 * and hidden state, plus the slide size and the document's metadata.
 */
export function readOdp(input, { presets }) {
  const entries = readInputZip(input);
  const mimetype = entries.mimetype ? decoder.decode(entries.mimetype).trim() : undefined;
  if (mimetype !== ODP_MIMETYPE && mimetype !== ODP_TEMPLATE_MIMETYPE) {
    throw new OPFOdpError('invalid-odp', mimetype ? `The package is ${mimetype}, not an OpenDocument presentation.` : 'ODP is missing its mimetype member.', { mimetype });
  }
  const content = parsePart(entries, 'content.xml', true);
  const stylesDoc = parsePart(entries, 'styles.xml', false);
  const meta = parsePart(entries, 'meta.xml', false);
  const index = styleIndex([content, stylesDoc]);
  const masterPages = new Map(stylesDoc ? descendants(stylesDoc, 'style:master-page').map((m) => [attr(m, 'style:name'), m]) : []);
  // The slide size: the first master page's page layout (style:page-layout-properties).
  const firstMaster = [...masterPages.values()][0];
  const layoutName = attr(firstMaster, 'style:page-layout-name');
  const layout = stylesDoc ? descendants(stylesDoc, 'style:page-layout').find((l) => attr(l, 'style:name') === layoutName) : undefined;
  const layoutProps = child(layout, 'style:page-layout-properties');
  const size = { width: lengthToPt(attr(layoutProps, 'fo:page-width')), height: lengthToPt(attr(layoutProps, 'fo:page-height')) };

  const presentation = descendants(content, 'office:presentation')[0];
  if (!presentation) throw new OPFOdpError('invalid-odp', 'ODP content.xml has no office:presentation body.', { path: 'content.xml' });
  const diagnostics = [];
  // A master page's own drawing (bands, pictures, logos), without its placeholders: every slide of it shows this behind its content.
  const art = new Map(), artOf = (name) => {
    if (!art.has(name)) {
      const items = [];
      if (masterPages.has(name)) readSlideItems({ index, entries, presets, diagnostics, slideNumber: undefined, where: `Master page "${name}"` }, masterPages.get(name), items);
      art.set(name, items.filter((item) => !item.cls));
    }
    return art.get(name);
  };
  const slides = childrenNamed(presentation, 'draw:page').map((page, i) => {
    const slideNumber = i + 1;
    const items = [];
    readSlideItems({ index, entries, presets, diagnostics, slideNumber }, page, items);
    const pageStyle = attr(page, 'draw:style-name');
    const master = masterPages.get(attr(page, 'draw:master-page-name') ?? '');
    // odpBackground: the page's own drawing-page fill, else its master page's.
    const shown = (key) => index.property(pageStyle, 'style:drawing-page-properties', key) !== 'false';
    const background = fillLook(index, entries, pageStyle, 'style:drawing-page-properties') ?? (shown('presentation:background-visible') ? fillLook(index, entries, attr(master, 'draw:style-name'), 'style:drawing-page-properties') : undefined);
    const behind = master && shown('presentation:background-objects-visible') ? artOf(attr(master, 'style:name')) : [];
    const filter = descendants(page, 'anim:transitionFilter')[0];
    const playback = readPlayback((key) => index.property(pageStyle, 'style:drawing-page-properties', key), Number(/^(\d+(?:\.\d+)?)s$/.exec(attr(filter, 'smil:dur') ?? '')?.[1]));
    const hidden = index.property(pageStyle, 'style:drawing-page-properties', 'presentation:visibility') === 'hidden';
    return { name: attr(page, 'draw:name'), items, comments: readComments(page), animations: readAnimations(page), notes: readNotes(index, page), background, behind, hidden, playback };
  });
  const metaRoot = meta ? descendants(meta, 'office:meta')[0] : undefined;
  const metaText = (name) => textOf(child(metaRoot, name)).trim() || undefined;
  return {
    slides, size, diagnostics,
    meta: { title: metaText('dc:title'), description: metaText('dc:description'), author: metaText('meta:initial-creator') ?? metaText('dc:creator'), language: metaText('dc:language') },
  };
}
