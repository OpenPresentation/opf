// OPF 0.38, the owner's picks of 2026-12-18 on the title keys (FR-18 Q3 and Q4, title keys question 2):
// 1. A layout record's title rule (the gallery openers' and numbers' accent bar, design.title.rule "above") is a default: a rule the author
//    writes on the slide, the deck or the theme replaces it, design.opener.title.rule and "none" included. The one exception to "the layout
//    record beats the deck"; the subtitle's rule follows it too. The counterexample the owner chose knowingly: a deck-wide full hairline
//    lands on the cover as well.
// 2. With a subtitle, a title rule below with length "full" stands under the whole heading (after the subtitle); a bar of any set length
//    stays under the title.
// 3. design.title.color does not reach an opener, as design.title.fontSize does not: an opener keeps the color of its ground unless
//    design.opener.title.color sets one.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { composeSlide, OPENER_FLOW_FIELDS, OPENER_OWN_FIELDS, RECORD_DEFAULT_FIELDS, resolveDesignHints } from '../dist/composition.js';
import { resolveSlideContext, validate } from '../dist/index.js';

const catalogs = [gallery];
const compose = (deck, index = 0) => {
  const context = resolveSlideContext({ language: 'en', ...deck }, index, { catalogs });
  return composeSlide(context.slide, context.options);
};
const item = (result, field) => result.items.find((entry) => entry.field === field);
const bottom = (box) => box.y + box.height;
const RULED = ['cover', 'cover-middle', 'cover-split', 'cover-top', 'closing', 'numbers', 'section', 'section-picture', 'statement'];
const OPENERS = ['cover', 'cover-top', 'cover-middle', 'cover-split', 'section', 'section-centered', 'section-picture', 'closing', 'statement'];
const slideOn = (layout) => layout === 'numbers'
  ? { layout, title: 'Where we stand', metrics: [{ value: '12%', label: 'Growth' }, { value: '4', label: 'Regions' }, { value: '98%', label: 'Retention' }] }
  : { layout, title: 'Annual review' };
const hairline = { position: 'below', length: 'full', thickness: 1 };

