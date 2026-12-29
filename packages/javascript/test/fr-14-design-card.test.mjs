// FR-14 (OPF 0.38): design.card, what a card looks like, set once on a theme, the deck, a layout record or a slide (the owner's
// decisions of 2026-12-19: the key is design.card; radius in reference pixels on the card and on the surface object; preset "card"
// stays the way to say "the card, with this changed"; a fixed card fill is drawn as written on every ground). Each field resolves on
// its own in the one design order, padding side by side; every card (the automatic card, surface "card", preset "card") draws it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { composeSlide, resolveCardStyle, resolveDesignHints } from '../dist/composition.js';
import { resolveSlideContext, validate } from '../dist/index.js';

const THEME_CARD = { stroke: { color: 'accent1', width: 2 }, radius: 16, shadow: 'soft', padding: 36 };
const three = (third = 'card') => [
  { surface: 'card', text: 'Harbor map: every berth and crane in one shared view.' },
  { surface: 'card', text: 'Tide feed: live water levels every five minutes.' },
  { surface: third, text: 'Crew roster: who is on which quay, shift by shift.' },
];
const deck = (design, slide = {}) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', language: 'en', ...(design ? { design } : {}), slides: [{ title: 'How the harbor runs', composition: { mode: 'row' }, blocks: three(), ...slide }] });
const errors = (document) => validate(document).findings.filter((finding) => finding.severity === 'error');
const errorPaths = (document) => errors(document).map((finding) => finding.path);
/** The slide as the engines compose it, with its resolved design (the deck's, the theme's, the layout record's) passed as they pass it. */
const compose = (document, index = 0, options = {}) => {
  const context = resolveSlideContext(document, index, options);
  // A deck that names no theme is drawn here without the default theme's own card.
  return composeSlide(document.slides[index], { ...context.options, ...(document.design?.theme === undefined ? { themeDesign: undefined } : {}) });
};
const frameOf = (result, path) => result.blockSurfaces.find((entry) => entry.path === path)?.items.find((item) => item.field === 'shape');

describe('schema', () => {
  test('design.card takes the frame fields of a surface object and radius, on the deck, a slide, a theme record and a layout record', () => {
    assert.deepEqual(errors(deck({ card: THEME_CARD })), []);
    assert.deepEqual(errors(deck({ card: { fill: '#FFFFFF', stroke: 'none', shape: 'roundedRectangle', radius: 0, opacity: 0.9, variant: 'light1', padding: { top: 12, start: 20 } } })), []);
    assert.deepEqual(errors(deck(undefined, { design: { card: { shadow: 'none' } } })), []);
    assert.deepEqual(errors(deck({ card: { shape: { name: 'snippedOneCorner', adjust: { adj: 0.1 } } } })), []);
    const themes = { custom: { themes: { harbor: { name: 'Harbor', design: { surface: 'card', card: THEME_CARD } } }, layouts: { tiles: { name: 'Tiles', design: { card: { padding: 20 } }, regions: [{ name: 'title' }, { name: 'body' }] } } } };
    assert.deepEqual(errors({ ...deck({ theme: 'custom:harbor' }, { layout: 'custom:tiles' }), catalogs: themes }), []);
  });

  test('design.card rejects preset, the picture keys, an unknown key, and radius with adjust or with another shape', () => {
    assert.deepEqual(errorPaths(deck({ card: { preset: 'card' } })), ['/design/card/preset']);
    assert.deepEqual(errorPaths(deck({ card: { image: 'asset:photo' } })), ['/design/card/image']);
    assert.deepEqual(errorPaths(deck({ card: { overlay: { color: 'dark1', opacity: 0.5 } } })), ['/design/card/overlay']);
    assert.deepEqual(errorPaths(deck({ card: { cornerRadius: 8 } })), ['/design/card/cornerRadius']);
    assert.deepEqual(errorPaths(deck({ card: { radius: 16, shape: { name: "roundedRectangle", adjust: { adj: 0.1 } } } })), ['/design/card/shape'], 'radius and adjust in one object: one error, at the shape');
    assert.match(errors(deck({ card: { radius: 16, shape: { name: "roundedRectangle", adjust: { adj: 0.1 } } } }))[0].message, /radius and adjust both set the corner/);
    assert.ok(errors(deck({ card: { radius: 16, shape: 'ellipse' } })).length > 0, 'radius on a shape that is not the rounded box');
    assert.ok(errors(deck({ card: { radius: -1 } })).length > 0);
    assert.ok(errors(deck({ card: { radius: 201 } })).length > 0);
    assert.ok(errors(deck({ card: { shadow: 'hidden' } })).length > 0);
  });

  test('the surface object takes radius and shadow "none", with the same rule for radius', () => {
    const block = (surface) => deck(undefined, { blocks: [{ surface, text: 'Harbor map' }, { text: 'Tide feed' }] });
    assert.deepEqual(errors(block({ preset: 'card', radius: 20, shadow: 'none' })), []);
    assert.deepEqual(errors(block({ shape: 'roundedRectangle', fill: 'light2', radius: 4 })), []);
    assert.ok(errors(block({ fill: 'light2', radius: 4, shape: { name: 'roundedRectangle', adjust: { adj: 0.2 } } })).length > 0);
    assert.ok(errors(block({ radius: 4, shape: 'rectangle', fill: 'light2' })).length > 0);
  });
});

