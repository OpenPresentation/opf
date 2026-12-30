// SH-25: source-backed point identities; geometry is composed separately from the actual shared plot.
import { chartNumber, formatDataNumber, resolveChartData, type ResolvedChartData } from './chart-data.js';
import { chartAxisFontPx } from './chart-style.js';
import { CHART_PULLED_SLICE, chartBarGapWidth, chartSliceForm, chartSliceRadius } from './chart-form.js';
import { chartDrawPlan, type ChartDrawPlan } from './chart-fallback.js';
import { chartAxisFraction, chartAxisScale, chartTextSize, stackCategoryValues } from './chart-axis.js';
import { groupNumber, groupsDataRange } from './number-grouping.js';
import { chartBarGeometry, chartBarSeriesOffset } from './chart-layer.js';
import { chartPlotInset, type ChartPlotGeometry } from './chart-plot.js';
import { chartCircleSquare, horizontalBarPlot } from './chart-marks.js';
import { chartOptionTarget, resolveChartOptions } from './chart-options.js';
import type { ComposedChart, LayoutBox } from './composition.js';
export type ChartPointKey = string | number;
export interface ChartPointReference {
    point: ChartPointKey;
    series?: ChartPointKey;
}
export interface ChartPointSelection {
    ok: true;
    type: string;
    row: number;
    series: number;
    column: number;
    value: number;
    plan: ChartDrawPlan;
    data: Extract<ResolvedChartData, {
        ok: true;
    }>;
}
export interface ChartPointMissing {
    ok: false;
    field: 'point' | 'series';
    reason: string;
}
export type ChartPointResult = ChartPointSelection | ChartPointMissing;
const CLASSIC = new Set(['column', 'stacked-column', '100pct-stacked-column', 'bar', 'stacked-bar', '100pct-stacked-bar', 'line', 'line-with-markers', 'stacked-line', 'stacked-line-with-markers', '100pct-stacked-line', '100pct-stacked-line-with-markers', 'area', 'stacked-area', '100pct-stacked-area', 'scatter', 'pie', 'doughnut']);
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const label = (value: unknown) => value === null || value === undefined ? '' : String(value);
const missing = (field: ChartPointMissing['field'], reason: string): ChartPointMissing => ({ ok: false, field, reason });
function indexOf(key: unknown, names: readonly string[], field: ChartPointMissing['field']): number | ChartPointMissing {
    if (typeof key === 'number')
        return Number.isSafeInteger(key) && key >= 0 && key < names.length ? key : missing(field, `${field} index ${key} names no plotted ${field === 'series' ? 'series' : 'row'}.`);
    if (typeof key !== 'string' || !key.length)
        return missing(field, `A ${field} reference is a nonempty exact name or zero-based integer index.`);
    const matches = names.flatMap((name, index) => name === key ? [index] : []);
    return matches.length === 1 ? matches[0]! : missing(field, matches.length ? `${field} name '${key}' is ambiguous; use its numeric index.` : `${field} name '${key}' names nothing in the plotted data.`);
}
/** Exact names are resolved against drawn columns/categories. Missing or ambiguous identities are never guessed. */
export function selectChartPoint(chart: unknown, reference: unknown, presentation?: unknown, language?: string): ChartPointResult {
    const value = record(chart), at = record(reference), type = typeof value.type === 'string' ? value.type.trim().toLowerCase() : '';
    if (!CLASSIC.has(type))
        return missing('point', `Chart type '${type || 'unknown'}' has no qualified shared classic point geometry; this anchor is not drawn.`);
    const data = resolveChartData(chart, presentation);
    if (!data.ok)
        return missing('point', 'The chart data does not resolve, so its point anchor is not drawn.');
    const plan = chartDrawPlan(chart, data, { ...(language !== undefined ? { language } : {}) }), first = plan.kind === 'scatter' && plan.hasX ? 2 : 1;
    const series = indexOf(at.series ?? 0, plan.columns.slice(first).map(label), 'series');
    if (typeof series !== 'number')
        return series;
    const row = indexOf(at.point, plan.rows.map(entry => label(entry[0])), 'point');
    if (typeof row !== 'number')
        return row;
    const column = first + series, valueAt = chartNumber(plan.rows[row]?.[column]);
    if (valueAt === null || (plan.kind === 'pie' || plan.kind === 'doughnut') && valueAt === 0)
        return missing('point', 'The referenced row has no visible numeric mark in this series.');
    if (plan.kind === 'scatter' && plan.hasX && chartNumber(plan.rows[row]?.[1]) === null)
        return missing('point', 'The referenced scatter row has no numeric X coordinate.');
    return { ok: true, type: plan.type, row, series, column, value: valueAt, plan, data };
}
export interface ChartPointGeometry {
    ok: true;
    series: number;
    row: number;
    column: number;
    box: LayoutBox;
    position: {
        x: number;
        y: number;
    };
    normal: {
        x: number;
        y: number;
    };
}
/** A source-backed marker in the shared plot. Its plot is pinned in both native export and preview. */
export function chartPointGeometry(chart: unknown, composed: ComposedChart, reference: unknown, geometry: ChartPlotGeometry, presentation?: unknown): ChartPointGeometry | ChartPointMissing {
    const selected = selectChartPoint(chart, reference, presentation, geometry.language);
    if (!selected.ok)
        return selected;
    const at = record(reference), edge = at.edge, plan = selected.plan, type = selected.type;
    if (type === 'scatter')
        return scatterPoint(chart, composed, selected, at, geometry);
    if (type === 'pie' || type === 'doughnut')
        return circularPoint(chart, composed, selected, at, geometry);
    const horizontal = ['bar', 'stacked-bar', '100pct-stacked-bar'].includes(type);
    const kind = type.includes('line') ? 'line' : type.includes('area') ? 'area' : type.includes('column') || horizontal ? 'bar' : undefined;
    if (!kind)
        return missing('point', 'This classic plot has not supplied shared point geometry yet; the anchor is not drawn.');
    const axis = composed.valueAxis;
    if (!axis)
        return missing('point', 'The chart has no finite shared value axis for a native-comparable point.');
    if (composed.layer?.rows)
        return missing('point', 'Table-aligned chart rows are not yet qualified for point anchors; their native category pitch may differ.');
    const drawn = { ...record(chart), type }, data = { ...selected.data, columns: plan.columns, formats: plan.formats, types: plan.types, rows: plan.rows };
    // FR-20 (E5): a horizontal bar chart with chart options (a legend, data labels, axis titles) has no option-less plot (horizontalBarPlot
    // refuses options); it takes chartPlotInset's bar branch, the plot the preview lays out for it, as its references and band labels do.
    const inset = composed.layer?.plot ?? (horizontal ? horizontalBarPlot(drawn, data, composed.layer, axis, geometry.box, geometry) ?? chartPlotInset(drawn, data, composed, geometry) : chartPlotInset(drawn, data, composed, geometry));
    if (!inset)
        return missing('point', 'The chart has no finite shared inner plot for this point.');
    const outer = geometry.box, plot = { x: outer.x + inset.left, y: outer.y + inset.top, width: outer.width - inset.left - inset.right, height: outer.height - inset.top - inset.bottom };
    if (![plot.x, plot.y, plot.width, plot.height].every(Number.isFinite) || plot.width <= 0 || plot.height <= 0)
        return missing('point', 'The shared point plot has no usable space.');
    const grouping = type.startsWith('100pct-') ? 'percentStacked' : type.startsWith('stacked-') ? 'stacked' : kind === 'bar' ? 'clustered' : 'standard';
    const series = plan.columns.slice(1).map((_, index) => ({ values: plan.rows.map(row => chartNumber(row[index + 1])) }));
    let stacks: ReturnType<typeof stackCategoryValues>;
    try {
        stacks = stackCategoryValues(series, plan.rows.length, kind, grouping, 'chart', selected.data.offset?.values);
    }
    catch (error) {
        if (error instanceof RangeError)
            return missing('point', error.message);
        throw error;
    }
    const entry = stacks[selected.series]?.[selected.row];
    if (!entry)
        return missing('point', 'The source row has no plotted mark.');
    const count = plan.rows.length, slot = geometry.direction === 'rtl' ? count - 1 - selected.row : selected.row;
    const valueAt = (value: number) => horizontal ? plot.x + chartAxisFraction(value, axis) * plot.width : plot.y + chartAxisFraction(value, axis, true) * plot.height;
    let box: LayoutBox, position: {
        x: number;
        y: number;
    }, normal: {
        x: number;
        y: number;
    };
    if (kind === 'bar') {
        const band = (horizontal ? plot.height : plot.width) / count, bar = chartBarGeometry(band, series.length, grouping, chartBarGapWidth(chart, series.length, grouping)), shift = chartBarSeriesOffset(bar, selected.series, series.length, !horizontal && geometry.direction === 'rtl');
        const a = valueAt(Math.min(axis.max, Math.max(axis.min, entry.from))), b = valueAt(entry.to), sign = entry.to >= entry.from ? 1 : -1;
        box = horizontal ? { x: Math.min(a, b), y: plot.y + selected.row * band + bar.offset + shift, width: Math.abs(b - a), height: bar.width } : { x: plot.x + slot * band + bar.offset + shift, y: Math.min(a, b), width: bar.width, height: Math.abs(b - a) };
        const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
        if (edge === 'start' || edge === 'end') {
            const end = edge === 'end', value = end ? b : a;
            position = horizontal ? { x: value, y: cy } : { x: cx, y: value };
            normal = horizontal ? { x: (end ? 1 : -1) * sign, y: 0 } : { x: 0, y: (end ? -1 : 1) * sign };
        }
        else if (edge === 'top') {
            position = { x: cx, y: box.y };
            normal = { x: 0, y: -1 };
        }
        else if (edge === 'bottom') {
            position = { x: cx, y: box.y + box.height };
            normal = { x: 0, y: 1 };
        }
        else {
            position = { x: cx, y: cy };
            normal = { x: 0, y: 0 };
        }
    }
    else {
        const across = kind === 'area' && composed.layer?.stack?.edge === true && count >= 2;
        const x = plot.x + (across ? slot * plot.width / (count - 1) : (slot + .5) * plot.width / count), y = valueAt(entry.to), radius = 4 * geometry.scale;
        box = { x: x - radius, y: y - radius, width: radius * 2, height: radius * 2 };
        position = { x, y };
        normal = edge === 'top' ? { x: 0, y: -1 } : edge === 'bottom' ? { x: 0, y: 1 } : edge === 'start' ? { x: geometry.direction === 'rtl' ? 1 : -1, y: 0 } : edge === 'end' ? { x: geometry.direction === 'rtl' ? -1 : 1, y: 0 } : { x: 0, y: 0 };
    }
    composed.layer = { ...composed.layer, plot: inset };
    return { ok: true, series: selected.series, row: selected.row, column: selected.column, box, position, normal };
}
const pointNormal = (edge: unknown, rtl: boolean) => edge === 'top' ? { x: 0, y: -1 } : edge === 'bottom' ? { x: 0, y: 1 } : edge === 'start' ? { x: rtl ? 1 : -1, y: 0 } : edge === 'end' ? { x: rtl ? -1 : 1, y: 0 } : { x: 0, y: 0 };
function pin(composed: ComposedChart, outer: LayoutBox, plot: LayoutBox) { composed.layer = { ...composed.layer, plot: { left: plot.x - outer.x, top: plot.y - outer.y, right: outer.x + outer.width - plot.x - plot.width, bottom: outer.y + outer.height - plot.y - plot.height } }; }
/**
 * The plot a scatter is drawn in when composition pins none, as the preview lays it out (charts.js renderScatterChart on core's numeric
 * axes): the box less the header, an explicit legend (placeLegend), the axis-title bands (reserveAxisTitles) and the side legend of several
 * series; a value-axis gutter as wide as its widest tick label in the column's format; and, on a formatted X axis, the end labels kept inside.
 */
