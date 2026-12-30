// RR-54: chart and table data. One strict number rule, one number format language (the NumberVariable syntax) with its
// Excel code conversion, shared top-level datasets and series mapping by column name. The preview (opf-render), the
// PPTX exporter and importer (opf-pptx), the editor and the validator all resolve chart and table data here, so a
// value is a number (or a gap) in exactly the same cases everywhere. See docs/chart-table-data.md.
//
// Browser-safe and synchronous: no file access, no network, no fonts or DOM.
import { chartSeriesEntries, type ChartSeriesEntry } from './chart-series.js';
import { chartOptionTarget } from './chart-options.js';
import { CHART_REFERENCE_TYPES } from './chart-reference-types.js';
import { formatVariableNumber, numberFormatScaleCommas, numberPatternSection, numberPatternSections, numberPatternText, type NumberPatternLiteral } from './variables.js';
import { localizeNumberText } from './numerals.js';
import { dataProvenance, unknownDataSourceDiagnostics, type DataGenerator, type DataProvenance, type DataSource } from './data-sources.js';
import { cellReading, tableRows } from './table.js';
import { tableColorScaleDiagnostics } from './table-color-scale-range.js';
import { isTimeLabel } from './chart-time-order.js';
import { chartTakesStyle } from './chart-style.js';
import { chartBandDiagnostics } from './chart-bands.js';
import { chartErrorAmount, chartErrorAmountColumn, chartErrorAmountIsZero, chartErrorBarAxis, chartErrorBarLengths, chartErrorBarStroke, chartErrorBarsSupported, chartOffsetSupported, type ResolvedChartErrorBars } from './chart-error-bars.js';

export type { DataGenerator, DataProvenance, DataSource };

/** A scalar data cell (chart data, dataset rows). */
export type DataCellValue = string | number | boolean | null;
/** A named column with an optional number format. The string column form is `{ name }` with no format. */
export interface DataColumn { name: string; format?: string }
/** FR-05: what a dataset column's cells hold. `null` is a gap in any type. */
export type DataColumnType = 'text' | 'number' | 'date' | 'boolean';
/** FR-05: what a dataset column is for. Time is type `date` with role `dimension`. */
export type DataColumnRole = 'dimension' | 'measure';
/** FR-05: a dataset or inline chart data column: a DataColumn that may also say what its cells hold (`type`), what it is for (`role`) and a unit label engines never print. The string column form declares nothing. */
export interface DatasetColumn extends DataColumn { type?: DataColumnType; role?: DataColumnRole; unit?: string }
/** One shared data table in the top-level `datasets` map. Its provenance keys say where it came from; engines never read, fetch or refresh a data source. */
export interface Dataset extends DataProvenance { title?: string; description?: string; columns: (string | DatasetColumn)[]; rows: DataCellValue[][] }
/** Chart data (or, as `{ dataset, fields }`, a table) taken from a top-level dataset. */
export interface DatasetRef { dataset: string; fields?: string[] }
/** `chart.mapping`: the category, X and series columns by name (after any `fields` selection). */
export interface ChartMapping { category?: string; x?: string; series?: string[]; target?: string; size?: string; offset?: string; levels?: string[] }
/** One series of a combo chart: drawn as a clustered column or as a line with markers, against the primary (left) or secondary (right) value axis. */
export interface ChartComboSeries { role: 'bar' | 'line'; axis: 'primary' | 'secondary' }

/** A text run as table cells and headers hold them (see the schema `TextRun`). */
export type DataTextRun = string | { text: string; [key: string]: unknown };
/** A table cell's value: a scalar or rich runs. */
export type DataTableValue = string | number | boolean | null | DataTextRun[];
/** A styled or spanning table cell, optionally with a number format. */
export interface DataStyledCell { value: DataTableValue; style?: Record<string, unknown>; colSpan?: number; rowSpan?: number; format?: string }
/** A table body cell. */
export type DataTableCell = DataTableValue | DataStyledCell;
/** A table column header: a cell, or a DataColumn. */
export type DataTableHeader = DataTableCell | DataColumn;

export type DataDiagnosticCode =
  | 'chart-value-not-numeric'
  | 'dataset-unknown'
  | 'dataset-field-unknown'
  | 'datasource-unknown'
  | 'datasource-credentials'
  | 'dataset-stale'
  | 'data-column-duplicate'
  | 'data-cell-type'
  | 'chart-mapping-unknown-column'
  | 'chart-mapping-adapted'
  | 'chart-highlight-unknown-name'
  | 'chart-highlight-adapted'
  | 'chart-option-adapted'
  | 'chart-series-dropped'
  | 'chart-map-unknown-place'
  | 'chart-stock-series'
  | 'chart-reference-axis-unavailable'
  | 'chart-reference-unsupported-type'
  | 'chart-bands-order'
  | 'chart-bands-unsupported'
  | 'table-highlight-unknown-name'
  | 'table-color-scale-unknown-column'
  | 'table-color-scale-no-data'
  | 'table-color-scale-range'
  | 'number-format-invalid'
  | 'number-format-scale'
  | 'metric-data-stale'
  | 'metric-data-aggregate'
  | 'metric-data-empty'
  | 'metric-data-delta'
  | 'metric-unit-repeated'
  | 'metric-format-unscaled'
  | 'metric-gauge-range'
  | 'metric-gauge-value';

export interface DataDiagnostic {
  code: DataDiagnosticCode;
  severity: 'error' | 'warning';
  /** JSON Pointer of the offending value: below the `path` option for the chart or table, or into `/datasets/<id>`. */
  path: string;
  message: string;
  /** FR-05: set on the one `data-cell-type` finding that stands for every mismatched cell of a column (more than five of them). */
  aggregate?: true;
}

export interface DataResolveOptions {
  /** JSON Pointer of the chart or table object, used as the base of diagnostic paths. Default: "" (paths start at `/data` or `/rows`). */
  path?: string;
}

export type ResolvedChartData =
  | {
      ok: true;
      /** Column names in canonical order: category, then (scatter only) X, then every series. */
      columns: string[];
      /**
       * True when `columns[1]` is the X column: an XY chart with three or more resolved columns, or with two columns whose first holds
       * only numbers (it is then both the category and the X column). An XY chart of a label column and one value column has no X
       * column; its one series is plotted against row numbers.
       */
      hasX: boolean;
      /** The number format of each column (from its DataColumn), aligned with `columns`. */
      formats: (string | undefined)[];
      /** FR-05: the declared type of each column (from its DatasetColumn), aligned with `columns`; undefined for a column that declares none. */
      types: (DataColumnType | undefined)[];
      /** Category cells as authored; X and series cells (and a lone column, which has no category) passed through `chartNumber` (null is a gap). */
      rows: DataCellValue[][];
      /** Where the data came from: the six provenance keys of the inline data, or of the dataset the chart references. */
      provenance?: DataProvenance;
      /** The dataset id when the chart references one. */
      dataset?: string;
      /**
       * Combo charts only (FA-15): how each series is drawn, aligned with the series columns (`columns.slice(1)`). The series
       * are ordered column series first, then the line series on the primary axis, then those on the secondary axis, each in
       * plotted order, so every engine draws, exports and lists them in the legend alike.
       */
      combo?: ChartComboSeries[];
      /**
       * Bullet charts only (FR-07): the target column `mapping.target` names, with its number format and each row's target (null: no tick
       * in that row). The target is not a series: `columns` and `rows` hold the category and the plotted series only.
       */
      target?: { column: string; format?: string; values: (number | null)[] };
      /**
       * Bubble charts only (0.38): the size column `mapping.size` names (default: the last column of four or more), with its number format and
       * each row's size (null: no bubble in that row). Like a bullet's target it is not a series: `columns` and `rows` hold the point names,
       * the X column and the plotted series only. Absent: every bubble is drawn at one size.
       */
      size?: { column: string; format?: string; values: (number | null)[] };
      /**
       * Stacked area, column and bar charts only (0.38): the offset column `mapping.offset` names, with its number format and each row's
       * value (null: a gap, which lifts nothing). It is the invisible first layer of the stack: `columns` and `rows` hold the visible
       * series only, so palettes, highlights, legends and labels never see it, and `stackCategoryValues` takes its values as the base.
       */
      offset?: { column: string; format?: string; values: (number | null)[] };
      /** 0.38: the error bars of the plotted series (`chart.errorBars`), resolved per row; absent when the chart draws none. */
      errorBars?: ResolvedChartErrorBars[];
      /**
       * Sunburst charts only (0.38): the hierarchy below the category column (`mapping.levels`, default the text columns that follow it),
       * from the inner rings outwards: each level's column name and its cells as authored, one per row. Like a bubble's size column the
       * levels are not series: `columns` and `rows` hold the category (the innermost ring) and the value column only.
       */
      levels?: { columns: string[]; values: DataCellValue[][] };
      diagnostics: DataDiagnostic[];
    }
  | {
      ok: false;
      reason: 'dataset-unknown' | 'no-rows' | 'no-columns';
      message: string;
      diagnostics: DataDiagnostic[];
    };

export interface ResolvedTableData {
  /** Headers as authored (dataset tables: the dataset's columns after `fields`), or undefined for a table without headers. */
  columns?: DataTableHeader[];
  rows: DataTableCell[][];
  /** The column number formats (DataColumn or header StyledTableCell `format`), by column index. */
  formats: (string | undefined)[];
  /** FR-05: the declared type of each column of a dataset table (after `fields`), by column index; undefined where none is declared. Absent for an inline table. */
  types?: (DataColumnType | undefined)[];
  /** The dataset id when the table references one. */
  dataset?: string;
  diagnostics: DataDiagnostic[];
}

const record = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null && !Array.isArray(value);
const own = (value: object, key: string): boolean => Object.hasOwn(value, key);
const segment = (key: string | number): string => String(key).replaceAll('~', '~0').replaceAll('/', '~1');
const at = (base: string, ...keys: (string | number)[]): string => `${base}${keys.map(key => `/${segment(key)}`).join('')}`;

// ---------------------------------------------------------------------------------------------------------------
// Numbers

/** Strict decimal syntax: an optional minus, no leading zeros, optional decimals and exponent. No grouping, currency or percent. */
const STRICT_DECIMAL = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/**
 * Strict chart number: finite numbers, and strings in strict decimal syntax (trimmed). Everything else is null (a gap):
 * `"12%"`, `"$5"`, `"(5)"`, `"1,234"`, `"1.234,5"`, `"Q1"`, `""`, booleans and null. A plain digit string beyond the safe
 * integer range is a gap too, as in data import (it is usually an identifier that would lose digits); a decimal or exponent
 * form such as `"1e20"` is a number.
 */
export function chartNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!STRICT_DECIMAL.test(text)) return null;
  const number = Number(text);
  if (!Number.isFinite(number) || (/^-?\d+$/.test(text) && !Number.isSafeInteger(number))) return null;
  return number;
}

/** Why a NumberFormat is invalid, or undefined for a valid one. An absent format is valid (General). */
export function numberFormatError(format: unknown): string | undefined {
  if (format === undefined) return undefined;
  if (typeof format !== 'string' || format === '') return 'A number format is a non-empty pattern such as "#,##0" or "0.0%".';
  const result = formatVariableNumber(0, format);
  return 'error' in result ? result.error : undefined;
}

/**
 * FR-20: the repair of a number format that a quote no longer reads: each quote that is not closed becomes `\"` and a backslash at the
 * end becomes `\\`, so the pattern prints that character as it did before quotes were read (`0.0"` prints `12.0"` again). Undefined when
 * the format has no such quote or backslash, or when the repaired pattern is still invalid.
 */