describe('the design order', () => {
  test("the explainer's table: engine, theme, deck, layout record, slide, then the block's preset card", () => {
    const theme = { design: { card: { stroke: { color: 'accent1', width: 2 }, radius: 16, shadow: 'soft', padding: 36 } } };
    const presentation = { design: { card: { shadow: 'none' } } };
    const layout = { design: {} };
    const slide = { design: { card: { padding: 20 } } };
    const hints = resolveDesignHints({ theme, presentation, layout, slide, slideIndex: 2 });
    assert.deepEqual(hints.card, { stroke: { color: 'accent1', width: 2 }, shadow: 'none', radius: 16, padding: 20 });
    assert.deepEqual([hints.sources['card.stroke'], hints.sources['card.shadow'], hints.sources['card.radius'], hints.sources['card.padding']], ['theme', 'deck', 'theme', 'slide']);
    assert.deepEqual([hints.paths['card.shadow'], hints.paths['card.padding'], hints.paths['card.radius']], ['design.card.shadow', 'slides.2.design.card.padding', 'design.theme']);
    // A layout record sits between the slide and the deck.
    const record = resolveDesignHints({ theme, presentation, layout: { design: { card: { shadow: 'hard', radius: 4 } } } });
    assert.deepEqual([record.card.shadow, record.card.radius, record.sources['card.shadow']], ['hard', 4, 'layout']);
    // No level writes one: no card style, so the engine's card is drawn.
    assert.equal(resolveDesignHints({ presentation: { design: { surface: 'card' } } }).card, undefined);
    assert.equal(resolveDesignHints({ presentation: { design: { card: {} } } }).card, undefined);
  });

  test('padding resolves side by side; the corner is one decision; a nearer shape drops a farther corner', () => {
    assert.deepEqual(resolveCardStyle([{ padding: { top: 10 } }, { padding: { start: 5 } }, { padding: 36 }]).padding, { top: 10, bottom: 36, start: 5, end: 36 });
    assert.equal(resolveCardStyle([{ padding: 12 }, { padding: { top: 1 } }]).padding, 12);
    assert.deepEqual(resolveCardStyle([{ adjust: { adj: 0.2 } }, { radius: 16 }]), { adjust: { adj: 0.2 } });
    assert.deepEqual(resolveCardStyle([{ radius: 6 }, { adjust: { adj: 0.2 } }]), { radius: 6 });
    assert.deepEqual(resolveCardStyle([{ shape: 'rectangle' }, { radius: 16 }]), { shape: 'rect' });
    assert.deepEqual(resolveCardStyle([{ shape: 'roundedRectangle' }, { radius: 16 }]), { shape: 'roundRect' }, "a nearer shape takes no farther corner, the rounded box's included");
    assert.deepEqual(resolveCardStyle([{ radius: 6 }, { shape: 'ellipse' }]), { shape: 'ellipse' }, 'radius applies only to the rounded box');
    assert.deepEqual(resolveCardStyle([{ shadow: 7, fill: '' }, { shadow: 'soft', fill: 'accent1' }]), { shadow: 'soft', fill: 'accent1' }, 'a value the schema rejects is skipped');
  });

  test('opf/design-precedence reports a deck card field a layout record overrides, and only that', () => {
    const catalogs = { custom: { layouts: { tiles: { name: 'Tiles', design: { card: { shadow: 'none', padding: { top: 8 } } }, regions: [{ name: 'title' }, { name: 'body' }] } } } };
    const slide = { layout: 'custom:tiles', title: 'Berths', text: 'Every berth in one view.' };
    const found = (design) => validate({ language: 'en', catalogs, design, slides: [slide] }, { only: ['opf/design-precedence'] }).findings;
    const lost = found({ card: { shadow: 'soft', radius: 16, padding: { start: 30 } } });
    assert.deepEqual(lost.map((entry) => entry.path), ['/design/card/shadow']);
    assert.match(lost[0].message, /^Layout `custom:tiles` sets its own design\.card\.shadow/);
    assert.deepEqual(lost[0].fixes[0].patch, [{ op: 'add', path: '/slides/0/design', value: { card: { shadow: 'soft' } } }]);
    assert.deepEqual(found({ card: { radius: 16, padding: { start: 30 } } }), [], 'fields and padding sides the record leaves out still reach the slide');
  });
});

