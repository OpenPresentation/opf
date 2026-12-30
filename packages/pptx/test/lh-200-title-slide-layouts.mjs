// LH-200: a title slide record (the title region first, placed by an explicit anchor, every other entry a media region) becomes a
// PowerPoint slide layout with the centered title over a subtitle, the title at the anchor of the record's title region. The
// gallery's three new title slides get the pair that `cover` and `section` have, each at its own anchor: `cover-top` at the top,
// `cover-middle` and `section-centered` in the middle; `cover` and `section` stay at the bottom.
import {bare} from './helpers/bare-theme.mjs';
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {composeLayoutAreas} from '@openpresentation/opf/composition';
import {toPptx} from '../dist/index.js';

const EXPECTED = {cover: 'b', 'cover-top': 't', 'cover-middle': 'ctr', section: 'b', 'section-centered': 'ctr'};
const deck = bare({name: 'Title slides', slides: Object.keys(EXPECTED).map(layout => ({layout, title: 'Harbor survey', subtitle: 'Spring 2026'}))});
const files = unzipSync(await toPptx(deck, {catalogs: [gallery]}));
const text = name => strFromU8(files[name]);
const shapes = xml => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => ({
  type: /<p:ph\b[^>]*\btype="(\w+)"/.exec(shape)?.[1], idx: /<p:ph\b[^>]*\bidx="(\d+)"/.exec(shape)?.[1],
  anchor: /<a:bodyPr\b[^>]*\banchor="(\w+)"/.exec(shape)?.[1],
  box: /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(shape)?.slice(1).map(Number)}));
const emu = box => [box.x, box.y, box.width, box.height].map(value => Math.round(value * 9525));

for (const [index, id] of Object.keys(EXPECTED).entries()) {
  const layoutName = /Target="\.\.\/slideLayouts\/(slideLayout\d+\.xml)"/.exec(text(`ppt/slides/_rels/slide${index + 1}.xml.rels`))?.[1];
  const xml = text(`ppt/slideLayouts/${layoutName}`);
  const record = gallery.layouts[id];
  assert.ok(xml.includes(`<p:cSld name="${record.name}">`), `slide ${index + 1} uses the ${record.name} layout`);
  const placed = shapes(xml);
  const title = placed.filter(shape => shape.type === 'title' || shape.type === 'ctrTitle');
  assert.deepEqual(title.map(shape => shape.type), ['ctrTitle'], `${id}: one centered title placeholder`);
  assert.equal(title[0].anchor, EXPECTED[id], `${id}: the title sits at its region's anchor`);
  const subtitle = placed.find(shape => shape.type === 'subTitle');
  assert.ok(subtitle && subtitle.idx === '1', `${id}: a subtitle placeholder`);
  assert.equal(subtitle.anchor, 't', `${id}: the subtitle hangs from the title`);
  // Both sit at core's title and subtitle parts of the empty layout, the subtitle under the title.
  const {parts} = composeLayoutAreas(record, {canvas: {width: 1280, height: 720}}).areas.find(area => area.name === 'title');
  assert.deepEqual(title[0].box, emu(parts.title), `${id}: the title at core's title part`);
  assert.deepEqual(subtitle.box, emu(parts.subtitle), `${id}: the subtitle at core's subtitle part`);
  assert.ok(subtitle.box[1] >= title[0].box[1] + title[0].box[3], `${id}: the subtitle is under the title`);
}
console.log('lh-200-title-slide-layouts: cover-top, cover-middle and section-centered have the centered title and subtitle at their anchors');
