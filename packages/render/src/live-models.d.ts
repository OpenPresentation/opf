import type { ModelFile } from "@openpresentation/opf/model-file";
export { prepareModels } from "./models.js";

/** The English names of the controls, which a host may replace. */
export interface ModelStageWords { model: string; hint: string; apart: string; whole: string; reset: string }
export interface ModelStageOptions {
  document: Document;
  /** Gives a model file's bytes by its address, or null; asked once per file. */
  read: (source: string) => Uint8Array | null | Promise<Uint8Array | null>;
  /** The parsed file, where the host has it (`PreparedModels.file`). */
  file?: (source: string) => ModelFile | undefined;
  /** Whether the viewer asked for less motion; nothing then moves by itself. */
  reduced?: () => boolean;
  words?: Partial<ModelStageWords>;
  /** A model that could not be shown live; its picture stays. */
  onerror?: (path: string, message: string) => void;
}
export interface ModelStage {
  /** Whether a model of this drawn slide is on stage already, so the camera flies on to its next view. */
  carries(svg: Element | string): boolean;
  /** Brings the 3D models of a drawn slide (`toSvg` with `live: true`) to life in a layer placed after `after`. */
  show(svg: Element, after: Element): void;
  clear(): void;
  /** What is on stage as a still layer, for the slide's way out. */
  freeze(): HTMLElement | undefined;
  /** Stop what moves by itself (true), or let it go on. */
  hold(on: boolean): void;
  readonly now: { turn: number; tilt: number; distance: number; apart: number; moving: boolean; open: boolean } | undefined;
  destroy(): void;
}
/** The live 3D models of a slideshow (three.js). Throws where the browser has no WebGL; the still pictures then stay. */
export declare function createModelStage(options: ModelStageOptions): ModelStage;
