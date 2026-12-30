import { gallery } from '@openpresentation/gallery';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { format, resolveSlideContext, validate } from '../dist/index.js';
import { describeFinding } from '../dist/source.js';
import { THEME_DESIGN_KEYS, composeSlide, gridFlowShape, listColumnBreaks, resolveDesignHints } from '../dist/composition.js';

// OPF 0.19 (RR-79), design sections 3 to 5: flows, tracks, collapse, bleed, list columns, mirror and the theme level.
const fixture = gallery;
const { layouts } = fixture;
// The 0.26.10 forms of `comparison` and `statement`, kept as engine samples: a numeric option row beside an auto verdict, and an
// anchored message in a numeric region. WI-2 redrew the gallery records as auto stacks (single-message-layouts.test.mjs).
const bodyKinds = ['text', 'list', 'metric', 'image', 'chart', 'table', 'group'];
const comparisonBefore = { id: 'comparison', design: { surface: 'none' }, direction: 'column', regions: [{ name: 'title' }, { direction: 'row', regions: [{ name: 'first', accepts: bodyKinds, role: 'primary', max: 1 }, { name: 'second', accepts: bodyKinds, role: 'primary', max: 1 }] }, { name: 'verdict', size: 'auto', accepts: ['text'], role: 'supporting', max: 1 }] };
const statementBefore = { id: 'statement', design: { title: { align: 'center' }, align: 'center' }, direction: 'column', anchor: { y: 'middle' }, regions: [{ name: 'title' }, { name: 'message', accepts: ['text', 'quote', 'metric'], role: 'primary', max: 1 }] };
// Every body region (only the named ones when `only` is given) of a region list keeps its space when empty.
const keepAll = (list, only) => list.map((entry) => entry.regions ? { ...entry, regions: keepAll(entry.regions, only) } : ['title', 'subtitle'].includes(entry.name) || (only && !only.includes(entry.name)) ? entry : { ...entry, empty: 'keep' });
const near = (a, b, tolerance = 1e-3) => Math.abs(a - b) <= tolerance;
// LH-06: these blocks test region geometry, so they opt out of the automatic foot band and pill (`surface: 'none'`; on a carded slide
// `surface: 'card'`, which keeps the card: FR-14's `none` takes a block off it).
const text = (value) => ({ text: value, surface: 'none' });
const carded = (blocks) => blocks.map((block) => ({ ...block, surface: 'card' }));
const short = (count) => Array.from({ length: count }, (_, index) => text(`Point ${index + 1}`));
const long = 'Our customers told us the onboarding flow took too long, so we rebuilt it around three steps, measured every one of them and removed the two that nobody needed. The result is a flow that takes four minutes instead of twenty.';
const compose = (slide, layout, options = {}) => composeSlide(slide, { layout, ...options });
const region = (result, name) => result.regions.find((entry) => entry.name === name);
const cells = (result, name) => result.items.filter((item) => item.region === name);
const rows = (items) => [...new Set(items.map((item) => Math.round(item.box.y)))].length;

