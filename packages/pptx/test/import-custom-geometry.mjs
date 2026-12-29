// I7 (decks study, shapes program): custom geometry imports in command order.
// - The importer read a:path through an object that grouped its commands by element name (every moveTo, then every lnTo, then every
//   cubicBezTo), so an outline icon came back as a zigzag. It now reads the commands in document order, with every subpath.
// - The fill and stroke modes of each a:path (fill="none", stroke="0") decide what the imported shape paints; several a:path elements in one
//   geometry join into one path when they paint alike.
// - No custom-geometry shape is dropped: a geometry is reported (`shape-property-dropped`) only for what OPF cannot draw, never for its commands.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';
import {readCustomGeometry} from '../dist/shape-import.js';

const commands = d => String(d).match(/[MLCQAZ]/gi).join('');
const numbers = d => String(d).match(/-?\d*\.?\d+(?:e-?\d+)?/gi).map(Number);
const near = (actual, expected, label) => {
  assert.equal(actual.length, expected.length, `${label}: number count`);
  actual.forEach((value, index) => assert.ok(Math.abs(value - expected[index]) < 0.002, `${label}: ${value} is not near ${expected[index]} at ${index}`));
};

// 1. An outline icon (two subpaths, lines and curves interleaved) on a 24 by 24 grid survives export and import in command order.
{
  const icon = {d: 'M4 6 L12 2 C16 2 20 5 20 10 L20 18 Q20 22 16 22 L8 22 C5 22 4 20 4 17 Z M9 11 L15 11 L12 16 Z', viewBox: '0 0 24 24'};
  const deck = {name: 'Icon outline', slides: [{title: 'An outline icon', shapes: [{x: 0.4, y: 0.3, width: 0.2, height: 0.35, shape: {path: icon, fill: 'none', stroke: {color: 'accent1', width: 2}}}]}]};
  for (const provenance of [undefined, false]) {
    const diagnostics = [];
    const imported = await fromPptx(await toPptx(deck, provenance === false ? {provenance: false} : {}), {onDiagnostic: item => diagnostics.push(item)});
    const [{shape}] = imported.slides[0].shapes;
    const d = typeof shape.path === 'string' ? shape.path : shape.path.d;
    // The export writes the quadratic curve as a cubic one (DrawingML has both; the writer uses one); the order is what matters.
    assert.match(commands(d), /^MLCL[QC]LCZMLLZ$/i, `provenance ${provenance}: the commands keep their order and both subpaths`);
    assert.equal(shape.fill, 'none', 'the outline stays unfilled');
    assert.deepEqual(diagnostics.filter(item => item.code === 'shape-property-dropped'), [], 'nothing of the geometry is reported as dropped');
  }
}

