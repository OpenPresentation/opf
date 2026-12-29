import type { DiagramLinkPart, DiagramPart } from "@openpresentation/opf/composition";

/** A `diagram` value: Mermaid text, or the object with its `source` and `syntax`. */
export type DiagramValue = string | { source: string; [key: string]: unknown };

/** The parts of a diagram that can be edited one by one. Every `id` is the one `diagramParts` of `@openpresentation/opf/composition` gives. */
export interface EditableDiagram {
  type: "flowchart" | "state" | "usecase";
  nodes: DiagramPart[];
  groups: DiagramPart[];
  links: DiagramLinkPart[];
}

/**
 * The boxes and links of a Mermaid flowchart or state diagram, a DOT graph, or a PlantUML component, state or use case diagram.
 * Undefined for every other diagram, and for one written in a way that can only be edited as text.
 */
export declare function editableDiagram(value: unknown): EditableDiagram | undefined;

// Each edit gives a new value and leaves the one it was given alone. It changes only the words of the source it is about, keeps the
// diagram's `highlight` in step, and is checked against what the new text draws. A refusal is an `OPFEditorError` with one of the codes
// `diagram-text-only`, `diagram-part-missing`, `diagram-label-empty`, `diagram-label-fixed` or `diagram-last-node`.

/** Give a box new text; `\n` starts a line. */
export declare function renameDiagramNode<T extends DiagramValue>(value: T, id: string, label: string): T;
/** Give a link new text; empty text takes its label away. */
export declare function renameDiagramLink<T extends DiagramValue>(value: T, id: string, label: string): T;
/** Add a box, linked from the box `from` when it is given. `id` is the new box. */
export declare function addDiagramNode<T extends DiagramValue>(value: T, options?: { label?: string; from?: string }): { value: T; id: string };
/** Link two boxes. `id` is the new link. */
export declare function connectDiagramNodes<T extends DiagramValue>(value: T, from: string, to: string): { value: T; id: string };
/** Take a box out, with every link to it. */
export declare function removeDiagramNode<T extends DiagramValue>(value: T, id: string): T;
/** Take a link out. The boxes it joined stay. */
export declare function removeDiagramLink<T extends DiagramValue>(value: T, id: string): T;
