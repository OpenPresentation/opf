// Editing a diagram by its boxes and links (diagram-edit.js): what each edit writes in Mermaid, DOT and PlantUML, what it refuses, and
// random edits on every kind, each checked against what core draws.
import assert from "node:assert/strict";
import { diagramParts, checkDiagram } from "@openpresentation/opf/composition";
import { addDiagramNode, connectDiagramNodes, editableDiagram, removeDiagramLink, removeDiagramNode, renameDiagramLink, renameDiagramNode } from "../dist/diagram-edit.js";

const code = (run) => { try { run(); } catch (error) { return error.code; } return undefined; };
const lines = (...rows) => rows.join("\n");
const linkId = (value, from, to) => { const parts = diagramParts(value), id = (name) => [...parts.nodes, ...parts.groups].find((node) => node.name === name).id; return parts.links.find((link) => link.from === id(from) && link.to === id(to)).id; };
const nodeId = (value, name) => diagramParts(value).nodes.find((node) => node.name === name).id;

// ---- Mermaid flowcharts ---------------------------------------------------------------------------------------------------------------------
{
  const flow = lines("flowchart LR", "  %% the plan", "  Plan --> Build{Ready?} -->|yes| Ship", "  Build -- no --> Plan", "  style Ship fill:#eee", "  linkStyle 1,2 stroke:red", "");
  assert.equal(renameDiagramNode(flow, "Plan", "Plan it"), flow.replace("  Plan -->", "  Plan[Plan it] -->"));
  assert.equal(renameDiagramNode(flow, "Build", 'Is it "done"?\nReally'), flow.replace("{Ready?}", '{"Is it #quot;done#quot;?<br>Really"}'));
  assert.equal(renameDiagramNode(flow, "Build", " Ready? "), flow, "the same words change nothing");
  assert.equal(renameDiagramLink(flow, linkId(flow, "Build", "Ship"), "of course"), flow.replace("|yes|", "|of course|"));
  assert.equal(renameDiagramLink(flow, linkId(flow, "Build", "Ship"), ""), flow.replace("|yes|", ""));
  assert.equal(renameDiagramLink(flow, linkId(flow, "Build", "Plan"), ""), flow.replace("-- no -->", "-->"));
  assert.equal(renameDiagramLink(flow, linkId(flow, "Plan", "Build"), "start"), flow.replace("Plan -->", "Plan -->|start|"));
  assert.deepEqual(addDiagramNode(flow, { label: "Measure results", from: "Ship" }), { value: flow.replace("stroke:red\n", "stroke:red\n  Ship --> measureResults[Measure results]\n"), id: "measureResults" });
  assert.equal(connectDiagramNodes(flow, "Ship", "Plan").value, flow.replace("stroke:red\n", "stroke:red\n  Ship --> Plan\n"));
  // Removing a link or box takes its styling along, and the numbered link styles follow.
  assert.equal(removeDiagramLink(flow, linkId(flow, "Plan", "Build")), lines("flowchart LR", "  %% the plan", "  Build{Ready?} -->|yes| Ship", "  Build -- no --> Plan", "  style Ship fill:#eee", "  linkStyle 0,1 stroke:red", ""));
  assert.equal(removeDiagramNode(flow, "Ship"), lines("flowchart LR", "  %% the plan", "  Plan --> Build{Ready?}", "  Build -- no --> Plan", "  linkStyle 1 stroke:red", ""));
  assert.equal(code(() => renameDiagramNode(flow, "Plan", "  ")), "diagram-label-empty");
  assert.equal(code(() => renameDiagramNode(flow, "Nope", "x")), "diagram-part-missing");
  assert.equal(code(() => removeDiagramNode("flowchart LR\n  A", "A")), "diagram-last-node");
}
{
  // One of several links written together becomes a statement of its own.
  const fan = "flowchart TB\n  A & B -->|to| C & D";
  const cut = removeDiagramLink(fan, linkId(fan, "A", "D"));
  assert.deepEqual(diagramParts(cut).links.map((link) => `${link.from}${link.to}${link.label}`).sort(), ["ACto", "BCto", "BDto"]);
  const renamed = renameDiagramLink(fan, linkId(fan, "B", "C"), "alone");
  assert.deepEqual(diagramParts(renamed).links.map((link) => `${link.from}${link.to}${link.label}`).sort(), ["ACto", "ADto", "BCalone", "BDto"]);
}
{
  // The highlight follows the box it names, and the object keeps its form.
  const value = { source: "flowchart LR\n  A[Plan] --> B[Build]\n  B --> C", alt: "Three steps", highlight: { nodes: ["Plan", "B"], links: ["A->B", { from: "B", to: "C" }] } };
  assert.deepEqual(renameDiagramNode(value, "A", "Think").highlight, { nodes: ["Think", "B"], links: ["A->B", { from: "B", to: "C" }] });
  assert.deepEqual(removeDiagramNode(value, "A"), { source: "flowchart LR\n  B[Build]\n  B --> C", alt: "Three steps", highlight: { nodes: ["B"], links: [{ from: "B", to: "C" }] } });
  assert.deepEqual(removeDiagramLink(value, linkId(value, "A", "B")).highlight, { nodes: ["Plan", "B"], links: [{ from: "B", to: "C" }] });
  assert.equal("highlight" in removeDiagramNode({ ...value, highlight: { nodes: ["C"] } }, "C"), false);
  assert.equal(value.highlight.nodes.length, 2, "the value that was given is not changed");
}

