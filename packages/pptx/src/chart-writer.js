// OPF's own writer for classic chart parts (c:chartSpace) and, with chart-workbook-writer.js, their embedded workbooks. It replaces the
// output of the vendored PptxGenJS fork (src/package-writer.js writes the chart's frame). In a deck that the fork still writes,
// `attachOwnChart` puts this writer's part and workbook in place of the fork's before any other rewrite of the package.
//
// Covered: column, bar, line and area charts (clustered or standard, stacked, 100% stacked), alone or combined in one chart on one or two
// pairs of axes, and radar, pie, doughnut, scatter and bubble charts. `chartWriterPlan` names the reason a chart is not covered; a chart is never written half by one writer and half by the other, and test/chart-writer.mjs and
// scripts/compare-writers.mjs report every chart the fork still writes.
//
// The parts are byte-identical to the fork's (pptxgenjs-plus 4.3.4, MIT, vendor/pptxgenjs/LICENSE), its white space included, so the
// change of writer changes no exported file and every later rewrite in index.js finds the text it expects. One difference is a correction:
// the fork left a blank category name out of the workbook's strings, so the last category pointed at a string that did not exist and
// PowerPoint could not open the workbook (Edit Data).
import {strToU8, zipSync} from 'fflate';
import {chartWorkbookParts, columnName} from './chart-workbook-writer.js';
import {escapeXmlText as escape} from './xml-text.js';

/**
 * Internal option of toPptx for the comparison tools, not public API: `{mode: 'own' | 'vendor', report(event)}`. `vendor` leaves every
 * chart to the fork; `report` receives one `{chart, covered, reason}` per classic chart.
 */
export const CHART_WRITER = Symbol.for('@openpresentation/opf-pptx/chart-writer');

// The axis ids of the primary pair and of a combined chart's second pair.
const CATEGORY_AXES = ['2094734554', '2094734555'], VALUE_AXES = ['2094734552', '2094734553'];
const HEX = /^[0-9a-f]{6}$/i;

const hex = value => typeof value === 'string' && HEX.test(value);
const text = value => typeof value === 'string';
const size = value => Number.isFinite(value) && value > 0;
const number = value => Number.isFinite(value);
const flag = value => typeof value === 'boolean';
const oneOf = (...values) => value => values.includes(value);
const same = expected => value => JSON.stringify(value) === JSON.stringify(expected);
const ignored = () => true;

// Every option this writer knows, with the values it writes. An option or value that is not listed leaves the chart to the fork.
const axisTitle = axis => ({[`show${axis}AxisTitle`]: flag, [`${axis.toLowerCase()}AxisTitle`]: text, [`${axis.toLowerCase()}AxisTitleColor`]: hex, [`${axis.toLowerCase()}AxisTitleFontFace`]: text, [`${axis.toLowerCase()}AxisTitleFontSize`]: size});
const axisStyle = axis => ({[`${axis}AxisLabelFontFace`]: text, [`${axis}AxisLabelFontSize`]: size, [`${axis}AxisLabelColor`]: hex, [`${axis}AxisLineColor`]: hex, [`${axis}AxisMajorTickMark`]: oneOf('none'), [`${axis}AxisOrientation`]: oneOf('minMax', 'maxMin'), [`${axis}AxisLabelPos`]: oneOf('low', 'high', 'nextTo', 'none')});
const OPTIONS = {
  // The name and box are in the chart's frame (package-writer.js).
  objectName: ignored, x: ignored, y: ignored, w: ignored, h: ignored,
  barDir: oneOf('col', 'bar'), barGrouping: oneOf('clustered', 'standard', 'stacked', 'percentStacked'),
  barGapWidthPct: value => number(value) && value >= 0 && value <= 1000,
  lineDataSymbol: oneOf('circle', 'none'), displayBlanksAs: oneOf('gap', 'span'),
  chartColors: value => Array.isArray(value) && value.length > 0 && value.every(hex),
  chartArea: same({fill: {color: null}, roundedCorners: false}), plotArea: same({fill: {color: null}}),
  showTitle: flag, title: text, titleColor: hex, titleFontFace: text, titleFontSize: size, titleBold: flag, titleAlign: oneOf('left', 'center', 'right'),
  showLegend: flag, legendPos: oneOf('b', 'l', 'r', 't', 'tr'), legendColor: hex, legendFontFace: text, legendFontSize: size,
  showValue: same(false), dataLabelColor: hex, dataLabelFontSize: size,
  valGridLine: value => same({style: 'none'})(value) || (value && Object.keys(value).every(key => ['color', 'size'].includes(key)) && hex(value.color) && size(value.size)),
  ...axisTitle('Cat'), ...axisTitle('Val'), ...axisStyle('cat'), ...axisStyle('val'),
  catAxisCrossesAt: oneOf('autoZero', 'min', 'max'),
  catAxisHidden: flag, valAxisHidden: flag, valAxisLabelFormatCode: text, valAxisMinVal: number, valAxisMaxVal: number, valAxisMajorUnit: size,
};