export function repairNumberFormatQuotes(format: unknown): string | undefined {
  if (typeof format !== 'string' || !numberFormatError(format)) return undefined;
  let out = '';
  for (let index = 0; index < format.length; index++) {
    const char = format[index]!;
    if (char === '"') {
      const end = format.indexOf('"', index + 1);
      if (end < 0) { out += '\\"'; continue; }
      out += format.slice(index, end + 1);
      index = end;
    } else if (char === '\\') {
      if (index + 1 >= format.length) { out += '\\\\'; continue; }
      out += format.slice(index, index + 2);
      index++;
    } else out += char;
  }
  return out !== format && !numberFormatError(out) ? out : undefined;
}

/**
 * Format a number with a NumberFormat; an absent or invalid format prints the General form (String(value)). LH-106: with `language`
 * the text is in that language's numbering system (see `formatVariableNumber`); without it, Latin.
 */
export function formatDataNumber(value: number, format?: string, language?: string): string {
  const general = () => language === undefined || !Number.isFinite(value) ? String(value) : localizeNumberText(String(value), language);
  if (format === undefined || format === '' || !Number.isFinite(value)) return general();
  const result = formatVariableNumber(value, format, language);
  return 'text' in result ? result.text : general();
}

// ---------------------------------------------------------------------------------------------------------------
// Excel number format codes

interface FormatParts { prefix: NumberPatternLiteral[]; integer: string; decimals: string; suffix: NumberPatternLiteral[] }

/** Split a NumberFormat section exactly as formatVariableNumber reads it (FR-20, E5: quotes and backslash escapes read). */
function formatParts(format: string): FormatParts | undefined {
  const section = numberPatternSection(format);
  if (!section) return undefined;
  const [integer = '', decimals = ''] = section.numeric.split('.');
  return { prefix: section.prefix, integer, decimals, suffix: section.suffix };
}

// Characters Excel displays as themselves without quotes. Everything else in literal text is quoted. '/' is not one of
// them: unquoted it is Excel's fraction bar, and PowerPoint drops a code such as `0.0 "m"/"s"` to General on load (native
// check opf#387). Excel's other special characters ('E+', '@', '*', '_', '?', '\', letters) are quoted too.
const EXCEL_SAFE = new Set([...'$-+():!^&\'~{}<>= ']);

/** Literal runs in Excel form: text written as itself goes through excelLiteralText; quoted or escaped text stays quoted, so a '%' in it prints and does not scale. */
function excelLiteral(literals: readonly NumberPatternLiteral[], percent: { used: boolean }): string {
  return literals.map(literal => literal.quoted ? excelQuoted(literal.text) : excelLiteralText(literal.text, percent)).join('');
}

/** Text Excel prints as written: one quoted string, a quote inside it escaped with a backslash. */
function excelQuoted(text: string): string {
  return text.split('"').map(part => part ? `"${part}"` : '').join('\\"');
}

function excelLiteralText(text: string, percent: { used: boolean }): string {
  let out = '';
  let quoted = '';
  const flush = () => { if (quoted) { out += `"${quoted}"`; quoted = ''; } };
  for (const char of text) {
    if (char === '%' && !percent.used) { flush(); out += '%'; percent.used = true; continue; }
    if (char === '"') { flush(); out += '\\"'; continue; }
    // Once literal text is quoted, the run stays in one quoted string ("m/s", "items/day", "km/h "), so a safe character
    // between letters never splits it; a safe character before any quoted text stays bare ("$", " ").
    if (EXCEL_SAFE.has(char) && quoted === '') { out += char; continue; }
    quoted += char;
  }
  flush();
  return out;
}

/**
 * The integer placeholders in Excel form: '#' before '0' (NumberFormat counts the zeros; Excel reads placeholders by
 * position, so `0#` would pad to two digits there), and commas only between placeholders (Excel reads a trailing comma
 * as a scale).
 */
function excelInteger(integer: string): string {
  const grouping = integer.includes(',');
  const digits = integer.replaceAll(',', '');
  if (!grouping) {
    const zeros = [...digits].filter(char => char === '0').length;
    return '#'.repeat(digits.length - zeros) + '0'.repeat(zeros);
  }
  // Canonical grouping: at least four placeholders so one comma sits between them, zeros on the right.
  const zeros = [...digits].filter(char => char === '0').length;
  const width = Math.max(4, digits.length);
  const placeholders = '#'.repeat(width - zeros) + '0'.repeat(zeros);
  return placeholders.replace(/\B(?=(.{3})+$)/g, ',');
}

/** NumberFormat -> Excel format code ("General" when absent or invalid). Literal prefix/suffix text is quoted or escaped; placeholders are written '#' before '0' ("0#" -> "#0"). */
export function toExcelNumberFormat(format?: string): string {
  if (format === undefined || format === '') return 'General';
  const sections = numberPatternSections(format);
  if (!sections || sections.length > 3) return 'General';
  const codes = sections.map(excelSection);
  // Each section is a pattern of its own; Excel reads `positive;negative;zero` as OPF does, so the sections are joined as they are.
  return codes.includes(undefined) ? 'General' : codes.join(';');
}

function excelSection(format: string): string | undefined {
  const parts = formatParts(format);
  if (!parts) return undefined;
  const percent = { used: false };
  const minDecimals = [...parts.decimals].filter(char => char === '0').length;
  const decimals = parts.decimals ? `.${'0'.repeat(minDecimals)}${'#'.repeat(parts.decimals.length - minDecimals)}` : '';
  const prefix = excelLiteral(parts.prefix, percent);
  const body = `${excelInteger(parts.integer)}${decimals}`;
  return `${prefix}${body}${excelLiteral(parts.suffix, percent)}`;
}

type ExcelToken = { kind: 'literal'; text: string; quoted: boolean } | { kind: 'percent' } | { kind: 'placeholder'; text: string };

function excelTokens(code: string): ExcelToken[] | undefined {
  const tokens: ExcelToken[] = [];
  for (let i = 0; i < code.length; i++) {
    const char = code[i]!;
    if (char === '"') {
      const end = code.indexOf('"', i + 1);
      if (end < 0) return undefined;
      tokens.push({ kind: 'literal', text: code.slice(i + 1, end), quoted: true });
      i = end;
    } else if (char === '\\') {
      if (i + 1 >= code.length) return undefined;
      tokens.push({ kind: 'literal', text: code[i + 1]!, quoted: true });
      i++;
    } else if (char === '[') {
      const end = code.indexOf(']', i + 1);
      if (end < 0) return undefined;
      // Only a locale currency block ([$€-407], [$$-409]) has an exact equivalent: its symbol as literal text.
      const currency = /^\$([^-\]]*)(?:-[0-9A-Fa-f]+)?$/.exec(code.slice(i + 1, end));
      if (!currency) return undefined;
      tokens.push({ kind: 'literal', text: currency[1] ?? '', quoted: true });
      i = end;
    } else if (char === '%') tokens.push({ kind: 'percent' });
    else if ('#0,.'.includes(char)) tokens.push({ kind: 'placeholder', text: char });
    else if (EXCEL_SAFE.has(char)) tokens.push({ kind: 'literal', text: char, quoted: false });
    // ';' (sections), '?', '@', '*', '_', 'E', digits 1-9 and letters (dates, General) have no exact NumberFormat form.
    else return undefined;
  }
  return tokens;
}

/** Excel format code -> NumberFormat, or undefined when the code has no exact NumberFormat equivalent (General, sections, scaling commas, and placeholder orders Excel reads by position such as "0#" or "0.#0"). */
export function fromExcelNumberFormat(code: string): string | undefined {
  if (typeof code !== 'string') return undefined;
  const trimmed = code.trim();
  if (trimmed === '' || /^general$/i.test(trimmed)) return undefined;
  const sections = excelSections(code);
  if (!sections || sections.length > 3) return undefined;
  const formats = sections.map(fromExcelSection);
  return formats.includes(undefined) ? undefined : formats.join(';');
}

/** The sections of an Excel code: split at each `;` outside quotes, brackets and a backslash escape. */
function excelSections(code: string): string[] | undefined {
  const sections: string[] = [];
  let start = 0;
  for (let i = 0; i < code.length; i++) {
    const char = code[i]!;
    if (char === '"') { const end = code.indexOf('"', i + 1); if (end < 0) return undefined; i = end; }
    else if (char === '\\') i++;
    else if (char === '[') { const end = code.indexOf(']', i + 1); if (end < 0) return undefined; i = end; }
    else if (char === ';') { sections.push(code.slice(start, i)); start = i + 1; }
  }
  sections.push(code.slice(start));
  return sections;
}

