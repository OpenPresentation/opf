// FR-20 (owner, 2026-12-19): chart colors on gradient and picture surfaces. Under colorContrast: adjust the engines shade an authored color
// against every color the chart stands on and leave it as written on a picture they cannot measure; the validator measures the drawn color,
// reports a chart on a picture once as not measurable (information), and checks the chart's own text against its backdrop.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { chartColorForBackdrop, chartColorForFill, chartHighlightColors, chartPaletteForFill, chartTextColor, colorContrast, slideChartBackdrop, textColorForFill } from '../dist/composition.js';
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
	test('where no shade reaches 3:1 on every color, the color as written (release lead, 2026-12-19: series stay apart)', () => {
		const weakest = (color) => Math.min(colorContrast(color, '#AAAAAA'), colorContrast(color, '#555555'));
		for (const other of ['#000000', '#FFFFFF']) assert.ok(weakest(other) < 3, `no shade holds: ${other}`);
		assert.equal(chartColorForBackdrop(['#AAAAAA', '#555555'], '#FDE68A'), '#FDE68A');
		assert.equal(chartColorForBackdrop(['#AAAAAA', '#555555'], '#2F3B45'), '#2F3B45');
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
	});
	test('under adjust the drawn color is reported where it is still under 3:1, with its ratio', () => {
		const findings = found(deck(gradient('#AAAAAA', '#555555'), { colors: ['#FDE68A'], colorContrast: 'adjust' }));
		assert.equal(findings.length, 1);
		const drawn = chartColorForBackdrop(['#AAAAAA', '#555555'], '#FDE68A');
		assert.equal(drawn, '#FDE68A');
		assert.equal(findings[0].measured.drawn, drawn);
		assert.match(findings[0].message, /is drawn as #FDE68A \(colorContrast: adjust\)/);
		assert.match(findings[0].message, /no one shade reaches 3:1 against every part of the card and keeps the series apart, so it is drawn as written\./);
		assert.equal(findings[0].measured.contrast, Math.round(Math.min(colorContrast(drawn, '#AAAAAA'), colorContrast(drawn, '#555555')) * 100) / 100);
	});
});

