// LH-93: sibling charts that share one value axis (LH-33) also share one plot height.
//
// A shared axis only lets charts be read against each other when equal values also stand equally tall, so the plots of the charts must
// be of one height too. Each engine lays a chart's plot out from its own header row, legend, axis titles, tick labels and category
// labels, so a legend or an axis title on one sibling made its plot shorter. Composition now computes the inner plot box of each column,
// line or area chart of a shared set the way the preview lays it out (chartPlotInset), and gives the set one plot height: siblings side
// by side keep one baseline and one top, and siblings in different rows take the shortest plot's height on their own baseline. The plot
// is stored as an inset from the chart box (ChartLayer.plot); the preview draws its plot there and the PPTX export writes it as the
// plot area's manual layout (c:plotArea c:manualLayout, layoutTarget inner), so PowerPoint draws the same plot.
import {chartAxisScale, chartTextSize, type ChartValueAxis} from './chart-axis.js';
import {chartNumber, formatDataNumber, numberFormatError, resolveChartData, type ResolvedChartData} from './chart-data.js';
import {chartDrawPlan} from './chart-fallback.js';
import {columnValueLabel, type ChartLayer, type ChartPlotInset} from './chart-layer.js';
import {horizontalBarPlot} from './chart-marks.js';
import {chartAxisFontPx} from './chart-style.js';
import {chartLabelText, chartOptionTarget, resolveChartOptions} from './chart-options.js';
import {groupNumber, groupsAxisTicks, groupsDataRange} from './number-grouping.js';
import {formatNumber, formatPercentNumber} from './numerals.js';

interface Box { x: number; y: number; width: number; height: number }

/** The geometry a chart's plot is laid out with. Lengths are slide pixels. */
export interface ChartPlotGeometry {
  box: Box;
  /** `min(slide width, slide height) / 720`. */
  scale: number;
  minFontSizePx?: number;
  /** The width of `text` at `size` px in the deck's body font at weight 400. */
  measure: (text: string, size: number) => number;
  direction?: 'ltr' | 'rtl';
  language?: string;
}

/** The vertical category charts (column, line, area) whose plot the preview lays out under a horizontal category axis. */
const VERTICAL: Readonly<Record<string, {key?: 'line'; percent?: boolean}>> = {
  column: {}, 'stacked-column': {}, '100pct-stacked-column': {percent: true},
  line: {key: 'line'}, 'line-with-markers': {key: 'line'}, 'stacked-line': {key: 'line'}, 'stacked-line-with-markers': {key: 'line'},
  '100pct-stacked-line': {key: 'line', percent: true}, '100pct-stacked-line-with-markers': {key: 'line', percent: true},
  area: {}, 'stacked-area': {}, '100pct-stacked-area': {percent: true},
  combo: {key:'line'},
};

// Whitespace that may split a category label; no-break spaces stay inside their word (the preview's rule).
export const BREAKABLE = /[^\S  ﻿]+/u;

/**
 * FR-20 (E5): the lines of a category label. A line break the author wrote ('\n', '\r\n' or '\r') starts a new line, in both engines and
 * in PowerPoint (which shows a line break in a category's text); each line is trimmed and empty lines are dropped. A label without a
 * break is one entry, as written.
 */
export function categoryLabelLines(value: unknown): string[] {
  const text = value === null || value === undefined ? '' : String(value);
  if (!/[\r\n]/.test(text)) return [text];
  const lines = text.split(/\r\n|\r|\n/).map(line => line.trim()).filter(Boolean);
  return lines.length ? lines : [''];
}

/** FR-20 (E5): the width of a category label: its widest line. */
export function categoryLabelWidth(value: unknown, width: (text: string) => number): number {
  return Math.max(0, ...categoryLabelLines(value).map(line => line ? width(line) : 0));
}
const ELLIPSIS = '…';
const clean = (value: number): number => { const rounded = Number(value.toPrecision(12)); return Object.is(rounded, -0) ? 0 : rounded; };
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A value axis tick as the preview labels it: a percentage on a 100% chart, else the first series' number format, else General. LH-141:
 * with `group` (an axis without a format whose ticks are whole numbers of four digits, `groupsAxisTicks`) the tick groups its thousands by the language.
 */
export function tickLabel(value: number, percent: boolean, format: string | undefined, group?: {language?: string}, language = group?.language): string {
  // LH-106: every tick is in the language's numbering system (formatNumber), grouped or not.
  if (percent) return formatPercentNumber(clean(value * 100), language);
  if (format === undefined) return group ? groupNumber(clean(value), group.language) : formatNumber(clean(value), language);
  return formatDataNumber(clean(value), format, language);
}