describe("a layout record's title rule is a default", () => {
  test('the nine gallery records that set one: the record draws it when nobody else writes a rule', () => {
    assert.deepEqual([...RECORD_DEFAULT_FIELDS], ['rule']);
    for (const layout of RULED) {
      assert.equal(gallery.layouts[layout].design.title.rule, 'above', layout);
      const hints = resolveDesignHints({ layout: gallery.layouts[layout], slideIndex: 0 });
      assert.deepEqual([hints.title.rule, hints.sources['title.rule']], ['above', 'layout'], layout);
    }
    assert.equal(compose({ slides: [{ layout: 'cover', title: 'Annual review' }] }).titleRule.position, 'above');
  });

  test("the deck's rule replaces it on every record: below, the full hairline (the owner's counterexample) and none", () => {
    for (const layout of RULED) {
      const below = resolveDesignHints({ presentation: { design: { title: { rule: 'below' } } }, layout: gallery.layouts[layout], slideIndex: 0 });
      assert.deepEqual([below.title.rule, below.sources['title.rule'], below.paths['title.rule']], ['below', 'deck', 'design.title.rule'], layout);
    }
    const cover = compose({ design: { title: { rule: 'below' } }, slides: [{ layout: 'cover', title: 'Annual review' }] });
    assert.equal(cover.titleRule.position, 'below');
    assert.ok(cover.titleRule.box.y >= bottom(item(cover, 'title').box) - 0.5);
    // A deck-wide full hairline lands on the cover too: one rule per deck.
    const full = compose({ design: { title: { rule: hairline } }, slides: [{ layout: 'cover', title: 'Annual review' }] });
    assert.equal(full.titleRule.position, 'below');
    assert.ok(full.titleRule.box.width > 300, `${full.titleRule.box.width}`);
    // "none" on the deck removes the record's bar.
    for (const layout of RULED) assert.equal(compose({ design: { title: { rule: 'none' } }, slides: [slideOn(layout)] }).titleRule, undefined, layout);
  });

  test("the deck's design.opener.title.rule wins over the record and over the deck's design.title.rule on an opener", () => {
    const design = { title: { rule: hairline }, opener: { title: { rule: 'above' } } };
    const cover = compose({ design, slides: [{ layout: 'cover', title: 'Annual review' }, { title: 'Revenue grew', items: ['North', 'South'] }] });
    assert.equal(cover.titleRule.position, 'above');
    assert.equal(cover.design.paths['title.rule'], 'design.opener.title.rule');
    const content = compose({ design, slides: [{ layout: 'cover', title: 'Annual review' }, { title: 'Revenue grew', items: ['North', 'South'] }] }, 1);
    assert.equal(content.titleRule.position, 'below');
    assert.equal(compose({ design: { opener: { title: { rule: 'none' } } }, slides: [{ layout: 'section', title: 'Part two' }] }).titleRule, undefined);
  });

  test("the theme's rule replaces it too, and the slide's own beats the deck's", () => {
    const themed = { design: { theme: 'custom:ruled' }, catalogs: { custom: { themes: { ruled: { name: 'Ruled', design: { title: { rule: 'below' } } } } } } };
    const result = compose({ ...themed, slides: [{ layout: 'section', title: 'Part two' }] });
    assert.deepEqual([result.titleRule.position, result.design.sources['title.rule']], ['below', 'theme']);
    const own = compose({ design: { title: { rule: 'none' } }, slides: [{ layout: 'section', title: 'Part two', design: { title: { rule: 'above' } } }] });
    assert.deepEqual([own.titleRule?.position, own.design.sources['title.rule']], ['above', 'slide']);
  });

  test("a custom record's rule, and a record's subtitle rule, are defaults as well; the record's other fields still beat the deck", () => {
    const record = { name: 'Part', opener: true, design: { title: { rule: 'below', caps: 'all' }, subtitle: { rule: 'above' } }, regions: [{ name: 'title' }] };
    const hints = resolveDesignHints({ presentation: { design: { title: { rule: 'none', caps: 'small' }, subtitle: { rule: 'below' } } }, layout: record, slideIndex: 0 });
    assert.equal(hints.title.rule, 'none');
    assert.equal(hints.subtitle.rule, 'below');
    assert.deepEqual([hints.title.caps, hints.sources['title.caps']], ['all', 'layout'], 'every other field: the record beats the deck');
    // With nothing written the record's subtitle rule still answers.
    assert.equal(resolveDesignHints({ layout: record, slideIndex: 0 }).subtitle.rule, 'above');
  });

  test('validate: the deck rule that replaces a record rule is no longer reported as a value that does not reach the slide', () => {
    const findings = (deck) => validate({ language: 'en', ...deck }, { catalogs, only: ['opf/design-precedence'] }).findings;
    assert.deepEqual(findings({ design: { title: { rule: 'below' } }, slides: [{ layout: 'cover', title: 'Annual review' }, { layout: 'section', title: 'Part two' }] }), []);
    assert.deepEqual(findings({ design: { opener: { title: { rule: 'none' } } }, slides: [{ layout: 'cover', title: 'Annual review' }] }), []);
  });
});

describe('a full title rule below and a subtitle', () => {
  const content = { title: 'Revenue grew in every region', subtitle: 'Fiscal year 2026, by region', items: ['North up twelve percent', 'South up nine percent'] };
  const rule = (deckRule, slide = content, extra = {}) => compose({ design: { title: { rule: deckRule }, ...extra }, slides: [slide] });

  test('a full hairline stands under the whole heading: after the subtitle, before the body', () => {
    const result = rule(hairline), title = item(result, 'title'), subtitle = item(result, 'subtitle');
    assert.equal(result.titleRule.position, 'below');
    assert.ok(result.titleRule.box.y >= bottom(subtitle.box) - 0.5, `${result.titleRule.box.y} vs subtitle ${bottom(subtitle.box)}`);
    assert.ok(subtitle.box.y < result.titleRule.box.y && title.box.y < subtitle.box.y);
    for (const block of result.items.filter((entry) => !['title', 'subtitle', 'tag'].includes(entry.field))) assert.ok(block.box.y >= bottom(result.titleRule.box) - 0.5, block.path);
  });

  test('a bar of any set length stays between the title and the subtitle, a very long one too', () => {
    for (const bar of ['below', { position: 'below', length: 160, thickness: 4 }, { position: 'below', length: 1000, thickness: 1 }]) {
      const result = rule(bar), title = item(result, 'title'), subtitle = item(result, 'subtitle');
      assert.ok(result.titleRule.box.y >= bottom(title.box) - 0.5 && bottom(result.titleRule.box) <= subtitle.box.y + 0.5, JSON.stringify(bar));
    }
  });

  test('without a subtitle the full hairline stands under the title, as before', () => {
    const result = rule(hairline, { title: content.title, items: content.items });
    assert.ok(Math.abs(result.titleRule.box.y - bottom(item(result, 'title').box)) < 40, `${result.titleRule.box.y}`);
    assert.equal(item(result, 'subtitle'), undefined);
  });

  test("with a subtitle rule below too, both draw: the subtitle's first, the title's under it", () => {
    const result = rule(hairline, content, { subtitle: { rule: 'below' } });
    const subtitle = item(result, 'subtitle');
    assert.ok(result.subtitleRule.box.y >= bottom(subtitle.box) - 0.5);
    assert.ok(result.titleRule.box.y >= bottom(result.subtitleRule.box) - 0.5, `${result.titleRule.box.y} vs ${bottom(result.subtitleRule.box)}`);
  });

  test('the subtitle that wants the line between writes it on the subtitle', () => {
    const result = compose({ design: { subtitle: { rule: { position: 'above', length: 'full', thickness: 1 } } }, slides: [content] });
    const title = item(result, 'title'), subtitle = item(result, 'subtitle');
    assert.ok(result.subtitleRule.box.y >= bottom(title.box) - 0.5 && bottom(result.subtitleRule.box) <= subtitle.box.y + 0.5);
  });

  test('on an opener with a subtitle as well', () => {
    const result = rule(hairline, { layout: 'cover', title: 'Annual review', subtitle: 'What we shipped this year' });
    assert.ok(result.titleRule.box.y >= bottom(item(result, 'subtitle').box) - 0.5);
  });
});

