// FR-18 (OPF 0.38): rules between blocks. A block or group takes rule 'above' | 'below' | { position, width, color }: a hairline in
// the gap beside it, as wide as its cell, that moves no block. A block rule on a block that is not drawn is reported (opf/rule-not-drawn).
// Markdown and YAML keep the key. The title rule (design.title.rule) is the title keys' (title-keys.test.mjs).
import { gallery } from '@openpresentation/gallery';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { resolveSlideContext, validate } from '../dist/index.js';
import { composeSlide, LIST_RULE_WIDTH, normalizeBlockRule, RULE_BOUNDS } from '../dist/composition.js';
import { paginate } from '../dist/index.js';
import { fromMarkdown, toMarkdown } from '../dist/markdown.js';
import { fromYaml, toYaml } from '../dist/yaml.js';

const catalogs = [gallery];
const compose = (deck, index = 0) => {
  const context = resolveSlideContext(deck, index, { catalogs });
  return composeSlide(context.slide, context.options);
};
const bottom = (box) => box.y + box.height;
const notes = [
  { text: 'Crews finished the north span a week early.' },
  { text: 'The south ramp waits on one permit.' },
  { text: 'Lighting arrives next week.' },
];

describe('the values', () => {
  test('normalizeBlockRule reads above, below and { position, width, color }; none is not a block rule', () => {
    assert.deepEqual(normalizeBlockRule('above'), { position: 'above' });
    assert.deepEqual(normalizeBlockRule({ position: 'below', width: 2, color: 'accent1' }), { position: 'below', width: 2, color: 'accent1' });
    for (const value of ['none', true, { position: 'below', length: 10 }, { position: 'below', gap: 0.01 }, { position: 'below', width: 21 }, { position: 'below', width: 0 }, { position: 'below', color: '' }, { color: 'accent1' }]) assert.equal(normalizeBlockRule(value), undefined, JSON.stringify(value));
    // The bound is the title rule's (RULE_BOUNDS: width above 0, at most 20 reference pixels).
    assert.deepEqual(normalizeBlockRule({ position: 'above', width: RULE_BOUNDS.width }), { position: 'above', width: 20 });
  });

  test('the schema takes a block rule on a block or group, beside design.title.rule', () => {
    const valid = (deck) => validate(deck, { catalogs }).findings.filter((finding) => finding.severity === 'error');
    assert.deepEqual(valid({ design: { title: { rule: { position: 'below', length: 64, color: 'accent2' } } }, slides: [{ title: 'T', design: { title: { rule: 'none' } }, blocks: [{ text: 'A', rule: 'below' }, { blocks: [{ text: 'B' }], rule: { position: 'above', width: 2 } }] }] }), []);
    for (const [deck, path] of [
      [{ slides: [{ title: 'T', blocks: [{ text: 'A', rule: 'none' }] }] }, '/slides/0/blocks/0/rule'],
      [{ slides: [{ title: 'T', blocks: [{ text: 'A', rule: { position: 'below', length: 80 } }] }] }, '/slides/0/blocks/0/rule'],
      [{ slides: [{ title: 'T', blocks: [{ text: 'A', rule: { position: 'below', width: 21 } }] }] }, '/slides/0/blocks/0/rule'],
      [{ slides: [{ title: 'T', blocks: [{ blocks: [{ text: 'A' }], rule: { width: 2 } }] }] }, '/slides/0/blocks/0/rule'],
    ]) assert.ok(valid(deck).some((finding) => finding.path.startsWith(path)), `${path}: ${JSON.stringify(valid(deck).map((finding) => finding.path))}`);
  });

});

