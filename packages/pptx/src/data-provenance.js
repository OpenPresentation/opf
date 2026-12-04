import {XMLParser} from 'fast-xml-parser';
import {rowCells} from '@openpresentation/opf';
import {checkFormat, checkImportedFormat, isValidFormat} from './format-check.js';
import {stripNumeralShape} from './numeral-shapes.js';
import {decodeTextTag, encodeTextTag} from './code-provenance.js';
import {currentTag, upgradeTag} from './legacy-tags.js';
import {chartUsesDataFields, isDatasetRef, fromExcelNumberFormat, resolveTableData, tableCellDisplayValue} from './chart-data.js';

// RR-54: chart and table data survive a PPTX round trip (core docs/chart-table-data.md).
//
// A native chart holds plotted values and a number format code per series; a native table holds cell text. Neither has a
// field for what the OPF author wrote: the top-level `datasets`, a chart's or table's dataset reference (`{dataset,
// fields}`), `chart.mapping`, DataColumn objects, the `datasource`, `query`, `retrieved`, `version`, `sha256` and `generator` keys of inline data, or a table cell's number value behind its formatted text.
// In `full` provenance mode the exporter records them as PresentationML customer-data tags, the mechanism of the other
// OPF records (uppercase-hex UTF-8 JSON, because PowerPoint's Tags API is case-insensitive):
//
//   OPF_DATASETS_V1  on p:presentation (beside OPF_DOCUMENT_V1): the whole `datasets` map, unused datasets included.
//   OPF_DATASOURCES_V1  beside it: the whole root `datasources` map (FR-04), unused data sources included. A dataset's `datasource` id
//                    and the provenance keys of a dataset or of inline chart data travel inside the records above, unchanged.
//   OPF_DATA_V1      on each chart or table graphic frame that uses one of the fields above:
//     chart  {v: 1, kind: 'chart', data, mapping?, highlight?, dataset?: hash, evidence: [hash]}   `data` is the authored
//            chart.data (a dataset reference, or inline columns with DataColumn objects and `source`); `evidence`
//            hashes the native caches (series names, categories, values and format codes) of the chart part(s) the frame
//            shows (the chartex part, and its classic fallback when it has no fallback picture); `dataset` hashes the referenced dataset, so a slide
//            pasted into a deck whose dataset of the same id holds other data keeps its values inline. `highlight` (FA-14) is
//            the authored chart.highlight: the native chart carries only the accent and muted colors it produced, which no
//            exact inference turns back into series and category names, and a chart with only a highlight records its inline `data`.
//     table  {v: 1, kind: 'table', table}                                a dataset-backed table, as authored
//            {v: 1, kind: 'table', headers: [[column, header, text]], cells: [[row, column, value, format, text]]}
//                                                                         an inline table: the DataColumn or formatted
//            headers and every number cell shown through a format, each with the text the native cell shows.
//
// Import restores a record only while its native evidence is unchanged: a chart while its caches hash the same (an edit in
// PowerPoint's Edit Data changes them), a dataset table while every native cell still shows the dataset's display text,
// and an inline table cell by cell while its native text, formatting and grid evidence is unchanged (RR-59).
// RR-59 adds `authored`, per-cell `evidence` and an `environment` hash of theme/table style parts; the legacy headers/cells
// fields remain readable by older importers. Exact authored style absence is restored only with all of this evidence. Otherwise the native values stay (with
// the format codes core maps back, src/chart-data.js) and a diagnostic names what was not restored. Tags are untrusted
// input: they are size-limited (16 MiB, the limit of the document tag), depth- and shape-checked, validated as OPF, and
// never executed; a record that fails a check, or that a restore cannot use, is reported and the native values stay.

export const DATA_TAG = 'OPF_DATA_V1';
export const DATASETS_TAG = 'OPF_DATASETS_V1';
export const DATASOURCES_TAG = 'OPF_DATASOURCES_V1';
const REL_TAGS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
const NS = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const TAGS_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.tags+xml';
const MAX_TAG_CHARS = 16 * 1024 * 1024;
// Datasets and records nest a few levels (datasets, id, rows, row, cell; a table cell's runs and style). A deeper value is
// not one the exporter writes, and is refused before anything recurses into it.
const MAX_DEPTH = 32;

const enc = new TextEncoder(), dec = new TextDecoder('utf-8', {fatal: true});
const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => object(value) && Object.hasOwn(value, key);
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const index = value => Number.isSafeInteger(value) && value >= 0;
// Key-sorted JSON, so the dataset hash does not depend on key order.
const canonical = value => JSON.stringify(value, (_key, item) => object(item) ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
function tooDeep(value) {
  const stack = [[value, 0]];
  while (stack.length) {
    const [item, depth] = stack.pop();
    if (item === null || typeof item !== 'object') continue;
    if (depth >= MAX_DEPTH) return true;
    for (const child of Object.values(item)) stack.push([child, depth + 1]);
  }
  return false;
}

/** The text a table cell value shows: strings and numbers as written, rich runs joined, null and absent as ''. */
export function cellText(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(run => typeof run === 'string' ? run : object(run) ? String(run.text ?? '') : '').join('');
  if (object(value)) return own(value, 'value') ? cellText(value.value) : typeof value.name === 'string' ? value.name : '';
  return String(value);
}

// ---------------------------------------------------------------------------
// Native evidence

const ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};
const decodeEntities = text => text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (_match, decimal, hex, name) => decimal ? String.fromCodePoint(Number(decimal)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : ENTITIES[name.toLowerCase()]);
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
// A cached number in Excel's 15 significant digits, so a resave that rewrites 0.30000000000000004 as 0.3 keeps the evidence. I6 (decks
// study): a line break in a cached string is one break, written LF (this exporter) or CR LF (a PowerPoint save).
const canonicalValue = text => NUMBER.test(text.trim()) && Number.isFinite(Number(text)) ? String(Number(Number(text).toPrecision(15))) : text.replace(/\r\n?/g, '\n');
// A General format code is left out: on a plain save PowerPoint writes <c:formatCode>General</c:formatCode> into every
// cache that has none (PptxGenJS writes none on pie and doughnut series), so General and no code are the same evidence.
const generalCode = code => /^\s*general\s*$/i.test(code);
// A format code is hashed in core's canonical form (fromExcelNumberFormat), because a plain PowerPoint save re-spells codes
// without changing what they show: `$#,##0.0` becomes `\$#,##0.0` and `#,##0 "units"` becomes `#,##0\ "units"` (native
// check opf#385). Core reads quoted and backslash-escaped literals and literal-safe characters to the same NumberFormat, so
// both spellings hash equal, while a real change (another number of decimals, another unit) still changes the hash. A code
// core cannot map is hashed as written; the `opf:` prefix keeps a mapped form apart from a verbatim code of the same text.
const formatEvidence = code => {
  const format = fromExcelNumberFormat(code);
  return typeof format === 'string' ? `format:opf:${format}` : `format:${code}`;
};
function hash(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

/** The hash of a chart part's cached data: series names, categories, values and number format codes, in order. */
export function chartEvidence(xml) {
  return cachedEvidence(xml, true);
}

/**
 * I6 (decks study): the hash of a chart part's cached series names, categories and values without their number format codes, or
 * undefined when the part shows a cached code. A chart this exporter writes shows its numbers through its own formats (every c:numFmt
 * and cx:numFmt has sourceLinked="0"), so a code in the cache is not on the slide, and a PowerPoint save rewrites cache codes it does
 * not show (`$#,##0"k"` to `General` on series whose labels are hidden). The data record stores this form beside chartEvidence's.
 */
export function chartValuesEvidence(xml) {
  return /\bsourceLinked="(?:1|true)"/.test(String(xml)) ? undefined : cachedEvidence(xml, false);
}

function cachedEvidence(xml, formats) {
  // RR-105: Office rewrites display captions from cx:rich to cx:txData/cx:v on save. A title is not cached data.
  // Exclude only ChartEx title subtrees; actual data points, series names and number formats keep their legacy evidence.
  const cached = String(xml).replace(/<cx:title\b[\s\S]*?<\/cx:title>/g, '');
  const parts = formats ? [] : ['values'];
  for (const match of cached.matchAll(/<(c:v|c:formatCode|cx:pt|cx:v)\b[^>]*>([^<]*)<\/\1>|<cx:lvl\b[^>]*?\bformatCode="([^"]*)"/g)) {
    // LH-106: the numeral-shape prefix a slide language adds (src/numeral-shapes.js) is not cached data: with or without it, the same evidence.
    const raw = match[3] !== undefined ? decodeEntities(match[3]) : match[1] === 'c:formatCode' ? decodeEntities(match[2]) : undefined;
    const code = raw === undefined ? undefined : stripNumeralShape(raw);
    if (code === undefined) parts.push(`${match[1]}:${canonicalValue(decodeEntities(match[2]))}`);
    else if (formats && !generalCode(code)) parts.push(formatEvidence(code));
  }
  return hash(parts.join('\u0000'));
}