// The fork's name of each chart type written here (the c:barChart, c:lineChart, ... element) with the options it adds.
const XY = {lineSize: same(0), catGridLine: same({style: 'none'}), catAxisMinVal: number, catAxisMaxVal: number, catAxisMajorUnit: size};
const SLICES = {dataBorder: value => hex(value?.color) && size(value.pt) && Object.keys(value).length === 2};
const FAMILIES = {bar: {}, line: {}, area: {}, radar: {radarStyle: oneOf('standard', 'marker', 'filled')}, pie: SLICES, doughnut: SLICES, scatter: XY, bubble: XY};
const COMBINED = ['bar', 'line', 'area'];
const isXY = type => type === 'scatter' || type === 'bubble';
const isCircular = type => type === 'pie' || type === 'doughnut';

// The fork picks a random color for a marker or a slice past the palette, unless there is only one color to pick.
const pastPalette = (count, colors) => colors.length > 1 && count > colors.length;

// What a combined chart adds: the axis pair of each chart type, and the options of each axis.
const SECONDARY = {secondaryValAxis: same(true), secondaryCatAxis: same(true)};
const optionsOfAxis = axis => Object.fromEntries(Object.entries({...OPTIONS, ...axisTitle(axis === 'val' ? 'Val' : 'Cat')}).filter(([key]) => new RegExp(`^(show)?${axis}(Axis|GridLine)`, 'i').test(key)));
const AXIS_OPTIONS = {cat: optionsOfAxis('cat'), val: optionsOfAxis('val')};

// The first option this writer does not know, or knows without this value: the reason the chart stays with the fork.
function unknownOption(options, known) {
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined) continue;
    if (!Object.hasOwn(known, key)) return `option ${key}`;
    if (!known[key](value)) return `value of option ${key}`;
  }
}

// The series of a chart as this writer takes them, copied because the fork rewrites the ones it is given: `{series}` or `{reason}`.
function readSeries(data, known = ['name', 'labels', 'values']) {
  const series = [];
  if (!data.length) return {reason: 'no series'};
  for (const entry of data) {
    const extra = Object.keys(entry).find(key => entry[key] !== undefined && !known.includes(key));
    if (extra) return {reason: `series ${extra}`};
    if (!Array.isArray(entry.labels) || !entry.labels.length) return {reason: 'no categories'};
    // Several levels of categories: a list per level, the innermost first; an outer label stands at its first category only.
    const levels = Array.isArray(entry.labels[0]) ? entry.labels : undefined, labels = levels ? levels[0] : entry.labels;
    if (levels && (levels.length < 2 || !levels.every(level => Array.isArray(level) && level.length === labels.length) || !labels.length)) return {reason: 'category levels of different lengths'};
    if ((levels ?? [labels]).some(level => level.some(label => typeof label !== 'string'))) return {reason: 'category that is no text'};
    if (entry.labels.length !== data[0].labels.length || (series[0] && labels.length !== series[0].labels.length) || Boolean(levels) !== Boolean(series[0]?.levels ?? levels)) return {reason: 'series of different lengths'};
    if (entry.color !== undefined && !hex(entry.color)) return {reason: 'value of series color'};
    series.push({name: entry.name, labels: [...labels], ...(levels ? {levels: levels.map(level => [...level])} : {}), values: [...entry.values ?? []], ...(entry.sizes === undefined ? {} : {sizes: [...entry.sizes]}), ...(entry.color === undefined ? {} : {color: entry.color})});
  }
  return {series};
}

/**
 * What the writer needs to write one chart, or why it does not: `{plan}` or `{reason}`. Takes the arguments of the fork's `addChart`.
 * A plan has the chart's `series` and `options`, its `groups` (one per chart type: `{type, series, options, secondary}`, each series
 * with its `index` in the whole chart) and the options of each axis, `axes: {cat: [primary, secondary?], val: [...]}`.
 */
