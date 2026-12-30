// OPF 0.40: the look of a chart's axes (`chart.axes`) and of its single series (`chart.series`) in the PPTX export.
//
// Core resolves both (chartAxisStyle, chartSeriesStyles) and the preview draws them (packages/render/src/chart-style.js). This module writes
// the same lines, sizes and markers natively into the generated classic chart part, after its series, highlight and labels are written:
//
//   axes      c:majorGridlines, the tick labels' position, size and color (c:tickLblPos, c:txPr) and the axis line (c:spPr/a:ln); the
//             step is the axis's c:majorUnit, which the writer takes from the composed axis;
//   series    the line or outline (a:ln), a fill that is see-through or missing, c:marker, c:smooth, and for a forecast one c:dPt per
//             forecast point: a dashed line up to that point, or a bar that is an outline.
//
// The import reads what a chart shows of these (chartStyleFromClassic); in a full export the data record gives the stated form back while
// the part shows it as exported (src/chart-look.js).
import {PRESET_DASH_VALUES} from './shape-blocks.js';
import {CHART_AXIS_LINE_WIDTH, CHART_SERIES_LINE_WIDTH, CHART_SERIES_OUTLINE_WIDTH, CHART_TRENDLINE_WIDTH, chartAxisLogged, chartSeriesStyles} from '@openpresentation/opf/composition';

const EMU = 9525; // per slide pixel
// The package writer's axis ids (chart-writer.js).
const AXES = {category: '2094734554', value: '2094734552', secondary: '2094734553'};
const LINE = /<a:ln\b[^>]*\/>|<a:ln\b[\s\S]*?<\/a:ln>/;
const NO_LINE = '<a:ln><a:noFill/></a:ln>';
const solid = color => `<a:solidFill>${color}</a:solidFill>`;
const faded = (color, opacity) => opacity === undefined ? color : color.endsWith('/>')
  ? color.replace(/^<a:(\w+)([^>]*)\/>$/, (_, name, rest) => `<a:${name}${rest}><a:alpha val="${Math.round(opacity * 100000)}"/></a:${name}>`)
  : color.replace(/<a:alpha [^>]*\/>/, '').replace(/<\/a:\w+>$/, end => `<a:alpha val="${Math.round(opacity * 100000)}"/>${end}`);

/** An `a:ln`: `style` as core resolved it (false: none), `color` its color element where it states none, `width` its width in reference pixels where it states none. */
function lineXml(style, {color, width, scale, paint, opacity, dash = 'solid', round = false}) {
  if (style === false) return NO_LINE;
  const own = style?.color === undefined ? color : paint(style.color) ?? color, name = PRESET_DASH_VALUES[style?.dash ?? dash] ?? 'solid';
  return `<a:ln w="${Math.max(1, Math.round((style?.width ?? width) * scale * EMU))}" cap="${round && name === 'solid' ? 'rnd' : 'flat'}">${solid(faded(own, opacity))}<a:prstDash val="${name}"/><a:round/></a:ln>`;
}


/** One axis element with its look. */
function styleAxis(axis, style, {gridColor, lineColor, scale, paint, ink}) {
  let out = axis;
  if (style.gridlines !== undefined) {
    out = out.replace(/<c:majorGridlines>[\s\S]*?<\/c:majorGridlines>/, '');
    if (style.gridlines) out = out.replace(/<c:axPos val="\w+"\/>/, position => `${position}<c:majorGridlines><c:spPr>${lineXml(style.gridlines, {color: gridColor, width: CHART_AXIS_LINE_WIDTH, scale, paint})}</c:spPr></c:majorGridlines>`);
  }
  if (style.line !== undefined) out = out.replace(/(<\/c:majorGridlines>[\s\S]*?|^(?:(?!<c:majorGridlines>)[\s\S])*?)<c:spPr>[\s\S]*?<\/c:spPr>(?=\s*<c:txPr>)/, (_, head) => `${head}<c:spPr>${lineXml(style.line, {color: lineColor, width: CHART_AXIS_LINE_WIDTH, scale, paint})}</c:spPr>`);
  if (style.labels === false) out = out.replace(/<c:tickLblPos val="\w+"\/>/, '<c:tickLblPos val="none"/>');
  else if (style.labels) {
    const {fontSize, color} = style.labels, fill = color === undefined ? undefined : ink(color);
    // The tick labels' own text, which follows the axis title's.
    out = out.replace(/<c:txPr>[\s\S]*?<\/c:txPr>/, text => {
      let next = fontSize === undefined ? text : text.replace(/\bsz="\d+"/g, `sz="${Math.min(400000, Math.max(100, Math.round(fontSize * 100 * scale)))}"`);
      if (fill) next = next.replace(/<a:solidFill>[\s\S]*?<\/a:solidFill>/g, solid(fill));
      return next;
    });
  }
  return out;
}

