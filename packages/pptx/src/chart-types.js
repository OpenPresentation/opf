// OPF chart type ids -> native PowerPoint chart constructs (FF-22).
//
// The core catalog keeps one chart type per native construct
// OPF supports (packages/gallery/catalog/chart-types, OpenPresentation/opf#121). The mapping is carried
// here so the exporter stays self-contained. Every id maps to the exact Office construct (OPF 0.15: chart.type is a
// schema enum, so there is no other id).
import {applyXyConstruct} from './chart-xy.js';

const category = (pptx, extra = {}) => ({ family: 'category', pptx, ...extra });

export const CHART_TYPES = Object.freeze({
  column: category('bar', { barDir: 'col', grouping: 'clustered' }),
  'stacked-column': category('bar', { barDir: 'col', grouping: 'stacked' }),
  '100pct-stacked-column': category('bar', { barDir: 'col', grouping: 'percentStacked' }),
  bar: category('bar', { barDir: 'bar', grouping: 'clustered' }),
  'stacked-bar': category('bar', { barDir: 'bar', grouping: 'stacked' }),
  '100pct-stacked-bar': category('bar', { barDir: 'bar', grouping: 'percentStacked' }),
  line: category('line', { grouping: 'standard', markers: false }),
  'line-with-markers': category('line', { grouping: 'standard', markers: true }),
  'stacked-line': category('line', { grouping: 'stacked', markers: false }),
  'stacked-line-with-markers': category('line', { grouping: 'stacked', markers: true }),
  '100pct-stacked-line': category('line', { grouping: 'percentStacked', markers: false }),
  '100pct-stacked-line-with-markers': category('line', { grouping: 'percentStacked', markers: true }),
  area: category('area', { grouping: 'standard' }),
  'stacked-area': category('area', { grouping: 'stacked' }),
  '100pct-stacked-area': category('area', { grouping: 'percentStacked' }),
  pie: { family: 'circular', pptx: 'pie' },
  doughnut: { family: 'circular', pptx: 'doughnut' },
  scatter: { family: 'xy', pptx: 'scatter' },
  // 0.38: a connected scatter (c:scatterStyle lineMarker: the points joined in row order by a 2 pt round line, with or without the
  // chart designer's 12 pt circles) and a bubble chart (c:bubbleChart, its bubble size column in the workbook, src/chart-xy.js). Both
  // are written as scatter data (an X column and Y series) until the part is generated.
  'scatter-straight-lines': { family: 'xy', pptx: 'scatter', lines: true, markers: false },
  'scatter-straight-lines-with-markers': { family: 'xy', pptx: 'scatter', lines: true, markers: true },
  bubble: { family: 'xy', pptx: 'scatter', bubble: true },
  radar: category('radar', { radarStyle: 'standard', markers: false }),
  'radar-with-markers': category('radar', { radarStyle: 'marker', markers: true }),
  'filled-radar': category('radar', { radarStyle: 'filled', markers: false }),
  // 0.38: open-high-low-close candlesticks. Written as a line chart of the four series and rewritten into a c:stockChart with
  // high-low lines and up/down bars (src/chart-stock.js).
  stock: category('line', { grouping: 'standard', markers: false, stock: true }),
  // FA-15: clustered columns (a c:barChart on the primary axes) with line series with markers (a c:lineChart per value axis;
  // the secondary one crosses at the right on a deleted second c:catAx). Core's resolveChartData says which series is which.
  combo: { family: 'combo', pptx: 'bar', barDir: 'col', grouping: 'clustered', markers: true },
  // FR-07: a bullet chart is a clustered horizontal c:barChart of its measure (gap width 200), with its bands as a stacked c:barChart on
  // deleted secondary axes and its target as a c:scatterChart with Y error bars (src/chart-bands.js).
  bullet: category('bar', { barDir: 'bar', grouping: 'clustered', bullet: true }),
  // OPF 0.40: a pictogram chart is a clustered horizontal c:barChart whose bars are filled with a stacked picture of the icon
  // (src/chart-pictogram.js).
  pictogram: category('bar', { barDir: 'bar', grouping: 'clustered', pictogram: true }),
  // OPF 0.40: a radial bar chart is generated as clustered bars and written as the rings of a c:doughnutChart (src/chart-radial.js).
  'radial-bar': category('bar', { barDir: 'bar', grouping: 'clustered', radial: true }),
  // Office 2016 chartex constructs (cx:chartSpace, one cx:series per plot,
  // named by layoutId). `requires` is the markup-compatibility namespace the
  // slide's mc:Choice names, so older readers take the classic fallback.
  // `series` is the number of value columns the construct plots.
  treemap: chartex('treemap', { requires: 'cx1', dimension: 'size', series: 1 }),
  // 0.38: concentric rings of a hierarchy: the category column and mapping.levels as the levels of one cx:strDim (src/chartex.js).
  sunburst: chartex('sunburst', { requires: 'cx1', dimension: 'size', series: 1, levels: true }),
  histogram: chartex('clusteredColumn', { requires: 'cx1', binning: true, series: 1, axes: true }),
  pareto: chartex('paretoLine', { requires: 'cx1', binning: true, owner: 'clusteredColumn', series: 1, axes: true }),
  'box-and-whisker': chartex('boxWhisker', { requires: 'cx1', series: Infinity, axes: true }),
  waterfall: chartex('waterfall', { requires: 'cx1', series: 1, axes: true }),
  funnel: chartex('funnel', { requires: 'cx2', series: 1, axes: true }),
  // Native check 2026-09-30: PowerPoint accepts the regionMap part only when the choice requires cx4 (2016/5/10, the
  // region-map extension namespace; cx5 and cx8 fall back), reports ChartType 140, and then draws nothing without a
  // populated cx:geoCache ("There was a problem getting the information for your map chart"), so the map stays on the
  // clustered column fallback in 'auto' mode and is written only with `chartex: 'native'`.
  world: chartex('regionMap', { requires: 'cx4', dimension: 'colorVal', series: 1, unconfirmed: true }),
});

