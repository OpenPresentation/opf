import {XMLParser} from './xml.js';
import {cellContent, isCellObject, rowCells} from '@openpresentation/opf';
import {checkFormat, checkImportedFormat, isValidFormat} from './format-check.js';
import {stripNumeralShape} from './numeral-shapes.js';
import {decodeTextTag, encodeTextTag} from './code-provenance.js';
import {currentTag, upgradeTag} from './legacy-tags.js';
import {chartLookRecord, statedChartOptions, validChartLook} from './chart-look.js';
import {chartUsesDataFields, excelCode, isDatasetRef, fromExcelNumberFormat, resolveChartData, resolveTableData, tableCellDisplayValue} from './chart-data.js';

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
//            A chart that states colors, or data labels other than "none", also records them and its legend (`options`, `look`: src/chart-look.js, opf#1847). When that is
//            the only reason for the record (`lookOnly`), the data is there for importers from before 0.38.1 and is not restored.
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
  if (object(value)) return isCellObject(value) ? cellText(cellContent(value)) : typeof value.name === 'string' ? value.name : '';
  return String(value);
}

// ---------------------------------------------------------------------------
// Native evidence

const ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};
const decodeEntities = text => text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (_match, decimal, hex, name) => decimal ? String.fromCodePoint(Number(decimal)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : ENTITIES[name.toLowerCase()]);
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
// A cached number in Excel's 15 significant digits, so a resave that rewrites 0.30000000000000004 as 0.3 keeps the evidence. I6
// (decks study): a line break in a cached string is one break, written LF by this exporter and CR LF by a PowerPoint save. The
// exporter writes no CR, so the hashes it stores do not move.
const canonicalValue = text => NUMBER.test(text.trim()) && Number.isFinite(Number(text)) ? String(Number(Number(text).toPrecision(15))) : text.replace(/\r\n/g, '\n');
// A General format code is left out: on a plain save PowerPoint writes <c:formatCode>General</c:formatCode> into every
// cache that has none (the package writer writes none on pie and doughnut series), so General and no code are the same evidence.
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
  // RR-105: Office rewrites display captions from cx:rich to cx:txData/cx:v on save. A title is not cached data.
  // Exclude only ChartEx title subtrees; actual data points, series names and number formats keep their legacy evidence.
  const cached = String(xml).replace(/<cx:title\b[\s\S]*?<\/cx:title>/g, '');
  const parts = [];
  for (const match of cached.matchAll(/<(c:v|c:formatCode|cx:pt|cx:v)\b[^>]*>([^<]*)<\/\1>|<cx:lvl\b[^>]*?\bformatCode="([^"]*)"/g)) {
    // LH-106: the numeral-shape prefix a slide language adds (src/numeral-shapes.js) is not cached data: with or without it, the same evidence.
    const raw = match[3] !== undefined ? decodeEntities(match[3]) : match[1] === 'c:formatCode' ? decodeEntities(match[2]) : undefined;
    const code = raw === undefined ? undefined : stripNumeralShape(raw);
    if (code === undefined) parts.push(`${match[1]}:${canonicalValue(decodeEntities(match[2]))}`);
    else if (!generalCode(code)) parts.push(formatEvidence(code));
  }
  return hash(parts.join('\u0000'));
}

/**
 * A chart part with its series in the order of their c:order, the order this exporter writes them in. A PowerPoint save puts the chart
 * groups on the first axes before those on the second, so a line on second axes moves behind the reference lines.
 */
export function seriesInOrder(xml) {
  const pattern = /<c:ser>[\s\S]*?<\/c:ser>/g, order = series => Number(/<c:order\b[^>]*\bval="(\d+)"/.exec(series)?.[1] ?? 0);
  const sorted = (String(xml).match(pattern) ?? []).sort((left, right) => order(left) - order(right));
  return String(xml).replace(pattern, () => sorted.shift());
}

