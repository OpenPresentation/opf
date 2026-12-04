// FR-18 (OPF 0.38): rules under the heading and between blocks. A title rule is 'above', 'below', 'none' or an object { position, width,
// thickness, color, gap }, set by a layout's `title` region (`rule`, a boolean before 0.38) and by design.titleRule (slide, deck, theme,
// layout record), which overrides the region. A block or group takes rule 'above' | 'below' | { position, color, thickness }: a hairline in
// the gap beside it, as wide as its cell. opf fix rewrites a custom layout's boolean; a stale copy of a built-in layout takes the current
// record. Markdown and YAML keep the keys.
import { gallery } from '@openpresentation/gallery';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { fix, resolveSlideContext, validate } from '../dist/index.js';
import { blockRule, composeSlide, headingRule, isHeadingRule, LIST_RULE_WIDTH, resolveDesignHints, TITLE_RULE_SIZE } from '../dist/composition.js';
import { fromMarkdown, toMarkdown } from '../dist/markdown.js';
import { fromYaml, toYaml } from '../dist/yaml.js';

const catalogs = [gallery];
const compose = (deck, index = 0) => {
  const context = resolveSlideContext(deck, index, { catalogs });
  return composeSlide(context.slide, context.options);
};
const field = (result, name) => result.items.find((item) => item.field === name);
const bottom = (box) => box.y + box.height;
const notes = [
  { text: 'Crews finished the north span a week early.' },
  { text: 'The south ramp waits on one permit.' },
  { text: 'Lighting arrives next week.' },
];

describe('the values', () => {
  test('headingRule reads the three words and the object form, and rejects what the schema rejects', () => {
    assert.deepEqual(headingRule('above'), { position: 'above' });
    assert.deepEqual(headingRule('below'), { position: 'below' });
    assert.equal(headingRule('none'), 'none');
    assert.deepEqual(headingRule({ position: 'below', width: 'full', thickness: 2, color: 'accent2', gap: 0 }), { position: 'below', width: 'full', thickness: 2, color: 'accent2', gap: 0 });
    for (const value of [true, false, undefined, null, 'left', {}, { width: 80 }, { position: 'below', width: 0 }, { position: 'below', width: 1921 }, { position: 'below', thickness: 0 }, { position: 'below', thickness: 41 }, { position: 'below', gap: -1 }, { position: 'below', gap: 121 }, { position: 'below', color: '' }, { position: 'below', extra: 1 }]) {
      assert.equal(headingRule(value), undefined, JSON.stringify(value));
      assert.equal(isHeadingRule(value), false, JSON.stringify(value));
    }
  });

  test('blockRule reads above, below and { position, color, thickness }; none is not a block rule', () => {
    assert.deepEqual(blockRule('above'), { position: 'above' });
    assert.deepEqual(blockRule({ position: 'below', color: 'accent1', thickness: 2 }), { position: 'below', color: 'accent1', thickness: 2 });
    for (const value of ['none', true, { position: 'below', width: 10 }, { position: 'below', thickness: 21 }, { color: 'accent1' }]) assert.equal(blockRule(value), undefined, JSON.stringify(value));
  });

  test('the schema takes the same values in design, a block and a layout region', () => {
    const valid = (deck) => validate(deck, { catalogs }).findings.filter((finding) => finding.severity === 'error');
    assert.deepEqual(valid({ design: { titleRule: { position: 'below', width: 64, color: 'accent2' } }, slides: [{ title: 'T', design: { titleRule: 'none' }, blocks: [{ text: 'A', rule: 'below' }, { blocks: [{ text: 'B' }], rule: { position: 'above', thickness: 2 } }] }] }), []);
    for (const [deck, path] of [
      [{ design: { titleRule: { position: 'left' } }, slides: [{ title: 'T' }] }, '/design/titleRule'],
      [{ slides: [{ title: 'T', blocks: [{ text: 'A', rule: 'none' }] }] }, '/slides/0/blocks/0/rule'],
      [{ catalogs: { custom: { layouts: { opener: { name: 'Opener', regions: [{ name: 'title', rule: { position: 'below', thickness: 99 } }, { name: 'body', accepts: ['text'] }] } } } }, slides: [{ title: 'T', layout: 'custom:opener' }] }, '/catalogs/custom/layouts/opener/regions/0/rule'],
    ]) assert.ok(valid(deck).some((finding) => finding.path.startsWith(path)), `${path}: ${JSON.stringify(valid(deck).map((finding) => finding.path))}`);
  });

  test('design.titleRule resolves from the slide, the deck, the theme, then the layout record', () => {
    const resolved = (slide, deck, theme, layout) => resolveDesignHints({ slide: { design: slide }, presentation: { design: deck }, theme: { design: theme }, layout: { design: layout } });
    assert.equal(resolved({ titleRule: 'none' }, { titleRule: 'below' }, {}, {}).titleRule, 'none');
    assert.equal(resolved({}, { titleRule: 'below' }, { titleRule: 'above' }, {}).titleRule, 'below');
    assert.equal(resolved({}, {}, { titleRule: 'above' }, { titleRule: 'below' }).titleRule, 'above');
    const fromLayout = resolved({}, {}, {}, { titleRule: { position: 'below', width: 'full' } });
    assert.deepEqual([fromLayout.titleRule, fromLayout.sources.titleRule], [{ position: 'below', width: 'full' }, 'layout']);
    assert.equal(resolved({ titleRule: true }, {}, {}, {}).titleRule, undefined, 'a boolean is not a value');
  });
});

