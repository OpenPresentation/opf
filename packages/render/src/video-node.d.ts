import type { RecordVideoOptions, VideoFacts, VideoPlanOptions } from "./video.js";

export interface ToVideoOptions extends VideoPlanOptions, Pick<RecordVideoOptions, "fps" | "height" | "clickSeconds" | "onProgress" | "onDiagnostic" | "signal"> {
  /** A clip's or captions file's bytes. Without them the clip's picture is recorded. */
  mediaResolver?(source: string, context: { path: string; kind: "video" | "captions" }): Uint8Array | null | undefined | Promise<Uint8Array | null | undefined>;
  /** The path of the Chrome, Edge or Chromium that records. Default: `findBrowser()`. */
  browser?: string;
}
/** A Chrome, Edge or Chromium on this computer: `OPF_BROWSER`, else the usual places. */
export declare function findBrowser(env?: Record<string, string | undefined>, platform?: string): string | undefined;
/** The deck as the bytes of an MP4, recorded without a window in a browser that is installed on this computer. */
export declare function toVideo(deck: unknown, options?: ToVideoOptions): Promise<VideoFacts & { bytes: Uint8Array }>;