const seriesHead = ser => { const at = ser.search(/<c:(?:invertIfNegative|marker|dPt|dLbls|trendline|errBars|cat|val|xVal|yVal)\b/); return at < 0 ? ser.length : at; };
const fillIn = xml => /<a:solidFill>([\s\S]*?)<\/a:solidFill>/.exec(xml)?.[1];
const pointIndex = point => Number(/<c:idx val="(\d+)"/.exec(point)?.[1]);

/** The properties of a bar, an area or a bubble: `shape` is its c:spPr as written, in its color. */
function shapeProperties(shape, style, hollow, {scale, paint}) {
  const color = fillIn(shape);
  if (color === undefined) return shape;
  const line = style.stroke === undefined && !hollow ? undefined : lineXml(style.stroke, {color, width: CHART_SERIES_OUTLINE_WIDTH, scale, paint, opacity: style.opacity});
  return `<c:spPr>${hollow ? '<a:noFill/>' : solid(faded(color, style.opacity))}${line ?? LINE.exec(shape)?.[0] ?? ''}<a:effectLst/></c:spPr>`;
}

// A marker that states no size keeps the one its chart type draws (`written`), or 6 points.
function markerXml(marker, style, color, {scale, paint}, written) {
  if (marker?.shape === 'none') return '<c:marker><c:symbol val="none"/></c:marker>';
  const own = marker?.fill === undefined ? undefined : paint(marker.fill), size = Math.min(72, Math.max(2, Math.round(marker?.size === undefined ? Number(/<c:size val="(\d+)"/.exec(written ?? '')?.[1] ?? 6) : marker.size * scale)));
  const edge = faded(color, style.opacity);
  return `<c:marker><c:symbol val="${marker?.shape ?? 'circle'}"/><c:size val="${size}"/><c:spPr>${solid(faded(own ?? color, style.opacity))}<a:ln w="${own && own !== color ? 19050 : 9525}" cap="flat">${solid(edge)}<a:prstDash val="solid"/><a:round/></a:ln><a:effectLst/></c:spPr></c:marker>`;
}

// CT_LineSer and CT_ScatterSer hold their marker, points and labels in this order; the writer puts the labels first.
function lineParts(ser, {marker, points}) {
  const labels = /<c:dLbls>[\s\S]*?<\/c:dLbls>/.exec(ser)?.[0] ?? '';
  const bare = ser.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/, '').replace(/<c:dPt>[\s\S]*?<\/c:dPt>\s*/g, '').replace(/<c:marker>(?:(?!<\/c:marker>)[\s\S])*<\/c:marker>\s*/, '');
  const at = bare.search(/<c:(?:trendline|errBars|cat|val|xVal|yVal)>/);
  return bare.slice(0, at).replace(/<c:invertIfNegative val="\d"\/>\s*$/, '') + marker + points + labels + bare.slice(at);
}

