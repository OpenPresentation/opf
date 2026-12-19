// FR-20 (owner, 2026-12-19): chart colors on gradient and picture surfaces. Under colorContrast: adjust the engines shade an authored color
// against every color the chart stands on and leave it as written on a picture they cannot measure; the validator measures the drawn color,
// reports a chart on a picture once as not measurable (information), and checks the chart's own text against its backdrop.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { chartColorForBackdrop, chartColorForFill, chartHighlightColors, chartPaletteForFill, colorContrast } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const LIGHT = '#F8F5EF';
const DARK = '#29343C';
const PASTELS = ['#FDE68A', '#FBCFE8'];
const PICTURE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const gradient = (from, to) => ({ fill: { gradient: { type: 'linear', angle: 0, stops: [{ color: from, position: 0 }, { color: to, position: 1 }] } } });
const deck = (surface, chart = {}) => ({
	name: 'Backdrop',
	language: 'en-US',
	design: { variant: 'light1' },
	slides: [{ title: 'Orders', blocks: [{ surface: { ...surface, padding: 24 }, chart: { type: 'column', alt: 'Orders by channel.', data: { columns: ['Month', 'Shop', 'Web'], rows: [['Jan', 42, 31], ['Feb', 47, 36]] }, colors: PASTELS, ...chart } }] }],
});
const found = (document, rule = 'chart-color-contrast') => validate(document, { only: [rule] }).findings;

describe('FR-20: the shade under adjust holds on every color of the backdrop', () => {
	test('a pale bar on a light-to-dark gradient reaches 3:1 on both halves', () => {
		for (const color of PASTELS) {
			const shaded = chartColorForBackdrop([LIGHT, DARK], color);
			assert.ok(colorContrast(shaded, LIGHT) >= 3 && colorContrast(shaded, DARK) >= 3, `${color} -> ${shaded}`);
			// The single-color shade (against the stop the text reads worst on) does not: the defect this replaces.
			assert.ok(colorContrast(chartColorForFill(DARK, color), LIGHT) < 3);
		}
		const palette = chartPaletteForFill(DARK, PASTELS, { legible: [false, false], backdrop: [LIGHT, DARK] });
		assert.deepEqual(palette, PASTELS.map((color) => chartColorForBackdrop([LIGHT, DARK], color)));
	});
	test('where no shade reaches 3:1 on every color, the shade whose weakest contrast is highest', () => {
		const shaded = chartColorForBackdrop(['#AAAAAA', '#555555'], '#FDE68A');
		const weakest = (color) => Math.min(colorContrast(color, '#AAAAAA'), colorContrast(color, '#555555'));
		assert.ok(weakest(shaded) < 3);
		for (const other of ['#FDE68A', '#000000', '#FFFFFF', '#BBBBBB', '#AAAAAA']) assert.ok(weakest(shaded) >= weakest(other) - 0.02, `${shaded} beats ${other}`);
	});
	test('with one backdrop color it is the single-fill shade, and a backdrop of the fill alone changes nothing', () => {
		for (const [fill, color] of [['#FFFFFF', '#F4C2C2'], ['#29343C', '#333E46'], ['#011842', '#7B241C']]) assert.equal(chartColorForBackdrop([fill], color), chartColorForFill(fill, color));
		assert.deepEqual(chartPaletteForFill('#FFFFFF', ['#F4C2C2', '#4472C4'], { legible: [false, true], backdrop: ['#FFFFFF'] }), chartPaletteForFill('#FFFFFF', ['#F4C2C2', '#4472C4'], { legible: [false, true] }));
	});
	test('on a backdrop that cannot be measured adjust leaves the color as written, highlight color included', () => {
		assert.deepEqual(chartPaletteForFill(LIGHT, PASTELS, { legible: [false, false], backdrop: 'unmeasurable' }), PASTELS);
		assert.equal(chartHighlightColors(LIGHT, '#046B56', DARK, { color: '#FDE68A', adjust: true, backdrop: 'unmeasurable' }).accent, '#FDE68A');
		const accent = chartHighlightColors(DARK, '#046B56', LIGHT, { color: '#FDE68A', adjust: true, backdrop: [LIGHT, DARK] }).accent;
		assert.equal(accent, chartColorForBackdrop([LIGHT, DARK], '#FDE68A'));
	});
});

