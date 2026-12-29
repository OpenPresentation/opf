// E3: the size PowerPoint draws a shape's text at is the size the preview drew it at. A written run size is written as drawn (as
// written when the box holds the lines, under the 12 pt floor too, shrunk only when the lines do not fit), and engine-sized text writes
// the size core fitted, for overlay shapes and shape blocks alike. Every run's `sz` equals the preview fragment's size in points.
import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';
import { composeSlide } from '@openpresentation/opf/composition';
import { toPptx } from '../dist/index.js';

const decode = (bytes) => new TextDecoder().decode(bytes);
const pill = (x, height, text, fontSize, extra = {}) => ({ shape: 'roundedRectangle', x, y: 0.3, width: 0.18, height, text: [{ text, fontSize }], ...extra });
const slides = [
  {
    title: 'Overlay sizes',
    shapes: [
      pill(0.04, 0.035, 'Discovery', 12),
      pill(0.27, 0.035, 'Design review', 18),
      pill(0.5, 0.06, 'A footnote', 9.6),
      { shape: 'chevron', x: 0.73, y: 0.3, width: 0.2, height: 0.16, text: 'Engine sized' },
      { shape: 'rectangle', x: 0.04, y: 0.6, width: 0.4, height: 0.12, text: [{ text: 'Mixed ', fontSize: 14 }, { text: 'sizes', fontSize: 20 }] },
    ],
  },
  {
    title: 'Block sizes',
    blocks: [
      { blocks: [{ shape: 'rectangle', text: [{ text: 'Total market', fontSize: 18 }] }, { text: 'A note beside it.' }] },
      { blocks: [{ shape: 'rectangle', text: 'Engine sized label' }, { text: 'Another note.' }] },
    ],
  },
];
const deck = { name: 'E3', language: 'en-US', slides };
const files = unzipSync(await toPptx(deck));
let checked = 0;
for (const [slideIndex, slide] of slides.entries()) {
  const xml = decode(files[`ppt/slides/slide${slideIndex + 1}.xml`]);
  const exported = new Map([...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map((match) => [match[0].match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1], match[0]]));
  const composed = composeSlide(slide, { presentation: deck, slideIndex });
  const entries = [...(composed.overlayShapes ?? []).filter((entry) => entry.kind === 'shape'), ...composed.items.filter((item) => item.field === 'shape')];
  for (const entry of entries) {
    const shape = exported.get(`OPF shape ${entry.path}`);
    assert.ok(shape, `${entry.path}: exported (${[...exported.keys()].join(', ')})`);
    const written = [...shape.matchAll(/<a:rPr\b[^>]*\bsz="(\d+)"/g)].map((match) => Number(match[1]));
    // A rich run split over two lines is one run in the file and two fragments in the preview: compare the sizes, not the counts.
    const drawn = entry.text.richLines ? entry.text.richLines.flatMap((line) => line.fragments.filter((fragment) => fragment.text.trim()).map((fragment) => Math.round(fragment.fontSize * 75))) : [Math.round(entry.text.fontSize * 75)];
    assert.ok(written.length > 0, `${entry.path}: runs carry sz`);
    assert.deepEqual([...new Set(written)].sort(), [...new Set(drawn)].sort(), `${entry.path}: sz equals the preview size`);
    checked++;
  }
  if (slideIndex === 0) {
    const sizes = (name) => [...exported.get(`OPF shape ${name}`).matchAll(/<a:rPr\b[^>]*\bsz="(\d+)"/g)].map((match) => Number(match[1]));
    assert.deepEqual(sizes('slides.0.shapes.0'), [1200], '12 pt in a thin pill is written as 12 pt');
    assert.ok(sizes('slides.0.shapes.1')[0] < 1800, 'an 18 pt label too tall for its pill is written at the shrunk size');
    assert.deepEqual(sizes('slides.0.shapes.2'), [960], '9.6 pt stays 9.6 pt, under the floor');
    assert.deepEqual(sizes('slides.0.shapes.4'), [1400, 2000], 'mixed written sizes stay as written');
  }
}
assert.equal(checked, 7);
console.log(`E3 shape text size: ${checked} shapes write the size the preview draws`);
