// OPF 0.38: diagram.highlight, the diagram form of chart.highlight. Core resolves the names against the parsed diagram, marks the drawing,
// and diagramPalette gives the highlight and muted colors as chart.highlight decides them.
import test from 'node:test';
import assert from 'node:assert/strict';
import {chartHighlightColors,composeSlide,diagramHighlightColors,diagramPalette,markDiagramHighlight,paintDiagram} from '../dist/composition.js';
import {validate as validateDeck} from '../dist/index.js';

const deck = (slides, design = {}) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Highlight', language: 'en-US', design, slides });
const FLOW = 'flowchart LR\n  A[Plan] --> B{Build}\n  B -->|yes| C[Ship]\n  B --> D[Rework]';
const SANKEY = 'sankey-beta\nSolar,Grid,30\nWind,Grid,20\nGrid,Homes,35\nGrid,Industry,15';
const VENN = 'venn-beta\n  set A["Design"]\n  set B["Code"]\n  union A,B["Both"]';
const DOT = 'digraph G {\n  rankdir=LR\n  "Field team" -> Review -> Approve\n  Review -> Rework [dir=back]\n}';

const composed = (diagram, design) => {
  const result = composeSlide({ title: 'T', diagram }, design ? { design } : {});
  const item = result.items.find(entry => entry.diagram);
  return { item, diagnostics: result.diagnostics.filter(entry => entry.code === 'diagram-highlight-adapted' || entry.code === 'diagram-highlight-unknown-name') };
};
const PALETTE = { surface: '#FFFFFF', text: '#1F1F1F', mutedText: '#5A5A5A', colorScheme: { accent1: '#1F6FEB', accent2: '#C2410C' }, fonts: { body: 'Inter', code: 'Courier' } };
const painted = (item, extra = {}) => paintDiagram(item.diagram, diagramPalette({ ...PALETTE, ...extra, highlight: item.diagram.highlight }), { width: 600, height: 300 }, { classes: true });
/** The fill (and stroke) of each element carrying `class` and `data-id` in a painted drawing. */
const colorsOf = (svg, className) => {
  const found = {};
  for (const [tag] of svg.matchAll(new RegExp(`<[a-z]+\\b[^>]*class="${className}"[^>]*>`, 'g'))) {
    const id = /data-id="([^"]*)"/.exec(tag)[1].replace(/&gt;/g, '>');
    found[id] = { fill: /\sfill="([^"]*)"/.exec(tag)?.[1], stroke: /\sstroke="([^"]*)"/.exec(tag)?.[1] };
  }
  return found;
};
/** The first shape and text colors inside each flowchart node or edge group. */
const groupColors = (svg, kind) => {
  const found = {};
  for (const [, id, inner] of svg.matchAll(new RegExp(`<g class="pele-${kind}(?=[\\s"])[^"]*" data-id="([^"]*)"[^>]*>([\\s\\S]*?)</g>`, 'g'))) {
    const shape = /<(?:rect|polygon|path|circle|ellipse)\b[^>]*>/.exec(inner)[0];
    found[id] = { fill: /\sfill="([^"]*)"/.exec(shape)?.[1], stroke: /\sstroke="([^"]*)"/.exec(shape)?.[1], text: /<text\b[^>]*\sfill="([^"]*)"/.exec(inner)?.[1] };
  }
  return found;
};

test('colors: the highlight named color kept at 3:1, the muted default of chart.highlight, and readable text on each', () => {
  const colors = diagramHighlightColors({ surface: '#FFFFFF', text: '#1F1F1F', highlight: { nodes: ['A'] }, colorScheme: { accent1: '#1F6FEB' } });
  const chart = chartHighlightColors('#FFFFFF', '#1F6FEB', '#1F1F1F');
  assert.equal(colors.accent, chart.accent);
  assert.equal(colors.muted, chart.muted);
  assert.equal(colors.accentText, '#FFFFFF');
  assert.equal(colors.mutedText, '#1F1F1F');
  // The scheme's own named colors: highlight takes a slot, muted a hex.
  const named = diagramHighlightColors({ surface: '#FFFFFF', text: '#1F1F1F', highlight: { nodes: ['A'] }, colorScheme: { accent1: '#1F6FEB', accent2: '#C2410C', highlight: 'accent2', muted: '#D0D0D0' } });
  assert.equal(named.accent, chartHighlightColors('#FFFFFF', '#C2410C', '#1F1F1F').accent);
  assert.equal(named.muted, '#D0D0D0');
  // Authored colors are drawn as written.
  const authored = diagramHighlightColors({ surface: '#FFFFFF', text: '#1F1F1F', highlight: { nodes: ['A'], color: '#FFE08A', mutedColor: 'accent2' }, colorScheme: { accent2: '#C2410C' } });
  assert.equal(authored.accent, '#FFE08A');
  assert.equal(authored.accentText, '#1F1F1F', 'dark text on a light highlight');
  assert.equal(authored.muted, '#C2410C');
  // A dark slide: a dim muted gray, as a chart's.
  const dark = diagramHighlightColors({ surface: '#101418', text: '#F2F2F2', highlight: { nodes: ['A'] }, colorScheme: { accent1: '#1F6FEB' } });
  assert.equal(dark.muted, chartHighlightColors('#101418', '#1F6FEB', '#F2F2F2').muted);
});

