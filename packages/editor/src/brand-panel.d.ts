import type { Catalog, JsonPatchOperation } from "@openpresentation/opf";
import type { EditorSession } from "./index.js";
import type { OpfStudioHostPanel } from "./workspace.js";

export interface BrandFinding {
  /** The kind and the pointer by id: the same thing keeps its id while the deck is edited. */
  id: string;
  kind: "color" | "font" | "theme" | "color-scheme" | "font-scheme";
  /** JSON Pointer of the value. */
  path: string;
  slideIndex?: number;
  /** The slide's `id`, when it has one. */
  slide?: string;
  /** What it is, in words: `Chart: color`. */
  label: string;
  before: string;
  /** What the fix makes of it, in words. Absent when there is no fix. */
  after?: string;
  /** The hex colors of `before` and `after`. */
  color?: string;
  afterColor?: string;
  /** True for a color whose fix can hardly be seen. */
  near: boolean;
  /** The fix, for the deck as it was checked. */
  patch?: JsonPatchOperation[];
}
export interface BrandCheck {
  brand: { name: string; colors: Record<string, string>; fonts: Partial<Record<"heading" | "body" | "accent" | "code", string>> };
  findings: BrandFinding[];
}
/** What in a deck strays from its brand: the deck's theme with its colors and fonts, or the theme that `theme` names. */
export declare function checkBrand(presentation: unknown, options?: { catalogs?: readonly Catalog[]; theme?: string }): BrandCheck;
/** Make the fixes of findings of the deck as it is now, in one undo step. Returns how many were made. */
export declare function fixBrand(session: EditorSession, findings: readonly BrandFinding[]): number;

export interface BrandPanelOptions {
  editor: EditorSession;
  /** The reference of the brand's theme (`acme`, `name:id`). Default: the deck's own theme. */
  theme?: string;
  /** Show the thing a finding is about (a JSON Pointer). */
  goTo?(pointer: string): void;
  readOnly?(): boolean;
}
export declare function createBrandPanel(container: HTMLElement, options: BrandPanelOptions): { readonly element: HTMLElement; refresh(): void; destroy(): void };
/** The panel as a Studio tab: `studio: { hostPanels: [brandPanel()] }`. */
export declare function brandPanel(options?: Omit<BrandPanelOptions, "editor"> & { id?: string; label?: string }): OpfStudioHostPanel;
