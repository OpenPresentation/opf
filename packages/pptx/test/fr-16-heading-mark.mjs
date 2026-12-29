// FR-16 in the PPTX export and import: a slide's heading mark is drawn without a chip, as native custom geometries in the primary
// (accent1) for a one-color icon and as an SVG picture for a multicolor one, at the top of the heading group, tagged OPF_ICON_V1; import
// gives `icon` back to its slide. The slide's composition (padding per side, headingGap) rides in OPF_SLIDE_V1 and comes back too. A mark
// that is the organization's logo (`var:organization.logo.icon`) draws the logo's file for the slide's background and comes back as the reference.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {galleryIconSets as gallerySets} from '@openpresentation/gallery/icon-sets';
import {fromPptx, toPptx} from '../dist/index.js';

const galleryIconSets = gallerySets();
const WIDE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><rect x="2" y="6" width="20" height="20" fill="#0F766E"/><rect x="42" y="6" width="20" height="20" fill="#F59E0B"/></svg>';
const composition = {padding: {top: 0.05, bottom: 0, start: 0.07, end: 0.07}, headingGap: 0.04};
const LOGO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="20" height="20" fill="#0F766E"/><rect x="20" width="20" height="20" fill="#F59E0B"/></svg>')}`;
const deck = {
  name: 'Heading marks', language: 'en-US', design: {background: 'light1'},
  organization: {id: 'transit-lab', name: 'Transit Lab', logo: {icon: LOGO}},
  icons: {wide: WIDE},
  slides: [
    {icon: 'lucide:compass', tag: 'Field study', title: 'Mapping the commute', subtitle: 'Twelve weeks of interviews'},
    {icon: 'wide', title: 'Three agencies shared their data', composition, blocks: [{text: 'Transit'}, {text: 'Parking'}, {text: 'Cycling'}]},
    {title: 'No mark', blocks: [{text: 'Plain slide'}]},
    {icon: 'var:organization.logo.icon', title: 'Our own mark'},
    // FR-12: an icon.chip with a shape draws the mark on that chip.
    {icon: {name: 'lucide:compass', chip: {shape: 'roundedRectangle', fill: 'light2'}}, title: 'A mark on a chip'},
  ],
};
const bytes = await toPptx(deck, {catalogs: [gallery, galleryIconSets]});
const files = unzipSync(bytes);
const slide = index => strFromU8(files[`ppt/slides/slide${index}.xml`]);
const shapes = (xml, suffix) => [...xml.matchAll(/<p:(sp|pic)>(?:(?!<\/p:\1>)[\s\S])*?name="OPF icon [^"]*"[\s\S]*?<\/p:\1>/g)].map(([shape]) => shape).filter(shape => shape.includes(suffix));
let checks = 0;

const first = slide(1);
assert.equal(shapes(first, 'slides.0.icon chip"').length, 0, 'a mark has no chip');
const glyphs = shapes(first, 'slides.0.icon glyph');
assert.ok(glyphs.length >= 1, 'the mark is drawn');
for (const glyph of glyphs) assert.match(glyph, /<a:custGeom>[\s\S]*<a:schemeClr val="accent1"/, 'a native custom geometry in accent1');
assert.doesNotMatch(first, /prst="ellipse"/, 'no chip ellipse on the slide');
checks += 3 + glyphs.length;
const second = slide(2);
assert.equal(shapes(second, 'slides.1.icon picture"').length, 1, 'a multicolor mark is a picture');
assert.equal(shapes(second, 'slides.1.icon chip"').length, 0);
assert.equal(shapes(slide(3), 'OPF icon').length, 0, 'a slide without a mark draws none');
assert.equal(shapes(slide(4), 'slides.3.icon picture"').length, 1, "the organization's logo is the mark, as a picture");
checks += 4;
const fifth = slide(5), markChip = shapes(fifth, 'slides.4.icon chip"');
assert.equal(markChip.length, 1, 'FR-12: a slide chip with a shape draws the mark on a chip');
assert.match(markChip[0], /prst="roundRect"/, 'the chip is its preset');
checks += 2;

const imported = await fromPptx(bytes, {catalogs: [gallery]});
const presentation = imported.presentation ?? imported;
assert.equal(presentation.slides[0].icon, 'lucide:compass');
assert.equal(presentation.slides[1].icon, 'wide');
assert.equal(presentation.slides[2].icon, undefined);
assert.equal(presentation.slides[3].icon, 'var:organization.logo.icon', 'the logo mark comes back as the reference');
assert.equal(presentation.icons?.wide, WIDE);
assert.deepEqual(presentation.slides[1].composition, composition, 'the per-side padding and the heading gap come back');
assert.deepEqual(presentation.slides[4].icon, {name: 'lucide:compass', chip: {shape: 'roundedRectangle', fill: 'light2'}}, 'FR-12: the mark\'s chip comes back on its icon');
assert.equal(typeof presentation.slides[0].icon, 'string');
checks += 2;
assert.doesNotMatch(JSON.stringify(presentation), /OPF icon/, 'no mark shape comes back as content');
checks += 7;
console.log(`fr-16 heading mark passed: ${checks} checks (no chip, a chip when asked, native glyph, picture, import, composition).`);
