import assert from 'node:assert/strict';
import {test} from 'node:test';
import {composeSlide, resolveDesignHints, DESIGN_HINT_KEYS} from '../dist/composition.js';
import * as root from '../dist/index.js';

// FA-17, OPF 0.38: every shared design key resolves with one merge, per key, in one order: the slide's design, then the layout
// record's, then the deck's, then the theme's, then the engine default (the order of PowerPoint's slide, layout and master). SlideComposition.design carries the result, so the render and
// PPTX engines read the same values composition used.
const layout = id => design => ({id, design, regions: [{name: 'title'}, {name: 'body-1', accepts: ['text', 'list', 'chart'], max: 1}]});
const asset = name => `data:image/png;base64,${name}`;
// One value per key that the engine default does not already produce, plus an opposing value to override with.
const KEYS = {
  align: ['center', 'end'],
  surface: ['card', 'none'],
  imageFit: ['contain', 'stretch'],
  imageRadius: [12, 24],
  listBullet: ['image', 'character'],
  mirror: [true, false],
  listStyle: ['rows', 'stack'],
  nodeStyle: ['pale', 'tints'],
  timelineStyle: ['stems', 'gantt'],
  timelineMarker: ['ring', 'badge'],
  timelineBleed: [true, false],
};
// OPF 0.38 (cleanup B): where a design writes each key, and a design that writes one key.
const AT = {imageFit: 'image.fit', imageRadius: 'image.radius', listBullet: 'list.bullet', listStyle: 'list.style', nodeStyle: 'list.nodeStyle', timelineStyle: 'timeline.style', timelineMarker: 'timeline.marker', timelineBleed: 'timeline.bleed'};
const at = key => AT[key] ?? key;
const put = (key, value) => at(key).split('.').reduceRight((inner, segment) => ({[segment]: inner}), value);
// OPF 0.38: the heading style objects resolve per field with the layout record above the deck: slide, layout, deck, theme. The one
// exception (FR-18 Q3): a record's rule is a default, read after the theme's, so the deck's rule replaces it.
const STYLE_FIELDS = {
  'title.align': ['center', 'end'],
  'title.position': ['start', 'top'],
  'title.fontSize': [60, 'auto'],
  'title.rule': ['above', 'none'],
  'subtitle.align': ['end', 'start'],
  'subtitle.color': ['accent1', 'textSecondary'],
};

test('the shared key list; the helper is an engine name on the composition entry, not the root', () => {
  assert.deepEqual([...DESIGN_HINT_KEYS].sort(), Object.keys(KEYS).sort());
  assert.equal(typeof resolveDesignHints, 'function');
  assert.equal(root.resolveDesignHints, undefined);
});

for (const [key, [layoutValue, otherValue]] of Object.entries(KEYS)) {
  test(`${key}: layout only, layout over deck, slide over layout`, () => {
    const record = layout('l')(put(key, layoutValue));
    const slide = {title: 'T', text: 'Body', layout: 'l'};
    // Layout only.
    let hints = resolveDesignHints({slide, layout: record, presentation: {design: {}}, slideIndex: 3});
    assert.equal(hints[key], layoutValue);
    assert.equal(hints.sources[key], 'layout');
    assert.equal(hints.paths[key], 'slides.3.layout');
    // No layout, deck or slide value: absent, so the engine default applies.
    assert.equal(resolveDesignHints({slide, layout: layout('plain')({}), slideIndex: 3})[key], undefined);
    // The deck alone answers when the record says nothing.
    hints = resolveDesignHints({slide, layout: layout('plain')({}), presentation: {design: put(key, otherValue)}, slideIndex: 3});
    assert.equal(hints[key], otherValue);
    assert.equal(hints.sources[key], 'deck');
    assert.equal(hints.paths[key], 'design.' + at(key));
    // The layout record's value beats the deck's (OPF 0.38; until 0.37 the deck won).
    hints = resolveDesignHints({slide, layout: record, presentation: {design: put(key, otherValue)}, slideIndex: 3});
    assert.equal(hints[key], layoutValue);
    assert.equal(hints.sources[key], 'layout');
    // The theme answers below the deck.
    hints = resolveDesignHints({slide, layout: layout('plain')({}), theme: {design: put(key, layoutValue)}, presentation: {design: put(key, otherValue)}, slideIndex: 3});
    assert.equal(hints[key], otherValue);
    // A theme does not set mirror (a layout's own geometry): its value is not read.
    hints = resolveDesignHints({slide, layout: layout('plain')({}), theme: {design: put(key, layoutValue)}, presentation: {design: {}}, slideIndex: 3});
    assert.equal(hints[key], key === 'mirror' ? undefined : layoutValue);
    if (key !== 'mirror') assert.equal(hints.sources[key], 'theme');
    // The slide's value beats both.
    hints = resolveDesignHints({slide: {...slide, design: put(key, layoutValue)}, layout: record, presentation: {design: put(key, otherValue)}, slideIndex: 3});
    assert.equal(hints[key], layoutValue);
    assert.equal(hints.sources[key], 'slide');
    assert.equal(hints.paths[key], `slides.3.design.${at(key)}`);
    // Per key: another key the slide sets does not hide this one.
    const other = Object.keys(KEYS).find(name => name !== key);
    hints = resolveDesignHints({slide: {...slide, design: put(other, KEYS[other][1])}, layout: record, presentation: {design: {}}});
    assert.equal(hints[key], layoutValue);
    assert.equal(hints.sources[other], 'slide');
    // The composed slide reports the same effective value.
    assert.equal(composeSlide(slide, {layout: record, presentation: {design: {}}}).design[key], layoutValue);
    assert.equal(composeSlide(slide, {layout: record, presentation: {design: put(key, otherValue)}}).design[key], layoutValue);
    assert.equal(composeSlide({...slide, design: put(key, layoutValue)}, {layout: record, presentation: {design: put(key, otherValue)}}).design[key], layoutValue);
  });
}