describe('composition', () => {
  test('a below rule sits under the title and moves what follows down by the rule and its gap', () => {
    const plain = compose({ slides: [{ title: 'Three notes from the field', blocks: notes }] });
    const ruled = compose({ design: { titleRule: 'below' }, slides: [{ title: 'Three notes from the field', blocks: notes }] });
    const rule = ruled.titleRule, title = field(ruled, 'title');
    assert.deepEqual([rule.path, rule.position, rule.box.width, rule.box.height], ['slides.0.title', 'below', TITLE_RULE_SIZE.width, TITLE_RULE_SIZE.height]);
    assert.ok(rule.box.y > bottom(title.box) && rule.box.y - bottom(title.box) < 24, 'just under the title');
    assert.ok(Math.abs(rule.box.x - title.box.x) < 1, 'at the title\'s start edge');
    const first = (result) => result.items.find((item) => item.path === 'slides.0.blocks.0.text');
    assert.ok(first(ruled).box.y >= bottom(rule.box), 'the body starts under the rule');
    assert.ok(first(ruled).box.y > first(plain).box.y, 'the body moved down');
    assert.equal(plain.titleRule, undefined);
  });

  test('the object form sets width, thickness, color and gap; full is the heading area\'s width', () => {
    const result = compose({ design: { titleRule: { position: 'below', width: 'full', thickness: 2, color: 'accent2', gap: 0 } }, slides: [{ title: 'Budget', subtitle: 'Fiscal 2027' }] });
    const { box, color } = result.titleRule, title = field(result, 'title');
    assert.equal(color, 'accent2');
    assert.equal(box.height, 2);
    assert.ok(box.width >= result.contentBox.width - 1 && box.width > TITLE_RULE_SIZE.width, 'as wide as the heading area');
    assert.ok(Math.abs(box.y - bottom(title.box)) < 1, 'gap 0: the rule touches the title');
    assert.ok(field(result, 'subtitle').box.y >= bottom(box), 'the subtitle follows the rule');
  });

  test('design.titleRule overrides the layout\'s region: none removes the cover\'s rule, below moves it, and it draws beside a body', () => {
    const slide = { layout: 'cover', title: 'Third-quarter customer review', subtitle: 'November 4, 2026' };
    assert.equal(compose({ slides: [slide] }).titleRule.position, 'above', 'the cover asks for its rule');
    assert.equal(compose({ slides: [{ ...slide, design: { titleRule: 'none' } }] }).titleRule, undefined);
    const below = compose({ design: { titleRule: 'below' }, slides: [slide] });
    assert.ok(below.titleRule.box.y > bottom(field(below, 'title').box));
    // The layout's rule is guarded and drawn only where the headings are the message; the author's draws with a body too.
    const body = { layout: 'section', title: 'Where we stand', blocks: notes };
    assert.equal(compose({ slides: [body] }).titleRule, undefined);
    assert.equal(compose({ slides: [{ ...body, design: { titleRule: 'below' } }] }).titleRule.position, 'below');
  });

  test('an above rule gives way to a tag, as the layout\'s does', () => {
    assert.equal(compose({ design: { titleRule: 'above' }, slides: [{ tag: 'Part 2', title: 'Delivery' }] }).titleRule, undefined);
    const result = compose({ design: { titleRule: 'above' }, slides: [{ title: 'Delivery' }] });
    assert.ok(bottom(result.titleRule.box) < field(result, 'title').box.y);
  });

  test('a block rule is a hairline in the gap beside its block, as wide as its cell, and moves no block', () => {
    const stacked = { composition: { mode: 'column' } };
    const plain = compose({ slides: [{ title: 'Notes', ...stacked, blocks: notes }] });
    const ruled = compose({ slides: [{ title: 'Notes', ...stacked, blocks: [{ ...notes[0], rule: 'below' }, { ...notes[1], rule: { position: 'above', color: 'accent1', thickness: 2 } }, notes[2]] }] });
    const strip = (result) => JSON.stringify(result.items.map((item) => [item.path, item.box]));
    assert.equal(strip(ruled), strip(plain), 'the blocks keep their boxes');
    const [below, above] = ruled.blockRules;
    const box = (path) => ruled.items.find((item) => item.path === `${path}.text`).box;
    assert.deepEqual([below.path, below.position, below.box.height, below.color], ['slides.0.blocks.0', 'below', LIST_RULE_WIDTH, undefined]);
    assert.deepEqual([above.path, above.position, above.box.height, above.color], ['slides.0.blocks.1', 'above', 2, 'accent1']);
    assert.ok(below.box.y >= bottom(box('slides.0.blocks.0')) && bottom(below.box) <= box('slides.0.blocks.1').y, 'between the first two blocks');
    assert.ok(Math.abs(below.box.x - box('slides.0.blocks.0').x) < 1 && Math.abs(below.box.width - box('slides.0.blocks.0').width) < 1, 'as wide as the cell');
    assert.ok(bottom(above.box) <= box('slides.0.blocks.1').y && above.box.y >= bottom(box('slides.0.blocks.0')), 'in the same gap');
    assert.equal(plain.blockRules, undefined, 'no key, no rules');
  });

  test('a group\'s rule spans the group, and a nested block\'s rule names its path', () => {
    const result = compose({ slides: [{ title: 'Groups', blocks: [{ blocks: [{ text: 'Budget holds.' }, { text: 'Hiring on plan.', rule: 'below' }], rule: 'above' }, { text: 'Risks follow.' }] }] });
    const byPath = Object.fromEntries(result.blockRules.map((rule) => [rule.path, rule]));
    assert.deepEqual(Object.keys(byPath).sort(), ['slides.0.blocks.0', 'slides.0.blocks.0.blocks.1']);
    const members = result.items.filter((item) => item.path.startsWith('slides.0.blocks.0.'));
    const left = Math.min(...members.map((item) => item.box.x)), right = Math.max(...members.map((item) => item.box.x + item.box.width));
    assert.ok(byPath['slides.0.blocks.0'].box.x <= left + 1 && byPath['slides.0.blocks.0'].box.x + byPath['slides.0.blocks.0'].box.width >= right - 1, 'the group\'s width');
  });
});