export function chartWriterPlan(type, data, options) {
  if (Array.isArray(type)) return combinedPlan(type, options && Object.keys(options).length ? options : data);
  if (!Object.hasOwn(FAMILIES, type)) return {reason: `chart type ${type}`};
  const unknown = unknownOption(options, {...OPTIONS, ...FAMILIES[type]});
  if (unknown) return {reason: unknown};
  if (!options.chartColors || (isXY(type) && options.lineSize !== 0) || (type === 'radar' && !options.radarStyle) || (type === 'bar' && (options.barDir === undefined || options.barGapWidthPct === undefined))) return {reason: 'missing options'};
  if (type === 'bar' ? options.barGrouping === 'standard' : options.barGrouping === 'clustered' || (options.barDir ?? 'col') !== 'col') return {reason: 'bar options of another chart type'};
  const {series, reason} = readSeries(data, ['name', 'labels', 'values', ...(type === 'bubble' ? ['sizes'] : [])]);
  if (reason) return {reason};
  if (series[0].levels && (isXY(type) || isCircular(type))) return {reason: 'several category levels'};
  if (isXY(type) && series.length < 2) return {reason: 'no series'};
  if (type === 'bubble' && series.slice(1).some(entry => !entry.sizes)) return {reason: 'no bubble sizes'};
  if (isCircular(type) && pastPalette(series[0].labels.length, options.chartColors)) return {reason: 'more slices than colors'};
  if (['line', 'radar', 'scatter'].includes(type) && pastPalette(series.length - (type === 'scatter' ? 1 : 0), options.chartColors)) return {reason: 'more line series than colors'};
  const own = {...options}, indexed = series.map((entry, index) => ({...entry, index}));
  return {plan: {series, options: own, groups: [{type, series: indexed, options: own, secondary: false}], axes: {cat: [own], val: [own]}}};
}

// A combined chart: several chart types over one workbook. Each group's options win over the chart's, and each axis takes the options
// of the first group on it, then its own.
function combinedPlan(types, options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) return {reason: 'missing options'};
  const {valAxes, catAxes, ...given} = options;
  const other = types.find(({type}) => !COMBINED.includes(type));
  if (other) return {reason: `chart type ${other.type} in a combined chart`};
  const unknown = unknownOption(given, OPTIONS);
  if (unknown) return {reason: unknown};
  if (!given.chartColors) return {reason: 'missing options'};
  for (const [axis, list] of [['val', valAxes], ['cat', catAxes]]) {
    if (list === undefined) continue;
    if (!Array.isArray(list) || list.length !== 2) return {reason: `value of option ${axis}Axes`};
    for (const entry of list) {
      const unknownAxis = unknownOption(entry, AXIS_OPTIONS[axis]);
      if (unknownAxis) return {reason: `${unknownAxis} of an axis`};
    }
  }
  const shared = {...given, barDir: given.barDir ?? 'col', barGapWidthPct: given.barGapWidthPct ?? (given.barGrouping?.includes('tacked') ? 50 : 150)};
  const groups = [], all = readSeries(types.flatMap(({data}) => data), ['name', 'labels', 'values', 'color']);
  if (all.reason) return {reason: all.reason};
  if (all.series[0].levels) return {reason: 'several category levels in a combined chart'};
  let index = 0;
  for (const {type, data, options: own = {}} of types) {
    const unknownGroup = unknownOption(own, {...OPTIONS, ...SECONDARY});
    if (unknownGroup) return {reason: `${unknownGroup} of a chart type`};
    if (Object.values(own).includes(undefined)) return {reason: 'option without a value of a chart type'};
    if (Boolean(own.secondaryValAxis) !== Boolean(own.secondaryCatAxis)) return {reason: 'one secondary axis'};
    const series = all.series.slice(index, index + data.length).map((entry, position) => ({...entry, index: index + position}));
    index += data.length;
    const group = {type, series, options: {...shared, ...own}, secondary: own.secondaryValAxis === true};
    if (type === 'line' && series.some(entry => !entry.color && pastPalette(entry.index + 1, group.options.chartColors))) return {reason: 'more line series than colors'};
    if (type === 'bar' && group.options.barGrouping === 'standard') return {reason: 'bar options of another chart type'};
    groups.push(group);
  }
  if (groups.every(group => group.secondary)) return {reason: 'no chart type on the primary axes'};
  const secondary = groups.some(group => group.secondary);
  if (secondary !== Boolean(valAxes) || secondary !== Boolean(catAxes)) return {reason: 'axes that no chart type uses'};
  const axis = (list, pair) => ({...(groups.find(group => group.secondary === (pair === 1))?.options ?? shared), ...list?.[pair]});
  const pairs = secondary ? [0, 1] : [0];
  return {plan: {series: all.series, options: shared, groups, axes: {cat: pairs.map(pair => axis(catAxes, pair)), val: pairs.map(pair => axis(valAxes, pair))}}};
}

/** The bytes of a plan's chart part and of its workbook; `mtime` dates the workbook's files. */
export function chartParts(plan, {mtime} = {}) {
  const sheets = Object.fromEntries(Object.entries(chartWorkbookParts(plan.series, isXY(plan.groups[0].type) ? plan.groups[0].type : 'category')).map(([path, xml]) => [path, strToU8(xml)]));
  return {chart: strToU8(chartXml(plan)), workbook: zipSync(sheets, {level: 0, ...(mtime ? {mtime} : {})})};
}

