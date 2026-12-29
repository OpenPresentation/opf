// OPF 0.40 design.title: `hidden` keeps the slide's native title, off the slide; `bottom` and `width` place the title placeholder. All three
// come back from the provenance, and a title that stands wholly off a slide OPF did not write imports as hidden.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, resolvePresentation, toPptx} from './helpers/default-catalog.mjs';

const EMU = 12700 * .75;
const list = ['North up twelve percent on last year', 'South level with last year'];
const deck = {slides: [
  {title: 'Revenue grew in every region', list, design: {title: {hidden: true}}},
  {title: 'Revenue grew in every region', subtitle: 'By region', list, design: {title: {position: 'bottom'}}},
  {title: 'Revenue grew in every region', list, design: {title: {position: 'start', width: .28}}},
  {title: 'Revenue grew in every region', list},
]};
const parts = unzipSync(await toPptx(deck));
const slideXml = index => strFromU8(parts[`ppt/slides/slide${index + 1}.xml`]);
const titleShape = index => slideXml(index).match(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?<p:ph type="title"[\s\S]*?<\/p:sp>/)?.[0];
const box = xml => { const [, x, y] = xml.match(/<a:off x="(-?\d+)" y="(-?\d+)"/), [, w, h] = xml.match(/<a:ext cx="(\d+)" cy="(\d+)"/); return {x: x / EMU, y: y / EMU, width: w / EMU, height: h / EMU}; };
const geometry = resolvePresentation(deck).slides.map(slide => slide.geometry);

// Hidden: one title placeholder with the title's text, wholly above the slide.
assert.match(titleShape(0), /Revenue grew in every region/);
assert.ok(box(titleShape(0)).y + box(titleShape(0)).height <= 0, 'the hidden title stands off the slide');
assert.equal((slideXml(0).match(/Revenue grew in every region/g) ?? []).length, 1);
// Bottom and width: the placeholder where the composition sets it.
for (const index of [1, 2]) {
  const heading = geometry[index].items.find(item => item.field === 'title');
  assert.ok(Math.abs(box(titleShape(index)).y - heading.box.y) < 12, `slide ${index + 1}: ${JSON.stringify([box(titleShape(index)), heading.box])}`);
}
assert.ok(box(titleShape(1)).y > 500);

const imported = await fromPptx(zipSync(parts));
assert.deepEqual(imported.slides.map(slide => slide.title), deck.slides.map(slide => slide.title));
assert.deepEqual(imported.slides.map(slide => slide.design?.title), [{hidden: true}, {position: 'bottom'}, {position: 'start', width: .28}, undefined]);
assert.deepEqual(imported.slides.map(slide => slide.list), deck.slides.map(slide => slide.list));

// The same file without OPF's tags: the off-slide title is a hidden title, the others are not.
const plain = unzipSync(await toPptx(deck, {bodyText: 'native'}));
for (const path of Object.keys(plain)) if (path.startsWith('ppt/tags/')) delete plain[path];
for (const path of Object.keys(plain)) if (/\.(xml|rels)$/.test(path)) plain[path] = strToU8(strFromU8(plain[path]).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/<Relationship [^>]*Target="[^"]*tags\/[^"]*"[^>]*\/>/g, '').replace(/<Override [^>]*PartName="\/ppt\/tags\/[^"]*"[^>]*\/>/g, ''));
for (const options of [{}, {arrangement: 'restyle'}]) {
  const foreign = await fromPptx(zipSync(plain), options);
  assert.equal(foreign.slides[0].title, deck.slides[0].title);
  assert.deepEqual(foreign.slides.map(slide => slide.design?.title?.hidden), [true, undefined, undefined, undefined], JSON.stringify(options));
}
console.log('title-placement: ok');
