// opf#1434: locks on a deck, a slide or a block, and the check that refuses an edit of a locked part.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyPatch, checkLocks, edit, hasLocks, lockAt, lockRefusal, OPFLockError, validate } from '../dist/index.js';

const offer = (locks = {}) => ({
	name: 'Offer',
	...(locks.deck !== undefined ? { locked: locks.deck } : {}),
	design: { theme: 'studio' },
	variables: { client: { type: 'text', value: 'Globex' } },
	slides: [
		{ id: 'intro', title: 'Offer for {{client}}', ...(locks.intro !== undefined ? { locked: locks.intro } : {}) },
		{ id: 'terms', title: 'Terms', ...(locks.terms !== undefined ? { locked: locks.terms } : {}), blocks: [{ text: 'Net 30 days.' }, { id: 'points', list: ['Paid monthly', { text: [{ text: 'No refunds', bold: true }] }] }] },
		{ id: 'price', title: 'Price', blocks: [{ id: 'total', metric: { value: '$90,000', label: 'Total' }, ...(locks.total !== undefined ? { locked: locks.total } : {}) }, { text: 'Prices without tax.' }] },
	],
});
const check = (document, ...patch) => { const found = checkLocks(document, patch); return found && [found.change, found.path, found.lockedBy, found.lock]; };
const replace = (path, value) => ({ op: 'replace', path, value }), add = (path, value) => ({ op: 'add', path, value }), remove = (path) => ({ op: 'remove', path }), move = (from, path) => ({ op: 'move', from, path });

test('the key is valid on a deck, a slide, a block and a group', () => {
	const deck = { locked: false, slides: [{ title: 'T', locked: 'design', blocks: [{ locked: true, blocks: [{ text: 'A', locked: false }, { text: 'B' }] }, { text: 'C' }] }] };
	assert.deepEqual(validate(deck).findings.filter((entry) => entry.severity === 'error'), []);
	for (const locked of ['yes', 1, null, 'content']) assert.equal(validate({ locked, slides: [{ title: 'T' }] }).valid, false, String(locked));
});

test('the nearest setting counts', () => {
	const deck = { locked: true, slides: [{ title: 'T', locked: false, blocks: [{ locked: 'design', blocks: [{ text: 'A' }, { text: 'B', locked: false }] }] }, { title: 'U' }] };
	assert.equal(lockAt(deck, '/slides/0/title'), undefined);
	assert.deepEqual(lockAt(deck, '/slides/0/blocks/0/blocks/0/text'), { lock: 'design', lockedBy: '/slides/0/blocks/0' });
	assert.equal(lockAt(deck, '/slides/0/blocks/0/blocks/1/text'), undefined);
	assert.deepEqual(lockAt(deck, '/slides/1/title'), { lock: true, lockedBy: '' });
	assert.deepEqual(lockAt(deck, '/design/theme'), { lock: true, lockedBy: '' });
	assert.equal(lockAt(deck, '/variables/client'), undefined);
	assert.deepEqual([hasLocks(deck), hasLocks(offer()), hasLocks(offer({ deck: false })), hasLocks(offer({ total: true }))], [true, false, false, true]);
});

test('a locked slide keeps its content, its place and its lock', () => {
	const deck = offer({ terms: true });
	assert.deepEqual(check(deck, replace('/slides/1/title', 'Conditions')), ['change', '/slides/1/title', '/slides/1', true]);
	assert.deepEqual(check(deck, replace('/slides/1/blocks/0/text', 'Net 60 days.')), ['change', '/slides/1/blocks/0/text', '/slides/1', true]);
	assert.deepEqual(check(deck, add('/slides/1/design', { align: 'center' })), ['change', '/slides/1/design', '/slides/1', true]);
	assert.deepEqual(check(deck, add('/slides/1/blocks/-', { text: 'More' })), ['add', '/slides/1/blocks/2', '/slides/1', true]);
	assert.deepEqual(check(deck, remove('/slides/1/blocks/1')), ['remove', '/slides/1/blocks/1', '/slides/1', true]);
	assert.deepEqual(check(deck, remove('/slides/1')), ['remove', '/slides/1', '/slides/1', true]);
	assert.deepEqual(check(deck, move('/slides/1', '/slides/0')), ['move', '/slides/1', '/slides/1', true]);
	assert.deepEqual(check(deck, move('/slides/@terms', '/slides/2')), ['move', '/slides/1', '/slides/1', true]);
	assert.deepEqual(check(deck, remove('/slides/1/locked')), ['unlock', '/slides/1/locked', '/slides/1', true]);
	assert.deepEqual(check(deck, replace('/slides/1/locked', false), replace('/slides/1/title', 'X')), ['unlock', '/slides/1/locked', '/slides/1', true]);
	assert.equal(checkLocks(deck, [remove('/slides/1')]).message, 'Slide 2 is locked: it cannot be deleted.');
});