/** Puts the chart part and workbook of `plan` in place of the fork's in the package `entries` (part name -> bytes). */
export function attachOwnChart(entries, chartPart, plan, options) {
  const relationships = entries[chartPart.replace(/([^/]+)$/, '_rels/$1.rels')];
  const name = relationships && /Target="\.\.\/embeddings\/([^"/]+\.xlsx)"/.exec(new TextDecoder().decode(relationships))?.[1];
  if (!name || !entries[`ppt/embeddings/${name}`]) throw new Error(`The chart part ${chartPart} has no embedded workbook.`);
  const {chart, workbook} = chartParts(plan, options);
  entries[chartPart] = chart;
  entries[`ppt/embeddings/${name}`] = workbook;
}

const solid = color => `<a:solidFill><a:srgbClr val="${color.toUpperCase()}"/></a:solidFill>`;
const hundredths = points => Math.round(points * 100);

/** The chart part of a covered chart. */
export function chartXml({options, groups, axes}) {
  const [{type}] = groups, group = {pie: sliceGroupXml, doughnut: sliceGroupXml, scatter: scatterGroupXml, bubble: bubbleGroupXml}[type] ?? groupXml;
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<c:date1904 val="0"/><c:roundedCorners val="0"/><c:chart>' +
    (options.showTitle ? `${titleXml({text: options.title || 'Chart Title', color: options.titleColor, font: options.titleFontFace, size: options.titleFontSize ?? 18, bold: options.titleBold, align: options.titleAlign})}<c:autoTitleDeleted val="0"/>` : '<c:autoTitleDeleted val="1"/>') +
    '<c:plotArea><c:layout/>' +
    groups.map(group).join('') +
    (isCircular(type) ? '' : categoryAxisXml(axes.cat[0], 0, type) +
      axes.val.map((axis, pair) => valueAxisXml(axis, pair, type)).join('') +
      axes.cat.slice(1).map(axis => categoryAxisXml(axis, 1, type)).join('')) +
    '  <c:spPr><a:noFill/><a:ln><a:noFill/></a:ln>    <a:effectLst/>  </c:spPr></c:plotArea>' +
    (options.showLegend ? legendXml(options) : '') +
    `  <c:plotVisOnly val="1"/>  <c:dispBlanksAs val="${options.displayBlanksAs ?? 'span'}"/>${type === 'scatter' ? '<c:showDLblsOverMax val="1"/>' : ''}</c:chart>` +
    '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln>  <a:effectLst/></c:spPr>' +
    '<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>';
}

// c:barChart, c:lineChart, c:areaChart or c:radarChart: the series, the group's data labels (hidden: chart-options.js writes the ones a chart shows)
// and what the type adds. A line chart has no c:grouping here; chart-types.js writes it.
function groupXml({type, series, options, secondary}) {
  const grouping = type === 'area' && options.barGrouping === 'clustered' ? 'standard' : options.barGrouping ?? (type === 'bar' ? 'clustered' : 'standard');
  const pair = secondary ? 1 : 0;
  return `<c:${type}Chart>` + (type === 'radar' ? `<c:radarStyle val="${options.radarStyle}"/>` : '') + (type === 'bar' ? `<c:barDir val="${options.barDir}"/>` : '') + (type === 'line' || type === 'radar' ? '' : `<c:grouping val="${grouping}"/>`) + '<c:varyColors val="0"/>' +
    series.map((entry, position) => seriesXml(type, entry, position, series.length, options)).join('') +
    groupLabelsXml(options) + (type === 'bar' ? `  <c:gapWidth val="${options.barGapWidthPct}"/>  <c:overlap val="${grouping === 'clustered' ? 0 : 100}"/>` : type === 'line' ? '  <c:marker val="1"/>' : '') +
    `<c:axId val="${CATEGORY_AXES[pair]}"/><c:axId val="${VALUE_AXES[pair]}"/></c:${type}Chart>`;
}

// The data labels of a chart type, hidden.
const HIDDEN = ['LegendKey', 'Val', 'CatName', 'SerName', 'Percent', 'BubbleSize'];
function groupLabelsXml(options, format = '#,##0', shown = [...HIDDEN, 'LeaderLines']) {
  return `  <c:dLbls>    <c:numFmt formatCode="${format}" sourceLinked="0"/>    <c:txPr>      <a:bodyPr/>      <a:lstStyle/>      <a:p><a:pPr>` +
    `        <a:defRPr b="0" i="0" strike="noStrike" sz="${hundredths(options.dataLabelFontSize ?? 12)}" u="none">` +
    `          ${solid(options.dataLabelColor ?? '000000')}          <a:latin typeface="Arial"/>        </a:defRPr>      </a:pPr></a:p>    </c:txPr>` +
    shown.map(name => `    <c:show${name} val="0"/>`).join('') + '  </c:dLbls>';
}

