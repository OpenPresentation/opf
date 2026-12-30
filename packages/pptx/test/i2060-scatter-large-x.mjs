// opf#2060: only the X axis of a scatter chart groups its thousands, and the chart states no number format.
import assert from 'node:assert/strict';
import {fromPptx, toPptx} from '../dist/index.js';
import {unzipSync, strFromU8} from 'fflate';

const chart = {type: 'scatter', data: {columns: ['Point', 'X', 'Y'], rows: [['1', 500, 2], ['2', 3000, 30], ['3', 12000, 45]]}};
const chartOf = slide => slide.chart ?? slide.blocks.find(block => block.chart).chart;
const bytes = await toPptx({name: 'Scatter', slides: [{title: 'Income', chart}]}, {provenance: false});
const part = strFromU8(unzipSync(new Uint8Array(bytes))['ppt/charts/chart1.xml']);
const codes = [...part.matchAll(/<c:valAx>[\s\S]*?<c:numFmt formatCode="([^"]*)"/g)].map(match => match[1]);
assert.deepEqual(codes, ['#,##0', 'General'], 'the X axis groups its thousands, the Y axis has no format');
assert.deepEqual(chartOf((await fromPptx(bytes)).slides[0]).data.rows, chart.data.rows);
console.log('Scatter: large X values beside small Y values export and read back.');
