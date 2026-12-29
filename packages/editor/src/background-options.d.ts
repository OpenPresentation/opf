import type { EditorSession } from "./index.js";
import type { ImageFocus, ImageOverlay } from "./image-options.js";
import type { DimensionSwitchChange, DimensionSwitchOptions, PreparedDimensionSwitch } from "./switches.js";

export declare const BACKGROUND_TYPES: readonly ["theme", "solid", "gradient", "image", "pattern"];
export declare const THEME_BACKGROUND_SLOTS: readonly ["light1", "light2", "dark2", "dark1"];
export declare const IMAGE_BACKGROUND_FITS: readonly ["cover", "contain", "stretch", "tile"];
/** LH-158: where a cover's or section's heading group goes on a picture background. */
export declare const TEXT_PLACEMENTS: readonly ["top-start", "top-center", "middle-start", "middle-center", "bottom-start", "bottom-center", "panel"];
/** Image sources the background string shorthand accepts: `asset:`, `https://`, `data:`, `./`, `../`. */
export declare const IMAGE_SOURCE: RegExp;
/** Scheme slots and roles a ColorRef may name. */
export declare const COLOR_NAMES: readonly string[];
/** The 54 DrawingML preset patterns by family. */
export declare const PATTERN_GROUPS: Readonly<Record<string, readonly string[]>>;
export declare const PATTERN_PRESETS: readonly string[];

export interface GradientStop {
  color: string;
  position: number;
}
export interface BackgroundPicture {
  src: string;
  alt?: string;
  fit?: (typeof IMAGE_BACKGROUND_FITS)[number];
  focus?: ImageFocus;
  opacity?: number;
  recolor?: "grayscale" | { dark: string; light: string };
  /** LH-02: `"none"` turns off the automatic scrim behind text on the picture. */
  overlay?: ImageOverlay | "none";
}
/** A background as a deck writes it: a color or an image source, or an object told apart by its key. */
export type BackgroundSpec =
  | string
  | { color: string; opacity?: number }
  | { color: string; lighten?: number; darken?: number }
  | { gradient: { type?: "linear" | "radial" | "rectangle" | "shape"; angle?: number; stops: GradientStop[] }; opacity?: number; appearance?: "dark" | "light" }
  | { pattern: { preset: string; foregroundColor?: string; backgroundColor?: string }; opacity?: number }
  | { image: string | BackgroundPicture; appearance?: "dark" | "light"; textPlacement?: (typeof TEXT_PLACEMENTS)[number] };

/** Whether `value` is a ColorRef: a hex color, a scheme slot or role name, or `var:<id>`. */
export declare function isColorRef(value: unknown): boolean;
/** Validate a background description and return the value to store (a color or a plain cover picture is a string). Throws `invalid-background`. */
export declare function normalizeBackground(spec: BackgroundSpec): string | Record<string, unknown>;
export declare function prepareBackground(presentation: unknown, spec: BackgroundSpec | null, options?: DimensionSwitchOptions): PreparedDimensionSwitch;
/** Set the background as one undoable transaction; `null` removes it. */
export declare function setBackground(editor: EditorSession, spec: BackgroundSpec | null, options?: DimensionSwitchOptions): DimensionSwitchChange;
export interface BackgroundState {
  type?: "theme" | "solid" | "gradient" | "image" | "pattern";
  slot?: string;
  color?: string;
  opacity?: number;
  lighten?: number;
  darken?: number;
  gradientType?: "linear" | "radial" | "rectangle" | "shape";
  angle?: number;
  stops?: GradientStop[];
  appearance?: "dark" | "light";
  src?: string;
  alt?: string;
  fit?: string;
  focus?: ImageFocus;
  recolor?: "grayscale" | { dark: string; light: string };
  /** LH-02: `"none"` when the automatic scrim is turned off. */
  overlay?: ImageOverlay | "none";
  /** LH-158: the picture's text placement, when the author picked one. */
  textPlacement?: (typeof TEXT_PLACEMENTS)[number];
  preset?: string;
  foregroundColor?: string;
  backgroundColor?: string;
  scope: "deck" | "slide";
  value?: unknown;
}
/** The background that applies at a scope, flattened for a form. */
export declare function readBackground(presentation: unknown, options?: { slideIndex?: number }): BackgroundState;