function fromExcelSection(code: string): string | undefined {
  const tokens = excelTokens(code);
  if (!tokens) return undefined;
  const first = tokens.findIndex(token => token.kind === 'placeholder');
  if (first < 0) return undefined;
  let last = first;
  while (last + 1 < tokens.length && tokens[last + 1]!.kind === 'placeholder') last++;
  if (tokens.slice(last + 1).some(token => token.kind === 'placeholder')) return undefined;
  const numeric = tokens.slice(first, last + 1).map(token => (token as { text: string }).text).join('');
  // One run of placeholders: integer part, optional decimals. A comma must sit between integer placeholders (a trailing
  // comma scales by 1000 in Excel, which NumberFormat cannot say).
  const match = /^([#0,]*)(?:\.([#0]+))?$/.exec(numeric);
  if (!match || !/[#0]/.test(numeric)) return undefined;
  const integer = match[1] ?? '';
  if (/^,|,$/.test(integer) || integer.includes(',,')) return undefined;
  if (/,/.test(integer) && !/[#0]/.test(integer)) return undefined;
  // Excel reads placeholders by position and NumberFormat counts zeros: they agree only when every '#' precedes every
  // '0' in the integer part and every '0' precedes every '#' in the decimals. Other orders ('0#', '0.#0') are not mapped.
  if (/0[#,]*#/.test(integer) || /#0/.test(match[2] ?? '')) return undefined;
  const percentTokens = tokens.filter(token => token.kind === 'percent').length;
  // FR-20 (E5): literal text is written so the NumberFormat reads it back as text: a quote or backslash is escaped anywhere, and
  // a placeholder character ('#', '0', ',', '.') or ';' before the numeric part too (it would otherwise read as a placeholder).
  const literalText = (list: ExcelToken[], before: boolean) => list.map(token => token.kind === 'percent' ? '%' : token.kind === 'literal' ? opfLiteral(token.text, before) : '').join('');
  const quotedPercent = tokens.some(token => token.kind === 'literal' && token.quoted && token.text.includes('%'));
  // NumberFormat scales by 100 once when any '%' appears; Excel once per unquoted '%'.
  if (percentTokens > 1 || (percentTokens === 0 && quotedPercent)) return undefined;
  const prefix = literalText(tokens.slice(0, first), true);
  const suffix = literalText(tokens.slice(last + 1), false);
  const format = `${prefix}${numeric}${suffix}`;
  // The NumberFormat must read back as the same text around one numeric part, in one section.
  const parts = formatParts(format);
  const printed = (list: ExcelToken[]) => list.map(token => token.kind === 'percent' ? '%' : token.kind === 'literal' ? token.text : '').join('');
  if (!parts || numberPatternText(parts.prefix) !== printed(tokens.slice(0, first)) || numberPatternText(parts.suffix) !== printed(tokens.slice(last + 1)) || numberPatternSections(format)?.length !== 1) return undefined;
  return format;
}

/** Literal text in NumberFormat form: '"', '\\' and ';' escaped with a backslash, and before the numeric part '#', '0', ',' and '.' too. */
function opfLiteral(text: string, before: boolean): string {
  const special = before ? /["\\;#0,.]/g : /["\\;]/g;
  return text.replace(special, char => `\\${char}`);
}

// ---------------------------------------------------------------------------------------------------------------
// Columns and datasets

export function columnName(column: unknown): string | undefined {
  if (typeof column === 'string') return column;
  if (record(column) && typeof column.name === 'string') return column.name;
  return undefined;
}
function columnFormat(column: unknown): string | undefined {
  return record(column) && typeof column.format === 'string' ? column.format : undefined;
}

const COLUMN_TYPES: readonly string[] = ['text', 'number', 'date', 'boolean'];
const COLUMN_ROLES: readonly string[] = ['dimension', 'measure'];
function columnType(column: unknown): DataColumnType | undefined {
  return record(column) && typeof column.type === 'string' && COLUMN_TYPES.includes(column.type) ? (column.type as DataColumnType) : undefined;
}
function columnRole(column: unknown): DataColumnRole | undefined {
  return record(column) && typeof column.role === 'string' && COLUMN_ROLES.includes(column.role) ? (column.role as DataColumnRole) : undefined;
}
function columnUnit(column: unknown): string | undefined {
  return record(column) && typeof column.unit === 'string' && column.unit !== '' ? column.unit : undefined;
}

/**
 * FR-05: what a dataset column declares: its `type`, `role` and `unit` (only the keys it writes), by dataset id and column name. An empty object for a
 * column that declares none (a string column); undefined when the document has no such dataset or column. The one reader tools use (a metric
 * that aggregates a column checks the type before it sums); it never looks at the cells.
 */
export function datasetColumnDeclaration(document: unknown, dataset: string, field: string): { type?: DataColumnType; role?: DataColumnRole; unit?: string } | undefined {
  const datasets = datasetsOf(document);
  const found = own(datasets, dataset) ? datasets[dataset] : undefined;
  if (!record(found) || !Array.isArray(found.columns)) return undefined;
  const column = found.columns.find((entry: unknown) => columnName(entry) === field);
  if (column === undefined) return undefined;
  const type = columnType(column), role = columnRole(column), unit = columnUnit(column);
  return { ...(type ? { type } : {}), ...(role ? { role } : {}), ...(unit ? { unit } : {}) };
}

const languageOf = (document: unknown): string | undefined => (record(document) && typeof document.language === 'string' ? document.language : undefined);

function datasetsOf(document: unknown): Record<string, unknown> {
  return record(document) && record(document.datasets) ? document.datasets : {};
}

/** True when the value is a dataset reference (`{ dataset: "<id>" }`). */
export function isDatasetRef(value: unknown): value is DatasetRef {
  return record(value) && typeof value.dataset === 'string';
}

interface Selection { names: string[]; formats: (string | undefined)[]; types: (DataColumnType | undefined)[]; columns: unknown[]; indices: number[] }

/** Select (and order) columns by `fields`; report unknown and ambiguous names. */
function selectFields(columns: unknown[], fields: unknown, fieldsPath: string, columnsPath: string, diagnostics: DataDiagnostic[]): Selection {
  const names = columns.map(column => columnName(column) ?? '');
  if (!Array.isArray(fields)) return { names, formats: columns.map(columnFormat), types: columns.map(columnType), columns, indices: names.map((_, index) => index) };
  duplicateColumns(names, columnsPath, diagnostics);
  const indices: number[] = [];
  fields.forEach((field, index) => {
    const found = typeof field === 'string' ? names.indexOf(field) : -1;
    if (found < 0) diagnostics.push({ code: 'dataset-field-unknown', severity: 'error', path: at(fieldsPath, index), message: `field ${JSON.stringify(field)} is not a column of the dataset; use one of ${names.map(name => JSON.stringify(name)).join(', ')}` });
    else indices.push(found);
  });
  return { names: indices.map(index => names[index]!), formats: indices.map(index => columnFormat(columns[index])), types: indices.map(index => columnType(columns[index])), columns: indices.map(index => columns[index]), indices };
}

function duplicateColumns(names: string[], columnsPath: string, diagnostics: DataDiagnostic[]): void {
  const seen = new Set<string>();
  names.forEach((name, index) => {
    if (seen.has(name)) diagnostics.push({ code: 'data-column-duplicate', severity: 'error', path: at(columnsPath, index), message: `column name ${JSON.stringify(name)} is used by an earlier column; column names must be unique where fields or a chart mapping address them` });
    seen.add(name);
  });
}

/** A number format that cannot be read (error), or one whose trailing commas do not scale the number as they do in Excel (warning). */
function checkNumberFormat(format: unknown, path: string, diagnostics: DataDiagnostic[]): void {
  const error = numberFormatError(format), scale = error || typeof format !== 'string' ? undefined : numberFormatScaleCommas(format);
  if (error) diagnostics.push({ code: 'number-format-invalid', severity: 'error', path, message: error });
  else if (scale) diagnostics.push({ code: 'number-format-scale', severity: 'warning', path, message: scale });
}

function formatDiagnostics(columns: unknown[], columnsPath: string, diagnostics: DataDiagnostic[]): void {
  columns.forEach((column, index) => {
    if (!record(column) || column.format === undefined) return;
    checkNumberFormat(column.format, at(columnsPath, index, 'format'), diagnostics);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// FR-05: typed columns

/** True when `value` is a cell of the declared column `type`. `null` is a gap in any type; a number is a finite one and never a numeric string. */
export function cellMatchesType(value: unknown, type: DataColumnType, language?: string): boolean {
  if (value === null || value === undefined) return true;
  switch (type) {
    case 'text': return typeof value === 'string';
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'boolean': return typeof value === 'boolean';
    case 'date': return (typeof value === 'string' || typeof value === 'number') && isTimeLabel(value, language);
  }
}

/** The value as a cell shows it in a finding: JSON, cut at 40 characters. */
function shownCell(value: unknown): string {
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 40 ? `${text.slice(0, 39)}...` : text;
}

/** More cells of one column than this are one finding of the column, not one per cell. */
const TYPE_FINDINGS_PER_COLUMN = 5;

/**
 * FR-05: the `data-cell-type` warnings of one dataset or inline chart data: a cell that does not match its column's declared `type`, one
 * warning per cell up to five in a column and one for the whole column after that. `label` is how the message names the data ('dataset "sales"',
 * "this chart's data"); `rowsPath` is the JSON Pointer of the rows. Rows count from 1 in the message and from 0 in the path.
 */
function cellTypeDiagnostics(columns: unknown[], rows: unknown[], label: string, rowsPath: string, language: string | undefined, diagnostics: DataDiagnostic[]): void {
  columns.forEach((column, index) => {
    const type = columnType(column);
    if (!type) return;
    const name = columnName(column) ?? '';
    const bad: number[] = [];
    rows.forEach((row, rowIndex) => {
      if (Array.isArray(row) && index < row.length && !cellMatchesType(row[index], type, language)) bad.push(rowIndex);
    });
    if (!bad.length) return;
    const where = (rowIndex: number) => `Row ${rowIndex + 1} of ${label} holds ${shownCell((rows[rowIndex] as unknown[])[index])} in column ${JSON.stringify(name)}, which is typed ${type}.`;
    if (bad.length <= TYPE_FINDINGS_PER_COLUMN) {
      for (const rowIndex of bad) diagnostics.push({ code: 'data-cell-type', severity: 'warning', path: at(rowsPath, rowIndex, index), message: where(rowIndex) });
    } else {
      const first = bad[0]!;
      diagnostics.push({ code: 'data-cell-type', severity: 'warning', path: at(rowsPath, first, index), aggregate: true, message: `${bad.length} cells of column ${JSON.stringify(name)} of ${label} do not match its type ${type}; first at row ${first + 1}, which holds ${shownCell((rows[first] as unknown[])[index])}.` });
    }
  });
}

/** The value at a JSON Pointer's segments, or undefined. */
function valueAtSegments(root: unknown, segments: string[]): unknown {
  let current = root;
  for (const key of segments) {
    if (Array.isArray(current)) current = /^\d+$/.test(key) ? current[Number(key)] : undefined;
    else if (record(current) && own(current, key)) current = current[key];
    else return undefined;
  }
  return current;
}

/** The text of one cell converted to its column's declared type with no change of meaning: a strict decimal string to a number, a number to its shortest decimal string. */
function convertedCell(value: unknown, type: DataColumnType): { value: DataCellValue } | undefined {
  if (type === 'number' && typeof value === 'string') { const number = chartNumber(value); return number === null ? undefined : { value: number }; }
  if (type === 'text' && typeof value === 'number' && Number.isFinite(value)) return { value: String(value) };
  return undefined;
}

/** A safe fix of a `data-cell-type` finding: JSON Patch operations that store the cell (or, for the finding of a whole column, every cell of it) in its column's declared type. */
export interface CellTypeFix { title: string; patches: ChartNumberFixOperation[] }

/**
 * FR-05: the safe fix of the `data-cell-type` finding at `cellPath` (`/datasets/<id>/rows/<r>/<c>`, or the rows of inline chart data), or undefined
 * when nothing can be converted without changing the meaning: in a `number` column a string in strict decimal syntax (the syntax chart values already
 * read) becomes the number, and in a `text` column a finite number becomes its shortest decimal string. `"12%"` in a number column stays and keeps its
 * warning. The fix never changes the column's declared type. `aggregate` is true for the finding that stands for the whole column.
 */
export function suggestCellTypeFix(document: unknown, cellPath: string, aggregate = false): CellTypeFix | undefined {
  const segments = cellPath.split('/').slice(1).map(part => part.replaceAll('~1', '/').replaceAll('~0', '~'));
  if (segments.length < 4 || segments[segments.length - 3] !== 'rows') return undefined;
  const column = Number(segments[segments.length - 1]), row = Number(segments[segments.length - 2]);
  const owner = valueAtSegments(document, segments.slice(0, -3));
  if (!record(owner) || !Array.isArray(owner.columns) || !Array.isArray(owner.rows)) return undefined;
  const type = columnType(owner.columns[column]);
  if (!type) return undefined;
  const rowsPath = segments.slice(0, -2);
  const patches: ChartNumberFixOperation[] = [];
  owner.rows.forEach((cells: unknown, index: number) => {
    if (!aggregate && index !== row) return;
    if (!Array.isArray(cells) || column >= cells.length) return;
    const converted = convertedCell(cells[column], type);
    if (converted) patches.push({ op: 'replace', path: `${rowsPath.map(part => `/${segment(part)}`).join('')}/${index}/${column}`, value: converted.value });
  });
  if (!patches.length) return undefined;
  const name = JSON.stringify(columnName(owner.columns[column]) ?? '');
  return { title: patches.length === 1 ? `Store the cell as ${type === 'number' ? 'a number' : 'text'}` : `Store ${patches.length} cells of column ${name} as ${type === 'number' ? 'numbers' : 'text'}`, patches };
}

/**
 * Diagnostics of the top-level datasets themselves: duplicate column names, invalid column formats and a `datasource` that names no
 * data source. (The credential and staleness checks of data sources are `validate`'s: data-source-checks.ts.)
 */
export function datasetDiagnostics(document: unknown): DataDiagnostic[] {
  const diagnostics: DataDiagnostic[] = [];
  for (const [id, dataset] of Object.entries(datasetsOf(document))) {
    diagnostics.push(...unknownDataSourceDiagnostics(dataset, at('/datasets', id), document));
    if (!record(dataset) || !Array.isArray(dataset.columns)) continue;
    const columnsPath = at('/datasets', id, 'columns');
    duplicateColumns(dataset.columns.map(column => columnName(column) ?? ''), columnsPath, diagnostics);
    formatDiagnostics(dataset.columns, columnsPath, diagnostics);
    if (Array.isArray(dataset.rows)) cellTypeDiagnostics(dataset.columns, dataset.rows, `dataset ${JSON.stringify(id)}`, at('/datasets', id, 'rows'), languageOf(document), diagnostics);
  }
  return diagnostics;
}

/** The inline form of a dataset column; a table header is a DataColumn (name and format), so `forTable` leaves the declarations out. */
function inlineColumn(column: unknown, forTable = false): string | DatasetColumn {
  const name = columnName(column) ?? '';
  const format = columnFormat(column), type = forTable ? undefined : columnType(column), role = forTable ? undefined : columnRole(column), unit = forTable ? undefined : columnUnit(column);
  return format === undefined && type === undefined && role === undefined && unit === undefined ? name : { name, ...(format !== undefined ? { format } : {}), ...(type ? { type } : {}), ...(role ? { role } : {}), ...(unit !== undefined ? { unit } : {}) };
}

/** The inline copy of a dataset reference, or undefined when the id or a field is unknown. */
function inlinedData(ref: DatasetRef | Record<string, unknown>, datasets: Record<string, unknown>, forTable = false): ({ columns: (string | DatasetColumn)[]; rows: DataCellValue[][] } & DataProvenance) | undefined {
  const id = ref.dataset as string;
  const dataset = own(datasets, id) ? datasets[id] : undefined;
  if (!record(dataset) || !Array.isArray(dataset.columns) || !Array.isArray(dataset.rows)) return undefined;
  const diagnostics: DataDiagnostic[] = [];
  const selection = selectFields(dataset.columns, ref.fields, '', '', diagnostics);
  if (diagnostics.some(entry => entry.code === 'dataset-field-unknown')) return undefined;
  const rows = dataset.rows.map((row: unknown) => selection.indices.map(index => (Array.isArray(row) && index < row.length ? structuredClone(row[index]) : null) as DataCellValue));
  return { columns: selection.columns.map(column => inlineColumn(column, forTable)), rows, ...dataProvenance(dataset) };
}

/**
 * Pure: a copy of the document where every chart and table DatasetRef is replaced by inline data (columns as
 * DataColumn when a format applies, rows copied; a chart also takes the dataset's provenance keys). `datasets` stays in
 * place. Unknown ids (and references naming an unknown field) are left as they are.
 */
export function inlineDatasets<T>(document: T): T {
  if (!record(document)) return document;
  const copy = structuredClone(document) as Record<string, any>;
  const datasets = datasetsOf(copy);
  if (!Object.keys(datasets).length) return copy as T;
  visitDataPayloads(copy, payload => {
    if (record(payload.chart) && isDatasetRef(payload.chart.data)) {
      const inline = inlinedData(payload.chart.data, datasets);
      if (inline) payload.chart.data = inline;
    }
    if (record(payload.table) && isDatasetRef(payload.table.data)) payload.table = inlineTable(payload.table, datasets) ?? payload.table;
  });
  return copy as T;
}

/** The inline form of a dataset-backed table (`{ columns, rows }`), or undefined when the id or a field is unknown. */
function inlineTable(table: Record<string, any>, datasets: Record<string, unknown>): Record<string, unknown> | undefined {
  const inline = inlinedData(table.data, datasets, true);
  if (!inline) return undefined;
  const { data: _data, ...rest } = table;
  return { ...rest, columns: inline.columns, rows: inline.rows };
}

/** A table in inline form: a dataset-backed table is copied from the document's dataset; anything else is returned as is. */
export function inlineTableData<T>(table: T, document?: unknown): T {
  if (!record(table) || !isDatasetRef(table.data)) return table;
  return (inlineTable(table, datasetsOf(document)) ?? table) as T;
}

/** A chart in inline form: a dataset reference in `data` is copied from the document's dataset; anything else is returned as is. */
export function inlineChartData<T>(chart: T, document?: unknown): T {
  if (!record(chart) || !isDatasetRef(chart.data)) return chart;
  const inline = inlinedData(chart.data, datasetsOf(document));
  return (inline ? { ...chart, data: inline } : chart) as T;
}

/** Visit every chart and table payload of every slide (root, nested blocks, promoted regions). */
function visitDataPayloads(document: Record<string, any>, visit: (payload: Record<string, any>) => void): void {
  if (!Array.isArray(document.slides)) return;
  const walk = (payload: Record<string, any>, depth: number, ancestors: unknown[]): void => {
    visit(payload);
    if (depth >= 32 || ancestors.includes(payload) || !Array.isArray(payload.blocks)) return;
    const nested = [...ancestors, payload];
    for (const block of payload.blocks) if (record(block)) walk(block, depth + 1, nested);
  };
  for (const slide of document.slides) {
    if (!record(slide)) continue;
    walk(slide, 0, []);
    for (const [key, value] of Object.entries(slide)) if (record(value) && /^(top|middle|bottom|start|center|end)([+:]|$)/.test(key)) walk(value, 1, [slide]);
  }
}

/** The ids of top-level datasets that no chart or table references, in declaration order. */
export function unusedDatasets(document: unknown): string[] {
  const datasets = datasetsOf(document);
  const ids = Object.keys(datasets);
  if (!ids.length || !record(document)) return [];
  const used = new Set<string>();
  visitDataPayloads(document, payload => {
    if (record(payload.chart) && isDatasetRef(payload.chart.data)) used.add(payload.chart.data.dataset);
    if (record(payload.table) && isDatasetRef(payload.table.data)) used.add(payload.table.data.dataset);
    // FR-06: a metric computed from a dataset uses it.
    if (record(payload.metric) && record(payload.metric.data) && typeof payload.metric.data.dataset === 'string') used.add(payload.metric.data.dataset);
  });
  return ids.filter(id => !used.has(id));
}

// ---------------------------------------------------------------------------------------------------------------
// Charts

/** True for a chart type with an X value axis (scatter). */
export function isXYChartType(type: unknown): boolean {
  return chartOptionTarget(type)?.kind === 'scatter';
}

const VARIABLE_REFERENCE = /^var:([a-z][a-z0-9-]*)$/;

function numberVariable(document: unknown, cell: unknown): boolean {
  if (typeof cell !== 'string') return false;
  const id = VARIABLE_REFERENCE.exec(cell)?.[1];
  if (!id || !record(document) || !record(document.variables)) return false;
  const variable = document.variables[id];
  return record(variable) && variable.type === 'number';
}

/**
 * Resolve a chart's data to the canonical positional table: [category, (x,) ...series].
 * Category cells are kept as authored; X and series cells pass through chartNumber.
 * Inline ChartData, a DatasetRef (needs the document) and mapping are resolved here.
 */
export function resolveChartData(chart: unknown, document?: unknown, options: DataResolveOptions = {}): ResolvedChartData {
  const base = options.path ?? '';
  const diagnostics: DataDiagnostic[] = [];
  const fail = (reason: 'dataset-unknown' | 'no-rows' | 'no-columns', message: string): ResolvedChartData => ({ ok: false, reason, message, diagnostics });
  const data = record(chart) ? chart.data : undefined;
  if (!record(data)) return fail('no-columns', 'The chart has no data.');
  let columns: unknown[];
  let rows: unknown[];
  let columnsPath: string;
  let rowsPath: string;
  let provenance: DataProvenance | undefined;
  let datasetId: string | undefined;
  let selected: number[] | undefined;
  if (isDatasetRef(data)) {
    datasetId = data.dataset;
    const datasets = datasetsOf(document);
    const dataset = own(datasets, datasetId) ? datasets[datasetId] : undefined;
    if (!record(dataset) || !Array.isArray(dataset.columns) || !Array.isArray(dataset.rows)) {
      diagnostics.push({ code: 'dataset-unknown', severity: 'error', path: at(base, 'data', 'dataset'), message: `unknown dataset '${datasetId}'; add it to the top-level datasets map` });
      return fail('dataset-unknown', `The chart references dataset '${datasetId}', which the document does not hold.`);
    }
    columnsPath = at('/datasets', datasetId, 'columns');
    rowsPath = at('/datasets', datasetId, 'rows');
    formatDiagnostics(dataset.columns, columnsPath, diagnostics);
    const selection = selectFields(dataset.columns, data.fields, at(base, 'data', 'fields'), columnsPath, diagnostics);
    columns = selection.columns;
    selected = selection.indices;
    rows = dataset.rows;
    provenance = dataProvenance(dataset);
  } else {
    if (!Array.isArray(data.columns)) return fail('no-columns', 'The chart data has no columns.');
    columns = data.columns;
    rows = Array.isArray(data.rows) ? data.rows : [];
    columnsPath = at(base, 'data', 'columns');
    rowsPath = at(base, 'data', 'rows');
    formatDiagnostics(columns, columnsPath, diagnostics);
    cellTypeDiagnostics(columns, rows, "this chart's data", rowsPath, languageOf(document), diagnostics);
    provenance = dataProvenance(data);
    diagnostics.push(...unknownDataSourceDiagnostics(data, at(base, 'data'), document));
  }
  if (!columns.length) return fail('no-columns', 'The chart data has no columns.');
  const names = columns.map(column => columnName(column) ?? '');
  const formats = columns.map(columnFormat);
  const types = columns.map(columnType);
  const mapping = record(chart) && record(chart.mapping) ? chart.mapping : undefined;
  if (mapping && !selected) duplicateColumns(names, columnsPath, diagnostics);
  const mappingPath = at(base, 'mapping');
  const xy = isXYChartType(record(chart) ? chart.type : undefined);
  const known = (name: unknown, path: string): number | undefined => {
    if (name === undefined) return undefined;
    const index = typeof name === 'string' ? names.indexOf(name) : -1;
    if (index < 0) {
      diagnostics.push({ code: 'chart-mapping-unknown-column', severity: 'error', path, message: `mapping names column ${JSON.stringify(name)}, which the chart data does not have; use one of ${names.map(entry => JSON.stringify(entry)).join(', ')}` });
      return undefined;
    }
    return index;
  };
  const category = known(mapping?.category, at(mappingPath, 'category')) ?? 0;
  let x: number | undefined;
  if (xy) {
    let mapped = known(mapping?.x, at(mappingPath, 'x'));
    // Two columns of numbers are the X and Y values of each point: the first column names the points and places them.
    const pair = names.length === 2 && rows.length > 0 && rows.every(row => {
      const cell = Array.isArray(row) ? row[selected ? selected[category]! : category] : undefined;
      return typeof cell === 'number' && Number.isFinite(cell);
    });
    if (mapped === category && !pair) {
      diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path: at(mappingPath, 'x'), message: `the X column ${JSON.stringify(names[category])} is also the category column; the default X column is used` });
      mapped = undefined;
    }
    // The default X column needs three or more columns (the legacy rule of both engines): with two, the second column
    // is the one series, plotted against row numbers. An X that leaves no series is adapted below.
    x = mapped ?? (names.length > 2 ? (category === 1 ? 0 : 1) : undefined);
    if (x !== undefined && (x >= names.length || x === category)) x = undefined;
    if (pair && x === undefined) x = category;
  } else if (mapping?.x !== undefined) {
    diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path: at(mappingPath, 'x'), message: `a '${String(record(chart) ? chart.type : '')}' chart has no X value axis; mapping.x is ignored` });
  }
  // FR-07: a bullet chart's target column (mapping.target); on any other chart type it is ignored with a warning.
  const bullet = record(chart) && typeof chart.type === 'string' && chart.type.trim().toLowerCase() === 'bullet';
  let target: number | undefined;
  if (mapping?.target !== undefined) {
    const path = at(mappingPath, 'target');
    const found = known(mapping.target, path);
    if (found !== undefined && !bullet) diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `a '${String(record(chart) ? chart.type : '')}' chart draws no target; mapping.target is ignored (only a bullet chart draws a target tick)` });
    else if (found !== undefined && found === category) diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `the target column ${JSON.stringify(names[found])} is also the category column; no target is drawn` });
    else target = found;
  }
  // 0.38: a bubble chart's size column (mapping.size; default the last column of four or more); on any other chart type it is ignored with a warning.
  const bubble = record(chart) && chartOptionTarget(chart.type)?.bubble === true;
  let size: number | undefined;
  if (mapping?.size !== undefined) {
    const path = at(mappingPath, 'size');
    const found = known(mapping.size, path);
    if (found !== undefined && !bubble) diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `a '${String(record(chart) ? chart.type : '')}' chart draws no bubbles; mapping.size is ignored (only a bubble chart sizes its points)` });
    else if (found !== undefined && (found === category || found === x)) diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `the size column ${JSON.stringify(names[found])} is also the ${found === category ? 'category' : 'X'} column; every bubble is drawn at one size` });
    else size = found;
  } else if (bubble && !Array.isArray(mapping?.series) && names.length >= 4) {
    const last = names.length - 1;
    if (last !== category && last !== x) size = last;
  }
  // 0.38 (opf#1712 review): a bubble chart whose size column does not resolve draws every bubble at one size, which is reported: three
  // columns (PowerPoint's X, Y and size layout reads as point name, X and Y), 'mapping.series' without 'mapping.size', or a last column
  // that is the category or X column. A named size that is unknown or is the category or X column is reported above.
  if (bubble && size === undefined && mapping?.size === undefined) {
    const mapped = Array.isArray(mapping?.series);
    diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path: mapped ? at(mappingPath, 'series') : columnsPath, message: mapped
      ? 'mapping.series is given and mapping.size is not, so no column sizes the bubbles; every bubble is drawn at one size. Name the size column with mapping.size'
      : names.length >= 4
        ? `the last column ${JSON.stringify(names[names.length - 1])} is the ${names.length - 1 === category ? 'category' : 'X'} column, so no column sizes the bubbles; every bubble is drawn at one size. Name the size column with mapping.size`
        : `a bubble chart sizes its bubbles by its last column only when it has four or more columns (point name, X, Y and size); this one has ${names.length}, so every bubble is drawn at one size. Name the size column with mapping.size (and put a point name column first)` });
  }
  // 0.38: a stacked chart's offset column (mapping.offset), the invisible first layer of the stack; on any other chart type it is ignored.
  let offset: number | undefined;
  if (mapping?.offset !== undefined) {
    const path = at(mappingPath, 'offset');
    const found = known(mapping.offset, path);
    if (found !== undefined && !chartOffsetSupported(record(chart) ? chart.type : undefined)) diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `a '${String(record(chart) ? chart.type : '')}' chart has no stack to lift; mapping.offset is ignored (only a stacked-area, stacked-column or stacked-bar chart takes an offset)` });
    else if (found !== undefined && found === category) diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `the offset column ${JSON.stringify(names[found])} is also the category column; the stack is not lifted` });
    else offset = found;
  }
  // 0.38: a sunburst's hierarchy columns below the category (mapping.levels; default the text columns that directly follow it). On any other
  // chart type mapping.levels is ignored with a warning.
  const sunburst = record(chart) && chartOptionTarget(chart.type)?.kind === 'sunburst';
  // A column whose filled cells are all text (and not numbers written as text): a sunburst level, never its value column.
  const textColumn = (column: number): boolean => {
    if (types[column] !== undefined) return types[column] === 'text';
    const sourceIndex = selected ? selected[column]! : column;
    let filled = 0;
    for (const row of rows) {
      const cell = Array.isArray(row) && sourceIndex < row.length ? row[sourceIndex] : null;
      if (cell === null || cell === undefined || cell === '') continue;
      if (typeof cell !== 'string' || chartNumber(cell) !== null || numberVariable(document, cell)) return false;
      filled += 1;
    }
    return filled > 0;
  };
  const levelColumns: number[] = [];
  if (mapping?.levels !== undefined) {
    const path = at(mappingPath, 'levels');
    if (!sunburst) diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `a '${String(record(chart) ? chart.type : '')}' chart draws no hierarchy; mapping.levels is ignored (only a sunburst chart has levels)` });
    else if (Array.isArray(mapping.levels)) mapping.levels.forEach((name: unknown, index: number) => {
      const found = known(name, at(path, index));
      if (found === undefined) return;
      if (found === category || levelColumns.includes(found)) diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path: at(path, index), message: `level ${JSON.stringify(name)} is ${found === category ? 'the category column, the innermost ring already' : 'listed twice; it is one ring'}` });
      else levelColumns.push(found);
    });
  } else if (sunburst) {
    // The value column stays: the inferred levels never take the last column.
    for (let column = category + 1; column < names.length - 1 && textColumn(column); column += 1) levelColumns.push(column);
  }
  // 0.38: the columns that hold error bar amounts ({ column }) are not plotted. They are read only on a chart type that draws error bars.
  const errorEntries = record(chart) && Array.isArray(chart.errorBars) && chartErrorBarsSupported(chart.type) ? chart.errorBars : [];
  const amountColumns = new Map<number, string>();
  const amountIndex = new Map<string, number | undefined>();
  errorEntries.forEach((entry: unknown, index: number) => {
    if (!record(entry)) return;
    for (const side of ['plus', 'minus'] as const) {
      const name = chartErrorAmountColumn(entry[side]);
      if (name === undefined) continue;
      const path = at(base, 'errorBars', index, side, 'column');
      const found = known(name, path);
      if (found !== undefined && (found === category || found === x)) {
        diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `the error bar column ${JSON.stringify(name)} is also the ${found === category ? 'category' : 'X'} column; no bar is drawn on that side` });
        amountIndex.set(`${index}.${side}`, undefined);
        continue;
      }
      amountIndex.set(`${index}.${side}`, found);
      if (found !== undefined) amountColumns.set(found, name);
    }
  });
  let series: number[];
  if (Array.isArray(mapping?.series)) {
    series = [];
    mapping.series.forEach((name: unknown, index: number) => {
      const path = at(mappingPath, 'series', index);
      const found = known(name, path);
      if (found === undefined) return;
      if (found === category || found === x) {
        diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `series ${JSON.stringify(name)} is the ${found === category ? 'category' : 'X'} column; it is not plotted as a series` });
        return;
      }
      if (found === target) {
        diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `series ${JSON.stringify(name)} is the target column; it is drawn as the target tick, not as a series` });
        return;
      }
      if (found === size) {
        diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `series ${JSON.stringify(name)} is the size column; it sizes the bubbles, not plotted as a series` });
        return;
      }
      if (found === offset) {
        diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `series ${JSON.stringify(name)} is the offset column; it lifts the stack invisibly, not plotted as a series` });
        return;
      }
      if (amountColumns.has(found)) {
        diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `series ${JSON.stringify(name)} holds error bar amounts; it is not plotted as a series` });
        return;
      }
      if (levelColumns.includes(found)) {
        diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `series ${JSON.stringify(name)} is a level of the hierarchy; it is drawn as a ring, not as a series` });
        return;
      }
      if (series.includes(found)) {
        diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `series ${JSON.stringify(name)} is listed twice; it is plotted once` });
        return;
      }
      series.push(found);
    });
  } else series = names.map((_, index) => index).filter(index => index !== category && index !== x && index !== target && index !== size && index !== offset && !amountColumns.has(index) && !levelColumns.includes(index)
    // A sunburst's text columns that mapping.levels leaves out are not its value column either.
    && !(sunburst && textColumn(index)));
  // An X column needs at least one series beside it; otherwise it is plotted as the series against row numbers.
  if (x !== undefined && !series.length) {
    diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path: at(mappingPath, mapping?.x !== undefined ? 'x' : 'series'), message: `no series is left beside the X column ${JSON.stringify(names[x])}; it is plotted as the series against row numbers` });
    series = [x];
    x = undefined;
  }
  // OPF 0.40: the entries of `chart.series` by the column they name. A name the data does not have is an error on every chart type.
  const named = new Map<number, ChartSeriesEntry>();
  for (const entry of chartSeriesEntries(chart)) {
    const path = at(base, 'series', entry.index, 'name');
    const column = known(entry.name, path);
    if (column === undefined) continue;
    if (!series.includes(column)) diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `${JSON.stringify(entry.name)} is not a plotted series of the chart; the entry is ignored` });
    else if (named.has(column)) diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path, message: `series ${JSON.stringify(entry.name)} is listed twice; the first entry counts` });
    else named.set(column, entry);
  }
  // FA-15: a combo chart draws its series as clustered columns, except the ones an entry of `series` draws as a line (default: the last series),
  // which are lines with markers; `axis: "secondary"` moves a line series to a secondary value axis. Column series come first, then
  // the primary-axis lines, then the secondary-axis lines (one native chart group each, so the PPTX series order is this order).
  let combo: ChartComboSeries[] | undefined;
  if (record(chart) && chartOptionTarget(chart.type)?.kind === 'combo') {
    const drawn = chartSeriesEntries(chart).some(entry => entry.draw === 'line');
    const lines = new Set([...named].filter(([, entry]) => entry.draw === 'line').map(([column]) => column));
    if (!drawn && series.length >= 2) {
      const last = series.filter(column => named.get(column)?.draw !== 'column').at(-1);
      if (last !== undefined) lines.add(last);
    }
    if (series.length && series.every(column => lines.has(column))) {
      lines.delete(series[0]!);
      diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path: at(base, drawn ? 'series' : 'type'), message: series.length === 1
        ? `a combo chart needs at least two series, one drawn as columns and one as a line; its one series ${JSON.stringify(names[series[0]!])} is drawn as columns`
        : `a combo chart keeps at least one column series; ${JSON.stringify(names[series[0]!])} is drawn as columns, not as a line` });
    } else if (series.length === 1) {
      diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path: at(base, 'type'), message: `a combo chart needs at least two series, one drawn as columns and one as a line; its one series ${JSON.stringify(names[series[0]!])} is drawn as columns` });
    }
    const secondary = new Set<number>();
    for (const [column, entry] of named) {
      if (entry.axis !== 'secondary') continue;
      if (lines.has(column)) secondary.add(column);
      else diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path: at(base, 'series', entry.index, 'axis'), message: `${JSON.stringify(entry.name)} is drawn as columns; only a line series can use the secondary axis, so it stays on the primary axis` });
    }
    const bars = series.filter(column => !lines.has(column));
    const primaryLines = series.filter(column => lines.has(column) && !secondary.has(column));
    const secondaryLines = series.filter(column => lines.has(column) && secondary.has(column));
    series = [...bars, ...primaryLines, ...secondaryLines];
    combo = [
      ...bars.map(() => ({ role: 'bar' as const, axis: 'primary' as const })),
      ...primaryLines.map(() => ({ role: 'line' as const, axis: 'primary' as const })),
      ...secondaryLines.map(() => ({ role: 'line' as const, axis: 'secondary' as const })),
    ];
  }
  // 0.38: a stock chart draws one candlestick per period from four value columns, open, high, low and close in that order. OPF 0.41: or one
  // bar per period from its low to its high with a tick at the close, from three, high, low and close.
  if (record(chart) && chartOptionTarget(chart.type)?.kind === 'stock' && series.length < 3) {
    const mapped = Array.isArray(mapping?.series);
    diagnostics.push({ code: 'chart-stock-series', severity: 'error', path: mapped ? at(mappingPath, 'series') : columnsPath, message: `a stock chart needs four value columns, open, high, low and close, or three, high, low and close, in that order; this chart ${mapped ? 'maps' : 'has'} ${series.length}${series.length ? ` (${series.map(index => JSON.stringify(names[index])).join(', ')})` : ''}, so no price is drawn` });
  }
  // An explicit reference is never dropped silently: a type without one value axis for every series is an error that names the property.
  if (record(chart) && Array.isArray(chart.referenceLines) && chart.referenceLines.length > 0 && typeof chart.type === 'string' && !CHART_REFERENCE_TYPES.has(chart.type))
    diagnostics.push({code:'chart-reference-unsupported-type',severity:'error',path:at(base,'referenceLines'),message:`referenceLines needs a chart with one value axis for every series (${[...CHART_REFERENCE_TYPES].join(', ')}); a '${chart.type}' chart has none. Remove referenceLines or change the chart type.`});
  // opf#1276: the axis of a 100% stacked chart always ends at 100% (and at -100% where a value is negative), so a line past it has no place.
  if (record(chart) && Array.isArray(chart.referenceLines) && typeof chart.type === 'string' && chart.type.startsWith('100pct') && CHART_REFERENCE_TYPES.has(chart.type)) {
    const least = rows.some(row => Array.isArray(row) && series.some(column => (chartNumber(row[selected ? selected[column]! : column]) ?? 0) < 0)) ? -1 : 0;
    chart.referenceLines.forEach((entry, index) => {
      if (!record(entry) || typeof entry.value !== 'number' || !Number.isFinite(entry.value) || entry.value <= 1 && entry.value >= least) return;
      const share = entry.value > 1 && entry.value <= 100 ? `; for ${entry.value}% write ${Number((entry.value / 100).toPrecision(12))}` : '';
      diagnostics.push({code: 'chart-option-adapted', severity: 'warning', path: at(base, 'referenceLines', index, 'value'), message: `the axis of a '${chart.type}' chart shows shares from ${least === 0 ? '0' : '-1 (-100%)'} to 1 (100%), so a reference line at ${entry.value} is not drawn${share}`});
    });
  }
  if (record(chart) && Array.isArray(chart.referenceLines)) chart.referenceLines.forEach((entry, index) => {
    if (record(entry) && entry.axis === 'secondary' && !combo?.some(series => series.axis === 'secondary')) diagnostics.push({code:'chart-reference-axis-unavailable',severity:'error',path:at(base,'referenceLines',index,'axis'),message:'A secondary reference requires a combo chart with a plotted line series on its secondary value axis.'});
  });
  // FR-07: bands are drawn by bar, column, line and area charts and the bullet chart; unordered bands are drawn sorted.
  diagnostics.push(...chartBandDiagnostics(chart, base));
  const order = [category, ...(x === undefined ? [] : [x]), ...series];
  if (!rows.length) return fail('no-rows', 'The chart data has no rows.');
  // A lone column (no category column) is the chart's values, plotted against row numbers or binned: it is read as numbers too.
  const lone = names.length === 1 && !diagnostics.some(entry => entry.code === 'dataset-field-unknown');
  const out: DataCellValue[][] = rows.map((row, rowIndex) => order.map((column, position) => {
    const sourceIndex = selected ? selected[column]! : column;
    const cell = Array.isArray(row) && sourceIndex < row.length ? row[sourceIndex] : null;
    if (position === 0 && !lone) return (cell === undefined ? null : cell) as DataCellValue;
    const number = chartNumber(cell);
    if (number === null && cell !== null && cell !== undefined && cell !== '' && !numberVariable(document, cell)) {
      diagnostics.push({ code: 'chart-value-not-numeric', severity: 'warning', path: at(rowsPath, rowIndex, sourceIndex), message: `chart value ${JSON.stringify(cell)} is not a number; it is plotted as a gap. Write numbers as plain decimals (12, -3.5, 1e6) and put units, currency and percent in the column format` });
    }
    return number;
  }));
  // FR-07: the bullet's targets, read as numbers like the series (a cell that is not a number is a gap and a warning: no tick in that row).
  let targetValues: (number | null)[] | undefined;
  if (target !== undefined) {
    const sourceIndex = selected ? selected[target]! : target;
    targetValues = rows.map((row, rowIndex) => {
      const cell = Array.isArray(row) && sourceIndex < row.length ? row[sourceIndex] : null;
      const number = chartNumber(cell);
      if (number === null && cell !== null && cell !== undefined && cell !== '' && !numberVariable(document, cell)) {
        diagnostics.push({ code: 'chart-value-not-numeric', severity: 'warning', path: at(rowsPath, rowIndex, sourceIndex), message: `chart value ${JSON.stringify(cell)} is not a number; it is plotted as a gap. Write numbers as plain decimals (12, -3.5, 1e6) and put units, currency and percent in the column format` });
      }
      return number;
    });
  }
  // 0.38: the bubble sizes, read as numbers like the series (a cell that is not a number is a gap and a warning: no bubble in that row).
  let sizeValues: (number | null)[] | undefined;
  if (size !== undefined) {
    const sourceIndex = selected ? selected[size]! : size;
    sizeValues = rows.map((row, rowIndex) => {
      const cell = Array.isArray(row) && sourceIndex < row.length ? row[sourceIndex] : null;
      const number = chartNumber(cell);
      if (number === null && cell !== null && cell !== undefined && cell !== '' && !numberVariable(document, cell)) {
        diagnostics.push({ code: 'chart-value-not-numeric', severity: 'warning', path: at(rowsPath, rowIndex, sourceIndex), message: `chart value ${JSON.stringify(cell)} is not a number; it is plotted as a gap. Write numbers as plain decimals (12, -3.5, 1e6) and put units, currency and percent in the column format` });
      }
      return number;
    });
  }
  // 0.38: the offset values and the error bar amount columns, read as numbers like the series (a cell that is not a number is a gap and a warning).
  const numbersOf = (column: number): (number | null)[] => {
    const sourceIndex = selected ? selected[column]! : column;
    return rows.map((row, rowIndex) => {
      const cell = Array.isArray(row) && sourceIndex < row.length ? row[sourceIndex] : null;
      const number = chartNumber(cell);
      if (number === null && cell !== null && cell !== undefined && cell !== '' && !numberVariable(document, cell)) {
        diagnostics.push({ code: 'chart-value-not-numeric', severity: 'warning', path: at(rowsPath, rowIndex, sourceIndex), message: `chart value ${JSON.stringify(cell)} is not a number; it is plotted as a gap. Write numbers as plain decimals (12, -3.5, 1e6) and put units, currency and percent in the column format` });
      }
      return number;
    });
  };
  const offsetValues = offset !== undefined ? numbersOf(offset) : undefined;
  const amountValues = new Map<number, (number | null)[]>([...amountColumns.keys()].map(column => [column, numbersOf(column)]));
  const errorBars = resolveErrorBars(errorEntries, { chart, names, series, order, out, x, amountIndex, amountValues, known, base, diagnostics });
  // FA-14: chart.highlight names plotted series (columns) and category labels (row label values).
  const highlight = record(chart) && record(chart.highlight) ? chart.highlight : undefined;
  if (highlight) {
    const plotted = order.slice(order.length - series.length).map(index => names[index]!);
    const labels = lone ? undefined : new Set(out.map(row => (row[0] === null || row[0] === undefined ? '' : String(row[0]))));
    // 0.38: a sunburst's categories are the labels of every ring.
    if (labels) for (const column of levelColumns) {
      const sourceIndex = selected ? selected[column]! : column;
      for (const row of rows) {
        const cell = Array.isArray(row) && sourceIndex < row.length ? row[sourceIndex] : null;
        if (cell !== null && cell !== undefined && cell !== '') labels.add(String(cell));
      }
    }
    const listed = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
    const highlightPath = at(base, 'highlight');
    listed(highlight.series).forEach((name, index) => {
      const path = at(highlightPath, 'series', index);
      if (typeof name !== 'string' || !names.includes(name)) {
        diagnostics.push({ code: 'chart-highlight-unknown-name', severity: 'error', path, message: `highlight names series ${JSON.stringify(name)}, which the chart data does not have as a column; use one of ${names.map(entry => JSON.stringify(entry)).join(', ')}` });
      } else if (!plotted.includes(name)) {
        diagnostics.push({ code: 'chart-highlight-adapted', severity: 'warning', path, message: `highlight names column ${JSON.stringify(name)}, which is not plotted as a series (it is the category or X column, or the mapping leaves it out); it highlights nothing` });
      }
    });
    listed(highlight.categories).forEach((name, index) => {
      if (typeof name === 'string' && labels?.has(name)) return;
      const shown = labels ? [...labels].slice(0, 12).map(entry => JSON.stringify(entry)).join(', ') : '';
      diagnostics.push({ code: 'chart-highlight-unknown-name', severity: 'error', path: at(highlightPath, 'categories', index), message: `highlight names category ${JSON.stringify(name)}, which no row of the chart data has as its label${shown ? `; the labels are ${shown}${labels!.size > 12 ? ', ...' : ''}` : ''}` });
    });
    // 0.38: a related name is a plotted series or a category label.
    listed(highlight.related).forEach((name, index) => {
      if (typeof name === 'string' && (plotted.includes(name) || labels?.has(name))) return;
      diagnostics.push({ code: 'chart-highlight-unknown-name', severity: 'error', path: at(highlightPath, 'related', index), message: `highlight.related names ${JSON.stringify(name)}, which is neither a plotted series nor the label of a row of the chart data` });
    });
  }
  // 0.38: dataLabels.marks names plotted series and category labels, as chart.highlight does.
  const labelMarks = record(chart) && record(chart.dataLabels) && record(chart.dataLabels.marks) ? chart.dataLabels.marks : undefined;
  if (labelMarks) {
    const plotted = order.slice(order.length - series.length).map(index => names[index]!);
    const labels = lone ? undefined : new Set(out.map(row => (row[0] === null || row[0] === undefined ? '' : String(row[0]))));
    const listed = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
    const marksPath = at(at(base, 'dataLabels'), 'marks');
    listed(labelMarks.series).forEach((name, index) => {
      if (typeof name === 'string' && plotted.includes(name)) return;
      diagnostics.push({ code: 'chart-highlight-unknown-name', severity: 'error', path: at(marksPath, 'series', index), message: `dataLabels.marks names series ${JSON.stringify(name)}, which the chart does not plot; use one of ${plotted.map(entry => JSON.stringify(entry)).join(', ')}` });
    });
    listed(labelMarks.categories).forEach((name, index) => {
      if (typeof name === 'string' && labels?.has(name)) return;
      const shown = labels ? [...labels].slice(0, 12).map(entry => JSON.stringify(entry)).join(', ') : '';
      diagnostics.push({ code: 'chart-highlight-unknown-name', severity: 'error', path: at(marksPath, 'categories', index), message: `dataLabels.marks names category ${JSON.stringify(name)}, which no row of the chart data has as its label${shown ? `; the labels are ${shown}${labels!.size > 12 ? ', ...' : ''}` : ''}` });
    });
  }
  // OPF 0.40: series[].forecastFrom names one of the categories.
  if (record(chart) && Array.isArray(chart.series) && chartTakesStyle(chart.type)) {
    const labels = out.map(row => (row[0] === null || row[0] === undefined ? '' : String(row[0])));
    const listed = (values: readonly string[]): string => `${values.slice(0, 12).map(entry => JSON.stringify(entry)).join(', ')}${values.length > 12 ? ', ...' : ''}`;
    chart.series.forEach((entry, index) => {
      if (!record(entry) || typeof entry.name !== 'string') return;
      const path = at(at(base, 'series'), String(index));
      if (typeof entry.forecastFrom === 'string' && !labels.includes(entry.forecastFrom)) diagnostics.push({ code: 'chart-highlight-unknown-name', severity: 'error', path: at(path, 'forecastFrom'), message: `forecastFrom names ${JSON.stringify(entry.forecastFrom)}, which no row of the chart data has as its label${labels.length ? `; the labels are ${listed(labels)}` : ''}` });
    });
  }
  // OPF 0.40: slices.pulled names category labels too; rings of several series have no slice to pull and no room around each ring.
  if (record(chart) && ['pie', 'doughnut'].includes(chartOptionTarget(chart.type)?.kind ?? '')) {
    const pulled: unknown[] = record(chart.slices) && Array.isArray(chart.slices.pulled) ? chart.slices.pulled : [];
    const labels = new Set(out.map(row => (row[0] === null || row[0] === undefined ? '' : String(row[0]))));
    pulled.forEach((name, index) => {
      if (typeof name === 'string' && labels.has(name)) return;
      const shown = [...labels].slice(0, 12).map(entry => JSON.stringify(entry)).join(', ');
      diagnostics.push({ code: 'chart-highlight-unknown-name', severity: 'error', path: at(at(at(base, 'slices'), 'pulled'), index), message: `slices.pulled names ${JSON.stringify(name)}, which no row of the chart data has as its label${shown ? `; the labels are ${shown}${labels.size > 12 ? ', ...' : ''}` : ''}` });
    });
    if (series.length > 1) {
      if (pulled.length) diagnostics.push({ code: 'chart-option-adapted', severity: 'warning', path: at(at(base, 'slices'), 'pulled'), message: `slices.pulled moves a slice of one ring; this chart draws ${series.length} rings, so no slice is pulled out` });
      if (chartOptionTarget(chart.type)?.kind === 'doughnut' && record(chart.dataLabels) && chart.dataLabels.position === 'outside-end') diagnostics.push({ code: 'chart-option-adapted', severity: 'warning', path: at(at(base, 'dataLabels'), 'position'), message: `labels stand around a doughnut of one ring; this chart draws ${series.length} rings, so its labels sit inside them` });
    }
  }
  // OPF 0.40: comparisons name two categories and a series, matched exactly.
  if (record(chart) && Array.isArray(chart.comparisons)) {
    const labels = out.map(row => (row[0] === null || row[0] === undefined ? '' : String(row[0]))), plotted = order.slice(x === undefined ? 1 : 2).map(index => String(names[index]));
    const listed = (list: readonly string[]) => list.length ? `; use one of ${list.slice(0, 12).map(entry => JSON.stringify(entry)).join(', ')}${list.length > 12 ? ', ...' : ''}` : '';
    chart.comparisons.forEach((entry: unknown, index: number) => {
      if (!record(entry)) return;
      const path = at(at(base, 'comparisons'), index);
      for (const key of ['from', 'to'] as const) if (typeof entry[key] === 'string' && !labels.includes(entry[key])) diagnostics.push({ code: 'chart-highlight-unknown-name', severity: 'error', path: at(path, key), message: `comparisons names ${JSON.stringify(entry[key])}, which no row of the chart data has as its label${listed(labels)}` });
      if (typeof entry.series === 'string' && !plotted.includes(entry.series)) diagnostics.push({ code: 'chart-highlight-unknown-name', severity: 'error', path: at(path, 'series'), message: `comparisons names the series ${JSON.stringify(entry.series)}, which the chart does not plot${listed(plotted)}` });
      if (typeof entry.from === 'string' && entry.from === entry.to) diagnostics.push({ code: 'chart-option-adapted', severity: 'warning', path, message: `this comparison goes from ${JSON.stringify(entry.from)} to itself, so no bracket is drawn; name two different categories` });
    });
  }
  // FR-20: one color per category belongs to a chart of one series; with more, each series keeps its color (the engines ignore colorBy).
  if (record(chart) && chart.colorBy === 'category' && series.length > 1 && chartOptionTarget(chart.type)?.kind === 'bar' && !chartOptionTarget(chart.type)?.stacked) {
    diagnostics.push({ code: 'chart-option-adapted', severity: 'warning', path: at(base, 'colorBy'), message: `colorBy "category" colors the bars of a chart with one series; this chart plots ${series.length}, so each series keeps one color` });
  }
  // opf#1641: the boxes of several series stand side by side, with no room for a value beside each.
  if (record(chart) && chart.dataLabels !== undefined && chart.dataLabels !== 'none' && series.length > 1 && chartOptionTarget(chart.type)?.kind === 'box') {
    diagnostics.push({ code: 'chart-option-adapted', severity: 'warning', path: at(base, 'dataLabels'), message: `the value labels of a box-and-whisker chart stand beside its boxes, which needs a chart with one series; this chart plots ${series.length}, so no labels are drawn or exported` });
  }
  return {
    ok: true,
    columns: order.map(index => names[index]!),
    hasX: x !== undefined,
    formats: order.map(index => formats[index]),
    types: order.map(index => types[index]),
    rows: out,
    ...(provenance && Object.keys(provenance).length ? { provenance } : {}),
    ...(datasetId !== undefined ? { dataset: datasetId } : {}),
    ...(combo ? { combo } : {}),
    ...(target !== undefined && targetValues ? { target: { column: names[target]!, ...(formats[target] !== undefined ? { format: formats[target] } : {}), values: targetValues } } : {}),
    ...(levelColumns.length ? { levels: { columns: levelColumns.map(index => names[index]!), values: levelColumns.map(column => {
      const sourceIndex = selected ? selected[column]! : column;
      return rows.map(row => {
        const cell = Array.isArray(row) && sourceIndex < row.length ? row[sourceIndex] : null;
        return (cell === undefined ? null : cell) as DataCellValue;
      });
    }) } } : {}),
    ...(size !== undefined && sizeValues ? { size: { column: names[size]!, ...(formats[size] !== undefined ? { format: formats[size] } : {}), values: sizeValues } } : {}),
    ...(offset !== undefined && offsetValues ? { offset: { column: names[offset]!, ...(formats[offset] !== undefined ? { format: formats[offset] } : {}), values: offsetValues } } : {}),
    ...(errorBars.length ? { errorBars } : {}),
    diagnostics,
  };
}

