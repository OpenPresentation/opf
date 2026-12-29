// OPF 0.38, cleanup B: the keys 0.37.1 shipped that 0.38 writes another way, with no alias. A 0.37 deck fails validation at the old key
// with a finding that names the new form, its safe fix rewrites it so the slide draws the same, and a second `opf fix` changes nothing.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fix, validate } from '../dist/index.js';

const finding = (deck, path) => validate(deck).findings.find((entry) => entry.path === path && (entry.ruleId === 'opf/schema' || entry.ruleId === 'opf/catalog-record'));
const fixed = (deck, options) => {
  const first = fix(deck, options);
  assert.equal(first.stopped, 'stable');
  assert.equal(first.report.valid, true, first.findings.filter((entry) => entry.severity === 'error').map((entry) => `${entry.ruleId} ${entry.path} ${entry.message}`).join('; '));
  const second = fix(first.document, options);
  assert.equal(second.applied.length, 0, 'a second opf fix changes nothing');
  assert.deepEqual(second.document, first.document);
  return first.document;
};
const safeFix = (deck, path, id) => {
  const found = finding(deck, path);
  assert.ok(found, `a finding at ${path}`);
  const fix = (found.fixes ?? []).find((entry) => entry.id === id);
  assert.ok(fix, `${path}: fix ${id} among ${(found.fixes ?? []).map((entry) => entry.id).join(', ')}`);
  assert.equal(fix.safe, true);
  assert.notEqual(fix.changesDrawing, true);
  return { finding: found, fix };
};

test('B1: design.listBullet moves into design.list.bullet on a deck, a slide, a theme and a layout record, merging into a list already there', () => {
  const deck = {
    design: { listBullet: 'none', theme: 'house' },
    catalogs: {
      local: {
        source: 'https://example.com/local',
        themes: { house: { name: 'House', design: { listBullet: { character: '–' } } } },
        layouts: { rows: { name: 'Rows', regions: [{ name: 'title' }, { name: 'body' }], design: { listBullet: 'character' } } },
      },
    },
    slides: [
      { title: 'One', list: ['A', 'B'], design: { listBullet: 'image', list: { bullet: 'character' } } },
      { title: 'Two', list: ['A', 'B'], layout: 'local:rows' },
    ],
  };
  const { finding: found, fix: move } = safeFix(deck, '/design/listBullet', 'move-into-object');
  assert.match(found.message, /design\.list\.bullet/);
  assert.deepEqual(move.patch, [{ op: 'remove', path: '/design/listBullet' }, { op: 'add', path: '/design/list', value: { bullet: 'none' } }]);
  // The slide's design.list.bullet already wins in 0.38: the old key is only removed.
  assert.deepEqual(safeFix(deck, '/slides/0/design/listBullet', 'move-into-object').fix.patch, [{ op: 'remove', path: '/slides/0/design/listBullet' }]);
  const document = fixed(deck);
  assert.deepEqual(document.design, { theme: 'house', list: { bullet: 'none' } });
  assert.deepEqual(document.slides[0].design, { list: { bullet: 'character' } });
  assert.deepEqual(document.catalogs.local.themes.house.design, { list: { bullet: { character: '–' } } });
  assert.deepEqual(document.catalogs.local.layouts.rows.design, { list: { bullet: 'character' } });
});

test('B2: design.listStyle moves into design.list.style, beside a bullet the same fix moved', () => {
  const deck = { design: { listBullet: 'none', listStyle: 'rows' }, slides: [{ title: 'One', list: ['A', 'B'], design: { listStyle: 'stack' } }] };
  const { fix: move } = safeFix(deck, '/slides/0/design/listStyle', 'move-into-object');
  assert.deepEqual(move.patch, [{ op: 'remove', path: '/slides/0/design/listStyle' }, { op: 'add', path: '/slides/0/design/list', value: { style: 'stack' } }]);
  const document = fixed(deck);
  assert.deepEqual(document.design, { list: { bullet: 'none', style: 'rows' } });
  assert.deepEqual(document.slides[0].design, { list: { style: 'stack' } });
});

test('B3: design.imageFit moves into design.image.fit', () => {
  const deck = { design: { imageFit: 'contain' }, slides: [{ title: 'One', image: 'data:image/png;base64,AAAA', design: { imageFit: 'cover', image: { fit: 'stretch' } } }] };
  const { fix: move } = safeFix(deck, '/design/imageFit', 'move-into-object');
  assert.deepEqual(move.patch, [{ op: 'remove', path: '/design/imageFit' }, { op: 'add', path: '/design/image', value: { fit: 'contain' } }]);
  const document = fixed(deck);
  assert.deepEqual(document.design, { image: { fit: 'contain' } });
  assert.deepEqual(document.slides[0].design, { image: { fit: 'stretch' } }, 'a design.image.fit already written wins');
});

const referenceDeck = (line) => ({ slides: [{ title: 'Revenue', chart: { type: 'line', data: { columns: ['Q', 'Revenue'], rows: [['Q1', 10], ['Q2', 20]] }, referenceLines: [line] } }] });

