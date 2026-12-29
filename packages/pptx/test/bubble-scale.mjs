// opf#1734: the exported bubble scale makes PowerPoint draw the preview's bubbles. PowerPoint sizes bubbles by the chart frame and not by the
// plot; the rule is core's chartBubbleExportScale, measured in PowerPoint 16.0 build 20625. Its inverse is checked against the circles the
// preview draws, over charts whose plot takes a different share of the frame.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {toSvg} from '@openpresentation/opf-render';
import {toPptx} from '../dist/index.js';

const one = {columns: ['Name', 'Reach', 'Return'], rows: [['Cranes', 10, 20], ['Software', 30, 45], ['Leasing', 50, 30]]};
const sized = {columns: [...one.columns, 'Budget'], rows: one.rows.map((row, index) => [...row, [5, 20, 50][index]])};
const bubble = extra => ({type: 'bubble', data: one, ...extra});
const slides = [
  {title: 'One size', chart: bubble()},
  {title: 'Three sizes', chart: bubble({data: sized})},
  {title: 'Beside text', text: 'A line of text above the chart.', chart: bubble()},
  {title: 'Axis titles', chart: bubble({axes: {category: { title: 'Reach' }, value: { title: 'Return' }}})},
  {title: 'Small charts', blocks: [{chart: bubble()}, {chart: bubble()}, {chart: bubble()}]},
];
const deck = {language: 'en-US', slides}, parts = unzipSync(await toPptx(deck));
let chart = 0;
for (const [index, {title}] of slides.entries()) {
  const drawn = 2 * Math.max(...[...toSvg(deck, index + 1).matchAll(/<circle\b[^>]* r="([\d.]+)"/g)].map(([, r]) => Number(r)));
  for (const [, cx, cy] of strFromU8(parts[`ppt/slides/slide${index + 1}.xml`]).matchAll(/<p:graphicFrame>[\s\S]*?<a:ext cx="(\d+)" cy="(\d+)"/g)) {
    const scale = Number(/<c:bubbleScale val="(\d+)"\/>/.exec(strFromU8(parts[`ppt/charts/chart${++chart}.xml`]))[1]) / 100;
    const powerPoint = scale / (scale + 3.28) * (Math.min(cx, cy) / 9525 - 17);
    assert.ok(Math.abs(powerPoint - drawn) <= 1, `${title}: PowerPoint draws ${powerPoint.toFixed(1)} px, the preview ${drawn.toFixed(1)} px`);
  }
}
assert.equal(chart, 7);
console.log('bubble-scale: PowerPoint draws the bubbles at the size of the preview');
