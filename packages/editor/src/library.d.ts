import type { Catalog, CatalogKind } from "@openpresentation/opf";
import type { EditorSession } from "./index.js";
import type { DimensionSwitchChange, DimensionSwitchOptions, PreparedDimensionSwitch, SwitchDimension } from "./switches.js";

/** The kinds of record a library lists, and the dimension that applies each. */
export declare const LIBRARY_KINDS: Readonly<Record<CatalogKind, SwitchDimension>>;
/** Whether a kind can be applied to one slide; the others describe the whole presentation. */
export declare function appliesToSlide(kind: CatalogKind): boolean;

/** Where records come from. A host can write its own: `load` returns the catalogs that hold them. */
export interface CatalogSource {
  id: string;
  label: string;
  load(options?: { signal?: AbortSignal }): Catalog | readonly Catalog[] | Promise<Catalog | readonly Catalog[]>;
  /** List the records the open document embeds instead of `load`'s (`documentSource`). */
  embedded?: boolean;
}
/** The catalogs a host registered (an array, or a function that returns it). */
export declare function gallerySource(catalogs: readonly Catalog[] | (() => readonly Catalog[]), options?: { id?: string; label?: string }): CatalogSource;
/** The records the open document embeds. */
export declare function documentSource(options?: { id?: string; label?: string }): CatalogSource;
/** A catalog, or an OPF document with embedded catalogs, at a web address. Read once, on first use, without credentials. */
export declare function urlSource(url: string, options?: { id?: string; label?: string; fetch?: typeof fetch }): CatalogSource;

export interface LibraryRecord {
  /** Unique among the records of a library's sources. */
  readonly key: string;
  readonly kind: CatalogKind;
  readonly id: string;
  readonly label: string;
  readonly description: string;
  /** The record, whole: with what the records it builds on (`extends`) give it. */
  readonly record: Readonly<Record<string, unknown>>;
  readonly sourceId: string;
  /** The text `searchLibrary` looks in. */
  readonly search: string;
  /** The reference to write, for a record the document embeds. */
  readonly reference?: string;
  /** The catalog that holds the record, for every other source. */
  readonly catalog?: Catalog;
  /** What the references of such a record resolve in. Internal. */
  readonly context?: object;
}
/** The records of one kind in one source. Rejects when the source cannot be read. `catalogs` are the registered ones, which a record may build on. */
export declare function listLibrary(presentation: unknown, source: CatalogSource, kind: CatalogKind, options?: { signal?: AbortSignal; catalogs?: readonly Catalog[] }): Promise<LibraryRecord[]>;
/** The records whose name, id, description or keywords contain every word of the query. */
export declare function searchLibrary(records: readonly LibraryRecord[], query: string): LibraryRecord[];

export type LibraryApplyOptions = Pick<DimensionSwitchOptions, "slideIndex" | "catalogs" | "bundle" | "clearSlideOverrides" | "meta">;
/** The patch that applies one record to the deck, or to a slide with `slideIndex` (which a layout needs). A record from a catalog the document cannot name is embedded, in a group of its own, with every record it builds on and the schemes a theme names. */
export declare function prepareLibraryRecord(presentation: unknown, record: LibraryRecord, options?: Omit<LibraryApplyOptions, "meta">): PreparedDimensionSwitch & { reference: string };
/** Apply one record to the session as ONE undoable step (`meta.source: "library"`). */
export declare function applyLibraryRecord(editor: EditorSession, record: LibraryRecord, options?: LibraryApplyOptions): DimensionSwitchChange & { reference: string };
