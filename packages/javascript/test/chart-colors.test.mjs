// RR-89: chart.colors, per-series colours by position, over the deck palette (chartSeriesPalette).
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { chartColorsAsWritten, chartHighlightAuthored, chartHighlightColors, chartOptionTarget, chartPaletteForFill, chartSchemeSeries, chartSeriesPalette, colorContrast, isDarkColor, resolveChartColors, resolveChartOptions } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const scheme = { accent1: '#7B241C', accent2: '#F5B041', accent3: '#1B4F72', accent4: '#8E44AD', accent5: '#27AE60', accent6: '#16A085' };
const base = chartSeriesPalette(scheme);

describe('resolveChartColors', () => {
	test('hex, scheme slots and roles, and variables resolve; anything else is undefined', () => {
		const roles = { primary: '#112233' };
		const resolved = resolveChartColors(['#abc', 'accent2', 'primary', 'var:brand', 'var:missing', 'not-a-colour', 7, '#44556688'], scheme, { roles, variables: { brand: { type: 'color', value: '#ABCDEF' } } });
		assert.deepEqual(resolved, ['#AABBCC', '#F5B041', '#112233', '#ABCDEF', undefined, undefined, undefined, '#44556688'], 'FR-20 (E5): an alpha byte is kept');
		assert.deepEqual(resolveChartColors(undefined, scheme), []);
		assert.deepEqual(resolveChartColors('accent1', scheme), []);
	});
	test('FR-20 (E5): a transparent entry stays transparent through the surface adjustment, kept or adjusted', () => {
		const palette = chartSeriesPalette(scheme, ['#FFFFFF00', '#336699']);
		assert.equal(palette[0], '#FFFFFF00');
		for (const asWritten of [true, false]) assert.equal(chartPaletteForFill('#FFFFFF', palette, { legible: chartSchemeSeries(['#FFFFFF00', '#336699'], scheme), asWritten })[0], '#FFFFFF00');
	});
});

describe('chartSeriesPalette with chart.colors', () => {
	test('entry i replaces palette colour i and the rest keep the deck palette', () => {
		const palette = chartSeriesPalette(scheme, ['accent3', '#ff0000']);
		assert.equal(palette[0], '#1B4F72');
		assert.equal(palette[1], '#FF0000');
		assert.deepEqual(palette.slice(2), base.slice(2));
		assert.equal(palette.length, 12);
	});

	test('an unresolved entry keeps the scheme colour of its position', () => {
		const palette = chartSeriesPalette(scheme, ['var:nope', '#00FF00']);
		assert.equal(palette[0], base[0]);
		assert.equal(palette[1], '#00FF00');
	});

	test('a scheme name follows the scheme, a hex colour does not', () => {
		const other = { ...scheme, accent3: '#5D6D7E' };
		assert.equal(chartSeriesPalette(scheme, ['accent3'])[0], '#1B4F72');
		assert.equal(chartSeriesPalette(other, ['accent3'])[0], '#5D6D7E');
		assert.equal(chartSeriesPalette(other, ['#1B4F72'])[0], '#1B4F72');
	});

	test('entries past the twelfth extend the list', () => {
		const colors = Array.from({ length: 14 }, (_, i) => `#0000${(i + 16).toString(16)}0`.slice(0, 7));
		const palette = chartSeriesPalette(scheme, colors);
		assert.equal(palette.length, 14);
		assert.deepEqual(palette.slice(0, 14), resolveChartColors(colors, scheme));
	});

	test('roles and variables reach the entries through the context', () => {
		assert.equal(chartSeriesPalette(scheme, ['secondary'], { roles: { secondary: '#ABCDEF' } })[0], '#ABCDEF');
	});

	test('without colours the palette is unchanged, and the contrast adjustment applies to authored colours too', () => {
		assert.deepEqual(chartSeriesPalette(scheme, undefined), base);
		const adjusted = chartPaletteForFill('#1E293B', chartSeriesPalette(scheme, ['#1E2A3A']));
		assert.ok(colorContrast(adjusted[0], '#1E293B') >= 3);
	});
});

