// Keep route discovery free of editor and renderer dependencies.
export function iconObjects(deck, index, family) {
  const targets = [];
  if (family !== "icon-set") {
    function add(owner, path, role) {
      if (owner?.icon != null) targets.push({ family: "icon", value: owner.icon, path: path + ".icon", role });
    }
    function visit(node, path, role) {
      if (!node || typeof node !== "object") return;
      add(node, path, role ?? (node.shape || node.path || node.type === "shape" ? "shape" : node.blocks ? "group" : "style"));
      add(node.metric, path + ".metric", "metric");
      if (Array.isArray(node.list)) node.list.forEach((item, i) => add(item, path + ".list." + i, "item"));
      if (Array.isArray(node.blocks)) node.blocks.forEach((child, i) => visit(child, path + ".blocks." + i));
    }
    const slide = deck?.slides?.[index];
    visit(slide, "slides." + index, "slide");
    if (Array.isArray(slide?.shapes)) slide.shapes.forEach((shape, i) => add(shape, "slides." + index + ".shapes." + i, "shape"));
    add(slide?.design, "slides." + index + ".design", "style");
    add(deck?.design, "design", "style");
  }
  if (family !== "icon") {
    const catalogs = deck?.catalogs ?? {};
    const groups = new Set(["custom", "default", ...Object.keys(catalogs)]);
    for (const group of groups) {
      for (const [id, value] of Object.entries(catalogs[group]?.iconSets ?? {})) {
        targets.push({ family: "icon-set", path: "catalogs." + group + ".iconSets." + id, id, value });
      }
    }
  }
  return targets;
}

export function iconSetStudy(id, record, title) {
  const names = Object.keys(record.icons);
  const slides = [];
  for (let i = 0; i < names.length; i += 4) {
    const items = names.slice(i, i + 4).map(text => ({ text, icon: id + ":" + text }));
    slides.push({ title, list: items });
  }
  return { name: title, language: "en-US", catalogs: { custom: { iconSets: { [id]: record } } }, slides };
}

function set(name, icons, style = "stroke") {
  return { name, license: "CC0-1.0", copyright: "CC0", viewBox: [0, 0, 24, 24], style, icons };
}
const trails = set("Trail signs", {
  summit: "M2 20L12 4L22 20ZM7 12L11 14L14 11L18 14",
  cabin: "M2 11L12 3L22 11M5 9V21H19V9M10 21V14H14V21",
  lake: "M2 8Q7 4 12 8T22 8M2 14Q7 10 12 14T22 14M2 20Q7 16 12 20T22 20",
});
const transit = set("Wayfinding", {
  crossing: "M9 2H15V9H22V15H15V22H9V15H2V9H9Z",
  ahead: "M2 13L12 2L22 13H15V22H9V13Z",
  turn: "M3 20V9H13V3L22 12L13 21V15H9V20Z",
}, "fill");

export const iconStarters = {
  icon: [
    ["Trail opening", { ...iconSetStudy("trails", trails, "The northern trail reopens"),
      slides: [{ title: "The northern trail reopens", subtitle: "June 8", icon: { name: "trails:summit", size: 96, color: "accent1" } }] }],
    ["Walking directions", iconSetStudy("transit", transit, "Walking directions")],
  ],
  "icon-set": [["Trail signs", iconSetStudy("trails", trails, "Trail signs")], ["Wayfinding", iconSetStudy("transit", transit, "Wayfinding")]],
};