/** The least room, in text sizes, in which an upright category label is cut (about eight characters); with less, labels are skipped. */
const CUT_LABEL_ROOM = 4;
/** The least distance between such labels, in text sizes: their letters stay clear of each other. */
const CUT_LABEL_PITCH = 0.95;

/** From this many words the two-line split of a category label is searched for, not tried at every word. */
const MANY_WORDS = 64;

/**
 * opf#1910: a category label cut to `limit` at its start ("…number 7"), for names that begin alike and would look the same cut at their end.
 * It starts at a whole word where one is left.
 */
export function categoryLabelEnd(text: string, limit: number, width: (text: string) => number): string {
  if (width(text) <= limit) return text;
  const chars = Array.from(text);
  let low = 0, high = chars.length - 1;
  while (low < high) { const middle = Math.ceil((low + high) / 2); if (width(ELLIPSIS + chars.slice(-middle).join('').trimStart()) <= limit) low = middle; else high = middle - 1; }
  if (!low) return ELLIPSIS;
  const kept = chars.slice(-low).join('');
  return ELLIPSIS + (/\s/.test(chars[chars.length - low - 1]!) ? kept.trimStart() : kept.replace(/^\S*\s+(?=\S)/, ''));
}

/**
 * The room the category labels take under a plot (the preview's planBottomLabels): one line, or two when a label with spaces only fits
 * its band on two; else labels turned 45 or 90 degrees, as long as they fit `cap`; else labels turned 90 degrees and cut at `cap`, at their end or, where that leaves two the same, at their start; else,
 * where that leaves too little of them or two the same, every n-th label on one line. `every` is that n and `angle` the turn, which the
 * PowerPoint export writes where its plot has a fixed box.
 */
export function categoryLabelPlan(labels: readonly string[], plot: {x: number; width: number}, cap: number, leftLimit: number, m: {width: (text: string) => number; fontPx: number; lineHeight: number}): {reserve: number; every: number; angle: 0 | 45 | 90} {
  const count = labels.length;
  if (!count) return {reserve: m.lineHeight, every: 1, angle: 0};
  const band = plot.width / count, gap = m.fontPx * 0.1, lineH = m.fontPx * 1.22;
  const minX = plot.x - m.fontPx * 0.5, maxX = plot.x + plot.width + m.fontPx * 0.5, limit = Math.max(1, maxX - minX);
  const allowTwo = cap >= m.lineHeight + lineH - 0.01;
  // FR-20 (E5): a label with line breaks of its own is set on those lines (its width the widest); turned, it is one line.
  const authored = labels.map(text => categoryLabelLines(text));
  const flat = authored.map(lines => lines.join(' '));
  const widths = flat.map(text => text ? m.width(text) : 0);
  const two = (text: string): number | undefined => {
    const words = text.split(BREAKABLE).filter(Boolean);
    let best: number | undefined;
    let from = 1, to = words.length;
    // A label of very many words is measured near the split where the two lines are about equal, not at every split (as render's twoLines).
    if (words.length > MANY_WORDS) {
      let low = 1, high = words.length - 1;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (m.width(words.slice(0, middle).join(' ')) < m.width(words.slice(middle).join(' '))) low = middle + 1;
        else high = middle;
      }
      from = Math.max(1, low - 2);
      to = Math.min(words.length, low + 3);
    }
    for (let split = from; split < to; split++) {
      const width = Math.max(m.width(words.slice(0, split).join(' ')), m.width(words.slice(split).join(' ')));
      if (best === undefined || width < best - 1e-9) best = width;
    }
    return best;
  };
  const ellipsized = (text: string, limit: number): string => {
    const chars = Array.from(text);
    const fits = (length: number) => m.width(chars.slice(0, length).join('').trimEnd() + ELLIPSIS) <= limit;
    let low = 0, high = chars.length;
    while (low < high) { const middle = Math.ceil((low + high) / 2); if (fits(middle)) low = middle; else high = middle - 1; }
    return chars.slice(0, low).join('').trimEnd() + ELLIPSIS;
  };
  type Option = {n: number; reserve: number; angle: 0 | 45 | 90};
  const horizontal = (n: number): Option | undefined => {
    const slot = n * band - gap;
    let prevRight = -Infinity, rows = 1;
    for (let i = 0; i < count; i += n) {
      let width = widths[i]!, lines = 1;
      if (authored[i]!.length > 1) { width = categoryLabelWidth(labels[i], m.width); lines = authored[i]!.length; }
      else if (width > slot && allowTwo) { const split = two(flat[i]!); if (split !== undefined && split <= slot) { width = split; lines = 2; } }
      if (width > limit) { width = m.width(ellipsized(flat[i]!, limit)); lines = 1; }
      const cx = plot.x + (i + 0.5) * band;
      const left = Math.min(Math.max(cx - width / 2, minX), maxX - width);
      if (left < prevRight + gap - 1e-6) return undefined;
      prevRight = left + width;
      rows = Math.max(rows, lines);
    }
    return {n, reserve: m.lineHeight + (rows - 1) * lineH, angle: 0};
  };
  let plain: Option | undefined;
  for (let n = 1; n <= count && !plain; n++) plain = horizontal(n);
  plain ??= {n: count, reserve: m.lineHeight, angle: 0};
  const rotated = (angle: 45 | 90): Option | undefined => {
    const sin = angle === 90 ? 1 : Math.SQRT1_2, cos = angle === 90 ? 0 : Math.SQRT1_2;
    const n = Math.max(1, Math.ceil(lineH / sin / band - 1e-9));
    let extent = 0;
    for (let i = 0; i < count; i += n) {
      const cx = plot.x + (i + 0.5) * band;
      if (cx - widths[i]! * cos - lineH * sin / 2 < leftLimit - 1e-6) return undefined;
      extent = Math.max(extent, widths[i]! * sin + lineH * cos);
    }
    const reserve = Math.max(m.lineHeight, m.fontPx * 0.25 + extent);
    return reserve > cap + 1e-6 ? undefined : {n, reserve, angle};
  };
  const turned = rotated(90), options = [plain, rotated(45), turned].filter((option): option is Option => option !== undefined);
  const whole = options.find(option => option.n === 1) ?? options.reduce((best, option) => option.n < best.n ? option : best);
  // opf#1874: names too long for all of these stand upright and are cut at `cap`: at their end, or (opf#1910) at their start where that would
  // leave two of them the same. Where both do, labels are skipped.
  const upright = Math.max(1, Math.ceil(m.fontPx * CUT_LABEL_PITCH / band - 1e-9)), room = cap - m.fontPx * 0.25;
  const kept = {reserve: whole.reserve, every: whole.n, angle: whole.angle};
  if (turned || whole.angle || whole.n <= upright || room < m.fontPx * CUT_LABEL_ROOM || plot.x + band / 2 - lineH / 2 < leftLimit - 1e-6) return kept;
  const names = flat.filter((_, index) => index % upright === 0), distinct = new Set(names).size;
  let cut = names.map(text => m.width(text) > room ? ellipsized(text, room) : text);
  if (new Set(cut).size < distinct) cut = names.map(text => categoryLabelEnd(text, room, m.width));
  if (new Set(cut).size < distinct) return kept;
  return {reserve: Math.max(m.lineHeight, m.fontPx * 0.25 + Math.max(...cut.map(text => m.width(text)))), every: upright, angle: 90};
}

