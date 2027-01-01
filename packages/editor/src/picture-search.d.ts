import type { ValidatedImage } from "./assets.js";
import type { PreparedBlockChange } from "./blocks.js";

/** A picture a search found. `file` is its https address; `license` says under which license it may be used. */
export interface FoundPicture {
  name: string;
  title: string;
  library: string;
  license: string;
  file: string;
  /** `photos`, `graphics`, `maps`, `icons`, ... */
  gallery?: string;
  /** What the license asks for, in words. */
  use?: string;
  author?: string;
  page?: string;
}
export interface PictureSearchQuery { query: string; gallery?: string; limit?: number; signal?: AbortSignal }
/** The search a host hands to the canvas (`pictureSearch`). `total` counts all matches, also the ones left out by `limit`. */
export type PictureSearch = (query: PictureSearchQuery) => Promise<{ total: number; pictures: FoundPicture[] }>;

export declare const PICTURE_KINDS: readonly (readonly [value: string, label: string])[];
/** The public search of opf.gallery (`GET /api/pictures`), or of a gallery hosted elsewhere. It sends the words and the kind, nothing else. */
export declare function galleryPictureSearch(endpoint?: string, fetcher?: typeof fetch): PictureSearch;
/** The library, the license and what it asks for, in one line. */
export declare function pictureCredit(picture: FoundPicture): string;
/** The picture's file, checked as an uploaded one is (at most 8 MB). */
export declare function loadPicture(picture: FoundPicture, options?: { fetcher?: typeof fetch; signal?: AbortSignal }): Promise<ValidatedImage>;
/** The patches that copy a loaded picture into the deck and put an image block into a container. Pure: touches no session. */
export declare function preparePictureInsert(presentation: unknown, containerPath: string, picture: FoundPicture, image: ValidatedImage, index?: number): PreparedBlockChange & { assetId: string };
/** The search box and its results; the canvas mounts it under Add content, Image. */
export declare function createPictureSearch(doc: Document, options: {
  search: PictureSearch;
  onPick: (picture: FoundPicture, image: ValidatedImage) => void;
  kinds?: readonly (readonly [value: string, label: string])[];
  limit?: number;
}): { element: HTMLElement; input: HTMLInputElement; destroy(): void };
