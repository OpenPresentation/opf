import assert from 'node:assert/strict';
import {test} from 'node:test';
import {composeSlide, resolveDesignHints, DESIGN_HINT_KEYS} from '../dist/composition.js';
import * as root from '../dist/index.js';

// FA-17: every shared design key resolves with one merge, per key: slide design, then deck design, then the
// layout record's design, then the engine default. SlideComposition.design carries the result, so the render and
// PPTX engines read the same values composition used.
const layout = id => design => ({id, design, regions: [{name: 'title'}, {name: 'body-1', accepts: ['text', 'list', 'chart'], max: 1}]});
const asset = name => `data:image/png;base64,${name}`;
// One value per key that the engine default does not already produce, plus an opposing value to override with.
const KEYS = {
  titleAlignment: ['center', 'end'],
  align: ['center', 'end'],
  contentBox: [true, false],
  imageFit: ['contain', 'stretch'],
  listBullet: ['image', 'character'],
  mirror: [true, false],
  listStyle: ['rows', 'stack'],
  titlePosition: ['start', 'top'],
};

test('the shared key list; the helper is an engine name on the composition entry, not the root', () => {
  assert.deepEqual([...DESIGN_HINT_KEYS].sort(), Object.keys(KEYS).sort());
  assert.equal(typeof resolveDesignHints, 'function');
  assert.equal(root.resolveDesignHints, undefined);
});