describe('the grid flow by count', () => {
  test('landscape: 1, 2, 3 in a row; 4 as 2 x 2; 5 as 3 + 2; 6 as 3 x 2; 7 to 12 in balanced rows of at most four (LH-47)', () => {
    const shapes = Array.from({ length: 12 }, (_, index) => gridFlowShape(index + 1, true)).map((shape) => shape.perRow.join('+'));
    assert.deepEqual(shapes, ['1', '2', '3', '2+2', '3+2', '3+3', '4+3', '4+4', '3+3+3', '4+3+3', '4+4+3', '4+4+4']);
  });

  test('portrait: rows and columns swap (2 and 3 stacked, 5 as 2 + 2 + 1, 6 as 2 x 3, 7 to 12 in three balanced rows)', () => {
    const shapes = Array.from({ length: 12 }, (_, index) => gridFlowShape(index + 1, false)).map((shape) => shape.perRow.join('+'));
    assert.deepEqual(shapes, ['1', '1+1', '1+1+1', '2+2', '2+2+1', '2+2+2', '3+2+2', '3+3+2', '3+3+3', '4+3+3', '4+4+3', '4+4+4']);
  });

  test('pillars draws 5 blocks as 3 + 2, the short row stretched to the full width (LH-47)', () => {
    const result = compose({ title: 'Five', blocks: carded(short(5)) }, layouts.pillars);
    const items = cells(result, 'body');
    assert.equal(rows(items), 2);
    assert.ok(items.every(item => item.frameBox !== undefined), 'pillars draws its entries on cards (layout harvest)');
    const [a, b, c, d, e] = items.map((item) => item.frameBox);
    assert.ok(near(d.width, e.width) && d.width > a.width * 1.4);
    const box = region(result, 'body').box;
    assert.ok(near(d.x, box.x) && near(e.x + e.width, box.x + box.width), 'full width');
    assert.ok(near(b.y, a.y) && near(c.y, a.y) && d.y > a.y);
  });

  test('adding a block reflows the region and nothing else moves', () => {
    // At the role sizes (`fill: false`): LH-48 centers an under-filled body, whose height depends on its blocks.
    const three = compose({ title: 'x', blocks: short(3) }, layouts.pillars, { fill: false }), four = compose({ title: 'x', blocks: short(4) }, layouts.pillars, { fill: false });
    assert.deepEqual(region(three, 'body').box, region(four, 'body').box);
    assert.equal(rows(cells(three, 'body')), 1);
    assert.equal(rows(cells(four, 'body')), 2);
  });

  test('column stacks with equal heights', () => {
    const result = compose({ title: 'x', blocks: [{ chart: { type: 'pie', data: { columns: ['k', 'v'], rows: [['a', 1]] } } }, text('a'), text('b')] }, layouts['chart-beside']);
    const notes = cells(result, 'aside');
    assert.equal(region(result, 'aside').arrangement, 'column');
    assert.ok(near(notes[0].box.height, notes[1].box.height));
    assert.ok(near(notes[0].box.x, notes[1].box.x));
  });

  test('auto: a grid when every block is short, a column when any block is long (more than 6 estimated lines)', () => {
    assert.equal(region(compose({ title: 'x', blocks: short(3) }, layouts.text), 'body').arrangement, 'grid');
    assert.equal(region(compose({ title: 'x', blocks: [text(long), text(`${long} Again.`), text('c')] }, layouts.text), 'body').arrangement, 'column');
    // LH-67: one long first block leads beside a stack of the short ones (a row of two cells); between them it would be drawn
    // before the block that precedes it, so the blocks stay a column in the author's order.
    assert.equal(region(compose({ title: 'x', blocks: [text(long), text('a'), text('c')] }, layouts.text), 'body').arrangement, 'row');
    assert.equal(region(compose({ title: 'x', blocks: [text('a'), text(long), text('c')] }, layouts.text), 'body').arrangement, 'column');
    // The estimate, never the host's measurement: a wide measurement does not change the decision.
    const wide = { measure: (value, size) => value.length * size * 2 };
    assert.equal(region(compose({ title: 'x', blocks: short(3) }, layouts.text, { textMeasurement: wide }), 'body').arrangement, 'grid');
  });
});

describe('tracks', () => {
  test('relative column sizes share the width, one gap apart beside a card; auto rows take what their content needs', () => {
    const result = compose({ title: 'Chart', blocks: [{ chart: { type: 'pie', data: { columns: ['k', 'v'], rows: [['a', 1]] } } }, text('Takeaway')] }, layouts['chart-beside']);
    const chart = region(result, 'body').box, notes = region(result, 'aside').box, gap = 720 / 30;
    assert.ok(near(chart.width / notes.width, 3 / 2, 1e-6));
    assert.ok(near(chart.width + notes.width + gap, result.contentBox.width, 1e-6), 'a column on a card stands one gap apart');
    const title = result.headingAreas[0].box;
    const heading = result.items.find((item) => item.field === 'title');
    assert.ok(near(title.height, heading.box.height, 1e-6), 'the auto title row is as tall as the title');
    assert.ok(near(chart.y, title.y + title.height + gap, 1e-6));
  });

  test('an auto row whose areas are all empty has no height and no gap', () => {
    const result = compose({ title: 'x', blocks: [text('a'), text('b')] }, comparisonBefore, { fill: false });
    const verdict = region(result, 'verdict'), first = region(result, 'first');
    assert.equal(verdict.box.height, 0);
    assert.ok(near(first.box.y + first.box.height, result.contentBox.y + result.contentBox.height, 1e-6));
  });

  test('an auto row takes what it needs, and a numeric row with content keeps its need up to half the space (WI-1)', () => {
    const result = compose({ title: 'x', blocks: [{ metric: { value: 1, label: 'a' } }, text(long.repeat(6))] }, layouts.metrics);
    const note = region(result, 'aside'), metrics = region(result, 'body');
    assert.ok(note.box.height > result.contentBox.height / 2, 'no fixed half-box cap on a body auto row');
    assert.ok(metrics.box.height >= 120, 'the metric row is not squeezed to nothing');
  });
});