describe('existing documents', () => {
  const custom = (rule) => ({ catalogs: { custom: { layouts: { opener: { name: 'Opener', regions: [{ name: 'title', rule }, { name: 'body', accepts: ['text'] }] } } } }, slides: [{ title: 'Hello', layout: 'custom:opener' }] });

  test('opf fix rewrites a custom layout\'s boolean rule: true is above, false is none', () => {
    for (const [rule, next] of [[true, 'above'], [false, 'none']]) {
      const deck = custom(rule);
      const [finding] = validate(deck, { catalogs }).findings.filter((entry) => entry.path === '/catalogs/custom/layouts/opener/regions/0/rule');
      assert.ok(finding, `a finding for ${rule}`);
      assert.match(finding.message, new RegExp(`OPF 0\\.38 writes ${rule} as "${next}"`));
      const result = fix(deck, { catalogs });
      assert.deepEqual(result.applied.map((entry) => entry.fix), ['rename-value']);
      assert.equal(result.document.catalogs.custom.layouts.opener.regions[0].rule, next);
      assert.deepEqual(result.findings.filter((entry) => entry.severity === 'error'), []);
    }
    // The rewritten rule draws as the boolean did before 0.38.
    assert.equal(compose(fix(custom(true), { catalogs }).document).titleRule.position, 'above');
  });

  test('a stale copy of a built-in layout names 0.38 and takes the current record, which draws the same', () => {
    const copy = structuredClone(gallery.layouts.cover);
    delete copy.$schema;
    delete copy.id;
    for (const key of Object.keys(copy)) if (key.startsWith('x-')) delete copy[key];
    const title = copy.regions.find((region) => region.name === 'title') ?? copy.regions.flatMap((region) => region.regions ?? []).find((region) => region.name === 'title');
    assert.equal(title.rule, 'above');
    title.rule = true;
    const deck = { catalogs: { default: { layouts: { cover: copy } } }, slides: [{ layout: 'cover', title: 'Third-quarter customer review' }] };
    const findings = validate(deck, { catalogs }).findings.filter((finding) => finding.severity === 'error' && finding.path.startsWith('/catalogs/default/layouts/cover'));
    assert.ok(findings.length > 0);
    const [first] = findings;
    assert.match(first.help, /from before OPF 0\.38/);
    const current = first.fixes.find((entry) => entry.id === 'use-current-record');
    assert.ok(current?.safe, 'use-current-record is safe');
    assert.ok(!current.changesDrawing, 'and draws the slide as before');
    const fixed = fix(deck, { catalogs }).document;
    const fixedCopy = fixed.catalogs?.default?.layouts?.cover;
    if (fixedCopy) assert.equal(JSON.stringify(fixedCopy).includes('"rule":true'), false, 'the copy is the current record');
    assert.deepEqual(compose(fixed).titleRule, compose({ slides: deck.slides }).titleRule, 'drawn as the built-in record draws it');
  });
});

describe('Markdown and YAML', () => {
  const deck = {
    design: { titleRule: { position: 'below', width: 64, color: 'accent2' } },
    slides: [{ title: 'Three notes', design: { titleRule: 'none' }, blocks: [{ text: 'First note.', rule: 'below' }, { text: 'Second note.', rule: { position: 'above', color: 'accent1', thickness: 2 } }, { blocks: [{ text: 'A' }, { text: 'B' }], rule: 'above' }] }],
  };

  test('Markdown keeps design.titleRule and every block rule', () => {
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
