// FR-24: a picture placed freely (`image` in a slide's `shapes`): drawn in its frame in both layers, written as a native p:pic, and the same entry again on import.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {toSvg} from '@openpresentation/opf-render/svg';
import {fromPptx, toPptx} from '../dist/index.js';

const src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADklEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==';
const errors = deck => validate(deck).findings.filter(finding => finding.severity === 'error');
const shapes = [
  {id: 'photo', image: { src, alt: 'Harbor', opacity: 0.4 }, x: 0.05, y: 0.1, width: 0.4, height: 0.5, layer: 'back'},
  {image: { src, alt: 'Acme', fit: 'contain' }, x: 0.8, y: 0.05, width: 0.15, height: 0.1},
  {image: { src, shape: 'ellipse', alt: '', focus: {x: 0.2, y: 0.5}, stroke: {color: '#112233', width: 2}, recolor: 'grayscale' }, at: {block: 'plan', edge: 'end', width: 0.1, height: 0.5}},
  {id: 'box', shape: 'rectangle', x: 0.6, y: 0.7, width: 0.2, height: 0.1},
  {connector: {from: 'photo', to: 'box'}}
];
const deck = {name: 'Pictures', slides: [{title: 'Plan', blocks: [{id: 'plan', type: 'text', text: 'Words'}], shapes}]};
assert.deepEqual(errors(deck), []);

const svg = await toSvg(deck, 1, {trace: true});
assert.equal(svg.match(/<image\b/g).length, 3);
assert.ok(svg.indexOf('data-opf-path="slides.0.shapes.0"') < svg.indexOf('data-opf-path="slides.0.blocks.0'), 'the back layer is under the content');
assert.ok(svg.indexOf('data-opf-path="slides.0.shapes.1"') > svg.indexOf('data-opf-path="slides.0.blocks.0'));
assert.match(svg, /aria-label="Acme"/);

const bytes = await toPptx(deck), entries = unzipSync(bytes), part = 'ppt/slides/slide1.xml', xml = strFromU8(entries[part]);
const pictures = xml.match(/<p:pic>[\s\S]*?<\/p:pic>/g);
assert.equal(pictures.length, 3);
assert.match(pictures[0], /name="OPF shape slides\.0\.shapes\.0"[^>]*descr="Harbor"/);
assert.match(pictures[0], /<a:off x="609600" y="685800"\/><a:ext cx="4876800" cy="3429000"\/>/);
assert.match(pictures[0], /alphaModFix amt="40000"/);
assert.match(pictures[2], /prst="ellipse"/);
assert.match(pictures[2], /adec:decorative/);
assert.ok(xml.indexOf(pictures[0]) < xml.indexOf('Words'));
const back = await fromPptx(bytes);
assert.deepEqual(back.slides[0].shapes, shapes);
assert.equal(back.slides[0].blocks.length, 1);

// A picture with an outline of its own states its connection sites, which a connector names by index.
{
  const cut = {slides: [{title: 'Plan', shapes: [
    {id: 'cut', image: {src, alt: 'Cut', shape: {path: 'M0.5 0L1 1L0 1Z'}}, x: 0.1, y: 0.4, width: 0.2, height: 0.3},
    {id: 'next', image: {src, alt: 'Next'}, x: 0.6, y: 0.4, width: 0.2, height: 0.3},
    {connector: {from: 'cut', to: 'next'}}
  ]}]};
  const file = await toPptx(cut), page = strFromU8(unzipSync(file)[part]);
  const sites = [.../<a:cxnLst>([\s\S]*?)<\/a:cxnLst>/.exec(page)[1].matchAll(/<a:cxn ang="(\d+)">/g)].map(match => Number(match[1]) / 60000);
  assert.deepEqual(sites, [270, 180, 90, 0]);
  const [, x, width] = /<a:gd name="siteX3" fmla="\*\/ (\d+) w (\d+)"\/>/.exec(page);
  assert.ok(Math.abs(x / width - 0.75) < 0.001, "the end site is on the triangle's side, not on the frame");
  assert.ok(Number(/<a:stCxn id="\d+" idx="(\d+)"/.exec(page)[1]) < sites.length);
  assert.deepEqual((await fromPptx(file)).slides[0].shapes, cut.slides[0].shapes);
}

// Moved in PowerPoint: the picture stays on the overlay, where it was put.
entries[part] = strToU8(xml.replace('<a:off x="609600" y="685800"/>', '<a:off x="1219200" y="685800"/>'));
const moved = (await fromPptx(zipSync(entries))).slides[0];
assert.equal(moved.shapes[0].x, 0.1);
assert.equal(moved.shapes[0].layer, 'back');
assert.equal(moved.blocks.length, 1);

// What a picture cannot say is an error at the key, as is a picture's option on a shape.
const wrong = entry => errors({slides: [{title: 'A', shapes: [{x: 0, y: 0, width: 0.1, height: 0.1, ...entry}]}]}).map(finding => finding.path);
assert.deepEqual(wrong({image: {src}, text: 'No', fill: 'accent1'}), ['/slides/0/shapes/0/fill', '/slides/0/shapes/0/text']);
assert.deepEqual(wrong({shape: 'rectangle', fit: 'cover'}), ['/slides/0/shapes/0/fit']);
console.log('Overlay pictures: preview, native pictures, import and validation passed.');