describe('empty regions and headings', () => {
  test('cover: no picture, so media collapses into the title, which spans the slide and centres', () => {
    const result = compose({ title: 'Hello', subtitle: 'World' }, layouts.cover);
    assert.equal(region(result, 'media').collapsed, true);
    const title = result.headingAreas[0];
    assert.ok(near(title.box.width, result.contentBox.width));
    const heading = result.items.find((item) => item.field === 'title');
    assert.ok(heading.box.y > title.box.y + 100, 'centred vertically: the cover rule read from the template');
  });

  test('statement: title only, the message collapses and the title is centred', () => {
    const result = compose({ title: 'The one thing' }, layouts.statement);
    assert.equal(region(result, 'body').collapsed, true);
    assert.ok(result.items[0].box.y > result.contentBox.y + 150);
  });

  test('content layouts keep the title at the top of an auto row', () => {
    const result = compose({ title: 'Title', blocks: short(2) }, layouts.text);
    assert.ok(near(result.items[0].box.y, result.contentBox.y));
  });

  test('image: no title, so the title row is 0 and the bled picture fills the slide', () => {
    const result = compose({ blocks: [{ image: 'https://example.com/a.png' }] }, layouts.image);
    assert.equal(result.headingAreas[0].collapsed, true);
    assert.deepEqual(region(result, 'media').box, { x: 0, y: 0, width: 1280, height: 720 });
  });

  test('empty: keep leaves the space', () => {
    const record = { ...layouts['image-beside'], regions: keepAll(layouts['image-beside'].regions, ['media']) };
    const result = compose({ title: 'x', blocks: [text('a')] }, record);
    assert.equal(region(result, 'media').collapsed, undefined);
    assert.ok(near(region(result, 'body').box.width, region(result, 'media').box.width));
  });

  test('a template without a title area gets an implicit auto row on top', () => {
    const record = { name: 'x', regions: [{ name: 'body', accepts: ['text'] }] };
    const result = compose({ title: 'Heading', blocks: [text('a')] }, record);
    assert.deepEqual(result.headingAreas.map((area) => [area.name, area.implicit]), [['title', true]]);
    assert.ok(region(result, 'body').box.y > result.items[0].box.y + result.items[0].box.height);
  });

  test('a subtitle area takes the subtitle out of the title group', () => {
    const record = { name: 'x', regions: [{ direction: 'row', size: 'auto', regions: [{ name: 'title' }, { name: 'subtitle' }] }, { name: 'body', accepts: ['text'] }] };
    const result = compose({ title: 'T', subtitle: 'S', blocks: [text('a')] }, record);
    const subtitle = result.items.find((item) => item.field === 'subtitle');
    assert.ok(subtitle.box.x >= result.headingAreas.find((area) => area.name === 'subtitle').box.x - 1e-6);
  });
});

describe('bleed, mirror and right to left', () => {
  const picture = { image: 'https://example.com/a.png' };
  test('cover with a picture: the media region reaches the top, right and bottom slide edges', () => {
    const result = compose({ title: 'Hello', blocks: [picture] }, layouts.cover);
    const media = region(result, 'media').box;
    assert.equal(media.y, 0);
    assert.equal(media.x + media.width, 1280);
    assert.equal(media.height, 720);
    assert.equal(cells(result, 'media')[0].frameBox, undefined, 'a bled region is never a card');
  });

  test('design.mirror reverses each row\'s cells and the column sizes', () => {
    const slide = { title: 'x', blocks: [picture, text('Body')] };
    const plain = compose(slide, layouts['image-beside']), mirrored = compose({ ...slide, design: { mirror: true } }, layouts['image-beside']);
    assert.ok(region(plain, 'media').box.x < region(plain, 'body').box.x);
    assert.ok(region(mirrored, 'media').box.x > region(mirrored, 'body').box.x);
    // Binding and reading order do not change.
    assert.deepEqual(mirrored.regions.map((entry) => entry.name), plain.regions.map((entry) => entry.name));
    const chart = { chart: { type: 'pie', data: { columns: ['k', 'v'], rows: [['a', 1]] } } };
    const beside = compose({ title: 'x', blocks: [chart, text('t')], design: { mirror: true } }, layouts['chart-beside']);
    assert.ok(region(beside, 'body').box.x > region(beside, 'aside').box.x);
    assert.ok(near(region(beside, 'body').box.width / region(beside, 'aside').box.width, 1.5, 1e-6), 'the sizes travel with their cells');
  });

  test('a right-to-left deck mirrors the drawing, and mirror on top of it reverses again', () => {
    const slide = { title: 'x', blocks: [picture, text('Body')] };
    const rtl = compose(slide, layouts['image-beside'], { direction: 'rtl' });
    assert.ok(region(rtl, 'media').box.x > region(rtl, 'body').box.x);
    const both = compose({ ...slide, design: { mirror: true } }, layouts['image-beside'], { direction: 'rtl' });
    assert.ok(region(both, 'media').box.x < region(both, 'body').box.x);
  });
});