test('B4: a reference line\'s labelPosition moves into label: { text, position }', () => {
  const { fix: move } = safeFix(referenceDeck({ value: 15, label: 'Target', labelPosition: 'start' }), '/slides/0/chart/referenceLines/0/labelPosition', 'fold-into-object');
  assert.deepEqual(move.patch, [{ op: 'remove', path: '/slides/0/chart/referenceLines/0/labelPosition' }, { op: 'replace', path: '/slides/0/chart/referenceLines/0/label', value: { text: 'Target', position: 'start' } }]);
  assert.deepEqual(fixed(referenceDeck({ value: 15, label: 'Target', labelPosition: 'start' })).slides[0].chart.referenceLines[0], { value: 15, label: { text: 'Target', position: 'start' } });
  assert.deepEqual(fixed(referenceDeck({ value: 15, label: 'Target', labelPosition: 'end' })).slides[0].chart.referenceLines[0], { value: 15, label: { text: 'Target', position: 'end' } });
  // Without a label the position meant nothing (0.37 refused it): the fix only removes it.
  assert.deepEqual(fixed(referenceDeck({ value: 15, labelPosition: 'start' })).slides[0].chart.referenceLines[0], { value: 15 });
  // A label without labelPosition stays a string.
  assert.equal(finding(referenceDeck({ value: 15, label: 'Target' }), '/slides/0/chart/referenceLines/0/label'), undefined);
});

test('B11: a code block\'s highlight list moves into highlight: { lines }', () => {
  const deck = { slides: [{ title: 'Code', code: { source: 'a\nb\nc\nd', highlight: [1, [3, 4]] } }, { title: 'Two', blocks: [{ code: { source: 'x\ny', highlight: [2] } }] }] };
  const { fix: wrap } = safeFix(deck, '/slides/0/code/highlight', 'wrap-in-object');
  assert.deepEqual(wrap.patch, [{ op: 'replace', path: '/slides/0/code/highlight', value: { lines: [1, [3, 4]] } }]);
  const document = fixed(deck);
  assert.deepEqual(document.slides[0].code.highlight, { lines: [1, [3, 4]] });
  assert.deepEqual(document.slides[1].blocks[0].code.highlight, { lines: [2] });
});

test('B5: a zone\'s dateFormat moves into date: { format } or { value, format }', () => {
  const deck = {
    design: { footer: { start: { date: true, dateFormat: 'MMMM d, yyyy' }, end: { text: '{{slide.number}}' } } },
    slides: [
      { title: 'One', design: { header: { end: { date: '2026-12-19', dateFormat: 'yyyy-MM-dd' } } } },
      { title: 'Two', design: { footer: { center: { date: true, dateFormat: 'd MMMM yyyy' } } } },
      { title: 'Three', design: { footer: { center: { dateFormat: 'yyyy' } } } },
    ],
  };
  const { fix: fold } = safeFix(deck, '/design/footer/start/dateFormat', 'fold-into-object');
  assert.deepEqual(fold.patch, [{ op: 'remove', path: '/design/footer/start/dateFormat' }, { op: 'replace', path: '/design/footer/start/date', value: { format: 'MMMM d, yyyy' } }]);
  const document = fixed(deck);
  assert.deepEqual(document.design.footer.start, { date: { format: 'MMMM d, yyyy' } });
  assert.deepEqual(document.slides[0].design.header.end, { date: { value: '2026-12-19', format: 'yyyy-MM-dd' } });
  assert.deepEqual(document.slides[1].design.footer.center, { date: { format: 'd MMMM yyyy' } });
  // Without a date there is nothing to format: the fix only removes it. A date with no dateFormat stays as it is.
  assert.equal(document.slides[2].design?.footer?.center?.dateFormat, undefined);
  assert.equal(finding({ design: { footer: { start: { date: true } } }, slides: [{ title: 'x' }] }, '/design/footer/start/date'), undefined);
});

test('B6: a connector\'s fromSite and toSite move into from: { id, site } and to: { id, site }', () => {
  const deck = (connector) => ({ slides: [{ title: 'Plan', blocks: [{ id: 'plan', shape: 'roundedRectangle', text: 'Plan' }, { id: 'ship', shape: 'roundedRectangle', text: 'Ship' }], shapes: [{ connector }] }] });
  const both = { from: 'plan', to: 'ship', route: 'elbow', fromSite: 3, toSite: 1 };
  const { fix: fold } = safeFix(deck(both), '/slides/0/shapes/0/connector/fromSite', 'fold-into-object');
  assert.deepEqual(fold.patch, [{ op: 'remove', path: '/slides/0/shapes/0/connector/fromSite' }, { op: 'replace', path: '/slides/0/shapes/0/connector/from', value: { id: 'plan', site: 3 } }]);
  assert.deepEqual(fixed(deck(both)).slides[0].shapes[0].connector, { from: { id: 'plan', site: 3 }, to: { id: 'ship', site: 1 }, route: 'elbow' });
  assert.deepEqual(fixed(deck({ from: 'plan', to: 'ship', toSite: 0 })).slides[0].shapes[0].connector, { from: 'plan', to: { id: 'ship', site: 0 } });
  // Without a site an end stays its id.
  assert.equal(finding(deck({ from: 'plan', to: 'ship' }), '/slides/0/shapes/0/connector/from'), undefined);
});

