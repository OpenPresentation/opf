// FR-14 (owner, 2026-12-19, round 3): the word `"card"` and `{ "preset": "card" }` draw one card, by one rule: a group gets one card (also
// every authored group of a slide that draws cards, its short first line an eyebrow, a row of blocks a card each); a lone block that fills little of its cell gets a
// card that hugs its grown text; a row of tiles keeps equal, full-height cards. A card with a `variant` and no `fill` of its own is filled
// with the variant's background, so its text reads; a fill the author writes still wins.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { blockSurfaceColors, colorContrast, composeSlide, resolveColorRoles } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const round = (box) => box && [box.x, box.y, box.width, box.height].map(Math.round).join(',');
const group = (surface, head = 'Pickup', body = 'A driver collects the order within two hours.') => ({ ...(surface !== undefined ? { surface } : {}), blocks: [{ text: head }, { text: body }] });
const slide = (blocks, design, mode = 'row') => ({ title: 'How a parcel moves', ...(design ? { design } : {}), ...(mode ? { composition: { mode } } : {}), blocks });
/** The cards of a composition: each surface's box, and each card frame no surface draws. */
const cards = (result) => [...new Set([...(result.blockSurfaces ?? []).map((entry) => round(entry.box)), ...result.items.filter((item) => item.frameBox && item.blockSurface === undefined).map((item) => round(item.frameBox))])];
const drawing = (result) => ({ cards: cards(result), items: result.items.filter((item) => item.path.includes('.blocks.')).map((item) => [item.path, round(item.box), item.text?.fontSize, Boolean(item.eyebrow)]) });

describe('the word and the object draw one card', () => {
  test('on groups and on blocks, in a plain deck and in a deck with cards', () => {
    for (const design of [undefined, { surface: 'card' }]) {
      const groups = (surface) => composeSlide(slide([group(surface), group(surface, 'Sorting', 'Parcels are scanned and routed overnight.')], design));
      assert.deepEqual(drawing(groups('card')), drawing(groups({ preset: 'card' })), `groups, ${JSON.stringify(design)}`);
      const blocks = (surface) => composeSlide(slide([{ surface, text: 'Revenue grew nine percent.' }, { surface, text: 'Margins held at thirty-one percent.' }], design));
      assert.deepEqual(drawing(blocks('card')), drawing(blocks({ preset: 'card' })), `blocks, ${JSON.stringify(design)}`);
    }
  });

  test('a group gets one card in a deck with cards, with or without the key', () => {
    for (const surface of [undefined, 'card', { preset: 'card' }]) {
      const result = composeSlide(slide([group(surface), group(surface, 'Overnight sorting and routing', 'Parcels are scanned and routed overnight.')], { surface: 'card' }));
      assert.equal(cards(result).length, 2, `${JSON.stringify(surface)}: two cards, one per group: ${JSON.stringify(cards(result))}`);
      const texts = result.items.filter((item) => item.field === 'text');
      assert.equal(texts.length, 4, 'every heading is a block of its group');
      // FR-14 q6: a short first line is the card's eyebrow; a longer one stays a heading.
      assert.deepEqual(texts.filter((item) => item.eyebrow).map((item) => item.path), ['slides.0.blocks.0.blocks.0.text'], `${JSON.stringify(surface)}: the short heading is an eyebrow, the four-word one stays a heading`);
      const [first, second] = [0, 1].map((index) => texts.filter((item) => item.path.startsWith(`slides.0.blocks.${index}.`)));
      for (const members of [second]) {
        const frames = new Set(members.map((item) => item.blockSurface ?? round(item.frameBox)));
        assert.equal(frames.size, 1, 'the blocks of a group share its card');
        assert.ok(members[0].text.fontSize === members[1].text.fontSize, 'its heading is a heading of the group, at its size');
      }
    }
  });

  test('a lone block that fills little of its cell gets a card that hugs its grown text', () => {
    const note = 'Deliveries to the coast take one day longer until the new depot opens.';
    for (const surface of ['card', { preset: 'card' }]) {
      const result = composeSlide({ title: 'Why the route changed', blocks: [{ surface, text: note }] });
      const [box] = result.blockSurfaces.map((entry) => entry.box), item = result.items.find((entry) => entry.field === 'text');
      assert.ok(box.height < 0.5 * 515, `${JSON.stringify(surface)}: the card hugs the text: ${round(box)}`);
      assert.ok(Math.abs(box.y + box.height / 2 - (147 + 515 / 2)) < 12, `${JSON.stringify(surface)}: in the middle of the body: ${round(box)}`);
      assert.ok(item.text.fontSize > 37, `${JSON.stringify(surface)}: the text grew: ${item.text.fontSize}`);
    }
    // Beside a plain paragraph too: the note's card hugs it in the middle of its cell, and the paragraph keeps its size.
    const lead = 'The north depot closed in March, so every parcel for the coast now starts forty kilometers farther inland.';
    const beside = (surface) => composeSlide(slide([{ text: lead }, { surface, text: note }]));
    for (const surface of ['card', { preset: 'card' }]) {
      const result = beside(surface), [box] = result.blockSurfaces.map((entry) => entry.box);
      assert.ok(box.height < 0.6 * 515, `${JSON.stringify(surface)} beside a paragraph: the card hugs: ${round(box)}`);
      assert.ok(Math.abs(box.y + box.height / 2 - (147 + 515 / 2)) < 12, `${JSON.stringify(surface)} beside a paragraph: centered: ${round(box)}`);
    }
    assert.deepEqual(drawing(beside('card')), drawing(beside({ preset: 'card' })));
  });

  test('a row of tiles keeps equal, full-height cards, whichever form each tile writes', () => {
    const tile = (surface, value, label) => ({ surface, metric: { value, label } });
    for (const forms of [['card', 'card', 'card'], [{ preset: 'card' }, { preset: 'card' }, 'card'], [{ preset: 'card' }, { preset: 'card' }, { preset: 'card' }]]) {
      const result = composeSlide(slide([tile(forms[0], '42', 'Depots'), tile(forms[1], '9%', 'Growth'), tile(forms[2], '31%', 'Margin')]));
      const boxes = result.blockSurfaces.map((entry) => entry.box);
      assert.equal(boxes.length, 3, JSON.stringify(forms));
      assert.equal(new Set(boxes.map((box) => `${Math.round(box.y)},${Math.round(box.height)}`)).size, 1, `${JSON.stringify(forms)}: one top and height: ${boxes.map(round)}`);
      assert.ok(boxes[0].height > 0.8 * 515, `${JSON.stringify(forms)}: full height: ${round(boxes[0])}`);
    }
  });
});

