// OPF's own package writer (src/package-writer.js, src/package-parts.js) against PptxGenJS: every deck below is exported with
// both and the two files are byte-identical. scripts/compare-writers.mjs does the same over the example decks.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {strFromU8} from 'fflate';
import {PackageWriter} from '../dist/package-writer.js';
import {compareWriters} from '../scripts/compare-writers.mjs';

const file = (name, type) => `data:image/${type};base64,${readFileSync(new URL(`fixtures/images/${name}`, import.meta.url)).toString('base64')}`;
const png = file('square.png', 'png'), webp = file('wide-lossy.webp', 'webp'), jpeg = file('wide-progressive.jpg', 'jpeg');
const chart = {type: 'column', data: {columns: ['Q', 'Sales'], rows: [['Q1', 1], ['Q2', 2]]}}, table = {columns: ['A'], rows: [['x']]};
const link = target => [{text: 'link', link: target}];

const covered = {
  'one empty slide': {name: 'Empty', slides: [{}]},
  'file properties': {name: 'A & "B" <c>', description: 'About \'it\'', author: 'Someone & Co', organization: {id: 'rd', name: 'R&D <Ltd>'}, keywords: ['one', 'two & three'], language: 'fr', slides: [{title: 'x'}]},
  'notes on some slides': {name: 'Notes', slides: [{title: 'a', notes: 'Line <1> & "2"\nline 2\r\nline 3'}, {title: 'b'}, {title: 'c', notes: ' '}]},
  'a hidden slide': {name: 'Hidden', slides: [{title: 'a'}, {title: 'b', hidden: true}]},
  'every kind of object, with links': {name: 'All', slides: [
    {id: 'one', title: 'One', blocks: [{text: link('https://example.com/?a=1&b=2')}, {chart}, {table: {rows: [link('slide:two')].map(cell => [cell])}}, {image: {src: png, alt: 'p'}}]},
    {id: 'two', title: 'Two', blocks: [{chart}, {image: {src: png, alt: 'p'}}, {chart}, {text: link('slide:one')}], notes: 'n'},
  ]},
  'backgrounds': {name: 'Backgrounds', slides: [{title: 'a', design: {background: '#102030'}}, {title: 'b', design: {background: {type: 'image', src: jpeg}}, image: {src: jpeg, alt: 'j'}}, {title: 'c', design: {background: {type: 'gradient', gradient: {angle: 90, stops: [{color: '#000000', position: 0}, {color: '#ffffff', position: 1}]}}}}]},
  'other media types': {name: 'Media', slides: [{title: 'a', image: {src: webp, alt: 'w'}}, {title: 'b', image: {src: jpeg, alt: 'j'}}]},
  'portrait': {name: 'Portrait', design: {dimensions: {widthInches: 7.5, heightInches: 13.333}}, slides: [{title: 'a', table}]},
  'more than nine slides': {name: 'Many', slides: Array.from({length: 11}, (_, index) => ({title: `Slide ${index + 1}`, chart}))},
};

for (const [name, presentation] of Object.entries(covered)) assert.deepEqual(await compareWriters(presentation), [], `${name}: the file is PptxGenJS's, byte for byte`);

// What a writer does not know is an error with the reason, not a file without it.
const box = {objectName: 'S', x: 1, y: 1, w: 1, h: 1}, slide = new PackageWriter({width: 10, height: 5, title: 't'}).addSlide();
assert.throws(() => slide.addShape('rect', {...box, shadow: {}}), {message: '"S" on slide 1 cannot be written: option shadow.'});
assert.throws(() => slide.addChart('area3D', [], {...box, objectName: 'C'}), {message: '"C" on slide 1 cannot be written: chart type area3D.'});
assert.throws(() => { slide.background = {path: 'a.png'}; }, {message: 'The background of slide 1 cannot be written.'});
assert.throws(() => { slide.transition = {}; }, TypeError);

// A link object used twice is one relationship, and identical pictures are one part.
const own = new PackageWriter({width: 10, height: 5, title: 't', headingFont: 'A & B', bodyFont: 'C'}), page = own.addSlide(), hyperlink = {url: 'https://example.com/?a&b'};
for (const objectName of ['one', 'two']) page.addImage({...box, objectName, data: png, hyperlink});
const entries = own.entries(), relationships = strFromU8(entries['ppt/slides/_rels/slide1.xml.rels']);
assert.equal(relationships.match(/relationships\/hyperlink"/g).length, 1);
assert.equal(relationships.match(/Target="\.\.\/media\/image-1-1\.png"/g).length, 2);
assert.deepEqual(Object.keys(entries).filter(path => path.startsWith('ppt/media/')), ['ppt/media/image-1-1.png']);
assert.match(strFromU8(entries['ppt/theme/theme1.xml']), /<a:latin typeface="A &amp; B"\/>/);

console.log(`PASS ${Object.keys(covered).length} decks are byte-identical to PptxGenJS's as whole packages.`);
