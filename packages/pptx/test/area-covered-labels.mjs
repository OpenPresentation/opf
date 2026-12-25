// opf#1900: where one area covers part of another, the label stands in the part that shows, at the same height in the preview and in the file.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {toSvg} from '@openpresentation/opf-render';
import {toPptx} from '../dist/index.js';

const rows = [['Jul', 1210, 1150], ['Aug', 1350, 1480], ['Sep', 1520, 700], ['Oct', 1610, 930]];
const deck = {language: 'en-US', slides: [{title: 'Orders', chart: {type: 'area', dataLabels: 'all', data: {columns: ['Month', 'Web', 'Shops'], rows}}}]};
const svg = toSvg(deck, 1), parts = unzipSync(await toPptx(deck)), xml = strFromU8(parts['ppt/charts/chart1.xml']);
const y = text => Number([...svg.matchAll(/<text[^>]* y="([\d.]+)"[^>]*>([^<]*)</g)].find(([, , found]) => found === text)?.[1]);
const frame = Number(/<p:graphicFrame>[\s\S]*?<a:ext cx="\d+" cy="(\d+)"/.exec(strFromU8(parts['ppt/slides/slide1.xml']))[1]) / 9525;
const perUnit = (y('2,000') - y('1,000')) / 1000, zero = y('0');
const points = [...xml.matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map(([series]) => new Map([...series.matchAll(/<c:dLbl><c:idx val="(\d+)"\/>([\s\S]*?)<\/c:dLbl>/g)].map(([, index, body]) => [Number(index), {
  drop: Number(/<c:y val="([-\d.]+)"/.exec(body)?.[1] ?? 0), color: /<a:solidFill><a:\w+Clr val="(\w+)"/.exec(body)?.[1],
}])));
for (const [index, [month, web]] of rows.entries()) {
  const label = web.toLocaleString('en-US'), own = zero + web / 2 * perUnit, file = own + points[0].get(index).drop * frame;
  assert.ok(Math.abs(y(label) - file) < 2, `${month}: the label is at ${y(label).toFixed(1)} in the preview and ${file.toFixed(1)} in the file`);
}
assert.ok(points[0].get(2).drop < -0.05 && points[0].get(3).drop < -0.05, 'the labels rise into the part that shows');
const front = points[1].get(0).color;
assert.deepEqual([0, 1].map(index => points[0].get(index).color), [front, front], 'on the area in front they take the color that reads there');
assert.notEqual(points[0].get(2).color, front);
console.log('area-covered-labels: each value reads on the area behind it');
