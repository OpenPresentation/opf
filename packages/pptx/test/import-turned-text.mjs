// opf#2059: what a PowerPoint text box or slide has that the import used to drop without a word. A text box whose text runs down or along a
// curve OPF has comes back as a shape with that text; a text effect, a placeholder's direction and a transition OPF does not have are
// reported; a wavy, double or dotted underline and a double strikethrough come back as the plain line.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {fromPptx, toPptx} from '../src/index.js';

const part = 'ppt/slides/slide1.xml';
const base = unzipSync(await toPptx({name: 'Base', slides: [{title: 'Title', text: 'Body text'}]}, {embedSource: false}));
const read = async change => {
  const xml = strFromU8(base[part]).replace(/<p:custDataLst>.*?<\/p:custDataLst>/gs, ''), next = change(xml);
  assert.notEqual(next, xml, 'the file was changed');
  const diagnostics = [], deck = await fromPptx(zipSync({...base, [part]: strToU8(next)}), {onDiagnostic: item => diagnostics.push(item)});
  assert.deepEqual(validate(deck).findings.filter(finding => finding.severity === 'error'), []);
  return {slide: deck.slides[0], diagnostics};
};
const box = ({attributes = '', effect = '', paragraph = '', run = '', text = 'Launch day'}) => xml => xml.replace('</p:spTree>', `<p:sp><p:nvSpPr><p:cNvPr id="90" name="TextBox 90"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="3048000" y="2286000"/><a:ext cx="6096000" cy="2286000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>`
  + `<p:txBody><a:bodyPr wrap="square"${attributes}>${effect}</a:bodyPr><a:lstStyle/><a:p>${paragraph}<a:r><a:rPr lang="en-US" sz="4000"${run}/><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree>`);
const warp = preset => `<a:prstTxWarp prst="${preset}"><a:avLst/></a:prstTxWarp>`;
const dropped = diagnostics => diagnostics.filter(item => item.code === 'shape-property-dropped' && item.shape === 'TextBox 90').map(item => item.property);

for (const [vert, textDirection] of [['vert', 'vertical'], ['eaVert', 'vertical'], ['mongolianVert', 'vertical'], ['vert270', 'vertical270'], ['wordArtVert', 'stacked'], ['wordArtVertRtl', 'stacked']]) {
  const {slide, diagnostics} = await read(box({attributes: ` vert="${vert}"`}));
  assert.equal(slide.shapes?.length, 1, `${vert}: one shape`);
  const [shape] = slide.shapes;
  assert.equal(shape.shape.textDirection, textDirection, vert);
  assert.match(JSON.stringify(shape.text), /Launch day/);
  assert.equal(shape.align, 'start', `${vert}: a text box starts at its edge`);
  assert.equal(shape.shape.verticalAlign, 'top');
  assert.ok(Math.abs(shape.x - 0.25) < 0.001 && Math.abs(shape.width - 0.5) < 0.001, `${vert}: in its place`);
  assert.deepEqual(dropped(diagnostics), []);
}
for (const [preset, textCurve] of [['textArchUp', 'arch-up'], ['textArchDown', 'arch-down'], ['textCircle', 'circle'], ['textWave1', 'wave']]) {
  const {slide} = await read(box({attributes: ' anchor="ctr"', effect: warp(preset), paragraph: '<a:pPr algn="ctr"/>'}));
  assert.equal(slide.shapes?.[0]?.shape.textCurve, textCurve, preset);
  assert.equal(slide.shapes[0].align, undefined, 'centered text needs no align');
  assert.equal(slide.shapes[0].shape.verticalAlign, undefined);
}
// A text effect OPF does not have: the words stay a text block, and the import says what was lost.
for (const preset of ['textInflate', 'textSlantUp', 'textChevron']) {
  const {slide, diagnostics} = await read(box({effect: warp(preset)}));
  assert.equal(slide.shapes, undefined);
  assert.match(JSON.stringify(slide.blocks), /Launch day/);
  assert.deepEqual(dropped(diagnostics), [`text effect ${preset}`]);
}
// An ordinary text box is a text block, without a report.
{
  const {slide, diagnostics} = await read(box({}));
  assert.equal(slide.shapes, undefined);
  assert.deepEqual(dropped(diagnostics), []);
}
// A placeholder stays content: its direction is reported.
{
  const {slide, diagnostics} = await read(xml => xml.replace(/(<p:ph [^>]*>(?:(?!<\/p:sp>)[\s\S])*?<a:bodyPr\b)([^>]*?)(\/?>)/, (_, before, attributes, end) => `${before}${attributes.replace(/ vert="[^"]*"/, '')} vert="eaVert"${end}`));
  assert.equal(slide.title, 'Title');
  assert.ok(diagnostics.some(item => item.code === 'shape-property-dropped' && item.property === 'text direction'), JSON.stringify(diagnostics));
}
for (const [attribute, key] of [[' u="wavy"', 'underline'], [' u="dbl"', 'underline'], [' u="dottedHeavy"', 'underline'], [' u="words"', 'underline'], [' strike="dblStrike"', 'strikethrough']]) {
  const {slide, diagnostics} = await read(box({run: attribute}));
  assert.match(JSON.stringify(slide.blocks), new RegExp(`"${key}":true`), attribute);
  assert.ok(diagnostics.some(item => item.code === 'unsupported-body-text-style' && /single plain line/.test(item.message)), attribute);
}

const transition = xml => slide => slide.replace(/<p:timing\b[\s\S]*<\/p:timing>|(?=<\/p:sld>)/, xml);
const P14 = 'xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"', MC = 'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"';
for (const [xml, expected, changed] of [
  ['<p:transition><p:fade/></p:transition>', 'fade'],
  ['<p:transition advClick="0" advTm="3000"/>', undefined],
  ['<p:transition><p:cut/></p:transition>', undefined],
  ['<p:transition><p:cut thruBlk="1"/></p:transition>', undefined, 'cut'],
  ['<p:transition><p:split orient="vert"/></p:transition>', undefined, 'split'],
  ['<p:transition><p:dissolve/></p:transition>', undefined, 'dissolve'],
  // PowerPoint's newer transitions name an older one for programs that lack them.
  [`<mc:AlternateContent ${MC}><mc:Choice ${P14} Requires="p14"><p:transition spd="slow" p14:dur="2000"><p14:vortex dir="r"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>`, 'fade', 'vortex'],
]) {
  const {slide, diagnostics} = await read(transition(xml));
  assert.equal(slide.design?.transition?.type, expected, xml);
  assert.deepEqual(diagnostics.filter(item => item.code === 'slide-transition-changed').map(item => item.transition), changed ? [changed] : [], xml);
  assert.equal(JSON.stringify(slide).includes('changed'), false);
}
console.log('Turned and curved text boxes, line styles and transitions: kept or reported.');
