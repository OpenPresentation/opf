// Run under `node --conditions=browser` by diagram.test.mjs: `#diagram-engine` resolves to the lazy engine, as in a browser bundle.
import assert from 'node:assert/strict';
import { checkDiagram, composeSlide, diagramsPending, ensureDiagrams } from '../dist/composition.js';

const deck = { slides: [{ title: 'Flow', diagram: 'flowchart LR\n  A --> B' }, { title: 'Order', blocks: [{ text: 'Context' }, { diagram: { source: 'sequenceDiagram\n  A->>B: hi' } }] }] };
// SH-12: a DOT graph is drawn by pele's flowchart type, so it waits for that type.
assert.deepEqual(diagramsPending({ diagram: { source: 'digraph { a -> b }', syntax: 'dot' } }), ['flowchart']);
assert.deepEqual(diagramsPending(deck), ['flowchart', 'sequence']);
assert.equal(checkDiagram(deck.slides[0].diagram).issue.code, 'diagram-unloaded');
const before = composeSlide(deck.slides[0], { width: 1920, height: 1080, scale: 1.5 });
assert.equal(before.items.find(item => item.field === 'diagram').diagram.issue.code, 'diagram-unloaded');
assert.equal(before.diagnostics.some(entry => entry.code === 'unresolved-content'), false, 'a type still loading is no finding');
assert.deepEqual(await ensureDiagrams(deck), ['flowchart', 'sequence']);
assert.deepEqual(diagramsPending(deck), []);
assert.deepEqual(await ensureDiagrams(deck), []);
const after = composeSlide(deck.slides[0], { width: 1920, height: 1080, scale: 1.5 });
assert.ok(after.items.find(item => item.field === 'diagram').diagram.svg.startsWith('<svg'));
// A type the page never loaded is still reported as loading, not as an error of the document; an unknown one is an error.
assert.deepEqual(diagramsPending({ diagram: 'pie\n  "A" : 1' }), ['pie']);
assert.equal(checkDiagram('not a diagram').issue.code, 'diagram-unsupported');
// SH-13: the PlantUML reader loads on demand too, then the pele type its diagram is drawn as.
const plantuml = { diagram: { source: '@startmindmap\n* Root\n** Child\n@endmindmap', syntax: 'plantuml' } };
assert.deepEqual(diagramsPending(plantuml), ['plantuml']);
assert.equal(checkDiagram(plantuml.diagram).issue.code, 'diagram-unloaded');
assert.deepEqual(await ensureDiagrams(plantuml), ['plantuml', 'mindmap']);
assert.deepEqual(diagramsPending(plantuml), []);
assert.deepEqual(checkDiagram(plantuml.diagram), { ok: true, type: 'mindmap' });
// 0.38: OPF's own families (chord, pack, arc, tilemap) load on demand too, as one module, and need no pele type.
const families = { slides: [{ diagram: 'chord-beta\nA,B,3\nB,C,2' }, { diagram: 'tilemap-beta\nWA,1,1,4' }] };
assert.deepEqual(diagramsPending(families), ['chord', 'tilemap']);
assert.equal(checkDiagram(families.slides[0].diagram).issue.code, 'diagram-unloaded');
assert.deepEqual(await ensureDiagrams(families), ['chord', 'tilemap']);
assert.deepEqual(diagramsPending(families), []);
assert.deepEqual(diagramsPending({ diagram: 'arc-beta\nA,B' }), [], 'one load serves every OPF family');
assert.deepEqual(checkDiagram(families.slides[0].diagram), { ok: true, type: 'chord' });
const drawn = composeSlide(families.slides[1], { width: 1920, height: 1080, scale: 1.5 });
assert.match(drawn.items.find(item => item.field === 'diagram').diagram.svg, /^<svg[^>]*pele-tilemap/);
console.log('lazy diagram engine: ok');