function styleSeries(ser, style, tools) {
  const head = seriesHead(ser), shape = /<c:spPr>[\s\S]*?<\/c:spPr>/.exec(ser.slice(0, head))?.[0];
  if (!shape) return ser;
  const points = new Map([...ser.matchAll(/<c:dPt>[\s\S]*?<\/c:dPt>/g)].map(match => [pointIndex(match[0]), match[0]]));
  const values = new Set([...(/<c:(val|yVal)>[\s\S]*?<\/c:\1>/.exec(ser)?.[0] ?? '').matchAll(/<c:pt idx="(\d+)"/g)].map(match => Number(match[1])));
  const from = style.forecastFrom ?? Infinity;
  if (style.role === 'line' || style.role === 'point') {
    const line = LINE.exec(shape)?.[0] ?? '', color = fillIn(line) ?? fillIn(shape), drawn = !/<a:noFill\/>/.test(line);
    const lineOf = dash => lineXml(style.stroke && {...style.stroke, color: undefined, ...(dash ? {dash: style.stroke.dash && style.stroke.dash !== 'solid' ? style.stroke.dash : dash} : {})},
      {...tools, color, width: CHART_SERIES_LINE_WIDTH, opacity: style.opacity, round: true, dash: dash ?? 'solid'});
    const seriesLine = drawn && color ? lineOf() : line;
    const markerColor = marker => fillIn(marker ?? '') ?? color, written = /<c:marker>(?:(?!<\/c:marker>)[\s\S])*<\/c:marker>/.exec(ser.replace(/<c:dPt>[\s\S]*?<\/c:dPt>/g, ''))?.[0];
    const hidden = !written || /<c:symbol val="none"\/>/.test(written), restyled = style.marker !== undefined || (!hidden && style.opacity !== undefined);
    const marker = restyled ? markerXml(style.marker, style, markerColor(written), tools, written) : written ?? '';
    // A highlighted point keeps its color in the series' shape.
    const pointMarker = own => own && (style.marker === undefined || style.marker.shape === 'none') ? own : own ? markerXml({...style.marker, fill: undefined}, style, markerColor(own), tools, own) : marker;
    for (const index of values) if (index >= from && drawn && style.stroke !== false) {
      const own = /<c:marker>[\s\S]*?<\/c:marker>/.exec(points.get(index) ?? '')?.[0];
      points.set(index, `<c:dPt><c:idx val="${index}"/>${pointMarker(own)}<c:bubble3D val="0"/><c:spPr>${lineOf('dash')}<a:effectLst/></c:spPr></c:dPt>`);
    }
    for (const [index, point] of points) if (index < from) points.set(index, point.replace(/<c:marker>[\s\S]*?<\/c:marker>/, own => pointMarker(own)));
    const next = ser.slice(0, head).replace(shape, () => shape.replace(line || '</c:spPr>', () => line ? seriesLine : `${seriesLine}</c:spPr>`)) + ser.slice(head);
    const placed = lineParts(next, {marker, points: [...points].sort(([a], [b]) => a - b).map(([, point]) => point).join('')});
    return style.smooth ? placed.replace(/<c:smooth val="\d"\/>/, '<c:smooth val="1"/>') : placed;
  }
  const own = shapeProperties(shape, style, style.hollow === true, tools);
  for (const [index, point] of points) points.set(index, point.replace(/<c:spPr>[\s\S]*?<\/c:spPr>/, one => shapeProperties(one, style, style.hollow === true || index >= from, tools)));
  for (const index of values) if (index >= from && !points.has(index)) points.set(index, `<c:dPt><c:idx val="${index}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/>${shapeProperties(shape, style, true, tools)}</c:dPt>`);
  let out = ser.slice(0, head).replace(shape, () => own) + ser.slice(head);
  if (points.size) {
    out = out.replace(/<c:dPt>[\s\S]*?<\/c:dPt>\s*/g, '');
    const at = out.search(/<c:(?:dLbls|trendline|errBars|cat|val|xVal)>/);
    out = out.slice(0, at) + [...points].sort(([a], [b]) => a - b).map(([, point]) => point).join('') + out.slice(at);
  }
  return out;
}

// OPF 0.41: PowerPoint's names of the trendlines.
const TRENDLINES = {linear: 'linear', exponential: 'exp', logarithmic: 'log', polynomial: 'poly', power: 'power', 'moving-average': 'movingAvg'};

