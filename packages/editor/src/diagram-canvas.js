// Edit a diagram on the slide: click a box or a link to select it, type to rename it, and add, link or remove boxes from a small toolbar.
// Every change is one undo step that rewrites the diagram's own text (diagram-edit.js).
//
// The slide's picture of a diagram has no parts to click, so a second, invisible copy of the same drawing lies exactly over it. Its boxes and
// links say where the buttons of this layer go; the buttons are what the pointer, the keyboard and a screen reader use.
import { addDiagramNode, connectDiagramNodes, editableDiagram, removeDiagramLink, removeDiagramNode, renameDiagramLink, renameDiagramNode } from "./diagram-edit.js";
import { setBox } from "./studio-kit/overlay.js";

const quote = (id) => (globalThis.CSS?.escape ? globalThis.CSS.escape(id) : id.replace(/["\\]/g, "\\$&"));
const oneLine = (label) => label.replace(/\s+/g, " ").trim();

/**
 * Mount the diagram layer in `overlay`. `read(path)` gives the diagram value, `write(path, value, label)` stores one, `drawing(path)` the
 * composed drawing as `{ svg, box, scale }` (the box in unit
 * coordinates, the text size as a share of the drawing's width), `openText(path)` the editor of its text. Returns
 * `{ open(path, point), refresh(), close(), get path() }`.
 */
export function createDiagramCanvas({ dom, overlay, read, write, drawing, announce, openText, onOpen, onClose }) {
  const { el, prefix: p } = dom, doc = overlay.ownerDocument, win = doc.defaultView;
  let path = null, parts = null, picked = null, linking = false, input = null, renaming = null, layer = null, art, buttons, bar;

  const words = (part) => part.kind === "node" ? oneLine(part.label) || "Start or end" : `Link from ${name(part.from)} to ${name(part.to)}${part.label ? `: ${oneLine(part.label)}` : ""}`;
  const name = (id) => oneLine([...parts.nodes, ...parts.groups].find((node) => node.id === id)?.label ?? "") || "the start or end";
  const find = (key) => key && (key.kind === "node" ? parts.nodes : parts.links).find((part) => part.id === key.id);
  const fixed = (part) => part?.kind === "node" && !part.label;

  function build() {
    layer = el("div", `${p}-diagram`, { role: "group", "aria-label": "Diagram" });
    art = el("div", `${p}-diagram-art`, { "aria-hidden": "true" });
    buttons = el("div", `${p}-diagram-parts`);
    bar = el("div", `${p}-diagram-bar`, { role: "toolbar", "aria-label": "Diagram" });
    layer.append(art, buttons, bar);
    // The slide under this layer selects and drags blocks; while a diagram is open the pointer is here.
    for (const type of ["pointerdown", "pointerup", "dblclick", "contextmenu"]) layer.addEventListener(type, (event) => event.stopPropagation());
    layer.addEventListener("pointerdown", (event) => { if (event.target === art || art.contains(event.target)) pressArt(event); });
    layer.addEventListener("keydown", onKey);
    overlay.append(layer);
    doc.addEventListener("pointerdown", onOutside, true);
  }

  /** A press beside every button: a link's line picks the link, anything else picks nothing. */
  function pressArt(event) {
    const link = doc.elementsFromPoint(event.clientX, event.clientY).map((node) => node.closest?.(".pele-edge[data-id], .edge[data-id]")).find((node) => node && art.contains(node));
    if (input && !commit()) return;
    pick(link && !linking ? { kind: "link", id: link.getAttribute("data-id") } : null);
  }
  const onOutside = (event) => { if (!layer || layer.contains(event.target)) return; if (!input || commit()) close({ focus: false }); };

  function place(rect) {
    const frame = layer.getBoundingClientRect();
    return { x: (rect.left - frame.left) / frame.width, y: (rect.top - frame.top) / frame.height, w: rect.width / frame.width, h: rect.height / frame.height };
  }
  /** Where the button of a link goes: on its label, else on the middle of its line. */
  function middle(id) {
    const label = art.querySelector(`.pele-edge-label[data-id="${quote(id)}"]`)?.getBoundingClientRect();
    if (label?.width) return place(label);
    const line = art.querySelector(`.pele-edge[data-id="${quote(id)}"] path`), matrix = line?.getScreenCTM?.();
    if (!line?.getTotalLength || !matrix) return undefined;
    const point = line.getPointAtLength(line.getTotalLength() / 2), x = point.x * matrix.a + point.y * matrix.c + matrix.e, y = point.x * matrix.b + point.y * matrix.d + matrix.f;
    return place({ left: x - 7, top: y - 7, width: 14, height: 14 });
  }

  function paint() {
    const drawn = drawing(path), value = read(path);
    parts = drawn && value !== undefined ? editableDiagram(value) : undefined;
    if (!parts) { close(); return; }
    for (const [kind, list] of [["node", parts.nodes], ["link", parts.links]]) for (const part of list) part.kind = kind;
    if (!find(picked)) picked = null;
    setBox(layer, drawn.box);
    if (art.source !== drawn.svg) {
      art.innerHTML = drawn.svg;
      art.source = drawn.svg;
      const svg = art.firstElementChild;
      svg.removeAttribute("style");
      for (const [key, size] of [["width", "100%"], ["height", "100%"], ["preserveAspectRatio", "none"]]) svg.setAttribute(key, size);
    }
    const kept = new Map([...buttons.children].map((node) => [node.dataset.part, node])), order = [];
    for (const part of [...parts.links, ...parts.nodes]) {
      const shape = part.kind === "node" ? art.querySelector(`.pele-node[data-id="${quote(part.id)}"]`)?.getBoundingClientRect() : undefined;
      const box = part.kind === "node" ? shape && place(shape) : middle(part.id);
      if (!box) continue;
      const key = `${part.kind}:${part.id}`, button = kept.get(key) ?? el("button", `${p}-diagram-part`, { type: "button" });
      kept.delete(key);
      button.dataset.part = key;
      button.dataset.kind = part.kind;
      button.dataset.labeled = String(Boolean(part.label));
      button.setAttribute("aria-label", words(part));
      button.setAttribute("aria-pressed", String(picked?.kind === part.kind && picked.id === part.id));
      button.onclick = () => press(part);
      button.ondblclick = (event) => { event.stopPropagation(); if (!linking) rename(part); };
      setBox(button, box);
      order.push(button);
    }
    for (const node of kept.values()) node.remove();
    order.forEach((node, at) => { if (buttons.children[at] !== node) buttons.insertBefore(node, buttons.children[at] ?? null); });
    paintBar();
  }

  function paintBar() {
    const part = find(picked), node = part?.kind === "node";
    const action = (label, iconName, run, reason, pressed) => {
      const button = dom.button(`${p}-diagram-action`, { text: label, iconName, size: 14, pressed, title: reason || undefined });
      button.setAttribute("aria-disabled", String(Boolean(reason)));
      button.addEventListener("click", () => { if (reason) announce(reason); else if (!input || commit()) run(); });
      return button;
    };
    const focused = bar.contains(doc.activeElement) ? [...bar.children].indexOf(doc.activeElement) : -1;
    bar.replaceChildren(...(linking
      ? [el("span", `${p}-diagram-hint`, { text: `Choose the box to link ${name(picked.id)} to` }), action("Cancel", "X", () => link(false))]
      : [
        action("Rename", "Type", () => rename(part), !part ? "Select a box or a link first." : fixed(part) ? "The start and end marks have no text." : ""),
        action("Add box", "Plus", add),
        action("Link", "GitCommitHorizontal", () => link(true), node ? "" : "Select the box the link starts at."),
        action("Remove", "Trash2", remove, part ? "" : "Select a box or a link first."),
        action("Edit as text", "Code", () => { const at = path; close({ focus: false }); openText(at); }),
        action("Done", "Check", () => close()),
      ]));
    if (focused >= 0) bar.children[Math.min(focused, bar.children.length - 1)]?.focus?.({ preventScroll: true });
    layer.dataset.linking = String(linking);
    // Above the drawing, or below it when there is no room.
    bar.dataset.below = String(layer.getBoundingClientRect().top - overlay.getBoundingClientRect().top < 48);
  }

  function pick(key, { focus = true } = {}) {
    picked = key;
    if (!key) linking = false;
    paint();
    if (layer && focus) (buttons.querySelector('[aria-pressed="true"]') ?? buttons.querySelector(`.${p}-diagram-part`))?.focus({ preventScroll: true });
  }
  function press(part) {
    if (input && !commit()) return;
    if (linking && part.kind === "node") { const from = picked.id; linking = false; change(`Linked ${name(from)} to ${words(part)}`, (value) => { const done = connectDiagramNodes(value, from, part.id); return [done.value, { kind: "link", id: done.id }]; }); return; }
    pick({ kind: part.kind, id: part.id });
  }
  function link(on) { linking = on; paint(); if (on) announce(`Choose the box to link ${name(picked.id)} to. Escape cancels.`); }

  /** Make one change: `edit(value)` gives the new value and what to select after it. */
  function change(label, edit) {
    try {
      const [value, next] = edit(read(path));
      if (value !== read(path)) write(path, value, label);
      pick(next);
      announce(label);
      return true;
    } catch (error) {
      if (!error?.code) throw error;
      announce(error.message);
      paint();
      return false;
    }
  }
  function add() {
    const from = picked?.kind === "node" && !fixed(find(picked)) ? picked.id : undefined;
    let id;
    if (change("Added a box", (value) => { const done = addDiagramNode(value, { from }); id = done.id; return [done.value, { kind: "node", id }]; })) rename(find({ kind: "node", id }));
  }
  function remove() {
    const part = find(picked);
    if (part) change(`Removed ${words(part)}`, (value) => [part.kind === "node" ? removeDiagramNode(value, part.id) : removeDiagramLink(value, part.id), null]);
  }

  /** A text field over a box or a link. Enter keeps the text, Shift+Enter starts a line in a box, Escape leaves it as it was. */
  function rename(part) {
    if (!part) return;
    if (fixed(part)) { announce("The start and end marks have no text."); return; }
    picked = { kind: part.kind, id: part.id };
    paint();
    const button = buttons.querySelector(`[data-part="${quote(`${part.kind}:${part.id}`)}"]`);
    input = el("textarea", `${p}-diagram-input`, { rows: "1", "aria-label": part.kind === "node" ? "Box text" : "Link text", placeholder: part.kind === "node" ? "" : "No text" });
    input.value = part.label;
    renaming = part;
    // The size of the text on the slide, so typing looks like the result.
    const { scale } = drawing(path);
    input.style.fontSize = `${Math.max(12, layer.getBoundingClientRect().width * scale).toFixed(1)}px`;
    for (const side of ["left", "top", "width", "height"]) input.style[side] = button.style[side];
    input.dataset.kind = part.kind;
    input.addEventListener("blur", () => { if (input && !commit({ focus: false })) cancel(); });
    layer.append(input);
    input.focus({ preventScroll: true });
    input.select();
  }
  function closeInput() { const field = input; input = null; field?.remove(); }
  function commit({ focus = true } = {}) {
    const part = renaming, { value } = input;
    if (value === part.label) { closeInput(); if (focus) pick(picked); return true; }
    const field = input;
    input = null;
    const done = change(value.trim() ? `Renamed to ${oneLine(value)}` : "Removed the link's text", (diagram) => {
      const next = part.kind === "node" ? renameDiagramNode(diagram, part.id, value) : renameDiagramLink(diagram, part.id, value);
      return [next, part.kind === "node" ? renamedKey(diagram, next, part) : { kind: "link", id: part.id }];
    });
    if (done || !layer) field.remove(); else { input = field; if (focus) field.focus(); }
    return done;
  }
  /** Boxes keep their order through a rename, so the one that took a new id is the one at the same place. */
  const renamedKey = (before, after, part) => {
    const at = editableDiagram(before).nodes.findIndex((node) => node.id === part.id), nodes = editableDiagram(after).nodes;
    return { kind: "node", id: (nodes.find((node) => node.id === part.id) ?? nodes[at]).id };
  };
  function cancel() { closeInput(); if (layer) pick(picked); }

  function onKey(event) {
    const undo = (event.ctrlKey || event.metaKey) && /^[zy]$/i.test(event.key);
    if (undo && !input) return;
    event.stopPropagation();
    if (event.isComposing) return;
    const stop = (run) => { event.preventDefault(); run(); };
    if (input) {
      if (event.key === "Escape") stop(cancel);
      else if (event.key === "Enter" && !(event.shiftKey && renaming.kind === "node") || event.key === "Tab") stop(commit);
      return;
    }
    if (event.key === "Escape") { stop(() => linking ? link(false) : picked && !bar.contains(event.target) ? pick(null) : close()); return; }
    if (bar.contains(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "F2" || event.key === "Enter" && !linking && event.target.getAttribute("aria-pressed") === "true") stop(() => rename(find(picked)));
    else if (event.key === "Delete" || event.key === "Backspace") stop(remove);
    else if (/^Arrow/.test(event.key)) stop(() => step(event.key));
  }
  /** The nearest part in the direction of an arrow key takes focus (and the selection, unless a link is being drawn). */
  function step(key) {
    const horizontal = /Left|Right/.test(key), sign = /Left|Up/.test(key) ? -1 : 1, center = (node) => { const box = node.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; };
    const [x, y] = center(doc.activeElement);
    let best, least = Infinity;
    for (const node of buttons.children) {
      if (node === doc.activeElement || linking && node.dataset.kind === "link") continue;
      const [nx, ny] = center(node), along = (horizontal ? nx - x : ny - y) * sign, across = Math.abs(horizontal ? ny - y : nx - x);
      if (along > 1 && along + 2 * across < least) { least = along + 2 * across; best = node; }
    }
    if (!best) return;
    best.focus({ preventScroll: true });
    if (!linking) { const [kind] = best.dataset.part.split(":"); pick({ kind, id: best.dataset.part.slice(kind.length + 1) }); }
  }

  function open(at, point) {
    if (path === at && layer) return true;
    if (!drawing(at) || !editableDiagram(read(at))) return false;
    close({ focus: false });
    path = at;
    build();
    paint();
    if (!layer) return false;
    const under = point && doc.elementsFromPoint(point.clientX, point.clientY).find((node) => buttons.contains(node) && node !== buttons), key = under?.dataset.part;
    const first = parts.nodes[0];
    pick(key ? { kind: key.split(":")[0], id: key.slice(key.indexOf(":") + 1) } : { kind: "node", id: first.id });
    onOpen?.();
    announce("Editing the diagram. Arrow keys move between boxes and links, Enter renames, Delete removes, Escape twice finishes.");
    return true;
  }
  function close({ focus = true } = {}) {
    if (!layer) return;
    const old = layer;
    layer = null; input = null; picked = null; linking = false; path = null;
    doc.removeEventListener("pointerdown", onOutside, true);
    old.remove();
    onClose?.({ focus });
  }

  return {
    open,
    /** Draw the layer again after the slide changed; it closes when the diagram is gone. */
    refresh() { if (layer && !input) win.requestAnimationFrame(() => { if (layer && !input) paint(); }); },
    close,
    get path() { return path; },
  };
}
