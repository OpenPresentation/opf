// Settings that moved to another place or form (src/format-moves.ts). One table answers validation, `opf fix` and the PowerPoint importer
// (renameRecordKeys), so for every move the two rewrites must give the same deck, which is valid and stable.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fix, renameRecordKeys, validate } from '../dist/index.js';

const chart = { type: 'column', data: { columns: ['Quarter', 'Orders'], rows: [['Q1', 4], ['Q2', 6]] } };
const picture = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const deck = (slide, rest = {}) => ({ ...rest, slides: [{ title: 'One', ...slide }] });
const boxes = (one, two, rest = {}) => ({ text: 'Body', shapes: [{ id: 'a', x: 0.1, y: 0.6, width: 0.1, height: 0.1, shape: 'ellipse', ...one }, { id: 'b', x: 0.6, y: 0.6, width: 0.1, height: 0.1, shape: 'ellipse' }, { connector: two, ...rest }] });
const behind = (background) => deck({ text: 'B', design: { background } });
const gradient = { stops: [{ color: 'accent1', position: 0 }, { color: 'accent2', position: 1 }] };
const low = (anchor) => ({ catalogs: { local: { source: 'https://example.com', layouts: { low: { name: 'Low', regions: [{ name: 'title' }, { name: 'body' }], anchor } } } } });