/**
 * I6 (decks study): the Excel code of each series column of a chart data record, by column name, for seriesCodesFromRecord. `type` is the
 * imported chart type (an XY chart's X column is not a series). A name two columns share with different codes has no code.
 */
export function recordedSeriesCodes(record, {type, datasets} = {}) {
  const codes = new Map(), ambiguous = new Set();
  const resolved = object(record) ? resolveChartData({type, data: record.data, ...(record.mapping !== undefined ? {mapping: record.mapping} : {})}, {datasets}) : undefined;
  if (!resolved?.ok) return codes;
  const add = (name, format) => {
    const code = excelCode(format);
    if (codes.has(name) && codes.get(name) !== code) ambiguous.add(name);
    codes.set(name, code);
  };
  resolved.columns.forEach((name, index) => { if (index >= (resolved.hasX ? 2 : 1)) add(name, resolved.formats[index]); });
  if (resolved.target) add(resolved.target.column, resolved.target.format);
  for (const name of ambiguous) codes.delete(name);
  return codes;
}

/**
 * I6 (decks study): a PowerPoint save rewrites the cache code of a series whose labels are hidden to `General`. That code is on no
 * slide: this exporter shows every number through its own c:numFmt (sourceLinked="0"), and a series without value labels shows none of
 * its own. Before hashing, such a series' `General` cache code is replaced with the code the record's own data gives its column
 * (`codes`, recordedSeriesCodes), found by the series name. Nothing else is replaced: a code changed to another code, `General` on a
 * series whose labels show values, a series whose name the record does not hold, or a part that shows a cached code anywhere
 * (sourceLinked="1") keeps its evidence, so a real number format edit is still chart-data-provenance-changed. The exporter writes no
 * `General` code on a series whose column has a code, so this is the identity on its own output.
 */
export function seriesCodesFromRecord(xml, codes) {
  const text = String(xml);
  if (!codes?.size || /\bsourceLinked="(?:1|true)"/.test(text)) return text;
  const showsValues = labels => labels !== undefined && !/^<c:dLbls>\s*<c:delete val="(?:1|true)"\/>/.test(labels) && /<c:showVal val="(?:1|true)"\/>/.test(labels);
  return text.replace(/<c:(\w+Chart)>[\s\S]*?<\/c:\1>/g, group => {
    const groupLabels = group.split(/<c:ser>[\s\S]*?<\/c:ser>/).join('').match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/)?.[0];
    return group.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, series => {
      if (showsValues(series.match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/)?.[0] ?? groupLabels)) return series;
      const name = /^<c:ser>\s*<c:idx\b[^>]*\/>\s*<c:order\b[^>]*\/>\s*<c:tx>[\s\S]*?<c:v>([^<]*)<\/c:v>[\s\S]*?<\/c:tx>/.exec(series)?.[1];
      const code = name === undefined ? undefined : codes.get(decodeEntities(name).replace(/\r\n/g, '\n'));
      if (code === undefined) return series;
      return series.replace(/<c:(val|yVal)>[\s\S]*?<\/c:\1>/g, values => values.replace(/<c:formatCode>([^<]*)<\/c:formatCode>/g, (cache, current) => generalCode(decodeEntities(current)) ? `<c:formatCode>${escapeXml(code)}</c:formatCode>` : cache));
    });
  });
}
const escapeXml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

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
  // PowerPoint-saved copy of it, so such a record still matches a cell the save left alone. 'shared' (I6) is 'current' with each
  // shared edge a save left as one line filled in from the neighbor (sharedEdges); the importer compares it, the exporter never stores it.
  // 'links' is 'current' with a link as it is written (records before linkForm).
  const read = form === 'raw' ? value => value : form === 'saved' ? exporterForm : nativeDefaults, links = form === 'current' || form === 'shared';
  const properties = {properties: table?.['a:tblPr'], grid: read(table?.['a:tblGrid'])};
  const rows = array(table?.['a:tr']);
  const cells = rows.map(row => array(row?.['a:tc']).map(cell => read(cell)));
  const shown = form === 'shared' ? sharedEdges(cells) : cells;
  const written = (row, cell, native) => ({properties, row: read(Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'a:tc'))), cell, ...related({properties, cell: native})});
  return rows.map((row, r) => array(row?.['a:tc']).map((cell, c) => hash(canonical(links ? linkForm(written(row, shown[r][c], cell)) : written(row, shown[r][c], cell)))));
}

