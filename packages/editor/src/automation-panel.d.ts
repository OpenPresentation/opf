import type { EditorSession } from "./index.js";
import type { OpfStudioHostPanel } from "./workspace.js";

export interface AutomationPanelOptions {
  editor: EditorSession;
  /** The slide whose number, section and other per-slide values are shown. Call `refresh()` when it changes. */
  getSlideIndex?(): number;
  /** Show a place that uses a value: the slide's 0-based index and a JSON Pointer. */
  goTo?(slideIndex: number, pointer: string): void;
  readOnly?(): boolean;
}
/** Every variable of the deck: its value, where it shows and what the deck works out itself. A value is changed in place, as one undo step. */
export declare function createAutomationPanel(container: HTMLElement, options: AutomationPanelOptions): { readonly element: HTMLElement; refresh(): void; destroy(): void };
/** The panel as a Studio tab: `studio: { hostPanels: [automationPanel()] }`. */
export declare function automationPanel(options?: Omit<AutomationPanelOptions, "editor"> & { id?: string; label?: string }): OpfStudioHostPanel;
