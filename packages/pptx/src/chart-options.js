// RR-35: chart options (axis titles, legend position, data labels) in the PPTX export and import.
//
// Core owns the normalization and the per-type support table (`resolveChartOptions`, `chartOptionSupport`); the preview
// (opf-render) reads the same resolved options. This module writes them natively and reads them back:
//
//   classic charts   c:catAx/c:title and c:valAx/c:title (through the package writer's options), c:legend/c:legendPos (through the package writer's
//                    options), and a c:dLbls block per series and per chart group (post-processed XML, see `applyDataLabels`);
//   chartex charts   cx:axis/cx:title, cx:legend pos and cx:dataLabels pos (see chartex.js, which calls the helpers here).
//
// A chart that carries none of the three fields resolves to `active: false`; nothing below runs and its parts are unchanged.
import {labelStyleFromClassic} from './chart-form.js';
import {stripNumeralShape} from './numeral-shapes.js';
import {CHART_HEADER_MAX_LEGEND, chartLabelsAtFoot, chartOptionSupport, chartOptionTarget, resolveChartOptions, textColorForFill, withAxisTitles} from '@openpresentation/opf/composition';

const INACTIVE = Object.freeze({active: false, axisTitles: {}, diagnostics: []});

/** The resolved options of a chart. */
export function resolveChartOptionsFor(chart) {
  if (!chart || typeof chart !== 'object') return INACTIVE;
  return resolveChartOptions(chart, chartOptionTarget(chart.type));
}

export function reportChartOptionDiagnostics(resolved, path, onDiagnostic) {
  for (const diagnostic of resolved.diagnostics) onDiagnostic?.({...diagnostic, path: `${path}.${diagnostic.option}`});
}

const LEGEND_POS = Object.freeze({top: 't', bottom: 'b', left: 'l', right: 'r'});
const LEGEND_POS_BACK = Object.freeze({t: 'top', b: 'bottom', l: 'left', r: 'right'});

/** The package writer's addChart options for the legend and the axis titles; `{}` for a chart that uses neither. */
export function classicChartOptions(resolved, {labelColor, font, textSize}) {
  const out = {};
  if (resolved.legend === 'none') out.showLegend = false;
  else if (resolved.legend) Object.assign(out, {showLegend: true, legendPos: LEGEND_POS[resolved.legend]});
  const title = (axis, text) => ({
    [`show${axis}AxisTitle`]: true, [`${axis.toLowerCase()}AxisTitle`]: text,
    [`${axis.toLowerCase()}AxisTitleColor`]: labelColor, [`${axis.toLowerCase()}AxisTitleFontFace`]: font, [`${axis.toLowerCase()}AxisTitleFontSize`]: textSize / 100,
  });
  if (resolved.axisTitles.category) Object.assign(out, title('Cat', resolved.axisTitles.category));
  if (resolved.axisTitles.value) Object.assign(out, title('Val', resolved.axisTitles.value));
  return out;
}

// ---------------------------------------------------------------------------
// Classic data labels