describe('overrides', () => {
  // OPF 0.35: a region's flow takes the words of composition.mode; design.contentDirection is gone.
  const withBodyFlow = (record, flow) => ({ ...record, regions: record.regions.map((entry) => (entry.name === 'body' ? { ...entry, flow } : entry)) });
  test('a region of flow column or row lays its blocks in one column or one row', () => {
    const vertical = compose({ title: 'x', blocks: short(4) }, withBodyFlow(layouts.pillars, 'column'));
    assert.equal(region(vertical, 'body').arrangement, 'column');
    assert.equal(rows(cells(vertical, 'body')), 4);
    const across = compose({ title: 'x', blocks: short(4) }, withBodyFlow(layouts.pillars, 'row'));
    assert.equal(region(across, 'body').arrangement, 'row');
    assert.equal(rows(cells(across, 'body')), 1);
    // process draws its steps in a row region.
    const process = compose({ title: 'x', blocks: short(5) }, layouts.process);
    assert.equal(region(process, 'body').arrangement, 'row');
  });

  test("a slide's own composition.mode and columns arrange its first primary flowing region, above its flow", () => {
    const result = compose({ title: 'x', blocks: short(4), composition: { mode: 'grid', columns: 4 } }, withBodyFlow(layouts.pillars, 'column'));
    assert.equal(region(result, 'body').arrangement, 'composition');
    assert.equal(rows(cells(result, 'body')), 1);
  });

  test('0.35 removed layout "auto": it is an ordinary reference, reported as removed with a fix that deletes the key', () => {
    const slide = { title: 'x', blocks: short(3) };
    const deck = { slides: [{ ...slide, layout: 'auto' }] };
    // Unresolved, so the slide composes automatically, as a slide without layout does.
    assert.equal(resolveSlideContext(deck, 0).options.layout, undefined);
    const [diagnostic] = resolveSlideContext(deck, 0).diagnostics;
    assert.equal(diagnostic.code, 'unresolved-reference');
    assert.match(diagnostic.message, /OPF 0.35 removed layout 'auto'/);
    const findings = validate(deck).findings.filter((entry) => entry.ruleId === 'opf/unresolved-reference');
    assert.equal(findings.length, 1);
    assert.equal(findings[0].path, '/slides/0/layout');
    assert.match(findings[0].help, /Delete the layout key/);
    assert.deepEqual(findings[0].fixes, [{ id: 'remove-layout-auto', title: 'Delete layout (automatic composition)', kind: 'patch', safe: true, patch: [{ op: 'remove', path: '/slides/0/layout' }] }]);
    assert.equal(findings[0].suggestions, undefined, 'no near layout is offered in its place');
    assert.deepEqual(describeFinding(findings[0], { document: deck, format: 'json' }), { message: 'Layout `auto` was removed in OPF 0.35: a slide without `layout` composes automatically, which is what `auto` did.', next: 'delete the `layout` key (the fix does).' });
    assert.equal(JSON.parse(format(deck)).slides[0].layout, 'auto', 'opf format keeps every value');
    // A catalog that defines a layout of that id is used like any other.
    const own = { catalogs: { custom: { layouts: { auto: { name: 'Auto', regions: [{ name: 'title' }, { name: 'body', accepts: ['text', 'list'] }] } } } }, slides: [{ ...slide, layout: 'auto' }] };
    assert.equal(resolveSlideContext(own, 0).resolved.layout.name, 'Auto');
    assert.deepEqual(validate(own).findings.filter((entry) => entry.ruleId === 'opf/unresolved-reference'), []);
  });

  test('0.35 removed the flow and vertical-flow layouts: reported as removed with a fix that names process and vertical-process', () => {
    const cases = [['flow', 'process'], ['default:flow', 'default:process'], ['vertical-flow', 'vertical-process'], ['default:vertical-flow', 'default:vertical-process']];
    for (const [old, renamed] of cases) {
      // A default: reference needs its group declared (opf/undeclared-catalog otherwise).
      const deck = { ...(old.startsWith('default:') ? { catalogs: { default: { source: gallery.source } } } : {}), slides: [{ title: 'Steps', list: ['Plan', 'Build', 'Ship'], layout: old }] };
      assert.equal(resolveSlideContext(deck, 0, { catalogs: [gallery] }).options.layout, undefined, `${old} resolves nowhere`);
      const findings = validate(deck, { catalogs: [gallery] }).findings.filter((entry) => entry.ruleId === 'opf/unresolved-reference');
      assert.equal(findings.length, 1);
      assert.ok(findings[0].message.includes(`OPF 0.35 removed layout '${old}' (use '${renamed}')`), findings[0].message);
      // flow -> process can draw a list differently (long entries as numbered steps): the fix is marked changesDrawing; vertical-flow is a rename.
      const drawing = old === 'flow' || old === 'default:flow' ? { changesDrawing: true } : {};
      assert.deepEqual(findings[0].fixes, [{ id: 'rename-layout', title: `Use layout ${renamed}`, kind: 'patch', safe: true, ...drawing, patch: [{ op: 'replace', path: '/slides/0/layout', value: renamed }] }]);
      assert.deepEqual(describeFinding(findings[0], { document: deck, format: 'json' }), { message: `Layout \`${old}\` was removed in OPF 0.35: \`${renamed}\` replaced it.`, next: `change the layout to \`${renamed}\` (the fix does).` });
      const fixed = { ...deck, slides: [{ ...deck.slides[0], layout: renamed }] };
      assert.deepEqual(validate(fixed, { catalogs: [gallery] }).findings.filter((entry) => entry.ruleId === 'opf/unresolved-reference'), []);
    }
    // A catalog's own flow layout is that catalog's, never renamed.
    const own = { catalogs: { custom: { layouts: { flow: { name: 'Flow', regions: [{ name: 'title' }, { name: 'body', accepts: ['list'] }] } } } }, slides: [{ title: 'x', list: ['a', 'b'], layout: 'flow' }] };
    assert.equal(resolveSlideContext(own, 0).resolved.layout.name, 'Flow');
  });
});

