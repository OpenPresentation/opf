// FR-20 with FR-14: a chart on a block's own surface is measured against that surface, not the card neutral.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { validate } from '../dist/index.js';

const chart = (colors, colorContrast) => ({
	type: 'column',
	alt: 'Seedlings per greenhouse.',
	data: { columns: ['Greenhouse', 'Seedlings'], rows: [['North', 42], ['South', 35], ['East', 51], ['West', 28]] },
	colors,
	colorBy: 'category',
	...(colorContrast ? { colorContrast } : {}),
});
const deck = (colors, colorContrast) => ({
	name: 'Surface',
	language: 'en-US',
	design: { variant: 'light1' },
	slides: [{ title: 'T', blocks: [{ surface: { preset: 'card', fill: 'dark1', variant: 'dark1', padding: 24 }, chart: chart(colors, colorContrast) }] }],
});
const found = (doc) => validate(doc, { only: ['chart-color-contrast'] }).findings;

describe('chart colors on an FR-14 block surface', () => {
	test('pastels on a dark card pass: measured against the dark surface, not the light card neutral', () => {
		assert.deepEqual(found(deck(['#F4C2C2', '#C9E4CA', '#C6D8F0', '#F6E3B4'])), []);
	});
	test('colors next to the dark card fill are reported against that fill', () => {
		const near = found(deck(['#333E46', '#3B464E', '#434E56', '#4B565E']));
		assert.equal(near.length, 4);
		for (const entry of near) assert.doesNotMatch(entry.message, /#ECE6DA/);
		assert.match(near[0].message, /#29343C/);
	});
	test('the same colors under colorContrast "adjust" on the one dark surface are not reported: the engines shade them to 3:1 against its solid fill', () => {
		assert.deepEqual(found(deck(['#333E46', '#3B464E', '#434E56', '#4B565E'], 'adjust')), []);
	});
});
