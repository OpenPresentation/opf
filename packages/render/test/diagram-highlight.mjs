import assert from 'node:assert/strict';
import { colorContrast } from '@openpresentation/opf/composition';
import { toSvg } from './catalog-harness.mjs'; // FA-23: registers the gallery snapshot (the documents name gallery records)

// OPF 0.38: diagram.highlight in the preview. The highlighted nodes, links and sets are filled and stroked in the highlight color, the rest in
// the muted color, from the palette core's diagramPalette gives the slide (slideDiagramPalette passes the item's highlight); labels keep 4.5:1.

const deck = (slides, design = {}) => ({ language: 'en-US', design: { fontScheme: 'roboto', colorScheme: 'corporate-blue', ...design }, slides });
const FLOW = 'flowchart LR\n  A[Plan] --> B{Build}\n  B -->|yes| C[Ship]\n  B --> D[Rework]';
const SANKEY = 'sankey-beta\nSolar,Grid,30\nWind,Grid,20\nGrid,Homes,35\nGrid,Industry,15';
const VENN = 'venn-beta\n  set A["Design"]\n  set B["Code"]\n  union A,B["Both"]';
const DOT = 'digraph G {\n  rankdir=LR\n  Intake -> Review -> Approve\n  Review -> Rework\n}';

const diagramGroup = svg => svg.slice(svg.indexOf('data-opf-diagram='));
/** The fill and stroke of each data-id'd element of the painted drawing (the first shape of a group). */
function partColors(svg) {
  const group = diagramGroup(svg), found = {};
  for (const [, id, inner] of group.matchAll(/<g data-id="([^"]*)"[^>]*>([\s\S]*?)<\/g>/g)) {
    const shape = /<(?:rect|polygon|path|circle|ellipse)\b[^>]*>/.exec(inner)?.[0];
    if (!shape || found[id]) continue;
    found[id] = { fill: /\sfill="([^"]*)"/.exec(shape)?.[1], stroke: /\sstroke="([^"]*)"/.exec(shape)?.[1], text: /<text\b[^>]*\sfill="([^"]*)"/.exec(inner)?.[1] };
  }
  for (const [tag] of group.matchAll(/<(?:rect|path|circle)\b[^>]*data-id="[^"]*"[^>]*>/g)) {
    const id = /data-id="([^"]*)"/.exec(tag)[1].replace(/&gt;/g, '>');
    found[id] ??= { fill: /\sfill="([^"]*)"/.exec(tag)?.[1], stroke: /\sstroke="([^"]*)"/.exec(tag)?.[1] };
  }
  return found;
}

// The preview's palette carries the highlight colors only when the item has a highlight, and they are chart.highlight's.
{
  const document = deck([{ title: 'Flow', diagram: { source: FLOW, highlight: { nodes: ['Plan', 'Ship'], links: ['A->B', 'Build->Ship'] } } }]);
  const svg = toSvg(document, 1);
  for (const leftover of ['var(--', '--opf-highlight', '--opf-muted']) assert.ok(!svg.includes(leftover), `no ${leftover}`);
  const parts = partColors(svg);
  const accent = parts.A.fill, muted = parts.B.fill;
  assert.notEqual(accent, muted);
  for (const id of ['A', 'C']) assert.deepEqual({ fill: parts[id].fill, stroke: parts[id].stroke }, { fill: accent, stroke: accent }, id);
  for (const id of ['B', 'D']) assert.deepEqual({ fill: parts[id].fill, stroke: parts[id].stroke }, { fill: muted, stroke: muted }, id);
  assert.equal(parts.L_A_B_0.stroke, accent);
  assert.equal(parts.L_B_C_0.stroke, accent);
  assert.equal(parts.L_B_D_0.stroke, muted);
  // Labels keep 4.5:1 on their fills.
  for (const id of ['A', 'B', 'C', 'D']) assert.ok(colorContrast(parts[id].text, parts[id].fill) >= 4.5, `${id} label ${parts[id].text} on ${parts[id].fill}`);
  // Without highlight the same deck draws as before: no part takes those colors.
  const plain = toSvg(deck([{ title: 'Flow', diagram: { source: FLOW } }]), 1);
  const before = partColors(plain);
  assert.notEqual(before.A.fill, accent);
  assert.equal(before.A.fill, before.B.fill, 'one node fill for every node');
}

// Sankey and venn: bands and sets.
{
  const sankey = partColors(toSvg(deck([{ title: 'Energy', diagram: { source: SANKEY, highlight: { links: ['Solar->Grid', 'Grid->Homes'] } } }]), 1));
  assert.equal(sankey['Solar->Grid'].fill, sankey['Grid->Homes'].fill);
  assert.equal(sankey['Wind->Grid'].fill, sankey['Grid->Industry'].fill);
  assert.notEqual(sankey['Solar->Grid'].fill, sankey['Wind->Grid'].fill);
  assert.equal(sankey.Grid.fill, sankey['Wind->Grid'].fill, 'a node not named is muted');
  const venn = partColors(toSvg(deck([{ title: 'Skills', diagram: { source: VENN, highlight: { nodes: ['Design'], color: 'accent2', mutedColor: '#D4D4D4' } } }]), 1));
  assert.equal(venn.B.fill, '#D4D4D4');
  assert.notEqual(venn.A.fill, '#D4D4D4');
  assert.equal(venn.A.fill, venn.A.stroke);
}

// DOT, and a dark slide: a dim muted gray, light labels on the highlight where they need it.
{
  const svg = toSvg(deck([{ title: 'Review', diagram: { source: DOT, syntax: 'dot', highlight: { nodes: ['Review'], links: ['Intake->Review'] } } }], { colorScheme: 'night', background: { type: 'solid', color: '#14171C' } }), 1);
  const parts = partColors(svg);
  assert.equal(parts.Review.fill, parts.L_Intake_Review_0.stroke);
  assert.equal(parts.Intake.fill, parts.L_Review_Rework_0.stroke);
  for (const id of ['Intake', 'Review', 'Approve', 'Rework']) assert.ok(colorContrast(parts[id].text, parts[id].fill) >= 4.5, id);
}

console.log('diagram highlight: ok');

// OPF's own families: chord ribbons and arc links take the highlight fill and stroke, the rest the muted color, and nothing is left as a variable.
{
  const draw = (source, highlight) => diagramGroup(toSvg(deck([{ title: 'Own', diagram: { source, highlight } }]), 1));
  const chord = draw('chord-beta\nAlpha,Beta,12\nAlpha,Gamma,8\nBeta,Gamma,5', { nodes: ['Alpha'], links: ['Alpha->Beta'] });
  assert.ok(!chord.includes('var(--'), 'chord: no variable left');
  const ribbon = id => /\sfill="([^"]*)"/.exec(new RegExp(`<path data-id="${id}"[^>]*>`).exec(chord)[0])[1];
  assert.notEqual(ribbon('Alpha-&gt;Beta'), ribbon('Beta-&gt;Gamma'));
  assert.equal(ribbon('Alpha-&gt;Gamma'), ribbon('Beta-&gt;Gamma'), 'ribbons not named are muted');
  const arc = draw('arc-beta\nNorth,East,3\nEast,South,2\nSouth,West,4', { links: ['North->East'] });
  assert.ok(!arc.includes('var(--'), 'arc: no variable left');
  const link = id => /\sstroke="([^"]*)"/.exec(new RegExp(`<path data-id="${id}"[^>]*>`).exec(arc)[0])[1];
  assert.notEqual(link('North-&gt;East'), link('East-&gt;South'));
  assert.equal(link('East-&gt;South'), link('South-&gt;West'));
}
