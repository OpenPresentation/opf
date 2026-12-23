// FR-14 (row alignment, the owner's decisions of 2026-12-19): cards in a row are equal height and packed at the top, and a row of cards
// that hold the same kinds of blocks in the same order shares its lines by default (the icon or number, the heading and the first body
// line each on one line across the row), at the type size the cards have without the shared lines: a long heading wraps and leaves its
// hole. A mixed row packs each card at its top; `composition.tracks: "none"` turns the shared lines off and `"shared"` still forces them on
// any row. A card that holds a picture stacks its blocks from the top. A card the author places (its own anchor) or sizes hugs its content.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAAAJRU5ErkJggg==';
const presentation = { assets: { photo: png } };
const compose = (slide, options = {}) => composeSlide(slide, { presentation, ...options });
const item = (result, path) => result.items.find((entry) => entry.path === path);
const near = (a, b, tolerance = 1) => Math.abs(a - b) <= tolerance;
const bottom = (box) => box.y + box.height;
const heading = (text) => ({ text: [{ text, bold: true }] });
const card = (...blocks) => ({ surface: 'card', blocks });
const textCards = [
  card(heading('Harbor'), { text: 'Opens at seven. Two nurses cover the desk until the day shift arrives, and the lab courier comes at nine.' }),
  card(heading('Mill Road and the east annex by the river'), { text: 'Opens at eight.' }),
  card(heading('Station'), { text: 'Opens at eight. The pharmacy window stays open until six.' }),
];
const row = (blocks, extra = {}) => ({ title: 'Three clinics', composition: { mode: 'row', ...extra }, blocks });
const at = (result, card, block, field = 'text') => item(result, `slides.0.blocks.${card}.blocks.${block}.${field}`);
// The card a group of `surface: card` is drawn on: the frame its blocks share.
const cardOf = (result, index) => result.items.find((entry) => entry.path.startsWith(`slides.0.blocks.${index}.`) && entry.frameBox)?.frameBox;
const sizes = (result) => result.items.filter((entry) => entry.text && entry.field !== 'title').map((entry) => `${entry.path}=${entry.text.fontSize}`);

test('a row of cards that hold the same kinds of blocks shares its lines by default: headings, first body lines and bottoms', () => {
  const result = compose(row(textCards));
  const heads = [0, 1, 2].map((index) => at(result, index, 0)), bodies = [0, 1, 2].map((index) => at(result, index, 1));
  assert.ok(heads.every((entry) => near(entry.box.y, heads[0].box.y)), 'the headings start on one line');
  assert.ok(heads[1].text.lines.length >= 2 && heads[0].text.lines.length === 1, 'the long heading wraps; the others take one line');
  assert.ok(bodies.every((entry) => near(entry.box.y, bodies[0].box.y)), `the bodies start on one line: ${bodies.map((entry) => entry.box.y).join(', ')}`);
  assert.ok(bodies[0].box.y >= bottom(heads[1].box) - 1, 'under the tallest heading');
  const cards = [0, 1, 2].map((index) => cardOf(result, index));
  assert.ok(cards.every((box) => near(box.y, cards[0].y) && near(bottom(box), bottom(cards[0]))), 'equal cards: one top, one bottom');
  assert.ok(near(heads[0].box.y - cards[0].y, heads[1].box.y - cards[1].y), 'packed at the top of every card');
});

test('a row of metric cards shares the number, heading and body lines', () => {
  const metric = (value, name, body) => card({ metric: { value, label: 'visits a day' } }, heading(name), { text: body });
  const result = compose(row([metric('42', 'Harbor', 'Opens at seven and closes at six, every day of the week.'), metric('118', 'Mill Road and the east annex by the river', 'Opens at eight.'), metric('67', 'Station', 'Opens at eight.')]));
  for (const [block, field] of [[0, 'metric'], [1, 'text'], [2, 'text']]) {
    const tops = [0, 1, 2].map((index) => at(result, index, block, field).box.y);
    assert.ok(tops.every((top) => near(top, tops[0])), `block ${block} starts on one line: ${tops.join(', ')}`);
  }
});

test('shared lines change no type size: the row reads at the size its cards have without them', () => {
  for (const blocks of [textCards, [...textCards, card(heading('Quay'), { text: 'Closed on Sundays.' })]]) {
    assert.deepEqual(sizes(compose(row(blocks))), sizes(compose(row(blocks, { tracks: 'none' }))));
    assert.deepEqual(sizes(compose(row(blocks, { tracks: 'shared' }))), sizes(compose(row(blocks, { tracks: 'none' }))), 'the written key keeps the size too');
  }
  // On the slide's own cards (design.surface card), where each block of a group is drawn on a card of its own, the row keeps its stacks.
  const design = { design: { surface: 'card' } };
  const plain = textCards.map((entry) => ({ blocks: entry.blocks }));
  assert.deepEqual(sizes(compose({ ...row(plain), ...design })), sizes(compose({ ...row(plain, { tracks: 'none' }), ...design })));
});

