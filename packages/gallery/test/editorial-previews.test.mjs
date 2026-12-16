import assert from 'node:assert/strict';
import {test} from 'node:test';
import {validate} from '@openpresentation/opf';
import {readCatalog} from '../scripts/build.mjs';
import {editorialDeck} from '../scripts/editorial-previews.mjs';
import {bodyRegions, templateDeck} from '../../../scripts/gallery-stability-fixtures.mjs';

const {gallery} = await readCatalog();
for (const [id, record] of Object.entries(gallery.layouts)) {
  test(`${id}: authored preview validates and discloses illustrative data`, () => {
    const deck = editorialDeck(id, record);
    const result = validate(deck, {catalogs: [gallery]});
    assert.equal(result.valid, true, JSON.stringify(result));
    assert.match(deck.design.footer.start.text, /Illustrative example • fictional data/, 'the footer discloses the fictional data');
    assert.equal(templateDeck(id, record).slides.length, 2, 'stability fixtures remain exhaustive');
  });
}
test('FAQ and process teach their intent; team does not mislabel landscape pictures as portraits', () => {
  const slide = id => editorialDeck(id, gallery.layouts[id]).slides[0];
  assert.ok(slide('faq').blocks.every(block => /\?$/.test(block.items[0].text) && block.items[0].description));
  assert.ok(slide('process').blocks.every(block => block.numbering === 'arabic' && !/^\d/.test(block.items[0].text)));
  assert.ok(slide('team').blocks.every(block => block.items[0].description.split('\n').length === 2 && !block.image));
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
    assert.ok(gallery.layouts[id].design?.contentBox === true && bodyRegions(gallery.layouts[id]).every(([, region]) => region.anchor?.y === 'middle'), id);
  }
});
