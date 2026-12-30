// opf#1865: the clips a drawn slide marks (`data-opf-video-clip`), read from its markup, for the exports that have no DOM.
const ENTITIES = { "&quot;": '"', "&apos;": "'", "&#39;": "'", "&lt;": "<", "&gt;": ">", "&amp;": "&" };

const decode = (value) => { try { const clip = JSON.parse(value.replace(/&(?:quot|apos|#39|lt|gt|amp);/g, (entity) => ENTITIES[entity])); return typeof clip?.src === "string" ? clip : undefined; } catch { return undefined; } };
const encode = (clip) => JSON.stringify(clip).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The SVG string with each live 3D model it marks (`data-opf-model-value`) as `change(model)` gives it. */
export function mapModelsOfMarkup(svg, change) {
  return svg.replace(/\bdata-opf-model-value="([^"]*)"/g, (whole, value) => {
    const model = decode(value);
    return model ? `data-opf-model-value="${encode(change(model))}"` : whole;
  });
}

/** The SVG string with each clip it marks (its authored values, with defaults) as `change(clip)` gives it, in source order. */
export function mapClipsOfMarkup(svg, change) {
  return svg.replace(/\bdata-opf-video-clip="([^"]*)"/g, (whole, value) => {
    const clip = decode(value); // Undefined: not a clip the renderer wrote.
    return clip ? `data-opf-video-clip="${encode(change(clip))}"` : whole;
  });
}
