// 0.38: chart.errorBars and mapping.offset in a native chart part (core chart-error-bars.ts resolves both; the preview draws the same).
//
// Error bars. Each entry is a c:errBars in its series' c:ser, before the series' data (c:cat, c:xVal or c:val), so the CT_*Ser sequence
// holds (src/chart-order.js reorders the series it knows last). A bar or line series takes one, along its value axis, without c:errDir
// (CT_BarSer and CT_LineSer allow only the value direction); a scatter or bubble series takes one per direction, with c:errDir. The
// amounts are written as PowerPoint's own types where they are one: a fixed amount (c:errValType fixedVal) or a percentage of the value
// (percentage), on both sides (c:errBarType both) or one (plus, minus); anything else (a column, or two sides that differ) is a custom
// amount (cust) with each side's lengths in a c:numLit, the chart designer's form. The line is the entry's stroke: `a:ln w` = its width in
// reference pixels x the slide's scale x 9525 EMU (as a reference line's), with round caps, its preset dash (a:prstDash), in the color the
// export chose (src/index.js: as written, the highlight's colors, else the designer gray: tx1 with lumMod 33508 and lumOff 66492); a width
// of 0 (stroke 'none') is a line with no fill. c:errDir is 'y' for errorBars.axis 'value' and 'x' for 'x'. c:noEndCap is the inverse of endCap.
//
// Offset. The offset column is written as a real series of the stack, first in the part (c:order 0, c:idx 0; every other series moves up
// one), with no fill and no line, no data labels, no points of its own, and its legend entry deleted. Edit Data shows it as a column of the
// workbook, and PowerPoint stacks every visible layer on it.
//
// Import reads both back (readNativeErrorBars, readNativeOffset): what it cannot hold (a standard error or deviation amount, a theme color
// other than an accent or the designer gray) is reported and left out.
import {CHART_ERROR_BAR_WIDTH, chartErrorBarColor} from '@openpresentation/opf/composition';
import {applyFollowTransform, followTransform, schemeXml} from './color-map-follow.js';
import {PRESET_DASH_VALUES} from './shape-blocks.js';

/** EMU per slide pixel (96 per inch): a stroke width in reference pixels is written as width x scale x this. */
export const EMU_PER_PIXEL = 9525;
/** a:prstDash values back to the OPF dash names. */
const DASH_NAMES = Object.freeze(Object.fromEntries(Object.entries(PRESET_DASH_VALUES).map(([name, value]) => [value, name])));
const DESIGNER = {lumMod: 33508, lumOff: 66492};

const num = (value) => String(Number(Number(value).toPrecision(15)));
const record = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const asArray = (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);

/** The c:errBars kind of one side's amount: 'zero', 'fixed', 'percent' or 'custom' (a column). */
function amountKind(amount) {
  if (typeof amount === 'number') return amount === 0 ? 'zero' : 'fixed';
  if (record(amount) && typeof amount.percent === 'number') return amount.percent === 0 ? 'zero' : 'percent';
  return 'custom';
}
const amountValue = (amount) => (typeof amount === 'number' ? amount : amount.percent);

function numLit(values) {
  const points = values.map((value, idx) => (value === null || value === undefined ? '' : `<c:pt idx="${idx}"><c:v>${num(value)}</c:v></c:pt>`)).join('');
  return `<c:numLit><c:formatCode>General</c:formatCode><c:ptCount val="${values.length}"/>${points}</c:numLit>`;
}

/**
 * One resolved error bar entry (core ResolvedChartErrorBars) as c:errBars, or '' when it draws nothing. `xy` writes c:errDir (a scatter
 * or bubble series); `color` is the a:solidFill child (an a:srgbClr or a:schemeClr element); `scale` is the slide's scale (its short edge
 * in pixels over 720), which turns the stroke's reference pixels into slide pixels.
 */
