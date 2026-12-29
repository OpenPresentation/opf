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

// A PowerPoint save keeps a clip's SVG picture and drops the PNG beside it (coverage-playback, slides 1, 3 and 4).
{
  const svg = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#123456"/></svg>').toString('base64')}`;
  const drawn = {...deck, assets: {...deck.assets, still: {src: svg, alt: 'A quay'}}, slides: [{title: 'Clip', video: {src: 'asset:arrival', preview: 'asset:still'}}]};
  const files = unzipSync(await toPptx(drawn, {clipResolver: () => mp4})), path = 'ppt/slides/slide1.xml', xml = strFromU8(files[path]);
  assert.match(xml, /<asvg:svgBlip /);
  const saved = async edit => read(zipSync({...files, ...edit}));
  const dropped = {[path]: strToU8(xml.replace(/(<a:blip\b[^>]*?) r:embed="[^"]*"/, '$1'))};
  assert.deepEqual((await saved(dropped)).deck.slides[0].video, drawn.slides[0].video);
  const drawing = Object.keys(files).find(name => name.endsWith('.svg'));
  assert.equal((await saved({...dropped, [drawing]: strToU8('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>')})).deck.slides[0].video, undefined, 'another picture');
}

// Without the files a deck exports as it did: the linked placeholder, and no media part.
const linked = await write({clipResolver: undefined});
assert.ok(!Object.keys(unzipSync(linked.bytes)).some(part => part.endsWith('.mp4')));
assert.deepEqual((await read(linked.bytes)).deck.slides[0].video, deck.slides[0].video);
// References-only provenance stores no authored value in the file.
assert.ok(!Object.entries(unzipSync((await write({provenance: 'references-only'})).bytes)).some(([part, data]) => /tags/.test(part) && strFromU8(data).includes('OPF_CLIP_V1')));
console.log('playback-roundtrip: clips, timers and transitions come back.');
