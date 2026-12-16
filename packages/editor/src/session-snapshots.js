// DD-46: the documents the session's `snapshot()` handed out. Each is a fresh copy, frozen whole, made once per version of the
// document, so an answer worked out from one (the slide keys, the conversion targets, the layout choices, the continuation key) holds for
// as long as that object is the snapshot. The caches that rely on that ask here, not whether an object looks frozen.
const snapshots = new WeakSet();

/** Record `presentation` as a session snapshot's document (the session calls this once per snapshot). */
export function recordSessionSnapshot(presentation) {
  if (presentation && typeof presentation === "object") snapshots.add(presentation);
  return presentation;
}

/** Whether `value` is the document of a snapshot a session handed out: frozen whole, and never changed. */
export function isSessionSnapshot(value) {
  return Boolean(value) && typeof value === "object" && snapshots.has(value);
}
