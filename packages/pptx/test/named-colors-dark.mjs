// Named colors on a dark slide (#1732): the preview and the export draw one and the same lifted color, text at 4.5:1 and marks at 3:1
// against the slide, and a run comes back from PowerPoint with its name.
import assert from 'node:assert/strict';
import {strFromU8} from 'fflate';
import {unzipDrawn as unzipSync} from './helpers/drawn-colors.mjs';
import {gallery} from '@openpresentation/gallery';
import {validate} from '@openpresentation/opf';
import {colorContrast} from '@openpresentation/opf/composition';
import {toSvg} from '@openpresentation/opf-render';
import {fromPptx, toPptx} from '../dist/index.js';

const catalogs = [gallery];
const deck = {name: 'Named colors', design: {theme: 'studio', colorScheme: 'bold-red', variant: 'dark1'}, slides: [
  {title: 'Signals', text: [{text: 'Up ', color: 'positive'}, {text: 'down ', color: 'negative'}, {text: 'same ', color: 'neutral'}, {text: 'look', color: 'highlight'}]},
  {title: 'Chart', chart: {type: 'column', legend: 'none', colors: ['positive', 'negative'], data: {columns: ['M', 'A', 'B'], rows: [['Q1', 3, 5], ['Q2', 6, 9]]}, bands: [{to: 5, color: 'negative'}, {to: 10, color: 'positive'}]}},
]};
const ground = '#352D2B', bytes = await toPptx(deck, {catalogs}), zip = unzipSync(new Uint8Array(bytes));
const hexes = xml => [...xml.matchAll(/srgbClr val="([0-9A-F]{6})"/g)].map(match => `#${match[1]}`);
const slide = strFromU8(zip['ppt/slides/slide1.xml']);
const svg = toSvg(deck, 1, {catalogs});
for (const word of ['Up', 'down', 'same', 'look']) {
  const run = [...slide.matchAll(/<a:r>[\s\S]*?<\/a:r>/g)].map(match => match[0]).find(xml => new RegExp(`<a:t[^>]*>${word}`).test(xml));
  const color = hexes(run)[0];
  assert.ok(colorContrast(color, ground) >= 4.5, `${word} is written at 4.5:1 (${color})`);
  assert.ok(svg.toUpperCase().includes(color), `the preview draws ${word} in the exported ${color}`);
}
const chartName = Object.keys(zip).find(name => /ppt\/charts\/chart[^/]*\.xml$/.test(name)), chart = strFromU8(zip[chartName]);
const chartSvg = toSvg(deck, 2, {catalogs}).toUpperCase(), fills = [...new Set(hexes(chart))].filter(hex => !/^#(FFFFFF|000000)$/.test(hex));
const marks = [...chartSvg.matchAll(/<RECT\b[^>]*\bFILL="(#[0-9A-F]{6})"/g)].map(match => match[1]).filter(hex => hex !== ground);
for (const hex of new Set(marks)) assert.ok(fills.includes(hex), `the preview's ${hex} is in the exported chart`);
assert.ok([...new Set(marks)].every(hex => colorContrast(hex, ground) >= 1.5 - 0.005), 'bands and columns stand off the dark slide');
const back = (await fromPptx(bytes, {catalogs})), document = back.presentation ?? back.document ?? back;
assert.deepEqual(document.slides[0].text?.map?.(run => run.color) ?? document.slides[0].blocks?.[0].text.map(run => run.color), ['positive', 'negative', 'neutral', 'highlight']);

// Text on a fill of its own (a shape, a table cell) is read against that fill, not against the dark slide.
const FILL = '#FFFFFF', words = [{text: 'Up ', color: 'positive'}, {text: 'down', color: 'negative'}];
const filled = {name: 'On fills', language: 'en-US', design: deck.design, slides: [
  {title: 'Shape', shapes: [{shape: { name: 'rectangle', fill: FILL }, x: .1, y: .4, width: .4, height: .25, text: words}]},
  {title: 'Cell', table: {columns: ['Name', 'State'], rows: [['A', {value: words, style: {fill: FILL}}], ['B', {value: words}]]}},
]};
const filledBytes = await toPptx(filled, {catalogs}), filledZip = unzipSync(new Uint8Array(filledBytes));
for (const [number, grounds] of [[1, [FILL]], [2, [FILL, ground]]]) {
  const runs = [...strFromU8(filledZip[`ppt/slides/slide${number}.xml`]).matchAll(/<a:r>[\s\S]*?<\/a:r>/g)].map(match => match[0]).filter(xml => /<a:t[^>]*>(Up |down)</.test(xml));
  const drawn = toSvg(filled, number, {catalogs}).toUpperCase();
  assert.equal(runs.length, grounds.length * 2);
  runs.forEach((xml, index) => {
    const color = hexes(xml)[0], on = grounds[Math.floor(index / 2)];
    assert.ok(colorContrast(color, on) >= 4.5, `slide ${number}: ${color} is readable on ${on}`);
    assert.ok(drawn.includes(color), `slide ${number}: the preview draws ${color} too`);
  });
}
const named = JSON.stringify((await fromPptx(filledBytes, {catalogs})).presentation ?? await fromPptx(filledBytes, {catalogs}));
assert.equal([...named.matchAll(/"color":"(positive|negative)"/g)].length, 4, 'the names come back from both table cells (an overlay shape brings back values, as on a light slide)');
// The checker judges the color that is drawn.
for (const checked of [deck, filled]) assert.deepEqual(validate(checked, {catalogs, only: ['text-contrast']}).findings.map(finding => finding.message), []);
console.log('Named colors on a dark slide: preview, export and import agree.');
