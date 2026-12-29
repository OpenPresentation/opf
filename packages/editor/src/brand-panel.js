// The Brand panel: what in the deck strays from its brand (brand-check.js), slide by slide, with a button that brings each back. Mount it in any
// element, or in the Studio with `brandPanel()`. It shares the rows and buttons of the Changes panel (src/styles/changes.css).
import { checkBrand, fixBrand } from "./brand-check.js";
import { el as h } from "./export-dom.js";
import { panelLabel } from "./panel.js";
import { slideTitle } from "./rich-text.js";

export { checkBrand, fixBrand } from "./brand-check.js";

let counter = 0;
const WAIT = 250;

/**
 * Options: `editor` (a session; required), `theme` (the reference of the brand's theme; default: the deck's own), `goTo(pointer)` for a click on a
 * finding and `readOnly()`. Returns `{ element, refresh(), destroy() }`.
 */
export function createBrandPanel(container, { editor, theme, goTo, readOnly = () => false } = {}) {
  if (typeof editor?.transact !== "function") throw new TypeError("createBrandPanel needs an editor session.");
  const doc = container.ownerDocument, win = doc.defaultView, id = `opf-brand-${++counter}`;
  const heading = h(doc, "h2", { class: "opf-changes-title", id: `${id}-title`, tabindex: "-1", text: "Brand" });
  const summary = h(doc, "p", { class: "opf-changes-summary" });
  const colors = h(doc, "ul", { class: "opf-brand-colors", "aria-label": "Brand colors" });
  const error = h(doc, "p", { class: "opf-changes-error", role: "alert" });
  const list = h(doc, "div", { class: "opf-changes-list" });
  const foot = h(doc, "div", { class: "opf-changes-foot" });
  const live = h(doc, "p", { class: "opf-changes-live", role: "status" });
  const root = h(doc, "section", { class: "opf-changes opf-brand", "aria-labelledby": heading.id, "data-opf-component": "brand-panel" }, heading, summary, colors, error, list, foot, live);
  container.append(root);
  let timer, drawn, destroyed = false;

  const swatch = (color) => { const node = h(doc, "span", { class: "opf-brand-swatch", "aria-hidden": "true" }); node.style.backgroundColor = color; return node; };
  const button = (text, name, action, primary) => {
    const node = h(doc, "button", { type: "button", class: `opf-changes-button${primary ? " opf-changes-primary" : ""}`, "aria-label": name, text });
    node.addEventListener("click", action);
    return node;
  };
  function fix(ids, said) {
    error.textContent = "";
    const at = [...list.querySelectorAll("[data-finding]")].findIndex((node) => node.dataset.finding === ids[0]);
    try {
      // Checked again now: another person may have edited the deck since the list was drawn.
      const wanted = new Set(ids), made = fixBrand(editor, check().findings.filter((finding) => wanted.has(finding.id)));
      live.textContent = made ? said : "This was already changed.";
    } catch (problem) { error.textContent = problem.code === "invalid-opf-edit" ? "This would leave the deck with an error, so nothing was changed." : problem.message; }
    draw();
    const rows = [...list.querySelectorAll("[data-finding]")];
    ((rows[at] ?? rows.at(-1))?.querySelector(".opf-changes-actions button") ?? heading).focus();
  }
  const check = () => checkBrand(editor.snapshot().presentation, { catalogs: editor.catalogs, theme });
  function row(finding, locked) {
    const name = h(doc, "span", { class: "opf-changes-label", text: finding.label }), at = finding.slideIndex;
    const head = at !== undefined && goTo ? h(doc, "button", { type: "button", class: "opf-changes-go", title: "Show it on the slide" }, name) : name;
    if (head !== name) head.addEventListener("click", () => goTo(finding.path));
    return h(doc, "li", { class: "opf-changes-row", "data-finding": finding.id, "data-kind": finding.kind }, head,
      h(doc, "del", {}, finding.color ? swatch(finding.color) : null, finding.before),
      finding.after ? h(doc, "ins", {}, finding.afterColor ? swatch(finding.afterColor) : null, finding.after) : null,
      finding.patch && !locked ? h(doc, "div", { class: "opf-changes-actions" }, button(finding.kind === "color" ? "Use brand color" : "Use the brand", `Fix ${finding.label}, ${finding.before}`, () => fix([finding.id], `Fixed: ${finding.label}`))) : null);
  }
  function draw() {
    win.clearTimeout(timer);
    timer = undefined;
    if (destroyed) return;
    let result;
    try { result = check(); } catch (problem) { summary.textContent = "The brand could not be read."; error.textContent = problem.message; list.replaceChildren(); foot.replaceChildren(); drawn = undefined; return; }
    const { brand, findings } = result, slides = editor.snapshot().presentation.slides ?? [], locked = readOnly();
    const state = JSON.stringify([result, slides.map((slide) => slideTitle(slide)), locked]);
    if (state === drawn) return;
    drawn = state;
    summary.textContent = `${brand.name}. ${findings.length ? `${findings.length} ${findings.length === 1 ? "thing strays" : "things stray"} from the brand.` : "Everything follows the brand."}`;
    colors.replaceChildren(...Object.entries(brand.colors).map(([name, color]) => { const item = h(doc, "li", { title: `${name} ${color}` }, swatch(color), h(doc, "span", { class: "opf-changes-live", text: `${name} ${color}` })); return item; }));
    const groups = new Map();
    for (const finding of findings) { const key = finding.slideIndex ?? -1; groups.set(key, [...(groups.get(key) ?? []), finding]); }
    const focused = root.contains(doc.activeElement) ? doc.activeElement.getAttribute("aria-label") : null, scroll = list.scrollTop;
    list.replaceChildren(...[...groups].map(([key, items], at) => {
      const title = key < 0 ? "Whole deck" : [`Slide ${key + 1}`, slideTitle(slides[key]).trim()].filter(Boolean).join(": ");
      const label = panelLabel(doc, title, { id: `${id}-group-${at}`, class: "opf-changes-group" });
      return h(doc, "div", {}, label, h(doc, "ul", { "aria-labelledby": label.id }, ...items.map((finding) => row(finding, locked))));
    }));
    list.scrollTop = scroll;
    const fixable = findings.filter((finding) => finding.patch), near = fixable.filter((finding) => finding.near);
    const all = (some, text, name, primary) => button(text, name, () => fix(some.map((finding) => finding.id), `Fixed ${some.length}. Undo takes them back in one step.`), primary);
    foot.replaceChildren(...(locked ? [] : [
      near.length > 1 && near.length < fixable.length ? all(near, `Fix ${near.length} close colors`, `Fix the ${near.length} colors that are nearly a brand color`, true) : null,
      fixable.length > 1 ? all(fixable, `Fix all ${fixable.length}`, `Fix all ${fixable.length}`, !(near.length > 1 && near.length < fixable.length)) : null,
    ].filter(Boolean)));
    if (focused) [...root.querySelectorAll("button")].find((node) => node.getAttribute("aria-label") === focused)?.focus({ preventScroll: true });
  }
  draw();
  const off = editor.subscribe(() => { timer ??= win.setTimeout(draw, WAIT); });
  return { element: root, refresh: draw, destroy() { destroyed = true; win.clearTimeout(timer); off(); root.remove(); } };
}

/** The panel as a Studio tab: `studio: { hostPanels: [brandPanel()] }`. */
export function brandPanel({ id = "brand", label = "Brand", ...options } = {}) {
  return {
    id, label,
    mount(element, editor) {
      const panel = createBrandPanel(element, { editor: editor.session, readOnly: () => editor.readOnly, goTo: (pointer) => editor.goTo(Number(pointer.split("/")[2]), pointer.slice(1).replaceAll("/", ".")), ...options });
      const off = editor.on("readOnly", () => panel.refresh());
      return () => { off?.(); panel.destroy(); };
    },
  };
}
