// FR-18 (OPF 0.38): rules under the heading and between blocks. A title rule is 'above', 'below', 'none' or an object { position, length,
// thickness, color, gap } (gap a fraction of the short edge), set by a layout's `title` region (`rule`, a boolean before 0.38) and by design.titleRule (slide, deck, theme,
// layout record), which overrides the region. A block or group takes rule 'above' | 'below' | { position, thickness, color }: a hairline in
// the gap beside it, as wide as its cell. A rule a slide asks for that draws nothing is reported (opf/rule-not-drawn). opf fix rewrites a custom layout's boolean; a stale copy of a built-in layout takes the current
// record. Markdown and YAML keep the keys.
import { gallery } from '@openpresentation/gallery';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { fix, resolveSlideContext, validate } from '../dist/index.js';
import { composeSlide, isTitleRule, LIST_RULE_WIDTH, normalizeBlockRule, normalizeTitleRule, resolveDesignHints, RULE_BOUNDS, TITLE_RULE_SIZE } from '../dist/composition.js';
import { paginate } from '../dist/index.js';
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
  test('normalizeTitleRule reads the three words and the object form, and rejects what the schema rejects', () => {
    assert.deepEqual(normalizeTitleRule('above'), { position: 'above' });
    assert.deepEqual(normalizeTitleRule('below'), { position: 'below' });
    assert.equal(normalizeTitleRule('none'), 'none');
    assert.deepEqual(normalizeTitleRule({ position: 'below', length: 'full', thickness: 2, color: 'accent2', gap: 0 }), { position: 'below', length: 'full', thickness: 2, color: 'accent2', gap: 0 });
    assert.deepEqual(RULE_BOUNDS, { length: 1280, thickness: 20, gap: 0.2 });
    // `width` is a line's thickness everywhere else in the format, so here it is refused, not read as the length.
    for (const value of [true, false, undefined, null, 'left', {}, { length: 80 }, { position: 'below', width: 2 }, { position: 'below', length: 0 }, { position: 'below', length: 1281 }, { position: 'below', thickness: 0 }, { position: 'below', thickness: 21 }, { position: 'below', gap: -0.01 }, { position: 'below', gap: 0.21 }, { position: 'below', color: '' }, { position: 'below', extra: 1 }]) {
      assert.equal(normalizeTitleRule(value), undefined, JSON.stringify(value));
      assert.equal(isTitleRule(value), false, JSON.stringify(value));
    }
  });

  test('normalizeBlockRule reads above, below and { position, thickness, color }; none is not a block rule', () => {
    assert.deepEqual(normalizeBlockRule('above'), { position: 'above' });
    assert.deepEqual(normalizeBlockRule({ position: 'below', thickness: 2, color: 'accent1' }), { position: 'below', thickness: 2, color: 'accent1' });
    for (const value of ['none', true, { position: 'below', length: 10 }, { position: 'below', gap: 0.01 }, { position: 'below', thickness: 21 }, { color: 'accent1' }]) assert.equal(normalizeBlockRule(value), undefined, JSON.stringify(value));
  });

  test('the schema takes the same values in design, a block and a layout region', () => {
    const valid = (deck) => validate(deck, { catalogs }).findings.filter((finding) => finding.severity === 'error');
    assert.deepEqual(valid({ design: { titleRule: { position: 'below', length: 64, color: 'accent2' } }, slides: [{ title: 'T', design: { titleRule: 'none' }, blocks: [{ text: 'A', rule: 'below' }, { blocks: [{ text: 'B' }], rule: { position: 'above', thickness: 2 } }] }] }), []);
    for (const [deck, path] of [
      [{ design: { titleRule: { position: 'left' } }, slides: [{ title: 'T' }] }, '/design/titleRule'],
      [{ design: { titleRule: { position: 'below', width: 2 } }, slides: [{ title: 'T' }] }, '/design/titleRule'],
      [{ design: { titleRule: { position: 'below', gap: 8 } }, slides: [{ title: 'T' }] }, '/design/titleRule'],
      [{ catalogs: { custom: { layouts: { opener: { name: 'Opener', regions: [{ name: 'title' }, { name: 'subtitle', rule: 'below' }, { name: 'body', accepts: ['text'] }] } } } }, slides: [{ title: 'T', layout: 'custom:opener' }] }, '/catalogs/custom/layouts/opener/regions/1'],
      [{ slides: [{ title: 'T', blocks: [{ text: 'A', rule: 'none' }] }] }, '/slides/0/blocks/0/rule'],
      [{ catalogs: { custom: { layouts: { opener: { name: 'Opener', regions: [{ name: 'title', rule: { position: 'below', thickness: 99 } }, { name: 'body', accepts: ['text'] }] } } } }, slides: [{ title: 'T', layout: 'custom:opener' }] }, '/catalogs/custom/layouts/opener/regions/0/rule'],
    ]) assert.ok(valid(deck).some((finding) => finding.path.startsWith(path)), `${path}: ${JSON.stringify(valid(deck).map((finding) => finding.path))}`);
  });

  test('design.titleRule resolves from the slide, the deck, the theme, then the layout record', () => {
    const resolved = (slide, deck, theme, layout) => resolveDesignHints({ slide: { design: slide }, presentation: { design: deck }, theme: { design: theme }, layout: { design: layout } });
    assert.equal(resolved({ titleRule: 'none' }, { titleRule: 'below' }, {}, {}).titleRule, 'none');
    assert.equal(resolved({}, { titleRule: 'below' }, { titleRule: 'above' }, {}).titleRule, 'below');
    assert.equal(resolved({}, {}, { titleRule: 'above' }, { titleRule: 'below' }).titleRule, 'above');
    const fromLayout = resolved({}, {}, {}, { titleRule: { position: 'below', length: 'full' } });
    assert.deepEqual([fromLayout.titleRule, fromLayout.sources.titleRule], [{ position: 'below', length: 'full' }, 'layout']);
    // The value is replaced whole: the slide's object does not keep the deck's color.
    assert.deepEqual(resolved({ titleRule: { position: 'below' } }, { titleRule: { position: 'below', color: 'accent2' } }, {}, {}).titleRule, { position: 'below' });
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

  test('the object form sets length, thickness, color and gap; full is the heading area\'s width', () => {
    const result = compose({ design: { titleRule: { position: 'below', length: 'full', thickness: 2, color: 'accent2', gap: 0 } }, slides: [{ title: 'Budget', subtitle: 'Fiscal 2027' }] });
    const { box, color } = result.titleRule, title = field(result, 'title');
    assert.equal(color, 'accent2');
    assert.equal(box.height, 2);
    assert.ok(box.width >= result.contentBox.width - 1 && box.width > TITLE_RULE_SIZE.width, 'as wide as the heading area');
    assert.ok(Math.abs(box.y - bottom(title.box)) < 1, 'gap 0: the rule touches the title');
    assert.ok(field(result, 'subtitle').box.y >= bottom(box), 'the subtitle follows the rule');
  });

  test('gap is a fraction of the short edge, as composition.gap is; the default is half the slide\'s gap', () => {
    const at = (gap) => { const result = compose({ design: { titleRule: { position: 'below', ...(gap === undefined ? {} : { gap }) } }, slides: [{ title: 'Budget' }] }); return result.titleRule.box.y - bottom(field(result, 'title').box); };
    assert.ok(Math.abs(at(0.05) - at(0) - 0.05 * 720) < 1, '0.05 of a 720 px short edge is 36 px');
    assert.ok(Math.abs(at(undefined) - at(1 / 60)) < 1, 'the default is half of composition.gap (1/30)');
    const short = compose({ design: { titleRule: { position: 'below', length: 1280 } }, slides: [{ title: 'Budget' }] });
    assert.ok(short.titleRule.box.width <= short.contentBox.width + 1, 'a length wider than the heading area is cut to it');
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

  test('a slide\'s own title rule with no title, or above where its tag stands, is reported with the reason', () => {
    const [untitled] = findings({ slides: [{ text: 'Three regions go live in March.', design: { titleRule: 'below' } }] });
    assert.deepEqual([untitled?.severity, untitled?.path], ['info', '/slides/0/design/titleRule']);
    assert.match(untitled.message, /no title/);
    const [tagged] = findings({ slides: [{ tag: 'Part 2', title: 'Delivery', text: 'Three regions.', design: { titleRule: 'above' } }] });
    assert.match(tagged?.message ?? '', /tag/);
    assert.deepEqual(findings({ slides: [{ tag: 'Part 2', title: 'Delivery', text: 'Three regions.', design: { titleRule: 'below' } }] }), [], 'below draws beside a tag');
  });

  test('a deck\'s, theme\'s or layout\'s rule is a default and is not reported', () => {
    assert.deepEqual(findings({ design: { titleRule: 'above' }, slides: [{ tag: 'Part 2', title: 'Delivery', text: 'A' }, { text: 'No title here.' }] }), []);
    assert.deepEqual(findings({ slides: [{ layout: 'cover', tag: 'Part 2', title: 'Delivery' }] }), []);
  });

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
    design: { titleRule: { position: 'below', length: 64, color: 'accent2' } },
    slides: [{ title: 'Three notes', design: { titleRule: 'none' }, blocks: [{ text: 'First note.', rule: 'below' }, { text: 'Second note.', rule: { position: 'above', thickness: 2, color: 'accent1' } }, { blocks: [{ text: 'A' }, { text: 'B' }], rule: 'above' }] }],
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