describe('what the review found (FR-14 round 3)', () => {
  const first = 'Parcels are scanned and routed overnight to the right depot.', second = 'A driver collects the order within two hours of the call.';

  test('a container group in a deck with cards is one card, and its blocks stack (M4, D1, D3)', () => {
    const container = (surface) => ({ ...(surface !== undefined ? { surface } : {}), composition: { mode: 'row' }, blocks: [{ text: first }, { text: second }] });
    for (const surface of [undefined, 'card']) {
      const result = composeSlide(slide([container(surface), { text: 'A closing line.' }], { surface: 'card' }, 'column'));
      // FR-14 q5: a row of two blocks is a card each (no strip); on `surface: card` it stays the one card of its group.
      assert.equal(cards(result).length, surface === undefined ? 3 : 2, `${JSON.stringify(surface)}: the row's cards and the closing line's: ${cards(result)}`);
    }
    // A group that writes no arrangement stacks its blocks on its card, whatever the text, so the cards of a slide hold their contents alike.
    const long = 'Body copy of the group that runs a little longer than one line of its card.';
    const columns = (surface) => composeSlide({ title: 'T', design: { surface: 'card' }, layout: 'three-column', blocks: [['first', 'Plan', long], ['second', 'Run', 'Scan.'], ['third', 'Review', long]].map(([region, head, body]) => ({ region, ...(surface !== undefined ? { surface } : {}), blocks: [{ text: head }, { text: body }] })) });
    for (const surface of [undefined, 'card']) {
      const texts = columns(surface).items.filter((item) => item.field === 'text');
      assert.equal(texts.length, 6);
      for (const index of [0, 1, 2]) assert.ok(texts[2 * index + 1].box.y >= texts[2 * index].box.y + texts[2 * index].box.height - 1, `${JSON.stringify(surface)}: card ${index} stacks its two texts`);
    }
  });

  test('a surface of any kind beside a paragraph is the lone block (M1, M4)', () => {
    const lead = 'The north depot closed in March, so every parcel for the coast now starts forty kilometers farther inland.';
    for (const surface of [{ fill: 'light2' }, { variant: 'accent1' }]) {
      const result = composeSlide(slide([{ text: lead }, { surface, text: 'Coast deliveries take a day longer.' }]));
      const [box] = result.blockSurfaces.map((entry) => entry.box);
      assert.ok(box.height < 0.7 * 515, `${JSON.stringify(surface)}: the surface hugs the note: ${round(box)}`);
    }
  });

  test('the same two blocks inside a group are not lone (M4)', () => {
    const lead = 'The north depot closed in March, so every parcel for the coast now starts forty kilometers farther inland.';
    const result = composeSlide(slide([{ composition: { mode: 'row' }, blocks: [{ text: lead }, { surface: 'card', text: 'Coast deliveries take a day longer.' }] }]));
    const [box] = result.blockSurfaces.map((entry) => entry.box);
    assert.ok(box.height > 0.8 * 515, `full height inside a group: ${round(box)}`);
  });

  test('a keyed block beside an unkeyed one in a deck with cards lines up with it (M2, M4)', () => {
    // Both texts stand at the card's one inset and in the middle of their cards, at the size two unkeyed blocks have.
    const plain = composeSlide(slide([{ text: first }, { text: second }], { surface: 'card' })).items.filter((item) => item.field === 'text');
    for (const surface of ['card', { preset: 'card' }]) {
      const result = composeSlide(slide([{ surface, text: first }, { text: second }], { surface: 'card' }));
      const texts = result.items.filter((item) => item.field === 'text');
      texts.forEach((item, index) => {
        assert.equal(Math.round(item.box.x), Math.round(plain[index].box.x), JSON.stringify(surface));
        assert.equal(Math.round(item.box.width), Math.round(plain[index].box.width));
        assert.equal(item.text.lines.length, plain[index].text.lines.length);
        assert.ok(Math.abs(item.box.y - plain[index].box.y) < 6, `${item.box.y} against ${plain[index].box.y}`);
      });
      assert.deepEqual(texts.map((item) => item.text.fontSize), plain.map((item) => item.text.fontSize));
      assert.deepEqual(texts.map((item) => round(item.frameBox)), ['58,147,570,515', '652,147,570,515']);
    }
  });
});