/** The series with the trendline `style` states: PowerPoint fits it, and the preview draws the same fit (core chart-trendlines.ts). */
function withTrendline(ser, {trendline: line, role, opacity}, tools) {
  if (!line) return ser;
  const shape = /<c:spPr>[\s\S]*?<\/c:spPr>/.exec(ser.slice(0, seriesHead(ser)))?.[0] ?? '', series = fillIn(LINE.exec(shape)?.[0] ?? '') ?? fillIn(shape), marker = fillIn(/<c:marker>[\s\S]*?<\/c:marker>/.exec(ser)?.[0] ?? '');
  const color = role === 'bar' || role === 'area' ? tools.paint('text') : role === 'bubble' ? fillIn(shape) : series ?? marker;
  const paint = lineXml(line.stroke, {...tools, color, width: CHART_TRENDLINE_WIDTH, opacity, round: true, dash: 'dash'});
  const value = (name, number) => number === undefined ? '' : `<c:${name} val="${number}"/>`;
  const xml = `<c:trendline><c:spPr>${paint}<a:effectLst/></c:spPr>${value('trendlineType', TRENDLINES[line.type])}${value('order', line.order)}${value('period', line.period)}${value('forward', line.forward)}${value('backward', line.backward)}<c:dispRSqr val="0"/><c:dispEq val="0"/></c:trendline>`;
  const at = ser.search(/<c:(?:errBars|cat|val|xVal|yVal)>/);
  return at < 0 ? ser : ser.slice(0, at) + xml + ser.slice(at);
}

/** A legend names every trendline ("Linear (Orders)") after the last series; OPF's names the series only. Run on the finished part. */
export function withoutTrendlineEntries(xml) {
  const lines = xml.match(/<c:trendline>/g)?.length ?? 0, series = xml.match(/<c:ser>/g)?.length ?? 0;
  if (!lines) return xml;
  return xml.replace(/(<c:legend>\s*<c:legendPos\b[^>]*\/>)((?:\s*<c:legendEntry>[\s\S]*?<\/c:legendEntry>)*)/, (_, head, entries) =>
    head + entries.replace(/\s*<c:legendEntry>\s*<c:idx val="(\d+)"\/>[\s\S]*?<\/c:legendEntry>/g, (entry, index) => Number(index) >= series ? '' : entry) + Array.from({length: lines}, (_entry, n) => `<c:legendEntry><c:idx val="${series + n}"/><c:delete val="1"/></c:legendEntry>`).join(''));
}

/**
 * The generated chart part with the look of its axes and series. `axes` is `{category, value, secondary}` as core resolved them,
 * `series` core's style per series in the order of c:idx. `gridColor` and `lineColor` the chart's own colors as
 * color elements, `paint` turns a ColorRef into one, `ink` one of a text, and `scale` is slide pixels per reference pixel.
 */
export function applyChartStyle(xml, {axes, series, ...tools}) {
  let out = xml;
  for (const [name, style] of Object.entries(axes ?? {})) {
    if (!style) continue;
    out = out.replace(/<c:(catAx|valAx)>[\s\S]*?<\/c:\1>/g, axis => /<c:axId val="(\d+)"\/>/.exec(axis)?.[1] === AXES[name] ? styleAxis(axis, style, tools) : axis);
  }
  if (series) out = out.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => { const style = series[pointIndex(ser)]; return style ? withTrendline(styleSeries(ser, style, tools), style, tools) : ser; });
  return out;
}

/** The label blocks of the series that state a look of their own: `restyle(block, index)` per series. */
export const applySeriesLabels = (xml, styles, restyle) => xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => { const style = styles[pointIndex(ser)]; return style ? ser.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/, block => restyle(block, style)) : ser; });

// ---------------------------------------------------------------------------
// Import

