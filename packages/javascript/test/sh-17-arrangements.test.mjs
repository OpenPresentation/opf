// SH-17: the chevrons, process and vertical-process arrangements of a layout region (the gallery's chevrons and vertical-process layouts). The geometry is PowerPoint's Basic Chevron Process,
// Basic Process and Vertical Process, as the SH-17 sweep measured them through COM (fixtures/sh-17-powerpoint-geometry.json: 1 to 8 nodes
// in six frames each); the text is one size for all nodes, never below the list's role size; OPF draws its own row or column where
// PowerPoint's design does not hold the entries; and the safe domain decides whether the PPTX export writes live SmartArt.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import {
  ARRANGEMENT_MAX, ARRANGEMENTS, LIST_NOMINAL_SIZE, SMART_ART_DOMAIN, SMART_ART_LAYOUTS, SMART_ART_SCALES, arrangementPaint, applyColorTransform, chevronNodes,
  colorContrast, composeSlide, flowNodes, layoutTemplate, linearDesign, linearMargins, rightArrowPoints, smartArtUnavailable, verticalFlowNodes,
} from '../dist/composition.js';

const near = (actual, expected, message, tolerance = .01) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} is not ${expected}`);
const measured = JSON.parse(readFileSync(new URL('./fixtures/sh-17-powerpoint-geometry.json', import.meta.url), 'utf8'));
const rect = box => [box.x, box.y, box.width, box.height];

test('every measured frame: core lays the nodes and arrows out where PowerPoint does, within 0.01 pt', () => {
  // The measurements are keyed by the 0.34 arrangement names (flow, vertical-flow).
  const geometry = { chevrons: chevronNodes, flow: flowNodes, 'vertical-flow': verticalFlowNodes };
  for (const [kind, frames] of Object.entries(measured.layouts)) {
    assert.ok(frames.length >= 40, kind);
    for (const { width, height, count, shapes } of frames) {
      const { nodes, arrows } = geometry[kind]({ x: 0, y: 0, width, height }, count);
      // PowerPoint lists a flow's shapes node, arrow, node, ...
      const ours = nodes.flatMap((node, index) => [rect(node.box), ...(arrows[index] ? [rect(arrows[index].box)] : [])]);
      assert.equal(ours.length, shapes.length, `${kind} ${width} x ${height}, ${count}`);
      for (const [index, box] of ours.entries()) for (const [at, value] of box.entries()) near(value, shapes[index][at], `${kind} ${width} x ${height}, ${count}: shape ${index + 1} [${at}]`);
    }
  }
});

test('PowerPoint\'s scale is its binary search\'s last fitting step, not the closed form', () => {
  // Two chevrons: 538/1024 of the frame, where 1 / (0.9 n + 0.1) would be 538.95/1024 (0.74 pt wider at 800 pt).
  assert.equal(SMART_ART_SCALES.chevrons[1], 538 / 1024);
  assert.ok(Math.abs(800 / 1.9 - 800 * SMART_ART_SCALES.chevrons[1]) > .7);
  // Seven chevrons (6.4 widths) and six boxes (8 widths) are exact binary fractions, so the search lands on the closed form.
  assert.equal(SMART_ART_SCALES.chevrons[6], 1 / 6.4);
  assert.equal(SMART_ART_SCALES.process[5], 1 / 8);
  for (const scales of Object.values(SMART_ART_SCALES)) for (const value of scales) assert.equal(value * 8192, Math.round(value * 8192), 'a multiple of 1/8192');
  // One node squeezed by the frame's other side is 1023/1024 of it (COM: 799.22 of an 800 x 300 frame), its height the frame's.
  assert.deepEqual(rect(chevronNodes({ x: 0, y: 0, width: 800, height: 300 }, 1).nodes[0].box), [.391, 0, 799.219, 300]);
  assert.deepEqual(rect(flowNodes({ x: 0, y: 0, width: 800, height: 120 }, 1).nodes[0].box), [.391, 0, 799.219, 120]);
  assert.deepEqual(rect(verticalFlowNodes({ x: 0, y: 0, width: 600, height: 420 }, 1).nodes[0].box), [0, .205, 600, 419.59]);
});

test('the shapes: chevrons at their default point, boxes rounded at 10000, arrows the rightArrow PowerPoint draws', () => {
  const frame = { x: 0, y: 0, width: 800, height: 420 };
  const [chevron] = chevronNodes(frame, 4).nodes;
  assert.deepEqual([chevron.preset, chevron.adjust], ['chevron', 50000]);
  // The text rectangle is the chevron's own: between the notch and the point (PowerPoint's txXfrm), at the chevron's height.
  near(chevron.textBox.x - chevron.box.x, chevron.box.height / 2, 'notch');
  near(chevron.textBox.width, chevron.box.width - chevron.box.height, 'text width');
  assert.deepEqual(linearMargins('chevrons', false), [.315, .105, .105, .105]);
  assert.deepEqual(linearMargins('chevrons', true), [.105, .105, .315, .105]);
  const flow = flowNodes(frame, 4), [box] = flow.nodes;
  assert.deepEqual([box.preset, box.adjust], ['roundRect', 10000]);
  near(box.radius, .1 * box.box.height, 'corner');
  near(box.textBox.x - box.box.x, .29289 * box.radius, 'roundRect text inset');
  assert.equal(flow.arrows.length, 3);
  assert.deepEqual([flow.arrows[0].rotation, ...flow.arrows[0].adjust], [0, 60000, 50000]);
  const vertical = verticalFlowNodes(frame, 4);
  assert.equal(vertical.arrows[0].rotation, 90);
  // The arrow's outline: a stem 0.6 of its height, a head as long as half its smaller side, then turned about its center.
  const points = rightArrowPoints({ x: 0, y: 0, width: 40, height: 20 }, 0, [60000, 50000]);
  assert.deepEqual(points, [[0, 4], [30, 4], [30, 0], [40, 10], [30, 20], [30, 16], [0, 16]]);
  const down = rightArrowPoints({ x: 0, y: 0, width: 40, height: 20 }, 90, [60000, 50000]);
  assert.deepEqual(down[3], [20, 30], 'the tip points down');
});

test('OPF\'s own designs: PowerPoint\'s proportions, lines that span the region, rows that snake with a connector', () => {
  const area = { x: 0, y: 0, width: 1200, height: 500 }, span = node => [node.box.x, node.box.x + node.box.width];
  const row = linearDesign('chevrons', area, 4, 24);
  near(span(row.nodes[0])[0], 0, 'start'); near(span(row.nodes[3])[1], 1200, 'end');
  const mirrored = linearDesign('chevrons', area, 4, 24, true);
  assert.equal(mirrored.nodes[0].flip, true);
  near(span(mirrored.nodes[0])[1], 1200, 'the first chevron at the right in a right-to-left deck');
  // A flow's arrows are PowerPoint's: 0.212 x 0.248 of a box's width, in a room of 0.4 of it.
  const flow = linearDesign('process', area, 3, 24), w = flow.nodes[0].box.width;
  near(flow.nodes[1].box.x - (flow.nodes[0].box.x + w), .4 * w, 'room');
  near(flow.arrows[0].box.width, .212 * w, 'arrow length'); near(flow.arrows[0].box.height, .248 * w, 'arrow thickness');
  near(span(flow.nodes[2])[1], 1200, 'the boxes fill the width');
  // Each node takes the height its text needs, PowerPoint's proportion at least, centered.
  const short = linearDesign('process', area, 3, 24, false, 1, 40);
  near(short.nodes[0].box.height, .6 * w, 'at least 0.6 of a width tall');
  near(short.nodes[0].box.y + short.nodes[0].box.height / 2, 250, 'centered');
  // Five boxes in two rows: 3 and 2, the second row widened to span the region, running back, joined by a down arrow at the right.
  const two = linearDesign('process', area, 5, 24, false, 2);
  near(span(two.nodes[3])[1], 1200, 'the second row starts at the right'); near(span(two.nodes[4])[0], 0, 'and spans the region');
  assert.ok(two.nodes[3].box.width > two.nodes[0].box.width, 'a row of fewer boxes widens them');
  assert.deepEqual(two.arrows.map(arrow => [arrow.index, arrow.rotation]), [[0, 0], [1, 0], [2, 90], [3, 180]]);
  assert.ok(two.arrows[2].box.x > two.nodes[2].box.x, 'the connector under the end of the first row');
  // Chevrons wrap starting again at the left (a row breaks after a point); C03: every chevron is as wide as the full row's.
  const chevrons = linearDesign('chevrons', area, 5, 24, false, 2);
  near(span(chevrons.nodes[3])[0], 0, 'the second row starts at the left'); near(chevrons.nodes[4].box.width, chevrons.nodes[0].box.width, 'at the full row\'s width');
  assert.ok(span(chevrons.nodes[4])[1] < 1200 - 1, 'so the shorter row stops before the right edge');
  // A vertical flow's columns snake too: the second runs bottom to top, joined by a right arrow at the bottom.
  const column = linearDesign('vertical-process', { x: 0, y: 0, width: 600, height: 600 }, 5, 24, false, 2);
  assert.deepEqual(column.arrows.map(arrow => arrow.rotation), [90, 90, 0, 270]);
  assert.ok(column.nodes[3].box.y > column.nodes[4].box.y, 'the second column runs up');
  near(column.nodes[3].box.y + column.nodes[3].box.height, column.nodes[2].box.y + column.nodes[2].box.height, 'both columns end at the same bottom');
  // The compact form: rooms of two gaps with an arrow 0.6 of the room, no least height.
  const compact = linearDesign('process', area, 3, 24, false, 1, 40, true);
  near(compact.nodes[1].box.x - (compact.nodes[0].box.x + compact.nodes[0].box.width), 48, 'two gaps');
  near(compact.arrows[0].box.width, .6 * 48, 'arrow length');
  assert.ok(compact.nodes[0].box.height < .6 * compact.nodes[0].box.width, 'as tall as its text');
});

// 0.35 step 4: the gallery's process layout draws a short lone list as Basic Process (lh-07-step-badges.test.mjs). A region whose
// arrangement is `process` draws every lone list and list blocks so: the record of the 0.34 flow layout, kept here.
const basicProcess = { id: 'basic-process', name: 'Basic process', direction: 'column', regions: [{ name: 'title' }, { name: 'body', accepts: ['list'], max: 1, arrangement: 'process' }] };
const LAYOUTS = { ...gallery.layouts, 'basic-process': basicProcess };
const compose = (slide, layout = slide.layout) => composeSlide(slide, { layout: LAYOUTS[layout] });
// The layout of each linear arrangement: the gallery's chevrons and vertical-process, and the Basic Process record above.
const LAYOUT_OF = { chevrons: 'chevrons', process: 'basic-process', 'vertical-process': 'vertical-process' };
const adapted = (result) => result.diagnostics.filter(entry => entry.code === 'arrangement-adapted').map(entry => entry.message);

test('the gallery has a chevrons and a vertical-process layout, each a lone list in an arrangement region, and no flow layout', () => {
  assert.equal(gallery.layouts.flow, undefined);
  assert.equal(gallery.layouts['vertical-flow'], undefined);
  for (const kind of ['chevrons', 'process', 'vertical-process']) {
    const region = layoutTemplate(LAYOUTS[LAYOUT_OF[kind]]).regions.find(entry => entry.arrangement);
    assert.deepEqual([region.name, region.arrangement], ['body', kind]);
  }
  assert.deepEqual(ARRANGEMENTS.filter(kind => ['chevrons', 'process', 'vertical-process'].includes(kind)), ['chevrons', 'process', 'vertical-process']);
  assert.equal(SMART_ART_LAYOUTS.chevrons, 'urn:microsoft.com/office/officeart/2005/8/layout/chevron1');
  assert.equal(SMART_ART_LAYOUTS.process, 'urn:microsoft.com/office/officeart/2005/8/layout/process1');
  assert.equal(SMART_ART_LAYOUTS['vertical-process'], 'urn:microsoft.com/office/officeart/2005/8/layout/process2');
  assert.equal(ARRANGEMENT_MAX.chevrons, 8);
});

test('a lone list draws as PowerPoint\'s design, centered on its nodes at one size, never below the list\'s role size', () => {
  // C03, VPR-1: PowerPoint's chevrons and vertical process cover under half of these regions, so OPF's rows and columns fill them.
  for (const kind of ['chevrons', 'vertical-process']) {
    const [arrangement] = compose({ layout: LAYOUT_OF[kind], title: 'How we work', list: ['Plan', 'Build', 'Test', 'Ship'] }).arrangements;
    assert.equal(arrangement.design, 'opf', kind);
    assert.match(arrangement.instead, /covers under half of the region/, kind);
  }
  for (const kind of ['process']) {
    const items = ['Plan', 'Build', 'Test', 'Ship'];
    const result = compose({ layout: LAYOUT_OF[kind], title: 'How we work', list: items });
    const [arrangement] = result.arrangements, list = result.items.find(item => item.field === 'list');
    assert.deepEqual([arrangement.kind, arrangement.design, arrangement.align, arrangement.text], [kind, 'smartart', 'center', 'node'], kind);
    assert.deepEqual(arrangement.nodes.map(node => node.path), items.map((_, index) => `slides.0.list.${index}`));
    assert.equal(arrangement.arrows?.length ?? 0, kind === 'chevrons' ? 0 : 3);
    assert.ok(arrangement.fontSize >= LIST_NOMINAL_SIZE - 1e-6, `${kind} size ${arrangement.fontSize}`);
    assert.ok(list.listColumns.every(column => column.text.fontSize === arrangement.fontSize));
    assert.deepEqual(adapted(result), []);
    // The text block is centered in the node's text rectangle less its margins (a chevron's is larger at its start).
    const [left, top, right, bottom] = arrangement.margins;
    for (const [index, column] of list.listColumns.entries()) {
      const node = arrangement.nodes[index];
      near(column.box.x, node.textBox.x + left, `${kind} entry ${index} start`, .05);
      near(column.box.y + column.box.height / 2, node.textBox.y + top + (node.textBox.height - top - bottom) / 2, `${kind} entry ${index} centered`, .05);
      assert.ok(column.box.x + column.box.width <= node.textBox.x + node.textBox.width - right + 1e-6);
    }
    if (kind === 'chevrons') near(left, .315 * arrangement.fontSize, 'start margin');
  }
});

test('long entries draw OPF\'s design, a right-to-left deck mirrors it, and what no design holds stays a list', () => {
  const long = ['Research the whole market first', 'Design the pilot with two teams', 'Run it'];
  const chevrons = compose({ layout: 'chevrons', title: 'Long', list: long });
  assert.equal(chevrons.arrangements[0].design, 'opf');
  assert.match(chevrons.arrangements[0].instead, /Basic Chevron Process|wraps/);
  assert.ok(chevrons.arrangements[0].fontSize >= LIST_NOMINAL_SIZE - 1e-6);
  const arabic = composeSlide({ layout: 'basic-process', title: 'العملية', list: ['الرؤية', 'الأهداف', 'البرامج'] }, { layout: basicProcess, direction: 'rtl' });
  const [flow] = arabic.arrangements;
  assert.ok(flow.nodes[0].box.x > flow.nodes[2].box.x, 'the first box at the right');
  assert.ok(flow.arrows.every(arrow => arrow.rotation === 180), 'arrows point left');
  assert.match(adapted(compose({ layout: 'basic-process', title: 'T', list: ['A', 'B'], numbering: 'numbers' }))[0], /a numbered list/);
  const nine = compose({ layout: 'chevrons', title: 'T', list: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] });
  assert.equal(nine.arrangements, undefined);
  assert.match(adapted(nine)[0], /A row of chevrons draws a list .* more than 8 chevrons/);
});

test('list blocks are the entries: each on a card of the design, arrows between, one size, the bullets kept; a card grid where they do not fit', () => {
  const blocks = [{ list: ['Interview users', 'Map the journey'] }, { list: ['Prototype', 'Test with five teams'] }, { list: ['Decide', 'Plan the rollout'] }];
  for (const kind of ['chevrons', 'process', 'vertical-process']) {
    const result = compose({ layout: LAYOUT_OF[kind], title: 'Three workstreams', blocks });
    const [arrangement] = result.arrangements, lists = result.items.filter(item => item.field === 'list');
    assert.deepEqual([arrangement.kind, arrangement.design, arrangement.paint, arrangement.align], [kind, 'opf', 'card', 'start'], kind);
    assert.equal(arrangement.nodes.length, 3);
    assert.equal(arrangement.arrows?.length ?? 0, kind === 'chevrons' ? 0 : 2, `${kind}: arrows between the cards`);
    assert.match(arrangement.instead, /lists, which a SmartArt node does not hold/);
    assert.equal(new Set(lists.map(list => list.text.fontSize)).size, 1, `${kind}: one size`);
    assert.ok(lists[0].text.fontSize >= LIST_NOMINAL_SIZE - 1e-6, `${kind}: never below the role size`);
    assert.ok(lists.every(list => list.text.listEntries.every(entry => !entry.marker.none)), `${kind}: the bullets kept`);
    for (const [index, list] of lists.entries()) {
      const node = arrangement.nodes[index].box;
      assert.ok(list.box.x >= node.x && list.box.x + list.box.width <= node.x + node.width + 1e-6 && list.box.y >= node.y - 1e-6 && list.box.y + list.box.height <= node.y + node.height + 1e-6, `${kind}: list ${index} on its card`);
    }
  }
  // Lists no design holds at their size keep the region's composition (pagination splits them), with the finding.
  const long = Array.from({ length: 3 }, () => ({ list: Array.from({ length: 7 }, (_, index) => `Item ${index + 1}: customers told us onboarding took too long, so we rebuilt it around them`) }));
  const crowded = compose({ layout: 'basic-process', title: 'Long', blocks: long });
  assert.equal(crowded.arrangements, undefined);
});

test('the arrows\' paint: a soft tint of the primary, 40% lighter, a color SmartArt\'s colors part names exactly', () => {
  const paint = arrangementPaint('#1F6FB2', '#FFFFFF', '#111111', colorContrast, { light1: '#FFFFFF', dark1: '#111111' });
  assert.deepEqual([paint.arrow.slot, paint.arrow.lumMod, paint.arrow.lumOff], ['accent1', 60000, 40000]);
  assert.equal(paint.arrow.hex, '#79A9D1', '40% of the way to white');
});

test('the SmartArt domain of the linear arrangements', () => {
  const candidate = (kind, extra = {}) => ({ kind, count: 4, frame: kind === 'vertical-process' ? { x: 0, y: 0, width: 684, height: 605 } : { x: 0, y: 0, width: 1165, height: 515 }, rtl: false, nodes: Array.from({ length: 4 }, () => ({ lines: 1, stable: true })), ...extra });
  for (const kind of ['chevrons', 'process']) assert.equal(smartArtUnavailable(candidate(kind)), undefined, kind);
  assert.equal(smartArtUnavailable(candidate('vertical-process', { frame: { x: 0, y: 0, width: 684, height: 605 } })), undefined);
  for (const kind of ['chevrons', 'process', 'vertical-process']) {
    assert.match(smartArtUnavailable(candidate(kind, { count: SMART_ART_DOMAIN.count[kind] + 1 })), /outside the compared/);
    assert.match(smartArtUnavailable(candidate(kind, { rtl: true })), /right-to-left/);
    assert.match(smartArtUnavailable(candidate(kind, { script: 'cjk' })), /Japanese/);
    // A node nearly full of text, and a frame dense with large text, are what the sweep found PowerPoint lays out or sets otherwise.
    assert.match(smartArtUnavailable(candidate(kind, { fill: .97 })), /fills 97% of its node's height/);
    assert.match(smartArtUnavailable(candidate(kind, { ink: .09 })), /covers 9% of the frame/);
  }
  // The domain the sweep passed (docs/smartart.md).
  assert.deepEqual([SMART_ART_DOMAIN.count.chevrons, SMART_ART_DOMAIN.count.process, SMART_ART_DOMAIN.count['vertical-process']], [6, 6, 4]);
  assert.match(smartArtUnavailable(candidate('process', { frame: { x: 0, y: 0, width: 1200, height: 400 } })), /proportions \(3\.00 : 1\)/);
  // Pyramids and matrices keep SH-09's domain: no fill or ink limit.
  assert.equal(smartArtUnavailable({ kind: 'pyramid', count: 4, frame: { x: 0, y: 0, width: 1000, height: 500 }, rtl: false, nodes: Array.from({ length: 4 }, () => ({ lines: 1, stable: true })), fill: 1, ink: .5 }), undefined);
});
