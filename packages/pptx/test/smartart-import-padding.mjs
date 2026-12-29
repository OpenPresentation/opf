// A SmartArt layout without an OPF equivalent imports its drawing as overlay shapes.
// One label fits in its shape, the other sits outside and needs its own text box.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';

const entries = unzipSync(await toPptx({slides: [{layout: 'pyramid', title: 'Labels', list: ['Inside', 'Outside', 'More']}]}, {provenance: false}));
const data = 'ppt/diagrams/data1.xml', drawing = 'ppt/diagrams/drawing1.xml', slide = 'ppt/slides/slide1.xml';
entries[data] = strToU8(strFromU8(entries[data]).replace('/layout/pyramid1', '/layout/radial1'));
const box = (x, textX, label) => `<dsp:sp>
  <dsp:nvSpPr><dsp:cNvPr id="0" name=""/><dsp:cNvSpPr/></dsp:nvSpPr>
  <dsp:spPr><a:xfrm><a:off x="${x}" y="0"/><a:ext cx="952500" cy="476250"/></a:xfrm>
    <a:prstGeom prst="rect"/><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></dsp:spPr>
  <dsp:txBody><a:bodyPr lIns="9525" tIns="19050" rIns="28575" bIns="38100"/><a:p><a:r><a:t>${label}</a:t></a:r></a:p></dsp:txBody>
  <dsp:txXfrm><a:off x="${textX}" y="0"/><a:ext cx="904875" cy="476250"/></dsp:txXfrm>
</dsp:sp>`;
entries[drawing] = strToU8(strFromU8(entries[drawing]).replace(/<dsp:spTree>[\s\S]*?<\/dsp:spTree>/,
  `<dsp:spTree>${box(0, 0, 'Inside')}${box(1905000, 2857500, 'Outside')}</dsp:spTree>`));

for (const rtl of [false, true]) {
  if (rtl) entries[slide] = strToU8(strFromU8(entries[slide]).replaceAll('lang="en-US"', 'lang="ar-SA"'));
  const {slides: [{shapes}]} = await fromPptx(zipSync(entries));
  assert.equal(shapes.length, 3);
  const [inside, outside, label] = shapes;
  assert.equal(inside.text, 'Inside');
  assert.equal(outside.text, undefined);
  assert.equal(label.text, 'Outside');
  // The first text rectangle also ends five pixels before the shape's right edge.
  assert.deepEqual(inside.shape.padding, {top: 2, bottom: 4, start: rtl ? 8 : 1, end: rtl ? 1 : 8});
  assert.deepEqual(label.shape.padding, {top: 2, bottom: 4, start: rtl ? 3 : 1, end: rtl ? 1 : 3});
}