function chartex(layoutId, extra) {
  return { family: 'chartex', layoutId, dimension: 'val', ...extra };
}

// The classic construct written as the mc:Fallback of every chartex chart, so a
// reader without chartex support shows a clustered column chart of the same
// workbook data.
export const CHARTEX_FALLBACK = CHART_TYPES.column;

// Markup-compatibility namespaces for `requires` (MS-ODRAWXML chartex
// versions). PowerPoint 2016 and later understand all of them.
export const CHARTEX_NAMESPACES = Object.freeze({
  cx: 'http://schemas.microsoft.com/office/drawing/2014/chartex',
  cx1: 'http://schemas.microsoft.com/office/drawing/2015/9/8/chartex',
  cx2: 'http://schemas.microsoft.com/office/drawing/2015/10/21/chartex',
  cx3: 'http://schemas.microsoft.com/office/drawing/2016/5/9/chartex',
  cx4: 'http://schemas.microsoft.com/office/drawing/2016/5/10/chartex',
  cx5: 'http://schemas.microsoft.com/office/drawing/2016/5/11/chartex',
});

// cx:series layoutIds of a chartex part (an owned paretoLine marks the Office
// Pareto chart) -> kept OPF id, for import; null for unknown layouts.
export function chartTypeFromChartex(layoutIds) {
  const ids = new Set(layoutIds);
  if (ids.has('paretoLine')) return 'pareto';
  for (const [id, spec] of Object.entries(CHART_TYPES)) if (spec.family === 'chartex' && ids.has(spec.layoutId)) return id;
  return null;
}

// Resolve an OPF chart type id to {id, spec}. `chart.type` is a schema enum in OPF 0.15 (core CHART_TYPES), so every
// validated document names one of these; an id outside the table (a caller that skipped validation) resolves to
// {id: null, spec: undefined}.
export function resolveChartType(type) {
  const id = String(type ?? '').trim();
  return Object.hasOwn(CHART_TYPES, id) ? { id, spec: CHART_TYPES[id] } : { id: null, spec: undefined };
}