const asArray = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const IMPORT_DASHES = Object.fromEntries(Object.entries(PRESET_DASH_VALUES).map(([name, value]) => [value, name]));
const dashOf = line => { const name = IMPORT_DASHES[line?.['a:prstDash']?.val]; return name === undefined || name === 'solid' ? undefined : name; };
const hollowShape = shape => shape?.['a:noFill'] !== undefined && shape['a:ln'] !== undefined && shape['a:ln']['a:noFill'] === undefined;

const SLOT_NAMES = {tx1: 'text', bg1: 'background', dk1: 'dark1', lt1: 'light1', dk2: 'dark2', lt2: 'light2', tx2: 'dark2', bg2: 'light2'};
/** The color of an `a:solidFill` without transforms: a slot or role of the theme, or a hex color. */
function plainColor(fill) {
  const [name, color] = Object.entries(fill ?? {}).find(([key]) => /^a:(?:schemeClr|srgbClr)$/.test(key)) ?? [];
  if (!color || Object.keys(color).some(key => key.startsWith('a:'))) return undefined;
  if (name === 'a:srgbClr') return /^[\da-f]{6}$/i.test(color.val ?? '') ? `#${color.val.toUpperCase()}` : undefined;
  return SLOT_NAMES[color.val] ?? (/^accent[1-6]$/.test(color.val ?? '') ? color.val : undefined);
}

// The first trendline of a series; `type` is the chart's, which may take none. A color or width is stated where it is not the one OPF draws:
// the series' own color (over bars and areas the text color) and 1.5 points.
function readTrendline(line, type, xy, shape, scale, filled) {
  const kind = Object.keys(TRENDLINES).find(name => TRENDLINES[name] === (line?.['c:trendlineType']?.val ?? 'linear'));
  if (!line || !kind || !chartSeriesStyles({type, series: [{name: 'A', trendline: kind}]}, ['A'], [])?.[0]?.trendline) return undefined;
  const number = name => { const value = Number(line[`c:${name}`]?.val); return Number.isFinite(value) && value > 0 ? value : undefined; };
  const order = kind === 'polynomial' ? number('order') : undefined, period = kind === 'moving-average' ? number('period') : undefined, forward = xy ? number('forward') : undefined, backward = xy ? number('backward') : undefined;
  const stroke = line['c:spPr']?.['a:ln'], dash = stroke?.['a:noFill'] !== undefined ? 'none' : dashOf(stroke) ?? (stroke?.['a:prstDash']?.val === 'solid' ? 'solid' : undefined);
  const color = plainColor(stroke?.['a:solidFill']), width = Math.round(Number(stroke?.w ?? NaN) / (EMU * scale) * 100) / 100;
  const series = [shape?.['a:ln']?.['a:solidFill'], shape?.['a:solidFill']].map(plainColor);
  const look = dash === 'none' ? 'none' : {...(color === undefined || filled && color === 'text' || series.includes(color) ? {} : {color}), ...(width > 0 && Math.abs(width - CHART_TRENDLINE_WIDTH) > 0.05 ? {width} : {}), ...(dash === undefined || dash === 'dash' ? {} : {dash})};
  const stated = {...(order === undefined || order === 2 ? {} : {order}), ...(period === undefined || period === 2 ? {} : {period}), ...(forward ? {forward} : {}), ...(backward ? {backward} : {}), ...(look === 'none' || Object.keys(look).length ? {stroke: look} : {})};
  return Object.keys(stated).length ? {type: kind, ...stated} : kind;
}

/**
 * What a parsed classic chart shows of `axes` and `series` that OPF draws otherwise: `{axes?, series?}`. Only what changes the form is
 * read: a value axis without gridlines or numbers, gridlines on the category axis, a smooth or dashed line, square and diamond markers,
 * outlines without a fill and a forecast part. Sizes and colors of a foreign chart are its theme's, not a statement. `series` are
 * the plotted c:ser as `{ser, name, line}`, `axisIds` the ids of the first chart group's axes, `categories` the row labels, `xy` a scatter or
 * bubble chart, `markers` a type that draws them on its lines.
 */
