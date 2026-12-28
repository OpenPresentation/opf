// opf#1865: a deck with clips, timers and transitions through PowerPoint and back.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '@openpresentation/opf-pptx';

const mp4 = new Uint8Array(readFileSync(new URL('../../../scripts/native-acceptance/qualification/decks/assets/arrival.mp4', import.meta.url)));
const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const deck = {
  $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Playback', design: {transition: 'fade'},
  assets: {arrival: {src: 'media/arrival.mp4', alt: 'A ship arrives'}},
  slides: [
    {title: 'Clip', video: {src: 'asset:arrival', trim: {from: 0.5}, loop: true}},
    {title: 'Timed by its clip', video: {src: 'media/arrival.mp4', title: 'Arrival'}, design: {advance: {on: 'click-or-time', after: 'video', hold: 1}, transition: {type: 'push', duration: 0.7}}},
    {title: 'Timed', text: 'Four seconds', design: {advance: {on: 'time', after: 4}, transition: 'none'}},
    {title: 'Views', views: [{label: 'Film', video: 'media/arrival.mp4'}, {label: 'Drawing', image: pixel}]},
    {title: 'Elsewhere', video: 'media/none.mp4', design: {advance: {on: 'time', after: 'video'}}},
  ],
};
const write = async (options = {}) => { const codes = []; const bytes = await toPptx(deck, {onDiagnostic: entry => codes.push(entry.code), clipResolver: source => { if (source === 'media/arrival.mp4') return mp4; throw new Error('No such file.'); }, ...options}); return {bytes, codes}; };
const read = async bytes => { const codes = [], result = await fromPptx(bytes, {onDiagnostic: entry => codes.push(entry.code)}); return {deck: result.presentation ?? result, codes}; };

const {bytes, codes} = await write(), parts = unzipSync(bytes), slide = number => strFromU8(parts[`ppt/slides/slide${number}.xml`]);
assert.deepEqual(Object.keys(parts).filter(part => part.endsWith('.mp4')), ['ppt/media/opfClip1.mp4'], 'one file, used three times, is stored once');
assert.deepEqual([1, 2, 3, 4, 5].map(number => (slide(number).match(/<a:videoFile/g) ?? []).length), [1, 1, 0, 1, 0]);
for (const code of ['views-first-only', 'clip-not-embedded', 'slide-timing-dropped']) assert.ok(codes.includes(code), code);
assert.match(slide(2), /advTm="3\d\d\d"/); assert.match(slide(3), /<p:transition advClick="0" advTm="4000"\/>/); assert.doesNotMatch(slide(5), /advTm/);
// PowerPoint drops the customer data of a clip on save when it does not stand where the schema puts it, before extLst.
for (const number of [1, 2, 4]) assert.match(slide(number), /<a:videoFile [^>]*\/><p:custDataLst>.*?<\/p:custDataLst><p:extLst>/);
assert.deepEqual((await write()).bytes, bytes, 'the same deck gives the same file');

// opf#1945: a clip without a preview shows the preview's placeholder until it plays: a play badge on the surface, in the clip's own shape.
const posterOf = number => { const id = /<a:blip\b[^>]*r:embed="([^"]+)"/.exec(slide(number))[1]; return parts[`ppt/media/${new RegExp(`Id="${id}"[^>]*Target="\\.\\./media/([^"]+)"|Target="\\.\\./media/([^"]+)"[^>]*Id="${id}"`).exec(strFromU8(parts[`ppt/slides/_rels/slide${number}.xml.rels`])).slice(1).find(Boolean)}`]; };
const poster = posterOf(1), size = new DataView(poster.buffer, poster.byteOffset).getUint32(16);
assert.ok(size > 600 && poster.length < 60000, `${size} px wide in ${poster.length} bytes`);

const back = await read(bytes);
assert.deepEqual(back.deck.slides.slice(0, 2).map(entry => entry.video), deck.slides.slice(0, 2).map(entry => entry.video));
assert.deepEqual(back.deck.assets.arrival, deck.assets.arrival);
assert.deepEqual([back.deck.slides[1].design.transition, back.deck.slides[2].design.advance], [{type: 'push', duration: 0.7}, {on: 'time', after: 4}]);

// A clip that was replaced in PowerPoint is not given back as the old one.
const changed = {...parts, 'ppt/media/opfClip1.mp4': strToU8('another clip')};
const other = await read(zipSync(changed));
assert.ok(other.codes.includes('clip-provenance-changed')); assert.equal(other.deck.slides[0].video, undefined);

// Without the files a deck exports as it did: the linked placeholder, and no media part.
const linked = await write({clipResolver: undefined});
assert.ok(!Object.keys(unzipSync(linked.bytes)).some(part => part.endsWith('.mp4')));
assert.deepEqual((await read(linked.bytes)).deck.slides[0].video, deck.slides[0].video);
// References-only provenance stores no authored value in the file.
assert.ok(!Object.entries(unzipSync((await write({provenance: 'references-only'})).bytes)).some(([part, data]) => /tags/.test(part) && strFromU8(data).includes('OPF_CLIP_V1')));
console.log('playback-roundtrip: clips, timers and transitions come back.');
