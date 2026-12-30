// fromKeyx on files written the way the format's documentation describes, with what toKeyx never writes: presets, layout placeholders, crops, rotation, groups and connection lines.
import assert from 'node:assert/strict';
import { validate } from '@openpresentation/opf';
import { strToU8, zipSync } from 'fflate';
import { fromKeyx } from '../src/index.js';
import { familyOf } from '../src/fonts.js';

const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const pack = (main, { presets = [], data = {}, version = '1.0' } = {}) => zipSync({ 'main.json': strToU8(JSON.stringify(main)), 'manifest.json': strToU8(JSON.stringify({ package_version: version })), 'presets.json': strToU8(JSON.stringify(presets)), ...Object.fromEntries(Object.entries(data).map(([name, bytes]) => [`Data/${name}`, bytes])) });
const open = async (...args) => { const notes = [], deck = await fromKeyx(pack(...args), { onDiagnostic: (note) => notes.push(note) }); assert.equal(validate(deck).valid, true); return { deck, notes, codes: notes.map((note) => note.code) }; };
const rgba = (red, green, blue, alpha = 1) => ({ rgba: { red, green, blue, alpha } });
const at = (x, y, width, height, more) => ({ position: { x, y }, size: { width, height }, ...more });
const user = (object) => ({ source_kind: 'user', object });
const held = (kind, object) => ({ source_kind: 'placeholder', placeholder_info: { defined: { kind, is_visible: true } }, object });
const box = (string, geometry, more) => ({ textbox: { geometry, text: { string }, ...more } });
const base = (contents, more = {}) => ({ slide_size: { width: 1280, height: 720 }, theme: { name: 'White', slide_layouts: [{ identifier: 'one', name: 'Title & Body', contents: [] }] }, slides: [{ layout: 'one', contents }], ...more });

// Names of fonts.
assert.deepEqual(familyOf('Arial-BoldMT'), { family: 'Arial', bold: true, italic: false });
assert.equal(familyOf('RedHatDisplay-Bold').family, 'Red Hat Display');
assert.deepEqual(familyOf('OpenSans-LightItalic'), { family: 'Open Sans', bold: false, italic: true });