export function chartStyleFromClassic(plotArea, {series: plotted, axisIds, categories, xy = false, markers = false, smooth = () => false, type = '', scale = 1}) {
  const all = ['c:catAx', 'c:dateAx', 'c:valAx'].flatMap(name => asArray(plotArea?.[name])), [category, value] = axisIds.map(id => all.find(axis => axis?.['c:axId']?.val === id));
  const shown = axis => axis !== undefined && (axis['c:delete'] === undefined || ['0', 'false'].includes(axis['c:delete']?.val));
  const logged = (axis, name) => axis?.['c:scaling']?.['c:logBase'] !== undefined && chartAxisLogged({type, axes: {[name]: {scale: 'log'}}}, name), axes = {};
  if (shown(value)) {
    const own = {...(value['c:majorGridlines'] === undefined ? {gridlines: 'none'} : {}), ...(value['c:tickLblPos']?.val === 'none' ? {labels: 'none'} : {})};
    const dash = value['c:majorGridlines'] === undefined ? undefined : dashOf(value['c:majorGridlines']?.['c:spPr']?.['a:ln']);
    if (dash) own.gridlines = dash;
    if (Object.keys(own).length) axes.value = own;
  }
  // OPF 0.41: a hidden axis still says how the values are placed.
  if (logged(value, 'value')) axes.value = {...axes.value, scale: 'log'};
  if (shown(category)) {
    const lines = category['c:majorGridlines'];
    const own = {...(lines === undefined || lines?.['c:spPr']?.['a:ln']?.['a:noFill'] !== undefined ? {} : {gridlines: dashOf(lines?.['c:spPr']?.['a:ln']) ?? 'solid'}), ...(category['c:tickLblPos']?.val === 'none' ? {labels: 'none'} : {})};
    if (Object.keys(own).length) axes.category = own;
  }
  if (logged(category, 'category')) axes.category = {...axes.category, scale: 'log'};
  const series = [], names = plotted.map(entry => entry.name);
  for (const {ser, name, line} of plotted) {
    if (typeof name !== 'string' || name === '' || names.indexOf(name) !== names.lastIndexOf(name)) continue;
    const entry = {}, shape = ser['c:spPr'], points = asArray(ser['c:dPt']).map(point => [Number(point?.['c:idx']?.val), point]).sort(([a], [b]) => a - b);
    // A forecast: every point from one on to the last is drawn that way, and none before.
    const forecast = !xy && categories.length > 1 && points.length ? (test => {
      const drawn = points.filter(([, point]) => test(point)).map(([index]) => index), from = drawn[0];
      return drawn.length && from > 0 && drawn.at(-1) === categories.length - 1 && drawn.length === categories.length - from ? from : undefined;
    })(line ? point => dashOf(point?.['c:spPr']?.['a:ln']) !== undefined : point => hollowShape(point?.['c:spPr'])) : undefined;
    const label = forecast === undefined ? undefined : categories[forecast];
    if (line) {
      const dash = dashOf(shape?.['a:ln']), symbol = ser['c:marker']?.['c:symbol']?.val;
      if (!xy && shape?.['a:ln']?.['a:noFill'] !== undefined) entry.stroke = 'none';
      else if (dash) entry.stroke = {dash};
      if (symbol === 'none' && markers) entry.marker = 'none';
      if (smooth(ser)) entry.curve = 'smooth';
      if (symbol === 'square' || symbol === 'diamond') entry.marker = symbol;
    } else if (hollowShape(shape)) Object.assign(entry, {fill: 'none', ...(dashOf(shape['a:ln']) ? {stroke: {dash: dashOf(shape['a:ln'])}} : {})});
    if (label && categories.indexOf(label) === forecast && !(line ? entry.stroke : entry.fill)) entry.forecastFrom = label;
    const trendline = readTrendline(asArray(ser['c:trendline'])[0], type, xy, shape, scale, !line && !xy);
    if (trendline) entry.trendline = trendline;
    if (Object.keys(entry).length) series.push({name, ...entry});
  }
  return {...(Object.keys(axes).length ? {axes} : {}), ...(series.length ? {series} : {})};
}
