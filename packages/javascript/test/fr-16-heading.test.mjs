// FR-16: heading placement. composition.padding takes one inset per side beside a number (a side at 0 lets the body reach that edge),
// composition.headingGap sets the space between the heading group and the body, and a slide's `icon` is a mark drawn without a chip at
// the top of its heading group. A deck without the new keys composes exactly as before: a number padding of 0.08 and no padding are the
// same pixels, and the per-side form with four equal sides is the number.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { composeSlide, HEADING_MARK_SIZE } from '../dist/composition.js';
import { validate } from '../dist/index.js';
import { fromMarkdown, toMarkdown } from '../dist/markdown.js';
import { fromYaml, toYaml } from '../dist/yaml.js';

const layout = (id) => JSON.parse(readFileSync(new URL(`../../gallery/catalog/layouts/${id}.json`, import.meta.url), 'utf8'));
const DOT = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"/></svg>';
const WIDE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><rect x="2" y="6" width="20" height="20" fill="#0F766E"/><rect x="42" y="6" width="20" height="20" fill="#F59E0B"/></svg>';
const presentation = { icons: { dot: DOT, wide: WIDE } };
const base = {
  tag: 'Review',
  title: 'Quarterly results across all regions',
  blocks: [{ text: 'Revenue grew in every region this quarter, led by new accounts.' }, { items: ['Onboarding', 'Retention', 'Expansion'] }],
};
const compose = (slide, options = {}) => composeSlide(slide, { width: 1280, height: 720, presentation, ...options });
const boxes = (result) => result.items.map((item) => [item.path, item.box]);
const item = (result, field) => result.items.find((entry) => entry.field === field);
const body = (result) => result.items.filter((entry) => !['tag', 'title', 'subtitle'].includes(entry.field));
const top = (result) => Math.min(...body(result).map((entry) => entry.box.y));

test('a number padding and four equal sides compose as no padding at the default', () => {
  const plain = compose(base);
  assert.deepEqual(boxes(compose({ ...base, composition: { padding: 0.08 } })), boxes(plain));
  assert.deepEqual(boxes(compose({ ...base, composition: { padding: { top: 0.08, right: 0.08, bottom: 0.08, left: 0.08 } } })), boxes(plain));
  assert.deepEqual(boxes(compose({ ...base, composition: { padding: { top: 0.08 } } })), boxes(plain), 'omitted sides keep the default');
  for (const id of ['text', 'two-column', 'chart']) {
    const record = layout(id);
    const slide = id === 'chart' ? { title: 'Chart', blocks: [{ chart: { type: 'bar', data: { columns: ['Quarter', 'Riders'], rows: [['Q1', 1], ['Q2', 2]] } } }] } : base;
    assert.deepEqual(boxes(compose({ ...slide, composition: { padding: 0.08 } }, { layout: record })), boxes(compose(slide, { layout: record })), id);
  }
});

test('each side moves its own edge', () => {
  const plain = compose(base);
  const left = compose({ ...base, composition: { padding: { left: 0.02 } } });
  assert.ok(item(left, 'title').box.x < item(plain, 'title').box.x, 'a smaller left inset moves the title left');
  assert.equal(item(left, 'title').box.y, item(plain, 'title').box.y, 'the top stays');
  const topOnly = compose({ ...base, composition: { padding: { top: 0.03 } } });
  assert.ok(item(topOnly, 'tag').box.y < item(plain, 'tag').box.y, 'a smaller top inset raises the headings');
  assert.equal(item(topOnly, 'title').box.x, item(plain, 'title').box.x, 'the left stays');
  const cards = { title: 'Next', design: { contentBox: true }, blocks: [{ text: 'Timed transfers' }, { text: 'Live boards' }, { text: 'A late service trial' }] };
  const bottom = (result) => Math.max(...body(result).map((entry) => entry.box.y + entry.box.height));
  const closed = compose(cards), open = compose({ ...cards, composition: { padding: { bottom: 0 } } });
  assert.ok(bottom(closed) <= 720 - 0.08 * 720 + 1, `the default keeps the inset (${bottom(closed)})`);
  assert.ok(bottom(open) > bottom(closed) && bottom(open) <= 720, `a bottom side at 0 lets the cards run to the edge (${bottom(open)})`);
});

test('a slide merges its padding sides over the layout record', () => {
  const record = structuredClone(layout('text'));
  record.composition = { ...record.composition, padding: { top: 0.04, left: 0.04, right: 0.04, bottom: 0.04 } };
  const merged = compose({ ...base, composition: { padding: { left: 0.1 } } }, { layout: record });
  const explicit = compose({ ...base, composition: { padding: { top: 0.04, right: 0.04, bottom: 0.04, left: 0.1 } } }, { layout: record });
  assert.deepEqual(boxes(merged), boxes(explicit));
});

