// FR-18: design.footer's and design.header's text fields in PowerPoint. Export writes them on the runs of the footer placeholders (ftr,
// sldNum, dt) and of the header text boxes: sz, b (or the weight's face), cap, spc and the fill, a scheme color where the theme holds it.
// The slide master's footer placeholders take the first footer's run style, a bold footer's b, cap and spc included. Import restores the
// fields from the furniture record. A deck that writes none of them exports byte for byte as it did.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {toPptx, fromPptx} from './helpers/default-catalog.mjs';

const fonts = await loadFonts();
const options = {fonts, date: '2026-12-18', seed: 1, timestamp: '2026-01-01T00:00:00Z', zipDate: '2026-01-01T00:00:00Z'};
const dec = new TextDecoder();
const zones = {start: {date: {format: 'MMMM d, yyyy'}}, center: {text: 'Harbor Survey'}, end: {text: 'Slide {{slide.number}}'}};
const styled = {fontSize: 13, fontWeight: 700, color: 'accent2', caps: 'all', letterSpacing: 0.06};
const deck = {
  name: 'Footer style', language: 'en-US',
  design: {fontScheme: 'roboto', footer: {...styled, ...zones}, header: {fontWeight: 700, caps: 'small', color: '#1F4E79', start: {text: 'Section'}}},
  slides: [
    {title: 'Deck footer', items: ['a']},
    {title: 'Slide footer', items: ['b'], design: {footer: {fontSize: 14, caps: 'none', center: {text: 'Local'}}}},
  ],
};
const entries = unzipSync(await toPptx(deck, options));
const slide = number => dec.decode(entries[`ppt/slides/slide${number}.xml`]);
const shapes = xml => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(match => match[0]);
const placeholder = (xml, type) => shapes(xml).find(shape => shape.includes(`<p:ph type="${type}"`));
const runProperties = shape => [...shape.matchAll(/<a:(?:r|fld)\b[^>]*>(<a:rPr\b[^>]*>)/g)].map(match => match[1]);

// Every run of the three footer placeholders: 13 pt, bold, all capitals, 0.06 em of 13 pt (78 hundredths of a point), accent2.
for (const type of ['dt', 'ftr', 'sldNum']) {
  const shape = placeholder(slide(1), type);
  assert.ok(shape, `slide 1 has its ${type} placeholder`);
  const runs = runProperties(shape);
  assert.ok(runs.length >= 1, type);
  for (const run of runs) {
    assert.match(run, /\bsz="1300"/, `${type}: ${run}`);
    assert.match(run, /\bb="1"/, type);
    assert.match(run, /\bcap="all"/, type);
    assert.match(run, /\bspc="78"/, type);
  }
  assert.match(shape, /<a:solidFill><a:schemeClr val="accent2"\/><\/a:solidFill>/, type);
}
assert.match(placeholder(slide(1), 'dt'), /<a:fld [^>]*type="datetime4"/, 'the date stays a live field');
assert.match(placeholder(slide(1), 'sldNum'), /<a:fld [^>]*type="slidenum"/, 'the slide number stays a live field');

// The header is a text box: its own style, small capitals, the literal color. A header every slide shares is drawn once, on the slide
// master or a layout (RR-72), so it is looked for in every slide, layout and master part.
const header = Object.keys(entries).filter(path => /^ppt\/(?:slides\/slide|slideLayouts\/slideLayout|slideMasters\/slideMaster)\d+\.xml$/.test(path))
  .flatMap(path => shapes(dec.decode(entries[path]))).find(shape => /name="OPF furniture [^"]*"/.test(shape) && shape.includes('>Section<'));
assert.ok(header, 'the header text box');
assert.match(runProperties(header)[0], /\bb="1"/);
assert.match(runProperties(header)[0], /\bcap="small"/);
assert.match(header, /<a:srgbClr val="1F4E79"\/>/);

// Slide 2: its own size and capitals, the deck's weight, color and letter spacing (field by field).
const local = runProperties(placeholder(slide(2), 'ftr'))[0];
assert.match(local, /\bsz="1400"/);
assert.doesNotMatch(local, /\bcap=/);
assert.match(local, /\bb="1"/);
assert.match(local, /\bspc="84"/, '0.06 em of 14 pt');

