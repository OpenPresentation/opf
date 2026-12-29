// DD-12: the sample slide of every layout (scripts/editorial-previews.mjs), which the layout previews draw.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {validate} from '@openpresentation/opf';
import {readCatalog} from '../scripts/build.mjs';
import {SAMPLE_THEMES, editorialDeck, hasSample, samplePhotoRecord, samplePhotos} from '../scripts/editorial-previews.mjs';
import {bodyRegions, templateDeck} from '../../../scripts/gallery-stability-fixtures.mjs';

const {gallery} = await readCatalog();
const words = value => typeof value === 'string' ? value.split(/\s+/u).filter(Boolean).length : Array.isArray(value) ? value.reduce((sum, entry) => sum + words(entry), 0) : value && typeof value === 'object' ? Object.entries(value).reduce((sum, [key, entry]) => sum + (['text', 'title', 'subtitle', 'description', 'label', 'list', 'blocks', 'caption', 'what', 'when', 'attribution', 'source', 'quote', 'metric', 'timeline', 'events', 'value', 'unit'].includes(key) ? words(entry) : 0), 0) : 0;

for (const [id, record] of Object.entries(gallery.layouts)) {
  test(`${id}: the sample is authored, names only its layout and validates on both grounds`, () => {
    assert.ok(hasSample(id), 'write a sample slide for the layout in scripts/editorial-previews.mjs');
    for (const [ground, theme] of Object.entries(SAMPLE_THEMES)) {
      const deck = editorialDeck(id, record, {ground});
      const result = validate(deck, {catalogs: [gallery]});
      // The icon sets are a catalog of their own (render-previews.mjs registers them); nothing else may be reported.
      assert.deepEqual(result.findings.filter(finding => finding.severity === 'error' && finding.ruleId !== 'opf/icon-unknown'), [], JSON.stringify(result.findings));
      assert.deepEqual(deck.design, {theme}, 'the theme decides the look: no furniture, no colors, no sizes');
      assert.equal(deck.slides.length, 1);
      assert.equal(deck.slides[0].layout, id);
      assert.match(deck.description, /invented/u, 'the deck says its content is invented');
    }
    assert.deepEqual(editorialDeck(id, record, {ground: 'dark'}).slides, editorialDeck(id, record).slides, 'both grounds draw the same content');
    assert.equal(templateDeck(id, record).slides.length, 2, 'stability fixtures remain exhaustive');
  });
}

test('an unknown ground is refused', () => {
  assert.throws(() => editorialDeck('cover', gallery.layouts.cover, {ground: 'sepia'}), /unknown ground/u);
});

test('every layout with a picture region shows a photograph of the photo set, with its alt text and focal point', () => {
  const media = Object.entries(gallery.layouts).filter(([, record]) => bodyRegions(record).some(([, region]) => region.role === 'media' && region.accepts?.[0] === 'image')).map(([id]) => id);
  assert.deepEqual(media.filter(id => id !== 'logos').sort(), ['agenda-beside', 'cover', 'cover-middle', 'cover-split', 'cover-top', 'gallery', 'hero', 'image', 'image-beside', 'section-picture']);
  for (const id of media.filter(id => id !== 'logos')) {
    const photos = samplePhotos(id);
    assert.ok(photos.length >= 1, `${id} shows a photograph`);
    const blocks = editorialDeck(id, gallery.layouts[id]).slides[0].blocks.filter(block => block.image);
    assert.equal(blocks.length, photos.length);
    for (const [index, block] of blocks.entries()) {
      const record = samplePhotoRecord(photos[index]);
      assert.match(block.image.src, /^data:image\/jpeg;base64,/u);
      assert.equal(block.image.alt, record.alt);
      assert.ok(Object.values(record.focal).some(focal => focal.x === block.image.focus.x && focal.y === block.image.focus.y), `${id}: the focal point is the record's`);
    }
  }
  assert.deepEqual(samplePhotos('gallery').length, 3);
  // Logos are names set as wordmark tiles: no invented marks, no photographs.
  assert.deepEqual(samplePhotos('logos'), []);
  assert.ok(editorialDeck('logos', gallery.layouts.logos).slides[0].blocks.every(block => typeof block.text === 'string'));
});

test('the samples carry the words of a designed slide: the median is 15 to 36, and no sample is a wall of text', () => {
  const counts = Object.entries(gallery.layouts).map(([id, record]) => [id, words(editorialDeck(id, record).slides[0])]);
  const sorted = counts.map(([, count]) => count).sort((a, b) => a - b);
  const median = (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  assert.ok(median >= 15 && median <= 36, `median ${median}`);
  assert.deepEqual(counts.filter(([, count]) => count > 50), []);
});

test('FAQ and process teach their intent; team does not show portraits', () => {
  const slide = id => editorialDeck(id, gallery.layouts[id]).slides[0];
  assert.ok(slide('faq').blocks.every(block => /\?$/.test(block.list[0].text) && block.list[0].description));
  assert.ok(slide('process').blocks.every(block => block.numbering === 'numbers' && !/^\d/.test(block.list[0].text)));
  assert.ok(slide('team').blocks.every(block => block.list[0].description.split('\n').length === 2 && !block.image));
  assert.equal(slide('chart').blocks.filter(block => block.chart).length, 1);
  assert.equal(slide('table').blocks.filter(block => block.table).length, 1);
  const metrics = slide('metrics').blocks.filter(block => block.metric).map(block => block.metric.label);
  assert.equal(new Set(metrics).size, 3);
});

test('only compact presentation intents opt into vertical centering', () => {
  for (const id of ['metrics', 'quote', 'image-beside']) assert.ok(bodyRegions(gallery.layouts[id]).some(([, region]) => region.anchor?.y === 'middle'));
  for (const id of ['chart', 'table', 'dashboard', 'list', 'faq']) {
    assert.ok(bodyRegions(gallery.layouts[id]).every(([, region]) => !region.anchor || region.anchor?.y === 'top'), id);
  }
  // The column, pillars and team layouts draw full-height cards and set a column's content in the middle of its card, never at the card's foot (0.35.1).
  for (const id of ['two-column', 'three-column', 'pillars', 'team']) {
    assert.ok(gallery.layouts[id].design?.surface === 'card' && bodyRegions(gallery.layouts[id]).every(([, region]) => region.anchor?.y === 'middle'), id);
  }
});