/** [what moved, the old deck, the new deck, the id of the fix] */
const MOVES = [
  ['an overlay shape\'s anchor', deck(boxes({ text: 'T', anchor: 'top' }, { from: 'a', to: 'b' })), deck(boxes({ text: 'T', shape: { name: 'ellipse', verticalAlign: 'top' } }, { from: 'a', to: 'b' })), 'use-vertical-align'],
  ['a connector\'s sites', deck(boxes({}, { from: 'a', to: 'b', fromSite: 3, toSite: 1 })), deck(boxes({}, { from: { id: 'a', site: 3 }, to: { id: 'b', site: 1 } })), 'fold-into-object'],
  ['a shape\'s settings', deck({ blocks: [{ shape: 'roundRect', adjust: { adj: 0.2 }, fill: 'accent2', padding: 8, text: 'T' }] }), deck({ blocks: [{ shape: { name: 'roundedRectangle', adjust: { adj: 0.2 }, fill: 'accent2', padding: 8 }, text: 'T' }] }), 'fold-into-object'],
  ['an outline of the author\'s own', deck({ blocks: [{ path: 'M0 0L1 0L1 1Z', fill: 'accent2', text: 'T' }] }), deck({ blocks: [{ text: 'T', shape: { path: 'M0 0L1 0L1 1Z', fill: 'accent2' } }] }), 'fold-into-object'],
  ['a shape\'s name', deck({ blocks: [{ shape: 'can', text: 'T' }] }), deck({ blocks: [{ shape: 'cylinder', text: 'T' }] }), 'spell-out-shape'],
  ['a picture\'s settings and its outline', deck({ blocks: [{ image: { src: picture, alt: 'A' }, shape: 'roundRect', adjust: { adj: 0.1 }, fit: 'cover', overlay: { color: 'dark1', opacity: 0.4 } }] }), deck({ blocks: [{ image: { src: picture, alt: 'A', shape: { name: 'roundedRectangle', adjust: { adj: 0.1 } }, fit: 'cover', overlay: { color: 'dark1', opacity: 0.4 } } }] }), 'fold-into-object'],
  ['the room around a placed picture', deck({ blocks: [{ image: { src: picture, alt: 'A', placement: { edge: 'end', inset: true } } }, { text: 'T' }] }), deck({ blocks: [{ image: { src: picture, alt: 'A', placement: { edge: 'end', inset: 57.6 } } }, { text: 'T' }] }), 'inset-pixels'],
  ['an overlay picture that only decorates', deck({ text: 'B', shapes: [{ x: 0.1, y: 0.6, width: 0.1, height: 0.1, image: { src: picture, alt: 'A' }, decorative: true }] }), deck({ text: 'B', shapes: [{ x: 0.1, y: 0.6, width: 0.1, height: 0.1, image: { src: picture, alt: '' } }] }), 'fold-into-object'],
  ['a connector\'s line', deck(boxes({}, { from: 'a', to: 'b' }, { stroke: { width: 2 }, alt: 'Then' })), deck(boxes({}, { from: 'a', to: 'b', stroke: { width: 2 }, alt: 'Then' })), 'fold-into-object'],
  ['a surface\'s picture and corner', deck({ blocks: [{ text: 'T', surface: { image: picture, fit: 'contain', adjust: { adj: 0.1 } } }] }), deck({ blocks: [{ text: 'T', surface: { image: { src: picture, fit: 'contain' }, shape: { name: 'roundedRectangle', adjust: { adj: 0.1 } } } }] }), 'fold-into-object'],
  ['a theme slot as the background', behind({ type: 'theme', slot: 'dark1' }), behind('dark1'), 'background-as-fill'],
  ['a theme slot with full opacity', behind({ type: 'theme', slot: 'dark1', opacity: 1 }), behind('dark1'), 'background-as-fill'],
  ['a theme slot seen through', behind({ type: 'theme', slot: 'dark1', opacity: 0.5 }), behind({ color: 'dark1', opacity: 0.5 }), 'background-as-fill'],
  ['a slot as a color of the slide\'s own, which a variant leaves', behind({ type: 'solid', color: 'dark1' }), behind({ color: 'dark1' }), 'background-as-fill'],
  ['a color background', behind({ type: 'solid', color: '#1E40AF' }), behind('#1E40AF'), 'background-as-fill'],
  ['a gradient background, which ran left to right', behind({ type: 'gradient', gradient }), behind({ gradient: { angle: 0, ...gradient } }), 'background-as-fill'],
  ['a pattern background', behind({ type: 'pattern', pattern: { preset: 'dkUpDiag' } }), behind({ pattern: { preset: 'dkUpDiag' } }), 'background-as-fill'],
  ['a picture background with nothing else', behind({ type: 'image', src: 'https://example.com/a.jpg' }), behind('https://example.com/a.jpg'), 'background-as-fill'],
  ['a table cell\'s anchor', deck({ table: { columns: ['A'], rows: [[{ value: 'x', style: { anchor: 'middle' } }]] } }), deck({ table: { columns: ['A'], rows: [[{ value: 'x', style: { verticalAlign: 'middle' } }]] } }), 'use-vertical-align'],
  ['a layout record\'s anchor', deck({ text: 'B', layout: 'local:low' }, low('bottom')), deck({ text: 'B', layout: 'local:low' }, low({ y: 'bottom' })), 'use-anchor-y'],
  ['a reference line\'s label place', deck({ chart: { ...chart, referenceLines: [{ value: 5, label: 'Goal', labelPosition: 'start' }] } }), deck({ chart: { ...chart, referenceLines: [{ value: 5, label: { text: 'Goal', position: 'start' } }] } }), 'fold-into-object'],
  ['a footer date\'s format', deck({ text: 'B' }, { design: { footer: { start: { date: true, dateFormat: 'yyyy' } } } }), deck({ text: 'B' }, { design: { footer: { start: { date: { format: 'yyyy' } } } } }), 'fold-into-object'],
  ['a logo switched off', deck({ text: 'B' }, { design: { logo: false } }), deck({ text: 'B' }, { design: { logo: 'none' } }), 'false-to-none'],
  ['a picture background\'s overlay', behind({ type: 'image', src: picture, overlay: false, tone: 'dark' }), behind({ image: { src: picture, overlay: 'none' }, appearance: 'dark' }), 'background-as-fill'],
  ['the default catalog switched off', deck({ text: 'B' }, { catalogs: { default: false } }), deck({ text: 'B' }, { catalogs: { default: 'none' } }), 'false-to-none'],
  ['a deck\'s fonts', deck({ text: 'B' }, { design: { fontScheme: { id: 'aptos', major: 'Georgia', minor: 'Arial', eastAsian: { minor: 'Meiryo' } } } }), deck({ text: 'B' }, { design: { fontScheme: { id: 'aptos', heading: 'Georgia', body: 'Arial', eastAsian: { body: 'Meiryo' } } } }), 'font-roles'],
  ['an embedded font scheme', deck({ text: 'B', design: { fontScheme: 'house' } }, { catalogs: { custom: { fontSchemes: { house: { name: 'House', major: 'Georgia', minor: 'Arial', complexScript: { major: 'Mangal' } } } } } }), deck({ text: 'B', design: { fontScheme: 'house' } }, { catalogs: { custom: { fontSchemes: { house: { name: 'House', heading: 'Georgia', body: 'Arial', complexScript: { heading: 'Mangal' } } } } } }), 'font-roles'],
  ['a font named twice, where the role already won', deck({ text: 'B' }, { design: { fontScheme: { major: 'Georgia', heading: 'Lora', body: 'Arial' } } }), deck({ text: 'B' }, { design: { fontScheme: { heading: 'Lora', body: 'Arial' } } }), 'font-roles'],
  ['a color scheme\'s accent roles', deck({ text: 'B' }, { design: { colorScheme: { id: 'studio', primary: '#0F766E', accent: '#B45309', highlight: 'primary' } } }), deck({ text: 'B' }, { design: { colorScheme: { id: 'studio', accent1: '#0F766E', accent3: '#B45309', highlight: 'primary' } } }), 'role-to-slot'],
  ['a light color scheme\'s roles, on a slide', deck({ text: 'B', design: { colorScheme: { background: '#FFF8E7', surface: '#EEEEDD', text: '#334455', textSecondary: '#556677' } } }), deck({ text: 'B', design: { colorScheme: { light1: '#FFF8E7', light2: '#EEEEDD', dark1: '#334455', dark2: '#556677' } } }), 'role-to-slot'],
  ['a dark color scheme\'s roles, whose background makes the slide dark', deck({ text: 'B' }, { design: { colorScheme: { background: '#0B1B2B', surface: '#1E293B', text: '#E8F1F8', textSecondary: '#94A3B8' } } }), deck({ text: 'B' }, { design: { colorScheme: { dark1: '#0B1B2B', dark2: '#1E293B', light1: '#E8F1F8', light2: '#94A3B8' }, variant: 'dark1' } }), 'role-to-slot'],
  ['a dark color scheme\'s roles under a background of its own', deck({ text: 'B' }, { design: { background: '#101820', colorScheme: { background: '#0B1B2B', text: '#E8F1F8' } } }), deck({ text: 'B' }, { design: { background: '#101820', colorScheme: { dark1: '#0B1B2B', light1: '#E8F1F8' } } }), 'role-to-slot'],
  ['a role beside its slot, which stays', deck({ text: 'B' }, { design: { colorScheme: { accent1: '#0F766E', primary: '#1D4ED8' } } }), deck({ text: 'B' }, { design: { colorScheme: { accent1: '#0F766E' } } }), 'role-to-slot'],
  ['data labels', deck({ chart: { ...chart, dataLabels: true } }), deck({ chart: { ...chart, dataLabels: 'all' } }), 'boolean-to-word'],
  ['a code block\'s marked lines', deck({ code: { source: 'a\nb', language: 'text', highlight: [2] } }), deck({ code: { source: 'a\nb', language: 'text', highlight: { lines: [2] } } }), 'wrap-in-object'],
];

