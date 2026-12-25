// Native Office 2016 chartex export and import (FF-22b).
//
// The package writer cannot write a `cx:chartSpace` part, so a chartex chart (treemap,
// histogram, pareto, box & whisker, waterfall, funnel, map) is exported in two
// steps. The package writer first writes the classic clustered column chart of the same
// data, with its embedded workbook. The package is then post-processed here:
// a `ppt/charts/chartExN.xml` part is added with `cx:chartData` (the workbook
// ranges and their cached values) and one `cx:series` per plotted column,
// together with its chart style and color style parts, and the slide's chart
// frame is wrapped in `mc:AlternateContent`: the `mc:Choice` (which requires
// the chartex namespace of the construct) references the chartex part, which
// reads the classic chart's workbook. RR-105: the `mc:Fallback`, what a reader
// without chartex support draws (Keynote, older PowerPoint), is a
// picture of OPF's preview of the chart, and the classic chart part is then
// removed; only when that picture cannot be drawn does the `mc:Fallback` keep
// the classic chart (a clustered column chart of the raw data, which draws
// neither bins, steps nor quartiles).
//
// Import reads the chartex part back: the `cx:series` layoutIds name the OPF
// chart type (an owned `paretoLine` marks the Office Pareto chart), and the
// cached dimensions restore the category-major data.
import {stripNumeralShape} from './numeral-shapes.js';
import {CHARTEX_NAMESPACES, chartTypeFromChartex} from './chart-types.js';
import {chartOptionsFromChartex} from './chart-options.js';
import {formattedColumns} from './chart-data.js';
import {insideLabelColor} from './chart-fallback.js';
import {funnelLabelColor, funnelWrittenLabelColor, groupsDataRange, GROUPED_LABEL_CODE, histogramEdgeFormat, scottBinCount, waterfallSignedFormat, waterfallSteps} from '@openpresentation/opf/composition';

const NS = Object.freeze({
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  mc: 'http://schemas.openxmlformats.org/markup-compatibility/2006',
  cs: 'http://schemas.microsoft.com/office/drawing/2012/chartStyle',
  cx: CHARTEX_NAMESPACES.cx,
});

export const CHARTEX_CONTENT_TYPES = Object.freeze({
  chart: 'application/vnd.ms-office.chartex+xml',
  style: 'application/vnd.ms-office.chartstyle+xml',
  colors: 'application/vnd.ms-office.chartcolorstyle+xml',
});

export const CHARTEX_RELATIONSHIP_TYPES = Object.freeze({
  chart: 'http://schemas.microsoft.com/office/2014/relationships/chartEx',
  style: 'http://schemas.microsoft.com/office/2011/relationships/chartStyle',
  colors: 'http://schemas.microsoft.com/office/2011/relationships/chartColorStyle',
  package: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/package',
});

export const CHARTEX_GRAPHIC_DATA_URI = NS.cx;