// A PowerPoint save renumbers the relationships of a slide and drops the empty and default attributes of a link. The evidence of a cell
// with a link names its relationships by their order in the cell and leaves those attributes out.
const LINK_DEFAULTS = {invalidUrl: '', action: '', tgtFrame: '', tooltip: '', history: '1', highlightClick: '0', endSnd: '0'};
function linkForm({relationships, ...evidence}) {
  if (!relationships) return evidence;
  const order = new Map();
  const read = value => {
    if (Array.isArray(value)) return value.map(read);
    if (!object(value)) return value;
    return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => {
      if (/^r:(?:id|embed|link)$/.test(key) && Object.hasOwn(relationships, item)) {
        if (!order.has(item)) order.set(item, `link ${order.size + 1}`);
        return [[key, order.get(item)]];
      }
      if (!/^a:hlink(?:Click|MouseOver)$/.test(key) || !object(item)) return [[key, read(item)]];
      return [[key, read(Object.fromEntries(Object.entries(item).filter(([name, text]) => LINK_DEFAULTS[name] !== text && !(name === '#text' && !String(text).trim()))))]];
    }));
  };
  const cell = read(evidence);
  return {...cell, relationships: Object.fromEntries([...order].map(([id, name]) => [name, relationships[id]]))};
}

// I6 (decks study): this exporter writes both lines of a shared cell edge (the left cell's a:lnR and the right cell's a:lnL, the upper
// cell's a:lnB and the lower cell's a:lnT), and a PowerPoint save leaves each shared edge as one line, the left or upper cell's. A cell
// whose shared edge has no line of its own takes its neighbor's: the export's form again where its two lines agree. Where the export
// stated two different lines (the two cells' styles differ), the save kept one of them, the filled form is not the export's and the
// cell still reports a change; that difference is the exporter's (it should write one agreeing line), not the save's.
function sharedEdges(rows) {
  const lines = cell => object(cell) && object(cell['a:tcPr']) ? cell['a:tcPr'] : {};
  return rows.map((row, r) => row.map((cell, c) => {
    if (!object(cell)) return cell;
    const ownLines = lines(cell), filled = {};
    for (const [edge, neighbor, side] of [['a:lnL', row[c - 1], 'a:lnR'], ['a:lnR', row[c + 1], 'a:lnL'], ['a:lnT', rows[r - 1]?.[c], 'a:lnB'], ['a:lnB', rows[r + 1]?.[c], 'a:lnT']]) {
      if (Object.hasOwn(ownLines, edge) || !object(neighbor)) continue;
      const line = lines(neighbor)[side];
      if (line !== undefined) filled[edge] = line;
    }
    return Object.keys(filled).length ? {...cell, 'a:tcPr': {...ownLines, ...filled}} : cell;
  }));
}

// opf-pptx#241: a PowerPoint save drops attributes that hold their schema default and adds identity extensions, so the same
// table would hash differently. The evidence reads the native table with those defaults applied: an absent value and its
// default are one value (on a:tcPr: anchor t, margins 0.1 / 0.05 inch, anchorCtr 0, horzOverflow clip, vert horz; on a:pPr:
// marL 0, indent 0, algn l), whitespace between child elements, and the a16:colId / a16:rowId extensions PowerPoint adds to a:gridCol and a:tr are not content.
// Attribute order never mattered (canonical sorts keys). Records written before this fix hash the raw XML (legacy), and the
// importer still accepts that form for a file nobody changed.
// What this exporter wrote on every cell before the evidence read defaults: anchor on a:tcPr, and the whitespace the package writer leaves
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