// ---- State diagrams -------------------------------------------------------------------------------------------------------------------------
{
  const state = lines("stateDiagram-v2", "  [*] --> Idle", "  Idle --> Run: go", '  state "Big one" as B', "  Run --> B", "  note right of B : hi");
  assert.equal(renameDiagramNode(state, "B", "Bigger"), state.replace("Big one", "Bigger"));
  assert.equal(diagramParts(renameDiagramNode(state, "Idle", "At rest")).nodes.find((node) => node.id === "Idle").label, "At rest");
  assert.equal(renameDiagramLink(state, linkId(state, "Idle", "Run"), "now"), state.replace("go", "now"));
  assert.equal(code(() => renameDiagramNode(state, "root_start", "x")), "diagram-label-fixed");
  assert.equal(removeDiagramNode(state, "B"), lines("stateDiagram-v2", "  [*] --> Idle", "  Idle --> Run: go"));
}

// ---- DOT ------------------------------------------------------------------------------------------------------------------------------------
{
  const dot = { syntax: "dot", source: lines("digraph {", "  rankdir=LR // sideways", '  a [shape=box, label="Plan it"];', '  a -> b -> "c d" [label="yes", style=dashed];', '  subgraph cluster_x { label="G"; e; f }', "  b -> {e f}", "}") };
  assert.equal(renameDiagramNode(dot, "a", 'Say "hi"').source, dot.source.replace('"Plan it"', '"Say \\"hi\\""'));
  assert.equal(diagramParts(renameDiagramNode(dot, nodeId(dot, "c d"), "Sea")).nodes.find((node) => node.name === "c d").label, "Sea");
  assert.equal(renameDiagramLink(dot, linkId(dot, "a", "b"), "maybe").source, dot.source.replace('a -> b -> "c d" [label="yes", style=dashed];', 'a -> b [label="maybe", style=dashed]\n  b -> "c d" [label="yes", style=dashed];'));
  assert.equal(removeDiagramNode(dot, "e").source, dot.source.replace(" e;", "").replace("{e f}", "f"));
  assert.equal(addDiagramNode(dot, { label: "Next", from: nodeId(dot, "c d") }).value.source, dot.source.replace(/\n\}$/, '\n  next [label="Next"];\n  "c d" -> next;\n}'));
  assert.equal(connectDiagramNodes({ syntax: "dot", source: "graph { a -- b }" }, "b", "a").value.source, "graph { a -- b\n  b -- a;\n}");
}

// ---- PlantUML -------------------------------------------------------------------------------------------------------------------------------
{
  const puml = { syntax: "plantuml", source: lines("@startuml", "[Web] --> [API] : calls", 'component "Data base" as DB', "[API] ..> DB", "database Orders", "[My thing] --> Orders", "@enduml") };
  assert.equal(renameDiagramNode(puml, "DB", "Records").source, puml.source.replace("Data base", "Records"));
  assert.equal(renameDiagramNode(puml, "Orders", "All orders").source, puml.source.replace("database Orders", 'database "All orders" as Orders'));
  assert.equal(renameDiagramNode(puml, "API", "Service layer").source, puml.source.replaceAll("[API]", "[Service layer]"));
  assert.equal(removeDiagramNode(puml, "API").source, lines("@startuml", "[Web]", 'component "Data base" as DB', "database Orders", "[My thing] --> Orders", "@enduml"));
  assert.equal(addDiagramNode(puml, { label: "Web" }).value.source, puml.source.replace("@enduml", "[Web 2]\n@enduml"));
  assert.equal(renameDiagramLink(puml, linkId(puml, "API", "DB"), "reads").source, puml.source.replace("[API] ..> DB", "[API] ..> DB : reads"));
  assert.equal(code(() => renameDiagramNode(puml, "API", "Web")), "diagram-text-only", "two boxes cannot become one");
  const cases = { syntax: "plantuml", source: "@startuml\nUser --> (Buy it)\n(Pay) <-- User\n@enduml" };
  assert.equal(renameDiagramNode(cases, nodeId(cases, "Buy it"), "Order").source, cases.source.replace("Buy it", "Order"));
  assert.ok(editableDiagram(cases).links.length === 2);
}