describe('composition and drawing', () => {
  test('without design.card nothing changes: the cards stay frame cards, with no surface entries', () => {
    const plain = compose(deck({ surface: 'card' }, { blocks: three().map(({ surface: _surface, ...block }) => block) }));
    const empty = compose(deck({ surface: 'card', card: {} }, { blocks: three().map(({ surface: _surface, ...block }) => block) }));
    assert.equal(plain.blockSurfaces, undefined);
    assert.ok(plain.items.filter((item) => item.frameBox).length >= 3);
    assert.deepEqual(JSON.parse(JSON.stringify(empty.items)), JSON.parse(JSON.stringify(plain.items)), 'an empty design.card is no card style');
    // FR-14 (owner, 2026-12-19, surface q1): the word `card` on a block of a deck without cards draws the card preset's surface, as the object does.
    assert.deepEqual(compose(deck()).blockSurfaces.map((entry) => entry.path), ['slides.0.blocks.0', 'slides.0.blocks.1', 'slides.0.blocks.2']);
  });

  test("every card draws design.card: the automatic card, surface \"card\" and preset \"card\" (whose own keys win)", () => {
    const result = compose(deck({ card: THEME_CARD }, { blocks: three({ preset: 'card', fill: 'dark2', shadow: 'none' }) }));
    const frames = [0, 1, 2].map((index) => frameOf(result, `slides.0.blocks.${index}`));
    assert.ok(frames.every(Boolean), JSON.stringify(result.blockSurfaces?.map((entry) => entry.path)));
    for (const frame of frames.slice(0, 2)) {
      assert.deepEqual(frame.payload.stroke, { color: 'accent1', width: 2 });
      assert.equal(frame.payload.shadow, 'soft');
    }
    assert.equal(frames[2].payload.fill, 'dark2');
    assert.equal(frames[2].payload.shadow, undefined, 'shadow "none" on the block drops the card\'s');
    assert.deepEqual(frames[2].payload.stroke, { color: 'accent1', width: 2 }, 'the preset card keeps the card style\'s border');
    // The 36 px of room, at 720 reference pixels (scale 1 on a 1280 by 720 slide); the text sits in the middle of that room.
    const text = result.items.find((item) => item.path === 'slides.0.blocks.0.text'), card = result.blockSurfaces.find((entry) => entry.path === 'slides.0.blocks.0').box;
    assert.ok(Math.abs(text.box.x - card.x - 36) <= 1 && Math.abs(card.y + card.height - 36 - text.box.y - text.box.height) <= 1 && text.box.y - card.y > 36, JSON.stringify([text.box, card]));
    // design.surface "card" draws the same card around each body block.
    const automatic = compose(deck({ surface: 'card', card: THEME_CARD }, { blocks: three().map(({ surface: _surface, ...block }) => block) }));
    assert.equal(automatic.blockSurfaces.length, 3);
    assert.ok(automatic.blockSurfaces.every((entry) => entry.items[0].payload.shadow === 'soft'));
  });

  test('a deck turns off its theme\'s card shadow (shadow "none")', () => {
    const catalogs = { custom: { themes: { harbor: { name: 'Harbor', design: { card: THEME_CARD } } } } };
    const result = compose({ ...deck({ theme: "custom:harbor", card: { shadow: "none" } }), catalogs });
    const frame = frameOf(result, 'slides.0.blocks.0');
    assert.equal(frame.payload.shadow, undefined);
    assert.deepEqual(frame.payload.stroke, { color: 'accent1', width: 2 }, "the theme's other fields still reach the card");
  });

  test('radius is the same corner in pixels on a tall card and a short one (roundRect adj from each card\'s size)', () => {
    const blocks = [
      { surface: 'card', text: 'A tall card whose long text runs down several lines, so it is much taller than it is wide here.' },
      { blocks: [{ surface: 'card', text: 'Short' }, { surface: 'card', text: 'Short too' }] },
    ];
    const result = compose(deck({ card: { radius: 16 } }, { blocks }));
    const corners = result.blockSurfaces.map((entry) => {
      const frame = entry.items[0], { width, height } = frame.box;
      return { adj: frame.payload.adjust.adj, short: Math.min(width, height), radius: frame.payload.adjust.adj * Math.min(width, height) };
    });
    assert.equal(corners.length, 3);
    assert.ok(new Set(corners.map((corner) => corner.adj.toFixed(4))).size > 1, 'the cards differ in size, so their adj differs');
    for (const corner of corners) assert.ok(Math.abs(corner.radius - 16) < 0.01, JSON.stringify(corners));
    // The default stays CARD_RADIUS, 8 px, for a surface object that writes none, and a block's own radius wins.
    const own = compose(deck(undefined, { blocks: [{ surface: { fill: 'light2', radius: 30 }, text: 'Harbor map' }, { surface: { fill: 'light2' }, text: 'Tide feed' }] }));
    const [first, second] = own.blockSurfaces.map((entry) => entry.items[0]);
    assert.ok(Math.abs(first.payload.adjust.adj * Math.min(first.box.width, first.box.height) - 30) < 0.01);
    assert.ok(Math.abs(second.payload.adjust.adj * Math.min(second.box.width, second.box.height) - 8) < 0.01);
    // A surface object without the preset takes design.card's corner when it writes none.
    const inherited = compose(deck({ card: { radius: 20 } }, { blocks: [{ surface: { fill: 'light2' }, text: 'Harbor map' }, { text: 'Tide feed' }] }));
    const frame = inherited.blockSurfaces[0].items[0];
    assert.ok(Math.abs(frame.payload.adjust.adj * Math.min(frame.box.width, frame.box.height) - 20) < 0.01);
    assert.equal(frame.payload.stroke, 'none', 'and nothing else: it still starts from nothing');
  });

  test('preset "card" with a variant and no fill is drawn in the variant\'s background', () => {
    const result = compose(deck({ card: { radius: 12 } }, { blocks: [{ surface: { preset: 'card', variant: 'accent1' }, text: 'Harbor map' }, { text: 'Tide feed' }] }));
    const plain = compose(deck({ card: { radius: 12 } }, { blocks: [{ surface: 'card', text: 'Harbor map' }, { text: 'Tide feed' }] }));
    // FR-14 (owner, 2026-12-19): with a variant and no fill of its own the card is the variant's background, its text readable on it.
    assert.equal(frameOf(result, 'slides.0.blocks.0').payload.fill, 'accent1');
    assert.notEqual(frameOf(result, 'slides.0.blocks.0').payload.fill, frameOf(plain, 'slides.0.blocks.0').payload.fill);
  });
});