for (const [field, [layoutValue, otherValue]] of Object.entries(STYLE_FIELDS)) {
  test(`${field}: layout only, layout over deck, slide over layout`, () => {
    const [owner, key] = field.split('.');
    const at = (value) => ({[owner]: {[key]: value}});
    const record = layout('l')(at(layoutValue));
    const slide = {title: 'T', text: 'Body', layout: 'l'};
    let hints = resolveDesignHints({slide, layout: record, presentation: {design: {}}, slideIndex: 3});
    assert.equal(hints[owner]?.[key], layoutValue);
    assert.equal(hints.sources[field], 'layout');
    assert.equal(hints.paths[field], 'slides.3.layout');
    // The deck alone answers when the record says nothing.
    hints = resolveDesignHints({slide, layout: layout('plain')({}), presentation: {design: at(otherValue)}, slideIndex: 3});
    assert.equal(hints[owner]?.[key], otherValue);
    assert.equal(hints.sources[field], 'deck');
    assert.equal(hints.paths[field], `design.${field}`);
    // The record beats the deck; a record's rule is a default, which the deck's and the theme's replace.
    hints = resolveDesignHints({slide, layout: record, presentation: {design: at(otherValue)}, slideIndex: 3});
    assert.equal(hints[owner]?.[key], key === 'rule' ? otherValue : layoutValue);
    assert.equal(hints.sources[field], key === 'rule' ? 'deck' : 'layout');
    hints = resolveDesignHints({slide, layout: record, theme: {design: at(otherValue)}, slideIndex: 3});
    assert.equal(hints.sources[field], key === 'rule' ? 'theme' : 'layout');
    // The slide beats the record.
    hints = resolveDesignHints({slide: {...slide, design: at(otherValue)}, layout: record, presentation: {design: {}}, slideIndex: 3});
    assert.equal(hints[owner]?.[key], otherValue);
    assert.equal(hints.sources[field], 'slide');
    assert.equal(hints.paths[field], `slides.3.design.${field}`);
    // Per field: another field of the same object on the slide does not hide this one.
    hints = resolveDesignHints({slide: {...slide, design: {[owner]: {fontWeight: 700}}}, layout: record, presentation: {design: {}}});
    assert.equal(hints[owner]?.[key], layoutValue);
  });
}

// FR-17 (Codex, 2026-12-16, on the owner's delegation): every design field resolves slide > layout record > deck > theme, and
// design.align follows exactly that order.
test('align: the slide over the layout record', () => {
  const record = layout('l')({align: 'center'});
  const slide = {title: 'T', text: 'Body', layout: 'l', design: {align: 'end'}};
  const hints = resolveDesignHints({slide, layout: record, presentation: {design: {align: 'start'}}, theme: {design: {align: 'start'}}, slideIndex: 2});
  assert.deepEqual([hints.align, hints.sources.align, hints.paths.align], ['end', 'slide', 'slides.2.design.align']);
  assert.equal(composeSlide(slide, {layout: record, presentation: {design: {align: 'start'}}}).design.align, 'end');
});

