// opf#1865: the clips a drawn slide marks (`data-opf-video-clip`), read from its markup, for the exports that have no DOM.
const ENTITIES = { "&quot;": '"', "&apos;": "'", "&#39;": "'", "&lt;": "<", "&gt;": ">", "&amp;": "&" };

const decode = (value) => { try { const clip = JSON.parse(value.replace(/&(?:quot|apos|#39|lt|gt|amp);/g, (entity) => ENTITIES[entity])); return typeof clip?.src === "string" ? clip : undefined; } catch { return undefined; } };
const encode = (clip) => JSON.stringify(clip).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The SVG string with each clip it marks (its authored values, with defaults) as `change(clip)` gives it, in source order. */
export function mapClipsOfMarkup(svg, change) {
  return svg.replace(/\bdata-opf-video-clip="([^"]*)"/g, (whole, value) => {
    const clip = decode(value); // Undefined: not a clip the renderer wrote.
    return clip ? `data-opf-video-clip="${encode(change(clip))}"` : whole;
  });
}