describe('a fixed card fill on a dark slide', () => {
  const dark = (card, blocks) => deck({ variant: 'dark1', card }, blocks ? { blocks } : {});
  test('is drawn as written, with text that reads on it, and the contrast check still judges the text there', () => {
    const document = dark({ fill: '#FFFFFF', radius: 16 });
    const result = compose(document);
    assert.equal(frameOf(result, 'slides.0.blocks.0').payload.fill, '#FFFFFF');
    assert.deepEqual(validate(document, { only: ['opf/text-contrast'] }).findings, [], 'the text on the white card takes a dark color');
    // A run color the author fixes to a light gray does not read on the white card: reported on the card, not judged on the dark slide.
    const light = dark({ fill: '#FFFFFF' }, [{ surface: 'card', text: [{ text: 'Harbor map', color: '#EEEEEE' }] }, { surface: 'card', text: 'Tide feed' }]);
    const found = validate(light, { only: ['opf/text-contrast'] }).findings;
    assert.ok(found.some((finding) => finding.path.startsWith('/slides/0/blocks/0')), JSON.stringify(found.map((finding) => [finding.path, finding.message])));
    const onSlide = dark(undefined, [{ surface: 'card', text: [{ text: 'Harbor map', color: '#EEEEEE' }] }, { surface: 'card', text: 'Tide feed' }]);
    assert.deepEqual(validate(onSlide, { only: ['opf/text-contrast'] }).findings.filter((finding) => finding.path.startsWith('/slides/0/blocks/0')), [], 'the same text reads on the dark card');
  });
});