describe('one long list in columns', () => {
  const items = Array.from({ length: 14 }, (_, index) => `Agenda point number ${index + 1} with a few words`);
  test('a lone list in a listColumns: auto region flows into the first column count that fits', () => {
    const result = compose({ title: 'Agenda', list: items }, layouts.agenda);
    const list = result.items.find((item) => item.field === 'list');
    assert.equal(list.listColumns.length, 3);
    // C09: the first columns are the longer (5 + 5 + 4, not 4 + 5 + 5).
    assert.deepEqual(list.listColumns.map((column) => [column.start, column.end]), [[0, 5], [5, 10], [10, 14]]);
    assert.ok(list.listColumns.every((column) => !column.text.overflow && near(column.text.fontSize, 32)));
    // The item's text is the whole list, every column's entries at their columns (RR-81 review).
    assert.equal(list.text.listEntries.length, 14);
    assert.deepEqual(list.text.listEntries.map((entry) => entry.index), Array.from({ length: 14 }, (_, index) => index));
    assert.deepEqual(list.text.listEntries, list.listColumns.flatMap((column) => column.text.listEntries));
    assert.deepEqual(list.text.listEntries.map((entry) => entry.value), items);
    assert.equal(list.text.overflow, false);
    assert.ok(list.listColumns[1].box.x > list.listColumns[0].box.x, 'reading order runs column by column');
  });

  test('a short list stays one column', () => {
    const list = compose({ title: 'Agenda', list: items.slice(0, 4) }, layouts.agenda).items.find((item) => item.field === 'list');
    assert.equal(list.listColumns, undefined);
  });

  test('numbering continues across columns; a nested item stays with its parent', () => {
    const nested = items.map((entry, index) => (index === 7 ? { text: entry, level: 1 } : entry));
    const list = compose({ title: 'x', blocks: [{ list: nested, numbering: 'numbers' }] }, layouts.agenda).items.find((item) => item.field === 'list');
    assert.ok(list.listColumns.length >= 2);
    assert.notEqual(list.listColumns[1].start, 7, 'never before a nested item');
    const second = list.listColumns[1];
    assert.equal(second.text.listEntries[0].marker.text.replace(/\D/g, ''), String(second.start + (second.start > 7 ? 0 : 1)));
    assert.equal(second.text.listEntries[0].index, second.start, 'entries keep the payload\'s indexes');
  });

  test('a payload columns count is used as written; auto works in any layout', () => {
    const fixed = compose({ title: 'x', blocks: [{ list: items.slice(0, 6), columns: 3 }] }, layouts.text).items.find((item) => item.field === 'list');
    assert.equal(fixed.listColumns.length, 3);
    const automatic = composeSlide({ title: 'x', blocks: [{ list: items, columns: 'auto' }] }).items.find((item) => item.field === 'list');
    assert.equal(automatic.listColumns.length, 3);
    assert.deepEqual(automatic.listColumns.flatMap((column) => column.text.listEntries).map((entry) => entry.value), items);
    assert.equal(automatic.text.overflow, false);
  });

  test('breaks keep the columns as even as possible', () => {
    assert.deepEqual(listColumnBreaks([1, 1, 1, 1, 1, 1], [0, 0, 0, 0, 0, 0], 3), [2, 4]);
    assert.deepEqual(listColumnBreaks([3, 1, 1, 1], [0, 0, 0, 0], 2), [1]);
    assert.deepEqual(listColumnBreaks([1, 1, 1, 1], [0, 1, 1, 0], 2), [3]);
    // C09: of breaks as even, the first columns are the longer: 7 entries are 4 + 3, 10 in 3 columns 4 + 3 + 3.
    assert.deepEqual(listColumnBreaks([1, 1, 1, 1, 1, 1, 1], [0, 0, 0, 0, 0, 0, 0], 2), [4]);
    assert.deepEqual(listColumnBreaks(Array(10).fill(1), Array(10).fill(0), 3), [4, 7]);
  });
});

