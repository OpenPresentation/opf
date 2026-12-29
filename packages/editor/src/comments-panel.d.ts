import type { EditorSession } from "./index.js";
import type { OpfStudioHostPanel } from "./workspace.js";

/** Who writes the comments. An email address travels with the deck: everyone who has the file can read it. */
export interface CommentAuthor { name: string; email?: string }
export interface CommentsPanelOptions {
  editor: EditorSession;
  /** Without it the panel asks for a name. */
  author?: CommentAuthor;
  /** The JSON Pointer of what a new comment is about: what is selected, or the shown slide. Default: the whole deck. */
  place?(): string;
  /** Show the slide or block a comment is about (a JSON Pointer, index form). */
  goTo?(pointer: string): void;
  readOnly?(): boolean;
  /** For the times. Default: the browser's. */
  locale?: string;
}
/** The review comments of the deck, slide by slide, to read, write, answer, resolve and delete. */
export declare function createCommentsPanel(container: HTMLElement, options: CommentsPanelOptions): {
  readonly element: HTMLElement;
  /** Bring the first open comment about the slide or block at `pointer` into view. False when there is none. */
  show(pointer: string): boolean;
  refresh(): void;
  destroy(): void;
};
/** The panel as a Studio tab, with a marker on each part of the slide that has open comments: `studio: { hostPanels: [commentsPanel({ author })] }`. */
export declare function commentsPanel(options?: Omit<CommentsPanelOptions, "editor"> & { id?: string; label?: string; /** Default true. */ markers?: boolean }): OpfStudioHostPanel;

/** Write a comment about the slide, block or overlay shape at `path` (a JSON Pointer, also by id; "" or absent: the whole deck). Gives the part an id when it has none. Returns the comment's id. */
export declare function addComment(session: EditorSession, comment: { path?: string; author: CommentAuthor; text: string }): string;
/** `index` is the comment's place in the deck's `comments`. */
export declare function replyToComment(session: EditorSession, index: number, reply: { author: CommentAuthor; text: string }): void;
export declare function resolveComment(session: EditorSession, index: number, resolved: boolean): void;
/** Delete a comment with its replies, or only the reply at `reply`. */
export declare function removeComment(session: EditorSession, index: number, reply?: number): void;