/**
 * The text measures of a chart and the box its plot is laid out in, carved as the preview carves it: the header row, then an explicit
 * legend, then the axis titles. `key` is the width of a legend key in text sizes. `legendManaged`: the names need no side legend.
 */
function carvedBox(chart: Record<string, any>, authored: string, names: readonly string[], key: number, horizontal: boolean, resolved: Extract<ResolvedChartData, {ok: true}>, composed: {secondaryValueAxis?: ChartValueAxis; layer?: ChartLayer}, geometry: ChartPlotGeometry) {
  const layer = composed.layer;
  const {box, scale} = geometry;
  if (![box.width, box.height, scale].every(Number.isFinite) || box.width <= 0 || box.height <= 0 || scale <= 0) return undefined;
  const fontPx = chartTextSize({width: box.width, height: box.height, scale, minFontSizePx: geometry.minFontSizePx}) * scale;
  const pad = 10 * scale, lineHeight = fontPx * 1.5, rtl = geometry.direction === 'rtl';
  const width = (text: string) => geometry.measure(text, fontPx);
  // The box the plot is laid out in, carved as the preview carves it: the header row, then an explicit legend, then the axis titles.
  let inner = {...box};
  const cut = (side: 'top' | 'bottom' | 'left' | 'right', size: number) => {
    if (side === 'top') inner = {...inner, y: inner.y + size, height: Math.max(1, inner.height - size)};
    else if (side === 'bottom') inner = {...inner, height: Math.max(1, inner.height - size)};
    else if (side === 'left') inner = {...inner, x: inner.x + size, width: Math.max(1, inner.width - size)};
    else inner = {...inner, width: Math.max(1, inner.width - size)};
  };
  if (layer?.header) cut('top', layer.header.height);
  const options = resolveChartOptions(chart, chartOptionTarget(authored));
  const keyWidth = fontPx * key, keyGap = fontPx * 0.4;
  const legendWidth = (within: number) => Math.min(within * 0.45, keyWidth + keyGap + Math.max(0, ...names.map(width)) + fontPx * 0.5);
  // LH-105: a line chart whose series are named at their line ends (layer.endLabels) draws no legend, and keeps a gutter for the names.
  // LH-109: so does a stacked chart whose series are named beside its last column.
  let legendManaged = Boolean(layer?.header?.legend) || layer?.endLabels !== undefined || layer?.stack?.names !== undefined;
  if (options.active && options.legend !== undefined) {
    legendManaged = true;
    if (options.legend === 'left' || options.legend === 'right') cut(options.legend, legendWidth(inner.width) + pad);
    else if (options.legend === 'top' || options.legend === 'bottom') {
      // Entries flow in rows across the chart width, as the preview's top and bottom legends do.
      const available = Math.max(1, inner.width - 2 * pad), spacing = fontPx * 0.8;
      let rows = 0, used = Infinity;
      for (const name of names) {
        const entry = Math.min(available, keyWidth + keyGap + width(name) + spacing);
        if (used + entry <= available + 0.01) used += entry; else { rows++; used = entry; }
      }
      if (rows) cut(options.legend, rows * lineHeight + pad);
    }
  }
  if (options.active) {
    if (options.axisTitles.value) cut(horizontal ? 'bottom' : resolved.combo&&rtl?'right':'left', lineHeight);
    if (resolved.combo&&composed.secondaryValueAxis&&options.axisTitles.secondary) cut(rtl?'left':'right',lineHeight);
    if (options.axisTitles.category) cut(horizontal ? 'left' : 'bottom', lineHeight);
  }
  return {inner, options, fontPx, pad, lineHeight, rtl, width, legendWidth, legendManaged};
}