describe('design.title.color does not reach an opener', () => {
  test('color is an opener field of its own, beside fontSize; the other fields still flow', () => {
    assert.deepEqual([...OPENER_OWN_FIELDS], ['fontSize', 'color']);
    assert.deepEqual([...OPENER_FLOW_FIELDS], ['fontWeight', 'letterSpacing', 'caps', 'align', 'rule']);
  });

  test("the deck's design.title.color colors the supporting slides only; design.opener.title.color colors the openers", () => {
    const design = { theme: 'studio', title: { color: 'primary' }, subtitle: { color: 'accent2' } };
    const slides = [...OPENERS.map((layout) => ({ layout, title: 'Annual review', subtitle: 'What we shipped' })), { title: 'Revenue grew', subtitle: 'By region', items: ['North', 'South'] }];
    OPENERS.forEach((layout, index) => {
      const result = compose({ design, slides }, index);
      assert.equal(result.design.title?.color, undefined, layout);
      assert.equal(result.design.subtitle?.color, undefined, layout);
    });
    const content = compose({ design, slides }, OPENERS.length);
    assert.deepEqual([content.design.title.color, content.design.subtitle.color], ['primary', 'accent2']);
    const own = { ...design, opener: { title: { color: 'light1' }, subtitle: { color: 'light2' } } };
    for (const index of [0, 4]) {
      const result = compose({ design: own, slides }, index);
      assert.deepEqual([result.design.title.color, result.design.paths['title.color'], result.design.subtitle.color], ['light1', 'design.opener.title.color', 'light2']);
    }
    assert.equal(compose({ design: own, slides }, OPENERS.length).design.title.color, 'primary');
  });

  test("at every level, as fontSize: not from the slide's own design.title, the layout record's or the theme's", () => {
    const opener = { opener: true, regions: [{ name: 'title' }] };
    const levels = {
      slide: { slide: { design: { title: { color: 'accent5' } } } },
      layout: { layout: { ...opener, design: { title: { color: 'accent5' } } } },
      theme: { theme: { design: { title: { color: 'accent5' } } } },
      deck: { presentation: { design: { title: { color: 'accent5' } } } },
    };
    for (const [level, options] of Object.entries(levels)) {
      assert.equal(resolveDesignHints({ layout: opener, ...options, slideIndex: 0 }).title?.color, undefined, level);
      // The same level's design.opener.title.color answers.
      const key = Object.keys(options)[0], value = structuredClone(options[key]);
      value.design.opener = { title: { color: 'accent6' } };
      assert.equal(resolveDesignHints({ layout: opener, ...options, [key]: value, slideIndex: 0 }).title.color, 'accent6', level);
    }
    // A slide's own design.opener.title.color beats a deck's.
    assert.equal(resolveDesignHints({ layout: opener, presentation: { design: { opener: { title: { color: 'accent4' } } } }, slide: { design: { opener: { title: { color: 'accent3' } } } } }).title.color, 'accent3');
    // The preview and the PPTX export draw what composition resolves (render test/title-keys.mjs, pptx test/title-rule-openers.mjs).
  });
});
