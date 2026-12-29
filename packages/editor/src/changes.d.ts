import type { JsonPatchOperation } from "@openpresentation/opf/patch";
import type { EditorChange, EditorSession } from "./index.js";

/** One difference between two versions of a deck, as a person would name it. */
export interface DeckChange {
  /** Stable for the same kind of change to the same part: `changed:/slides/@intro/title`. */
  id: string;
  type: "added" | "removed" | "moved" | "changed";
  /** JSON Pointer by id, which stays true when slides and blocks move. */
  path: string;
  /** The id and title of the slide it is on; absent for the deck's own settings. */
  slide?: string;
  title?: string;
  before?: unknown;
  after?: unknown;
  /** Set when a field of a slide, block or the deck changed, rather than a whole slide or block. */
  property?: boolean;
  /** One kind of content replaced another: the fields that belong to it. `before` and `after` hold those fields. */
  keys?: string[];
  /** For an added or moved slide or block: the id of the one it follows, or `null` when it comes first. */
  follows?: string | null;
  /** Ids of changes that come with this one, such as the file of a new picture. */
  needs: string[];
}
export interface ChangeDescription {
  /** `Title changed`, `Slide added`, `Text replaced with chart`. */
  label: string;
  /** The old and new content in a few words; `""` when it has no short text. */
  before: string;
  after: string;
}

/** What turns `before` into `after`. Slides and blocks are followed by `id`, so give both versions ids (`suggestedDeck` does). */
export function deckChanges(before: unknown, after: unknown): DeckChange[];
/** The JSON Patch that makes one change in `document`, or `null` when what it is about has changed or gone. */
export function changePatch(document: unknown, change: DeckChange): JsonPatchOperation[] | null;
/** `target` made comparable with `base`: slides and blocks without an id take the id of the one they came from, and files written into it move to `assets`. */
export function suggestedDeck(base: unknown, target: unknown): unknown;
/** One change in words. */
export function describeChange(change: DeckChange): ChangeDescription;
/** All changes in a sentence or two: `2 slides added and 1 slide edited. Deck theme changed.` */
export function changesSummary(changes: readonly DeckChange[]): string;

/** A whole deck, or JSON Patch for the open deck. */
export type Suggestion = ({ document: unknown; patch?: undefined } | { patch: JsonPatchOperation[]; document?: undefined }) & { title?: string; author?: string };
/** `outdated`: the person has since changed or removed what the suggestion was about. */
export type SuggestionStatus = "pending" | "accepted" | "rejected" | "outdated";
export type SuggestedChange = DeckChange & { status: SuggestionStatus; description: ChangeDescription };

export interface Proposal {
  readonly title: string | undefined;
  readonly author: string | undefined;
  /** The deck the suggestion was made for. */
  readonly base: unknown;
  /** The suggested changes as they stand now. `accepted` is read from the deck, so undoing an accepted change makes it pending again. */
  readonly changes: SuggestedChange[];
  /** Make one change, with what it `needs`, as one undoable edit. Throws `suggestion-outdated` or `unknown-suggestion`. */
  accept(id: string): { accepted: string[]; skipped: string[] };
  /** Make every change that was not rejected as one undoable edit. `skipped` lists the outdated ones. */
  acceptAll(): { accepted: string[]; skipped: string[] };
  reject(id: string): void;
  rejectAll(): void;
  /** Take a rejection back. */
  restore(id: string): void;
  /** Replace what is suggested, for example while it is still being written. Rejections of changes that stay are kept. */
  update(suggestion: Suggestion): void;
  /** Hear every change of the suggestion or of the deck under it. Returns the function that stops it. */
  subscribe(listener: (proposal: Proposal) => void): () => void;
  destroy(): void;
}
/** Suggest changes to the open deck. Nothing in it changes until the person accepts, except that slides and blocks without an id get one. */
export function createProposal(session: EditorSession, suggestion: Suggestion): Proposal;

export interface MergeConflictChoice {
  id: string;
  path: string;
  slide?: string;
  title?: string;
  label: string;
  /** The three versions in a few words. */
  base: string;
  mine: string;
  theirs: string;
  values: { base?: unknown; mine?: unknown; theirs?: unknown };
  message: string;
}
export interface DeckMerge {
  /** What only they changed. */
  changes: Array<DeckChange & { description: ChangeDescription }>;
  /** What both changed, for the person to choose. */
  conflicts: MergeConflictChoice[];
  summary: string;
  /** Bring everything in as one undoable edit, with `"mine"` or `"theirs"` for each conflict. Throws `merge-undecided` or `merge-outdated`. */
  apply(choices?: Record<string, "mine" | "theirs">): EditorChange | null;
}
/** Bring another version of the open deck into it. `base` is the version both grew out of. Nothing changes until `apply`. */
export function createMerge(session: EditorSession, versions: { base: unknown; theirs: unknown }): DeckMerge;
