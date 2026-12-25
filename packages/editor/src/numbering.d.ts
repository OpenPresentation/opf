import type { EditorSession } from "./index.js";

export type NumberingStyleName = "arabic" | "roman-upper" | "roman-lower" | "alpha-upper" | "alpha-lower";
export type NumberingSuffixName = "period" | "paren" | "paren-both" | "none";
/**
 * One list level's numbering with every default applied. FR-12: `color` (a ColorRef) and `chip` (the chip behind the number) as written;
 * `none: true` is a level left unnumbered (the array entry `"none"`), which has no other field.
 */
export interface NumberingLevel { style: NumberingStyleName; start: number; suffix: NumberingSuffixName; color?: unknown; chip?: { shape?: string; fill?: unknown; color?: unknown }; none?: true }
/** The `numbering` field: a style name, an object (every level) or an array with one entry per level (`"none"` leaves a level unnumbered). */
export type NumberingValue = NumberingStyleName | Partial<NumberingLevel> | readonly (NumberingStyleName | "none" | Partial<NumberingLevel>)[];

export declare const NUMBERING_STYLE_OPTIONS: readonly { value: NumberingStyleName; label: string; sample: string }[];
export declare const NUMBERING_SUFFIX_OPTIONS: readonly { value: NumberingSuffixName; label: string; sample: string }[];
export declare const MAX_NUMBERING_LEVELS: 9;
export declare const MAX_NUMBERING_START: 32767;


export interface ListPayloadLocation {
  /** The payload that owns the list ("" for a document-level path is not possible; a slide, region or block). */
  payloadPath: string;
  field: "items" | "bullets";
  /** Path of the list array itself. */
  path: string;
  payload: Record<string, unknown>;
  /** The entry index when the path points at or into an entry. */
  entry?: number;
}
/** Where a list lives for a path that points at it or into it (`slides.0.items`, `slides.0.items.2`, `slides.0.left.items.1.text`). */
export declare function listPayloadAt(presentation: unknown, path: string): ListPayloadLocation | undefined;

export interface NumberableList { path: string; payloadPath: string; field: "items" | "bullets"; label: string; count: number; numbered: boolean }
/** Every list of a slide: path, label, entry count and whether it is numbered. */
export declare function findNumberableLists(presentation: unknown, slideIndex: number): NumberableList[];

/** The shortest `numbering` value for per-level settings (a style name, an object of the non-default fields, or an array). */
export declare function numberingValue(levels: readonly Partial<NumberingLevel>[]): NumberingValue;

export interface NumberingMarker { index: number; level: number; text: string; value: number; adapted?: "roman-range" | "plain-suffix" }
export interface NumberingState {
  path: string;
  payloadPath: string;
  field: "items" | "bullets";
  count: number;
  numbered: boolean;
  /** True when the levels differ (an array in the document). */
  perLevel: boolean;
  /** One entry when the numbering applies to every level, else one per authored level. */
  levels: NumberingLevel[];
  /** Levels the list uses (deepest entry level + 1, at most 9). */
  depth: number;
  value?: NumberingValue;
  /** The markers the list draws, one per entry (empty when not numbered). */
  markers: NumberingMarker[];
  /** The entry the path selects, with its own `start` and the marker it draws; `plain` when it draws none (`bullet: "none"`). */
  entry?: { index: number; start?: number; plain?: true; marker?: string };
}
export declare function numberingState(presentation: unknown, path: string): NumberingState | undefined;

/** Number a list, change its numbering, or (with `undefined` or `null`) turn it off, as one undoable validated edit. Turning it off also removes the entry `start` values. */
export declare function setNumbering(editor: EditorSession, path: string, value: NumberingValue | undefined | null, meta?: Record<string, unknown>): unknown;
/** Restart the numbering at an entry (`undefined` or `null` removes the restart), as one undoable validated edit. */
export declare function setEntryStart(editor: EditorSession, itemPath: string, start: number | undefined | null, meta?: Record<string, unknown>): unknown;
/** Draw an entry with its bullet or number, or without it (`bullet: "none"`), as one undoable validated edit. */
export declare function setEntryBullet(editor: EditorSession, itemPath: string, shown: boolean, meta?: Record<string, unknown>): unknown;
