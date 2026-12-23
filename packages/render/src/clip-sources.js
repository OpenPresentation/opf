// opf#1865: the clips a drawn slide marks (`data-opf-video-clip`), read from its markup, for the exports that have no DOM.
const ENTITIES = { "&quot;": '"', "&apos;": "'", "&#39;": "'", "&lt;": "<", "&gt;": ">", "&amp;": "&" };

/** The authored values, with defaults, of the clips in an SVG string, in source order. */
export function clipsOfMarkup(svg) {
  const found = [];
  for (const [, value] of svg.matchAll(/\bdata-opf-video-clip="([^"]*)"/g)) {
    try {
      const clip = JSON.parse(value.replace(/&(?:quot|apos|#39|lt|gt|amp);/g, (entity) => ENTITIES[entity]));
      if (typeof clip?.src === "string") found.push(clip);
    } catch { /* not a clip the renderer wrote */ }
  }
  return found;
}
