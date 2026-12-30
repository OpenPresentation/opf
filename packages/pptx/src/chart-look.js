import {CHART_AXIS_NAMES, chartAxisLimits, chartSeriesEntries, withComboSeries} from '@openpresentation/opf/composition';
import {withoutLayerDefaults} from './chart-layer.js';
import {XMLParser} from './xml.js';
import {isValidFormat} from './format-check.js';
import {readColor} from './shape-import.js';

// opf#1847: a chart's stated `colors`, `dataLabels` and `legend` (OPF 0.40: `axes` and `series` too) survive a PowerPoint round trip.
//
// A native chart shows them only as what they drew: fills that may be softened towards the backdrop, label flags, a legend at a position
// or none. The import cannot read the stated form back from that. In `full` provenance mode the chart's data record (OPF_DATA_V1,
// src/data-provenance.js) therefore keeps the stated keys as written (`options`) and what each chart part shows of each key (`look`).
// Every key is compared on its own: a moved legend does not cost the chart its colors. Where the part shows a key as exported, the stated
// value returns; where it does not, the chart keeps what it now shows, and a diagnostic names the key.
// OPF 0.40: every exported value axis has fixed ends, so the part cannot say which of them the author chose. The record keeps those
// (`axes`, the `min` and `max` only; titles are read from the part), and an end changed in PowerPoint returns as the number it now has.

// The looks an axis states: all but its title and its fixed ends.
const axisLooks = axis => object(axis) ? Object.fromEntries(['gridlines', 'labels', 'step', 'line', 'scale'].filter(key => axis[key] !== undefined).map(key => [key, axis[key]])) : {};

/** The chart keys a data record keeps as stated. */
export const CHART_LOOK_KEYS = Object.freeze(['colors', 'dataLabels', 'legend', 'axes', 'series', 'quadrants', 'comparisons']);
const MAX_COLORS = 24; // the schema's limit for chart.colors