// Native construct -> kept OPF id, for import. `node` is the parsed chart-type
// element (fast-xml-parser, attributes as plain keys).
export function chartTypeFromNative(element, node) {
  const attr = (name) => node?.[`c:${name}`]?.val;
  const series = asArray(node?.['c:ser']);
  const markers = !series.length || series.some((ser) => ser?.['c:marker']?.['c:symbol']?.val !== 'none');
  const grouping = attr('grouping') ?? 'standard';
  const stacked = grouping === 'stacked' || grouping === 'percentStacked';
  const percent = grouping === 'percentStacked';
  switch (element) {
    case 'barChart':
    case 'bar3DChart': {
      const direction = attr('barDir') === 'bar' ? 'bar' : 'column';
      if (percent) return `100pct-stacked-${direction}`;
      if (stacked) return `stacked-${direction}`;
      return direction;
    }
    case 'lineChart':
    case 'line3DChart':
      if (percent) return markers ? '100pct-stacked-line-with-markers' : '100pct-stacked-line';
      if (stacked) return markers ? 'stacked-line-with-markers' : 'stacked-line';
      return markers ? 'line-with-markers' : 'line';
    case 'areaChart':
    case 'area3DChart':
      return percent ? '100pct-stacked-area' : stacked ? 'stacked-area' : 'area';
    case 'pieChart':
    case 'pie3DChart':
    case 'ofPieChart':
      return 'pie';
    case 'doughnutChart':
      return 'doughnut';
    case 'scatterChart': {
      // 0.38: a scatter whose points are joined (c:scatterStyle line or lineMarker, with a visible series line) is a connected scatter;
      // a style that joins nothing (a:ln noFill, as the package writer writes a plain scatter) stays a scatter.
      const style = attr('scatterStyle');
      // opf#2046: a smooth line joins its points too, also where the series states no line of its own (PowerPoint draws its default one).
      const joined = series.some((ser) => {
        const line = ser?.['c:spPr']?.['a:ln'];
        if (line?.['a:noFill'] !== undefined) return false;
        if (style === 'smooth' || style === 'smoothMarker') return true;
        return (style === 'line' || style === 'lineMarker') && (line !== undefined || ['1', 'true', 1].includes(ser?.['c:smooth']?.val));
      });
      if (!joined) return 'scatter';
      return markers ? 'scatter-straight-lines-with-markers' : 'scatter-straight-lines';
    }
    case 'bubbleChart':
      return 'bubble';
    // 0.38: open-high-low-close candlesticks (four series; any other stock chart is read as lines, src/chart-foreign.js).
    case 'stockChart':
      return 'stock';
    case 'radarChart': {
      const style = attr('radarStyle');
      if (style === 'filled') return 'filled-radar';
      if (style === 'marker' && markers) return 'radar-with-markers';
      return 'radar';
    }
    default:
      return null;
  }
}

/**
 * A combo chart in a parsed c:plotArea: exactly one clustered, standard or stacked (OPF 0.40, bars.arrange) column c:barChart and one or two standard
 * c:lineChart groups, and no other chart group. Returns {bar, lines: [{node, secondary}]} (a line group is secondary when it
 * plots against an axis the column group does not use) or null for any other plot area.
 */
export function comboFromNative(plotArea) {
  if (!plotArea) return null;
  const bars = asArray(plotArea['c:barChart']);
  const lines = asArray(plotArea['c:lineChart']);
  if (bars.length !== 1 || lines.length < 1 || lines.length > 2) return null;
  if (NATIVE_CHART_ELEMENTS.some((element) => element !== 'barChart' && element !== 'lineChart' && plotArea[`c:${element}`] !== undefined)) return null;
  const [bar] = bars;
  if ((bar['c:barDir']?.val ?? 'col') !== 'col' || !['clustered', 'standard', 'stacked'].includes(bar['c:grouping']?.val ?? 'clustered')) return null;
  if (lines.some((line) => !['standard', undefined].includes(line['c:grouping']?.val))) return null;
  const axes = (node) => asArray(node['c:axId']).map((axis) => String(axis?.val));
  const primary = axes(bar);
  return { bar, lines: lines.map((node) => ({ node, secondary: axes(node).some((id) => !primary.includes(id)) })) };
}

