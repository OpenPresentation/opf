// FR-14 (OPF 0.38): `surface` on a block, a group and a layout region. The composition reserves the surface's padding inside the block's
// cell and reports the surface behind it (SlideComposition.blockSurfaces); text colors follow the surface (blockSurfaceColors) and the
// contrast check judges text on the surface's fill, not on the slide (study V1). `emphasis` and `design.contentBox` became `surface`, and
// `fix` rewrites them.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { blockSurfaceColors, blockSurfaceLayers, colorContrast, composeSlide, resolveColorRoles } from '../dist/composition.js';
import { fix, renameRecordKeys, resolveSlideContext, validate } from '../dist/index.js';

const near = (a, b, tolerance = 0.6) => Math.abs(a - b) <= tolerance;
const leaf = (result, path) => result.items.find((item) => item.path === path);
const pair = (first, second = { text: 'The second option keeps the old process running beside the new one.' }) => ({ title: 'Two options', composition: { mode: 'row' }, blocks: [first, second] });
const SCHEME = { dark1: '#1A1A1A', light1: '#FFFFFF', dark2: '#2E3440', light2: '#EEF1F5', accent1: '#1F5FA8', accent2: '#C2410C', accent3: '#15803D', accent4: '#7C3AED', accent5: '#0E7490', accent6: '#B45309', hyperlink: '#1F5FA8', followedHyperlink: '#7C3AED' };