/**
 * 0.38: `chart.errorBars` against the resolved series: each entry's series (default the first plotted one), its axis (the X axis only on
 * an XY chart), its amounts (an absent side takes the other side's amount) and each row's bar length on each side, and its stroke. An entry
 * for a series and axis that already has bars is dropped with a chart-option-adapted warning (PowerPoint keeps one c:errBars per series and
 * direction).
 */
function resolveErrorBars(entries: unknown[], context: {
  chart: unknown; names: string[]; series: number[]; order: number[]; out: DataCellValue[][]; x: number | undefined;
  amountIndex: Map<string, number | undefined>; amountValues: Map<number, (number | null)[]>;
  known: (name: unknown, path: string) => number | undefined; base: string; diagnostics: DataDiagnostic[];
}): ResolvedChartErrorBars[] {
  const { chart, names, series, order, out, x, amountIndex, amountValues, known, base, diagnostics } = context;
  const type = record(chart) ? chart.type : undefined;
  const resolved: ResolvedChartErrorBars[] = [];
  const first = order.length - series.length;
  entries.forEach((entry, index) => {
    if (!record(entry)) return;
    const path = at(base, 'errorBars', index);
    let column = series[0];
    if (entry.series !== undefined) {
      const found = known(entry.series, at(path, 'series'));
      if (found === undefined) return;
      if (!series.includes(found)) {
        diagnostics.push({ code: 'chart-mapping-adapted', severity: 'warning', path: at(path, 'series'), message: `error bars name column ${JSON.stringify(names[found])}, which is not plotted as a series; no bars are drawn for it` });
        return;
      }
      column = found;
    }
    if (column === undefined) return;
    const position = series.indexOf(column);
    const axis = chartErrorBarAxis(type, entry.axis);
    if (resolved.some(bar => bar.series === position && bar.axis === axis)) {
      diagnostics.push({ code: 'chart-option-adapted', severity: 'warning', path, message: `series ${JSON.stringify(names[column])} already has ${axis === 'x' ? 'X axis' : 'value axis'} error bars; this entry is ignored (one entry per series and axis)` });
      return;
    }
    // An absent side takes the other side's amount (the schema requires one of them); a one-sided bar has an explicit 0.
    const plus = chartErrorAmount(entry.plus === undefined ? entry.minus : entry.plus);
    const minus = chartErrorAmount(entry.minus === undefined ? entry.plus : entry.minus);
    if (plus === undefined || minus === undefined) return;
    const startValues = out.map(row => {
      const cell = axis === 'x' ? (x !== undefined ? row[1] : null) : row[first + position];
      return typeof cell === 'number' && Number.isFinite(cell) ? cell : null;
    });
    // A bar along the X axis stands on a point only where the row has a value in this series too.
    const values = axis === 'x' ? startValues.map((value, row) => typeof out[row]?.[first + position] === 'number' ? value : null) : startValues;
    const lengths = (amount: typeof plus, side: 'plus' | 'minus') => {
      // An absent side repeats the other side's column.
      const key = `${index}.${entry[side] === undefined ? (side === 'minus' ? 'plus' : 'minus') : side}`;
      const amountColumn = amountIndex.has(key) ? amountIndex.get(key) : undefined;
      if (chartErrorAmountColumn(amount) !== undefined && amountColumn === undefined) return values.map(() => null);
      return chartErrorBarLengths(amount, values, amountColumn === undefined ? undefined : amountValues.get(amountColumn));
    };
    const plusValues = chartErrorAmountIsZero(plus) ? values.map(() => null) : lengths(plus, 'plus');
    const minusValues = chartErrorAmountIsZero(minus) ? values.map(() => null) : lengths(minus, 'minus');
    resolved.push({
      index, series: position, column: names[column]!, axis, plus, minus, plusValues, minusValues,
      endCap: entry.endCap !== false,
      stroke: chartErrorBarStroke(entry.stroke),
    });
  });
  return resolved;
}