// align (FR-17) resolves slide > layout record > deck > theme; it has its own tests below.
for (const [key, [layoutValue, otherValue]] of Object.entries(KEYS).filter(([key]) => key !== 'align')) {
  test(`${key}: layout only, deck over layout, slide over deck`, () => {
    const record = layout('l')({[key]: layoutValue});
    const slide = {title: 'T', text: 'Body', layout: 'l'};
    // Layout only.
    let hints = resolveDesignHints({slide, layout: record, presentation: {design: {}}, slideIndex: 3});
    assert.equal(hints[key], layoutValue);
    assert.equal(hints.sources[key], 'layout');
    assert.equal(hints.paths[key], 'slides.3.layout');
    // No layout, deck or slide value: absent, so the engine default applies.
    assert.equal(resolveDesignHints({slide, layout: layout('plain')({}), slideIndex: 3})[key], undefined);
    // The deck's value beats the layout's.
    hints = resolveDesignHints({slide, layout: record, presentation: {design: {[key]: otherValue}}, slideIndex: 3});
    assert.equal(hints[key], otherValue);
    assert.equal(hints.sources[key], 'deck');
    assert.equal(hints.paths[key], 'design.' + key);
    // The slide's value beats both.
    hints = resolveDesignHints({slide: {...slide, design: {[key]: layoutValue}}, layout: record, presentation: {design: {[key]: otherValue}}, slideIndex: 3});
    assert.equal(hints[key], layoutValue);
    assert.equal(hints.sources[key], 'slide');
    assert.equal(hints.paths[key], `slides.3.design.${key}`);
    // Per key: another key the slide sets does not hide this one.
    const other = Object.keys(KEYS).find(name => name !== key);
    hints = resolveDesignHints({slide: {...slide, design: {[other]: KEYS[other][1]}}, layout: record, presentation: {design: {}}});
    assert.equal(hints[key], layoutValue);
    assert.equal(hints.sources[other], 'slide');
    // The composed slide reports the same effective value.
    assert.equal(composeSlide(slide, {layout: record, presentation: {design: {}}}).design[key], layoutValue);
    assert.equal(composeSlide(slide, {layout: record, presentation: {design: {[key]: otherValue}}}).design[key], otherValue);
    assert.equal(composeSlide({...slide, design: {[key]: layoutValue}}, {layout: record, presentation: {design: {[key]: otherValue}}}).design[key], layoutValue);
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
  const hints = resolveDesignHints({slide: {design: {align: 'justify', contentBox: 'yes'}}, presentation: {design: {align: 'middle'}}, layout: layout('l')({align: 'center', contentBox: true})});
  assert.equal(hints.align, 'center');
  assert.equal(hints.sources.align, 'layout');
  assert.equal(hints.contentBox, true);
});

test('host-resolved deck values rank with the deck design, below the slide and above the layout', () => {
  const record = layout('l')({titleAlignment: 'center', align: 'center', contentBox: true});
  const hints = resolveDesignHints({slide: {design: {align: 'start'}}, layout: record, deck: {titleAlignment: 'end', align: 'end'}});
  assert.deepEqual([hints.titleAlignment, hints.align, hints.contentBox], ['end', 'start', true]);
  assert.deepEqual(hints.sources, {titleAlignment: 'deck', align: 'slide', contentBox: 'layout'});
});

const alignments = result => Object.fromEntries(result.items.map(item => [item.field, item.alignment]));

test('layout titleAlignment and align align title and content; the deck and the slide override them per key', () => {
  const record = layout('centered')({titleAlignment: 'center', align: 'end'});
  const slide = {title: 'Title', text: 'Body', layout: 'centered'};
  assert.deepEqual(alignments(composeSlide(slide, {layout: record})), {title: 'center', text: 'right'});
  // Without a layout record the engine default (left) applies.
  assert.deepEqual(alignments(composeSlide(slide, {})), {title: 'left', text: 'left'});
  // The deck's design overrides the layout key by key; the other key still comes from the layout.
  assert.deepEqual(alignments(composeSlide(slide, {layout: record, presentation: {design: {titleAlignment: 'start'}}})), {title: 'left', text: 'right'});
  // A host that resolves the deck value itself gets the same answer.
  assert.deepEqual(alignments(composeSlide(slide, {layout: record, titleAlignment: 'start'})), {title: 'left', text: 'right'});
  // The slide's design wins over the deck and the layout.
  assert.deepEqual(alignments(composeSlide({...slide, design: {align: 'start'}}, {layout: record, presentation: {design: {align: 'center'}}})), {title: 'center', text: 'left'});
});

test('a cover keeps tag, title and subtitle together under the layout titleAlignment', () => {
  const record = {id: 'title-subtitle', design: {titleAlignment: 'center', align: 'end'}, regions: [{name: 'title', size: 1}]};
  const cover = {tag: 'Tag', title: 'Cover', subtitle: 'Sub', layout: 'title-subtitle'};
  assert.deepEqual(alignments(composeSlide(cover, {layout: record})), {tag: 'center', title: 'center', subtitle: 'center'});
  // Only the slide's own align splits the group.
  assert.deepEqual(alignments(composeSlide({...cover, design: {align: 'start'}}, {layout: record})), {tag: 'left', title: 'center', subtitle: 'left'});
});

test('layout contentBox draws body cards unless the deck or the slide says otherwise', () => {
  const record = layout('cards')({contentBox: true});
  const slide = {title: 'Cards', blocks: [{text: 'a'}, {text: 'b'}]};
  const frames = result => result.items.filter(item => item.frameBox).length;
  assert.equal(frames(composeSlide(slide, {layout: record})), 2);
  assert.equal(frames(composeSlide(slide, {})), 0);
  assert.equal(frames(composeSlide(slide, {layout: record, presentation: {design: {contentBox: false}}})), 0);
  assert.equal(frames(composeSlide({...slide, design: {contentBox: false}}, {layout: record})), 0);
  assert.equal(frames(composeSlide({...slide, design: {contentBox: true}}, {layout: layout('flat')({contentBox: false})})), 2);
});

test('layout listBullet image attaches the organization icon logo, and reports an unresolved logo at the layout reference', () => {
  const record = layout('bullets')({listBullet: 'image'});
  const slide = {title: 'List', items: ['One', 'Two']};
  const presentation = {design: {}, organization: {id: 'acme', name: 'Acme', logo: {icon: asset('icon')}}};
  const withLogo = composeSlide(slide, {layout: record, presentation});
  const item = withLogo.items.find(entry => entry.field === 'items');
  assert.deepEqual(item.bulletImage, {source: asset('icon'), path: 'organization.logo.icon'});
  // The deck's `character` beats the layout's `image`.
  assert.equal(composeSlide(slide, {layout: record, presentation: {...presentation, design: {listBullet: 'character'}}}).items.find(entry => entry.field === 'items').bulletImage, undefined);
  const unresolved = composeSlide(slide, {layout: record, presentation: {design: {}}, slideIndex: 4});
  assert.deepEqual(unresolved.diagnostics.map(({code, path}) => ({code, path})), [{code: 'unresolved-content', path: 'slides.4.layout'}]);
});

test('template geometry is authoritative while design hints retain their precedence', () => {
  const record = layout('dir')({imageFit: 'contain', listBullet: 'character'});
  const slide = {title: 'T', blocks: [{text: 'First'}, {text: 'Second'}]};
  const control = composeSlide(slide, {layout: record});
  const overridden = composeSlide({...slide, design: {imageFit: 'stretch', listBullet: 'none'}}, {layout: record});
  assert.equal(overridden.design.imageFit, 'stretch');
  assert.equal(overridden.design.listBullet, 'none');
  assert.deepEqual(overridden.items.map(item=>item.box),control.items.map(item=>item.box));
});

test('the effective imageFit is the fit of every image item that sets none: cover in a layout, contain in automatic composition', () => {
  const record = layout('contain')({imageFit: 'contain'});
  const fit = (slide, options) => composeSlide(slide, options).items.find(item => item.field === 'image').image.fit;
  assert.equal(composeSlide({title: 'T', image: asset('x')}, {layout: record}).design.imageFit, 'contain');
  assert.equal(fit({title: 'T', image: asset('x')}, {layout: record}), 'contain');
  assert.equal(fit({title: 'T', image: asset('x')}, {layout: record, presentation: {design: {imageFit: 'stretch'}}}), 'stretch');
  // WI-3 (P33): a slide with no layout shows its pictures whole; a layout record without an imageFit keeps the engine default.
  assert.equal(fit({title: 'T', image: asset('x')}, {}), 'contain');
  assert.equal(fit({title: 'T', image: asset('x')}, {layout: {id: 'plain', regions: [{name: 'title'}, {name: 'body-1', accepts: ['image'], max: 1}]}}), 'cover');
  assert.equal(composeSlide({title: 'T'}, {}).design.imageFit, undefined);
});
