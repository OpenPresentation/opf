import type { Catalog } from "@openpresentation/opf";
import type { OpfEditor, OpfEditorOptions } from "./workspace.js";
import type { StudioKind } from "./studio-catalog.js";

/** Enhance the navigation's data-studio-kind links. Returns a cleanup function. */
export declare function mountStudioFinder(nav: HTMLElement): () => void;

export interface StudioTarget { path: string; value: unknown }
export interface ObjectStudioAdapter {
  kind: string;
  objects(deck: unknown, index: number): StudioTarget[];
  controls?(target: StudioTarget, editor: OpfEditor, select: (label: string, choices: readonly string[], initial: string, update: (value: string) => void) => void,
    fields?: (entries: [string, string, string | undefined, (boolean | "color")?][], update: (values: Record<string, string>) => void) => void,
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
export declare function mountObjectStudio(root: HTMLElement, adapter: ObjectStudioAdapter, options: Omit<OpfEditorOptions, "document" | "session" | "actions"> & {
  examples: { label: string; document: unknown }[];
  actions?: StudioAction[];
  readPptx?(bytes:Uint8Array, diagnostic:(issue:{message:string})=>void):Promise<unknown>;
  /** Before opening an example or imported presentation. Clear any save destination, or throw to cancel. */
  beforeImport?():void;
}): { editor: OpfEditor; destroy(): void };