// The points of a number cache. A gap is an empty point here; omitEmptyNumberPoints drops it from the finished part.
const pointsXml = values => values.map((value, point) => `<c:pt idx="${point}"><c:v>${value || value === 0 ? value : ''}</c:v></c:pt>`).join('');
const stringsXml = labels => labels.map((label, point) => `<c:pt idx="${point}"><c:v>${escape(label)}</c:v></c:pt>`).join('');
const seriesNameXml = (name, column) => `  <c:tx>    <c:strRef>      <c:f>Sheet1!$${column}$1</c:f>      <c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${escape(name)}</c:v></c:pt></c:strCache>    </c:strRef>  </c:tx>`;

// `position` is the series' place in its group, which picks its color; `index` its place in the chart, which picks its workbook column
// and, as in the fork, its marker's color.
function seriesXml(type, {name, labels, levels, values, index, color: authored}, position, count, options) {
  const colors = options.chartColors, color = solid(authored ?? colors[position % colors.length]), marker = solid(authored ?? colors[index % colors.length]), outlined = type === 'line' || type === 'radar', depth = levels?.length ?? 1, column = columnName(index + depth + 1), last = labels.length + 1;
  return `<c:ser>  <c:idx val="${index}"/><c:order val="${index}"/>` +
    seriesNameXml(name, column) +
    `  <c:spPr>${color}${outlined ? `<a:ln w="25400" cap="flat">${color}<a:prstDash val="solid"/><a:round/></a:ln>` : ''}<a:effectLst/>  </c:spPr>  <c:invertIfNegative val="0"/>` +
    // Labels on a radar's series would make PowerPoint repair the file.
    (type === 'radar' ? '' : '<c:dLbls><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>' +
    `<a:defRPr b="0" i="0" strike="noStrike" sz="${hundredths(options.dataLabelFontSize ?? 12)}" u="none">${solid(options.dataLabelColor ?? '000000')}<a:latin typeface="Arial"/></a:defRPr></a:pPr></a:p></c:txPr>` +
    [...HIDDEN, 'LeaderLines'].map(flagName => `<c:show${flagName} val="0"/>`).join('') + '</c:dLbls>') +
    (outlined ? `<c:marker>  <c:symbol val="${options.lineDataSymbol ?? 'circle'}"/><c:size val="6"/>  <c:spPr>    ${marker}    <a:ln w="9525" cap="flat">${color}<a:prstDash val="solid"/><a:round/></a:ln>    <a:effectLst/>  </c:spPr></c:marker>` : '') +
    // A lone bar series with several colors is colored by category: one c:dPt per bar, in palette order.
    (type === 'bar' && count === 1 && colors.length > 1 ? values.map((_, point) => `  <c:dPt>    <c:idx val="${point}"/>      <c:invertIfNegative val="0"/>    <c:bubble3D val="0"/>    <c:spPr>${solid(colors[point % colors.length])}<a:effectLst/>    </c:spPr>  </c:dPt>`).join('') : '') +
    (levels
      ? `<c:cat>  <c:multiLvlStrRef>    <c:f>Sheet1!$A$2:$${columnName(depth)}$${last}</c:f>    <c:multiLvlStrCache>      <c:ptCount val="${labels.length}"/>${levels.map(level => `<c:lvl>${stringsXml(level)}</c:lvl>`).join('')}    </c:multiLvlStrCache>  </c:multiLvlStrRef></c:cat>`
      : `<c:cat>  <c:strRef>    <c:f>Sheet1!$A$2:$A$${last}</c:f>    <c:strCache>      <c:ptCount val="${labels.length}"/>${stringsXml(labels)}    </c:strCache>  </c:strRef></c:cat>`) +
    `<c:val>  <c:numRef><c:f>Sheet1!$${column}$2:$${column}$${last}</c:f>    <c:numCache>      <c:formatCode>General</c:formatCode>      <c:ptCount val="${labels.length}"/>` +
    `${pointsXml(values)}    </c:numCache>  </c:numRef></c:val>${type === 'line' ? '<c:smooth val="0"/>' : ''}</c:ser>`;
}

