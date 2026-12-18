# Diagrams

A `diagram` is a diagram written as text. You write [Mermaid](https://mermaid.js.org), [Graphviz DOT](#graphviz-dot) or [PlantUML](#plantuml) source, and the engines draw it in the deck's own fonts and colors, so a flowchart, a sequence of messages or a mind map looks like the rest of the slide and not like a pasted screenshot. This guide covers when to use one, how to write it in JSON, YAML and Markdown, what it looks like, how it is sized, and how it exports. The field reference is [Content payloads](content-payloads.md#diagram); the schema definition is `$defs.Diagram` (`opf schema presentation '/$defs/Diagram'`).

## When to use a diagram

Choose the content kind by what the content is, not by how it should look.

| The content is | Use |
| --- | --- |
| Steps, a decision flow, systems and how they connect, messages between parties, states and transitions, a hierarchy, an entity model | `diagram` |
| Numbers plotted on axes or as shares of a whole, where the values should stay editable data | `chart` |
| Dated or ordered milestones with progress (`done`, `current`, `planned`) | `timeline` (the payload, with its status design) |
| Parallel entries with details, or a short sequence of one-line steps | a list (`items`) or layout `process` |
| A single-root reporting tree of up to eight people (an assistant is an entry with `assistant: true`), or up to seven overlapping sets (their common overlap named by a last entry with `overlap: true`) | a list on layout `org-chart` or `venn` ([Trees and set overlap](smartart.md#trees-and-set-overlap-sh-21)) |

A Mermaid `pie` or `timeline` diagram is a quick picture. A `chart` or `timeline` payload keeps the data editable and gets the engines' chart and timeline design, with highlights and status words. Prefer the payload when it fits and the diagram when only a diagram can show the structure.

## Writing one

A string is shorthand for `{ "source": value }`. The object form adds `alt`, the text alternative, and `syntax`: `"mermaid"` (the default), `"dot"` for a [Graphviz DOT](#graphviz-dot) graph or `"plantuml"` for a [PlantUML](#plantuml) diagram. A diagram is a root payload, a block, or the content of a layout region that accepts it. It takes a `caption` like an image or a chart.

```json
{
  "title": "Every request is reviewed before it ships",
  "diagram": "flowchart LR\n  A[Request] --> B{Approved?}\n  B -->|yes| C[Build]\n  B -->|no| D[Revise]\n  D --> A"
}
```

The slide this draws, in the engine's default design:

![The slide drawn from the example: the title above a flowchart in which a request goes to an Approved? decision, yes leads to Build and no leads to Revise, which loops back to the request.](images/diagrams/review-loop.svg)

With an `alt` and a caption:

```json
{
  "title": "A rejected brief returns to its author",
  "diagram": {
    "source": "flowchart LR\n  A[Brief] --> B{Approved?}\n  B -->|yes| C[Build]\n  B -->|no| A",
    "alt": "A brief goes to review. Approved work is built; rejected work returns to the brief."
  },
  "caption": "Figure 1. The review loop"
}
```

![The slide drawn from the example: a brief goes to an Approved? decision, yes leads to Build and no returns to the brief, with the caption Figure 1. The review loop under the diagram.](images/diagrams/review-loop-caption.svg)

As YAML a block scalar keeps the source readable:

```yaml
- title: Every request is reviewed before it ships
  diagram:
    alt: A request is approved or revised, then built.
    source: |-
      flowchart LR
        A[Request] --> B{Approved?}
        B -->|yes| C[Build]
        B -->|no| D[Revise]
        D --> A
```

Beside text, give the slide `blocks`; the diagram takes its own cell:

```json
{
  "title": "The client talks to one API",
  "blocks": [
    { "bullets": ["The client creates a deck with one call", "The API validates it before it answers"] },
    { "diagram": "sequenceDiagram\n  Client->>API: POST /decks\n  API-->>Client: 201 Created" }
  ]
}
```

![The slide drawn from the example: two bullets on the left and, on the right, a sequence diagram in which the client sends POST /decks to the API and the API answers 201 Created.](images/diagrams/beside-text.svg)

### In Markdown

A fenced block whose info word is `mermaid` is a diagram, one whose info word is `dot` is a [DOT diagram](#graphviz-dot) (`{ source, syntax: "dot" }`) and one whose info word is `plantuml` a [PlantUML diagram](#plantuml) (`{ source, syntax: "plantuml" }`). An optional `alt="..."` after the word is its text alternative. `toMarkdown` writes a diagram back the same way, so the round trip is lossless.

````markdown
# Every request is reviewed before it ships

```mermaid alt="A request is approved or revised, then built."
flowchart LR
  A[Request] --> B{Approved?}
  B -->|yes| C[Build]
  B -->|no| D[Revise]
  D --> A
```
````

A source with a blank first or last line, or an `alt` that holds a backtick or a line break, cannot be written as a fence; the writer then uses an `opf-block`, which reads back exactly. See [Markdown and outlines](markdown.md). A runnable deck is [`examples/markdown/diagrams.opf.md`](../examples/markdown/diagrams.opf.md), and the JSON fixture [`examples/technical/diagrams.opf.json`](../examples/technical/diagrams.opf.json) has seven slides.

## Supported Mermaid families

OPF draws diagrams with [pele](https://pele.run), the shared layout/drawing library pinned as `pele@1.13.0` in this source. It parses Mermaid 12.1 syntax. OPF reads the supported DOT and PlantUML subsets itself and adapts them to the same engine; these are not separate Graphviz or PlantUML renderer installations. The first line of the source names the family. All the built-in families are supported; ZenUML is not.

| Family | First line | Shows |
| --- | --- | --- |
| Flowchart | `flowchart LR` or `TB` | Steps, decisions and flow |
| Sequence | `sequenceDiagram` | Messages between participants over time |
| Class | `classDiagram` | Classes, members and relationships |
| State | `stateDiagram-v2` | States and transitions |
| Entity relationship | `erDiagram` | Entities, attributes and cardinalities |
| Gantt | `gantt` | Tasks on a calendar |
| Pie | `pie` | Shares of a whole |
| Quadrant | `quadrantChart` | Points on two axes |
| Mind map | `mindmap` | A hierarchy of ideas |
| Timeline | `timeline` | Periods with events, in sections |
| User journey | `journey` | Tasks with a satisfaction score |
| XY chart | `xychart` | Bars and lines on axes |
| Sankey | `sankey` | Flows between nodes |
| Git graph | `gitGraph` | Commits, branches and merges |
| C4 | `C4Context` and the other C4 headers | System context, containers, components |
| Block | `block` | Blocks on a grid |
| Architecture | `architecture-beta` | Services, groups and connections |
| Kanban | `kanban` | Columns of cards |
| Packet | `packet` | Bit fields of a protocol packet |
| Radar | `radar-beta` | Several measures on radial axes |
| Treemap | `treemap` | Nested rectangles sized by value |
| Venn | `venn-beta` | Overlapping sets |
| Ishikawa | `ishikawa-beta` | Causes of a problem (fishbone) |
| Requirement | `requirementDiagram` | Requirements and what satisfies them |
| Wardley map | `wardley-beta` | Components by visibility and evolution |
| Tree view | `treeView-beta` | A folder-style hierarchy |
| Event modeling | `eventmodeling` | Commands, events and views along a timeline |
| Railroad | `railroad-beta` (also `railroad-ebnf-beta`, `railroad-abnf-beta`, `railroad-peg-beta`) | The syntax of a grammar |
| Cynefin | `cynefin-beta` | Items placed in the Cynefin domains |
| Use case | `usecase-beta` | Actors, use cases and system boundaries |
| Swimlane | `swimlane-beta` | A flowchart in lanes |
| Agent flow | `agentflow-beta` | The steps and tools of an agent workflow |

The six most useful, each as a complete source and the slide it draws in the default design:

````text
flowchart LR
  A[Idea] --> B{Worth testing?}
  B -->|yes| C[Prototype]
  B -->|no| D[Park it]
````

![A flowchart: an idea goes to a Worth testing? decision; yes leads to Prototype and no to Park it.](images/diagrams/family-flowchart.svg)

````text
sequenceDiagram
  Client->>API: POST /decks
  API-->>Client: 201 Created
````

![A sequence diagram: the client sends POST /decks to the API, and the API answers 201 Created.](images/diagrams/family-sequence.svg)

````text
mindmap
  root((Strategy))
    Growth
    Efficiency
    People
````

![A mind map: Strategy in a circle at the center with the branches Growth, Efficiency and People.](images/diagrams/family-mindmap.svg)

````text
timeline
  title Regional rollout
  section Pilot
    2026 Q1 : One operations team
  section Rollout
    2026 Q3 : All regions
````

![A timeline titled Regional rollout: the Pilot section in 2026 Q1 with one operations team, and the Rollout section in 2026 Q3 with all regions.](images/diagrams/family-timeline.svg)

````text
stateDiagram-v2
  [*] --> Queued
  Queued --> Building
  Building --> Live: success
  Building --> Failed: error
  Failed --> Queued: retry
````

![A state diagram: Queued goes to Building, which goes to Live on success or Failed on error, and Failed returns to Queued on retry.](images/diagrams/family-state.svg)

````text
journey
  title Onboarding
  section Sign up
    Create an account: 5: New user
    Verify the email: 3: New user
  section First week
    Build a first deck: 4: New user
````

![A user journey titled Onboarding: creating an account scores 5, verifying the email 3 and building a first deck 4.](images/diagrams/family-journey.svg)

For the full syntax of each family, read the [Mermaid documentation](https://mermaid.js.org/intro/); pele follows it, but draws with its own layout (see [The engine](#the-engine)).

## Chord, circle packing, arc and tile map

Four families are OPF families, not Mermaid diagrams: Mermaid has no syntax for them and PowerPoint no native chart, so OPF defines their grammar, reads and lays them out itself and draws them in pele's dialect. They size, style, export and import exactly as the Mermaid families do. Name the family alone on the first line (`chord`, `circlepack`, `arc` or `tilemap`); blank lines and `%%` comments are skipped. The name must be alone on the line, so `architecture-beta` is not read as `arc`; Mermaid 12.1 has no diagram type with one of the four names. Each is drawn in the deck's scheme accents, in order, and its body font, with text colors that follow the slide (dark backgrounds included). A runnable deck with one slide per family is [examples/technical/diagram-families.opf.json](../examples/technical/diagram-families.opf.json).

| Family | First line | Shows | Rows |
| --- | --- | --- | --- |
| Chord (an OPF family, not a Mermaid diagram) | `chord` | Flows between groups around a circle | `source,target,value`: a ribbon between the two groups, as wide as the value at each end |
| Circle packing (an OPF family, not a Mermaid diagram) | `circlepack` | A hierarchy sized by value | `"Name"` opens a group; an indented `"Name": value` is a leaf in it (quotes are optional; up to 16 levels) |
| Arc (an OPF family, not a Mermaid diagram) | `arc` | Links between items on a line | An optional `nodes A, B, C` line fixes the order; then `source,target` or `source,target,value` (a value sets the arc's width) |
| Tile map (an OPF family, not a Mermaid diagram) | `tilemap` | Places as equal tiles on a grid (a tile grid map or cartogram) | `label,column,row` or `label,column,row,value`; columns and rows count from 1, and values shade the tiles |

A row is comma-separated; a name with a comma is written in double quotes (`"Smith, J",Ops,4`). Rows that name the same pair again add to it.

````text
chord
Design,Engineering,18
Engineering,Support,9
Support,Design,6
Sales,Engineering,11
Sales,Support,4
````

![A chord diagram: four groups around a circle, with ribbons between them; the widest joins Design and Engineering.](images/diagrams/family-chord.svg)

````text
circlepack
"Product"
  "Search": 14
  "Editor": 22
  "Sharing": 9
"Platform"
  "Storage": 12
  "Billing": 6
````

![A circle packing: two groups, Product and Platform, each a light circle holding solid circles sized by value; Editor is the largest.](images/diagrams/family-circlepack.svg)

````text
arc
nodes Plan, Design, Build, Test, Launch
Plan,Design
Design,Build
Build,Test
Test,Build
Plan,Launch
````

![An arc diagram: five steps on a line from Plan to Launch, joined by arcs above the line; the longest arc joins Plan and Launch.](images/diagrams/family-arc.svg)

````text
tilemap
North,2,1,12
West,1,2,30
Center,2,2,45
East,3,2,18
South,2,3,7
````

![A tile map: five tiles in a plus shape, each with its name and value; Center is the darkest.](images/diagrams/family-tilemap.svg)

What each family draws:

- **Chord.** Each group is an arc of the ring, as long as its total, in the order the rows first name it, clockwise from the top. A ribbon takes the color of the group its row starts at; a row whose source and target are the same group is a ribbon that returns to that group.
- **Circle packing.** A leaf's area is its value, a group's circle holds its children, and the top-level groups take the scheme accents in order. A leaf's name and value are drawn inside it where they fit; the alt text names every circle either way. A single top-level group is drawn as the outer circle with its name above it.
- **Arc.** Items sit on one line in the order of the `nodes` line, or the order the rows first name them, and each link is a half circle above the line, colored by its source. With values the arcs are as thick as their values; without, they are all one width. A dot's size is the item's total.
- **Tile map.** Every tile is the same size and sits at its column and row. Without values the tiles are neutral; with values they are shades of the first accent, lighter to darker by value, and the value is written under the label as it was written in the source.

A malformed row is a finding at its line and column (`The diagram cannot be drawn (line 4, column 16): The value is a number: "lots".`), and so is a value of 0 or less in a chord or circle packing, or two tiles in one cell. A family draws at most 500 items and 500 links, and a tile map's columns and rows run from 1 to 100.

## Graphviz DOT

A [DOT](https://graphviz.org/doc/info/lang.html) graph (`graph` or `digraph`) is a diagram with `syntax: "dot"`. OPF reads the DOT language itself and gives the graph to pele's layered layout, the one that draws a Mermaid flowchart, so a DOT diagram is laid out in ranks as Graphviz's `dot` engine lays it out, sized, styled and exported exactly as a flowchart is. No Graphviz code ships or runs (Graphviz is EPL-2.0), and the drawing is pele's, so it does not match the pixels of a Graphviz rendering.

```json
{
  "title": "Every change passes the same pipeline",
  "diagram": {
    "syntax": "dot",
    "source": "digraph release {\n  rankdir=LR\n  node [shape=box, style=rounded]\n  subgraph cluster_ci {\n    label=\"Continuous integration\"\n    Commit -> Build -> Test\n  }\n  Review [shape=diamond, label=\"Approved?\"]\n  Test -> Review [label=\"passes\"]\n  Test -> Build [label=\"fails\", style=dashed]\n  Review -> Release [label=\"yes\"]\n  Release [shape=ellipse]\n}"
  }
}
```

![The slide drawn from the example: Commit, Build and Test in a group named Continuous integration, Test going to an Approved? diamond when it passes and back to Build, dashed, when it fails, and yes leading to a rounded Release.](images/diagrams/dot-pipeline.svg)

In Markdown, the `dot` fence:

````markdown
# A deck moves from draft to published

```dot alt="A draft is submitted for review; review approves it or sends it back."
digraph states {
  rankdir=LR
  node [shape=circle]
  Draft -> Review [label="submit"]
  Review -> Draft [label="changes"]
  Review -> Published [label="approve"]
  Published [shape=doublecircle]
}
```
````

![The slide drawn from the example on a dark variant: Draft, Review and a double-circled Published, with submit, changes and approve on the edges.](images/diagrams/dot-states.svg)

A runnable deck is [`examples/technical/dot-diagrams.opf.json`](../examples/technical/dot-diagrams.opf.json).

What OPF draws from a DOT source:

| DOT | Drawn as |
| --- | --- |
| `digraph` and `->`, `graph` and `--`, `strict` | Edges with an arrowhead in a digraph and without one in a graph; `strict` draws a repeated edge once |
| `rankdir` (`TB`, `LR`, `BT`, `RL`) | The direction the ranks run (top to bottom by default) |
| `label` on the graph | The diagram's title, drawn above it |
| `subgraph cluster_*` (or `cluster=true`) and its `label` | A labeled group around its nodes, nested as written; a node is in the innermost cluster that mentions it. Other subgraphs only group statements (`rank=same` is not kept) |
| `node [...]`, `edge [...]`, `graph [...]` | Defaults for the statements after them, scoped to their subgraph |
| Node `label` | The node's text: `\n`, `\l` and `\r` break lines, `\N`, `\G`, `\E`, `\T` and `\H` are the node, graph, edge, tail and head names; a record's fields (`{a\|b\|<p> c}`) are its lines; an HTML-like label is read as text (`<br/>` breaks a line) |
| Node `shape` | The shapes in the table below |
| Node `style` | `rounded` rounds a box, `dashed` and `dotted` dash the outline, `bold` thickens it, `invis` leaves the node and its edges out |
| Edge `label` (or `xlabel`) | The edge's label |
| Edge `style` and `penwidth` | `dashed` and `dotted` are a dashed line, `bold` or a `penwidth` of 2 or more a thick one, `invis` an edge that only places its nodes |
| `arrowhead`, `arrowtail`, `dir` | `none` is no marker, the `dot` and `odot` arrows a circle, `tee` and `box` a cross, every other arrow type an arrowhead; `dir=both` draws both ends (with the head's marker), `dir=none` neither, and `dir=back` draws the edge from its head to its tail, which the layout then ranks that way |
| `minlen` | The number of ranks the edge spans (up to 8) |
| Ports (`a:p:n`) | Read and not kept: the layout decides where an edge meets its node |

| DOT shape | Drawn as | PowerPoint shape |
| --- | --- | --- |
| `box`, `rect`, `rectangle`, `square`, `Msquare`, `record` | A rounded box | Rounded rectangle |
| `Mrecord`, `box` with `style=rounded` | A box with rounder corners | Rounded rectangle |
| `ellipse` (the default), `oval`, `egg` | A stadium, which holds its label as an ellipse does | Rounded rectangle (fully rounded) |
| `circle`, `Mcircle`, `doublecircle`, `point` | A circle, a double circle, a small filled circle | Ellipse |
| `diamond`, `Mdiamond` | A diamond | Diamond |
| `hexagon`, `octagon`, `doubleoctagon`, `tripleoctagon`, `septagon` | A hexagon | Hexagon |
| `parallelogram`, `trapezium`, `invtrapezium` | A parallelogram, a trapezoid, an inverted trapezoid | Parallelogram, trapezoid, freeform |
| `triangle`, `invtriangle` | A triangle, an inverted triangle | Triangle, freeform |
| `cylinder`, `note`, `tab`, `folder` | A cylinder, a card with a cut corner, a folder | Freeform |
| `box3d`, `component` | Stacked boxes, a framed box | Rounded rectangles and lines |
| `plaintext`, `plain`, `none`, `underline` | Text without an outline | Text box |
| Any other shape (`house`, `star`, `cds`, ...) | A rounded box | Rounded rectangle |

The deck decides colors, fonts and sizes, as it does for Mermaid: `color`, `fillcolor`, `fontcolor`, `fontname`, `fontsize`, `bgcolor`, `width`, `height`, `pos` and the other attributes of Graphviz's drawing are read and ignored, and so are `style=filled`, `constraint`, `weight`, `splines` and `rank`.

**Layouts OPF does not draw are refused, not approximated.** A graph whose `layout` attribute names another Graphviz engine (`neato`, `fdp`, `sfdp`, `circo`, `twopi`, `osage`, `patchwork`) is not drawn: the slide reports a finding at the attribute's line and column ("OPF draws DOT graphs with a layered layout, as Graphviz's dot engine does; the neato layout is not drawn ...") and the engines draw the "Diagram unavailable" placeholder. Remove the attribute, or write `layout=dot`, to draw the graph in layers. An HTML-like label that holds a `<table>` is refused the same way; write the label as text, or as a record.

In a double-quoted string `\"` is a quote and a backslash before a line break continues the line; every other backslash pair (`\\`, `\n`, `\l`, `\N`) is a label escape, so `"c:\\"` is the text `c:\`. Text arrives as written, backticks included.

A DOT source holds one graph, at most 20,000 characters, 500 edges and 16 levels of nested subgraphs. A syntax error is a finding with its line and column in the DOT source; if pele rejects what OPF made of a source, the finding says so without a position (pele's would be in generated text).

## PlantUML

A [PlantUML](https://plantuml.com) diagram is a diagram with `syntax: "plantuml"`, written from its `@start` line to its `@end` line. OPF reads PlantUML itself and draws each kind as the Mermaid family of the same kind, so a PlantUML diagram is laid out by pele, sized, styled and exported exactly as that family is. No PlantUML code ships or runs (PlantUML is GPL), and the drawing is pele's, so it does not match the pixels of a PlantUML rendering.

```json
{
  "title": "The API answers every request with findings",
  "diagram": {
    "syntax": "plantuml",
    "source": "@startuml\nactor Author\nparticipant \"Deck API\" as API\ndatabase Store\nAuthor -> API : POST /decks\nAPI -> Store : save\nStore --> API : id\nalt valid\n  API --> Author : 201 Created\nelse invalid\n  API --> Author : 422 findings\nend\n@enduml"
  }
}
```

![The slide drawn from the example: Author, Deck API and a Store database with POST /decks, save and id, then an alt frame where a valid deck answers 201 Created and an invalid one 422 findings.](images/diagrams/plantuml-sequence.svg)

In Markdown, the `plantuml` fence:

````markdown
# Every brief is reviewed before it is built

```plantuml
@startuml
start
:Write the brief;
if (Approved?) then (yes)
  :Build the deck;
else (no)
  :Revise it;
endif
stop
@enduml
```
````

![The slide drawn from the example: a start dot, Write the brief, an Approved? diamond, yes to Build the deck and no to Revise it, both ending at a stop.](images/diagrams/plantuml-activity.svg)

A runnable deck with every kind is [`examples/technical/plantuml-diagrams.opf.json`](../examples/technical/plantuml-diagrams.opf.json).

The kinds OPF draws, and what it reads of each:

| PlantUML diagram | Drawn as | What is read |
| --- | --- | --- |
| Sequence (`participant`, `A -> B : message`) | Sequence | `participant`, `actor`, `boundary`, `control`, `entity`, `database`, `collections` and `queue` with `as` names; messages `->`, `-->` (dashed), `->>`, `-\` and `-/` (the last three are drawn with the open head), `->x`, `<-`, `<->`; `++` and `--` activations, `activate`, `deactivate`, `create`, `destroy`, `return`; `alt`/`else`, `opt`, `loop`, `par`, `break`, `critical` and `group`; notes (`left of`, `right of`, `over`, one line or a block); `ref over`; `== dividers ==` and `...delays...` as notes over every participant; `box`; `autonumber` (plain; numbers from 1); `title` |
| Class (`class`, `interface`, `enum`) | Class | Classes, abstract classes, interfaces, enums, annotations and the other class keywords, with `as` names, generics and stereotypes; members in braces or as `Name : member`, `{static}` and `{abstract}`; `extends` and `implements`; relations `<|--`, `<|..`, `*--`, `o--`, `-->`, `..>`, `--`, `..` (both ways) with cardinalities and labels; notes on a class and a floating `note "text" as N` that no link refers to; packages and namespaces |
| State (`[*]`, `state`) | State | States with `as` names and descriptions, transitions with events, composite states, `--` and `||` regions, `<<choice>>`, `<<fork>>` and `<<join>>`, notes left of or right of a state, `left to right direction` |
| Activity, the current syntax (`start`, `:action;`, `stop`) | Flowchart | `start`, `stop`, `end`, `kill`, `detach`; actions over one or several lines (an SDL ending `|`, `<`, `>`, `/`, `]` or `}` picks the shape); `if`/`elseif`/`else`/`endif`, `switch`/`case`, `while`/`endwhile`, `repeat`/`repeat while`, `fork`/`fork again`/`end fork` (bars), `split`; arrow labels (`-> label;`); `partition` and `group` blocks and `|swimlanes|` as groups; notes beside the last action; `(A)` connectors |
| Use case (`actor`, `(use case)`) | Use case | Actors (`actor`, `:Name:`), use cases (`usecase`, `(Name)`) with `as` names (including `(Use the application) as (Use)`), `rectangle` and `package` boundaries around use cases (one level; a nested one is drawn beside its parent; an actor written inside a boundary is drawn outside it, and a boundary with no use case is not drawn), associations with labels, `<<include>>` and `<<extend>>` on dotted links, generalization, notes left of, right of, top of or bottom of an element, `left to right direction` |
| Component and deployment (`[Component]`, `node`, `database`) | Flowchart | `[Component]`, `component`, `() Interface`, `interface`, `database`, `node`, `cloud`, `artifact`, `folder`, `queue`, `actor` and the other element keywords as shapes; `package`, `node`, `folder`, `frame`, `cloud`, `database` and `rectangle` blocks as groups (named, with `as`, or unnamed: `cloud {`), which a link can name; links with their line (`--`, `..`, `==`, `-[hidden]-`), direction, ends and labels; notes left of, right of, top of or bottom of an element |
| Mind map (`@startmindmap`) | Mind map | `*` depth (and `+` and `-` for the two sides), Markdown indentation, boxless `*_` nodes as square ones, multi-line `:text;` nodes |
| Gantt (`@startgantt`) | Gantt | `Project starts`, tasks that `last` or `require` days or weeks, `starts` and `ends` on a date or at another task's start or end (with days before or after), `then`, milestones that `happen`, `is N% complete` (100% done, more than 0 active), `-- sections --`, closed weekdays and dates. OPF schedules the tasks in working days and writes their dates; without `Project starts`, the days are numbered from 1 |

In `participant Participant as Foo`, `Foo` is the name later lines use and `Participant` is what is drawn (PlantUML's own example); a quoted side is always what is drawn (`participant "Web App" as W`, `participant W as "Web App"`). The same holds for classes, states, use cases, actors, components and gantt tasks (`[Prototype design] as [D1]`).

PlantUML's styling is ignored, as Mermaid's themes are: `skinparam`, `!theme`, `<style>`, colors, `hide` and `show`, `scale`, headers, footers, captions, legends, `mainframe` and `autoactivate` (no activation bars). A keyword is a statement only in its own shape: an element named `Header`, `Show`, `Title`, `Node` or `Group` keeps its messages and relations. Spacing lines (`...`, `|||`, `||45||`) are ignored, since the layout spaces the messages; `...text...` and `== text ==` are notes.

**What OPF does not draw is refused, not approximated.** The other PlantUML diagrams (timing, object, network, ArchiMate, entity relationship, Salt, JSON, YAML, work breakdown structures and the other `@start` kinds), the legacy activity syntax (`(*) --> "First"`), messages from outside a sequence diagram (`[->`), circle ends (`->o`), a cross or half head on a double-headed message, `autonumber` with arguments, `newpage`, history states (`[H]`), `label` and `goto`, `hide @unlinked` and `hide <<stereotype>>`, notes on a link or floating notes that a link names (a lone floating class note is drawn), a note above or below a state, a gantt `pauses` or `is deleted`, a ** after a message, a second diagram in one source, and the preprocessor (`!include`, `!define`, `!function`, `$variables`) report a finding at their line ("OPF does not draw PlantUML timing diagrams; it draws sequence, class, state, ...") and the engines draw the "Diagram unavailable" placeholder. So does a line OPF cannot read in a diagram it draws.

`return` answers the call of the latest activation (`++`, `activate`) and deactivates it; without one it replies to the last unanswered call. A `destroy` followed by messages of others is drawn with the last message to or from the destroyed participant, as pele requires. If pele rejects what OPF made of a source, the finding says so without a position (pele's would be in generated text).

A PlantUML source holds one diagram, at most 20,000 characters (2,000 on a line), 500 messages, relations or arrows, and 16 levels of nested blocks.

## How the deck styles a diagram

The deck decides colors and fonts, so a diagram follows the slide it sits on:

- **Node fills** are tints of the first accent of the slide's color scheme, in the slide variant's order, mixed over the surface the diagram sits on. That surface is the card or the block's own `surface` when it has one (see `surface` and cards in [Layout templates](layout-templates.md) and [Surfaces](dynamic-composition.md#surfaces-fr-14)), otherwise the slide background.
- **Outlines and connectors** mix toward the accent and the text color, with enough contrast to read as structure without competing with the labels.
- **Data series** (pie slices, xychart series, timeline sections, mind map branches and the like) use the same chart series palette as the slide's charts: the color scheme's accents in the variant's order.
- **Text** keeps 4.5:1 against its fill.
- **Fonts.** Labels use the font scheme's body font, and code-like labels (class members, for example) its code font.
- **Dark backgrounds, dark variants and color maps** adapt with no change to the source: `design.variant: "dark1"` on a slide redraws its diagram from the dark surface.

The same slide, with the same source, in four designs from the default catalog:

```json
{
  "title": "Every request is reviewed before it ships",
  "diagram": "flowchart LR\n  A[Request] --> B{Approved?}\n  B -->|yes| C[Build]\n  B -->|no| D[Revise]\n  D --> A\n  C --> E[Test]\n  E --> F{Passes?}\n  F -->|yes| G[Release]\n  F -->|no| C"
}
```

| `gazette`, `forest-green`, `aptos` | `studio`, `deep-purple`, `montserrat` |
| --- | --- |
| ![The flowchart on a white slide with pale green nodes.](images/diagrams/style-gazette.svg) | ![The flowchart on a white slide with pale purple nodes and the Montserrat font.](images/diagrams/style-studio.svg) |
| **`night`, `burnt-orange`, `georgia`** | **`gazette`, `steel-blue`, `open-sans`, slide `design.variant: "dark1"`** |
| ![The flowchart on a dark brown slide with orange-brown nodes and a serif font.](images/diagrams/style-night.svg) | ![The flowchart on a black slide with dark nodes, light labels and the Open Sans font.](images/diagrams/style-dark.svg) |

Every image in this guide is the renderer's own SVG output for the source above it, drawn by `scripts/build-diagram-doc-images.mjs` (`pnpm check:diagram-doc-images` keeps them current).

Mermaid's own theming (`%%{init: ...}%%`, themes, `themeVariables`) and click callbacks are ignored. Authored `style`, `classDef` and C4 `UpdateElementStyle` colors are the exception: pele applies them and OPF's painter keeps them, so a shape with an authored color no longer follows the deck's colors, variant or contrast rules. Leave them out and let the deck decide; if some parts must stand out, use [`highlight`](#highlighting-the-story).

## Highlighting the story

`highlight` draws the parts of a diagram that carry the message in one highlight color and everything else in a muted gray, the diagram form of [`chart.highlight`](chart-options.md#chart-emphasis-highlight): the path through a flowchart, the flows a sankey is about, the set a venn is making a point of.

```json
{
  "title": "Most of the grid's power now reaches homes",
  "diagram": {
    "source": "sankey-beta\nSolar,Grid,30\nWind,Grid,20\nGas,Grid,10\nGrid,Homes,35\nGrid,Industry,25",
    "highlight": { "links": ["Solar->Grid", "Grid->Homes"], "nodes": ["Grid"] }
  }
}
```

- `nodes` names nodes by id or by label as drawn (a Mermaid id, a DOT node name, a sankey node, a venn set id or label). In a venn diagram these are the sets; an overlap is not a set.
- `links` names connectors and flow bands by their two ends, `"A->B"` or `{ "from": "A", "to": "B" }`, each end an id or label. Every link between the two is highlighted. A link written the other way matches a connector drawn the other way when none runs as written (an undirected `graph`, a DOT edge with `dir=back`).
- A highlighted node takes the highlight color as its fill and outline, with its label in the slide's text color where that keeps 4.5:1 and in the scheme's light or dark text otherwise; a highlighted connector its line and arrowhead; a highlighted band or set its fill (bands are solid, no longer a gradient between their nodes). Every other node, connector, band and set takes the muted color. Group boxes (subgraphs, DOT clusters) and connector labels keep the deck's colors. Mermaid `style` and `classDef` colors give way to the highlight.
- The colors: the scheme's `highlight` named color (Accent 1 unless the scheme names another) kept at 3:1 against the surface, the same contrast rule as chart.highlight; and the scheme's own `muted` named color when it sets one, else the surface mixed 30% towards the text color, the neutral chart.highlight mixes. `color` and `mutedColor` (any ColorRef) are drawn as written.
- Families: Mermaid flowcharts and graphs, DOT graphs, `sankey-beta`, `venn-beta`, and the OPF families `chord`, `circlepack`, `arc` and `tilemap`. In a chord diagram `nodes` names groups and `links` ribbons; in an arc diagram nodes and arcs; in a circle packing circles (a named group colors its own circle, not its leaves); in a tile map tiles. A highlighted tile map draws its tiles in the two colors in place of its value shading. Mermaid has no alluvial family: write an alluvial flow as a sankey. Any other family, and any PlantUML diagram, is drawn without the highlight, with the warning `opf/diagram-highlight-adapted` at `highlight`. A link on a family that has none (a venn, a circle packing, a tile map) highlights nothing and is the same warning at its entry. A node, set or link the diagram does not have is the error `opf/diagram-highlight-unknown-name` at its entry (`highlight.nodes.1`), as a chart highlight's unknown name is.
- A name is an id first: a node whose id is the name is highlighted, and labels are compared only when no id matches, so an id wins over a label that another node carries. A name that matches no id is every node with that label.
- A highlight that names nothing the diagram has (empty lists, or only unknown names) is drawn as if there were no highlight, as chart.highlight is: no part is muted.
- The preview, the PPTX picture and the native PPTX shapes draw it alike (the shapes write the highlight as the theme color where it is one), and `fromPptx` gives the authored `highlight` back from OPF provenance. The example deck [`examples/technical/diagram-highlight.opf.json`](../examples/technical/diagram-highlight.opf.json) has one slide per family.

## Sizing

Core lays a diagram out for its block with the deck's measured fonts, the same way it fits text:

1. It tries the largest base size from 48 reference pixels (1.5 times the nominal 32, as an arrangement's text grows; never past the composition's `maxFontSizePx`) down at which the drawing fits the block. A small diagram grows past the size of a list to fill its block (C08, IM1: a three-node flowchart in a full-width body); a large one steps down.
2. Node labels never go below the readability floor (`minFontSizePx`, 16 reference pixels by default). The smallest secondary label (an edge label, an axis tick, a score) never goes below 75% of it.
3. A diagram is centered in its block. A region anchored to the bottom places it there.
4. Pele lays the diagram out for the width it has, so a smaller size is a new layout, not a shrunken picture: a wide flowchart may turn to run downward.

When the diagram does not fit even at the floor, a flowchart or a state diagram is first tried in the other main direction (`LR` and `TB` swap, `RL` and `BT` swap; a state diagram without a `direction` is top to bottom, so it tries `direction LR`). If the labels reach the floor there, the diagram is drawn that way and the slide reports an `arrangement-adapted` info finding ("The flowchart is drawn top to bottom because left to right does not fit at the readability floor"). This applies to a direction the author wrote too: the source keeps its text, only the drawing turns, and the preview and the PPTX export draw the same turned layout. A diagram that fits as written is never turned.

When no direction holds the labels at the floor (or the diagram type has no direction), the diagram as written is drawn smaller to stay inside its block, and the slide reports a `text-overflow` finding at the diagram's path, naming the directions tried. Fix it in the content, not in `minFontSizePx`:

- give the diagram a slide or a region of its own, or put it beside short text rather than under long text;
- split it into two diagrams, or shorten the labels.

`opf validate` reports both findings, `text-overflow` and `arrangement-adapted`, whether or not `@openpresentation/opf-render` is installed, because it composes every slide and lays each diagram out. With the renderer it measures with the fonts `opf convert` draws with (the report says `layout (measured)`); without it, with core's portable estimate (`layout (estimated)`, and a hint says how to install the renderer). The two can disagree for a diagram near the limit: a flowchart of ten one-word branches gets `arrangement-adapted` measured and `text-overflow` estimated (checked 2026-11-14, CLI 0.34.0). Treat an estimated result as provisional and run `opf validate` or `opf convert` with the renderer installed for the final answer.

### Write for readable labels

A diagram is the slide's main content, so write it to be read from the back of a room: few nodes, few hops, short labels. Measured with this repository's renderer (core 0.34.0, `opf convert` to SVG, a titled slide at 1280 x 720 with the diagram alone in the body; sizes are reference pixels, 32 is the most a label gets and 16 the floor, a body list is 28 to 32):

| Flowchart (nodes, longest path in hops) | Labels of one or two words | Labels of three or four words |
| --- | --- | --- |
| 3 nodes in a row | 32 | 32 |
| 4 in a row | 32 | 21 |
| 5 in a row | 32 | 17 |
| 6 in a row | 27 | 15 (under the floor, `text-overflow`) |
| 8 in a row | 20 | 11 (`text-overflow`) |
| 10 in a row | 16 | 9 (`text-overflow`) |
| 7 nodes, one parent with three children, each with one child (written `TB` or `LR`) | 32 | not measured |
| 10 nodes in a tree three levels deep | 18 to 25 (`LR` 25, `TB` 18) | not measured |

What the numbers say, and so what to write:

- **Keep to 3 to 6 nodes on a slide, and to one or two words a label.** That keeps labels at 27 pixels or more, close to the body text. At 8 nodes labels are 20 pixels and the diagram reads as small print beside the slide's title; at 10 nodes they are at the floor.
- **A label of three or four words costs about as much as two more nodes.** Put the detail in the slide's text or notes, or in a second slide, and keep the node to the noun.
- **Split a long flow over several slides** (one stage or one decision per slide, each with its own title that says what happens there) instead of writing one chain of 8 or more. Each part is then drawn at 32.
- **Direction follows the shape, and the engine tries both.** A chain is drawn best left to right on a wide slide: five nodes in a row are 32 pixels left to right and 18 top to bottom, because the slide is shorter than it is wide. A parent with many children is the other way: one parent with five children is 20 pixels left to right and 32 top to bottom. Write `TB` for a fan-out or a hierarchy and `LR` for a sequence; do not turn a long chain top to bottom to make it fit, and do not rely on the engine's turn (`arrangement-adapted`) to save a diagram that has too many nodes.
- **Do not shrink to fit.** Never lower `minFontSizePx` or draw a diagram in a small region so that a large one fits; fewer nodes and shorter labels is the fix, and a `text-overflow` finding on a diagram means the slide has too much in it.
- **Give the diagram the slide.** A title and the diagram, or the diagram beside a few short lines, not a diagram under a paragraph.

### Layouts that accept a diagram

A layout region lists the kinds it `accepts` ([Layout templates](layout-templates.md#regions)); `diagram` is one of them. In the default catalog these regions take a diagram:

| Layout | Region |
| --- | --- |
| `charts` | `chart` |
| `chart` | `chart-beside` |
| `media`, `image-beside`, `hero` | `image` |
| `comparison`, `two-column` | `first` and `second` |
| `three-column` | the three columns |
| `process` | `steps` |
| `timeline` | `timeline` |

A block binds to a region by kind, role and reading order ([Binding content to regions](layout-templates.md#binding-content-to-regions)); a slide that pins a diagram to a region that does not accept it gets the warning `opf/region-kind` and the block is bound by kind instead.

## Accessibility

`alt` is the text alternative: say what the diagram shows, not that it is a diagram ("A brief goes to review; approved work is built, rejected work returns to the brief."). Without `alt`, engines derive one from the diagram type and its labels (for example "Flowchart: Request, Approved?, Build, Revise"), up to 400 characters. The preview draws the diagram as one `role="img"` named by that text, and the PPTX export writes it as the description of the picture (or of the group of shapes).

## Exports

| Output | What you get |
| --- | --- |
| SVG preview | The diagram as vector shapes and text in the slide's colors and fonts |
| PNG | The preview rasterized |
| PDF | Vector; the diagram's labels stay selectable text |
| PPTX (the default, `diagrams: "shapes"`) | Native PowerPoint shapes, connectors and text in one group, drawn from the preview's own geometry, `alt` as the group's description. `fromPptx` brings an unchanged group back as a `diagram`, a DOT or PlantUML diagram with its own source. A diagram that cannot be written as shapes is the picture below. |
| PPTX, `diagrams: "picture"` | A native SVG picture with a PNG fallback: crisp at any size, recolorable as a picture in PowerPoint, `alt` as the picture's description. `fromPptx` brings it back as a `diagram`. |

### Native shapes in PowerPoint

The PPTX export writes each diagram as editable PowerPoint shapes that look like the preview (`diagrams: "shapes"`, the default). To get one SVG picture per diagram instead, as earlier releases did, opt out:

```js
const bytes = await toPptx(deck, { diagrams: "picture" });
await convert(deck, "deck.pptx", { diagrams: "picture" });
```

```sh
opf convert deck.opf.json deck.pptx --diagrams picture
```

The shapes are built from pele's laid-out drawing, the same geometry the preview draws, never a second layout or PowerPoint's connector routing:

- **Nodes** are shapes. An outline that is exactly a PowerPoint preset is that preset (`rect`, `roundRect`, `ellipse`, `diamond`, `hexagon`, `parallelogram`, `trapezoid`, `triangle`, checked against the [shape geometry](shapes.md)); any other outline (a cylinder, a flag, a stick figure, a pie slice) is a freeform of its exact path.
- **Labels** are real text in the deck's fonts at the preview's size, weight, color and baseline, with no wrapping and no autofit. A node's label is the node's own text, so it moves with the node; other labels are text boxes.
- **Edges** keep their exact path and arrowheads. A straight edge without arrowheads is a PowerPoint connector glued to the connection sites of the nodes it touches, so it follows a node you move. Every other edge is a freeform of its line and its arrowheads: PowerPoint opens a connector only with one of its preset routes (a connector of freeform geometry makes the file unreadable), and its largest line end is about a fifth shorter than pele's arrowhead, so a glued connector would not look like the preview.
- **Fills and lines** keep their colors, opacity, gradients, widths, dashes, caps and joins.
- Everything is one group named `OPF diagram N`, with the diagram's `alt` as its description.

A diagram family is written as shapes only after PowerPoint's drawing of it has been compared with the preview, source by source. Every family below passed: in PowerPoint 365 for Windows, with an example source per family (the ones in this guide where it has one) and a harder one (more nodes, long labels, right to left where the family has a direction), each slide rendered through PowerPoint and compared with the preview pixel by pixel and by eye, in five designs: the engine default of the time (a dark slide in Aptos), a light theme, a serif font scheme (Georgia), a deck in Segoe UI, and a Japanese deck in Yu Gothic for the families that take labels (flowchart, sequence, mind map, timeline, kanban). In every design the shapes, lines and fills match the preview to antialiasing and every label sits where the preview puts it; what differs is the glyphs where the preview draws a font with a stand-in (see below).

| Family | Written as shapes | Family | Written as shapes |
| --- | --- | --- | --- |
| Flowchart | yes | Architecture | yes |
| Sequence | yes | Kanban | yes |
| Class | yes | Packet | yes |
| State | yes | Radar | yes |
| Entity relationship | yes | Treemap | yes |
| Gantt | yes | Venn | yes |
| Pie | yes | Ishikawa | yes |
| Quadrant | yes | Requirement | yes |
| Mind map | yes | Wardley map | yes |
| Timeline | yes | Tree view | yes |
| User journey | yes | Event modeling | yes |
| XY chart | yes | Railroad | yes |
| Sankey | yes | Cynefin | yes |
| Git graph | yes | Use case | yes |
| C4 | yes | Swimlane | yes |
| Block | yes | Agent flow | yes |

Chord, circle packing, arc and tile map are written as shapes too. They were compared with the preview through LibreOffice (`soffice --headless --convert-to pdf`, then `pdftoppm`), not yet through PowerPoint 365: on a light and a dark design, the rings, ribbons, circles, arcs and tiles match the preview to antialiasing, and labels sit 1 to 3 pixels lower, as they do in LibreOffice for every family.

A DOT diagram is drawn as a flowchart, and a PlantUML diagram as its Mermaid family, so each is written as shapes as that family is. The list is core's `DIAGRAM_SHAPE_FAMILIES` (from `@openpresentation/opf/composition`). A diagram stays the picture, with the info finding `pptx/diagram-shapes-unavailable` naming its family and the reason, when:

- its family is not in that list (a new pele diagram type, until it has been compared);
- its drawing uses something PowerPoint has no native form for: a clip path, a mask, a filter, a pattern, an embedded image, text on a path, or right-to-left text (whose placement PowerPoint decides by its own bidirectional layout).

What can differ from the preview is what differs for all of the deck's text: where the preview draws a font with a stand-in (Aptos, Segoe UI and Yu Gothic, for example, which OPF does not bundle), PowerPoint draws the real font, so the glyph shapes and weight differ a little, while every line starts, ends and sits where the preview puts it. For a diagram that must be the preview to the pixel, export with `diagrams: "picture"`.

**Editing and import.** The shapes are ordinary PowerPoint shapes: restyle, move or retype them as you like. `fromPptx` reads an unchanged group back as the diagram, with its Mermaid, DOT or PlantUML source and the group's current description as `alt`. Once a member is moved, resized, retyped, added or removed, the group imports as its shapes and reports `invalid-diagram-provenance`: the edit is kept and the source is not reconstructed. To keep the source as the truth, edit it in OPF and export again. With `provenance: false` (`--provenance none`) the group carries no source and imports as its shapes.

PowerPoint's own "Convert to Shape" on a picture diagram also gives shapes, but that is PowerPoint's conversion, not an OPF export, and it does not map back to the diagram. See the [compatibility matrix](compatibility-matrix.md).

## Errors and limits

- A source that cannot be parsed reports a finding with its position in the source, for example `The diagram cannot be drawn (line 2, column 9): Expecting ...`, and the engines draw a "Diagram unavailable" placeholder in the block instead. Fix the source at that line and column.
- An empty source, a source over **20,000 characters** or a diagram with more than **500 edges** is refused the same way: a slide holds one readable drawing, not a document.
- In Markdown, an unknown attribute on the fence is `markdown/diagram-attributes`, and an empty fence is `markdown/diagram-source`.

## The engine

[pele](https://pele.run) 1.13.0 (MIT, no runtime dependencies) is the engine; OPF's own DOT and PlantUML readers (`dotToMermaid` and `plantumlToMermaid`, from `@openpresentation/opf/composition`, which show the Mermaid a source becomes) hand it DOT graphs and PlantUML diagrams. It is synchronous and does not use the DOM, so the preview, the PDF and the PPTX export need no browser, and the drawing is deterministic for a given source and fonts. Core measures the text with the deck's fonts, so line breaks match the rest of the slide.

Node, Bun and Deno load every diagram type with core and draw any diagram at once. A browser bundle or an edge Worker (Cloudflare Workers, Vercel Edge) loads only pele's core with OPF (about 12 KB gzipped) and each diagram type the first time a deck draws one (13 to 54 KB gzipped each), and OPF's PlantUML reader (about 10 KB gzipped) the first time a deck draws a PlantUML diagram, through the package's `#diagram-engine` import map; a Worker that never loads a diagram type does not carry their code. The renderer's browser fonts handle loads them in `ensure` (its `pending` lists them as `diagram:<type>`), so `<opf-deck>`, the player, browser export and the editor wait for them as they wait for fonts; `toPptx` loads them itself. A host that validates or draws with `validate`, `composeSlide` or `toSvg` directly calls `await ensureDiagrams(presentation)` (from `@openpresentation/opf` or `@openpresentation/opf/composition`) first; `diagramsPending(presentation)` lists what it would load. Shapes and icon sets load the same way, and one preload covers all three: see [Engines and icon sets that load on demand](how-opf-works.md#engines-and-icon-sets-that-load-on-demand). Until then a diagram draws as a "Loading diagram" placeholder and its source is not checked, which is not a finding.

Pele reads Mermaid 12.1 syntax but has its own layout and drawing, so a diagram does not match the pixels of mermaid.js, and an unusual construct may parse in one and not in the other. Write for the OPF drawing: check a diagram in the preview (`opf convert deck.opf.json slide-{n}.png`), not in Mermaid's live editor.

PlantUML Gantt schedules refuse durations, offsets or task spans over 36,600 days and more than 366,000 calendar-day checks per diagram. These limits produce a located diagnostic where a source location is available; shorten the schedule or split it into separate diagrams. A calendar with every weekday closed, an invalid date, or a task ending before it starts is refused instead of normalized.

PlantUML state transitions use one arrowhead. Write two separate transitions for both directions; a two-headed state arrow is a source-positioned syntax finding.