describe('composition', () => {
  test('#1638: the padding of a surface that is not a box is measured from its text rectangle', () => {
    const at = (surface, block = { text: 'Start with one team.' }) => {
      const result = composeSlide(pair({ surface: { fill: 'light2', padding: 24, ...surface }, ...block }));
      const frame = result.blockSurfaces[0].box, inner = result.items.filter((item) => item.path.startsWith('slides.0.blocks.0.'));
      return { frame, left: Math.min(...inner.map((item) => item.box.x)) - frame.x, top: Math.min(...inner.map((item) => item.box.y)) - frame.y };
    };
    const box = at({ shape: 'rectangle' });
    assert.ok(near(box.left, 24) && near(box.top, 24));
    assert.ok(near(at({}).left, 24), 'the card\'s corner keeps the box');
    assert.ok(near(at({ radius: 8 }).left, 24));
    const ellipse = at({ shape: 'ellipse' }), share = (1 - Math.SQRT1_2) / 2;
    assert.ok(near(ellipse.left, 24 + share * ellipse.frame.width) && near(ellipse.top, 24 + share * ellipse.frame.height), JSON.stringify(ellipse));
    for (const corner of [{ adjust: { adj: .25 } }, { radius: 90 }]) {
      const round = at(corner), radius = corner.radius ?? .25 * Math.min(round.frame.width, round.frame.height);
      assert.ok(near(round.left, 24 + .29289 * radius) && near(round.top, 24 + .29289 * radius), JSON.stringify(round));
    }
    const group = at({ shape: 'ellipse' }, { blocks: [{ text: 'Heading' }, { text: 'A line under it.' }] });
    assert.ok(near(group.left, 24 + share * group.frame.width), 'a group too');
  });

  test('#1638: a stacked surface is tall enough for its text inside the shape', () => {
    for (const shape of ['ellipse', 'hexagon', 'triangle']) {
      const result = composeSlide({ title: 'Stack', composition: { mode: 'column' }, blocks: [{ surface: { fill: 'light2', shape, padding: 4 }, text: 'One line.' }, { text: 'After' }] });
      const text = leaf(result, 'slides.0.blocks.0.text'), frame = result.blockSurfaces[0].box;
      assert.ok(text.text.lines.length * text.text.lineHeight <= text.box.height + 1, `${shape}: ${JSON.stringify([text.box, frame])}`);
      assert.deepEqual(result.diagnostics.filter((entry) => entry.code === 'text-overflow'), []);
    }
  });

  test('#1920: a card in the deck\'s own shape keeps its content inside the shape\'s text rectangle', () => {
    const share = (1 - Math.SQRT1_2) / 2, text = 'We ran the pilot for six weeks with three teams, and each team kept one shared workflow.';
    const inside = (inner, frame, message) => {
      const [x, y] = [share * frame.width, share * frame.height];
      assert.ok(inner.x >= frame.x + x - 1 && inner.y >= frame.y + y - 1 && inner.x + inner.width <= frame.x + frame.width - x + 1 && inner.y + inner.height <= frame.y + frame.height - y + 1, `${message}: ${JSON.stringify([inner, frame])}`);
    };
    const design = { card: { shape: 'ellipse' } };
    const own = composeSlide({ ...pair({ surface: { preset: 'card', shape: 'ellipse' }, text }), design: {} }), deck = composeSlide({ ...pair({ surface: 'card', text }), design });
    assert.deepEqual(leaf(deck, 'slides.0.blocks.0.text').box, leaf(own, 'slides.0.blocks.0.text').box, 'the same card, whichever place names the shape');
    inside(leaf(deck, 'slides.0.blocks.0.text').box, deck.blockSurfaces[0].box, 'surface card');
    const slides = {
      text: { blocks: [{ text }, { text }] },
      list: { blocks: [{ list: ['First pilot live', 'Ten teams trained'] }, { list: ['Old tool switched off'] }, { metric: { value: '40%', label: 'Less waiting' } }] },
      group: { blocks: [{ blocks: [{ text: 'Pilot' }, { list: ['First', 'Second'] }] }, { blocks: [{ text: 'Rollout' }, { list: ['Third', 'Fourth'] }] }] },
      chart: { chart: { type: 'column', data: { columns: ['Quarter', 'Sales'], rows: [['Q1', 3], ['Q2', 5]] } } },
      table: { table: { columns: ['Team', 'Start'], rows: [['North', 'March'], ['South', 'June']] } },
    };
    for (const [name, slide] of Object.entries(slides)) {
      const result = composeSlide({ title: 'Cards', ...slide, design: { ...design, surface: 'card' } }), items = result.items.filter((item) => item.path !== 'slides.0.title');
      assert.ok(items.length > 0);
      for (const item of items) {
        const frame = item.frameBox ?? result.blockSurfaces?.[item.blockSurface]?.box;
        assert.ok(frame, `${name}: on a card`);
        inside(item.box, frame, name);
      }
      assert.deepEqual(result.diagnostics.filter((entry) => entry.code === 'text-overflow'), [], name);
    }
    const box = composeSlide({ ...pair({ surface: { preset: 'card', shape: 'roundedRectangle' }, text }), design });
    assert.ok(near(leaf(box, 'slides.0.blocks.0.text').box.x - box.blockSurfaces[0].box.x, 24), 'a surface that writes a box keeps the box\'s inset');
  });

  test('#1920: a layout region of surface card takes the deck\'s card shape too', () => {
    const layout = { name: 'Panel', direction: 'column', regions: [{ name: 'title' }, { name: 'body', surface: 'card' }] };
    const result = composeSlide({ title: 'Region', blocks: [{ text: 'Start with one team.' }], design: { card: { shape: 'ellipse' } } }, { layout });
    const [{ box: frame }] = result.blockSurfaces, item = leaf(result, 'slides.0.blocks.0.text'), share = (1 - Math.SQRT1_2) / 2;
    assert.ok(item.box.x - frame.x >= share * frame.width && item.box.y - frame.y >= share * frame.height, JSON.stringify([item.box, frame]));
  });

  test('#1921: an emphasized block beside a card is drawn on the emphasis surface, with no card over it', () => {
    const result = composeSlide({ title: 'Emphasis', design: { surface: 'card' }, blocks: [{ text: 'Ship in March', surface: 'emphasis' }, { text: 'Two teams go live in March and the third in June.' }] });
    const item = leaf(result, 'slides.0.blocks.0.text'), other = leaf(result, 'slides.0.blocks.1.text'), surface = result.emphasis.box;
    assert.equal(item.frameBox, undefined);
    assert.equal(item.emphasis, true);
    assert.ok(near(surface.y, other.frameBox.y) && near(surface.height, other.frameBox.height), JSON.stringify([surface, other.frameBox]));
    assert.ok(near(item.box.y + item.box.height / 2, surface.y + surface.height / 2, 2), 'in the middle, as the text beside it');
    assert.ok(near(item.box.x - surface.x, other.box.x - other.frameBox.x, 4), 'inset as the card beside it');
  });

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

  test('padding per logical side, mirrored in a right-to-left deck, and 0 lets the content reach the edges', () => {
    const surface = { fill: 'light2', padding: { top: 8, bottom: 24, start: 40, end: 16 } };
    const sides = composeSlide(pair({ surface, text: 'Start with one team.' }));
    const [entry] = sides.blockSurfaces, item = leaf(sides, 'slides.0.blocks.0.text');
    assert.ok(near(item.box.x - entry.box.x, 40) && near(item.box.y - entry.box.y, 8));
    assert.ok(near(entry.box.x + entry.box.width - (item.box.x + item.box.width), 16));
    const rtl = composeSlide(pair({ surface, text: 'Start with one team.' }), { direction: 'rtl' });
    const [mirrored] = rtl.blockSurfaces, right = leaf(rtl, 'slides.0.blocks.0.text');
    assert.equal(rtl.direction, 'rtl');
    assert.ok(near(right.box.x - mirrored.box.x, 16) && near(mirrored.box.x + mirrored.box.width - (right.box.x + right.box.width), 40), 'start is the right side');
    const flush = composeSlide(pair({ surface: { fill: 'light2', padding: 0 }, text: 'Start with one team.' }));
    assert.deepEqual(leaf(flush, 'slides.0.blocks.0.text').box, flush.blockSurfaces[0].box);
  });

  test('a padding side left out keeps the surface\'s default inset (the card\'s), as CompositionPadding keeps the slide\'s', () => {
    const insets = (surface) => {
      // Without LH-48's growth: a lone card beside plain text hugs its grown text, and its inset follows its size.
      const result = composeSlide(pair({ surface, text: 'Start with one team.' }), { fill: false });
      const [entry] = result.blockSurfaces, box = leaf(result, 'slides.0.blocks.0.text').box;
      return { top: box.y - entry.box.y, start: box.x - entry.box.x, end: entry.box.x + entry.box.width - box.x - box.width };
    };
    const card = insets({ preset: 'card' }), top = insets({ preset: 'card', padding: { top: 8 } });
    assert.ok(card.start > 8, JSON.stringify(card));
    assert.ok(near(top.top, 8), JSON.stringify(top));
    assert.ok(near(top.start, card.start) && near(top.end, card.end), `the start and end sides keep the card's inset: ${JSON.stringify([top, card])}`);
    const start = insets({ fill: 'light2', padding: { start: 40 } }), plain = insets({ fill: 'light2' });
    assert.ok(near(start.start, 40) && near(start.end, plain.end) && near(start.top, plain.top), JSON.stringify([start, plain]));
  });

  test('surface "card" on one block draws the card, with its inset, as { preset: "card" } does; "none" removes it', () => {
    const own = composeSlide(pair({ surface: 'card', text: 'Start with one team.' }));
    const item = leaf(own, 'slides.0.blocks.0.text');
    assert.deepEqual(own.blockSurfaces.map((entry) => entry.path), ['slides.0.blocks.0'], 'the word is the card object (owner, 2026-12-19)');
    assert.deepEqual(own.blockSurfaces, composeSlide(pair({ surface: { preset: 'card' }, text: 'Start with one team.' })).blockSurfaces);
    assert.ok(item.box.x > item.frameBox.x && item.box.width < item.frameBox.width, 'the card inset is reserved');
    assert.equal(leaf(own, 'slides.0.blocks.1.text').frameBox, undefined, 'the other block has no card');
    // `none` is no surface here: no card, even where the design draws cards (the review's answer to question 1).
    const blocks = [{ text: 'Revenue grew.' }, { text: 'Margins held.' }, { text: 'Costs fell.' }];
    const carded = composeSlide({ title: 'Results', blocks: blocks.map((block, index) => (index === 0 ? { ...block, surface: 'none' } : block)), design: { surface: 'card' } });
    assert.deepEqual(carded.items.filter((item) => item.field === 'text').map((item) => [item.path, Boolean(item.frameBox)]), [['slides.0.blocks.0.text', false], ['slides.0.blocks.1.text', true], ['slides.0.blocks.2.text', true]]);
    // `card` in a deck with cards is the card object (and keeps the block out of the automatic rules).
    const same = composeSlide({ title: 'Results', blocks: blocks.map((block, index) => (index === 0 ? { ...block, surface: 'card' } : block)), design: { surface: 'card' } });
    assert.ok(same.items.filter((item) => item.field === 'text').every((item) => item.frameBox), 'every block is on a card');
    // FR-14 review M2 (owner, 2026-12-19): the bare card of a deck that draws cards is the design card itself, so it has no surface entry.
    assert.equal(same.blockSurfaces, undefined, 'the word draws the design card, not a card object');
  });

  test('"none" on a group or a region takes the cards from its blocks; "card" on a block there gives one back', () => {
    const design = { surface: 'card' };
    const group = composeSlide({ title: 'Results', design, blocks: [{ surface: 'none', blocks: [{ text: 'Revenue grew across every region this year.' }, { text: 'Margins held through the second half.' }] }, { text: 'Costs fell as the new process replaced the old one in every office.' }] });
    assert.deepEqual(group.items.filter((item) => item.field === 'text').map((item) => Boolean(item.frameBox)), [false, false, true]);
    const layout = { name: 'Panel', direction: 'column', regions: [{ name: 'title' }, { direction: 'row', regions: [{ name: 'body', size: 3, surface: 'none' }, { name: 'aside', size: 2 }] }] };
    const region = composeSlide({ title: 'Decide', design, blocks: [{ text: 'Keep the pilot running.' }, { text: 'Two weeks.', surface: 'card' }, { region: 'aside', text: 'Owner: operations.' }] }, { layout });
    assert.deepEqual(region.items.filter((item) => item.field === 'text').map((item) => [item.region, Boolean(item.frameBox)]), [['body', false], ['body', true], ['aside', true]]);
  });

  test('a preset in the object starts from the card and the other keys replace what they name', () => {
    const result = composeSlide(pair({ surface: { preset: 'card', shadow: 'soft' }, text: 'Start with one team.' }));
    const roles = resolveColorRoles({});
    assert.deepEqual(JSON.parse(JSON.stringify(result.blockSurfaces[0].surface)), { fill: roles.neutrals.card.hex, stroke: { color: roles.neutrals.cardBorder.hex, width: 1 }, shadow: 'soft' });
    const own = composeSlide(pair({ surface: { preset: 'card', fill: 'accent1' }, text: 'Start with one team.' }));
    assert.equal(own.blockSurfaces[0].surface.fill, 'accent1');
  });

  test('the object form of the card preset takes the slide\'s card colors, the ones the string form draws in', () => {
    // A dark scheme: its card neutrals are not the default scheme's.
    const dark = { ...SCHEME, dark1: '#011842', light1: '#FFFFFF' };
    const deck = { name: 'Cards', design: { colorScheme: dark, variant: 'dark1' }, slides: [pair({ surface: { preset: 'card', shadow: 'soft', padding: 24 }, text: 'Start with one team.' }, { surface: 'card', text: 'Keep the old process running.' })] };
    const context = resolveSlideContext(deck, 0);
    const roles = resolveColorRoles(dark, { variant: 'dark1' });
    assert.deepEqual(context.options.roles.neutrals, roles.neutrals, 'the slide context passes the neutrals to composition');
    const result = composeSlide(context.slide, { ...context.options, themeDesign: undefined });
    const card = roles.neutrals.card.hex, border = roles.neutrals.cardBorder.hex;
    assert.notEqual(card, resolveColorRoles({}, { appearance: 'dark' }).neutrals.card.hex, 'the deck\'s card is its own');
    assert.equal(result.blockSurfaces[0].surface.fill, card);
    assert.deepEqual(result.blockSurfaces[0].surface.stroke, { color: border, width: 1 });
    assert.equal(blockSurfaceColors(dark, roles, 'card').fill, card, 'the string form draws on the same card');
  });

  test('a block\'s own surface in a layout region of surface emphasis is not drawn, and composition says so', () => {
    const layout = { name: 'Panel', direction: 'column', regions: [{ name: 'title' }, { direction: 'row', regions: [{ name: 'body', size: 3, surface: 'emphasis' }, { name: 'aside', size: 2 }] }] };
    const result = composeSlide({ title: 'Decide', blocks: [{ region: 'body', text: 'Keep the pilot running.', surface: { fill: 'light2' } }, { region: 'body', text: 'Two weeks.', surface: 'none' }, { region: 'aside', text: 'Owner: operations.' }] }, { layout });
    assert.deepEqual(result.blockSurfaces.map((entry) => [entry.path, entry.surface]), [['slides.0.regions.body', 'emphasis']], 'only the region\'s surface is drawn');
    assert.equal(leaf(result, 'slides.0.blocks.0.text').blockSurface, 0, 'the block is drawn on the region\'s surface');
    assert.deepEqual(result.diagnostics.filter((entry) => entry.code === 'surface-ignored').map((entry) => entry.path), ['slides.0.blocks.0.surface'], '\'none\' asks for nothing and is not reported');
  });

  test('a surface on another surface records it (parent), and a translucent one is read over it', () => {
    const result = composeSlide(pair({ surface: { fill: 'dark1' }, blocks: [{ text: 'Pilot', surface: { fill: 'light1', opacity: 0.1 } }, { text: 'Rule', surface: { stroke: { color: 'accent1', width: 2 } } }] }));
    assert.deepEqual(result.blockSurfaces.map((entry) => entry.parent), [undefined, 0, 0]);
    const layers = blockSurfaceLayers(SCHEME, resolveColorRoles(SCHEME), result.blockSurfaces);
    assert.equal(layers[0].behind, '#FFFFFF');
    assert.equal(layers[1].behind, layers[0].on.fill, 'the faint tile lies on the group\'s fill');
    assert.equal(layers[1].on.fill, '#313131', 'a tenth of white over the group\'s #1A1A1A, not over the white slide');
    assert.ok(colorContrast(layers[1].on.roles.text, layers[1].on.fill) >= 4.5, 'and its text is light');
    assert.deepEqual(layers[2].on, layers[0].on, 'a surface with no fill keeps the colors of the surface it lies on');
    assert.deepEqual(layers[2].backdrop, layers[0].backdrop);
  });

  test('a layout region of surface emphasis is the slide\'s one emphasis surface', () => {
    const layout = { name: 'Panel', direction: 'column', regions: [{ name: 'title' }, { direction: 'row', regions: [{ name: 'body', size: 3, surface: 'emphasis' }, { name: 'aside', size: 2, surface: 'emphasis' }] }] };
    const result = composeSlide({ title: 'Decide', blocks: [{ text: 'Keep the pilot running.', surface: 'emphasis' }, { region: 'aside', text: 'Owner: operations.' }] }, { layout });
    assert.deepEqual(result.blockSurfaces.map((entry) => [entry.path, entry.surface]), [['slides.0.regions.body', 'emphasis']]);
    assert.deepEqual(result.diagnostics.filter((entry) => entry.code === 'emphasis-ignored').map((entry) => entry.path), ['slides.0.blocks.0', 'slides.0.regions.aside']);
    assert.equal(result.emphasis, undefined, 'the block is not drawn on a second emphasis surface');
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
    const picture = composeSlide(pair({ surface: { image: { src: 'https://example.com/field.png', overlay: { color: 'dark1', opacity: 0.6 } } }, text: 'North office' }));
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
  test('a translucent fill is read blended over the slide, not as opaque', () => {
    const faint = blockSurfaceColors(SCHEME, roles, { fill: 'dark1', opacity: 0.08 });
    assert.ok(colorContrast(faint.roles.text, '#FFFFFF') >= 4.5, 'a nearly white tile keeps dark text');
    assert.ok(colorContrast(faint.fill, '#FFFFFF') < 1.3, faint.fill);
    const alpha = blockSurfaceColors(SCHEME, roles, { fill: '#1A1A1A14' });
    assert.equal(alpha.fill, faint.fill, 'an alpha byte blends as opacity does');
  });
  test('a picture is measured on its scrim over white and over black, a gradient on every stop', () => {
    const weak = blockSurfaceColors(SCHEME, roles, { image: { src: 'https://example.com/field.png', overlay: { color: 'dark1', opacity: 0.2 } } });
    assert.ok(colorContrast(weak.fill, weak.roles.text) < 4.5, 'no text color reads on both worst cases of a weak scrim');
    const strong = blockSurfaceColors(SCHEME, roles, { image: { src: 'https://example.com/field.png', overlay: { color: 'dark1', opacity: 0.8 } } });
    assert.ok(colorContrast(strong.fill, strong.roles.text) >= 4.5);
    const under = blockSurfaceColors(SCHEME, roles, { image: 'https://example.com/field.png', fill: 'dark1' });
    assert.ok(colorContrast(under.roles.text, SCHEME.dark1) >= 4.5, 'without a whole-frame scrim, the text colors come from the fill');
    const dark = resolveColorRoles(SCHEME, { variant: 'dark1' });
    const contained = blockSurfaceColors(SCHEME, dark, { image: { src: 'https://example.com/field.png', fit: 'contain' }, fill: 'light2' });
    assert.ok(colorContrast(contained.roles.text, SCHEME.light2) >= 4.5, 'a contained picture on a light fill on a dark slide gets dark text, not the slide\'s white');
    assert.equal(blockSurfaceColors(SCHEME, roles, { image: 'https://example.com/field.png' }), undefined, 'no scrim and no fill: the slide\'s colors');
    const gradient = blockSurfaceColors(SCHEME, roles, { fill: { gradient: { stops: [{ color: 'dark1', position: 0 }, { color: 'dark2', position: 1 }] } } });
    assert.ok(colorContrast(gradient.roles.text, SCHEME.dark1) >= 4.5 && colorContrast(gradient.roles.text, SCHEME.dark2) >= 4.5);
  });
  test('a surface with no fill, variant or picture leaves the slide\'s colors', () => {
    assert.equal(blockSurfaceColors(SCHEME, roles, { stroke: { color: 'accent1', width: 2 } }), undefined);
    assert.equal(blockSurfaceColors(SCHEME, roles, { fill: 'none' }), undefined);
  });
});

describe('contrast check', () => {
  const deck = (surface, color) => ({ name: 'Contrast', design: { colorScheme: SCHEME, background: '#FFFFFF' }, slides: [pair({ ...(surface ? { surface } : {}), text: [{ text: 'Start with one team.', color }] })] });
  const contrast = (document) => validate(document, { only: ['accessibility'] }).findings.filter((finding) => finding.ruleId === 'opf/text-contrast');
  test('light text on a dark surface passes, though it would fail on the light slide', () => {
    assert.ok(contrast(deck(undefined, 'light1')).length > 0, 'white text on the white slide is reported');
    assert.deepEqual(contrast(deck({ fill: 'dark1' }, 'light1')), []);
  });
  test('dark text on a dark surface is reported, though it would pass on the light slide', () => {
    assert.deepEqual(contrast(deck(undefined, 'dark2')), []);
    assert.ok(contrast(deck({ fill: 'dark1' }, 'dark2')).length > 0);
  });
  test('light text on a faint dark tile is reported: the fill is blended, not read as opaque', () => {
    assert.ok(contrast(deck({ fill: 'dark1', opacity: 0.08 }, 'light1')).length > 0);
    assert.deepEqual(contrast(deck({ fill: 'dark1', opacity: 0.08 }, 'dark1')), []);
  });
  test('a weak scrim fails at its worst case; a picture without a whole-frame scrim is measured on its fill only where the fill shows (contain)', () => {
    assert.ok(contrast(deck({ image: { src: 'https://example.com/field.png', overlay: { color: 'dark1', opacity: 0.2 } } }, 'light1')).length > 0);
    assert.deepEqual(contrast(deck({ image: { src: 'https://example.com/field.png', overlay: { color: 'dark1', opacity: 0.85 } } }, 'light1')), []);
    assert.deepEqual(contrast(deck({ image: 'https://example.com/field.png', fill: 'light1' }, 'light1')), [], 'the fill a covering picture hides is not measured');
    assert.ok(contrast(deck({ image: { src: 'https://example.com/field.png', fit: 'contain' }, fill: 'light2' }, 'light1')).length > 0, 'white text on the light fill around a contained picture is reported');
    assert.deepEqual(contrast(deck({ image: { src: 'https://example.com/field.png', fit: 'contain' }, fill: 'light2' }, 'dark1')), []);
    // The drawn colors (no color written): the slide is dark, the contained picture's fill light; its text is dark and passes.
    const darkSlide = { name: 'Contain', design: { colorScheme: SCHEME, variant: 'dark1' }, slides: [pair({ surface: { image: { src: 'https://example.com/field.png', fit: 'contain' }, fill: 'light2' }, text: 'Contain' })] };
    assert.deepEqual(contrast(darkSlide), []);
  });
  test('text on a faint tile in a dark group is measured over the group, not over the slide', () => {
    const nested = (color) => ({ ...deck(undefined, color), slides: [pair({ surface: { fill: 'dark1' }, blocks: [{ text: [{ text: 'Start with one team.', color }], surface: { fill: 'light1', opacity: 0.1 } }] })] });
    assert.ok(contrast(nested('dark1')).length > 0, 'dark text on the nearly dark tile');
    assert.deepEqual(contrast(nested('light1')), []);
  });
  test('a dark variant on the card preset fills the card with the variant (owner, 2026-12-19); a light fill written with it is reported', () => {
    const tile = (variant, fill) => ({ ...deck(undefined), slides: [pair({ surface: { preset: 'card', ...(variant ? { variant } : {}), ...(fill ? { fill } : {}) }, text: 'Start with one team.' })] });
    assert.deepEqual(contrast(tile()), []);
    assert.deepEqual(contrast(tile('dark1')), []);
    assert.ok(contrast(tile('dark1', 'light1')).length > 0);
  });
  test('text on a gradient is measured on every stop, and not at all when a stop does not resolve', () => {
    const gradient = (second) => ({ fill: { gradient: { stops: [{ color: 'dark1', position: 0 }, { color: second, position: 1 }] } } });
    assert.ok(contrast(deck(gradient('light2'), 'light1')).length > 0, 'light text on the light stop');
    assert.deepEqual(contrast(deck(gradient('dark2'), 'light1')), []);
    assert.deepEqual(contrast(deck(gradient('var:missing'), 'light1')), []);
  });
  test('chart colors on a surface are judged against its fill', () => {
    const chart = { type: 'bar', data: { columns: ['Region', 'Sales'], rows: [['North', 4], ['South', 6]] }, colors: ['dark2'] };
    const colors = (surface) => validate({ name: 'Chart', design: { colorScheme: SCHEME, background: '#FFFFFF' }, slides: [pair({ ...(surface ? { surface } : {}), chart })] }, { only: ['accessibility'] }).findings.filter((finding) => finding.ruleId === 'opf/chart-color-contrast');
    assert.deepEqual(colors(undefined), [], 'dark2 stands off the white slide');
    assert.ok(colors({ fill: 'dark1' }).length > 0, 'dark2 on a dark1 surface is reported');
  });
});

describe('surfaces that are not drawn are reported', () => {
  const findings = (blocks) => validate({ name: 'Ignored', slides: [{ title: 'Plan', blocks }] }, { only: ['format'] }).findings.filter((finding) => ['opf/surface-ignored', 'opf/shape-adjust-unknown', 'opf/shape-adjust-range'].includes(finding.ruleId)).map((finding) => [finding.ruleId, finding.path]);
  test('on a shape block, a placed block, inside the emphasis surface, and an opacity with no fill', () => {
    assert.deepEqual(findings([{ shape: 'ellipse', text: 'One', surface: { fill: 'light2' } }]), [['opf/surface-ignored', '/slides/0/blocks/0/surface']]);
    assert.deepEqual(findings([{ text: 'Harbor' }, { image: { src: 'https://example.com/harbor.png', placement: { edge: 'start' } }, surface: 'card' }]), [['opf/surface-ignored', '/slides/0/blocks/1/surface']]);
    assert.deepEqual(findings([{ surface: 'emphasis', blocks: [{ text: 'Pilot', surface: { fill: 'light2' } }, { text: 'Two weeks.' }] }]), [['opf/surface-ignored', '/slides/0/blocks/0/blocks/0/surface']]);
    assert.deepEqual(findings([{ text: 'Harbor', surface: { image: 'https://example.com/harbor.png', opacity: 0.5 } }]), [['opf/surface-ignored', '/slides/0/blocks/0/surface/opacity']]);
    assert.deepEqual(findings([{ text: 'Harbor', surface: { variant: 'accent1', opacity: 0.5 } }, { text: 'None', surface: 'none', shape: 'rectangle' }]), [], 'an opacity with a variant applies; none on a shape asks for nothing');
    assert.deepEqual(findings([{ text: 'Harbor', surface: { fill: 'none', variant: 'accent1', opacity: 0.5 } }]), [['opf/surface-ignored', '/slides/0/blocks/0/surface/opacity']], 'fill none paints nothing, variant or not');
    assert.deepEqual(findings([{ surface: 'emphasis', blocks: [{ text: 'Pilot', surface: 'none' }, { text: 'Two weeks.' }] }]), [], 'none inside the emphasis surface asks for nothing');
  });
  test('a surface\'s adjust values are checked against its shape (roundRect by default)', () => {
    assert.deepEqual(findings([{ text: 'One', surface: { fill: 'light2', shape: { name: 'roundedRectangle', adjust: { adj: 0.9 } } } }]), [['opf/shape-adjust-range', '/slides/0/blocks/0/surface/shape/adjust/adj']]);
    assert.deepEqual(findings([{ text: 'One', surface: { fill: 'light2', shape: { name: 'rectangle', adjust: { adj: 0.1 } } } }]), [['opf/shape-adjust-unknown', '/slides/0/blocks/0/surface/shape/adjust/adj']]);
  });
});

describe('a card corner is checked against the card\'s resolved shape (#1763)', () => {
  const block = (surface = 'card') => ({ text: 'Harbor', surface });
  const findings = (document, options = {}) => validate({ name: 'Corner', slides: [{ title: 'Plan', blocks: [block()] }], ...document }, { only: ['format'], ...options }).findings.map((finding) => [finding.ruleId, finding.path]);
  const ellipse = { design: { card: { shape: 'ellipse' } } };
  test('a radius under another level\'s shape changes nothing and is reported once, where it is written', () => {
    assert.deepEqual(findings({ ...ellipse, slides: [{ title: 'Plan', design: { card: { radius: 12 } }, blocks: [block()] }] }), [['opf/surface-ignored', '/slides/0/design/card/radius']]);
    assert.deepEqual(findings({ ...ellipse, slides: [{ title: 'Plan', blocks: [block({ preset: 'card', radius: 12 })] }] }), [['opf/surface-ignored', '/slides/0/blocks/0/surface/radius']]);
    const theme = { name: 'Oval', colorScheme: 'office', fontScheme: 'office', design: { card: { shape: 'ellipse' } } };
    const slide = { title: 'Plan', blocks: [block()] };
    assert.deepEqual(findings({ catalogs: { custom: { themes: { oval: theme } } }, design: { theme: 'custom:oval', card: { radius: 12 } }, slides: [slide, slide] }).filter(([rule]) => rule === 'opf/surface-ignored'), [['opf/surface-ignored', '/design/card/radius']]);
  });
  test('the finding names the shape and the level that set it', () => {
    const [finding] = validate({ name: 'Corner', ...ellipse, slides: [{ title: 'Plan', design: { card: { radius: 12 } }, blocks: [block()] }] }, { only: ['format'] }).findings;
    assert.match(finding.message, /ellipse \(set by the deck's design\.card\)/);
  });
  test('an adjust value is checked against the shape it is written with, whatever another level set', () => {
    assert.deepEqual(findings({ ...ellipse, slides: [{ title: 'Plan', design: { card: { shape: { name: 'roundedRectangle', adjust: { adj: 0.1 } } } }, blocks: [block()] }] }), []);
    assert.deepEqual(findings({ slides: [{ title: 'Plan', blocks: [block({ preset: 'card', shape: { name: 'roundedRectangle', adjust: { adj: 0.9 } } })] }] }), [['opf/shape-adjust-range', '/slides/0/blocks/0/surface/shape/adjust/adj']]);
  });
  test('a corner that is drawn, or that a nearer level replaces, is not reported', () => {
    assert.deepEqual(findings({ design: { card: { radius: 12 } } }), []);
    assert.deepEqual(findings({ design: { card: { radius: 12 } }, slides: [{ title: 'Plan', design: { card: { shape: 'ellipse' } }, blocks: [block()] }] }), []);
    assert.deepEqual(findings({ ...ellipse, slides: [{ title: 'Plan', design: { card: { shape: 'roundedRectangle', radius: 12 } }, blocks: [block()] }] }), []);
    assert.deepEqual(findings({ ...ellipse, slides: [{ title: 'Plan', blocks: [block({ preset: 'card', shape: 'roundedRectangle', radius: 12 }), block({ fill: 'light2', radius: 12 })] }] }), []);
  });
});

describe('fix: emphasis and design.contentBox became surface', () => {
  const rewrite = (document) => fix(document).document;
  test('emphasis: true is surface "emphasis"; false is "none" in a deck without cards and "card" in a deck with cards', () => {
    const blocks = [{ text: 'Revenue grew.' }, { text: 'Margins held.', emphasis: true }, { text: 'Costs fell.', emphasis: false }];
    const plain = rewrite({ name: 'Plain', slides: [{ title: 'Results', blocks }] });
    assert.deepEqual(plain.slides[0].blocks.map((block) => block.surface), [undefined, 'emphasis', 'none']);
    assert.ok(plain.slides[0].blocks.every((block) => !('emphasis' in block)));
    const carded = rewrite({ name: 'Cards', design: { contentBox: true }, slides: [{ title: 'Results', blocks }] });
    assert.equal(carded.design.surface, 'card');
    assert.equal('contentBox' in carded.design, false);
    assert.deepEqual(carded.slides[0].blocks.map((block) => block.surface), [undefined, 'emphasis', 'card']);
    const slideOff = rewrite({ name: 'Cards', design: { contentBox: true }, slides: [{ title: 'Results', design: { contentBox: false }, blocks }] });
    assert.equal(slideOff.slides[0].design.surface, 'none');
    assert.equal(slideOff.slides[0].blocks[2].surface, 'none', 'the slide draws no cards');
  });
  test('the design of an embedded theme or layout record decides, and their own design keys are rewritten', () => {
    const blocks = [{ text: 'Revenue grew.' }, { text: 'Costs fell.', emphasis: false }];
    const theme = rewrite({ name: 'Theme', design: { theme: 'custom:brand' }, catalogs: { custom: { themes: { brand: { name: 'Brand', design: { contentBox: true } } } } }, slides: [{ title: 'Results', blocks }] });
    assert.deepEqual(theme.catalogs.custom.themes.brand.design, { surface: 'card' });
    assert.equal(theme.slides[0].blocks[1].surface, 'card');
    const layout = { name: 'Panel', direction: 'row', design: { contentBox: true }, regions: [{ name: 'body' }] };
    const laid = rewrite({ name: 'Layout', catalogs: { custom: { layouts: { panel: layout } } }, slides: [{ title: 'Results', layout: 'custom:panel', blocks }] });
    assert.deepEqual(laid.catalogs.custom.layouts.panel.design, { surface: 'card' });
    assert.equal(laid.slides[0].blocks[1].surface, 'card');
  });
  test('with both keys, or an old value that is not a boolean, fix rewrites nothing and says why', () => {
    const both = fix({ name: 'Both', slides: [{ title: 'Results', blocks: [{ text: 'Costs fell.', emphasis: true, surface: 'card' }] }] });
    assert.deepEqual(both.document.slides[0].blocks[0], { text: 'Costs fell.', emphasis: true, surface: 'card' });
    assert.ok(both.findings.some((finding) => finding.path === '/slides/0/blocks/0/emphasis' && /has both/.test(finding.message)));
    const odd = fix({ name: 'Odd', slides: [{ title: 'Results', blocks: [{ text: 'Costs fell.', emphasis: 'yes' }] }] });
    assert.equal(odd.document.slides[0].blocks[0].emphasis, 'yes');
    assert.ok(odd.findings.some((finding) => finding.path === '/slides/0/blocks/0/emphasis' && /no new form/.test(finding.help ?? '')));
  });
  test('the importer path (renameRecordKeys) maps the values too', () => {
    const deck = { name: 'Old', design: { contentBox: true }, slides: [{ title: 'Results', blocks: [{ text: 'A', emphasis: true }, { text: 'B', emphasis: false }] }] };
    const renamed = renameRecordKeys(deck);
    assert.deepEqual(renamed.design, { surface: 'card' });
    assert.deepEqual(renamed.slides[0].blocks.map((block) => block.surface), ['emphasis', 'card']);
    assert.equal(renameRecordKeys({ name: 'Plain', slides: [{ title: 'R', blocks: [{ text: 'B', emphasis: false }] }] }).slides[0].blocks[0].surface, 'none');
    assert.deepEqual(deck.slides[0].blocks[1], { text: 'B', emphasis: false }, 'the input is not mutated');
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
        { surface: { fill: 'light2', stroke: { color: 'accent1', width: 2 }, padding: { top: 16, bottom: 16, start: 20, end: 20 } }, blocks: [{ text: 'Shadow' }, { text: 'Two weeks beside the old process.' }] },
        { surface: 'emphasis', text: 'Slice' },
        { surface: 'none', text: 'Switch' },
      ] },
      { title: 'Tile', blocks: [{ surface: { variant: 'accent1', image: { src: 'https://example.com/field.png', overlay: { color: 'dark1', opacity: 0.6 } } }, metric: { value: '38%', label: 'Fewer handoffs' } }] },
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
