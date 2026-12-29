// OPF 0.38: diagram.highlight in PowerPoint. The native shapes (diagrams: "shapes", the default) and the SVG picture (diagrams: "picture")
// are drawn from the same painted drawing as the preview, so the highlighted nodes, connectors, bands and sets are filled and stroked in
// the highlight color and the rest in the muted color; full provenance gives the authored highlight back on import, exactly.
import assert from 'node:assert/strict';
import {strFromU8} from 'fflate';
import {unzipDrawn as unzipSync} from './helpers/drawn-colors.mjs';
import {fromPptx, toPptx, toSvg} from './helpers/default-catalog.mjs';

const FIXED = {seed: 1, timestamp: '2026-01-01T00:00:00Z', zipDate: '2026-01-01T00:00:00Z'};
const FLOW = {source: 'flowchart LR\n  A[Plan] --> B{Build}\n  B -->|yes| C[Ship]\n  B --> D[Rework]', highlight: {nodes: ['Plan', 'Ship'], links: ['A->B', {from: 'Build', to: 'Ship'}]}};
const SANKEY = {source: 'sankey-beta\nSolar,Grid,30\nWind,Grid,20\nGrid,Homes,35\nGrid,Industry,15', highlight: {links: ['Solar->Grid', 'Grid->Homes'], nodes: ['Grid']}};
const VENN = {source: 'venn-beta\n  set A["Design"]\n  set B["Code"]\n  union A,B["Both"]', highlight: {nodes: ['Code'], color: 'accent2', mutedColor: '#D4D4D4'}};
const DOT = {source: 'digraph G {\n  rankdir=LR\n  Intake -> Review -> Approve\n  Review -> Rework\n}', syntax: 'dot', highlight: {nodes: ['Review'], links: ['Intake->Review']}};
const deck = {name: 'Diagram highlight', slides: [{title: 'Flow', diagram: FLOW}, {title: 'Energy', diagram: SANKEY}, {title: 'Skills', diagram: VENN}, {title: 'Review', diagram: DOT}]};

