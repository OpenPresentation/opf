// OPF 0.38 title keys: a title rule and a subtitle rule export as native rectangles in their own color, import consumes them (no extra
// block), and the deck's and slide's design.title, design.titleSlide and design.subtitle come back from the OPF provenance.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, resolvePresentation, toPptx} from './helpers/default-catalog.mjs';

const deck = {design: {background: 'light1', title: {fontWeight: 600, rule: {position: 'below', length: 'full', color: '#1F7A4D'}}, titleSlide: {title: {fontSize: 60}}, subtitle: {rule: 'above'}}, slides: [
  {layout: 'cover', title: 'Revenue grew in every region', subtitle: 'Quarterly review'},
  {title: 'Revenue grew in every region', subtitle: 'By region', items: ['North up twelve percent on last year'], design: {title: {align: 'center'}}},
]};
const geometry = resolvePresentation(deck).slides.map(slide => slide.geometry);
assert.ok(geometry[1].titleRule && geometry[1].subtitleRule);
const bytes = await toPptx(deck), zip = unzipSync(bytes);
const xml = new TextDecoder().decode(zip['ppt/slides/slide2.xml']);
const rules = [...xml.matchAll(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?name="OPF title rule [^"]*"[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape);
assert.equal(rules.length, 2, 'two native rules');
assert.ok(rules.some(shape => /<a:srgbClr val="1F7A4D"/i.test(shape)), 'the title rule in its own color');
const imported = await fromPptx(bytes);
assert.deepEqual(imported.slides.map(slide => slide.blocks ?? []), [[], []], 'no rule imports as content');
assert.deepEqual(imported.slides[1].items, deck.slides[1].items);
assert.deepEqual(imported.design.title, deck.design.title);
assert.deepEqual(imported.design.titleSlide, deck.design.titleSlide);
assert.deepEqual(imported.design.subtitle, deck.design.subtitle);
assert.deepEqual(imported.slides[1].design?.title, {align: 'center'});
// A file OPF did not write (its tags, custom data and shape names stripped): a centered title placeholder (ctrTitle) on a slide with no
// body maps back to design.title.align, a right-aligned title placeholder over a body to design.title.align; a left one adds nothing.
const plain = unzipSync(await toPptx({slides: [{layout: 'cover', title: 'Revenue grew in every region', design: {titleSlide: {title: {rule: 'none'}}}}, {title: 'Three regions grew', items: ['North up twelve percent on last year']}, {title: 'Three regions grew', items: ['South held steady through the winter']}]}, {bodyText: 'native'}));
for (const path of Object.keys(plain)) if (path.startsWith('ppt/tags/')) delete plain[path];
for (const path of Object.keys(plain)) if (/\.(xml|rels)$/.test(path)) plain[path] = strToU8(strFromU8(plain[path]).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/<Relationship [^>]*Target="[^"]*tags\/[^"]*"[^>]*\/>/g, '').replace(/<Override [^>]*PartName="\/ppt\/tags\/[^"]*"[^>]*\/>/g, ''));
const align = (path, algn) => { plain[path] = strToU8(strFromU8(plain[path]).replace(/(<p:sp>(?:(?!<\/p:sp>)[\s\S])*?<p:ph type="(?:ctrTitle|title)"[\s\S]*?<a:pPr[^>]*?)algn="l"/, `$1algn="${algn}"`)); };
align('ppt/slides/slide1.xml', 'ctr');
align('ppt/slides/slide2.xml', 'r');
const foreignDeck = await fromPptx(zipSync(plain), {arrangement: 'restyle'});
assert.deepEqual(foreignDeck.slides.map(slide => slide.design), [{title: {align: 'center'}}, {title: {align: 'end'}}, undefined]);
console.log('title-keys: ok');