describe('composition', () => {
  test('a block rule is a hairline in the gap beside its block, as wide as its cell, and moves no block', () => {
    const stacked = { composition: { mode: 'column' } };
    const plain = compose({ slides: [{ title: 'Notes', ...stacked, blocks: notes }] });
    const ruled = compose({ slides: [{ title: 'Notes', ...stacked, blocks: [{ ...notes[0], rule: 'below' }, notes[1], { ...notes[2], rule: { position: 'above', color: 'accent1', width: 2 } }] }] });
    const strip = (result) => JSON.stringify(result.items.map((item) => [item.path, item.box]));
    assert.equal(strip(ruled), strip(plain), 'the blocks keep their boxes');
    const [below, above] = ruled.blockRules;
    const box = (path) => ruled.items.find((item) => item.path === `${path}.text`).box;
    assert.deepEqual([below.path, below.position, below.box.height, below.color], ['slides.0.blocks.0', 'below', LIST_RULE_WIDTH, undefined]);
    assert.deepEqual([above.path, above.position, above.box.height, above.color], ['slides.0.blocks.2', 'above', 2, 'accent1']);
    assert.ok(below.box.y >= bottom(box('slides.0.blocks.0')) && bottom(below.box) <= box('slides.0.blocks.1').y, 'between the first two blocks');
    assert.ok(Math.abs(below.box.x - box('slides.0.blocks.0').x) < 1 && Math.abs(below.box.width - box('slides.0.blocks.0').width) < 1, 'as wide as the cell');
    assert.ok(bottom(above.box) <= box('slides.0.blocks.2').y && above.box.y >= bottom(box('slides.0.blocks.1')), 'between the last two blocks');
    assert.equal(plain.blockRules, undefined, 'no key, no rules');
  });

  test('the rule below one block and the rule above the next that fall in the same place draw once, the later block\'s; a wide gap keeps both', () => {
    const stacked = { composition: { mode: 'column' } };
    const pair = (first, second, extra = {}) => compose({ slides: [{ title: 'Notes', ...stacked, ...extra, blocks: [{ ...notes[0], rule: first }, { ...notes[1], rule: second }] }] });
    const same = pair('below', 'above');
    assert.deepEqual(same.blockRules.map((rule) => [rule.path, rule.position]), [['slides.0.blocks.1', 'above']], 'one rule, the later block\'s');
    const mixed = pair({ position: 'below', width: 4, color: 'accent1' }, { position: 'above', color: 'accent2' });
    assert.deepEqual(mixed.blockRules.map((rule) => [rule.path, rule.box.height, rule.color]), [['slides.0.blocks.1', LIST_RULE_WIDTH, 'accent2']], 'only the later block\'s look');
    const spread = pair('below', 'above', { composition: { mode: 'column', distribute: 'between' } });
    assert.deepEqual(spread.blockRules.map((rule) => rule.path), ['slides.0.blocks.0', 'slides.0.blocks.1'], 'a wide gap keeps both');
    const [upper, lower] = spread.blockRules, first = spread.items.find((item) => item.path === 'slides.0.blocks.0.text').box;
    assert.ok(lower.box.y - bottom(upper.box) > 1, 'two separate lines');
    assert.ok(Math.abs(upper.box.y + upper.box.height / 2 - bottom(first) - (spread.composition.gap ?? 1 / 30) * 720 / 2) < 0.5, 'half a gap from its own block');
    // A rule with no neighbor on that side still draws, half a gap from the block, and nothing is reported.
    const edge = compose({ slides: [{ title: 'Notes', ...stacked, blocks: [notes[0], { ...notes[1], rule: 'below' }] }] });
    const last = edge.items.find((item) => item.path === 'slides.0.blocks.1.text').box, [rule] = edge.blockRules;
    assert.ok(Math.abs(rule.box.y + rule.box.height / 2 - bottom(last) - (edge.composition.gap ?? 1 / 30) * 720 / 2) < 0.5, 'half a gap under the last block');
    assert.equal(edge.diagnostics.filter((entry) => entry.code === 'rule-not-drawn').length, 0);
  });

  test('a group\'s rule spans the group, and a nested block\'s rule names its path', () => {
    const result = compose({ slides: [{ title: 'Groups', blocks: [{ blocks: [{ text: 'Budget holds.' }, { text: 'Hiring on plan.', rule: 'below' }], rule: 'above' }, { text: 'Risks follow.' }] }] });
    const byPath = Object.fromEntries(result.blockRules.map((rule) => [rule.path, rule]));
    assert.deepEqual(Object.keys(byPath).sort(), ['slides.0.blocks.0', 'slides.0.blocks.0.blocks.1']);
    const members = result.items.filter((item) => item.path.startsWith('slides.0.blocks.0.'));
    const left = Math.min(...members.map((item) => item.box.x)), right = Math.max(...members.map((item) => item.box.x + item.box.width));
    assert.ok(byPath['slides.0.blocks.0'].box.x <= left + 1 && byPath['slides.0.blocks.0'].box.x + byPath['slides.0.blocks.0'].box.width >= right - 1, 'the group\'s width');
  });

  test('a block narrower than its cell (a reading measure, a fitted box) still has a rule across the cell; side by side, each its column', () => {
    const long = 'The north span closed a week ahead of plan and the crane leaves on Friday, after the last inspection of the deck joints and the drainage channels on both sides of the bridge.';
    const result = compose({ slides: [{ title: 'Notes', blocks: [{ text: long, rule: 'below' }, { text: 'Short note.', rule: 'above' }] }] });
    const [flow] = result.flows, short = result.items.find((item) => item.path === 'slides.0.blocks.1.text').box;
    assert.ok(short.width < flow.box.width - 1, 'the short note is narrower than its cell');
    for (const rule of result.blockRules) assert.deepEqual([rule.box.x, rule.box.width], [flow.box.x, flow.box.width], rule.path);
    const row = compose({ slides: [{ title: 'Notes', composition: { mode: 'row' }, blocks: [{ text: 'Budget holds.', rule: 'below' }, { text: long, rule: 'below' }] }] });
    const tracks = row.flows.find((entry) => entry.path === 'slides.0').columns;
    assert.equal(tracks.length, 2);
    for (const [index, rule] of row.blockRules.entries()) assert.deepEqual([rule.box.x, rule.box.width].map((value) => Math.round(value * 100) / 100), [row.flows[0].box.x + tracks[index].offset, tracks[index].size].map((value) => Math.round(value * 100) / 100), rule.path);
  });
});

