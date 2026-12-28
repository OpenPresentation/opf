// Who else is in the deck and where: people and AI agents, drawn over the slide, on the slide cards and beside the source. The host keeps the list
// (it comes from its server) and calls `setCollaborators`; nothing here talks to a network or writes to the deck.
//
// People and agents look different on purpose. A person has a pointer, a caret and an outline; an agent has a dashed frame around each part it holds
// and one line saying what it does, so that many agents stay quiet.
import { parsePointer, readPointer, resolveIdPointer } from "@openpresentation/opf/patch";
import { OPFEditorError } from "./index.js";
import { textRangeRects } from "./text-pointer.js";

/** How many are drawn on one slide or card before the rest fold into "+3". */
const SHOWN = 4;
/** A pointer that has not moved for this long fades. */
const IDLE = 4000;
export const AGENT_STATUS = Object.freeze({ reading: "reading", editing: "editing", waiting: "waiting for you", stuck: "stuck", done: "done" });

const share = (value) => typeof value === "number" && value >= 0 && value <= 1;
const isPointer = (value) => typeof value === "string" && value.startsWith("/slides/");

/** The list as the host gave it, checked and copied. A color a browser cannot read is refused, since it goes into a style. */
export function normalizeCollaborators(list, supportsColor = () => true) {
  const bad = (message, index) => new OPFEditorError("invalid-collaborators", `Collaborator ${index}: ${message}`, { index });
  if (!Array.isArray(list)) throw new OPFEditorError("invalid-collaborators", "setCollaborators needs a list.");
  const seen = new Set();
  return list.map((item, index) => {
    if (typeof item?.id !== "string" || !item.id || typeof item.name !== "string" || !item.name.trim()) throw bad("id and name are needed.", index);
    if (seen.has(item.id)) throw bad(`the id "${item.id}" is there twice.`, index);
    seen.add(item.id);
    const { id, name, color, kind = "person", owner, status, at, text, pointer, holds = [] } = item;
    if (kind !== "person" && kind !== "agent") throw bad('kind is "person" or "agent".', index);
    if (typeof color !== "string" || !supportsColor(color)) throw bad("color must be a CSS color.", index);
    if (status !== undefined && !Object.hasOwn(AGENT_STATUS, status)) throw bad(`status is one of ${Object.keys(AGENT_STATUS).join(", ")}.`, index);
    if (at !== undefined && !isPointer(at)) throw bad("at is a pointer to a slide or something on one, such as /slides/@intro/title.", index);
    if (!Array.isArray(holds) || !holds.every(isPointer)) throw bad("holds is a list of pointers to slides or blocks.", index);
    if (text !== undefined && !(Number.isInteger(text?.start) && Number.isInteger(text.end) && text.start >= 0 && text.end >= text.start)) throw bad("text is { start, end }.", index);
    if (pointer !== undefined && !(share(pointer?.x) && share(pointer.y))) throw bad("pointer is { x, y }, each from 0 to 1 of the slide.", index);
    return { id, name: name.trim(), color, kind, ...(owner ? { owner: String(owner) } : {}), ...(status ? { status } : {}), ...(at ? { at } : {}), ...(text ? { text: { start: text.start, end: text.end } } : {}), ...(pointer ? { pointer: { x: pointer.x, y: pointer.y } } : {}), holds: [...holds] };
  });
}

/** "Ana", or for an agent "Chart agent for Ana". */
export const collaboratorName = (one) => (one.kind === "agent" && one.owner ? `${one.name} for ${one.owner}` : one.name);
const labelOf = (one) => (one.status ? `${collaboratorName(one)} · ${AGENT_STATUS[one.status]}` : collaboratorName(one));

/** The index form of a pointer by id in `document`, or null when what it names is gone. */
function place(document, pointer) {
  try {
    const path = resolveIdPointer(document, pointer);
    return readPointer(document, path).found ? path : null;
  } catch { return null; }
}
const slideOf = (path) => Number(parsePointer(path)[1]);

/** Everyone with what they are at and hold, resolved in `document`: people first, each in the order of the list. */
function located(list, document) {
  return list.map((one) => ({ one, at: one.at ? place(document, one.at) : null, holds: one.holds.map((pointer) => place(document, pointer)).filter(Boolean) }))
    .sort((a, b) => (a.one.kind === "agent" ? 1 : 0) - (b.one.kind === "agent" ? 1 : 0));
}

/** Who is on each slide, by slide index. */
export function peopleBySlide(list, document) {
  const slides = new Map();
  for (const { one, at, holds } of located(list, document))
    for (const index of new Set([at, ...holds].filter(Boolean).map(slideOf))) slides.set(index, [...(slides.get(index) ?? []), one]);
  return slides;
}

