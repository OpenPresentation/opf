// FR-03: a `slide:<id>` link leaves as PowerPoint's own slide jump (a:hlinkClick action="ppaction://hlinksldjump" with a relationship to the
// target slide part) on a text run, a shape and a table cell, and import returns `slide:<id>`: the stored id of the target slide, or
// `slide-<number>` for a slide a PowerPoint author linked to.
import assert from 'node:assert/strict';
import {unzipSync, zipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {fromPptx, toPptx} from '../dist/index.js';

const dec = new TextDecoder(), enc = new TextEncoder();
const source = () => ({
  $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Agenda',
  slides: [
    {id: 'agenda', title: 'Agenda', blocks: [
      {text: [{text: 'Pricing', link: 'slide:pricing'}, ' and the ', {text: 'appendix', link: 'slide:appendix'}, ' or the ', {text: 'site', link: 'https://acme.com'}]},
      {shape: { name: 'roundedRectangle', link: 'slide:pricing' }, text: 'Jump to pricing'},
    ]},
    {id: 'pricing', title: 'Pricing', table: {columns: ['Plan', 'Where'], rows: [['Pro', [{text: 'Back to the agenda', link: 'slide:agenda'}]]]}},
    {id: 'appendix', title: 'Appendix', hidden: true, text: 'Details'},
  ],
});
assert.equal(validate(source(), {only: ['format']}).valid, true);

const bytes = await toPptx(source());
const entries = unzipSync(bytes);
const part = path => dec.decode(entries[path]);

// The agenda slide: two run jumps (pricing, appendix), the web link stays external, and the shape click jumps to pricing.
const agendaRels = part('ppt/slides/_rels/slide1.xml.rels'), agendaXml = part('ppt/slides/slide1.xml');
const slideRels = [...agendaRels.matchAll(/<Relationship\b[^>]*relationships\/slide"[^>]*>/g)].map(match => match[0]);
assert.ok(slideRels.some(rel => /Target="slide2\.xml"/.test(rel)), 'a relationship to the pricing slide part');
assert.ok(slideRels.some(rel => /Target="slide3\.xml"/.test(rel)), 'a relationship to the hidden appendix slide part (PowerPoint jumps to hidden slides)');
assert.ok(!slideRels.some(rel => /TargetMode="External"/.test(rel)), 'a slide relationship is internal');
assert.ok(agendaRels.includes('Target="https://acme.com"'), 'the web link stays an external hyperlink');
assert.equal((agendaXml.match(/action="ppaction:\/\/hlinksldjump"/g) ?? []).length, 3, 'two run jumps and the shape jump');
assert.match(agendaXml, /<p:cNvPr\b[^>]*name="[^"]*"[^>]*><a:hlinkClick r:id="rId\d+" action="ppaction:\/\/hlinksldjump"\/>/, 'the shape click jump sits in p:cNvPr');
// The table cell on the pricing slide jumps back to slide 1.
const pricingRels = part('ppt/slides/_rels/slide2.xml.rels');
assert.match(pricingRels, /relationships\/slide"[^>]*Target="slide1\.xml"|Target="slide1\.xml"[^>]*relationships\/slide"/);
assert.match(part('ppt/slides/slide2.xml'), /action="ppaction:\/\/hlinksldjump"/);
assert.match(part('ppt/slides/slide3.xml').slice(0, 2000), /show="0"/, 'the hidden slide stays hidden');

// A link to a slide no slide has is a validation error and the export refuses it.
const broken = source();
broken.slides[0].blocks[0].text[0].link = 'slide:nowhere';
await assert.rejects(() => toPptx(broken), error => error.code === 'invalid-opf');

// Import: the stored ids come back, so every link is the same as authored.
const imported = await fromPptx(bytes);
assert.equal(validate(imported, {only: ['format']}).valid, true, JSON.stringify(validate(imported, {only: ['format']}).findings.filter(f => f.severity === 'error')));
assert.deepEqual(imported.slides.map(slide => slide.id), ['agenda', 'pricing', 'appendix']);
const links = JSON.stringify(imported.slides.map(slide => slide));
assert.equal((links.match(/"link":"slide:pricing"/g) ?? []).length, 2, 'the run and the shape link to pricing');
assert.equal((links.match(/"link":"slide:appendix"/g) ?? []).length, 1);
assert.equal((links.match(/"link":"slide:agenda"/g) ?? []).length, 1, 'the table cell link');
assert.ok(links.includes('"link":"https://acme.com"'));

// A deck PowerPoint wrote has no OPF ids: the slides a jump names get slide-<number>, and no other slide gets an id.
const withoutTags = Object.fromEntries(Object.entries(entries).filter(([path]) => !/^ppt\/tags\//.test(path)));
for (const path of Object.keys(withoutTags)) {
  if (/^ppt\/slides\/slide\d+\.xml$/.test(path) || path === 'ppt/presentation.xml' || /_rels\/.*\.rels$/.test(path) || path === '[Content_Types].xml') {
    withoutTags[path] = enc.encode(dec.decode(withoutTags[path]).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/<Relationship\b[^>]*relationships\/tags"[^>]*\/>/g, '').replace(/<Override\b[^>]*\/ppt\/tags\/[^>]*\/>/g, ''));
  }
}
const foreign = await fromPptx(zipSync(withoutTags));
const ids = foreign.slides.map(slide => slide.id);
assert.deepEqual(ids, ['slide-1', 'slide-2', 'slide-3'], 'every slide here is linked to, so each got slide-<number>');
const foreignLinks = JSON.stringify(foreign.slides);
assert.ok(foreignLinks.includes('"link":"slide:slide-2"') && foreignLinks.includes('"link":"slide:slide-3"') && foreignLinks.includes('"link":"slide:slide-1"'));
assert.equal(validate(foreign, {only: ['format']}).valid, true);
console.log('ok');

// Only the slides a jump names get an id on a deck PowerPoint wrote: here the second slide is the one target.
{
  const partial = {$schema: 'https://openpresentation.org/schema/opf/v1', name: 'Partial', slides: [
    {id: 'a', title: 'A', text: [{text: 'to B', link: 'slide:b'}]},
    {id: 'b', title: 'B', text: 'B'},
    {id: 'c', title: 'C', text: 'C'},
  ]};
  const parts = unzipSync(await toPptx(partial));
  const bare = Object.fromEntries(Object.entries(parts).filter(([path]) => !/^ppt\/tags\//.test(path)));
  for (const path of Object.keys(bare)) {
    if (/^ppt\/slides\/slide\d+\.xml$/.test(path) || path === 'ppt/presentation.xml' || /_rels\/.*\.rels$/.test(path) || path === '[Content_Types].xml') {
      bare[path] = enc.encode(dec.decode(bare[path]).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/<Relationship\b[^>]*relationships\/tags"[^>]*\/>/g, '').replace(/<Override\b[^>]*\/ppt\/tags\/[^>]*\/>/g, ''));
    }
  }
  const result = await fromPptx(zipSync(bare));
  assert.deepEqual(result.slides.map(slide => slide.id), [undefined, 'slide-2', undefined]);
  assert.ok(JSON.stringify(result.slides[0]).includes('"link":"slide:slide-2"'));
  assert.equal(validate(result, {only: ['format']}).valid, true);
}
console.log('ok (partial)');

// A second export and import of a deck whose ids were generated keeps the same ids and links (the ids are stored by the export).
{
  const partial = {$schema: 'https://openpresentation.org/schema/opf/v1', name: 'Stable', slides: [
    {id: 'a', title: 'A', text: [{text: 'to B', link: 'slide:b'}]}, {id: 'b', title: 'B', text: 'B'},
  ]};
  const bare = Object.fromEntries(Object.entries(unzipSync(await toPptx(partial))).filter(([path]) => !/^ppt\/tags\//.test(path)));
  for (const path of Object.keys(bare)) {
    if (/^ppt\/slides\/slide\d+\.xml$/.test(path) || path === 'ppt/presentation.xml' || /_rels\/.*\.rels$/.test(path) || path === '[Content_Types].xml') {
      bare[path] = enc.encode(dec.decode(bare[path]).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/<Relationship\b[^>]*relationships\/tags"[^>]*\/>/g, '').replace(/<Override\b[^>]*\/ppt\/tags\/[^>]*\/>/g, ''));
    }
  }
  const first = await fromPptx(zipSync(bare));
  const second = await fromPptx(await toPptx(first));
  assert.deepEqual(second.slides.map(slide => slide.id), first.slides.map(slide => slide.id));
  assert.equal(JSON.stringify(second.slides[0]).includes('"link":"slide:slide-2"'), true);
}

// A generated id never equals an id the restored document already carries (slide, block and overlay ids share one namespace).
{
  const {slideLinkResolver} = await import('../dist/slide-links.js');
  const paths = ['ppt/slides/slide1.xml', 'ppt/slides/slide2.xml'];
  const resolver = slideLinkResolver({slidePaths: paths, storedIds: [undefined, undefined]});
  const rels = resolver.attach(new Map([['rId1', {type: 'http://x/relationships/slide', path: paths[1], targetMode: 'Internal'}]]));
  const link = rels.get('rId1').slideLink;
  assert.equal(link, 'slide:slide-2');
  const slides = [{blocks: [{id: 'slide-2', text: [{text: 'x', link}]}]}, {}];
  resolver.assignIds(slides);
  assert.equal(slides[1].id, 'slide-2-2');
  assert.equal(slides[0].blocks[0].text[0].link, 'slide:slide-2-2');
}
console.log('ok (stable, no collision)');

// An untagged linked slide can be added to a tagged deck in PowerPoint. The imported id must avoid ids restored late,
// and any link already read from an overlay must be updated to the final id.
for (const kind of ['block', 'overlay', 'item']) {
  const id = 'slide-2';
  const source = {name: 'Mixed deck', slides: [
    {title: 'From', blocks: kind === 'item' ? [{list: [{id, text: 'Keep this item'}]}] : [{...(kind === 'block' ? {id} : {}), text: 'Keep this block'}],
      shapes: [{id: kind === 'overlay' ? id : 'button', shape: { name: 'roundedRectangle', link: 'slide:target' }, x: .2, y: .2, width: .2, height: .2}]},
    {id: 'target', title: 'To', text: 'The destination'},
  ]};
  const mixed = unzipSync(await toPptx(source));
  const path = 'ppt/slides/slide2.xml';
  mixed[path] = enc.encode(dec.decode(mixed[path]).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, ''));
  const result = await fromPptx(zipSync(mixed));
  assert.equal(result.slides[1].id, 'slide-2-2', kind);
  assert.equal(result.slides[0].shapes[0].shape.link, 'slide:slide-2-2', kind);
  const restored = kind === 'overlay' ? result.slides[0].shapes[0] : kind === 'block' ? result.slides[0].blocks[0] : result.slides[0].blocks[0].list[0];
  assert.equal(restored.id, id, kind);
}
