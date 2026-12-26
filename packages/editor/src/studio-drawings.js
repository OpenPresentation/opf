// Host-independent discovery and portable previews. A pointer identifies the
// drawing property in the saved document, even for a custom outline or overlay.
export const studioDrawingKeys = Object.freeze({
  shape: "shape", path: "shape", connector: "connector", fill: "fill", stroke: "stroke",
  shadow: "effect", innerShadow: "effect", glow: "effect", reflection: "effect", softEdge: "effect", blur: "effect",
});
const shapeKeys = [
  "shape", "path", "adjust", "aspectRatio", "text", "align", "verticalAlign", "textDirection", "fontWeight",
  "padding", "letterSpacing", "lineHeight", "paragraphSpacing", "caps", "alt", "decorative",
  "style", "stroke", "fill", "opacity", "rotate", "flip", "shadow", "innerShadow", "glow", "reflection", "softEdge", "blur",
];

export function drawingObjects(deck, index, kind) {
  const targets = [];
  function visit(node, path, overlay) {
    if (!node || typeof node !== "object") return;
    // An image's shape is a mask. A chart, a surface or a table cell can
    // have its own fill or border, with different semantics.
    const shape = !node.image && (node.shape != null || node.path != null);
    const connector = overlay && node.connector != null;
    for (const [key, family] of Object.entries(studioDrawingKeys)) {
      if ((kind && kind !== family) || !Object.hasOwn(node, key) || node[key] == null) continue;
      if (family === "connector" ? !connector : !shape && !(family === "stroke" && (node.image || connector))) continue;
      const keys = family === "shape" ? shapeKeys : family === "connector" ? ["connector", "stroke", "adjust"] : [key];
      const value = Object.fromEntries(keys.filter((field) => Object.hasOwn(node, field)).map((field) => [field, node[field]]));
      if (family === "shape" && !overlay && !path.includes(".blocks.")) delete value.text;
      targets.push({ kind: family, path: path + "." + key, value });
    }
    if (Array.isArray(node.blocks)) node.blocks.forEach((child, i) => visit(child, path + ".blocks." + i, false));
  }
  const slide = deck?.slides?.[index];
  visit(slide, "slides." + index, false);
  if (Array.isArray(slide?.shapes)) slide.shapes.forEach((child, i) => visit(child, "slides." + index + ".shapes." + i, true));
  for (const [owner, path] of [[slide, "slides." + index + ".design.decoration."], [deck, "design.decoration."]]) {
    const list = owner?.design?.decoration;
    if (!Array.isArray(list)) continue;
    list.forEach((child, i) => visit(child, path + i, true));
    // A slide's own list, even an empty one, replaces the deck's.
    break;
  }
  return targets;
}

// Use two known endpoints. A connector's original ids are meaningful only
// inside its own slide and must never bind to unrelated shapes in a new deck.
export function drawingStudy(kind, value) {
  if (kind === "connector") {
    const link = structuredClone(value);
    const end = (point, id) => typeof point === "object" && point?.site != null ? { id, site: point.site } : id;
    const { from, to, route } = link.connector;
    link.connector = { from: end(from, "origin"), to: end(to, "destination"), ...(route ? { route } : {}) };
    return { name: "Dispatch route", language: "en-US", slides: [{ title: "From the farm to the market", shapes: [
      { id: "origin", shape: "roundRect", x: 0.1, y: 0.28, width: 0.26, height: 0.2, text: "Farm" },
      { id: "destination", shape: "roundRect", x: 0.64, y: 0.57, width: 0.26, height: 0.2, text: "Market", fill: "accent2" },
      link,
    ] }] };
  }
  const titles = { shape: "Delivery markers", fill: "Color and texture", stroke: "Line styles", effect: "Depth and light" };
  if (!Object.hasOwn(titles, kind)) throw new Error("Unknown drawing Studio.");
  const base = kind === "shape" ? {} : kind === "stroke" ? { shape: "roundRect", fill: "none" } : { shape: "hexagon" };
  return { name: titles[kind], language: "en-US", slides: [{ title: titles[kind], blocks: [{ ...base, ...structuredClone(value) }] }] };
}

const gradient = { type: "linear", angle: 45, stops: [{ color: "#26418F", position: 0 }, { color: "#34B6B2", position: 1 }] };
export const drawingStarters = {
  shape: [
    ["Dispatch arrow", "", { shape: "rightArrow", fill: "accent1", text: "Dispatch" }],
    ["Route marker", "", { shape: "hexagon", fill: "accent2", text: "Route 12" }],
    ["Custom peak", "", { path: "M0 1 L0.36 0.12 L0.56 0.56 L0.7 0.32 L1 1 Z", fill: { gradient } }],
  ],
  fill: [
    ["Solid", "", { fill: "accent1" }],
    ["Ocean gradient", "", { fill: { gradient } }],
    ["Diagonal pattern", "", { fill: { pattern: { preset: "ltUpDiag", foregroundColor: "accent1", backgroundColor: "light1" } } }],
  ],
  stroke: [
    ["Dashed line", "", { stroke: { color: "accent1", width: 8, dash: "dash" } }],
    ["Double outline", "", { stroke: { color: "accent2", width: 10, compound: "double" } }],
    ["Gradient line", "", { stroke: { gradient, width: 12 } }],
  ],
  effect: [
    ["Drop shadow", "", { shadow: { color: "dark1", opacity: 0.45, blur: 16, distance: 20, angle: 45 } }],
    ["Glow", "", { glow: { color: "accent2", radius: 24, opacity: 0.7 } }],
    ["Inner shadow", "", { innerShadow: { blur: 14, distance: 12, angle: 45 } }],
    ["Soft edge", "", { softEdge: 18 }],
    ["Reflection", "", { reflection: { opacity: 0.5, size: 0.4, distance: 4 } }],
    ["Blur", "", { blur: 8 }],
  ],
  connector: ["straight", "elbow", "curved"].map((route) => [route, "", {
    connector: { from: "origin", to: "destination", route }, stroke: { color: "accent1", width: 5, end: { type: "triangle" } },
  }]),
};
