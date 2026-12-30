// opf#2046: PowerPoint charts OPF has no type or option for. The import takes the nearest chart, keeps every number and says what changed.
//
// `nearestPlot` turns the groups OPF cannot draw into the group that shows the same numbers: a stock chart that is not the four series
// open, high, low and close, and a surface, become lines. `foreignChartNotes` names what the chart had and the imported one does not.
import {NATIVE_CHART_ELEMENTS} from './chart-types.js';

const asArray = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const on = node => node !== undefined && !['0', 'false', 0, false].includes(node?.val);
const SURFACES = ['surfaceChart', 'surface3DChart'];
const FLAT = {bar3DChart: 'A 3-D bar or column', line3DChart: 'A 3-D line', pie3DChart: 'A 3-D pie', area3DChart: 'A 3-D area'};
const groupsOf = plot => Object.entries(plot).filter(([name]) => /^c:\w+Chart$/.test(name)).flatMap(([name, nodes]) => asArray(nodes).map(node => ({element: name.slice(2), node})));

/** A line group of the same series. They lose their own paint: a stock chart hides its lines (a:ln noFill) and a surface has none. */
function asLines(node) {
  return {
    'c:grouping': {val: 'standard'},
    'c:ser': asArray(node['c:ser']).map(({'c:spPr': _paint, 'c:marker': _marker, ...ser}) => ({...ser, 'c:marker': {'c:symbol': {val: 'none'}}})),
    ...(node['c:dLbls'] === undefined ? {} : {'c:dLbls': node['c:dLbls']}),
    // A surface's third axis names its series; lines name them in the legend.
    'c:axId': asArray(node['c:axId']).slice(0, 2),
  };
}

/** The parsed chart part with its plot area drawn by groups OPF has, and the notes that say so. The input is not changed. */
export function nearestPlot(doc) {
  const space = doc['c:chartSpace'], plot = space?.['c:chart']?.['c:plotArea'], notes = [];
  if (!plot) return {doc, notes};
  const next = {...plot}, lines = [];
  const stocks = asArray(plot['c:stockChart']), others = groupsOf(plot).length - stocks.length;
  if (stocks.length && (others > 0 || stocks.length > 1 || asArray(stocks[0]['c:ser']).length !== 4)) {
    delete next['c:stockChart'];
    lines.push(...stocks.map(asLines));
    notes.push({option: 'type', message: others > 0
      ? "OPF's stock chart has no volume columns, so the chart imports as columns with its prices as lines. Every value is kept."
      : "OPF's stock chart needs an open, high, low and close price, so this one imports as a line chart. Every value is kept."});
  }
  for (const element of SURFACES) {
    const surfaces = asArray(plot[`c:${element}`]);
    if (!surfaces.length) continue;
    delete next[`c:${element}`];
    lines.push(...surfaces.map(asLines));
    notes.push({option: 'type', message: 'OPF has no surface or contour chart, so it imports as a line chart with one line per series. Every value is kept.'});
  }
  if (!lines.length) return {doc, notes};
  const all = [...asArray(plot['c:lineChart']), ...lines];
  next['c:lineChart'] = all.length === 1 ? all[0] : all;
  return {doc: {...doc, 'c:chartSpace': {...space, 'c:chart': {...space['c:chart'], 'c:plotArea': next}}}, notes};
}

/** What the plot area has that the imported chart does not show. `read` holds the series the import read. */
export function foreignChartNotes(plot, read) {
  const notes = [], note = (option, message) => notes.push({option, message});
  const groups = groupsOf(plot), series = groups.flatMap(({node}) => asArray(node['c:ser']));
  const has = element => groups.some(group => group.element === element);
  for (const [element, name] of Object.entries(FLAT)) if (has(element)) note('type', `${name} chart imports as the flat chart of the same values.`);
  if (groups.some(({element, node}) => element === 'bubbleChart' && (on(node['c:bubble3D']) || asArray(node['c:ser']).some(ser => on(ser['c:bubble3D']))))) note('type', 'The 3-D bubbles import as flat bubbles.');
  if (has('ofPieChart')) note('type', 'A pie with a second pie or bar imports as one pie with every slice.');
  if (groups.some(({element, node}) => /^line/.test(element) && node['c:grouping']?.val === 'percentStacked')) note('type', 'OPF has no 100% stacked line chart, so it imports as a stacked line chart: its lines add up the values instead of showing shares of 100%.');
  if (groups.some(({element, node}) => element === 'scatterChart' && asArray(node['c:ser']).some(ser => smoothScatterSeries(node, ser)))) note('type', 'The smooth lines of the scatter chart import as straight lines between the points.');
  if (series.some(ser => ser['c:trendline'] !== undefined)) note('series', 'OPF charts have no trendline, so the trendline is not imported.');
  if (asArray(plot['c:valAx']).some(axis => axis['c:scaling']?.['c:logBase'] !== undefined)) note('axes.value', 'OPF charts have no logarithmic axis, so the axis imports with even steps.');
  if (plot['c:dTable'] !== undefined) note('type', 'OPF charts have no data table below the plot, so the data table is not imported. The values stay in the chart.');
  if (groups.some(({node}) => node['c:dropLines'] !== undefined)) note('type', 'OPF charts have no drop lines, so the drop lines are not imported.');
  if (groups.some(({element, node}) => element !== 'stockChart' && (node['c:hiLowLines'] !== undefined || node['c:upDownBars'] !== undefined))) note('type', 'OPF line charts have no high-low lines or up/down bars, so those are not imported.');
  const left = groups.filter(({element}) => NATIVE_CHART_ELEMENTS.includes(element)).flatMap(({node}) => asArray(node['c:ser'])).filter(ser => !read.has(ser)).length;
  if (left) note('data', `OPF cannot combine these chart types in one chart, so ${left} ${left === 1 ? 'series is' : 'series are'} not imported.`);
  return notes;
}

const hidden = ser => ser['c:spPr']?.['a:ln']?.['a:noFill'] !== undefined;
/** Whether a scatter series is joined by a smooth line. */
export const smoothScatterSeries = (group, ser) => !hidden(ser) && (['smooth', 'smoothMarker'].includes(group['c:scatterStyle']?.val) || (group['c:scatterStyle']?.val !== 'marker' && on(ser['c:smooth'])));
