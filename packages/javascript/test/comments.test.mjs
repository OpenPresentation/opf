// opf#1297: the deck's review comments: what they name, how they follow an edit, and that nothing else reads them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyPatch, fill, locateComments, merge, moveComments, parse, resolveVariables, stats, stringify, validate } from '../dist/index.js';

const by = (text, target = {}, more = {}) => ({ ...target, author: 'Dana', created: '2026-12-21T09:00:00Z', text, ...more });
const deck = (comments) => ({
	name: 'Review',
	slides: [
		{ id: 'results', title: 'Results', blocks: [{ id: 'pass', text: '94% pass' }, { id: 'group', blocks: [{ id: 'inner', text: 'Inside' }, { text: 'Beside' }] }] },
		{ title: 'No id', blocks: [{ id: 'loose', text: 'On a slide without an id' }, { text: 'Second' }], shapes: [{ id: 'badge', shape: 'ellipse', x: 0.8, y: 0.8, width: 0.1, height: 0.1 }] },
	],
	comments,
});
const all = [by('Deck'), by('Slide', { slide: 'results' }), by('Block', { block: 'pass' }), by('Nested', { block: 'inner' }), by('Shape', { block: 'badge' })];
const findings = (document, options) => validate(document, options).findings.filter((entry) => entry.path.startsWith('/comments'));

test('a comment is about the deck, a slide, a block, a nested block or an overlay shape', () => {
	const document = deck(all);
	assert.deepEqual(findings(document), []);
	assert.deepEqual(locateComments(document).map(({ about, slideIndex, pointer }) => [about, slideIndex, pointer]), [
		['deck', undefined, undefined],
		['slide', 0, '/slides/0'],
		['block', 0, '/slides/0/blocks/0'],
		['block', 0, '/slides/0/blocks/1/blocks/0'],
		['block', 1, '/slides/1/shapes/0'],
	]);
	assert.deepEqual(locateComments({ slides: [] }), []);
});

test('replies, a resolved mark and an optional email are valid; a missing author or text, a bad email or time and an unknown key are not', () => {
	assert.deepEqual(findings(deck([by('Q', { block: 'pass' }, { email: 'dana@example.com', resolved: true, replies: [{ author: 'Sam', email: 'sam@example.com', text: 'A' }] })])), []);
	for (const bad of [{ text: 'No author' }, { author: 'Dana' }, by('x', {}, { email: 'not an address' }), by('x', {}, { created: 'yesterday' }), by('x', {}, { about: 'pass' }), by('x', {}, { replies: [{ author: 'Sam', text: 'A', replies: [] }] })])
		assert.ok(findings(deck([bad])).some((entry) => entry.severity === 'error'), JSON.stringify(bad));
});

test('a comment names a block or a slide, not both', () => {
	const [found] = findings(deck([by('Both', { block: 'pass', slide: 'results' })]));
	assert.equal(found.severity, 'error');
	assert.equal(found.path, '/comments/0/slide');
});

test('an unknown target is a warning that offers the nearest id', () => {
	const found = findings(deck([by('Lost', { block: 'pas' }), by('A block is not a slide', { slide: 'pass' })]));
	assert.deepEqual(found.map(({ ruleId, severity, path }) => [ruleId, severity, path]), [
		['opf/comment-target-unknown', 'warning', '/comments/0/block'],
		['opf/comment-target-unknown', 'warning', '/comments/1/slide'],
	]);
	assert.equal(found[0].suggestions[0].value, 'pass');
	assert.equal(validate(deck([by('Lost', { block: 'pas' })])).valid, true);
});

test('the comments of a removed block, nested ones included, move to its slide', () => {
	const before = deck(all), after = structuredClone(before);
	after.slides[0].blocks = [];
	const moved = applyPatch(after, moveComments(before, after));
	assert.deepEqual(moved.comments.map(({ block, slide }) => block ?? slide), [undefined, 'results', 'results', 'results', 'badge']);
	assert.deepEqual(findings(moved), []);
	assert.equal(moved.comments[2].text, 'Block');
});

test('a slide without an id gets one when a comment moves to it, and a slide that moved keeps its comments', () => {
	const before = deck([by('Loose', { block: 'loose' })]), after = structuredClone(before);
	after.slides[1].blocks.shift();
	after.slides.reverse();
	const moved = applyPatch(after, moveComments(before, after));
	assert.equal(moved.slides[0].id, 'slide-1');
	assert.equal(moved.comments[0].slide, 'slide-1');
	assert.equal(moved.comments[0].block, undefined);
});

