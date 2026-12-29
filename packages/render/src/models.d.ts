import type { ModelValue } from "@openpresentation/opf";
import type { ModelCamera, ModelFile } from "@openpresentation/opf/model-file";
import type { DecodedPicture } from "./svg.js";

/** Where a label holds on to its part, in the model's frame, and whether that point is in sight. */
export interface ModelPin { part: string; text: string; above: boolean; x: number; y: number; depth: number; seen: boolean }
/** The still picture of a model: a PNG on a clear ground, twice the frame's size. */
export interface ModelStill {
  png?: Uint8Array;
  href?: string;
  camera: ModelCamera;
  /** Whether it shows the model taken apart. */
  apart: boolean;
  /** One per label, in their order; undefined for a part the file does not have. */
  pins: (ModelPin | undefined)[];
  /** What could not be shown as written. */
  notes: string[];
}
/** The 3D models of a deck, read before it is drawn: the `models` option of `toSvg` and `toPptx`. Sources have their `asset:` references followed. */
export interface PreparedModels {
  bytes(source: string): Uint8Array | undefined;
  file(source: string): ModelFile | undefined;
  /** Why a model was not read, or undefined. */
  problem(source: string): { code: "model-missing" | "model-unreadable" | "model-unsupported"; problem: string } | undefined;
  still(source: string, value: ModelValue, frame: { width: number; height: number }, options: { slideHeight: number; scale?: number; pixels?: number; picture?: boolean }): ModelStill | undefined;
}
export interface PrepareModelsOptions {
  /** Gives the bytes of a model file by its address (`asset:` references followed), or null. A data URI needs none. */
  read?: (source: string) => Uint8Array | null | undefined | Promise<Uint8Array | null | undefined>;
  /** Reads the pictures on a model's surfaces. The Node entry uses sharp, `/export-browser` a canvas; from `/models` a surface without it has a plain color. */
  decode?: (bytes: Uint8Array, mediaType: string | undefined, limits: { maxSide: number }) => Promise<DecodedPicture>;
  /** The variable values the deck is drawn with. */
  variables?: Record<string, unknown>;
}
/** The models a deck shows, in slide order. */
export declare function modelsOf(presentation: unknown): { value: ModelValue; source: string; path: string }[];
/** Reads the deck's 3D model files; undefined for a deck without one. A file that cannot be read is reported when the deck is drawn. */
export declare function prepareModels(presentation: unknown, options?: PrepareModelsOptions): Promise<PreparedModels | undefined>;