export const NATIVE_CHART_ELEMENTS = Object.freeze([
  'barChart', 'bar3DChart', 'lineChart', 'line3DChart', 'pieChart', 'pie3DChart', 'ofPieChart',
  'doughnutChart', 'areaChart', 'area3DChart', 'scatterChart', 'radarChart', 'bubbleChart', 'stockChart',
]);

function asArray(value) {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

// The package writer omits or cannot express parts of these constructs. Rewrite only
// the generated chart-type element so the part states the exact grouping.
export function applyChartConstruct(xml, spec, {bubbleScale} = {}) {
  if (spec?.family === 'combo') return applyComboConstruct(xml);
  // ScatterWithMarkers: the core catalog records scatterStyle "marker" (markers, no connecting line). The package writer writes lineMarker and relies on the series line being noFill.
  // 0.38: a connected scatter keeps lineMarker with its line, a bubble chart gets its scale (src/chart-xy.js).
  if (spec?.family === 'xy') return applyXyConstruct(xml, spec, bubbleScale);
  if (!spec || spec.family !== 'category') return xml;
  const element = { bar: 'barChart', line: 'lineChart', area: 'areaChart', radar: 'radarChart' }[spec.pptx];
  if (!element || element === 'radarChart') return xml;
  const open = `<c:${element}>`;
  const start = xml.indexOf(open);
  if (start < 0) return xml;
  const end = xml.indexOf(`</c:${element}>`, start);
  let body = xml.slice(start + open.length, end);
  const grouping = `<c:grouping val="${spec.grouping}"/>`;
  if (element === 'barChart') {
    body = body.replace(/<c:grouping val="[^"]*"\/>/, grouping);
  } else {
    body = grouping + body.replace(/<c:grouping val="[^"]*"\/>/g, '');
    // CT_LineSer/CT_AreaSer have no invertIfNegative (bar series only).
    body = body.replace(/<c:invertIfNegative val="[^"]*"\/>/g, '');
  }
  if (spec.grouping === 'stacked' || spec.grouping === 'percentStacked') {
    body = body.replace(/<c:overlap val="[^"]*"\/>/, '<c:overlap val="100"/>');
  }
  return xml.slice(0, start) + open + body + xml.slice(end);
}

// FA-15: the package writer writes each c:lineChart of a multi-type chart without the c:grouping CT_LineChart requires, gives its series
// the bar-only c:invertIfNegative, and writes c:dLbls before c:marker (CT_LineSer orders marker, dPt, dLbls). Rewrite every line
// group of a combo chart into schema order; the c:barChart already states barDir and grouping.
export function applyComboConstruct(xml) {
  return xml.replace(/<c:lineChart>([\s\S]*?)<\/c:lineChart>/g, (_, body) => {
    let next = `<c:grouping val="standard"/>${body.replace(/<c:grouping val="[^"]*"\/>/g, '')}`;
    next = next.replace(/<c:invertIfNegative val="[^"]*"\/>/g, '');
    next = next.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (ser) => {
      const marker = /<c:marker>[\s\S]*?<\/c:marker>/.exec(ser)?.[0];
      const labels = /<c:dLbls>[\s\S]*?<\/c:dLbls>/.exec(ser);
      if (!marker || !labels || ser.indexOf(marker) < labels.index) return ser;
      const without = ser.replace(marker, '');
      return without.replace(/<c:dLbls>/, `${marker}<c:dLbls>`);
    });
    return `<c:lineChart>${next}</c:lineChart>`;
  });
}
