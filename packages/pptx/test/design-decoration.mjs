// FR-26: shapes behind every slide (`design.decoration`): drawn under the content, written once on the slide master, the same list again on import; and what the
// slide master of a file PowerPoint made draws comes in as one.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {toSvg} from '@openpresentation/opf-render/svg';
import {fromPptx, toPptx} from '../dist/index.js';

const src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADklEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==';
const decoration = [
  {shape: { name: 'rectangle', fill: 'accent2', stroke: 'none' }, x: 0, y: 0.9, width: 1, height: 0.1},
  {image: { src, shape: { path: 'M0 0 L1 0 L1 1 Z' }, fit: 'contain' }, x: 0.8, y: 0.05, width: 0.15, height: 0.1}
];
const own = [{shape: { name: 'ellipse', fill: 'accent3', stroke: 'none' }, x: 0.1, y: 0.1, width: 0.2, height: 0.2}];
const deck = {name: 'Bands', language: 'en-US', design: {decoration}, slides: [
  {title: 'One', text: 'Words'}, {title: 'Two', bullets: ['A', 'B']}, {title: 'None', bullets: ['A', 'B'], design: {decoration: []}}, {title: 'Own', bullets: ['A', 'B'], design: {decoration: own}}
]};
assert.deepEqual(validate(deck).findings.filter(finding => finding.severity === 'error'), []);

const svg = await toSvg(deck, 1, {trace: true});
assert.ok(svg.indexOf('data-opf-decoration="design.decoration.1"') < svg.indexOf('data-opf-path="slides.0.title'), 'behind the content');
assert.doesNotMatch(await toSvg(deck, 3, {trace: true}), /data-opf-decoration/);

const bytes = await toPptx(deck), parts = unzipSync(bytes);
const names = pattern => Object.keys(parts).filter(path => pattern.test(path)).flatMap(path => strFromU8(parts[path]).match(/name="OPF decoration \d+"/g) ?? []);
assert.equal(names(/slides\/slide\d+\.xml$/).length, 0, 'no slide repeats the shapes');
assert.ok(names(/slideMasters|slideLayouts/).length >= decoration.length);
const back = await fromPptx(bytes);
assert.deepEqual(back.design.decoration, decoration);
assert.deepEqual(back.slides.map(slide => slide.design?.decoration), [undefined, undefined, [], own]);
assert.deepEqual(back.slides.map(slide => slide.shapes), [undefined, undefined, undefined, undefined]);

// A file PowerPoint made: no OPF tags or names, a bar and a triangle on the master, a slide that hides them and one that covers them with its own background.
const foreign = unzipSync(await toPptx({name: 'Plain', slides: [1, 2, 3, 4].map(number => ({title: `Slide ${number}`, bullets: ['A', 'B']}))}));
const edit = (path, change) => { foreign[path] = strToU8(change(strFromU8(foreign[path]))); };
for (const path of Object.keys(foreign)) {
  if (/tags\/|customXml|docProps\/custom/.test(path)) delete foreign[path];
  else if (/\.(?:xml|rels)$/.test(path)) edit(path, xml => xml.replace(/<Relationship\b[^>]*(?:tags|customXml|custom-properties)[^>]*\/>/g, '').replace(/<Override\b[^>]*(?:tags|customXml|custom\.xml)[^>]*\/>/g, '')
    .replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/name="OPF /g, 'name="'));
}
const shape = (id, preset, fill, [x, y, cx, cy], attributes = '') => `<p:sp${attributes}><p:nvSpPr><p:cNvPr id="${id}" name="Drawn ${id}"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="${preset}"><a:avLst/></a:prstGeom>${fill}<a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
const solid = color => `<a:solidFill><a:schemeClr val="${color}"/></a:solidFill>`, first = (xml, drawn) => xml.replace('</p:grpSpPr>', `</p:grpSpPr>${drawn}`).replace(/(<p:spTree>[\s\S]*?<p:grpSpPr\/>)/, `$1${drawn}`);
edit('ppt/slideMasters/slideMaster1.xml', xml => first(xml, shape(901, 'rect', solid('accent2'), [0, 6172200, 12192000, 685800]) + shape(902, 'rtTriangle', solid('accent1'), [0, 0, 1219200, 685800])));
edit('ppt/slides/slide2.xml', xml => xml.replace('<p:sld ', '<p:sld showMasterSp="0" '));
edit('ppt/slides/slide3.xml', xml => first(xml, shape(903, 'rect', '', [0, 0, 12192000, 6858000], ' useBgFill="1"')));
const file = zipSync(foreign), kept = await fromPptx(file);
assert.deepEqual(kept.design.decoration.map(({shape: {name: preset}, x, y, width, height}) => [preset, x, y, width, height]), [['rectangle', 0, 0.9, 1, 0.1], ['rightTriangle', 0, 0, 0.1, 0.1]]);
assert.deepEqual(kept.slides.map(slide => slide.design?.decoration), [undefined, [], [], undefined]);
assert.equal(kept.slides[2].shapes, undefined, 'the cover is no shape of its own');
assert.equal((await fromPptx(file, {arrangement: 'restyle'})).design?.decoration, undefined);
// PowerPoint's white box with an accent line has the style indexes of its filled one; the colors of the style decide.
const box = (line, fill) => `<p:sp><p:nvSpPr><p:cNvPr id="904" name="Box"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="609600" y="4800600"/><a:ext cx="2438400" cy="685800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:style><a:lnRef idx="2">${line}</a:lnRef><a:fillRef idx="1"><a:schemeClr val="${fill}"/></a:fillRef><a:effectRef idx="0"><a:schemeClr val="accent2"/></a:effectRef><a:fontRef idx="minor"><a:schemeClr val="dk1"/></a:fontRef></p:style></p:sp>`;
const slide1 = strFromU8(foreign['ppt/slides/slide1.xml']);
const looks = [['<a:schemeClr val="accent2"/>', 'lt1', 'light1', 'accent2'], ['<a:schemeClr val="accent1"><a:shade val="50000"/></a:schemeClr>', 'accent1', undefined, undefined],
  ['<a:schemeClr val="accent3"><a:shade val="50000"/></a:schemeClr>', 'accent3', 'accent3', {color: 'accent3', darken: 0.5}]];
for (const [line, fill, ...expected] of looks) {
  foreign['ppt/slides/slide1.xml'] = strToU8(first(slide1, box(line, fill)));
  const read = (await fromPptx(zipSync(foreign))).slides[0].shapes[0];
  assert.deepEqual([read.shape.fill, read.shape.stroke?.color], expected);
}

console.log('Decoration: preview, one native copy, import and the drawings of a slide master passed.');