test('a long heading wraps and leaves its hole: it is never set smaller than its neighbors', () => {
  const long = card(heading('The glaze room, the drying racks and the clay'), { text: 'Staff only.' });
  const result = compose(row([textCards[0], long, textCards[2]]));
  const heads = [0, 1, 2].map((index) => at(result, index, 0)), bodies = [0, 1, 2].map((index) => at(result, index, 1));
  assert.ok(heads[1].text.lines.length >= 3, `the long heading wraps (${heads[1].text.lines.length} lines)`);
  assert.ok(heads.every((entry) => entry.text.fontSize === heads[0].text.fontSize), 'one heading size');
  assert.ok(bodies.every((entry) => near(entry.box.y, bodies[0].box.y)), 'the bodies still share their line');
  const hole = bodies[0].box.y - (heads[0].box.y + heads[0].text.lines.length * heads[0].text.lineHeight);
  assert.ok(hole >= 2 * heads[0].text.lineHeight, 'a short heading leaves the long one\'s lines empty under it');
});

test('a mixed row packs each card at its top with no shared lines; its picture card stacks', () => {
  const picture = card({ image: { src: 'asset:photo', alt: 'A field' } }, heading('Mill Road'), { text: 'Opens at eight.' });
  const mixed = compose(row([textCards[0], picture, textCards[2]])), off = compose(row([textCards[0], picture, textCards[2]], { tracks: 'none' }));
  for (const index of [0, 2]) for (const block of [0, 1]) assert.deepEqual(at(mixed, index, block).box, at(off, index, block).box, 'the text cards stack as without shared lines');
  const image = at(mixed, 1, 0, 'image'), name = at(mixed, 1, 1), body = at(mixed, 1, 2);
  assert.ok(near(image.box.y, at(mixed, 0, 0).box.y, 2), 'the picture starts at the top, level with its neighbors\' headings');
  assert.ok(name.box.y >= bottom(image.box) - 1 && near(name.box.x, image.box.x, 2), 'the heading is under the picture, not beside it');
  assert.ok(body.box.y >= bottom(name.box) - 1, 'and the text under the heading');
  assert.ok(bottom(body.box) < bottom(cardOf(mixed, 1)) - 50, 'packed at the top: the room left over is under the blocks');
});

test('a row of picture cards shares the picture, heading and body lines', () => {
  const picture = (name, body) => card({ image: { src: 'asset:photo', alt: 'A field' } }, heading(name), { text: body });
  const result = compose(row([picture('Orchard', 'Forty apple trees and a row of pears along the south fence.'), picture('Pond and the reed bed by the old mill', 'Reeds.'), picture('Meadow', 'Mown twice a year.')]));
  for (const [block, field] of [[0, 'image'], [1, 'text'], [2, 'text']]) {
    const tops = [0, 1, 2].map((index) => at(result, index, block, field).box.y);
    assert.ok(tops.every((top) => near(top, tops[0])), `block ${block} starts on one line: ${tops.join(', ')}`);
  }
  const image = at(result, 0, 0, 'image');
  assert.ok(image.box.height < image.box.width, 'the picture takes its frame, not the card\'s spare height');
});

test('tracks none turns the shared lines off; shared still lines up a row without cards', () => {
  const off = compose(row(textCards, { tracks: 'none' }));
  assert.ok(!near(at(off, 0, 1).box.y, at(off, 1, 1).box.y), 'each card stacks its blocks by itself');
  const plain = textCards.map((entry) => ({ blocks: entry.blocks }));
  const own = compose(row(plain)), shared = compose(row(plain, { tracks: 'shared' }));
  assert.ok(!near(at(own, 0, 1).box.y, at(own, 1, 1).box.y), 'groups without cards keep their own stacks by default');
  const bodies = [0, 1, 2].map((index) => at(shared, index, 1).box.y);
  assert.ok(bodies.every((y) => near(y, bodies[0])), 'written shared lines them up');
  const deck = (value) => ({ slides: [row(textCards, { tracks: value })] });
  assert.equal(validate(deck('none')).findings.filter((entry) => entry.severity === 'error').length, 0, 'none is a valid value');
  assert.ok(validate(deck('own')).findings.some((entry) => entry.severity === 'error'), 'an unknown value is refused');
  assert.throws(() => compose(row(textCards, { tracks: 'own' })), RangeError);
});

test('a card the author places hugs its stacked blocks; the cards beside it still share their lines', () => {
  const placed = { ...textCards[1], anchor: { y: 'middle' } };
  const neighbors = [card(heading('Harbor'), { text: 'Opens at seven.' }), placed, card(heading('Station by the bus depot and the taxi rank'), { text: 'Opens at eight.' })];
  const result = compose(row(neighbors));
  const head = at(result, 1, 0), body = at(result, 1, 1);
  assert.ok(body.box.y >= bottom(head.box) - 1 && near(body.box.x, head.box.x, 2), 'a hugged group stacks its blocks');
  const own = cardOf(result, 1);
  assert.ok(own.height < cardOf(result, 0).height - 100 && own.y > cardOf(result, 0).y + 50, 'its card hugs it, in the middle of the row');  assert.ok(near(at(result, 0, 1).box.y, at(result, 2, 1).box.y), 'the cards beside it share their body line');
});

