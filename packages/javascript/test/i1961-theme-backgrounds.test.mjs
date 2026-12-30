// opf#1961: a theme's `backgrounds` (covers, sections, quotes, closings), its decoration beside a title column, and design.image.radius.
import assert from 'node:assert/strict';
import test from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { resolveSlideContext, validate } from '../dist/index.js';
import { colorContrast, composeSlide, resolveDesignHints } from '../dist/composition.js';

const photo = { src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9V3iWggAAAAASUVORK5CYII=', alt: 'A dot.' };
const themed = (record) => [{ ...gallery, themes: { ...gallery.themes, own: { ...gallery.themes.studio, id: 'own', name: 'Own', ...record } } }];
const deck = (slides, design = {}) => ({ name: 'T', design: { theme: 'own', ...design }, slides: slides.map((slide, index) => ({ id: `s${index}`, title: 'Title', blocks: [], ...slide })) });
const context = (presentation, index, catalogs) => resolveSlideContext(presentation, index, { catalogs });
const background = (...args) => context(...args).resolved.roles.background;
const scheme = gallery.colorSchemes.studio;

test('the layout decides the kind of a slide', () => {
  const slots = { cover: 'accent1', section: 'accent2', quote: 'accent3', closing: 'accent4' }, catalogs = themed({ backgrounds: slots });
  const kindOf = (layout, own = catalogs) => Object.keys(slots).find(kind => background(deck([{ layout }]), 0, own) === scheme[slots[kind]]);
  const kinds = Object.fromEntries(Object.keys(gallery.layouts).map(id => [id, kindOf(id)]).filter(([, kind]) => kind));
  assert.deepEqual(kinds, { cover: 'cover', 'cover-middle': 'cover', 'cover-split': 'cover', 'cover-top': 'cover', section: 'section', 'section-centered': 'section', 'section-picture': 'section', quote: 'quote', statement: 'quote', closing: 'closing' });
  assert.equal(kindOf('default:cover-split'), 'cover');
  const intro = [{ ...catalogs[0], layouts: { ...gallery.layouts, intro: { ...gallery.layouts.text, id: 'intro', name: 'Intro', type: 'title' } } }];
  assert.equal(kindOf('intro', intro), 'cover', 'a layout of another name goes by its type');
});

test('each kind takes the theme background, and a kind left out keeps its layout variant', () => {
  const catalogs = themed({ backgrounds: { cover: 'light1', section: 'dark1', quote: 'accent2' } });
  const presentation = deck([{ layout: 'cover' }, { layout: 'section' }, { layout: 'quote', blocks: [{ quote: { text: 'Yes.' } }] }, { layout: 'closing' }, { layout: 'text', blocks: [{ text: 'Body' }] }]);
  const plain = themed({});
  assert.equal(background(presentation, 0, catalogs), scheme.light1);
  assert.equal(background(presentation, 1, catalogs), scheme.dark1);
  assert.equal(background(presentation, 2, catalogs), scheme.accent2);
  assert.equal(background(presentation, 3, catalogs), background(presentation, 3, plain));
  assert.equal(background(presentation, 4, catalogs), background(presentation, 4, plain));
  assert.notEqual(background(presentation, 0, plain), scheme.light1);
});

test('the slide wins over the theme, and a fixed deck background over both', () => {
  const catalogs = themed({ backgrounds: { cover: 'dark1' } });
  assert.equal(background(deck([{ layout: 'cover', design: { variant: 'accent3' } }]), 0, catalogs), scheme.accent3);
  assert.equal(background(deck([{ layout: 'cover' }], { background: { color: '#336699' } }), 0, catalogs).toUpperCase(), '#336699');
});

test('a slide on a background of the theme draws none of the theme decoration', () => {
  const bar = [{ x: 0, y: 0, width: 1, height: .02, shape: { name: 'rectangle', fill: 'accent1', stroke: 'none' } }];
  const drawn = (record, slide, design) => { const { slide: composed, options } = context(deck([slide], design), 0, themed({ design: { decoration: bar }, ...record })); return composeSlide(composed, options).decoration?.length ?? 0; };
  assert.equal(drawn({}, { layout: 'cover' }), 1);
  assert.equal(drawn({ backgrounds: { cover: 'dark1' } }, { layout: 'cover' }), 0);
  assert.equal(drawn({ backgrounds: { cover: 'dark1' } }, { layout: 'text', blocks: [{ text: 'Body' }] }), 1);
  assert.equal(drawn({ backgrounds: { cover: 'dark1' } }, { layout: 'cover' }, { decoration: bar }), 1, 'the deck\'s own still draws');
});

test('the decoration of a theme with titles beside the body is left out where content crosses it or its text could not be read', () => {
  const column = [{ x: 0, y: 0, width: .385, height: 1, shape: { name: 'rectangle', fill: 'light2', stroke: 'none' } }], blocks = [{ list: ['One', 'Two'] }];
  const catalogs = themed({ design: { title: { position: 'start', width: .38 }, decoration: column } });
  const compose = (slide, design) => { const { slide: composed, options } = context(deck([slide], design), 0, catalogs); return composeSlide(composed, options); };
  assert.equal(compose({ layout: 'text', blocks }).decoration.length, 1);
  assert.equal(compose({ layout: 'text', blocks, design: { title: { position: 'top' } } }).decoration, undefined);
  assert.equal(compose({ layout: 'text', blocks, design: { variant: 'light2' } }).decoration.length, 1);
  for (const variant of ['accent1', 'dark1', 'dark2']) assert.equal(compose({ layout: 'text', blocks, design: { variant } }).decoration, undefined, `light text on ${variant} is not drawn on the pale column`);
  assert.equal(compose({ layout: 'text', blocks, design: { variant: 'dark1', decoration: column } }).decoration.length, 1, 'a decoration the slide asks for stays on dark too');
  assert.equal(compose({ layout: 'text', blocks, design: { title: { position: 'top' }, decoration: column } }).decoration.length, 1, 'a decoration the slide asks for stays');
});

test('a theme title position does not reach a title slide, a deck position does', () => {
  const theme = { design: { title: { position: 'start', fontWeight: 600 } } }, layout = gallery.layouts.closing;
  assert.deepEqual(resolveDesignHints({ theme, layout }).title.position, undefined);
  assert.equal(resolveDesignHints({ theme, layout }).title.fontWeight, 600);
  assert.equal(resolveDesignHints({ theme, layout: gallery.layouts.text }).title.position, 'start');
  assert.equal(resolveDesignHints({ presentation: theme, layout }).title.position, 'start');
});

test('design.image.radius rounds a picture that names no shape', () => {
  const picture = ({ image = photo, ...settings }, design = { image: { radius: 16 } }) => {
    const { slide, options } = context(deck([{ blocks: [{ image: { ...image, fit: 'cover', ...settings } }] }], design), 0, themed({}));
    return composeSlide(slide, options).items.find(item => item.image).image;
  };
  const rounded = picture({});
  assert.equal(rounded.shape.preset, 'roundRect');
  assert.ok(Math.abs(rounded.shape.adjust.adj / 100000 * Math.min(rounded.box.width, rounded.box.height) - 16) < .05, 'reference pixels, whatever the size');
  assert.equal(picture({ shape: 'rectangle' }).shape.preset, 'rect', 'the block\'s own shape wins');
  assert.equal(picture({ shape: 'ellipse' }).shape.preset, 'ellipse');
  assert.equal(picture({}, { image: { radius: 0 } }).shape.preset, 'rect');
  assert.equal(picture({}, {}).shape.preset, 'rect');
  const svg = { src: `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><path d="M0 0h40v20z"/></svg>').toString('base64')}`, alt: 'A mark.' };
  assert.equal(picture({ image: svg, fit: 'contain' }).shape.preset, 'rect', 'an SVG shown whole keeps its corners');
});

test('the schemas take the new settings and refuse others', () => {
  const theme = record => validate({ name: 'T', catalogs: { mine: { source: 'https://example.org/mine', themes: { own: record } } }, design: { theme: 'mine:own' }, slides: [{ id: 'a', title: 'T', blocks: [{ text: 'Body' }] }] }, { catalogs: [gallery] }).findings.every(entry => entry.severity !== 'error');
  assert.equal(theme({ ...gallery.themes.studio, backgrounds: { cover: 'dark1', quote: { background: 'accent1' } } }), true);
  assert.equal(theme({ ...gallery.themes.studio, backgrounds: { body: 'dark1' } }), false);
  assert.equal(theme({ ...gallery.themes.studio, backgrounds: { cover: '#112233' } }), false);
  const errors = design => validate(deck([{ blocks: [{ text: 'Body' }] }], { theme: 'studio', ...design }), { catalogs: [gallery] }).findings.filter(entry => entry.severity === 'error');
  assert.deepEqual(errors({ image: { radius: 16 } }), []);
  assert.equal(errors({ image: { radius: -1 } }).length > 0, true);
});

test('every theme: the heading and the card icons read on light, dark and brand slides', () => {
  const list = ['Orders', 'Costs', 'Launches'].map((text) => ({ text, description: 'As planned', icon: 'brand:dash' }));
  const iconSets = { brand: { name: 'Brand', license: 'MIT', copyright: 'Copyright (c) 2026 Example', viewBox: [0, 0, 24, 24], style: 'stroke', strokeWidth: 2, icons: { dash: 'M4 12h16' } } };
  for (const theme of Object.keys(gallery.themes)) for (const background of ['light1', 'light2', 'accent1', 'dark1', 'dark2']) {
    const { slide, options } = resolveSlideContext({ name: 'T', catalogs: { custom: { iconSets } }, design: { theme }, slides: [{ id: 'a', title: 'Title', subtitle: 'Subtitle', tag: 'Tag', list, design: { background } }] }, 0, { catalogs: [gallery] });
    const { design, icons = [], steps = [] } = composeSlide(slide, options), where = `${theme} on ${background}`;
    for (const [field, least] of [['title', 3], ['subtitle', 4.5], ['tag', 4.5]]) {
      const color = design[field]?.color === undefined ? options.roles.text : options.resolveColor(design[field].color);
      assert.ok(colorContrast(color, options.roles.background) >= least, `${where}: ${field} ${color}`);
    }
    assert.equal(icons.length, 3, where);
    const ground = steps.some((step) => step.chips?.length) ? options.roles.neutrals.card.hex : options.roles.background;
    for (const { chip, colors } of icons) assert.ok(colorContrast(colors.glyph.hex, chip.shape === 'none' ? ground : colors.chip.hex) >= 3, `${where}: icon ${colors.glyph.hex}`);
  }
});

test('a title color of the deck or the slide is kept as written on a background it can hardly be read on', () => {
  const drawn = (design, slide = {}) => { const { slide: composed, options } = context(deck([{ blocks: [{ text: 'Body' }], design: { background: 'dark1', ...slide } }], design), 0, themed({ design: { title: { color: 'accent1', fontWeight: 500 } } })); return composeSlide(composed, options).design.title; };
  assert.deepEqual(drawn({ background: 'light1' }), { fontWeight: 500 });
  assert.equal(drawn({ title: { color: 'dark2' } }).color, 'dark2');
  assert.equal(drawn({}, { title: { color: 'dark2' } }).color, 'dark2');
});