const DLBL_POS = Object.freeze({center: 'ctr', 'inside-end': 'inEnd', 'inside-base': 'inBase', 'outside-end': 'outEnd', above: 't', below: 'b', left: 'l', right: 'r'});
const DLBL_POS_BACK = Object.freeze(Object.fromEntries(Object.entries(DLBL_POS).map(([key, value]) => [value, key])));
const INSIDE = new Set(['center', 'inside-end', 'inside-base']);
const escapeXml = value => String(value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'}[char]));

function labelText(color, size, font) {
  const face = escapeXml(font);
  return `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}" b="0" i="0" u="none" strike="noStrike"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill>` +
    `<a:latin typeface="${face}"/><a:ea typeface="${face}"/><a:cs typeface="${face}"/></a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;
}

// The flags and position of a label set, in CT_DLbls order after the text properties.
function labelFlags(labels, {leaderLines}) {
  const has = part => labels.content.includes(part) ? 1 : 0;
  return (labels.position === null ? '' : `<c:dLblPos val="${DLBL_POS[labels.position]}"/>`) +
    '<c:showLegendKey val="0"/>' +
    `<c:showVal val="${has('value')}"/><c:showCatName val="${has('category')}"/><c:showSerName val="0"/><c:showPercent val="${has('percent')}"/><c:showBubbleSize val="0"/>` +
    `<c:separator>${escapeXml(labels.separator)}</c:separator>` +
    (leaderLines ? '<c:showLeaderLines val="0"/>' : '');
}

// `shift` moves the label along the category axis, as a fraction of the chart's width, and `drop` down, as one of its height (c:manualLayout:
// an offset from the label's own place).
const dLbl = (index, color, labels, {size, font, shift = 0, drop = 0, plate}) =>
  `<c:dLbl><c:idx val="${index}"/>${shift || drop ? `<c:layout><c:manualLayout><c:x val="${shift}"/><c:y val="${drop}"/></c:manualLayout></c:layout>` : ''}<c:numFmt formatCode="General" sourceLinked="0"/><c:spPr>${plate ? `<a:solidFill><a:srgbClr val="${plate}"/></a:solidFill>` : '<a:noFill/>'}<a:ln><a:noFill/></a:ln></c:spPr>${labelText(color, size, font)}${labelFlags(labels, {leaderLines: false})}</c:dLbl>`;

/**
 * Rewrite the c:dLbls of a generated classic chart for the resolved data labels. The package writer writes labels per series and per
 * chart group, with a "General" or "#,##0" number format that differs by type and, on pie and doughnut charts, per point
 * overrides that hide every label; this writes one consistent block everywhere:
 *
 *   - the General number format (the preview prints values the same way) and an explicit separator;
 *   - c:dLblPos only where the chart type has a position choice (core's support table; area, doughnut and radar have none);
 *   - the label text color: the chart text color outside a mark, the contrasting color (core's `textColorForFill`, as the
 *     preview) inside one, per series, and per point on pie and doughnut charts.
 *
 * FA-14: with a chart highlight (`info.highlight`, src/chart-highlight.js) `palette` holds the highlight-aware series colors, and a
 * label inside a mark whose color differs per point (pie and doughnut slices, columns and bars with a category highlight) is written
 * per point with the color that contrasts with that point's fill.
 *
 * opf#1895: `areaLabels` holds, per series and point of an area chart, `{shift, lone}` (core chartAreaLabels) or null: the labels at the ends
 * of an area stand inside it, and a lone value's label, which has no area behind it, takes the chart text color.
 * opf#1900: `drop` moves a label into the part of its area that shows, and `behind` names the series in front where none does.
 *
 * opf#1905: `comboLabels` holds, per series and point of a combo chart, core's place for the label (chartComboLabels) or null. A label that
 * does not stand at its series' default is written with its own position; the default stays on the series, so an import reads it.
 *
 * opf#2092: `moved` holds, per series and point, core's place for a label off a line the chart draws (chartLabelPlaces) or null; one with `plate`
 * stands on a fill, of `surface` or of the mark it lies in. The series' block keeps the default, as in a combo chart.
 *
 * `info`: {resolved, kind, palette (series colors, hex without #), labelColor, font, textSize, pointCount, highlight?}.
 */
export function applyDataLabels(xml, info) {
  // FA-15: a combo chart labels its column group like clustered columns and its line groups like line points (core's
  // `linePosition`); the series colors run on across the groups.
  if (info.kind === 'combo') {
    let offset = 0, first = 0;
    return xml.replace(/<c:(barChart|lineChart)>[\s\S]*?<\/c:\1>/g, (group, element) => {
      const line = element === 'lineChart';
      const dataLabels = line ? {...info.resolved.dataLabels, position: info.resolved.dataLabels.linePosition ?? 'above'} : info.resolved.dataLabels;
      const palette = info.palette.slice(offset).concat(info.palette.slice(0, offset));
      const count = group.match(/<c:ser>/g)?.length ?? 0, places = info.comboLabels?.slice(first, first + count);
      offset = (offset + count) % Math.max(1, info.palette.length);
      first += count;
      return applyDataLabels(group, {...info, comboLabels: places, kind: line ? 'line' : 'bar', palette, resolved: {...info.resolved, dataLabels}});
    });
  }
  const {resolved, kind, palette, labelColor, background, font, textSize, pointCount, highlight, areaLabels, comboLabels, moved, surface, ringPlaces} = info;
  // OPF 0.40: the labels around a ring are set by their shift (`ringPlaces`): a doughnut has no c:dLblPos.
  const around = kind === 'doughnut' && resolved.dataLabels.position === 'outside-end', labels = around ? {...resolved.dataLabels, position: null} : resolved.dataLabels;
  // Where the label sits on its mark: a bar or pie label placed inside the mark, and the labels of an area or a doughnut ring,
  // take the color that contrasts with the mark; every other label keeps the chart text color (as the preview does).
  const inside = kind === 'area' || (kind === 'doughnut' && !around) || (['bar', 'pie', 'histogram', 'pareto', 'waterfall'].includes(kind) && INSIDE.has(labels.position));
  // DD-01: the text color, else the slide's background color, else black or white (the preview's labelFill).
  const contrast = fill => String(textColorForFill(`#${fill}`, `#${labelColor}`, background)).replace(/^#/, '').toUpperCase();
  const own = places => (places ?? []).map((place, index) => place && (place.position !== labels.position || place.on !== undefined || place.plate)
    ? dLbl(index, place.on !== undefined ? contrast(place.on) : labelColor, {...labels, position: place.position}, {size: textSize, font, plate: place.plate}) : '').join('');
  // A moved label: its own position and offset, the color that contrasts with the mark where it lies in one, and a fill where nothing is free.
  const away = (index, place, color, area, fills) => {
    const position = labels.position === null ? null : place.position, on = kind === 'area' ? area?.lone ? undefined : area?.behind !== undefined ? palette[area.behind % palette.length] : fills?.[index] ?? fills?.series : kind === 'bar' && INSIDE.has(position) ? fills?.[index] ?? fills?.series : undefined;
    return dLbl(index, on === undefined ? labelColor : contrast(on), {...labels, position}, {size: textSize, font, shift: (area?.shift ?? 0) + place.shift, drop: (area?.drop ?? 0) + place.drop, plate: place.plate ? String(on ?? surface).slice(0, 6) : undefined});
  };
  const block = (color, {points = 0, leaderLines = false, fills, places = [], placed, aside} = {}) =>
    `<c:dLbls>${placed ? own(placed) : Array.from({length: Math.max(points, places.length, aside?.length ?? 0)}, (_, index) => aside?.[index] ? away(index, aside[index], color, places[index], fills) : index >= points && !places[index]?.shift && !places[index]?.drop && !places[index]?.lone && places[index]?.behind === undefined ? ''
      : dLbl(index, places[index]?.lone || !inside ? labelColor : places[index]?.behind !== undefined ? contrast(palette[places[index].behind % palette.length]) : index < points ? contrast(fills?.[index] ?? palette[index % palette.length]) : color, labels, {size: textSize, font, shift: places[index]?.shift, drop: places[index]?.drop})).join('')}` +
    `<c:numFmt formatCode="General" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${labelText(color, textSize, font)}${labelFlags(labels, {leaderLines})}</c:dLbls>`;
  const circular = kind === 'pie' || kind === 'doughnut';
  const replaceBlocks = (text, make) => text.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g, existing => make(existing));
  // Series-level blocks first (the color follows the series), then the group-level block each chart group carries.
  let seriesIndex = 0;
  const withSeries = xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => {
    const index = seriesIndex++;
    const color = inside && !circular ? contrast(palette[index % palette.length]) : labelColor;
    const fills = highlight?.pointFills(index);
    const points = circular ? pointCount : inside && fills ? fills.length : 0;
    const aside = moved?.[index], own = aside && Object.assign([...(fills ?? [])], {series: palette[index % palette.length]});
    // A scatter chart's labels are set on its chart group: a series with moved labels states them itself.
    const seat = aside?.some(Boolean) && !ser.includes('<c:dLbls>') ? ser.replace(/<c:trendline>|<c:errBars>|<c:xVal>/, head => `<c:dLbls></c:dLbls>${head}`) : ser;
    return replaceBlocks(seat, existing => block(color, {points, fills: own ?? fills, aside, places: areaLabels?.[index] ?? (around ? ringPlaces : undefined), placed: comboLabels?.[index], leaderLines: /<c:showLeaderLines\b/.test(existing)}));
  });
  const outside = withSeries.split(/(<c:ser>[\s\S]*?<\/c:ser>)/);
  const groupLevel = outside.map((part, index) => index % 2 ? part : replaceBlocks(part, existing => block(labelColor, {leaderLines: /<c:showLeaderLines\b/.test(existing)}))).join('');
  // A chart type without a series- or group-level c:dLbls (scatter and radar carry only the group one) is covered above; one with
  // neither is left as written (every generated type has at least one).
  return groupLevel;
}

