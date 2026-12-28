// A chart as an editable Keynote chart: its values, and the colors, axes and labels read from the drawing.
import { readChart } from './chart-read.js';
import { fill, geometry, NO_FILL, pt, stroke, typed } from './kif.js';

const CURRENCIES = { $: 'USD', '€': 'EUR', '£': 'GBP' };
/** Whether Keynote writes numbers in this format: it has no words before or after a number other than a currency and a percent sign. */
const writable = (format) => Boolean(format) && format.locale[0] === 'en' && (format.factor === 1 ? (format.prefix === '' || (format.prefix in CURRENCIES && !format.general)) && format.suffix === '' : format.factor === 100 && format.prefix === '' && format.suffix === '%');

/** The properties that write a number as drawn. */
function numbers(format) {
  if (!format) return {};
  const shared = { decimal_places: format.general ? 253 : format.decimals, negative_number_style: 'minus', use_thousands_separator: Boolean(format.grouped) };
  if (format.prefix) return { label_format_type: 'currency', label_currency_format: typed('table.cell-format.currency-format', { ...shared, currency_code: CURRENCIES[format.prefix], accounting_style: false }) };
  return { label_format_type: format.factor === 100 ? 'percentage' : 'number', label_number_format: typed('table.cell-format.number-format', shared) };
}

const words = (slide, text) => typed('paragraph-properties', { character_properties: slide.character(text.run) });
const hidden = { show_axis: false, show_labels: false, show_title: false, show_major_tickmarks: false, show_minor_tickmarks: false, show_major_gridlines: false };

/** The chart as `{ frame, under, over }`, or undefined when a Keynote chart would not show what is drawn. */
export function chartObject(slide, node, item, options) {
  const chart = readChart(slide, node, item, { ...options, writes: writable });
  if (!chart) return undefined;
  const made = chart.kind === 'pie' || chart.kind === 'doughnut' ? round(chart, slide) : chart.kind === 'scatter' ? scatter(chart, slide) : cartesian(chart, slide);
  if (!made) return undefined;
  const { type, wrapper, ...settings } = made;
  const object = { chart: typed('chart', { [wrapper]: typed(type, { geometry: geometry(chart.area), show_legend: false, ...(chart.alt ? { description: chart.alt } : {}), ...settings }) }) };
  return { frame: { box: chart.area, object }, under: chart.under, over: chart.over };
}

const number = (value) => (typeof value === 'number' && Number.isFinite(value) ? typed('chart-data.chart-data-value', { number: value }) : 'empty');
const table = (rows, columns, values, direction = 'columns_as_series') => typed('chart-data', {
  chart_data_source: 'chart_data_grid', plot_direction: direction, row_labels: rows.map(String), column_labels: columns.map(String),
  rows: values.map((row) => typed('chart-data.chart-data-row', { values: row.map(number) })),
});

function valueAxis(slide, axis) {
  if (!axis) return undefined;
  const { shown, min, max, step, line, grid, text, format } = axis, paint = grid && slide.paint(grid);
  return typed('chart-value-axis', {
    ...hidden, scale: 'linear', min: number(min), max: number(max), number_of_major_gridlines: Math.max(1, Math.round((max - min) / step)), number_of_minor_gridlines: 0, show_minor_gridlines: false, show_minimum_label: true,
    show_labels: shown, show_axis: Boolean(line), show_major_gridlines: Boolean(paint?.stroked), ...(shown ? { label_text_style: words(slide, text), ...numbers(format) } : {}),
  });
}
const categoryAxis = (slide, { shown, line, text }) => typed('chart-category-axis', {
  ...hidden, label_spacing: 'show_all', labels_orientation: 'horizontal', show_labels: shown, show_axis: Boolean(line), ...(shown ? { label_text_style: words(slide, text) } : {}),
});

const most = (values) => [...new Set(values)].sort((a, b) => values.filter((value) => value === b).length - values.filter((value) => value === a).length)[0];
const lookOf = (slide, mark) => { const paint = mark && slide.paint(mark); return paint && JSON.stringify([paint.filled ? paint.fill : 'none', paint.fillOpacity, stroke(paint)]); };
const symbolOf = (slide, marks) => {
  const mark = marks.find((entry) => entry?.name === 'circle');
  if (!mark) return { symbol_type: 'none' };
  const paint = slide.paint(mark);
  return { symbol_type: 'circle', symbol_size: pt(2 * Number(mark.attributes.r)), symbol_fill: paint.filled ? fill(paint.fill, paint.fillOpacity) : NO_FILL, symbol_stroke: stroke(paint) };
};
const lineOf = (slide, line) => ({ connection_line_type: line ? 'straight' : 'none', stroke: line ? stroke({ ...slide.paint(line), filled: false }) : 'empty' });
const POSITIONS = { outside: 'outside', center: 'center', inside: 'inside_top', top: 'top', bottom: 'bottom', left: 'left', right: 'right' };