// c:pieChart or c:doughnutChart: the first series, a c:dPt per slice in palette order (chart-rings.js adds a doughnut's further rings).
function sliceGroupXml({type, series: [{name, labels, values}], options: {chartColors: colors, dataBorder, dataLabelFontSize}}) {
  const last = labels.length + 1;
  const border = dataBorder ? `<a:ln w="${Math.round(dataBorder.pt * 12700)}" cap="flat">${solid(dataBorder.color)}<a:prstDash val="solid"/><a:round/></a:ln>` : '';
  return `<c:${type}Chart>  <c:varyColors val="1"/><c:ser>  <c:idx val="0"/>  <c:order val="0"/>` +
    `  <c:tx>    <c:strRef>      <c:f>Sheet1!$B$1</c:f>      <c:strCache>        <c:ptCount val="1"/>        <c:pt idx="0"><c:v>${escape(name)}</c:v></c:pt>      </c:strCache>    </c:strRef>  </c:tx>` +
    '  <c:spPr>    <a:solidFill><a:schemeClr val="accent1"/></a:solidFill>    <a:ln w="9525" cap="flat"><a:solidFill><a:srgbClr val="F9F9F9"/></a:solidFill><a:prstDash val="solid"/><a:round/></a:ln><a:effectLst/>  </c:spPr>' +
    labels.map((_, slice) => `<c:dPt> <c:idx val="${slice}"/> <c:bubble3D val="0"/> <c:spPr>${solid(colors[slice % colors.length])}${border}<a:effectLst/>  </c:spPr></c:dPt>`).join('') +
    '<c:dLbls> <c:numFmt formatCode="General" sourceLinked="0"/>    <c:txPr>      <a:bodyPr/>      <a:lstStyle/>      <a:p>        <a:pPr>' +
    `          <a:defRPr sz="${hundredths(dataLabelFontSize ?? 12)}" b="0" i="0" u="none" strike="noStrike">            ${solid('000000')}<a:latin typeface="Arial"/>          </a:defRPr>        </a:pPr>      </a:p>    </c:txPr>` +
    (type === 'pie' ? '<c:dLblPos val="ctr"/>' : '') + HIDDEN.map(flagName => `    <c:show${flagName} val="0"/>`).join('') + ' <c:showLeaderLines val="0"/></c:dLbls>' +
    `<c:cat>  <c:strRef>    <c:f>Sheet1!$A$2:$A$${last}</c:f>    <c:strCache>         <c:ptCount val="${labels.length}"/>${stringsXml(labels)}    </c:strCache>  </c:strRef></c:cat>` +
    `  <c:val>    <c:numRef>      <c:f>Sheet1!$B$2:$B$${last}</c:f>      <c:numCache>           <c:ptCount val="${labels.length}"/>${pointsXml(values)}      </c:numCache>    </c:numRef>  </c:val>  </c:ser>` +
    `  <c:firstSliceAng val="0"/>${type === 'doughnut' ? '<c:holeSize val="50"/>' : ''}</c:${type}Chart>`;
}

// c:xVal and c:yVal of a scatter or bubble series: as many points as there are x values.
const xValuesXml = x => `<c:xVal>  <c:numRef>    <c:f>Sheet1!$A$2:$A$${x.length + 1}</c:f>    <c:numCache>      <c:formatCode>General</c:formatCode>      <c:ptCount val="${x.length}"/>${pointsXml(x)}    </c:numCache>  </c:numRef></c:xVal>`;
const yValuesXml = (x, values, column, indent) => `<c:yVal>  <c:numRef>${indent}<c:f>Sheet1!$${column}$2:$${column}$${x.length + 1}</c:f>    <c:numCache>      <c:formatCode>General</c:formatCode>      <c:ptCount val="${x.length}"/>${pointsXml(x.map((_, point) => values[point]))}    </c:numCache>  </c:numRef></c:yVal>`;
const NO_LINE = '<a:ln><a:noFill/></a:ln>';

// c:scatterChart: markers without lines. The first series holds the x values.
function scatterGroupXml({series: [{values: x}, ...series], options}) {
  return '<c:scatterChart><c:scatterStyle val="lineMarker"/><c:varyColors val="0"/>' + series.map(({name, values}, index) => {
    const column = columnName(index + 2), color = solid(options.chartColors[index % options.chartColors.length]);
    return `<c:ser>  <c:idx val="${index}"/>  <c:order val="${index}"/>${seriesNameXml(name, column)}  <c:spPr>${color}${NO_LINE}<a:effectLst/>  </c:spPr>` +
      `<c:marker>  <c:symbol val="${options.lineDataSymbol ?? 'circle'}"/><c:size val="6"/><c:spPr>${color}<a:ln w="9525" cap="flat">${color}<a:prstDash val="solid"/><a:round/></a:ln><a:effectLst/></c:spPr></c:marker>` +
      `${xValuesXml(x)}${yValuesXml(x, values, column, '    ')}<c:smooth val="0"/></c:ser>`;
  }).join('') + groupLabelsXml(options, 'General', HIDDEN) + `<c:axId val="${CATEGORY_AXES[0]}"/><c:axId val="${VALUE_AXES[0]}"/></c:scatterChart>`;
}