// ---------------------------------------------------------------------------------------------------------------
// Migration help for the strict number rule

/** One JSON Patch `replace` operation of a ChartNumberFix. */
export interface ChartNumberFixOperation { op: 'replace'; path: string; value: unknown }

/** A fix for a chart value column whose text cells all share one display style (`"12%"`, `"$1,234"`, `"1,234.5"`). */
export interface ChartNumberFix {
  /**
   * JSON Patch: one `replace` per text cell (with its number), then one for the column (a DataColumn with `format`).
   * Paths are those of the `chart-value-not-numeric` diagnostics: below `options.path` for inline data, or into
   * `/datasets/<id>` for a dataset (which every chart and table that uses it shares; their text is unchanged).
   */
  patches: ChartNumberFixOperation[];
  /** Index of the column in the authored columns (`chart.data.columns`, or the dataset's columns). */
  column: number;
  /** The column name. */
  name: string;
  /** The NumberFormat that displays every number of the column exactly as its text was written. */
  format: string;
}

export interface ChartNumberFixOptions extends DataResolveOptions {
  /** The column to fix, by authored index or name. Default: the first value column that has a fix. */
  column?: number | string;
}

// One display style: an optional minus, an optional currency symbol, digits (grouped in threes or plain), optional
// decimals and an optional percent sign. '(5)', '$-5', '1.234,5', '.5', '007', '12 %' and units are not matched.
const DISPLAY_NUMBER = /^(-?)([$€£¥]?)((?:[1-9]\d{0,2}(?:,\d{3})+)|0|[1-9]\d*)(?:\.(\d+))?(%?)$/;