test('the comments of a removed slide go with it; the last one takes the list with it', () => {
	const before = deck(all), after = structuredClone(before);
	after.slides.shift();
	assert.deepEqual(applyPatch(after, moveComments(before, after)).comments.map(({ text }) => text), ['Deck', 'Shape']);
	const one = deck([by('Only', { slide: 'results' })]), left = structuredClone(one);
	left.slides.shift();
	assert.equal(Object.hasOwn(applyPatch(left, moveComments(one, left)), 'comments'), false);
});

test('nothing changes for an edit that keeps every target, or for a target that was unknown before', () => {
	const before = deck([...all, by('Lost', { block: 'gone' })]), after = structuredClone(before);
	after.slides[0].title = 'New results';
	assert.deepEqual(moveComments(before, after), []);
});

test('the text of a comment is not deck content: its tokens stay and it counts no words', () => {
	const document = { ...deck([by('Is {{client}} right, and {{typo}}?')]), variables: { client: { type: 'text', value: 'Globex' } } };
	document.slides[0].title = 'Results for {{client}}';
	assert.equal(resolveVariables(document).presentation.comments[0].text, 'Is {{client}} right, and {{typo}}?');
	assert.equal(findings(document).length, 0);
	assert.ok(!validate(document).findings.some((entry) => /typo/.test(entry.message)));
	assert.deepEqual(stats(document), stats({ ...document, comments: undefined }));
	const template = { ...document, template: true, variables: { client: { type: 'text' } } };
	assert.equal(fill(template, [{ client: 'Initech' }]).decks[0].presentation.comments[0].text, 'Is {{client}} right, and {{typo}}?');
});

test('comments survive JSON, YAML and Markdown', () => {
	const document = deck([by('Two\nlines: "quoted"', { block: 'pass' }, { replies: [{ author: 'Sam', text: 'Yes' }] })]);
	for (const format of ['json', 'yaml', 'markdown']) assert.deepEqual(parse(stringify(document, { format }), { format }).comments, document.comments, format);
});

test('two people commenting on the same deck merge without a conflict', () => {
	const base = deck([by('First', { block: 'pass' })]), ours = structuredClone(base), theirs = structuredClone(base);
	ours.comments.push(by('Ours', { slide: 'results' }));
	theirs.comments[0].replies = [{ author: 'Sam', text: 'Answer' }];
	theirs.comments.push(by('Theirs, about something else entirely', { block: 'inner' }));
	const result = merge(base, ours, theirs);
	assert.equal(result.clean, true);
	assert.deepEqual(result.merged.comments.map(({ text }) => text), ['First', 'Ours', 'Theirs, about something else entirely']);
	assert.equal(result.merged.comments[0].replies.length, 1);
});

test('an id is unique among comments and replies, and an edit names a comment by it when positions shift', () => {
	const document = deck([by('First', {}, { id: 'c1' }), by('Second', { block: 'pass' }, { id: 'c2', replies: [{ id: 'r1', author: 'Sam', text: 'Yes' }] })]);
	assert.equal(validate(document).valid, true);
	const shifted = applyPatch(document, [{ op: 'remove', path: '/comments/@c1' }]);
	const settled = applyPatch(shifted, [{ op: 'add', path: '/comments/@c2/resolved', value: true }, { op: 'replace', path: '/comments/@c2/replies/@r1/text', value: 'No' }]);
	assert.deepEqual([settled.comments[0].resolved, settled.comments[0].replies[0].text], [true, 'No']);
	document.comments[1].replies.push({ id: 'c1', author: 'Sam', text: 'Same id' });
	assert.deepEqual(validate(document).findings.filter((entry) => entry.severity === 'error').map((entry) => entry.path), ['/comments/1/replies/1/id']);
	// Slides and blocks have ids of their own.
	assert.equal(validate(deck([by('Slide name', {}, { id: 'results' })])).valid, true);
});

test('a live editor names the slide that has no id itself', () => {
	const before = deck([by('On the block', { block: 'pass' })]);
	delete before.slides[0].id;
	const after = structuredClone(before);
	after.slides[0].blocks = after.slides[0].blocks.filter((block) => block.id !== 'pass');
	const names = ['', 'inner', 'k3x9'];
	const moved = applyPatch(after, moveComments(before, after, { newId: () => names.shift() }));
	assert.deepEqual([moved.slides[0].id, moved.comments[0].slide], ['k3x9', 'k3x9']);
	assert.throws(() => moveComments(before, after, { newId: () => 'inner' }), /100 tries/);
});
