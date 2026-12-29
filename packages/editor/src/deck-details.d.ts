import type { Catalog } from "@openpresentation/opf";
import type { EditorSession } from "./index.js";
import type { OpfStudioHostPanel } from "./workspace.js";

export interface DeckDetailsOptions {
  session: EditorSession;
  /** Their audiences join the choices. Default: the session's catalogs. */
  catalogs?: readonly Catalog[];
  /** Which sections to show. Default all three, in this order. */
  sections?: readonly ("audience" | "speaker" | "organization")[];
  /** Size cap in bytes for a photo or logo (default 2 MiB). */
  maxImageBytes?: number;
  onStatus?(message: string): void;
}
/** Who a deck is for, who presents it and whose brand it carries, as three plain sections. Each change is one undo step. */
export declare function createDeckDetails(container: HTMLElement, options: DeckDetailsOptions): { readonly element: HTMLElement; refresh(): void; destroy(): void };
/** The sections as a Studio tab: `studio: { hostPanels: [deckDetailsPanel()] }`. */
export declare function deckDetailsPanel(options?: Omit<DeckDetailsOptions, "session"> & { id?: string; label?: string }): OpfStudioHostPanel;
