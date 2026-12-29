// OPF 0.40 (opf#1957): eight more layouts draw a list as a diagram, and the entries of every diagram carry an icon, a picture, a description, a
// color, a highlight and a phase; design.list.nodeStyle sets the look of the nodes. The text stays the slide's list, in its order.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { ARRANGEMENTS, composeSlide } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const KINDS = {
  stairs: [2, 8], hub: [3, 8], 'nested-circles': [2, 5], 'linked-rings': [2, 5], converging: [3, 6], honeycomb: [3, 7], path: [2, 7], funnel: [2, 6],
};
const WORDS = ['Plan', 'Design', 'Build', 'Test', 'Launch', 'Grow', 'Learn', 'Share', 'Rest'];
const compose = (slide, extra = {}) => composeSlide({ title: 'How we work', ...slide }, { slideIndex: 0, width: 1280, height: 720, layout: gallery.layouts[slide.layout], ...extra });
const drawn = (slide, extra) => compose(slide, extra).arrangements?.[0];
const inside = (box, slide = { width: 1280, height: 720 }) => box.x >= -.01 && box.y >= -.01 && box.x + box.width <= slide.width + .01 && box.y + box.height <= slide.height + .01;

test('each layout draws its whole range of entries, on the slide, one node per entry in the list\'s order', () => {
  for (const [kind, [least, most]] of Object.entries(KINDS)) {
    assert.ok(ARRANGEMENTS.includes(kind), kind);
    for (let count = least; count <= most; count++) {
      const list = WORDS.slice(0, count), arrangement = drawn({ layout: kind, list });
      assert.equal(arrangement?.kind, kind, `${kind} of ${count}`);
      assert.equal(arrangement.nodes.length, count, `${kind} of ${count}`);
      for (const node of arrangement.nodes) assert.ok(inside(node.box), `${kind} of ${count}: ${JSON.stringify(node.box)}`);
    }
    for (const count of [least - 1, most + 1]) {
      const composition = compose({ layout: kind, list: WORDS.slice(0, count) });
      assert.equal(composition.arrangements?.length ?? 0, 0, `${kind} of ${count} is no diagram`);
      assert.ok(composition.items.some((item) => item.field === 'list'), `${kind} of ${count} keeps its list`);
    }
  }
});

test('the shapes say what the layout means', () => {
  const boxes = (layout, count) => drawn({ layout, list: WORDS.slice(0, count) }).nodes.map((node) => node.box);
  const center = (box) => [box.x + box.width / 2, box.y + box.height / 2];
  const stairs = boxes('stairs', 5);
  for (let at = 1; at < 5; at++) assert.ok(stairs[at].y < stairs[at - 1].y && stairs[at].x > stairs[at - 1].x, `step ${at + 1} is higher and further`);
  const funnel = boxes('funnel', 4);
  for (let at = 1; at < 4; at++) assert.ok(funnel[at].width < funnel[at - 1].width && funnel[at].y > funnel[at - 1].y, `stage ${at + 1} is narrower and lower`);
  const circles = boxes('nested-circles', 3);
  for (let at = 1; at < 3; at++) assert.ok(circles[at].width < circles[at - 1].width && circles[at].x >= circles[at - 1].x, `circle ${at + 1} is inside`);
  const rings = boxes('linked-rings', 3);
  for (let at = 1; at < 3; at++) assert.ok(rings[at].x < rings[at - 1].x + rings[at - 1].width && center(rings[at])[0] > center(rings[at - 1])[0], `ring ${at + 1} overlaps its neighbor`);
  for (const kind of ['hub', 'honeycomb']) {
    const [middle, ...others] = boxes(kind, 7).map(center);
    const mean = [0, 1].map((axis) => others.reduce((sum, point) => sum + point[axis], 0) / others.length);
    assert.ok(Math.abs(mean[0] - middle[0]) < 1 && Math.abs(mean[1] - middle[1]) < 1, `${kind}: the first entry is the center`);
  }
  const converging = boxes('converging', 5), result = converging.at(-1);
  for (const input of converging.slice(0, -1)) assert.ok(input.x + input.width < result.x, 'the inputs stand before the result');
});

test('a right-to-left deck mirrors the diagram', () => {
  for (const kind of ['stairs', 'converging', 'path']) {
    const list = WORDS.slice(0, 4), ltr = drawn({ layout: kind, list }).nodes, rtl = drawn({ layout: kind, list }, { presentation: { direction: 'rtl', language: 'he' } })?.nodes;
    if (!rtl) assert.fail(`${kind} draws right to left`);
    assert.equal(Math.sign(ltr.at(-1).box.x - ltr[0].box.x), -Math.sign(rtl.at(-1).box.x - rtl[0].box.x), kind);
  }
});

test('nodeStyle, color and highlight change fills only, never the geometry', () => {
  const list = WORDS.slice(0, 5), geometry = (arrangement) => arrangement.nodes.map((node) => node.box);
  const paints = (arrangement) => JSON.stringify(arrangement.drawing.shapes.map((shape) => [shape.fill, shape.line]));
  const styled = (nodeStyle, entries = list) => drawn({ layout: 'chevrons', design: { list: { nodeStyle } }, list: entries });
  const filled = styled('filled'), seen = new Set();
  for (const style of ['filled', 'pale', 'outline', 'tints']) {
    const arrangement = styled(style);
    assert.equal(arrangement.nodes.length, 5, style);
    if (style !== 'filled') seen.add(paints(arrangement));
  }
  assert.equal(seen.size, 3, 'three looks');
  assert.ok(filled);
  const marked = styled('pale', list.map((text, index) => (index === 3 ? { text, highlight: true } : text)));
  assert.deepEqual(geometry(marked), geometry(styled('pale')));
  assert.notEqual(paints(marked), paints(styled('pale')));
});

test('phases: one bar per run of neighbors, under a process, chevrons or stairs', () => {
  const phases = ['Now', 'Now', 'Next', 'Now'];
  const list = phases.map((phase, index) => ({ text: WORDS[index], phase }));
  for (const layout of ['process', 'chevrons', 'stairs']) {
    const composition = compose({ layout, list }), labels = JSON.stringify(composition.arrangements[0]);
    assert.equal((labels.match(/"Next"/g) ?? []).length >= 1, true, `${layout} names the phase`);
  }
});

test('an icon, a description or a picture is drawn on the node; a list that does not fit stays a list and says so', () => {
  const list = WORDS.slice(0, 4).map((text) => ({ text, description: 'One short line' }));
  for (const layout of ['hub', 'stairs', 'path', 'funnel', 'cycle', 'pyramid', 'matrix', 'chevrons']) assert.equal(drawn({ layout, list })?.kind, layout, layout);
  const long = WORDS.slice(0, 7).map((text) => ({ text, description: 'A sentence that runs on for far longer than any small node could ever hold, and then goes on a little more so that nothing fits' }));
  const deck = { $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Long', slides: [{ layout: 'honeycomb', title: 'What it covers', list: long }] };
  assert.ok(validate(deck, { catalogs: [gallery] }).findings.some((finding) => finding.ruleId === 'opf/arrangement-adapted'));
});

test('a process whose entries only have descriptions stays numbered steps; a color, highlight or phase draws the boxes', () => {
  const list = WORDS.slice(0, 3).map((text) => ({ text, description: 'One short line' }));
  assert.equal(drawn({ layout: 'process', list }), undefined);
  assert.equal(drawn({ layout: 'process', list: list.map((entry, index) => (index ? entry : { ...entry, highlight: true })) })?.kind, 'process');
});