// The slide master's footer placeholders take the first footer's run style.
const master = dec.decode(entries['ppt/slideMasters/slideMaster1.xml']);
const masterFooter = shapes(master).find(shape => shape.includes('<p:ph type="ftr"'));
assert.match(masterFooter, /<a:defRPr sz="1300" b="1" cap="all" spc="78">/);

// Import restores the fields beside the zones: the deck's, and the slide's own.
const back = await fromPptx(await toPptx(deck, options));
assert.deepEqual(Object.fromEntries(Object.keys(styled).map(key => [key, back.design.footer[key]])), styled);
assert.deepEqual(back.design.footer.center, {text: 'Harbor Survey'});
assert.deepEqual([back.design.header.fontWeight, back.design.header.caps, back.design.header.color], [700, 'small', '#1F4E79']);
assert.deepEqual([back.slides[1].design.footer.fontSize, back.slides[1].design.footer.caps, back.slides[1].design.footer.center], [14, 'none', {text: 'Local'}]);
assert.equal(back.slides[0].design?.footer, undefined);

// Without the fields the footer runs carry no b, cap or spc, the muted color, and the master keeps its plain default.
const plain = unzipSync(await toPptx({...deck, design: {fontScheme: 'roboto', footer: zones}, slides: [{title: 'Plain', items: ['a']}]}, options));
const plainFooter = placeholder(dec.decode(plain['ppt/slides/slide1.xml']), 'ftr');
assert.doesNotMatch(runProperties(plainFooter)[0], /\b(?:b="1"|cap|spc)=?/);
assert.match(plainFooter, /<a:schemeClr val="tx2"\/>/);
assert.match(dec.decode(plain['ppt/slideMasters/slideMaster1.xml']), /<a:defRPr sz="1200">/);

// A hidden layout needs no furniture geometry, even on the first slide. No master
// placeholder may leak onto it. A later slide still draws the deck's own zones.
const quiet = {name: 'Quiet', direction: 'column', regions: [{name: 'body'}], design: {header: 'none', footer: 'none'}};
const quietSlide = {layout: 'house:quiet', blocks: [{text: 'Example', region: 'body'}]};
const hiddenDeck = {
  name: 'Quiet layout', language: 'en',
  catalogs: {house: {source: 'pkg:@example/house', layouts: {quiet}}},
  design: {fontScheme: 'roboto', header: {start: {text: 'Deck header'}}, footer: {center: {text: 'Deck footer'}}},
  slides: [quietSlide, {title: 'Ordinary', items: ['Example']}, {...quietSlide, design: {footer: {center: {text: 'Local footer'}}}}],
};
const quietBytes = await toPptx(hiddenDeck, options);
const quietFiles = unzipSync(quietBytes);
const slideXml = n => dec.decode(quietFiles['ppt/slides/slide' + n + '.xml']);
assert.doesNotMatch(slideXml(1), /Deck header|Deck footer|type="ftr"/);
assert.match(slideXml(2), /Deck header/);
assert.match(slideXml(2), /Deck footer/);
assert.match(slideXml(3), /Local footer/);
assert.doesNotMatch(slideXml(3), /Deck header|Deck footer/);
const restored = await fromPptx(quietBytes);
assert.equal(restored.slides[0].design?.header, 'none');
assert.equal(restored.slides[0].design?.footer, 'none');
assert.equal(restored.slides[2].design?.footer.center.text, 'Local footer');
// A slide style has no zones of its own when the deck supplies none.
const styleOnly = {...quietSlide, design: {footer: {fontSize: 16}}};
const noDeckZones = unzipSync(await toPptx({...hiddenDeck, design: {fontScheme: 'roboto'}, slides: [styleOnly]}, options));
assert.doesNotMatch(dec.decode(noDeckZones['ppt/slides/slide1.xml']), /type="ftr"/);
console.log('header-footer-style: ok');