test('a diagram without highlight is drawn exactly as before, and its palette names no highlight', () => {
  const plain = composed({ source: FLOW });
  assert.equal(plain.item.diagram.highlight, undefined);
  assert.doesNotMatch(plain.item.diagram.svg, /--opf-highlight|--opf-muted/);
  const palette = diagramPalette(PALETTE);
  assert.equal(palette.highlight, undefined);
  assert.equal(paintDiagram(plain.item.diagram, palette, { width: 600, height: 300 }), paintDiagram(plain.item.diagram, diagramPalette({ ...PALETTE, highlight: undefined }), { width: 600, height: 300 }));
});

test('flowchart: named nodes (by id or label) and links (string or object) take the highlight color, the rest the muted color', () => {
  const { item, diagnostics } = composed({ source: FLOW, highlight: { nodes: ['Plan', 'C'], links: ['A->Build', { from: 'B', to: 'Ship' }] } });
  assert.deepEqual(diagnostics, []);
  const palette = diagramPalette({ ...PALETTE, highlight: item.diagram.highlight });
  const { accent, muted, accentText, mutedText } = palette.highlight;
  const svg = painted(item);
  const nodes = groupColors(svg, 'node');
  assert.deepEqual(nodes.A, { fill: accent, stroke: accent, text: accentText });
  assert.deepEqual(nodes.C, { fill: accent, stroke: accent, text: accentText });
  assert.deepEqual(nodes.B, { fill: muted, stroke: muted, text: mutedText });
  assert.deepEqual(nodes.D, { fill: muted, stroke: muted, text: mutedText });
  const edges = groupColors(svg, 'edge');
  assert.equal(edges.L_A_B_0.stroke, accent);
  assert.equal(edges.L_B_C_0.stroke, accent);
  assert.equal(edges.L_B_D_0.stroke, muted);
  // The arrowhead of a highlighted connector is filled with the highlight; the connector label keeps the drawing's backing.
  assert.match(svg, new RegExp(`class="pele-marker"[^>]*fill="${accent}"`));
  assert.doesNotMatch(/<g class="pele-edge-labels"[\s\S]*?<\/g><\/g>/.exec(svg)[0], new RegExp(accent));
});

test('graph and DOT: a network by Mermaid graph or by DOT names, renamed ids and links drawn the other way', () => {
  const graph = composed({ source: 'graph TD\n  A[Hub] --- B[Edge one]\n  A --- C[Edge two]', highlight: { nodes: ['Hub'], links: ['C->A'] } });
  assert.deepEqual(graph.diagnostics, []);
  const graphEdges = groupColors(painted(graph.item), 'edge');
  const hl = diagramPalette({ ...PALETTE, highlight: graph.item.diagram.highlight }).highlight;
  assert.equal(graphEdges.L_A_C_0.stroke, hl.accent, 'an undirected link matches written either way');
  assert.equal(graphEdges.L_A_B_0.stroke, hl.muted);

  const dot = composed({ source: DOT, syntax: 'dot', highlight: { nodes: ['Field team'], links: ['Field team->Review', 'Review->Rework'] } });
  assert.deepEqual(dot.diagnostics, []);
  const svg = painted(dot.item);
  const nodes = groupColors(svg, 'node');
  assert.equal(nodes.n0.fill, hl.accent, 'the DOT name of a renamed node');
  assert.equal(nodes.Review.fill, hl.muted);
  const edges = groupColors(svg, 'edge');
  assert.equal(edges.L_n0_Review_0.stroke, hl.accent);
  assert.equal(edges.L_Rework_Review_0.stroke, hl.accent, 'a dir=back edge is drawn from its head');
  assert.equal(edges.L_Review_Approve_0.stroke, hl.muted);
});

