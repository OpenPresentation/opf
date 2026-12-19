// OPF 0.38: diagram.highlight on OPF's own families (chord, circlepack, arc, tilemap). The parts are named as the source writes them; the
// named ones take the highlight color and the rest the muted color, as on a flowchart, a sankey or a venn.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DIAGRAM_HIGHLIGHT_FAMILIES, DIAGRAM_HIGHLIGHT_TOKENS, composeSlide, diagramPalette, paintDiagram} from '../dist/composition.js';
import {validate} from '../dist/index.js';

const SOURCES = {
  chord: 'chord\nAlpha,Beta,12\nAlpha,Gamma,8\nBeta,Gamma,5',
  circlepack: 'circlepack\n"Fruit"\n  "Apples": 30\n  "Pears": 12\n"Vegetables"\n  "Leeks": 9',
  arc: 'arc\nnodes North, East, South\nNorth,South,5\nEast,South,2',
  tilemap: 'tilemap\nNW,1,1,10\nNE,2,1,40\nSW,1,2\nSE,2,2,25',
};
const { accent, muted } = DIAGRAM_HIGHLIGHT_TOKENS;
const composed = diagram => {
  const result = composeSlide({ title: 'T', diagram });
  return { item: result.items.find(entry => entry.diagram), diagnostics: result.diagnostics.filter(entry => entry.code === 'diagram-highlight-adapted' || entry.code === 'diagram-highlight-unknown-name') };
};
const PALETTE = { surface: '#FFFFFF', text: '#1F1F1F', mutedText: '#5A5A5A', colorScheme: { accent1: '#1F6FEB', accent2: '#C2410C' }, fonts: { body: 'Inter', code: 'Courier' } };
/** The first shape's fill and stroke, and the first text fill, inside each part's group. */
const parts = svg => {
  const found = {};
  for (const [, id, inner] of svg.matchAll(/<g class="pele-node(?=[\s"])[^"]*" data-id="([^"]*)"[^>]*>([\s\S]*?)<\/g>/g)) {
    const shape = /<(?:rect|path|circle)\b[^>]*>/.exec(inner)[0];
    found[id] = { fill: /\sfill="([^"]*)"/.exec(shape)?.[1], stroke: /\sstroke="([^"]*)"/.exec(shape)?.[1], text: /<text\b[^>]*\sfill="([^"]*)"/.exec(inner)?.[1] };
  }
  return found;
};
const links = (svg, kind) => Object.fromEntries([...svg.matchAll(new RegExp(`<path class="pele-${kind}"[^>]*>`, 'g'))].map(([tag]) => [/data-id="([^"]*)"/.exec(tag)[1].replace(/&gt;/g, '>'), { fill: /\sfill="([^"]*)"/.exec(tag)?.[1], stroke: /\sstroke="([^"]*)"/.exec(tag)?.[1] }]));
const marked = (value, name) => value?.startsWith(`var(${name}`);

test('the four families take a highlight', () => {
  for (const family of ['chord', 'circlepack', 'arc', 'tilemap']) assert.ok(DIAGRAM_HIGHLIGHT_FAMILIES.includes(family), family);
});

test('chord: named groups and ribbons in the highlight, the rest muted', () => {
  const { item, diagnostics } = composed({ source: SOURCES.chord, highlight: { nodes: ['Alpha'], links: ['Alpha->Beta'] } });
  assert.deepEqual(diagnostics, []);
  const groups = parts(item.diagram.svg), ribbons = links(item.diagram.svg, 'chord-ribbon');
  assert.ok(marked(groups.Alpha.fill, accent));
  assert.ok(marked(groups.Beta.fill, muted) && marked(groups.Gamma.fill, muted));
  assert.ok(marked(ribbons['Alpha->Beta'].fill, accent));
  assert.ok(marked(ribbons['Alpha->Gamma'].fill, muted) && marked(ribbons['Beta->Gamma'].fill, muted));
  // A ribbon written the other way matches.
  const back = composed({ source: SOURCES.chord, highlight: { links: [{ from: 'Gamma', to: 'Beta' }] } });
  assert.deepEqual(back.diagnostics, []);
  assert.ok(marked(links(back.item.diagram.svg, 'chord-ribbon')['Beta->Gamma'].fill, accent));
});

test('arc: named nodes and arcs, arcs by their stroke', () => {
  const { item, diagnostics } = composed({ source: SOURCES.arc, highlight: { nodes: ['South'], links: ['North->South'] } });
  assert.deepEqual(diagnostics, []);
  const nodes = parts(item.diagram.svg), arcs = links(item.diagram.svg, 'arc-link');
  assert.ok(marked(nodes.South.fill, accent) && marked(nodes.North.fill, muted));
  assert.ok(marked(arcs['North->South'].stroke, accent) && marked(arcs['East->South'].stroke, muted));
  assert.equal(arcs['North->South'].fill, 'none');
});

test('circlepack: a named leaf or group colors its own circle; the whole packing keeps its surface; group labels follow', () => {
  const { item, diagnostics } = composed({ source: SOURCES.circlepack, highlight: { nodes: ['Apples', 'Vegetables'] } });
  assert.deepEqual(diagnostics, []);
  const svg = item.diagram.svg, circles = parts(svg);
  assert.ok(marked(circles.Apples.fill, accent) && marked(circles.Pears.fill, muted) && marked(circles.Leeks.fill, muted));
  assert.ok(marked(circles.Vegetables.fill, accent) && marked(circles.Fruit.fill, muted));
  assert.ok(!/pele-circlepack-root[^>]*>\s*<circle[^>]*var\(--opf-/.test(svg), 'the root circle keeps its surface');
  const label = id => /<text\b[^>]*\sfill="([^"]*)"/.exec(new RegExp(`<g class="pele-label" data-id="${id}">([\\s\\S]*?)</g>`).exec(svg)[1])[1];
  assert.ok(marked(label('Vegetables'), accent));
  assert.equal(label('Fruit'), 'var(--_m)');
  // A link is a warning: a circle packing has none.
  const linked = composed({ source: SOURCES.circlepack, highlight: { links: ['Fruit->Apples'] } });
  assert.equal(linked.diagnostics[0].code, 'diagram-highlight-adapted');
  assert.match(linked.diagnostics[0].message, /circle packing has none \(its circles are named in highlight\.nodes\)/);
});

