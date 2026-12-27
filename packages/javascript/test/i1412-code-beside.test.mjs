// #1412 (C07): code beside one text or list takes the width its lines need and is never grown until a whole line breaks; a snippet of a
// few lines over or under a text or list grows with it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { composeSlide } from '../dist/composition.js';

const long = "import { validate } from '@openpresentation/opf';\n\nconst result = validate(deck);\nif (!result.valid) {\n  for (const issue of result.issues) {\n    console.log(issue.path, issue.message);\n  }\n}";
const short = "const deck = await read('plan.opf.json');\nawait convert(deck, 'plan.pptx');";
const code = (source) => ({ code: { language: 'js', source } });
const text = { text: 'Every finding names its place in the file and says how to fix it.' }, items = { items: ['Runs in the browser', 'Needs no account', 'Names every place'] };
const parts = (composed) => {
  const panel = composed.items.find((item) => item.codeLayout), aside = composed.items.find((item) => item !== panel && item.path.includes('blocks')), body = panel.codeLayout.parts.find((part) => part.role === 'body').fit;
  return { panel, aside, size: body.fontSize, broken: body.sourceLines.filter((line) => line.boundary === 'soft').length };
};
const compose = (blocks, extra = {}, options = {}) => parts(composeSlide({ title: 'Check a deck', blocks, ...extra }, options));

for (const direction of ['ltr', 'rtl']) for (const [name, aside] of [['a text', text], ['a list', items]]) test(`code beside ${name} (${direction}): the wider column, every line whole`, () => {
  for (const blocks of [[code(long), aside], [aside, code(long)]]) {
    const { panel, aside: beside, size, broken } = compose(blocks, {}, { direction });
    assert.ok(panel.box.width > beside.box.width * 1.2, `${panel.box.width} beside ${beside.box.width}`);
    assert.equal(broken, 0);
    assert.ok(size >= 22, `${size}`);
    assert.ok(panel.box.x + panel.box.width <= beside.box.x || beside.box.x + beside.box.width <= panel.box.x, 'side by side');
  }
});

test('a snippet of two lines stays across the slide and grows with the text or list', () => {
  for (const blocks of [[code(short), items], [text, code(short)]]) {
    const { panel, aside, size, broken } = compose(blocks);
    assert.ok(panel.box.width > 1000 && Math.abs(panel.box.y - aside.box.y) > 40, 'under each other');
    assert.equal(size, 32);
    assert.equal(broken, 0);
  }
});

test('a slide that asks for a row gives code the same width', () => {
  const { panel, aside, broken } = compose([code(long), text], { composition: { mode: 'row' } });
  assert.ok(panel.box.width > aside.box.width * 1.2);
  assert.equal(broken, 0);
});

test('widths the slide sets stay as they are', () => {
  const { panel, aside } = compose([code(long), text], { composition: { mode: 'row', weights: [1, 1] } });
  assert.ok(Math.abs(panel.box.width - aside.box.width) < 1);
});