const slideXml = (entries, index) => strFromU8(entries[`ppt/slides/slide${index}.xml`]);
const members = xml => Object.fromEntries([...xml.matchAll(/<p:(sp|cxnSp)>[\s\S]*?<\/p:\1>/g)].map(([part]) => [/name="([^"]+)"/.exec(part)[1], part]));
/** A shape's own fill and outline color (its spPr), as the XML of the color element. */
const fillOf = part => /<p:spPr>[\s\S]*?<a:solidFill>([\s\S]*?)<\/a:solidFill>/.exec(part)?.[1]?.replace(/<a:alpha val="\d+"\/>/, '').replace(/><\/a:srgbClr>/, '/>');
const lineOf = part => /<a:ln\b[^>]*>\s*<a:solidFill>([\s\S]*?)<\/a:solidFill>/.exec(part)?.[1]?.replace(/<a:alpha val="\d+"\/>/, '').replace(/><\/a:srgbClr>/, '/>');
const textOf = part => /<a:rPr\b[^>]*>\s*<a:solidFill>([\s\S]*?)<\/a:solidFill>/.exec(part)?.[1];
const hexOf = xml => /val="([0-9A-F]{6})"/.exec(xml)?.[1];
let checked = 0;

const diagnostics = [];
const bytes = await toPptx(deck, {...FIXED, onDiagnostic: entry => diagnostics.push(entry)});
const entries = unzipSync(bytes);
assert.deepEqual(diagnostics.filter(entry => /diagram/.test(entry.code)), [], 'every highlighted family exports as native shapes');

// ---- 1. Flowchart: nodes and connectors in the two colors, labels readable on each.
{
  const shapes = members(slideXml(entries, 1));
  const node = id => shapes[Object.keys(shapes).find(name => name.startsWith(`OPF diagram 1 node ${id}`))];
  const edge = id => shapes[Object.keys(shapes).find(name => name.startsWith(`OPF diagram 1 edge ${id}`))];
  const accent = fillOf(node('A')), muted = fillOf(node('B'));
  assert.ok(accent && muted && accent !== muted, `${accent} vs ${muted}`);
  assert.equal(fillOf(node('C')), accent);
  assert.equal(fillOf(node('D')), muted);
  assert.equal(lineOf(node('A')), accent, 'a highlighted node is outlined in the highlight');
  assert.equal(lineOf(node('D')), muted);
  assert.equal(lineOf(edge('L_A_B_0')), accent);
  assert.equal(lineOf(edge('L_B_C_0')), accent);
  assert.equal(lineOf(edge('L_B_D_0')), muted);
  assert.notEqual(textOf(node('A')), textOf(node('B')), 'the label on the highlight takes its own readable color');
  // The preview draws the same muted gray.
  const preview = toSvg(deck, 1);
  assert.ok(preview.includes(`fill="#${hexOf(muted)}"`), `the preview has the muted ${hexOf(muted)}`);
  checked++;
}

// ---- 2. Sankey bands and nodes, venn sets with authored colors, a DOT graph.
{
  const sankey = members(slideXml(entries, 2));
  const fills = Object.entries(sankey).filter(([name]) => /^OPF diagram \d+ shape/.test(name)).map(([, part]) => fillOf(part));
  const kinds = new Set(fills);
  assert.equal(kinds.size, 2, `two colors: ${[...kinds].join(', ')}`);
  assert.equal(fills.filter(fill => fill === fills[0]).length, 3, 'two bands and the Grid node take the highlight');

  const venn = members(slideXml(entries, 3));
  const sets = Object.entries(venn).filter(([name]) => /shape/.test(name)).map(([, part]) => [hexOf(fillOf(part)), hexOf(lineOf(part))]);
  assert.equal(sets.length, 2);
  assert.deepEqual(sets[0], ['D4D4D4', 'D4D4D4'], 'the set not named takes the authored muted color');
  assert.notDeepEqual(sets[1], sets[0]);

  const dot = members(slideXml(entries, 4));
  const node = id => dot[Object.keys(dot).find(name => name.startsWith(`OPF diagram 4 node ${id}`))];
  assert.notEqual(fillOf(node('Review')), fillOf(node('Intake')));
  assert.equal(fillOf(node('Intake')), fillOf(node('Approve')));
  checked++;
}

// ---- 3. The picture: the SVG part shows the highlight as the preview does.
{
  const picture = unzipSync(await toPptx({slides: [{title: 'Flow', diagram: FLOW}]}, {...FIXED, diagrams: 'picture'}));
  const svg = strFromU8(Object.entries(picture).find(([path]) => /^ppt\/media\/.*\.svg$/.test(path))[1]);
  const plain = strFromU8(Object.entries(unzipSync(await toPptx({slides: [{title: 'Flow', diagram: {source: FLOW.source}}]}, {...FIXED, diagrams: 'picture'}))).find(([path]) => /^ppt\/media\/.*\.svg$/.test(path))[1]);
  const fillsOf = text => new Set([...text.matchAll(/<(?:rect|polygon)\b[^>]*\sfill="(#[0-9A-F]{6})"/g)].map(match => match[1]));
  assert.ok(fillsOf(svg).size > fillsOf(plain).size, 'the highlighted picture fills its nodes in two colors');
  assert.ok(!svg.includes('var('), 'no CSS variable is left');
  checked++;
}

// ---- 4. Import: full provenance gives the authored diagram back, highlight included, from shapes and from the picture.
{
  const back = await fromPptx(bytes);
  const diagramOf = slide => slide.diagram ?? slide.blocks?.find(block => block.diagram)?.diagram;
  assert.deepEqual(back.slides.map(diagramOf), [FLOW, SANKEY, VENN, DOT]);
  const picture = await fromPptx(await toPptx(deck, {...FIXED, diagrams: 'picture'}));
  assert.deepEqual(picture.slides.map(diagramOf), [FLOW, SANKEY, VENN, DOT]);
  checked++;
}

assert.equal(checked, 4);
console.log('diagram highlight: ok');