// The package with its themes under the names this exporter gives them: the first master's, the notes master's, then the other masters'. A
// PowerPoint save numbers the themes of all slide masters first.
function exportedThemeNames(entries, parseRelationships) {
  const themeOf = part => [...parseRelationships(entries, part).values()].find(({type}) => String(type).endsWith('/theme'))?.path;
  const targets = parseRelationships(entries, 'ppt/presentation.xml'), presentation = dec.decode(entries['ppt/presentation.xml'] ?? new Uint8Array());
  const partsOf = tag => [...presentation.matchAll(new RegExp(`<p:${tag}\\b[^>]*\\br:id="([^"]+)"`, 'g'))].map(([, id]) => targets.get(id)?.path).filter(part => part && entries[part]);
  const [first, ...others] = partsOf('sldMasterId').map(themeOf), themes = [first, ...partsOf('notesMasterId').map(themeOf), ...others];
  if (themes.length < 3 || themes.some(path => !entries[path]) || new Set(themes).size !== themes.length) return entries;
  const renamed = {...entries};
  for (const path of themes) delete renamed[path];
  for (const [position, path] of themes.entries()) {
    const name = `ppt/theme/theme${position + 1}.xml`;
    if (renamed[name]) return entries;
    renamed[name] = entries[path];
  }
  return renamed;
}
/** The environment hashes a table's record may hold: of the package or `view` (its exported theme faces), as named now and at export. */
export const tableEnvironments = (entries, view, parseRelationships) => [...new Set([entries, view].flatMap(form => [form, exportedThemeNames(form, parseRelationships)]))].map(tableEnvironmentEvidence);

// ---------------------------------------------------------------------------
// Export

/** The hash of a dataset, or undefined when the map does not hold the id. */
const datasetHash = (datasets, id) => own(datasets, id) ? hash(canonical(datasets[id])) : undefined;

// Synthetic categories are recorded only when the exporter actually applied
// row-numbers. Binned histogram fallbacks do not opt in: their native values are
// counts, so restoring raw samples would give the imported column chart other data.
/** Authored chart data whose source form the native cache alone cannot preserve. */
// 0.38: a connected scatter and a bubble chart cache only coordinates (and sizes) too; their point names come back from the record.
const XY_TYPES = new Set(['scatter', 'scatter-straight-lines', 'scatter-straight-lines-with-markers', 'bubble']);

export function chartDataRecord(chart, datasets, {rowNumbers = false, fallback = false} = {}) {
  // LH-60: a chart drawn as core's fallback (a box per series writes its rows as one group) records its authored data, so import restores it.
  // A scatter series caches only its X/Y coordinates. Its authored point names and first-column heading need the data tag.
  // FR-07: a chart with bands, and a bullet chart, record them as authored (the 0.37 form; no older importer is served).
  const banded = Array.isArray(chart?.bands) || chart?.type === 'bullet';
  // 0.38: error bars and an offset record their authored form (an amount column and the offset column are data the caches hold only as
  // literal lengths or as a hidden series).
  const extras = Array.isArray(chart?.errorBars) || chart?.mapping?.offset !== undefined;
  const options = statedChartOptions(chart);
  const lookOnly = !XY_TYPES.has(chart?.type) && !rowNumbers && !fallback && !banded && !extras && !chartUsesDataFields(chart) && !object(chart?.highlight);
  if (lookOnly && !options) return undefined;
  const dataset = isDatasetRef(chart.data) ? datasetHash(datasets, chart.data.dataset) : undefined;
  return {v: 1, kind: 'chart', data: clone(chart.data), ...(chart.mapping !== undefined ? {mapping: clone(chart.mapping)} : {}), ...(object(chart.highlight) ? {highlight: clone(chart.highlight)} : {}), ...(dataset ? {dataset} : {}),
    ...(chart.type === 'bullet' ? {type: 'bullet'} : {}), ...(Array.isArray(chart.bands) ? {bands: clone(chart.bands)} : {}), ...(Array.isArray(chart.errorBars) ? {errorBars: clone(chart.errorBars)} : {}),
    // 0.38: dataLabels.marks (the labels the native part holds are those of the chosen marks only).
    ...(chart.dataLabels === 'highlighted' || chart.dataLabels === 'related' ? {labelMarks: chart.dataLabels}
      : object(chart.dataLabels) && (chart.dataLabels.marks === 'highlighted' || chart.dataLabels.marks === 'related' || object(chart.dataLabels.marks)) ? {labelMarks: clone(chart.dataLabels.marks)} : {}),
    ...(options ? {options} : {}), ...(lookOnly ? {lookOnly} : {})};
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
  if (isDatasetRef(plain.data)) return {v: 1, kind: 'table', table: clone(plain), ...(typeof language === 'string' ? {language} : {}), ...scale};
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
  // OPF 0.40: where each cell's icon was drawn, [grid row, column, path of the icon]: an icon deleted in PowerPoint is not put back on import.
  const icons = (layout?.rows ?? []).flatMap(row => row.cells.filter(cell => cell.icon).map(cell => [cell.row, cell.column, cell.icon.path]));
  return {v: 1, kind: 'table', headers, cells, authored: stored, ...(icons.length ? {icons} : {}), ...scale};
}

