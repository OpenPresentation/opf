// DD-26: opf/text-contrast judges text on a back-layer panel against the panel, composites transparent fills, judges the colored runs of
// a block's or a slide's `text`, and samples the numerals of step badges.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { validate } from '../dist/index.js';

const WHITE = { background: '#FFFFFF' };
const DARK = '#101828';
const contrast = (deck) => validate(deck, { only: ['text-contrast'] }).findings.filter((f) => f.ruleId === 'opf/text-contrast');
const panel = ({ fill = DARK, opacity, ...extra } = {}) => ({ shape: { name: 'rectangle', fill, ...(opacity === undefined ? {} : { opacity }) }, layer: 'back', x: 0, y: 0, width: 1, height: 1, ...extra });
const deckOf = (slide) => ({ design: { ...WHITE }, slides: [slide] });

describe('DD-26 back-layer panels are backdrops', () => {
	test('a light run on a dark back panel passes (no false warning)', () => {
		const findings = contrast(deckOf({ title: 'Panel', shapes: [panel()], blocks: [{ text: [{ text: 'Light on dark', color: '#FFFFFF' }] }] }));
		assert.deepEqual(findings.filter((f) => f.path.includes('/blocks/0/')), [], JSON.stringify(findings));
	});

	test('dark default text on the same panel warns against the panel color', () => {
		const findings = contrast(deckOf({ title: 'Panel', shapes: [panel()], blocks: [{ text: 'Dark on dark' }] }));
		// The title and the block text share the problem: one finding with the other counted in it.
		const hit = findings.find((f) => f.measured?.backgroundColor === DARK.toUpperCase());
		assert.ok(hit && hit.measured.alsoAffected >= 1, JSON.stringify(findings));
	});

	test('a panel that only overlaps the text reports the worse of the two colors', () => {
		// The left half is dark, the rest is the white slide: a mid gray run reads on neither side alone as well as on the worse one.
		const deck = deckOf({ title: 'Edge', shapes: [panel({ width: 0.5 })], blocks: [{ text: [{ text: 'A long line of text that runs across the middle of the slide from the left edge to the right edge of the page', color: '#222222' }] }] });
		const hit = contrast(deck).find((f) => f.path === '/slides/0/blocks/0/text/0/color');
		assert.ok(hit, 'the worse backdrop counts');
	});

	test('a panel whose fill cannot be read (a picture, an unresolvable color) reports nothing', () => {
		// OPF's ShapeFill has no picture today; the check treats any fill it cannot resolve as one: the backdrop is unknown, so no finding.
		const findings = contrast(deckOf({ title: 'Photo', shapes: [panel({ fill: 'var:missing' })], blocks: [{ text: [{ text: 'Over a picture', color: '#FFFFFF' }] }] }));
		assert.deepEqual(findings.filter((f) => f.path.includes('/blocks/0/')), [], JSON.stringify(findings));
	});

	test('a gradient panel gives its stop colors', () => {
		const gradient = { gradient: { type: 'linear', angle: 0, stops: [{ position: 0, color: DARK }, { position: 1, color: '#FFFFFF' }] } };
		const findings = contrast(deckOf({ title: 'Gradient', shapes: [panel({ fill: gradient })], blocks: [{ text: [{ text: 'Mid', color: '#FFFFFF' }] }] }));
		assert.ok(findings.some((f) => f.path === '/slides/0/blocks/0/text/0/color'), 'white text fails on the white stop');
	});

	test('a front-layer shape is not a backdrop', () => {
		const findings = contrast(deckOf({ title: 'Front', shapes: [panel({ layer: 'front' })], blocks: [{ text: [{ text: 'White on white', color: '#FFFFFF' }] }] }));
		assert.ok(findings.some((f) => f.path === '/slides/0/blocks/0/text/0/color'), JSON.stringify(findings));
	});

	test('a transparent fill composites over the slide, never judged as opaque', () => {
		// 10% of the dark color over white is a light gray: dark text reads on it, white text does not.
		// Judged as an opaque black panel, #444444 would fail (2.1:1); over the white it composites to #E6E6E6 (7.9:1).
		const light = contrast(deckOf({ title: 'Alpha', shapes: [panel({ fill: '#0000001A' })], blocks: [{ text: [{ text: 'Dark text', color: '#444444' }] }] }));
		assert.deepEqual(light.filter((f) => f.path.includes('/blocks/0/')), [], JSON.stringify(light));
		const white = contrast(deckOf({ title: 'Alpha', shapes: [panel({ fill: `${DARK}1A` })], blocks: [{ text: [{ text: 'White text', color: '#FFFFFF' }] }] }));
		assert.ok(white.some((f) => f.path === '/slides/0/blocks/0/text/0/color'), JSON.stringify(white));
		const opacity = contrast(deckOf({ title: 'Opacity', shapes: [panel({ fill: '#000000', opacity: 0.1 })], blocks: [{ text: [{ text: 'Dark text', color: '#444444' }] }] }));
		assert.deepEqual(opacity.filter((f) => f.path.includes('/blocks/0/')), [], JSON.stringify(opacity));
	});
});

describe('DD-26 colored runs of text', () => {
	test('a run in the exact ground color inside a block reports 1.00:1', () => {
		const hit = contrast(deckOf({ title: 'Ground', blocks: [{ text: [{ text: 'Invisible', color: '#FFFFFF' }] }] })).find((f) => f.path === '/slides/0/blocks/0/text/0/color');
		assert.ok(hit);
		assert.match(hit.message, /1\.00:1/);
	});

	test('a run in the exact ground color inside the slide text reports 1.00:1', () => {
		const hit = contrast(deckOf({ title: 'Ground', text: [{ text: 'Invisible', color: '#FFFFFF' }] })).find((f) => f.path === '/slides/0/text/0/color');
		assert.ok(hit);
		assert.match(hit.message, /1\.00:1/);
	});
});

describe('DD-26 badge numerals', () => {
	test('the numerals of a step sequence are sampled on the primary', () => {
		// A primary and both candidate numeral colors within a hair of each other: the numeral cannot read, whatever the check picks.
		const scheme = { dark1: '#777777', light1: '#7F7F7F', dark2: '#777777', light2: '#7F7F7F', accent1: '#808080' };
		const deck = { design: { colorScheme: scheme }, slides: [{ title: 'Plan', layout: 'process', blocks: [{ text: 'Gather' }, { text: 'Decide' }, { text: 'Ship' }] }] };
		const findings = contrast(deck);
		assert.ok(findings.some((f) => f.message.startsWith('Step number')), JSON.stringify(findings));
		const plain = contrast({ slides: deck.slides });
		assert.deepEqual(plain.filter((f) => f.message.startsWith('Step number')), [], 'the default scheme reads');
	});
});