// A placeholder's look and place come from its preset, that preset's parent, and the layout; the layout's own artwork lies behind.
{
  const presets = [
    { identifier: 'heading', parent_identifier: 'root', properties: { character_properties: { font_name: 'Georgia-Bold' } } },
    { identifier: 'root', properties: { character_properties: { font_name: 'Georgia', font_size: 40, character_fill: { color: rgba(1, 0, 0) } } } },
  ];
  const layout = { identifier: 'one', name: 'Title & Body', background: { standard: { color: rgba(0, 0, 0.2) } }, contents: [
    held('title', { textbox: { geometry: at(80, 60, 1100, 90), paragraph_properties: { preset_identifier: 'heading' } } }),
    user({ shape: { geometry: at(0, 700, 1280, 20), fill: { color: rgba(0, 1, 0) } } }),
  ] };
  const { deck } = await open(base([held('title', { textbox: { text: { string: 'From the layout' } } }), held('body', box('One line', at(80, 180, 1100, 60))), held('slide_number', box('1', at(1200, 680, 40, 20)))], { theme: { slide_layouts: [layout] } }), { presets });
  assert.equal(deck.slides[0].title, 'From the layout');
  assert.equal(deck.slides[0].subtitle, 'One line');
  const all = JSON.stringify(deck);
  assert.match(all, /Georgia/);
  assert.match(all, /#FF0000/i);
  assert.match(all, /#000033/i);
  assert.match(all, /#00FF00/i, 'the layout\'s artwork');
}

// A list keeps its style until a paragraph says otherwise.
{
  const run = (string) => ({ run: { string } }), style = { levels: [{ label: { string: '•' }, label_indent: 0, text_indent: 20 }, { label: { number: { style: 'decimal' } }, label_indent: 20, text_indent: 20 }] };
  const paragraphs = [{ contents: [run('One')], list_style: style }, { contents: [run('Two '), { hyperlink: { run: { string: 'linked' }, target: { url: 'https://example.com/' } } }] }, { contents: [run('Under')], list_level: 1 }];
  const { deck } = await open(base([held('title', box('List', at(80, 40, 1100, 80))), held('body', { textbox: { geometry: at(80, 160, 1100, 400), text: { paragraphs } } })]));
  const list = deck.slides[0].list ?? deck.slides[0].blocks[0].list, words = JSON.stringify(list);
  assert.equal(list.length, 3);
  assert.match(words, /https:\/\/example\.com\//);
  assert.match(words, /"level":1/);
}

// Shapes in a group stand where the file says, turned around their middle; a connection line joins them.
{
  const shape = (identifier, geometry, more) => ({ shape: { identifier, geometry, fill: { color: rgba(0, 0, 1) }, path: { bezier: { path: 'M 0 0 L 100 0 L 100 50 L 0 50 Z', space: { position: { x: 0, y: 0 }, size: { width: 100, height: 50 } } } }, ...more } });
  const ends = (object_id, magnet, line_end) => ({ anchor: { object_id, magnet }, line_end });
  const { deck } = await open(base([
    held('title', box('Shapes', at(80, 40, 1100, 80))),
    user({ group: { children: [shape('a', at(100, 300, 200, 100)), shape('b', at(600, 250, 100, 200, { angle: 90 }), { text: { string: 'Turned' } })] } }),
    user(shape('c', at(900, 300, 200, 100))),
    user({ connectionLine: { tail: ends('a', 'east', 'none'), head: ends('c', 'west', 'filled_arrow'), line_type: { straight: {} }, stroke: { line: { color: rgba(0, 0, 0), width: 2 } } } }),
  ]));
  const { shapes } = deck.slides[0], [a, b] = shapes.filter((item) => item.shape?.fill === '#0000FF');
  assert.equal(a.shape.name, 'rectangle');
  assert.deepEqual([a.x, a.y, a.width, a.height].map((value) => Math.round(value * 1000)), [78, 417, 156, 139]);
  // A quarter turn swaps the sides of the box around it: 200 by 100 before the turn.
  assert.ok(b.shape.rotate === -90 && Math.round(b.x * 1280) === 650 && Math.round(b.y * 720) === 200, JSON.stringify(b));
  const line = shapes.find((item) => item.connector);
  const { stroke, ...joined } = line.connector;
  assert.deepEqual(joined, { from: { id: a.id, site: 3 }, to: { id: shapes[2].id, site: 1 }, route: 'straight' });
  assert.ok(stroke.end && !stroke.start);
}

// A crop is drawn as one; a picture OPF cannot take, a clip and a newer file are reported.
{
  const resource = (name) => ({ indirect: { identifier: name, filename: name } });
  const { deck, codes } = await open(base([
    held('title', box('Pictures', at(80, 40, 1100, 80))),
    user({ image: { geometry: at(100, 200, 400, 400), mask: { geometry: at(200, 250, 200, 200) }, resource: resource('dot.png'), description: 'A dot' } }),
    user({ image: { geometry: at(700, 200, 100, 100), resource: resource('scan.tiff') } }),
    user({ image: { geometry: at(700, 400, 100, 100), resource: resource('gone.png') } }),
    user({ movie: { geometry: at(900, 200, 100, 100), resource: resource('clip.mp4') } }),
  ]), { data: { 'dot.png': PNG, 'scan.tiff': PNG }, version: '2.0' });
  assert.deepEqual(codes, ['keyx-newer-version', 'keyx-picture-skipped', 'keyx-picture-skipped', 'keyx-clip-skipped']);
  const words = JSON.stringify(deck);
  assert.match(words, /A dot/);
  assert.match(decodeURIComponent(words), /viewBox=.{1,2}0 0 200 200/);
}

// Charts: rows as series, slices as series of one value, and x values in the first column of a scatter chart.
{
  const rows = (...values) => values.map((row) => ({ values: row.map((number) => ({ number })) })), chart = (kind, data, more) => user({ chart: { [kind]: { geometry: at(100, 150, 900, 500), data, ...more } } });
  const slide = (object) => ({ layout: 'one', contents: [held('title', box('Chart', at(80, 40, 1100, 80))), object] });
  const { deck } = await open({ ...base([]), slides: [
    slide(chart('stacked_bar', { plot_direction: 'rows_as_series', row_labels: ['North', 'South'], column_labels: ['May', 'June'], rows: rows([1, 2], [3, 4]) })),
    slide(chart('pie', { row_labels: ['Share'], column_labels: ['A', 'B', 'C'], rows: rows([5, 3, 2]) })),
    slide(chart('scatter', { row_labels: ['', ''], column_labels: ['x', 'Weight'], rows: rows([1, 10], [2, 30]) })),
  ] });
  const read = deck.slides.map((entry) => entry.chart ?? entry.blocks[0].chart);
  assert.equal(read[0].type, 'stacked-bar');
  assert.deepEqual(read[0].data, { columns: ['Category', 'North', 'South'], rows: [['May', 1, 3], ['June', 2, 4]] });
  assert.equal(read[1].type, 'pie');
  assert.deepEqual(read[1].data.rows, [['A', 5], ['B', 3], ['C', 2]]);
  assert.match(read[2].type, /^scatter/);
  assert.deepEqual(read[2].data.rows.map((row) => row.map(Number)), [[1, 10], [2, 30]]);
}

// Values that make no sense are passed over.
{
  const { deck } = await open(base([user(null), {}, user({ textbox: { text: 5 } }), user({ shape: { geometry: at('x', 0, 1, 1) } }), user({ chart: {} }), user({ table: { number_of_rows: 1e9, number_of_columns: 1e9, geometry: at(0, 0, 10, 10) } }), held('title', box('Still here', at(80, 40, 1100, 80)))], { stylesheet: [], theme: 4 }), { presets: { a: 1 } });
  assert.equal(deck.slides[0].title, 'Still here');
}
console.log('keyx-import: ok');
