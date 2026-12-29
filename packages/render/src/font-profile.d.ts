import type { FontFaceInput, FontRegistryOptions, RenderFonts } from "./fonts.js";
import type { ToSvgOptions } from "./svg.js";

export declare const FONT_PROFILE_FORMAT: "opf-font-profile/v1";

/** A font file a profile names, relative to the profile's own folder. */
export interface FontProfileFace {
  /** A .ttf or .otf file in the profile's folder or below it. */
  file: string;
  /** The family name decks use. */
  family: string;
  /** Default 400. */
  weight?: number;
  /** Default false. */
  italic?: boolean;
  /** The file's SHA-256: another file under the same name is refused. */
  sha256?: string;
  /** For your own records. It grants nothing: whether a face may be embedded is read from the font. */
  license?: string;
}

/** What an app loads for every deck: its own font files, and what to draw when a family is missing. */
export interface FontProfile {
  format: "opf-font-profile/v1";
  name?: string;
  faces?: readonly FontProfileFace[];
  /** The family drawn in place of a missing one. The PowerPoint file keeps the name the deck chose. */
  aliases?: Readonly<Record<string, string>>;
  /** What the built-in replacements may do for a family with no alias: `"visual"` (the default), `"metric"` (same widths only) or `"none"`. */
  substitutionPolicy?: NonNullable<FontRegistryOptions["substitutionPolicy"]>;
  /** Drawn when nothing else serves a family. Without it such a family is an error. */
  fallbackFamily?: string;
}
export type CheckedFontProfile = FontProfile & { faces: readonly Required<Pick<FontProfileFace, "file" | "family" | "weight" | "italic">>[] & readonly FontProfileFace[]; aliases: Readonly<Record<string, string>>; substitutionPolicy: NonNullable<FontProfile["substitutionPolicy"]> };

/** Check a profile (JSON text or the parsed object). Throws `OPFFontError` `invalid-font-profile`; `details.problems` lists each `{ path, message }`. */
export declare function readFontProfile(source: unknown): CheckedFontProfile;

/** The `loadFonts` options a profile stands for, its files read by `read`. */
export declare function fontProfileOptions(source: unknown, options?: { read?: (file: string) => Uint8Array | ArrayBuffer | null | undefined | Promise<Uint8Array | ArrayBuffer | null | undefined> }): Promise<{ faces: FontFaceInput[]; aliases: Record<string, string>; substitutionPolicy: NonNullable<FontProfile["substitutionPolicy"]>; fallbackFamily?: string }>;

/** One font and style a deck asked for, and the face its text was drawn with. */
export interface FontReportRow {
  chosen: string;
  weight: number;
  italic: boolean;
  drawn: string;
  drawnWeight: number;
  drawnItalic: boolean;
  /** `own`: the chosen font itself. `nearest`: its nearest weight or style. `alias`: a profile's alias. `replacement`: the font policy's. `fallback`: nothing served it. */
  how: "own" | "nearest" | "alias" | "replacement" | "fallback";
  compatibility: "exact" | "metric" | "visual" | "generic";
  /** Slide numbers, counted from 1. */
  slides: number[];
}

/** What the deck asked for and what was drawn. Draws the deck once; call `fonts.ensure(deck)` first. */
export declare function fontReport(deck: unknown, options: Omit<ToSvgOptions, "fonts"> & { fonts: RenderFonts; aliases?: Readonly<Record<string, string>> }): FontReportRow[];
