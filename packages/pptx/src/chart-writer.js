// OPF's own writer for classic chart parts (c:chartSpace) and, with chart-workbook-writer.js, their embedded workbooks. It replaces the
// output of the vendored PptxGenJS fork one chart family at a time: the fork still places the chart frame and writes a stand-in part,
// and `attachOwnChart` puts this writer's part and workbook in its place before any other rewrite of the package.
//
// Covered today: one column, bar, line or area chart (clustered or standard, stacked, 100% stacked) with one level of categories. `chartWriterPlan` names the
// reason a chart is not covered; a chart is never written half by one writer and half by the other, and test/chart-writer.mjs and
// scripts/compare-chart-writer.mjs report every chart the fork still writes.
//
// The parts are byte-identical to the fork's (pptxgenjs-plus 4.3.4, MIT, vendor/pptxgenjs/LICENSE), its white space included, so the
// change of writer changes no exported file and every later rewrite in index.js finds the text it expects. One difference is a correction:
// the fork left a blank category name out of the workbook's strings, so the last category pointed at a string that did not exist and
// PowerPoint could not open the workbook (Edit Data).
import {strToU8, zipSync} from 'fflate';
import {chartWorkbookParts, columnName} from './chart-workbook-writer.js';
import {escapeChartText as escape} from './chart-text.js';

/**
 * Internal option of toPptx for the comparison tools, not public API: `{mode: 'own' | 'vendor', report(event)}`. `vendor` leaves every
 * chart to the fork; `report` receives one `{chart, covered, reason}` per classic chart.
 */
export const CHART_WRITER = Symbol.for('@openpresentation/opf-pptx/chart-writer');

const CATEGORY_AXIS = '2094734554', VALUE_AXIS = '2094734552';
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
  // The fork writes the frame; its name and box are not in the chart part.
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
  valAxisHidden: flag, valAxisLabelFormatCode: text, valAxisMinVal: number, valAxisMaxVal: number, valAxisMajorUnit: size,
};

// The fork's name of each chart type written here: the c:barChart, c:lineChart or c:areaChart element.
const FAMILIES = ['bar', 'line', 'area'];

/**
 * What the writer needs to write one chart, or why it does not: `{plan}` or `{reason}`. Takes the arguments of the fork's `addChart`
 * and copies the data, because the fork rewrites the series it is given.
 */
export function chartWriterPlan(type, data, options) {
  if (Array.isArray(type)) return {reason: 'several chart types'};
  if (!FAMILIES.includes(type)) return {reason: `chart type ${type}`};
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined) continue;
    if (!Object.hasOwn(OPTIONS, key)) return {reason: `option ${key}`};
    if (!OPTIONS[key](value)) return {reason: `value of option ${key}`};
  }
  if (!options.chartColors || (type === 'bar' && (options.barDir === undefined || options.barGapWidthPct === undefined))) return {reason: 'missing options'};
  if (type === 'bar' ? options.barGrouping === 'standard' : options.barGrouping === 'clustered' || (options.barDir ?? 'col') !== 'col') return {reason: 'bar options of another chart type'};
  if (!data.length) return {reason: 'no series'};
  // The fork picks a random marker color for a line series past the palette.
  if (type === 'line' && data.length > options.chartColors.length) return {reason: 'more line series than colors'};
  const series = [];
  for (const entry of data) {
    const extra = Object.keys(entry).find(key => entry[key] !== undefined && !['name', 'labels', 'values'].includes(key));
    if (extra) return {reason: `series ${extra}`};
    if (!Array.isArray(entry.labels) || !entry.labels.length) return {reason: 'no categories'};
    if (entry.labels.some(Array.isArray)) return {reason: 'several category levels'};
    if (entry.labels.some(label => typeof label !== 'string')) return {reason: 'category that is no text'};
    if (entry.labels.length !== data[0].labels.length) return {reason: 'series of different lengths'};
    series.push({name: entry.name, labels: [...entry.labels], values: [...entry.values ?? []]});
  }
  return {plan: {type, series, options: {...options}}};
}