// ---- What stays text ------------------------------------------------------------------------------------------------------------------------
for (const source of ["sequenceDiagram\n  Ana->>Bo: Hello", "mindmap\n  Root\n    A", "flowchart LR\n  A -->", "pie\n  \"a\" : 3"]) {
  assert.equal(editableDiagram(source), undefined);
  assert.equal(code(() => addDiagramNode(source)), "diagram-text-only");
}

// ---- Random edits: every one gives a diagram that draws, or is refused --------------------------------------------------------------------------
let seed = 7;
const random = (count) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % count; };
const starts = [
  "flowchart LR\n  A[Plan] --> B{Ok?} -->|yes| C((Ship)) & D\n  B -. no .-> A\n  subgraph S1 [Group]\n    D ==> E\n  end\n  S1 --> F\n  class A,F hot\n  classDef hot fill:#f99\n  linkStyle 0,3 stroke:red",
  "flowchart TB; A-->B; B-->C; X@{ shape: diam, label: \"hi\" }; C --> X; A:::hot & B --- Z",
  'stateDiagram-v2\n  [*] --> Idle\n  Idle --> Run: go\n  state "Big one" as B\n  Run --> B\n  B : more\n  state C {\n    x --> y\n  }\n  B --> [*]',
  { syntax: "dot", source: 'digraph g {\n  node [shape=box]\n  a -> {b c} -> d [label="x"];\n  subgraph cluster_1 { label=One; b; e -> f }\n  d -> "long name":n\n}' },
  { syntax: "dot", source: "graph { a -- b -- c; c -- a }" },
  { syntax: "plantuml", source: '@startuml\nleft to right direction\n[Web] --> [API] : calls\npackage "Back" {\n  database Orders\n  [API] ..> Orders\n}\nactor User\nUser -> [Web]\n@enduml' },
  { syntax: "plantuml", source: '@startuml\n[*] --> Idle\nIdle --> Running : start\nstate "Shut down" as Off\nRunning --> Off\nOff --> [*]\n@enduml' },
  { syntax: "plantuml", source: "@startuml\nactor Buyer as B\nB --> (Buy it)\n(Pay) <-- B : often\n(Buy it) --> (Pay)\n@enduml" },
];
const words = ["Think", "Check it (twice)", "50% & more", 'The "end"', "Two\nlines", "a", "Ünïcode #1", "x < y; z", "[draft]", "end", "A -> B", "50:50"];
let done = 0;
const refused = {};
for (const [at, start] of starts.entries()) {
  assert.ok(editableDiagram(start), `kind ${at} opens`);
  for (let round = 0; round < 25; round++) {
    let value = start;
    for (let step = 0; step < 6; step++) {
      const parts = editableDiagram(value);
      assert.ok(parts, `kind ${at} stays editable:\n${value.source ?? value}`);
      const node = parts.nodes[random(parts.nodes.length)], other = parts.nodes[random(parts.nodes.length)], link = parts.links[random(parts.links.length || 1)], word = words[random(words.length)], kind = random(6);
      try {
        const next = kind === 0 ? renameDiagramNode(value, node.id, word) : kind === 1 && link ? renameDiagramLink(value, link.id, word) : kind === 2 ? addDiagramNode(value, { label: word, from: node.id }).value : kind === 3 ? connectDiagramNodes(value, node.id, other.id).value : kind === 4 ? removeDiagramNode(value, node.id) : link ? removeDiagramLink(value, link.id) : value;
        assert.ok(checkDiagram(next).ok);
        value = next;
        done++;
      } catch (error) {
        if (!error.code?.startsWith("diagram-")) throw error;
        const key = `${at} ${error.code} ${["rename", "relabel", "add", "connect", "remove", "unlink"][kind]}`;
        (refused[key] ??= []).push(`${node.name} | ${link && `${link.from}>${link.to}`} | ${word}\n${value.source ?? value}`);
      }
    }
  }
}
if (process.env.SHOW) for (const [key, list] of Object.entries(refused)) console.log(`== ${key} x${list.length}\n${list[0]}`);
const refusals = Object.values(refused).flat().length;
assert.ok(done > 1000 && refusals < done * 0.1, `${done} edits made, ${refusals} refused`);
console.log(`diagram-edit: ok (${done} random edits, ${refusals} refused)`);