describe('FR-20: chart text is checked against the chart backdrop', () => {
	const chartText = (document) => found(document, 'text-contrast').filter((finding) => /^Chart /.test(finding.message));
	test('axis and legend text on a dark card it cannot read on everywhere is reported', () => {
		// A card from black to mid gray: no text color reaches 4.5:1 on both ends (white has 4.48:1 on the gray), so the engines draw the one
		// whose weakest contrast is highest, and it is reported.
		const findings = chartText(deck(gradient('#000000', '#777777')));
		assert.equal(findings.length, 1);
		assert.equal(findings[0].path, '/slides/0/blocks/0/chart');
		assert.equal(findings[0].severity, 'warning');
		assert.ok(findings[0].measured.ratio < 4.5);
		assert.match(findings[0].message, /axis labels, axis titles and legend/);
		assert.equal(findings[0].measured.textColor, chartTextColor('#000000', slideChartBackdrop({ kind: 'gradient', stops: [{ color: '#000000' }, { color: '#777777' }] }), '#000000', '#FFFFFF'));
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

describe('FR-20: chart text reads on every color the chart stands on (release lead, 2026-12-19)', () => {
	const weakest = (color, colors) => Math.min(...colors.map((on) => colorContrast(color, on)));
	test('on one color it is textColorForFill, and an unmeasurable backdrop keeps the choice for the fill', () => {
		for (const [fill, preferred, fallback] of [['#FFFFFF', '#595959', '#1F2328'], ['#29343C', '#A0A6AA', '#F4F4F4'], ['#777777', '#808080', undefined]]) {
			assert.equal(chartTextColor(fill, undefined, preferred, fallback), textColorForFill(fill, preferred, fallback));
			assert.equal(chartTextColor(fill, [fill], preferred, fallback), textColorForFill(fill, preferred, fallback));
			assert.equal(chartTextColor(fill, 'unmeasurable', preferred, fallback), textColorForFill(fill, preferred, fallback));
		}
	});
	test('the first of the neutral, the text color, black and white that reaches 4.5:1 on every color, else the best weakest contrast', () => {
		// A light-to-mid gray gradient: the soft neutral fails on the gray end; the dark text color reaches 4.5:1 on both.
		const colors = slideChartBackdrop({ kind: 'gradient', stops: [{ color: '#FFFFFF', position: 0 }, { color: '#9A9A9A', position: 1 }] });
		assert.ok(colors.includes('#FFFFFF') && colors.includes('#9A9A9A') && colors.length > 2, 'the stops and the blends between them');
		assert.equal(chartTextColor('#FFFFFF', colors, '#595959', '#1F2328'), '#1F2328');
		assert.ok(weakest('#1F2328', colors) >= 4.5);
		assert.ok(textColorForFill('#FFFFFF', '#595959', '#1F2328') === '#595959' && weakest('#595959', colors) < 4.5, 'the single-color choice fails on the gray end');
		// Light to dark: no candidate reaches 4.5:1 on both ends; the best weakest contrast wins.
		const split = [LIGHT, DARK];
		const chosen = chartTextColor(LIGHT, split, '#595959', '#1F2328');
		for (const other of ['#595959', '#1F2328', '#000000', '#FFFFFF']) assert.ok(weakest(chosen, split) >= weakest(other, split));
	});
	test('the slide backdrop: a pattern, a picture with and without a whole-frame overlay', () => {
		assert.deepEqual(slideChartBackdrop({ kind: 'pattern', colors: ['#ffffff', '#1A3869'] }), ['#FFFFFF', '#1A3869']);
		assert.equal(slideChartBackdrop({ kind: 'picture' }), 'unmeasurable');
		assert.equal(slideChartBackdrop({ kind: 'picture', overlay: { color: '#000000', opacity: 0.5, edge: 'bottom' } }), 'unmeasurable');
		assert.deepEqual(slideChartBackdrop({ kind: 'picture', overlay: { color: '#000000', opacity: 1 } }), ['#000000']);
		assert.equal(slideChartBackdrop({ kind: 'picture', overlay: { color: '#000000', opacity: 0.6 } }).length, 2);
		assert.equal(slideChartBackdrop(undefined), undefined);
	});
	test('a chart on a slide gradient is not reported where a text color reads on every part of it', () => {
		const slideGradient = { name: 'Slide gradient', language: 'en-US', design: { variant: 'light1', background: { type: 'gradient', gradient: { angle: 0, stops: [{ color: '#FFFFFF', position: 0 }, { color: '#9A9A9A', position: 1 }] } } }, slides: [{ title: 'Orders', chart: { type: 'column', alt: 'Orders by channel.', data: { columns: ['Month', 'Shop', 'Web'], rows: [['Jan', 42, 31], ['Feb', 47, 36]] } } }] };
		assert.deepEqual(found(slideGradient, 'text-contrast').filter((finding) => /^Chart /.test(finding.message)), []);
	});
	test('a chart on a picture surface without a whole-frame overlay gets one note that its text cannot be checked', () => {
		const notes = found(deck({ image: { src: PICTURE, alt: 'A picture' } }, { colors: undefined }), 'text-on-image').filter((finding) => /chart's text/.test(finding.message));
		assert.equal(notes.length, 1);
		assert.equal(notes[0].severity, 'info');
		assert.equal(notes[0].path, '/slides/0/blocks/0/chart');
		assert.match(notes[0].message, /cannot be checked/);
	});
});

describe('FR-20: a chart directly on the slide stands on every color of the slide background (schema review H1/M2)', () => {
	const slideDeck = (background, chart = {}) => ({
		name: 'Slide backdrop',
		language: 'en-US',
		design: { variant: 'light1', background },
		slides: [{ title: 'Orders', chart: { type: 'column', alt: 'Orders by channel.', data: { columns: ['Month', 'Shop', 'Web'], rows: [['Jan', 42, 31], ['Feb', 47, 36]] }, colors: PASTELS, ...chart } }],
	});
	const slideGradient = (from, to) => ({ type: 'gradient', gradient: { angle: 0, stops: [{ color: from, position: 0 }, { color: to, position: 1 }] } });
	test('under adjust on a slide gradient the validator measures the shade against every stop and is silent where it holds', () => {
		assert.deepEqual(found(slideDeck(slideGradient(LIGHT, '#ECE6DA'), { colorContrast: 'adjust' })), []);
		const backdrop = slideChartBackdrop({ kind: 'gradient', stops: [{ color: LIGHT, position: 0 }, { color: DARK, position: 1 }] });
		for (const finding of found(slideDeck(slideGradient(LIGHT, DARK), { colorContrast: 'adjust' }))) {
			assert.ok(PASTELS.map((color) => chartColorForBackdrop(backdrop, color)).includes(finding.measured.drawn), `${finding.measured.drawn} is the backdrop shade`);
			assert.doesNotMatch(finding.message, /alone/);
		}
		// As written, the pastels are reported against the light end.
		assert.ok(found(slideDeck(slideGradient(LIGHT, DARK))).length > 0);
	});
	test('on a slide picture without a whole-frame overlay adjust keeps the colors as written, reported once as not measurable', () => {
		for (const chart of [{}, { colorContrast: 'adjust' }]) {
			const findings = found(slideDeck({ type: 'image', src: PICTURE, fit: 'cover' }, chart));
			assert.equal(findings.length, 1);
			assert.match(findings[0].message, /cannot be checked/);
			if (chart.colorContrast) assert.match(findings[0].message, /draws them as written/);
		}
		// A whole-frame overlay makes it measurable: against the overlay over white and over black.
		const scrimmed = found(slideDeck({ type: 'image', src: PICTURE, fit: 'cover', overlay: { color: '#000000', opacity: 0.6 } }, { colorContrast: 'adjust' }));
		assert.ok(scrimmed.every((finding) => !/cannot be checked/.test(finding.message)));
	});
	test('two series on a light-to-dark slide gradient that no shade can fix stay as written and apart, each reported once as info', () => {
		const backdrop = slideChartBackdrop({ kind: 'gradient', stops: [{ color: LIGHT, position: 0 }, { color: DARK, position: 1 }] });
		assert.deepEqual(PASTELS.map((color) => chartColorForBackdrop(backdrop, color)), PASTELS, 'no shade reaches 3:1 on every color: drawn as written');
		const findings = found(slideDeck(slideGradient(LIGHT, DARK), { colorContrast: 'adjust' }));
		assert.equal(findings.length, 2);
		assert.deepEqual(findings.map((finding) => finding.measured.drawn), PASTELS, 'the two series keep their own colors');
		for (const finding of findings) {
			assert.equal(finding.severity, 'info');
			assert.match(finding.message, /no one shade reaches 3:1 against every part of the background under the chart and keeps the series apart, so it is drawn as written\./);
		}
		// Where a shade holds on every color it is still drawn: a mid-tone between two light stops.
		const light = slideChartBackdrop({ kind: 'gradient', stops: [{ color: LIGHT, position: 0 }, { color: '#ECE6DA', position: 1 }] });
		assert.ok(PASTELS.every((color) => chartColorForBackdrop(light, color) !== color));
	});
	test('data labels take the chart-text neutral as a candidate too, so they are never weaker than the axis text', () => {
		const split = [LIGHT, DARK];
		const axis = chartTextColor(LIGHT, split, '#607A8C', '#1F2328');
		const labels = chartTextColor(LIGHT, split, '#1F2328', ['#607A8C']);
		const weakest = (color) => Math.min(...split.map((on) => colorContrast(color, on)));
		assert.ok(weakest(labels) >= weakest(axis) - 1e-9);
		assert.equal(chartTextColor('#FFFFFF', undefined, '#1F2328', ['#607A8C']), '#1F2328', 'on one color the labels keep the text color');
	});
});

describe('FR-20 (fable recheck F1): adjust never draws two series closer together than they were written', () => {
	test('two dark series on a light-to-dark surface gradient stay as written, each reported once as info', () => {
		const DARK_SERIES = ['#2F3B45', '#3A4650'];
		const backdrop = { fill: { gradient: { type: 'linear', angle: 0, stops: [{ color: LIGHT, position: 0 }, { color: '#1B232A', position: 1 }] } } };
		const surface = { ...backdrop, padding: 24 };
		const document = deck(backdrop, { colors: DARK_SERIES, colorContrast: 'adjust' });
		document.slides[0].blocks[0].surface = surface;
		const findings = found(document);
		assert.deepEqual(findings.map((finding) => finding.measured.drawn), DARK_SERIES, 'the two series keep their own colors');
		for (const finding of findings) {
			assert.equal(finding.severity, 'info');
			assert.match(finding.message, /and keeps the series apart, so it is drawn as written\./);
		}
		assert.equal(findings.length, 2);
	});
});