test('align: the layout record over the deck', () => {
  const record = layout('l')({align: 'center'});
  const slide = {title: 'T', text: 'Body', layout: 'l'};
  const hints = resolveDesignHints({slide, layout: record, presentation: {design: {align: 'end'}}, slideIndex: 2});
  assert.deepEqual([hints.align, hints.sources.align, hints.paths.align], ['center', 'layout', 'slides.2.layout']);
  // A host that resolves the deck value itself gets the same answer.
  assert.equal(resolveDesignHints({slide, layout: record, deck: {align: 'end'}}).align, 'center');
  const composed = composeSlide(slide, {layout: record, presentation: {design: {align: 'end'}}});
  assert.equal(composed.design.align, 'center');
  assert.equal(alignments(composed).text, 'center');
  // Without the layout record's align the deck's answers.
  assert.equal(resolveDesignHints({slide, layout: layout('plain')({}), presentation: {design: {align: 'end'}}}).align, 'end');
});

test('align: the deck over the theme', () => {
  const slide = {title: 'T', text: 'Body'};
  const hints = resolveDesignHints({slide, presentation: {design: {align: 'end'}}, theme: {design: {align: 'center'}}});
  assert.deepEqual([hints.align, hints.sources.align], ['end', 'deck']);
  const themed = resolveDesignHints({slide, presentation: {design: {}}, theme: {design: {align: 'center'}}});
  assert.deepEqual([themed.align, themed.sources.align], ['center', 'theme']);
  // The layout record is above the theme too.
  assert.equal(resolveDesignHints({slide, layout: layout('l')({align: 'end'}), theme: {design: {align: 'center'}}}).align, 'end');
});

test('a value the schema does not allow is skipped so the next level answers', () => {
  const hints = resolveDesignHints({slide: {design: {align: 'justify', surface: 'yes'}}, presentation: {design: {align: 'middle'}}, layout: layout('l')({align: 'center', surface: 'card'})});
  assert.equal(hints.align, 'center');
  assert.equal(hints.sources.align, 'layout');
  assert.equal(hints.surface, 'card');
});

test('host-resolved deck values rank with the deck design: below the slide, above the layout, and below the layout for a heading style field', () => {
  const record = layout('l')({title: { align: 'center' }, align: 'center', surface: 'card'});
  const hints = resolveDesignHints({slide: {design: {align: 'start'}}, layout: record, deck: {title: { align: 'end', fontWeight: 600 }, align: 'end'}});
  assert.deepEqual([hints.title?.align, hints.title?.fontWeight, hints.align, hints.surface], ['center', 600, 'start', 'card']);
  assert.deepEqual([hints.sources['title.align'], hints.sources['title.fontWeight'], hints.sources.align, hints.sources.surface], ['layout', 'deck', 'slide', 'layout']);
});

const alignments = result => Object.fromEntries(result.items.map(item => [item.field, item.alignment]));

test('layout title.align and align align title and content above the deck; the slide overrides both', () => {
  const record = layout('centered')({title: { align: 'center' }, align: 'end'});
  const slide = {title: 'Title', text: 'Body', layout: 'centered'};
  assert.deepEqual(alignments(composeSlide(slide, {layout: record})), {title: 'center', text: 'right'});
  // Without a layout record the engine default (left) applies.
  assert.deepEqual(alignments(composeSlide(slide, {})), {title: 'left', text: 'left'});
  // OPF 0.38: the record's title.align and align beat the deck's (one cascade for every key).
  assert.deepEqual(alignments(composeSlide(slide, {layout: record, presentation: {design: {title: { align: 'start' }, align: 'start'}}})), {title: 'center', text: 'right'});
  // The slide's title.align beats the record.
  assert.deepEqual(alignments(composeSlide({...slide, design: {title: {align: 'start'}}}, {layout: record})), {title: 'left', text: 'right'});
  // The slide's design wins over the deck and the layout.
  assert.deepEqual(alignments(composeSlide({...slide, design: {align: 'start'}}, {layout: record, presentation: {design: {align: 'center'}}})), {title: 'center', text: 'left'});
});

test('a cover keeps tag, title and subtitle together under the layout title.align', () => {
  const record = {id: 'title-subtitle', design: {title: { align: 'center' }, align: 'end'}, regions: [{name: 'title', size: 1}]};
  const cover = {tag: 'Tag', title: 'Cover', subtitle: 'Sub', layout: 'title-subtitle'};
  assert.deepEqual(alignments(composeSlide(cover, {layout: record})), {tag: 'center', title: 'center', subtitle: 'center'});
  // Only the slide's own align splits the group.
  assert.deepEqual(alignments(composeSlide({...cover, design: {align: 'start'}}, {layout: record})), {tag: 'left', title: 'center', subtitle: 'left'});
});