test('B7 and B8: padding and cell border sides are start and end, swapped in a right-to-left slide', () => {
  const ltr = {
    slides: [{
      title: 'Plan',
      blocks: [{ shape: { name: 'roundedRectangle', padding: { top: 2, right: 20, bottom: 6, left: 4 } }, text: 'Plan' }, { table: { rows: [[{ value: 'A', style: { padding: { left: 3, right: 5 }, borders: { top: 'none', left: { color: '#000000', width: 2 }, right: 'none' } } }]] } }],
      shapes: [{ shape: { name: 'ellipse', padding: { left: 9 } }, x: 0.1, y: 0.1, width: 0.2, height: 0.2, text: 'Dot' }],
    }],
  };
  const { fix: sides } = safeFix(ltr, '/slides/0/blocks/0/shape/padding/left', 'logical-sides');
  assert.deepEqual(sides.patch, [{ op: 'remove', path: '/slides/0/blocks/0/shape/padding/left' }, { op: 'add', path: '/slides/0/blocks/0/shape/padding/start', value: 4 }]);
  const document = fixed(ltr);
  assert.deepEqual(document.slides[0].blocks[0].shape.padding, { top: 2, bottom: 6, start: 4, end: 20 });
  const cell = document.slides[0].blocks[1].table.rows[0][0].style;
  assert.deepEqual(cell.padding, { start: 3, end: 5 });
  assert.deepEqual(cell.borders, { top: 'none', start: { color: '#000000', width: 2 }, end: 'none' });
  assert.deepEqual(document.slides[0].shapes[0].shape.padding, { start: 9 });
  // A right-to-left slide reads start on the right: the physical left is its end, so the slide draws the same.
  const rtl = { language: 'ar', slides: [{ title: 'خطة', blocks: [{ shape: { name: 'roundedRectangle', padding: { left: 4, right: 20 } }, text: 'خطة' }, { table: { rows: [[{ value: 'أ', style: { borders: { left: 'none', right: { color: '#000000', width: 2 } } } }]] } }] }] };
  const mirrored = fixed(rtl);
  assert.deepEqual(mirrored.slides[0].blocks[0].shape.padding, { end: 4, start: 20 });
  assert.deepEqual(mirrored.slides[0].blocks[1].table.rows[0][0].style.borders, { end: 'none', start: { color: '#000000', width: 2 } });
  // A side the new key already sets, or a record in a catalog (it draws in the direction of the slide that uses it), gets a finding and no fix.
  const clash = { slides: [{ title: 'x', blocks: [{ shape: { name: 'roundedRectangle', padding: { left: 1, start: 2 } }, text: 'x' }] }] };
  assert.deepEqual(finding(clash, '/slides/0/blocks/0/shape/padding/left').fixes ?? [], []);
});

test('B9: false is "none" on design.logo, design.watermark, design.header, design.footer and an image background overlay', () => {
  const organization = { id: 'acme', name: 'Acme', logo: './assets/acme.svg' };
  const deck = {
    organization,
    design: { logo: false, watermark: false, header: false, footer: false },
    slides: [{ title: 'One', design: { logo: false, footer: false, background: { image: { src: 'asset:photo', overlay: false } } } }],
    assets: { photo: { src: 'https://example.com/photo.jpg', alt: 'Photo' } },
  };
  for (const path of ['/design/logo', '/design/watermark', '/design/header', '/design/footer', '/slides/0/design/logo', '/slides/0/design/footer', '/slides/0/design/background/image/overlay']) {
    safeFix(deck, path === '/slides/0/design/background/image/overlay' ? '/slides/0/design/background/image' : path, 'false-to-none');
  }
  const document = fixed(deck);
  assert.deepEqual(document.design, { logo: 'none', watermark: 'none', header: 'none', footer: 'none' });
  assert.deepEqual(document.slides[0].design.logo, 'none');
  assert.equal(document.slides[0].design.background.image.overlay, 'none');
  // "none" is valid where false was, and false stays valid nowhere else.
  assert.equal(validate({ design: { logo: 'none' }, slides: [{ title: 'x' }] }).valid, true);
});

test('B10: chart dataLabels true and false are "all" and "none"; a word is short for { marks }', () => {
  const chart = (dataLabels) => ({ slides: [{ title: 'x', blocks: [{ chart: { type: 'column', data: { columns: ['Q', 'A'], rows: [['Q1', 1], ['Q2', 2]] }, dataLabels } }] }] });
  safeFix(chart(true), '/slides/0/blocks/0/chart/dataLabels', 'boolean-to-word');
  assert.equal(fixed(chart(true)).slides[0].blocks[0].chart.dataLabels, 'all');
  assert.equal(fixed(chart(false)).slides[0].blocks[0].chart.dataLabels, 'none');
  for (const word of ['all', 'none', 'highlighted']) assert.equal(validate(chart(word)).valid, true, word);
  assert.deepEqual(fixed(chart({ marks: 'highlighted' })).slides[0].blocks[0].chart.dataLabels, { marks: 'highlighted' });
});