/** The column fix for every value column with a consistent display style, by authored column index. */
function chartNumberFixes(chart: unknown, document: unknown, options: DataResolveOptions): Map<number, ChartNumberFix> {
  const fixes = new Map<number, ChartNumberFix>();
  const resolved = resolveChartData(chart, document, options);
  if (!resolved.ok) return fixes;
  const candidates = new Set<number>();
  for (const diagnostic of resolved.diagnostics) {
    if (diagnostic.code !== 'chart-value-not-numeric') continue;
    candidates.add(Number(diagnostic.path.slice(diagnostic.path.lastIndexOf('/') + 1)));
  }
  if (!candidates.size) return fixes;
  const data = (chart as Record<string, any>).data as Record<string, any>;
  let columns: unknown[];
  let rows: unknown[];
  let columnsPath: string;
  let rowsPath: string;
  if (isDatasetRef(data)) {
    const dataset = datasetsOf(document)[data.dataset] as Record<string, any>;
    columns = dataset.columns;
    rows = dataset.rows;
    columnsPath = at('/datasets', data.dataset, 'columns');
    rowsPath = at('/datasets', data.dataset, 'rows');
  } else {
    columns = data.columns;
    rows = data.rows;
    columnsPath = at(options.path ?? '', 'data', 'columns');
    rowsPath = at(options.path ?? '', 'data', 'rows');
  }
  for (const column of [...candidates].sort((a, b) => a - b)) {
    const header = columns[column];
    const name = columnName(header);
    if (name === undefined || columnFormat(header) !== undefined) continue;
    const fix = columnFix(rows, column, rowsPath);
    if (!fix) continue;
    fixes.set(column, {
      patches: [...fix.patches, { op: 'replace', path: at(columnsPath, column), value: record(header) ? { ...header, format: fix.format } : { name, format: fix.format } }],
      column,
      name,
      format: fix.format,
    });
  }
  return fixes;
}

