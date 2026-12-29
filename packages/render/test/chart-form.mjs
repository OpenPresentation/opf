// OPF 0.40 (opf#1953): the preview draws a chart's bar width, rounded ends, stacked combo columns, slice form and label look.
import assert from 'node:assert/strict';
import {toSvg} from '../dist/index.js';

const RED = '#AA0000', shares = {columns: ['Product', 'Share'], rows: [['Cloud', 50], ['Devices', 25], ['Other', -25]]}, two = {columns: ['Q', 'A', 'B'], rows: [['Q1', 40, 20], ['Q2', 30, 30]]};
const draw = chart => toSvg({name: 'T', language: 'en', slides: [{title: 'A', chart: {colors: [RED, '#00AA00', '#0000AA'], ...chart}}]}, 1, {trace: true});
const marks = (svg, tag, fill = RED) => [...svg.matchAll(new RegExp(`<${tag}\\b[^>]*fill="${fill}"[^>]*>`, 'g'))].map(match => match[0]).filter(mark => /data\.rows/.test(mark));
const at = (mark, name) => Number(new RegExp(`\\b${name}="([\\d.-]+)"`).exec(mark)[1]);

// Width: two thirds of what the default gives, and the bars keep their middle.
const plain = marks(draw({type: 'column', data: two}), 'rect'), slim = marks(draw({type: 'column', data: two, bars: {width: 0.5}}), 'rect');
assert.equal(plain.length, 2);
assert.ok(Math.abs(at(slim[0], 'width') / at(plain[0], 'width') - 0.5 / (2 / 2.8)) < 0.01);
assert.ok(Math.abs(at(plain[0], 'x') + at(plain[0], 'width') - at(slim[0], 'x') - at(slim[0], 'width')) < 0.05, 'the pair stays centered');

// Rounded ends: a path with two arcs, at the top of a column above zero and at the foot of one below it, and right or left on a bar.
const columns = marks(draw({type: 'column', data: shares, bars: {radius: 12}}), 'path');
assert.equal(columns.length, 3);
for (const mark of columns) assert.equal(mark.match(/A 12 12/g).length, 2);
const heights = mark => { const [, from, to] = /d="M [\d.]+ ([\d.]+) V ([\d.]+) A/.exec(mark); return Number(to) - Number(from); };
assert.ok(heights(columns[0]) < 0 && heights(columns[2]) > 0, 'up above zero, down below it');
const bars = marks(draw({type: 'bar', data: shares, bars: {radius: 1000}}), 'path');
assert.equal(bars.length, 3);
assert.match(bars[0], /d="M ([\d.]+) [\d.]+ H/);
assert.equal(marks(draw({type: 'stacked-column', data: two, bars: {radius: 12}}), 'path').length, 0, 'a stacked bar stays square');

// A combo's columns on one another: the same place across, one above the other.
const combo = draw({type: 'combo', data: {columns: ['Q', 'A', 'B', 'Line'], rows: [['Q1', 40, 20, 10], ['Q2', 30, 30, 20]]}, bars: {arrange: 'stacked'}});
const [low] = marks(combo, 'rect'), [high] = marks(combo, 'rect', '#00AA00');
assert.equal(at(low, 'x'), at(high, 'x'));
assert.ok(Math.abs(at(high, 'y') + at(high, 'height') - at(low, 'y')) < 0.05);

// Slices: the hole, the first slice's start and a slice pulled out.
const ring = slices => marks(draw({type: 'doughnut', data: shares, legend: 'right', ...(slices ? {slices} : {})}), 'path')[0];
const radii = mark => [...new Set([...mark.matchAll(/A ([\d.]+) /g)].map(match => Number(match[1])))].sort((a, b) => b - a);
const [outer, inner] = radii(ring());
assert.ok(Math.abs(inner / outer - 0.5) < 0.01);
const [wide, hole] = radii(ring({hole: 0.8}));
assert.ok(Math.abs(hole / wide - 0.8) < 0.01 && Math.abs(wide - outer) < 0.05);
const start = mark => /d="M ([\d.]+) ([\d.]+)/.exec(mark).slice(1).map(Number);
const [x0, y0] = start(ring()), [x90, y90] = start(ring({startAngle: 90}));
assert.ok(Math.abs(x90 - x0 - outer) < 0.1 && Math.abs(y90 - y0 - outer) < 0.1, 'a quarter turn clockwise');
assert.ok(Math.abs(radii(ring({pulled: ['Cloud']}))[0] - outer / 1.12) < 0.05, 'the ring shrinks to keep the pulled slice in its place');

// Labels: their size, color and box, and around the ring.
const labeled = draw({type: 'column', data: two, dataLabels: {fontSize: 30, color: '#123456', chip: '#FFEE00'}});
assert.equal(marks(labeled, 'rect', '#FFEE00').length, 4);
assert.ok(labeled.match(/fill="#123456"/g).length >= 4);
assert.match(labeled, /font-size="40"/, '30 points are 40 pixels');
const sides = position => { const svg = draw({type: 'doughnut', data: shares, legend: 'none', dataLabels: {position, chip: '#FFEE00'}}); return [marks(svg, 'rect', '#FFEE00').map(mark => at(mark, 'x')), radii(marks(svg, 'path')[0])[0]]; };
const [[within], full] = sides('center'), [[around], smaller] = sides('outside-end');
assert.ok(around > within && smaller < full);