test('layout surface card draws body cards unless the slide says otherwise; the deck answers only where the record says nothing', () => {
  const record = layout('cards')({surface: 'card'});
  const slide = {title: 'Cards', blocks: [{text: 'a'}, {text: 'b'}]};
  const frames = result => result.items.filter(item => item.frameBox).length;
  assert.equal(frames(composeSlide(slide, {layout: record})), 2);
  assert.equal(frames(composeSlide(slide, {})), 0);
  assert.equal(frames(composeSlide(slide, {layout: record, presentation: {design: {surface: 'none'}}})), 2);
  assert.equal(frames(composeSlide(slide, {layout: layout('plain')({}), presentation: {design: {surface: 'card'}}})), 2);
  assert.equal(frames(composeSlide({...slide, design: {surface: 'none'}}, {layout: record})), 0);
  assert.equal(frames(composeSlide({...slide, design: {surface: 'card'}}, {layout: layout('flat')({surface: 'none'})})), 2);
});

test('layout listBullet image attaches the organization icon logo, and reports an unresolved logo at the layout reference', () => {
  const record = layout('bullets')({list: { bullet: 'image' }});
  const slide = {title: 'List', list: ['One', 'Two']};
  const presentation = {design: {}, organization: {id: 'acme', name: 'Acme', logo: {icon: asset('icon')}}};
  const withLogo = composeSlide(slide, {layout: record, presentation});
  const item = withLogo.items.find(entry => entry.field === 'list');
  assert.deepEqual(item.bulletImage, {source: asset('icon'), path: 'organization.logo.icon'});
  // The layout's `image` beats the deck's `character` (OPF 0.38); the slide's own wins.
  assert.ok(composeSlide(slide, {layout: record, presentation: {...presentation, design: {list: { bullet: 'character' }}}}).items.find(entry => entry.field === 'list').bulletImage);
  assert.equal(composeSlide({...slide, design: {list: { bullet: 'character' }}}, {layout: record, presentation}).items.find(entry => entry.field === 'list').bulletImage, undefined);
  const unresolved = composeSlide(slide, {layout: record, presentation: {design: {}}, slideIndex: 4});
  assert.deepEqual(unresolved.diagnostics.map(({code, path}) => ({code, path})), [{code: 'unresolved-content', path: 'slides.4.layout'}]);
});

test('template geometry is authoritative while design hints retain their precedence', () => {
  const record = layout('dir')({image: { fit: 'contain' }, list: { bullet: 'character' }});
  const slide = {title: 'T', blocks: [{text: 'First'}, {text: 'Second'}]};
  const control = composeSlide(slide, {layout: record});
  const overridden = composeSlide({...slide, design: {image: { fit: 'stretch' }, list: { bullet: 'none' }}}, {layout: record});
  assert.equal(overridden.design.imageFit, 'stretch');
  assert.equal(overridden.design.listBullet, 'none');
  assert.deepEqual(overridden.items.map(item=>item.box),control.items.map(item=>item.box));
});

test('the effective imageFit is the fit of every image item that sets none: cover in a layout, contain in automatic composition', () => {
  const record = layout('contain')({image: { fit: 'contain' }});
  const fit = (slide, options) => composeSlide(slide, options).items.find(item => item.field === 'image').image.fit;
  assert.equal(composeSlide({title: 'T', image: asset('x')}, {layout: record}).design.imageFit, 'contain');
  assert.equal(fit({title: 'T', image: asset('x')}, {layout: record}), 'contain');
  assert.equal(fit({title: 'T', image: asset('x')}, {layout: record, presentation: {design: {image: { fit: 'stretch' }}}}), 'contain');
  assert.equal(fit({title: 'T', image: asset('x'), design: {image: { fit: 'stretch' }}}, {layout: record}), 'stretch');
  // WI-3 (P33): a slide with no layout shows its pictures whole; a layout record without an imageFit keeps the engine default.
  assert.equal(fit({title: 'T', image: asset('x')}, {}), 'contain');
  assert.equal(fit({title: 'T', image: asset('x')}, {layout: {id: 'plain', regions: [{name: 'title'}, {name: 'body-1', accepts: ['image'], max: 1}]}}), 'cover');
  assert.equal(composeSlide({title: 'T'}, {}).design.imageFit, undefined);
});
