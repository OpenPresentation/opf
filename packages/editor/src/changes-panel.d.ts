import type { DeckChange, DeckMerge, MergeConflictChoice, Proposal } from "./changes.js";
import type { EditorSession } from "./index.js";

export interface ChangesPanelOptions {
  editor: EditorSession;
  /** Show a slide (0-based) when the person clicks one of its changes. */
  goToSlide?: (index: number, change: DeckChange | MergeConflictChoice) => void;
  /** The person finished: every suggestion has a decision, the versions were merged, or the merge was cancelled. */
  onDone?: (result: { kind: "proposal" | "merge" | "cancel" }) => void;
}
export interface ChangesPanel {
  readonly element: HTMLElement;
  /** Suggested changes, each with Accept and Reject, and both for all of them. */
  showProposal(proposal: Proposal): void;
  /** What changed between two versions, read only. `after` defaults to the open deck. */
  showComparison(versions: { before: unknown; after?: unknown; title?: string }): void;
  /** Another person's version to bring in, with a choice for everything both changed. */
  showMerge(merge: DeckMerge, options?: { title?: string }): void;
  clear(): void;
  destroy(): void;
}
export declare function createChangesPanel(container: HTMLElement, options: ChangesPanelOptions): ChangesPanel;
