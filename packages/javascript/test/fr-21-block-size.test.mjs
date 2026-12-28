// FR-21: `size` on picture and shape blocks. A sized block is drawn at its size, centered across its cell (at the start edge of start-aligned
// text it is stacked with, Q3) and at its layout region's
// anchor down it (top, middle or bottom; where none is set, where the cell's other blocks sit: fr-21-sized-block-anchor.test.mjs); a side left out follows the
// block's known proportions, and both sides are
// the frame unless the block sets aspectRatio. In a column a size that fixes the block's height gives the rest of the room to the blocks
// under it, and in a row or a grid column a size that fixes the width (Q5) gives the rest to the blocks beside it; a pixel size larger than the cell is drawn at the cell's size with
// opf/block-size-clamped. A block without `size` composes as before.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BLOCK_SIZE_KEY, blockSize, composeSlide, sizedBlockOffset, sizedBox } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const compose = (slide) => composeSlide(slide, { width: 1280, height: 720 });
const item = (composed, path) => composed.items.find((entry) => entry.path === path);
const near = (actual, expected, label, tolerance = 0.6) => assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not ${expected}`);
const deck = (slides) => ({ name: 'Sizes', language: 'en-US', slides });
const portrait = (extra = {}) => ({ image: { src: png, alt: 'A portrait of the team lead', shape: 'ellipse' }, ...extra });
const bio = { text: 'Ada Park leads the field team and plans every route.' };

describe('FR-21: the key and its reading', () => {
	test('the key is one constant, and blockSize reads only what the schema allows', () => {
		assert.equal(BLOCK_SIZE_KEY, 'size');
		assert.deepEqual(blockSize({ size: { widthPx: 150 } }), { widthPx: 150 });
		assert.deepEqual(blockSize({ size: { width: 0.6, heightPx: 90 } }), { width: 0.6, heightPx: 90 });
		assert.equal(blockSize({ size: {} }), undefined);
		assert.equal(blockSize({ size: { width: 2 } }), undefined);
		assert.equal(blockSize({}), undefined);
	});
	test('sizedBlockOffset follows the anchor along each direction it gives; left out, centered across and at the top', () => {
		const cell = { width: 400, height: 300 }, size = { width: 100, height: 100 };
		assert.deepEqual(sizedBlockOffset(cell, size), { x: 150, y: 0 }, 'no anchor: centered across, at the top');
		assert.deepEqual(sizedBlockOffset(cell, size, { y: 'top' }), { x: 150, y: 0 });
		assert.deepEqual(sizedBlockOffset(cell, size, { y: 'middle' }), { x: 150, y: 100 });
		assert.deepEqual(sizedBlockOffset(cell, size, { y: 'bottom' }), { x: 150, y: 200 });
		// The horizontal direction no key gives yet (FR-15's anchor.x will): start and end, mirrored for right-to-left.
		assert.deepEqual(sizedBlockOffset(cell, size, { x: 'start' }), { x: 0, y: 0 });
		assert.deepEqual(sizedBlockOffset(cell, size, { x: 'end' }), { x: 300, y: 0 });
		assert.deepEqual(sizedBlockOffset(cell, size, { x: 'start' }, true), { x: 300, y: 0 });
		assert.deepEqual(sizedBlockOffset(cell, size, { x: 'center', y: 'bottom' }), { x: 150, y: 200 });
	});
	test('sizedBox places the size by the anchor, at the top without one, and clamps a pixel size larger than the cell', () => {
		const cell = { x: 100, y: 50, width: 400, height: 300 };
		assert.deepEqual(sizedBox({ widthPx: 150 }, cell, 1), { box: { x: 225, y: 50, width: 150, height: 300 }, clamped: [] });
		// A side left out follows known proportions; the box sits where the anchor says, at the top without one.
		assert.deepEqual(sizedBox({ widthPx: 150 }, cell, 1, {}, 1).box, { x: 225, y: 50, width: 150, height: 150 });
		assert.deepEqual(sizedBox({ widthPx: 150 }, cell, 1, { y: 'top' }, 1).box, { x: 225, y: 50, width: 150, height: 150 });
		assert.deepEqual(sizedBox({ widthPx: 150 }, cell, 1, { y: 'middle' }, 1).box, { x: 225, y: 125, width: 150, height: 150 });
		assert.deepEqual(sizedBox({ widthPx: 150 }, cell, 1, { y: 'bottom' }, 1).box, { x: 225, y: 200, width: 150, height: 150 });
		// Proportions that do not fit keep the box inside the cell, and a pixel side they shrink is reported.
		assert.deepEqual(sizedBox({ widthPx: 400 }, cell, 1, { y: 'top' }, 1), { box: { x: 150, y: 50, width: 300, height: 300 }, clamped: [{ dimension: 'width', requestedPx: 400, cellPx: 300 }] });
		// A round picture 150 px wide in a 100 px tall cell: drawn 100 across, with the finding (150 is not wider than the cell).
		assert.deepEqual(sizedBox({ widthPx: 150 }, { x: 0, y: 0, width: 400, height: 100 }, 1, {}, 1), { box: { x: 150, y: 0, width: 100, height: 100 }, clamped: [{ dimension: 'width', requestedPx: 150, cellPx: 100 }] });
		assert.deepEqual(sizedBox({ heightPx: 200 }, { x: 0, y: 0, width: 100, height: 300 }, 1, {}, 1).clamped, [{ dimension: 'height', requestedPx: 200, cellPx: 100 }]);
		// A fraction the proportions shrink stays silent, as width 1 does.
		assert.deepEqual(sizedBox({ width: 1 }, { x: 0, y: 0, width: 400, height: 100 }, 1, {}, 1).clamped, []);
		// A height fraction follows the anchor as any other size does.
		assert.deepEqual(sizedBox({ width: 0.5, height: 0.5 }, cell, 1).box, { x: 200, y: 50, width: 200, height: 150 });
		assert.deepEqual(sizedBox({ width: 0.5, height: 0.5 }, cell, 1, { y: 'middle' }).box, { x: 200, y: 125, width: 200, height: 150 });
		const big = sizedBox({ widthPx: 900 }, cell, 2);
		assert.equal(big.box.width, 400);
		assert.deepEqual(big.clamped, [{ dimension: 'width', requestedPx: 900, cellPx: 200 }]);
	});
});

describe('FR-21: composition', () => {
	test('a 150 px round portrait in a column group: a circle 150 px across at the start edge of the text right under it', () => {
		const composed = compose({ title: 'Our team lead', blocks: [{ composition: { mode: 'column' }, blocks: [portrait({ size: { widthPx: 150 } }), bio] }, { text: 'A second block beside the person.' }] });
		const picture = item(composed, 'slides.0.blocks.0.blocks.0.image'), text = item(composed, 'slides.0.blocks.0.blocks.1.text');
		const group = composed.groups.find((entry) => entry.path === 'slides.0.blocks.0');
		near(picture.image.box.width, 150, 'width');
		near(picture.image.box.height, 150, 'height');
		// Q3: stacked with start-aligned text, it takes that text's left edge, not the middle of the group.
		near(picture.image.box.x, text.box.x, 'left edge of the text');
		near(picture.image.box.x, group.contentBox.x, 'left edge of the group');
		assert.equal(picture.image.shape.preset, 'ellipse');
		// The column measured the portrait at its height: the text starts one gap under it, not under an equal share of the group.
		assert.ok(text.box.y < picture.image.box.y + 150 + 40, `text at ${text.box.y}, portrait bottom ${picture.image.box.y + 150}`);
		const unsized = compose({ title: 'Our team lead', blocks: [{ composition: { mode: 'column' }, blocks: [portrait(), bio] }, { text: 'A second block beside the person.' }] });
		assert.ok(item(unsized, 'slides.0.blocks.0.blocks.0.image').image.box.width > 300, 'without a size the portrait fills its share');
	});
	test('a 150 px portrait in an automatic row takes 150 px, and the text beside it takes the rest', () => {
		const composed = compose({ title: 'Our team lead', blocks: [{ blocks: [portrait({ size: { widthPx: 150 } }), bio] }] });
		const picture = item(composed, 'slides.0.blocks.0.blocks.0.image'), text = item(composed, 'slides.0.blocks.0.blocks.1.text');
		near(picture.box.width, 150, 'cell width');
		near(picture.image.box.width, 150, 'frame');
		assert.ok(text.box.width > 900, `text width ${text.box.width}`);
	});
	test('a shape block at 0.6 of its cell width, at the start edge of the text under it', () => {
		const composed = compose({ title: 'Steps', blocks: [{ composition: { mode: 'column' }, blocks: [{ shape: 'rightArrow', size: { width: 0.6 }, text: 'Step three' }, { text: 'The third step ships the plan.' }] }, { text: 'Beside' }] });
		const group = composed.groups.find((entry) => entry.path === 'slides.0.blocks.0'), arrow = item(composed, 'slides.0.blocks.0.blocks.0.shape');
		near(arrow.shape.box.width, 0.6 * group.contentBox.width, 'width');
		near(arrow.shape.box.x, group.contentBox.x, 'start edge');
		// rightArrow's natural proportions are 2:1, so its height follows its width.
		near(arrow.shape.box.height, arrow.shape.box.width / 2, 'height');
		assert.equal(arrow.text?.lines?.length > 0 || arrow.text?.richLines?.length > 0, true);
	});
	test('a size on both sides is the frame: an oval 300 by 120, a rectangle 320 by 180', () => {
		const shapeOf = (block) => item(compose({ title: 'Mark', blocks: [block, { text: 'Beside the mark.' }] }), 'slides.0.blocks.0.shape').shape.box;
		const oval = shapeOf({ shape: 'ellipse', size: { widthPx: 300, heightPx: 120 } });
		near(oval.width, 300, 'oval width');
		near(oval.height, 120, 'oval height');
		const rect = shapeOf({ shape: 'rectangle', size: { widthPx: 320, heightPx: 180 } });
		near(rect.width, 320, 'rectangle width');
		near(rect.height, 180, 'rectangle height');
		// The block's own aspectRatio still wins inside the box.
		const square = shapeOf({ shape: { name: 'ellipse', aspectRatio: 1 }, size: { widthPx: 300, heightPx: 120 } });
		near(square.width, 120, 'aspectRatio width');
		near(square.height, 120, 'aspectRatio height');
	});
	test('a round picture sized on both sides is an oval of that size', () => {
		const composed = compose({ title: 'Mark', blocks: [portrait({ size: { widthPx: 300, heightPx: 120 } }), { text: 'Beside the mark.' }] });
		const picture = item(composed, 'slides.0.blocks.0.image');
		near(picture.image.box.width, 300, 'width');
		near(picture.image.box.height, 120, 'height');
		assert.equal(picture.image.shape.preset, 'ellipse');
	});
	test('without a region anchor a sized block sits at the top of its cell, centered across, whatever its size gives', () => {
		const top = compose({ title: 'The app', blocks: [{ image: { src: png, alt: 'The app', fit: 'contain', aspectRatio: 16 / 9 }, size: { width: 0.5 } }, { text: 'Surveyors log each count on a phone, offline, and the app uploads it when the boat is back in range.' }] });
		const picture = item(top, 'slides.0.blocks.0.image');
		near(picture.image.box.y, picture.box.y, 'the top of its cell', 1);
		near(picture.image.box.x + picture.image.box.width / 2, picture.box.x + picture.box.width / 2, 'the center of its cell', 1);
		// A height fraction is placed the same way.
		const share = compose({ title: 'Steps', blocks: [{ composition: { mode: 'column' }, blocks: [{ shape: 'rightArrow', size: { width: 0.6, height: 0.5 } }, { text: 'Under the arrow.' }] }, { text: 'Beside' }] });
		const arrow = item(share, 'slides.0.blocks.0.blocks.0.shape');
		near(arrow.shape.box.y, arrow.box.y, 'top of its cell', 1);
	});
	describe("a sized block follows its region's anchor", () => {
		// A layout record of a media region beside a text region; only the media region's anchor changes between the cases.
		const record = (anchor) => ({ id: 'media-beside', name: 'Media beside text', direction: 'column', regions: [{ name: 'title' }, { direction: 'row', regions: [{ name: 'media', accepts: ['image', 'shape'], max: 1, ...(anchor ? { anchor: { y: anchor } } : {}) }, { name: 'body', accepts: ['text'], max: 1 }] }] });
		const words = { text: 'Surveyors count every nest from the boat in spring and autumn. The counts go into the site list the same evening, and the season report compares each site with the year before.' };
		const picture = { image: { src: png, alt: 'Survey site', aspectRatio: 1.5 } };
		const composeIn = (anchor, block, options = {}) => composeSlide({ title: 'Survey site', blocks: [block, words] }, { width: 1280, height: 720, layout: record(anchor), ...options });
		const media = (composed) => composed.regions.find((region) => region.name === 'media').box;
		const cases = { top: (cell, box) => box.y - cell.y, middle: (cell, box) => box.y + box.height / 2 - (cell.y + cell.height / 2), bottom: (cell, box) => box.y + box.height - (cell.y + cell.height) };
		for (const anchor of ['top', 'middle', 'bottom']) {
			test(`a picture in a region anchored ${anchor}`, () => {
				const composed = composeIn(anchor, { ...picture, size: { width: 0.5 } });
				const cell = media(composed), drawn = item(composed, 'slides.0.blocks.0.image').image.box;
				near(drawn.width, cell.width / 2, 'half the cell');
				near(cases[anchor](cell, drawn), 0, `at the ${anchor}`, 1);
				near(drawn.x + drawn.width / 2, cell.x + cell.width / 2, 'centered across', 1);
			});
			test(`a shape in a region anchored ${anchor}`, () => {
				const composed = composeIn(anchor, { shape: 'rightArrow', size: { widthPx: 200 }, text: 'Next' });
				const cell = media(composed), drawn = item(composed, 'slides.0.blocks.0.shape').shape.box;
				near(drawn.width, 200, 'width');
				near(cases[anchor](cell, drawn), 0, `at the ${anchor}`, 1);
			});
		}
		test('a region with no anchor puts it at the top, centered across; the anchor of the record or a split counts as the region\'s', () => {
			const composed = composeIn(undefined, { ...picture, size: { width: 0.5 } });
			const cell = media(composed), drawn = item(composed, 'slides.0.blocks.0.image').image.box;
			near(cases.top(cell, drawn), 0, 'at the top', 1);
			near(drawn.x + drawn.width / 2, cell.x + cell.width / 2, 'centered across', 1);
			const inherited = composeSlide({ title: 'Survey site', blocks: [{ ...picture, size: { width: 0.5 } }, words] }, { width: 1280, height: 720, layout: { ...record(undefined), anchor: { y: 'bottom' } } });
			near(cases.bottom(media(inherited), item(inherited, 'slides.0.blocks.0.image').image.box), 0, "at the record's bottom", 1);
		});
		test('in a right-to-left deck the block stays centered across, as no key gives a horizontal anchor yet', () => {
			const composed = composeIn('top', { ...picture, size: { width: 0.5 } }, { direction: 'rtl' });
			const cell = media(composed), drawn = item(composed, 'slides.0.blocks.0.image').image.box;
			near(drawn.x + drawn.width / 2, cell.x + cell.width / 2, 'centered across', 1);
		});
		test('without a size the picture fills its cell as before, whatever the anchor', () => {
			for (const anchor of ['top', 'bottom', undefined]) {
				const composed = composeIn(anchor, picture), plain = item(composed, 'slides.0.blocks.0.image');
				assert.deepEqual(plain.box, media(composed), String(anchor));
			}
		});
	});
	test("a one-sided size on a picture of unknown proportions keeps the cell's height, with its caption at the cell's foot", () => {
		// A file core cannot read (not a data: URL) and no aspectRatio: the frame is 150 px wide and as tall as the cell.
		const slide = (extra) => ({ title: 'The app', blocks: [{ image: { src: 'https://example.com/app.png', alt: 'The app', fit: 'contain' }, size: { widthPx: 150 }, caption: 'The site list', ...extra }, { text: 'Surveyors log each count on a phone.' }] });
		const strip = item(compose(slide({})), 'slides.0.blocks.0.image');
		near(strip.image.box.width, 150, 'width');
		assert.ok(strip.image.box.height > 300, `a strip ${strip.image.box.height} px tall`);
		assert.ok(strip.caption.box.y >= strip.image.box.y + strip.image.box.height, 'the caption is under the strip');
		// With its proportions given, the frame is the picture's shape and the caption sits right under it.
		const known = item(compose(slide({ aspectRatio: 1.5 })), 'slides.0.blocks.0.image');
		near(known.image.box.height, 100, 'height from aspectRatio');
		assert.ok(known.caption.box.y < known.image.box.y + 100 + 30, `caption at ${known.caption.box.y}`);
	});
	test('a pixel size larger than the cell is drawn at the cell and reported, without refusing a strict slide', () => {
		const slide = { title: 'Big', composition: { overflow: 'error' }, blocks: [{ shape: 'rectangle', size: { widthPx: 1200 } }, { text: 'Beside' }] };
		const composed = compose(slide);
		const shape = item(composed, 'slides.0.blocks.0.shape');
		assert.ok(shape.shape.box.width <= composed.contentBox.width + 0.5);
		assert.deepEqual(composed.diagnostics.filter((entry) => entry.code === 'block-size-clamped').map((entry) => entry.path), ['slides.0.blocks.0.size']);
		const findings = validate(deck([slide])).findings.filter((finding) => finding.ruleId === 'opf/block-size-clamped');
		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, 'warning');
		assert.equal(findings[0].path, '/slides/0/blocks/0/size');
	});
	test('a sized picture takes no automatic track at the slide edge, and its caption sits under it', () => {
		const composed = compose({ title: 'Our mark', blocks: [{ image: { src: png, alt: 'The mark' }, size: { widthPx: 200, heightPx: 100 }, caption: 'The mark in its final colors' }, { text: 'The mark is used on every cover.' }] });
		const picture = item(composed, 'slides.0.blocks.0.image');
		assert.equal(picture.image.placement, undefined);
		near(picture.box.width, 200, 'width');
		near(picture.box.height, 100, 'height');
		const drawn = picture.image.picture?.image ?? picture.image.box;
		assert.ok(picture.caption.box.y >= drawn.y + drawn.height && picture.caption.box.y < drawn.y + drawn.height + 30, `caption at ${picture.caption.box.y}, picture bottom ${drawn.y + drawn.height}`);
		near(picture.caption.box.x, drawn.x, 'the caption starts at the picture');
		assert.ok(picture.caption.box.width <= drawn.width + 0.5, 'the caption is as wide as the picture');
	});
	test('a sized picture is not a team portrait', () => {
		const team = (size) => ({ title: 'Team', blocks: ['Ada Park', 'Ben Ito', 'Cleo Ruiz'].map((name) => ({ blocks: [portrait(size ? { size } : {}), { text: name }] })) });
		const sized = compose(team({ widthPx: 120 }));
		for (const index of [0, 1, 2]) near(item(sized, `slides.0.blocks.${index}.blocks.0.image`).image.box.width, 120, `person ${index}`);
	});
	test('one sized picture turns the automatic team off for every card', () => {
		const people = (sizes) => ({ title: 'Team', blocks: ['Ada Park', 'Ben Ito', 'Cleo Ruiz'].map((name, index) => ({ blocks: [{ image: { src: png, alt: name }, ...(sizes[index] ? { size: sizes[index] } : {}) }, { list: [{ text: name, description: 'Field lead' }] }] })) });
		const preset = (composed, index) => item(composed, `slides.0.blocks.${index}.blocks.0.image`).image.shape?.preset;
		assert.equal(preset(compose(people([])), 0), 'roundRect', 'without a size the pictures are team portraits in rounded frames');
		const mixed = compose(people([undefined, undefined, { widthPx: 120 }]));
		assert.deepEqual([preset(mixed, 0), preset(mixed, 1)], ['rect', 'rect'], 'one sized picture: the other people are plain pictures too');
	});
	test('an empty size draws the block as if it had none', () => {
		const slide = (extra) => ({ title: 'Steps', blocks: [{ shape: 'chevron', text: 'Plan', ...extra }, { text: 'Then build.' }] });
		assert.deepEqual(compose(slide({ size: {} })).items, compose(slide({})).items);
	});
});

describe('FR-21 (Q5): a pixel width narrows its track in every row and grid column', () => {
	const beacon = { shape: 'roundedRectangle', size: { widthPx: 200 }, text: 'Open' };
	const tide = { text: 'High water reaches the north quay twice a day; the crew moves the boats an hour before it.' };
	const boxOf = (entry) => entry.image?.box ?? entry.shape?.box ?? entry.box;
	test('a row (mode row) of a 200 px shape beside text: the shape claims 200 px and the text takes the rest', () => {
		const composed = compose({ title: 'Harbor', composition: { mode: 'row' }, blocks: [beacon, tide] });
		const shape = boxOf(item(composed, 'slides.0.blocks.0.shape')), text = item(composed, 'slides.0.blocks.1.text').box, body = composed.contentBox;
		near(shape.width, 200, 'shape width');
		near(shape.x, body.x, 'the shape starts the row', 1);
		near(text.x + text.width, body.x + body.width, 'the text reaches the end of the row', 1);
		const between = text.x - (shape.x + shape.width);
		assert.ok(between > 0 && between < 60, `one gap between them: ${between}`);
		assert.ok(text.width > body.width - 200 - 60, `the text takes the rest: ${text.width}`);
	});
	test('right to left, the narrowed shape is the first cell from the right', () => {
		const composed = composeSlide({ title: 'Harbor', composition: { mode: 'row' }, blocks: [beacon, tide] }, { width: 1280, height: 720, direction: 'rtl' });
		const shape = boxOf(item(composed, 'slides.0.blocks.0.shape')), body = composed.contentBox;
		near(shape.x + shape.width, body.x + body.width, 'right edge', 1);
	});
	test('a 2-column grid whose first column holds 300 px pictures: that column is 300 px wide and the text column takes the rest', () => {
		const picture = (alt) => ({ image: { src: png, alt, aspectRatio: 1.5 }, size: { widthPx: 300 } });
		const composed = compose({ title: 'Harbor', composition: { mode: 'grid', columns: 2 }, blocks: [picture('The north quay at low water'), tide, picture('The boat shed in the rain'), { text: 'The shed holds four boats over the winter.' }] });
		const body = composed.contentBox;
		for (const [image, text] of [[0, 1], [2, 3]]) {
			const frame = item(composed, `slides.0.blocks.${image}.image`), words = item(composed, `slides.0.blocks.${text}.text`).box;
			near(frame.box.width, 300, `picture ${image}: its cell`);
			near(frame.box.x, body.x, `picture ${image}: at the start`, 1);
			assert.ok(words.width > body.width - 300 - 60, `text ${text} takes the rest: ${words.width}`);
		}
		assert.equal(composed.flows.find((flow) => flow.path === 'slides.0').columns[0].size, item(composed, 'slides.0.blocks.0.image').box.width);
	});
	// A 3:2 picture file, so a picture shown whole fills its 3:2 frame and its caption is as wide as the frame.
	const wide = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAEElEQVR4nGOIqpgGQQxwFgBTDAhxh1IBrwAAAABJRU5ErkJggg==';
	const harbor = (extra = {}, composition = {}) => {
		const picture = (alt) => ({ image: { src: wide, alt, aspectRatio: 1.5 }, size: { widthPx: 300 }, ...extra });
		return compose({ title: 'Harbor', composition: { mode: 'grid', columns: 2, ...composition }, blocks: [picture('The north quay'), tide, picture('The boat shed'), { text: 'The shed holds four boats.' }, picture('The slipway'), { text: 'The slip opens in April.' }] });
	};
	const columnsOf = (composed) => composed.flows.find((flow) => flow.path === 'slides.0').columns;
	test('a picture its row holds lower than it asks for: the column is the width it is drawn at, with no air beside it', () => {
		// widthPx 300 at 3:2 needs 200 px of height; three rows of a 2-column grid give it about 156, so it is drawn about 233 wide.
		for (const [name, composed] of [['plain', harbor()], ['short caption', harbor({ caption: 'Low water' })]]) {
			const body = composed.contentBox, columns = columnsOf(composed);
			for (const index of [0, 2, 4]) {
				const frame = item(composed, `slides.0.blocks.${index}.image`).box, words = item(composed, `slides.0.blocks.${index + 1}.text`).box;
				assert.ok(frame.width < 290, `${name} ${index}: held by the row's height (${frame.width})`);
				near(frame.width / frame.height, 1.5, `${name} ${index}: its proportions`, 0.02);
				near(columns[0].size, frame.width, `${name} ${index}: the column is the drawn width`, 1);
				near(frame.x, body.x, `${name} ${index}: at the start`, 1);
				near(words.x + words.width, body.x + body.width, `${name} ${index}: the text takes the rest`, 1);
			}
		}
	});
	// The lead's rule (0.38): a caption is content that needs width. The column narrows only while every caption still fits its band at
	// its size; the same grid with authored weights (which narrow nothing) is the layout before narrowing.
	const captionOf = (composed, index) => item(composed, `slides.0.blocks.${index}.image`).caption;
	test('a caption that fits before narrowing keeps fitting: the column narrows only as far as the caption allows', () => {
		// Two lines under a 233 px picture; at the drawn width it would wrap to three, more than its band.
		const caption = { caption: 'The north quay at low water seen from the' };
		const composed = harbor(caption), before = harbor(caption, { weights: [1, 1] });
		const column = columnsOf(composed)[0].size, frame = item(composed, 'slides.0.blocks.0.image').box, label = captionOf(composed, 0);
		assert.ok(column < columnsOf(before)[0].size - 100, `the column still narrows (${column})`);
		assert.ok(column > frame.width + 50, `but no further than the caption allows (${column} beside a ${frame.width} px picture)`);
		assert.equal(label.overflow, false, 'the caption fits its band');
		assert.equal(label.fontSize, captionOf(before, 0).fontSize, 'at the size it had before narrowing');
		assert.ok(label.box.y + label.fit.lines.length * label.fontSize * 1.22 <= item(composed, 'slides.0.blocks.2.image').box.y, 'above the next row\'s picture');
		assert.equal(composed.diagnostics.filter((entry) => entry.code === 'text-overflow').length, 0, 'and nothing reports an overflow');
		// A caption that fits at the drawn width narrows the column all the way (the picture's own width).
		const short = harbor({ caption: 'The north quay at low water' });
		near(columnsOf(short)[0].size, item(short, 'slides.0.blocks.0.image').box.width, 'a two-line caption at the drawn width', 1);
	});
	test('a caption that does not fit even before narrowing: the column keeps its cells, and the caption is set as without narrowing', () => {
		const caption = { caption: 'The north quay at low water, seen from the harbor office on a gray morning' };
		const composed = harbor(caption), before = harbor(caption, { weights: [1, 1] });
		assert.deepEqual(columnsOf(composed).map((entry) => Math.round(entry.size)), columnsOf(before).map((entry) => Math.round(entry.size)), 'the columns stay equal');
		for (const index of [0, 2, 4]) {
			const label = captionOf(composed, index), reference = captionOf(before, index);
			assert.equal(label.fontSize, reference.fontSize, `${index}: the caption keeps its size`);
			assert.deepEqual(label.fit.lines, reference.fit.lines, `${index}: and its lines`);
			assert.deepEqual(item(composed, `slides.0.blocks.${index}.image`).box, item(before, `slides.0.blocks.${index}.image`).box, `${index}: the picture stays where it was`);
		}
	});
	test('a grid of 300 px pictures with no caption still narrows to 300', () => {
		const picture = (alt) => ({ image: { src: wide, alt, aspectRatio: 1.5 }, size: { widthPx: 300 } });
		const composed = compose({ title: 'Harbor', composition: { mode: 'grid', columns: 2 }, blocks: [picture('The north quay'), tide, picture('The boat shed'), { text: 'The shed holds four boats.' }] });
		near(columnsOf(composed)[0].size, 300, 'the picture column');
		near(item(composed, 'slides.0.blocks.0.image').box.width, 300, 'the picture');
	});
	test("a layout record's own regions and a slide's named grid cells keep their cells (0.38)", () => {
		const picture = { image: { src: png, alt: 'The north quay at low water' }, size: { widthPx: 300 } };
		const layout = { name: 'Two columns', direction: 'column', regions: [{ name: 'title' }, { direction: 'row', regions: [{ name: 'media', accepts: ['image', 'shape'], max: 1 }, { name: 'body', accepts: ['text'], max: 1 }] }] };
		const presentation = { name: 'Regions', language: 'en-US', catalogs: { custom: { layouts: { cols: layout } } }, slides: [{ title: 'Harbor', layout: 'cols', blocks: [picture, tide] }] };
		const regions = composeSlide(presentation.slides[0], { presentation, slideIndex: 0, layout, width: 1280, height: 720 });
		const media = regions.regions.find((region) => region.name === 'media').box, body = regions.regions.find((region) => region.name === 'body').box;
		near(media.width, body.width, 'the two regions stay equal', 1);
		near(item(regions, 'slides.0.blocks.1.text').box.width, body.width, 'the text keeps its region', 1);
		assert.ok(item(regions, 'slides.0.blocks.0.image').box.width <= 300.6, 'the picture is drawn at its size inside its region');
		const cells = compose({ title: 'Harbor', blocks: [{ ...picture, region: 'start' }, { ...tide, region: 'center+end' }] });
		const frame = item(cells, 'slides.0.blocks.0.image').box, words = item(cells, 'slides.0.blocks.1.text').box, content = cells.contentBox;
		assert.ok(words.x - content.x > 300 + 60, `the text keeps the center and end cells, not the picture's spare width (${words.x - content.x})`);
		near(frame.width, 300, 'the picture is drawn at its size in its cell', 1);
	});
	test('a column that also holds text keeps its width, and authored weights win', () => {
		const picture = { image: { src: png, alt: 'The north quay at low water' }, size: { widthPx: 300 } };
		const mixed = compose({ title: 'Harbor', composition: { mode: 'grid', columns: 2 }, blocks: [picture, tide, tide, tide] });
		near(item(mixed, 'slides.0.blocks.1.text').box.width, item(mixed, 'slides.0.blocks.2.text').box.width, 'equal columns', 1);
		const weighted = compose({ title: 'Harbor', composition: { mode: 'row', weights: [1, 1] }, blocks: [beacon, tide] });
		assert.ok(item(weighted, 'slides.0.blocks.1.text').box.width < weighted.contentBox.width * 0.55, 'the weights keep the text to its half');
	});
});

