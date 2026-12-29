// opf#1895: the value labels at the ends of an area stand inside it, at the same places in the preview and in the PowerPoint file.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {toSvg} from '@openpresentation/opf-render';
import {fromPptx, toPptx} from '../dist/index.js';

const chart = {type: 'area', dataLabels: 'all', data: {columns: ['Month', 'Visits'], rows: [['Jul', 1200], ['Aug', 1350], ['Sep', 1480], ['Oct', null], ['Nov', 1610]]}};
const labelX = (svg, text) => Number([...svg.matchAll(/<text[^>]* x="([\d.]+)"[^>]*>([^<]*)</g)].find(([, , found]) => found.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '') === text)?.[1]);
for (const [language, side] of [['en-US', 1], ['ar', -1]]) {
  const deck = {language, slides: [{title: 'Visits', chart}]};
  const bytes = await toPptx(deck), parts = unzipSync(bytes), xml = strFromU8(parts['ppt/charts/chart1.xml']);
  const points = new Map([...xml.matchAll(/<c:dLbl><c:idx val="(\d+)"\/>([\s\S]*?)<\/c:dLbl>/g)].map(([, index, body]) => [Number(index), {
    x: Number(/<c:x val="([-\d.]+)"/.exec(body)?.[1] ?? 0), color: /<a:solidFill><a:\w+Clr val="(\w+)"/.exec(body)?.[1],
  }]));
  assert.deepEqual([...points.keys()], [0, 2, 4], `${language}: only the ends and the lone value have their own label`);
  assert.ok(points.get(0).x * side > 0.01 && points.get(2).x * side < -0.01, `${language}: the end labels move inside`);
  assert.equal(points.get(4).x, 0, `${language}: the lone value stays on its point`);
  assert.notEqual(points.get(4).color, points.get(0).color, `${language}: the lone value takes the chart's text color`);
  const back = await fromPptx(await toPptx(deck, {provenance: false}));
  const slide = (back.presentation ?? back).slides[0];
  assert.equal((slide.chart ?? slide.blocks.find(block => block.chart).chart).dataLabels, 'all', `${language}: the labels import as before`);

  const svg = toSvg(deck, 1), frame = Number(/<p:graphicFrame>[\s\S]*?<a:ext cx="(\d+)"/.exec(strFromU8(parts['ppt/slides/slide1.xml']))[1]) / 9525;
  const place = text => labelX(svg, text), sep = labelX(svg, 'Sep'), jul = labelX(svg, 'Jul');
  for (const [text, category, index] of [['1,200', jul, 0], ['1,480', sep, 2]]) {
    const preview = place(text) - category, file = points.get(index).x * frame;
    assert.ok(Math.abs(preview - file) < 1.5, `${language}: ${text} moves ${preview.toFixed(1)} px in the preview and ${file.toFixed(1)} px in the file`);
  }
}
console.log('area-end-labels: the first and last value stand inside the area, a lone value in the text color');