/** The authored cell without its icon: its text alone, or an empty cell. */
function withoutIcon(cell) {
  if (!object(cell) || !own(cell, 'icon')) return cell;
  const {icon: _icon, alt: _alt, ...rest} = cell;
  if (!own(rest, 'value') && !own(rest, 'paragraphs')) rest.value = '';
  return Object.keys(rest).length === 1 && own(rest, 'value') ? rest.value : rest;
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
      evidence.set(name, [...(evidence.get(name) ?? []), chartEvidence(chartXml(dec.decode(entries[part])))]);
      if (record.options) looks.set(name, [...(looks.get(name) ?? []), chartLookRecord(dec.decode(entries[part]), record.options)]);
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
  const decoded = upgradeTag(decodeTextTag(value), name === DATASETS_TAG ? 'datasets' : name === DATASOURCES_TAG ? 'datasources' : 'data');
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
  if (record.kind === 'chart' && record.errorBars !== undefined && !(Array.isArray(record.errorBars) && record.errorBars.every(object))) throw Error('Invalid chart data record.');
  if (record.kind === 'chart' && record.labelMarks !== undefined && record.labelMarks !== 'highlighted' && record.labelMarks !== 'related' && !object(record.labelMarks)) throw Error('Invalid chart data record.');
  if (record.kind === 'chart' && !validChartLook(record)) throw Error('Invalid chart options record.');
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
  if (record.kind === 'table' && record.icons !== undefined && !(Array.isArray(record.icons) && record.icons.every(entry => Array.isArray(entry) && entry.length === 3 && index(entry[0]) && index(entry[1]) && typeof entry[2] === 'string'))) throw Error('Invalid table data record.');
  if (record.kind === 'table' && record.authored !== undefined && record.evidence === undefined) throw Error('Authored table record has no native evidence.');
  if (record.kind === 'table' && record.colorScale !== undefined && !(object(record.colorScale) && object(record.colorScale.scale) && Array.isArray(record.colorScale.evidence)
    && record.colorScale.evidence.every(entry => Array.isArray(entry) && entry.length === 4 && index(entry[0]) && index(entry[1]) && entry.slice(2).every(hex => typeof hex === 'string' && /^[0-9A-F]{6}$/.test(hex))))) throw Error('Invalid table color scale record.');
  return record;
}

const validWith = (payload, datasets, datasources) => isValidFormat({slides: [{title: 'Data', ...payload}], ...(datasets ? {datasets} : {}), ...(datasources ? {datasources} : {})});
const validImportedTable = (table, nativeSource) => checkImportedFormat({slides: [{title: 'Data', table}]}, nativeSource).valid;

