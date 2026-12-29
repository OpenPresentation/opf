// OPF 0.40 (opf#1955): the radial bar chart in the PPTX export and import.
//
// It is a native doughnut chart with one ring per category, the last category innermost. A ring has three points: the value, what is left to the
// full value, and the quarter that stays empty (a third of the full value, unfilled). The workbook has a row per category, with the value in the
// column of the data and the other two beside it; what is left is a formula, so a value edited in PowerPoint fills its ring anew. The names and
// values are text boxes in one group with the chart (src/chart-overlays.js).
//
// The part is generated as a clustered bar chart of those three series, so the values take their number format, highlight and theme colors as
// any bar's do; applyRadialRings then turns the bars into rings, and readRadialRings turns the rings back into those bars.
import {encodeTextTag, decodeTextTag} from './code-provenance.js';
import {XMLParser} from './xml.js';

const RADIAL_URI = 'urn:openpresentation:chart-radial:v1';
const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const SERIES = /<c:ser>[\s\S]*?<\/c:ser>/g, GROUP = /<c:barChart>[\s\S]*?<\/c:barChart>/, RINGS = /<c:doughnutChart>[\s\S]*?<\/c:doughnutChart>/;
const asArray = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const escape = value => String(value).replace(/[&<>"]/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[character]));
const pointsOf = cache => new Map(asArray(cache?.['c:pt']).map(point => [Number(point.idx), String(point['c:v'] ?? '')]));
const solid = xml => /<c:spPr>\s*(<a:solidFill>[\s\S]*?<\/a:solidFill>)/.exec(xml ?? '')?.[1];
const round = value => Number(value.toPrecision(12));

/** The values of the two helper points of each ring. A value below zero draws no bar, and one past the full value a full one. */
const restOf = (value, full) => round(full - Math.min(full, Math.max(0, value ?? 0)));

/** The value series with its two helpers beside it, whose names are unique in the workbook. */
export function radialSeries(series, full) {
  const taken = new Set(series.map(entry => String(entry.name ?? '').toLowerCase()));
  const helper = (base, values) => {
    let name = base;
    for (let count = 2; taken.has(name.toLowerCase()); count += 1) name = `${base} ${count}`;
    taken.add(name.toLowerCase());
    return {name, labels: [...series[0].labels], values};
  };
  return [series[0], helper('Rest', series[0].values.map(value => restOf(value, full))), helper('Empty quarter', series[0].values.map(() => round(full / 3)))];
}

/** The formulas of the helper columns, by cell: what is left to the full value, and a third of it. */
export const radialFormulas = (values, full) => new Map(values.flatMap((_, row) => [[`C${row + 2}`, `${full}-MIN(${full},MAX(0,B${row + 2}))`], [`D${row + 2}`, `${full}/3`]]));

/**
 * The generated bar chart as rings. `form` is `{plot: {x, y, w, h}, hole, gap, track, surface}`: the square of the rings in shares of the chart's
 * frame, the hole as a share of its radius, the width of the line around each ring in EMU, and the colors of the unfilled part and of that line (RRGGBB).
 */
export function applyRadialRings(xml, {plot, hole, gap, track, surface}) {
  const group = xml.match(GROUP)?.[0], [bars, rest, empty] = (group?.match(SERIES) ?? []);
  if (!empty) throw Error('Generated radial bar chart has no helper series.');
  const read = [bars, rest, empty].map(ser => parser.parse(ser)['c:ser']);
  const names = read.map(ser => pointsOf(ser['c:tx']?.['c:strRef']?.['c:strCache']).get(0) ?? '');
  const categories = asArray(read[0]['c:cat']).map(cat => pointsOf((cat['c:strRef'] ?? cat['c:numRef'])?.['c:strCache'] ?? cat['c:numRef']?.['c:numCache']))[0] ?? new Map();
  const caches = read.map(ser => ser['c:val']?.['c:numRef']?.['c:numCache']), values = caches.map(pointsOf), code = String(caches[0]?.['c:formatCode'] ?? 'General');
  const sheet = /<c:f>([^<]*?)!\$B\$1<\/c:f>/.exec(bars)?.[1] ?? 'Sheet1', count = Number(caches[1]?.['c:ptCount']?.val ?? 0);
  const own = new Map([...bars.matchAll(/<c:dPt>[\s\S]*?<\/c:dPt>/g)].map(([point]) => [Number(/<c:idx val="(\d+)"/.exec(point)?.[1]), solid(point)]));
  // Every point states its color, so this only says, as on a bar chart, that the colors stand for the categories.
  const varied = /<c:varyColors val="1"\s*\/>/.test(group) ? 1 : 0;
  const base = solid(bars.slice(0, bars.search(/<c:(?:invertIfNegative|dPt|dLbls|cat|val)\b/)));
  const line = `<a:ln w="${gap}"><a:solidFill><a:srgbClr val="${surface}"/></a:solidFill><a:round/></a:ln>`, plain = hex => `<a:solidFill><a:srgbClr val="${hex}"/></a:solidFill>`;
  const point = (index, fill, outline) => `<c:dPt><c:idx val="${index}"/><c:bubble3D val="0"/><c:spPr>${fill}${outline}</c:spPr></c:dPt>`;
  const strings = (formula, texts) => `<c:strRef><c:f>${sheet}!${formula}</c:f><c:strCache><c:ptCount val="${texts.length}"/>${texts.map((text, index) => `<c:pt idx="${index}"><c:v>${escape(text)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef>`;
  // A doughnut draws its first series innermost.
  const rings = Array.from({length: count}, (_, order) => {
    const row = count - 1 - order, at = row + 2, value = values[0].get(row), fill = own.get(row) ?? base;
    // A doughnut draws the size of a value below zero, so its ring starts at the second point and states the value.
    const below = Number(value) < 0, from = below ? 1 : 0, cells = below ? `$C$${at}:$D$${at}` : `$B$${at}:$D$${at}`;
    const numbers = [value, values[1].get(row), values[2].get(row)].slice(from);
    return `<c:ser><c:idx val="${order}"/><c:order val="${order}"/><c:tx>${strings(`$A$${at}`, [categories.get(row) ?? ''])}</c:tx><c:spPr>${fill}${line}</c:spPr>`
      + `${below ? '' : point(0, fill, line)}${point(1 - from, plain(track), line)}${point(2 - from, '<a:noFill/>', '<a:ln><a:noFill/></a:ln>')}`
      + `<c:cat>${strings(below ? '$C$1:$D$1' : '$B$1:$D$1', names.slice(from))}</c:cat>`
      + `<c:val><c:numRef><c:f>${sheet}!${cells}</c:f><c:numCache><c:formatCode>${escape(code)}</c:formatCode><c:ptCount val="${numbers.length}"/>${numbers.map((number, index) => number === undefined ? '' : `<c:pt idx="${index}"><c:v>${number}</c:v></c:pt>`).join('')}</c:numCache></c:numRef></c:val>`
      + `${below ? `<c:extLst><c:ext uri="${RADIAL_URI}"><opf:radial xmlns:opf="${RADIAL_URI}" data="${encodeTextTag({v: 1, value: Number(value), name: names[0]})}"/></c:ext></c:extLst>` : ''}</c:ser>`;
  }).join('');
  const layout = `<c:layout><c:manualLayout><c:layoutTarget val="inner"/><c:xMode val="edge"/><c:yMode val="edge"/><c:x val="${plot.x}"/><c:y val="${plot.y}"/><c:w val="${plot.w}"/><c:h val="${plot.h}"/></c:manualLayout></c:layout>`;
  return xml.replace(/<c:plotArea>[\s\S]*<\/c:plotArea>/, () => `<c:plotArea>${layout}<c:doughnutChart><c:varyColors val="${varied}"/>${rings}<c:firstSliceAng val="0"/><c:holeSize val="${Math.round(hole * 100)}"/></c:doughnutChart><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea>`)
    .replace(/<c:legend>[\s\S]*?<\/c:legend>/, '');
}

const recordOf = ser => {
  const entry = asArray(ser['c:extLst']?.['c:ext']).find(item => item?.uri === RADIAL_URI)?.['opf:radial'];
  if (!entry) return undefined;
  try { const read = decodeTextTag(entry.data); return read?.v === 1 && Number.isFinite(read.value) ? read : undefined; } catch { return undefined; }
};

/**
 * Import: rings of a value, a rest and an empty quarter as the bar chart of their values, `{xml, radial, categories}` with the workbook range of the names; any other part as it is. Rings are read
 * by what they are: the last point of every ring is unfilled and the same, and it is a quarter of a ring that a value does not overfill.
 */
export function readRadialRings(xml) {
  const group = String(xml).match(RINGS)?.[0], parts = group?.match(SERIES) ?? [];
  if (!parts.length) return {xml};
  const rings = parts.map(part => {
    const ser = parser.parse(part)['c:ser'], kept = recordOf(ser), numbers = ser['c:val']?.['c:numRef']?.['c:numCache'], values = pointsOf(numbers), last = Number(numbers?.['c:ptCount']?.val ?? 0) - 1;
    const point = index => part.match(new RegExp(`<c:dPt>\\s*<c:idx val="${index}"\\s*/>[\\s\\S]*?</c:dPt>`))?.[0];
    if (last !== (kept ? 1 : 2) || !/<c:spPr>\s*<a:noFill\s*\/>/.test(point(last) ?? '')) return undefined;
    const read = index => values.has(index) ? Number(values.get(index)) : undefined, empty = read(last), rest = read(last - 1), value = kept ? kept.value : read(0);
    if (!(empty > 0) || !(rest >= 0)) return undefined;
    const cell = /^(.*)!\$?[A-Z]+\$?(\d+):/.exec(String(ser['c:val']['c:numRef']['c:f'] ?? ''));
    return {value, empty, whole: Math.abs(Math.max(0, value ?? 0) + rest - 3 * empty) < 0.01 * empty, name: pointsOf(ser['c:tx']?.['c:strRef']?.['c:strCache']).get(0) ?? '', row: Number(cell?.[2]), sheet: cell?.[1],
      column: kept?.name ?? pointsOf(ser['c:cat']?.['c:strRef']?.['c:strCache']).get(0) ?? '', code: String(numbers['c:formatCode'] ?? 'General'), fill: (kept ? undefined : solid(point(0))) ?? solid(part.slice(0, part.search(/<c:(?:dPt|cat|val)\b/)))};
  });
  if (rings.some(ring => !ring || Math.abs(ring.empty - rings[0].empty) > 1e-6 * rings[0].empty) || !rings.some(ring => ring.whole)) return {xml};
  const rows = rings.reverse(), count = rows.length, {column, code, sheet = 'Sheet1', row: first} = rows[0];
  const placed = Number.isFinite(first) && rows.every((ring, index) => ring.row === first + index) ? first : 2;
  const uses = new Map();
  for (const {fill} of rows) if (fill) uses.set(fill, (uses.get(fill) ?? 0) + 1);
  const base = [...uses].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  const bars = `<c:barChart><c:barDir val="bar"/><c:grouping val="clustered"/><c:varyColors val="${/<c:varyColors val="1"\s*\/>/.test(group) ? 1 : 0}"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:strRef><c:f>${sheet}!$B$${placed - 1}</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${escape(column)}</c:v></c:pt></c:strCache></c:strRef></c:tx>`
    + `${base ? `<c:spPr>${base}</c:spPr>` : ''}<c:invertIfNegative val="0"/>${rows.map(({fill}, index) => fill && fill !== base ? `<c:dPt><c:idx val="${index}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr>${fill}</c:spPr></c:dPt>` : '').join('')}`
    + `<c:cat><c:strRef><c:f>${sheet}!$A$${placed}:$A$${placed + count - 1}</c:f><c:strCache><c:ptCount val="${count}"/>${rows.map(({name}, index) => `<c:pt idx="${index}"><c:v>${escape(name)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef></c:cat>`
    + `<c:val><c:numRef><c:f>${sheet}!$B$${placed}:$B$${placed + count - 1}</c:f><c:numCache><c:formatCode>${escape(code)}</c:formatCode><c:ptCount val="${count}"/>${rows.map(({value}, index) => value === undefined ? '' : `<c:pt idx="${index}"><c:v>${value}</c:v></c:pt>`).join('')}</c:numCache></c:numRef></c:val></c:ser>`
    + '<c:gapWidth val="80"/><c:axId val="1"/><c:axId val="2"/></c:barChart><c:catAx><c:axId val="1"/><c:scaling><c:orientation val="maxMin"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:crossAx val="2"/></c:catAx><c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="1"/><c:axPos val="b"/><c:crossAx val="1"/></c:valAx>';
  return {xml: xml.replace(group, () => bars), radial: true, categories: `${sheet}!$A$${placed}:$A$${placed + count - 1}`};
}

/** Import: the bar chart of a radial bar chart's values as that type. Its labels are the shapes beside it (src/chart-overlays.js). */
export function withRadialRings(chart) {
  const {bars: _bars, dataLabels: _labels, legend: _legend, axes: _axes, type: _type, ...rest} = chart;
  return {type: 'radial-bar', ...rest};
}