/**
 * LH-93: the inner plot box of a column, line, area or combo chart, and the active-option horizontal bar fallback for explicit references, laid
 * out the way the preview lays it out (opf-render charts.js): below the header row (LH-81) or a top legend, above a bottom legend, the
 * category axis title and the category labels (one line, two, or turned: core reproduces the preview's choice), right of the value
 * axis title and the value tick labels (the composed axis's ticks in the first series' format; half a text size when a small chart drops
 * its value axis), left of a side legend. `composed` is the chart's composed value axis and layer; without a usable axis (none, or one of
 * more than 1000 intervals) there is no inset.
 */
export function chartPlotInset(chart: unknown, resolved: ResolvedChartData, composed: {valueAxis?: ChartValueAxis; secondaryValueAxis?:ChartValueAxis; layer?: ChartLayer}, geometry: ChartPlotGeometry): ChartPlotInset | undefined {
  if (!record(chart) || !resolved.ok) return undefined;
  const axis = composed.valueAxis, layer = composed.layer;
  const axisScale = chartAxisScale(axis);
  if (!axis || !axisScale) return undefined;
  const authored = typeof chart.type === 'string' ? chart.type.trim().toLowerCase() : '';
  const plan = chartDrawPlan(chart, resolved, {language: geometry.language});
  // opf#1492: a stacked horizontal bar chart with chart options (core pins no plot for it) is laid out as a clustered one, its labels and titles reserved the same way.
  const horizontal = plan.type === 'bar' || plan.type === 'stacked-bar' || plan.type === '100pct-stacked-bar';
  const spec: {key?: 'line'; percent?: boolean} | undefined = horizontal ? {percent: plan.type === '100pct-stacked-bar'} : Object.hasOwn(VERTICAL, plan.type) ? VERTICAL[plan.type]! : undefined;
  if (!spec || plan.columns.length < 2 || !plan.rows.length) return undefined;
  const names = plan.columns.slice(1).map(name => name === null || name === undefined ? '' : String(name));
  const carved = carvedBox(chart, authored, names, spec.key === 'line' ? 1.4 : 0.6, horizontal, resolved, composed, geometry);
  if (!carved) return undefined;
  const {inner, options, fontPx, pad, lineHeight, rtl, width, legendWidth, legendManaged} = carved;
  const {box} = geometry;
  // OPF 0.40: the axes' labels in their own size (axes.<axis>.labels); 0 where an axis has none.
  const valuePx = chartAxisFontPx(chart, 'value', fontPx, geometry.scale), namePx = chartAxisFontPx(chart, 'category', fontPx, geometry.scale), nameLine = namePx * 1.5;
  const tickText = (text: string) => valuePx ? geometry.measure(text, valuePx) : 0, nameText = (text: string) => namePx ? geometry.measure(text, namePx) : 0;
  const hidden = layer?.small?.valueAxis === false;
  const side = names.length > 1 && !legendManaged ? legendWidth(inner.width) + pad : 0;
  const right = inner.x + inner.width - pad - side;
  // A small chart without its value axis keeps a line above the tallest mark for its value label.
  const top = inner.y + pad + (hidden ? lineHeight : Math.max(lineHeight, valuePx * 1.5) / 2);
  const format = typeof plan.formats[1] === 'string' && plan.formats[1] !== '' && !numberFormatError(plan.formats[1]) ? plan.formats[1] : undefined;
  const percent = spec.percent === true;
  const ticks = axisScale.ticks;
  // Explicit horizontal-bar references need the SAME active-option plot the preview draws. The legacy
  // horizontalBarPlot helper deliberately refuses options; keep that guard and share the actual legend/title
  // reservations above instead. Only reference placement calls this fallback for horizontal bars.
  if (horizontal) {
    const categories = plan.rows.map(row => String(row[0] ?? ''));
    const longestWord = Math.max(0, ...categories.flatMap(name => categoryLabelLines(name).flatMap(line => line.split(BREAKABLE)).map(nameText))) + namePx * 0.5;
    const gutter = Math.min(Math.max(inner.width * 0.3, Math.min(inner.width * 0.4, longestWord)), Math.max(0, ...categories.map(name => categoryLabelWidth(name, nameText))) + namePx * 0.5);
    // opf#1492: a small bar chart (no value axis) whose labels come from the dataLabels option keeps the widest label's room beyond the
    // longest bar, as the preview does (opf-render charts.js, labelRoom); horizontalBarPlot keeps it for a chart without options.
    let labelRoom = 0;
    // (A small chart's own value labels are the labels of an option-less chart: the value alone.)
    const labels = options.dataLabels ?? (layer?.small?.labels === true ? {content: ['value'] as const, separator: undefined} : undefined);
    if (hidden && labels) {
      const {content, separator} = labels;
      for (const [index, row] of resolved.rows.entries()) {
        for (const [j, cell] of row.slice(1).entries()) {
          const value = chartNumber(cell);
          if (value === null) continue;
          labelRoom = Math.max(labelRoom, width(chartLabelText({category: categories[index]!, value: columnValueLabel(resolved, j + 1, value, geometry.language)}, content, separator)) + fontPx * 0.5);
        }
      }
    }
    let x = inner.x + pad + gutter + pad / 2, plotWidth = Math.max(1, right - x - fontPx - labelRoom);
    // The composed scale is fixed, so one pass leaves both end tick labels inside the chart (formatted ones, grouped thousands and powers of ten, opf#2083).
    const grouped = format === undefined && groupsAxisTicks(axis) ? {language: geometry.language} : undefined;
    if (!hidden && (format !== undefined || grouped || axis.log) && !percent) {
      const first = tickText(tickLabel(ticks[0]!, false, format, grouped, geometry.language)) / 2;
      const last = tickText(tickLabel(ticks.at(-1)!, false, format, grouped, geometry.language)) / 2;
      const nextX = Math.max(x, inner.x + pad + first);
      plotWidth = Math.max(1, Math.min(x + plotWidth, inner.x + inner.width - pad - last) - nextX); x = nextX;
    }
    const plotTop = inner.y + pad + lineHeight / 2, bottom = inner.y + inner.height - pad - (hidden ? 0 : valuePx * 1.5);
    if (!(bottom - plotTop > 1)) return undefined;
    return {left: x - box.x, top: plotTop - box.y, right: box.x + box.width - (x + plotWidth), bottom: box.y + box.height - bottom};
  }
  const tickWidth = hidden || !valuePx ? fontPx / 2 : Math.max(...ticks.map(tick => tickText(tickLabel(tick, percent, format, !percent && format === undefined && groupsAxisTicks(axis) ? {language: geometry.language} : undefined, geometry.language)))) + fontPx * 0.5;
  // The end of the plot (the last category: the right, or the left right to left) keeps half a text size, or the end-label gutter.
  const end = Math.max(fontPx / 2, layer?.endLabels?.gutter ?? 0, layer?.stack?.names?.gutter ?? 0);
  const labels = plan.rows.map(row => row[0] === null || row[0] === undefined ? '' : String(row[0]));
  if (rtl) labels.reverse();
  // LH-125: a stacked area runs edge to edge (layer.stack.edge): its first and last categories stand on the plot's edges with their labels
  // centered on them, so the plot keeps half of each label's width beyond its edges (labels[0] is the leftmost).
  const edge = layer?.stack?.edge === true && labels.length >= 2;
  const half = (text: string | undefined) => edge ? Math.min(categoryLabelWidth(text ?? '', nameText) / 2, box.width * 0.15) : 0;
  // The value axis side keeps its tick labels, the other side the end gutter; the plot's edge is that room past the padding.
  let secondaryWidth=0;
  const secondary=composed.secondaryValueAxis;
  if(resolved.combo&&secondary){
    const index=resolved.combo.findIndex(entry=>entry.axis==='secondary')+1,format=plan.formats[index];
    const secondaryScale=chartAxisScale(secondary);
    if(!secondaryScale)return undefined;
    const labels=secondaryScale.ticks.map(value=>tickLabel(value,false,format,!format&&groupsAxisTicks(secondary)?{language:geometry.language}:undefined,geometry.language));
    const secondaryPx=chartAxisFontPx(chart,'secondary',fontPx,geometry.scale);
    secondaryWidth=secondaryPx?Math.max(...labels.map(text=>geometry.measure(text,secondaryPx)))+secondaryPx*0.5:0;
  }
  const far=Math.max(end,secondaryWidth);
  const leftRoom = Math.max(rtl ? far : tickWidth, half(labels[0]) - pad), rightRoom = Math.max(rtl ? tickWidth : far, half(labels.at(-1)) - pad);
  const x = inner.x + pad + leftRoom;
  const plotWidth = Math.max(1, right - rightRoom - x);
  const cap = Math.max(nameLine + namePx * 1.22, inner.height * 0.4);
  // The labels of an edge-to-edge plot sit on its n points: laid out as the centers of n bands over a plot one band wider.
  const pointBand = edge ? plotWidth / (labels.length - 1) : 0;
  const {reserve} = !namePx ? {reserve: valuePx * 0.75} : categoryLabelPlan(labels, edge ? {x: x - pointBand / 2, width: plotWidth + pointBand} : {x, width: plotWidth}, cap, inner.x + pad, {width: nameText, fontPx: namePx, lineHeight: nameLine});
  // An edge-to-edge area's labels sit a fifth of a text size lower, clear of the value axis's zero label under its first point.
  const bottom = inner.y + inner.height - pad - reserve - (edge ? namePx * 0.2 : 0);
  if (!(bottom - top > 1)) return undefined;
  return {left: x - box.x, top: top - box.y, right: box.x + box.width - (x + plotWidth), bottom: box.y + box.height - bottom};
}