/** Puts the chart part and workbook of `plan` in place of the fork's in the package `entries` (part name -> bytes). */
export function attachOwnChart(entries, chartPart, plan, {mtime} = {}) {
  const relationships = entries[chartPart.replace(/([^/]+)$/, '_rels/$1.rels')];
  const workbook = relationships && /Target="\.\.\/embeddings\/([^"/]+\.xlsx)"/.exec(new TextDecoder().decode(relationships))?.[1];
  if (!workbook || !entries[`ppt/embeddings/${workbook}`]) throw new Error(`The chart part ${chartPart} has no embedded workbook.`);
  entries[chartPart] = strToU8(categoryChartXml(plan));
  const parts = Object.fromEntries(Object.entries(chartWorkbookParts(plan.series)).map(([path, xml]) => [path, strToU8(xml)]));
  entries[`ppt/embeddings/${workbook}`] = zipSync(parts, {level: 0, ...(mtime ? {mtime} : {})});
}

const solid = color => `<a:solidFill><a:srgbClr val="${color.toUpperCase()}"/></a:solidFill>`;
const hundredths = points => Math.round(points * 100);

/** The chart part of a covered chart. */
export function categoryChartXml({type, series, options}) {
  const column = options.barDir !== 'bar';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<c:date1904 val="0"/><c:roundedCorners val="0"/><c:chart>' +
    (options.showTitle ? `${titleXml({text: options.title || 'Chart Title', color: options.titleColor, font: options.titleFontFace, size: options.titleFontSize ?? 18, bold: options.titleBold, align: options.titleAlign})}<c:autoTitleDeleted val="0"/>` : '<c:autoTitleDeleted val="1"/>') +
    '<c:plotArea><c:layout/>' +
    groupXml(type, series, options) +
    categoryAxisXml(options, column) +
    valueAxisXml(options, column) +
    '  <c:spPr><a:noFill/><a:ln><a:noFill/></a:ln>    <a:effectLst/>  </c:spPr></c:plotArea>' +
    (options.showLegend ? legendXml(options) : '') +
    `  <c:plotVisOnly val="1"/>  <c:dispBlanksAs val="${options.displayBlanksAs ?? 'span'}"/></c:chart>` +
    '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln>  <a:effectLst/></c:spPr>' +
    '<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>';
}

// c:barChart, c:lineChart or c:areaChart: the series, the group's data labels (hidden: chart-options.js writes the ones a chart shows)
// and what the type adds. A line chart has no c:grouping here; chart-types.js writes it.
function groupXml(type, series, options) {
  const grouping = options.barGrouping ?? (type === 'bar' ? 'clustered' : 'standard');
  return `<c:${type}Chart>` + (type === 'bar' ? `<c:barDir val="${options.barDir}"/>` : '') + (type === 'line' ? '' : `<c:grouping val="${grouping}"/>`) + '<c:varyColors val="0"/>' +
    series.map((entry, index) => seriesXml(type, entry, index, series.length, options)).join('') +
    '  <c:dLbls>    <c:numFmt formatCode="#,##0" sourceLinked="0"/>    <c:txPr>      <a:bodyPr/>      <a:lstStyle/>      <a:p><a:pPr>' +
    `        <a:defRPr b="0" i="0" strike="noStrike" sz="${hundredths(options.dataLabelFontSize ?? 12)}" u="none">` +
    `          ${solid(options.dataLabelColor ?? '000000')}          <a:latin typeface="Arial"/>        </a:defRPr>      </a:pPr></a:p>    </c:txPr>` +
    ['LegendKey', 'Val', 'CatName', 'SerName', 'Percent', 'BubbleSize', 'LeaderLines'].map(name => `    <c:show${name} val="0"/>`).join('') +
    '  </c:dLbls>' + (type === 'bar' ? `  <c:gapWidth val="${options.barGapWidthPct}"/>  <c:overlap val="${grouping === 'clustered' ? 0 : 100}"/>` : type === 'line' ? '  <c:marker val="1"/>' : '') +
    `<c:axId val="${CATEGORY_AXIS}"/><c:axId val="${VALUE_AXIS}"/></c:${type}Chart>`;
}

