// opf#1308: commas after the last digit divide by 1,000 in Excel; OPF does not scale a number by its format and says so.
import assert from 'node:assert/strict';
import test from 'node:test';
import { validate } from '../dist/index.js';

const rules = ['number-format-scale', 'variable-format', 'metric-format-unscaled'];
const found = (slide, extra = {}) => validate({ language: 'en-US', ...extra, slides: [slide] }, { only: rules }).findings.map((entry) => [entry.ruleId, entry.severity, entry.path]);
const table = (format) => ({ title: 'ARR', table: { columns: ['Region', { name: 'ARR', format }], rows: [['EMEA', 1284500]] } });

test('scaling commas are reported where a number format is written', () => {
	for (const format of ['0.0,,', '0.0,,"M"', '#,##0,', '#,##0,K', '0.0;0.0,,']) assert.deepEqual(found(table(format)), [['opf/number-format-scale', 'warning', '/slides/0/table/columns/1/format']], format);
	assert.deepEqual(found({ title: 'Volume {{volume|0.0,,}}' }, { variables: { volume: { type: 'number', value: 1284500 } } }), [['opf/variable-format', 'warning', '/slides/0/title']]);
	assert.deepEqual(found({ title: 'ARR', metric: { value: 1284500, format: '#,##0,' } }), [['opf/number-format-scale', 'warning', '/slides/0/metric/format']]);
	// A metric that prints a letter too keeps its own finding, which names `short`.
	assert.deepEqual(found({ title: 'ARR', metric: { value: 1284500, format: '0.0,,"M"' } }), [['opf/metric-format-unscaled', 'warning', '/slides/0/metric/format']]);
});

test('grouping and a comma that is text are not', () => {
	for (const format of ['#,##0', '$#,##0.00', '0.0, net', '0.0","', '0\\,', '#,##0;(#,##0);0']) assert.deepEqual(found(table(format)), [], format);
});
