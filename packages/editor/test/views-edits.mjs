// opf#1865: the editor's own edits keep a slide's views and clips whole: into blocks, between decks, in find and replace, and in the names of layers.
import assert from 'node:assert/strict';
import { prepareBlockInsert, listBlockContainers } from '../dist/blocks.js';
import { collectSearchFields } from '../dist/find-replace.js';
import { describeBlock } from '../dist/slide-scene.js';
import { parseOpfTransfer, prepareOpfImport, serializeOpfTransfer } from '../dist/transfer.js';

const views = [{ label: 'Film', video: { src: 'asset:clip', preview: 'asset:still', captions: 'asset:words', alt: 'A ship arrives' } }, { label: 'Plan', image: { src: 'asset:still', alt: 'The harbor' } }];
const deck = { name: 'From', slides: [{ title: 'Two views', views }], assets: { clip: { src: './a.mp4' }, still: { src: './a.png', alt: 'Still' }, words: { src: './a.vtt' } } };

assert.equal(describeBlock({ views }), 'Views: Film, Plan');
assert.equal(listBlockContainers(deck, { slideIndex: 0, includeImplicit: true }).find(entry => entry.implicit)?.count, 1);

// Text put beside the views turns the slide's own content into blocks.
const { presentation: beside } = prepareBlockInsert(deck, '/slides/0', { text: 'Beside' }, 1);
assert.deepEqual(beside.slides[0].blocks, [{ views }, { text: 'Beside' }]);
assert.equal(beside.slides[0].views, undefined);

// Every file of a clip follows its asset's new name into a deck that uses the same names for something else.
const other = { name: 'To', slides: [{ title: 'Own' }], assets: { clip: { src: './b.mp4' }, still: { src: './b.png', alt: 'Other' }, words: { src: './b.vtt' } } };
const { presentation: joined } = prepareOpfImport(other, parseOpfTransfer(serializeOpfTransfer(deck)), { mode: 'insert' });
const moved = joined.slides.find(slide => slide.title === 'Two views').views;
for (const [source, file] of [[moved[0].video.src, './a.mp4'], [moved[0].video.preview, './a.png'], [moved[0].video.captions, './a.vtt'], [moved[1].image.src, './a.png']]) assert.equal(joined.assets[source.slice('asset:'.length)].src, file, source);

const fields = collectSearchFields(deck).map(field => [field.pointer, field.text]);
for (const wanted of [['/slides/0/views/0/label', 'Film'], ['/slides/0/views/0/video/alt', 'A ship arrives'], ['/slides/0/views/1/image/alt', 'The harbor']]) assert.ok(fields.some(field => String(field) === String(wanted)), String(wanted));
console.log('views-edits: ok');
