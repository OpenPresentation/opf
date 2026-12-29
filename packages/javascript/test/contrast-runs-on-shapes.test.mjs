// opf#1595: text contrast is judged in the colors that are drawn: a text whose runs all name their own color is not judged in the theme's
// color, and a colored run inside a shape is judged on the shape's fill.
import assert from 'node:assert/strict';
import test from 'node:test';
import { validate } from '../dist/index.js';

const LIGHT = '#FFFFFF', DARK = '#1B2A33', NAVY = '#10203A', TEAL = '#0B5D5E';
const run = (color, text = 'A line of text') => [{ text, color }];
const panel = ({ fill, ...extra }) => ({ shape: { name: 'rectangle', decorative: true, ...(fill === undefined ? {} : { fill }) }, x: 0.02, y: 0.02, width: 0.96, height: 0.96, ...extra });
const paths = (slide) => validate({ language: 'en-US', slides: [{ design: { variant: 'light1' }, ...slide }] }, { only: ['text-contrast'] }).findings.map((finding) => finding.path);

test('light runs on a dark back panel are not judged in the theme text color', () => {
	const shapes = [panel({ layer: 'back', fill: NAVY })];
	assert.deepEqual(paths({ layout: 'text', title: run(LIGHT), text: run(LIGHT), shapes }), []);
	// One run without a color is drawn in the theme's.
	assert.deepEqual(paths({ layout: 'text', title: run(LIGHT), text: [...run(LIGHT), ' and more'], shapes }), ['/slides/0/text']);
	assert.deepEqual(paths({ layout: 'text', title: run(LIGHT), text: run(DARK), shapes }), ['/slides/0/text/0/color']);
});

test('a colored run in a shape is judged on the fill of the shape', () => {
	const overlay = (extra) => paths({ title: 'Shapes', shapes: [panel({ y: 0.3, height: 0.6, ...extra })] });
	assert.deepEqual(overlay({ fill: TEAL, text: run(DARK) }), ['/slides/0/shapes/0/text/0/color']);
	assert.deepEqual(overlay({ fill: TEAL, text: run(LIGHT) }), []);
	assert.deepEqual(overlay({ fill: TEAL, text: 'The engine picks this color' }), []);
	// A clear overlay may lie on anything.
	assert.deepEqual(overlay({ fill: '#00000000', text: run(LIGHT) }), []);
	const block = ({ fill, ...extra }) => paths({ title: 'Shapes', blocks: [{ shape: { name: 'rectangle', fill }, ...extra }] });
	assert.deepEqual(block({ fill: TEAL, text: run(DARK) }), ['/slides/0/blocks/0/text/0/color']);
	assert.deepEqual(block({ fill: TEAL, text: run(LIGHT) }), []);
	assert.deepEqual(block({ fill: '#00000000', text: run(DARK) }), []);
	assert.deepEqual(block({ fill: '#00000000', text: run(LIGHT) }), ['/slides/0/blocks/0/text/0/color']);
});