describe('FR-21: validation', () => {
	const errors = (block) => validate(deck([{ title: 'T', blocks: [block, { text: 'Beside' }] }])).findings.filter((finding) => finding.severity === 'error');
	test('a size on an image or shape block is valid', () => {
		assert.deepEqual(errors(portrait({ size: { widthPx: 150 } })), []);
		assert.deepEqual(errors({ shape: 'rightArrow', size: { width: 0.6 }, text: 'Go' }), []);
		assert.deepEqual(errors({ shape: { path: 'M0 0 L1 0 L1 1 Z' }, size: { heightPx: 80 } }), []);
		assert.deepEqual(errors({ shape: 'rectangle', size: { widthPx: 320, heightPx: 180 } }), []);
	});
	test('a size on a text block is an option of image and shape blocks on the wrong payload', () => {
		const found = errors({ text: 'Body', size: { widthPx: 150 } });
		assert.deepEqual(found.map((finding) => [finding.ruleId, finding.path]), [['opf/image-option-unsupported-payload', '/slides/0/blocks/0/size']]);
		assert.match(found[0].message, /an image or shape block/);
	});
	test('a dimension written both ways, a fraction over 1, a pixel size over 1280 and an empty size are schema errors', () => {
		assert.ok(errors(portrait({ size: { width: 0.5, widthPx: 150 } })).some((finding) => finding.path.startsWith('/slides/0/blocks/0/size')));
		assert.ok(errors(portrait({ size: { width: 1.5 } })).some((finding) => finding.path.startsWith('/slides/0/blocks/0/size')));
		assert.ok(errors(portrait({ size: { widthPx: 1500 } })).some((finding) => finding.path.startsWith('/slides/0/blocks/0/size')));
		assert.ok(errors(portrait({ size: {} })).some((finding) => finding.path.startsWith('/slides/0/blocks/0/size')));
	});
	test('a placed picture takes no size', () => {
		const found = errors({ image: { src: png, alt: 'Field', placement: { edge: 'start' } }, size: { widthPx: 150 } });
		assert.deepEqual(found.map((finding) => [finding.ruleId, finding.path]), [['opf/image-placement-invalid', '/slides/0/blocks/0/size']]);
		assert.match(found[0].message, /band/);
	});
	test("a person's portrait takes no size", () => {
		const found = errors({ blocks: [{ image: { src: png, alt: 'Ada Park', portrait: 'top' }, size: { widthPx: 150 } }, { text: 'Ada Park' }] });
		assert.deepEqual(found.map((finding) => [finding.ruleId, finding.path]), [['opf/image-placement-invalid', '/slides/0/blocks/0/blocks/0/size']]);
		assert.match(found[0].message, /portrait/);
	});
});

describe('FR-21: Markdown and YAML', () => {
	test('a size on a picture and on a shape round-trips', async () => {
		const { fromMarkdown, toMarkdown } = await import('../dist/markdown.js');
		const { fromYaml, toYaml } = await import('../dist/yaml.js');
		const value = deck([
			{ title: 'Our team lead', blocks: [{ blocks: [portrait({ size: { widthPx: 150 } }), bio] }] },
			{ title: 'Steps', blocks: [{ shape: 'rightArrow', size: { width: 0.6 }, text: 'Step three' }, { text: 'The third step ships the plan.' }] },
		]);
		const blocks = (presentation) => presentation.slides.map((slide) => slide.blocks);
		for (const back of [fromYaml(toYaml(value).yaml), fromMarkdown(toMarkdown(value).markdown, {})]) {
			assert.deepEqual(back.findings.filter((finding) => finding.severity === 'error'), []);
			assert.deepEqual(blocks(back.presentation), blocks(value));
		}
	});
});
