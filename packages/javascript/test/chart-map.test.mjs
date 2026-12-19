// 0.38: the map a `world` chart draws (chartMapPlan): US states or countries from the category labels, the rows that are not on the
// map (chart-map-unknown-place), and the bundled outlines.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { chartMapPlan, chartMapRegionPath, chartOptionTarget, resolveChartOptions } from '../dist/composition.js';
import { validate as validateDeck } from '../dist/index.js';

const rowOf = (plan, id) => plan.regions.find((region) => region.id === id)?.row;

describe('chartMapPlan', () => {
	test('state names and postal codes choose the US map', () => {
		const plan = chartMapPlan(['California', 'TX', 'New York', 'District of Columbia']);
		assert.equal(plan.map, 'us-states');
		assert.equal(plan.regions.length, 51);
		assert.deepEqual([rowOf(plan, 'CA'), rowOf(plan, 'TX'), rowOf(plan, 'NY'), rowOf(plan, 'DC'), rowOf(plan, 'OH')], [0, 1, 2, 3, undefined]);
		assert.deepEqual(plan.unmatched, []);
		assert.deepEqual([plan.width, plan.height], [975, 610]);
	});
	test('country names, codes and aliases choose the world map', () => {
		const plan = chartMapPlan(['Germany', 'FR', 'USA', 'United Kingdom', 'Deutschland', '日本']);
		assert.equal(plan.map, 'world');
		assert.deepEqual([rowOf(plan, 'DE'), rowOf(plan, 'FR'), rowOf(plan, 'US'), rowOf(plan, 'GB'), rowOf(plan, 'JP')], [0, 1, 2, 3, 5], 'the first row that names a region is its row');
		assert.equal(plan.regions.some((region) => region.id === 'AQ'), false, 'Antarctica is not drawn');
	});
	test('a label both maps know follows the other labels; countries win a tie', () => {
		assert.equal(chartMapPlan(['Georgia', 'Texas', 'Ohio']).map, 'us-states');
		assert.equal(chartMapPlan(['Georgia', 'Armenia', 'Turkey']).map, 'world');
		assert.equal(chartMapPlan(['Georgia']).map, 'world');
		assert.equal(rowOf(chartMapPlan(['CA', 'TX', 'NY']), 'CA'), 0, 'CA is California beside TX and NY');
		assert.equal(rowOf(chartMapPlan(['CA', 'MX', 'BR']), 'CA'), 0, 'and Canada beside MX and BR');
	});
	test('rows that are not on the map are listed, and a map needs half its labels', () => {
		const plan = chartMapPlan(['Germany', 'France', 'Paris']);
		assert.deepEqual(plan.unmatched, [2]);
		assert.equal(chartMapPlan(['Q1', 'Q2', 'Germany']), undefined);
		assert.equal(chartMapPlan(['Ontario', 'Quebec', 'EMEA']), undefined, 'places of neither map keep the non-geographic drawing');
		assert.equal(chartMapPlan([]), undefined);
		assert.equal(chartMapPlan([null, '']), undefined);
	});
	test('every region has closed rings inside the map and a label point', () => {
		for (const labels of [['Texas'], ['Germany']]) {
			const plan = chartMapPlan(labels);
			const ids = plan.regions.map((region) => region.id).filter(Boolean);
			assert.equal(new Set(ids).size, ids.length, 'one region per id');
			assert.ok(ids.every((id) => /^[A-Z]{2}$/.test(id)));
			for (const region of plan.regions) {
				assert.ok(region.rings.length >= 1 && region.rings.every((ring) => ring.length >= 3), region.id);
				for (const [x, y] of region.rings.flat()) assert.ok(x >= -12 && x <= plan.width + 12 && y >= -12 && y <= plan.height + 12, `${region.id} ${x},${y}`);
				assert.ok(region.labelBox.width > 0 && region.labelBox.height > 0, region.id);
			}
		}
		const texas = chartMapPlan(['Texas']).regions.find((region) => region.id === 'TX');
		const path = chartMapRegionPath(texas, 2, 10, 20);
		assert.match(path, /^M[\d. -]+(L[\d. -]+)+Z/);
		assert.equal(path.match(/Z/g).length, texas.rings.length);
		const [x, y] = texas.rings[0][0];
		assert.ok(path.startsWith(`M${x * 2 + 10} ${y * 2 + 20}L`));
	});
});

describe('map chart options and validation', () => {
	test('a map keeps category highlights, related names, data labels and label marks', () => {
		const resolved = resolveChartOptions({ highlight: { categories: ['Texas'], related: ['Florida'] }, dataLabels: { marks: 'related' } }, chartOptionTarget('world'));
		assert.deepEqual(resolved.highlight, { series: [], categories: ['Texas'], related: ['Florida'] });
		assert.deepEqual(resolved.dataLabels.marks, { tier: 'related', series: [], categories: [] });
		assert.deepEqual(resolved.diagnostics, []);
	});
	test('opf/chart-map-unknown-place names the row that is not on the map', async () => {
		const deck = (rows) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Map', slides: [{ title: 'Sales', chart: { type: 'world', alt: 'Sales', data: { columns: ['Place', 'Sales'], rows } } }] });
		const run = validateDeck;
		const found = (await run(deck([['Germany', 58], ['France', 44], ['Paris', 9]]))).findings.filter((finding) => finding.ruleId === 'opf/chart-map-unknown-place');
		assert.equal(found.length, 1);
		assert.equal(found[0].severity, 'warning');
		assert.equal(found[0].path, '/slides/0/chart/data/rows/2/0');
		assert.match(found[0].message, /"Paris" is not a region of the world countries map/);
		assert.equal((await run(deck([['Germany', 58], ['France', 44]]))).findings.some((finding) => finding.ruleId === 'opf/chart-map-unknown-place'), false);
		assert.equal((await run(deck([['Q1', 58], ['Q2', 44]]))).findings.some((finding) => finding.ruleId === 'opf/chart-map-unknown-place'), false, 'a map drawn as columns has no places to miss');
	});
});
