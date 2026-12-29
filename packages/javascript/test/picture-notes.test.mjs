// opf/text-on-image where nothing on a picture can be measured: a chart on a slide picture (#1778), text on a picture surface (#1639) and a
// chip in a color OPF chose for the slide's background color (#1697). Each gets one note, and the fix the note names removes it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';

const PICTURE = 'https://example.com/field.jpg';
const catalogs = { custom: { iconSets: { brand: { name: 'Brand', license: 'MIT', copyright: 'Copyright (c) 2026 Example', viewBox: [0, 0, 24, 24], style: 'stroke', icons: { star: 'M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z' } } } } };
const chart = { type: 'bar', data: { columns: ['Region', 'Sales'], rows: [['North', 4], ['South', 6]] } };
const background = (overlay) => ({ background: { image: { src: PICTURE, ...(overlay === undefined ? {} : { overlay }) } } });
const notes = (slide, about) => validate({ name: 'Pictures', catalogs, slides: [slide] }, { only: ['accessibility'] }).findings.filter((finding) => finding.ruleId === 'opf/text-on-image' && about.test(finding.message)).map((finding) => [finding.severity, finding.path]);

test('a chart on a slide picture without an overlay gets a note of its own beside the title\'s', () => {
  const slide = (overlay) => ({ title: 'Sales', design: background(overlay), blocks: [{ chart }] });
  assert.deepEqual(notes(slide('none'), /chart's text/), [['info', '/slides/0/blocks/0/chart']]);
  assert.equal(notes(slide('none'), /^Title/).length, 1, 'the title keeps its own');
  assert.deepEqual(notes(slide({ color: '#FFFFFF', opacity: 1 }), /chart's text/), []);
  assert.deepEqual(notes({ ...slide('none'), blocks: [{ surface: 'card', chart }] }, /chart's text/), [], 'a card is measured');
});

test('text on a picture surface with nothing over the picture gets one note at the surface', () => {
  const slide = ({ fill, ...picture }) => ({ title: 'Harbor', blocks: [{ surface: { ...(fill ? { fill } : {}), image: { src: PICTURE, ...picture } }, blocks: [{ text: 'One line.' }, { text: 'Another line.' }] }, { text: 'Beside it.' }] });
  const about = /picture surface/;
  assert.deepEqual(notes(slide({}), about), [['info', '/slides/0/blocks/0/surface']]);
  assert.deepEqual(notes(slide({ fill: 'light2', fit: 'cover' }), about), [['info', '/slides/0/blocks/0/surface']]);
  assert.deepEqual(notes(slide({ overlay: { color: '#000000', opacity: 0.9 } }), about), []);
  assert.deepEqual(notes(slide({ fill: 'light2', fit: 'contain' }), about), [], 'its text is measured on the fill');
  assert.deepEqual(notes({ title: 'Harbor', blocks: [{ surface: { image: PICTURE }, chart }] }, about), [], 'a chart there has its own note');
});

test('#1807: text wholly inside an edge band of a picture surface is measured on the band', () => {
  const slide = (overlay, color) => ({ design: { variant: 'light1' }, title: 'Harbor', blocks: [{ surface: { image: { src: PICTURE, overlay }, shape: 'rectangle' }, text: color ? [{ text: 'One line.', color }] : 'One line.' }] });
  const found = (overlay, color) => validate({ language: 'en-US', slides: [slide(overlay, color)] }, { only: ['accessibility'] }).findings.filter((finding) => finding.path.startsWith('/slides/0/blocks') && /text-contrast|text-on-image/.test(finding.ruleId)).map((finding) => [finding.ruleId, finding.path]);
  const note = [['opf/text-on-image', '/slides/0/blocks/0/surface']], band = (opacity, size = 1) => ({ color: '#000000', opacity, edge: 'bottom', size });
  // The band covers the text: a strong one carries light text and not dark text; a weak one carries neither for certain.
  assert.deepEqual(found(band(0.9), '#FFFFFF'), []);
  assert.deepEqual(found(band(0.9), '#222222'), [['opf/text-contrast', '/slides/0/blocks/0/text/0/color']]);
  assert.deepEqual(found(band(0.2), '#FFFFFF'), [['opf/text-contrast', '/slides/0/blocks/0/text/0/color']]);
  // Part of the text, or none of it: it cannot be measured, and the note says so.
  assert.deepEqual(found(band(0.9, 0.5), '#FFFFFF'), note);
  assert.deepEqual(found(band(0.9, 0.05), '#FFFFFF'), note);
});

test('a chip without a fill on a picture shown bare gets one note; a fill or an overlay removes it', () => {
  const about = /^The chip's color/;
  const numbered = (chip, overlay = 'none') => ({ title: 'Growth', design: background(overlay), list: ['Collect', 'Draft'], numbering: [{ style: 'numbers', suffix: 'none', chip: { shape: 'roundedRectangle', ...chip } }] });
  assert.deepEqual(notes(numbered({}), about), [['info', '/slides/0/list/0']]);
  assert.deepEqual(notes(numbered({ fill: 'accent2' }), about), []);
  assert.deepEqual(notes(numbered({}, { color: '#FFFFFF', opacity: 0.9 }), about), []);
  const tagged = (chip) => ({ title: 'Growth', tag: 'Update', design: { ...background('none'), tag: { chip } }, text: 'One line.' });
  assert.deepEqual(notes(tagged({ shape: 'roundedRectangle' }), about), [['info', '/slides/0/tag']]);
  assert.deepEqual(notes(tagged({ shape: { name: 'roundedRectangle', fill: 'dark1' } }), about), []);
  const icons = (chip) => ({ title: 'Growth', design: background('none'), list: [{ text: 'Collect', icon: { name: 'brand:star', ...(chip ? { chip } : {}) } }, { text: 'Draft', icon: { name: 'brand:star', ...(chip ? { chip } : {}) } }] });
  assert.equal(notes(icons(), about).length, 1);
  assert.deepEqual(notes(icons({ fill: 'accent2' }), about), []);
});
