// OPF 0.38, the owner's picks of 2026-12-18 on the title keys (FR-18 Q3 and Q4, title keys question 2):
// 1. A layout record's title rule (the gallery title slides' and numbers' accent bar, design.title.rule "above") is a default: a rule the author
//    writes on the slide, the deck or the theme replaces it, design.titleSlide.title.rule and "none" included. The one exception to "the layout
//    record beats the deck"; the subtitle's rule follows it too. The counterexample the owner chose knowingly: a deck-wide full hairline
//    lands on the cover as well.
// 2. With a subtitle, a title rule below with length "full" stands under the whole heading (after the subtitle); a bar of any set length
//    stays under the title.
// 3. The deck's and the theme's design.title.color do not reach a title slide, as their design.title.fontSize does not: a title slide keeps the
//    color of its ground unless design.titleSlide.title.color sets one.
// The lead's rule of 2026-12-18: a slide's own design.title (and design.subtitle) applies on that title slide, for color and fontSize
// both; only the deck's and the theme's stop at title slides. On a title slide: the slide's own value, then design.titleSlide.title of the deck or the
// theme, then the engine default. A layout record's design.title belongs to its layout, so it reaches its title slides too.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { composeSlide, TITLE_SLIDE_FLOW_FIELDS, TITLE_SLIDE_OWN_FIELDS, RECORD_DEFAULT_FIELDS, resolveDesignHints } from '../dist/composition.js';
import { resolveSlideContext, validate } from '../dist/index.js';

const catalogs = [gallery];
const compose = (deck, index = 0) => {
  const context = resolveSlideContext({ language: 'en', ...deck }, index, { catalogs });
  return composeSlide(context.slide, context.options);
};
const item = (result, field) => result.items.find((entry) => entry.field === field);
const bottom = (box) => box.y + box.height;
const RULED = ['cover', 'cover-middle', 'cover-split', 'cover-top', 'closing', 'numbers', 'section', 'section-picture', 'statement'];
const TITLE_SLIDES = ['cover', 'cover-top', 'cover-middle', 'cover-split', 'section', 'section-centered', 'section-picture', 'closing'];
const slideOn = (layout) => layout === 'numbers'
  ? { layout, title: 'Where we stand', metrics: [{ value: '12%', label: 'Growth' }, { value: '4', label: 'Regions' }, { value: '98%', label: 'Retention' }] }
  : { layout, title: 'Annual review' };
const hairline = { position: 'below', length: 'full', width: 1 };

