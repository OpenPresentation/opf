// FR-19 (decks study F3, E2): a heading keeps the size the author requested. A run `fontSize` on the title, subtitle or tag, and the
// title's design.title.fontSize (OPF 0.38: `auto` or points; design.titleSlide.title.fontSize on a title slide, design.subtitle.fontSize), is honored: the heading box grows to hold it on as many lines as its words
// take, the body composes in the rest, and the fit sets it smaller only when the slide cannot hold it (opf/text-shrunk names both sizes).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { HEADING_DISPLAY_SIZES, TITLE_SIZES, TITLE_SIZE_MAX, requestedRunSize, composeSlide, resolveDesignHints } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const HEADINGS = new Set(['title', 'subtitle', 'tag']);
const title = (result) => result.items.find((item) => item.field === 'title');
const body = (result) => result.items.filter((item) => !HEADINGS.has(item.field));
// The sizes (canvas px) of every drawn fragment of a rich fit, one array per line.
const fragments = (item) => item.text.richLines.map((line) => line.fragments.map((fragment) => fragment.fontSize));
const lines = (item) => (item.text.richLines ?? item.text.lines).length;
const near = (a, b, tolerance = 0.02) => Math.abs(a - b) <= tolerance;
const list = { items: ['North up twelve percent', 'South up nine percent', 'East up four percent', 'West flat on the year'] };
const deck = (slides, extra = {}) => ({ name: 'Display titles', language: 'en-US', ...extra, slides });
const findings = (document, rule) => validate(document, { catalogs: [gallery], only: [rule] }).findings;

test('requestedRunSize: the largest run size of visible text, with its run', () => {
  assert.deepEqual(requestedRunSize([{ text: 'Annual ', fontSize: 40 }, { text: 'Review', fontSize: 96 }]), { size: 96, index: 1 });
  assert.equal(requestedRunSize('Annual Review'), undefined);
  assert.equal(requestedRunSize([{ text: 'Annual Review', bold: true }]), undefined);
  // A run of only spaces requests nothing.
  assert.equal(requestedRunSize([{ text: '  ', fontSize: 200 }, 'Review']), undefined);
});

test('a 96 pt two-line cover title is drawn at 96 pt, on the cover record and with no layout', () => {
  const value = [{ text: 'Annual\nReview', fontSize: 96 }];
  for (const [name, options] of [['cover', { layout: gallery.layouts.cover }], ['none', {}]]) {
    const result = composeSlide({ ...(name === 'cover' ? { layout: 'cover' } : {}), title: value }, options);
    const item = title(result);
    assert.equal(lines(item), 2, name);
    for (const line of fragments(item)) for (const size of line) assert.ok(near(size, 96 * 4 / 3), `${name}: ${size} px`);
    assert.deepEqual(item.requestedSize, { size: 96, drawn: 96, path: 'slides.0.title.0' }, name);
    // The group stays inside the content box (the slide less its padding).
    assert.ok(item.box.y >= 0.08 * 720 - 0.5 && item.box.y + item.box.height <= 720 - 0.08 * 720 + 0.5, `${name}: ${item.box.y} + ${item.box.height}`);
  }
  // Before FR-19 the heading box (26% of the slide) capped it near 76 px; a plain cover title is unchanged.
  assert.equal(title(composeSlide({ title: 'Annual Review' })).requestedSize, undefined);
});

test('a sized title on a slide with a body takes the lines it needs and the body composes below it', () => {
  const result = composeSlide({ title: [{ text: 'Revenue grew in every region this year', fontSize: 72 }], blocks: [list] });
  const item = title(result);
  assert.ok(lines(item) >= 2);
  for (const line of fragments(item)) for (const size of line) assert.ok(near(size, 96));
  assert.equal(item.requestedSize.drawn, 72);
  const top = item.box.y + item.box.height;
  for (const block of body(result)) assert.ok(block.box.y >= top, `${block.path} starts at ${block.box.y}, under ${top}`);
});