for (const [name, old, expected, id] of MOVES) {
  test(`${name}: validation offers the fix, and opf fix and the importer write the same`, () => {
    const before = structuredClone(old);
    const offered = validate(old).findings.flatMap(({ fixes = [] }) => fixes).find((entry) => entry.id === id);
    assert.ok(offered, `the fix ${id} is offered`);
    assert.equal(offered.safe, true);
    const result = fix(old);
    assert.equal(result.report.valid, true, result.findings.filter(({ severity }) => severity === 'error').map(({ path, message }) => `${path} ${message}`).join('; '));
    assert.deepEqual(result.document, expected);
    assert.deepEqual(renameRecordKeys(old), result.document, 'a stored record is rewritten as the deck is');
    assert.equal(renameRecordKeys(result.document), result.document, 'the current form comes back as the same object');
    assert.deepEqual(old, before, 'the old deck is not changed');
  });
}

test('several moves of one object are all made', () => {
  const old = deck({ text: 'B' }, { design: { logo: false, watermark: false, listBullet: 'none' } });
  assert.deepEqual(fix(old).document.design, { logo: 'none', watermark: 'none', list: { bullet: 'none' } });
  assert.deepEqual(renameRecordKeys(old).design, { logo: 'none', watermark: 'none', list: { bullet: 'none' } });
});

test('0.40: a setting beside the new form joins it, and one that says something else is left to a person', () => {
  const mixed = deck({ blocks: [{ shape: { name: 'ellipse', fill: 'accent1' }, rotate: 10, text: 'T' }] });
  assert.deepEqual(fix(mixed).document.slides[0].blocks[0], { shape: { name: 'ellipse', fill: 'accent1', rotate: 10 }, text: 'T' });
  const twice = deck({ blocks: [{ shape: { name: 'ellipse', fill: 'accent1' }, fill: 'accent2', text: 'T' }] });
  assert.deepEqual(renameRecordKeys(twice), twice);
  assert.equal(fix(twice).report.valid, false);
});