describe('stroke and shadow merge object over object (framework rule 7)', () => {
  test('a nearer stroke or shadow object keeps the fields of a farther one it leaves out; "none", a preset name or another kind replace whole', () => {
    const levels = (slide, deck) => resolveDesignHints({ slide: { design: { card: slide } }, presentation: { design: { card: deck } } }).card;
    assert.deepEqual(levels({ stroke: { width: 4 } }, { stroke: { color: 'accent1', width: 2, dash: 'dash' } }).stroke, { color: 'accent1', width: 4, dash: 'dash' });
    assert.deepEqual(levels({ shadow: { blur: 4 } }, { shadow: { color: 'dark1', blur: 12, distance: 6, opacity: 0.3 } }).shadow, { color: 'dark1', blur: 4, distance: 6, opacity: 0.3 });
    assert.equal(levels({ stroke: 'none' }, { stroke: { color: 'accent1', width: 2 } }).stroke, 'none');
    assert.equal(levels({ shadow: 'none' }, { shadow: { blur: 12 } }).shadow, 'none');
    assert.equal(levels({ shadow: 'soft' }, { shadow: { blur: 12 } }).shadow, 'soft');
    assert.deepEqual(levels({ shadow: { blur: 4 } }, { shadow: 'soft' }).shadow, { blur: 4 }, 'a preset name and an object are two kinds');
    assert.deepEqual(levels({ stroke: { gradient: { stops: ['accent1', 'accent2'] } } }, { stroke: { color: 'accent1', width: 2 } }).stroke, { width: 2, gradient: { stops: ['accent1', 'accent2'] } }, 'color and gradient are one paint');
    assert.deepEqual(levels({ fill: { gradient: { stops: ['accent1', 'accent2'] } } }, { fill: { pattern: { preset: 'dkDnDiag' } } }).fill, { gradient: { stops: ['accent1', 'accent2'] } }, 'fill is replaced whole');
    // The theme, the deck and the slide: each adds what it writes.
    const three = resolveDesignHints({ slide: { design: { card: { stroke: { width: 4 } } } }, presentation: { design: { card: { stroke: { dash: 'dash' } } } }, theme: { design: { card: { stroke: { color: 'accent1', width: 2 } } } } });
    assert.deepEqual(three.card.stroke, { color: 'accent1', width: 4, dash: 'dash' });
    assert.equal(three.sources['card.stroke'], 'slide', 'the source is the nearest level that writes it');
  });

  test("a block's preset card merges its stroke and shadow over design.card's, and over the engine's border", () => {
    const blocks = [{ surface: { preset: 'card', stroke: { width: 4 }, shadow: { blur: 2 } }, text: 'Harbor map' }, { surface: { preset: 'card', stroke: { width: 3 } }, text: 'Tide feed' }];
    const styled = compose(deck({ card: { stroke: { color: 'accent1', width: 2, dash: 'dash' }, shadow: { color: 'dark1', blur: 12, distance: 6 } } }, { blocks }));
    assert.deepEqual(frameOf(styled, 'slides.0.blocks.0').payload.stroke, { color: 'accent1', width: 4, dash: 'dash' });
    assert.deepEqual(frameOf(styled, 'slides.0.blocks.0').payload.shadow, { color: 'dark1', blur: 2, distance: 6 });
    const plain = compose(deck(undefined, { blocks }));
    const engine = compose(deck(undefined, { blocks: [{ surface: { preset: 'card' }, text: 'Harbor map' }, { text: 'Tide feed' }] }));
    assert.deepEqual(frameOf(plain, 'slides.0.blocks.1').payload.stroke, { ...frameOf(engine, 'slides.0.blocks.0').payload.stroke, width: 3 }, "without design.card a width keeps the engine's border color");
  });

  test('opf/design-precedence reports only the stroke fields a layout record changes', () => {
    const catalogs = (stroke) => ({ custom: { layouts: { tiles: { name: 'Tiles', design: { card: { stroke } }, regions: [{ name: 'title' }, { name: 'body' }] } } } });
    const found = (stroke) => validate({ language: 'en', catalogs: catalogs(stroke), design: { card: { stroke: { color: 'accent1', width: 2 } } }, slides: [{ layout: 'custom:tiles', title: 'Berths', text: 'Every berth.' }] }, { only: ['opf/design-precedence'] }).findings;
    assert.deepEqual(found({ dash: 'dash' }), [], 'a record that only adds a dash takes nothing from the deck');
    assert.deepEqual(found({ width: 4 }).map((finding) => finding.path), ['/design/card/stroke']);
  });
});

