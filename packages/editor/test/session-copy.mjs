// #1914: each read of `presentation` is a copy. The copy is what JSON makes of the document, but it shares the strings, so an embedded
// picture of many megabytes is not written out and read back on every read.
import assert from 'node:assert/strict';
import { createEditorSession } from '../src/index.js';

const slide = { title: 'One', text: 'Hi' };
const copyOf = (extensions) => createEditorSession({ name: 'Deck', extensions, slides: [slide] }, { validate: false }).presentation.extensions;

// The same answer as JSON for values that are no plain JSON.
class Point { constructor() { this.x = 1; } }
const values = { date: new Date(0), zero: -0, nan: NaN, infinite: -Infinity, none: undefined, call() {}, list: [undefined, () => 1, , 'x'], boxed: new String('text'), point: new Point(), bare: Object.assign(Object.create(null), { a: 1 }), nested: { toJSON: () => ({ b: [1] }) }, flag: false, nothing: null };
assert.deepEqual(copyOf(values), JSON.parse(JSON.stringify(values)));
assert.ok(Object.is(copyOf(values).zero, 0));
const own = JSON.parse('{"__proto__":{"polluted":true},"a":1}');
assert.equal(JSON.stringify(copyOf(own)), JSON.stringify(own));
assert.equal({}.polluted, undefined);
const cycle = {}; cycle.self = cycle;
assert.throws(() => copyOf(cycle), TypeError);

// A copy is the reader's own: changing it, or the input, never changes the document.
const input = { name: 'Deck', slides: [structuredClone(slide)] }, editor = createEditorSession(input);
input.slides[0].title = 'Changed input';
editor.presentation.slides[0].title = 'Changed copy';
assert.equal(editor.presentation.slides[0].title, 'One');
assert.notEqual(editor.presentation.slides, editor.presentation.slides);

// Reads do not write the document out as text.
const stringify = JSON.stringify; let longest = 0;
const large = createEditorSession({ name: 'Deck', slides: [{ title: 'Picture', image: { src: `data:image/png;base64,${'A'.repeat(4_000_000)}`, alt: 'A picture' } }] });
JSON.stringify = (...args) => { const text = stringify(...args); longest = Math.max(longest, text?.length ?? 0); return text; };
try { for (let read = 0; read < 50; read++) assert.equal(large.presentation.slides[0].image.src.length, 4_000_022); } finally { JSON.stringify = stringify; }
assert.ok(longest < 1_000_000, `${longest} characters written`);
console.log('Session copies: JSON values, separate copies, shared strings.');