export function errorBarsXml(bar, {xy = false, color, scale = 1}) {
  const plus = amountKind(bar.plus), minus = amountKind(bar.minus);
  if (plus === 'zero' && minus === 'zero') return '';
  const type = plus === 'zero' ? 'minus' : minus === 'zero' ? 'plus' : 'both';
  const sides = [plus === 'zero' ? undefined : bar.plus, minus === 'zero' ? undefined : bar.minus].filter((side) => side !== undefined);
  const kinds = new Set([plus, minus].filter((kind) => kind !== 'zero'));
  const single = kinds.size === 1 && !kinds.has('custom') && new Set(sides.map(amountValue)).size === 1;
  let amounts;
  if (single) amounts = `<c:errValType val="${kinds.has('fixed') ? 'fixedVal' : 'percentage'}"/><c:noEndCap val="${bar.endCap ? 0 : 1}"/><c:val val="${num(amountValue(sides[0]))}"/>`;
  else {
    amounts = `<c:errValType val="cust"/><c:noEndCap val="${bar.endCap ? 0 : 1}"/>`;
    if (type !== 'minus') amounts += `<c:plus>${numLit(bar.plusValues)}</c:plus>`;
    if (type !== 'plus') amounts += `<c:minus>${numLit(bar.minusValues)}</c:minus>`;
  }
  const width = Math.round(bar.stroke.width * scale * EMU_PER_PIXEL);
  const line = width > 0
    ? `<a:ln w="${width}" cap="rnd"><a:solidFill>${color}</a:solidFill><a:prstDash val="${PRESET_DASH_VALUES[bar.stroke.dash] ?? 'solid'}"/><a:round/></a:ln>`
    : '<a:ln><a:noFill/></a:ln>';
  // CT_ErrBars: errDir?, errBarType, errValType, noEndCap?, plus?, minus?, val?, spPr?
  return `<c:errBars>${xy ? `<c:errDir val="${bar.axis === 'x' ? 'x' : 'y'}"/>` : ''}<c:errBarType val="${type}"/>${amounts}<c:spPr><a:noFill/>${line}<a:effectLst/></c:spPr></c:errBars>`;
}

/** The designer gray (the theme's text color with lumMod 33508 and lumOff 66492) as an a:schemeClr of `slot`. */
export function designerErrorColor(slot) {
  return `<a:schemeClr val="${slot}"><a:lumMod val="${DESIGNER.lumMod}"/><a:lumOff val="${DESIGNER.lumOff}"/></a:schemeClr>`;
}

/**
 * A finished chart part whose default error bars follow PowerPoint's background styles (`styles`, color-map-follow.js followStyles): the designer
 * gray only ever gets lighter than the text, so on a dark style it is nearly white. The same gray is written as a transform that is core's error bar
 * color there. `xml` unchanged without one.
 */
export function withErrorBarGray(xml, styles) {
  if (!styles?.candidates || !xml.includes('<c:errBars>')) return xml;
  const text = styles.candidates.find(role => role.value === 'tx1'), background = styles.candidates.find(role => role.value === 'bg1');
  const entry = followTransform(applyFollowTransform(text.own, DESIGNER), chartErrorBarColor(`#${background.other}`, `#${text.other}`).hex.slice(1), styles.candidates);
  return entry ? xml.replace(/<c:errBars>[\s\S]*?<\/c:errBars>/g, bars => bars.replace(designerErrorColor('tx1'), schemeXml(entry))) : xml;
}

/**
 * Writes each entry's c:errBars into the c:ser at its series position (the plotted series in part order: a scatter's Y series, a bar or
 * line chart's series). `colors[i]` is entry i's fill color element; `scale` the slide's scale (see errorBarsXml).
 */
export function applyChartErrorBars(xml, {bars, xy = false, colors, scale = 1}) {
  if (!bars?.length) return xml;
  let position = 0;
  return xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (ser) => {
    const index = position++;
    const own = bars.map((bar, entry) => ({bar, entry})).filter(({bar}) => bar.series === index);
    if (!own.length) return ser;
    const blocks = own.map(({bar, entry}) => errorBarsXml(bar, {xy, color: colors[entry], scale})).join('');
    if (!blocks) return ser;
    // Before the series' data: c:cat (bar, line), c:xVal (scatter, bubble) or c:val; c:errBars follows c:trendline and c:dLbls.
    const at = ['<c:cat>', '<c:xVal>', '<c:val>', '<c:yVal>'].map((tag) => ser.indexOf(tag)).filter((i) => i >= 0);
    const cut = at.length ? Math.min(...at) : ser.length - '</c:ser>'.length;
    return ser.slice(0, cut) + blocks + ser.slice(cut);
  });
}

/**
 * The offset series (the last c:ser of the part's stacked group, as the export appends it) moved first: c:idx 0 and c:order 0, every other
 * series one up, no fill and no line, no data labels (a deleted c:dLbls when `labels`, so a chart-wide label does not show on it), no c:dPt,
 * and its legend entry deleted.
 */