describe('anchor', () => {
  test('statement\'s message sits in the middle of its region', () => {
    const result = compose({ title: 'x', blocks: [text('The one thing to remember.')] }, statementBefore);
    const message = cells(result, 'message')[0], box = region(result, 'message').box;
    assert.ok(message.box.height < box.height);
    assert.ok(near(message.box.y - box.y, box.y + box.height - (message.box.y + message.box.height), 1));
  });
});

describe('design keys: theme level and precedence', () => {
  test('the keys a theme may carry rank below the layout and the deck, as every design key and heading style field', () => {
    // OPF 0.38: one order for every design key and style field (title, titleSlide, subtitle, tag): slide, layout record, deck, theme.
    assert.deepEqual([...THEME_DESIGN_KEYS], ['align', 'surface', 'imageFit', 'imageRadius', 'listBullet', 'listStyle', 'nodeStyle', 'timelineStyle', 'timelineMarker', 'timelineBleed']);
    const layout = { design: { surface: 'none', title: { align: 'end' } } };
    const theme = { design: { surface: 'card', title: { align: 'center' }, mirror: true } };
    const fromLayout = resolveDesignHints({ layout, theme, presentation: { design: { surface: 'card' } } });
    assert.equal(fromLayout.surface, 'none');
    assert.equal(fromLayout.sources.surface, 'layout');
    const unboxed = { design: { title: { align: 'end' } } };
    const fromTheme = resolveDesignHints({ layout: unboxed, theme });
    assert.equal(fromTheme.surface, 'card');
    assert.equal(fromTheme.sources.surface, 'theme');
    assert.equal(fromTheme.paths.surface, 'design.theme');
    assert.equal(fromTheme.mirror, undefined, 'mirror is not a theme key');
    const fromDeck = resolveDesignHints({ layout: unboxed, theme, presentation: { design: { surface: 'none' } } });
    assert.equal(fromDeck.sources.surface, 'deck');
    const fromSlide = resolveDesignHints({ layout, theme, slide: { design: { title: { align: 'start' }, theme: 'x' } }, slideIndex: 2 });
    assert.equal(fromSlide.title?.align, 'start');
    assert.equal(resolveDesignHints({ layout, theme, slide: { design: { theme: 'x' } }, slideIndex: 2 }).paths['title.align'], 'slides.2.layout');
    assert.equal(resolveDesignHints({ layout: {}, theme, slide: { design: { theme: 'x' } }, slideIndex: 2 }).paths['title.align'], 'slides.2.design.theme');
  });

  test('resolveSlideContext passes the theme\'s design and composition draws boxed content', () => {
    const deck = { design: { theme: 'house' }, catalogs: { custom: { themes: { house: { name: 'House', design: { surface: 'card' } } } } }, slides: [{ title: 'x', blocks: carded(short(2)) }] };
    assert.deepEqual(validate(deck, { only: ['format', 'references'] }).findings.filter((entry) => entry.severity === 'error'), []);
    const context = resolveSlideContext(deck, 0);
    assert.deepEqual(context.options.themeDesign, { surface: 'card' });
    const result = composeSlide(context.slide, context.options);
    assert.equal(result.design.surface, 'card');
    assert.equal(result.design.sources.surface, 'theme');
    assert.ok(result.items.filter((item) => item.field === 'text').every((item) => item.frameBox));
  });

  test('mirror is a design key of the slide, the deck and the layout', () => {
    assert.equal(resolveDesignHints({ layout: { design: { mirror: true } } }).mirror, true);
    // OPF 0.38: the layout record beats the deck.
    assert.equal(resolveDesignHints({ layout: { design: { mirror: true } }, presentation: { design: { mirror: false } } }).mirror, true);
    assert.equal(resolveDesignHints({ layout: { design: { mirror: true } }, slide: { design: { mirror: false } } }).mirror, false);
    const report = validate({ design: { mirror: true }, slides: [{ title: 'x', design: { mirror: false } }] }, { only: ['format'] });
    assert.deepEqual(report.findings, []);
  });
});