/** Native cell text, formatting and table geometry, canonicalized independently of XML attribute order. */
export function tableCellEvidence(table, relationships = new Map(), {form = 'current'} = {}) {
  const related = value => {
    const ids = new Set(), stack = [value];
    while (stack.length) {
      const item = stack.pop();
      if (!item || typeof item !== 'object') continue;
      for (const [key, child] of Object.entries(item)) {
        if (/^r:(id|embed|link)$/.test(key) && typeof child === 'string') ids.add(child);
        else if (child && typeof child === 'object') stack.push(child);
      }
    }
    return ids.size ? {relationships: Object.fromEntries([...ids].sort().map(id => {
      const link = relationships.get(id);
      return [id, link ? {type: link.type, target: link.target, targetMode: link.targetMode} : null];
    }))} : {};
  };
  // 'raw' hashes the XML as written (records before opf-pptx#241); 'saved' rebuilds the form this exporter wrote from a
  // PowerPoint-saved copy of it, so such a record still matches a cell the save left alone. 'unshared' is 'current' before I6
  // (each cell's own edges as written), the form of the records written before it.
  const read = form === 'raw' ? value => value : form === 'saved' ? exporterForm : nativeDefaults;
  const properties = {properties: table?.['a:tblPr'], grid: read(table?.['a:tblGrid'])};
  const rows = array(table?.['a:tr']);
  const cells = rows.map(row => array(row?.['a:tc']).map(read));
  const shown = form === 'current' ? sharedEdges(cells) : cells;
  return rows.map((row, r) => array(row?.['a:tc']).map((cell, c) => hash(canonical({properties, row: read(Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'a:tc'))), cell: shown[r][c], ...related({properties, cell})}))));
}

// I6 (decks study): two neighboring cells each carry the line between them (the left cell's a:lnR and the right cell's a:lnL, the
// upper cell's a:lnB and the lower cell's a:lnT). A PowerPoint save makes each shared edge one line: the left or upper cell's wins and
// the other cell's copy is rewritten to it. The evidence reads every shared edge from the left or upper cell, so the export and its
// saved copy hash alike; an edge the save drew differently (its winner changed) still changes the hash.
function sharedEdges(rows) {
  const lines = cell => object(cell) && object(cell['a:tcPr']) ? cell['a:tcPr'] : {};
  return rows.map((row, r) => row.map((cell, c) => {
    if (!object(cell)) return cell;
    const next = {...lines(cell)};
    const share = (edge, neighbor, side) => {
      if (!object(neighbor)) return;
      const line = lines(neighbor)[side];
      if (line === undefined) delete next[edge]; else next[edge] = line;
    };
    if (c > 0) share('a:lnL', row[c - 1], 'a:lnR');
    if (r > 0) share('a:lnT', rows[r - 1]?.[c], 'a:lnB');
    if (!Object.hasOwn(cell, 'a:tcPr') && !Object.keys(next).length) return cell;
    return {...cell, 'a:tcPr': Object.keys(next).length ? next : ''};
  }));
}

// opf-pptx#241: a PowerPoint save drops attributes that hold their schema default and adds identity extensions, so the same
// table would hash differently. The evidence reads the native table with those defaults applied: an absent value and its
// default are one value (on a:tcPr: anchor t, margins 0.1 / 0.05 inch, anchorCtr 0, horzOverflow clip, vert horz; on a:pPr:
// marL 0, indent 0, algn l), whitespace between child elements, and the a16:colId / a16:rowId extensions PowerPoint adds to a:gridCol and a:tr are not content.
// Attribute order never mattered (canonical sorts keys). Records written before this fix hash the raw XML (legacy), and the
// importer still accepts that form for a file nobody changed.
// What this exporter wrote on every cell before the evidence read defaults: anchor on a:tcPr, and the whitespace PptxGenJS leaves
// after a:tcPr's children and after a:tcPr. A PowerPoint save removes all three; putting them back reproduces the recorded hash.
function exporterForm(value) {
  const cleaned = nativeDefaults(value, false);
  const rebuild = item => {
    if (Array.isArray(item)) return item.map(rebuild);
    if (!object(item)) return item;
    const out = {};
    for (const [key, child] of Object.entries(item)) out[key] = rebuild(child);
    if (Object.hasOwn(out, 'a:txBody') && Object.hasOwn(out, 'a:tcPr') && !Object.hasOwn(out, '#text')) {
      const properties = object(out['a:tcPr']) ? {...out['a:tcPr']} : {};
      if (!Object.hasOwn(properties, 'anchor')) properties.anchor = 't';
      if (!Object.hasOwn(properties, '#text') && Object.keys(properties).some(name => name.startsWith('a:'))) properties['#text'] = '  ';
      out['a:tcPr'] = properties;
      out['#text'] = ' ';
    }
    return out;
  };
  return rebuild(cleaned);
}
const PROPERTY_DEFAULTS = {
  'a:tcPr': {marL: '91440', marR: '91440', marT: '45720', marB: '45720', anchor: 't', anchorCtr: '0', horzOverflow: 'clip', vert: 'horz'},
  'a:pPr': {marL: '0', indent: '0', algn: 'l'}
};
const IDENTITY_EXTENSIONS = new Set(['a16:colId', 'a16:rowId']);
const attributeValue = (name, value) => {
  const text = String(value).trim();
  return name === 'anchorCtr' ? ({false: '0', off: '0', true: '1', on: '1'}[text.toLowerCase()] ?? text) : text;
};
function nativeDefaults(value, normalize = true) {
  if (Array.isArray(value)) return value.map(item => nativeDefaults(item, normalize));
  if (!object(value)) return value;
  const out = {};
  // Whitespace between child elements is not content (the exporter leaves some inside a:tcPr and a:tc; a save removes it).
  const hasChildren = Object.keys(value).some(name => /^[a-z][w-]*:/i.test(name) && !/^xml(ns)?:/i.test(name));
  for (const [key, item] of Object.entries(value)) {
    if (key === '#text' && normalize && hasChildren && typeof item === 'string' && !item.trim()) continue;
    if (key === 'a:extLst') {
      const kept = array(item?.['a:ext']).filter(ext => !(object(ext) && Object.keys(ext).filter(name => name !== 'uri').every(name => IDENTITY_EXTENSIONS.has(name))));
      if (kept.length) out[key] = {...item, 'a:ext': nativeDefaults(kept.length === 1 ? kept[0] : kept, normalize)};
      continue;
    }
    out[key] = nativeDefaults(item, normalize);
  }
  if (!normalize) return out;
  for (const [tag, defaults] of Object.entries(PROPERTY_DEFAULTS)) {
    if (!Object.hasOwn(out, tag)) continue;
    const properties = object(out[tag]) ? {...out[tag]} : {};
    for (const [name, fallback] of Object.entries(defaults)) if (Object.hasOwn(properties, name) && attributeValue(name, properties[name]) === fallback) delete properties[name];
    // No attributes and no children is the same as an empty element (the parser reads `<a:tcPr/>` as '').
    out[tag] = Object.keys(properties).length ? properties : '';
  }
  return out;
}

