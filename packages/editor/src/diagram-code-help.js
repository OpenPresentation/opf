// What the Diagram Studio's code box offers someone who does not know Mermaid: a small diagram of each common type to start from, lines
// to add to it, and the parser's errors in plain words. No DOM, so test/diagram-code.mjs checks every offer against the real engine.
import { checkDiagram, diagramHighlightNameIssues, diagramParts, diagramPayload } from "@openpresentation/opf/composition";

/** The languages a diagram can be written in, as people know them. */
export const DIAGRAM_LANGUAGES = Object.freeze({ mermaid: "Mermaid", dot: "Graphviz DOT", plantuml: "PlantUML" });

/** One diagram to start from per type. `type` is what `checkDiagram` calls it; DOT and PlantUML are one entry each, whatever they draw. */
export const DIAGRAM_STARTS = Object.freeze([
  { type: "flowchart", label: "Flowchart", source: "flowchart LR\n  A[Order] --> B{In stock?}\n  B -->|Yes| C[Ship]\n  B -->|No| D[Review]" },
  { type: "sequence", label: "Sequence", source: "sequenceDiagram\n  Customer->>Shop: Place order\n  Shop->>Warehouse: Reserve items\n  Warehouse-->>Shop: Reserved\n  Shop-->>Customer: Order confirmed" },
  { type: "mindmap", label: "Mind map", source: "mindmap\n  root((Launch))\n    Product\n      Beta test\n    Marketing\n      Website\n    Sales" },
  { type: "state", label: "States", source: "stateDiagram-v2\n  [*] --> Draft\n  Draft --> Review: Submit\n  Review --> Draft: Return\n  Review --> Published: Approve" },
  { type: "timeline", label: "Timeline", source: "timeline\n  2025 : First release\n  2026 : Partners join\n  2027 : New regions" },
  { type: "gantt", label: "Gantt", source: "gantt\n  dateFormat YYYY-MM-DD\n  section Build\n  Design :a1, 2027-01-04, 10d\n  Develop :a2, after a1, 15d\n  section Launch\n  Release :a3, after a2, 5d" },
  { type: "er", label: "Data model", source: "erDiagram\n  CUSTOMER ||--o{ ORDER : places\n  ORDER ||--|{ ITEM : contains" },
  { type: "class", label: "Classes", source: "classDiagram\n  class Order {\n    +number total\n    +ship()\n  }\n  Customer --> Order : places" },
  { type: "sankey", label: "Sankey", source: "sankey\nVisits,Sign-ups,40\nVisits,Left,60\nSign-ups,Customers,25\nSign-ups,Inactive,15" },
  { type: "chord", label: "Chord", source: "chord\nPlatform,Web,38\nPlatform,Mobile,24\nWeb,Mobile,16\nMobile,Platform,21" },
  { type: "dot", syntax: "dot", label: "Graphviz DOT", source: "digraph {\n  rankdir=LR\n  Idea -> Prototype -> Launch\n}" },
  { type: "plantuml", syntax: "plantuml", label: "PlantUML", source: "@startuml\nCustomer -> Shop : Place order\nShop --> Customer : Order confirmed\n@enduml" },
]);

/** The entry of DIAGRAM_STARTS a drawn diagram belongs to: its language for DOT and PlantUML, its type otherwise. */
export const diagramStartType = (syntax, type) => (syntax === "mermaid" ? type : syntax);

/** A name for a new box that the diagram does not use yet: the next letter, then N1, N2 and so on. */
function freeName(names) {
  for (const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") if (!names.has(letter)) return letter;
  for (let n = 1; ; n++) if (!names.has("N" + n)) return "N" + n;
}

// A line to add, with the words to type over between two bars: "  A --> E[|New step|]". `last` is the newest box, `next` a free name.
const LINES = {
  flowchart: [
    ["Step", ({ last, next }) => `  ${last} --> ${next}[¦New step¦]`],
    ["Decision", ({ last, next }) => `  ${last} --> ${next}{¦Approved?¦}`],
    ["Link with words", ({ last, next }) => `  ${last} -->|¦Yes¦| ${next}[Next step]`],
  ],
  sequence: [
    ["Message", () => "  Customer->>Shop: ¦New message¦"],
    ["Reply", () => "  Shop-->>Customer: ¦New reply¦"],
  ],
  mindmap: [["Idea", () => "    ¦New idea¦"]],
  state: [["Step between states", () => "  Review --> ¦Archived¦"]],
  timeline: [["Period", () => "  2028 : ¦New event¦"]],
  gantt: [["Task", () => "  ¦New task¦ : 5d"]],
  er: [["Relationship", () => "  CUSTOMER ||--o{ ¦ADDRESS¦ : has"]],
  class: [["Relationship", () => "  Order --> ¦Invoice¦ : creates"]],
  sankey: [["Flow", () => "Customers,¦Renewals¦,10"]],
  chord: [["Flow", () => "Web,¦Design¦,12"]],
  dot: [["Link", () => "  Launch -> ¦Review¦"]],
  plantuml: [["Message", () => "Customer -> Shop : ¦New message¦"]],
};

/** The lines a type can add, by label. */
export const diagramLines = (startType) => (LINES[startType] ?? []).map(([label]) => label);

/** `source` with one line added at its end (before the line that closes a DOT or PlantUML diagram), and where its words to type over are. */
export function addDiagramLine(source, syntax, startType, label) {
  const line = LINES[startType]?.find(([name]) => name === label)?.[1];
  if (!line) return undefined;
  const nodes = startType === "flowchart" ? diagramParts({ source, syntax })?.nodes ?? [] : [];
  const names = new Set(nodes.map((node) => node.name));
  const first = freeName(names);
  // A flowchart with no box yet gets both ends of the link.
  const last = nodes.at(-1)?.name ?? first;
  const next = nodes.length ? first : freeName(new Set([first]));
  const [before, words, after] = line({ last, next }).split("¦");
  const body = source.trimEnd();
  const close = syntax === "mermaid" ? undefined : /\r?\n[ \t]*(?:\}|@end\w*)$/.exec(body);
  const at = close ? close.index : body.length;
  const start = at + 1 + before.length;
  return { source: body.slice(0, at) + "\n" + before + words + after + body.slice(at), selection: [start, start + words.length] };
}

