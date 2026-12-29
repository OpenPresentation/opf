// diagramParts: the boxes, groups and links of a link diagram, with the ids they are drawn with and the names its source gives them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { composeSlide, diagramParts } from '../dist/composition.js';

const drawnIds = value => new Set([...composeSlide({ diagram: value }, { width: 1280, height: 720 }).items.find(item => item.diagram).diagram.svg.matchAll(/data-id="([^"]*)"/g)].map(match => match[1]));
const cases = {
  flowchart: 'flowchart LR\n  A["Say #quot;hi#quot;<br>twice"] -->|yes| B & C\n  subgraph S [Group]\n    B\n  end',
  state: 'stateDiagram-v2\n  [*] --> Idle\n  Idle --> Run: go\n  state "Big one" as Run',
  graph: { syntax: 'dot', source: 'digraph { a [label="Plan it"]; a -> "long name" [label="yes"]; subgraph cluster_x { label="Group"; b } }' },
  component: { syntax: 'plantuml', source: '@startuml\ndatabase "All data" as DB\n[Web shop] --> DB : reads\n@enduml' },
  usecase: { syntax: 'plantuml', source: '@startuml\nBuyer --> (Buy it)\n@enduml' },
};

test('every part is drawn under its id', () => {
  for (const [written, value] of Object.entries(cases)) {
    const parts = diagramParts(value), drawn = drawnIds(value);
    assert.equal(parts.written, written);
    for (const part of [...parts.nodes, ...parts.groups, ...parts.links]) assert.ok(drawn.has(part.id), `${written} draws ${part.id}`);
  }
});

test('names are those of the source, and labels are plain text', () => {
  const named = value => diagramParts(value).nodes.map(node => [node.name, node.label]);
  assert.deepEqual(named(cases.flowchart), [['A', 'Say "hi"\ntwice'], ['B', 'B'], ['C', 'C']]);
  assert.deepEqual(named(cases.state), [['root_start', ''], ['Idle', 'Idle'], ['Run', 'Big one']]);
  assert.deepEqual(named(cases.graph), [['a', 'Plan it'], ['long name', 'long name'], ['b', 'b']]);
  assert.deepEqual(new Map(named(cases.component)), new Map([['Web shop', 'Web shop'], ['DB', 'All data']]));
  assert.deepEqual(named(cases.usecase), [['Buyer', 'Buyer'], ['Buy it', 'Buy it']]);
  assert.deepEqual(diagramParts(cases.flowchart).links.map(({ from, to, label }) => [from, to, label]), [['A', 'B', 'yes'], ['A', 'C', 'yes']]);
  assert.deepEqual(diagramParts(cases.flowchart).groups, [{ id: 'S', name: 'S', label: 'Group' }]);
});

test('other diagrams and unreadable ones have no parts', () => {
  for (const value of ['pie\n  "A" : 1', 'sequenceDiagram\n  A->>B: Hi', 'flowchart LR\n  A -->', '@startuml', 3, undefined, { syntax: 'plantuml', source: '@startuml\nstart\n:Do it;\nstop\n@enduml' }]) assert.equal(diagramParts(value), undefined);
});