function columnFix(rows: unknown[], column: number, rowsPath: string): { format: string; patches: ChartNumberFixOperation[] } | undefined {
  const cells: { row: number; text: string; value: number; patch: boolean }[] = [];
  let prefix: string | undefined;
  let suffix: string | undefined;
  let grouping = false;
  let wide = false;
  const decimals: string[] = [];
  for (const [index, row] of rows.entries()) {
    const cell = Array.isArray(row) && column < row.length ? row[column] : null;
    if (cell === null || cell === undefined || cell === '') continue;
    const patch = chartNumber(cell) === null;
    if (typeof cell !== 'number' && typeof cell !== 'string') return undefined;
    const text = typeof cell === 'number' ? String(cell) : cell.trim();
    const match = DISPLAY_NUMBER.exec(text);
    if (!match) return undefined;
    const [, minus = '', currency = '', integer = '', fraction = '', percent = ''] = match;
    if ((prefix ?? currency) !== currency || (suffix ?? percent) !== percent) return undefined;
    prefix = currency;
    suffix = percent;
    if (integer.includes(',')) grouping = true;
    else if (integer.length > 3) wide = true;
    decimals.push(fraction);
    const digits = `${minus}${integer.replaceAll(',', '')}${fraction ? `.${fraction}` : ''}`;
    cells.push({ row: index, text, value: Number(percent ? `${digits}e-2` : digits), patch });
  }
  // Mixed grouping ('1,234' beside '5678') has no single format.
  if (!cells.some(cell => cell.patch) || (grouping && wide)) return undefined;
  // Decimals: the fewest written are required; every cell that shows more must not end in a zero.
  const fewest = Math.min(...decimals.map(fraction => fraction.length));
  const most = Math.max(...decimals.map(fraction => fraction.length));
  if (decimals.some(fraction => fraction.length > fewest && fraction.endsWith('0'))) return undefined;
  const format = `${prefix ?? ''}${grouping ? '#,##0' : '0'}${most ? `.${'0'.repeat(fewest)}${'#'.repeat(most - fewest)}` : ''}${suffix ?? ''}`;
  // Never guess: every value must display exactly as its text was written.
  if (cells.some(cell => !Number.isFinite(cell.value) || formatDataNumber(cell.value, format) !== cell.text)) return undefined;
  return { format, patches: cells.filter(cell => cell.patch).map(cell => ({ op: 'replace', path: at(rowsPath, cell.row, column), value: cell.value })) };
}

