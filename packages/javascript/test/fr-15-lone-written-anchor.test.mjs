// FR-15 (lone, the owner's answer B2): a short body grows (LH-48, LH-102) and, where the layout writes an anchor (the region's own, a
// split's or the record's), sits where that anchor says, each direction by itself. A layout that writes nothing keeps the grown body in
// the middle under the headings, as before, and so does a written middle. A table keeps its place.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { composeSlide } from '../dist/composition.js';

const compose = (slide, layout, extra = {}) => composeSlide(slide, { width: 1280, height: 720, layout, ...extra });
// The body region's whole cell: the cell of a lone block, which reaches the foot of the content box (LH-48).
const cellOf = (layout) => compose({ title: 'The spring move', blocks: [{ text: 'One line.' }] }, layout).regions[0].box;
const body = (composed) => composed.items.filter((item) => !['title', 'subtitle', 'tag'].includes(item.field));
const boxes = (composed) => body(composed).map((item) => item.box);
const top = (composed) => Math.min(...boxes(composed).map((box) => box.y));
const foot = (composed) => Math.max(...boxes(composed).map((box) => box.y + box.height));
const sizes = (composed) => body(composed).map((item) => item.text?.fontSize ?? item.metricLayout?.parts.map((part) => part.fit?.fontSize) ?? item.quoteLayout?.parts.map((part) => part.fit?.fontSize));
const near = (actual, expected, label, tolerance = 1) => assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not ${expected}`);

const titled = (anchor, extra = {}) => ({ name: 'Heading and body', direction: 'column', ...extra.record, regions: [{ name: 'title' }, { name: 'body', size: 4, accepts: ['text', 'list', 'table', 'metric', 'quote'], flow: 'column', ...(anchor ? { anchor: { y: anchor } } : {}) }] });
const paragraph = { text: 'The night bake moves to the new ovens in April, so the morning crew starts at six.' };
const two = [{ text: 'The ovens move in April.' }, { text: 'The crew starts at six.' }];
const metrics = [{ metric: { value: '42%', label: 'Faster proofing' } }, { metric: { value: '3x', label: 'Loaves a shift' } }, { metric: { value: '12', label: 'Bakeries' } }];
// The numbers layout's shape: an auto body row of metrics under the heading.
const row = (anchor) => ({ name: 'Numbers', direction: 'column', regions: [{ name: 'title' }, { name: 'body', accepts: ['metric', 'group'], role: 'supporting', flow: 'row', max: 4, ...(anchor ? { anchor: { y: anchor } } : {}) }] });

describe('a written anchor places a short body', () => {
	for (const [label, blocks] of [['one short paragraph', [paragraph]], ['two short paragraphs', two], ['a short quote', [{ quote: { text: 'Bread first.', attribution: 'The head baker' } }]]]) {
		test(`${label}: top at the top of the body, bottom at its foot, middle as no anchor, at one size`, () => {
			const slide = { title: 'The spring move', blocks };
			const none = compose(slide, titled()), middle = compose(slide, titled('middle')), high = compose(slide, titled('top')), low = compose(slide, titled('bottom'));
			// A written middle is the automatic middle (blocks stacked in a region keep the few pixels the region's anchor gives them in their cell).
			near(top(middle), top(none), 'middle', 4);
			assert.deepEqual(sizes(middle), sizes(none));
			const region = cellOf(titled());
			near(top(high), region.y, 'top starts at the region top');
			near(foot(low), region.y + region.height, 'bottom ends at the region foot', 2);
			assert.ok(top(none) > top(high) + 50 && top(none) < top(low) - 50, `none ${top(none)} sits between top ${top(high)} and bottom ${top(low)}`);
			// The anchor moves the grown body and keeps its size.
			assert.deepEqual(sizes(high), sizes(none));
			assert.deepEqual(sizes(low), sizes(none));
			for (const composed of [none, high, low]) assert.equal(composed.diagnostics.filter((entry) => entry.code === 'text-overflow').length, 0);
		});
	}
	test('a split\'s anchor and the record\'s anchor are written anchors too', () => {
		const split = (anchor) => ({ name: 'Two notes', direction: 'column', regions: [{ name: 'title' }, { size: 4, direction: 'row', ...(anchor ? { anchor: { y: anchor } } : {}), regions: [{ name: 'left', accepts: ['text'], max: 1 }, { name: 'right', accepts: ['text'], max: 1 }] }] });
		const none = compose({ title: 'The spring move', blocks: two }, split()), high = compose({ title: 'The spring move', blocks: two }, split('top')), low = compose({ title: 'The spring move', blocks: two }, split('bottom'));
		assert.ok(top(high) < top(none) - 50 && top(low) > top(none) + 50, `split: top ${top(high)}, none ${top(none)}, bottom ${top(low)}`);
		const recordLow = compose({ title: 'The spring move', blocks: two }, titled(undefined, { record: { anchor: { y: 'bottom' } } }));
		const region = cellOf(titled());
		near(foot(recordLow), region.y + region.height, 'the record\'s bottom places the body at the foot', 2);
	});
	test('a row of short metrics in an auto row: top under the heading, bottom at the foot, nothing written in the middle', () => {
		const slide = { title: 'Spring in numbers', blocks: metrics };
		const none = compose(slide, row()), high = compose(slide, row('top')), low = compose(slide, row('bottom')), middle = compose(slide, row('middle'));
		assert.deepEqual(boxes(middle), boxes(none));
		const heading = none.items.find((item) => item.field === 'title').box;
		assert.ok(top(high) < top(none) - 50, `top ${top(high)} over none ${top(none)}`);
		assert.ok(top(high) < heading.y + heading.height + 60, `the row starts under the heading (${top(high)})`);
		near(foot(low), none.contentBox.y + none.contentBox.height, 'bottom ends at the foot of the content box', 2);
		// The metrics move as one row and keep their sizes.
		assert.equal(new Set(boxes(high).map((box) => box.y)).size, 1);
		assert.deepEqual(sizes(high), sizes(none));
		assert.deepEqual(sizes(low), sizes(none));
	});
	test('a lone table keeps its place under any written anchor', () => {
		const slide = { title: 'Ovens', blocks: [{ table: { columns: ['Oven', 'Loaves'], rows: [['North', '120']] } }] };
		const none = compose(slide, titled());
		for (const anchor of ['top', 'middle', 'bottom']) assert.deepEqual(boxes(compose(slide, titled(anchor))), boxes(none), anchor);
	});
});

// FR-15 review F1: regions side by side, one under a written anchor and one with none, grow as the pair with none does. The written region
// is placed where its anchor says; the other keeps the automatic middle. Each region of a top and bottom pair goes to its own end.
describe('regions side by side: a written anchor beside none keeps the growth', () => {
	const pair = (left, right, size) => ({ name: 'Pair', direction: 'column', regions: [{ name: 'title' }, { ...(size ? { size } : {}), direction: 'row', regions: [{ name: 'left', accepts: ['text'], max: 1, ...(left ? { anchor: { y: left } } : {}) }, { name: 'right', accepts: ['text'], max: 1, ...(right ? { anchor: { y: right } } : {}) }] }] });
	const slide = { title: 'The spring move', blocks: [{ text: 'The ovens move in April.' }, { text: 'The crew starts at six.' }] };
	const at = (composed, index) => body(composed)[index].box;
	for (const size of [undefined, 4]) {
		const row = size ? 'a body row of size 4' : 'an auto body row';
		test(`${row}: top or bottom beside none keeps the size of none beside none`, () => {
			const none = compose(slide, pair(undefined, undefined, size)), region = cellOf(titled());
			for (const [left, right] of [['top'], [undefined, 'top'], ['bottom'], [undefined, 'bottom']]) {
				const composed = compose(slide, pair(left, right, size)), label = `${left ?? 'none'} / ${right ?? 'none'}`;
				assert.deepEqual(sizes(composed), sizes(none), `${label}: one size`);
				const written = left ? 0 : 1, other = 1 - written, place = left ?? right;
				if (place === 'top') near(at(composed, written).y, region.y, `${label}: the written region at the top`);
				else near(at(composed, written).y + at(composed, written).height, region.y + region.height, `${label}: the written region at the foot`, 4);
				near(at(composed, other).y, at(none, other).y, `${label}: the other region in the automatic middle`);
			}
		});
		test(`${row}: a top and bottom pair grow together and go each to its end`, () => {
			const none = compose(slide, pair(undefined, undefined, size)), region = cellOf(titled()), composed = compose(slide, pair('top', 'bottom', size));
			assert.deepEqual(sizes(composed), sizes(none));
			near(at(composed, 0).y, region.y, 'left at the top');
			near(at(composed, 1).y + at(composed, 1).height, region.y + region.height, 'right at the foot', 4);
		});
	}
});

// FR-15 review F4: a written middle beside a region that writes nothing, and a split written middle, grow as the same body with no anchor
// does (they drew smaller before), and sit where middle places them.
describe('a written middle keeps the unanchored size', () => {
	const metricPair = (left, right) => ({ name: 'Pair', direction: 'column', regions: [{ name: 'title' }, { direction: 'row', regions: [{ name: 'left', accepts: ['metric'], max: 1, ...(left ? { anchor: { y: left } } : {}) }, { name: 'right', accepts: ['metric'], max: 1, ...(right ? { anchor: { y: right } } : {}) }] }] });
	const figures = { title: 'The spring move', blocks: [{ metric: { value: '14', label: 'Ovens moved' } }, { metric: { value: '2', label: 'New shifts' } }] };
	test('metric regions, middle beside none: the size and place of none beside none', () => {
		const none = compose(figures, metricPair()), both = compose(figures, metricPair('middle', 'middle'));
		for (const [left, right] of [['middle'], [undefined, 'middle']]) {
			const composed = compose(figures, metricPair(left, right)), label = `${left ?? 'none'} / ${right ?? 'none'}`;
			assert.deepEqual(sizes(composed), sizes(none), `${label}: one size`);
			assert.deepEqual(sizes(composed), sizes(both), `${label}: the size of middle beside middle`);
			for (const index of [0, 1]) near(body(composed)[index].box.y, body(none)[index].box.y, `${label}: block ${index} in the middle`);
		}
	});
	test('a split written middle over two texts: the size of no anchor, in the middle of the body', () => {
		const split = (y) => ({ name: 'Split', direction: 'column', regions: [{ name: 'title' }, { size: 4, direction: 'row', ...(y ? { anchor: { y } } : {}), regions: [{ name: 'left', accepts: ['text'], max: 1 }, { name: 'right', accepts: ['text'], max: 1 }] }] });
		const slide = { title: 'The spring move', blocks: [{ text: 'Moves in April.' }, { text: 'Crew starts at six.' }] };
		const none = compose(slide, split()), middle = compose(slide, split('middle')), high = compose(slide, split('top')), low = compose(slide, split('bottom'));
		assert.deepEqual(sizes(middle), sizes(none));
		near(top(middle), top(none), 'middle is the automatic middle', 4);
		assert.ok(top(high) < top(middle) - 50 && top(middle) < top(low) - 50, `top ${top(high)}, middle ${top(middle)}, bottom ${top(low)}`);
	});
});
