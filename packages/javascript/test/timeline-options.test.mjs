// OPF 0.40 (opf#1958): a timeline's style, marker, line to the slide's edges and columns, and an event's phase, color, icon and start.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { composeSlide, timelineLook, timelinePhases, timelineSpans } from '../dist/composition.js';
import { convertContent } from '../dist/convert.js';
import { fromMarkdown, toMarkdown } from '../dist/markdown.js';

const NAMES = [['Jan', 'Design'], ['Mar', 'Build'], ['May', 'Pilot'], ['Jul', 'Launch'], ['Sep', 'Expand']];
const events = (each = () => ({})) => NAMES.map(([when, what], index) => ({ when, what, ...each(index) }));
const GLYPH = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4 L20 20"/></svg>';
const PHASES = ['Prepare', 'Prepare', 'Prove', 'Grow', 'Grow'];
const compose = (timeline, { slide = {}, deck = {} } = {}) => composeSlide({ title: 'Plan', timeline, ...slide }, { slideIndex: 0, presentation: { slides: [{ title: 'Plan', timeline }], ...deck }, ...(deck.design ? { design: deck.design } : {}) });
const layoutOf = (timeline, options) => compose(timeline, options).items.find(item => item.field === 'timeline').timelineLayout;
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < .01, `${message ?? 'value'}: ${actual}, expected ${expected}`);

test('a timeline without the new keys has no drawing of its own', () => {
  for (const value of [events(), { events: events() }, { style: 'line', marker: 'dot', bleed: false, events: events() }, events(index => ({ status: ['done', 'done', 'current', 'planned', 'planned'][index] })), events(() => ({ duration: 2 }))]) {
    const layout = layoutOf(value);
    for (const key of ['look', 'drawing', 'phases', 'stems', 'grid', 'rowIcons']) assert.equal(layout[key], undefined, key);
  }
  assert.deepEqual(layoutOf({ style: 'line', marker: 'dot', events: events() }), layoutOf({ events: events() }));
});

test('the look is the timeline\'s own, then what its content says, then the design\'s', () => {
  const look = (value, design) => { const { style, marker, bleed } = timelineLook(value, design); return [style, marker, bleed]; };
  assert.deepEqual(look(events()), ['line', 'dot', false]);
  assert.deepEqual(look(events(), { style: 'stems', marker: 'ring', bleed: true }), ['stems', 'ring', true]);
  assert.deepEqual(look({ style: 'line', marker: 'dot', bleed: false, events: events() }, { style: 'stems', marker: 'ring', bleed: true }), ['line', 'dot', false]);
  assert.deepEqual(look(events(index => ({ start: index + 1 })), { style: 'stems' }), ['gantt', 'dot', false]);
  assert.deepEqual(look({ columns: ['Jan'], events: events() }), ['gantt', 'dot', false]);
  assert.deepEqual(look(events(() => ({ icon: 'lucide:rocket' })), { marker: 'ring' }), ['line', 'badge', false]);
  assert.deepEqual(look(events(() => ({ duration: 2 })), { style: 'stems' }), ['line', 'dot', false], 'periods keep their bar');
  assert.equal(layoutOf(events(), { deck: { design: { timeline: { style: 'stems' } } } }).look.style, 'stems');
});

test('stems join each marker to its label, in turn above and below the line', () => {
  const layout = layoutOf({ style: 'stems', events: events() });
  assert.equal(layout.arrangement, 'alternating');
  assert.equal(layout.stems.length, 5);
  for (const [index, stem] of layout.stems.entries()) {
    near(stem.x, layout.markers[index].x);
    const what = layout.parts.find(part => part.eventIndex === index && part.role === 'what');
    assert.equal(what.box.y < layout.markers[index].y, layout.parts.find(part => part.eventIndex === index % 2 && part.role === 'what').box.y < layout.markers[0].y, `event ${index}`);
  }
});

test('phases cover the neighbors with one name', () => {
  assert.deepEqual(timelinePhases(PHASES.map(phase => ({ phase }))), [{ name: 'Prepare', from: 0, to: 1 }, { name: 'Prove', from: 2, to: 2 }, { name: 'Grow', from: 3, to: 4 }]);
  assert.deepEqual(timelinePhases([{ phase: 'A' }, {}, { phase: 'A' }]), [{ name: 'A', from: 0, to: 0 }, { name: 'A', from: 2, to: 2 }]);
  const layout = layoutOf(events(index => ({ phase: PHASES[index] })));
  assert.equal(layout.phases.length, 3);
  for (const phase of layout.phases) for (const marker of layout.markers.slice(phase.from, phase.to + 1)) {
    assert.ok(marker.x > phase.box.x && marker.x < phase.box.x + phase.box.width && phase.box.y + phase.box.height < marker.y, `${phase.label.text ?? phase.from} stands over its events`);
  }
});

