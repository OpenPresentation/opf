// FR-14 (OPF 0.38): `surface` on a block, a group and a layout region. The composition reserves the surface's padding inside the block's
// cell and reports the surface behind it (SlideComposition.blockSurfaces); text colors follow the surface (blockSurfaceColors) and the
// contrast check judges text on the surface's fill, not on the slide (study V1). `emphasis` and `design.contentBox` became `surface`, and
// `fix` rewrites them.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { blockSurfaceColors, colorContrast, composeSlide, resolveColorRoles } from '../dist/composition.js';
import { fix, validate } from '../dist/index.js';

const near = (a, b, tolerance = 0.6) => Math.abs(a - b) <= tolerance;
const leaf = (result, path) => result.items.find((item) => item.path === path);
const pair = (first, second = { text: 'The second option keeps the old process running beside the new one.' }) => ({ title: 'Two options', composition: { mode: 'row' }, blocks: [first, second] });
const SCHEME = { dark1: '#1A1A1A', light1: '#FFFFFF', dark2: '#2E3440', light2: '#EEF1F5', accent1: '#1F5FA8', accent2: '#C2410C', accent3: '#15803D', accent4: '#7C3AED', accent5: '#0E7490', accent6: '#B45309', hyperlink: '#1F5FA8', followedHyperlink: '#7C3AED' };

describe('composition', () => {
  test('a surface reserves its padding inside the block\'s cell and is reported behind the block', () => {
    const result = composeSlide(pair({ surface: { fill: 'light2', padding: 30 }, text: 'Start with one team.' }));
    assert.equal(result.blockSurfaces?.length, 1);
    const [entry] = result.blockSurfaces;
    assert.equal(entry.path, 'slides.0.blocks.0');
    const item = leaf(result, 'slides.0.blocks.0.text');
    assert.equal(item.blockSurface, 0);
    assert.deepEqual(item.frameBox, entry.box, 'the item keeps the surface as its frame');
    assert.ok(near(item.box.x - entry.box.x, 30) && near(item.box.y - entry.box.y, 30), JSON.stringify([item.box, entry.box]));
    assert.ok(near(entry.box.x + entry.box.width - (item.box.x + item.box.width), 30));
    assert.equal(leaf(result, 'slides.0.blocks.1.text').blockSurface, undefined, 'a block without a surface stays on the slide');
  });

  test('padding per side, and 0 lets the content reach the edges', () => {
    const sides = composeSlide(pair({ surface: { fill: 'light2', padding: { top: 8, right: 16, bottom: 24, left: 40 } }, text: 'Start with one team.' }));
    const [entry] = sides.blockSurfaces, item = leaf(sides, 'slides.0.blocks.0.text');
    assert.ok(near(item.box.x - entry.box.x, 40) && near(item.box.y - entry.box.y, 8));
    const flush = composeSlide(pair({ surface: { fill: 'light2', padding: 0 }, text: 'Start with one team.' }));
    assert.deepEqual(leaf(flush, 'slides.0.blocks.0.text').box, flush.blockSurfaces[0].box);
  });

  test('surface "card" on one block draws the card the design draws, with its inset; "none" keeps it', () => {
    const own = composeSlide(pair({ surface: 'card', text: 'Start with one team.' }));
    const item = leaf(own, 'slides.0.blocks.0.text');
    assert.equal(own.blockSurfaces, undefined, 'in a design without cards the block gets the card cell of LH-131');
    assert.ok(item.box.x > item.frameBox.x && item.box.width < item.frameBox.width, 'the card inset is reserved');
    assert.equal(leaf(own, 'slides.0.blocks.1.text').frameBox, undefined, 'the other block has no card');
    // `none` is 0.37's `emphasis: false`: out of the automatic emphasis rules, on the design's card.
    const blocks = [{ text: 'Revenue grew.' }, { text: 'Margins held.' }, { text: 'Costs fell.' }];
    const carded = composeSlide({ title: 'Results', blocks: blocks.map((block, index) => (index === 0 ? { ...block, surface: 'none' } : block)), design: { surface: 'card' } });
    assert.ok(carded.items.filter((item) => item.field === 'text').every((item) => item.frameBox), 'every block keeps the card of the design');
    const plain = composeSlide({ title: 'Results', blocks, design: { surface: 'card' } });
    assert.deepEqual(carded.items.map((item) => [item.path, item.box]), plain.items.map((item) => [item.path, item.box]));
  });

  test('a group\'s surface is drawn behind every block in it', () => {
    const result = composeSlide(pair({ surface: { fill: 'accent1', padding: 20 }, blocks: [{ text: 'Shadow' }, { text: 'One team runs the new process beside the old one.' }] }));
    const [entry] = result.blockSurfaces;
    assert.equal(entry.path, 'slides.0.blocks.0');
    for (const path of ['slides.0.blocks.0.blocks.0.text', 'slides.0.blocks.0.blocks.1.text']) {
      const item = leaf(result, path);
      assert.equal(item.blockSurface, 0, path);
      assert.ok(item.box.x >= entry.box.x + 19.5 && item.box.x + item.box.width <= entry.box.x + entry.box.width - 19.5, path);
    }
  });

  test('a SurfaceStyle is drawn as a shape, a picture as an image under its scrim', () => {
    const shape = composeSlide(pair({ surface: { fill: 'light2', stroke: { color: 'accent1', width: 2 } }, text: 'Start with one team.' }));
    assert.deepEqual(shape.blockSurfaces[0].items.map((item) => [item.path, item.field]), [['slides.0.blocks.0.surface', 'shape']]);
    const picture = composeSlide(pair({ surface: { image: 'https://example.com/field.png', overlay: { color: 'dark1', opacity: 0.6 } }, text: 'North office' }));
    assert.deepEqual(picture.blockSurfaces[0].items.map((item) => [item.path, item.field]), [
      ['slides.0.blocks.0.surface.image', 'image'], ['slides.0.blocks.0.surface.scrim', 'shape'],
    ], 'with no fill there is no frame under the picture');
  });

  test('a layout region\'s surface is drawn behind the region', () => {
    const layout = { name: 'Panel', direction: 'column', regions: [{ name: 'title' }, { direction: 'row', regions: [{ name: 'body', size: 3 }, { name: 'aside', size: 2, surface: { fill: 'accent2', padding: 24 } }] }] };
    const result = composeSlide({ title: 'What we decide', blocks: [{ text: 'Keep the pilot running.' }, { region: 'aside', text: 'Owner: operations.' }] }, { layout });
    const entry = result.blockSurfaces?.find((surface) => surface.region === 'aside');
    assert.ok(entry, JSON.stringify(result.blockSurfaces));
    const aside = result.items.find((item) => item.region === 'aside');
    assert.equal(result.blockSurfaces.indexOf(entry), aside.blockSurface);
    assert.ok(aside.box.x >= entry.box.x + 23.5 && aside.box.y >= entry.box.y + 23.5);
    assert.equal(result.items.find((item) => item.region === 'body').blockSurface, undefined);
  });

  test('a slide without the new keys reports no surfaces', () => {
    for (const design of [undefined, { surface: 'card' }]) assert.equal(composeSlide({ ...pair({ text: 'One' }), ...(design ? { design } : {}) }).blockSurfaces, undefined);
  });
});