const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: true});
const array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const canonical = value => JSON.stringify(value, (_key, item) => object(item) ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
const clone = value => JSON.parse(JSON.stringify(value));
const on = node => node !== undefined && node?.val !== '0' && node?.val !== 'false';
const text = node => typeof node === 'string' ? node : object(node) && typeof node['#text'] === 'string' ? node['#text'] : null;

/**
 * The stated look keys of an authored chart, or undefined when the native chart says enough: a chart that states only a legend or hidden
 * labels imports them from the part (or leaves them out where they are the default it draws anyway), so its export needs no record.
 */
export function statedChartOptions(chart) {
  // The titles are read from the part, and so are which series of a combo chart are lines and on which axis.
  const axes = Object.fromEntries(CHART_AXIS_NAMES.map(name => [name, {...axisLooks(chart?.axes?.[name]), ...chartAxisLimits(chart, name)}]).filter(([, axis]) => Object.keys(axis).length));
  const series = (Array.isArray(chart?.series) ? chart.series : []).filter(object).map(({draw: _draw, axis: _axis, ...entry}) => entry).filter(entry => Object.keys(entry).length > 1);
  const looks = {...(Object.keys(axes).length ? {axes} : {}), ...(series.length ? {series} : {})};
  if (chart?.colors === undefined && !Object.keys(looks).length && (chart?.dataLabels === undefined || chart.dataLabels === 'none')) return undefined;
  const stated = CHART_LOOK_KEYS.filter(key => key !== 'axes' && key !== 'series' && chart?.[key] !== undefined);
  // A line whose series state their markers reads back as the type that draws them.
  const marked = /^(?:stacked-)?line$/.test(chart.type) && series.some(entry => entry.marker !== undefined);
  return {...Object.fromEntries(stated.map(key => [key, clone(chart[key])])), ...clone(looks), ...(marked ? {type: chart.type} : {})};
}

const FILLS = ['a:solidFill', 'a:gradFill', 'a:pattFill', 'a:blipFill', 'a:noFill', 'a:grpFill'];
// The fill of a shape's properties or of a line, as [canonical form, the parsed a:solidFill].
const fillOf = node => {
  const name = FILLS.find(key => node?.[key] !== undefined);
  return name === undefined ? [null, undefined] : [canonical([name, node[name]]), name === 'a:solidFill' ? node[name] : undefined];
};

// OPF 0.40: what a line, a marker, a text and an axis look like: only what `axes` and `series` can state, so a save that writes more says nothing new.
const lineLook = line => line === undefined ? null : [line.w ?? null, line['a:prstDash']?.val ?? null, fillOf(line)[0]];
const shapeLook = shape => shape === undefined ? null : [fillOf(shape)[0], lineLook(shape['a:ln'])];
const markerLook = marker => marker === undefined ? null : [marker['c:symbol']?.val ?? null, marker['c:symbol']?.val === 'none' ? null : [marker['c:size']?.val ?? null, shapeLook(marker['c:spPr'])]];
const textLook = node => { const run = array(node?.['c:txPr']?.['a:p'])[0]?.['a:pPr']?.['a:defRPr']; return [run?.sz ?? null, fillOf(run)[0]]; };
const axisLook = axis => [axis['c:axPos']?.val ?? null, on(axis['c:delete']), axis['c:majorGridlines'] === undefined ? null : [lineLook(axis['c:majorGridlines']?.['c:spPr']?.['a:ln'])],
  axis['c:tickLblPos']?.val === 'none' ? null : textLook(axis), lineLook(axis['c:spPr']?.['a:ln']), axis['c:majorUnit']?.val ?? null, ...(axis['c:scaling']?.['c:logBase'] === undefined ? [] : ['log'])];

// Where PowerPoint draws labels that name no position, which a save may leave out.
function defaultLabelPosition(name, group) {
  if (/^c:bar(?:3D)?Chart$/.test(name)) return (group?.['c:grouping']?.val ?? 'clustered') === 'clustered' ? 'outEnd' : 'ctr';
  if (/^c:(?:line|scatter|bubble)Chart$/.test(name)) return 'r';
  return name === 'c:pieChart' ? 'bestFit' : null;
}

/**
 * What a chart part shows of its colors, data labels, legend and axis ends: `{classic, series, points, dataLabels, legend, axes}`. `series` and `points` hold a paint
 * per series (in c:order) and per individually painted data point (`key`: series and point index): the fill, or the line of a line or an unfilled radar
 * series, as a canonical form and its parsed solid fill. `dataLabels` is the content, position and separator of the labels each series
 * shows, its own or its group's; `labelStyle` is their size, color and box. `axes` and `seriesStyle` (OPF 0.40) are the look of the axes and of each series, and
 * `ends` the `min` and `max` of each value axis, in the order of the part. Other text formatting, blocks that show nothing (a save drops them) and the cached data are not part of it.
 */
export function readChartLook(xml) {
  const doc = parser.parse(String(xml)), space = doc['c:chartSpace'] ?? doc['cx:chartSpace'];
  const chart = space?.['c:chart'] ?? space?.['cx:chart'];
  const series = [], points = [], labels = [], styles = [], looks = [];
  if (chart?.['c:plotArea']) {
    const entries = Object.entries(chart['c:plotArea']).filter(([name]) => /^c:\w+Chart$/.test(name))
      .flatMap(([name, groups]) => array(groups).flatMap(group => array(group?.['c:ser']).map(node => ({name, group, node}))))
      .sort((a, b) => Number(a.node?.['c:order']?.val ?? 0) - Number(b.node?.['c:order']?.val ?? 0));
    entries.forEach(({name, group, node}, index) => {
      const lined = /^c:(?:line|stock)/.test(name) || (name === 'c:radarChart' && group?.['c:radarStyle']?.val !== 'filled');
      const paint = props => name === 'c:scatterChart' ? [canonical([fillOf(node?.['c:marker']?.['c:spPr'])[0], fillOf(props?.['a:ln'])[0]]), undefined] : fillOf(lined ? props?.['a:ln'] : props);
      const [form, solid] = paint(node?.['c:spPr']);
      series.push({form, solid});
      for (const point of array(node?.['c:dPt'])) if (point?.['c:spPr'] !== undefined) {
        const [pointForm, pointSolid] = paint(point['c:spPr']);
        points.push({key: `${index}:${point?.['c:idx']?.val}`, form: pointForm, solid: pointSolid});
      }
      const shown = (block, inherited) => {
        if (!object(block) || on(block['c:delete'])) return null;
        // A save switches on percent and bubble size where the chart has neither, which shows nothing.
        const content = ['c:showVal', 'c:showCatName', 'c:showSerName', ...(/^c:(?:pie|doughnut|ofPie)/.test(name) ? ['c:showPercent'] : []), ...(name === 'c:bubbleChart' ? ['c:showBubbleSize'] : [])].filter(key => on(block[key]));
        return content.length ? [content, block['c:dLblPos']?.val ?? defaultLabelPosition(name, group), text(block['c:separator']) ?? inherited] : null;
      };
      const block = node?.['c:dLbls'] ?? group?.['c:dLbls'], whole = shown(block);
      // A save drops the separator of a point's label where the series states the same one.
      // A point whose own label is the series' label again says nothing more.
      const single = array(block?.['c:dLbl']).map(point => [String(point?.['c:idx']?.val), shown(point, text(block['c:separator']))]).filter(([, label]) => canonical(label) !== canonical(whole));
      labels.push([whole, single]);
      // OPF 0.40: the size, color and box of the labels, of the block and of each point that has its own.
      const style = label => { const run = array(label?.['c:txPr']?.['a:p'])[0]?.['a:pPr']?.['a:defRPr']; return [run?.sz ?? null, fillOf(run)[0], fillOf(label?.['c:spPr'])[0]]; };
      looks.push([shapeLook(node?.['c:spPr']), markerLook(node?.['c:marker']), on(node?.['c:smooth']), style(block),
        array(node?.['c:dPt']).map(point => [String(point?.['c:idx']?.val), shapeLook(point?.['c:spPr']), markerLook(point?.['c:marker'])]),
        ...array(node?.['c:trendline']).map(line => [...['trendlineType', 'order', 'period', 'forward', 'backward'].map(key => line?.[`c:${key}`]?.val ?? null), lineLook(line?.['c:spPr']?.['a:ln'])])]);
      styles.push([style(block), array(block?.['c:dLbl']).filter(point => shown(point)).map(point => [String(point?.['c:idx']?.val), style(point)])]);
    });
    const legend = chart['c:legend'];
    const axes = ['c:catAx', 'c:dateAx', 'c:valAx'].flatMap(name => array(chart['c:plotArea'][name]).map(axis => [String(axis?.['c:axId']?.val), axisLook(axis)])).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    return {classic: true, series, points, axes: canonical(axes), seriesStyle: canonical(looks), dataLabels: canonical(labels), labelStyle: canonical(styles), ends: array(chart['c:plotArea']['c:valAx']).map(axis => ({min: axis?.['c:scaling']?.['c:min']?.val, max: axis?.['c:scaling']?.['c:max']?.val})), legend: legend === undefined ? 'none' : legend?.['c:legendPos']?.val ?? 'r'};
  }
  array(chart?.['cx:plotArea']?.['cx:plotAreaRegion']?.['cx:series']).forEach((node, index) => {
    const [form, solid] = fillOf(node?.['cx:spPr']);
    series.push({form, solid});
    for (const point of array(node?.['cx:dataPt'])) points.push({key: `${index}:${point?.idx}`, form: fillOf(point?.['cx:spPr'])[0]});
    const shown = node?.['cx:dataLabels'];
    labels.push(shown === undefined ? null : [shown?.pos ?? null, canonical(shown?.['cx:visibility'] ?? null)]);
  });
  const legend = chart?.['cx:legend'];
  return {classic: false, series, points, axes: '', ends: [], seriesStyle: '', dataLabels: canonical(labels), legend: legend === undefined ? 'none' : legend?.pos ?? 'r'};
}

// Labels that state a size, a color or a box of their own (OPF 0.40): only their record says what those looked like.
const styled = labels => object(labels) && ['fontSize', 'color', 'chip'].some(key => labels[key] !== undefined);

const axisEnds = ({min, max}) => `${min ?? ''}:${max ?? ''}`;

/** The stored form of the look of one part: strings only. */
export function chartLookRecord(xml, options) {
  const look = readChartLook(xml);
  return {
    ...(options.colors !== undefined ? {series: look.series.map(({form}) => form ?? ''), points: look.points.map(({key, form}) => `${key}=${form ?? ''}`)} : {}),
    ...(options.dataLabels !== undefined ? {dataLabels: look.dataLabels, ...(styled(options.dataLabels) ? {labelStyle: look.labelStyle} : {})} : {}),
    ...(options.legend !== undefined ? {legend: look.legend} : {}),
    ...(options.axes !== undefined ? {axes: look.axes, ends: look.ends.map(axisEnds)} : {}), ...(options.series !== undefined ? {seriesStyle: look.seriesStyle} : {}),
  };
}

const strings = value => Array.isArray(value) && value.every(item => typeof item === 'string');
/** Whether a record's `options` and `look` have the shape an export writes (tags are untrusted input). */
export function validChartLook({options, look}) {
  if (options === undefined) return look === undefined;
  if (!object(options) || !Object.keys(options).length || !Object.keys(options).every(key => CHART_LOOK_KEYS.includes(key) || key === 'type')) return false;
  if (options.type !== undefined && (!/^(?:stacked-)?line$/.test(options.type) || options.series === undefined)) return false;
  return Array.isArray(look) && look.every(part => object(part) && (options.colors === undefined || (Array.isArray(options.colors) && strings(part.series) && strings(part.points)))
    && ['dataLabels', 'legend', 'axes'].every(key => options[key] === undefined || typeof part[key] === 'string') && (options.axes === undefined || (object(options.axes) && strings(part.ends))) && (options.series === undefined || typeof part.seriesStyle === 'string'));
}

const SERIES_COLORED = /^(?:column|bar|area|combo|line(?:-with-markers)?|(?:stacked|100pct-stacked)-(?:column|bar|area|line)(?:-with-markers)?|(?:filled-)?radar(?:-with-markers)?)$/;

// The colors a changed chart now states, by position: the stated color where the part shows it as exported, the color the part shows
// where it does not. Undefined when a changed color has no OPF form or the chart's colors do not go by series or by point.
function changedColors(chart, stated, recorded, look, mapping) {
  let before, after;
  if (/^(?:pie|doughnut)$/.test(chart.type) || chart.colorBy === 'category') {
    if (look.series.length !== 1) return undefined;
    const byIndex = entries => { const list = []; for (const [key, value] of entries) { const [owner, index] = key.split(':').map(Number); if (owner === 0 && Number.isSafeInteger(index) && index >= 0 && index < 1000) list[index] = value; } return list; };
    before = byIndex(recorded.points.map(item => { const at = item.indexOf('='); return [item.slice(0, at), item.slice(at + 1)]; }));
    after = byIndex(look.points.map(point => [point.key, point]));
  } else if (SERIES_COLORED.test(chart.type) && look.series.length === chart.data?.columns?.length - 1) {
    before = recorded.series;
    after = look.series;
  } else return undefined;
  const colors = clone(stated);
  for (let index = 0; index < Math.min(before.length, after.length); index += 1) {
    if (after[index] === undefined || (after[index].form ?? '') === before[index]) continue;
    const color = readColor(after[index].solid, {mapping});
    // An entry past the stated list needs every entry before it.
    if (!color || color.dropped.length || color.alpha !== 1 || index > colors.length || index >= MAX_COLORS) return undefined;
    colors[index] = color.ref;
  }
  return colors;
}

// The axes `shown` with the ends the author stated: as stated where the part still has the exported end, else the number it now has.
// Undefined when the part no longer has the axes of the export, or a changed end is now automatic.
function restoredLimits(shown, type, stated, before, now) {
  if (!before) return undefined;
  const names = /^(?:scatter|bubble)/.test(type) ? ['category', 'value'] : ['value', 'secondary'];
  const axes = {...shown};
  for (const [name, limits] of Object.entries(stated)) {
    const index = names.indexOf(name);
    if (!object(limits) || index < 0 || !now[index]) return undefined;
    const [min, max] = before[index].split(':'), ends = {};
    for (const [end, was] of [['min', min], ['max', max]]) {
      if (limits[end] === undefined) continue;
      const drawn = now[index][end], value = (drawn ?? '') === was ? limits[end] : drawn === undefined ? NaN : Number(drawn);
      if (!Number.isFinite(value)) return undefined;
      ends[end] = value;
    }
    axes[name] = {...axes[name], ...ends};
  }
  return axes;
}

/**
 * The imported chart with the keys its record states, each while the part shows it as exported: `{chart, kept}`, `kept` the keys that
 * returned (or, for colors, that the part now shows). `mapping` is the slide's color map, and `authored` the data a highlight names its
 * points by, where the chart's own has other names (an XY part holds none). The rest is reported.
 */
export function restoreChartLook(chart, record, xml, {report, mapping, authored} = {}) {
  if (!object(chart) || !object(record?.options)) return {chart, kept: []};
  const {options} = record, look = readChartLook(xml), next = {...chart}, kept = [], changed = [];
  for (const key of ['dataLabels', 'legend']) if (options[key] !== undefined) {
    if (record.look.some(part => part[key] === look[key] && (key === 'legend' || part.labelStyle === undefined || part.labelStyle === look.labelStyle))) { next[key] = clone(options[key]); kept.push(key); }
    else changed.push(key === 'legend' ? 'legend' : 'data labels');
  }
  // OPF 0.40: the axes and the single series. The looks and the fixed ends of the axes are compared apart, so one can change without the other.
  if (options.axes !== undefined && look.classic) {
    const same = record.look.some(part => part.axes === look.axes), stated = Object.fromEntries(CHART_AXIS_NAMES.map(name => [name, axisLooks(options.axes[name])]).filter(([, looks]) => Object.keys(looks).length));
    if (Object.keys(stated).length && !same) changed.push('axis settings');
    const titles = Object.fromEntries(CHART_AXIS_NAMES.map(name => [name, same ? {...(next.axes?.[name]?.title === undefined ? {} : {title: next.axes[name].title}), ...stated[name]} : next.axes?.[name] ?? {}]).filter(([, axis]) => Object.keys(axis).length));
    const limits = Object.fromEntries(CHART_AXIS_NAMES.map(name => [name, chartAxisLimits(options, name)]).filter(([, ends]) => Object.keys(ends).length));
    const axes = Object.keys(limits).length ? restoredLimits(titles, chart.type, limits, record.look.find(part => part.ends.length === look.ends.length)?.ends, look.ends) : titles;
    if (!axes) changed.push('axis ends');
    if (same || (axes && Object.keys(limits).length)) { next.axes = clone(axes ?? titles); if (!Object.keys(next.axes).length) delete next.axes; kept.push('axes'); }
  }
  if (options.series !== undefined) {
    if (record.look.some(part => part.seriesStyle === look.seriesStyle)) {
      const drawn = chartSeriesEntries(chart), named = key => value => drawn.filter(entry => entry[key] === value).map(entry => entry.name);
      next.series = withComboSeries(clone(options.series), {lines: named('draw')('line'), secondary: named('axis')('secondary')});
      kept.push('series');
    } else changed.push('series settings');
  }
  if (kept.includes('series')) {
    if (options.type !== undefined && next.type === `${options.type}-with-markers`) next.type = options.type;
    // What the chart shows of a series' own color and labels is not an option of the chart as well.
    if (options.colors === undefined && next.colors !== undefined) { delete next.colors; kept.push('colors'); }
    if (options.dataLabels === undefined && next.dataLabels !== undefined && options.series.some(entry => entry?.dataLabels !== undefined)) { delete next.dataLabels; kept.push('dataLabels'); }
  }
  // The labels' size was told from the axes', which have one of their own.
  if (kept.includes('axes') && options.dataLabels === undefined && (canonical(Object.keys(next.dataLabels ?? {})) === '["fontSize"]' || withoutLayerDefaults(next, {unfilled: true}).dataLabels === undefined)) { delete next.dataLabels; kept.push('dataLabels'); }
  let recolored = false;
  if (options.colors !== undefined) {
    const now = [look.series.map(({form}) => form ?? ''), look.points.map(({key, form}) => `${key}=${form ?? ''}`)];
    const same = record.look.some(part => canonical([part.series, part.points]) === canonical(now));
    const recorded = record.look.find(part => part.series.length === look.series.length) ?? record.look[0];
    const colors = same ? clone(options.colors) : look.classic && recorded ? changedColors(chart, options.colors, recorded, look, mapping) : undefined;
    if (colors) { next.colors = colors; kept.push('colors'); }
    else changed.push('colors');
    recolored = Boolean(colors) && canonical(colors) !== canonical(options.colors);
    // Points painted one by one have no field of their own on a chart colored by series.
    if (colors && !same && SERIES_COLORED.test(chart.type) && chart.colorBy !== 'category' && canonical(recorded.points) !== canonical(now[1])) changed.push('colors of single points');
  }
  if (kept.length && !isValidFormat({slides: [{title: 'Data', chart: authored ? {...next, data: authored} : next}]})) {
    report?.({code: 'invalid-data-provenance', message: 'The colors, data labels, legend, axes or series recorded at export do not form a valid chart; the chart imports what it shows.'});
    return {chart, kept: []};
  }
  if (changed.length || recolored) report?.({code: 'chart-look-changed', message: [
    recolored ? 'Colors of this chart were changed after export; the chart imports the colors it now shows and keeps the others as stated.' : '',
    changed.length ? `The ${changed.join(', ')} of this chart changed after export, so the values stated in the OPF document were not restored; the chart imports what it shows of them, as far as OPF has a field for it.` : '',
  ].filter(Boolean).join(' ')});
  return {chart: next, kept};
}
