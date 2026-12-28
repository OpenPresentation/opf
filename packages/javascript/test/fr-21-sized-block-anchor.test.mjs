// FR-21 with FR-15: where a sized picture or shape block sits in its cell. It follows its own anchor, else its container's
// composition.anchor, else its layout region's anchor (x and y), and with no anchor anywhere it lines up with the text it belongs to (Q3):
// down its cell where the engine places the other blocks of its row (at the top of a row whose blocks start at the top, in the middle of
// an automatic row that centers short text), and across at the start edge of start-aligned text it is stacked with, else centered.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const compose = (slide) => composeSlide(slide, { width: 1280, height: 720 });
const item = (composed, path) => composed.items.find((entry) => entry.path === path);
const boxOf = (entry) => entry.image?.box ?? entry.shape?.box ?? entry.box;
const middle = (entry) => { const box = boxOf(entry); return box.y + box.height / 2; };
const near = (actual, expected, label, tolerance = 1) => assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not ${expected}`);
const picture = (extra = {}) => ({ image: { src: png, alt: 'Brown hills under a pink sky', shape: 'ellipse' }, size: { widthPx: 200 }, ...extra });
const words = { text: 'Eight counting points on the boardwalk, counted on foot by two people.' };
const badge = (extra = {}) => ({ shape: 'star5', size: { widthPx: 140 }, text: '42', ...extra });
const paragraph = { text: "Forty-two sites passed the season's audit, eight more than last year. Each one has a full set of spring and autumn counts." };

describe('a sized block follows its container\'s composition.anchor', () => {
	test('a row anchored y middle: the sized picture is centered down its cell, level with the text', () => {
		const slide = { title: 'The south marsh site', composition: { mode: 'row', anchor: { y: 'middle' } }, blocks: [words, picture()] };
		const composed = compose(slide), image = item(composed, 'slides.0.blocks.1.image'), text = item(composed, 'slides.0.blocks.0.text');
		near(boxOf(image).width, 200, 'drawn at its size');
		near(middle(image), middle(text), 'the picture and the text share a middle');
		// The text is centered in the body, so the picture is too: well under the body's top.
		const top = Math.min(boxOf(image).y, boxOf(text).y);
		assert.ok(boxOf(image).y > item(composed, 'slides.0.title').box.y + 150, `picture top ${boxOf(image).y}, text top ${top}`);
		// The reading order follows: no opf/reading-order for a picture drawn above the text it follows.
		const deck = { $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Sites', language: 'en-US', slides: [slide] };
		assert.deepEqual(validate(deck).findings.filter((finding) => finding.ruleId === 'opf/reading-order'), []);
	});
	test('a row anchored y bottom: the sized picture ends where the text ends', () => {
		const composed = compose({ title: 'The south marsh site', composition: { mode: 'row', anchor: { y: 'bottom' } }, blocks: [{ text: 'Eight counting points.' }, picture()] });
		const image = boxOf(item(composed, 'slides.0.blocks.1.image')), text = boxOf(item(composed, 'slides.0.blocks.0.text'));
		near(image.y + image.height, text.y + text.height, 'bottoms', 2);
	});
	test('a column anchored x end: the sized picture moves to the end of its cell, and the anchor is not reported as ignored', () => {
		const composed = compose({ title: 'Team', blocks: [{ composition: { mode: 'column', anchor: { x: 'end' } }, blocks: [picture(), { text: 'Eight counting points on the boardwalk.' }] }, { text: 'Beside the column.' }] });
		const image = boxOf(item(composed, 'slides.0.blocks.0.blocks.0.image')), group = composed.groups.find((entry) => entry.path === 'slides.0.blocks.0').contentBox;
		near(image.x + image.width, group.x + group.width, 'right edges');
		assert.deepEqual(composed.diagnostics.filter((entry) => entry.code === 'anchor-ignored'), []);
	});
});

describe('a sized block follows its layout region\'s anchor in both directions', () => {
	const layout = (anchor) => ({ name: 'Media beside text', direction: 'column', regions: [{ name: 'title' }, { direction: 'row', regions: [{ name: 'media', accepts: ['image', 'shape'], max: 1, ...(anchor ? { anchor } : {}) }, { name: 'body', accepts: ['text'], max: 1 }] }] });
	const placed = (anchor) => {
		const record = layout(anchor);
		const deck = { $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Regions', language: 'en-US', catalogs: { custom: { layouts: { media: record } } }, slides: [{ title: 'Survey site', layout: 'media', blocks: [picture({ size: { widthPx: 150 } }), { text: 'Surveyors count every nest from the boat in spring and autumn. The counts go into the site list the same evening.' }] }] };
		const composed = composeSlide(deck.slides[0], { presentation: deck, slideIndex: 0, layout: record });
		return { image: boxOf(item(composed, 'slides.0.blocks.0.image')), region: composed.regions.find((entry) => entry.name === 'media').box };
	};
	test('a region anchored x start or end moves the sized picture to that side of its region; none centers it', () => {
		const start = placed({ x: 'start' }), end = placed({ x: 'end' }), none = placed();
		near(start.image.x, start.region.x, 'start: left edges');
		near(end.image.x + end.image.width, end.region.x + end.region.width, 'end: right edges');
		near(none.image.x + none.image.width / 2, none.region.x + none.region.width / 2, 'no anchor: centered');
	});
	test('the block\'s own anchor x wins over its region\'s', () => {
		const record = layout({ x: 'end' });
		const deck = { $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Regions', language: 'en-US', catalogs: { custom: { layouts: { media: record } } }, slides: [{ title: 'Survey site', layout: 'media', blocks: [picture({ size: { widthPx: 150 }, anchor: { x: 'start' } }), { text: 'Surveyors count every nest from the boat in spring and autumn. The counts go into the site list the same evening.' }] }] };
		const composed = composeSlide(deck.slides[0], { presentation: deck, slideIndex: 0, layout: record });
		near(boxOf(item(composed, 'slides.0.blocks.0.image')).x, composed.regions.find((entry) => entry.name === 'media').box.x, 'own start');
	});
});

describe('with no anchor anywhere, a sized block sits where the engine places its row\'s other blocks', () => {
	test('an automatic row of a sized badge and a short paragraph: both in the middle, on one line', () => {
		const composed = compose({ title: 'Certified sites', blocks: [badge(), paragraph] });
		const star = item(composed, 'slides.0.blocks.0.shape'), text = item(composed, 'slides.0.blocks.1.text');
		near(boxOf(star).width, 140, 'drawn at its size');
		near(middle(star), middle(text), 'the badge and the paragraph share a middle');
	});
	test('a row whose text column starts at the top: the sized picture starts at the top with it', () => {
		const column = { composition: { mode: 'column' }, blocks: [{ text: [{ text: 'Twelve counting points', bold: true }] }, { text: 'The points run along the shore from the harbor wall to the lighthouse.' }, { bullets: ['First count in early May', 'Second count in late September'] }] };
		const composed = compose({ title: 'The north bay site', composition: { mode: 'row' }, blocks: [column, picture()] });
		near(boxOf(item(composed, 'slides.0.blocks.1.image')).y, boxOf(item(composed, 'slides.0.blocks.0.blocks.0.text')).y, 'tops');
	});
});

describe('a sized block\'s own anchor still wins', () => {
	test('anchor y top in a row anchored y middle: the picture stays at the top while the text is centered', () => {
		const composed = compose({ title: 'The south marsh site', composition: { mode: 'row', anchor: { y: 'middle' } }, blocks: [words, picture({ anchor: { y: 'top' } })] });
		const image = boxOf(item(composed, 'slides.0.blocks.1.image')), text = item(composed, 'slides.0.blocks.0.text');
		const centered = boxOf(item(compose({ title: 'The south marsh site', composition: { mode: 'row', anchor: { y: 'middle' } }, blocks: [words, picture()] }), 'slides.0.blocks.1.image'));
		assert.ok(image.y < centered.y - 100, `own top ${image.y}, container middle ${centered.y}`);
		assert.ok(middle(text) > image.y + image.height / 2 + 100, 'the text stays in the middle');
	});
	test('anchor y bottom in an automatic row: the badge goes to the bottom of its cell, under the paragraph\'s middle', () => {
		const composed = compose({ title: 'Certified sites', composition: { mode: 'row' }, blocks: [badge({ anchor: { y: 'bottom' } }), paragraph] });
		const star = item(composed, 'slides.0.blocks.0.shape'), text = item(composed, 'slides.0.blocks.1.text');
		assert.ok(middle(star) > middle(text) + 50, `badge ${middle(star)}, paragraph ${middle(text)}`);
	});
});

describe('with no anchor anywhere, a sized block stacked with start-aligned text takes that text\'s start edge (Q3)', () => {
	const mark = { shape: { name: 'ellipse', fill: 'accent1' }, size: { widthPx: 120 } };
	const log = { text: 'The ferry crew writes down every crossing, the weather and the number of passengers.' };
	const shapeBox = (composed, path = 'slides.0.blocks.0.shape') => boxOf(item(composed, path));
	test('a column of a sized mark over a start-aligned paragraph and a list: the mark starts at the text\'s left edge', () => {
		const composed = compose({ title: 'Ferry log', composition: { mode: 'column' }, blocks: [mark, log, { bullets: ['Morning crossing', 'Evening crossing'] }] });
		const shape = shapeBox(composed), text = boxOf(item(composed, 'slides.0.blocks.1.text'));
		near(shape.width, 120, 'drawn at its size');
		near(shape.x, text.x, 'left edges');
		assert.ok(shape.x + shape.width < composed.contentBox.x + composed.contentBox.width / 2, 'not centered');
	});
	test('with centered text the mark stays centered across its cell', () => {
		const composed = compose({ title: 'Ferry log', composition: { mode: 'column' }, blocks: [mark, { ...log, align: 'center' }] });
		const shape = shapeBox(composed), body = composed.contentBox;
		near(shape.x + shape.width / 2, body.x + body.width / 2, 'centers');
	});
	test('right to left, the start edge is the right edge', () => {
		const composed = composeSlide({ title: 'Ferry log', composition: { mode: 'column' }, blocks: [mark, log] }, { width: 1280, height: 720, direction: 'rtl' });
		const shape = shapeBox(composed), text = boxOf(item(composed, 'slides.0.blocks.1.text'));
		near(shape.x + shape.width, text.x + text.width, 'right edges');
	});
	test('a sized block alone, or stacked with no text, stays centered', () => {
		const alone = compose({ title: 'Ferry log', blocks: [mark] }), body = alone.contentBox;
		near(shapeBox(alone).x + shapeBox(alone).width / 2, body.x + body.width / 2, 'alone: centered');
		const marks = compose({ title: 'Ferry log', composition: { mode: 'column' }, blocks: [mark, { ...mark, fill: 'accent2' }] });
		for (const path of ['slides.0.blocks.0.shape', 'slides.0.blocks.1.shape']) near(shapeBox(marks, path).x + shapeBox(marks, path).width / 2, body.x + body.width / 2, `${path}: centered`);
	});
	test('beside text in a row the mark stays centered across its own cell', () => {
		const composed = compose({ title: 'Ferry log', composition: { mode: 'row', weights: [1, 1] }, blocks: [mark, log] });
		const shape = shapeBox(composed), text = boxOf(item(composed, 'slides.0.blocks.1.text')), body = composed.contentBox;
		const cellRight = text.x - (text.x - (body.x + body.width / 2)) * 2;
		near(shape.x + shape.width / 2, (body.x + cellRight) / 2, 'centered in its cell', 3);
	});
});

describe('in a layout region whose blocks are stacked in one column (review F1, F4)', () => {
	const record = (region = {}) => ({ name: 'One body', direction: 'column', regions: [{ name: 'title' }, { name: 'body', flow: 'column', ...region }] });
	const inRegion = (blocks, region, options = {}) => {
		const layout = record(region);
		const deck = { $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Region stack', language: options.direction === 'rtl' ? 'ar' : 'en-US', catalogs: { custom: { layouts: { one: layout } } }, slides: [{ title: 'Survey site', layout: 'one', blocks }] };
		const composed = composeSlide(deck.slides[0], { presentation: deck, slideIndex: 0, layout, width: 1280, height: 720, ...options });
		return { deck, composed, region: composed.regions.find((entry) => entry.name === 'body').box };
	};
	test('a sized mark over start-aligned text takes the text\'s start edge in the region', () => {
		const { composed, region } = inRegion([badge(), paragraph]);
		const shape = boxOf(item(composed, 'slides.0.blocks.0.shape')), text = boxOf(item(composed, 'slides.0.blocks.1.text'));
		near(shape.x, region.x, 'the region\'s left edge');
		near(shape.x, text.x, 'the text\'s left edge');
		assert.ok(shape.y + shape.height <= text.y + 1, 'stacked over the text');
	});
	test('right to left, the start edge is the region\'s right edge', () => {
		const { composed, region } = inRegion([badge(), paragraph], {}, { direction: 'rtl' });
		const shape = boxOf(item(composed, 'slides.0.blocks.0.shape'));
		near(shape.x + shape.width, region.x + region.width, 'the region\'s right edge');
	});
	test('the region\'s anchor x, or centered text, still places it', () => {
		const end = inRegion([badge(), paragraph], { anchor: { x: 'end' } }), endShape = boxOf(item(end.composed, 'slides.0.blocks.0.shape'));
		near(endShape.x + endShape.width, end.region.x + end.region.width, 'region anchored x end');
		const centered = inRegion([badge(), { ...paragraph, align: 'center' }]), shape = boxOf(item(centered.composed, 'slides.0.blocks.0.shape'));
		near(shape.x + shape.width / 2, centered.region.x + centered.region.width / 2, 'with centered text: centered');
	});
	test('a sized block\'s own anchor in a region of several blocks places it and is not reported as ignored; an unsized block\'s still is', () => {
		const { deck, composed, region } = inRegion([badge({ anchor: { x: 'end' } }), paragraph]);
		const shape = boxOf(item(composed, 'slides.0.blocks.0.shape'));
		near(shape.x + shape.width, region.x + region.width, 'its own end');
		assert.deepEqual(validate(deck).findings.filter((finding) => finding.ruleId === 'opf/anchor-ignored'), [], 'no anchor-ignored');
		const unsized = inRegion([badge(), { ...paragraph, anchor: { x: 'end' } }]);
		assert.deepEqual(validate(unsized.deck).findings.filter((finding) => finding.ruleId === 'opf/anchor-ignored').map((finding) => finding.path), ['/slides/0/blocks/1/anchor'], 'the text\'s anchor is still ignored there');
	});
});


// #1761: a sized block in a short column body under the slide's composition.anchor. The column's anchor places its blocks together at the
// heights they need (distributedColumn); a sized picture or shape needs the height its size gives it (placedNeed), not the height its
// proportions take across the whole column, which asked for more than the column, so the column gave up and LH-52 centered it whatever y said.
describe('#1761: a sized block in a short column body follows the column\'s anchor y', () => {
	const short = (y, blocks) => ({ title: 'Sites that passed', composition: { mode: 'column', ...(y ? { anchor: { y } } : {}) }, blocks });
	const placed = (y, blocks) => {
		const composed = compose(short(y, blocks)), shape = boxOf(item(composed, 'slides.0.blocks.0.shape'));
		const texts = blocks.slice(1).map((_, index) => item(composed, `slides.0.blocks.${index + 1}.text`).box);
		return { composed, shape, texts, top: shape.y, foot: Math.max(...texts.map((box) => box.y + box.height)) };
	};
	for (const [label, blocks] of [['a 140 px badge over one short line (the report)', [badge(), { text: 'Short.' }]], ['a badge over two short lines', [badge(), { text: 'Forty-two sites.' }, { text: 'Eight more than last year.' }]]]) {
		test(`${label}: top, middle and bottom give three boxes, each where y says, with no finding`, () => {
			const high = placed('top', blocks), middle = placed('middle', blocks), low = placed('bottom', blocks), none = placed(undefined, blocks);
			const body = high.composed.contentBox, heading = item(high.composed, 'slides.0.title').box, under = heading.y + heading.height;
			assert.ok(high.top < middle.top - 50 && middle.top < low.top - 50, `top ${high.top}, middle ${middle.top}, bottom ${low.top}`);
			assert.ok(high.top < under + 40, `top starts under the heading (${high.top})`);
			near(low.foot, body.y + body.height, 'bottom ends at the foot of the body', 2);
			near((middle.top + middle.foot) / 2, (high.top + body.y + body.height) / 2, 'middle is centered in the body under the heading', 3);
			// The blocks keep their sizes and their order, one gap apart, wherever the anchor puts them.
			for (const result of [high, middle, low]) {
				near(result.shape.width, 140, 'the badge keeps its size');
				assert.ok(result.texts[0].y > result.shape.y + result.shape.height, 'the text stays under the badge');
			}
			// Without an anchor the short column keeps the automatic place (LH-52's middle).
			near(none.top, middle.top, 'no anchor: the automatic middle', 4);
			for (const y of ['top', 'middle', 'bottom']) {
				const deck = { $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Sites', language: 'en-US', slides: [short(y, blocks)] };
				assert.deepEqual(validate(deck).findings.filter((finding) => finding.ruleId === 'opf/anchor-ignored' || finding.ruleId === 'opf/distribute-ignored'), [], `y ${y}: no ignored-key finding`);
			}
		});
	}
	test('side to side the badge keeps the start edge of the start-aligned text it is stacked with (FR-21 Q3)', () => {
		for (const y of ['top', 'middle', 'bottom']) {
			const { shape, texts } = placed(y, [badge(), { text: 'Short.' }]);
			near(shape.x, texts[0].x, `y ${y}: the badge's left edge is the text's`);
		}
		const centered = placed('bottom', [badge(), { text: 'Short.', align: 'center' }]);
		near(centered.shape.x + centered.shape.width / 2, centered.texts[0].x + centered.texts[0].width / 2, 'beside centered text it is centered');
	});
});