test('the rest of the deck stays open', () => {
	const deck = offer({ terms: true });
	for (const patch of [
		[replace('/slides/0/title', 'Hello')], [remove('/slides/0')], [add('/slides/0', { title: 'New' })], [move('/slides/2', '/slides/0')], [move('/slides/0', '/slides/2')], [replace('/design/theme', 'minimal')],
		[replace('/variables/client/value', 'Initech')], [add('/comments', [{ slide: 'terms', author: 'Dana', text: 'Fine?' }])], [add('/slides/0/locked', true)], [add('/slides/1/blocks/0/id', 'net')], [{ op: 'test', path: '/slides/1/title', value: 'Terms' }],
		[replace('/slides', [deck.slides[2], deck.slides[1]])],
	]) assert.equal(check(deck, ...patch), undefined, JSON.stringify(patch).slice(0, 80));
});

test('a whole new list of slides, or a whole edited deck, is judged by what it changes', () => {
	const deck = offer({ terms: true }), other = structuredClone(deck.slides[1]);
	other.blocks[0].text = 'Net 60 days.';
	assert.deepEqual(check(deck, replace('/slides', [deck.slides[0], other, deck.slides[2]])), ['change', '/slides/1/blocks/0/text', '/slides/1', true]);
	assert.deepEqual(check(deck, replace('/slides', [deck.slides[0]])), ['remove', '/slides/1', '/slides/1', true]);
	assert.deepEqual(check(deck, replace('/slides/1', { id: 'terms', title: 'Something else' })), ['change', '/slides/1/title', '/slides/1', true]);
	assert.equal(checkLocks(deck, structuredClone(deck)), undefined);
	assert.equal(checkLocks(deck, { ...deck, slides: [deck.slides[0], other, deck.slides[2]] }).path, '/slides/1/blocks/0/text');
	assert.deepEqual(check(deck, replace('/slides', [deck.slides[1], deck.slides[0], deck.slides[2]])), undefined, 'the first slide went past it');
	assert.deepEqual(check(deck, replace('/slides', [deck.slides[0], deck.slides[2], deck.slides[1]])), undefined);
	const four = { ...deck, slides: [...deck.slides, { id: 'end', title: 'Thanks' }] };
	assert.deepEqual(check(four, replace('/slides', [four.slides[0], four.slides[2], four.slides[3], four.slides[1]])), ['move', '/slides/1', '/slides/1', true]);
});

test('a locked deck takes only its variables, and an opened slide', () => {
	const deck = offer({ deck: true, price: undefined, total: false });
	deck.slides[2].locked = false;
	assert.equal(check(deck, replace('/variables/client/value', 'Initech')), undefined);
	assert.equal(check(deck, replace('/slides/2/title', 'Costs')), undefined);
	assert.deepEqual(check(deck, replace('/name', 'X')), ['change', '/name', '', true]);
	assert.deepEqual(check(deck, replace('/design/theme', 'minimal')), ['change', '/design', '', true]);
	assert.deepEqual(check(deck, add('/slides/-', { title: 'New' })), ['add', '/slides/3', '', true]);
	assert.deepEqual(check(deck, remove('/slides/2')), ['remove', '/slides/2', '', true]);
	assert.deepEqual(check(deck, move('/slides/2', '/slides/0')), ['move', '/slides/2', '', true]);
	assert.deepEqual(check(deck, add('/slides/0/locked', false)), ['unlock', '/slides/0/locked', '', true]);
});