/** Theme and table-style edits can change effective cell formatting without changing the cell XML. */
export function tableEnvironmentEvidence(entries) {
  return hash(canonical(Object.fromEntries(Object.keys(entries).filter(path => /^ppt\/theme\/[^/]+\.xml$/.test(path) || path === 'ppt/tableStyles.xml').sort().map(path => [path, parser.parse(dec.decode(entries[path]))]))));
}

// ---------------------------------------------------------------------------
// Export

/** The hash of a dataset, or undefined when the map does not hold the id. */
const datasetHash = (datasets, id) => own(datasets, id) ? hash(canonical(datasets[id])) : undefined;

// Synthetic categories are recorded only when the exporter actually applied
// row-numbers. Binned histogram fallbacks do not opt in: their native values are
// counts, so restoring raw samples would give the imported column chart other data.
/** Authored chart data whose source form the native cache alone cannot preserve. */
export function chartDataRecord(chart, datasets, {rowNumbers = false, fallback = false} = {}) {
  // LH-60: a chart drawn as core's fallback (a box per series writes its rows as one group) records its authored data, so import restores it.
  // A scatter series caches only its X/Y coordinates. Its authored point names and first-column heading need the data tag.
  // FR-07: a chart with bands, and a bullet chart, record them as authored (the 0.37 form; no older importer is served).
  const banded = Array.isArray(chart?.bands) || chart?.type === 'bullet';
  // I3 (decks study): the stated colors, data labels and legend, which the native chart shows only as what they drew (softened series
  // fills, label flags, a legend or none) and the import cannot read back as written.
  const options = object(chart) ? Object.fromEntries(CHART_OPTION_KEYS.filter(key => chart[key] !== undefined).map(key => [key, clone(chart[key])])) : {};
  const stated = Object.keys(options).length > 0;
  if (chart?.type !== 'scatter' && !rowNumbers && !fallback && !banded && !chartUsesDataFields(chart) && !object(chart?.highlight) && !stated) return undefined;
  const dataset = isDatasetRef(chart.data) ? datasetHash(datasets, chart.data.dataset) : undefined;
  return {v: 1, kind: 'chart', data: clone(chart.data), ...(chart.mapping !== undefined ? {mapping: clone(chart.mapping)} : {}), ...(object(chart.highlight) ? {highlight: clone(chart.highlight)} : {}), ...(dataset ? {dataset} : {}),
    ...(chart.type === 'bullet' ? {type: 'bullet'} : {}), ...(Array.isArray(chart.bands) ? {bands: clone(chart.bands)} : {}), ...(stated ? {options} : {})};
}

// I3: the chart keys a data record keeps as stated (`options`), restored while the chart still looks as exported (`look`).
const CHART_OPTION_KEYS = Object.freeze(['colors', 'dataLabels', 'legend']);
const looksParser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: true});

/**
 * I3 (decks study): the hash of what a chart part shows of its stated colors, data labels and legend: each series' fill and line
 * color and each data point's (c:dPt, cx:dataPt), the content and position of every label block that shows something, and the legend
 * position (or none). Text formatting, a label block that shows nothing (a PowerPoint save drops those) and the cached data are not part
 * of it. A recolored series, a label switched on or off and a moved or deleted legend change it.
 */
export function chartLookEvidence(xml) {
  const doc = looksParser.parse(String(xml));
  const space = doc['c:chartSpace'] ?? doc['cx:chartSpace'];
  const chart = space?.['c:chart'] ?? space?.['cx:chart'];
  const paint = node => {
    const fill = node?.['a:solidFill'], line = node?.['a:ln']?.['a:solidFill'];
    return [fill === undefined ? null : canonical(fill), line === undefined ? null : canonical(line), node?.['a:noFill'] !== undefined, node?.['a:ln']?.['a:noFill'] !== undefined];
  };
  const shownFlag = node => node !== undefined && node?.val !== '0' && node?.val !== 'false';
  const label = node => {
    if (!object(node) || shownFlag(node['c:delete'])) return null;
    const content = ['c:showVal', 'c:showCatName', 'c:showPercent', 'c:showSerName'].filter(name => shownFlag(node[name]));
    return content.length ? [content, node['c:dLblPos']?.val ?? null, nodeText(node['c:separator'])] : null;
  };
  const labels = block => {
    if (!object(block)) return null;
    const points = array(block['c:dLbl']).map(point => [String(point?.['c:idx']?.val), label(point)]).filter(([, shown]) => shown);
    const whole = label(block);
    return whole || points.length ? [whole, points] : null;
  };
  const parts = [];
  if (chart?.['c:plotArea']) {
    for (const [name, groups] of Object.entries(chart['c:plotArea'])) {
      if (!/^c:\w+Chart$/.test(name)) continue;
      for (const group of array(groups)) {
        parts.push([name, labels(group?.['c:dLbls'])]);
        for (const series of array(group?.['c:ser'])) parts.push([paint(series?.['c:spPr']), array(series?.['c:dPt']).map(point => [String(point?.['c:idx']?.val), paint(point?.['c:spPr'])]), labels(series?.['c:dLbls'])]);
      }
    }
    const legend = chart['c:legend'];
    parts.push(['legend', legend === undefined ? null : legend?.['c:legendPos']?.val ?? 'r']);
  } else if (chart?.['cx:plotArea']) {
    for (const series of array(chart['cx:plotArea']?.['cx:plotAreaRegion']?.['cx:series'])) {
      const shown = series?.['cx:dataLabels'];
      parts.push([series?.layoutId ?? null, paint(series?.['cx:spPr']), array(series?.['cx:dataPt']).map(point => [String(point?.idx), paint(point?.['cx:spPr'])]),
        shown === undefined ? null : [shown.pos ?? null, canonical(shown['cx:visibility'] ?? null)]]);
    }
    const legend = chart['cx:legend'];
    parts.push(['legend', legend === undefined ? null : legend?.pos ?? 'r']);
  }
  return hash(`look\u0000${canonical(parts)}`);
}
const nodeText = node => typeof node === 'string' ? node : object(node) && typeof node['#text'] === 'string' ? node['#text'] : null;