describe('schema', () => {
	const deck = (colors) => ({ name: 'Colors', language: 'en-US', slides: [{ title: 'T', chart: { type: 'column', data: { columns: ['Q', 'A', 'B'], rows: [['Q1', 1, 2]] }, colors } }] });
	const errors = (colors) => validate(deck(colors), { only: ['format'] }).findings.filter((entry) => entry.severity === 'error');

	test('accepts ColorRefs and rejects the rest', () => {
		assert.deepEqual(errors(['accent1', '#7B241C', 'primary', 'var:brand']), []);
		assert.ok(errors([]).length > 0);
		assert.ok(errors(['red']).length > 0);
		assert.ok(errors('accent1').length > 0);
		assert.ok(errors(Array(25).fill('#000000')).length > 0);
		assert.deepEqual(errors(Array(24).fill('#000000')), []);
	});
});

describe('the accessibility rules read chart.colors', () => {
	const white = { type: 'solid', color: '#FFFFFF' };
	const deck = (colors, extra = {}) => ({
		name: 'Colors',
		language: 'en-US',
		...extra,
		design: { background: white, colorScheme: { id: 'test', ...scheme }, ...(extra.design ?? {}) },
		slides: [{ title: 'T', chart: { type: 'line', data: { columns: ['Q', 'A', 'B'], rows: [['Q1', 1, 2]] }, ...(colors ? { colors } : {}) } }],
	});
	const found = (document, rule) => validate(document, { only: [rule] }).findings;

	test('chart-color-only judges the authored colours', () => {
		assert.equal(found(deck(), 'chart-color-only').length, 0);
		assert.equal(found(deck(['#2874A6', '#2975A7']), 'chart-color-only').length, 1);
		assert.equal(found(deck(['#2874A6', '#F5B041']), 'chart-color-only').length, 0);
	});

	test('chart-color-contrast reports a color under 3:1; chart-color-unresolved one that does not resolve', () => {
		assert.equal(found(deck(), 'chart-color-contrast').length, 0);
		assert.equal(found(deck(['accent1', 'accent3']), 'chart-color-contrast').length, 0);
		assert.equal(found(deck(['accent2']), 'chart-color-contrast').length, 1);
		const low = found(deck(['#7B241C', '#F4F4F4']), 'chart-color-contrast');
		assert.equal(low.length, 1);
		assert.equal(low[0].path, '/slides/0/chart/colors/1');
		assert.match(low[0].message, /contrast/);
		assert.equal(found(deck(['var:missing', '#7B241C']), 'chart-color-contrast').length, 0);
		const unresolved = found(deck(['var:missing', '#7B241C']), 'chart-color-unresolved');
		assert.equal(unresolved.length, 1);
		assert.equal(unresolved[0].severity, 'warning');
		assert.equal(unresolved[0].path, '/slides/0/chart/colors/0');
		assert.match(unresolved[0].message, /cannot be resolved/);
	});

	test('a colour variable the deck defines resolves', () => {
		const document = deck(['var:brand', '#2874A6'], { variables: { brand: { type: 'color', value: '#7B241C' } } });
		assert.equal(found(document, 'chart-color-contrast').length, 0);
	});
});