describe("a layout record's title rule is a default", () => {
  test("a record's subtitle rule is guarded as its title rule is: it draws only on a heading-only slide", () => {
    const layouts = { r: { name: 'R', design: { title: { rule: 'above' }, subtitle: { rule: 'below' } }, regions: [{ name: 'title' }, { name: 'body' }] } };
    const on = (slide, design) => compose({ catalogs: { custom: { layouts } }, ...(design ? { design } : {}), slides: [{ layout: 'custom:r', title: 'Annual review', subtitle: 'What we shipped', ...slide }] });
    const alone = on({}), body = on({ blocks: [{ text: 'Orders rose twelve percent on the year.' }] });
    assert.deepEqual([!!alone.titleRule, !!alone.subtitleRule], [true, true], 'headings alone: both rules');
    assert.deepEqual([!!body.titleRule, !!body.subtitleRule], [false, false], 'with a body: neither');
    // A subtitle rule from the slide, the deck or the theme is not guarded: it draws on the slide with a body.
    assert.ok(on({ blocks: [{ text: 'Body.' }], design: { subtitle: { rule: 'below' } } }).subtitleRule, 'the slide');
    assert.ok(on({ blocks: [{ text: 'Body.' }] }, { subtitle: { rule: 'below' } }).subtitleRule, 'the deck');
    const themed = { ...structuredClone(gallery.themes.studio), id: 'ruled', design: { subtitle: { rule: 'below' } } };
    const theme = compose({ catalogs: { custom: { layouts, themes: { ruled: themed } } }, design: { theme: 'custom:ruled' }, slides: [{ layout: 'custom:r', title: 'Annual review', subtitle: 'What we shipped', blocks: [{ text: 'Body.' }] }] });
    assert.deepEqual([theme.design.sources['subtitle.rule'], !!theme.subtitleRule], ['theme', true], 'the theme');
    // The title rule is as before: guarded from the record, drawn from the deck.
    assert.ok(on({ blocks: [{ text: 'Body.' }] }, { title: { rule: 'above' } }).titleRule, 'the deck title rule');
  });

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

  test("the deck's design.titleSlide.title.rule wins over the record and over the deck's design.title.rule on a title slide", () => {
    const design = { title: { rule: hairline }, titleSlide: { title: { rule: 'above' } } };
    const cover = compose({ design, slides: [{ layout: 'cover', title: 'Annual review' }, { title: 'Revenue grew', list: ['North', 'South'] }] });
    assert.equal(cover.titleRule.position, 'above');
    assert.equal(cover.design.paths['title.rule'], 'design.titleSlide.title.rule');
    const content = compose({ design, slides: [{ layout: 'cover', title: 'Annual review' }, { title: 'Revenue grew', list: ['North', 'South'] }] }, 1);
    assert.equal(content.titleRule.position, 'below');
    assert.equal(compose({ design: { titleSlide: { title: { rule: 'none' } } }, slides: [{ layout: 'section', title: 'Part two' }] }).titleRule, undefined);
  });

  test("the theme's rule replaces it too, and the slide's own beats the deck's", () => {
    const themed = { design: { theme: 'custom:ruled' }, catalogs: { custom: { themes: { ruled: { name: 'Ruled', design: { title: { rule: 'below' } } } } } } };
    const result = compose({ ...themed, slides: [{ layout: 'section', title: 'Part two' }] });
    assert.deepEqual([result.titleRule.position, result.design.sources['title.rule']], ['below', 'theme']);
    const own = compose({ design: { title: { rule: 'none' } }, slides: [{ layout: 'section', title: 'Part two', design: { title: { rule: 'above' } } }] });
    assert.deepEqual([own.titleRule?.position, own.design.sources['title.rule']], ['above', 'slide']);
  });

  test("a custom record's rule, and a record's subtitle rule, are defaults as well; the record's other fields still beat the deck", () => {
    const record = { name: 'Part', type: 'section', design: { title: { rule: 'below', caps: 'all' }, subtitle: { rule: 'above' } }, regions: [{ name: 'title' }] };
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
    assert.deepEqual(findings({ design: { titleSlide: { title: { rule: 'none' } } }, slides: [{ layout: 'cover', title: 'Annual review' }] }), []);
  });
});

describe('a full title rule below and a subtitle', () => {
  const content = { title: 'Revenue grew in every region', subtitle: 'Fiscal year 2026, by region', list: ['North up twelve percent', 'South up nine percent'] };
  const rule = (deckRule, slide = content, extra = {}) => compose({ design: { title: { rule: deckRule }, ...extra }, slides: [slide] });

  test('a full hairline stands under the whole heading: after the subtitle, before the body', () => {
    const result = rule(hairline), title = item(result, 'title'), subtitle = item(result, 'subtitle');
    assert.equal(result.titleRule.position, 'below');
    assert.ok(result.titleRule.box.y >= bottom(subtitle.box) - 0.5, `${result.titleRule.box.y} vs subtitle ${bottom(subtitle.box)}`);
    assert.ok(subtitle.box.y < result.titleRule.box.y && title.box.y < subtitle.box.y);
    for (const block of result.items.filter((entry) => !['title', 'subtitle', 'tag'].includes(entry.field))) assert.ok(block.box.y >= bottom(result.titleRule.box) - 0.5, block.path);
  });

  test('a bar of any set length stays between the title and the subtitle, a very long one too', () => {
    for (const bar of ['below', { position: 'below', length: 160, width: 4 }, { position: 'below', length: 1000, width: 1 }]) {
      const result = rule(bar), title = item(result, 'title'), subtitle = item(result, 'subtitle');
      assert.ok(result.titleRule.box.y >= bottom(title.box) - 0.5 && bottom(result.titleRule.box) <= subtitle.box.y + 0.5, JSON.stringify(bar));
    }
  });

  test('without a subtitle the full hairline stands under the title, as before', () => {
    const result = rule(hairline, { title: content.title, list: content.list });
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
    const result = compose({ design: { subtitle: { rule: { position: 'above', length: 'full', width: 1 } } }, slides: [content] });
    const title = item(result, 'title'), subtitle = item(result, 'subtitle');
    assert.ok(result.subtitleRule.box.y >= bottom(title.box) - 0.5 && bottom(result.subtitleRule.box) <= subtitle.box.y + 0.5);
  });

  test('on a title slide with a subtitle as well', () => {
    const result = rule(hairline, { layout: 'cover', title: 'Annual review', subtitle: 'What we shipped this year' });
    assert.ok(result.titleRule.box.y >= bottom(item(result, 'subtitle').box) - 0.5);
  });
});

