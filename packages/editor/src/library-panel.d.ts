import type { Catalog, CatalogKind, Presentation } from "@openpresentation/opf";
import type { EditorSession } from "./index.js";
import type { CatalogSource, LibraryRecord } from "./library.js";
import type { DimensionSwitchChange } from "./switches.js";

export interface LibrarySuggestRequest {
  kind: CatalogKind;
  /** What is in the search field. */
  query: string;
  /** The records shown for this kind and source. */
  records: readonly LibraryRecord[];
  presentation: Presentation;
  /** The slide a choice would go to; undefined for the whole presentation. */
  slideIndex?: number;
  /** Aborted when the person searches again or moves on. */
  signal: AbortSignal;
}

export interface LibraryLabels {
  title: string;
  kinds: Partial<Record<CatalogKind, string>>;
  search: string;
  source: string;
  target: string;
  deck: string;
  /** `slide` is 0-based. */
  slide: (slide: number) => string;
  suggest: string;
  suggesting: string;
  suggested: (count: number) => string;
  noSuggestions: string;
  loading: string;
  retry: string;
  count: (count: number) => string;
  empty: string;
  noMatch: (query: string) => string;
  applied: (name: string, target: string) => string;
  already: (name: string) => string;
  shadowed: (count: number) => string;
  undo: string;
  undone: string;
  close: string;
}

export interface LibraryOptions {
  editor: EditorSession;
  /** Where records come from. Default: the registered catalogs, then the document's own records. */
  sources?: readonly CatalogSource[];
  /** Catalogs besides the session's, or a function that returns them. */
  catalogs?: readonly Catalog[] | (() => readonly Catalog[]);
  /** The kinds to offer, in order. Default: all eight. */
  kinds?: readonly CatalogKind[];
  /** The kind shown first. */
  kind?: CatalogKind;
  /** The current slide, 0-based. Default: the first. */
  getSlideIndex?: () => number;
  /**
   * Adds a Suggest button. Return the keys or ids of the records to show, best first; anything the library does not list is left out. The person
   * still chooses: a suggestion is never applied on its own.
   */
  suggest?: (request: LibrarySuggestRequest) => readonly string[] | Promise<readonly string[]>;
  /**
   * A picture of a record in place of the drawing: an element, or the address of an image, such as a layout preview of
   * `@openpresentation/gallery/previews` that the host serves. Undefined keeps the drawing.
   */
  preview?: (record: LibraryRecord) => Element | string | undefined;
  readOnly?: boolean;
  labels?: Partial<LibraryLabels>;
  /** After a choice. `changed` is false when the record was in use already. */
  onApply?: (result: { record: LibraryRecord; changed: boolean; change?: DimensionSwitchChange }) => void;
  onStatus?: (message: string) => void;
}

export interface Library {
  readonly element: HTMLElement;
  /** Settles when the first records are shown (or the reason they could not be). */
  readonly ready: Promise<void>;
  /** Focus the search field. */
  focus(): void;
  /** Show a kind (default: the one shown) with a new search. */
  open(kind?: CatalogKind, options?: { query?: string }): void;
  /** Read the source again, for example after the registered catalogs changed. */
  refresh(): Promise<void>;
  setReadOnly(readOnly: boolean): void;
  destroy(): void;
}
/** The library browser: records by kind with a picture of each, search, and one click to apply one as one undoable edit. */
export declare function mountLibrary(container: HTMLElement, options: LibraryOptions): Library;

export interface LibraryPicker {
  readonly element: HTMLDialogElement;
  readonly library: Library;
  /** Open the dialog on a kind, with the search field focused. */
  open(kind?: CatalogKind, options?: { query?: string }): void;
  close(): void;
  destroy(): void;
}
/** The same browser in a dialog that closes when a record is chosen. */
export declare function createLibraryPicker(container: HTMLElement, options: LibraryOptions): LibraryPicker;