test('0.40: a shape and a picture in one block, and a picture\'s setting on a shape, are refused', () => {
  const at = (block, path) => assert.ok(validate(deck({ blocks: [block] })).findings.some((finding) => finding.severity === 'error' && finding.path.startsWith(path)), JSON.stringify(block));
  at({ shape: { name: 'ellipse', fit: 'cover' }, text: 'T' }, '/slides/0/blocks/0/shape');
  at({ image: { src: picture, alt: 'A', fill: 'accent1' } }, '/slides/0/blocks/0/image');
});

test('a layout record is rewritten wherever a file stores it', () => {
  const record = { name: 'Low', regions: [{ name: 'title' }, { name: 'body' }], anchor: 'bottom', design: { listBullet: 'none' } };
  const wanted = { name: 'Low', regions: [{ name: 'title' }, { name: 'body' }], anchor: { y: 'bottom' }, design: { list: { bullet: 'none' } } };
  assert.deepEqual(renameRecordKeys({ layoutRecord: { id: 'low', record } }).layoutRecord.record, wanted);
});

test('a font scheme record on its own is rewritten too, and a font scheme named "major" keeps its id', () => {
  assert.deepEqual(renameRecordKeys({ name: 'House', major: 'Georgia', minor: 'Arial', code: 'Consolas' }), { name: 'House', heading: 'Georgia', body: 'Arial', code: 'Consolas' });
  const named = { catalogs: { custom: { fontSchemes: { major: { name: 'Major', heading: 'Georgia', body: 'Arial' } } } }, slides: [] };
  assert.equal(renameRecordKeys(named), named);
});

test('authored data that spells an old key is left alone', () => {
  const data = { chart: { ...chart, data: [{ dataLabels: true, anchor: 'top', logo: false }] } };
  assert.equal(renameRecordKeys(data), data);
});

test('0.40: a data source\'s connector is its kind, and a column, a cell or an extension that spells the word is left alone', () => {
  const old = {
    datasources: { warehouse: { title: 'Warehouse', connector: 'postgres', extensions: { connector: 'kept' } }, connector: { src: './a.csv' } },
    datasets: { sales: { columns: ['connector', 'Orders'], rows: [['connector', 1]], datasource: { src: './b.csv', connector: 'csv' } } },
    slides: [{ title: 'One', chart: { type: 'column', data: { columns: ['Q', 'A'], rows: [['Q1', 1]], datasource: { connector: 'xlsx', src: './c.xlsx' } } } }],
  };
  const { document, report } = fix(old);
  assert.equal(report.valid, true);
  assert.deepEqual(document.datasources, { warehouse: { title: 'Warehouse', kind: 'postgres', extensions: { connector: 'kept' } }, connector: { src: './a.csv' } });
  assert.deepEqual(document.datasets.sales, { ...old.datasets.sales, datasource: { src: './b.csv', kind: 'csv' } });
  assert.deepEqual(document.slides[0].chart.data.datasource, { kind: 'xlsx', src: './c.xlsx' });
  assert.deepEqual(renameRecordKeys(old), document, 'the importer writes the same');
  assert.equal(renameRecordKeys(document), document);
});

test("0.40: a table names its shared data in `data`, and a table's own cells or a chart's data are left alone", () => {
  const old = {
    datasets: { sales: { columns: ['Quarter', 'Orders'], rows: [['Q1', 1]] } },
    slides: [
      { title: 'One', table: { dataset: 'sales', fields: ['Orders'], alt: 'Orders' } },
      { title: 'Two', blocks: [{ table: { dataset: 'sales' } }, { chart: { type: 'column', data: { dataset: 'sales', fields: ['Quarter', 'Orders'] } } }, { table: { columns: ['dataset'], rows: [['fields']] } }] },
    ],
  };
  const { document, report } = fix(old);
  assert.equal(report.valid, true);
  assert.deepEqual(document.slides[0].table, { data: { dataset: 'sales', fields: ['Orders'] }, alt: 'Orders' });
  assert.deepEqual(document.slides[1].blocks, [{ table: { data: { dataset: 'sales' } } }, ...old.slides[1].blocks.slice(1)]);
  assert.deepEqual(renameRecordKeys({ v: 1, kind: 'table', table: old.slides[0].table }).table, document.slides[0].table, 'the importer writes the same');
  assert.equal(renameRecordKeys(document), document);
});