/** The value for `source`, in the form the deck has it: a string stays one while it is Mermaid. */
export function diagramWithSource(value, source, syntax) {
  if (typeof value === "string") return syntax === "mermaid" ? source : { source, syntax };
  const { syntax: _, ...rest } = value;
  return { ...rest, source, ...(syntax === "mermaid" ? {} : { syntax }) };
}

/** `value` without the highlight entries its text has no box or link for; a deck with one of those is not valid. */
export function withoutLostHighlights(value) {
  const lost = new Set(diagramHighlightNameIssues(value).map((issue) => issue.path.split(/[./]/).filter(Boolean).slice(-2).join(".")));
  if (!lost.size) return value;
  const { highlight, ...rest } = value;
  const next = { ...highlight };
  for (const key of ["nodes", "links"]) if (Array.isArray(next[key])) {
    next[key] = next[key].filter((_, index) => !lost.has(key + "." + index));
    if (!next[key].length) delete next[key];
  }
  return next.nodes || next.links ? { ...rest, highlight: next } : rest;
}

/** The language a text is written in, so pasted DOT or PlantUML is recognized without a setting. */
export function diagramLanguage(source, current) {
  const text = source.trimStart();
  return /^@start/.test(text) ? "plantuml" : /^(?:strict\s+)?(?:di)?graph\b[^\n{;]*\s*\{/i.test(text) ? "dot"
    : current !== "mermaid" && checkDiagram(source).ok ? "mermaid" : current;
}

// Mermaid's parser lists the tokens it could have read. These are the ones a person can act on.
const CLOSERS = [[/'(?:SQE)'/, "]"], [/'(?:DIAMOND_STOP)'/, "}"], [/'(?:PE)'/, ")"]];

/** A parser issue in plain words, with its line. */
export function explainDiagramIssue(issue, source, syntax = "mermaid") {
  const lines = source.split("\n");
  const line = issue.line >= 1 ? Math.min(issue.line, lines.length) : undefined;
  const where = line ? `Line ${line}: ` : "";
  const { message } = issue;
  if (issue.code === "diagram-empty") return { message: "Write some code, or pick a type to start from." };
  if (syntax === "mermaid" && /^No diagram type detected/.test(message)) {
    return { line: 1, message: "Line 1: the first line says what to draw, such as flowchart LR, sequenceDiagram or mindmap." };
  }
  const expected = /^Expecting (.+), got '([^']*)'$/.exec(message);
  if (expected) {
    const closer = CLOSERS.find(([token]) => token.test(expected[1]))?.[1];
    if (closer) {
      // The parser notices at the next line; the mistake is on the line that opens more than it closes.
      const opener = { "]": "[", "}": "{", ")": "(" }[closer];
      const count = (text, mark) => text.replace(/"[^"]*"/g, "").split(mark).length;
      const open = lines.slice(0, line).findIndex((text) => count(text, opener) > count(text, closer)) + 1 || line;
      return { line: open, message: `Line ${open}: a closing ${closer} is missing.` };
    }
    if (["EOF", "$end", "NEWLINE"].includes(expected[2])) return { line, message: `${where}this line isn't finished.` };
    return { line, message: `${where}something here can't be read.` };
  }
  if (/^Lexical error/.test(message)) return { line, message: `${where}something here can't be read.` };
  return { line, message: where + message };
}

/** The language, type and text of a diagram value. */
export function readDiagramCode(value) {
  const payload = diagramPayload(value);
  if (!payload) return undefined;
  const checked = checkDiagram(value);
  return { source: payload.source, syntax: payload.syntax, startType: checked.ok ? diagramStartType(payload.syntax, checked.type) : undefined };
}
