// opf#1737: a reference line's or error bar's stroke color that cannot be resolved is reported, as chart.colors and highlight are; error
// bars whose two sides are 0 draw nothing and say so.
import assert from 'node:assert/strict';
import test from 'node:test';
import { validate } from '../dist/index.js';
import { resolveChartOptions, chartOptionTarget } from '../dist/composition.js';

const data = { columns: ['Quarter', 'Rate'], rows: [['Q1', 10], ['Q2', 14], ['Q3', 12]] };
const deck = (chart, extra = {}) => ({ language: 'en-US', ...extra, slides: [{ title: 'Rates by quarter', chart: { type: 'column', data, alt: 'Rates', ...chart } }] });
const found = (document) => validate(document, { only: ['chart-color-unresolved'] }).findings;

test('a stroke color that cannot be resolved is reported on reference lines and error bars', () => {
	const chart = { referenceLines: [{ value: 12, stroke: { color: 'accent2' } }, { value: 13, stroke: { color: 'var:missing' } }], errorBars: [{ plus: 1, stroke: { color: 'var:missing' } }] };
	const findings = found(deck(chart));
	assert.deepEqual(findings.map((finding) => finding.path), ['/slides/0/chart/referenceLines/1/stroke/color', '/slides/0/chart/errorBars/0/stroke/color']);
	for (const finding of findings) assert.match(finding.message, /stroke color.*default line color/);
	assert.equal(found(deck(chart, { variables: { missing: { type: 'color', value: '#7B241C' } } })).length, 0);
	assert.equal(found(deck({ referenceLines: [{ value: 12, stroke: 'none' }], errorBars: [{ plus: 1 }] })).length, 0);
});

test('error bars whose two sides are 0 are reported', () => {
	const notes = (errorBars, type = 'column') => resolveChartOptions({ type, data, errorBars }, chartOptionTarget(type)).diagnostics.filter((entry) => entry.option.startsWith('errorBars'));
	for (const entry of [{ plus: 0 }, { minus: 0 }, { plus: 0, minus: { percent: 0 } }]) {
		const [note, ...rest] = notes([{ plus: 1 }, entry]);
		assert.equal(note.option, 'errorBars.1');
		assert.match(note.message, /no bars are drawn/);
		assert.equal(rest.length, 0);
	}
	for (const entry of [{ plus: 2 }, { plus: 2, minus: 0 }, { minus: { percent: 100 }, plus: 0 }, { plus: { column: 'Rate' } }]) assert.deepEqual(notes([entry]), []);
});
