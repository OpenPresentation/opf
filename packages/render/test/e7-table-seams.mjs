// E7: filled table cells that touch draw as one surface. Two abutting cell rectangles at fractional coordinates each
// anti-alias their shared edge, and the ground showed through as a faint light line between two filled cells of one
// column (and between header cells). The preview draws a filled cell with crisp edges, so no light pixel sits between
// two filled cells.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {toPng, toSvg} from '../dist/index.js';
import {resolvePresentation} from './catalog-harness.mjs';

const FILL = [0x1F, 0x4E, 0x79];
const hex = `#${FILL.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
const none = {width: 0};
const filled = (value) => ({value, style: {fill: hex, color: '#FFFFFF', borders: {top: none, right: none, bottom: none, left: none}}});
// Seven rows and an odd column count put the cell edges on fractional pixels.
const deck = {
  slides: [{
    layout: 'table',
    title: 'Release stages by owner',
    blocks: [{table: {
      columns: ['Stage', 'Owner', 'Month'],
      rows: [['Plan', 'Ana', 'May'], ['Build', 'Ben', 'June'], ['Test', 'Cy', 'July'], ['Review', 'Dee', 'August'], ['Ship', 'Eli', 'September'], ['Support', 'Fay', 'October']]
        .map(([stage, ...rest]) => [filled(stage), ...rest]),
    }}],
  }],
};

const svg = toSvg(deck, 1, {trace: true});
const cells = [...svg.matchAll(/<rect\b[^>]*data-opf-path="slides\.0\.blocks\.0\.table\.rows\.(\d+)\.0"[^>]*>/g)]
  .map(([tag, row]) => ({row: Number(row), ...Object.fromEntries(['x', 'y', 'width', 'height'].map((key) => [key, Number(tag.match(new RegExp(`\\s${key}="([^"]*)"`))[1])]))}));
assert.equal(cells.length, 6, 'six filled cells in the first column');
const fractional = cells.slice(1).filter((cell) => Math.abs(cell.y - Math.round(cell.y)) > 0.05);
assert.ok(fractional.length > 0, `some shared edges are fractional: ${cells.map((cell) => cell.y).join(', ')}`);

const {data, info} = await sharp(await toPng(svg)).raw().toBuffer({resolveWithObject: true});
const width = resolvePresentation(deck).slides[0].design.dimensions.width;
assert.equal(info.width, width, 'the raster is one pixel per slide pixel');
const pixel = (x, y) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
const lighter = (rgb) => rgb.some((channel, index) => channel - FILL[index] > 6);

// Every pixel row from the first cell's top to the last cell's bottom, down the middle of the column, is the fill.
const x = Math.round(cells[0].x + cells[0].width / 2);
const top = Math.ceil(cells[0].y), bottom = Math.floor(cells.at(-1).y + cells.at(-1).height) - 1;
const light = [];
for (let y = top; y <= bottom; y++) if (lighter(pixel(x, y))) light.push(`${y}: ${pixel(x, y).join(',')}`);
assert.deepEqual(light, [], `no light pixel between the filled cells at x=${x}`);
// Across a shared edge in particular, a few pixels left of the text column too.
for (const cell of cells.slice(1)) {
  const edge = Math.floor(cell.y);
  for (const at of [Math.round(cell.x + 4), Math.round(cell.x + cell.width - 4)]) {
    for (const y of [edge - 1, edge, edge + 1]) assert.ok(!lighter(pixel(at, y)), `row ${cell.row}: (${at}, ${y}) is ${pixel(at, y).join(',')}`);
  }
}
// The default header row is filled too: no light column between two header cells.
const headers = [...svg.matchAll(/<rect\b[^>]*data-opf-path="slides\.0\.blocks\.0\.table\.columns\.(\d)"[^>]*>/g)]
  .map(([tag]) => ({fill: tag.match(/\sfill="([^"]*)"/)[1], x: Number(tag.match(/\sx="([^"]*)"/)[1]), y: Number(tag.match(/\sy="([^"]*)"/)[1]), width: Number(tag.match(/\swidth="([^"]*)"/)[1])}));
assert.equal(headers.length, 3);
const headerFill = headers[0].fill.match(/^#(..)(..)(..)/).slice(1).map((pair) => Number.parseInt(pair, 16));
const y = Math.round(headers[0].y + 3);
for (const header of headers.slice(1)) {
  for (const at of [Math.floor(header.x) - 1, Math.floor(header.x), Math.floor(header.x) + 1]) {
    const rgb = pixel(at, y);
    assert.ok(rgb.every((channel, index) => Math.abs(channel - headerFill[index]) <= 6), `header edge at x=${header.x}: (${at}, ${y}) is ${rgb.join(',')}, not the header fill`);
  }
}
console.log('E7 table seams: ok');