/** LH-93: a chart of a shared set: its object, its box and what composition gave it. */
export interface SiblingPlotChart {
  value: unknown;
  box: Box;
  chart?: {valueAxis?: ChartValueAxis; layer?: ChartLayer};
}

/**
 * LH-93: the charts of each shared set (`shareSiblingChartAxes`) get one plot height. Every member's plot is laid out on its own
 * (chartPlotInset, or horizontalBarPlot for a horizontal bar chart); members whose boxes overlap vertically stand side by side and share
 * their plots' lowest top and highest bottom, and the set takes the shortest such plot height, each member's plot ending at its row's
 * baseline (a horizontal bar chart's at its row's top: its categories read from the top). A set of horizontal bar charts, whose value axis
 * runs across, also shares one plot width: members whose boxes overlap horizontally stand one above another and start their plots at the
 * same x (the widest category gutter among them), and every member's plot takes the set's narrowest width, so one value is one bar length
 * on every chart. The result is written to the member's layer as `plot`. A set with a member that has no inset (a chart without a
 * usable axis, a chart with options of its own) is left as it was. `geometryFor` gives a member's scale, text floor, measure, direction
 * and language; `document` resolves dataset references.
 */
export function shareSiblingPlots(sets: readonly (readonly SiblingPlotChart[])[], geometryFor: (item: SiblingPlotChart) => Omit<ChartPlotGeometry, 'box'>, document?: unknown): void {
  for (const members of sets) {
    if (members.length < 2) continue;
    const plots = members.map(item => {
      const resolved = resolveChartData(item.value, document);
      const geometry = {...geometryFor(item), box: item.box};
      const horizontal = HORIZONTAL.has(typeId(item.value));
      const axis = item.chart?.valueAxis;
      const inset = !item.chart ? undefined : horizontal ? (axis ? horizontalBarPlot(item.value, resolved, item.chart.layer, axis, item.box, geometry) : undefined) : chartPlotInset(item.value, resolved, item.chart, geometry);
      return inset ? {item, inset, horizontal, top: item.box.y + inset.top, bottom: item.box.y + item.box.height - inset.bottom, left: item.box.x + inset.left, right: item.box.x + item.box.width - inset.right} : undefined;
    });
    if (plots.some(plot => plot === undefined)) continue;
    const placed = plots as NonNullable<(typeof plots)[number]>[];
    const horizontal = placed.every(plot => plot.horizontal);
    if (!horizontal && placed.some(plot => plot.horizontal)) continue;
    // Rows: members whose boxes overlap by at least half the shorter box's height stand side by side.
    const rows = groups(placed, plot => [plot.item.box.y, plot.item.box.height]);
    const spans = rows.map(row => ({row, top: Math.max(...row.map(plot => plot.top)), bottom: Math.min(...row.map(plot => plot.bottom))}));
    const height = Math.min(...spans.map(span => span.bottom - span.top));
    if (!(height > 1)) continue;
    // Columns of horizontal bar charts: members whose boxes overlap by at least half the narrower box's width stand one above another.
    const starts = new Map<(typeof placed)[number], number>();
    let width = Infinity;
    if (horizontal) {
      for (const column of groups(placed, plot => [plot.item.box.x, plot.item.box.width])) {
        const x = Math.max(...column.map(plot => plot.left));
        for (const plot of column) { starts.set(plot, x); width = Math.min(width, plot.right - x); }
      }
      if (!(width > 1)) continue;
    }
    for (const {row, top, bottom} of spans) {
      for (const plot of row) {
        const {item, inset} = plot;
        const y = horizontal ? top : bottom - height;
        const x = horizontal ? starts.get(plot)! : item.box.x + inset.left;
        const right = horizontal ? item.box.x + item.box.width - (x + width) : inset.right;
        const shared: ChartPlotInset = {left: x - item.box.x, right, top: y - item.box.y, bottom: item.box.y + item.box.height - (y + height)};
        item.chart!.layer = {...item.chart!.layer, plot: shared};
      }
    }
  }
}