test('a title too large for the slide is set smaller, and opf/text-shrunk names the requested and the drawn size', () => {
  const slide = { title: [{ text: 'Revenue grew in every region this year and will grow again in the next one', fontSize: 120 }], blocks: [list] };
  const item = title(composeSlide(slide));
  assert.equal(item.requestedSize.size, 120);
  assert.ok(item.requestedSize.drawn < 120);
  // On a slide with a body the title takes at most half the content height.
  assert.ok(item.box.height <= (720 - 2 * 0.08 * 720) / 2 + 1);
  const [finding, ...rest] = findings(deck([slide]), 'opf/text-shrunk');
  assert.equal(rest.length, 0);
  assert.equal(finding.path, '/slides/0/title/0');
  assert.equal(finding.measured.requestedPt, 120);
  assert.equal(finding.measured.drawnPt, item.requestedSize.drawn);
  assert.match(finding.message, /^The title requests 120 pt and is drawn at/);
  // A size the slide holds is no finding.
  assert.deepEqual(findings(deck([{ title: [{ text: 'Annual\nReview', fontSize: 96 }] }]), 'opf/text-shrunk'), []);
});

test('design.title.fontSize: a number requests that many points of every title that sets no run size; a run size wins', () => {
  const item = title(composeSlide({ title: 'Revenue grew in every region', blocks: [list], design: { title: { fontSize: 40 } } }));
  assert.ok(near(item.text.fontSize, 40 * 4 / 3));
  assert.deepEqual(item.requestedSize, { size: 40, drawn: 40, path: 'slides.0.design.title.fontSize' });
  // From the deck, the theme or the layout record by the usual chain.
  const fromDeck = title(composeSlide({ title: 'Revenue', blocks: [list] }, { presentation: { design: { title: { fontSize: 44 } } }, slideIndex: 0 }));
  assert.deepEqual(fromDeck.requestedSize, { size: 44, drawn: 44, path: 'design.title.fontSize' });
  const fromTheme = title(composeSlide({ title: 'Revenue', blocks: [list] }, { themeDesign: { title: { fontSize: 36 } } }));
  assert.equal(fromTheme.requestedSize.size, 36);
  const run = title(composeSlide({ title: [{ text: 'Revenue', fontSize: 30 }], blocks: [list], design: { title: { fontSize: 60 } } }));
  assert.deepEqual(run.requestedSize, { size: 30, drawn: 30, path: 'slides.0.title.0' });
  // A long title at a requested size wraps instead of stepping down to one line (LH-51 steps only an automatic title).
  const long = title(composeSlide({ title: 'Revenue grew in every region of the company this year', blocks: [list], design: { title: { fontSize: 40 } } }));
  assert.ok(near(long.text.fontSize, 40 * 4 / 3));
});

test('design.titleSlide.title.fontSize: applies on a title slide (a layout record of type title or section, such as a cover); a slide with a body keeps auto', () => {
  const words = 'A longer cover title that takes three lines at display size easily';
  const cover = title(composeSlide({ title: words, design: { titleSlide: { title: { fontSize: 56.25 } } } }, { layout: gallery.layouts.cover }));
  assert.ok(near(cover.text.fontSize, HEADING_DISPLAY_SIZES.title));
  assert.ok(lines(cover) >= 3);
  assert.deepEqual(cover.requestedSize, { size: HEADING_DISPLAY_SIZES.title * 0.75, drawn: HEADING_DISPLAY_SIZES.title * 0.75, path: 'slides.0.design.titleSlide.title.fontSize' });
  // auto grows the cover title only while it keeps its lines (LH-129): smaller than display here.
  const automatic = title(composeSlide({ title: words }, { layout: gallery.layouts.cover }));
  assert.ok(automatic.text.fontSize < HEADING_DISPLAY_SIZES.title);
  assert.equal(automatic.requestedSize, undefined);
  // A statement (titleOnly) title with no body is its slide's message; its own design.title sets its size, design.titleSlide does not.
  const statement = title(composeSlide({ title: 'Trust is earned in small steps', design: { title: { fontSize: 56.25 } } }, { layout: gallery.layouts.statement }));
  assert.ok(near(statement.text.fontSize, HEADING_DISPLAY_SIZES.title));
  // A content slide draws as with auto.
  const content = composeSlide({ title: 'Revenue grew in every region', blocks: [list], design: { titleSlide: { title: { fontSize: 56.25 } } } });
  const plain = composeSlide({ title: 'Revenue grew in every region', blocks: [list] });
  assert.equal(title(content).requestedSize, undefined);
  assert.deepEqual(title(content).box, title(plain).box);
  assert.equal(title(content).text.fontSize, title(plain).text.fontSize);
});