function scatterPlot(chart: unknown, composed: ComposedChart, selected: ChartPointSelection, geometry: ChartPlotGeometry): LayoutBox | undefined {
    const axes = composed.layer?.numericAxes, valueScale = chartAxisScale(axes?.value), categoryScale = chartAxisScale(axes?.category);
    if (!valueScale || !categoryScale)
        return undefined;
    const { scale } = geometry, font = chartTextSize({ width: geometry.box.width, height: geometry.box.height, scale, minFontSizePx: geometry.minFontSizePx }) * scale, pad = 10 * scale, line = font * 1.5;
    const width = (text: string) => geometry.measure(text, font), options = resolveChartOptions(chart, chartOptionTarget('scatter')!);
    const plan = selected.plan, hasX = plan.hasX, first = hasX ? 2 : 1, names = plan.columns.slice(first).map(label);
    let box = { ...geometry.box };
    const header = composed.layer?.header;
    if (header)
        box = { ...box, y: box.y + header.height, height: Math.max(1, box.height - header.height) };
    // The legend keys of a scatter are markers: a swatch-wide key, a gap, the name.
    const keyWidth = font * .6, gap = font * .4, textWidth = Math.max(0, ...names.map(width));
    let managed = false;
    if (options.legend !== undefined) {
        managed = true;
        if (options.legend !== 'none' && names.length) {
            if (options.legend === 'left' || options.legend === 'right') {
                const reserve = Math.min(box.width * .45, keyWidth + gap + textWidth + font * .5) + pad;
                box = { x: options.legend === 'left' ? box.x + reserve : box.x, y: box.y, width: Math.max(1, box.width - reserve), height: box.height };
            }
            else {
                const available = Math.max(1, box.width - 2 * pad), spacing = font * .8, rows: number[] = [];
                for (const name of names) {
                    const entry = Math.min(available, keyWidth + gap + width(name) + spacing), last = rows.length - 1;
                    if (last >= 0 && rows[last]! + entry <= available + .01) rows[last]! += entry;
                    else rows.push(entry);
                }
                const reserve = rows.length * line + pad;
                box = { x: box.x, y: options.legend === 'top' ? box.y + reserve : box.y, width: box.width, height: Math.max(1, box.height - reserve) };
            }
        }
    }
    if (options.axisTitles.category || options.axisTitles.value) {
        const left = options.axisTitles.value ? line : 0, bottom = options.axisTitles.category ? line : 0;
        box = { x: box.x + left, y: box.y, width: Math.max(1, box.width - left), height: Math.max(1, box.height - bottom) };
    }
    const legendWidth = !managed && names.length > 1 ? Math.min(box.width * .45, keyWidth + gap + textWidth + font * .5) + pad : 0;
    // OPF 0.40: the axes' numbers in their own size (axes.<axis>.labels); 0 where an axis has none.
    const yPx = chartAxisFontPx(chart, 'value', font, scale), xPx = chartAxisFontPx(chart, 'category', font, scale);
    const sized = (text: string, size: number) => size ? geometry.measure(text, size) : 0;
    const top = box.y + pad + Math.max(line, yPx * 1.5) / 2, bottom = box.y + box.height - pad - (xPx ? xPx * 1.5 : yPx * .75);
    const clean = (value: number) => { const rounded = Number(value.toPrecision(12)); return Object.is(rounded, -0) ? 0 : rounded; };
    const tick = (value: number, format: string | undefined, group: string | undefined | false) => format !== undefined ? formatDataNumber(clean(value), format) : group !== false ? groupNumber(clean(value), group) : String(clean(value));
    const yFormat = plan.formats[first], xFormat = hasX ? plan.formats[1] : undefined;
    const xs = plan.rows.map((row, index) => hasX ? chartNumber(row[1]) : index + 1);
    const ys = plan.rows.flatMap((row, index) => xs[index] === null ? [] : plan.columns.slice(first).map((_, offset) => chartNumber(row[first + offset]))).filter((entry): entry is number => entry !== null);
    const yGroup = yFormat === undefined && groupsDataRange(ys, { zeroBased: false }) ? geometry.language : false;
    const tickWidth = Math.max(...valueScale.ticks.map(entry => sized(tick(entry, yFormat, yGroup), yPx))) + (yPx || font) * .5;
    let x = box.x + pad + tickWidth, plotWidth = Math.max(1, box.x + box.width - pad - legendWidth - font - x);
    if (xFormat !== undefined && categoryScale.ticks.length) {
        // RR-54: a formatted X axis keeps its end labels inside the chart (insetForEndLabels, on core's fixed scale).
        const firstHalf = sized(tick(categoryScale.ticks[0]!, xFormat, false), xPx) / 2, lastHalf = sized(tick(categoryScale.ticks.at(-1)!, xFormat, false), xPx) / 2;
        const nextX = Math.max(x, box.x + pad + firstHalf);
        plotWidth = Math.max(1, Math.min(x + plotWidth, box.x + box.width - pad - lastHalf) - nextX);
        x = nextX;
    }
    const plot = { x, y: top, width: plotWidth, height: Math.max(1, bottom - top) };
    return [plot.x, plot.y, plot.width, plot.height].every(Number.isFinite) ? plot : undefined;
}
function scatterPoint(chart: unknown, composed: ComposedChart, selected: ChartPointSelection, at: Record<string, unknown>, geometry: ChartPlotGeometry): ChartPointGeometry | ChartPointMissing {
    const axes = composed.layer?.numericAxes;
    if (!axes?.category)
        return missing('point', 'The scatter has no shared finite numeric axes.');
    const { box, scale } = geometry;
    const value = axes.value, category = axes.category;
    // SH-04: an overlay never moves content. The point is placed on the plot the scatter is drawn in without it (scatterPlot, the preview's
    // own layout on core's numeric axes), pinned so the PPTX plot is that rectangle too.
    const plot = composed.layer?.plot ? { x: box.x + composed.layer.plot.left, y: box.y + composed.layer.plot.top, width: box.width - composed.layer.plot.left - composed.layer.plot.right, height: box.height - composed.layer.plot.top - composed.layer.plot.bottom } : scatterPlot(chart, composed, selected, geometry);
    if (!plot)
        return missing('point', 'The scatter has no finite shared plot for this point.');
    const xValue = selected.plan.hasX ? chartNumber(selected.plan.rows[selected.row]?.[1])! : selected.row + 1;
    const x = plot.x + chartAxisFraction(xValue, category) * plot.width, y = plot.y + chartAxisFraction(selected.value, value, true) * plot.height, radius = 4 * scale;
    if (![x, y, plot.width, plot.height].every(Number.isFinite))
        return missing('point', 'The scatter point has no finite shared plot coordinate.');
    pin(composed, box, plot);
    return { ok: true, series: selected.series, row: selected.row, column: selected.column, box: { x: x - radius, y: y - radius, width: radius * 2, height: radius * 2 }, position: { x, y }, normal: pointNormal(at.edge, geometry.direction === 'rtl') };
}
function circularPoint(chart: unknown, composed: ComposedChart, selected: ChartPointSelection, at: Record<string, unknown>, geometry: ChartPlotGeometry): ChartPointGeometry | ChartPointMissing {
    const values = selected.plan.rows.map(row => Math.abs(chartNumber(row[selected.column]) ?? 0)), total = values.reduce((sum, value) => sum + value, 0);
    if (!Number.isFinite(total) || total <= 0)
        return missing('point', 'The slice total is not finite and positive.');
    // SH-04: an overlay never moves content. The point is placed on the square the chart is drawn in without it: core's value list or
    // doughnut square (both engines already draw there, so nothing is pinned), else the preview's own pie square (chartCircleSquare),
    // pinned so the PPTX plot is that square too.
    const drawnSquare = composed.layer?.valueList?.pie ?? composed.layer?.doughnut?.pie;
    const area = drawnSquare ?? chartCircleSquare({ ...record(chart), type: selected.type }, { ...selected.data, columns: selected.plan.columns, rows: selected.plan.rows, formats: selected.plan.formats, types: selected.plan.types }, { ...geometry, measure: (text: string, size: number) => geometry.measure(text, size) }, composed.layer);
    if (!area)
        return missing('point', 'A pie with outside data labels is not yet qualified for point anchors; its labels are measured by the preview.');
    const side = Math.min(area.width, area.height);
    const plot = { x: area.x + (area.width - side) / 2, y: area.y + (area.height - side) / 2, width: side, height: side };
    if (![plot.x, plot.y, side].every(Number.isFinite) || side <= 0)
        return missing('point', 'The circular point has no usable shared square.');
    let cx = plot.x + side / 2, cy = plot.y + side / 2;
    const form = chartSliceForm({ slices: record(chart).slices }, selected.plan.rows, selected.plan.columns.length - 1), r = chartSliceRadius(side / 2, form), rings = selected.type === 'doughnut' ? selected.plan.columns.length - 1 : 1, hole = selected.type === 'doughnut' ? r * form.hole : 0, thickness = (r - hole) / rings;
    const inner = hole + selected.series * thickness, outer = inner + thickness, start = (form.startAngle - 90) * Math.PI / 180 + values.slice(0, selected.row).reduce((a, b) => a + b, 0) / total * 2 * Math.PI, end = start + values[selected.row]! / total * 2 * Math.PI, mid = (start + end) / 2;
    if (rings === 1 && form.pulled.includes(selected.row)) {
        cx += r * CHART_PULLED_SLICE * Math.cos(mid);
        cy += r * CHART_PULLED_SLICE * Math.sin(mid);
    }
    const radii = [inner, outer], angles = [start, end, ...[0, Math.PI / 2, Math.PI, Math.PI * 1.5, Math.PI * 2, Math.PI * 2.5, Math.PI * 3, Math.PI * 3.5].filter(angle => angle >= start && angle <= end)], points = radii.flatMap(radius => angles.map(angle => ({ x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) })));
    const x = Math.min(...points.map(p => p.x)), y = Math.min(...points.map(p => p.y)), box = { x, y, width: Math.max(...points.map(p => p.x)) - x, height: Math.max(...points.map(p => p.y)) - y };
    const radius = at.edge === 'start' ? inner : at.edge === 'center' ? (inner + outer) / 2 : outer, radial = { x: Math.cos(mid), y: Math.sin(mid) };
    const position = at.edge === 'top' ? { x: x + box.width / 2, y } : at.edge === 'bottom' ? { x: x + box.width / 2, y: y + box.height } : { x: cx + radius * radial.x, y: cy + radius * radial.y };
    const normal = at.edge === 'top' ? { x: 0, y: -1 } : at.edge === 'bottom' ? { x: 0, y: 1 } : at.edge === 'center' ? { x: 0, y: 0 } : at.edge === 'start' ? { x: -radial.x, y: -radial.y } : radial;
    if (!drawnSquare)
        pin(composed, geometry.box, plot);
    return { ok: true, series: selected.series, row: selected.row, column: selected.column, box, position, normal };
}