describe('colors on a surface', () => {
  const roles = resolveColorRoles(SCHEME);
  test('a variant draws the surface in that variant and the text on it in its roles', () => {
    const on = blockSurfaceColors(SCHEME, roles, { variant: 'accent1' });
    assert.equal(on.fill.toUpperCase(), SCHEME.accent1);
    assert.ok(colorContrast(on.roles.text, on.fill) >= 4.5, on.roles.text);
  });
  test('a dark fill gets light text, a light fill keeps dark text', () => {
    const dark = blockSurfaceColors(SCHEME, roles, { fill: 'dark2' });
    assert.ok(colorContrast(dark.roles.text, dark.fill) >= 4.5);
    assert.ok(colorContrast(dark.roles.text, '#FFFFFF') < 4.5, 'not the slide\'s dark text');
    const light = blockSurfaceColors(SCHEME, roles, { fill: 'light2' });
    assert.ok(colorContrast(light.roles.text, light.fill) >= 4.5);
  });
  test('a surface with no fill, variant or picture leaves the slide\'s colors', () => {
    assert.equal(blockSurfaceColors(SCHEME, roles, { stroke: { color: 'accent1', width: 2 } }), undefined);
    assert.equal(blockSurfaceColors(SCHEME, roles, { fill: 'none' }), undefined);
  });
});