const HORIZONTAL = new Set(['bar', 'stacked-bar', '100pct-stacked-bar']);
const typeId = (chart: unknown): string => record(chart) && typeof chart.type === 'string' ? chart.type.trim().toLowerCase() : '';

/** The members of a set in bands along one axis: two overlap when they share at least half the smaller extent. */
function groups<T>(members: readonly T[], extent: (member: T) => [number, number]): T[][] {
  const bands: T[][] = [];
  for (const member of [...members].sort((a, b) => extent(a)[0] - extent(b)[0])) {
    const [from, size] = extent(member);
    const overlaps = (other: T) => { const [otherFrom, otherSize] = extent(other); return Math.min(from + size, otherFrom + otherSize) - Math.max(from, otherFrom) >= Math.min(size, otherSize) / 2; };
    const band = bands.find(entry => entry.some(overlaps));
    if (band) band.push(member); else bands.push([member]);
  }
  return bands;
}

/**
 * opf#1734: the inner plot box of a scatter or bubble chart, laid out the way the preview lays it out (opf-render charts.js,
 * renderScatterChart): value tick labels at the left, one row of X labels below, a text size free at the right and a side legend for more
 * than one series. `names` are the Y series' names. A formatted X axis, or one in powers of ten, keeps its end labels inside the chart, as the
 * preview does: PowerPoint moves a plot whose last label would leave the chart, and its value labels then stood on the axis title.
 */
