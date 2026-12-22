// OPF 0.38: a layout record says what kind of slide it makes with `type`, in PowerPoint's words: `title` and `section` are title slides
// (design.titleSlide styles them), `titleOnly` is a heading that stands alone (design.title without the deck's and the theme's fontSize; the
// gallery's statement, and a slide without a layout and without body content), `content` is the default and is left out.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { composeSlide, layoutType, LAYOUT_TYPES, resolveDesignHints } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const title = (result) => result.items.find((item) => item.field === 'title');
const compose = (slide, options = {}) => composeSlide(slide, { slideIndex: 0, ...(slide.layout ? { layout: gallery.layouts[slide.layout] } : {}), ...options });
const deck = (slides, extra = {}) => ({ name: 'Layout type', language: 'en-US', ...extra, slides });
const list = { items: ['North grew twelve percent', 'South grew nine percent', 'East held its share'] };

test('the gallery records say their type: covers and closing title, sections section, statement titleOnly, the rest nothing', () => {
  assert.deepEqual([...LAYOUT_TYPES], ['title', 'section', 'titleOnly', 'content']);
  const expected = { cover: 'title', 'cover-top': 'title', 'cover-middle': 'title', 'cover-split': 'title', closing: 'title', section: 'section', 'section-centered': 'section', 'section-picture': 'section', statement: 'titleOnly' };
  for (const [id, record] of Object.entries(gallery.layouts)) {
    assert.equal(layoutType(record), expected[id] ?? 'content', id);
    if (!expected[id]) assert.equal(record.type, undefined, `${id} leaves content out`);
    assert.equal('titleSlide' in record, false, id);
  }
});

test('design.titleSlide reaches title and section slides, never a titleOnly slide', () => {
  const presentation = { design: { titleSlide: { title: { fontSize: 72, fontWeight: 300 } } } };
  for (const id of ['cover', 'closing', 'section', 'section-picture']) {
    const result = compose({ layout: id, title: 'Annual review' }, { presentation });
    assert.equal(result.design.titleSlide, true, id);
    assert.equal(title(result).requestedSize?.size, 72, id);
    assert.equal(result.design.title.fontWeight, 300, id);
  }
  const statement = compose({ layout: 'statement', title: 'Trust is earned in small steps' }, { presentation });
  assert.equal(statement.design.titleSlide, undefined);
  assert.equal(statement.design.titleOnly, true);
  assert.equal(title(statement).requestedSize, undefined);
  assert.equal(statement.design.title?.fontSize, undefined);
  assert.equal(statement.design.title?.fontWeight, undefined);
  // The resolver alone: design.titleSlide answers only for title and section.
  for (const type of ['title', 'section']) assert.equal(resolveDesignHints({ presentation, type }).title.fontSize, 72, type);
  for (const type of ['titleOnly', 'content']) assert.equal(resolveDesignHints({ presentation, type }).title, undefined, type);
});

test("a titleOnly slide takes design.title except the deck's and the theme's fontSize; its own and its record's size apply", () => {
  const presentation = { design: { title: { fontSize: 28, fontWeight: 600, color: 'accent2' } } };
  const theme = { title: { fontSize: 30 } };
  const hints = resolveDesignHints({ presentation, theme: { design: theme }, type: 'titleOnly' });
  assert.deepEqual(hints.title, { fontWeight: 600, color: 'accent2' });
  assert.equal(resolveDesignHints({ presentation, slide: { design: { title: { fontSize: 44 } } }, type: 'titleOnly' }).title.fontSize, 44);
  assert.equal(resolveDesignHints({ presentation, layout: { type: 'titleOnly', design: { title: { fontSize: 50 } } } }).title.fontSize, 50);
  // design.titleSlide never reaches it, on any level.
  assert.equal(resolveDesignHints({ slide: { design: { titleSlide: { title: { fontSize: 72 } } } }, type: 'titleOnly' }).title, undefined);
});

test('the statement no longer takes title slide sizes: it keeps the grown size against the deck', () => {
  const plain = title(compose({ layout: 'statement', title: 'Trust is earned in small steps' }));
  for (const design of [{ title: { fontSize: 28 } }, { titleSlide: { title: { fontSize: 72 } } }, { title: { fontSize: 28 }, titleSlide: { title: { fontSize: 72 } } }]) {
    const drawn = title(compose({ layout: 'statement', title: 'Trust is earned in small steps' }, { presentation: { design } }));
    assert.equal(drawn.requestedSize, undefined, JSON.stringify(design));
    assert.equal(drawn.text.fontSize, plain.text.fontSize, JSON.stringify(design));
  }
});

test('a slide without a layout and without body content is treated as titleOnly; with a body it is a content slide', () => {
  const presentation = { design: { title: { fontSize: 28, fontWeight: 600 }, titleSlide: { title: { fontSize: 72 } } } };
  const lone = compose({ title: 'Questions?' }, { presentation });
  assert.equal(lone.design.titleOnly, true);
  assert.equal(lone.design.titleSlide, undefined);
  assert.equal(title(lone).requestedSize, undefined);
  assert.equal(lone.design.title.fontWeight, 600);
  assert.equal(title(lone).text.fontSize, title(compose({ title: 'Questions?' })).text.fontSize);
  // A body makes it a content slide again: the deck's size reaches it.
  const body = compose({ title: 'Questions?', blocks: [list] }, { presentation });
  assert.equal(body.design.titleOnly, undefined);
  assert.equal(title(body).requestedSize?.size, 28);
  // A slide on a content layout without a body stays a content slide (no content test).
  assert.equal(title(compose({ layout: 'text', title: 'Questions?' }, { presentation })).requestedSize?.size, 28);
});

test("a deck's own record with a type works, and the layout schema takes only the four values", () => {
  const part = { name: 'Part', type: 'section', regions: [{ name: 'title', anchor: { y: 'bottom' } }] };
  const ask = { name: 'Ask', type: 'titleOnly', regions: [{ name: 'title' }] };
  const document = deck([{ layout: 'custom:part', title: 'Part two' }, { layout: 'custom:ask', title: 'What would you do with two more hours a week?' }],
    { design: { title: { fontSize: 28 }, titleSlide: { title: { fontSize: 64 } } }, catalogs: { custom: { layouts: { part, ask } } } });
  const recordFindings = (value) => validate(value).findings.filter((finding) => finding.ruleId === 'opf/catalog-record');
  assert.deepEqual(recordFindings(document), []);
  assert.equal(title(composeSlide(document.slides[0], { layout: part, presentation: document, slideIndex: 0 })).requestedSize?.size, 64);
  assert.equal(title(composeSlide(document.slides[1], { layout: ask, presentation: document, slideIndex: 1 })).requestedSize, undefined);
  for (const bad of ['opener', 'cover', true]) {
    const wrong = structuredClone(document);
    wrong.catalogs.custom.layouts.part.type = bad;
    assert.ok(recordFindings(wrong).length > 0, String(bad));
  }
  const flag = structuredClone(document);
  delete flag.catalogs.custom.layouts.part.type;
  flag.catalogs.custom.layouts.part.titleSlide = true;
  assert.ok(recordFindings(flag).length > 0, 'the boolean is no key');
});