test('a picture sized on one side gets a card that hugs it both ways, at the top', () => {
  const sized = { surface: 'card', image: { src: 'asset:photo', alt: 'A field' }, size: { widthPx: 120 } };
  const result = compose(row([textCards[0], sized, textCards[2]]));
  const image = item(result, 'slides.0.blocks.1.image'), frame = image.frameBox;
  assert.ok(near(image.box.width, image.box.height, 2), 'the picture keeps its proportions (1:1)');
  assert.ok(frame.height < image.box.height + 60 && frame.width < image.box.width + 60, 'the card hugs the picture both ways');
  assert.ok(near(frame.y, cardOf(result, 0).y, 2), 'at the top of the row');
});

test('no reading-order warning for a card the author placed at the foot of its row', () => {
  for (const y of ['middle', 'bottom']) {
    const blocks = [textCards[0], { ...textCards[1], anchor: { y } }, textCards[2]];
    const findings = validate({ slides: [row(blocks)] }).findings.filter((entry) => entry.ruleId === 'opf/reading-order');
    assert.deepEqual(findings, [], `anchor y ${y}`);
    const inside = [textCards[0], { ...textCards[1], composition: { anchor: { y } } }, textCards[2]];
    assert.deepEqual(validate({ slides: [row(inside)] }).findings.filter((entry) => entry.ruleId === 'opf/reading-order'), [], `composition anchor y ${y}`);
  }
});

test('a card with its own arrangement leaves its neighbors on their shared lines', () => {
  const last = card(heading('Quay'), { text: 'Closed on Sundays.' });
  for (const composition of [{ anchor: { y: 'bottom' } }, { distribute: 'between' }, { weights: [1, 2] }, { mode: 'row' }, { mode: 'grid', columns: 2 }]) {
    const cards = [...textCards, { ...last, composition }];
    const result = compose(row(cards));
    const off = compose(row(cards, { tracks: 'none' }));
    const baseline = [0, 1, 2].map(i => at(off, i, 1).box.y);
    const aligned = [0, 1, 2].map(i => at(result, i, 1).box.y);
    assert.ok(Math.max(...baseline) - Math.min(...baseline) > 5, 'the control has a wrapped heading');
    assert.ok(aligned.every(y => near(y, aligned[0])), JSON.stringify({composition, aligned}));
    for (const block of [0, 1]) assert.deepEqual(at(result, 3, block).box, at(off, 3, block).box);
    assert.deepEqual(sizes(result), sizes(off));
  }
});

test('a heading three or more lines longer than its shortest neighbor turns the shared lines off; two lines keep them (opf#1780)', () => {
  const names = ['The glaze room, the drying racks and the clay', 'The glaze room, the drying racks and the clay store behind the', 'The glaze room, the drying racks and the clay store behind the loading door by the'];
  const cards = (name) => [card(heading('Kiln'), { text: 'Fired twice a week.' }), card(heading(name), { text: 'Staff only.' }), card(heading('Wheel'), { text: 'Six wheels.' })];
  for (const [index, name] of names.entries()) {
    const result = compose(row(cards(name))), heads = [0, 1, 2].map((entry) => at(result, entry, 0)), bodies = [0, 1, 2].map((entry) => at(result, entry, 1));
    assert.equal(heads[1].text.lines.length - heads[0].text.lines.length, index + 2, `heading ${index} is ${index + 2} lines longer`);
    assert.equal(near(bodies[0].box.y, bodies[1].box.y), index === 0, `the bodies ${index === 0 ? 'share their line' : 'follow their own headings'}`);
    assert.ok(near(bodies[0].box.y, bodies[2].box.y), 'cards with equal headings stay level');
    assert.deepEqual(sizes(result), sizes(compose(row(cards(name), { tracks: 'none' }))), 'the type size is the same');
    const forced = compose(row(cards(name), { tracks: 'shared' }));
    assert.ok(near(at(forced, 0, 1).box.y, at(forced, 1, 1).box.y), 'written shared still lines the row up');
  }
});

test('the heading of a metric card counts, its number does not; a long body before a last line keeps the shared lines (opf#1780)', () => {
  const long = 'The glaze room, the drying racks and the clay store behind the loading door by the old yard, with its key at the desk';
  const metric = (name) => card({ metric: { value: '42', label: 'visits a day' } }, heading(name), { text: 'Opens at seven.' });
  const metrics = compose(row([metric('Kiln'), metric(long), metric('Wheel')]));
  assert.ok(!near(at(metrics, 0, 2).box.y, at(metrics, 1, 2).box.y), 'the texts follow their own headings');
  const three = (body) => card(heading('Kiln'), { text: body }, { text: 'Open daily.' });
  const bodies = compose(row([three('Fired twice a week.'), three(long), three('Six wheels.')]));
  assert.ok(near(at(bodies, 0, 2).box.y, at(bodies, 1, 2).box.y), 'the last lines stay level');
});
