import type { EditorSession } from "./index.js";
import type { OpfStudioHostPanel } from "./workspace.js";

/** A version the host keeps. `savedAt` is a date, a time in milliseconds or an ISO string. */
export interface SavedVersion { id: string; title?: string; author?: string; savedAt?: Date | number | string }
/** Where the host keeps its versions. The panel stores nothing itself. */
export interface VersionStore {
  /** Newest first. */
  list(): readonly SavedVersion[] | Promise<readonly SavedVersion[]>;
  load(id: string): unknown | Promise<unknown>;
  /** With it the panel offers "Save a version". */
  save?(document: unknown): void | Promise<void>;
}
export interface HistoryPanelOptions {
  editor: EditorSession;
  versions?: VersionStore;
  /** Show a slide (0-based) when the person clicks one of the changes of a comparison. */
  goToSlide?(index: number): void;
  /** For the times. Default: the browser's. */
  locale?: string;
}
/** Every step of the session, with a click that goes to it, and the host's saved versions, to compare with the open deck or to bring back. */
export declare function createHistoryPanel(container: HTMLElement, options: HistoryPanelOptions): { readonly element: HTMLElement; refresh(): Promise<void>; destroy(): void };
/** The panel as a Studio tab: `studio: { hostPanels: [historyPanel({ versions })] }`. */
export declare function historyPanel(options?: Omit<HistoryPanelOptions, "editor"> & { id?: string; label?: string }): OpfStudioHostPanel;