describe('opf/rule-not-drawn', () => {
  const findings = (deck) => validate(deck, { catalogs }).findings.filter((finding) => finding.ruleId === 'opf/rule-not-drawn');

  test('a block\'s rule on a block that is not drawn is reported; one moved to a continuation page draws there', () => {
    const many = Array.from({ length: 14 }, (_, index) => ({ text: `Note ${index + 1}: the crews finished another span of the north approach ahead of plan.`, rule: 'below' }));
    const deck = { slides: [{ title: 'Notes', composition: { mode: 'column' }, blocks: many }] };
    const pages = paginate(deck, { catalogs });
    const pagesDeck = pages.presentation;
    for (let index = 0; index < pagesDeck.slides.length; index += 1) {
      const result = compose(pagesDeck, index);
      assert.equal(result.diagnostics.filter((entry) => entry.code === 'rule-not-drawn').length, 0, `page ${index + 1} draws every rule it holds`);
      assert.ok((result.blockRules ?? []).length > 0, `page ${index + 1} has its rules`);
    }
    assert.ok(pagesDeck.slides.length > 1, 'the notes paginate');
    // An empty list composes to nothing, so its rule has nowhere to stand. A hidden shape keeps its room, so its rule draws.
    const empty = compose({ slides: [{ title: 'Notes', blocks: [{ text: 'Shown.', rule: 'below' }, { list: [], rule: 'below' }] }] });
    assert.deepEqual(empty.diagnostics.filter((entry) => entry.code === 'rule-not-drawn').map((entry) => entry.path), ['slides.0.blocks.1.rule']);
    assert.deepEqual(empty.blockRules.map((rule) => rule.path), ['slides.0.blocks.0']);
    const shape = compose({ slides: [{ title: 'Notes', blocks: [{ text: 'Shown.' }, { shape: 'rect', hidden: true, rule: 'below' }] }] });
    assert.deepEqual([shape.blockRules.map((rule) => rule.path), shape.diagnostics.filter((entry) => entry.code === 'rule-not-drawn')], [['slides.0.blocks.1'], []]);
  });

  // The 0.38 merge (main's design.title.rule): a slide's own title rule that draws nothing is reported, where the slide has no title or
  // its tag stands where a rule above would; a deck's, a theme's or a layout record's rule is a default and is not reported.
  const slideText = 'Three regions go live in March.';
  test('a slide\'s own title rule on a slide without a title is reported as an info at that rule', () => {
    const [untitled, ...rest] = findings({ slides: [{ text: slideText, design: { title: { rule: 'below' } } }] });
    assert.deepEqual([untitled?.severity, untitled?.path, rest.length], ['info', '/slides/0/design/title/rule', 0]);
    assert.match(untitled.message, /no title/);
  });
  test('a slide\'s own title slide title rule on a title slide without a title is reported at design.titleSlide.title.rule', () => {
    const [untitled, ...rest] = findings({ slides: [{ layout: 'cover', text: slideText, design: { titleSlide: { title: { rule: 'below' } } } }] });
    assert.deepEqual([untitled?.severity, untitled?.path, rest.length], ['info', '/slides/0/design/titleSlide/title/rule', 0]);
    assert.match(untitled.message, /no title/);
  });
  test('a slide\'s own rule above the title under the slide\'s tag is reported; below it draws and is not', () => {
    const [tagged, ...others] = findings({ slides: [{ title: 'Delivery', tag: 'Part 2', text: slideText, design: { title: { rule: 'above' } } }] });
    assert.deepEqual([tagged?.severity, tagged?.path, others.length], ['info', '/slides/0/design/title/rule', 0]);
    assert.match(tagged.message, /tag/);
    assert.deepEqual(findings({ slides: [{ title: 'Delivery', tag: 'Part 2', text: slideText, design: { title: { rule: 'below' } } }] }), []);
    assert.deepEqual(findings({ slides: [{ title: 'Notes', blocks: notes.map((note) => ({ ...note, rule: 'below' })) }] }), []);
  });
  test('a deck\'s, a theme\'s or a layout record\'s title rule is a default and is not reported', () => {
    const slides = [{ title: 'Delivery', tag: 'Part 2', text: slideText }, { text: 'No title here.' }];
    assert.deepEqual(findings({ design: { title: { rule: 'above' } }, slides }), [], 'the deck');
    const themed = { design: { theme: 'custom:ruled' }, catalogs: { custom: { themes: { ruled: { name: 'Ruled', design: { title: { rule: 'above' } } } } } }, slides };
    assert.deepEqual(findings(themed), [], 'the theme');
    // The gallery's section record sets design.title.rule 'above'.
    assert.deepEqual(findings({ slides: [{ layout: 'section', title: 'Part two', tag: 'Part 2' }, { layout: 'section', text: 'No title here.' }] }), [], 'the layout record');
  });
});