test('a locked block stays in an open slide', () => {
	const deck = offer({ total: true });
	assert.equal(check(deck, replace('/slides/2/title', 'Costs')), undefined);
	assert.equal(check(deck, remove('/slides/2/blocks/1')), undefined);
	assert.deepEqual(check(deck, replace('/slides/2/blocks/0/metric/value', '$1')), ['change', '/slides/2/blocks/0/metric', '/slides/2/blocks/0', true]);
	assert.deepEqual(check(deck, move('/slides/2/blocks/0', '/slides/2/blocks/1')), ['move', '/slides/2/blocks/0', '/slides/2/blocks/0', true]);
	assert.deepEqual(check(deck, move('/slides/2/blocks/0', '/slides/1/blocks/0')), ['move', '/slides/2/blocks/0', '/slides/2/blocks/0', true]);
	assert.deepEqual(check(deck, remove('/slides/2')), ['remove', '/slides/2/blocks/0', '/slides/2/blocks/0', true]);
	assert.deepEqual(check(deck, remove('/slides/2/blocks')), ['remove', '/slides/2/blocks/0', '/slides/2/blocks/0', true]);
	assert.equal(checkLocks(deck, [remove('/slides/2')]).message, 'A block on slide 3 is locked: it cannot be deleted.');
});

test('a design lock lets the words change, not the look', () => {
	const deck = offer({ terms: 'design', total: 'design' });
	for (const patch of [
		[replace('/slides/1/title', 'Conditions')], [replace('/slides/1/title', [{ text: 'Conditions' }])], [add('/slides/1/notes', 'Read aloud')], [replace('/slides/1/blocks/0/text', 'Net 60 days, or as agreed.')],
		[add('/slides/1/blocks/1/list/-', 'New point')], [remove('/slides/1/blocks/1/list/0')], [replace('/slides/1/blocks/1/list/1/text', 'Refunds')], [replace('/slides/2/blocks/0/metric/value', '$80,000')], [add('/slides/2/blocks/0/metric/delta', '-11%')],
	]) assert.equal(check(deck, ...patch), undefined, JSON.stringify(patch));
	for (const [patch, path] of [
		[add('/slides/1/design', { align: 'center' }), '/slides/1/design'], [add('/slides/1/layout', 'hero'), '/slides/1/layout'], [replace('/slides/1/title', [{ text: 'Terms', color: 'accent1' }]), '/slides/1/title'], [replace('/slides/1/blocks/1/list/1/text/0/bold', false), '/slides/1/blocks/1/list'],
		[add('/slides/1/subtitle', 'More'), '/slides/1/subtitle'], [add('/slides/1/blocks/0/align', 'center'), '/slides/1/blocks/0/align'], [add('/slides/2/blocks/0/metric/icon', 'star'), '/slides/2/blocks/0/metric'],
	]) assert.deepEqual(check(deck, patch)?.slice(0, 2), ['change', path], JSON.stringify(patch));
	assert.deepEqual(check(deck, remove('/slides/1/blocks/0'))?.[0], 'remove');
	assert.match(checkLocks(deck, [add('/slides/1/layout', 'hero')]).message, /^Slide 2 is locked in its design: its words can change, but not its look\.$/);
});

test('lockRefusal answers for a control before the edit is made', () => {
	const deck = offer({ terms: 'design', total: true }), ask = (...args) => lockRefusal(deck, ...args)?.change;
	assert.deepEqual([ask('/slides/1/title'), ask('/slides/1/blocks/1/list/0/text'), ask('/slides/1/blocks/0'), ask('/slides/1/layout')], [undefined, undefined, 'change', 'change']);
	assert.deepEqual([ask('/slides/1', 'move'), ask('/slides/2', 'move'), ask('/slides/2', 'remove'), ask('/slides/0', 'remove')], ['move', undefined, 'remove', undefined]);
	assert.deepEqual([ask('/slides', 'add'), ask('/slides/1/blocks', 'add'), ask('/slides/1/locked'), ask('/variables/client')], [undefined, 'add', 'unlock', undefined]);
	const locked = offer({ deck: true });
	assert.equal(lockRefusal(locked, '/slides/2', 'remove').message, 'The deck is locked: nothing in it can be deleted.');
	assert.equal(lockRefusal(locked, '/slides', 'add').message, 'The deck is locked: slides cannot be added.');
});

test('edit refuses a locked part, applies nothing, and takes `unlock`', () => {
	const deck = offer({ terms: true }), patch = [replace('/slides/0/title', 'Hello'), replace('/slides/1/title', 'Conditions')], before = structuredClone(deck);
	assert.throws(() => edit(deck, patch), (error) => error instanceof OPFLockError && error.code === 'locked' && error.refusal.path === '/slides/1/title' && error.message === 'Slide 2 is locked: only its variables can be filled in.');
	assert.deepEqual(deck, before);
	assert.deepEqual(edit(deck, patch, { unlock: true }).presentation, applyPatch(deck, patch));
});