test('a sized title beside the body (design.title.position start) takes the column\'s height; a section title keeps its size', () => {
  const result = composeSlide({ title: [{ text: 'Revenue grew in every region', fontSize: 60 }], blocks: [list], design: { title: { position: 'start' } } });
  const item = title(result);
  assert.equal(item.requestedSize.drawn, 60);
  assert.ok(lines(item) >= 3);
  for (const block of body(result)) assert.ok(block.box.x >= item.box.x + item.box.width, block.path);
  const section = title(composeSlide({ layout: 'section', title: [{ text: 'Part two', fontSize: 110 }] }, { layout: gallery.layouts.section }));
  assert.equal(section.requestedSize.drawn, 110);
  for (const line of fragments(section)) for (const size of line) assert.ok(near(size, 110 * 4 / 3));
});

test('a sized subtitle and tag keep their sizes too', () => {
  const result = composeSlide({ tag: [{ text: 'Q3', fontSize: 20 }], title: 'Annual Review', subtitle: [{ text: 'What we learned this year', fontSize: 40 }] });
  const subtitle = result.items.find((item) => item.field === 'subtitle'), tag = result.items.find((item) => item.field === 'tag');
  assert.equal(subtitle.requestedSize.drawn, 40);
  assert.ok(near(fragments(subtitle)[0][0], 40 * 4 / 3));
  assert.equal(tag.requestedSize.drawn, 20);
});

test('E2: sized runs in an automatic group row are drawn at their size, and a lone metric fills its slide', () => {
  const groups = ['72%', '48', '9'].map((value) => ({ blocks: [{ text: [{ text: value, fontSize: 84 }] }, { text: 'What this figure measures' }] }));
  const result = composeSlide({ title: 'Our year in numbers', blocks: groups });
  const values = result.items.filter((item) => item.field === 'text' && Array.isArray(item.value));
  assert.equal(values.length, 3);
  for (const item of values) for (const line of fragments(item)) for (const size of line) assert.ok(near(size, 84 * 4 / 3), `${item.path}: ${size}`);
  const metric = composeSlide({ title: 'Growth', blocks: [{ metric: { value: '112%', label: 'Revenue growth' } }] });
  assert.ok(body(metric)[0].text.fontSize >= HEADING_DISPLAY_SIZES.title * 2);
});

test('design.title.fontSize resolves per field; a value the schema refuses is skipped', () => {
  assert.deepEqual([...TITLE_SIZES], ['auto']);
  assert.equal(TITLE_SIZE_MAX, 4000);
  for (const bad of [0, -12, 5000, 'big', 'display', Number.NaN]) assert.equal(resolveDesignHints({ slide: { design: { title: { fontSize: bad } } } }).title, undefined, String(bad));
  const hints = resolveDesignHints({ slide: { design: { title: { fontSize: 'auto' } } }, presentation: { design: { title: { fontSize: 60 } } }, theme: { design: { titleSlide: { title: { fontSize: 56.25 } } } }, slideIndex: 2 });
  assert.equal(hints.title.fontSize, 'auto');
  assert.equal(hints.paths['title.fontSize'], 'slides.2.design.title.fontSize');
  // design.titleSlide applies only to a title slide.
  assert.equal(resolveDesignHints({ theme: { design: { titleSlide: { title: { fontSize: 56.25 } } } } }).title, undefined);
  assert.equal(resolveDesignHints({ theme: { design: { titleSlide: { title: { fontSize: 56.25 } } } }, type: 'section' }).sources['title.fontSize'], 'theme');
  assert.equal(resolveDesignHints({ theme: { design: { titleSlide: { title: { fontSize: 56.25 } } } }, type: 'titleOnly' }).title, undefined);
  // The schema: auto and positive points up to PowerPoint's 4000.
  for (const value of ['auto', 12, 4000]) assert.equal(validate(deck([{ title: 'T', design: { title: { fontSize: value } } }])).schemaValid, true, String(value));
  for (const value of ['large', 'display', 0, -1, 4001]) assert.equal(validate(deck([{ title: 'T', design: { title: { fontSize: value } } }])).schemaValid, false, String(value));
  // A run's fontSize has the same ceiling.
  for (const [value, valid] of [[4000, true], [4001, false]]) assert.equal(validate(deck([{ title: [{ text: 'T', fontSize: value }] }])).schemaValid, valid, `run ${value}`);
});