describe('a variant colors its card', () => {
  const SCHEME = { dark1: '#1A1A1A', light1: '#FFFFFF', dark2: '#2E3440', light2: '#EEF1F5', accent1: '#1F5FA8', accent2: '#C2410C', accent3: '#15803D', accent4: '#7C3AED', accent5: '#0E7490', accent6: '#B45309', hyperlink: '#1F5FA8', followedHyperlink: '#7C3AED' };
  const roles = resolveColorRoles(SCHEME);
  const deck = (surface) => ({ name: 'Plans', design: { colorScheme: SCHEME }, slides: [slide([{ surface: 'card', blocks: [{ metric: { value: '$19', label: 'Starter' } }] }, { surface, blocks: [{ metric: { value: '$49', label: 'Team' } }, { text: 'Three depots, same-day pickup.' }] }])] });
  const contrast = (document) => validate(document, { only: ['accessibility'] }).findings.filter((finding) => finding.ruleId === 'opf/text-contrast');

  test('with no fill of its own, the card is filled with the variant\'s background and its text reads at 4.5:1', () => {
    const on = blockSurfaceColors(SCHEME, roles, { preset: 'card', variant: 'accent1' });
    assert.equal(on.fill.toUpperCase(), SCHEME.accent1);
    assert.ok(colorContrast(on.roles.text, on.fill) >= 4.5, `${on.roles.text} on ${on.fill}`);
    assert.deepEqual(contrast(deck({ preset: 'card', variant: 'accent1' })), []);
    const result = composeSlide(deck({ preset: 'card', variant: 'accent1' }).slides[0], { presentation: deck({ preset: 'card', variant: 'accent1' }) });
    const frame = result.blockSurfaces.find((entry) => entry.path === 'slides.0.blocks.1').items.find((item) => item.field === 'shape');
    assert.equal(frame.payload.fill, 'accent1', 'the frame is drawn in the variant\'s background');
    assert.ok(frame.payload.stroke && frame.payload.stroke !== 'none', 'and keeps the card\'s border');
  });

  test('a fill the author writes wins', () => {
    const on = blockSurfaceColors(SCHEME, roles, { preset: 'card', variant: 'accent1', fill: 'light2' });
    assert.equal(on.fill.toUpperCase(), SCHEME.light2);
    const result = composeSlide(deck({ preset: 'card', variant: 'dark1', fill: 'accent2' }).slides[0]);
    assert.equal(result.blockSurfaces.find((entry) => entry.path === 'slides.0.blocks.1').items.find((item) => item.field === 'shape').payload.fill, 'accent2');
  });
});
