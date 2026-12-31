// Equations and locks in a .keyx file. The format has neither equations nor a lock Keynote keeps, so an equation is a shape that says
// what it is, a locked object says so in the file, and both come back.
import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { validate } from '@openpresentation/opf';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';
import { strFromU8, unzipSync } from 'fflate';
import { fromKeyx, toKeyx } from '../src/index.js';

const deck = {
  name: 'Equations and locks',
  slides: [
    { title: ['Energy is ', { math: 'E = mc^2' }, ' at rest'], reveal: 'blocks', blocks: [{ type: 'math', math: '\\frac{a}{b}' }, { type: 'text', text: ['With ', { math: 'x_1' }, ' known'] }] },
    { title: 'Prices', blocks: [{ type: 'text', text: 'Fixed words', locked: true }, { type: 'text', text: 'Free words' }] },
    { title: 'Terms', locked: true, blocks: [{ type: 'text', text: 'As agreed' }] },
  ],
};
assert.ok(validate(deck, { only: ['format'] }).valid);
const catalogs = [gallery], codes = [];
const bytes = await toKeyx(deck, { catalogs, fonts: await loadFonts({ pack: 'office', presentation: deck, catalogs }), onDiagnostic: ({ code }) => codes.push(code) });
const { slides } = JSON.parse(strFromU8(unzipSync(bytes)['main.json']));

// One finding of each kind says what the file can't carry.
for (const code of ['equation-drawn-as-shape', 'reveals-dropped', 'locks-not-kept']) assert.equal(codes.filter((found) => found === code).length, 1, code);

const shapes = (entry) => (entry.object ?? entry).group ? (entry.object ?? entry).group.children.flatMap(shapes) : [(entry.object ?? entry).shape].filter(Boolean);
const described = slides[0].contents.flatMap(shapes).map(({ description }) => description).filter(Boolean);
assert.deepEqual(described.map((words) => words.slice(words.indexOf('(LaTeX: '))), ['(LaTeX: E = mc^2)', '(LaTeX: \\frac{a}{b})', '(LaTeX: x_1)']);
const locks = slides.map(({ contents }) => contents.map((entry) => entry.is_locked));
assert.ok(locks[1].includes(true) && locks[1].includes(false), 'only the locked block is locked');
assert.ok(locks[2].includes(true));

const opened = await fromKeyx(bytes);
assert.ok(validate(opened, { only: ['format'] }).valid);
const said = (value) => [value].flat().map((run) => (run.math ? `<${run.math}>` : run.text ?? run)).join('');
assert.equal(said(opened.slides[0].title), 'Energy is <E = mc^2> at rest');
assert.equal(opened.slides[0].blocks.find((block) => block.math)?.math, '\\frac{a}{b}');
assert.equal(said(opened.slides[0].blocks.find((block) => block.text)?.text), 'With <x_1> known');
assert.equal(opened.slides[1].locked, undefined);
assert.deepEqual(opened.slides[1].blocks.map((block) => block.locked), [true, undefined]);
assert.equal(opened.slides[2].locked, true);
