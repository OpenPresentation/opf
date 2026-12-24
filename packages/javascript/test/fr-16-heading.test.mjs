// FR-16: heading placement. composition.padding takes one inset per side beside a number (a side at 0 lets the body reach that edge),
// composition.headingGap sets the space between the heading group and the body, and a slide's `icon` is a mark drawn without a chip at
// the top of its heading group. A deck without the new keys composes exactly as before: a number padding of 0.08 and no padding are the
// same pixels, and the per-side form with four equal sides is the number.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { composeSlide, HEADING_MARK_SIZE } from '../dist/composition.js';
import { parseIconReference, validate } from '../dist/index.js';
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
  assert.deepEqual(boxes(compose({ ...base, composition: { padding: { top: 0.08, bottom: 0.08, start: 0.08, end: 0.08 } } })), boxes(plain));
  assert.deepEqual(boxes(compose({ ...base, composition: { padding: { top: 0.08 } } })), boxes(plain), 'omitted sides keep the default');
  for (const id of ['text', 'two-column', 'chart']) {
    const record = layout(id);
    const slide = id === 'chart' ? { title: 'Chart', blocks: [{ chart: { type: 'bar', data: { columns: ['Quarter', 'Riders'], rows: [['Q1', 1], ['Q2', 2]] } } }] } : base;
    assert.deepEqual(boxes(compose({ ...slide, composition: { padding: 0.08 } }, { layout: record })), boxes(compose(slide, { layout: record })), id);
  }
});

test('a headingGap of 1/30, the default gap, composes exactly as no headingGap', () => {
  const gap = { headingGap: 1 / 30 };
  assert.deepEqual(boxes(compose({ ...base, composition: gap })), boxes(compose(base)), 'an automatic slide');
  const record = layout('text');
  assert.deepEqual(boxes(compose({ ...base, composition: gap }, { layout: record })), boxes(compose(base, { layout: record })), 'a layout record (text)');
  // Both places do read the key: a wider gap moves the body down.
  assert.ok(top(compose({ ...base, composition: { headingGap: 0.1 } })) > top(compose(base)));
  assert.ok(top(compose({ ...base, composition: { headingGap: 0.1 } }, { layout: record })) > top(compose(base, { layout: record })));
});

test('each side moves its own edge', () => {
  const plain = compose(base);
  const left = compose({ ...base, composition: { padding: { start: 0.02 } } });
  assert.ok(item(left, 'title').box.x < item(plain, 'title').box.x, 'a smaller start inset moves the title left in a left-to-right deck');
  assert.equal(item(left, 'title').box.y, item(plain, 'title').box.y, 'the top stays');
  const topOnly = compose({ ...base, composition: { padding: { top: 0.03 } } });
  assert.ok(item(topOnly, 'tag').box.y < item(plain, 'tag').box.y, 'a smaller top inset raises the headings');
  assert.equal(item(topOnly, 'title').box.x, item(plain, 'title').box.x, 'the left stays');
  const cards = { title: 'Next', design: { surface: 'card' }, blocks: [{ text: 'Timed transfers' }, { text: 'Live boards' }, { text: 'A late service trial' }] };
  const bottom = (result) => Math.max(...body(result).map((entry) => entry.box.y + entry.box.height));
  const closed = compose(cards), open = compose({ ...cards, composition: { padding: { bottom: 0 } } });
  assert.ok(bottom(closed) <= 720 - 0.08 * 720 + 1, `the default keeps the inset (${bottom(closed)})`);
  assert.ok(bottom(open) > bottom(closed) && bottom(open) <= 720, `a bottom side at 0 lets the cards run to the edge (${bottom(open)})`);
});

