// opf#1307, opf#1328: an icon the export cannot draw is reported and comes back on import; a deck whose icons are drawn stores nothing.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {galleryIconSets} from '@openpresentation/gallery/icon-sets';
import {fromPptx, toPptx} from '../dist/index.js';
import {restoreUndrawnIcons, undrawnIconRecord, validateUndrawnIconRecord} from '../dist/undrawn-icons.js';

const catalogs = [gallery, galleryIconSets()];
const deck = {name: 'Icons', language: 'en-US', slides: [
  {title: 'One text', text: 'A short note.', icon: 'nosuch:thing'},
  {title: 'List', items: [{text: 'Offline mode', icon: 'lucide:rocket'}, {text: 'Faster search', icon: 'lucide:nosuchicon'}]},
  {title: 'Blocks', blocks: [{metric: {value: '98%', label: 'Uptime', icon: 'nosuch:a'}}, {icon: 'nosuch:b', blocks: [{text: 'Gold'}, {text: 'Joint roadmaps.'}]}]},
]};
const exported = async (input, options) => {
  const diagnostics = [];
  const bytes = await toPptx(input, {seed: 1, ...options, onDiagnostic: entry => diagnostics.push(entry)});
  return {bytes, found: diagnostics.filter(entry => entry.code.startsWith('icon-')).map(entry => [entry.path, entry.code])};
};
const imported = async bytes => {
  const diagnostics = [];
  const result = await fromPptx(bytes, {onDiagnostic: entry => diagnostics.push(entry)});
  return {slides: (result.presentation ?? result).slides, lost: diagnostics.filter(entry => entry.code === 'icons-not-restored')};
};

const known = await exported(deck, {catalogs});
assert.deepEqual(known.found, [['slides.0.icon', 'icon-unknown'], ['slides.1.items.1.icon', 'icon-unknown'], ['slides.2.blocks.0.metric.icon', 'icon-unknown'], ['slides.2.blocks.1.icon', 'icon-unknown']], 'every icon that does not resolve is named once');
const back = await imported(known.bytes);
assert.deepEqual(back.lost, []);
assert.equal(back.slides[0].icon, 'nosuch:thing');
assert.deepEqual(back.slides[1].items.map(item => item.icon), ['lucide:rocket', 'lucide:nosuchicon']);
assert.equal(back.slides[2].blocks[0].metric.icon, 'nosuch:a');
assert.equal(back.slides[2].blocks[1].icon, 'nosuch:b');

// A deck whose icons are drawn stores no record and reports nothing.
const drawn = await exported({name: 'Drawn', language: 'en-US', slides: [{title: 'List', items: [{text: 'One', icon: 'lucide:rocket'}, {text: 'Two', icon: 'lucide:users'}]}]}, {catalogs});
assert.deepEqual(drawn.found, []);
const tagText = bytes => Object.entries(unzipSync(bytes)).filter(([path]) => path.startsWith('ppt/tags/')).map(([, data]) => Buffer.from((/val="([0-9A-F]+)"/.exec(strFromU8(data)) ?? [, ''])[1], 'hex').toString('utf8')).join('\n');
assert.match(tagText(known.bytes), /undrawnIcons/);
assert.doesNotMatch(tagText(drawn.bytes), /undrawnIcons/);

// A slide edited in PowerPoint (a shape added) restores none, and one finding says how many.
const files = unzipSync(known.bytes), part = 'ppt/slides/slide2.xml';
files[part] = strToU8(strFromU8(files[part]).replace('</p:spTree>', '<p:sp><p:nvSpPr><p:cNvPr id="990" name="Added"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="900000" y="5900000"/><a:ext cx="3000000" cy="400000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1800"/><a:t>Added note</a:t></a:r></a:p></p:txBody></p:sp></p:spTree>'));
const edited = await imported(zipSync(files));
assert.equal(edited.lost.length, 1);
assert.match(edited.lost[0].message, /^1 icon /);

// The record: an item that moved keeps its icon, a removed one loses it; untrusted records are refused.
const record = undrawnIconRecord({items: [{text: 'a', icon: 'x:a'}, 'b', {text: 'c', icon: {name: 'x:c'}}]}, () => true);
validateUndrawnIconRecord(record);
const slide = {items: ['new', 'a', 'b']};
assert.equal(restoreUndrawnIcons(slide, record, {changed: false}), 1);
assert.deepEqual(slide.items, ['new', {text: 'a', icon: 'x:a'}, 'b']);
for (const bad of [[], [['x', 'icon', [], ['a:b']]], [['', 'text', [], ['a:b']]], [['', 'icon', [], [7]]], [['', 'items', ['zz'], ['a:b']]], [['', 'icon', [], ['a'.repeat(2000)]]]]) assert.throws(() => validateUndrawnIconRecord(bad));
console.log('i1307 undrawn icons: ok');