// c:bubbleChart: each series has a column of values and one of bubble sizes. The first series holds the x values.
function bubbleGroupXml({series: [{values: x}, ...series], options}) {
  return '<c:bubbleChart><c:varyColors val="0"/>' + series.map(({name, values, sizes}, index) => {
    const column = columnName(index * 2 + 2), sizeColumn = columnName(index * 2 + 3);
    return `<c:ser>  <c:idx val="${index}"/>  <c:order val="${index}"/>${seriesNameXml(name, column)}<c:spPr>${solid(options.chartColors[index % options.chartColors.length])}${NO_LINE}<a:effectLst/></c:spPr>` +
      `${xValuesXml(x)}${yValuesXml(x, values, column, '')}  <c:bubbleSize>    <c:numRef><c:f>Sheet1!$${sizeColumn}$2:$${sizeColumn}$${sizes.length + 1}</c:f>      <c:numCache>        <c:formatCode>General</c:formatCode>           <c:ptCount val="${sizes.length}"/>` +
      `${sizes.map((value, point) => `<c:pt idx="${point}"><c:v>${value || ''}</c:v></c:pt>`).join('')}      </c:numCache>    </c:numRef>  </c:bubbleSize>  <c:bubble3D val="0"/></c:ser>`;
  }).join('') + '<c:dLbls><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>' +
    `<a:defRPr b="0" i="0" strike="noStrike" sz="${Math.round(options.dataLabelFontSize ?? 12) * 100}" u="none">${solid(options.dataLabelColor ?? '000000')}<a:latin typeface="Arial"/></a:defRPr></a:pPr></a:p></c:txPr>` +
    HIDDEN.map(flagName => `<c:show${flagName} val="0"/>`).join('') +
    '<c:extLst>  <c:ext uri="{CE6537A1-D6FC-4f65-9D91-7224C49458BB}" xmlns:c15="http://schemas.microsoft.com/office/drawing/2012/chart">    <c15:showLeaderLines val="0"/>  </c:ext></c:extLst></c:dLbls>' +
    `<c:axId val="${CATEGORY_AXES[0]}"/><c:axId val="${VALUE_AXES[0]}"/></c:bubbleChart>`;
}

// The bounds of an axis; the maximum comes first.
const limitsXml = (min, max) => (max === undefined ? '' : `<c:max val="${max}"/>`) + (min === undefined ? '' : `<c:min val="${min}"/>`);
// A solid axis line, one point wide.
const axisLine = color => `<a:ln w="12700" cap="flat"><a:solidFill><a:srgbClr val="${(color ?? '888888').toUpperCase()}"/></a:solidFill>`;

// The first axis: the categories (c:catAx), or the x values of a scatter or bubble chart, which are a second c:valAx.
function categoryAxisXml(options, pair, type) {
  const xy = isXY(type), scatter = type === 'scatter', element = xy ? 'c:valAx' : 'c:catAx', column = options.barDir !== 'bar', face = escape(options.catAxisLabelFontFace) || 'Arial';
  return `<${element}>  <c:axId val="${CATEGORY_AXES[pair]}"/>  <c:scaling><c:orientation val="${options.catAxisOrientation ?? 'minMax'}"/>${xy ? limitsXml(options.catAxisMinVal, options.catAxisMaxVal) : ''}</c:scaling>` +
    `  <c:delete val="${options.catAxisHidden ? 1 : 0}"/>  <c:axPos val="${column ? 'b' : 'l'}"/>` +
    (options.showCatAxisTitle ? titleXml({text: options.catAxisTitle || 'Axis Title', color: options.catAxisTitleColor, font: options.catAxisTitleFontFace, size: options.catAxisTitleFontSize}) : '') +
    `  <c:numFmt formatCode="${(xy && escape(options.valAxisLabelFormatCode)) || 'General'}" sourceLinked="0"/>  <c:majorTickMark val="${scatter ? 'none' : options.catAxisMajorTickMark ?? 'out'}"/>  <c:minorTickMark val="none"/>` +
    `  <c:tickLblPos val="${options.catAxisLabelPos ?? (column && !scatter ? 'low' : 'nextTo')}"/>` +
    `  <c:spPr>    ${axisLine(options.catAxisLineColor)}      <a:prstDash val="solid"/>      <a:round/>    </a:ln>  </c:spPr>` +
    '  <c:txPr><a:bodyPr/>    <a:lstStyle/>    <a:p>    <a:pPr>' +
    `      <a:defRPr sz="${hundredths(options.catAxisLabelFontSize ?? 12)}" b="0" i="0" u="none" strike="noStrike">      ${solid(options.catAxisLabelColor ?? '000000')}` +
    `      <a:latin typeface="${face}"/>      <a:ea typeface="${face}"/>   </a:defRPr>  </a:pPr>  <a:endParaRPr lang="en-US"/>  </a:p> </c:txPr>` +
    ` <c:crossAx val="${VALUE_AXES[pair]}"/> <c:crosses val="autoZero"/> <c:auto val="1"/> <c:lblAlgn val="ctr"/> <c:noMultiLvlLbl val="1"/>${xy && options.catAxisMajorUnit !== undefined ? `<c:majorUnit val="${options.catAxisMajorUnit}"/>` : ''}</${element}>`;
}