describe('the emphasis surface takes the card style\'s corner', () => {
  test('on a card, card, emphasis row with design.card radius 24, all three surfaces draw radius 24', () => {
    const blocks = [{ surface: 'card', text: 'Harbor map' }, { surface: 'card', text: 'Tide feed' }, { surface: 'emphasis', text: 'Crew roster' }];
    const result = compose(deck({ card: { radius: 24, padding: 40, stroke: { color: 'accent1', width: 2 } } }, { blocks }));
    for (const index of [0, 1]) {
      const frame = frameOf(result, `slides.0.blocks.${index}`);
      assert.ok(Math.abs(frame.payload.adjust.adj * Math.min(frame.box.width, frame.box.height) - 24) < 0.01, JSON.stringify(frame.payload.adjust));
    }
    assert.ok(result.emphasis, 'the emphasis surface is drawn');
    assert.equal(result.emphasis.radius, 24);
    // Without design.card it keeps CARD_RADIUS; with an adjust it takes the adj on its own box; a square card makes it square.
    assert.equal(compose(deck(undefined, { blocks })).emphasis.radius, 8);
    const adjusted = compose(deck({ card: { shape: { name: "roundedRectangle", adjust: { adj: 0.1 } } } }, { blocks })).emphasis;
    assert.ok(Math.abs(adjusted.radius - 0.1 * Math.min(adjusted.box.width, adjusted.box.height)) < 0.01);
    assert.equal(compose(deck({ card: { shape: 'rectangle' } }, { blocks })).emphasis.radius, 0);
    assert.equal(compose(deck({ card: { shape: 'ellipse' } }, { blocks })).emphasis.radius, 8);
  });
});

describe('CardStyle and SurfaceStyle do not drift', () => {
  test("CardStyle's properties are SurfaceStyle's without preset and the picture keys, with the same schema per key", () => {
    const schema = JSON.parse(readFileSync(new URL('../../../spec/schemas/opf.schema.json', import.meta.url), 'utf8')).$defs;
    const card = schema.CardStyle.properties, surface = schema.SurfaceStyle.properties;
    const expected = Object.keys(surface).filter((key) => !['preset', 'image', 'fit', 'focus', 'overlay'].includes(key)).sort();
    assert.deepEqual(Object.keys(card).sort(), expected);
    const shape = ({ description: _description, examples: _examples, default: _default, ...rest }) => rest;
    for (const key of expected) assert.deepEqual(shape(card[key]), shape(surface[key]), key);
    assert.deepEqual(schema.CardStyle.dependentSchemas, { bar: schema.SurfaceStyle.dependentSchemas.bar, radius: schema.SurfaceStyle.dependentSchemas.radius }, "the same bar and corner rules");
  });
});
