import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {toPptx, fromPptx} from '../dist/index.js';

// opf#1434: `locked` as PowerPoint's own object locks, and back.
const deck = {name: 'Locks', slides: [
  {id: 'terms', title: 'Terms', locked: true, blocks: [{text: 'Net 30 days.'}, {list: ['One', 'Two']}, {text: 'Open', locked: false}]},
  {id: 'words', title: 'Words', locked: 'design', blocks: [{chart: {type: 'bar', data: {columns: ['A', 'B'], rows: [['x', 1], ['y', 2]]}}}, {metric: {value: '94%', label: 'Rate'}}]},
  {id: 'parts', title: 'Parts', blocks: [{shape: 'rectangle', text: 'Locked', locked: true}, {locked: 'design', blocks: [{table: {columns: ['A', 'B'], rows: [['1', '2']]}}, {text: 'In a group'}]}, {text: 'Open'}]},
  {id: 'free', title: 'Free'},
]};
const slidesOf = async document => { const parts = unzipSync(new Uint8Array(await toPptx(document))); return document.slides.map((_, index) => strFromU8(parts[`ppt/slides/slide${index + 1}.xml`])); };
const locksOf = (xml, name) => {
  const at = xml.indexOf(`name="${name}`);
  assert.ok(at > 0, `${name} is drawn`);
  const locks = /<a:\w+Locks\b([^>]*)>/.exec(xml.slice(at, xml.indexOf('<p:nvPr', at)));
  return locks ? [...locks[1].matchAll(/(\w+)="1"/g)].map(match => match[1]) : [];
};
const SHAPE = ['noGrp', 'noRot', 'noMove', 'noResize', 'noEditPoints', 'noAdjustHandles', 'noChangeArrowheads', 'noChangeShapeType'];

const [terms, words, parts, free] = await slidesOf(deck);
assert.deepEqual(locksOf(terms, 'OPF heading slides.0.title'), [...SHAPE, 'noTextEdit']);
assert.deepEqual(locksOf(terms, 'OPF text slides.0.blocks.0'), [...SHAPE, 'noTextEdit']);
assert.deepEqual(locksOf(terms, 'OPF list slides.0.blocks.1.list line 1'), [...SHAPE, 'noTextEdit']);
assert.deepEqual(locksOf(terms, 'OPF text slides.0.blocks.2'), [], 'a block that is open in a locked slide');
assert.deepEqual(locksOf(words, 'OPF heading slides.1.title'), SHAPE, 'the words stay open');
assert.deepEqual(locksOf(words, 'OPF chart 1'), ['noGrp', 'noMove', 'noResize']);
assert.deepEqual(locksOf(parts, 'OPF heading slides.2.title'), ['noGrp'], "a placeholder's own lock");
assert.deepEqual(locksOf(parts, 'OPF shape slides.2.blocks.0'), [...SHAPE, 'noTextEdit']);
assert.deepEqual(locksOf(parts, 'OPF table 1'), ['noGrp', 'noMove', 'noResize']);
assert.deepEqual(locksOf(parts, 'OPF text slides.2.blocks.1.blocks.1'), SHAPE);
assert.deepEqual(locksOf(parts, 'OPF text slides.2.blocks.2'), []);
assert.doesNotMatch(free, /noMove/);

// A deck without locks, or with every part open, is written as before.
const open = structuredClone(deck);
for (const slide of open.slides) { delete slide.locked; for (const block of slide.blocks ?? []) delete block.locked; }
for (const xml of await slidesOf(open)) assert.doesNotMatch(xml, /noMove|noTextEdit/);

// Back: the same locks at the same places, and a shape's own locks are no loss.
const issues = [], back = await fromPptx(await toPptx({...deck, locked: 'design'}), {onDiagnostic: issue => issues.push(issue)});
assert.equal(back.locked, 'design');
assert.deepEqual(back.slides.map(slide => slide.locked), [true, 'design', undefined, undefined]);
assert.deepEqual(back.slides[0].blocks.map(block => block.locked), [undefined, undefined, false]);
assert.deepEqual(back.slides[2].blocks.map(block => block.locked), [true, 'design', undefined]);
assert.deepEqual(issues, []);
console.log('locks: PowerPoint object locks and the way back');
