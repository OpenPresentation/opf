import type { RenderDiagnostic } from "./svg.js";
import type { WebPageOptions } from "./web-page.js";

export type VideoDiagnostic = { code: string; path: string; message: string };
export interface VideoMedia { name: string; path: string; kind: "video" | "captions" }
/** The drawn slides and their timing, as JSON. Its content belongs to `recordVideo`. */
export interface VideoPlan { language: string; width: number; height: number; slides: unknown[] }
export type VideoPlanOptions = Pick<WebPageOptions, "fonts" | "renderOptions" | "date" | "continuation">;

/** Draw a deck for a recording. `media` maps each clip and captions file the deck names to the name the plan gives it. */
export declare function planVideo(deck: unknown, options?: VideoPlanOptions): { plan: VideoPlan; media: Map<string, VideoMedia> };

export interface RecordVideoOptions {
  /** The address of a file the plan names: a `blob:` or this page's own origin. Without one the slide keeps the clip's picture. */
  address?(name: string): string | undefined;
  /** Pictures per second, 1 to 60. Default 30. */
  fps?: number;
  /** The video's height in pixels, 144 to 2160; the width follows the slides. Default 1080. */
  height?: number;
  /** Seconds for each slide that waits for a click. Without it such a slide rejects the recording (`slide-length`). */
  clickSeconds?: number;
  /** Bits per second of the picture. Default 8 million at 1080p and 30 pictures a second, in proportion to the size. */
  bitrate?: number;
  onProgress?(done: number): void;
  onDiagnostic?(diagnostic: VideoDiagnostic | RenderDiagnostic): void;
  signal?: AbortSignal;
  document?: Document;
}
/** What was recorded. `duration` is in seconds; `sound` says whether the file has a sound track. */
export interface VideoFacts { duration: number; width: number; height: number; frames: number; sound: boolean }

/**
 * Record the plan as an MP4 (H.264, and AAC or Opus where a clip has sound) with this browser's own encoders: slides, clips, captions and
 * transitions, at the times the deck sets. Rejects with `code` `video-encoder-missing` in a browser that cannot encode H.264.
 */
export declare function recordVideo(plan: VideoPlan, options?: RecordVideoOptions): Promise<VideoFacts & { blob: Blob }>;
