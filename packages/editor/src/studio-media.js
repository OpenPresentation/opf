// Each media snippet is a payload, including its own framing and caption.
// Keep named assets separate from references, including IDs containing dots.
const imageKeys = ["fit", "focus", "aspectRatio", "shape", "adjust", "stroke", "opacity", "recolor", "overlay", "placement", "portrait", "size"];
export function mediaObjects(deck, index, family) {
  const result = [];
  if (!family || family === "asset") {
    for (const [id, value] of Object.entries(deck?.assets ?? {})) {
      result.push({ family: "asset", path: "assets." + id, parts: ["assets", id], id, value });
    }
  }
  function visit(owner, path) {
    if (!owner || typeof owner !== "object") return;
    for (const kind of ["image", "video", "embed"]) {
      if ((family && family !== kind) || owner[kind] == null) continue;
      const keys = kind === "image" ? [kind, ...imageKeys, "caption"] : [kind, "caption"];
      const value = Object.fromEntries(keys.filter(key => owner[key] != null).map(key => [key, owner[key]]));
      result.push({ family: kind, path: path + "." + kind, owner: path, value });
    }
    if (Array.isArray(owner.blocks)) owner.blocks.forEach((block, i) => visit(block, path + ".blocks." + i));
  }
  if (family !== "asset") visit(deck?.slides?.[index], "slides." + index);
  return result;
}

// Two small vector illustrations. The files, including the embed's cover,
// travel with the document and require no remote image server.
export function studioLandscape(dusk = false) {
  const [sky, sun, far, near, sea, shore] = dusk
    ? ["#643E77", "#FFAD65", "#B85D71", "#583565", "#E48173", "#271D48"]
    : ["#F7DDB0", "#F87546", "#92B2AB", "#28606A", "#68B9BC", "#113D49"];
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">' +
    '<path fill="' + sky + '" d="M0 0H960V540H0Z"/><circle fill="' + sun + '" cx="650" cy="164" r="89"/>' +
    '<path fill="' + far + '" d="M0 220L140 119L300 238L470 131L605 232L778 185L960 215V420H0Z"/>' +
    '<path fill="' + near + '" d="M0 125L96 151L218 227L288 215L556 313L760 256L960 112V390H0Z"/>' +
    '<path fill="' + sea + '" d="M0 318H960V540H0Z"/><path fill="' + sky + '" d="M560 329H724L623 335ZM590 344H684L700 348H614ZM528 368H720L582 372ZM583 392H685L640 397Z"/>' +
    '<path fill="' + shore + '" d="M0 271L130 315L258 358L390 374L240 396L0 412ZM960 312L825 364L701 375L820 398L960 401ZM0 438L224 461L440 493L641 467L960 414V540H0Z"/>' +
    '<path fill="#FFFAE6" d="M480 340L480 265L440 340ZM486 290L517 340H486ZM434 346H523L508 357H447Z"/></svg>';
  return { src: "data:image/svg+xml;base64," + btoa(svg), mediaType: "image/svg+xml",
    alt: "A sailboat on a mountain lake at " + (dusk ? "dusk" : "sunrise"), title: dusk ? "Last light" : "First light" };
}

function example(name, block, assets) {
  return { name, language: "en-US", slides: [{ title: name, blocks: [block] }], ...(assets ? { assets } : {}) };
}
const film = (date, title) => ({
  src: "https://media.openpresentation.org/videos/" + date + "/" + date + "-blog-16x9.mp4", title, alt: title, mediaType: "video/mp4",
});
const sales = film("2026-10-26-sales", "One sales pitch, every prospect");
const marketing = film("2026-11-02-marketing", "Updating a campaign budget");
const morning = studioLandscape();
const evening = studioLandscape(true);
export const mediaStarters = {
  image: [
    ["Lake at sunrise", example("The morning crossing", { image: "asset:lake", fit: "contain" }, { lake: morning })],
    ["Evening portrait", example("After sunset", { image: "asset:lake", fit: "cover", shape: "ellipse", aspectRatio: 1, focus: { x: 0.6, y: 0.5 } }, { lake: evening })],
  ],
  video: [
    ["Sales pitch", example("A reusable pitch", { video: sales })],
    ["Campaign budget", example("Adjusting the campaign", { video: "asset:campaign" }, { campaign: marketing })],
  ],
  embed: [
    ["Linked cover", example("Explore the OPF gallery", { embed: { title: "Presentation gallery", src: "https://www.pptx.gallery/", preview: "asset:cover", aspectRatio: 16 / 9 } }, { cover: morning })],
    ["Link card", example("Learn the format", { embed: { title: "OpenPresentation", src: "https://www.openpresentation.org/" } })],
  ],
  asset: [
    ["Shared picture", { ...example("One picture in two frames", { image: "asset:lake.pm", fit: "contain" }, { "lake.pm": evening }),
      slides: [{ title: "Evening crossing", blocks: [{ image: "asset:lake.pm", fit: "contain" }] },
        { title: "The return trip", blocks: [{ image: "asset:lake.pm", shape: "ellipse", fit: "cover", aspectRatio: 1 }] }] }],
    ["Video reference", example("Briefing", { video: "asset:sales" }, { sales })],
  ],
};