const SCHEME_SLOTS = Object.freeze({accent1: 'accent1', accent2: 'accent2', accent3: 'accent3', accent4: 'accent4', accent5: 'accent5', accent6: 'accent6', dk1: 'dark1', lt1: 'light1', dk2: 'dark2', lt2: 'light2'});
/**
 * I3: the series colors a classic chart part shows, in series order, as `chart.colors` entries (a theme slot or `#RRGGBB`): each series'
 * solid fill, or its solid line for a line or radar series. Undefined when a series has no such color, or one with color transforms.
 */
export function nativeSeriesColors(xml) {
  const plotArea = looksParser.parse(String(xml))?.['c:chartSpace']?.['c:chart']?.['c:plotArea'];
  const series = Object.entries(plotArea ?? {}).filter(([name]) => /^c:\w+Chart$/.test(name)).flatMap(([name, groups]) => array(groups).flatMap(group => array(group?.['c:ser']).map(entry => ({entry, line: /^c:(line|radar)Chart$/.test(name)}))))
    .sort((a, b) => Number(a.entry?.['c:order']?.val ?? 0) - Number(b.entry?.['c:order']?.val ?? 0));
  const colorOf = fill => {
    const keys = object(fill) ? Object.keys(fill) : [];
    if (keys.length !== 1) return undefined;
    const node = fill[keys[0]];
    if (!object(node) || Object.keys(node).some(key => key !== 'val')) return undefined;
    if (keys[0] === 'a:schemeClr') return SCHEME_SLOTS[node.val];
    return keys[0] === 'a:srgbClr' && /^[0-9A-Fa-f]{6}$/.test(String(node.val)) ? `#${String(node.val).toUpperCase()}` : undefined;
  };
  const colors = series.map(({entry, line}) => colorOf(line ? entry?.['c:spPr']?.['a:ln']?.['a:solidFill'] : entry?.['c:spPr']?.['a:solidFill']));
  return colors.length && colors.every(Boolean) ? colors : undefined;
}

/**
 * I3: the stated colors, data labels and legend of a chart record, restored over the imported chart while the chart part looks as
 * exported (`look`, chartLookEvidence of the current part). Returns the chart and which keys it restored. A changed look keeps what the
 * part shows, and a chart whose colors were stated gets the series colors the part now shows (src/index.js nativeSeriesColors).
 */
export function restoreChartOptions(chart, record, look, {report, nativeColors} = {}) {
  if (!object(chart) || !object(record?.options)) return {chart, restored: []};
  if (Array.isArray(record.look) && record.look.includes(look)) {
    const next = {...chart};
    for (const key of CHART_OPTION_KEYS) if (own(record.options, key)) next[key] = clone(record.options[key]);
    if (!validWith({chart: next})) {
      report?.({code: 'invalid-data-provenance', message: 'The chart colors, data labels or legend recorded at export do not form a valid chart; the chart imports the options it shows.'});
      return {chart, restored: []};
    }
    return {chart: next, restored: CHART_OPTION_KEYS.filter(key => own(record.options, key))};
  }
  const colors = own(record.options, 'colors') ? nativeColors?.() : undefined;
  report?.({code: 'chart-option-adapted', option: 'options', message: `The chart's series colors, data labels or legend changed after export, so the ${CHART_OPTION_KEYS.filter(key => own(record.options, key)).join(', ')} recorded at export ${Object.keys(record.options).length === 1 ? 'was' : 'were'} not restored; the chart imports what it now shows${colors ? ', its series colors included' : ''}.`});
  return colors && validWith({chart: {...chart, colors}}) ? {chart: {...chart, colors}, restored: []} : {chart, restored: []};
}

/**
 * Full table provenance: authored inline cells (with legacy numeric recovery fields), or a dataset reference. LH-106: a dataset table
 * records the language its number cells were shown in (`language`, when the slide has one), so import compares the text it showed.
 */
export function tableDataRecord(table, layout, language) {
  // FR-07: the color scale is not stored inside the table. A 0.36.0 importer validates the stored table and rejects a key it does not know,
  // which would drop the whole record; the scale rides in a top-level key of the record that importer ignores (see colorScaleRecord).
  const {colorScale, ...plain} = table;
  const scale = colorScaleRecord(colorScale, layout);
  if (isDatasetRef(plain)) return {v: 1, kind: 'table', table: clone(plain), ...(typeof language === 'string' ? {language} : {}), ...scale};
  table = plain;
  const hasHeaders = Array.isArray(table.columns) && table.columns.length > 0;
  const shown = (row, column) => cellText(layout?.rows?.[row]?.cells?.find(cell => cell.column === column)?.value);
  // A header's format: a DataColumn's or a header StyledTableCell's (both are the column format).
  const formatOf = value => object(value) && typeof value.format === 'string' ? value.format : undefined;
  const headers = [], cells = [];
  (hasHeaders ? table.columns : []).forEach((header, column) => {
    const format = formatOf(header);
    const dataColumn = object(header) && typeof header.name === 'string' && !own(header, 'value');
    if (dataColumn || format !== undefined) headers.push([column, clone(header), shown(0, column)]);
  });
  (table.rows ?? []).forEach((rowEntry, rowIndex) => {
    // FR-02: a row is an array of cells or an object { id, cells }; its position and cells are the same either way.
    const row = rowCells(rowEntry);
    row.forEach((cell, column) => {
      const value = own(cell, 'value') ? cell.value : cell;
      const format = own(cell, 'value') && typeof cell.format === 'string' ? cell.format : undefined;
      if (typeof value !== 'number') return;
      cells.push([rowIndex, column, value, format ?? null, shown(rowIndex + (hasHeaders ? 1 : 0), column)]);
    });
  });
  // FR-02: a row written as { id, cells } is stored as its array of cells. A 0.36.0 importer's table schema has no row object and would reject the
  // whole authored table; the row ids are in the slide record's entryIds (src/entry-ids.js), which puts the objects back on import.
  const stored = clone(table);
  if (Array.isArray(stored.rows)) stored.rows = stored.rows.map(rowCells);
  return {v: 1, kind: 'table', headers, cells, authored: stored, ...scale};
}

/**
 * FR-07: `colorScale: { scale, evidence }`: the authored scale and, for each cell it shaded, [body row, column, fill hex, text hex] as exported.
 * Import restores the scale while every one of those cells still has its fill. Absent without a scale.
 */
