// E7: the engine defects 2 in the PPTX the export writes.
// - A rounded picture that reaches the slide's edge is square on that edge: a band whose corners all lie on slide edges is written as a
//   rectangle, and a picture in a bled layout region keeps only the corners off the edges, as a:custGeom of core's outline when no preset
//   draws them. An unchanged picture imports back as the same block.
// - Arrowheads keep their size names (sm, med, lg): the preview now draws them at PowerPoint's size.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';

const text = bytes => new TextDecoder().decode(bytes);
const picture = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPQiOrRiOphgFAAHAYEOXYctK0AAAAASUVORK5CYII=';
const layout = {name: 'Picture corner', direction: 'row', regions: [{name: 'picture', size: 1, bleed: true, accepts: ['image']}, {name: 'body', size: 1}]};
const rounded = { name: 'roundedRectangle', adjust: {adj: 0.08} };
const deck = {
  name: 'Bled pictures',
  catalogs: {custom: {layouts: {corner: layout}}},
  slides: [
    {layout: 'corner', title: 'A picture in a bled region', blocks: [{region: 'picture', image: { src: picture, alt: 'A blue square', fit: 'cover', shape: rounded }}, {region: 'body', text: 'Text beside the picture.'}]},
    {title: 'A picture bled to the start edge', blocks: [{image: { src: picture, alt: 'A blue square', placement: {edge: 'start', size: 0.45}, shape: rounded }}, {text: 'Text beside the picture.'}]},
    {title: 'An inset picture', blocks: [{image: { src: picture, alt: 'A blue square', placement: {edge: 'start', size: 0.45, inset: 57.6}, shape: rounded }}, {text: 'Text beside the picture.'}]},
    {title: 'Arrowheads', shapes: [{x: 0.1, y: 0.5, width: 0.6, height: 0, shape: { name: 'line', stroke: {color: '#101820', width: 1, end: {type: 'triangle', width: 'large', length: 'large'}} }}]},
    {layout: 'corner', title: 'An overlay on the picture', blocks: [{region: 'picture', image: { src: picture, alt: 'A blue square', fit: 'cover', overlay: {color: 'dark1', opacity: 0.3}, shape: rounded }}, {region: 'body', text: 'Text beside the picture.'}]},
  ],
};
const bytes = await toPptx(deck);
const zip = unzipSync(bytes);
const pictureOf = index => {
  const xml = text(zip[`ppt/slides/slide${index}.xml`]), pic = xml.match(/<p:pic>[\s\S]*?<\/p:pic>/)?.[0];
  assert.ok(pic, `slide ${index}: a native picture`);
  return pic;
};
{
  const corner = pictureOf(1);
  assert.doesNotMatch(corner, /<a:prstGeom\b/, 'no preset draws one round corner');
  const geometry = corner.match(/<a:custGeom>[\s\S]*?<\/a:custGeom>/)?.[0];
  assert.ok(geometry, 'the bled region picture is a custom geometry');
  // Core's outline: the top edge to the corner, the round corner (an arc, written as a curve), the right and bottom edges, closed.
  assert.equal((geometry.match(/<a:(?:arcTo|cubicBezTo)\b/g) ?? []).length, 1, 'one round corner');
  assert.equal((geometry.match(/<a:lnTo\b/g) ?? []).length, 3, 'three straight sides and the close');
  assert.match(geometry, /<a:moveTo><a:pt x="0" y="0"\/><\/a:moveTo>[\s\S]*<a:close\/>/, 'from the top left corner, square');
  assert.match(pictureOf(2), /<a:prstGeom prst="rect">/, 'a band with every corner on a slide edge is a rectangle');
  assert.match(pictureOf(3), /<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 8000"\/><\/a:avLst><\/a:prstGeom>/, 'an inset picture keeps its corners');
  // A whole-frame overlay follows the picture's outline: the same custom geometry, in the overlay shape's own frame.
  const slide = text(zip['ppt/slides/slide5.xml']);
  const overlay = [...slide.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(match => match[0]).find(shape => /<a:custGeom>/.test(shape));
  assert.ok(overlay, 'the overlay shape is a custom geometry');
  assert.equal(overlay.match(/<a:custGeom>[\s\S]*?<\/a:custGeom>/)[0], pictureOf(5).match(/<a:custGeom>[\s\S]*?<\/a:custGeom>/)[0], 'the overlay has the picture\'s outline');
}
{
  const xml = text(zip['ppt/slides/slide4.xml']);
  assert.match(xml, /<a:tailEnd type="triangle" w="lg" len="lg"\/>/, 'the arrowhead keeps its size names');
}
{
  // The pictures import back as the blocks they were.
  const imported = await fromPptx(bytes);
  for (const index of [0, 1, 2]) {
    const block = imported.slides[index].blocks.find(entry => entry.image);
    assert.equal(block?.image.shape?.name, 'roundedRectangle', `slide ${index + 1}: the picture is still rounded`);
    assert.deepEqual(block.image.shape.adjust, {adj: 0.08}, `slide ${index + 1}: with its corner`);
  }
}
console.log('e7 engine defects: ok');