// FR-20: authored colors are drawn as written (colorContrast: as-written, the default); `adjust` shades them to 3:1.
describe('FR-20: authored colors as written', () => {
	const legible = (colors) => chartSchemeSeries(colors, scheme);
	test('asWritten keeps an authored color under 3:1 exactly, and adjust (no option) still moves it', () => {
		const palette = chartSeriesPalette(scheme, ['#1E2A3A']);
		const kept = chartPaletteForFill('#1E293B', palette, { legible: legible(['#1E2A3A']), asWritten: true, soften: true });
		assert.equal(kept[0], '#1E2A3A');
		const adjusted = chartPaletteForFill('#1E293B', palette, { legible: legible(['#1E2A3A']), soften: true });
		assert.notEqual(adjusted[0], '#1E2A3A');
		assert.ok(colorContrast(adjusted[0], '#1E293B') >= 3);
	});

	test('the scheme series keep 3:1 beside an authored color drawn as written', () => {
		const colors = ['#F4F4F4'];
		const kept = chartPaletteForFill('#FFFFFF', chartSeriesPalette(scheme, colors), { legible: legible(colors), asWritten: true });
		assert.equal(kept[0], '#F4F4F4');
		for (const color of kept.slice(1, 6)) assert.ok(colorContrast(color, '#FFFFFF') >= 3);
	});

	test('a palette without authored colors is the same with or without asWritten', () => {
		assert.deepEqual(chartPaletteForFill('#0B1220', base, { legible: legible(undefined), asWritten: true, soften: true }), chartPaletteForFill('#0B1220', base, { legible: legible(undefined), soften: true }));
	});

	test('chartColorsAsWritten reads colorContrast', () => {
		assert.equal(chartColorsAsWritten({}), true);
		assert.equal(chartColorsAsWritten({ colorContrast: 'as-written' }), true);
		assert.equal(chartColorsAsWritten({ colorContrast: 'adjust' }), false);
	});

	test('highlight.color and highlight.mutedColor are drawn as written; adjust lifts the accent to 3:1', () => {
		const authored = chartHighlightAuthored({ highlight: { series: ['A'], color: 'accent2', mutedColor: '#EEEEEE' } }, scheme);
		assert.deepEqual(authored, { color: '#F5B041', mutedColor: '#EEEEEE', adjust: false });
		assert.deepEqual(chartHighlightColors('#FFFFFF', '#7B241C', '#000000', authored), { accent: '#F5B041', muted: '#EEEEEE', related: '#737373' });
		const adjusted = chartHighlightColors('#FFFFFF', '#7B241C', '#000000', { ...authored, adjust: true });
		assert.ok(colorContrast(adjusted.accent, '#FFFFFF') >= 3);
		assert.equal(adjusted.muted, '#EEEEEE');
		assert.deepEqual(chartHighlightColors('#FFFFFF', '#7B241C', '#000000', {}), chartHighlightColors('#FFFFFF', '#7B241C', '#000000'));
	});

	test('a highlight color with alpha keeps it, as a chart.colors entry does, and adjust leaves it as written', () => {
		const authored = chartHighlightAuthored({ highlight: { series: ['A'], color: '#C2410C80', mutedColor: '#d6d3d140' } }, scheme);
		assert.deepEqual(authored, { color: '#C2410C80', mutedColor: '#D6D3D140', adjust: false });
		assert.deepEqual(chartHighlightColors('#FFFFFF', '#7B241C', '#000000', authored), { accent: '#C2410C80', muted: '#D6D3D140', related: '#E1A086' });
		assert.equal(chartHighlightColors('#FFFFFF', '#7B241C', '#000000', { ...authored, adjust: true }).accent, '#C2410C80');
	});
});