test('0.40: the smallest and largest text size are in points, on a slide, a group and a layout record', () => {
  const old = deck({ composition: { minFontSizePx: 16, maxFontSizePx: 26.67, gap: 0.02 }, blocks: [{ blocks: [{ text: 'A' }, { text: 'B' }], composition: { minFontSizePx: 15 } }] });
  const { document, report } = fix(old);
  assert.equal(report.valid, true);
  assert.deepEqual(document.slides[0].composition, { minFontSize: 12, maxFontSize: 20.0025, gap: 0.02 });
  assert.deepEqual(document.slides[0].blocks[0].composition, { minFontSize: 11.25 });
  assert.deepEqual(renameRecordKeys(old).slides, document.slides, 'the importer writes the same');
  assert.deepEqual(renameRecordKeys({ layoutRecord: { id: 'low', record: { name: 'Low', composition: { minFontSizePx: 20 } } } }).layoutRecord.record.composition, { minFontSize: 15 });
  const both = deck({ composition: { minFontSizePx: 16, minFontSize: 14 }, text: 'A' });
  assert.deepEqual(renameRecordKeys(both).slides[0].composition, both.slides[0].composition, 'two answers: a person decides');
});

test('0.36 wrote the text size limits in pixels under the names that now hold points: only a stated version converts them', () => {
  const old = deck({ text: 'A', composition: { minFontSize: 24, maxFontSize: 28 } });
  assert.deepEqual(fix(old).document.slides[0].composition, { minFontSize: 24, maxFontSize: 28 });
  assert.deepEqual(fix(old, { writtenFor: '0.37' }).document.slides[0].composition, { minFontSize: 24, maxFontSize: 28 });
  const { document, applied } = fix(old, { writtenFor: '0.36' });
  assert.deepEqual(document.slides[0].composition, { minFontSize: 18, maxFontSize: 21 });
  assert.deepEqual(applied.map((entry) => [entry.fix, entry.path]), [['use-points', '/slides/0/composition/minFontSize'], ['use-points', '/slides/0/composition/maxFontSize']]);
});

test('0.40: moving a color role to its slot is marked as changing the drawing, unless the slot already had the color', () => {
  const changes = (colorScheme) => fix(deck({ text: 'B' }, { design: { colorScheme } })).applied.map((entry) => [entry.fix, entry.changesDrawing]);
  assert.deepEqual(changes({ primary: '#0F766E' }), [['role-to-slot', true]]);
  assert.deepEqual(changes({ primary: '#0F766E', accent1: '#1D4ED8' }), [['role-to-slot', true]]);
  assert.deepEqual(changes({ primary: '#0f766e', accent1: '#0F766E' }), [['role-to-slot', false]]);
});

test('a map of catalog records keeps its ids: the layouts "image" and "path" are two records', () => {
  const layouts = { image: { name: 'Image', regions: [{ name: 'body' }] }, path: { name: 'Path', regions: [{ name: 'body' }] }, opacity: { name: 'Opacity', regions: [{ name: 'body' }] } };
  assert.deepEqual(renameRecordKeys(layouts, ['layouts']), layouts);
  const deck = { catalogs: { house: { source: 'https://example.com/x', layouts } }, slides: [{ title: 'A' }] };
  assert.deepEqual(renameRecordKeys(deck), deck);
  assert.deepEqual(fix(deck).document.catalogs.house.layouts, layouts);
});

test('0.40: axis titles, line series and the secondary axis move into axes and series', () => {
  const chart = { type: 'combo', data: { columns: ['Q', 'Sales', 'Margin'], rows: [['Q1', 1, 0.2]] } };
  const move = (keys) => { const { document } = fix(deck({ chart: { ...chart, ...keys } })); const { type: _type, data: _data, ...rest } = document.slides[0].chart; return rest; };
  assert.deepEqual(move({ axisTitles: { value: 'Sales', secondary: 'Margin' }, lineSeries: ['Margin'], secondaryAxis: ['Margin'], legend: 'top' }),
    { axes: { value: { title: 'Sales' }, secondary: { title: 'Margin' } }, series: [{ name: 'Margin', draw: 'line', axis: 'secondary' }], legend: 'top' });
  assert.deepEqual(move({ line: ['Margin'] }), { series: [{ name: 'Margin', draw: 'line' }] }, 'the 0.36 key');
  assert.deepEqual(move({ secondaryAxis: ['Margin'] }), { series: [{ name: 'Margin', axis: 'secondary' }] });
  assert.deepEqual(move({ axisTitles: { value: 'Old', category: 'Quarter' }, axes: { value: { title: 'New', min: 0 } } }), { axes: { value: { title: 'New', min: 0 }, category: { title: 'Quarter' } } }, 'what the new keys say wins');
  assert.deepEqual(move({ lineSeries: ['Margin'], series: [{ name: 'Margin', axis: 'secondary' }] }), { series: [{ name: 'Margin', draw: 'line', axis: 'secondary' }] });
  assert.deepEqual(move({ axisTitles: {} }), {}, 'an empty record goes');
});