test('a gantt bar starts at its column and is as long as its duration', () => {
  assert.deepEqual(timelineSpans([{ duration: 2 }, {}, { start: 2, duration: 3 }, { duration: 1 }]), { spans: [{ from: 0, size: 2 }, { from: 2, size: 1 }, { from: 1, size: 3 }, { from: 4, size: 1 }], units: 5 });
  const layout = layoutOf({ columns: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], events: [{ what: 'Research', start: 1, duration: 2 }, { what: 'Design', start: 2, duration: 3 }, { what: 'Build', start: 3, duration: 4 }] });
  assert.equal(layout.arrangement, 'gantt');
  const [research, design, build] = layout.ranges.map(range => range.box ?? range), unit = design.x - research.x;
  near(build.x - design.x, unit); near(design.width - research.width, unit); near(build.width - design.width, unit);
  assert.deepEqual(layout.parts.filter(part => part.role === 'column').map(part => part.columnIndex), [0, 1, 2, 3, 4, 5]);
  assert.equal(layout.overflow ?? false, false);
  const rtl = layoutOf({ events: [{ what: 'Research', start: 1 }, { what: 'Design', start: 3 }] }, { deck: { language: 'ar-SA' } }).ranges.map(range => range.box ?? range);
  assert.ok(rtl[1].x < rtl[0].x, 'time runs to the left in a right-to-left deck');
});

test('the line runs to both edges of the slide, and stops where another block stands', () => {
  const edges = composition => { const layout = composition.items.find(item => item.field === 'timeline').timelineLayout, connector = layout.connector; return [Math.min(connector.x1, connector.x2), Math.max(connector.x1, connector.x2)]; };
  const alone = edges(compose({ bleed: true, events: events() }));
  near(alone[0], 0); near(alone[1], 1280);
  const slide = { title: 'Plan', composition: { mode: 'row' }, blocks: [{ text: 'The plan has five steps.' }, { timeline: { bleed: true, events: events().slice(0, 3).map(({ what }) => ({ what })) } }] };
  const beside = edges(composeSlide(slide, { slideIndex: 0, presentation: { slides: [slide] } }));
  assert.ok(beside[0] > 200, 'the text stands at the start'); near(beside[1], 1280);
});

test('a badge shows the event\'s number, or leaves room for its icon', () => {
  const numbered = layoutOf({ marker: 'badge', events: events() });
  assert.deepEqual(numbered.drawing.labels.filter(label => label.role === 'number').map(label => label.text), ['1', '2', '3', '4', '5']);
  const mixed = layoutOf(events(index => index === 1 ? { icon: `data:image/svg+xml;base64,${Buffer.from(GLYPH).toString('base64')}` } : {}));
  assert.equal(mixed.look.marker, 'badge'); assert.ok(mixed.markers[1].icon); assert.equal(mixed.markers[0].icon, undefined);
  assert.deepEqual(mixed.drawing.labels.map(label => label.text), ['1', '3', '4', '5']);
});

test('the format check knows the keys and their values', () => {
  const errors = timeline => validate({ slides: [{ title: 'Plan', timeline }] }, { only: ['format'] }).findings.filter(finding => finding.severity === 'error').map(finding => finding.path);
  assert.deepEqual(errors({ style: 'gantt', marker: 'badge', bleed: true, columns: ['Jan'], events: [{ what: 'Design', start: 1.5, duration: 2, phase: 'Plan', color: 'accent2', icon: 'lucide:rocket' }] }), []);
  for (const [value, path] of [[{ style: 'bars' }, '/style'], [{ marker: 'star' }, '/marker'], [{ bleed: 'yes' }, '/bleed']]) assert.ok(errors({ ...value, events: events() }).some(found => found.endsWith(path)), path);
  assert.ok(errors([{ what: 'Design', start: 0 }]).some(path => path.endsWith('/start')));
});

test('conversions carry what the other kind has a place for and report the rest', () => {
  const timeline = { style: 'stems', columns: ['Jan'], events: [{ when: 'Jan', what: 'Design', phase: 'Plan', color: 'accent2', icon: 'lucide:rocket', start: 1 }] };
  const list = convertContent({ timeline }, 'list');
  assert.deepEqual(list.payload.list, [{ text: 'Jan: Design', phase: 'Plan', icon: 'lucide:rocket', color: 'accent2' }]);
  assert.deepEqual([...list.loss].sort(), ['timeline columns', 'timeline event start', 'timeline look']);
  const back = convertContent({ list: [{ text: '2026: Design', phase: 'Plan', icon: { name: 'lucide:rocket', color: 'accent2', size: 40 }, highlight: true }] }, 'timeline');
  assert.deepEqual(back.payload.timeline, [{ when: '2026', what: 'Design', phase: 'Plan', icon: { name: 'lucide:rocket', color: 'accent2' } }]);
  assert.ok(back.loss.includes('list item highlight'));
  assert.ok(convertContent({ timeline }, 'text').loss.includes('timeline event phase'));
});

test('Markdown keeps every key', () => {
  const deck = { slides: [{ title: 'Plan', timeline: { style: 'stems', marker: 'badge', bleed: true, events: events(index => ({ phase: PHASES[index], color: 'accent2' })) } }, { title: 'Bars', timeline: { columns: ['Jan', 'Feb'], events: [{ what: 'Design', start: 1 }] } }] };
  const back = fromMarkdown(toMarkdown(deck).markdown ?? toMarkdown(deck));
  assert.deepEqual((back.presentation ?? back).slides.map(slide => slide.timeline ?? slide.blocks?.[0]?.timeline), deck.slides.map(slide => slide.timeline));
});
