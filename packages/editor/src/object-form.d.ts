import type { EditorSession } from "./index.js";

export interface ObjectFormOptions {
  session: EditorSession;
  /** The object to edit (dotted path or JSON Pointer), such as `speaker` or `slides.0.blocks.1.chart`. */
  path: string;
  /** Fields to show before "More fields", in this order. A needed field that is empty and a field with a value always show. Without it every field shows. */
  first?: readonly string[];
  /** Fields to leave out. */
  hide?: readonly string[];
  /** Other words for a field: `{ role: "Job title" }`. */
  labels?: Readonly<Record<string, string>>;
  /** Kept on every change the form makes. Default `{ source: "form" }`. */
  meta?: Record<string, unknown>;
  onChange?(): void;
  /** A change that was refused; the form shows the message at the field too. */
  onError?(message: string, error: unknown): void;
}
export interface ObjectForm { readonly element: HTMLElement; refresh(): void; destroy(): void }

/** A plain form for any object of a deck, made from the OPF schema: labels in words, choices as lists, an example in each field. Each change is one undo step. */
export declare function createObjectForm(container: HTMLElement, options: ObjectFormOptions): ObjectForm;
/** A field or choice name in words: `attentionBudgetMinutes` gives "Attention budget minutes". */
export declare function fieldLabel(name: string): string;
/** The control a field takes, from its schema and its value. */
export declare function fieldKind(schema: Record<string, any>, value?: unknown): "text" | "number" | "choice" | "yesno" | "lines" | "object" | "list";
