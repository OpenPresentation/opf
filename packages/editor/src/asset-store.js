// CE-12: where an app's pictures come from and go to. A host that keeps its own pictures passes an asset store to the editor:
//   { upload?(image) → reference, search?({ text, cursor, signal }) → { items, cursor? } }
// `upload` gets a checked picture file and returns what the deck should point at. `search` lists pictures the person can choose from. Both are
// optional: without `upload` a picture is kept inside the deck, without `search` the finder has only the upload.
import { fail } from "./edit-helpers.js";
import { readImageFile } from "./assets.js";

/** An asset store with only what it can do, from the `assetStore` and the older upload-only `onAddAsset` option; `assetStore` wins. */
export function resolveAssetStore({ assetStore, onAddAsset } = {}) {
  if (assetStore !== undefined && (!assetStore || typeof assetStore !== "object")) throw fail("invalid-asset-store", "assetStore is an object with upload, search or both.", {});
  for (const name of ["upload", "search"]) if (assetStore?.[name] !== undefined && typeof assetStore[name] !== "function") throw fail("invalid-asset-store", `assetStore.${name} is a function.`, {});
  const upload = assetStore?.upload ? (image) => assetStore.upload(image) : onAddAsset;
  return { ...(upload ? { upload } : {}), ...(assetStore?.search ? { search: (query) => assetStore.search(query) } : {}) };
}

const text = (value) => typeof value === "string" && value.trim() ? value.trim() : undefined;
/** An address a thumbnail may be loaded from. */
const loadable = (src) => /^(?:https?:|blob:|data:image\/)/i.test(src) || !/^[a-z][\w+.-]*:/i.test(src);

/** One page of a store's pictures, checked: `{ items: [{ src, thumbnail?, title?, alt? }], cursor? }`. Entries without a `src` are left out. */
export async function searchPictures(store, { text: query = "", cursor, signal } = {}) {
  if (!store?.search) return { items: [] };
  const page = await store.search({ text: query.trim(), ...(cursor === undefined ? {} : { cursor }), signal });
  const list = Array.isArray(page) ? page : page?.items;
  if (!Array.isArray(list)) throw fail("invalid-asset-store", "assetStore.search must return { items: [...] }.", {});
  const items = list.flatMap((item) => {
    const src = text(item?.src);
    if (!src) return [];
    const thumbnail = text(item.thumbnail) ?? src, title = text(item.title), alt = text(item.alt);
    return [{ src, ...(loadable(thumbnail) ? { thumbnail } : {}), ...(title ? { title } : {}), ...(alt ? { alt } : {}) }];
  });
  return { items, ...(page.cursor === undefined || page.cursor === null || page.cursor === "" ? {} : { cursor: page.cursor }) };
}

/** Check a picture file and store it: `{ src, alt? }` from the store's upload, or `{ image }` (the checked bytes) for the deck to keep. */
export async function storePicture(store, file, { maxBytes, alt } = {}) {
  const image = await readImageFile(file, { maxBytes });
  if (!store?.upload) return { image };
  const stored = await store.upload({ name: image.name, mediaType: image.mediaType, bytes: image.bytes, size: image.size, alt: text(alt), file });
  const src = text(typeof stored === "string" ? stored : stored?.src);
  if (!src) throw fail("invalid-asset-reference", "The upload must return the picture's reference (a web address or an asset: id).", {});
  return { src, ...(text(stored?.alt) ? { alt: text(stored.alt) } : {}) };
}
