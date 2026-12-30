// opf#1563, opf#1277: combo, column, line and area charts write the preview's plot (layoutTarget inner) and the preview's value axes.
//
// A combo chart wrote an outer plot area below a header row and an automatic one with chart options. PowerPoint sized that plot itself, and
// Keynote, which reads a manual box as the inner plot, drew the category names below the chart on the footer. A column chart with data
// labels or axis titles, and a line or area chart with options, left the plot to PowerPoint too. This test pins, for each case, that the
// plot in the file is the rectangle the preview draws (within the rounding of the file's fractions) and that every value axis shown has the
// preview's minimum, maximum and major unit.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {toSvg} from '@openpresentation/opf-render';
import {toPptx} from '../dist/index.js';

const EMU_PX = 9525;
const rows = [['Cranes', 140, 0.09], ['Software', 220, 0.12], ['Leasing', 60, 0.08], ['Repairs', 30, 0.05]];
const comboData = {columns: ['Product', {name: 'Revenue', format: '$#,##0'}, {name: 'Margin', format: '0%'}], rows};
const two = {columns: ['Product', 'Orders', 'Returns'], rows: rows.map(([name, value], index) => [name, value, value / 2 + index])};
const one = {columns: ['Product', 'Orders'], rows: two.rows.map(row => row.slice(0, 2))};
const long = {columns: ['Week', 'Orders'], rows: Array.from({length: 24}, (_, index) => [`Week ${index + 1}`, 1200 + (index * 37) % 90])};
const negative = {columns: ['Product', 'Change', 'Share'], rows: [['Cranes', -14, 9], ['Software', 22, 12], ['Leasing', -6, 8]]};
const titles = {category: {title: 'Product'}, value: {title: 'Orders'}};
const combo = extra => ({type: 'combo', series: [{ name: 'Margin', axis: 'secondary' }], data: comboData, ...extra});
const cases = {
  'combo': combo(),
  'combo, one value axis': {type: 'combo', data: two},
  'combo, values below zero': {type: 'combo', data: negative},
  'combo with axis titles': combo({axes: {category: { title: 'Product' }, value: { title: 'Revenue' }, secondary: { title: 'Margin' }}}),
  'combo with data labels': combo({dataLabels: 'all'}),
  ...Object.fromEntries(['left', 'right', 'top', 'bottom', 'none'].map(legend => [`combo, legend ${legend}`, combo({legend})])),
  ...Object.fromEntries(['column', 'line', 'area', 'stacked-column', 'stacked-area'].flatMap(type => [
    [`${type}, two series`, {type, data: two}],
    [`${type} with axis titles`, {type, data: two, axes: titles}],
    [`${type} with data labels`, {type, data: two, dataLabels: 'all'}],
    [`${type}, legend right`, {type, data: two, legend: 'right'}],
    [`${type}, legend bottom`, {type, data: two, legend: 'bottom'}],
    [`${type}, legend none`, {type, data: two, legend: 'none'}],
    [`${type}, one series, no legend and no labels`, {type, data: one, legend: 'none', dataLabels: 'none'}],
    [`${type}, legend top`, {type, data: two, legend: 'top'}],
    [`${type}, legend none, data labels`, {type, data: two, legend: 'none', dataLabels: 'all'}],
    [`${type}, one series`, {type, data: one}],
    [`${type}, one long series`, {type, data: long}],
    [`${type}, one series with a value axis title`, {type, data: one, axes: {value: { title: 'Orders' }}}],
  ])),
};
const names = Object.keys(cases);

