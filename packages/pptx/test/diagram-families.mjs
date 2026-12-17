// The diagram families OPF lays out itself (chord, circle packing, arc and tile map) in PowerPoint. Core draws them in pele's
// dialect, so the export writes them as it writes pele's families: one group of native shapes named after the diagram, a node shape
// per group, circle, item or tile with its name, the ribbons and arcs as freeforms, and the authored value in OPF_DIAGRAM_V1, so
// import reads the source back. diagrams: "picture" writes one SVG picture that imports back the same way.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';

const FIXED = {seed: 1, timestamp: '2026-01-01T00:00:00Z', zipDate: '2026-01-01T00:00:00Z'};
let checked = 0;
const CHORD = {source: 'chord-beta\nDesign,Engineering,18\nEngineering,Support,9\nSupport,Design,6\nSales,Engineering,11', alt: 'Work handed between four teams.'};
const PACK = 'pack-beta\n"Product"\n  "Search": 14\n  "Editor": 22\n"Platform"\n  "Storage": 12\n  "Billing": 6';
const ARC = 'arc\nnodes Plan, Design, Build, Launch\nPlan,Design\nDesign,Build\nPlan,Launch';
const TILES = {source: 'tilemap-beta\nNorth,2,1,12\nWest,1,2,30\nCenter,2,2,45\nEast,3,2,18\nSouth,2,3,7', alt: 'Five regions; Center has the most.'};
const deck = {name: 'Diagram families', language: 'en-US', slides: [
  {title: 'Chord', diagram: CHORD},
  {title: 'Packing', diagram: PACK},
  {title: 'Arc', blocks: [{text: 'Steps from plan to launch.'}, {diagram: ARC}]},
  {title: 'Tiles', design: {variant: 'dark1'}, diagram: TILES},
]};
const shapes = xml => [...xml.matchAll(/<p:(sp|cxnSp)>[\s\S]*?<\/p:\1>/g)].map(([part, kind]) => ({
  kind, part, name: /name="([^"]+)"/.exec(part)?.[1], preset: /<a:prstGeom prst="(\w+)"/.exec(part)?.[1], custom: part.includes('<a:custGeom>'),
  text: [...part.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(match => match[1]).join(''),
}));
const groupOf = (xml, name) => new RegExp(`<p:grpSp><p:nvGrpSpPr><p:cNvPr id="\\d+" name="${name}"[^>]*>[\\s\\S]*?</p:grpSp>`).exec(xml)?.[0];
const diagramOf = slide => slide.diagram ?? slide.blocks?.find(block => block.diagram)?.diagram;

const diagnostics = [];
const bytes = await toPptx(deck, {...FIXED, onDiagnostic: entry => diagnostics.push(entry)});
const entries = unzipSync(bytes);
const slides = [1, 2, 3, 4].map(number => strFromU8(entries[`ppt/slides/slide${number}.xml`]));