// 2. PowerPoint's form: several a:path elements, an unfilled outline path (fill="none") over a filled path without a stroke (stroke="0"),
//    quadBezTo, arcTo and close, read in document order.
{
  const path = (attributes, inner) => `<a:path ${attributes}>${inner}</a:path>`;
  const geometry = `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst>${
    path('w="100" h="100" stroke="0"', '<a:moveTo><a:pt x="0" y="50"/></a:moveTo><a:lnTo><a:pt x="50" y="0"/></a:lnTo><a:quadBezTo><a:pt x="100" y="0"/><a:pt x="100" y="50"/></a:quadBezTo><a:lnTo><a:pt x="50" y="100"/></a:lnTo><a:close/>')}${
    path('w="100" h="100" fill="none"', '<a:moveTo><a:pt x="20" y="50"/></a:moveTo><a:arcTo wR="30" hR="30" stAng="10800000" swAng="10800000"/><a:lnTo><a:pt x="20" y="50"/></a:lnTo>')}</a:pathLst></a:custGeom>`;
  const parsed = {
    'a:pathLst': {'a:path': [
      {w: '100', h: '100', stroke: '0', 'a:moveTo': {'a:pt': {x: '0', y: '50'}}, 'a:lnTo': [{'a:pt': {x: '50', y: '0'}}, {'a:pt': {x: '50', y: '100'}}], 'a:quadBezTo': {'a:pt': [{x: '100', y: '0'}, {x: '100', y: '50'}]}, 'a:close': ''},
      {w: '100', h: '100', fill: 'none', 'a:moveTo': {'a:pt': {x: '20', y: '50'}}, 'a:arcTo': {wR: '30', hR: '30', stAng: '10800000', swAng: '10800000'}, 'a:lnTo': {'a:pt': {x: '20', y: '50'}}}
    ]}
  };
  // The object form (no command order) still reads, part by part.
  const read = readCustomGeometry(parsed, {cx: 100, cy: 100});
  assert.equal(read.parts.length, 2, 'one part per a:path');
  assert.deepEqual(read.parts.map(part => [part.fill, part.stroke]), [[true, false], [false, true]], 'the fill and stroke modes of each a:path');

  // A one-slide PowerPoint deck with that geometry: the exporter's own package with the shape's geometry replaced by PowerPoint's.
  const source = {name: 'PowerPoint geometry', slides: [{title: 'Two paths', shapes: [{x: 0.3, y: 0.3, width: 0.3, height: 0.3, shape: { path: 'M0 0 L1 0 L1 1 Z', fill: 'accent2', stroke: {color: 'accent1', width: 2} }}]}]};
  const files = unzipSync(await toPptx(source, {provenance: false}));
  const slidePath = Object.keys(files).find(name => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  const xml = strFromU8(files[slidePath]);
  assert.match(xml, /<a:custGeom>[\s\S]*?<\/a:custGeom>/);
  files[slidePath] = strToU8(xml.replace(/<a:custGeom>[\s\S]*?<\/a:custGeom>/, geometry));
  const diagnostics = [];
  const imported = await fromPptx(zipSync(files), {onDiagnostic: item => diagnostics.push(item)});
  const shapes = imported.slides[0].shapes ?? [];
  assert.equal(shapes.length, 1, 'the shape imports, it is not dropped');
  const reported = diagnostics.filter(item => item.code === 'shape-property-dropped');
  // Two paths that paint differently (one only filled, one only stroked) are one OPF path that paints both: the difference is reported.
  assert.deepEqual(reported.map(item => item.property), ['custom path fill or stroke mode'], 'only the mixed paint mode is reported');
  const d = typeof shapes[0].shape.path === 'string' ? shapes[0].shape.path : shapes[0].shape.path.d;
  // The quadratic curve stays quadratic; the half-turn arc becomes two cubic segments (one per quarter turn).
  assert.match(commands(d), /^MLQLZMCCL$/i, 'every command of both paths in document order');
  near(numbers(d).slice(0, 4), [0, 0.5, 0.5, 0], 'the first subpath starts where PowerPoint put it');
}

// 3. A path PowerPoint marks unfilled (fill="none") imports as an outline, and one marked without a stroke (stroke="0") as a filled shape
//    without an outline, whatever the shape's own fill and line say.
{
  const source = {name: 'Modes', slides: [{title: 'Modes', shapes: [
    {x: 0.1, y: 0.3, width: 0.3, height: 0.3, shape: { path: 'M0 0 L1 0 L1 1 Z', fill: 'accent2', stroke: {color: 'accent1', width: 2} }},
    {x: 0.6, y: 0.3, width: 0.3, height: 0.3, shape: { path: 'M0 0 L1 0 L1 1 Z', fill: 'accent2', stroke: {color: 'accent1', width: 2} }}
  ]}]};
  const files = unzipSync(await toPptx(source, {provenance: false}));
  const slidePath = Object.keys(files).find(name => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  let count = 0;
  files[slidePath] = strToU8(strFromU8(files[slidePath]).replace(/<a:path\b([^>]*)>/g, (_match, attributes) => `<a:path${attributes.replace(/\s(fill|stroke)="[^"]*"/g, '')} ${count++ === 0 ? 'fill="none"' : 'stroke="0"'}>`));
  assert.equal(count, 2);
  const imported = await fromPptx(zipSync(files));
  const [outline, filled] = imported.slides[0].shapes.map(entry => entry.shape);
  assert.equal(outline.fill, 'none', 'fill="none" imports as an outline');
  assert.deepEqual(outline.stroke?.color, 'accent1', 'the outline keeps its line');
  assert.equal(filled.stroke, 'none', 'stroke="0" imports without an outline');
  assert.equal(filled.fill, 'accent2', 'the filled path keeps its fill');
}

console.log('import-custom-geometry passed: an outline icon keeps its command order and subpaths, PowerPoint paths read in document order with their paint modes, mixed modes are reported.');