/** The parts of the source people are at and agents hold: `{ path, one }` for each. */
export function peopleInSource(list, document) {
  return located(list, document).flatMap(({ one, at, holds }) => (holds.length ? holds : at ? [at] : []).map((path) => ({ path, one })));
}

/** The dots of a slide card: up to four, then "+3", with the names for a screen reader and as the tooltip. Null when nobody is there. */
export function peopleDots(doc, people) {
  if (!people?.length) return null;
  const node = doc.createElement("span"), names = doc.createElement("span");
  node.className = "opf-people";
  node.title = people.map(labelOf).join("\n");
  names.className = "sr-only";
  names.textContent = `Here now: ${people.map(collaboratorName).join(", ")}`;
  const shown = people.length > SHOWN + 1 ? SHOWN : people.length;
  for (const one of people.slice(0, shown)) {
    const dot = doc.createElement("span");
    dot.className = "opf-people-dot";
    dot.dataset.kind = one.kind;
    dot.style.setProperty("--opf-person", one.color);
    dot.setAttribute("aria-hidden", "true");
    node.append(dot);
  }
  if (people.length > shown) {
    const more = doc.createElement("span");
    more.className = "opf-people-more";
    more.textContent = `+${people.length - shown}`;
    more.setAttribute("aria-hidden", "true");
    node.append(more);
  }
  node.append(names);
  return node;
}

/**
 * The layer over the slide. `root` is the element the slide's svg is in, `read()` gives `{ document, slideIndex }`. Returns `{ set(list), paint(),
 * destroy() }`; call `paint` whenever the slide was drawn again.
 */