function valueAxisXml(options, pair, type) {
  const scatter = type === 'scatter', indent = scatter ? '  ' : ' ', column = options.barDir !== 'bar', face = escape(options.valAxisLabelFontFace) || 'Arial', grid = options.valGridLine ?? {};
  return `<c:valAx>  <c:axId val="${VALUE_AXES[pair]}"/>  <c:scaling><c:orientation val="${options.valAxisOrientation ?? 'minMax'}"/>` +
    limitsXml(options.valAxisMinVal, options.valAxisMaxVal) +
    `  </c:scaling>  <c:delete val="${options.valAxisHidden ? 1 : 0}"/>  <c:axPos val="${pair ? 'r' : column ? 'l' : 'b'}"/>` +
    (grid.style === 'none' ? '' : `<c:majorGridlines> <c:spPr>  <a:ln w="${Math.round((grid.size ?? 1) * 12700)}" cap="flat">  ${solid(grid.color ?? '888888')}   <a:prstDash val="solid"/><a:round/>  </a:ln> </c:spPr></c:majorGridlines>`) +
    (options.showValAxisTitle ? titleXml({text: options.valAxisTitle || 'Axis Title', color: options.valAxisTitleColor, font: options.valAxisTitleFontFace, size: options.valAxisTitleFontSize}) : '') +
    `<c:numFmt formatCode="${escape(options.valAxisLabelFormatCode) || 'General'}" sourceLinked="0"/>${indent}<c:majorTickMark val="${scatter ? 'none' : options.valAxisMajorTickMark ?? 'out'}"/>${indent}<c:minorTickMark val="none"/>` +
    `${indent}<c:tickLblPos val="${scatter ? 'nextTo' : options.valAxisLabelPos ?? (column ? 'nextTo' : 'low')}"/>` +
    ` <c:spPr>   ${axisLine(options.valAxisLineColor)}     <a:prstDash val="solid"/>     <a:round/>   </a:ln> </c:spPr>` +
    ' <c:txPr>  <a:bodyPr/>  <a:lstStyle/>  <a:p>    <a:pPr>' +
    `      <a:defRPr sz="${hundredths(options.valAxisLabelFontSize ?? 12)}" b="0" i="0" u="none" strike="noStrike">        ${solid(options.valAxisLabelColor ?? '000000')}` +
    `        <a:latin typeface="${face}"/>        <a:ea typeface="${face}"/>      </a:defRPr>    </a:pPr>  <a:endParaRPr lang="en-US"/>  </a:p> </c:txPr>` +
    ` <c:crossAx val="${CATEGORY_AXES[pair]}"/> <c:crosses val="${options.catAxisCrossesAt ?? (pair ? 'max' : 'autoZero')}"/> <c:crossBetween val="${scatter ? 'midCat' : 'between'}"/>` +
    (options.valAxisMajorUnit === undefined ? '' : ` <c:majorUnit val="${options.valAxisMajorUnit}"/>`) + '</c:valAx>';
}

function legendXml(options) {
  const face = options.legendFontFace && escape(options.legendFontFace);
  const styled = options.legendColor || face || options.legendFontSize;
  return `<c:legend><c:legendPos val="${options.legendPos ?? 'r'}"/><c:overlay val="0"/>` +
    (styled ? '<c:txPr>  <a:bodyPr/>  <a:lstStyle/>  <a:p>    <a:pPr>' +
      (options.legendFontSize ? `<a:defRPr sz="${hundredths(options.legendFontSize)}">` : '<a:defRPr>') + (options.legendColor ? solid(options.legendColor) : '') +
      (face ? `<a:latin typeface="${face}"/><a:ea    typeface="${face}"/><a:cs    typeface="${face}"/>` : '') +
      '      </a:defRPr>    </a:pPr>    <a:endParaRPr lang="en-US"/>  </a:p></c:txPr>' : '') + '</c:legend>';
}

// A chart or axis title (c:title): one paragraph with one run.
function titleXml({text: content, color, font, size: points, bold = false, align}) {
  const attributes = `${points ? `sz="${hundredths(points)}"` : ''} b="${bold ? 1 : 0}" i="0" u="none" strike="noStrike"`;
  const face = escape(font) || 'Arial';
  const run = `
              ${solid(color ?? '000000')}
              <a:latin typeface="${face}"/>
              <a:ea typeface="${face}"/>
            `;
  return `<c:title>
      <c:tx>
        <c:rich>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p>
            ${align === 'left' || align === 'right' ? `<a:pPr algn="${align[0]}">` : '<a:pPr>'}
            <a:defRPr ${attributes}>${run}</a:defRPr>
          </a:pPr>
          <a:r>
            <a:rPr ${attributes}>${run}</a:rPr>
            <a:t>${escape(content)}</a:t>
          </a:r>
        </a:p>
        </c:rich>
      </c:tx>
      <c:layout/>
      <c:overlay val="0"/>
    </c:title>`;
}