describe('Markdown and YAML', () => {
  const deck = {
    design: { title: { rule: { position: 'below', length: 64, color: 'accent2' } } },
    slides: [{ title: 'Three notes', design: { title: { rule: 'none' } }, blocks: [{ text: 'First note.', rule: 'below' }, { text: 'Second note.', rule: { position: 'above', width: 2, color: 'accent1' } }, { blocks: [{ text: 'A' }, { text: 'B' }], rule: 'above' }] }],
  };

  test('Markdown keeps every block rule (and design.title.rule beside them)', () => {
    const { markdown } = toMarkdown(deck);
    const back = fromMarkdown(markdown);
    assert.equal(back.valid, true);
    assert.deepEqual(back.presentation, deck);
  });

  test('YAML keeps them too', () => {
    const { yaml } = toYaml(deck);
    const back = fromYaml(yaml);
    assert.deepEqual(back.findings ?? [], []);
    assert.deepEqual(back.presentation ?? back.document, deck);
  });
});

test('A5 (OPF 0.38): a rule\'s thickness is `width`; `thickness` is refused on a title rule and a block rule', () => {
  const errors = (deck) => validate({ language: 'en', ...deck }).findings.filter((finding) => finding.severity === 'error').map((finding) => finding.path);
  assert.deepEqual(errors({ slides: [{ title: 'T', design: { title: { rule: { position: 'below', width: 2 } } }, blocks: [{ text: 'A', rule: { position: 'below', width: 2 } }] }] }), []);
  assert.ok(errors({ slides: [{ title: 'T', design: { title: { rule: { position: 'below', thickness: 2 } } } }] }).some((at) => at.startsWith('/slides/0/design/title')));
  assert.ok(errors({ slides: [{ title: 'T', blocks: [{ text: 'A', rule: { position: 'below', thickness: 2 } }] }] }).some((at) => at.startsWith('/slides/0/blocks/0/rule')));
});
