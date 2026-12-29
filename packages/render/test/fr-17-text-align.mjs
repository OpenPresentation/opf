// FR-17: horizontal text alignment in the SVG preview: a text block, a metric, a shape block and an overlay shape draw their text at the
// edge `align` names (start, center, end), a run's `align` aligns its paragraph, and in a right-to-left deck start is the right edge.
import assert from 'node:assert/strict';
import { toSvg } from '../dist/index.js';

const deck = (slide, language = 'en-US') => ({ name: 'Align', language, slides: [slide] });
// Every drawn line of text: its anchor, x, and what it says.
const lines = (svg) => [...svg.matchAll(/<text([^>]*)>([\s\S]*?)<\/text>/g)].map(([, attributes, body]) => ({
  anchor: /text-anchor="(\w+)"/.exec(attributes)?.[1] ?? 'start',
  x: Number(/\bx="([\d.]+)"/.exec(attributes)?.[1]),
  text: body.replace(/<[^>]+>/g, ''),
}));
const line = (svg, text) => lines(svg).find((entry) => entry.text.includes(text));

// A text block aligned at the end, in the middle and at the start.
{
  const svg = toSvg(deck({ title: 'Plan', blocks: [{ text: 'Aligned at the end', align: 'end' }, { text: 'Aligned in the middle', align: 'center' }] }), 1);
  assert.equal(line(svg, 'Aligned at the end').anchor, 'end');
  assert.equal(line(svg, 'Aligned in the middle').anchor, 'middle');
}

// A metric aligned at the start sits at the content's start edge, one aligned at the end at its end edge.
{
  const start = toSvg(deck({ title: 'Plan', metric: { value: '42%', label: 'Margin' } }), 1);
  const aligned = toSvg(deck({ title: 'Plan', blocks: [{ metric: { value: '42%', label: 'Margin' }, align: 'end' }, { text: 'Next to it' }] }), 1);
  assert.ok(line(aligned, '42%').x > line(start, '42%').x, 'a metric aligned at the end draws past where the default draws it');
  assert.equal(line(aligned, '42%').anchor, 'end');
  assert.equal(line(aligned, 'Margin').anchor, 'end');
}

// A shape block and an overlay shape: centered by default, at the start or end edge of the text rectangle with `align`, off the shape's edge by the padding.
{
  const slide = { title: 'Plan', shapes: [
    { shape: { name: 'rightArrow', padding: { start: 24 } }, x: 0.04, y: 0.55, width: 0.47, height: 0.12, align: 'start', text: 'Plan the rollout' },
    { shape: 'rectangle', x: 0.55, y: 0.55, width: 0.4, height: 0.12, align: 'end', text: 'At the end' },
    { shape: 'rectangle', x: 0.55, y: 0.75, width: 0.4, height: 0.12, text: 'In the middle' },
  ] };
  const svg = toSvg(deck(slide), 1);
  const start = line(svg, 'Plan the rollout');
  assert.equal(start.anchor, 'start');
  assert.ok(start.x >= 0.04 * 1280 + 24 - 0.5, `start-aligned text sits off the edge by the padding (${start.x})`);
  assert.equal(line(svg, 'At the end').anchor, 'end');
  assert.equal(line(svg, 'In the middle').anchor, 'middle');
}

// A shape block aligns the same way, and a run's align aligns its paragraph: a quote centered over an attribution at the end edge.
{
  const slide = { title: 'Quote', blocks: [{ shape: 'roundedRectangle', align: 'start', text: [{ text: 'A quote worth keeping\n', align: 'center' }, { text: 'Ada Lovelace', align: 'end' }] }] };
  const svg = toSvg(deck(slide), 1);
  assert.equal(line(svg, 'A quote worth keeping').anchor, 'middle');
  assert.equal(line(svg, 'Ada Lovelace').anchor, 'end');
  const plain = toSvg(deck({ title: 'Quote', blocks: [{ shape: 'roundedRectangle', align: 'start', text: 'One paragraph' }] }), 1);
  assert.equal(line(plain, 'One paragraph').anchor, 'start');
}

// Right-to-left: start is the right edge, end the left edge.
{
  const slide = { title: 'الخطة', shapes: [
    { shape: 'rectangle', x: 0.1, y: 0.5, width: 0.8, height: 0.2, align: 'start', text: 'نص عربي قصير' },
    { shape: 'rectangle', x: 0.1, y: 0.75, width: 0.8, height: 0.2, align: 'end', text: 'نهاية السطر' },
  ] };
  const svg = toSvg(deck(slide, 'ar-SA'), 1);
  const start = line(svg, 'نص عربي قصير'), end = line(svg, 'نهاية السطر');
  assert.ok(start.x > 640 && end.x < 640, `start at the right (${start.x}), end at the left (${end.x})`);
}

// A deck without align draws its shape text centered, as before.
{
  const svg = toSvg(deck({ title: 'Plan', blocks: [{ shape: 'roundedRectangle', text: 'Centered' }] }), 1);
  assert.equal(line(svg, 'Centered').anchor, 'middle');
}
// A quote takes align: its own, else its group's, else design.align, as the PPTX export writes its lines (a quote card included). A quote
// with none starts at the start edge, as before.
{
  const quote = { text: 'One page for the whole plan.', attribution: 'Pilot team' };
  assert.equal(line(toSvg(deck({ title: 'Plan', blocks: [{ quote }] }), 1), 'One page').anchor, 'start');
  assert.equal(line(toSvg(deck({ title: 'Plan', blocks: [{ quote, align: 'center' }] }), 1), 'One page').anchor, 'middle');
  const grouped = toSvg(deck({ title: 'Plan', blocks: [{ align: 'end', blocks: [{ quote }, { text: 'Beside it' }] }] }), 1);
  assert.equal(line(grouped, 'One page').anchor, 'end');
  assert.equal(line(grouped, 'Pilot team').anchor, 'end');
  const card = toSvg({ ...deck({ title: 'Plan', blocks: [{ text: 'A' }, { metric: { value: '9', label: 'B' } }, { quote, align: 'end' }, { text: 'C' }] }), design: { align: 'center' } }, 1);
  assert.equal(line(card, 'One page').anchor, 'end');
}
console.log('fr-17-text-align ok');