describe('geometry.regions', () => {
  test('every region is listed with its box, flow, accepted kinds and content, filled or collapsed', () => {
    const result = compose({ title: 'x', blocks: [{ metric: { value: 1, label: 'a' } }] }, layouts.metrics);
    assert.deepEqual(result.regions.map((entry) => [entry.name, entry.flow, entry.accepts, entry.content, entry.collapsed ?? false]), [
      ['body', 'grid', ['metric', 'group'], ['slides.0.blocks.0'], false],
      ['aside', 'auto', ['text', 'list'], [], true],
    ]);
    assert.equal(result.slots, undefined);
    assert.equal(composeSlide({ title: 'x' }).regions, undefined, 'automatic slides have no regions');
  });

  test('items carry their region; the strict overflow rule still applies', () => {
    const result = compose({ title: 'x', blocks: short(2) }, layouts.pillars);
    assert.deepEqual(result.items.map((item) => item.region ?? null), [null, 'body', 'body']);
    assert.throws(() => compose({ title: 'x', blocks: [text(long.repeat(20))], composition: { overflow: 'error' } }, layouts.statement), /does not fit/);
  });
});

describe('composeLayoutAreas: the empty layout, as a PowerPoint slide layout places its placeholders', () => {
  test('nothing collapses; auto rows hold one title line or two body lines', async () => {
    const { composeLayoutAreas } = await import('../dist/composition.js');
    const { contentBox, areas } = composeLayoutAreas(comparisonBefore);
    assert.deepEqual(areas.map((area) => [area.name, area.heading]), [['title', true], ['first', false], ['second', false], ['verdict', false]]);
    const verdict = areas.find((area) => area.name === 'verdict').box;
    assert.ok(near(verdict.height, 2 * 28 * 1.22), 'two body lines without decorative card insets');
    assert.ok(near(verdict.y + verdict.height, contentBox.y + contentBox.height));
    const cover = composeLayoutAreas(layouts.cover, { mirror: true }).areas;
    assert.ok(cover.find((area) => area.name === 'media').box.x < cover.find((area) => area.name === 'title').box.x, 'mirrored');
  });

  test('the boxes a slide composes to: header, footer, placed-image bands and bleed (RR-81 review)', async () => {
    const { composeLayoutAreas } = await import('../dist/composition.js');
    const furniture = { header: { start: { text: 'Acme' }, end: { text: 'Confidential' } }, footer: { end: { text: '{{slide.number}}' } } };
    const placements = [{ edge: 'start', size: 0.25 }];
    // Without cards and with cards on the deck (the card insets live in the auto rows too).
    for (const presentation of [{ design: furniture }, { design: { ...furniture, surface: 'card' } }]) for (const [id, record] of Object.entries(layouts)) {
      // Wave 7 (LH-09 with LH-155): a record with a primary region (the statement; a region without role is primary) is laid out as its
      // filled slides draw it, which carry no title rule, so this slide without a body is compared without the rule too.
      const filledRule = record.regions.some((region) => typeof region.name === 'string' && region.name !== 'title' && region.name !== 'subtitle' && (region.role ?? 'primary') === 'primary');
      // OPF 0.38: the rule is the record's design.title.rule (a title slide's design.titleSlide.title.rule).
      const unruled = (style) => (style && typeof style === 'object' ? (({ rule, ...rest }) => rest)(style) : style);
      const design = filledRule && record.design ? { ...record.design, ...(record.design.title ? { title: unruled(record.design.title) } : {}), ...(record.design.displayTitle ? { displayTitle: unruled(record.design.displayTitle) } : {}) } : record.design;
      const kept = { ...record, ...(design ? { design } : {}), regions: keepAll(record.regions) };
      const slide = { title: 'Title', subtitle: 'Subtitle', blocks: [{ image: { src: 'https://example.com/band.png', placement: placements[0] } }] };
      // `fill: false`: the placeholders hold the role sizes; LH-129 grows the headings of a slide whose headings are its message.
      const composed = composeSlide(slide, { layout: kept, presentation, fill: false });
      const { areas } = composeLayoutAreas(record, { presentation, placements });
      for (const region of composed.regions) assert.deepEqual(areas.find((area) => area.name === region.name).box, region.box, `${id} ${region.name}`);
      assert.deepEqual(areas.find((area) => area.name === 'title').box, composed.headingAreas.find((area) => area.name === 'title').box, `${id} title`);
      for (const region of composed.regions) assert.equal(region.collapsed, undefined, `${id} ${region.name} nothing collapses`);
    }
    // A filled two-line verdict on a carded slide is exactly as tall as the layout's verdict placeholder.
    const verdict = 'The new plan wins on cost and on time to market, and the old plan wins only on what we already know how to run well.';
    // LH-170: `surface: 'card'` keeps the verdict in its region on its card (it would be the foot band), whose placeholder this compares.
    const filled = composeSlide({ title: 'Title', subtitle: 'Subtitle', blocks: [{ text: 'A' }, { text: 'B' }, { text: verdict, surface: 'card' }], design: {surface: 'card'} }, { layout: layouts.comparison, fill: false });
    const verdictItem = filled.items.find((item) => item.region === 'aside');
    assert.equal(verdictItem.text.lines.length, 2);
    assert.ok(verdictItem.frameBox, 'carded');
    const placeholder = composeLayoutAreas(layouts.comparison, {presentation: {design: {surface: 'card'}}}).areas.find((area) => area.name === 'aside').box;
    assert.ok(near(placeholder.height, filled.regions.find((region) => region.name === 'aside').box.height, 0.5), `${placeholder.height} vs the filled verdict`);
    const image = composeLayoutAreas(layouts.image).areas.find((area) => area.name === 'media').box;
    assert.equal(image.x, 0, 'bled to the slide edge by default');
    const inside = composeLayoutAreas(layouts.image, { bleed: false }).areas.find((area) => area.name === 'media').box;
    assert.ok(inside.x > 0 && inside.y > 0, 'bleed: false keeps the cell inside the content box');
  });

  test('a template without a subtitle area carves ctrTitle and subTitle boxes from the title area, as slides do', async () => {
    const { composeLayoutAreas } = await import('../dist/composition.js');
    for (const id of ['cover', 'section', 'text']) {
      const title = composeLayoutAreas(layouts[id]).areas.find((area) => area.name === 'title');
      const { parts } = title;
      assert.ok(parts, id);
      assert.ok(near(parts.title.y, title.box.y) && near(parts.subtitle.y + parts.subtitle.height, title.box.y + title.box.height), id);
      assert.ok(parts.title.y + parts.title.height <= parts.subtitle.y + 1e-6, `${id}: title above subtitle`);
      const slide = composeSlide({ title: 'Title', subtitle: 'Subtitle' }, { layout: layouts[id] });
      const heading = slide.items.find((item) => item.field === 'title'), subtitle = slide.items.find((item) => item.field === 'subtitle');
      const sliceParts = slide.headingAreas[0].parts;
      assert.ok(near(sliceParts.subtitle.y, subtitle.box.y) && near(sliceParts.title.y + sliceParts.title.height, heading.box.y + heading.box.height), id);
    }
    // Without a subtitle on the slide, the subtitle box starts half a gap under the title (a centered title area).
    const centered = { ...layouts.section, regions: [{ name: 'title', size: 1 }] };
    const lone = composeSlide({ title: 'Title' }, { layout: centered });
    const titleItem = lone.items[0], parts = lone.headingAreas[0].parts;
    assert.ok(near(parts.subtitle.y, titleItem.box.y + titleItem.box.height + 12));
    // LH-130: a title set at the foot of its area (the gallery section) leaves the subtitle box no height below it, at the area's foot.
    const low = composeSlide({ title: 'Title' }, { layout: layouts.section }), lowParts = low.headingAreas[0].parts;
    assert.ok(near(lowParts.subtitle.y, low.headingAreas[0].box.y + low.headingAreas[0].box.height) && lowParts.subtitle.height === 0);
  });
});

