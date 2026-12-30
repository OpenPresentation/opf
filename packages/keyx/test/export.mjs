// toKeyx: OPF decks to Keynote Interchange Format files. The JSON of a small deck covers each mapping, and the file opens again with fromKeyx.
import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { validate } from '@openpresentation/opf';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';
import { strFromU8, unzipSync } from 'fflate';
import { fromKeyx, OPFKeyxError, toKeyx } from '../src/index.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const catalogs = [gallery];
async function save(deck, options = {}) {
  const diagnostics = [], fonts = await loadFonts({ pack: 'office', presentation: deck, catalogs });
  const bytes = await toKeyx(deck, { fonts, catalogs, onDiagnostic: (item) => diagnostics.push(item), ...options });
  const files = unzipSync(bytes), json = (name) => JSON.parse(strFromU8(files[name]));
  return { bytes, files, main: json('main.json'), manifest: json('manifest.json'), codes: diagnostics.map((item) => item.code) };
}
/** Every object of a slide, the ones in groups too, as `[kind, object]`. */
const objectsOf = (slide) => slide.contents.flatMap(function flat(entry) {
  const object = entry.object ?? entry, kind = Object.keys(object).find((key) => object[key] !== null && typeof object[key] === 'object');
  return kind === 'group' ? object.group.children.flatMap(flat) : [[kind, object[kind], entry]];
});
const of = (slide, kind) => objectsOf(slide).filter(([name]) => name === kind).map(([, object]) => object);

const deck = {
  name: 'Text & more',
  design: { fontScheme: { heading: 'Arial', body: 'Arial' } },
  slides: [
    { title: 'Growth plan', subtitle: 'Second line', notes: 'Say hello.\nThen pause.' },
    { id: 'facts', title: 'Facts', blocks: [
      { list: ['First', { text: 'Nested', level: 1 }, [{ text: 'Bold', bold: true }, ' and ', { text: 'linked', link: 'https://example.com/a?b=1&c=2' }]] },
      { table: { columns: ['Item', 'Value'], rows: [['Alpha', 1], ['Beta', 2]] } },
    ] },
    { title: 'Picture', image: { src: PNG, alt: 'A dot' }, hidden: true, design: { transition: 'fade' } },
    { title: 'Sales', chart: { type: 'column', data: { columns: ['Quarter', 'Sales', 'Costs'], rows: [['Q1', 4, 3], ['Q2', 6, 5]] } } },
    { title: 'Funnel', chart: { type: 'funnel', data: { columns: ['Stage', 'People'], rows: [['Seen', 40], ['Bought', 6]] } } },
  ],
};
const first = await save(deck);
assert.equal(first.manifest.package_version, '1.0');
assert.deepEqual([...(await toKeyx(deck, { fonts: await loadFonts({ pack: 'office', presentation: deck, catalogs }), catalogs }))], [...first.bytes], 'the same bytes each time');
const { slides } = first.main;
assert.equal(slides.length, 5);

