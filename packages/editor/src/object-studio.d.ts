import type { Catalog } from "@openpresentation/opf";
import type { OpfEditor, OpfEditorOptions } from "./workspace.js";
import type { StudioKind } from "./studio-catalog.js";

/** Enhance the navigation's data-studio-kind links. Returns a cleanup function. */
export declare function mountStudioFinder(nav: HTMLElement): () => void;

export interface StudioTarget { path: string; parts?: readonly string[]; value: unknown }
/** Carry the current slide and exact object in the deck link's fragment. */
export declare function studioSelectionParams(slideIndex: number, target: StudioTarget): URLSearchParams;
/** Resolve an embedded deck link against its Studio, rejecting mismatched targets. */
export declare function studioSelection(adapter: ObjectStudioAdapter, deck: unknown, params: URLSearchParams): {slideIndex: number; initialObject: string};
/** Downloadable OPF JSON including the complete embedded deck and selected object, up to 50 MiB. */
export declare function createStudioDraft(kind: StudioKind, deck: unknown, slideIndex: number, target: StudioTarget, catalogs?: readonly Catalog[]): Promise<Blob>;
/** Validate a draft locally and remove its transport marker. The caller decides whether to apply the result. */
export declare function readStudioDraft(file: Blob, kind: StudioKind): Promise<{
  document: {name?: string; slides: unknown[]; [key: string]: unknown};
  slideIndex: number;
  initialObject: string;
}>;
export interface ObjectStudioAdapter {
  kind: string;
  objects(deck: unknown, index: number): StudioTarget[];
  controls?(target: StudioTarget, editor: OpfEditor, select: (label: string, choices: readonly string[], initial: string, update: (value: string) => void) => void,
    fields?: (entries: [string, string, string | undefined, (boolean | "color" | readonly string[])?][], update: (values: Record<string, string>) => void) => void,
    choosePart?: (label: string, count: number, names?: readonly string[]) => number,
    upload?: (label: string, change: (file: File) => Promise<void>) => void): void;
}
export interface StudioAction {
  label: string;
  run(snapshot: { deck: unknown; target: StudioTarget; editor: OpfEditor }): Promise<string | void> | string | void;
}
export declare function blockObjects(deck: unknown, index: number, key: string): StudioTarget[];
export declare const chartStudio: ObjectStudioAdapter;
export declare function studioLayoutRecord(deck: unknown, reference: unknown, catalogs?: readonly Catalog[]): import("./layout-editor.js").LayoutRecord;
export declare const contentStudios: Readonly<Record<StudioKind, ObjectStudioAdapter>>;
export declare function inspectObject(deck: unknown, index: number, target: StudioTarget, catalogs?: readonly Catalog[]): Record<string, unknown>;
/** Mount a registered Studio's controls and inspector. Destroying this panel leaves the host editor running. */
export declare function mountStudioPanel(root: HTMLElement, editor: OpfEditor, kind: StudioKind): StudioHandle;
export declare function mountObjectStudio(root: HTMLElement, adapter: ObjectStudioAdapter, options: Omit<OpfEditorOptions, "document" | "session" | "actions"> & {
  /** Each example can name a zero-based slide and an exact adapter path on that slide. */
  examples: { label: string; document: unknown; slideIndex?: number; initialObject?: string }[];
  /** Override the first example's initialObject, including when it is reopened. */
  initialObject?: string;
  actions?: StudioAction[];
  readPptx?(bytes:Uint8Array, diagnostic:(issue:{message:string})=>void):Promise<unknown>;
  /** Before opening an example or imported presentation. Clear any save destination, or throw to cancel. */
  beforeImport?():void;
}): StudioHandle;
export interface StudioHandle {
  editor: OpfEditor;
  /** Current adapter path after resolving IDs or unique moves. Undefined when the selection is lost. */
  readonly selectedObject: string | undefined;
  /** Select a known target, returning false when missing or ambiguous. Null clears the Studio target until the user chooses again. */
  selectObject(path: string | null): boolean;
  destroy(): void;
};