/** An edited cell with the icon of the authored one: beside its text, or alone with what it says. */
function withIcon(cell, {icon, alt}) {
  const {value, ...rest} = object(cell) ? cell : {value: cell};
  const shown = Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && value !== '';
  return {...rest, ...(shown ? {value} : own(rest, 'paragraphs') || alt === undefined ? {} : {alt}), icon: clone(icon)};
}

const sameList = (left, right) => left.length === right.length && left.every((value, position) => value === right[position]);

/**
 * The imported chart with its authored columns, mapping and highlight, after an edit that changed only numbers: the same series, formats
 * and rows. The numbers are the ones the chart now shows; a dataset is not edited, so a chart on one imports its values inline and gets
 * its highlight back. Undefined after any other edit, whose names may mean something else than at export.
 */
function withEditedNumbers(chart, record, datasets) {
  const reference = isDatasetRef(record.data), xy = XY_TYPES.has(chart.type);
  const resolved = (data, mapping) => resolveChartData({type: chart.type, data, ...(mapping !== undefined ? {mapping} : {})}, {datasets});
  const before = resolved(record.data, record.mapping), after = resolved(chart.data, chart.mapping);
  if (!before?.ok || !after?.ok || before.rows.length !== after.rows.length) return undefined;
  // An XY part holds no point names and no heading for them, so only its number columns can be compared.
  const from = xy ? 1 : 0, columns = table => table.columns.slice(from), formats = table => table.formats.slice(from).map(format => format ?? null);
  const changed = after.rows.filter((row, position) => !sameList(row.slice(from), before.rows[position].slice(from))).length;
  // A number that is gone may be a deleted series or point, not an edit of its value.
  if (after.rows.some((row, position) => row.slice(1).some((value, column) => value === null && before.rows[position][column + 1] !== null))) return undefined;
  if (!sameList(columns(before), columns(after)) || !sameList(formats(before), formats(after))) return undefined;
  if (xy ? changed > Math.max(1, after.rows.length / 2) : !after.rows.every((row, position) => String(row[0] ?? '') === String(before.rows[position][0] ?? ''))) return undefined;
  const {mapping: nativeMapping, highlight: _highlight, ...rest} = chart;
  let data = chart.data, mapping = nativeMapping;
  if (!reference) {
    const names = record.data.columns.map(column => object(column) ? column.name : column);
    data = clone(record.data);
    mapping = clone(record.mapping);
    for (const [position, row] of after.rows.entries()) for (let column = 1; column < row.length; column += 1) {
      if (row[column] === before.rows[position][column]) continue;
      const source = names.indexOf(after.columns[column]);
      if (source < 0 || names.lastIndexOf(after.columns[column]) !== source || !Array.isArray(data.rows[position]) || source >= data.rows[position].length) return undefined;
      data.rows[position][source] = row[column];
    }
    const check = resolved(data, mapping);
    if (!check?.ok || !sameList(columns(check), columns(after)) || !check.rows.every((row, position) => sameList(row.slice(1), after.rows[position].slice(1)))) return undefined;
  } else if (xy) return undefined;
  const candidate = {...rest, data, ...(mapping !== undefined ? {mapping} : {}), ...(record.highlight !== undefined ? {highlight: clone(record.highlight)} : {})};
  return validWith({chart: candidate}) ? candidate : undefined;
}

/**
 * The imported chart with its authored highlight after any other edit, while the marks it names are where they were: the same columns, and
 * each named category on the same row, with its numbers. PowerPoint paints a point by its position. Undefined otherwise.
 */
