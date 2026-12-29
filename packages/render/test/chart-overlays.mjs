// OPF 0.40 (opf#1955): the preview draws the lines and names of `quadrants` under the points, and the brackets of `comparisons` over the marks.
import assert from 'node:assert/strict';
import {toSvg} from '../dist/index.js';

const draw = chart => toSvg({name: 'T', language: 'en', slides: [{title: 'A', chart}]}, 1, {trace: true});
const marks = (svg, path) => [...svg.matchAll(/<(line|polyline|path|rect|circle|text)\b[^>]*>/g)].filter(match => match[0].includes(`"slides.0.chart.${path}"`)).map(match => match[1]);
const ideas = {columns: ['Effort', 'Value'], rows: [[24, 78], [72, 88], [18, 34], [62, 22]]}, years = {columns: ['Year', 'Revenue'], rows: [['2022', 32], ['2023', 38], ['2025', 52]]};

const four = draw({type: 'scatter', data: ideas, quadrants: {names: ['Quick wins', 'Big bets', 'Fill-ins', 'Time sinks']}});
assert.deepEqual([marks(four, 'quadrants.x'), marks(four, 'quadrants.y')], [['line'], ['line']]);
for (const name of ['Quick wins', 'Big bets', 'Fill-ins', 'Time sinks']) assert.ok(four.includes(name), name);
assert.ok(four.indexOf('chart.quadrants.x') < four.indexOf('<circle'), 'the points stand over the lines');
const zero = draw({type: 'scatter', data: {columns: ['X', 'Y'], rows: [[10, -4], [22, 6], [48, 3]]}, quadrants: {y: 0}});
assert.ok(zero.lastIndexOf('<line') < zero.indexOf('chart.quadrants.y') + 300 && zero.indexOf('chart.quadrants.y') < zero.indexOf('<circle'), 'no gridline or axis line covers a line at zero');

const grown = draw({type: 'column', data: years, comparisons: [{from: '2022', to: '2025'}]});
assert.deepEqual(marks(grown, 'comparisons.0'), ['polyline', 'path', 'rect'], 'the bracket, its arrow and the pill');
assert.ok(grown.includes('+63%'));
assert.equal(draw({type: 'bar', data: years, comparisons: [{from: '2022', to: '2025'}]}), draw({type: 'bar', data: years}), 'a bar chart draws none');

// A forecast continues a smooth line: both parts are curves of the whole line, and meet in one point with one direction.
const wave = draw({type: 'line', colors: ['#AA0000'], data: {columns: ['Q', 'A'], rows: [['Q1', 10], ['Q2', 14], ['Q3', 40], ['Q4', 44]]}, series: [{name: 'A', curve: 'smooth', forecastFrom: 'Q3'}]});
const parts = [...wave.matchAll(/<path\b[^>]*\bd="(M [^"]* C [^"]*)"[^>]*>/g)].map(match => [match[1], /stroke-dasharray/.test(match[0])]);
assert.deepEqual(parts.map(([, dashed]) => dashed), [false, true]);
const [solid, dashed] = parts.map(([d]) => d.match(/-?[\d.]+/g).map(Number)), meet = solid.slice(-2);
assert.deepEqual(dashed.slice(0, 2), meet);
const slope = (from, to) => (to[1] - from[1]) / (to[0] - from[0]);
assert.ok(Math.abs(slope(solid.slice(-4, -2), meet) - slope(meet, dashed.slice(2, 4))) < 0.01 && Math.abs(slope(meet, dashed.slice(2, 4))) > 0.05, 'no kink, and not a straight line to the turn');
console.log('Chart overlays passed: quadrants under the points, comparisons over the marks, and a smooth line that keeps its curve into a forecast.');
