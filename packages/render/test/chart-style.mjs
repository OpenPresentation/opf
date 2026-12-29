// OPF 0.40 (opf#1953): the preview draws a chart's gridlines, axis labels, steps, and the line, markers, fill and labels of a single series.
import assert from 'node:assert/strict';
import {toSvg} from '../dist/index.js';

const RED = '#AA0000', GREEN = '#00AA00', two = {columns: ['Q', 'A', 'B'], rows: [['Q1', 40, 20], ['Q2', 30, 35], ['Q3', 55, 30], ['Q4', 60, 45]]};
const draw = chart => toSvg({name: 'T', language: 'en', slides: [{title: 'A', chart: {data: two, colors: [RED, GREEN], ...chart}}]}, 1, {trace: true});
const tags = (svg, tag, ...having) => [...svg.matchAll(new RegExp(`<${tag}\\b[^>]*>`, 'g'))].map(match => match[0]).filter(text => having.every(part => text.includes(part)));
const at = (mark, name) => { const found = new RegExp(`\\b${name}="([^"]+)"`).exec(mark); return found && (Number.isNaN(Number(found[1])) ? found[1] : Number(found[1])); };
const texts = svg => [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(match => match[1].replace(/<[^>]*>/g, ''));

// Gridlines: gone, dashed in their own color and width, and between the categories.
const count = (chart, ...having) => { const svg = draw(chart); return tags(svg, 'line', ...having).length + tags(svg, 'path', ...having).length; };
const look = {color: '#123456', width: 3, dash: 'dash'};
assert.equal(count({type: 'column'}, 'stroke="#123456"'), 0);
const across = count({type: 'column', axes: {value: {gridlines: look}}}, 'stroke="#123456"', 'stroke-dasharray');
assert.ok(across >= 3, `${across} dashed value lines`);
assert.equal(count({type: 'column', axes: {category: {gridlines: look}}}, 'stroke="#123456"', 'stroke-dasharray'), 4, 'one after each category; the axis stands before the first');
const lines = chart => tags(draw(chart), 'line').length;
assert.ok(lines({type: 'column', axes: {value: {gridlines: 'none', labels: {fontSize: 12}}}}) < lines({type: 'column', axes: {value: {labels: {fontSize: 12}}}}));

// Labels: hidden, and in their own size and color.
const has = (chart, label) => texts(draw(chart)).includes(label);
assert.ok(has({type: 'column'}, 'Q2') && !has({type: 'column', axes: {category: {labels: 'none'}}}, 'Q2'));
assert.match(draw({type: 'column', axes: {category: {labels: {fontSize: 21, color: '#654321'}}}}), /<text\b(?=[^>]*font-size="28")(?=[^>]*fill="#654321")[^>]*>[\s\S]{0,80}?Q2/, '21 points are 28 pixels');
// A step of the values.
for (const label of ['0', '20', '40', '60']) assert.ok(has({type: 'line', axes: {value: {step: 20}}}, label), label);
assert.ok(!has({type: 'line', axes: {value: {step: 20}}}, '10'));

// One series: its line, and the other as it was.
const styled = series => ({type: 'line', series: [{name: 'B', ...series}]}), stroked = (svg, color) => tags(svg, 'path', `stroke="${color}"`).concat(tags(svg, 'polyline', `stroke="${color}"`), tags(svg, 'line', `stroke="${color}"`));
const wide = draw(styled({stroke: {width: 8, dash: 'dot', color: '#0000AA'}}));
assert.ok(stroked(wide, '#0000AA').some(mark => at(mark, 'stroke-width') === 8 && /stroke-dasharray/.test(mark)));
assert.equal(stroked(wide, GREEN).length, 0);
assert.ok(stroked(wide, RED).length > 0 && !stroked(wide, RED).some(mark => /stroke-dasharray/.test(mark)));
// Smooth: curves, and still through the same first point.
const smooth = stroked(draw(styled({curve: 'smooth'})), GREEN).filter(mark => / C /.test(at(mark, 'd') ?? ''));
assert.equal(smooth.length, 1);
// A forecast: the line in two parts, the second dashed; a bar becomes an outline.
const forecast = stroked(draw(styled({forecastFrom: 'Q3'})), GREEN);
assert.ok(forecast.some(mark => /stroke-dasharray/.test(mark)) && forecast.some(mark => !/stroke-dasharray/.test(mark)));
const bars = tags(draw({type: 'column', series: [{name: 'B', forecastFrom: 'Q3'}]}), 'rect', 'data.rows', `stroke="${GREEN}"`);
assert.equal(bars.length, 2);
for (const bar of bars) assert.notEqual(at(bar, 'fill'), GREEN);
// Fill, outline and see-through.
assert.equal(tags(draw({type: 'column', series: [{name: 'B', fill: '#0000AA'}]}), 'rect', 'data.rows', 'fill="#0000AA"').length, 4);
assert.equal(tags(draw({type: 'column', series: [{name: 'B', fill: 'none'}]}), 'rect', 'data.rows', `stroke="${GREEN}"`).length, 4);
assert.ok(/(?:fill-)?opacity="0\.4"/.test(draw({type: 'column', series: [{name: 'B', opacity: 0.4}]})));
// Markers: none, a square, a diamond.
const markers = marker => { const svg = draw({...styled(marker ? {marker} : {}), dataLabels: 'none'}); return ['circle', 'rect', 'path', 'polygon'].map(tag => tags(svg, tag, `fill="${GREEN}"`).length); };
assert.notDeepEqual(markers({shape: 'square', size: 12}), markers({shape: 'circle', size: 12}));
assert.ok(markers('none').reduce((sum, value) => sum + value) < markers('circle').reduce((sum, value) => sum + value));
// Labels of this series alone.
const only = draw({type: 'line', data: {columns: ['Q', 'A', 'B'], rows: [['Q1', 41.3, 20.7], ['Q2', 30.1, 35.9]]}, dataLabels: 'none', series: [{name: 'B', dataLabels: {fontSize: 15}}]});
assert.ok(texts(only).includes('35.9') && !texts(only).includes('41.3'));

// A type that takes neither is drawn as before.
assert.equal(draw({type: 'pie', data: {columns: ['P', 'A'], rows: [['x', 1], ['y', 2]]}, axes: {value: {gridlines: 'none'}}, series: [{name: 'A', opacity: 0.2}]}), draw({type: 'pie', data: {columns: ['P', 'A'], rows: [['x', 1], ['y', 2]]}}));
console.log('Chart style passed: gridlines, axis labels, steps, lines, smooth curves, forecasts, fills, markers and labels of one series.');