describe('list columns keep the source paths (RR-81 review)', () => {
  test('a later column starting with a plain string item traces to <list>.<n>, never <list>.<n>.text', () => {
    const items = Array.from({ length: 16 }, (_, index) => (index === 3 ? { text: `Agenda point ${index + 1} with a few words`, description: 'Detail' } : `Agenda point number ${index + 1} with a few words`));
    const slide = { title: 'x', blocks: [{ list: items, numbering: 'numbers' }] };
    const list = compose(slide, layouts.agenda).items.find((item) => item.field === 'list');
    assert.ok(list.listColumns.length >= 2);
    const resolve = (path) => path.split('.').slice(2).reduce((node, key) => (node === undefined || node === null ? undefined : node[key]), slide);
    for (const column of list.listColumns) {
      assert.ok(column.start > 0 ? typeof items[column.start] === 'string' || true : true);
      for (const entry of column.text.listEntries) {
        const source = items[entry.index];
        assert.equal(entry.textPath, typeof source === 'string' ? `slides.0.blocks.0.list.${entry.index}` : `slides.0.blocks.0.list.${entry.index}.text`);
        assert.notEqual(resolve(entry.textPath), undefined, entry.textPath);
      }
    }
    const later = list.listColumns.slice(1).map((column) => column.text.listEntries[0]);
    assert.ok(later.some((entry) => typeof items[entry.index] === 'string'), 'a later column starts with a string item');
    assert.ok(later.every((entry) => entry.marker.number !== undefined));
  });
});
