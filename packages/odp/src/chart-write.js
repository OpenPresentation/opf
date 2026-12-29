// A chart as an editable OpenDocument chart: the values in its table, and the colors, axes and labels read from the drawing.
import { readChart } from './chart-read.js';
import { attributes, cm, color, element, escapeXml, NAMESPACES, percent, pt } from './odf.js';

const NONE = { 'draw:stroke': 'none', 'draw:fill': 'none' };
const letters = (index) => (index >= 26 ? letters(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + (index % 26));

/** The format as an OpenDocument data style called `name`. */
function numberStyle(name, { prefix, suffix, factor, decimals, general, grouped, locale }) {
  const percent = factor === 100 && suffix.startsWith('%'), kind = percent ? 'number:percentage-style' : 'number:number-style', text = (value) => (value ? `<number:text>${escapeXml(value)}</number:text>` : '');
  const number = `<number:number${attributes({
    'number:decimal-places': general ? undefined : String(decimals), 'number:min-decimal-places': general ? undefined : String(decimals), 'number:min-integer-digits': '1',
    'number:grouping': grouped ? 'true' : undefined, 'number:display-factor': factor < 1 ? String(Math.round(1 / factor)) : undefined,
  })}/>`;
  return `<${kind}${attributes({ 'style:name': name, 'number:language': locale[0], 'number:country': locale[1] })}>${text(prefix)}${number}${text(suffix)}</${kind}>`;
}
/** Whether OpenDocument has a style for it: a factor other than a percentage's only divides. */
const writable = (format) => format !== undefined && (format.factor !== 100 || format.suffix.startsWith('%'));

/** The styles of one chart part. */
class ChartStyles {
  xml = '';
  #known = new Map();
  add(prefix, write) {
    const key = prefix + write(''), known = this.#known.get(key);
    if (known) return known;
    const name = `${prefix}${this.#known.size + 1}`;
    this.#known.set(key, name);
    this.xml += write(name);
    return name;
  }
  style({ chart = {}, graphic, text, format, percentFormat }) {
    const data = format && this.add('N', (name) => numberStyle(name, format));
    return this.add('ch', (name) => element('style:style', { 'style:name': name, 'style:family': 'chart', 'style:data-style-name': data },
      element('style:chart-properties', { ...chart, 'chart:link-data-style-to-source': data ? 'false' : undefined }) + (graphic ? element('style:graphic-properties', graphic) : '') + (text ? element('style:text-properties', text) : '')));
  }
}

const looks = ({ run }) => ({ 'fo:font-family': run.families[0], 'fo:font-size': pt(run.size), 'fo:font-weight': run.weight >= 600 ? 'bold' : 'normal', 'fo:color': color(run.color) });

export function chartObject(slide, node, item, objects, options) {
  const chart = readChart(slide, node, item, { ...options, writes: writable });
  if (!chart) return undefined;
  const { box, alt } = chart, folder = `Object ${objects.length + 1}`;
  objects.push({ folder, xml: (chart.kind === 'pie' || chart.kind === 'doughnut' ? round : chart.kind === 'scatter' ? scatter : cartesian)(chart, slide) });
  const frame = element('draw:frame', { 'draw:style-name': slide.graphic(NONE), 'svg:x': cm(box.x), 'svg:y': cm(box.y), 'svg:width': cm(box.width), 'svg:height': cm(box.height) },
    element('draw:object', { 'xlink:href': `./${folder}`, 'xlink:type': 'simple', 'xlink:show': 'embed', 'xlink:actuate': 'onLoad' }) + (alt ? element('svg:title', {}, escapeXml(alt)) : ''));
  return { frame, under: chart.under, over: chart.over };
}

/** One chart part: the axes, series and values around the plot area `area` (page pixels) in the object's `box`. */
function part({ styles, type, box, area, plot, axes, series, table }) {
  const place = { 'svg:x': cm(area.x - box.x), 'svg:y': cm(area.y - box.y), 'svg:width': cm(area.width), 'svg:height': cm(area.height) };
  const plotStyle = styles.style({ chart: { 'chart:include-hidden-cells': 'false', 'chart:auto-size': 'false', 'chart:treat-empty-cells': 'leave-gap', ...plot }, graphic: NONE }), plain = styles.style({ graphic: NONE });
  const body = element('chart:chart', { 'svg:width': cm(box.width), 'svg:height': cm(box.height), 'xlink:href': '..', 'xlink:type': 'simple', 'chart:class': `chart:${type}`, 'chart:style-name': plain },
    element('chart:plot-area', { 'chart:style-name': plotStyle, 'table:cell-range-address': `local-table.$A$1:.$${letters(table.columns.length - 1)}$${table.rows.length + 1}`, 'chart:data-source-has-labels': 'both', ...place },
      element('chartooo:coordinate-region', place) + axes + series + element('chart:wall', { 'chart:style-name': plain }) + element('chart:floor', { 'chart:style-name': plain })) + tableXml(table));
  return `<office:document-content ${NAMESPACES} office:version="1.3"><office:automatic-styles>${styles.xml}</office:automatic-styles><office:body><office:chart>${body}</office:chart></office:body></office:document-content>`;
}

function tableXml({ columns, rows }) {
  const words = (value) => element('table:table-cell', { 'office:value-type': 'string' }, element('text:p', {}, escapeXml(value ?? ''))), cell = (value) => (typeof value === 'number' ? element('table:table-cell', { 'office:value-type': 'float', 'office:value': String(value) }, element('text:p', {}, String(value))) : value === null || value === undefined ? element('table:table-cell', { 'office:value-type': 'float', 'office:value': 'NaN' }, element('text:p', {}, 'NaN')) : words(value));
  const row = (cells) => element('table:table-row', {}, cells);
  return element('table:table', { 'table:name': 'local-table' },
    element('table:table-header-columns', {}, element('table:table-column')) + element('table:table-columns', {}, element('table:table-column', { 'table:number-columns-repeated': String(columns.length - 1) }))
    + element('table:table-header-rows', {}, row(columns.map((name) => words(name)).join(''))) + element('table:table-rows', {}, rows.map((values) => row(words(values[0]) + values.slice(1).map(cell).join(''))).join('')));
}
const cells = (column, count) => `local-table.$${letters(column)}$2:.$${letters(column)}$${count + 1}`;
const seriesXml = ({ style, type, column, count, axis, domain, points }) => element('chart:series', { 'chart:style-name': style, 'chart:values-cell-range-address': cells(column, count), 'chart:label-cell-address': `local-table.$${letters(column)}$1`, 'chart:class': `chart:${type}`, 'chart:attached-axis': axis },
  (domain === undefined ? '' : element('chart:domain', { 'table:cell-range-address': cells(domain, count) })) + points);
/** The styles of a series' points, equal neighbors together. */
function pointsXml(names) {
  const runs = [];
  for (const name of names) { const last = runs[runs.length - 1]; if (last && last.name === name) last.count++; else runs.push({ name, count: 1 }); }
  return runs.map(({ name, count }) => element('chart:data-point', { 'chart:style-name': name, 'chart:repeated': count > 1 ? String(count) : undefined })).join('');
}

function axisXml(styles, name, { shown, min, max, step, end, line, grid, text, format }, shape) {
  const style = styles.style({
    chart: {
      'chart:display-label': String(shown), 'chart:logarithmic': 'false', 'chart:minimum': String(min), 'chart:maximum': String(max), 'chart:interval-major': String(step), 'chart:text-overlap': 'true', 'text:line-break': 'false',
      // LibreOffice reads the bars' gap and overlap from the value axis.
      ...shape,
      'chart:axis-position': end ? 'end' : 'start', 'chart:axis-label-position': end ? 'outside-end' : 'outside-start', ...NO_TICKS,
    },
    graphic: strokeOf(line), text: shown ? looks(text) : undefined, format,
  });
  return element('chart:axis', { 'chart:dimension': name.slice(-1), 'chart:name': name, 'chart:style-name': style }, grid ? element('chart:grid', { 'chart:style-name': styles.style({ graphic: strokeOf(grid) }), 'chart:class': 'major' }) : '');
}
const NO_TICKS = { 'chart:tick-marks-major-inner': 'false', 'chart:tick-marks-major-outer': 'false', 'chart:tick-marks-minor-inner': 'false', 'chart:tick-marks-minor-outer': 'false' };
const strokeOf = (node) => (node ? { 'draw:stroke': 'solid', 'svg:stroke-width': cm(Number(node.style['stroke-width'] ?? 1)), 'svg:stroke-color': color(node.style.stroke) } : { 'draw:stroke': 'none' });
const fillOf = (node) => ({ 'draw:fill': 'solid', 'draw:fill-color': color(node.style.fill), 'draw:opacity': percent(node.opacity * Number(node.style['fill-opacity'] ?? 1)), ...strokeOf(node.style.stroke && node.style.stroke !== 'none' ? node : undefined) });
const symbolOf = (mark) => {
  const size = mark && cm(2 * Number(mark.attributes.r) + Number(mark.style['stroke-width'] ?? 0));
  return mark ? { 'chart:symbol-type': 'named-symbol', 'chart:symbol-name': 'circle', 'chart:symbol-width': size, 'chart:symbol-height': size } : { 'chart:symbol-type': 'none' };
};
const lineLook = (slide, line, mark) => ({ ...(line ? slide.strokeLook(line) : { 'draw:stroke': 'none' }), ...(mark ? { 'svg:stroke-color': color(mark.style.fill) } : {}), 'draw:fill-color': color(mark?.style.fill ?? line?.style.stroke) });

/** Columns, bars, lines and areas, stacked or not, and columns with lines over them. */
function cartesian({ kind, box, area, columns, rows, series, axes, across, stacked, whole, bars, shape: { gap, overlap } }, slide) {
  const styles = new ChartStyles(), count = rows.length, shape = bars ? { 'chart:gap-width': String(gap), 'chart:overlap': String(overlap) } : {}, { categories, values, second } = axes;
  const valuesXml = axisXml(styles, 'primary-y', values, shape) + (second ? axisXml(styles, 'secondary-y', second, shape) : '');
  const categoryStyle = styles.style({
    chart: { 'chart:display-label': String(categories.shown), 'chart:reverse-direction': across ? 'true' : undefined, 'chart:text-overlap': 'true', 'text:line-break': 'false', 'chart:axis-label-position': 'outside-start', 'chart:axis-position': '0', ...NO_TICKS },
    graphic: strokeOf(categories.line), text: categories.text ? looks(categories.text) : undefined,
  });
  // Each series: the look most of its points have, then each point.
  const seriesParts = series.map(({ column, kind: type, secondary, line, marks, labels, positions, format }) => {
    const points = rows.map((_, row) => {
      const label = positions[row] ? { 'chart:data-label-number': 'value', 'chart:data-label-text': 'false', 'chart:data-label-symbol': 'false', 'chart:label-position': positions[row] } : { 'chart:data-label-number': 'none' };
      const text = { text: positions[row] ? looks(labels[row]) : undefined, format: positions[row] ? format : undefined };
      if (type === 'bar') return styles.style({ chart: label, graphic: marks[row] ? fillOf(marks[row]) : NONE, ...text });
      if (type === 'area') return styles.style({ chart: label, graphic: line ? fillOf(line) : NONE, ...text });
      const mark = marks[row]?.name === 'circle' ? marks[row] : undefined;
      return styles.style({ chart: { ...label, ...symbolOf(mark) }, graphic: lineLook(slide, line, mark), ...text });
    });
    const most = [...points].sort((a, b) => points.filter((name) => name === b).length - points.filter((name) => name === a).length)[0];
    return seriesXml({ style: most, type, column, count, axis: secondary ? 'secondary-y' : 'primary-y', points: pointsXml(points) });
  });
  return part({
    styles, type: kind === 'area' ? 'area' : bars ? 'bar' : 'line', box, area, plot: { 'chart:vertical': across ? 'true' : undefined, 'chart:stacked': stacked && !whole ? 'true' : undefined, 'chart:percentage': whole ? 'true' : undefined },
    axes: element('chart:axis', { 'chart:dimension': 'x', 'chart:name': 'primary-x', 'chart:style-name': categoryStyle }, element('chart:categories', { 'table:cell-range-address': cells(0, count) })) + valuesXml,
    // LibreOffice stacks areas from front to back.
    series: (kind === 'area' && !stacked ? seriesParts.reverse() : seriesParts).join(''), table: { columns, rows },
  });
}

/** Pie and doughnut: LibreOffice draws the first ring outermost, OPF innermost. */
function round({ kind, area, columns, rows, series }) {
  const styles = new ChartStyles(), count = rows.length;
  const rings = series.map(({ column, marks }) => {
    const points = marks.map((mark) => styles.style({ graphic: mark ? fillOf(mark) : NONE }));
    return seriesXml({ style: points[0], type: 'circle', column, count, points: pointsXml(points) });
  });
  const bare = styles.style({ chart: { 'chart:display-label': 'false', ...NO_TICKS }, graphic: { 'draw:stroke': 'none' } }), clockwise = styles.style({ chart: { 'chart:display-label': 'false', 'chart:reverse-direction': 'true', ...NO_TICKS }, graphic: { 'draw:stroke': 'none' } });
  return part({
    styles, type: kind === 'pie' ? 'circle' : 'ring', box: area, area, plot: { 'chart:angle-offset': '90' }, series: rings.reverse().join(''), table: { columns, rows },
    axes: element('chart:axis', { 'chart:dimension': 'x', 'chart:name': 'primary-x', 'chart:style-name': bare }, element('chart:categories', { 'table:cell-range-address': cells(0, count) })) + element('chart:axis', { 'chart:dimension': 'y', 'chart:name': 'primary-y', 'chart:style-name': clockwise }),
  });
}

/** Points on two value axes, joined or not. */
function scatter({ box, area, columns, rows, series, axes }, slide) {
  const styles = new ChartStyles(), count = rows.length, axesXml = axisXml(styles, 'primary-x', axes.categories) + axisXml(styles, 'primary-y', axes.values);
  const drawn = series.map(({ column, line, marks }) => {
    const points = marks.map((mark) => styles.style({ chart: symbolOf(mark), graphic: lineLook(slide, line, mark) }));
    return seriesXml({ style: points[0], type: 'scatter', column, count, axis: 'primary-y', domain: 1, points: pointsXml(points) });
  });
  return part({ styles, type: 'scatter', box, area, plot: {}, axes: axesXml, series: drawn.join(''), table: { columns, rows } });
}