function colorScaleRecord(scale, layout) {
  if (!object(scale)) return {};
  const evidence = [];
  for (const row of layout?.rows ?? []) for (const cell of row.cells) {
    if (cell.header || !cell.scaled) continue;
    const bodyRow = cell.row - (layout.rows[0]?.cells.some(entry => entry.header) ? 1 : 0);
    evidence.push([bodyRow, cell.column, cell.scaled.fill.replace(/^#/, '').toUpperCase(), cell.scaled.text.replace(/^#/, '').toUpperCase()]);
  }
  return {colorScale: {scale: clone(scale), evidence}};
}

function relationshipsXml(entries, path) {
  const slash = path.lastIndexOf('/');
  return `${path.slice(0, slash + 1)}_rels/${path.slice(slash + 1)}.rels`;
}
const freeId = (rels, base) => { let id = base, index = 1; while (rels.includes(`Id="${id}"`)) id = `${base}${++index}`; return id; };
const tagPart = (name, value) => enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:tagLst xmlns:p="${NS}"><p:tag name="${name}" val="${encodeTextTag(name === DATA_TAG ? currentTag(value) : value)}"/></p:tagLst>`);

/**
 * Attach the data records to the finished package (`entries`: part path -> bytes, changed in place): one OPF_DATA_V1 tag
 * per recorded chart or table frame (both frames of a chartex chart share it) and OPF_DATASETS_V1 beside the document
 * tag. `records` maps generated frame names to records; `datasets` is the document's datasets map.
 */
export function attachDataProvenance(entries, {records, paths = new Map(), datasets, datasources, parseRelationships, report, chartXml=xml=>xml}) {
  // A record the importer would refuse (MAX_TAG_CHARS) is not written; the native values still export and import. `paths`
  // maps a frame name to the document path of its chart or table, which the diagnostic names.
  const fits = (value, path) => {
    if (enc.encode(JSON.stringify(value)).byteLength * 2 <= MAX_TAG_CHARS) return true;
    report?.({code: 'data-provenance-omitted', path, message: `The recorded ${path === 'datasets' ? 'datasets map' : path === 'datasources' ? 'data sources map' : 'chart or table data'} exceeds the ${MAX_TAG_CHARS / (1024 * 1024)} MiB tag limit, so it is not stored; the native values export and re-import, without the dataset references, mapping and formats.`});
    return false;
  };
  for (const [name, record] of [...records]) if (!fits(currentTag(record), paths.get(name) ?? name)) records.delete(name);
  const storedDatasets = object(datasets) && Object.keys(datasets).length && fits(datasets, 'datasets') ? datasets : undefined;
  const storedDatasources = object(datasources) && Object.keys(datasources).length && fits(datasources, 'datasources') ? datasources : undefined;
  if (!records.size && !storedDatasets && !storedDatasources) return;
  const types = [];
  const slides = Object.keys(entries).filter(path => /^ppt\/slides\/slide\d+\.xml$/.test(path)).sort((a, b) => Number(/(\d+)\.xml$/.exec(a)[1]) - Number(/(\d+)\.xml$/.exec(b)[1]));
  let count = 0;
  const seen = new Set();
  for (const path of slides) {
    let xml = dec.decode(entries[path]);
    const frames = [...xml.matchAll(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g)].map(match => match[0]);
    const named = frames.map(frame => frame.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1]).filter(name => records.has(name));
    if (!named.length) continue;
    const relationships = parseRelationships(entries, path);
    // Evidence first: every chart part a frame of that name shows (a chartex choice and, without a fallback picture, its classic fallback).
    const evidence = new Map(), looks = new Map();
    for (const frame of frames) {
      const name = frame.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1];
      const record = records.get(name);
      if (record?.kind !== 'chart') continue;
      const id = frame.match(/<(?:c|cx):chart\b[^>]*\br:id="([^"]+)"/)?.[1];
      const part = relationships.get(id)?.path;
      if (!part || !entries[part]) throw Error('Generated chart frame has no chart part.');
      const chart = chartXml(dec.decode(entries[part]));
      evidence.set(name, [...(evidence.get(name) ?? []), chartEvidence(chart), ...[chartValuesEvidence(chart)].filter(Boolean)]);
      // I3: what the part shows of the stated colors, labels and legend, read from the part as written.
      if (record.options) looks.set(name, [...(looks.get(name) ?? []), chartLookEvidence(dec.decode(entries[part]))]);
    }
    const relsPath = relationshipsXml(entries, path);
    let rels = dec.decode(entries[relsPath]);
    const ids = new Map();
    for (const name of new Set(named)) {
      if (seen.has(name)) throw Error(`Duplicate generated frame name ${name}.`);
      seen.add(name);
      const record = records.get(name);
      const native = record.kind === 'table' ? parser.parse(frames.find(frame => frame.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1] === name))?.['p:graphicFrame']?.['a:graphic']?.['a:graphicData']?.['a:tbl'] : undefined;
      const value = record.kind === 'chart' ? {...record, evidence: evidence.get(name) ?? [], ...(record.options ? {look: looks.get(name) ?? []} : {})} : {...record, evidence: tableCellEvidence(native, relationships), environment: tableEnvironmentEvidence(entries)};
      if (!fits(currentTag(value), paths.get(name) ?? name)) {records.delete(name); seen.delete(name); continue;}
      const part = `ppt/tags/opfData${++count}.xml`;
      if (entries[part]) throw Error('Colliding data tag part.');
      entries[part] = tagPart(DATA_TAG, value);
      types.push(part);
      const id = freeId(rels, `rIdOpfData${count}`);
      rels = rels.replace('</Relationships>', `<Relationship Id="${id}" Type="${REL_TAGS}" Target="../tags/opfData${count}.xml"/></Relationships>`);
      ids.set(name, id);
    }
    // RR-105: a chartex chart's fallback picture is the same object as its frame (src/chartex.js attachChartexFallbacks) and shares its tag.
    xml = xml.replace(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>|<mc:Fallback><p:pic>[\s\S]*?<\/p:pic>/g, frame => {
      const id = ids.get(frame.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1]);
      if (!id) return frame;
      const list = `<p:custDataLst><p:tags r:id="${id}"/></p:custDataLst>`;
      // CT_ApplicationNonVisualDrawingProps: custDataLst precedes extLst.
      return frame.replace(/<p:nvPr\s*\/>|<p:nvPr>([\s\S]*?)<\/p:nvPr>/, (_match, inner = '') => {
        if (/<p:custDataLst\b/.test(inner)) throw Error('Generated frame already has customer data.');
        const at = inner.search(/<p:extLst\b/);
        return `<p:nvPr>${at < 0 ? inner + list : inner.slice(0, at) + list + inner.slice(at)}</p:nvPr>`;
      });
    });
    entries[path] = enc.encode(xml);
    entries[relsPath] = enc.encode(rels);
  }
  if (seen.size !== records.size) throw Error('A recorded chart or table frame is missing from the package.');
  if (storedDatasets || storedDatasources) {
    const presentationXml = dec.decode(entries['ppt/presentation.xml']);
    const tag = [storedDatasets && `<p:tag name="${DATASETS_TAG}" val="${encodeTextTag(storedDatasets)}"/>`, storedDatasources && `<p:tag name="${DATASOURCES_TAG}" val="${encodeTextTag(storedDatasources)}"/>`].filter(Boolean).join('');
    const existing = /<p:custDataLst>\s*<p:tags r:id="([^"]+)"\s*\/>\s*<\/p:custDataLst>/.exec(presentationXml);
    if (existing) {
      // Join the document tag list (OPF_DOCUMENT_V1): CT_CustomerDataList holds one p:tags per element.
      const target = parseRelationships(entries, 'ppt/presentation.xml').get(existing[1]);
      if (target?.type !== REL_TAGS || !target.path || !entries[target.path]) throw Error('Presentation tag relationship is missing.');
      entries[target.path] = enc.encode(dec.decode(entries[target.path]).replace('</p:tagLst>', `${tag}</p:tagLst>`));
    } else {
      if (/<p:custDataLst\b/.test(presentationXml) || entries['ppt/tags/opfDatasets.xml']) throw Error('Colliding presentation customer data.');
      let presentationRels = dec.decode(entries['ppt/_rels/presentation.xml.rels']);
      const id = freeId(presentationRels, 'rIdOpfDatasets');
      // CT_Presentation: custDataLst precedes kinsoku, defaultTextStyle, modifyVerifier and extLst.
      const anchor = presentationXml.search(/<p:(kinsoku|defaultTextStyle|modifyVerifier|extLst)\b|<\/p:presentation>/);
      if (anchor < 0) throw Error('Generated presentation part has no closing element.');
      entries['ppt/presentation.xml'] = enc.encode(`${presentationXml.slice(0, anchor)}<p:custDataLst><p:tags r:id="${id}"/></p:custDataLst>${presentationXml.slice(anchor)}`);
      presentationRels = presentationRels.replace('</Relationships>', `<Relationship Id="${id}" Type="${REL_TAGS}" Target="tags/opfDatasets.xml"/></Relationships>`);
      entries['ppt/_rels/presentation.xml.rels'] = enc.encode(presentationRels);
      entries['ppt/tags/opfDatasets.xml'] = enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:tagLst xmlns:p="${NS}">${tag}</p:tagLst>`);
      types.push('ppt/tags/opfDatasets.xml');
    }
  }
  if (types.length) {
    const contentTypes = dec.decode(entries['[Content_Types].xml']);
    entries['[Content_Types].xml'] = enc.encode(contentTypes.replace('</Types>', types.map(part => `<Override PartName="/${part}" ContentType="${TAGS_TYPE}"/>`).join('') + '</Types>'));
  }
}

