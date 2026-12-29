// The Diagram Studio's code box without a page: every diagram it offers and every line it adds is drawn by the real engine, pasted text is
// recognized by its language, errors read plainly, and an edit keeps the deck's own form and highlight.
import assert from "node:assert/strict";
import { checkDiagram, diagramHighlightNameIssues } from "@openpresentation/opf/composition";
import { DIAGRAM_STARTS, addDiagramLine, diagramLanguage, diagramLines, diagramStartType, diagramWithSource, explainDiagramIssue, readDiagramCode, withoutLostHighlights } from "../dist/diagram-code-help.js";

let added = 0;
for (const { type, syntax = "mermaid", label, source } of DIAGRAM_STARTS) {
  const checked = checkDiagram({ source, syntax });
  assert.ok(checked.ok, `${label} is drawn: ${checked.issue?.message}`);
  assert.equal(diagramStartType(syntax, checked.type), type, label);
  assert.equal(diagramLanguage(source, "mermaid"), syntax, `${label} is recognized when it is pasted`);
  assert.equal(diagramLanguage(source, "dot"), syntax, `${label} is recognized over DOT`);
  assert.ok(diagramLines(type).length, `${label} offers a line to add`);
  for (const name of diagramLines(type)) {
    // Twice: the second line must not clash with the first.
    let next = { source: source + "\n" };
    for (let n = 0; n < 2; n++) next = addDiagramLine(next.source, syntax, type, name);
    const result = checkDiagram({ source: next.source, syntax });
    assert.ok(result.ok, `${label}, ${name}: ${result.issue?.message}\n${next.source}`);
    assert.equal(result.type, checked.type);
    assert.ok(next.source.slice(...next.selection).length > 1);
    assert.doesNotMatch(next.source, /¦/);
    added++;
  }
}
assert.equal(addDiagramLine("pie", "mermaid", "pie", "Step"), undefined);
{
  const { source, selection } = addDiagramLine(DIAGRAM_STARTS[0].source, "mermaid", "flowchart", "Step");
  assert.ok(source.endsWith("\n  D --> E[New step]"));
  assert.equal(source.slice(...selection), "New step");
  assert.match(addDiagramLine("digraph {\r\n  a -> b\r\n}", "dot", "dot", "Link").source, /b\n {2}Launch -> Review\r\n\}$/);
}

const explain = (source, syntax) => explainDiagramIssue(checkDiagram({ source, syntax }).issue, source, syntax);
assert.deepEqual(explain("flowchart LR\n  A -->"), { line: 2, message: "Line 2: this line isn't finished." });
assert.deepEqual(explain("flowchart LR\n  A[Order --> B"), { line: 2, message: "Line 2: a closing ] is missing." });
assert.deepEqual(explain("flowchart LR\n  A{Order --> B"), { line: 2, message: "Line 2: a closing } is missing." });
assert.deepEqual(explain("flowchart LR\n  A(Order --> B"), { line: 2, message: "Line 2: a closing ) is missing." });
assert.equal(explain("flowchart LR\n  A[Order] --> B\n  B --> C[Ship\n  B --> D[Review]").line, 3, "the line with the mistake, not the one after it");
assert.match(explain("flowchart LR\n  A --> B\n  B --> [C]").message, /^Line 3: something here can't be read/);
assert.match(explain("Order to Ship").message, /^Line 1: the first line says what to draw/);
assert.match(explain("").message, /pick a type to start from/);
assert.match(explain("digraph { a -> }", "dot").message, /^Line 1: Expected a node ID/);

assert.equal(diagramWithSource("flowchart LR\n  A", "flowchart LR\n  B", "mermaid"), "flowchart LR\n  B");
assert.deepEqual(diagramWithSource("flowchart LR\n  A", "digraph { a }", "dot"), { source: "digraph { a }", syntax: "dot" });
assert.deepEqual(diagramWithSource({ source: "digraph { a }", syntax: "dot", alt: "One box" }, "flowchart LR\n  A", "mermaid"), { source: "flowchart LR\n  A", alt: "One box" });
assert.deepEqual(readDiagramCode({ source: "digraph { a }", syntax: "dot" }), { source: "digraph { a }", syntax: "dot", startType: "dot" });
assert.equal(readDiagramCode(undefined), undefined);

{
  const value = { source: "flowchart LR\n  A[Plan] --> B[Build] --> C[Ship]", highlight: { nodes: ["Ship", "A"], links: ["A->B", "B->Z"] } };
  assert.deepEqual(withoutLostHighlights(value).highlight, { nodes: ["Ship", "A"], links: ["A->B"] });
  const renamed = { ...value, source: value.source.replace("Ship", "Shi") };
  assert.deepEqual(withoutLostHighlights(renamed).highlight, { nodes: ["A"], links: ["A->B"] });
  assert.deepEqual(diagramHighlightNameIssues(withoutLostHighlights(renamed)), []);
  assert.equal(withoutLostHighlights({ source: "flowchart LR\n  X", highlight: { nodes: ["Ship"] } }).highlight, undefined);
}
console.log(`diagram code checks passed (${DIAGRAM_STARTS.length} diagrams, ${added} added lines)`);
