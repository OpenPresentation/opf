---
type: added
packages: [opf, editor]
---
Edit a diagram on the slide (#1970):
- In Studio, a double click on a flowchart, state diagram, use case diagram, DOT graph or PlantUML component diagram opens its boxes and links: rename, add, link and remove them by pointer or keyboard. Each change is one undo step written back to the diagram's Mermaid, DOT or PlantUML text, with its comments and styling kept. Other diagrams still open their text.
- `@openpresentation/opf-editor/diagram-edit` has the same edits for code: `editableDiagram`, `renameDiagramNode`, `renameDiagramLink`, `addDiagramNode`, `connectDiagramNodes`, `removeDiagramNode` and `removeDiagramLink`.
- Core's `diagramParts` lists the boxes, groups and links of such a diagram, with the ids they are drawn with and the names the source gives them.