for (const direction of ['ltr', 'rtl']) {
  const deck = {language: direction === 'rtl' ? 'he' : 'en-US', slides: names.map(name => ({title: 'Orders', text: 'A line of text beside the chart.', chart: cases[name]}))};
  const parts = unzipSync(await toPptx(deck));
  for (const [index, name] of names.entries()) {
    const label = `${name} (${direction})`, n = index + 1;
    const slide = strFromU8(parts[`ppt/slides/slide${n}.xml`]), xml = strFromU8(parts[`ppt/charts/chart${n}.xml`]);
    const [fx, fy, fw, fh] = /<p:graphicFrame>[\s\S]*?<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(slide).slice(1).map(value => Number(value) / EMU_PX);
    const layout = /<c:plotArea><c:layout><c:manualLayout><c:layoutTarget val="inner"\/><c:xMode val="edge"\/><c:yMode val="edge"\/><c:x val="([\d.]+)"\/><c:y val="([\d.]+)"\/><c:w val="([\d.]+)"\/><c:h val="([\d.]+)"\/>/.exec(xml);
    if (process.env.EXPLORE && !layout) { console.log(label, 'NO INNER', /<c:plotArea><c:layout.{0,60}/.exec(xml)[0]); continue; }
    assert.ok(layout, `${label}: the plot itself is written`);
    const [x, y, w, h] = layout.slice(1).map(Number);
    const written = {left: fx + x * fw, top: fy + y * fh, right: fx + (x + w) * fw, bottom: fy + (y + h) * fh};
    // The gridlines and the category axis line span the plot.
    const lines = [...toSvg(deck, n).matchAll(/<line\b[^>]*>/g)].map(([tag]) => Object.fromEntries([...tag.matchAll(/\b(x1|x2|y1|y2)="([-\d.]+)"/g)].map(([, key, value]) => [key, Number(value)])))
      .filter(line => line.y1 === line.y2 && Math.min(line.x1, line.x2) >= fx - 1 && Math.max(line.x1, line.x2) <= fx + fw + 1 && line.y1 >= fy - 1 && line.y1 <= fy + fh + 1 && Math.abs(line.x2 - line.x1) > fw / 3);
    // A small chart labels its marks and draws no value axis: only its category axis line is left, which has no top.
    const small = !/<c:valAx>(?:(?!<\/c:valAx>)[\s\S])*<c:delete val="0"\/>/.test(xml);
    assert.ok(lines.length >= (small ? 1 : 2), `${label}: the preview draws the category axis line, and gridlines beside a value axis`);
    const drawn = {left: Math.min(...lines.map(line => Math.min(line.x1, line.x2))), right: Math.max(...lines.map(line => Math.max(line.x1, line.x2))), top: Math.min(...lines.map(line => line.y1)), bottom: Math.max(...lines.map(line => line.y1))};
    const off = Object.keys(drawn).filter(side => !small || side !== 'top').map(side => [side, written[side] - drawn[side], 1e-4 * (side === 'left' || side === 'right' ? fw : fh) + 0.002]).filter(([, difference, step]) => Math.abs(difference) > step);
    if (process.env.EXPLORE) { if (off.length) console.log(label, 'OFF', off.map(([side, d]) => `${side} ${d.toFixed(1)}`).join(', ')); }
    else assert.deepEqual(off, [], `${label}: the plot in the file is the preview's`);
    const axes = [...xml.matchAll(/<c:valAx>[\s\S]*?<\/c:valAx>/g)].map(([axis]) => axis).filter(axis => !axis.includes('<c:delete val="1"/>'));
    const bare = axes.filter(axis => !/<c:max val/.test(axis) || !/<c:min val/.test(axis) || !/<c:majorUnit val/.test(axis));
    if (process.env.EXPLORE) { if (bare.length) console.log(label, 'axis without scale', bare.length, 'of', axes.length); }
    else assert.equal(bare.length, 0, `${label}: every value axis has the preview's scale`);
  }
}

// opf#1910: names the preview turns are written turned, each of them, without a side legend too, and beside a second chart (Keynote drew every fourth
// one flat and cut off). They are shortened only where the preview shortens them.
const table = labels => ({columns: ['Center', 'Orders'], rows: labels.map((label, index) => [label, 20 + (index * 37) % 50])});
const centers = Array.from({length: 12}, (_, index) => `Regional distribution center number ${index + 1}`);
const cities = ['Philadelphia', 'San Francisco', 'Minneapolis West', 'Jacksonville', 'Albuquerque East', 'Colorado Springs', 'Salt Lake Valley', 'Oklahoma City', 'New Orleans Port', 'Fort Lauderdale', 'Virginia Beach', 'Corpus Christi', 'Baton Rouge', 'Grand Rapids'];
const chart = (labels, type = 'column') => ({chart: {type, data: table(labels)}});
const turned = unzipSync(await toPptx({slides: [
  ...['column', 'line', 'area'].map(type => ({title: 'Orders by center', blocks: [chart(centers, type)]})),
  {title: 'Orders by city', blocks: [chart(cities)]},
  {title: 'Two charts', blocks: [chart(centers), chart(centers)]},
  {title: 'Short names', blocks: [chart(['North', 'South', 'East'])]},
]}));
const axisOf = n => /<c:catAx>[\s\S]*?<\/c:catAx>/.exec(strFromU8(turned[`ppt/charts/chart${n}.xml`]))[0];
const namesOf = n => [.../<c:cat>[\s\S]*?<\/c:cat>/.exec(strFromU8(turned[`ppt/charts/chart${n}.xml`]))[0].matchAll(/<c:v>([^<]*)<\/c:v>/g)].map(([, name]) => name);
for (const n of [1, 2, 3, 4, 5, 6]) {
  assert.match(axisOf(n), /<a:bodyPr rot="-5400000" vert="horz"\/>/, `chart ${n}: the names stand upright`);
  assert.match(axisOf(n), /<c:tickLblSkip val="1"\/>/, `chart ${n}: every name is drawn`);
}
for (const n of [1, 2, 3, 5, 6]) assert.ok(namesOf(n).every((name, index) => name.startsWith('…') && name.endsWith(String(index + 1))), `chart ${n}: names are cut at their start`);
assert.deepEqual(namesOf(4), cities, 'names the preview shows whole are written whole');
assert.doesNotMatch(axisOf(7), /<a:bodyPr rot/, 'names that lie flat stay as they were');
console.log(`classic-inner-plot: ${names.length} charts in two directions have the preview's plot and value axes`);