describe("the deck's and the theme's design.title.color and fontSize do not reach a title slide; the slide's own do", () => {
  test('color is a title slide field of its own, beside fontSize; the other fields still flow', () => {
    assert.deepEqual([...TITLE_SLIDE_OWN_FIELDS], ['fontSize', 'color', 'hidden']);
    assert.deepEqual([...TITLE_SLIDE_FLOW_FIELDS], ['fontWeight', 'letterSpacing', 'caps', 'align', 'rule']);
  });

  test("the deck's design.title.color colors the supporting slides only; design.titleSlide.title.color colors the title slides", () => {
    const design = { theme: 'studio', title: { color: 'primary' }, subtitle: { color: 'accent2' } };
    const slides = [...TITLE_SLIDES.map((layout) => ({ layout, title: 'Annual review', subtitle: 'What we shipped' })), { title: 'Revenue grew', subtitle: 'By region', list: ['North', 'South'] }];
    TITLE_SLIDES.forEach((layout, index) => {
      const result = compose({ design, slides }, index);
      assert.equal(result.design.title?.color, undefined, layout);
      assert.equal(result.design.subtitle?.color, undefined, layout);
    });
    const content = compose({ design, slides }, TITLE_SLIDES.length);
    assert.deepEqual([content.design.title.color, content.design.subtitle.color], ['primary', 'accent2']);
    const own = { ...design, titleSlide: { title: { color: 'light1' }, subtitle: { color: 'light2' } } };
    for (const index of [0, 4]) {
      const result = compose({ design: own, slides }, index);
      assert.deepEqual([result.design.title.color, result.design.paths['title.color'], result.design.subtitle.color], ['light1', 'design.titleSlide.title.color', 'light2']);
    }
    assert.equal(compose({ design: own, slides }, TITLE_SLIDES.length).design.title.color, 'primary');
  });

  test("not from the deck's or the theme's design.title, as fontSize; the same level's design.titleSlide.title answers", () => {
    const titleSlide = { type: 'title', regions: [{ name: 'title' }] };
    const levels = {
      theme: { theme: { design: { title: { color: 'accent5' } } } },
      deck: { presentation: { design: { title: { color: 'accent5' } } } },
      host: { deck: { title: { color: 'accent5' } } },
    };
    for (const [level, options] of Object.entries(levels)) {
      assert.equal(resolveDesignHints({ layout: titleSlide, ...options, slideIndex: 0 }).title?.color, undefined, level);
      if (level === 'host') continue;
      // The same level's design.titleSlide.title.color answers.
      const key = Object.keys(options)[0], value = structuredClone(options[key]);
      value.design.titleSlide = { title: { color: 'accent6' } };
      assert.equal(resolveDesignHints({ layout: titleSlide, ...options, [key]: value, slideIndex: 0 }).title.color, 'accent6', level);
    }
    // A slide's own design.titleSlide.title.color beats a deck's.
    assert.equal(resolveDesignHints({ layout: titleSlide, presentation: { design: { titleSlide: { title: { color: 'accent4' } } } }, slide: { design: { titleSlide: { title: { color: 'accent3' } } } } }).title.color, 'accent3');
    // The preview and the PPTX export draw what composition resolves (render test/title-keys.mjs, pptx test/title-rule-title slides.mjs).
  });

  test("a slide's own design.title and design.subtitle color and fontSize apply on its cover and its section", () => {
    const deck = { theme: 'studio', title: { color: 'primary', fontSize: 30 }, subtitle: { color: 'accent2', fontSize: 16 }, titleSlide: { title: { color: 'light1', fontSize: 60 }, subtitle: { color: 'light2', fontSize: 24 } } };
    const own = { title: { color: 'accent3', fontSize: 48 }, subtitle: { color: 'accent4', fontSize: 20 } };
    const slides = [
      { layout: 'cover', title: 'Annual review', subtitle: 'What we shipped', design: own },
      { layout: 'section', title: 'Part two', subtitle: 'The races', design: own },
      { layout: 'cover', title: 'Annual review', subtitle: 'What we shipped' },
      { title: 'Revenue grew', subtitle: 'By region', list: ['North', 'South'], design: own },
    ];
    for (const index of [0, 1]) {
      const { design } = compose({ design: deck, slides }, index);
      // The slide's own value beats design.titleSlide.title of the deck.
      assert.deepEqual([design.title.color, design.title.fontSize, design.subtitle.color, design.subtitle.fontSize], ['accent3', 48, 'accent4', 20], slides[index].layout);
      assert.deepEqual([design.paths['title.color'], design.paths['title.fontSize'], design.paths['subtitle.fontSize']],
        [`slides.${index}.design.title.color`, `slides.${index}.design.title.fontSize`, `slides.${index}.design.subtitle.fontSize`]);
    }
    // The composed title is drawn at the slide's size.
    assert.equal(item(compose({ design: deck, slides }, 0), 'title').requestedSize?.size, 48);
    // Without its own value the title slide takes design.titleSlide of the deck, never the deck's design.title.
    const plain = compose({ design: deck, slides }, 2).design;
    assert.deepEqual([plain.title.color, plain.title.fontSize, plain.subtitle.color, plain.subtitle.fontSize], ['light1', 60, 'light2', 24]);
    const bare = compose({ design: { theme: 'studio', title: { color: 'primary', fontSize: 30 } }, slides }, 2).design;
    // The size is the theme's own design.titleSlide.title.
    assert.deepEqual([bare.title?.color, bare.title?.fontSize, bare.paths['title.fontSize']], [undefined, 60, 'design.theme']);
    // Content slides are unchanged: the slide's own value, else the deck's design.title.
    assert.deepEqual([compose({ design: deck, slides }, 3).design.title.color, compose({ design: deck, slides: [{ title: 'T', list: ['a'] }] }, 0).design.title.color], ['accent3', 'primary']);
    // On the slide's own level design.titleSlide.title still comes before design.title.
    const both = compose({ design: deck, slides: [{ layout: 'cover', title: 'T', design: { ...own, titleSlide: { title: { color: 'accent6' } } } }] }, 0).design;
    assert.deepEqual([both.title.color, both.title.fontSize], ['accent6', 48]);
  });

  test("a layout record's design.title color and fontSize reach its title slides (they belong to that layout)", () => {
    const titleSlide = { type: 'title', regions: [{ name: 'title' }], design: { title: { color: 'accent5', fontSize: 52 } } };
    const result = resolveDesignHints({ layout: titleSlide, presentation: { design: { title: { color: 'primary', fontSize: 30 } } }, slideIndex: 0 });
    assert.deepEqual([result.title.color, result.title.fontSize, result.sources['title.color']], ['accent5', 52, 'layout']);
    // The slide's own value beats it.
    assert.equal(resolveDesignHints({ layout: titleSlide, slide: { design: { title: { color: 'accent1' } } }, slideIndex: 0 }).title.color, 'accent1');
  });
});