describe('FR-20: opf/chart-color-contrast', () => {
	test('is information', () => {
		const findings = found(deck(gradient(LIGHT, DARK)));
		assert.equal(findings.length, 2);
		for (const finding of findings) assert.equal(finding.severity, 'info');
	});
	test('a chart on a picture without a whole-frame scrim gets one finding that its colors cannot be checked', () => {
		for (const chart of [{}, { colorContrast: 'adjust' }]) {
			const findings = found(deck({ image: { src: PICTURE, alt: 'A picture' } }, chart));
			assert.equal(findings.length, 1);
			assert.equal(findings[0].path, '/slides/0/blocks/0/chart');
			assert.equal(findings[0].severity, 'info');
			assert.match(findings[0].message, /cannot be checked/);
			assert.equal(findings[0].measured.contrast, null);
			if (chart.colorContrast) assert.match(findings[0].message, /draws them as written/);
		}
		// A whole-frame scrim makes it measurable again: the colors are judged against the scrim over white and over black.
		const scrimmed = found(deck({ image: { src: PICTURE, alt: 'A picture' }, overlay: { color: 'dark1', opacity: 0.6 } }));
		assert.ok(scrimmed.every((finding) => !/cannot be checked/.test(finding.message)));
	});
	test('no false report under adjust: the drawn color passes on every stop', () => {
		assert.deepEqual(found(deck(gradient(LIGHT, DARK), { colorContrast: 'adjust' })), []);
		assert.deepEqual(found(deck(gradient(LIGHT, '#ECE6DA'), { colorContrast: 'adjust' })), []);
		assert.deepEqual(found(deck(gradient(LIGHT, DARK), { colors: ['#2F3B45', '#3A4650'], colorContrast: 'adjust' })), []);
	});
	test('under adjust the drawn color is reported where it is still under 3:1, with its ratio', () => {
		const findings = found(deck(gradient('#AAAAAA', '#555555'), { colors: ['#FDE68A'], colorContrast: 'adjust' }));
		assert.equal(findings.length, 1);
		const drawn = chartColorForBackdrop(['#AAAAAA', '#555555'], '#FDE68A');
		assert.equal(findings[0].measured.drawn, drawn);
		assert.match(findings[0].message, new RegExp(`is drawn as ${drawn}, shaded from the written color`));
		assert.match(findings[0].message, /no one shade reaches 3:1/);
		assert.equal(findings[0].measured.contrast, Math.round(Math.min(colorContrast(drawn, '#AAAAAA'), colorContrast(drawn, '#555555')) * 100) / 100);
	});
});

describe('FR-20: chart text is checked against the chart backdrop', () => {
	const chartText = (document) => found(document, 'text-contrast').filter((finding) => /^Chart /.test(finding.message));
	test('axis and legend text on a dark card it cannot read on everywhere is reported', () => {
		// A card from black to mid gray: the engines choose the chart text for the stop the card's text reads worst on (the gray, where black
		// text reads), and black text vanishes on the black half.
		const findings = chartText(deck(gradient('#000000', '#777777')));
		assert.equal(findings.length, 1);
		assert.equal(findings[0].path, '/slides/0/blocks/0/chart');
		assert.equal(findings[0].severity, 'warning');
		assert.ok(findings[0].measured.ratio < 4.5);
		assert.match(findings[0].message, /axis labels, axis titles and legend/);
	});
	test('a solid dark card is not reported: the engines pick readable chart text for it', () => {
		assert.deepEqual(chartText(deck({ fill: 'dark1', variant: 'dark1' })), []);
		assert.deepEqual(chartText(deck(gradient(LIGHT, '#ECE6DA'))), []);
	});
	test('data labels outside the marks are checked too, labels inside are not', () => {
		// The data labels outside are drawn in the same black as the axis text here, so they are counted on the one finding (as opf/text-contrast
		// aggregates the theme's text color on a slide).
		const outside = chartText(deck(gradient('#000000', '#777777'), { dataLabels: { position: 'outside-end' } }));
		assert.deepEqual(outside.map((finding) => finding.path), ['/slides/0/blocks/0/chart']);
		assert.equal(outside[0].measured.alsoAffected, 1);
		const inside = chartText(deck(gradient('#000000', '#777777'), { dataLabels: { position: 'center' } }));
		assert.deepEqual(inside.map((finding) => finding.path), ['/slides/0/blocks/0/chart']);
		assert.equal(inside[0].measured.alsoAffected, undefined);
	});
});