// ---- 1. Every family is one group of native shapes, with no picture and no diagram-shapes-unavailable finding.
{
  assert.deepEqual(diagnostics.filter(entry => entry.code === 'diagram-shapes-unavailable'), [], 'the four families are written as shapes');
  slides.forEach((xml, at) => {
    assert.ok(!/<p:pic>/.test(xml), `slide ${at + 1} has no picture`);
    assert.ok(groupOf(xml, `OPF diagram ${at + 1}`), `slide ${at + 1} has the group OPF diagram ${at + 1}`);
    assert.ok(!/var\(--|color-mix|contrast-color/.test(xml), `slide ${at + 1} has only plain colors`);
  });
  assert.match(slides[0], /name="OPF diagram 1" descr="Work handed between four teams\."/, 'the alt is the description');
  assert.match(slides[1], /name="OPF diagram 2" descr="Circle packing: Product, Search, Editor, Platform, Storage, Billing"/, 'a derived alt names every circle');
  checked++;
}

// ---- 2. Chord: a freeform node per group, named after it, and a freeform per ribbon.
{
  const members = shapes(groupOf(slides[0], 'OPF diagram 1'));
  const nodes = members.filter(shape => / node /.test(shape.name));
  assert.deepEqual(nodes.map(shape => shape.name.replace('OPF diagram 1 node ', '')), ['Design', 'Engineering', 'Support', 'Sales']);
  assert.ok(nodes.every(shape => shape.custom), 'a group is an arc of the ring: a freeform');
  assert.equal(members.filter(shape => / shape /.test(shape.name) && shape.custom).length, 4, 'four ribbons');
  for (const name of ['Design', 'Engineering', 'Support', 'Sales']) assert.ok(members.some(shape => shape.text === name), `the label ${name} is text`);
  checked++;
}

// ---- 3. Circle packing: the groups and leaves are ellipses, and a leaf's name and value are text.
{
  const members = shapes(groupOf(slides[1], 'OPF diagram 2'));
  const nodes = members.filter(shape => / node /.test(shape.name));
  assert.deepEqual(nodes.map(shape => [shape.name.replace('OPF diagram 2 node ', ''), shape.preset]), [
    ['Product', 'ellipse'], ['Search', 'ellipse'], ['Editor', 'ellipse'], ['Platform', 'ellipse'], ['Storage', 'ellipse'], ['Billing', 'ellipse'],
  ]);
  for (const text of ['Editor', '22', 'Storage', '12', 'Product', 'Platform']) assert.ok(members.some(shape => shape.text === text), `the text ${text}`);
  checked++;
}

// ---- 4. Arc: an ellipse per item and a freeform per arc; tile map: a rounded rectangle per tile, its label and value as text.
{
  const arc = shapes(groupOf(slides[2], 'OPF diagram 3'));
  assert.deepEqual(arc.filter(shape => / node /.test(shape.name)).map(shape => [shape.name.replace('OPF diagram 3 node ', ''), shape.preset]),
    [['Plan', 'ellipse'], ['Design', 'ellipse'], ['Build', 'ellipse'], ['Launch', 'ellipse']]);
  assert.equal(arc.filter(shape => / shape /.test(shape.name) && shape.custom).length, 3, 'three arcs');
  const tiles = shapes(groupOf(slides[3], 'OPF diagram 4'));
  assert.deepEqual(tiles.filter(shape => / node /.test(shape.name)).map(shape => [shape.name.replace('OPF diagram 4 node ', ''), shape.preset]),
    [['North', 'roundRect'], ['West', 'roundRect'], ['Center', 'roundRect'], ['East', 'roundRect'], ['South', 'roundRect']]);
  for (const text of ['Center', '45', 'South', '7']) assert.ok(tiles.some(shape => shape.text === text), `the text ${text}`);
  checked++;
}

// ---- 5. Import: each unchanged group is its diagram again, source and alt as authored.
{
  const back = await fromPptx(bytes);
  deck.slides.forEach((slide, at) => assert.deepEqual(diagramOf(back.slides[at]), diagramOf(slide), `slide ${at + 1} reads back`));
  checked++;
}

// ---- 6. diagrams: "picture" writes each family as one SVG picture, which imports back as the diagram.
{
  const picture = await toPptx(deck, {...FIXED, diagrams: 'picture'});
  const files = unzipSync(picture);
  for (let number = 1; number <= 4; number++) assert.match(strFromU8(files[`ppt/slides/slide${number}.xml`]), new RegExp(`<p:pic>[\\s\\S]*name="OPF diagram ${number}"`));
  const back = await fromPptx(picture);
  deck.slides.forEach((slide, at) => assert.deepEqual(diagramOf(back.slides[at]), diagramOf(slide), `picture slide ${at + 1} reads back`));
  checked++;
}

console.log(`Diagram family checks passed (${checked}): chord, circle packing, arc and tile map as native shapes, and the round trip of their sources.`);
