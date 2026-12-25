// opf#1865: what a presenter draws over a slide while it shows: a laser pointer and a pen. Points are fractions of the slide (0 to 1), so
// every window of the show draws them in the same place at its own size. Nothing is written into the deck: the drawings end with the show.
const SVG = "http://www.w3.org/2000/svg";
const LASER_MS = 1500;
const MAX_POINTS = 2000;

const inside = (value) => Math.min(1, Math.max(0, value));
const round = (value) => Math.round(value * 1e4) / 1e4;
/** A point from another window: two finite fractions, or nothing. */
const pointOf = (value) => (Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) ? [inside(value[0]), inside(value[1])] : undefined);

/**
 * Mount the tools over `host`, the box the slide fills. `send(message)` carries what this window draws to the others, which hand it to
 * `receive`. `onchange` hears the tool change. Returns `{ tool, set(tool), show(key), clear(), receive(message), snapshot(), busy, destroy() }`.
 */
export function mountSlideTools({ host, document: doc, send = () => {}, onchange = () => {} }) {
  const win = doc.defaultView;
  const layer = doc.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none";
  const ink = doc.createElementNS(SVG, "svg");
  ink.setAttribute("viewBox", "0 0 1 1");
  ink.setAttribute("preserveAspectRatio", "none");
  ink.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  const dot = doc.createElement("div");
  dot.dataset.laser = "";
  dot.hidden = true;
  dot.style.cssText = "position:absolute;width:1.6%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%);background:#ff2d2d;box-shadow:0 0 0 .15em rgb(255 255 255 / .85),0 0 1.2em .5em rgb(255 45 45 / .6)";
  layer.append(ink, dot);
  host.append(layer);

  const drawings = new Map(); // slide key -> strokes, each a list of points
  let tool = "none", key = "", stroke, laserTimer;
  const strokes = () => drawings.get(key) ?? [];
  const path = (points) => {
    const node = doc.createElementNS(SVG, "polyline");
    node.setAttribute("points", (points.length === 1 ? [points[0], [points[0][0] + 1e-4, points[0][1]]] : points).map((point) => point.join(",")).join(" "));
    for (const [name, value] of [["fill", "none"], ["stroke", "#ff2d2d"], ["stroke-width", "4"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["vector-effect", "non-scaling-stroke"]]) node.setAttribute(name, value);
    return node;
  };
  const redraw = () => ink.replaceChildren(...strokes().map(path));
  const laser = (point) => {
    win.clearTimeout(laserTimer);
    dot.hidden = !point;
    if (!point) return;
    dot.style.left = `${point[0] * 100}%`; dot.style.top = `${point[1] * 100}%`;
    // A pointer that rests, or a window that went away, does not leave a dot on the slide.
    laserTimer = win.setTimeout(() => { dot.hidden = true; }, LASER_MS);
  };
  const at = (event) => { const box = host.getBoundingClientRect(); return [round(inside((event.clientX - box.left) / box.width)), round(inside((event.clientY - box.top) / box.height))]; };
  const down = (event) => {
    if (tool === "none" || event.button > 0) return;
    if (tool === "laser") { const point = at(event); laser(point); send({ tool: "laser", at: point }); return; }
    stroke = { id: event.pointerId, points: [at(event)] };
    drawings.set(key, [...strokes(), stroke.points]);
    redraw();
  };
  const move = (event) => {
    if (tool === "laser") { const point = at(event); laser(point); send({ tool: "laser", at: point }); return; }
    if (stroke?.id !== event.pointerId || stroke.points.length >= MAX_POINTS) return;
    stroke.points.push(at(event));
    ink.lastElementChild?.replaceWith(path(stroke.points));
  };
  const up = (event) => { if (stroke?.id !== event.pointerId) return; const { points } = stroke; stroke = undefined; send({ tool: "stroke", key, points }); };
  const leave = () => { if (tool === "laser") { laser(); send({ tool: "laser" }); } };
  host.addEventListener("pointerdown", down);
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerleave", leave);
  win.addEventListener("pointerup", up);
  win.addEventListener("pointercancel", up);

  return {
    get tool() { return tool; },
    /** Whether a press on the slide belongs to a tool, so it does not move the show. */
    get busy() { return tool !== "none"; },
    get drawn() { return strokes().length > 0; },
    set(next) {
      leave();
      tool = next === tool ? "none" : next;
      // Over a clip or a live page the press is the tool's too.
      layer.style.pointerEvents = tool === "none" ? "none" : "auto";
      host.style.cursor = tool === "laser" ? "none" : tool === "pen" ? "crosshair" : "";
      onchange(tool);
      return tool;
    },
    /** The slide that shows: each keeps its own drawing. */
    show(next) { if (next === key) return; if (stroke) up({ pointerId: stroke.id }); key = next; laser(); redraw(); },
    clear({ quiet = false } = {}) { const had = drawings.delete(key); stroke = undefined; redraw(); if (had && !quiet) send({ tool: "clear", key }); onchange(tool); return had; },
    receive(message) {
      if (message?.tool === "laser") laser(pointOf(message.at));
      else if (message?.tool === "clear" && typeof message.key === "string") { drawings.delete(message.key); if (message.key === key) { redraw(); onchange(tool); } }
      else if (message?.tool === "stroke" && typeof message.key === "string" && Array.isArray(message.points)) {
        const points = message.points.slice(0, MAX_POINTS).map(pointOf).filter(Boolean);
        if (!points.length) return;
        drawings.set(message.key, [...(drawings.get(message.key) ?? []), points]);
        if (message.key === key) { redraw(); onchange(tool); }
      }
    },
    /** Every stroke so far, as messages for a window that joins late. */
    snapshot: () => [...drawings].flatMap(([slide, list]) => list.map((points) => ({ tool: "stroke", key: slide, points }))),
    destroy() {
      win.clearTimeout(laserTimer);
      host.removeEventListener("pointerdown", down); host.removeEventListener("pointermove", move); host.removeEventListener("pointerleave", leave);
      win.removeEventListener("pointerup", up); win.removeEventListener("pointercancel", up);
      host.style.cursor = "";
      layer.remove();
    },
  };
}
