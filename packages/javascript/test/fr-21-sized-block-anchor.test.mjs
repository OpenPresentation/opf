// FR-21 with FR-15: where a sized picture or shape block sits in its cell. It follows its own anchor, else its container's
// composition.anchor, else its layout region's anchor (x and y), and with no anchor anywhere it sits where the engine places the other blocks
// of its row: at the top of a row whose blocks start at the top, in the middle of an automatic row that centers short text.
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
const picture = (extra = {}) => ({ image: { src: png, alt: 'Brown hills under a pink sky' }, shape: 'ellipse', size: { widthPx: 200 }, ...extra });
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
