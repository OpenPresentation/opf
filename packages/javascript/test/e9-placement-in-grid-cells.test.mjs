// E9 (opf#1591): a picture placed on a slide edge (`placement`) beside blocks in the cells of the slide's grid. The cell rule and the
// placement rule refused each other (`opf/image-placement-invalid`), so a list could not sit in a cell beside a bled band. A placed
// picture whose cell lies along its edge and runs the edge's whole length now takes its band there, in both engines, and the headings
// and the other cells compose in the free area beside it, the band's columns (or rows) given away; a cell that does not lie along the
// edge, or covers the whole grid, still conflicts with the band and stays an error that names the cell and the edge.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check, errorsOf } from './support/validation.mjs';
import { composeSlide } from '../dist/composition.js';

const PICTURE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const picture = (region, placement) => ({ region, image: { src: PICTURE, alt: 'A harbor at dusk', placement } });
const list = (region) => ({ region, list: ['Check the tide table', 'Load the morning ferry', 'Close the harbor gate'] });
const deck = (slide) => ({ slides: [slide] });
const overlaps = (a, b) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;

test('a picture placed along its own cell beside a list in another cell is valid (E9)', () => {
  for (const [cell, edge, other] of [['start', 'start', 'center+end'], ['start+center', 'start', 'end'], ['top+middle+bottom:end', 'end', 'start+center'], ['top', 'top', 'middle+bottom'], ['bottom', 'bottom', 'top:start+center']]) {
    const result = check(deck({ title: 'Harbor routine', blocks: [picture(cell, { edge, size: 0.4 }), list(other)] }));
    assert.deepEqual(errorsOf(result).map((finding) => `${finding.ruleId} ${finding.path}`), [], `${cell} on the ${edge} edge`);
  }
});

test('a placed picture whose cell does not lie along its edge, runs only part of it or covers the grid is an error that names both (E9)', () => {
  for (const [cell, edge, other] of [['end', 'start', 'start'], ['top:start', 'start', 'center+end'], ['start', 'top', 'center+end'], ['start+center+end', 'start', 'start+center+end']]) {
    const found = errorsOf(check(deck({ title: 'Harbor routine', blocks: [picture(cell, { edge }), list(other)] }))).filter((finding) => finding.ruleId === 'opf/image-placement-invalid');
    assert.equal(found.length, 1, `${cell} on the ${edge} edge`);
    assert.equal(found[0].path, '/slides/0/blocks/0/image/placement/edge');
    assert.match(found[0].message, new RegExp(`'${cell.replace(/[+]/g, '\\+')}'`), 'the message names the cell');
    assert.match(found[0].message, new RegExp(`${edge} edge`), 'the message names the edge');
  }
  // A placed picture inside a group, and two on one edge, stay errors as before.
  const grouped = errorsOf(check(deck({ title: 'T', blocks: [{ region: 'start', blocks: [{ image: { src: PICTURE, alt: 'a', placement: { edge: 'start' } } }, { text: 'x' }] }, list('center+end')] })));
  assert.deepEqual(grouped.map((finding) => [finding.ruleId, finding.path]), [['opf/image-placement-invalid', '/slides/0/blocks/0/blocks/0/image/placement']]);
});

test('the band takes its edge and the other cells compose beside it, the band\'s columns or rows given away (E9)', () => {
  for (const direction of ['ltr', 'rtl']) {
    const result = composeSlide({ title: 'Harbor routine', blocks: [picture('start', { edge: 'start', size: 0.4 }), list('center+end')] }, { direction });
    const image = result.items.find((item) => item.field === 'image'), items = result.items.find((item) => item.field === 'list'), title = result.items.find((item) => item.field === 'title');
    assert.equal(image.image.placement.edge, direction === 'ltr' ? 'left' : 'right', `${direction}: the band is at the start edge`);
    assert.deepEqual(image.box, { x: direction === 'ltr' ? 0 : 768, y: 0, width: 512, height: 720 }, `${direction}: edge to edge, 40% of the width`);
    for (const item of [items, title]) assert.ok(!overlaps(item.box, image.box), `${direction}: ${item.field} beside the band`);
    // The start column was the band's: the list's cell takes the whole width of the free area.
    assert.ok(Math.abs(items.box.width - result.contentBox.width) < 1, `${direction}: the list takes the free area's width (${items.box.width} of ${result.contentBox.width})`);
    assert.equal(items.path, 'slides.0.blocks.1.list');
    assert.equal(image.path, 'slides.0.blocks.0.image');
  }
  // A top band: the headings and the cells below it.
  const top = composeSlide({ title: 'Harbor routine', blocks: [list('middle+bottom:start'), picture('top', { edge: 'top', size: 0.35 }), { region: 'middle+bottom:center+end', text: 'The gate closes at nine.' }] });
  const band = top.items.find((item) => item.field === 'image');
  assert.equal(band.path, 'slides.0.blocks.1.image');
  assert.deepEqual(band.box, { x: 0, y: 0, width: 1280, height: 252 });
  for (const item of top.items) if (item !== band) assert.ok(item.box.y >= band.box.y + band.box.height, `${item.path} below the band`);
});