export function createCollaboratorLayer(root, { read }) {
  const doc = root.ownerDocument, win = doc.defaultView;
  const layer = doc.createElement("div"), moved = new Map();
  layer.className = "opf-collaborators";
  // The names are on the slide cards for a screen reader; frames that move while someone reads would only interrupt.
  layer.setAttribute("aria-hidden", "true");
  let list = [], timer = 0;
  const part = (className, one) => {
    const node = doc.createElement("div");
    node.className = className;
    if (one) { node.style.setProperty("--opf-person", one.color); node.dataset.kind = one.kind; node.dataset.id = one.id; if (one.status) node.dataset.status = one.status; }
    layer.append(node);
    return node;
  };
  const labelNode = (one, text = labelOf(one)) => {
    const node = doc.createElement("span");
    node.className = "opf-collaborator-label";
    node.dataset.kind = one.kind;
    node.style.setProperty("--opf-person", one.color);
    node.textContent = text;
    return node;
  };

  function paint() {
    layer.replaceChildren();
    win.clearTimeout(timer);
    const svg = list.length ? root.querySelector(".opf-canvas-preview > svg") : null;
    if (!svg) { layer.remove(); return; }
    if (layer.parentNode !== root) root.append(layer);
    const { document, slideIndex } = read(), origin = root.getBoundingClientRect(), slide = svg.getBoundingClientRect();
    if (!slide.width) return;
    const here = located(list, document).map((entry) => ({ ...entry, at: entry.at && slideOf(entry.at) === slideIndex ? entry.at : null, holds: entry.holds.filter((path) => slideOf(path) === slideIndex) })).filter((entry) => entry.at || entry.holds.length);
    const shown = here.length > SHOWN + 1 ? here.slice(0, SHOWN) : here;
    const position = (node, box) => Object.assign(node.style, { left: `${box.left - origin.left}px`, top: `${box.top - origin.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    /** The drawn box of a path: its own element, or everything drawn inside it. */
    const boxOf = (path) => {
      const tokens = parsePointer(path);
      if (tokens.length <= 2) return slide;
      const dotted = tokens.join("."), nodes = [...svg.querySelectorAll("[data-opf-path]")].filter((node) => node.dataset.opfPath === dotted || node.dataset.opfPath.startsWith(`${dotted}.`));
      const boxes = nodes.map((node) => { const { opfBoxX: x, opfBoxY: y, opfBoxWidth: width, opfBoxHeight: height } = node.dataset, matrix = x === undefined ? null : svg.getScreenCTM();
        return matrix ? { left: matrix.a * x + matrix.e, top: matrix.d * y + matrix.f, width: matrix.a * width, height: matrix.d * height } : node.getBoundingClientRect(); }).filter((box) => box.width && box.height);
      if (!boxes.length) return tokens.length > 3 ? boxOf(path.slice(0, path.lastIndexOf("/"))) : null;
      const left = Math.min(...boxes.map((box) => box.left)), top = Math.min(...boxes.map((box) => box.top));
      return { left, top, width: Math.max(...boxes.map((box) => box.left + box.width)) - left, height: Math.max(...boxes.map((box) => box.top + box.height)) - top };
    };
    // Everyone at one part shares a row of names, and their frames lie around each other.
    const frames = new Map(), taken = [], flags = [];
    const frame = (box, one) => {
      const key = [box.left, box.top, box.width, box.height].map(Math.round).join();
      const group = frames.get(key) ?? { box, ones: [] };
      frames.set(key, group);
      if (group.ones.some((other) => other.id === one.id)) return;
      const whole = box === slide, out = whole ? -2 - group.ones.length * 4 : 3 + group.ones.length * 4;
      group.ones.push(one);
      position(part("opf-collaborator-frame", one), { left: box.left - out, top: box.top - out, width: box.width + 2 * out, height: box.height + 2 * out });
    };
    for (const { one, at, holds } of shown) {
      for (const path of holds) { const box = boxOf(path); if (box) frame(box, one); }
      const element = at && parsePointer(at).length > 2;
      const lines = element && one.text ? textMarks(svg, document, at, one.text) : [];
      if (lines.length) {
        for (const line of lines) position(part(line.width ? "opf-collaborator-range" : "opf-collaborator-caret", one), line.width ? line : { ...line, width: 2 });
        if (!holds.length) { const last = lines.at(-1); const flag = part("opf-collaborator-names", one); flag.append(labelNode(one)); flags.push([flag, { left: last.left + last.width, top: lines[0].top }]); }
      } else if (element && !holds.length) { const box = boxOf(at); if (box) frame(box, one); }
      if (one.pointer) {
        const node = part("opf-collaborator-pointer", one), seen = moved.get(one.id);
        node.innerHTML = '<svg width="16" height="18" viewBox="0 0 16 18"><path d="M1 1l5.2 15 2.5-6.3L15 7.4z"/></svg>';
        node.append(labelNode(one, one.name));
        Object.assign(node.style, { left: `${slide.left - origin.left + one.pointer.x * slide.width}px`, top: `${slide.top - origin.top + one.pointer.y * slide.height}px` });
        if (Date.now() - seen.at >= IDLE) node.dataset.idle = "true";
      }
    }
    for (const { box, ones } of frames.values()) {
      const names = part("opf-collaborator-names");
      names.append(...ones.map((one) => labelNode(one)));
      namesAt(names, box, box === slide);
    }
    for (const [flag, box] of flags) namesAt(flag, box);
    if (here.length > shown.length) {
      const more = part("opf-collaborator-more"), rest = here.slice(shown.length).map(({ one }) => one);
      more.textContent = `+${rest.length}`;
      more.title = rest.map(labelOf).join("\n");
      Object.assign(more.style, { right: `${origin.right - slide.right + 8}px`, top: `${slide.top - origin.top + 8}px` });
    }
    const waits = shown.filter(({ one }) => one.pointer).map(({ one }) => moved.get(one.id).at + IDLE - Date.now()).filter((left) => left > 0);
    if (waits.length) timer = win.setTimeout(paint, Math.min(...waits) + 20);

    /** Names stand above their box, or inside it at the top edge of the slide, beside names that are already there, and never run off its right side. */
    function namesAt(node, box, inside = false) {
      const { width, height } = node.getBoundingClientRect(), above = box.top - height - 4;
      const top = inside ? box.top + 6 : Math.max(slide.top + 1, above);
      let left = box.left + (inside ? 6 : -4);
      for (const other of taken) if (left < other.right && left + width > other.left && top < other.bottom && top + height > other.top) left = other.right + 3;
      left = Math.max(slide.left, Math.min(left, slide.right - width - 4));
      taken.push({ left, right: left + width, top, bottom: top + height });
      Object.assign(node.style, { left: `${left - origin.left}px`, top: `${top - origin.top}px` });
    }
  }
  function textMarks(svg, document, path, { start, end }) {
    const { value } = readPointer(document, path), dotted = parsePointer(path).join(".");
    const source = typeof value === "string" ? value : Array.isArray(value) ? value.map((run) => (typeof run === "string" ? run : run?.text ?? "")).join("") : null;
    if (source === null) return [];
    const target = [...svg.querySelectorAll("[data-opf-path]")].filter((node) => node.dataset.opfPath === dotted);
    const at = Math.min(start, source.length);
    return textRangeRects({ doc, win, target, path: dotted, source, start: at, end: Math.max(at, Math.min(end, source.length)) });
  }
  const resize = new win.ResizeObserver(() => paint());
  resize.observe(root);
  return {
    set(next) {
      const now = Date.now();
      for (const one of next) {
        const key = JSON.stringify(one.pointer ?? null);
        if (moved.get(one.id)?.key !== key) moved.set(one.id, { key, at: now });
      }
      for (const id of moved.keys()) if (!next.some((one) => one.id === id)) moved.delete(id);
      list = next;
      paint();
    },
    paint,
    destroy() { win.clearTimeout(timer); resize.disconnect(); layer.remove(); },
  };
}
