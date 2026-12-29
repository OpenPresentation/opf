// OPF 0.40 (opf#1955): the preview draws a radial bar chart: a ring per category over three quarters of a turn, filled up to its value.
import assert from 'node:assert/strict';
import {composeSlide} from '@openpresentation/opf/composition';
import {toSvg} from '../dist/index.js';

const RED = '#AA0000', data = {columns: ['Team', {name: 'Trained', format: '0%'}], rows: [['Support', 1], ['Sales', 0.5], ['Product', 0], ['Finance', null]]};
const draw = chart => toSvg({name: 'T', language: 'en', slides: [{title: 'Who is trained', chart: {type: 'radial-bar', data, colors: [RED], ...chart}}]}, 1, {trace: true});
const bands = svg => [...svg.matchAll(/<path\b[^>]*data-opf-path="slides\.0\.chart\.data\.rows\.(\d)\.1"[^>]*>|<path\b(?=[^>]*rows\.(\d)\.1)[^>]*>/g)].map(match => ({row: Number(match[1] ?? match[2]), fill: /\bfill="([^"]*)"/.exec(match[0])[1], d: /\bd="([^"]*)"/.exec(match[0])[1]}));
const texts = svg => [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(([, text]) => text.replace(/<[^>]+>/g, '').trim());
const angle = ({d}, cx, cy) => { const [, x, y] = /A [\d.]+ [\d.]+ 0 [01] 1 ([\d.-]+) ([\d.-]+)/.exec(d).map(Number); return ((Math.atan2(x - cx, cy - y) / Math.PI / 2) + 1) % 1; };

const plain = bands(draw({})), full = plain.find(({row}) => row === 0), half = plain.find(({row, fill}) => row === 1 && fill === RED);
// A full value takes the whole three quarters: no gray after it. Zero and a gap draw the gray ring alone.
assert.deepEqual(plain.map(({row, fill}) => [row, fill === RED]), [[0, true], [1, false], [1, true], [2, false], [3, false]]);
const [, x0, y0, r] = /M ([\d.-]+) ([\d.-]+) A ([\d.]+)/.exec(full.d).map(Number);
assert.ok(Math.abs(angle(full, x0, y0 + r) - 0.75) < 0.001);
assert.ok(Math.abs(angle(half, x0, y0 + r) - 0.375) < 0.001);
assert.ok(Number(/A ([\d.]+)/.exec(half.d)[1]) < r, 'the second category is inside the first');

const labels = texts(draw({}));
for (const label of ['Support', 'Sales', 'Product']) assert.ok(labels.some(text => text.startsWith(label) && text.endsWith('%')), label);
assert.ok(labels.includes('Finance'));
assert.ok(!texts(draw({dataLabels: 'none'})).some(text => text.includes('%')));

// A highlight mutes the other rings and sets its label bold; one color per category as on a bar chart.
const lit = draw({highlight: {categories: ['Sales']}});
assert.match(lit, /<text\b[^>]*font-weight="700"[^>]*>(?:<[^>]+>)*Sales/);
assert.notEqual(bands(lit).find(({row}) => row === 0).fill, bands(lit).filter(({row}) => row === 1).at(-1).fill);
assert.equal(bands(draw({colorBy: 'category', colors: [RED, '#00AA00']})).at(2).fill, '#00AA00');
// Many rings: the names stay at the size core gave them, below the slide's minimum, as the PowerPoint file has them.
const teams = {columns: ['Team', 'Trained'], rows: Array.from({length: 10}, (_, i) => [`Team ${i}`, 95 - i * 7])};
const sizes = [...draw({data: teams}).matchAll(/<text\b[^>]*font-size="([\d.]+)"[^>]*>(?:<[^>]+>)*Team/g)].map(match => Number(match[1]));
const planned = composeSlide({title: 'Who is trained', chart: {type: 'radial-bar', data: teams}}).items.find(item => item.chart?.layer?.radialBars).chart.layer.radialBars.fontSize;
assert.equal(sizes.length, 10);
assert.ok(planned < 16 && sizes.every(size => Math.abs(size - planned) < 0.5), `${sizes[0]} is drawn, ${planned} planned`);
console.log('Radial bar chart passed: rings, angles, gaps, labels, highlight and colors.');