describe('FR-20: colorBy', () => {
	test('a column or bar chart takes colorBy category; other types adapt it', () => {
		assert.equal(resolveChartOptions({ colorBy: 'category' }, chartOptionTarget('column')).colorBy, 'category');
		assert.equal(resolveChartOptions({ colorBy: 'category' }, chartOptionTarget('bar')).colorBy, 'category');
		assert.equal(resolveChartOptions({ colorBy: 'series' }, chartOptionTarget('column')).colorBy, undefined);
		for (const type of ['stacked-column', 'line', 'pie']) {
			const resolved = resolveChartOptions({ colorBy: 'category' }, chartOptionTarget(type));
			assert.equal(resolved.colorBy, undefined, type);
			assert.equal(resolved.diagnostics[0]?.option, 'colorBy', type);
			assert.equal(resolved.active, false);
		}
	});

	test('the validator warns on a chart of several series, and the schema rejects other values', () => {
		const deck = (chart) => ({ name: 'Colors', language: 'en-US', slides: [{ title: 'T', chart: { type: 'column', data: { columns: ['Q', 'A', 'B'], rows: [['Q1', 1, 2]] }, ...chart } }] });
		const findings = validate(deck({ colorBy: 'category' })).findings.filter((entry) => entry.path === '/slides/0/chart/colorBy');
		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, 'warning');
		assert.ok(validate(deck({ colorBy: 'point' }), { only: ['format'] }).findings.some((entry) => entry.severity === 'error'));
		assert.ok(validate(deck({ colorContrast: 'lighten' }), { only: ['format'] }).findings.some((entry) => entry.severity === 'error'));
		assert.ok(validate(deck({ highlight: { series: ['A'], color: 'red' } }), { only: ['format'] }).findings.some((entry) => entry.severity === 'error'));
	});

	test('chart-option-adapted names what is not drawn: colorBy under a highlight, colors of an empty highlight, series on a chart colored by category', () => {
		const overruled = resolveChartOptions({ colorBy: 'category', highlight: { categories: ['Q1'] } }, chartOptionTarget('column'));
		assert.equal(overruled.colorBy, 'category');
		assert.deepEqual(overruled.diagnostics.map((entry) => [entry.option, entry.reason]), [['colorBy', 'unsupported-content']]);
		assert.match(overruled.diagnostics[0].message, /highlight wins over colorBy/);
		assert.deepEqual(resolveChartOptions({ colorBy: 'category' }, chartOptionTarget('column')).diagnostics, []);
		const empty = resolveChartOptions({ highlight: { categories: [], color: '#C2410C' } }, chartOptionTarget('column'));
		assert.equal(empty.highlight, undefined);
		assert.deepEqual(empty.diagnostics.map((entry) => entry.option), ['highlight.color']);
		assert.deepEqual(resolveChartOptions({ highlight: { categories: [], mutedColor: '#D6D3D1' } }, chartOptionTarget('column')).diagnostics.map((entry) => entry.option), ['highlight.mutedColor']);
		assert.deepEqual(resolveChartOptions({ highlight: { categories: [] } }, chartOptionTarget('column')).diagnostics, []);
		for (const type of ['pie', 'doughnut', 'funnel', 'treemap']) {
			const resolved = resolveChartOptions({ colorBy: 'series' }, chartOptionTarget(type));
			assert.deepEqual(resolved.diagnostics.map((entry) => [entry.option, entry.reason]), [['colorBy', 'unsupported-type']], type);
			assert.match(resolved.diagnostics[0].message, /colorBy 'series' is ignored/, type);
		}
		assert.deepEqual(resolveChartOptions({ colorBy: 'series' }, chartOptionTarget('line')).diagnostics, []);
		const deck = { name: 'Colors', language: 'en-US', slides: [{ title: 'T', chart: { type: 'pie', alt: 'Shares.', data: { columns: ['Q', 'A'], rows: [['Q1', 1], ['Q2', 2]] }, colorBy: 'series' } }] };
		const found = validate(deck, { only: ['chart-option-adapted'] }).findings;
		assert.deepEqual(found.map((entry) => [entry.path, entry.severity]), [['/slides/0/chart/colorBy', 'warning']]);
	});
});