test('tilemap: named tiles in the highlight, the rest muted, text on each from the tokens', () => {
  const { item, diagnostics } = composed({ source: SOURCES.tilemap, highlight: { nodes: ['NE', 'SW'] } });
  assert.deepEqual(diagnostics, []);
  const tiles = parts(item.diagram.svg);
  assert.ok(marked(tiles.NE.fill, accent) && marked(tiles.SW.fill, accent));
  assert.ok(marked(tiles.NW.fill, muted) && marked(tiles.SE.fill, muted));
  assert.ok(marked(tiles.NE.text, DIAGRAM_HIGHLIGHT_TOKENS.accentText) && marked(tiles.NW.text, DIAGRAM_HIGHLIGHT_TOKENS.mutedText));
  const painted = paintDiagram(item.diagram, diagramPalette({ ...PALETTE, highlight: item.diagram.highlight }), { width: 600, height: 300 }, { classes: true });
  assert.ok(!/var\(--opf-/.test(painted), 'painting resolves every token');
});

test('a name the family does not have is an unknown-name error at its entry; names it has validate', () => {
  const { diagnostics } = composed({ source: SOURCES.chord, highlight: { nodes: ['Omega'] } });
  assert.equal(diagnostics.length, 1);
  assert.equal(diagnostics[0].code, 'diagram-highlight-unknown-name');
  assert.match(diagnostics[0].message, /chord diagram does not have as an id or label; its groups are Alpha, Beta, Gamma/);
  const names = { chord: ['Alpha'], circlepack: ['Apples'], arc: ['South'], tilemap: ['NE'] };
  const deck = nodes => ({ $schema: 'https://openpresentation.org/schema/opf/v1', name: 'H', language: 'en-US', slides: Object.entries(SOURCES).map(([family, source]) => ({ title: 'T', diagram: { source, highlight: { nodes: nodes(family) } } })) });
  const result = validate(deck(family => names[family]));
  assert.equal(result.valid, true, JSON.stringify(result.findings.filter(entry => entry.severity === 'error').slice(0, 2)));
  const wrong = validate(deck(family => [...names[family], 'Omega']));
  assert.equal(wrong.valid, false);
  assert.deepEqual(wrong.findings.filter(entry => entry.ruleId === 'opf/diagram-highlight-unknown-name').map(entry => [entry.severity, entry.path]), [0, 1, 2, 3].map(index => ['error', `/slides/${index}/diagram/highlight/nodes/1`]));
});

test('a highlight that names nothing the family has draws as if there were none', () => {
  for (const source of Object.values(SOURCES)) {
    const plain = composed({ source }).item.diagram;
    for (const highlight of [{ nodes: [] }, { links: [] }, { nodes: ['Omega'] }]) {
      const { item } = composed({ source, highlight });
      assert.equal(item.diagram.svg, plain.svg, JSON.stringify(highlight));
      assert.equal(item.diagram.highlight, undefined);
    }
  }
});

test('a diagram without a highlight is drawn exactly as before', () => {
  for (const source of Object.values(SOURCES)) assert.ok(!/var\(--opf-/.test(composed({ source }).item.diagram.svg));
});