test('Markdown and YAML keep design.title, design.titleSlide and a sized title run', async () => {
  const { fromMarkdown, toMarkdown } = await import('../dist/markdown.js');
  const { fromYaml, toYaml } = await import('../dist/yaml.js');
  const source = deck([
    { layout: 'cover', title: [{ text: 'Annual\nReview', fontSize: 96 }], subtitle: 'What we shipped' },
    { title: 'Revenue grew in every region', design: { title: { fontSize: 40 } }, items: ['North', 'South'] },
    { layout: 'statement', title: 'Trust is earned in small steps', design: { titleSlide: { title: { fontSize: 56.25 } } } },
  ], { design: { titleSlide: { title: { fontSize: 56.25 } } } });
  const markdown = fromMarkdown(toMarkdown(source).markdown).presentation;
  const yaml = fromYaml(toYaml(source).yaml).presentation;
  for (const [label, back] of [['markdown', markdown], ['yaml', yaml]]) {
    assert.deepEqual(back.design.titleSlide.title, { fontSize: 56.25 }, label);
    assert.deepEqual(back.slides[0].title, [{ text: 'Annual\nReview', fontSize: 96 }], label);
    assert.deepEqual(back.slides[1].design.title, { fontSize: 40 }, label);
    assert.deepEqual(back.slides[2].design.titleSlide.title, { fontSize: 56.25 }, label);
    // The heading draws the same after the round trip.
    assert.deepEqual(title(composeSlide(back.slides[0], { layout: gallery.layouts.cover })).requestedSize, title(composeSlide(source.slides[0], { layout: gallery.layouts.cover })).requestedSize, label);
  }
});

test('opf/title-slide-style-ignored: design.titleSlide on a slide that is no title slide is reported at the slide key only', () => {
  const body = { title: 'Revenue grew in every region', items: ['North', 'South'] };
  const [finding, ...rest] = findings(deck([{ ...body, design: { titleSlide: { title: { fontSize: 56.25 } } } }]), 'opf/title-slide-style-ignored');
  assert.equal(rest.length, 0);
  assert.equal(finding.path, '/slides/0/design/titleSlide');
  assert.equal(finding.severity, 'info');
  // On a title slide (a cover), and from the deck, a theme or a layout record, nothing is reported; a statement (titleOnly) is no title slide.
  assert.deepEqual(findings(deck([{ layout: 'cover', title: 'Annual Review', design: { titleSlide: { title: { fontSize: 56.25 } } } }]), 'opf/title-slide-style-ignored'), []);
  assert.equal(findings(deck([{ layout: 'statement', title: 'Trust is earned in small steps', design: { titleSlide: { title: { fontSize: 56.25 } } } }]), 'opf/title-slide-style-ignored').length, 1);
  assert.deepEqual(findings(deck([body, { layout: 'cover', title: 'Annual Review' }], { design: { titleSlide: { title: { fontSize: 56.25 } } } }), 'opf/title-slide-style-ignored'), []);
  // A number of points on the same slide is honored and not reported.
  assert.deepEqual(findings(deck([{ ...body, design: { title: { fontSize: 44 } } }]), 'opf/title-slide-style-ignored'), []);
});

test('a heading with sizes on its runs and a design size: the design size is what a run without a size draws at, and the least height of a line', () => {
  const runs = [{ text: 'Annual ', fontSize: 30 }, 'review'];
  const sizes = design => title(composeSlide({ title: runs, items: ['North', 'South'], ...(design ? { design } : {}) })).text.richLines[0].fragments.map(fragment => fragment.fontSize);
  assert.deepEqual(sizes({ title: { fontSize: 24 } }), [40, 32]);
  assert.equal(sizes()[0], 40);
  assert.ok(sizes()[1] > 40, 'without a design size, the role size');
});