describe('FR-20: the rule says what is drawn', () => {
	const white = { type: 'solid', color: '#FFFFFF' };
	const deck = (chart) => ({ name: 'Colors', language: 'en-US', design: { background: white, colorScheme: { id: 'test', ...scheme } }, slides: [{ title: 'T', chart: { type: 'column', data: { columns: ['Q', 'A', 'B'], rows: [['Q1', 1, 2]] }, ...chart } }] });
	const found = (document) => validate(document, { only: ['chart-color-contrast'] }).findings;
	test('as written by default, adjusted with colorContrast adjust, and the highlight color too', () => {
		assert.match(found(deck({ colors: ['#F4F4F4'] }))[0].message, /drawn as written/);
		// Under adjust on one color (a solid slide) the engines reach 3:1, so nothing is reported (release decision 2026-12-16).
		assert.equal(found(deck({ colors: ['#F4F4F4'], colorContrast: 'adjust' })).length, 0);
		const highlight = found(deck({ highlight: { series: ['A'], color: '#F4F4F4' } }));
		assert.equal(highlight.length, 1);
		assert.equal(highlight[0].path, '/slides/0/chart/highlight/color');
		// The muted color is held to the 1.6:1 the default muted color keeps, not to 3:1.
		assert.equal(found(deck({ highlight: { series: ['A'], mutedColor: '#C4C0BC' } })).length, 0);
		const muted = found(deck({ highlight: { series: ['A'], mutedColor: '#F4F4F4' } }));
		assert.equal(muted.length, 1);
		assert.equal(muted[0].path, '/slides/0/chart/highlight/mutedColor');
		assert.match(muted[0].message, /1\.6:1/);
		const unresolved = validate(deck({ highlight: { series: ['A'], mutedColor: 'var:missing' } }), { only: ['chart-color-unresolved'] }).findings;
		assert.equal(unresolved.length, 1);
		assert.match(unresolved[0].message, /default muted color/);
	});

	test('a chart on a gradient is measured against every color of the gradient under it', () => {
		const dark = '#1F2933';
		const gradient = (end) => ({ name: 'Colors', language: 'en-US', design: { background: { type: 'gradient', gradient: { angle: 0, stops: [{ color: dark, position: 0 }, { color: end, position: 1 }] } }, colorScheme: { id: 'test', ...scheme } }, slides: [{ title: 'T', chart: { type: 'column', alt: 'Loans.', data: { columns: ['Q', 'A', 'B'], rows: [['Q1', 1, 2]] }, colors: ['#8FD3E8', '#F7B267'] } }] });
		assert.equal(found(gradient('#323F4B')).length, 0);
		const light = found(gradient('#E5E7EB'));
		assert.ok(light.length >= 1);
		assert.match(light[0].message, /under the chart/);
		// Under adjust on a slide gradient the engines shade against every color of it (FR-20, schema review H1/M2); the drawn color is measured
		// against every color of the gradient under the chart, and reported where it is still under 3:1: here no shade holds from dark to light.
		const adjusted = found({ ...gradient('#E5E7EB'), slides: gradient('#E5E7EB').slides.map((slide) => ({ ...slide, chart: { ...slide.chart, colorContrast: 'adjust' } })) });
		assert.ok(adjusted.length >= 1);
		assert.match(adjusted[0].message, /is drawn as #[0-9A-F]{6}(, shaded from the written color \(colorContrast: adjust\),| \(colorContrast: adjust\)) and has [\d.]+:1 contrast against the background under the chart .* no one shade reaches 3:1 against every part of the background under the chart and keeps the series apart, so it is drawn as written\./);
		assert.ok(colorContrast(adjusted[0].measured.drawn, adjusted[0].measured.panel) < 3);
		assert.equal(adjusted[0].severity, 'info');
		assert.match(adjusted[0].help, /every part of the background under the chart/);
	});

	test('a chart in a card is measured against the card, not the slide', () => {
		// Studio's light slide (#F8F5EF) and its card neutral (#ECE6DA): #8A8A8A passes on the slide and fails on the card.
		const color = '#8A8A8A';
		const onSlide = { name: 'Colors', language: 'en-US', design: { variant: 'light1' }, slides: [{ title: 'T', chart: { type: 'column', alt: 'Loans.', data: { columns: ['Q', 'A', 'B'], rows: [['Q1', 1, 2]] }, colors: [color, '#1F2933'] } }] };
		assert.equal(found(onSlide).length, 0);
		// design.contentBox draws the body in a card (frameBox).
		const inCard = { ...onSlide, design: { variant: 'light1', surface: 'card' } };
		const card = found(inCard);
		assert.deepEqual(card.map((entry) => entry.path), ['/slides/0/chart/colors/0']);
		assert.match(card[0].message, /the card the chart sits in \(#[0-9A-F]{6}\)/);
		assert.ok(colorContrast(color, card[0].measured.panel) < 3 && colorContrast(color, '#F8F5EF') >= 3);
		// Under adjust the card is one color, which the engines shade against: nothing is reported.
		assert.equal(found({ ...inCard, slides: inCard.slides.map((slide) => ({ ...slide, chart: { ...slide.chart, colorContrast: 'adjust' } })) }).length, 0);
	});

	test('a chart on a dark-variant slide is measured against the dark ground it is drawn on, not the deck\'s light one', () => {
		const chart = { type: 'column', alt: 'Loans.', data: { columns: ['Q', 'A', 'B'], rows: [['Q1', 1, 2]] }, colors: ['#1F2933', '#F4F0FF'] };
		const deckOf = (design, slideDesign) => ({ name: 'Colors', language: 'en-US', design, slides: [{ title: 'T', ...(slideDesign ? { design: slideDesign } : {}), chart }] });
		const light = found(deckOf({ variant: 'light1' }));
		// On the light ground the near-white pastel is under 3:1 and the dark slate is not.
		assert.deepEqual(light.map((entry) => entry.path), ['/slides/0/chart/colors/1']);
		assert.ok(!isDarkColor(light[0].measured.panel));
		// The same chart on a slide whose variant is dark1 (the deck stays light1), and on a deck whose variant is dark1: the dark slate
		// is the color under 3:1, measured against the dark ground, and the pastel passes.
		for (const document of [deckOf({ variant: 'light1' }, { variant: 'dark1' }), deckOf({ variant: 'dark1' })]) {
			const dark = found(document);
			assert.deepEqual(dark.map((entry) => entry.path), ['/slides/0/chart/colors/0']);
			assert.ok(isDarkColor(dark[0].measured.panel), dark[0].measured.panel);
			assert.equal(dark[0].measured.contrast, Math.round(colorContrast('#1F2933', dark[0].measured.panel) * 100) / 100);
			assert.match(dark[0].message, /the slide background \(#[0-9A-F]{6}\)/);
		}
		// A dark variant over a gradient: the least contrasting point of the gradient under the chart, as on the example's slide 4.
		const gradient = { type: 'gradient', gradient: { angle: 0, stops: [{ color: '#1F2933', position: 0 }, { color: '#46525E', position: 1 }] } };
		const onGradient = found(deckOf({ variant: 'light1' }, { variant: 'dark1', background: gradient }));
		assert.deepEqual(onGradient.map((entry) => entry.path), ['/slides/0/chart/colors/0']);
		assert.match(onGradient[0].message, /under the chart/);
	});
});

describe('FR-20: Markdown and YAML', () => {
	test('colorBy, colorContrast, highlight colors, an alpha color, a quoted format literal and a line break in a category round-trip', async () => {
		const { fromMarkdown, toMarkdown } = await import('../dist/markdown.js');
		const { fromYaml, toYaml } = await import('../dist/yaml.js');
		const data = { columns: ['Shelf', { name: 'Loans', format: '#,##0"k"' }], rows: [['Atlases\nand maps', 14], ['Poetry', 22], ['Cookbooks', 37]] };
		const deck = { name: 'Colors', language: 'en-US', slides: [
			{ title: 'Pastels', chart: { type: 'column', alt: 'Loans by shelf.', data, colorBy: 'category', colors: ['#F4C2C2', '#C9E4CA00', 'accent2'], colorContrast: 'adjust' } },
			{ title: 'Poetry', chart: { type: 'bar', alt: 'Loans by shelf.', data, highlight: { categories: ['Poetry'], color: 'accent2', mutedColor: '#D6D3D1' } } },
		] };
		const charts = (value) => value.slides.map((slide) => slide.chart);
		for (const back of [fromYaml(toYaml(deck).yaml), fromMarkdown(toMarkdown(deck).markdown, {})]) {
			assert.deepEqual(back.findings.filter((finding) => finding.severity === 'error'), []);
			assert.deepEqual(charts(back.presentation), charts(deck));
		}
	});
});
