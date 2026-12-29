import type { Catalog } from "@openpresentation/opf";

export type ValueSource = "slide" | "layout" | "deck" | "theme" | "default";
export interface ValueOrigin {
  /** The setting as a design writes it: `theme`, `background`, `title.fontSize`, `list.bullet`. */
  key: string;
  /** The value the slide is drawn with; absent when the engine's own default applies. */
  value?: unknown;
  source: ValueSource;
  /** The source in words: `This slide`, `Deck`, `Theme: Aurora`, `Layout: Two columns`, `Default`. */
  sourceLabel: string;
  /** JSON Pointer to the value, or to the reference that chose the layout or theme it comes from. Absent for a default. */
  path?: string;
  /** The layout or theme record it comes from. */
  record?: { kind: string; id: string; group: string; origin: string };
}
/** Every design setting that applies to a slide, with the place it comes from: the slide, its layout, the deck, or the deck's theme. */
export declare function valueOrigins(presentation: unknown, slideIndex: number, options?: { catalogs?: readonly Catalog[] }): ValueOrigin[];
/** Where one setting comes from. A setting nobody made has the source `default`. */
export declare function valueOrigin(presentation: unknown, slideIndex: number, key: string, options?: { catalogs?: readonly Catalog[] }): ValueOrigin;