// The title fills the title placeholder, once for each slide.
for (const slide of slides) assert.equal(slide.contents.filter((entry) => entry.placeholder_info?.defined.kind === 'title').length, 1);
assert.equal(slides[0].note.string, 'Say hello.\nThen pause.');
const text = JSON.stringify(slides[1]);
assert.match(text, /"url":"https:\/\/example\.com\/a\?b=1&c=2"/);
// Saved under the font the deck names, not the stand-in it is measured with.
assert.match(text, /"font_name":"Arial/);
assert.doesNotMatch(text, /Arimo/);

const [table] = of(slides[1], 'table');
assert.deepEqual([table.number_of_rows, table.number_of_columns, table.number_of_header_rows], [3, 2, 1]);
const [picture] = of(slides[2], 'image');
assert.equal(picture.description, 'A dot');
assert.ok(first.files[`Data/${picture.resource.indirect.identifier}`], 'the picture is in the file');

const charts = of(slides[3], 'chart');
assert.equal(charts.length, 1);
assert.deepEqual(charts[0].column.data.rows.map((row) => row.values.map((value) => value.number)), [[4, 3], [6, 5]]);
assert.equal(of(slides[4], 'chart').length, 0);
assert.deepEqual(first.codes.filter((code) => /^(chart|hidden|slide-timing)/.test(code)), ['hidden-slide-shown', 'slide-timing-dropped', 'chart-drawn-as-shapes']);
assert.equal(of((await save({ slides: [deck.slides[3]] }, { chartMode: 'shapes' })).main.slides[0], 'chart').length, 0);

// And back.
const back = await fromKeyx(first.bytes);
assert.equal(validate(back).valid, true);
assert.deepEqual(back.slides.map((slide) => slide.title), ['Growth plan', 'Facts', 'Picture', 'Sales', 'Funnel']);
assert.equal(back.slides[0].subtitle, 'Second line');
assert.equal(back.slides[0].notes, 'Say hello.\nThen pause.');
const blocks = back.slides[1].blocks, again = blocks.find((block) => block.table).table;
assert.deepEqual([again.columns, again.rows], [['Item', 'Value'], [['Alpha', '1'], ['Beta', '2']]]);
assert.match(JSON.stringify(blocks.find((block) => block.list).list), /"level":1/);
assert.deepEqual(back.slides[3].blocks.find((block) => block.chart).chart.data, { columns: ['Category', 'Sales', 'Costs'], rows: [['Q1', 4, 3], ['Q2', 6, 5]] });

await assert.rejects(toKeyx({ slides: [{ title: 4 }] }), (error) => error instanceof OPFKeyxError && error.code === 'invalid-opf' && error.findings.length > 0);
await assert.rejects(toKeyx(deck, { chartMode: 'pictures' }), { code: 'invalid-options' });

// Charts open as they were saved: their legend, axis names, target lines, ranges, colors and number formats are the chart's own again.
{
  const quarters = [['Q1', 12, 0.31], ['Q2', 18, 0.35], ['Q3', 24, 0.3]], money = { name: 'Revenue', format: '$0.0' }, share = { name: 'Margin', format: '0%' };
  const { bytes } = await save({ name: 'Charts', slides: [
    { title: 'Mix', chart: { type: 'combo', series: [{ name: 'Margin', draw: 'line', axis: 'secondary' }], axes: { category: { title: 'Quarter' }, value: { title: 'Revenue ($M)' }, secondary: { title: 'Margin' } }, data: { columns: ['Quarter', money, share], rows: quarters } } },
    { title: 'Target', chart: { type: 'column', referenceLines: [{ value: 20, label: 'Target 20' }], colors: ['#C0392B'], data: { columns: ['Quarter', 'Revenue'], rows: quarters.map(([name, value]) => [name, value]) } } },
    { title: 'Bars', chart: { type: 'bar', referenceLines: [{ value: 15, label: 'Goal 15' }], data: { columns: ['Quarter', 'Revenue'], rows: quarters.map(([name, value]) => [name, value]) } } },
    { title: 'Ranges', chart: { type: 'column', bands: [{ to: 10, label: 'Low' }, { to: 30, label: 'High' }], data: { columns: ['Quarter', 'Revenue'], rows: quarters.map(([name, value]) => [name, value]) } } },
    { title: 'Legend', chart: { type: 'column', legend: 'bottom', colors: ['#112233', '#445566'], data: { columns: ['Quarter', 'North', 'South'], rows: [['Q1', 1, 2], ['Q2', 3, 4]] } } },
    { title: 'Lines', chart: { type: 'line', data: { columns: ['Quarter', 'North', 'South'], rows: [['Q1', 1, 12], ['Q2', 3, 14]] } } },
    { title: 'Share', chart: { type: 'pie', legend: 'right', data: { columns: ['Region', 'Share'], rows: [['North', 60], ['South', 40]] } } },
    { title: 'Highlight', chart: { type: 'column', highlight: { categories: ['Q2'], color: '#AA0000', mutedColor: '#BBBBBB' }, data: { columns: ['Quarter', 'Revenue'], rows: quarters.map(([name, value]) => [name, value]) } } },
  ] });
  const back = await fromKeyx(bytes), charts = back.slides.map((slide) => slide.blocks.find((block) => block.type === 'chart').chart);
  assert.equal(validate(back, { catalogs }).valid, true);
  back.slides.forEach((slide, i) => assert.equal(slide.shapes, undefined, `slide ${i + 1} has no loose pieces`));
  const [mix, target, bars, ranges, legend, lines, pie, highlight] = charts;
  assert.equal(mix.type, 'combo');
  assert.deepEqual(mix.series, [{ name: 'Margin', draw: 'line', axis: 'secondary' }]);
  assert.deepEqual(mix.axes, { category: { title: 'Quarter' }, value: { title: 'Revenue ($M)' }, secondary: { title: 'Margin' } });
  assert.deepEqual(mix.data.columns.slice(1), [money, share]);
  assert.equal(mix.legend, undefined, 'OPF places the legend');
  assert.deepEqual(target.colors, ['#C0392B']);
  assert.equal(target.referenceLines.length, 1);
  assert.equal(target.referenceLines[0].value, 20);
  assert.equal(bars.referenceLines[0].value, 15);
  assert.deepEqual(ranges.bands, [{ to: 10, label: 'Low' }, { to: 30, label: 'High' }]);
  assert.equal(legend.legend, 'bottom');
  assert.deepEqual(legend.colors, ['#112233', '#445566']);
  assert.equal(lines.legend, undefined);
  assert.equal(pie.legend, 'right');
  assert.deepEqual(highlight.highlight, { categories: ['Q2'], color: '#AA0000', mutedColor: '#BBBBBB' });
}

// A slide's text stays beside its drawing, and every label of a diagram at its own height.
{
  const { bytes } = await save({ name: 'Drawings', slides: [
    { title: 'Client', blocks: [{ list: ['One call', 'One answer'] }, { diagram: 'sequenceDiagram\n  participant Client\n  participant API\n  Client->>API: Ask\n  API-->>Client: Answer' }] },
    { title: 'Rollout', diagram: 'timeline\n  section Pilot\n    Q1 : One team\n  section Scale\n    Q2 : All teams' },
  ] });
  const back = await fromKeyx(bytes), [client, rollout] = back.slides;
  assert.equal(client.blocks.filter((block) => block.type === 'list').length, 1);
  assert.match(client.layout, /^custom:arrangement-/, 'the list keeps its place');
  const heights = ['Pilot', 'Q1', 'One team'].map((words) => rollout.shapes.find((shape) => JSON.stringify(shape.text ?? '').includes(`"${words}"`))?.y);
  assert.ok(heights[0] < heights[1] && heights[1] < heights[2], `labels stand on lines of their own: ${heights}`);
}

// What Keynote draws in its own way: a text has room for a wider font and shrinks before it loses words, points that stand out are a series
// of their own, axis lines keep their color as lines, and a scale that ends between two steps is drawn. None of it is left when the file comes back.
{
  const months = [['Jan', 9], ['Feb', 10], ['Mar', 20]], { main, bytes } = await save({ name: 'Drawn', slides: [
    { title: 'Lines', chart: { type: 'line', highlight: { categories: ['Mar'], color: '#AA0000', mutedColor: '#BBBBBB' }, dataLabels: 'all', data: { columns: ['Month', 'Share'], rows: months } } },
    { title: 'Pairs', chart: { type: 'column', dataLabels: 'all', data: { columns: ['Quarter', 'North', 'South'], rows: [['Q1', 1, 2], ['Q2', 3, 4]] } } },
    { title: 'Uneven', chart: { type: 'scatter', axes: { value: { max: 230 } }, data: { columns: ['Point', 'Size', 'Load'], rows: [['A', 14, 8], ['B', 420, 210]] } } },
    { title: 'Support requests come mostly from two of our sources, as before', diagram: 'flowchart LR\n  A[Request] --> B[Release]' },
  ] });
  const later = await save({ name: 'Later', slides: [{ title: 'Phases', chart: { type: 'stacked-bar', data: { columns: ['Phase', 'Start', 'Weeks'], rows: [['Design', 0, 3], ['Order', 3, 4]] }, mapping: { offset: 'Start', series: ['Weeks'] } } }] });
  const floating = of(later.main.slides[0], 'chart')[0].stacked_bar;
  assert.deepEqual(floating.data.rows.map((row) => row.values.map((value) => value.number)), [[0, 3], [3, 4]], 'bars start where their phase does');
  assert.equal(floating.series[0].fill.color.rgba.alpha, 0);
  assert.deepEqual((await fromKeyx(later.bytes)).slides[0].blocks[0].chart.mapping, { offset: 'Start', series: ['Weeks'] });
  const newest = await save({ name: 'Newest', slides: [{ title: 'Orders', chart: { type: 'column', highlight: { categories: ['Mar'], color: '#AA0000', mutedColor: '#BBBBBB' }, dataLabels: 'all', data: { columns: ['Month', 'Share'], rows: months } } }] });
  assert.equal(of(newest.main.slides[0], 'chart')[0].stacked_column.series.some((entry) => entry.show_value_labels), false, 'Keynote would write the values inside the bars');
  assert.match(JSON.stringify(newest.main), /"20"/, 'so they are drawn');
  const again = (await fromKeyx(newest.bytes)).slides[0];
  assert.equal(again.shapes, undefined);
  assert.equal(again.blocks[0].chart.dataLabels, 'all');
  const small = await save({ name: 'Small', slides: [{ title: 'Parts', chart: { type: 'stacked-column', data: { columns: ['Quarter', 'New', 'Renewed'], rows: [['Q1', 0, 3], ['Q2', 3, 4]] } } }] });
  assert.deepEqual(of(small.main.slides[0], 'chart')[0].stacked_column.series.map((entry) => entry.show_value_labels), [false, true, true], 'a value without a bar has no number');
  assert.deepEqual((await fromKeyx(small.bytes)).slides[0].blocks[0].chart.data.rows, [['Q1', 0, 3], ['Q2', 3, 4]]);
  const [lines, pairs, uneven, steps] = main.slides, [chart] = of(lines, 'chart'), sent = JSON.stringify(main);
  assert.doesNotMatch(sent, /"shrink_to_fit":false/);
  assert.deepEqual(chart.line.data.column_labels, ['Share (2)', 'Share'], 'the points that stand out are on top');
  assert.deepEqual(chart.line.data.rows.map((row) => row.values[0].number), [undefined, undefined, 20]);
  assert.deepEqual(chart.line.series.map((series) => [series.connection_line_type, series.symbol_type]), [['none', 'circle'], ['straight', 'circle']]);
  assert.equal(chart.line.series[1].symbol_fill.color.rgba.alpha, 0, 'the line has points nobody sees, which keep the values off it');
  assert.deepEqual(chart.line.series.map((series) => series.show_value_labels), [false, true], 'each value once');
  assert.equal(chart.line.category_axis.show_axis, false);
  assert.equal(of(uneven, 'chart')[0].scatter.value_axis_y.show_major_gridlines, false, 'grid lines keep their color as lines');
  assert.ok(JSON.stringify(pairs).includes('"chart-axis-'), 'the axis is a line');
  assert.ok(uneven.contents.some(({ object }) => object.group?.children.every((child) => (child.shape ?? child.textbox)?.identifier?.startsWith('chart-axis-'))), 'its lines and numbers move together');
  assert.equal(of(pairs, 'chart')[0].column.series[0].value_label_position, 'outside_top');
  assert.ok([...sent.matchAll(/"path":"M 0 0 L 0 0"/g)].length === 0, 'no line without a length');
  assert.equal(of(uneven, 'chart')[0].scatter.value_axis_y.show_labels, false, 'its numbers are texts');
  const identifiers = main.slides.flatMap((slide) => objectsOf(slide).map(([, object]) => object.identifier).filter(Boolean));
  assert.equal(new Set(identifiers).size, identifiers.length, 'every identifier once');
  for (const slide of main.slides) for (const [kind, object] of objectsOf(slide)) if (kind === 'textbox') assert.ok(object.geometry.position.x + object.geometry.size.width <= 960, 'text stays on the slide');
  assert.ok(objectsOf(steps).some(([, object]) => /-room-[1-9]/.test(object.identifier ?? '')), 'a label has room at its sides');
  const back = await fromKeyx(bytes);
  assert.deepEqual(back.slides[0].blocks[0].chart.data, { columns: ['Month', 'Share'], rows: months });
  assert.deepEqual(back.slides.slice(0, 3).map((slide) => slide.shapes), [undefined, undefined, undefined]);
}

// A code font that no Mac has is Menlo there, so that its columns stay in line; the deck gets its own font back.
{
  const { main, bytes } = await save({ name: 'Code', design: { fontScheme: { heading: 'Arial', body: 'Arial', code: 'Roboto Mono' } }, slides: [{ title: 'Rule', code: { source: 'if a:\n    b()', language: 'python' } }] });
  const names = [...JSON.stringify(main).matchAll(/"font_name":"([^"]+)"/g)].map(([, name]) => name);
  assert.ok(names.includes('Menlo-Regular'), 'Menlo');
  assert.ok(!names.some((name) => name.startsWith('RobotoMono')));
  assert.match(JSON.stringify(main), /"compatibility_font_name":"Roboto Mono"/);
  assert.doesNotMatch(JSON.stringify(await fromKeyx(bytes)), /Menlo/);
}

// The second paragraph of a list entry starts where its first one does, also in a smaller size.
{
  const { main } = await save({ name: 'Set in', slides: [{ title: 'List', layout: 'list', blocks: [{ region: 'body', list: [{ text: 'A fixed roast day' }, { text: 'Smaller bags', description: 'One kilo goes stale.' }] }] }] });
  const entries = objectsOf(main.slides[0]).flatMap(([, object]) => object.text?.paragraphs ?? []).filter((paragraph) => paragraph.list_style);
  const starts = entries.map((paragraph) => paragraph.list_style.levels[0].text_indent * paragraph.contents[0].run.style.font_size);
  assert.equal(entries.length, 3);
  assert.ok(starts.every((start) => Math.abs(start - starts[0]) < 0.05), starts.join(' '));
}

console.log('keyx-export: ok');
