// The Morph transition (`design.transition: "morph"`) between two drawn slides in a page: the parts both show (`data-opf-morph`, the key a pair
// shares) glide from where they were to where they are, and the rest of the new slide fades in over the old one. PowerPoint plays its own.
const KEY = "data-opf-morph";

const hidden = (node) => { for (let at = node; at?.style; at = at.parentElement) if (at.style.display === "none" || at.getAttribute("display") === "none") return true; return false; };
/** What a part looks like, apart from its place and size: its words, colors and pictures. */
const lookOf = (node) => [node.textContent.replace(/\s+/g, ""), ...[node, ...node.querySelectorAll("*")].flatMap((part) => ["fill", "stroke", "href"].map((name) => part.getAttribute(name)).filter((value) => value && value !== "none" && !value.startsWith("url(")))].join("|");

/** The parts of a drawing that glide, by key and their order within it. A part that still waits for a click is not one. */
function gliding(svg) {
  const found = new Map(), counts = new Map();
  for (const node of svg.querySelectorAll(`[${KEY}]`)) {
    const key = node.getAttribute(KEY), at = counts.get(key) ?? 0;
    counts.set(key, at + 1);
    if (!hidden(node)) found.set(`${key} ${at}`, node);
  }
  return found;
}

/** How to draw `node` so that it stands on `to` instead of `from`. Words keep their proportions: they grow with their letters. */
function moved(from, to, node, other) {
  const [own, next] = [node, other].map((part) => part.querySelector("text")), size = (text) => Number.parseFloat(text?.getAttribute("font-size")) || undefined;
  const fits = (value) => (Number.isFinite(value) && value > 0 ? value : 1);
  if (own && next && size(own) && size(next)) {
    const scale = size(next) / size(own), anchor = { middle: 0.5, end: 1 }[own.getAttribute("text-anchor")] ?? 0;
    return { x: to.x + to.width * anchor - (from.x + from.width * anchor) * scale, y: to.y - from.y * scale, sx: scale, sy: scale };
  }
  const sx = fits(to.width / from.width), sy = fits(to.height / from.height);
  return { x: to.x - from.x * sx, y: to.y - from.y * sy, sx, sy };
}
const boxOf = (node) => { const { x, y, width, height } = node.getBBox(); return { x, y, width, height }; };
const STILL = { x: 0, y: 0, sx: 1, sy: 1 };

/**
 * What each part of the two drawings does, both laid out in a page: `{ node, old?, from, to, fade? }`, `from` and `to` a move and a scale in
 * the slide's units. `fade` parts come in from nothing, and an `old` part with neither is replaced by its pair at once.
 */
export function morphPlan(before, after) {
  const last = gliding(before), next = gliding(after), pairs = [...next].filter(([key]) => last.has(key)), moving = new Set(pairs.map(([, node]) => node)), plan = [];
  for (const [key, node] of pairs) {
    const old = last.get(key), [from, to] = [old, node].map(boxOf), same = lookOf(old) === lookOf(node);
    plan.push({ node, from: moved(to, from, node, old), to: STILL, ...(same ? {} : { fade: true }) });
    plan.push(same ? { node: old, old: true, gone: true } : { node: old, old: true, from: STILL, to: moved(from, to, old, node) });
  }
  const fade = (parent) => {
    for (const node of parent.children) {
      if (moving.has(node) || /^(?:defs|style|title|desc)$/i.test(node.tagName)) continue;
      if ([...moving].some((part) => node.contains(part))) fade(node);
      else plan.push({ node, fade: true });
    }
  };
  fade(after);
  return plan;
}

const move = ({ x, y, sx, sy }) => `translate(${x}px, ${y}px) scale(${sx}, ${sy})`;
/** Play the plan. Returns its animations, which end together; canceling them leaves the new drawing as it is. */
export function playMorph(plan, timing) {
  return plan.map(({ node, from, to, fade, gone }) => node.animate(gone ? [{ opacity: 0 }, { opacity: 0 }] : [
    { ...(from ? { transform: move(from) } : {}), ...(fade ? { opacity: 0 } : {}) },
    { ...(to ? { transform: move(to) } : {}), ...(fade ? { opacity: node.getAttribute("opacity") ?? 1 } : {}) },
  ], timing));
}

/** Set both drawings to how they are at `progress` (0 to 1), as attributes, for a picture of that moment. */
export function setMorph(plan, progress) {
  const between = (a, b) => a + (b - a) * progress;
  for (const { node, from, to, fade, gone } of plan) {
    if (gone) node.setAttribute("display", "none");
    if (from) node.setAttribute("transform", `translate(${between(from.x, to.x)} ${between(from.y, to.y)}) scale(${between(from.sx, to.sx)} ${between(from.sy, to.sy)})`);
    if (fade) node.style.opacity = String(progress * Number(node.getAttribute("opacity") ?? 1));
  }
}