test('a slide merges its padding sides over the layout record', () => {
  const record = structuredClone(layout('text'));
  record.composition = { ...record.composition, padding: { top: 0.04, start: 0.04, end: 0.04, bottom: 0.04 } };
  const merged = compose({ ...base, composition: { padding: { start: 0.1 } } }, { layout: record });
  const explicit = compose({ ...base, composition: { padding: { top: 0.04, end: 0.04, bottom: 0.04, start: 0.1 } } }, { layout: record });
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
  assert.doesNotThrow(check({ padding: { top: 0, start: 0.2 }, headingGap: 0 }));
  for (const composition of [{ padding: { top: 0.3 } }, { padding: { left: 0.05 } }, { headingGap: -0.01 }, { headingGap: 0.3 }])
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
  const deck = (composition) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', slides: [{ title: 'Edge', design: { surface: 'card' }, composition, blocks: [{ text: 'One' }, { text: 'Two' }] }] });
  const tight = (report) => report.findings.filter((finding) => finding.ruleId === 'opf/tight-spacing');
  assert.equal(tight(validate(deck({ padding: { top: 0.08, end: 0.08, bottom: 0, start: 0.08 } }))).length, 0);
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

test('padding sides are logical: start and end mirror in a right-to-left deck', () => {
  const arabic = { title: 'نتائج الربع', blocks: [{ text: 'نص' }, { text: 'نص آخر' }] };
  const rtl = (slide) => compose(slide, { presentation: { ...presentation, language: 'ar' } });
  const plain = rtl(arabic), start = rtl({ ...arabic, composition: { padding: { start: 0.02 } } }), end = rtl({ ...arabic, composition: { padding: { end: 0.02 } } });
  assert.equal(plain.direction, 'rtl');
  const right = (result) => item(result, 'title').box.x + item(result, 'title').box.width;
  const near = (a, b, message) => assert.ok(Math.abs(a - b) < 0.01, `${message} (${a} vs ${b})`);
  near(item(start, 'title').box.x, item(plain, 'title').box.x, 'start does not move the left edge in a right-to-left deck');
  assert.ok(right(start) > right(plain), `start is the right side there (${right(start)} > ${right(plain)})`);
  assert.ok(item(end, 'title').box.x < item(plain, 'title').box.x, 'end is the left side there');
  near(right(end), right(plain), 'nor end the right edge');
  const ltr = compose({ ...base, composition: { padding: { start: 0.02, end: 0.05 } } }), mirrored = rtl({ ...arabic, composition: { padding: { start: 0.05, end: 0.02 } } });
  near(item(ltr, 'title').box.x, item(mirrored, 'title').box.x, 'start 0.02 in one direction is end 0.02 in the other');
});

test('a headingGap that moves nothing is reported', () => {
  const blocks = [{ text: 'Timed transfers' }, { text: 'Live boards' }];
  const ignored = (result) => result.diagnostics.filter((finding) => finding.code === 'heading-gap-ignored');
  assert.equal(ignored(compose({ title: 'A plan', blocks, composition: { headingGap: 0.02 } })).length, 0, 'a slide with a heading and a body uses it');
  assert.equal(ignored(compose({ title: 'A plan', blocks, composition: { headingGap: 0.02 } }, { layout: layout('text') })).length, 0, 'so does a layout');
  const cases = [
    ['no heading', compose({ blocks, composition: { headingGap: 0.02 } }), /no tag, title or subtitle/],
    ['a cover', compose({ title: 'Cover', subtitle: 'A subtitle', composition: { headingGap: 0.02 } }), /cover/],
    ['a cover layout', compose({ title: 'Cover', subtitle: 'A subtitle', composition: { headingGap: 0.02 } }, { layout: layout('cover') }), /cover/],
    ['a title beside the body', compose({ title: 'A plan', blocks, composition: { headingGap: 0.02 } }, { layout: { $schema: 'https://openpresentation.org/schema/opf-layout/v2', id: 'beside', name: 'Beside', direction: 'row', regions: [{ name: 'title' }, { name: 'body', flow: 'auto' }] } }), /also hold body/],
  ];
  for (const [name, result, why] of cases) {
    const [finding] = ignored(result);
    assert.ok(finding, name);
    assert.equal(finding.path, 'slides.0.composition.headingGap', name);
    assert.match(finding.message, why, name);
  }
  const record = structuredClone(layout('text'));
  record.composition = { ...record.composition, headingGap: 0.02 };
  const [fromRecord] = ignored(compose({ blocks }, { layout: record }));
  assert.equal(fromRecord?.path, 'slides.0.layout', "the layout record's gap is reported at the slide's layout");
  const deck = (slide) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', slides: [slide] });
  const found = (report) => report.findings.filter((finding) => finding.ruleId === 'opf/heading-gap-ignored');
  const [group] = found(validate(deck({ title: 'A plan', blocks: [{ composition: { headingGap: 0.05 }, blocks }] })));
  assert.equal(group?.path, '/slides/0/blocks/0/composition/headingGap', 'a group: a static warning');
  assert.equal(group.severity, 'warning');
  const [beside] = found(validate(deck({ title: 'A plan', design: { title: { position: 'start' } }, composition: { headingGap: 0 }, blocks })));
  assert.equal(beside?.path, '/slides/0/composition/headingGap', 'a title at the start: a static warning');
  assert.match(beside.message, /stands beside the body/);
  const [inherited] = found(validate({ ...deck({ title: 'A plan', composition: { headingGap: 0 }, blocks }), design: { title: { position: 'start' } } }));
  assert.equal(inherited?.path, '/slides/0/composition/headingGap', "the deck's title position counts too");
  assert.equal(found(validate(deck({ blocks, composition: { headingGap: 0.02 } }))).length, 1, 'a slide without headings: the composition finding');
});

test('the number 0 is a choice for tight spacing, as four sides at 0 are', () => {
  const deck = (composition) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', slides: [{ title: 'Edge', design: { surface: 'card' }, composition, blocks: [{ text: 'One' }, { text: 'Two' }] }] });
  const tight = (report) => report.findings.filter((finding) => finding.ruleId === 'opf/tight-spacing');
  assert.equal(tight(validate(deck({ padding: 0 }))).length, 0);
  assert.equal(tight(validate(deck({ padding: { top: 0, bottom: 0, start: 0, end: 0 } }))).length, 0);
  assert.ok(tight(validate(deck({ padding: 0.03 }))).length > 0, 'a small nonzero padding keeps the warning');
});

test('the mark stands the same space above the cap height of a tag, a title or a subtitle', () => {
  const blocks = [{ text: 'Revenue grew in every region.' }];
  const space = (slide) => {
    const result = compose(slide), mark = result.icons.find((icon) => icon.mark);
    const first = result.items.find((entry) => ['tag', 'title', 'subtitle'].includes(entry.field));
    return first.box.y + first.text.fontSize * (1 - 0.72) - (mark.box.y + mark.box.height);
  };
  const gap = 720 / 30;
  for (const slide of [{ icon: 'dot', tag: 'Review', title: 'Quarterly results', blocks }, { icon: 'dot', title: 'Quarterly results', blocks }, { icon: 'dot', subtitle: 'A subtitle alone', blocks }])
    assert.ok(Math.abs(space(slide) - 0.75 * gap) < 0.01, `${Object.keys(slide).join(', ')}: ${space(slide)}`);
});

test("a slide's mark can be the organization's logo, its file chosen for the background", () => {
  const svg = (fill) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="20" height="20" fill="${fill}"/><rect x="20" width="20" height="20" fill="#F59E0B"/></svg>`)}`;
  const organization = { id: 'transit-lab', name: 'Transit Lab', logo: { icon: { onLight: svg('#0F766E'), onDark: svg('#FFFFFF') } } };
  const slide = { icon: 'var:organization.logo.icon', title: 'Rider research' };
  const mark = (darkBackground) => compose(slide, { presentation: { organization }, darkBackground }).icons.find((icon) => icon.mark);
  assert.match(mark(false).picture.svg, /#0F766E/, 'onLight on a light slide');
  assert.match(mark(true).picture.svg, /#FFFFFF/, 'onDark on a dark slide');
  assert.equal(mark(false).box.width, mark(false).box.height * 2, 'contained at its proportions');
  const deck = (logo) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', organization: { id: 'transit-lab', name: 'Transit Lab', logo }, slides: [slide] });
  const report = validate(deck({ icon: { onLight: svg('#0F766E'), onDark: svg('#FFFFFF') } }));
  assert.equal(report.valid, true);
  assert.deepEqual(report.findings.filter((finding) => /icon|variable/.test(finding.ruleId)), [], 'no icon or variable finding');
  const raster = validate(deck({ icon: './assets/mark.png' }));
  assert.ok(raster.findings.some((finding) => finding.ruleId === 'opf/icon-invalid' && /raster/.test(finding.message)), 'a raster logo is not a mark');
});

test('the set ids var and asset are reserved: the logo stays a slide icon, var:<name> is never an icon of a set', () => {
  const svg = `data:image/svg+xml,${encodeURIComponent(DOT)}`;
  const deck = (slide, extra = {}) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', organization: { id: 'transit-lab', name: 'Transit Lab', logo: { icon: { onLight: svg } } }, ...extra, slides: [slide] });
  const logo = validate(deck({ icon: 'var:organization.logo.icon', title: 'Rider research' }));
  assert.equal(logo.valid, true, 'var:organization.logo.icon is valid on slide.icon');
  assert.equal(validate(deck({ icon: 'var:organization', title: 'Rider research' })).valid, false, 'var:organization is not an icon of a set named var');
  assert.equal(validate(deck({ title: 'Partners', items: [{ text: 'Our network', icon: 'var:organization' }] })).valid, false);
  assert.equal(validate(deck({ title: 'Partners', items: [{ text: 'Our network', icon: 'asset:mark' }] }, { assets: { mark: svg } })).valid, true, 'asset: stays an SVG source');
  assert.equal(parseIconReference('var:organization'), undefined);
  assert.equal(parseIconReference('var:star'), undefined);
  assert.deepEqual(parseIconReference('asset:mark'), { kind: 'source', src: 'asset:mark' });
  const set = { name: 'Brand', license: 'MIT', copyright: 'Copyright (c) 2026 Example', viewBox: [0, 0, 24, 24], style: 'stroke', icons: { star: 'M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z' } };
  for (const id of ['var', 'asset']) assert.equal(validate(deck({ title: 'Steps' }, { catalogs: { custom: { iconSets: { [id]: set } } } })).valid, false, `an embedded set named ${id}`);
});