describe('contrast check', () => {
  const deck = (surface, color) => ({ name: 'Contrast', design: { colorScheme: SCHEME, background: { type: 'solid', color: '#FFFFFF' } }, slides: [pair({ ...(surface ? { surface } : {}), text: [{ text: 'Start with one team.', color }] })] });
  const contrast = (document) => validate(document, { only: ['accessibility'] }).findings.filter((finding) => finding.ruleId === 'opf/text-contrast');
  test('light text on a dark surface passes, though it would fail on the light slide', () => {
    assert.ok(contrast(deck(undefined, 'light1')).length > 0, 'white text on the white slide is reported');
    assert.deepEqual(contrast(deck({ fill: 'dark1' }, 'light1')), []);
  });
  test('dark text on a dark surface is reported, though it would pass on the light slide', () => {
    assert.deepEqual(contrast(deck(undefined, 'dark2')), []);
    assert.ok(contrast(deck({ fill: 'dark1' }, 'dark2')).length > 0);
  });
});

describe('fix: emphasis and design.contentBox became surface', () => {
  const rewrite = (document) => fix(document).document;
  test('emphasis: true is surface "emphasis"; false is "none", in a deck with cards or without', () => {
    const blocks = [{ text: 'Revenue grew.' }, { text: 'Margins held.', emphasis: true }, { text: 'Costs fell.', emphasis: false }];
    const plain = rewrite({ name: 'Plain', slides: [{ title: 'Results', blocks }] });
    assert.deepEqual(plain.slides[0].blocks.map((block) => block.surface), [undefined, 'emphasis', 'none']);
    assert.ok(plain.slides[0].blocks.every((block) => !('emphasis' in block)));
    const carded = rewrite({ name: 'Cards', design: { contentBox: true }, slides: [{ title: 'Results', blocks }] });
    assert.equal(carded.design.surface, 'card');
    assert.equal('contentBox' in carded.design, false);
    assert.deepEqual(carded.slides[0].blocks.map((block) => block.surface), [undefined, 'emphasis', 'none']);
    const slideOff = rewrite({ name: 'Cards', design: { contentBox: true }, slides: [{ title: 'Results', design: { contentBox: false }, blocks }] });
    assert.equal(slideOff.slides[0].design.surface, 'none');
    assert.equal(slideOff.slides[0].blocks[2].surface, 'none');
  });
  test('the rewritten deck validates and draws as the old one did', () => {
    const old = { name: 'Cards', design: { contentBox: true }, slides: [{ title: 'Results', blocks: [{ text: 'Revenue grew.' }, { text: 'Margins held.', emphasis: false }] }] };
    const result = fix(old);
    assert.deepEqual(validate(result.document, { only: ['format'] }).findings.filter((finding) => finding.severity === 'error'), []);
    const drawn = composeSlide(result.document.slides[0], { presentation: result.document });
    assert.ok(drawn.items.filter((item) => item.field === 'text').every((item) => item.frameBox), 'both blocks keep their cards');
  });
});

describe('Markdown and YAML', () => {
  test('surfaces on a block, a group and a layout region round-trip', async () => {
    const { fromMarkdown, toMarkdown } = await import('../dist/markdown.js');
    const { fromYaml, toYaml } = await import('../dist/yaml.js');
    const layout = { name: 'Panel', direction: 'row', regions: [{ name: 'body', size: 3 }, { name: 'aside', size: 2, surface: { fill: 'accent2', padding: 24 } }] };
    const deck = { name: 'Surfaces', language: 'en-US', design: { surface: 'card' }, catalogs: { custom: { layouts: { panel: layout } } }, slides: [
      { title: 'Options', blocks: [
        { surface: { fill: 'light2', stroke: { color: 'accent1', width: 2 }, padding: { top: 16, right: 20, bottom: 16, left: 20 } }, blocks: [{ text: 'Shadow' }, { text: 'Two weeks beside the old process.' }] },
        { surface: 'emphasis', text: 'Slice' },
        { surface: 'none', text: 'Switch' },
      ] },
      { title: 'Tile', blocks: [{ surface: { variant: 'accent1', image: 'https://example.com/field.png', overlay: { color: 'dark1', opacity: 0.6 } }, metric: { value: '38%', label: 'Fewer handoffs' } }] },
      { title: 'Decide', layout: 'panel', blocks: [{ text: 'Keep the pilot.' }, { region: 'aside', text: 'Owner: operations.' }] },
    ] };
    for (const back of [fromYaml(toYaml(deck).yaml), fromMarkdown(toMarkdown(deck).markdown, {})]) {
      assert.deepEqual(back.findings.filter((finding) => finding.severity === 'error'), []);
      assert.deepEqual(back.presentation.slides.map((slide) => slide.blocks), deck.slides.map((slide) => slide.blocks));
      assert.equal(back.presentation.design.surface, 'card');
      assert.deepEqual(back.presentation.catalogs.custom.layouts.panel.regions[1].surface, layout.regions[1].surface);
    }
  });
});
