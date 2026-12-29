// opf#250: `reveal`, and the clicks core works out from it for every engine.
import assert from 'node:assert/strict';
import test from 'node:test';
import { revealPlace, slideReveal, validate } from '../dist/index.js';
import { composeSlide } from '../dist/composition.js';

const chart = (type = 'column', extra = {}) => ({ type, alt: 'Sales', data: { columns: ['Quarter', 'North', 'South'], rows: [['Q1', 1, 2], ['Q2', 3, 4], ['Q3', 5, 6]] }, ...extra });
const deck = (slide) => ({ slides: [{ title: 'T', ...slide }] });
/** The clicks as short text: `0.list.1`, `frame 0.blocks.1`, `0.chart#0`. */
const clicks = (slide) => slideReveal(deck(slide), 0).steps.map(({ targets }) => targets.map((target) => `${target.frame ? 'frame ' : ''}${target.path.replace(/^slides\./, '')}${target.index === undefined ? '' : `#${target.index}`}${target.effect === 'fade' ? '' : ` ${target.effect}`}`));
const errors = (slide) => validate(deck(slide)).findings.filter((finding) => finding.severity === 'error').map((finding) => finding.path);
const problems = (slide) => validate(deck(slide)).findings.filter((finding) => finding.ruleId === 'opf/reveal-empty').map((finding) => `${finding.path}: ${finding.message}`);

test('a slide without a reveal has no clicks', () => {
	assert.deepEqual(slideReveal(deck({ list: ['a', 'b'] }), 0), { steps: [] });
	assert.deepEqual(slideReveal({ slides: [] }, 3), { steps: [] });
	assert.deepEqual(slideReveal(null, 0), { steps: [] });
});

test('items: the points of lists, bullets and timelines, in order; nested points come with their point', () => {
	assert.deepEqual(clicks({ bullets: ['a', 'b', 'c'], reveal: 'items' }), [['0.bullets.0'], ['0.bullets.1'], ['0.bullets.2']]);
	assert.deepEqual(clicks({ list: ['a', { text: 'a1', level: 1 }, { text: 'a2', level: 2 }, 'b'], reveal: 'items' }), [['0.list.0', '0.list.1', '0.list.2'], ['0.list.3']]);
	assert.deepEqual(clicks({ timeline: [{ what: 'a' }, { what: 'b' }], reveal: { by: 'items', effect: 'wipe' } }), [['0.timeline.0 wipe'], ['0.timeline.1 wipe']]);
	assert.deepEqual(clicks({ timeline: { events: [{ what: 'a' }, { what: 'b' }] }, reveal: 'items' }), [['0.timeline.events.0'], ['0.timeline.events.1']]);
	assert.deepEqual(clicks({ blocks: [{ text: 'x' }, { list: ['a'] }, { blocks: [{ bullets: ['b', 'c'] }] }], reveal: 'items' }), [['0.blocks.1.list.0'], ['0.blocks.2.blocks.0.bullets.0'], ['0.blocks.2.blocks.0.bullets.1']]);
});

test('blocks: each top block in turn; content on the slide itself is one block', () => {
	assert.deepEqual(clicks({ blocks: [{ text: 'x' }, { blocks: [{ text: 'y' }, { text: 'z' }] }], reveal: 'blocks' }), [['0.blocks.0'], ['0.blocks.1']]);
	assert.deepEqual(clicks({ chart: chart(), caption: 'c', reveal: 'blocks' }), [['0.chart', '0.caption']]);
});

test('series and categories build a chart; its axes are there from the start', () => {
	assert.deepEqual(clicks({ chart: chart(), reveal: 'series' }), [['0.chart#0'], ['0.chart#1']]);
	assert.deepEqual(clicks({ chart: chart(), reveal: 'categories' }), [['0.chart#0'], ['0.chart#1'], ['0.chart#2']]);
	assert.deepEqual(clicks({ chart: chart('pie'), reveal: 'categories' }).length, 3);
	const reveal = slideReveal(deck({ chart: chart(), reveal: 'series' }), 0);
	assert.deepEqual(revealPlace(reveal, 'slides.0.chart', { series: 1, category: 0 }), { step: 2, effect: 'fade' });
	assert.equal(revealPlace(reveal, 'slides.0.chart'), undefined);
	// A chart that cannot be shown in parts: everything at once on the slide, as a whole for its own block.
	assert.deepEqual(clicks({ chart: chart('waterfall'), reveal: 'series' }), []);
	assert.deepEqual(clicks({ blocks: [{ chart: chart('funnel'), reveal: 'series' }] }), [['0.blocks.0']]);
});

test('a shape that points at a chart value comes with the series or category of that value', () => {
	const at = (by, own, more = []) => slideReveal(deck({ blocks: [{ id: 'c', chart: chart() }], shapes: [{ id: 's', shape: 'rectangle', at: { block: 'c', ...own } }, ...more], reveal: by }), 0);
	const step = (reveal, index = 0) => revealPlace(reveal, `slides.0.shapes.${index}`)?.step;
	assert.equal(step(at('series', { point: 'Q1', series: 'South' })), 2);
	assert.equal(step(at('series', { point: 'Q3' })), 1, 'the first series without a name');
	assert.equal(step(at('categories', { point: 'Q3', series: 'North' })), 3);
	assert.equal(step(at('categories', { point: 1 })), 2);
	assert.equal(step(at('series', {})), undefined, 'a shape beside the whole chart is there with it');
	assert.equal(step(at('series', { point: 'Q9' })), undefined);
	assert.equal(step(at('categories', { point: 'Q2' }, [{ connector: { from: 's', to: 'c' } }]), 1), 2, 'its connector comes with it');
	const own = slideReveal(deck({ blocks: [{ id: 'c', chart: chart(), reveal: { by: 'series', step: 2 } }, { text: 'a', reveal: { step: 1 } }], shapes: [{ shape: 'rectangle', at: { block: 'c', point: 'Q1', series: 'South' } }] }), 0);
	assert.equal(step(own), 3, 'after the axes of a chart with a click of its own');
});

test('a block sets its own click, parts and effect', () => {
	assert.deepEqual(clicks({ blocks: [{ text: 'a', reveal: { step: 2 } }, { text: 'b', reveal: { step: 1, effect: 'wipe' } }, { text: 'c', reveal: { step: 2 } }, { text: 'd' }] }), [['0.blocks.1 wipe'], ['0.blocks.0', '0.blocks.2']]);
	assert.deepEqual(clicks({ blocks: [{ text: 'a', reveal: { step: 10 } }, { text: 'b', reveal: { step: 70 } }] }), [['0.blocks.0'], ['0.blocks.1']], 'numbers nobody uses are closed up');
	assert.deepEqual(clicks({ reveal: { by: 'blocks', effect: 'appear' }, blocks: [{ text: 'a', reveal: { step: 0 } }, { list: ['x', 'y'], reveal: 'items' }, { text: 'b' }] }),
		[['frame 0.blocks.1 appear', '0.blocks.1.list.0 appear'], ['0.blocks.1.list.1 appear'], ['0.blocks.2 appear']]);
	assert.deepEqual(clicks({ blocks: [{ chart: chart(), reveal: { by: 'series', step: 1 } }] }), [['frame 0.blocks.0', '0.blocks.0.chart#0'], ['0.blocks.0.chart#1']]);
	assert.deepEqual(clicks({ blocks: [{ blocks: [{ text: 'a' }, { text: 'b' }], reveal: 'blocks' }] }), [['0.blocks.0.blocks.0'], ['0.blocks.0.blocks.1']]);
});

test('a part inside another never comes before it, and takes its place without one of its own', () => {
	const slide = { blocks: [{ blocks: [{ text: 'a', reveal: { step: 1 } }, { text: 'b' }], reveal: { step: 3 } }, { text: 'c', reveal: { step: 2 } }] };
	assert.deepEqual(clicks(slide), [['0.blocks.1'], ['0.blocks.0', '0.blocks.0.blocks.0']]);
	const reveal = slideReveal(deck(slide), 0);
	assert.equal(revealPlace(reveal, 'slides.0.blocks.0.blocks.1.text').step, 2);
	assert.equal(revealPlace(reveal, 'slides.0.blocks.0.surface').step, 2);
	assert.equal(revealPlace(reveal, 'slides.0.title'), undefined);
	assert.equal(revealPlace(reveal, 'slides.0.blocks.10'), undefined);
});

test('validate accepts the forms and warns where nothing can appear in parts', () => {
	for (const reveal of ['items', { by: 'items', effect: 'appear' }]) assert.deepEqual(errors({ list: ['a'], reveal }), []);
	for (const reveal of ['points', { effect: 'spin', by: 'items' }, { step: 1 }]) assert.notDeepEqual(errors({ list: ['a'], reveal }), [], JSON.stringify(reveal));
	assert.deepEqual(problems({ list: ['a'], reveal: 'items' }), []);
	assert.deepEqual(problems({ text: 'x', reveal: 'items' }), ['/slides/0/reveal: Nothing here can appear by items, so the slide shows everything at once.']);
	assert.deepEqual(problems({ blocks: [{ text: 'x' }, { chart: chart() }], reveal: 'series' }), []);
	assert.deepEqual(problems({ blocks: [{ chart: chart('treemap'), reveal: 'series' }, { text: 'y', reveal: { step: 1 } }] }), ['/slides/0/blocks/0/reveal: This kind of chart cannot appear by series, so it appears as a whole.']);
});

test('a reveal changes nothing about the composed slide', () => {
	const plain = deck({ blocks: [{ list: ['a', 'b'] }, { text: 'x' }] }), shown = deck({ blocks: [{ list: ['a', 'b'], reveal: 'items' }, { text: 'x', reveal: { step: 1 } }], reveal: 'blocks' });
	const boxes = (document) => composeSlide(document.slides[0], { width: 1280, height: 720 }).items.map(({ path, box }) => [path, box]);
	assert.deepEqual(boxes(shown), boxes(plain));
});