export function chartXyPlotInset(chart: unknown, resolved: ResolvedChartData, names: readonly string[], composed: {valueAxis?: ChartValueAxis; layer?: ChartLayer}, geometry: ChartPlotGeometry): ChartPlotInset | undefined {
  if (!record(chart) || !resolved.ok) return undefined;
  const authored = typeof chart.type === 'string' ? chart.type.trim().toLowerCase() : '';
  // A connected scatter's legend keys are lines.
  const carved = carvedBox(chart, authored, names, authored.startsWith('scatter-straight-lines') ? 1.4 : 0.6, false, resolved, composed, geometry);
  if (!carved) return undefined;
  const {inner, fontPx, pad, lineHeight, width, legendWidth, legendManaged} = carved;
  const {box} = geometry, axis = composed.valueAxis ?? composed.layer?.numericAxes?.value, scale = chartAxisScale(axis);
  const valuePx = chartAxisFontPx(chart, 'value', fontPx, geometry.scale), namePx = chartAxisFontPx(chart, 'category', fontPx, geometry.scale);
  const plan = chartDrawPlan(chart, resolved, {language: geometry.language}), given = plan.formats[plan.hasX ? 2 : 1];
  const format = typeof given === 'string' && given !== '' && !numberFormatError(given) ? given : undefined;
  const tickWidth = !valuePx ? fontPx * 0.5 : scale ? Math.max(...scale.ticks.map(tick => geometry.measure(tickLabel(tick, false, format, format === undefined && groupsAxisTicks(axis!) ? {language: geometry.language} : undefined, geometry.language), valuePx))) + valuePx * 0.5 : fontPx * 2;
  const side = names.length > 1 && !legendManaged ? legendWidth(inner.width) + pad : 0;
  let left = inner.x + pad + tickWidth, right = inner.x + inner.width - pad - side - fontPx;
  const across = plan.hasX ? composed.layer?.numericAxes?.category : undefined;
  const xFormat = typeof plan.formats[1] === 'string' && plan.formats[1] !== '' && !numberFormatError(plan.formats[1]) ? plan.formats[1] : undefined;
  const ends = across && (across.log || xFormat !== undefined) && namePx ? chartAxisScale(across)?.ticks : undefined;
  if (ends?.length) {
    const xs = resolved.rows.map(row => row[1]).filter((value): value is number => typeof value === 'number');
    const group = xFormat === undefined && groupsDataRange(xs, {zeroBased: false, minRange: 1000}) ? {language: geometry.language} : undefined;
    const half = (tick: number) => geometry.measure(tickLabel(tick, false, xFormat, group, geometry.language), namePx) / 2;
    left = Math.max(left, inner.x + pad + half(ends[0]!)); right = Math.min(right, inner.x + inner.width - pad - half(ends.at(-1)!));
  }
  const top = inner.y + pad + Math.max(lineHeight, valuePx * 1.5) / 2, bottom = inner.y + inner.height - pad - (namePx ? namePx * 1.5 : valuePx * 0.75);
  if (!(right - left > 1 && bottom - top > 1)) return undefined;
  return {left: left - box.x, top: top - box.y, right: box.x + box.width - right, bottom: box.y + box.height - bottom};
}