function seriesXml(type, {name, labels, values}, index, count, options) {
  const colors = options.chartColors, color = solid(colors[index % colors.length]), column = columnName(index + 2), last = labels.length + 1;
  return `<c:ser>  <c:idx val="${index}"/><c:order val="${index}"/>` +
    `  <c:tx>    <c:strRef>      <c:f>Sheet1!$${column}$1</c:f>      <c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${escape(name)}</c:v></c:pt></c:strCache>    </c:strRef>  </c:tx>` +
    `  <c:spPr>${color}${type === 'line' ? `<a:ln w="25400" cap="flat">${color}<a:prstDash val="solid"/><a:round/></a:ln>` : ''}<a:effectLst/>  </c:spPr>  <c:invertIfNegative val="0"/>` +
    '<c:dLbls><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>' +
    `<a:defRPr b="0" i="0" strike="noStrike" sz="${hundredths(options.dataLabelFontSize ?? 12)}" u="none">${solid(options.dataLabelColor ?? '000000')}<a:latin typeface="Arial"/></a:defRPr></a:pPr></a:p></c:txPr>` +
    ['LegendKey', 'Val', 'CatName', 'SerName', 'Percent', 'BubbleSize', 'LeaderLines'].map(flagName => `<c:show${flagName} val="0"/>`).join('') + '</c:dLbls>' +
    (type === 'line' ? `<c:marker>  <c:symbol val="${options.lineDataSymbol ?? 'circle'}"/><c:size val="6"/>  <c:spPr>    ${color}    <a:ln w="9525" cap="flat">${color}<a:prstDash val="solid"/><a:round/></a:ln>    <a:effectLst/>  </c:spPr></c:marker>` : '') +
    // A lone bar series with several colors is colored by category: one c:dPt per bar, in palette order.
    (type === 'bar' && count === 1 && colors.length > 1 ? values.map((_, point) => `  <c:dPt>    <c:idx val="${point}"/>      <c:invertIfNegative val="0"/>    <c:bubble3D val="0"/>    <c:spPr>${solid(colors[point % colors.length])}<a:effectLst/>    </c:spPr>  </c:dPt>`).join('') : '') +
    `<c:cat>  <c:strRef>    <c:f>Sheet1!$A$2:$A$${last}</c:f>    <c:strCache>      <c:ptCount val="${labels.length}"/>` +
    `${labels.map((label, point) => `<c:pt idx="${point}"><c:v>${escape(label)}</c:v></c:pt>`).join('')}    </c:strCache>  </c:strRef></c:cat>` +
    `<c:val>  <c:numRef><c:f>Sheet1!$${column}$2:$${column}$${last}</c:f>    <c:numCache>      <c:formatCode>General</c:formatCode>      <c:ptCount val="${labels.length}"/>` +
    // A gap is an empty point here; omitEmptyNumberPoints drops it from the finished part.
    `${values.map((value, point) => `<c:pt idx="${point}"><c:v>${value || value === 0 ? value : ''}</c:v></c:pt>`).join('')}    </c:numCache>  </c:numRef></c:val>${type === 'line' ? '<c:smooth val="0"/>' : ''}</c:ser>`;
}

// A solid axis line, one point wide.
const axisLine = color => `<a:ln w="12700" cap="flat"><a:solidFill><a:srgbClr val="${(color ?? '888888').toUpperCase()}"/></a:solidFill>`;