// ---------------------------------------------------------------------------
// Import

function readTags(entries, container, relationships, name) {
  const found = [];
  for (const link of array(container?.['p:tags'])) {
    const rel = relationships.get(link?.['r:id']);
    if (rel?.type !== REL_TAGS || rel.targetMode === 'External' || !rel.path || !entries[rel.path]) continue;
    found.push(...array(parser.parse(dec.decode(entries[rel.path]))?.['p:tagLst']?.['p:tag']).filter(tag => String(tag?.name ?? '').toUpperCase() === name));
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw Error(`Multiple ${name} tags.`);
  const value = found[0].val;
  if (typeof value !== 'string' || value.length > MAX_TAG_CHARS) throw Error(`Oversized or empty ${name} tag.`);
  const decoded = upgradeTag(decodeTextTag(value), name === DATASETS_TAG || name === DATASOURCES_TAG ? 'datasets' : 'data');
  if (tooDeep(decoded)) throw Error(`The ${name} tag nests deeper than ${MAX_DEPTH} levels.`);
  return decoded;
}

/** The stored data sources map (FR-04), or undefined. An unreadable or invalid record is reported and ignored. */
export function readDatasourcesTag(entries, presentationRoot, relationships, report) {
  try {
    const datasources = readTags(entries, presentationRoot?.['p:custDataLst'], relationships, DATASOURCES_TAG);
    if (datasources === undefined) return undefined;
    if (!object(datasources) || !Object.keys(datasources).length) throw Error('Invalid data sources record.');
    const checked = checkFormat({slides: [{title: 'Data sources'}], datasources});
    const [first] = checked.findings.filter(finding => finding.severity === 'error');
    if (!checked.valid) throw Error(`The stored data sources do not validate (${first?.path ?? ''} ${first?.message ?? ''}).`);
    return datasources;
  } catch (error) {
    report?.({code: 'invalid-data-provenance', path: 'datasources', message: `${error instanceof Error ? error.message : String(error)} The data sources recorded at export were not restored.`});
    return undefined;
  }
}

/** The stored datasets map, or undefined. An unreadable or invalid record is reported and ignored. */
export function readDatasetsTag(entries, presentationRoot, relationships, report, datasources) {
  try {
    const datasets = readTags(entries, presentationRoot?.['p:custDataLst'], relationships, DATASETS_TAG);
    if (datasets === undefined) return undefined;
    if (!object(datasets) || !Object.keys(datasets).length) throw Error('Invalid datasets record.');
    const report = checkFormat({slides: [{title: 'Datasets'}], datasets, ...(datasources ? {datasources} : {})});
    const [first] = report.findings.filter(finding => finding.severity === 'error');
    if (!report.valid) throw Error(`The stored datasets do not validate (${first?.path ?? ''} ${first?.message ?? ''}).`);
    return datasets;
  } catch (error) {
    report?.({code: 'invalid-data-provenance', path: 'datasets', message: `${error instanceof Error ? error.message : String(error)} The datasets recorded at export were not restored.`});
    return undefined;
  }
}

/** The OPF_DATA_V1 record of a graphic frame (parsed), or undefined. Throws on a malformed record. */
export function readDataTag(entries, frame, relationships) {
  const record = readTags(entries, frame?.['p:nvGraphicFramePr']?.['p:nvPr']?.['p:custDataLst'], relationships, DATA_TAG);
  if (record === undefined) return undefined;
  if (!object(record) || record.v !== 1 || !['chart', 'table'].includes(record.kind)) throw Error('Unsupported data provenance version.');
  if (record.kind === 'chart' && (!object(record.data) || !Array.isArray(record.evidence) || !record.evidence.every(item => typeof item === 'string'))) throw Error('Invalid chart data record.');
  if (record.kind === 'chart' && record.dataset !== undefined && typeof record.dataset !== 'string') throw Error('Invalid chart data record.');
  if (record.kind === 'chart' && record.highlight !== undefined && !object(record.highlight)) throw Error('Invalid chart data record.');
  if (record.kind === 'chart' && record.options !== undefined && (!object(record.options) || !Object.keys(record.options).every(key => CHART_OPTION_KEYS.includes(key)) || !Array.isArray(record.look) || !record.look.every(item => typeof item === 'string'))) throw Error('Invalid chart options record.');
  if (record.kind === 'table' && !(object(record.table) || (Array.isArray(record.headers) && Array.isArray(record.cells)))) throw Error('Invalid table data record.');
  // Inline table entries are [column, header, text] and [row, column, value, format, text]; their indices are array
  // indices (non-negative integers), never a key such as "__proto__" or "length".
  if (record.kind === 'table' && !object(record.table)) {
    const header = entry => Array.isArray(entry) && entry.length === 3 && index(entry[0]) && object(entry[1]) && typeof entry[2] === 'string';
    const cell = entry => Array.isArray(entry) && entry.length === 5 && index(entry[0]) && index(entry[1]) && typeof entry[2] === 'number' && Number.isFinite(entry[2])
      && (entry[3] === null || typeof entry[3] === 'string') && typeof entry[4] === 'string';
    if (!record.headers.every(header) || !record.cells.every(cell)) throw Error('Invalid table data record.');
  }
  if (record.kind === 'table' && record.authored !== undefined && !object(record.authored)) throw Error('Invalid authored table record.');
  if (record.kind === 'table' && record.language !== undefined && (typeof record.language !== 'string' || record.language.length > 64)) throw Error('Invalid table data record.');
  if (record.kind === 'table' && record.evidence !== undefined && (!Array.isArray(record.evidence) || !record.evidence.every(row => Array.isArray(row) && row.every(cell => typeof cell === 'string')) || typeof record.environment !== 'string')) throw Error('Invalid table evidence record.');
  if (record.kind === 'table' && record.authored !== undefined && record.evidence === undefined) throw Error('Authored table record has no native evidence.');
  if (record.kind === 'table' && record.colorScale !== undefined && !(object(record.colorScale) && object(record.colorScale.scale) && Array.isArray(record.colorScale.evidence)
    && record.colorScale.evidence.every(entry => Array.isArray(entry) && entry.length === 4 && index(entry[0]) && index(entry[1]) && entry.slice(2).every(hex => typeof hex === 'string' && /^[0-9A-F]{6}$/.test(hex))))) throw Error('Invalid table color scale record.');
  return record;
}

const validWith = (payload, datasets, datasources) => isValidFormat({slides: [{title: 'Data', ...payload}], ...(datasets ? {datasets} : {}), ...(datasources ? {datasources} : {})});
const validImportedTable = (table, nativeSource) => checkImportedFormat({slides: [{title: 'Data', table}]}, nativeSource).valid;

/**
 * The authored chart data while the native caches are unchanged: the imported chart (type and options) with the recorded
 * `data` and `mapping`. Otherwise the imported chart, and a diagnostic.
 */
export function restoreChartData(chart, record, evidence, {datasets, datasources, report}) {
  // `evidence` is the current hash, or the hashes of the forms the export may have read the same part in (opf#1431).
  if (![evidence].flat().some(value => record.evidence.includes(value))) {
    report({code: 'chart-data-provenance-changed', message: 'The chart\'s cached data or number formats changed after export (for example in Edit Data), so the authored data form, dataset reference, column mapping, column formats and data source recorded at export were not restored; the chart imports the values and formats it now shows.' + (record.highlight ? ' The chart highlight (series and categories named at export) was not restored either: its names refer to the data as exported.' : '')});
    return chart;
  }
  if (isDatasetRef(record.data) && !own(datasets, record.data.dataset)) {
    report({code: 'chart-dataset-unavailable', message: `The chart referenced dataset '${record.data.dataset}', which this package's datasets record does not hold (a slide pasted from another deck, or a missing record); the chart imports its values inline.`});
    return chart;
  }
  if (isDatasetRef(record.data) && record.dataset !== undefined && datasetHash(datasets, record.data.dataset) !== record.dataset) {
    report({code: 'chart-dataset-unavailable', message: `The chart referenced dataset '${record.data.dataset}', but this package's dataset of that id holds other data than at export (a slide pasted from another deck); the chart imports its values inline.`});
    return chart;
  }
  const {mapping: _mapping, highlight: _highlight, bands: _bands, ...rest} = chart;
  // FR-07: the authored bands and bullet type come back with the data they were drawn over.
  const restored = {...rest, ...(record.type === 'bullet' ? {type: 'bullet'} : {}), data: clone(record.data), ...(record.mapping !== undefined ? {mapping: clone(record.mapping)} : {}), ...(record.highlight !== undefined ? {highlight: clone(record.highlight)} : {}),
    ...(Array.isArray(record.bands) ? {bands: clone(record.bands)} : {})};
  if (!validWith({chart: restored}, isDatasetRef(record.data) ? datasets : undefined, datasources)) {
    report({code: 'invalid-data-provenance', message: 'The chart data recorded at export does not form a valid chart; the chart imports the values it shows.'});
    return chart;
  }
  return restored;
}

/** The authored table data where the native evidence is unchanged; edited native cells otherwise. */
/**
 * FR-07: the scale comes back when every cell it shaded still has the fill exported for it; those cells then lose their native fill (and
 * the text color exported with it), because the scale draws them. A refilled cell makes the scale plain cell fills (the native truth).
 * `checkAgainst` is the native table the fills are read from.
 */
function withColorScale(next, record, native, report, datasets) {
  const recorded = record.colorScale;
  if (!recorded) return next;
  const fillOf = (table, row, column) => { const cell = (Array.isArray(table.rows?.[row]) ? table.rows[row] : rowCells(table.rows?.[row]))[column]; return object(cell) && object(cell.style) && typeof cell.style.fill === 'string' ? cell.style.fill.replace(/^#/, '').toUpperCase() : undefined; };
  const refilled = recorded.evidence.filter(([row, column, fill]) => fillOf(native, row, column) !== fill).length;
  const unfill = (cell, text) => {
    if (!object(cell) || !object(cell.style)) return cell;
    const {fill, ...style} = cell.style;
    if (typeof style.color === 'string' && style.color.replace(/^#/, '').toUpperCase() === text) delete style.color;
    const {style: _style, ...rest} = cell;
    return Object.keys(style).length ? {...rest, style} : (Object.keys(rest).length === 1 && own(rest, 'value') ? rest.value : rest);
  };
  const candidate = {...next, colorScale: clone(recorded.scale)};
  const fits = isDatasetRef(next) ? validWith({table: candidate}, datasets) : validImportedTable(candidate, native);
  if (!refilled && fits) {
    if (Array.isArray(next.rows)) candidate.rows = next.rows.map(row => Array.isArray(row) ? [...row] : row);
    if (Array.isArray(candidate.rows)) for (const [row, column, , text] of recorded.evidence) if (Array.isArray(candidate.rows[row]) && column < candidate.rows[row].length) candidate.rows[row][column] = unfill(candidate.rows[row][column], text);
    return candidate;
  }
  report({code: 'table-color-scale-not-restored', message: refilled
    ? `The table's color scale was not restored: ${refilled} shaded ${refilled === 1 ? 'cell was' : 'cells were'} refilled after export, so the table imports its cell fills as plain fills.`
    : "The table's color scale was not restored: it does not fit the imported table (a column it names is gone), so the table imports its cell fills as plain fills."});
  return plainFills(next, recorded, native);
}

/**
 * The scale was not restored: every cell it shaded comes back with the fill (and the text color) it has in the native table, as a style on the
 * restored value (a number keeps its authored value and format). Cells the scale never shaded stay as restored. A dataset reference cannot carry
 * a cell fill, so such a table imports as the native table, its cells inline.
 */
function plainFills(next, recorded, native) {
  if (!Array.isArray(next.rows)) return native;
  const nativeCell = (row, column) => (Array.isArray(native.rows?.[row]) ? native.rows[row] : rowCells(native.rows?.[row]))[column];
  const rows = next.rows.map(row => Array.isArray(row) ? [...row] : row);
  for (const [row, column] of recorded.evidence) {
    const source = nativeCell(row, column);
    if (!Array.isArray(rows[row]) || column >= rows[row].length || !object(source) || !object(source.style) || typeof source.style.fill !== 'string') continue;
    const cell = rows[row][column];
    const current = object(cell) && own(cell, 'value') ? cell : {value: cell};
    rows[row][column] = {...current, style: {...(object(current.style) ? current.style : {}), fill: source.style.fill, ...(typeof source.style.color === 'string' ? {color: source.style.color} : {})}};
  }
  return {...next, rows};
}

export function restoreTableData(table, record, options) {
  const restored = restoreTableCells(table, record, options);
  // The scale applies to a restored table, not to the native cells of one whose data was not restored.
  if (!record.colorScale || restored === table || !object(restored) || !object(table)) return restored;
  return withColorScale(restored, record, table, options.report, options.datasets);
}

function restoreTableCells(table, record, {datasets, datasources, report, evidence: currentEvidence, olderEvidence = [], environment: environments}) {
  if (!object(table)) return table;
  // RR-105 (opf#1293): the environment now, and with the theme's exported heading and body faces back (exportedThemeView): a theme
  // font change made in PowerPoint is the document's (design.fontScheme), and the cells name the theme fonts, so it does not edit a cell.
  const environment = [environments].flat().find(value => value === record.environment) ?? [environments].flat()[0];
  // opf-pptx#241: a record written before the evidence read schema defaults hashes the raw XML (or, for a PowerPoint-saved copy, the
  // form rebuilt from it); a cell still matching one of those is unchanged.
  const evidence = currentEvidence?.map((row, r) => row.map((hash, c) => olderEvidence.map(older => older?.[r]?.[c]).find(older => older !== undefined && older === record.evidence?.[r]?.[c]) ?? hash));
  const columns = Array.isArray(table.columns) ? table.columns : undefined;
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const sameCell = (row, column) => record.environment === environment && record.evidence?.[row]?.[column] === evidence?.[row]?.[column];
  if (record.table) {
    if (record.evidence && (record.environment !== environment || canonical(record.evidence) !== canonical(evidence))) {
      report({code: 'table-data-provenance-changed', message: 'The table text, formatting or geometry changed after export; the dataset reference was not restored and native cells are retained.'});
      return table;
    }
    const id = record.table.dataset;
    if (!own(datasets, id)) {
      report({code: 'table-dataset-unavailable', message: `The table referenced dataset '${id}', which this package's datasets record does not hold; the table imports its cells inline.`});
      return table;
    }
    const resolved = resolveTableData(record.table, {datasets});
    const expectedHeaders = (resolved.columns ?? []).map(cellText);
    const language = typeof record.language === 'string' ? record.language : undefined;
    const expectedRows = resolved.rows.map(row => row.map((cell, column) => cellText(tableCellDisplayValue(cell, resolved.formats[column], language))));
    const same = expectedHeaders.length === (columns?.length ?? 0) && expectedHeaders.every((text, index) => text === cellText(columns[index]))
      && expectedRows.length === rows.length && expectedRows.every((row, index) => row.length === rows[index].length && row.every((text, column) => text === cellText(rows[index][column])));
    if (!same || !validWith({table: record.table}, datasets, datasources)) {
      report({code: 'table-data-provenance-changed', message: `The table's cells no longer show dataset '${id}' as exported, so the dataset reference was not restored; the table imports the cells it shows, inline.`});
      return table;
    }
    return clone(record.table);
  }
  if (record.authored) {
    if (!validWith({table: record.authored})) {
      report({code: 'invalid-data-provenance', message: 'The authored table recorded at export is invalid; native cells are retained.'});
      return table;
    }
    const authored = record.authored, headerOffset = authored.columns?.length ? 1 : 0;
    const expected = [...(headerOffset ? [authored.columns] : []), ...authored.rows.map(rowCells)];
    if (record.environment === environment && canonical(record.evidence) === canonical(evidence)) return clone(authored);
    const next = {...table, ...(columns ? {columns: [...columns]} : {}), rows: rows.map(row => [...row])};
    let changed = 0;
    expected.forEach((row, r) => row.forEach((cell, c) => {
      const target = r < headerOffset ? next.columns : next.rows[r - headerOffset];
      if (target && c < target.length && sameCell(r, c)) target[c] = clone(cell);
      else changed++;
    }));
    // LH-113: the authored highlight names rows by their key text; it is kept while every row it names still has that key.
    if (object(authored.highlight)) {
      if (validImportedTable({...next, highlight: authored.highlight}, table)) next.highlight = clone(authored.highlight);
      else report({code: 'table-data-provenance-changed', message: 'The table highlight was not restored: a row it names no longer has that text in its first cell; the native cell fills are retained.'});
    }
    if (!validImportedTable(next, table)) {
      report({code: 'table-data-provenance-changed', message: 'The authored cells no longer form a valid table with the native grid; native cells are retained.'});
      return table;
    }
    if (changed) report({code: 'table-data-provenance-changed', message: `${changed} authored table ${changed === 1 ? 'cell was' : 'cells were'} not restored because ${changed === 1 ? 'its' : 'their'} native text, formatting or geometry changed; native edits are retained.`});
    return next;
  }
  const next = {...table, ...(columns ? {columns: [...columns]} : {}), rows: rows.map(row => Array.isArray(row) ? [...row] : row)};
  let changed = 0;
  for (const entry of record.headers) {
    const [column, header, text] = Array.isArray(entry) ? entry : [];
    const current = next.columns?.[column];
    if (current === undefined || cellText(current) !== text) { changed++; continue; }
    // A DataColumn returns as authored; a formatted header cell keeps its imported value and style and regains its format.
    next.columns[column] = own(header, 'value') ? {...(object(current) && own(current, 'value') ? current : {value: current}), format: header.format} : clone(header);
  }
  for (const entry of record.cells) {
    const [row, column, value, format, text] = Array.isArray(entry) ? entry : [];
    const current = next.rows[row]?.[column];
    if (current === undefined || typeof value !== 'number' || cellText(current) !== text) { changed++; continue; }
    next.rows[row][column] = object(current) && own(current, 'value')
      ? {...current, value, ...(typeof format === 'string' ? {format} : {})}
      : typeof format === 'string' ? {value, format} : value;
  }
  if (!validImportedTable(next, table)) {
    report({code: 'invalid-data-provenance', message: 'The table number formats recorded at export do not form a valid table; the table imports the cells it shows.'});
    return table;
  }
  if (changed) report({code: 'table-data-provenance-changed', message: `${changed} recorded table ${changed === 1 ? 'cell no longer shows' : 'cells no longer show'} the text exported for ${changed === 1 ? 'it' : 'them'}, so ${changed === 1 ? 'its' : 'their'} number value and format were not restored; ${changed === 1 ? 'it imports' : 'they import'} the text shown.`});
  return next;
}
