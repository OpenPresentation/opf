// The comment markers over the slide: one button for each part of the shown slide that has open comments, beside it wherever it moves.
import { icon } from "./export-dom.js";
import { partBox } from "./slide-part-box.js";

/**
 * `root` is the element the slide is drawn in; `read()` gives `[{ pointer, count, name }]` for the shown slide. Returns `{ paint(), destroy() }`; call
 * `paint` whenever the slide or the comments changed.
 */
export function createCommentMarkers(root, { read, onOpen }) {
  const doc = root.ownerDocument, win = doc.defaultView, layer = doc.createElement("div"), buttons = new Map();
  layer.className = "opf-comment-markers";
  layer.setAttribute("role", "group");
  layer.setAttribute("aria-label", "Comments on this slide");
  function paint() {
    const svg = root.querySelector(".opf-canvas-preview > svg"), slide = svg?.getBoundingClientRect(), marks = slide?.width ? read() : [], origin = root.getBoundingClientRect(), seen = new Set(), taken = [];
    for (const { pointer, count, name } of marks) {
      const box = partBox(svg, pointer, slide);
      if (!box) continue;
      seen.add(pointer);
      let button = buttons.get(pointer);
      if (!button) {
        buttons.set(pointer, button = doc.createElement("button"));
        button.type = "button";
        button.className = "opf-comment-marker";
        button.append(icon(doc, "MessageSquare", 13), doc.createElement("span"));
        // Pressing a marker must not start a drag or a selection on the slide below it.
        for (const type of ["pointerdown", "mousedown", "dblclick"]) button.addEventListener(type, (event) => event.stopPropagation());
        button.addEventListener("click", (event) => { event.stopPropagation(); onOpen(pointer); });
        layer.append(button);
      }
      button.dataset.about = box === slide ? "slide" : "block";
      button.lastChild.textContent = String(count);
      button.setAttribute("aria-label", `${count} ${count === 1 ? "comment" : "comments"} on ${name}`);
      button.title = button.getAttribute("aria-label");
      if (layer.parentNode !== root) root.append(layer);
      const { offsetWidth: width, offsetHeight: height } = button;
      const left = box === slide ? slide.right - width - 8 : Math.max(slide.left, Math.min(box.left + box.width + 4, slide.right - width - 4));
      let top = Math.max(slide.top + 8, Math.min(box === slide ? slide.top + 8 : box.top + 4, slide.bottom - height - 4));
      while (taken.some((other) => left < other.right && left + width > other.left && top < other.bottom && top + height > other.top)) top += 4;
      taken.push({ left, right: left + width, top, bottom: top + height });
      Object.assign(button.style, { left: `${left - origin.left}px`, top: `${top - origin.top}px` });
    }
    for (const [pointer, button] of buttons) if (!seen.has(pointer)) { button.remove(); buttons.delete(pointer); }
    if (!buttons.size) layer.remove();
  }
  const resize = new win.ResizeObserver(() => paint());
  resize.observe(root);
  return { paint, destroy() { resize.disconnect(); layer.remove(); } };
}
