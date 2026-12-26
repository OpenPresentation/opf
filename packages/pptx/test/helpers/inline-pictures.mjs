// An imported deck keeps its embedded pictures in `assets` (OPF 0.39; test/import-readable-assets.mjs checks that). These helpers read
// them back in place, for the tests that compare an import with a deck, or a picture's bytes, written inside the slides.

/** The file a source names: the embedded data behind `asset:<id>`, anything else as written. */
export function pictureData(document, source) {
  let src = typeof source === 'object' && source ? source.src : source;
  for (let hop = 0; hop < 8 && typeof src === 'string' && src.startsWith('asset:'); hop++) {
    const entry = document.assets?.[src.slice(6)];
    if (entry === undefined) return src;
    src = typeof entry === 'string' ? entry : entry.src;
  }
  return src;
}

/** A copy of `document` with the data of the assets the import made (entries that hold nothing but a data URI) where they are used. */
export function withInlinePictures(document) {
  const made = new Map(Object.entries(document.assets ?? {}).filter(([, entry]) => entry && typeof entry === 'object' && Object.keys(entry).join() === 'src' && entry.src.startsWith('data:')));
  const inline = value => {
    if (typeof value === 'string') return value.startsWith('asset:') && made.has(value.slice(6)) ? made.get(value.slice(6)).src : value;
    if (Array.isArray(value)) return value.map(inline);
    return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, inline(item)])) : value;
  };
  const { assets, ...rest } = document;
  const kept = Object.fromEntries(Object.entries(assets ?? {}).filter(([id]) => !made.has(id)));
  return { ...inline(rest), ...(Object.keys(kept).length ? { assets: kept } : {}) };
}

/** An importer (`fromPptx`) that returns its decks with the pictures in place. */
export const inlinePictures = (read) => async (...input) => {
  const result = await read(...input);
  return result.signals ? { ...result, presentation: withInlinePictures(result.presentation) } : withInlinePictures(result);
};