test('headingGap sets the space between the headings and the body', () => {
  const long = { title: 'A plan', blocks: [{ items: Array.from({ length: 9 }, (_, index) => `Step ${index + 1} of the plan, written out in full`) }] };
  const plain = compose(long), tight = compose({ ...long, composition: { headingGap: 0 } }), wide = compose({ ...long, composition: { headingGap: 0.12 } });
  const titleBottom = (result) => item(result, 'title').box.y + item(result, 'title').box.height;
  assert.ok(Math.abs(top(tight) - titleBottom(tight)) <= 1, `0 puts the body under the title (${top(tight)} vs ${titleBottom(tight)})`);
  assert.ok(top(wide) > top(plain), 'a larger gap moves the body down');
  for (const id of ['text', 'two-column']) {
    const record = layout(id);
    const slide = { title: 'A plan', blocks: [{ items: long.blocks[0].items }, { items: long.blocks[0].items.slice(0, 7) }] };
    const a = compose(slide, { layout: record }), b = compose({ ...slide, composition: { headingGap: 0.01 } }, { layout: record });
    assert.ok(top(b) < top(a), `${id}: a smaller heading gap raises the body (${top(b)} < ${top(a)})`);
    assert.deepEqual(item(b, 'title').box, item(a, 'title').box, `${id}: the title stays`);
  }
});

test('the heading mark: a glyph, a multicolor picture, a cover and a slide without headings', () => {
  const plain = compose(base);
  const marked = compose({ ...base, icon: 'dot' });
  const mark = marked.icons.find((icon) => icon.path === 'icon' || icon.path.endsWith('.icon') || icon.mark);
  assert.ok(mark?.mark, 'the mark is composed');
  assert.equal(mark.chip.radius, 0, 'a mark has no chip');
  assert.equal(mark.box.height, HEADING_MARK_SIZE, 'the mark is 48 px at 1280 x 720');
  assert.equal(mark.box.width, mark.box.height, 'a glyph is square');
  assert.equal(mark.box.x, item(marked, 'tag').box.x, 'it stands at the side the title is aligned to');
  assert.ok(item(marked, 'tag').box.y >= mark.box.y + mark.box.height, 'it stands above the tag');
  assert.ok(item(marked, 'tag').box.y > item(plain, 'tag').box.y, 'it takes room from the heading group');
  const wide = compose({ ...base, icon: 'wide' }).icons.find((icon) => icon.mark);
  assert.ok(wide.picture, 'a multicolor SVG is drawn in its own colors');
  assert.equal(wide.box.width, wide.box.height * 2, 'its width follows its aspect ratio');
  const cover = compose({ title: 'Cover title', subtitle: 'A subtitle', icon: 'dot' }, { layout: layout('cover') });
  const coverMark = cover.icons.find((icon) => icon.mark);
  assert.ok(coverMark, 'a cover draws the mark');
  assert.ok(coverMark.box.y + coverMark.box.height <= item(cover, 'title').box.y, 'above the title');
  const bare = compose({ blocks: [{ text: 'No heading here' }], icon: 'dot' });
  assert.equal(bare.icons?.some((icon) => icon.mark) ?? false, false);
  assert.ok(bare.diagnostics.some((finding) => finding.code === 'icon-dropped' && /heading/.test(finding.message)), 'a slide without headings reports the dropped mark');
});

test('composition checks the new keys', () => {
  const check = (composition) => () => compose({ ...base, composition });
  assert.doesNotThrow(check({ padding: { top: 0, left: 0.2 }, headingGap: 0 }));
  for (const composition of [{ padding: { top: 0.3 } }, { padding: { start: 0.05 } }, { headingGap: -0.01 }, { headingGap: 0.3 }])
    assert.throws(check(composition), (error) => /composition.(padding|headingGap)/.test(error.message), JSON.stringify(composition));
});

test('the schema accepts the keys and refuses what composition refuses', () => {
  const deck = (slide) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', icons: { dot: DOT }, slides: [slide] });
  assert.equal(validate(deck({ title: 'Ok', icon: 'dot', composition: { padding: { top: 0.05, bottom: 0 }, headingGap: 0.04 } })).valid, true);
  assert.equal(validate(deck({ title: 'Bad', composition: { padding: { top: 0.5 } } })).valid, false);
  assert.equal(validate(deck({ title: 'Bad', composition: { padding: {} } })).valid, false, 'an empty object is refused');
  assert.equal(validate(deck({ title: 'Bad', composition: { padding: { inline: 0.05 } } })).valid, false);
  assert.equal(validate(deck({ title: 'Bad', composition: { headingGap: 0.25 } })).valid, false);
});

test('a side set to 0 is not reported as tight spacing; a small number padding still is', () => {
  const deck = (composition) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', slides: [{ title: 'Edge', design: { contentBox: true }, composition, blocks: [{ text: 'One' }, { text: 'Two' }] }] });
  const tight = (report) => report.findings.filter((finding) => finding.ruleId === 'opf/tight-spacing');
  assert.equal(tight(validate(deck({ padding: { top: 0.08, right: 0.08, bottom: 0, left: 0.08 } }))).length, 0);
  assert.ok(tight(validate(deck({ padding: 0.03 }))).length > 0);
});

test('Markdown and YAML keep the keys: the example deck round-trips', () => {
  const example = JSON.parse(readFileSync(new URL('../../../examples/technical/heading-placement.opf.json', import.meta.url), 'utf8'));
  const markdown = toMarkdown(example);
  assert.equal(markdown.report.lossless, true);
  assert.match(markdown.markdown, /```opf-slide\nicon: lucide:compass\n```/, 'the mark is written in the slide fence');
  assert.match(markdown.markdown, /headingGap: 0\.06/);
  assert.deepEqual(fromMarkdown(markdown.markdown).presentation.slides, example.slides);
  assert.deepEqual(fromYaml(toYaml(example).yaml).presentation, example);
});