function categoryAxisXml(options, column) {
  const face = escape(options.catAxisLabelFontFace) || 'Arial';
  return `<c:catAx>  <c:axId val="${CATEGORY_AXIS}"/>  <c:scaling><c:orientation val="${options.catAxisOrientation ?? 'minMax'}"/></c:scaling>` +
    `  <c:delete val="0"/>  <c:axPos val="${column ? 'b' : 'l'}"/>` +
    (options.showCatAxisTitle ? titleXml({text: options.catAxisTitle || 'Axis Title', color: options.catAxisTitleColor, font: options.catAxisTitleFontFace, size: options.catAxisTitleFontSize}) : '') +
    `  <c:numFmt formatCode="General" sourceLinked="0"/>  <c:majorTickMark val="${options.catAxisMajorTickMark ?? 'out'}"/>  <c:minorTickMark val="none"/>` +
    `  <c:tickLblPos val="${options.catAxisLabelPos ?? (column ? 'low' : 'nextTo')}"/>` +
    `  <c:spPr>    ${axisLine(options.catAxisLineColor)}      <a:prstDash val="solid"/>      <a:round/>    </a:ln>  </c:spPr>` +
    '  <c:txPr><a:bodyPr/>    <a:lstStyle/>    <a:p>    <a:pPr>' +
    `      <a:defRPr sz="${hundredths(options.catAxisLabelFontSize ?? 12)}" b="0" i="0" u="none" strike="noStrike">      ${solid(options.catAxisLabelColor ?? '000000')}` +
    `      <a:latin typeface="${face}"/>      <a:ea typeface="${face}"/>   </a:defRPr>  </a:pPr>  <a:endParaRPr lang="en-US"/>  </a:p> </c:txPr>` +
    ` <c:crossAx val="${VALUE_AXIS}"/> <c:crosses val="autoZero"/> <c:auto val="1"/> <c:lblAlgn val="ctr"/> <c:noMultiLvlLbl val="1"/></c:catAx>`;
}

function valueAxisXml(options, column) {
  const face = escape(options.valAxisLabelFontFace) || 'Arial', grid = options.valGridLine ?? {};
  return `<c:valAx>  <c:axId val="${VALUE_AXIS}"/>  <c:scaling><c:orientation val="${options.valAxisOrientation ?? 'minMax'}"/>` +
    (options.valAxisMaxVal === undefined ? '' : `<c:max val="${options.valAxisMaxVal}"/>`) + (options.valAxisMinVal === undefined ? '' : `<c:min val="${options.valAxisMinVal}"/>`) +
    `  </c:scaling>  <c:delete val="${options.valAxisHidden ? 1 : 0}"/>  <c:axPos val="${column ? 'l' : 'b'}"/>` +
    (grid.style === 'none' ? '' : `<c:majorGridlines> <c:spPr>  <a:ln w="${Math.round((grid.size ?? 1) * 12700)}" cap="flat">  ${solid(grid.color ?? '888888')}   <a:prstDash val="solid"/><a:round/>  </a:ln> </c:spPr></c:majorGridlines>`) +
    (options.showValAxisTitle ? titleXml({text: options.valAxisTitle || 'Axis Title', color: options.valAxisTitleColor, font: options.valAxisTitleFontFace, size: options.valAxisTitleFontSize}) : '') +
    `<c:numFmt formatCode="${escape(options.valAxisLabelFormatCode) || 'General'}" sourceLinked="0"/> <c:majorTickMark val="${options.valAxisMajorTickMark ?? 'out'}"/> <c:minorTickMark val="none"/>` +
    ` <c:tickLblPos val="${options.valAxisLabelPos ?? (column ? 'nextTo' : 'low')}"/>` +
    ` <c:spPr>   ${axisLine(options.valAxisLineColor)}     <a:prstDash val="solid"/>     <a:round/>   </a:ln> </c:spPr>` +
    ' <c:txPr>  <a:bodyPr/>  <a:lstStyle/>  <a:p>    <a:pPr>' +
    `      <a:defRPr sz="${hundredths(options.valAxisLabelFontSize ?? 12)}" b="0" i="0" u="none" strike="noStrike">        ${solid(options.valAxisLabelColor ?? '000000')}` +
    `        <a:latin typeface="${face}"/>        <a:ea typeface="${face}"/>      </a:defRPr>    </a:pPr>  <a:endParaRPr lang="en-US"/>  </a:p> </c:txPr>` +
    ` <c:crossAx val="${CATEGORY_AXIS}"/> <c:crosses val="${options.catAxisCrossesAt ?? 'autoZero'}"/> <c:crossBetween val="between"/>` +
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
