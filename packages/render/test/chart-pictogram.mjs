// OPF 0.40 (opf#1953): the preview draws a pictogram chart: a row of icons per category, cut where its value ends, the rest of a full row in gray.
import assert from 'node:assert/strict';
import {gallery} from '@openpresentation/gallery';
import {galleryIconSets} from '@openpresentation/gallery/icon-sets';
import {ensureIcons} from '@openpresentation/opf';
import {toSvg} from '../dist/index.js';

const RED = '#AA0000', data = {columns: ['Team', 'People'], rows: [['Design', 9], ['Sales', 5.5], ['Support', 3]]};
const deck = (chart, language = 'en') => ({name: 'T', language, slides: [{title: 'Who reviews work', chart: {type: 'pictogram', data, colors: [RED], ...chart}}]});
const draw = (chart, language, options) => toSvg(deck(chart, language), 1, {trace: true, ...options});
const texts = svg => [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(([, text]) => text.replace(/<[^>]+>/g, ''));
const circles = (svg, fill) => [...svg.matchAll(/<circle\b[^>]*>/g)].map(([mark]) => mark).filter(mark => !fill || mark.includes(`fill="${fill}"`));
const at = (mark, name) => Number(new RegExp(`\\b${name}="([\\d.-]+)"`).exec(mark)[1]);

// Without an icon: circles. Nine, six (the last one half) and three in color; with a total, ten gray ones behind each row.
const plain = draw({}), full = draw({pictogram: {total: 10}});
assert.equal(circles(plain).length, 9 + 6 + 3);
assert.equal(circles(plain, RED).length, 18);
const gray = circles(full).filter(mark => !mark.includes(RED));
assert.ok(gray.length >= 30 - 18 && gray.length <= 30, `${gray.length} gray circles`);
assert.ok((plain.match(/<clipPath id="opf-[^"]*icons-\d+"/g) ?? []).length >= 1, 'half an icon is cut, not faded');

// A row's icons stand on one line at one distance.
const first = circles(plain, RED).slice(0, 9), steps = first.slice(1).map((mark, index) => at(mark, 'cx') - at(first[index], 'cx'));
assert.ok(steps.every(step => Math.abs(step - steps[0]) < 0.05) && steps[0] > 2 * at(first[0], 'r'));
assert.ok(first.every(mark => at(mark, 'cy') === at(first[0], 'cy')));

// The values stand beside the rows; no axis, legend or gridlines.
for (const text of ['Design', '9', '5.5', '3']) assert.ok(texts(plain).includes(text), text);
assert.ok(!texts(draw({dataLabels: 'none'})).includes('5.5'));
assert.ok(!texts(plain).includes('People'), 'no legend');

// Right to left the rows start at the right.
const mirrored = circles(draw({}, 'ar'), RED);
assert.ok(at(mirrored[0], 'cx') > at(mirrored[8], 'cx') || at(mirrored[0], 'cx') > 640);

// A named icon is drawn as its glyph, in the row's color; colorBy gives each row its own, and a highlight mutes the others.
const icon = {icon: 'lucide:heart', total: 10}, document = deck({pictogram: icon});
const catalogs = [gallery, galleryIconSets()];
await ensureIcons(document, {catalogs});
const drawn = toSvg(document, 1, {trace: true, catalogs});
assert.equal(circles(drawn).length, 0);
assert.ok(drawn.includes(RED));
const byRow = draw({colorBy: 'category', colors: ['#AA0000', '#00AA00', '#0000AA']});
assert.deepEqual(['#AA0000', '#00AA00', '#0000AA'].map(color => circles(byRow, color).length), [9, 6, 3]);
const one = draw({highlight: {categories: ['Support'], color: '#0000AA'}});
assert.equal(circles(one, '#0000AA').length, 3);
assert.equal(circles(one, RED).length, 0);
console.log('Pictogram chart passed: circles and icons, half icons, full rows in gray, values, right to left, colors per row and highlight.');