/** Columns, bars, lines and areas, stacked or not, and columns with lines over them. */
function cartesian({ kind, columns, rows, series, axes, across, stacked, whole, bars }, slide) {
  if (whole) return undefined;
  const kinds = new Set(series.map((entry) => entry.kind)), second = series.some((entry) => entry.secondary), mixed = kinds.size > 1 || second;
  if (mixed && (across || stacked)) return undefined;
  let parts = series.map((entry) => ({ ...entry, name: columns[entry.column], values: rows.map((row) => row[entry.column]) })), piled = stacked;
  // Keynote colors a whole series: bars of one series in several colors become one stacked series for each color.
  if (bars) {
    const looks = parts.map(({ kind: type, marks }) => (type === 'bar' ? [...new Set(marks.map((mark) => lookOf(slide, mark)).filter(Boolean))] : [])), many = looks.some((entry) => entry.length > 1);
    if (many) {
      if (mixed || (parts.length > 1 && !stacked)) return undefined;
      piled = true;
      parts = parts.flatMap((entry, i) => looks[i].map((look, k) => {
        const own = entry.marks.map((mark) => lookOf(slide, mark) === look);
        return { ...entry, name: looks[i].length > 1 ? `${entry.name} (${k + 1})` : entry.name, values: entry.values.map((value, row) => (own[row] ? value : undefined)), marks: entry.marks.map((mark, row) => (own[row] ? mark : undefined)), positions: entry.positions.map((position, row) => (own[row] ? position : undefined)) };
      }));
    }
  }
  const [wrapper, type] = mixed ? (second ? ['two_axis', 'two-axis-chart'] : ['mixed', 'mixed-chart'])
    : { bar: across ? (piled ? ['stacked_bar', 'stacked-bar-chart'] : ['bar', 'bar-chart']) : piled ? ['stacked_column', 'stacked-column-chart'] : ['column', 'column-chart'], line: ['line', 'line-chart'], area: piled ? ['stacked_area', 'stacked-area-chart'] : ['area', 'area-chart'] }[kind === 'area' ? 'area' : bars ? 'bar' : 'line'];
  return {
    wrapper, type, data: table(rows.map((row) => row[0] ?? ''), parts.map((entry) => entry.name ?? ''), rows.map((_, r) => parts.map((entry) => entry.values[r]))),
    category_axis: categoryAxis(slide, axes.categories), value_axis: valueAxis(slide, axes.values), ...(axes.second ? { value_axis_secondary: valueAxis(slide, axes.second) } : {}),
    series: parts.map((entry, index) => {
      const { line, marks, positions, labels, format } = entry, position = most(positions.filter(Boolean)), sample = labels?.find((label, row) => label && positions[row]), mark = marks.find(Boolean), paint = entry.kind === 'line' ? undefined : entry.kind === 'area' ? line && slide.paint(line) : mark && slide.paint(mark);
      const look = entry.kind === 'line' ? { ...lineOf(slide, line), ...symbolOf(slide, marks) } : { fill: paint?.filled ? fill(paint.fill, paint.fillOpacity) : NO_FILL, stroke: stroke(paint), ...(entry.kind === 'area' ? { symbol_type: 'none' } : {}) };
      const label = position ? { show_value_labels: true, value_label_position: POSITIONS[position], value_label_text_style: words(slide, sample), value_label_outside_text_style: words(slide, sample), ...numbers(format) } : { show_value_labels: false };
      return typed('chart-series', { series_index: index, ...(mixed ? { mixed_series_type: { bar: 'column' }[entry.kind] ?? entry.kind } : {}), ...(second ? { y_axis_selection: entry.secondary ? 1 : 0 } : {}), ...look, ...label });
    }),
  };
}

/** Pie and doughnut: Keynote draws one ring, each slice a series. */
function round({ kind, columns, rows, series }, slide) {
  if (series.length !== 1) return undefined;
  const [{ marks }] = series;
  return {
    ...(kind === 'pie' ? { wrapper: 'pie', type: 'pie-chart' } : { wrapper: 'donut', type: 'donut-chart' }), data: table(rows.map((row) => row[0] ?? ''), [columns[1] ?? ''], rows.map((row) => [row[1]]), 'rows_as_series'),
    series: marks.map((mark, index) => { const paint = mark && slide.paint(mark); return typed('chart-series', { series_index: index, fill: paint?.filled ? fill(paint.fill, paint.fillOpacity) : NO_FILL, stroke: stroke(paint), show_value_labels: false }); }),
  };
}

/** Points on two value axes, joined or not. */
function scatter({ columns, rows, series, axes }, slide) {
  return {
    wrapper: 'scatter', type: 'scatter-chart', data: { ...table(rows.map((row) => row[0] ?? ''), columns.slice(1), rows.map((row) => row.slice(1))), shared_xvalues: true },
    value_axis_x: valueAxis(slide, axes.categories), value_axis_y: valueAxis(slide, axes.values),
    series: series.map(({ line, marks }, index) => typed('chart-series', { series_index: index, ...lineOf(slide, line), ...symbolOf(slide, marks), show_value_labels: false })),
  };
}
