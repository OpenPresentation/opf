import type { ImageUploadOptions, ValidatedImage } from "./assets.js";

/** One picture a store offers. */
export interface StorePicture {
  /** What the deck points at: a web address, an `asset:` id, or a library picture (`<library>:<picture>`). */
  src: string;
  /** A small version to show in the finder (default: `src`). */
  thumbnail?: string;
  title?: string;
  /** Alternative text, offered to the person to keep or change. */
  alt?: string;
}
/** One page of pictures. `cursor` is given back to `search` for the next page; leave it out on the last. */
export interface StorePicturePage { items: StorePicture[]; cursor?: unknown }

/** Where an app's pictures come from and go to. Both parts are optional. */
export interface AssetStore {
  /** Keep an uploaded picture and return what the deck should point at. Without it, uploads are kept inside the deck. */
  upload?: NonNullable<ImageUploadOptions["onAddAsset"]>;
  /** Pictures that match `text` (empty: the ones to show first). `signal` aborts when the person types on. */
  search?(query: { text: string; cursor?: unknown; signal?: AbortSignal }): StorePicturePage | StorePicture[] | Promise<StorePicturePage | StorePicture[]>;
}

/** An asset store with only what it can do, from the `assetStore` and the older upload-only `onAddAsset` option; `assetStore` wins. */
export declare function resolveAssetStore(options?: { assetStore?: AssetStore; onAddAsset?: ImageUploadOptions["onAddAsset"] }): AssetStore;
/** One checked page of a store's pictures. Entries without a `src` are left out. */
export declare function searchPictures(store: AssetStore | undefined, query?: { text?: string; cursor?: unknown; signal?: AbortSignal }): Promise<StorePicturePage>;
/** Check a picture file and store it: the store's reference, or the checked bytes for the deck to keep. */
export declare function storePicture(store: AssetStore | undefined, file: { name?: string; type?: string; size?: number; arrayBuffer(): Promise<ArrayBuffer> }, options?: { maxBytes?: number; alt?: string }): Promise<{ src: string; alt?: string } | { image: ValidatedImage }>;