function withHighlight(chart, record, datasets) {
  if (!object(record.highlight) || XY_TYPES.has(chart.type)) return undefined;
  const resolved = (data, mapping) => resolveChartData({type: chart.type, data, ...(mapping !== undefined ? {mapping} : {})}, {datasets});
  const before = resolved(record.data, record.mapping), after = resolved(chart.data, chart.mapping);
  if (!before?.ok || !after?.ok || !sameList(before.columns, after.columns)) return undefined;
  const places = (table, name) => table.rows.flatMap((row, position) => String(row[0] ?? '') === name ? [position] : []);
  const names = Object.values(record.highlight).filter(Array.isArray).flat();
  if (!names.length || !names.every(name => before.columns.slice(1).includes(name) || (places(before, name).length > 0 && sameList(places(before, name), places(after, name))
    && places(after, name).every(position => after.rows[position].every((value, column) => value !== null || before.rows[position][column] === null))))) return undefined;
  const candidate = {...chart, highlight: clone(record.highlight)};
  return validWith({chart: candidate}) ? candidate : undefined;
}

/**
 * The authored chart data while the native caches are unchanged: the imported chart (type and options) with the recorded
 * `data` and `mapping`. Otherwise the imported chart, and a diagnostic.
 */
export function restoreChartData(chart, record, evidence, {datasets, datasources, report}) {
  // `evidence` is the current hash, or the hashes of the forms the export may have read the same part in (opf#1431).
  if (![evidence].flat().some(value => record.evidence.includes(value))) {
    const edited = withEditedNumbers(chart, record, datasets);
    if (edited) {
      const kept = [!isDatasetRef(record.data) && 'columns', !isDatasetRef(record.data) && record.mapping !== undefined && 'mapping', record.highlight !== undefined && 'highlight'].filter(Boolean);
      report({code: 'chart-data-provenance-changed', message: `Numbers of the chart changed after export (for example in Edit Data). The chart imports the numbers it now shows${kept.length ? `; its ${kept.join(', ').replace(/, ([^,]*)$/, ' and $1')} recorded at export ${kept.length > 1 || kept[0] === 'columns' ? 'are' : 'is'} kept, because its series and categories are the same` : ''}.${isDatasetRef(record.data) ? ` The dataset '${record.data.dataset}' is not changed, so the values import inline.` : ''}`});
      return edited;
    }
    const marked = withHighlight(chart, record, datasets);
    report({code: 'chart-data-provenance-changed', message: 'The chart\'s cached data or number formats changed after export (for example in Edit Data), so the authored data form, dataset reference, column mapping, column formats and data source recorded at export were not restored; the chart imports the values and formats it now shows.' + (record.highlight && !marked ? ' The chart highlight (series and categories named at export) was not restored either: its names refer to the data as exported.' : marked ? ' The chart highlight is kept: the marks it names are where they were.' : '')});
    return marked ?? chart;
  }
  if (isDatasetRef(record.data) && !own(datasets, record.data.dataset)) {
    report({code: 'chart-dataset-unavailable', message: `The chart referenced dataset '${record.data.dataset}', which this package's datasets record does not hold (a slide pasted from another deck, or a missing record); the chart imports its values inline.`});
    return chart;
  }
  if (isDatasetRef(record.data) && record.dataset !== undefined && datasetHash(datasets, record.data.dataset) !== record.dataset) {
    report({code: 'chart-dataset-unavailable', message: `The chart referenced dataset '${record.data.dataset}', but this package's dataset of that id holds other data than at export (a slide pasted from another deck); the chart imports its values inline.`});
    return chart;
  }
  const {mapping: _mapping, highlight: _highlight, bands: _bands, errorBars: nativeErrorBars, ...rest} = chart;
  // FR-07: the authored bands and bullet type come back with the data they were drawn over.
  const restored = {...rest, ...(record.type === 'bullet' ? {type: 'bullet'} : {}), data: clone(record.data), ...(record.mapping !== undefined ? {mapping: clone(record.mapping)} : {}), ...(record.highlight !== undefined ? {highlight: clone(record.highlight)} : {}),
    ...(Array.isArray(record.bands) ? {bands: clone(record.bands)} : {}),
    // 0.38: the recorded error bars while the part still has error bars (removed in PowerPoint, they stay removed); a chart recorded
    // without them keeps the ones the part now holds.
    ...(Array.isArray(record.errorBars) ? (nativeErrorBars !== undefined ? {errorBars: clone(record.errorBars)} : {}) : nativeErrorBars !== undefined ? {errorBars: nativeErrorBars} : {})};
  // 0.38: dataLabels.marks comes back while the part still has labels (removed in PowerPoint, they stay removed).
  // A small column, bar or line chart labels its values by default, so the import reads its labels as no `dataLabels` at all (and as
  // `"none"` once they are removed): there the absent field still means the part has labels.
  const labelsByDefault = () => {
    if (restored.dataLabels !== undefined || !/^(?:column|bar|line|line-with-markers)$/.test(String(restored.type))) return false;
    const resolved = resolveChartData({type: restored.type, data: restored.data, ...(restored.mapping !== undefined ? {mapping: restored.mapping} : {})}, {datasets});
    return resolved?.ok === true && resolved.columns.length - 1 <= 2 && resolved.rows.length <= 16;
  };
  if (record.labelMarks !== undefined && restored.dataLabels !== 'none' && (restored.dataLabels !== undefined || labelsByDefault())) restored.dataLabels = {...(object(restored.dataLabels) ? restored.dataLabels : {}), marks: clone(record.labelMarks)};
  const valid = value => validWith({chart: value}, isDatasetRef(record.data) ? datasets : undefined, datasources);
  if (!valid(restored)) {
    // The series read from the part name what it shows; recorded data under other names keeps its place without them.
    const {series: _series, ...unnamed} = restored;
    if (restored.series !== undefined && valid(unnamed)) return unnamed;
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
  const fits = isDatasetRef(next?.data) ? validWith({table: candidate}, datasets) : validImportedTable(candidate, native);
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

function restoreTableCells(table, record, {datasets, datasources, report, icons, evidence: currentEvidence, olderEvidence = [], environment: environments}) {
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
    const id = record.table.data?.dataset;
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
    const authored = clone(record.authored), headerOffset = authored.columns?.length ? 1 : 0;
    for (const [row, column, path] of icons && Array.isArray(record.icons) ? record.icons : []) {
      const target = icons.has(path) ? undefined : row < headerOffset ? authored.columns : authored.rows[row - headerOffset];
      if (Array.isArray(target)) target[column] = withoutIcon(target[column]);
    }
    const expected = [...(headerOffset ? [authored.columns] : []), ...authored.rows.map(rowCells)];
    const drawnIcons = new Set((Array.isArray(record.icons) ? record.icons : []).map(([row, column]) => `${row},${column}`));
    const sameGrid = expected.length === rows.length + (columns ? 1 : 0);
    if (record.environment === environment && canonical(record.evidence) === canonical(evidence)) return clone(authored);
    const next = {...table, ...(columns ? {columns: [...columns]} : {}), rows: rows.map(row => [...row])};
    let changed = 0;
    expected.forEach((row, r) => row.forEach((cell, c) => {
      const target = r < headerOffset ? next.columns : next.rows[r - headerOffset];
      if (target && c < target.length && sameCell(r, c)) target[c] = clone(cell);
      else {
        changed++;
        // OPF 0.40: the start inset of an edited cell holds the room of its icon. The icon itself, still on the slide, returns beside the
        // edited text, unless rows came or went and the cell now holds another row's text.
        if (target && c < target.length && drawnIcons.has(`${r},${c}`)) {
          if (object(target[c]?.style) && !cell?.style?.padding) delete target[c].style.padding;
          if (object(cell) && own(cell, 'icon') && (sameGrid || cellText(target[c]) === cellText(cell))) target[c] = withIcon(target[c], cell);
        }
      }
    }));
    // OPF 0.40: the look and the gap as written, while the table still has the style it was exported with (part of every cell's evidence).
    if (expected.some((row, r) => row.some((_cell, c) => sameCell(r, c)))) for (const key of ['style', 'gap']) {
      if (authored[key] === undefined) delete next[key]; else next[key] = clone(authored[key]);
    }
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
