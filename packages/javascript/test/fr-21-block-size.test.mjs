// FR-21: `size` on picture and shape blocks. A sized block is drawn at its size, centered in its cell; in a column a size that fixes the
// block's height (or in an automatic row its width) gives the rest of the room to the blocks beside it; a pixel size larger than the
// cell is drawn at the cell's size with opf/block-size-clamped. A block without `size` composes as before.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BLOCK_SIZE_KEY, blockSize, composeSlide, sizedBox } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const compose = (slide) => composeSlide(slide, { width: 1280, height: 720 });
const item = (composed, path) => composed.items.find((entry) => entry.path === path);
const near = (actual, expected, label, tolerance = 0.6) => assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not ${expected}`);
const deck = (slides) => ({ name: 'Sizes', language: 'en-US', slides });
const portrait = (extra = {}) => ({ image: { src: png, alt: 'A portrait of the team lead' }, shape: 'ellipse', ...extra });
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
	test('sizedBox centers the size in the cell and clamps a pixel size larger than the cell', () => {
		const cell = { x: 100, y: 50, width: 400, height: 300 };
		assert.deepEqual(sizedBox({ widthPx: 150 }, cell, 1), { box: { x: 225, y: 50, width: 150, height: 300 }, clamped: [] });
		assert.deepEqual(sizedBox({ width: 0.5, height: 0.5 }, cell, 1).box, { x: 200, y: 125, width: 200, height: 150 });
		const big = sizedBox({ widthPx: 900 }, cell, 2);
		assert.equal(big.box.width, 400);
		assert.deepEqual(big.clamped, [{ dimension: 'width', requestedPx: 900, cellPx: 200 }]);
	});
});

describe('FR-21: composition', () => {
	test('a 150 px round portrait in a column group: a circle 150 px across, centered, with the text right under it', () => {
		const composed = compose({ title: 'Our team lead', blocks: [{ composition: { mode: 'column' }, blocks: [portrait({ size: { widthPx: 150 } }), bio] }, { text: 'A second block beside the person.' }] });
		const picture = item(composed, 'slides.0.blocks.0.blocks.0.image'), text = item(composed, 'slides.0.blocks.0.blocks.1.text');
		const group = composed.groups.find((entry) => entry.path === 'slides.0.blocks.0');
		near(picture.image.box.width, 150, 'width');
		near(picture.image.box.height, 150, 'height');
		near(picture.image.box.x + 75, group.contentBox.x + group.contentBox.width / 2, 'centered');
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
	test('a shape block at 0.6 of its cell width', () => {
		const composed = compose({ title: 'Steps', blocks: [{ composition: { mode: 'column' }, blocks: [{ shape: 'rightArrow', size: { width: 0.6 }, text: 'Step three' }, { text: 'The third step ships the plan.' }] }, { text: 'Beside' }] });
		const group = composed.groups.find((entry) => entry.path === 'slides.0.blocks.0'), arrow = item(composed, 'slides.0.blocks.0.blocks.0.shape');
		near(arrow.shape.box.width, 0.6 * group.contentBox.width, 'width');
		near(arrow.shape.box.x + arrow.shape.box.width / 2, group.contentBox.x + group.contentBox.width / 2, 'centered');
		// rightArrow's natural proportions are 2:1, so its height follows its width.
		near(arrow.shape.box.height, arrow.shape.box.width / 2, 'height');
		assert.equal(arrow.text?.lines?.length > 0 || arrow.text?.richLines?.length > 0, true);
	});
	test('a size in both dimensions frames the preset inside the sized box', () => {
		const composed = compose({ title: 'Mark', blocks: [{ shape: 'ellipse', size: { widthPx: 300, heightPx: 120 } }, { text: 'Beside the mark.' }] });
		const mark = item(composed, 'slides.0.blocks.0.shape');
		near(mark.shape.box.width, 120, 'width');
		near(mark.shape.box.height, 120, 'height');
	});
	test('a pixel size larger than the cell is drawn at the cell and reported, without refusing a strict slide', () => {
		const slide = { title: 'Big', composition: { overflow: 'error' }, blocks: [{ shape: 'rect', size: { widthPx: 1200 } }, { text: 'Beside' }] };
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
	test('an empty size draws the block as if it had none', () => {
		const slide = (extra) => ({ title: 'Steps', blocks: [{ shape: 'chevron', text: 'Plan', ...extra }, { text: 'Then build.' }] });
		assert.deepEqual(compose(slide({ size: {} })).items, compose(slide({})).items);
	});
});

describe('FR-21: validation', () => {
	const errors = (block) => validate(deck([{ title: 'T', blocks: [block, { text: 'Beside' }] }])).findings.filter((finding) => finding.severity === 'error');
	test('a size on an image or shape block is valid', () => {
		assert.deepEqual(errors(portrait({ size: { widthPx: 150 } })), []);
		assert.deepEqual(errors({ shape: 'rightArrow', size: { width: 0.6 }, text: 'Go' }), []);
		assert.deepEqual(errors({ path: 'M0 0 L1 0 L1 1 Z', size: { heightPx: 80 } }), []);
	});
	test('a size on a text block is an image option on the wrong payload', () => {
		const found = errors({ text: 'Body', size: { widthPx: 150 } });
		assert.deepEqual(found.map((finding) => [finding.ruleId, finding.path]), [['opf/image-option-unsupported-payload', '/slides/0/blocks/0/size']]);
	});
	test('a dimension written both ways, a fraction over 1 and an empty size are schema errors', () => {
		assert.ok(errors(portrait({ size: { width: 0.5, widthPx: 150 } })).some((finding) => finding.path.startsWith('/slides/0/blocks/0/size')));
		assert.ok(errors(portrait({ size: { width: 1.5 } })).some((finding) => finding.path.startsWith('/slides/0/blocks/0/size')));
		assert.ok(errors(portrait({ size: {} })).some((finding) => finding.path.startsWith('/slides/0/blocks/0/size')));
	});
	test('a placed picture takes no size', () => {
		const found = errors({ image: { src: png, alt: 'Field' }, placement: { edge: 'start' }, size: { widthPx: 150 } });
		assert.deepEqual(found.map((finding) => [finding.ruleId, finding.path]), [['opf/image-placement-invalid', '/slides/0/blocks/0/size']]);
		assert.match(found[0].message, /band/);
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