/**
 * opf#1415: every data label of a classic chart part on one line, as the preview draws it. The preview never wraps a chart's data
 * labels: a value label, an end label ("31 Self-serve"), a slice or ring name and a reference label each take the width of their text
 * (an authored line break in a reference label is its own paragraph). PowerPoint wraps an automatic label at its own width limit, so a
 * series name at the end of a line in a small chart broke onto two lines. Every text body inside a c:dLbls (the c:txPr of each label
 * set and point, and the c:tx c:rich of a label with its own text) gets `wrap="none"` on its a:bodyPr, unless it names a wrap of its
 * own. Axis titles, tick labels, the legend and the chart title keep their bodies.
 */
export function noWrapDataLabels(xml) {
  return xml.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g, block => block.replace(/<a:bodyPr\b([^>]*?)(\/?)>/g, (body, attributes, close) => /\bwrap="/.test(attributes) ? body : `<a:bodyPr${attributes} wrap="none"${close}>`));
}

// ---------------------------------------------------------------------------
// Import (classic)

const asArray = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const text = node => {
  if (node === undefined || node === null) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(text).join('');
  return node['#text'] !== undefined ? String(node['#text']) : '';
};
const flag = node => node !== undefined && node?.val !== '0' && node?.val !== 'false' && node?.val !== 0;

// The rich-text paragraphs of a c:title (or cx:txData), joined into one plain string; undefined when the title carries no text.
function titleString(title) {
  const rich = title?.['c:tx']?.['c:rich'];
  if (!rich) return undefined;
  const value = asArray(rich['a:p']).map(paragraph => asArray(paragraph['a:r']).map(run => text(run['a:t'])).join('')).join(' ').trim();
  return value || undefined;
}

/**
 * The options of a parsed classic chart (fast-xml-parser, prefixes kept, attributes plain): `{axes?, legend?, dataLabels?}`
 * plus `notes` naming what the three fields cannot express. `defaults` is what an export writes without the field:
 * `{legend: 'right' | undefined}` (a legend at the right of multi-series, pie and doughnut charts) and the chart kind. `layer` says what an
 * export of the LH-81 header row left in the part: `{header, headerLegend}`, and `direct` when its labels are LH-105's direct labels.
 */
export function chartOptionsFromClassic(chartSpace, {chartNode, target, seriesCount, circular, scatter, seriesFormats = [], combo, layer = {}, readColor}) {
  const chart = chartSpace?.['c:chart'];
  const plotArea = chart?.['c:plotArea'];
  const out = {};
  const notes = [];

  const axisTitles = {};
  if (scatter) {
    const [x, y] = asArray(plotArea?.['c:valAx']);
    const xTitle = titleString(x?.['c:title']), yTitle = titleString(y?.['c:title']);
    if (xTitle) axisTitles.category = xTitle;
    if (yTitle) axisTitles.value = yTitle;
  } else if (!circular) {
    const category = titleString(asArray(plotArea?.['c:catAx'])[0]?.['c:title']), value = titleString(asArray(plotArea?.['c:valAx'])[0]?.['c:title']);
    if (category) axisTitles.category = category;
    if (value) axisTitles.value = value;
    // FA-15: a combo chart's secondary value axis title.
    const secondary = titleString(combo?.secondaryValueAxis?.['c:title']);
    if (secondary) axisTitles.secondary = secondary;
  }
  if (Object.keys(axisTitles).length) out.axes = withAxisTitles(undefined, axisTitles);

  // 0.38: a stock chart shows no legend unless chart.legend asks for one.
  const defaultLegend = (circular || seriesCount > 1) && target?.kind !== 'stock';
  // LH-81: a column, bar, line, area or combo chart of two to four series shows its legend in the header row by default. A chart an export
  // laid the header row out for (`layer.header`: a caption title or a top legend at a manual position) imports its legend, the header one
  // or the side one it fell back to, as no option; any other such chart records the legend it has, which is then not the default.
  const headerKind = target !== undefined && ['bar', 'line', 'area', 'combo'].includes(target.kind) && seriesCount >= 2 && seriesCount <= CHART_HEADER_MAX_LEGEND;
  const legend = chart?.['c:legend'];
  if (legend) {
    const pos = legend['c:legendPos']?.val ?? 'r';
    const mapped = LEGEND_POS_BACK[pos];
    if (!mapped) notes.push({option: 'legend', message: `The legend position '${pos}' (top right) has no OPF equivalent; it imports as 'right'.`});
    const position = mapped ?? 'right';
    if (layer.header) {
      if (!(position === 'right' || (position === 'top' && layer.headerLegend))) out.legend = position;
    } else if (headerKind || !(defaultLegend && (position === 'right' || (position === 'bottom' && layer.radarLegend)))) out.legend = position;
  } else if (defaultLegend && !layer.direct) out.legend = 'none';

  // LH-105: the direct labels an export writes in place of a legend (series names at the line ends, category names on the slices) are
  // the default, not an option (src/chart-direct-labels.js `directLabelDefaults`).
  const dataLabels = layer.direct ? undefined : classicDataLabels(chartNode, target, notes, seriesFormats, combo, block => readColor ? labelStyleFromClassic(block, {textSizes: chartTextSizesOf(chartSpace), readColor}) : {});
  if (dataLabels !== undefined) out.dataLabels = dataLabels;
  return {options: out, notes};
}

// The sizes (hundredths of a point) the chart writes its other text in: its axes', its legend's and its own.
function chartTextSizesOf(chartSpace) {
  const chart = chartSpace?.['c:chart'], plotArea = chart?.['c:plotArea'];
  return [...['c:catAx', 'c:valAx', 'c:dateAx'].flatMap(name => asArray(plotArea?.[name])), chart?.['c:legend'], chartSpace]
    .map(node => Number(asArray(node?.['c:txPr']?.['a:p'])[0]?.['a:pPr']?.['a:defRPr']?.sz)).filter(Number.isFinite);
}

function classicDataLabels(chartNode, target, notes, seriesFormats = [], combo, styleOf = () => ({})) {
  const series = asArray(chartNode?.['c:ser']);
  // The labels the chart shows: the first series' block when it has one (the package writer writes pie and doughnut visibility as per
  // point overrides), else the chart group's block.
  const serLabels = series.map(entry => entry?.['c:dLbls']).find(block => block !== undefined);
  const block = serLabels ?? chartNode?.['c:dLbls'];
  if (!block) return undefined;
  // 0.38: on an XY chart a deleted point label (a plain scatter's dataLabels.marks 'highlighted') hides one point; it is not the labels'
  // pattern.
  const points = asArray(block['c:dLbl']).filter(point => target?.kind !== 'scatter' || !flag(point?.['c:delete']));
  // LH-92: a point that names its doughnut ring (the series name on one slice) is not the labels' pattern; read another point.
  const pattern = points.filter(point => !flag(point?.['c:showSerName']));
  const pool = pattern.length ? pattern : points;
  // opf#1905 and opf#2092: point labels with their own position are core's own places; the series' block states what the author chose.
  const placed = combo || ['bar', 'line', 'scatter'].includes(target?.kind), states = ['c:showCatName', 'c:showVal', 'c:showPercent'].some(name => flag(block[name]));
  const source = points.length && !(placed && block['c:dLblPos'] && states) ? pool.find(point => String(point?.['c:idx']?.val) === '0') ?? pool[0] : block;
  const content = [];
  if (flag(source['c:showCatName'])) content.push('category');
  if (flag(source['c:showVal'])) content.push('value');
  if (flag(source['c:showPercent'])) content.push('percent');
  if (!content.length) return undefined;
  for (const hidden of ['c:showSerName', 'c:showLegendKey', 'c:showBubbleSize']) {
    if (flag(source[hidden])) notes.push({option: 'dataLabels', message: `Data labels that show ${hidden.slice(6)} cannot be expressed; only category, value and percent import.`});
  }
  const support = target ? chartOptionSupport(target) : undefined;
  // LH-106: without the numeral-shape prefix the export writes for the slide language (src/numeral-shapes.js).
  const numberFormat = stripNumeralShape(source['c:numFmt']?.formatCode ?? block['c:numFmt']?.formatCode);
  // RR-54: a label format that is a series' own number format imports with that column's format (or its own note).
  if (numberFormat && numberFormat !== 'General' && numberFormat !== '#,##0' && numberFormat !== '0%' && !seriesFormats.includes(numberFormat)) notes.push({option: 'dataLabels', message: `The label number format '${numberFormat}' cannot be expressed; labels import in the General format.`});
  const out = {};
  let position = DLBL_POS_BACK[(placed ? block['c:dLblPos']?.val : undefined) ?? source['c:dLblPos']?.val ?? block['c:dLblPos']?.val];
  if (combo) {
    // FA-15: one OPF position covers both parts. A line position the columns cannot take (below, left, right) was asked for the
    // lines; otherwise the column position (center, inside-end, inside-base) is the one, and 'center' is written to both.
    const lineSeries = asArray(combo.lineNode?.['c:ser']).map(entry => entry?.['c:dLbls']).find(entry => entry !== undefined) ?? combo.lineNode?.['c:dLbls'];
    const linePosition = DLBL_POS_BACK[lineSeries?.['c:dLblPos']?.val];
    if (['below', 'left', 'right'].includes(linePosition)) position = linePosition;
  }
  const supported = support?.dataLabels.positions ?? [];
  // Under error bars the labels of a clustered column or bar chart sit at the foot by default (core chartLabelsAtFoot).
  const errorBars = series.flatMap(entry => asArray(entry?.['c:errBars']));
  const defaultPosition = chartLabelsAtFoot({errorBars}, target) ? 'inside-base' : support?.dataLabels.defaultPosition;
  if (position && position !== defaultPosition) {
    if (!support || supported.includes(position)) out.position = position;
    else notes.push({option: 'dataLabels.position', message: `The label position '${position}' is not available on this chart type; it imports as the default.`});
  }
  const separator = text(source['c:separator'] ?? block['c:separator']);
  if (content.length > 1 && separator && separator !== ', ') out.separator = separator;
  const nonDefaultContent = !(content.length === 1 && content[0] === 'value');
  if (nonDefaultContent) out.content = content;
  // OPF 0.40: a doughnut's labels moved out of their ring, and the labels' own size, color and box (src/chart-form.js).
  if (target?.kind === 'doughnut' && series.length === 1 && points.length && points.every(point => aroundRing(point))) out.position = 'outside-end';
  if (target && LABEL_STYLE_KINDS.has(target.kind)) Object.assign(out, styleOf(block));
  return Object.keys(out).length ? out : 'all';
}

const LABEL_STYLE_KINDS = new Set(['bar', 'line', 'area', 'pie', 'doughnut', 'scatter', 'radar', 'combo']);
// A slice's label that stands well off the middle of its slice, by its own shift.
const aroundRing = point => { const layout = point?.['c:layout']?.['c:manualLayout'], shift = name => Math.abs(Number(layout?.[name]?.val ?? 0)); return Math.max(shift('c:x'), shift('c:y')) > 0.05; };

/**
 * FR-20: `chart.colorBy: category` from a classic chart: a column or bar chart (not stacked) of one series whose group says c:varyColors
 * and whose points carry their own fill (c:dPt). The points' fills are the colors, in category order: an sRGB color as `#RRGGBB` and a
 * bare theme color as its slot name (`accent2`); a theme color with transforms is a softened palette color (LH-105), which no entry
 * states, so a chart with one imports `colorBy` alone. Returns undefined for any other chart.
 */
export function classicColorBy(chartNode, {target, seriesCount}) {
  if (target?.kind !== 'bar' || target.stacked || seriesCount !== 1 || !flag(chartNode?.['c:varyColors'])) return undefined;
  const points = asArray(asArray(chartNode?.['c:ser'])[0]?.['c:dPt']);
  if (!points.length) return undefined;
  const colors = [];
  let stated = true;
  for (const point of points) {
    const index = Number(point?.['c:idx']?.val), solid = point?.['c:spPr']?.['a:solidFill'];
    const srgb = solid?.['a:srgbClr'], scheme = solid?.['a:schemeClr'];
    const plain = node => node && typeof node === 'object' && Object.keys(node).every(key => key === 'val');
    // E5: an sRGB color with an alpha of its own (a translucent or invisible bar) reads as #RRGGBBAA.
    const alpha = srgb && typeof srgb === 'object' && Object.keys(srgb).every(key => key === 'val' || key === 'a:alpha') ? Number(srgb['a:alpha']?.val) : Number.NaN;
    const alphaByte = Number.isFinite(alpha) && alpha >= 0 && alpha < 100000 ? Math.round(alpha / 100000 * 255).toString(16).padStart(2, '0').toUpperCase() : undefined;
    const color = alphaByte && /^[0-9A-Fa-f]{6}$/.test(String(srgb.val)) ? `#${String(srgb.val).toUpperCase()}${alphaByte}`
      : plain(srgb) && /^[0-9A-Fa-f]{6}$/.test(String(srgb.val)) ? `#${String(srgb.val).toUpperCase()}` : plain(scheme) && /^(accent[1-6]|dk[12]|lt[12])$/.test(String(scheme.val)) ? String(scheme.val).replace(/^dk/, 'dark').replace(/^lt/, 'light') : undefined;
    if (!Number.isInteger(index) || index < 0 || index >= 24 || color === undefined) { stated = false; break; }
    colors[index] = color;
  }
  // Every category up to the last colored one has its color, or the list is not stated.
  if (stated && (colors.length === 0 || colors.some(color => color === undefined) || colors.length !== [...colors].filter(Boolean).length)) stated = false;
  return {colorBy: 'category', ...(stated ? {colors} : {})};
}

/** The core option target of a chart type id (undefined for an id outside the catalog). */
export function chartTargetFor(typeId) {
  return chartOptionTarget(typeId);
}

// ---------------------------------------------------------------------------
// Import (chartex)

const CX_POSITION_BACK = Object.freeze({ctr: 'center', inEnd: 'inside-end', inBase: 'inside-base', outEnd: 'outside-end', l: 'left', r: 'right'});
const cxFlag = value => value === '1' || value === 'true' || value === true || value === 1;

function axisTitleText(axis) {
  const value = axis?.['cx:title'];
  // Rich text (what PowerPoint writes for a typed title, and what this exporter writes) or cached formula text (cx:txData/cx:v).
  const rich = value?.['cx:tx']?.['cx:rich'];
  if (rich) {
    const typed = asArray(rich['a:p']).map(paragraph => asArray(paragraph['a:r']).map(run => text(run['a:t'])).join('')).join(' ').trim();
    if (typed) return typed;
  }
  const v = value?.['cx:tx']?.['cx:txData']?.['cx:v'];
  return v === undefined ? undefined : (text(v).trim() || undefined);
}

/**
 * The options of a parsed cx:chartSpace: `{axes?, legend?, dataLabels?}` plus `notes`. A chartex export without the option
 * writes the construct's defaults (a right legend on a multi-series box-and-whisker chart; category names on a treemap, values
 * on a funnel), so only what differs from them is returned.
 */
export function chartOptionsFromChartex(space, {type, seriesCount}) {
  const chart = space?.['cx:chart'];
  const out = {};
  const notes = [];
  const axes = asArray(chart?.['cx:plotArea']?.['cx:axis']);
  const axisTitles = {};
  const category = axisTitleText(axes.find(axis => String(axis?.id) === '0')), value = axisTitleText(axes.find(axis => String(axis?.id) === '1'));
  if (category) axisTitles.category = category;
  if (value) axisTitles.value = value;
  if (Object.keys(axisTitles).length) out.axes = withAxisTitles(undefined, axisTitles);

  const boxWhisker = type === 'box-and-whisker';
  const legend = chart?.['cx:legend'];
  if (legend) {
    const mapped = LEGEND_POS_BACK[legend.pos ?? 'r'] ?? 'right';
    if (boxWhisker && !(seriesCount > 1 && mapped === 'right')) out.legend = mapped;
    else if (!boxWhisker) notes.push({option: 'legend', message: `The '${type}' chart's legend has no OPF option; it is not imported.`});
  } else if (boxWhisker && seriesCount > 1) out.legend = 'none';

  const series = asArray(chart?.['cx:plotArea']?.['cx:plotAreaRegion']?.['cx:series']).find(entry => entry?.ownerIdx === undefined);
  const labels = series?.['cx:dataLabels'];
  const defaultContent = type === 'treemap' || type === 'sunburst' ? ['category'] : type === 'funnel' ? ['value'] : undefined;
  // LH-107: a waterfall's signed values (a "+" format, core waterfallSignedFormat; a format with `;` sections is the column's own, which
  // carries its signs) are its default labels, not an option.
  const signed = type === 'waterfall' && /^"\+"|;/.test(String(stripNumeralShape(labels?.['cx:numFmt']?.formatCode) ?? ''));
  if (labels && !signed) {
    const visibility = labels['cx:visibility'] ?? {};
    const content = [];
    if (cxFlag(visibility.categoryName)) content.push('category');
    if (cxFlag(visibility.value)) content.push('value');
    if (cxFlag(visibility.seriesName)) notes.push({option: 'dataLabels', message: 'Chartex data labels that show the series name cannot be expressed; only category and value import.'});
    const position = CX_POSITION_BACK[labels.pos];
    const support = chartOptionSupport(chartOptionTarget(type) ?? {kind: type});
    const isDefault = defaultContent && content.length === defaultContent.length && content.every((part, index) => part === defaultContent[index]) && (!position || position === 'center');
    const separator = text(labels['cx:separator']);
    const result = {};
    if (!(content.length === 1 && content[0] === 'value')) result.content = content.length ? content : undefined;
    if (position && position !== support?.dataLabels.defaultPosition && (support?.dataLabels.positions ?? [position]).includes(position)) result.position = position;
    if (content.length > 1 && separator && separator !== ', ') result.separator = separator;
    for (const key of Object.keys(result)) if (result[key] === undefined) delete result[key];
    if (content.length && !(isDefault && !result.separator)) out.dataLabels = Object.keys(result).length ? result : 'all';
    else if (!content.length && defaultContent) out.dataLabels = 'none';
  // LH-107: a waterfall without labels was exported with `dataLabels: "none"` (or with labels too wide to fit, which draws the same).
  } else if (!signed && (defaultContent || type === 'waterfall')) out.dataLabels = 'none';
  return {options: out, notes};
}