export function applyChartOffset(xml, {labels = false} = {}) {
  const group = /<c:(barChart|areaChart)>[\s\S]*?<\/c:\1>/.exec(xml);
  if (!group) return xml;
  const series = [...group[0].matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map((match) => match[0]);
  if (series.length < 2) return xml;
  const shift = (ser, by) => ser.replace(/(<c:idx val=")(\d+)("\/>)/, (_, a, value, b) => a + (Number(value) + by) + b).replace(/(<c:order val=")(\d+)("\/>)/, (_, a, value, b) => a + (Number(value) + by) + b);
  let offset = series[series.length - 1];
  offset = offset.replace(/(<c:idx val=")\d+("\/>)/, '$10$2').replace(/(<c:order val=")\d+("\/>)/, '$10$2');
  offset = offset.replace(/<c:dPt>[\s\S]*?<\/c:dPt>/g, '').replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g, '').replace(/<c:errBars>[\s\S]*?<\/c:errBars>/g, '');
  const properties = '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln><a:effectLst/></c:spPr>';
  offset = /<c:spPr>[\s\S]*?<\/c:spPr>/.test(offset) ? offset.replace(/<c:spPr>[\s\S]*?<\/c:spPr>/, properties) : offset.replace(/(<\/c:tx>)/, `$1${properties}`);
  if (labels) offset = offset.replace(/(<c:cat>|<c:val>)/, '<c:dLbls><c:delete val="1"/></c:dLbls>$1');
  let body = group[0];
  for (const ser of series) body = body.replace(ser, '\u0000');
  const rest = series.slice(0, -1).map((ser) => shift(ser, 1));
  let slot = 0;
  body = body.replace(/\u0000/g, () => (slot++ === 0 ? offset + rest.join('') : ''));
  let out = xml.slice(0, group.index) + body + xml.slice(group.index + group[0].length);
  // An existing deleted entry names its series by place, which moved up one.
  out = out.replace(/(<c:legendEntry>\s*<c:idx val=")(\d+)("\/>)/g, (_, a, value, b) => a + (Number(value) + 1) + b);
  out = out.replace(/(<c:legend>\s*<c:legendPos\b[^>]*\/>)/, '$1<c:legendEntry><c:idx val="0"/><c:delete val="1"/></c:legendEntry>');
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Import

const ACCENT = /^accent[1-6]$/;

/** A fill color element of a parsed a:solidFill: '#RRGGBB', an accent name, 'designer' (the designer gray), or undefined. */
function colorOf(fill) {
  if (!record(fill)) return undefined;
  const srgb = fill['a:srgbClr'];
  if (record(srgb) && /^[0-9A-Fa-f]{6}$/.test(String(srgb.val ?? ''))) return `#${String(srgb.val).toUpperCase()}`;
  const scheme = fill['a:schemeClr'];
  if (record(scheme)) {
    const value = String(scheme.val ?? '');
    const lumMod = Number(scheme['a:lumMod']?.val), lumOff = Number(scheme['a:lumOff']?.val);
    if ((value === 'tx1' || value === 'dk1') && lumMod === DESIGNER.lumMod && lumOff === DESIGNER.lumOff) return 'designer';
    // The same gray as withErrorBarGray writes it, or a highlight's muted color, which is a chart's default too.
    if ((value === 'tx1' || value === 'bg1') && scheme['a:satMod'] !== undefined && scheme['a:lumMod'] !== undefined) return 'designer';
    if (ACCENT.test(value) && scheme['a:lumMod'] === undefined && scheme['a:lumOff'] === undefined) return value;
  }
  return undefined;
}

const values = (node) => {
  const source = node?.['c:numLit'] ?? node?.['c:numRef']?.['c:numCache'];
  const count = Number(source?.['c:ptCount']?.val);
  if (!Number.isFinite(count) || count < 0) return undefined;
  const out = Array.from({length: Math.min(count, 100000)}, () => null);
  for (const point of asArray(source?.['c:pt'])) {
    const idx = Number(point?.idx), value = Number(point?.['c:v']);
    if (Number.isInteger(idx) && idx >= 0 && idx < out.length && Number.isFinite(value)) out[idx] = value;
  }
  return out;
};

/**
 * The c:errBars of a parsed c:ser as chart.errorBars entries without `series` (the caller names it), each with the custom lengths it
 * needs as columns: [{entry, columns: {plus?: number[], minus?: number[]}}]. `xy`: the series is a scatter or bubble series (its
 * c:errDir is kept, as `axis`). `scale` is the slide's scale: the line width comes back in reference pixels. `report` takes a note for
 * each bar that cannot be read. Both sides of a bar are written (a one-sided bar has an explicit 0), so the entry reads the same in any
 * engine.
 */
export function readNativeErrorBars(ser, {xy = false, scale = 1, report} = {}) {
  const out = [];
  for (const bars of asArray(ser?.['c:errBars'])) {
    if (!record(bars)) continue;
    const axis = xy && bars['c:errDir']?.val === 'x' ? 'x' : 'value';
    const type = bars['c:errBarType']?.val ?? 'both';
    const valueType = bars['c:errValType']?.val ?? 'fixedVal';
    if (!['both', 'plus', 'minus'].includes(type)) continue;
    let amount, columns = {};
    if (valueType === 'fixedVal' || valueType === 'percentage') {
      const value = Number(bars['c:val']?.val ?? 0);
      if (!Number.isFinite(value) || value < 0) continue;
      amount = valueType === 'fixedVal' ? value : {percent: value};
    } else if (valueType === 'cust') {
      const plus = type === 'minus' ? undefined : values(bars['c:plus']);
      const minus = type === 'plus' ? undefined : values(bars['c:minus']);
      if ((type !== 'minus' && !plus) || (type !== 'plus' && !minus)) continue;
      columns = {...(plus ? {plus} : {}), ...(minus ? {minus} : {})};
    } else {
      report?.({option: 'errorBars', message: `Native error bars of the type '${valueType}' (a standard error or deviation that PowerPoint computes from the data) have no OPF form; they are not imported.`});
      continue;
    }
    const entry = {};
    if (axis === 'x') entry.axis = 'x';
    if (amount !== undefined) {
      if (type === 'both') entry.plus = amount;
      else if (type === 'plus') Object.assign(entry, {plus: amount, minus: 0});
      else Object.assign(entry, {plus: 0, minus: amount});
    }
    if (bars['c:noEndCap']?.val === '1' || bars['c:noEndCap']?.val === 1 || bars['c:noEndCap']?.val === 'true') entry.endCap = false;
    const line = bars['c:spPr']?.['a:ln'];
    if (record(line) && line['a:noFill'] !== undefined) entry.stroke = 'none';
    else {
      const stroke = {};
      const color = colorOf(line?.['a:solidFill']);
      if (color && color !== 'designer') stroke.color = color;
      else if (!color && line?.['a:solidFill'] !== undefined) report?.({option: 'errorBars.stroke.color', message: 'A native error bar color that is neither a literal color, an accent nor the default gray is not imported; the bars take the default color.'});
      const width = Number(line?.w);
      if (Number.isFinite(width) && width > 0) {
        const pixels = Math.round(width / (EMU_PER_PIXEL * scale) * 100) / 100;
        if (pixels !== CHART_ERROR_BAR_WIDTH && pixels <= 64) stroke.width = pixels;
      }
      const dash = DASH_NAMES[line?.['a:prstDash']?.val];
      if (dash && dash !== 'solid') stroke.dash = dash;
      if (Object.keys(stroke).length) entry.stroke = stroke;
    }
    out.push({entry, columns, type});
  }
  return out;
}

/**
 * The offset of a stacked chart group: the name of its first series (in c:order) when that series has no fill and no line and its legend
 * entry is deleted (or the chart has no legend), else undefined. `names[i]` is series i's name, in the part's order.
 */
export function readNativeOffset(group, legend, names) {
  const series = asArray(group?.['c:ser']);
  if (series.length < 2) return undefined;
  const order = (ser, index) => {
    const value = Number(ser?.['c:order']?.val);
    return Number.isFinite(value) ? value : index;
  };
  const first = series.map((ser, index) => ({ser, index, order: order(ser, index)})).sort((a, b) => a.order - b.order || a.index - b.index)[0];
  if (first.index !== 0) return undefined;
  const properties = first.ser?.['c:spPr'];
  if (!record(properties) || properties['a:noFill'] === undefined || properties['a:ln']?.['a:noFill'] === undefined) return undefined;
  if (legend !== undefined) {
    const idx = Number(first.ser?.['c:idx']?.val ?? 0);
    const deleted = asArray(legend?.['c:legendEntry']).some((entry) => Number(entry?.['c:idx']?.val) === idx && ['1', 1, 'true', true].includes(entry?.['c:delete']?.val));
    if (!deleted) return undefined;
  }
  return names[0];
}
