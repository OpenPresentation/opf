// opf#1563: the box of a combo chart's side legend holds PowerPoint's keys. They are 26 px wide at every text size there (a column chart's are
// about 11), and an entry needs 1.0115 x its name and 36 px. In the narrower box "Revenue" was broken and "Margin" left out.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {textWidthMeasurer, resolveTextStyle} from '@openpresentation/opf/composition';
import {toPptx} from '../dist/index.js';

const data = {columns: ['Product', 'Revenue', 'Margin'], rows: [['Cranes', 140, 9], ['Software', 220, 12], ['Leasing', 60, 8]]};
const longer = {...data, columns: ['Product', 'Revenue before tax', 'Margin']};
const slides = ['left', 'right'].flatMap(legend => [data, longer].flatMap(table => [
  {title: 'Orders', chart: {type: 'combo', data: table, legend}},
  {title: 'Orders', blocks: [{chart: {type: 'combo', data: table, legend}}, {text: 'A line of text beside the chart.'}]},
]));
for (const fontScheme of ['aptos', 'roboto']) {
  const parts = unzipSync(await toPptx({language: 'en-US', design: {fontScheme}, slides}));
  for (const [index, slide] of slides.entries()) {
    const chart = slide.chart ?? slide.blocks[0].chart, xml = strFromU8(parts[`ppt/charts/chart${index + 1}.xml`]);
    const [cx] = /<p:graphicFrame>[\s\S]*?<a:ext cx="(\d+)"/.exec(strFromU8(parts[`ppt/slides/slide${index + 1}.xml`])).slice(1).map(Number);
    const legend = /<c:legend>[\s\S]*?<\/c:legend>/.exec(xml)[0], [x, w] = ['x', 'w'].map(key => Number(new RegExp(`<c:${key} val="([\\d.]+)"`).exec(legend)[1]));
    const size = Number(/ sz="(\d+)"/.exec(legend)[1]) / 75, family = /<a:latin typeface="([^"]+)"/.exec(legend)?.[1] ?? 'Roboto';
    const measure = textWidthMeasurer(resolveTextStyle({fontFamily: family.startsWith('+') ? 'Roboto' : family, fontWeight: 400, italic: false}));
    const needed = 1.0115 * measure(chart.data.columns[1], size) + 36, label = `${fontScheme}, legend ${chart.legend}, chart ${index + 1}`;
    assert.ok(w * cx / 9525 >= needed - .1, `${label}: ${(w * cx / 9525).toFixed(1)} px for an entry of ${needed.toFixed(1)}`);
    assert.ok(x >= 0 && x + w <= 1.0001, `${label}: the box is inside the chart`);
  }
}
console.log('combo-side-legend: the legend box holds every name beside PowerPoint\'s keys');