/**
 * In a fixed inner plot PowerPoint gives every spoke label, on both sides, the room to the left of the plot less about 14 pt, and breaks a
 * longer word in the middle (measured 2026-12-27: "Research" at 13.5 pt broke with 67.0 pt to the left and was whole with 67.7 pt).
 */
const RADAR_LABEL_INSET_PX = 14 * 96 / 72;
/** A substitute font (an Arial-like face for Figtree) draws the same label up to 4% wider. */
const RADAR_LABEL_SLACK = 1.04;

/**
 * opf#1904: the square a radar's web is drawn in, as an inset from the chart box, laid out the way the preview lays it out (opf-render
 * charts.js, renderRadarChart): its center is the web's and its side the web's diameter. PowerPoint draws a radar in an inner plot area as a
 * circle around the area's center with half its shorter side as the radius, its spoke labels outside (measured 2026-12-24). The square is
 * smaller than the preview's web where PowerPoint would otherwise break a spoke label.
 */
export function chartRadarPlotInset(chart: unknown, resolved: ResolvedChartData, layer: ChartLayer | undefined, geometry: ChartPlotGeometry): ChartPlotInset | undefined {
  if (!record(chart) || !resolved.ok) return undefined;
  const authored = typeof chart.type === 'string' ? chart.type.trim().toLowerCase() : '', names = resolved.columns.slice(1).map(name => String(name ?? ''));
  // A default legend that core moved under the web takes the room of a bottom legend.
  const placed = layer?.radar?.legend === 'bottom' && chart.legend === undefined ? {...chart, legend: 'bottom'} : chart;
  const carved = carvedBox(placed, authored, names, authored === 'filled-radar' ? 0.6 : 1.4, false, resolved, {...(layer ? {layer} : {})}, geometry);
  if (!carved) return undefined;
  const {inner, fontPx, pad, lineHeight, width, legendWidth, legendManaged} = carved, {box} = geometry;
  const labels = resolved.rows.map(row => categoryLabelLines(row[0]).join(' '));
  const labelWidth = Math.min(inner.width * 0.2, Math.max(0, ...labels.map(text => text ? width(text) : 0)) + fontPx * 0.5);
  const wraps = labels.some(text => {
    if (width(text) <= labelWidth + 0.01) return false;
    const words = text.split(BREAKABLE).filter(Boolean);
    return words.some((_, split) => split > 0 && Math.max(width(words.slice(0, split).join(' ')), width(words.slice(split).join(' '))) <= labelWidth + 0.01);
  });
  const side = names.length > 1 && !legendManaged ? legendWidth(inner.width) + pad : 0;
  const area = {x: inner.x + pad, y: inner.y + pad, width: Math.max(1, inner.width - 2 * pad - side), height: Math.max(1, inner.height - 2 * pad)};
  const drawn = Math.min(area.width / 2 - labelWidth, area.height / 2 - lineHeight - (wraps ? fontPx * 1.22 : 0));
  if (!(drawn > 1)) return undefined;
  const cx = area.x + area.width / 2 - box.x, cy = area.y + area.height / 2 - box.y;
  // The widest text PowerPoint has to keep on one line: a label the preview draws on one line, else its longest word.
  const longest = Math.max(0, ...labels.map(text => width(text) <= labelWidth + 0.01 ? width(text) : Math.max(0, ...text.split(BREAKABLE).filter(Boolean).map(width))));
  const radius = Math.min(drawn, cx - longest * RADAR_LABEL_SLACK - RADAR_LABEL_INSET_PX);
  // A web much smaller than the preview's is worse than the plot PowerPoint chooses itself.
  if (!(radius >= drawn * 0.6)) return undefined;
  return {left: cx - radius, top: cy - radius, right: box.width - cx - radius, bottom: box.height - cy - radius};
}