/**
 * Migration help for the strict number rule: when every text cell of a chart value column is written in one display
 * style that a NumberFormat reproduces exactly (`"12%"`/`"8.5%"` -> 0.12/0.085 with `0.#%`; `"$1,234"` -> 1234 with
 * `$#,##0`; `"1,234"` -> 1234 with `#,##0`), the patch that stores the numbers and gives the column that format.
 * Undefined when there is nothing to fix or no exact fix: mixed styles, accounting negatives `(5)`, `1.234,5`, units,
 * a column that already has a format, or any value the format would display differently (number cells included).
 */
export function suggestChartNumberFix(chart: unknown, document?: unknown, options: ChartNumberFixOptions = {}): ChartNumberFix | undefined {
  const fixes = chartNumberFixes(chart, document, options);
  if (options.column === undefined) return fixes.values().next().value;
  for (const fix of fixes.values()) if (fix.column === options.column || fix.name === options.column) return fix;
  return undefined;
}

/** Every column fix of one chart, by the path of each text cell it rewrites (for the migration fix of opf/chart-value-not-numeric). */
export function chartNumberFixesByCell(chart: unknown, document: unknown, options: DataResolveOptions): Map<string, ChartNumberFix> {
  const byCell = new Map<string, ChartNumberFix>();
  for (const fix of chartNumberFixes(chart, document, options).values()) for (const patch of fix.patches.slice(0, -1)) byCell.set(patch.path, fix);
  return byCell;
}

// ---------------------------------------------------------------------------------------------------------------
// Tables

function cellFormat(cell: unknown): string | undefined {
  return record(cell) && own(cell, 'value') && typeof cell.format === 'string' ? cell.format : undefined;
}

/** Resolve a table (inline or dataset-backed) to headers, rows and per-column formats. */
export function resolveTableData(table: unknown, document?: unknown, options: DataResolveOptions = {}): ResolvedTableData {
  const base = options.path ?? '';
  const diagnostics: DataDiagnostic[] = [];
  if (!record(table)) return { rows: [], formats: [], diagnostics };
  if (isDatasetRef(table.data)) {
    const id = table.data.dataset;
    const datasets = datasetsOf(document);
    const dataset = own(datasets, id) ? datasets[id] : undefined;
    if (!record(dataset) || !Array.isArray(dataset.columns) || !Array.isArray(dataset.rows)) {
      diagnostics.push({ code: 'dataset-unknown', severity: 'error', path: at(base, 'data', 'dataset'), message: `unknown dataset '${id}'; add it to the top-level datasets map` });
      return { rows: [], formats: [], dataset: id, diagnostics };
    }
    const columnsPath = at('/datasets', id, 'columns');
    formatDiagnostics(dataset.columns, columnsPath, diagnostics);
    const selection = selectFields(dataset.columns, table.data.fields, at(base, 'data', 'fields'), columnsPath, diagnostics);
    const rows = dataset.rows.map((row: unknown) => selection.indices.map(index => (Array.isArray(row) && index < row.length ? row[index] : null) as DataTableCell));
    highlightDiagnostics(table, selection.columns, rows, base, diagnostics);
    diagnostics.push(...tableColorScaleDiagnostics(table, selection.columns, rows, base, selection.types));
    return { columns: selection.columns as DataTableHeader[], rows, formats: selection.formats, types: selection.types, dataset: id, diagnostics };
  }
  const columns = Array.isArray(table.columns) ? (table.columns as DataTableHeader[]) : undefined;
  const bodyRows = tableRows(table, base);
  const rows = bodyRows.map(row => row.cells as DataTableCell[]);
  const width = Math.max(columns?.length ?? 0, ...rows.map(row => row.length), 0);
  const formats: (string | undefined)[] = Array.from({ length: width }, (_, index) => {
    const header = columns?.[index];
    return columnFormat(header) ?? cellFormat(header);
  });
  const check = (cell: unknown, path: string) => {
    if (!record(cell) || cell.format === undefined) return;
    checkNumberFormat(cell.format, at(path, 'format'), diagnostics);
  };
  columns?.forEach((header, index) => { check(header, at(base, 'columns', index)); });
  bodyRows.forEach((row, rowIndex) => {
    row.cells.forEach((cell, index) => { check(cell, row.object ? at(base, 'rows', rowIndex, 'cells', index) : at(base, 'rows', rowIndex, index)); });
  });
  highlightDiagnostics(table, columns, rows, base, diagnostics);
  diagnostics.push(...tableColorScaleDiagnostics(table, columns, rows, base));
  return { ...(columns ? { columns } : {}), rows, formats, diagnostics };
}

/** LH-113: the text of a table cell as its key (the first column): a string, a number, rich runs or a styled cell's value. */
export function tableKeyText(cell: unknown): string {
  const text = (value: unknown): string => value === null || value === undefined ? '' : typeof value === 'string' ? value : typeof value === 'number' || typeof value === 'boolean' ? String(value)
    : Array.isArray(value) ? value.map(text).join('') : record(value) ? text(value.text ?? value.value) : '';
  return text(cellReading(cell)).replace(/\s+/g, ' ').trim();
}

/** LH-113: `table.highlight.rows` names body rows by their key (first-column) text; a name no row has is `table-highlight-unknown-name`. */
function highlightDiagnostics(table: unknown, columns: readonly unknown[] | undefined, rows: readonly (readonly unknown[])[], base: string, diagnostics: DataDiagnostic[]): void {
  if (!record(table) || !record(table.highlight)) return;
  // OPF 0.40: a highlighted column is named by its header text.
  if (Array.isArray(table.highlight.columns)) {
    const headers = new Set((columns ?? []).map(header => record(header) && typeof header.name === 'string' ? header.name : tableKeyText(header)).filter(Boolean));
    table.highlight.columns.forEach((name: unknown, index: number) => {
      if (typeof name === 'string' && headers.has(name)) return;
      const shown = [...headers].slice(0, 12).map(entry => JSON.stringify(entry)).join(', ');
      diagnostics.push({ code: 'table-highlight-unknown-name', severity: 'error', path: at(base, 'highlight', 'columns', index), message: `highlight names column ${JSON.stringify(name)}, which no column has as its header${shown ? `; the columns are ${shown}${headers.size > 12 ? ', ...' : ''}` : ''}` });
    });
  }
  if (!Array.isArray(table.highlight.rows)) return;
  const keys = new Set(rows.map(row => tableKeyText(row[0])));
  table.highlight.rows.forEach((name: unknown, index: number) => {
    if (typeof name === 'string' && keys.has(name)) return;
    const shown = [...keys].slice(0, 12).map(entry => JSON.stringify(entry)).join(', ');
    diagnostics.push({ code: 'table-highlight-unknown-name', severity: 'error', path: at(base, 'highlight', 'rows', index), message: `highlight names row ${JSON.stringify(name)}, which no body row has as its first cell${shown ? `; the rows are ${shown}${keys.size > 12 ? ', ...' : ''}` : ''}` });
  });
}

/** Display value of a table cell: a number with a format (cell, else column) becomes formatted text; anything else is returned unchanged. */
export function tableCellDisplayValue(cell: DataTableCell, columnFormat?: string, language?: string): DataTableCell {
  // LH-106: with `language`, a number cell (with or without a format) is shown in that language's numbering system.
  const shown = (value: number, format: string | undefined) => formatDataNumber(value, general(format) ? undefined : format, language);
  if (record(cell) && own(cell, 'value')) {
    const styled = cell as DataStyledCell;
    const format = typeof styled.format === 'string' ? styled.format : columnFormat;
    if (typeof styled.value !== 'number' || (general(format) && shown(styled.value, format) === String(styled.value))) return cell;
    return { ...styled, value: shown(styled.value, format) };
  }
  if (typeof cell !== 'number' || (general(columnFormat) && shown(cell, columnFormat) === String(cell))) return cell;
  return shown(cell, columnFormat);
}
// A cell without a (valid) format whose General text is JavaScript's own stays the number it is.
const general = (format: string | undefined): boolean => format === undefined || numberFormatError(format) !== undefined;
