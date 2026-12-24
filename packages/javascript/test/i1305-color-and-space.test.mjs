// #1305, #1592, #1594, #1304 and a case of #1412: a dark gradient takes light text, a heading color that cannot be read is reported, a heading the
// author styled is no eyebrow, timeline periods alternate, and a row of short headed columns sits in the middle of the body.
import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSlideContext, validate } from '../dist/index.js';
import { composeSlide, timelineRangeOpacity } from '../dist/composition.js';

const deck = (design, slide) => ({ name: 'x', language: 'en-US', design, slides: [{ title: 'Title', blocks: [{ text: 'Some text.' }], ...slide }] });
const gradient = (...colors) => ({ type: 'gradient', gradient: { angle: 90, stops: colors.map((color, index) => ({ color, position: index / (colors.length - 1) })) } });
const contrast = (doc) => validate(doc).findings.filter((finding) => finding.ruleId === 'opf/text-contrast').map((finding) => finding.path);

test('#1305: a gradient without an appearance takes the one its colors imply', () => {
  assert.deepEqual(contrast(deck({ background: gradient('#0B1D33', '#12304F') })), []);
  assert.deepEqual(contrast(deck({ background: gradient('#FFFFFF', '#E8EEF5') })), []);
  assert.notDeepEqual(contrast(deck({ background: { ...gradient('#0B1D33', '#12304F'), appearance: 'light' } })), [], 'a written appearance wins');
  const background = (stops) => resolveSlideContext(deck({ background: gradient(...stops) }), 0);
  assert.ok(background(['#0B1D33', '#12304F']) && background(['#000000', '#FFFFFF']), 'a gradient from dark to light still resolves');
});

test('#1592: an unreadable title, subtitle or tag color is reported', () => {
  const dark = { background: '#101820' };
  assert.deepEqual(contrast(deck({ ...dark, title: { color: '#223344' } })), ['/slides/0/title']);
  assert.deepEqual(contrast(deck({ ...dark, tag: { color: '#223344' } }, { tag: 'News' })), ['/slides/0/tag']);
  assert.deepEqual(contrast(deck({ ...dark, title: { color: '#FFFFFF' }, tag: { color: '#FFD966' } }, { tag: 'News' })), []);
  const own = validate(deck(dark, { design: { title: { color: '#223344' } } })).findings.find((finding) => finding.ruleId === 'opf/text-contrast');
  assert.equal(own.fixes[0].patch[0].path, '/slides/0/design/title/color');
});

const columns = (heading) => ['March 2026', 'June 2026', 'October 2026'].map((text) => ({ blocks: [{ text: heading(text) }, { items: ['First pilot live', 'Ten teams trained'] }] }));

test('#1594: a heading the author styled is no eyebrow', () => {
  const eyebrows = (heading) => composeSlide({ title: 'Milestones', blocks: columns(heading) }).items.filter((item) => item.eyebrow).length;
  assert.equal(eyebrows((text) => text), 3);
  assert.equal(eyebrows((text) => [{ text }]), 3);
  assert.equal(eyebrows((text) => [{ text, bold: false }]), 0);
  assert.notEqual(eyebrows((text) => [{ text, fontSize: 24 }]), 0, 'a size alone keeps the treatment');
});

test('#1412: a row of short headed columns sits in the middle, all at one top', () => {
  for (const slide of [{}, { composition: { mode: 'row' } }]) {
    const composed = composeSlide({ title: 'Milestones', blocks: columns((text) => text), ...slide });
    const lists = composed.items.filter((item) => item.field === 'items'), title = composed.items.find((item) => item.field === 'title');
    assert.equal(new Set(lists.map((item) => Math.round(item.box.y))).size, 1);
    const above = lists[0].box.y - title.box.y - title.box.height, below = composed.contentBox.y + composed.contentBox.height - lists[0].box.y - lists[0].text.lines.length * lists[0].text.lineHeight;
    assert.ok(above > below * 0.5 && above < below * 2, `${above} above, ${below} below`);
  }
  const top = composeSlide({ title: 'Milestones', composition: { mode: 'row', anchor: { y: 'top' } }, blocks: columns((text) => text) });
  const middle = composeSlide({ title: 'Milestones', composition: { mode: 'row' }, blocks: columns((text) => text) });
  const y = (composed) => composed.items.find((item) => item.field === 'items').box.y;
  assert.ok(y(top) < y(middle) - 50, 'an anchor places the row instead');
});

test('#1304: neighboring periods are drawn at two strengths', () => {
  assert.ok(timelineRangeOpacity(0) - timelineRangeOpacity(1) >= 0.3);
  assert.equal(timelineRangeOpacity(2), timelineRangeOpacity(0));
});