test('sankey: a highlighted link colors its band solid; nodes are highlighted by name', () => {
  const { item, diagnostics } = composed({ source: SANKEY, highlight: { links: ['Solar->Grid', { from: 'Grid', to: 'Homes' }], nodes: ['Grid'] } });
  assert.deepEqual(diagnostics, []);
  const { accent, muted } = diagramPalette({ ...PALETTE, highlight: item.diagram.highlight }).highlight;
  const svg = painted(item);
  const links = colorsOf(svg, 'pele-sankey-link');
  assert.deepEqual(Object.fromEntries(Object.entries(links).map(([id, { fill }]) => [id, fill])), { 'Solar->Grid': accent, 'Wind->Grid': muted, 'Grid->Homes': accent, 'Grid->Industry': muted });
  const nodes = colorsOf(svg, 'pele-sankey-node');
  assert.equal(nodes.Grid.fill, accent);
  for (const id of ['Solar', 'Wind', 'Homes', 'Industry']) assert.equal(nodes[id].fill, muted, id);
  assert.doesNotMatch(svg, /fill="url\(/, 'no band keeps its gradient');
});

test('venn: nodes name sets by id or label; an overlap is not a set, and a venn has no links', () => {
  const { item, diagnostics } = composed({ source: VENN, highlight: { nodes: ['Code', 'Both'], links: ['A->B'] } });
  assert.deepEqual(diagnostics.map(entry => entry.path), ['slides.0.diagram.highlight.nodes.1', 'slides.0.diagram.highlight.links.0']);
  const { accent, muted } = diagramPalette({ ...PALETTE, highlight: item.diagram.highlight }).highlight;
  const sets = colorsOf(painted(item), 'pele-venn-set');
  assert.deepEqual(sets.B, { fill: accent, stroke: accent });
  assert.deepEqual(sets.A, { fill: muted, stroke: muted });
});

test('findings: an unknown name at its entry, an unsupported family at highlight, which is drawn as before', () => {
  const unknown = composed({ source: FLOW, highlight: { nodes: ['Launch'], links: ['A->Launch', 'Plan->Ship'] } });
  assert.deepEqual(unknown.diagnostics.map(entry => entry.path), ['slides.0.diagram.highlight.nodes.0', 'slides.0.diagram.highlight.links.0', 'slides.0.diagram.highlight.links.1']);
  assert.deepEqual(unknown.diagnostics.map(entry => entry.code), ['diagram-highlight-unknown-name', 'diagram-highlight-unknown-name', 'diagram-highlight-unknown-name']);
  assert.match(unknown.diagnostics[0].message, /"Launch".*A \(Plan\)/);
  assert.match(unknown.diagnostics[2].message, /does not draw/);
  const pie = 'pie title Mix\n  "One" : 60\n  "Two" : 40';
  const plain = composed({ source: pie });
  const ignored = composed({ source: pie, highlight: { nodes: ['One'] } });
  assert.deepEqual(ignored.diagnostics.map(entry => [entry.code, entry.path]), [['diagram-highlight-adapted', 'slides.0.diagram.highlight']]);
  assert.match(ignored.diagnostics[0].message, /pie diagram takes no highlight/);
  assert.equal(ignored.item.diagram.highlight, undefined);
  assert.equal(ignored.item.diagram.svg, plain.item.diagram.svg);
  const plantuml = composed({ source: '@startuml\nstart\n:Plan;\n:Ship;\nstop\n@enduml', syntax: 'plantuml', highlight: { nodes: ['Plan'] } });
  assert.match(plantuml.diagnostics[0].message, /PlantUML/);
});

test('validate reports an unknown name as the error opf/diagram-highlight-unknown-name at the entry; the schema checks the shape', () => {
  const report = validateDeck(deck([{ title: 'Flow', diagram: { source: FLOW, highlight: { nodes: ['Launch'] } } }]));
  const finding = report.findings.find(entry => entry.ruleId === 'opf/diagram-highlight-unknown-name');
  assert.ok(finding, JSON.stringify(report.findings.map(entry => entry.ruleId)));
  assert.equal(finding.severity, 'error');
  assert.equal(finding.category, 'format');
  // Found by the format check, without a slide layout, as chart.highlight's unknown name is.
  assert.deepEqual(validateDeck(deck([{ title: 'Flow', diagram: { source: FLOW, highlight: { nodes: ['Launch'] } } }]), { only: ['format'] }).findings.map(entry => entry.ruleId), ['opf/diagram-highlight-unknown-name']);
  assert.equal(finding.path, '/slides/0/diagram/highlight/nodes/0');
  assert.equal(report.valid, false);
  // A family that takes no highlight, and a link on a venn, stay the warning opf/diagram-highlight-adapted.
  const pie = validateDeck(deck([{ title: 'Mix', diagram: { source: 'pie title Mix\n  "One" : 60\n  "Two" : 40', highlight: { nodes: ['One'] } } }, { title: 'Sets', diagram: { source: VENN, highlight: { links: ['A->B'] } } }]));
  assert.deepEqual(pie.findings.filter(entry => /diagram-highlight/.test(entry.ruleId)).map(entry => [entry.ruleId, entry.severity, entry.path]), [['opf/diagram-highlight-adapted', 'warning', '/slides/0/diagram/highlight'], ['opf/diagram-highlight-adapted', 'warning', '/slides/1/diagram/highlight/links/0']]);
  assert.equal(pie.valid, true);
  const clean = validateDeck(deck([{ title: 'Flow', diagram: { source: FLOW, highlight: { nodes: ['Ship'], links: ['Build->Ship'], color: 'highlight', mutedColor: 'muted' } } }]));
  assert.equal(clean.findings.filter(entry => entry.severity === 'error').length, 0, JSON.stringify(clean.findings));
  for (const highlight of [{}, { nodes: ['A'], extra: true }, { links: ['A to B'] }, { links: [{ from: 'A' }] }]) {
    const bad = validateDeck(deck([{ title: 'Flow', diagram: { source: FLOW, highlight } }]));
    assert.ok(bad.findings.some(entry => entry.severity === 'error' && entry.path.startsWith('/slides/0/diagram/highlight')), JSON.stringify(highlight));
  }
});

test('an empty highlight draws as if there were none, as chart.highlight does', () => {
  for (const source of [FLOW, SANKEY, VENN]) {
    const plain = composed({ source }).item;
    for (const highlight of [{ nodes: [] }, { links: [] }, { nodes: [], links: [] }]) {
      const { item, diagnostics } = composed({ source, highlight });
      assert.deepEqual(diagnostics, [], JSON.stringify(highlight));
      assert.equal(item.diagram.svg, plain.diagram.svg, JSON.stringify(highlight));
      assert.equal(item.diagram.highlight, undefined);
    }
  }
  assert.equal(validateDeck(deck([{ title: 'Flow', diagram: { source: FLOW, highlight: { nodes: [] } } }])).valid, true);
});

test('an id wins over a label: a name that is one node\'s id and another node\'s label highlights the node with that id', () => {
  // Node B is labeled "A": the name "A" is node A's id, so A is highlighted and B is not.
  const { item, diagnostics } = composed({ source: 'flowchart LR\n  A[Start] --> B[A] --> C[End]', highlight: { nodes: ['A'] } });
  assert.deepEqual(diagnostics, []);
  const nodes = groupColors(item.diagram.svg, 'node');
  assert.ok(nodes.A.fill.startsWith('var(--opf-highlight'), JSON.stringify(nodes.A));
  assert.ok(nodes.B.fill.startsWith('var(--opf-muted'), JSON.stringify(nodes.B));
  // A label no id carries names every node with that label.
  const byLabel = composed({ source: 'flowchart LR\n  A[Start] --> B[A] --> C[End]', highlight: { nodes: ['End'] } });
  assert.ok(groupColors(byLabel.item.diagram.svg, 'node').C.fill.startsWith('var(--opf-highlight'));
});

test('markDiagramHighlight is pure and leaves group boxes and connector labels alone', () => {
  const { item } = composed({ source: 'flowchart LR\n  subgraph S[Team]\n    A[Plan] --> B[Ship]\n  end' });
  // Without a parse the flowchart has no parts to name: every name is reported, and a highlight that names nothing leaves the drawing as it is.
  const unparsed = markDiagramHighlight(item.diagram.svg, 'flowchart', undefined, { nodes: ['A'] });
  assert.equal(unparsed.marked, false);
  assert.equal(unparsed.svg, item.diagram.svg);
  assert.deepEqual(unparsed.issues.map(issue => issue.code), ['diagram-highlight-unknown-name']);
  const highlighted = composed({ source: 'flowchart LR\n  subgraph S[Team]\n    A[Plan] --> B[Ship]\n  end', highlight: { nodes: ['A'] } });
  assert.ok(highlighted.item.diagram.highlight);
  assert.match(/<g class="pele-cluster"[\s\S]*?<\/g>/.exec(highlighted.item.diagram.svg)[0], /fill="var\(--_a\)"/);
});
