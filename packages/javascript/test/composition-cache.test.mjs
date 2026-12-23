// composeSlide keeps the compositions it made and gives one back when it is asked for the same slide, options and host answers again
// (src/composition-cache.ts). A caller must not be able to tell, except by the time it takes.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { composeSlide } from '../dist/composition.js';

const slide = () => ({ title: 'Revenue grew in every region', blocks: [{ items: ['North 12 %', 'South 9 %', 'West 4 %'] }, { text: 'Growth came from renewals, not from new customers.' }] });
/** A host measurement whose widths follow `em`, counting what it is asked. */
const host = (em = .5) => {
	const state = { em, asked: 0, texts: [], measurement: { measure: (text, size) => { state.asked++; state.texts.push(text); return [...text].length * size * state.em; } } };
	return state;
};
const compose = (input, state, extra = {}) => composeSlide(input, { width: 1280, height: 720, textMeasurement: state.measurement, ...extra });

describe('a slide composed again', () => {
	test('gives an equal composition of its own, which a caller may change', () => {
		const state = host(), first = compose(slide(), state), expected = structuredClone(first);
		const second = compose(slide(), state);
		assert.deepEqual(second, expected);
		second.items[0].box.x = -1;
		second.items.length = 1;
		first.items[0].box.y = -1;
		assert.deepEqual(compose(slide(), state), expected);
	});

	test('answers with the values of the slide it was given, not of the one composed first', () => {
		const state = host();
		compose(slide(), state);
		const input = slide(), result = compose(input, state);
		assert.equal(result.items.find((item) => item.field === 'items').value, input.blocks[0].items);
	});

	test('asks the host each question once', () => {
		const state = host();
		compose(slide(), state);
		const first = state.asked;
		state.asked = 0;
		state.texts = [];
		compose(slide(), state);
		assert.ok(state.asked > 0 && state.asked <= first, `${state.asked} of ${first} questions`);
	});
});

describe('a slide that is not the same is composed afresh', () => {
	const afresh = (input, state, extra) => compose(input, host(state.em), extra);

	test('when the slide object is changed in place', () => {
		const state = host(), input = slide();
		const before = compose(input, state);
		input.blocks[0].items.push('East 21 %');
		const after = compose(input, state);
		assert.notDeepEqual(after, before);
		assert.deepEqual(after, afresh(structuredClone(input), state));
	});

	test('when the host measures differently, as a browser does once a font has loaded', () => {
		const state = host(.5);
		const before = compose(slide(), state);
		state.em = .8;
		const after = compose(slide(), state);
		assert.notDeepEqual(after, before);
		assert.deepEqual(after, afresh(slide(), state));
	});

	test('when an option or the deck around the slide changes', () => {
		const state = host(), presentation = { language: 'en', slides: [slide()] };
		const options = { presentation, slideIndex: 0 };
		const before = compose(presentation.slides[0], state, options);
		assert.deepEqual(compose(presentation.slides[0], state, options), before);
		presentation.language = 'ar';
		const arabic = compose(presentation.slides[0], state, options);
		assert.notDeepEqual(arabic, before);
		assert.notDeepEqual(compose(presentation.slides[0], state, { ...options, width: 960 }), arabic);
	});
});

test('an error is thrown each time and leaves nothing behind', () => {
	const state = host(), failing = { measurement: { measure: () => Number.NaN } };
	for (let turn = 0; turn < 2; turn++) assert.throws(() => compose(slide(), failing), RangeError);
	assert.equal(compose(slide(), state).items.length > 0, true);
});

test('a host that throws on a later call throws from the composition', () => {
	const state = host();
	compose(slide(), state);
	const broken = { measurement: { measure: () => { throw new Error('the font is gone'); } } };
	assert.throws(() => compose(slide(), broken), /the font is gone/);
});