const decoder = new TextDecoder(), encoder = new TextEncoder();
const text = bytes => decoder.decode(bytes);
const escapeXml = value => String(value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'}[char]));

/** Excel column letters for a 1-based column index (1 = A, 27 = AA). */
export function columnLetters(index) {
  let name = '';
  for (let n = index; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

// LH-160: the bin count (Scott's, capped so the labels fit) is core's (chart-histogram.ts); the preview draws the same bins.
export {scottBinCount};

// A deterministic GUID for cx:series uniqueId, from the chart number and
// series index (FNV-1a over the key, repeated for each hex group).
function seriesUniqueId(chart, index) {
  const hex = (seed, length) => {
    let hash = 0x811c9dc5 ^ seed;
    const key = `chartEx${chart}:${index}:${seed}`;
    for (let i = 0; i < key.length; i++) { hash ^= key.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; }
    return hash.toString(16).toUpperCase().padStart(8, '0').repeat(2).slice(0, length);
  };
  return `{${hex(1, 8)}-${hex(2, 4)}-4${hex(3, 3)}-8${hex(4, 3)}-${hex(5, 12)}}`;
}

function solidFill(hex, alpha) {
  return `<a:solidFill>${alpha === undefined ? `<a:srgbClr val="${hex}"/>` : `<a:srgbClr val="${hex}"><a:alpha val="${alpha}"/></a:srgbClr>`}</a:solidFill>`;
}

function numberText(value) {
  return String(value);
}

// The layout properties of the plotted series (CT_SeriesLayoutProperties order:
// parentLabelLayout, regionLabelLayout, visibility, aggregation, binning,
// geography, statistics, subtotals).
function layoutProperties(spec, series, hasCategories, histogram) {
  switch (spec.layoutId) {
    case 'treemap':
      return '<cx:layoutPr><cx:parentLabelLayout val="none"/></cx:layoutPr>';
    case 'clusteredColumn':
    case 'paretoLine':
      // A category column bins by category (Office "By category"); a lone value column is binned automatically (Scott's rule, made explicit).
      if (hasCategories) return '<cx:layoutPr><cx:aggregation/></cx:layoutPr>';
      return `<cx:layoutPr><cx:binning intervalClosed="r" underflow="auto" overflow="auto"><cx:binCount val="${histogram?.bins ?? scottBinCount(series.values.filter(value => value !== null && Number.isFinite(value)))}"/></cx:binning></cx:layoutPr>`;
    case 'boxWhisker':
      return '<cx:layoutPr><cx:visibility meanLine="0" meanMarker="1" nonoutliers="0" outliers="1"/><cx:statistics quartileMethod="exclusive"/></cx:layoutPr>';
    case 'waterfall': {
      // LH-59: the total core infers (a last value equal to the running sum before it) is a subtotal point, which PowerPoint draws from zero.
      const totals = [...waterfallTotals(series.values)].map(index => `<cx:idx val="${index}"/>`).join('');
      return `<cx:layoutPr><cx:visibility connectorLines="1"/>${totals ? `<cx:subtotals>${totals}</cx:subtotals>` : ''}</cx:layoutPr>`;
    }
    case 'regionMap':
      // No cx:geoCache: PowerPoint fetches the region shapes from Bing Maps when the deck is opened online (see chart-map-geodata).
      return '<cx:layoutPr><cx:geography cultureLanguage="en-US" cultureRegion="US" attribution="Powered by Bing"/></cx:layoutPr>';
    default:
      return '';
  }
}

// Text properties for every chartex text element. PowerPoint resolves chartex
// label colors from the chart style part and each element's own cx:txPr, not
// from the chartSpace txPr alone (native check 2026-09-30: labels came out in
// the style's tx1 gray on a dark theme), so every axis, data label set and
// legend carries the deck's label color and font explicitly, like the classic
// chart path writes into every c:txPr.
function textProperties(labelColor, font, size) {
  const face = escapeXml(font);
  return `<cx:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}">${solidFill(labelColor)}<a:latin typeface="${face}"/><a:ea typeface="${face}"/><a:cs typeface="${face}"/></a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></cx:txPr>`;
}

const CX_POSITION = Object.freeze({center: 'ctr', 'inside-end': 'inEnd', 'inside-base': 'inBase', 'outside-end': 'outEnd', left: 'l', right: 'r'});

// RR-35: an explicit dataLabels option writes the selected content, position and separator for every construct that takes it;
// `dataLabels: "none"` removes the labels a treemap or funnel carries by default. Without the option the defaults are unchanged.
// RR-54: a value label of a series with a number format shows it. A binned construct's labels are counts, which carry no format of the column.
// LH-153: `code` is the label's code (chartexPartXml's `labelCodes`): the column's format, else `#,##0` for a series that groups its thousands.
const labelFormat = (spec, code) => code === undefined ? '' : `<cx:numFmt formatCode="${escapeXml(code)}" sourceLinked="0"/>`;

function dataLabels(spec, text, options, code, points = '') {
  if (options?.dataLabelsOff) return '';
  const labels = options?.dataLabels;
  if (labels) {
    const has = part => labels.content.includes(part) ? 1 : 0;
    const position = labels.position === null ? (spec.layoutId === 'treemap' || spec.layoutId === 'sunburst' || spec.layoutId === 'funnel' ? 'ctr' : undefined) : CX_POSITION[labels.position];
    // CT_DataLabels: numFmt precedes spPr and txPr.
    return `<cx:dataLabels${position ? ` pos="${position}"` : ''}>${has('value') ? labelFormat(spec, code) : ''}${text}<cx:visibility seriesName="0" categoryName="${has('category')}" value="${has('value')}"/><cx:separator>${escapeXml(labels.separator)}</cx:separator>${points}</cx:dataLabels>`;
  }
  if (spec.layoutId === 'treemap' || spec.layoutId === 'sunburst') return `<cx:dataLabels pos="ctr">${text}<cx:visibility seriesName="0" categoryName="1" value="0"/>${points}</cx:dataLabels>`;
  if (spec.layoutId === 'funnel') return `<cx:dataLabels pos="ctr">${labelFormat(spec, code)}${text}<cx:visibility seriesName="0" categoryName="0" value="1"/>${points}</cx:dataLabels>`;
  return '';
}

// LH-153: the values a waterfall's axis spans: each step's start and end on the running total (none when the total leaves the finite range).
function waterfallExtents(values) {
  try {
    return waterfallSteps(values.map(value => value === null || value === undefined || !Number.isFinite(value) ? null : value)).flatMap(step => [step.from, step.to]);
  } catch {
    return [];
  }
}

// LH-59: the rows of a waterfall's plotted column that are totals (none when the running total leaves the finite range).
function waterfallTotals(values) {
  try {
    return new Set(waterfallSteps(values.map(value => value === null || value === undefined || !Number.isFinite(value) ? null : value)).filter(step => step.total).map(step => step.index));
  } catch {
    return new Set();
  }
}

/**
 * DD-31 (opf#1628): a funnel's labels. `color` is the one color the file writes (core funnelWrittenLabelColor, bare hex) and `stages`
 * the label PowerPoint draws on each bar it draws (those with a positive value, each in its FR-20 color or the series color `color`):
 * core funnelLabelColor, white on a dark bar, else #111111, whatever the file writes; the preview draws the same.
 */
export function funnelLabel(values, color, {palette, markLabelBackground, funnelColors = 0}) {
  const ground = markLabelBackground ? `#${markLabelBackground}` : undefined;
  const stages = chartexPointColors('funnel', values, palette, undefined, funnelColors).flatMap((fill, row) => Number.isFinite(values[row]) && values[row] > 0 ? [{row, fill: `#${fill ?? color}`, label: funnelLabelColor(`#${fill ?? color}`, ground)}] : []);
  return {color: funnelWrittenLabelColor(stages.map(stage => stage.fill), ground).replace(/^#/, '').toUpperCase(), stages};
}

/**
 * DD-31: the color of a chartex chart's series data labels, which the style part's data-label text carries too (PowerPoint draws
 * waterfall, histogram, Pareto and funnel labels in the style part's color, native check 2026-12-05): a funnel's funnelLabel, the
 * full text color of a waterfall's own labels, else the chart text color.
 */
// DD-41: authored value labels outside the marks of a waterfall, histogram or Pareto chart take the full text color, the color the preview
// draws a data label in (render chart-options labelFill), not the muted chart-text neutral of the axes and legends.
const outsideDataLabels = (spec, options) => Boolean(options?.dataLabels) && !options?.dataLabelsOff && spec.layoutId !== 'treemap' && spec.layoutId !== 'sunburst' && spec.layoutId !== 'funnel' &&
  !['center', 'inside-end', 'inside-base'].includes(options.dataLabels.position);

export function chartexLabelColor({spec, series, labelColor, markLabelColor, markLabelBackground, palette, options, waterfall, funnelColors = 0}) {
  // In PowerPoint 16.0 a chart-wide color in either style entry tints the automatic
  // sunburst labels red and yellow. Leave both colors unset for dark and light labels.
  if (spec.layoutId === 'sunburst') return null;
  if (spec.layoutId === 'funnel' && markLabelColor && series[0]) return funnelLabel(series[0].values, palette[0], {palette, markLabelColor, markLabelBackground, funnelColors}).color;
  if (spec.layoutId === 'waterfall' && waterfall?.labels && !options?.dataLabels && !options?.dataLabelsOff) return markLabelColor ?? labelColor;
  if (outsideDataLabels(spec, options)) return markLabelColor ?? labelColor;
  return labelColor;
}

// Per-point fills where the construct colors points, not series: a treemap
// tile per category, a waterfall bar by sign (LH-59: a total in the third color). The preview paints the same.
// LH-107: a waterfall with core's roles (`waterfall.roles`) and their colors (`waterfall.colors`, RRGGBB by role) paints each bar by role.
export function chartexPointColors(layoutId, values, palette, waterfall, funnelColors = 0) {
  // FR-20 (E5): a funnel's bar i takes chart.colors entry i (core funnelPointColorCount); the bars past the last entry keep the series color.
  if (layoutId === 'funnel' && funnelColors > 1) return values.map((value, index) => value === null || index === 0 || index >= funnelColors ? null : palette[index % palette.length]);
  if (layoutId === 'treemap') return values.map((value, index) => value === null ? null : palette[index % palette.length]);
  if (layoutId === 'waterfall' && waterfall?.colors) return values.map((value, index) => value === null ? null : waterfall.colors[waterfall.roles[index]] ?? null);
  if (layoutId === 'waterfall') {
    const totals = waterfallTotals(values);
    return values.map((value, index) => value === null ? null : palette[(totals.has(index) ? 2 : value < 0 ? 1 : 0) % palette.length]);
  }
  return values.map(() => null);
}

// RR-35: an axis title is the plain text of the axis (CT_AxisTitle: tx, spPr, txPr), after the axis scaling.
// Native check 2026-10-01: PowerPoint empties a title written as cx:txData/cx:v (that form holds a cell formula's cached text, and no
// cx:f is written), so the title is rich text, the way PowerPoint writes a typed chartex title; the importer reads both forms.
const axisTitle = (value, text, run) => {
  if (!value) return '';
  const face = escapeXml(run.font), size = run.textSize;
  const props = `sz="${size}" b="0"`;
  const fill = `<a:solidFill><a:srgbClr val="${run.labelColor}"/></a:solidFill><a:latin typeface="${face}"/><a:ea typeface="${face}"/><a:cs typeface="${face}"/>`;
  return `<cx:title><cx:tx><cx:rich><a:bodyPr spcFirstLastPara="1" vertOverflow="ellipsis" horzOverflow="overflow" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr" anchorCtr="1"/><a:lstStyle/>` +
    `<a:p><a:pPr algn="ctr"><a:defRPr ${props}>${fill}</a:defRPr></a:pPr><a:r><a:rPr lang="en-US" ${props}>${fill}</a:rPr><a:t>${escapeXml(value)}</a:t></a:r></a:p></cx:rich></cx:tx></cx:title>`;
};

// RR-105: the value axis core composed for a histogram or Pareto chart (layer.histogram.valueAxis), the scale the preview draws. PowerPoint's
// automatic chartex axis follows its own rule (v0.33 PowerPoint qualification: 0 to 4,500 by 500 where the preview drew 0 to 5,000 by 1,000),
// so the bounds and the major unit are written (CT_ValScaling max, min, majorUnit); without one PowerPoint keeps its automatic axis.
function valueScaling(axis) {
  if (!axis || ![axis.min, axis.max, axis.majorUnit].every(Number.isFinite) || !(axis.majorUnit > 0) || !(axis.max > axis.min)) return '<cx:valScaling/>';
  return `<cx:valScaling max="${numberText(axis.max)}" min="${numberText(axis.min)}" majorUnit="${numberText(axis.majorUnit)}"/>`;
}

function axes(spec, gridColor, text, titles = {}, run = {}, code, hiddenValue = false, edgeCode, valueAxis, percentUnit) {
  if (!spec.axes) return '';
  const gridlines = `<cx:majorGridlines><cx:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="${gridColor}"/></a:solidFill></a:ln></cx:spPr></cx:majorGridlines>`;
  const gapWidth = {clusteredColumn: '0.06', paretoLine: '0.06', boxWhisker: '1', waterfall: '0.5', funnel: '0.06'}[spec.layoutId] ?? '1';
  // CT_Axis order: scaling, units, majorGridlines, tickLabels, spPr, txPr.
  // LH-160: a binned axis takes the bin edges' number format (PowerPoint applies it to the bin labels), so they stay on one line.
  const category = `<cx:axis id="0"><cx:catScaling gapWidth="${gapWidth}"/>${axisTitle(titles.category, text, run)}<cx:tickLabels/>${edgeCode ? `<cx:numFmt formatCode="${edgeCode}" sourceLinked="0"/>` : ''}${text}</cx:axis>`;
  if (spec.layoutId === 'funnel') return `${category}<cx:axis id="1" hidden="1"><cx:valScaling/><cx:tickLabels/>${text}</cx:axis>`;
  // RR-54: the value axis shows the first series' number format (none when that series has none) (CT_Axis: numFmt follows tickLabels); a binned axis counts.
  // LH-153: `code` is chartexPartXml's `axisCode`: the first series' format, else `#,##0` where the axis groups its thousands (a binned axis counts).
  const numberFormat = code === undefined ? '' : `<cx:numFmt formatCode="${escapeXml(code)}" sourceLinked="0"/>`;
  // LH-107: a waterfall whose bars carry their values has no value axis and no gridlines (cx:axis hidden, as the funnel's).
  const value = hiddenValue ? `<cx:axis id="1" hidden="1">${valueScaling(valueAxis)}<cx:tickLabels/>${numberFormat}${text}</cx:axis>` : `<cx:axis id="1">${valueScaling(valueAxis)}${axisTitle(titles.value, text, run)}${gridlines}<cx:tickLabels/>${numberFormat}${text}</cx:axis>`;
  const percentage = spec.layoutId === 'paretoLine' ? `<cx:axis id="2"><cx:valScaling max="1" min="0"${percentUnit > 0 && percentUnit <= 1 ? ` majorUnit="${numberText(percentUnit)}"` : ''}/><cx:units unit="percentage"/><cx:tickLabels/>${text}</cx:axis>` : '';
  return `${category}${value}${percentage}`;
}

/**
 * The cx:chartSpace part for one chart. `series` is the exporter's plotted
 * series ({name, labels, values}); `hasCategories` says whether the first data
 * column held category labels (a lone value column has none). The workbook
 * layout is the package writer's: Sheet1, headings in row 1, categories in column A and
 * one series per following column.
 */
// LH-56: the labels of a treemap and a funnel sit inside their marks, so they take core's text color for the marks' fills (4.5:1, black or
// white when the text color falls short), as the preview draws them: a funnel's series text, and a treemap tile's own cx:dataLabel (the
// tiles differ in color). `markLabelColor` is the full text color; without it the labels keep the chart text color.
// DD-31 (opf#1628), native checks 2026-12-05: PowerPoint ignores a funnel label's cx:txPr (series or point) and draws the data-label text
// color of the chart style part (cs:dataLabel's cs:defRPr; its cs:fontRef is not read), and only on a bar where that color is on the
// bar's side: PowerPoint draws a label light on a bar of relative luminance under 0.45 and dark on any other, and replaces a written color
// of the other side (and one close to the slide ground) with white or dark. It keeps only a written white or near-black: any other color
// (the deck's text #29343C) drew yellow or red (pptx3 pass). The treemap keeps its tiles' cx:txPr. So a funnel writes one
// label color (chartexLabelColor, in the style part and in the series cx:txPr), chosen so that what PowerPoint draws on every bar is core's
// funnelLabelColor, the color the preview draws there.
function insideLabels(spec, entry, color, {boxLabels, palette, markLabelColor, markLabelBackground, font, textSize, funnelColors, options, sunburst}) {
  // opf#1641: the labels of a box that core left out, by PowerPoint's own numbering of its points.
  if (spec.layoutId === 'boxWhisker') return boxLabels && {text: undefined, points: boxLabels.hidden.map(idx => `<cx:dataLabelHidden idx="${idx}"/>`).join('')};
  if (!markLabelColor || (spec.layoutId !== 'treemap' && spec.layoutId !== 'funnel' && spec.layoutId !== 'sunburst')) return undefined;
  if (spec.layoutId === 'sunburst') {
    const field = pointLabelField(options?.dataLabels?.content ?? ['category']);
    // opf#1733: PowerPoint draws each label white or black by its segment's fill, whatever color the file writes (core funnelLabelColor), and
    // breaks one longer than its ring inside a word: only the labels core found room for are shown, at the size it chose.
    const all = sunburstPoints(sunburst), shown = sunburst?.labeled ? all.filter(point => sunburst.labeled.has(point.node)) : all, size = sunburst?.textSize ?? textSize;
    const points = shown
      .map(({idx, fill}) => `<cx:dataLabel idx="${idx}">${pointTextProperties(funnelLabelColor(`#${fill}`, markLabelBackground ? `#${markLabelBackground}` : undefined).color.slice(1), font, size, field)}</cx:dataLabel>`).join('')
      + all.filter(point => !shown.includes(point)).map(({idx}) => `<cx:dataLabelHidden idx="${idx}"/>`).join('');
    return {text: undefined, points};
  }
  if (spec.layoutId === 'funnel') return {text: textProperties(funnelLabel(entry.values, color, {palette, markLabelColor, markLabelBackground, funnelColors}).color, font, textSize)};
  const field = pointLabelField(options?.dataLabels?.content ?? ['category']);
  const points = chartexPointColors(spec.layoutId, entry.values, palette)
    .map((fill, row) => fill ? `<cx:dataLabel idx="${row}">${pointTextProperties(insideLabelColor(fill, markLabelColor, markLabelBackground), font, textSize, field)}</cx:dataLabel>` : '').join('');
  return {text: undefined, points};
}

// PowerPoint numbers a sunburst in source row order, before sorting sectors by size. A run of
// siblings shares its parent, but returning to a branch starts another parent. Only names in
// the outermost column always get a new point. A subtotal reuses its last named parent.
function sunburstPoints(sunburst) {
  if (!sunburst) return [];
  const paths = [];
  sunburst.plan.nodes.forEach((node, index) => {
    for (const row of node.rows) (paths[row] ??= [])[node.level] = index;
  });
  const points = [];
  paths.forEach((path, row) => {
    path.forEach((index, level) => {
      if (level === sunburst.levels.length - 1 || paths[row - 1]?.[level] !== index) {
        points.push({idx: points.length, node: index, fill: sunburst.fills[index]});
      }
    });
  });
  return points;
}

// The text field a point label's cx:txPr names: the first part the label shows, in PowerPoint's order (series name, category name,
// value). The GUIDs are fixed, so the export stays byte-exact.
function pointLabelField(content) {
  if (content.includes('series')) return {type: 'SERIESNAME', id: '{6D3B0F1E-5C1A-4E2B-9A61-1C0B2A3D4E03}', text: '[SERIES NAME]'};
  if (content.includes('category')) return {type: 'CATEGORYNAME', id: '{6D3B0F1E-5C1A-4E2B-9A61-1C0B2A3D4E01}', text: '[CATEGORY NAME]'};
  return {type: 'VALUE', id: '{6D3B0F1E-5C1A-4E2B-9A61-1C0B2A3D4E02}', text: '[VALUE]'};
}

// The cx:txPr of one point's cx:dataLabel. PowerPoint draws a point label whose cx:txPr paragraph holds no text as an empty label
// (native check 2026-11-02, PR #976: every treemap label vanished with the series-style `a:endParaRPr`-only paragraph, and with an
// empty run), while any text in the paragraph keeps the label's own content (the visibility's category, value or series name) drawn
// with the paragraph's defRPr. So the paragraph holds one text field of the label's content (the classic chart's label field, which
// PowerPoint keeps when it saves the file again), and the color, size and face sit in its defRPr and the field's rPr alike.
function pointTextProperties(labelColor, font, size, field, bold = false) {
  const face = escapeXml(font), weight = bold ? ' b="1"' : '';
  const run = `${solidFill(labelColor)}<a:latin typeface="${face}"/><a:ea typeface="${face}"/><a:cs typeface="${face}"/>`;
  return `<cx:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}"${weight}>${run}</a:defRPr></a:pPr>` +
    `<a:fld id="${field.id}" type="${field.type}"><a:rPr lang="en-US" sz="${size}"${weight}>${run}</a:rPr><a:t>${field.text}</a:t></a:fld><a:endParaRPr lang="en-US"/></a:p></cx:txPr>`;
}

// LH-107: a waterfall's default labels: every bar's value outside its end, a step signed by the number format (`"+"0.0;"−"0.0;0.0`, core
// waterfallSignedFormat) and a total (core's roles) in the column's own format, bold, as the preview draws them.
function waterfallLabels(waterfall, entry, {labelColor, font, textSize, code}) {
  const totals = waterfall.roles.flatMap((role, row) => role === 'total' && entry.values[row] !== null && entry.values[row] !== undefined ? [row] : []);
  const field = pointLabelField(['value']);
  const points = totals.map(row => `<cx:dataLabel idx="${row}"><cx:numFmt formatCode="${escapeXml(code ?? 'General')}" sourceLinked="0"/>${pointTextProperties(labelColor, font, textSize, field, true)}<cx:visibility seriesName="0" categoryName="0" value="1"/></cx:dataLabel>`).join('');
  return `<cx:dataLabels pos="outEnd"><cx:numFmt formatCode="${escapeXml(waterfallSignedFormat(code))}" sourceLinked="0"/>${textProperties(labelColor, font, textSize)}<cx:visibility seriesName="0" categoryName="0" value="1"/>${points}</cx:dataLabels>`;
}

// LH-107: the connector line of a waterfall: 1 pt, dashed (PowerPoint's "dash": 4 line widths on, 3 off, as the preview draws it), in `color`.
const connectorLine = color => `<a:ln w="12700" cap="flat">${solidFill(color)}<a:prstDash val="dash"/></a:ln>`;

// LH-107: the caption a waterfall without its value axis carries above its plot (core's header caption), bold at the start of the chart.
function chartexCaption(caption, {labelColor, font, textSize, rtl}) {
  if (!caption) return '';
  const face = escapeXml(font), props = `sz="${textSize}" b="1"`;
  const fill = `<a:solidFill><a:srgbClr val="${labelColor}"/></a:solidFill><a:latin typeface="${face}"/><a:ea typeface="${face}"/><a:cs typeface="${face}"/>`;
  return `<cx:title pos="t" align="${rtl ? 'max' : 'min'}" overlay="0"><cx:tx><cx:rich><a:bodyPr spcFirstLastPara="1" vertOverflow="ellipsis" horzOverflow="overflow" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr" anchorCtr="1"/><a:lstStyle/>` +
    `<a:p><a:pPr algn="${rtl ? 'r' : 'l'}"><a:defRPr ${props}>${fill}</a:defRPr></a:pPr><a:r><a:rPr lang="en-US" ${props}>${fill}</a:rPr><a:t>${escapeXml(caption)}</a:t></a:r></a:p></cx:rich></cx:tx></cx:title>`;
}

export function chartexPartXml({spec, series, hasCategories, number, workbookRelId, fill, labelColor, markLabelColor, markLabelBackground, gridColor, font, palette, textSize, options, formats = [], groups = [], waterfall, boxLabels, rtl = false, histogram, numericAxes, funnelColors = 0, sunburst}) {
  // LH-107: core's waterfall layer applies to the native waterfall only.
  if (spec.layoutId !== 'waterfall') waterfall = undefined;
  // LH-153: the number format of each series' value labels and of the value axis, where the author wrote none: `#,##0` for a series that groups
  // its thousands (`groups`, core's rule: whole numbers, one of four digits) and for an axis whose plotted values do (core `groupsDataRange`,
  // decided from the data because PowerPoint picks its own ticks; the preview decides the same way). A histogram or Pareto chart of a lone value
  // column plots bin counts, which are always whole numbers and carry no format of the column. A binned construct keeps ignoring a column format.
  const counts = spec.binning === true && !hasCategories;
  const labelCodes = series.map((_, index) => spec.binning ? (counts || (formats[index] === undefined && groups[index]) ? GROUPED_LABEL_CODE : undefined) : formats[index] ?? (groups[index] ? GROUPED_LABEL_CODE : undefined));
  const extents = spec.layoutId === 'waterfall' ? waterfallExtents(series[0].values) : series.flatMap(entry => entry.values);
  const axisCode = spec.binning ? (counts || (formats[0] === undefined && groupsDataRange(extents, {zeroBased: true})) ? GROUPED_LABEL_CODE : undefined)
    : formats[0] ?? (groupsDataRange(extents, {zeroBased: spec.layoutId !== 'boxWhisker'}) ? GROUPED_LABEL_CODE : undefined);
  const rows = series[0].labels.length;
  const range = (letter) => `Sheet1!$${letter}$2:$${letter}$${rows + 1}`;
  // 0.38: a sunburst's levels are the workbook's first columns (the category column in A, each level after it) and one cx:strDim over all
  // of them, its cx:lvl elements from the leaf level (the last column) to the root; an empty cell has no cx:pt.
  const levels = sunburst?.levels?.length > 1 ? sunburst.levels : undefined;
  const valueOffset = levels ? levels.length : 1;
  const levelXml = (labels) => `<cx:lvl ptCount="${rows}">${labels.map((label, index) => label === '' && levels ? '' : `<cx:pt idx="${index}">${escapeXml(label)}</cx:pt>`).join('')}</cx:lvl>`;
  const categories = !hasCategories ? ''
    : levels ? `<cx:strDim type="cat"><cx:f>Sheet1!$A$2:$${columnLetters(levels.length)}$${rows + 1}</cx:f>${[...levels].reverse().map(levelXml).join('')}</cx:strDim>`
    : `<cx:strDim type="cat"><cx:f>${range('A')}</cx:f><cx:lvl ptCount="${rows}">${series[0].labels.map((label, index) => `<cx:pt idx="${index}">${escapeXml(label)}</cx:pt>`).join('')}</cx:lvl></cx:strDim>`;
  const data = series.map((entry, index) => {
    const points = entry.values.map((value, row) => value === null || !Number.isFinite(value) ? '' : `<cx:pt idx="${row}">${numberText(value)}</cx:pt>`).join('');
    return `<cx:data id="${index}">${categories}<cx:numDim type="${spec.dimension}"><cx:f>${range(columnLetters(index + 1 + valueOffset))}</cx:f><cx:lvl ptCount="${rows}" formatCode="${escapeXml(formats[index] ?? 'General')}">${points}</cx:lvl></cx:numDim></cx:data>`;
  }).join('');
  const text = textProperties(labelColor, font, textSize);
  // DD-41: authored value labels outside the marks are drawn in the full text color, as the preview draws them.
  const labelText = outsideDataLabels(spec, options) ? textProperties(markLabelColor ?? labelColor, font, textSize) : text;
  // LH-107: a waterfall with core's layer draws its connector lines dashed and gray, in the series line; the bars (each a data point with its own
  // fill) carry no outline. PowerPoint styles the connectors with the series' line (native check 2026-11-03: its dash and width, and the line's
  // color when the bars have no outline of their own; the style part's line entries change nothing).
  const connectors = spec.layoutId === 'waterfall' && waterfall !== undefined;
  // 0.38: a sunburst's segments are separated by 1 pt lines in the slide's background color, as the preview draws them.
  const separator = spec.layoutId === 'sunburst' ? `<a:ln w="12700">${solidFill(markLabelBackground ?? 'FFFFFF')}</a:ln>` : '';
  const plotted = series.map((entry, index) => {
    const color = palette[index % palette.length];
    const letter = columnLetters(index + 1 + valueOffset);
    const pointFills = spec.layoutId === 'sunburst'
      ? sunburstPoints(sunburst).map(({idx, fill: pointColor}) => `<cx:dataPt idx="${idx}"><cx:spPr>${solidFill(pointColor)}${separator}</cx:spPr></cx:dataPt>`).join('')
      : chartexPointColors(spec.layoutId, entry.values, palette, waterfall, funnelColors)
        .map((pointColor, row) => pointColor ? `<cx:dataPt idx="${row}"><cx:spPr>${solidFill(pointColor)}${connectors ? '<a:ln><a:noFill/></a:ln>' : ''}</cx:spPr></cx:dataPt>` : '').join('');
    // Box whiskers, median lines and mean markers are drawn with the series line; without one PowerPoint used black (native check 2026-09-30).
    const line = spec.layoutId === 'boxWhisker' ? `<a:ln w="9525">${solidFill(labelColor)}</a:ln>` : connectors ? connectorLine(waterfall.connector ?? gridColor) : separator;
    const inside = insideLabels(spec, entry, color, {boxLabels, palette, markLabelColor, markLabelBackground, font, textSize, options, funnelColors, sunburst});
    return `<cx:series layoutId="${spec.owner ?? spec.layoutId}" uniqueId="${seriesUniqueId(number, index)}">` +
      `<cx:tx><cx:txData><cx:f>Sheet1!$${letter}$1</cx:f><cx:v>${escapeXml(entry.name)}</cx:v></cx:txData></cx:tx>` +
      `<cx:spPr>${solidFill(color)}${line}</cx:spPr>${pointFills}${waterfall?.labels && !options?.dataLabels && !options?.dataLabelsOff ? waterfallLabels(waterfall, entry, {labelColor: markLabelColor ?? labelColor, font, textSize, code: labelCodes[index]}) : dataLabels(spec, inside?.text ?? labelText, options, labelCodes[index], inside?.points)}<cx:dataId val="${index}"/>${layoutProperties(spec, entry, hasCategories, histogram)}` +
      (spec.axes ? '<cx:axisId val="0"/><cx:axisId val="1"/>' : '') + '</cx:series>';
  });
  if (spec.owner) {
    // The Office Pareto chart: the cumulative-percentage line owned by the binned columns, on the percentage axis.
    plotted.push(`<cx:series layoutId="${spec.layoutId}" ownerIdx="0" uniqueId="${seriesUniqueId(number, series.length)}"><cx:spPr><a:ln w="19050"><a:solidFill><a:srgbClr val="${palette[1 % palette.length]}"/></a:solidFill></a:ln></cx:spPr><cx:axisId val="0"/><cx:axisId val="2"/></cx:series>`);
  }
  // RR-35: a box-and-whisker legend follows the option (`none` removes it, a position moves it); the other constructs take none.
  const legendPosition = {top: 't', bottom: 'b', left: 'l', right: 'r'}[options?.legend];
  const legend = spec.layoutId === 'boxWhisker' && options?.legend !== undefined
    ? (legendPosition ? `<cx:legend pos="${legendPosition}" align="ctr" overlay="0">${text}</cx:legend>` : '')
    : spec.layoutId === 'boxWhisker' && series.length > 1 ? `<cx:legend pos="r" align="ctr" overlay="0">${text}</cx:legend>` : '';
  const alpha = fill.transparency > 0 ? Math.round((100 - fill.transparency) * 1000) : undefined;
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    `<cx:chartSpace xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:cx="${NS.cx}">` +
    `<cx:chartData><cx:externalData r:id="${workbookRelId}" cx:autoUpdate="0"/>${data}</cx:chartData>` +
    `<cx:chart>${chartexCaption(waterfall?.caption, {labelColor: markLabelColor ?? labelColor, font, textSize, rtl})}<cx:plotArea><cx:plotAreaRegion>${plotted.join('')}</cx:plotAreaRegion>${axes(spec, gridColor, text, options?.axisTitles, {labelColor, font, textSize}, axisCode, waterfall?.valueAxis === false, counts && histogram?.decimals !== undefined ? histogramEdgeFormat(histogram.decimals) : undefined, numericAxes?.value ?? (spec.binning ? histogram?.valueAxis : undefined), spec.binning ? histogram?.percentUnit : undefined)}</cx:plotArea>${legend}</cx:chart>` +
    // LH-105: no chart draws a panel; the chart area is unfilled and the chart stands on the card or the slide background.
    `<cx:spPr>${fill.color ? solidFill(fill.color, alpha) : '<a:noFill/>'}<a:ln><a:noFill/></a:ln></cx:spPr>${text}` +
    '</cx:chartSpace>';
}

export function chartexRelationshipsXml({workbookTarget, number}) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    `<Relationship Id="rId1" Type="${CHARTEX_RELATIONSHIP_TYPES.package}" Target="${escapeXml(workbookTarget)}"/>` +
    `<Relationship Id="rId2" Type="${CHARTEX_RELATIONSHIP_TYPES.style}" Target="style${number}.xml"/>` +
    `<Relationship Id="rId3" Type="${CHARTEX_RELATIONSHIP_TYPES.colors}" Target="colors${number}.xml"/>` +
    '</Relationships>';
}

// Chart style part (cs:chartStyle, style 201): every CT_StyleEntry the schema
// requires, in schema order, with the Office 2013+ default references. Series
// and point fills in the chartex part are explicit, so the style only governs
// text and chrome PowerPoint draws itself.
const STYLE_ENTRIES = [
  'axisTitle', 'categoryAxis', 'chartArea', 'dataLabel', 'dataLabelCallout', 'dataPoint', 'dataPoint3D', 'dataPointLine', 'dataPointMarker',
  'dataPointMarkerLayout', 'dataPointWireframe', 'dataTable', 'downBar', 'dropLine', 'errorBar', 'floor', 'gridlineMajor', 'gridlineMinor', 'hiLoLine',
  'leaderLine', 'legend', 'plotArea', 'plotArea3D', 'seriesAxis', 'seriesLine', 'title', 'trendline', 'trendlineLabel', 'upBar', 'valueAxis', 'wall',
];
export function chartStyleXml({labelColor = '000000', dataLabelColor = labelColor, gridColor = '000000', font = 'Aptos', textSize} = {}) {
  // Text and chrome colors are the deck's label and border colors (what the classic chart path writes), not the
  // theme's tx1: PowerPoint applies the style part to chartex labels that carry no cx:txPr of their own.
  // DD-31: the data-label entries carry the chart's own label color (chartexLabelColor): PowerPoint draws waterfall, histogram, Pareto and
  // funnel labels in the style's cs:defRPr color whatever their cx:txPr says (native check 2026-12-05).
  const textColor = `<a:srgbClr val="${labelColor}"/>`;
  const face = escapeXml(font);
  const faintLine = `<a:ln w="9525" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:srgbClr val="${gridColor}"/></a:solidFill><a:round/></a:ln>`;
  const entry = (name, {fillIdx = '0', fillColor = '', fontColor = textColor, spPr = '', size = '', mods = '', text = labelColor} = {}) =>
    `<cs:${name}${mods ? ` mods="${mods}"` : ''}><cs:lnRef idx="0"/><cs:fillRef idx="${fillIdx}">${fillColor}</cs:fillRef><cs:effectRef idx="0"/><cs:fontRef idx="minor">${fontColor}</cs:fontRef>${spPr ? `<cs:spPr>${spPr}</cs:spPr>` : ''}${size ? `<cs:defRPr sz="${size}" kern="1200">${text === null ? '' : solidFill(text)}<a:latin typeface="${face}"/><a:ea typeface="${face}"/><a:cs typeface="${face}"/></cs:defRPr>` : ''}</cs:${name}>`;
  const entries = STYLE_ENTRIES.map(name => {
    switch (name) {
      case 'dataPointMarkerLayout': return '<cs:dataPointMarkerLayout symbol="circle" size="5"/>';
      case 'axisTitle': return entry(name, {fontColor: textColor, size: '1000'});
      case 'categoryAxis': case 'valueAxis': case 'seriesAxis': return entry(name, {fontColor: textColor, spPr: faintLine, size: textSize});
      case 'chartArea': return entry(name, {mods: 'allowNoFillOverride allowNoLineOverride', spPr: `<a:solidFill><a:schemeClr val="bg1"/></a:solidFill>${faintLine}`, size: textSize});
      case 'dataLabel': case 'dataLabelCallout':
        if (dataLabelColor === null) return entry(name, {fontColor: '', text: null, size: textSize});
        return entry(name, {fontColor: `<a:srgbClr val="${dataLabelColor}"/>`, text: dataLabelColor, size: textSize});
      case 'dataTable': case 'legend': case 'trendlineLabel': return entry(name, {fontColor: textColor, size: textSize});
      case 'dataPoint': case 'dataPoint3D': case 'dataPointWireframe': case 'upBar': case 'floor': case 'wall':
        return entry(name, {fillIdx: '1', fillColor: '<cs:styleClr val="auto"/>', spPr: '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'});
      case 'dataPointLine': case 'dataPointMarker': case 'trendline': case 'seriesLine': case 'hiLoLine': case 'dropLine': case 'leaderLine': case 'errorBar':
        return entry(name, {fillColor: '<cs:styleClr val="auto"/>', spPr: '<a:ln w="28575" cap="rnd"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:round/></a:ln>'});
      case 'downBar': return entry(name, {fillIdx: '1', spPr: '<a:solidFill><a:schemeClr val="dk1"><a:lumMod val="65000"/><a:lumOff val="35000"/></a:schemeClr></a:solidFill>'});
      case 'gridlineMajor': case 'gridlineMinor': return entry(name, {spPr: faintLine});
      case 'title': return entry(name, {fontColor: textColor, size: '1400'});
      default: return entry(name);
    }
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cs:chartStyle xmlns:cs="${NS.cs}" xmlns:a="${NS.a}" id="201">${entries}</cs:chartStyle>`;
}

// Color style part (cs:colorStyle, colorful palette 10): the six theme
// accents with the standard Office variations.
export function chartColorStyleXml() {
  const variations = ['', '<a:lumMod val="60000"/>', '<a:lumMod val="80000"/><a:lumOff val="20000"/>', '<a:lumMod val="80000"/>', '<a:lumMod val="60000"/><a:lumOff val="40000"/>',
    '<a:lumMod val="50000"/>', '<a:lumMod val="70000"/><a:lumOff val="30000"/>', '<a:lumMod val="70000"/>', '<a:lumMod val="50000"/><a:lumOff val="50000"/>'];
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cs:colorStyle xmlns:cs="${NS.cs}" xmlns:a="${NS.a}" meth="cycle" id="10">` +
    [1, 2, 3, 4, 5, 6].map(n => `<a:schemeClr val="accent${n}"/>`).join('') + variations.map(v => `<cs:variation>${v}</cs:variation>`).join('') + '</cs:colorStyle>';
}

/** RR-105: the name a chart's fallback picture carries until attachChartexFallbacks gives it the frame's. */
export const chartexFallbackName = name => `${name} fallback picture`;

/**
 * Wrap the package writer's chart frame: the mc:Choice references the chartex part,
 * the mc:Fallback holds `fallback` (RR-105: the chart's picture, or the
 * classic chart frame). The choice frame copies the name, id, description and
 * transform of the original.
 */
export function wrapChartexFrame(frame, relId, requires, fallback) {
  const namespace = CHARTEX_NAMESPACES[requires];
  if (!namespace) throw new Error(`Unknown chartex namespace ${requires}.`);
  const head = frame.match(/^<p:graphicFrame>[\s\S]*?<\/p:xfrm>/)?.[0];
  if (!head) throw new Error('Generated chart frame has no transform.');
  const choice = `${head}<a:graphic xmlns:a="${NS.a}"><a:graphicData uri="${NS.cx}"><cx:chart xmlns:cx="${NS.cx}" xmlns:r="${NS.r}" r:id="${relId}"/></a:graphicData></a:graphic></p:graphicFrame>`;
  return `<mc:AlternateContent xmlns:mc="${NS.mc}"><mc:Choice xmlns:${requires}="${namespace}" Requires="${requires}">${choice}</mc:Choice><mc:Fallback>${fallback}</mc:Fallback></mc:AlternateContent>`;
}

/**
 * Add the chartex parts for every chart the exporter registered in
 * `context.chartex` (by frame name), in slide order. Runs on the unzipped
 * package after the classic chart parts have their fonts and headings.
 * RR-105: a chart with a fallback picture (`chart.fallback`, the picture's
 * name) gets that picture as its mc:Fallback, moved from its place in the
 * slide, and its classic chart is removed: the chart part, its relationships,
 * its content type and the slide's relationship to it. The embedded workbook
 * stays, related from the chartex part alone. A classic chart that stays the
 * fallback is an object of its own, with an unused id.
 */
export function attachChartexParts(entries, chartex, parseRelationships) {
  if (!chartex.size) return;
  const slides = Object.keys(entries).filter(part => /^ppt\/slides\/slide\d+\.xml$/.test(part)).sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
  const overrides = [], removed = [];
  const fallbacks = new Set([...chartex.values()].map(chart => chart.fallback).filter(Boolean));
  let number = 0;
  for (const part of slides) {
    const relationships = parseRelationships(entries, part);
    const relsPart = part.replace(/([^/]+)$/, '_rels/$1.rels');
    let rels = text(entries[relsPart]);
    let nextId = Math.max(0, ...[...rels.matchAll(/\bId="rId(\d+)"/g)].map(match => Number(match[1]))) + 1;
    // RR-105: each fallback picture leaves its place for its frame's mc:Fallback.
    const pictures = new Map(), source = text(entries[part]);
    let nextObjectId = Math.max(0, ...[...source.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map(match => Number(match[1]))) + 1;
    let xml = source.replace(/<p:pic>[\s\S]*?<\/p:pic>/g, picture => {
      const name = picture.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1];
      if (!fallbacks.has(name)) return picture;
      pictures.set(name, picture);
      return '';
    });
    let changed = pictures.size > 0;
    xml = xml.replace(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g, frame => {
      const name = frame.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1];
      const chart = chartex.get(name);
      if (!chart) return frame;
      const classicId = frame.match(/<c:chart\b[^>]*\br:id="([^"]+)"/)?.[1];
      const chartPart = relationships.get(classicId)?.path;
      if (!chartPart) throw new Error('Generated chart relationship is missing.');
      const workbook = [...parseRelationships(entries, chartPart).values()].find(relationship => relationship.type === CHARTEX_RELATIONSHIP_TYPES.package);
      if (!workbook) throw new Error('Generated chart has no embedded workbook.');
      number += 1;
      const base = `ppt/charts/chartEx${number}.xml`;
      entries[base] = encoder.encode(chartexPartXml({...chart, number, workbookRelId: 'rId1'}));
      entries[`ppt/charts/_rels/chartEx${number}.xml.rels`] = encoder.encode(chartexRelationshipsXml({workbookTarget: workbook.target, number}));
      entries[`ppt/charts/style${number}.xml`] = encoder.encode(chartStyleXml({labelColor: chart.labelColor, dataLabelColor: chartexLabelColor(chart), gridColor: chart.gridColor, font: chart.font, textSize: chart.textSize}));
      entries[`ppt/charts/colors${number}.xml`] = encoder.encode(chartColorStyleXml());
      overrides.push(`<Override PartName="/${base}" ContentType="${CHARTEX_CONTENT_TYPES.chart}"/>`,
        `<Override PartName="/ppt/charts/style${number}.xml" ContentType="${CHARTEX_CONTENT_TYPES.style}"/>`,
        `<Override PartName="/ppt/charts/colors${number}.xml" ContentType="${CHARTEX_CONTENT_TYPES.colors}"/>`);
      const relId = `rId${nextId++}`;
      rels = rels.replace('</Relationships>', `<Relationship Id="${relId}" Type="${CHARTEX_RELATIONSHIP_TYPES.chart}" Target="../charts/chartEx${number}.xml"/></Relationships>`);
      changed = true;
      const picture = chart.fallback && pictures.get(chart.fallback);
      if (chart.fallback && !picture) throw new Error('A chartex chart has no fallback picture.');
      if (!picture) return wrapChartexFrame(frame, relId, chart.spec.requires, frame.replace(/(<p:cNvPr\b[^>]*\bid=")\d+/, (_, before) => `${before}${nextObjectId++}`));
      pictures.delete(chart.fallback);
      // The classic chart is no longer shown by any reader: it and the slide's relationship to it go (the workbook stays).
      const relationship = new RegExp(`<Relationship\\b[^>]*\\bId="${classicId}"[^>]*/>`);
      if (!relationship.test(rels)) throw new Error('Generated chart relationship is missing.');
      rels = rels.replace(relationship, '');
      removed.push(chartPart);
      return wrapChartexFrame(frame, relId, chart.spec.requires, picture);
    });
    if (pictures.size) throw new Error('A chartex fallback picture has no chart frame.');
    if (!changed) continue;
    entries[part] = encoder.encode(xml);
    entries[relsPart] = encoder.encode(rels);
  }
  let types = text(entries['[Content_Types].xml']);
  for (const chartPart of removed) {
    delete entries[chartPart];
    delete entries[chartPart.replace(/([^/]+)$/, '_rels/$1.rels')];
    const override = new RegExp(`<Override\\b[^>]*\\bPartName="/${chartPart.replace(/[.]/g, '\\.')}"[^>]*/>`);
    if (!override.test(types)) throw new Error(`${chartPart} has no content type.`);
    types = types.replace(override, '');
  }
  if (overrides.length || removed.length) entries['[Content_Types].xml'] = encoder.encode(types.replace('</Types>', `${overrides.join('')}</Types>`));
}

/**
 * RR-105: finish each chart's fallback picture once its SVG part is attached (src/svg-image.js attachSvgPictures): it takes its
 * frame's p:cNvPr (the name and alt text of the mc:Choice) and its transform, and keeps its own id, as the classic fallback frame
 * had one of its own: an app's shape id says which branch it drew. Data provenance later tags it with the frame's OPF_DATA_V1
 * (src/data-provenance.js).
 */
export function attachChartexFallbacks(entries, chartex) {
  const fallbacks = new Set([...chartex.values()].map(chart => chart.fallback).filter(Boolean));
  if (!fallbacks.size) return;
  let seen = 0;
  for (const part of Object.keys(entries).filter(path => /^ppt\/slides\/slide\d+\.xml$/.test(path))) {
    const xml = text(entries[part]), next = xml.replace(/<mc:AlternateContent\b[\s\S]*?<\/mc:AlternateContent>/g, alternate => {
      const picture = alternate.match(/<mc:Fallback><p:pic>[\s\S]*?<\/p:pic><\/mc:Fallback>/)?.[0];
      if (!fallbacks.has(picture?.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1])) return alternate;
      seen += 1;
      const choice = alternate.match(/<mc:Choice\b[\s\S]*?<\/mc:Choice>/)?.[0] ?? '';
      const cNvPr = choice.match(/<p:cNvPr\b[^>]*?(?:\/>|>[\s\S]*?<\/p:cNvPr>)/)?.[0];
      const xfrm = choice.match(/<p:xfrm>([\s\S]*?)<\/p:xfrm>/)?.[1];
      if (!cNvPr || !xfrm) throw new Error('A chartex frame has no name or transform.');
      const id = picture.match(/<p:cNvPr\b[^>]*\bid="(\d+)"/)?.[1];
      if (!id) throw new Error('A chartex fallback picture has no id.');
      const named = cNvPr.replace(/(<p:cNvPr\b[^>]*\bid=")\d+"/, `$1${id}"`);
      const finished = picture.replace(/<p:cNvPr\b[^>]*?(?:\/>|>[\s\S]*?<\/p:cNvPr>)/, () => named).replace(/<a:xfrm\b[^>]*>[\s\S]*?<\/a:xfrm>/, () => `<a:xfrm>${xfrm}</a:xfrm>`);
      return alternate.replace(picture, () => finished);
    });
    if (next !== xml) entries[part] = encoder.encode(next);
  }
  if (seen !== fallbacks.size) throw new Error('Missing generated chartex fallback pictures.');
}

// ---------------------------------------------------------------------------
// Import

const asArray = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const scalar = value => typeof value === 'string' ? value : value && typeof value === 'object' ? String(value['#text'] ?? '') : value === undefined ? '' : String(value);

/**
 * Read a parsed cx:chartSpace (fast-xml-parser, prefixes kept, attributes as
 * plain keys) back to an OPF chart. Returns null when no cx:series names a
 * kept OPF chart type (sunburst has no OPF record). `heading` is the category
 * heading recovered from the workbook, `limits` the cache bounds
 * ({points, cells}) and `invalid(message, path)` throws the import error.
 */
export function chartFromChartex(doc, {heading, levelHeading, limits, invalid, path, report}) {
  const space = doc?.['cx:chartSpace'];
  const region = space?.['cx:chart']?.['cx:plotArea']?.['cx:plotAreaRegion'];
  const allSeries = asArray(region?.['cx:series']);
  const type = chartTypeFromChartex(allSeries.map(series => series?.layoutId));
  if (!type) return null;
  const dataById = new Map(asArray(space?.['cx:chartData']?.['cx:data']).map(data => [String(data?.id ?? ''), data]));
  const plotted = allSeries.filter(series => series?.ownerIdx === undefined && series?.['cx:dataId']?.val !== undefined);
  if (!plotted.length) return null;
  const integer = (raw, limit, location) => {
    if (typeof raw !== 'string' || !/^[+-]?\d+$/.test(raw.trim())) invalid('expected an unsigned integer', location);
    const value = Number(raw.trim());
    if (!Number.isSafeInteger(value) || value < 0 || value > limit) invalid(`integer exceeds the supported range 0–${limit}`, location);
    return value;
  };
  let cells = 0, repaired = false;
  const level = (dimension, location, numeric, which = 0) => {
    const lvl = asArray(dimension?.['cx:lvl'])[which];
    if (!lvl) return [];
    const count = lvl.ptCount === undefined ? undefined : integer(lvl.ptCount, limits.points, `${location}/cx:lvl@ptCount`);
    const points = asArray(lvl['cx:pt']);
    if (points.length > limits.points) invalid('too many points', location);
    let extent = count ?? 0;
    const indexed = new Map();
    for (const [position, point] of points.entries()) {
      const at = `${location}/cx:lvl/cx:pt[${position}]@idx`;
      const index = integer(point?.idx, limits.points - 1, at);
      // opf#1477: a count below the highest index extends the cache; the points sit at their own indexes.
      if (count !== undefined && index >= count) repaired = true;
      if (indexed.has(index)) invalid('duplicate point index', at);
      const value = scalar(point);
      if (numeric) {
        const parsed = value.trim() === '' ? null : Number(value);
        if (parsed !== null && !Number.isFinite(parsed)) invalid('numeric point is not a finite number', at);
        indexed.set(index, parsed);
      } else indexed.set(index, value);
      extent = Math.max(extent, index + 1);
    }
    cells += extent;
    if (cells > limits.cells) invalid('combined caches exceed the 1,000,000-cell import limit', location);
    const result = new Array(extent).fill(null);
    for (const [index, value] of indexed) result[index] = value;
    return result;
  };
  let labels = null, levels = null;
  const names = [], values = [], codes = [];
  plotted.forEach((series, index) => {
    const data = dataById.get(String(series['cx:dataId'].val));
    if (!data) invalid('series data is missing', `${path}#cx:series[${index}]/cx:dataId`);
    const location = `${path}#cx:data[@id="${series['cx:dataId'].val}"]`;
    const categories = asArray(data['cx:strDim']).find(dimension => dimension?.type === 'cat');
    if (categories && !labels) {
      // 0.38: a sunburst's cx:strDim holds one cx:lvl per level, the leaf level first: the root is the category column and the others its
      // level columns (mapping.levels), from the inner rings outwards.
      const count = type === 'sunburst' ? asArray(categories['cx:lvl']).length : 1;
      const read = Array.from({length: count}, (_, which) => level(categories, `${location}/cx:strDim`, false, which)).reverse();
      labels = read[0];
      if (read.length > 1) levels = read.slice(1);
    }
    const numeric = asArray(data['cx:numDim'])[0];
    values.push(numeric ? level(numeric, `${location}/cx:numDim`, true) : []);
    // RR-54: the series' number format code (cx:lvl formatCode); core maps the codes it can back to column formats.
    const code = asArray(numeric?.['cx:lvl'])[0]?.formatCode;
    codes.push(typeof code === 'string' ? stripNumeralShape(code) : undefined);
    const name = series['cx:tx']?.['cx:txData']?.['cx:v'];
    names.push(name === undefined ? `Series ${index + 1}` : scalar(name));
  });
  if (repaired) report?.({code: 'chart-cache-repaired', option: 'data', message: 'A cached chart dimension declares fewer points (ptCount) than its highest point index needs; the chart imports with the points at their own indexes and the positions without a point as gaps.'});
  const rowCount = values.reduce((count, row) => Math.max(count, row.length), labels?.length ?? 0);
  if (rowCount === 0) return null;
  if (rowCount * (values.length + (labels ? 1 : 0)) > limits.cells) invalid('chart cache exceeds the 1,000,000-cell import limit', path);
  // A histogram or Pareto chart binned from one value column has no category dimension: the column comes back as authored.
  // RR-35: axis titles, legend position and data labels read back into the chart's option fields.
  const {options, notes} = chartOptionsFromChartex(space, {type, seriesCount: plotted.length});
  for (const note of notes) report?.(note);
  if (!labels) return {type, data: {columns: formattedColumns([names[0]], [codes[0]], report), rows: values[0].slice(0, rowCount).map((value, index) => [values[0][index] ?? null])}, ...options};
  const rows = [];
  for (let index = 0; index < rowCount; index += 1) rows.push([labels[index] ?? null, ...(levels ?? []).map(cells => cells[index] ?? null), ...values.map(row => row[index] ?? null)]);
  const levelNames = (levels ?? []).map((_, which) => levelHeading?.(which + 1) ?? `Level ${which + 2}`);
  const first = levels ? levelHeading?.(0) ?? heading : heading;
  return {type, data: {columns: formattedColumns([first ?? 'Category', ...levelNames, ...names], [undefined, ...levelNames.map(() => undefined), ...codes], report), rows}, ...options};
}
