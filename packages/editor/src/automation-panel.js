// The Automation panel: every variable of the deck and what it turns into. First the values people or a data file fill in, each one to change on the
// spot; then the values the deck works out itself (slide numbers, the speaker's name, a logo). Every row lists the places that show the value.
// Mount it in any element, or in the Studio with `automationPanel()`. It shares the buttons of the Changes panel (src/styles/changes.css).
import { resolveSlideContext, resolveVariables } from "@openpresentation/opf";
import { el as h, icon } from "./export-dom.js";
import { opfPathToJsonPointer } from "./index.js";
import { createTemplateFill, fieldTextToValue, isTemplateDocument, listBuiltins, listTemplateFields, valueToFieldText } from "./templates.js";

let counter = 0;
const WAIT = 200;
const plain = (value) => Array.isArray(value) ? value.map((part) => typeof part === "object" ? plain(part) : String(part)).join(value.some((part) => part?.text !== undefined) ? "" : ", ")
  : value && typeof value === "object" ? plain(value.text ?? value.src ?? "") : String(value ?? "");
/** A picture that is written into the file has no name to show. */
const display = (value) => { const text = plain(value).replace(/\s+/gu, " ").trim(); return text.startsWith("data:") ? "Picture in the file" : text; };
const at = (value, parts) => parts.reduce((node, part) => node?.[part.replaceAll("~1", "/").replaceAll("~0", "~")], value);
const names = (entries) => entries.map((entry) => entry.id ?? entry).join(", ");

/**
 * Options: `editor` (a session; required), `getSlideIndex()` for the values that differ from slide to slide, `goTo(slideIndex, pointer)` for a click
 * on a place and `readOnly()`. Returns `{ element, refresh(), destroy() }`.
 */
export function createAutomationPanel(container, { editor, getSlideIndex = () => 0, goTo, readOnly = () => false } = {}) {
  if (typeof editor?.transact !== "function") throw new TypeError("createAutomationPanel needs an editor session.");
  const doc = container.ownerDocument, win = doc.defaultView, id = `opf-automation-${++counter}`;
  const fill = createTemplateFill(editor), opened = new Set();
  const heading = h(doc, "h2", { class: "opf-changes-title", id: `${id}-title`, tabindex: "-1", text: "Automation" });
  const source = h(doc, "p", { class: "opf-changes-summary" });
  const file = h(doc, "input", { type: "file", id: `${id}-file`, accept: ".csv,.tsv,.json,text/csv,application/json", hidden: "" });
  const load = h(doc, "button", { type: "button", class: "opf-changes-button", text: "New numbers from a file" });
  const use = h(doc, "button", { type: "button", class: "opf-changes-button", text: "Use as a presentation" });
  const said = h(doc, "p", { class: "opf-automation-said", role: "status" });
  const error = h(doc, "p", { class: "opf-changes-error", role: "alert" });
  const top = h(doc, "div", { class: "opf-automation-top" }, use, load, file);
  const list = h(doc, "div", { class: "opf-changes-list" });
  const root = h(doc, "section", { class: "opf-changes opf-automation", "aria-labelledby": heading.id, "data-opf-component": "automation-panel" }, heading, source, top, said, error, list);
  container.append(root);
  let timer, drawn, destroyed = false;

  const tell = (text) => { said.textContent = text; error.textContent = ""; };
  const refuse = (problem) => { said.textContent = ""; error.textContent = problem.issues?.[0]?.message ?? problem.details?.issues?.[0]?.message ?? problem.message; };
  const deck = () => editor.snapshot().presentation;

  /** The deck with its values, and one slide of it with the values that belong to that slide. */
  function reader(presentation) {
    const filled = resolveVariables(presentation, {}, { partial: true }).presentation, slides = new Map();
    const slideAt = (index) => { if (!slides.has(index)) slides.set(index, resolveSlideContext(filled, index, { catalogs: editor.catalogs }).slide); return slides.get(index); };
    return {
      text(pointer) {
        const [, part, index, ...rest] = pointer.split("/");
        return display(part === "slides" ? at(slideAt(Number(index)), rest) : at(filled, pointer.split("/").slice(1)));
      },
      /** What a value that differs per slide is on this slide. */
      onSlide(name, index) {
        const slide = filled.slides?.[index];
        if (!slide) return "";
        const probe = { ...filled, slides: filled.slides.map((entry, place) => place === index ? { ...entry, title: `{{${name}}}` } : entry) };
        const text = plain(resolveSlideContext(probe, index, { catalogs: editor.catalogs }).slide.title);
        return text.includes("{{") ? "" : text;
      },
    };
  }

  function places(uses, read) {
    if (!uses.length) return h(doc, "p", { class: "opf-automation-note", text: "Not used on a slide yet." });
    const seen = new Set();
    return h(doc, "ul", { class: "opf-automation-places", "aria-label": "Where it shows" }, ...uses.filter((use) => !seen.has(use.path) && seen.add(use.path)).map((use) => {
      const slide = /^\/slides\/(\d+)/u.exec(use.path), where = slide ? `Slide ${Number(slide[1]) + 1}` : use.path === "/name" ? "Deck name" : "Whole deck";
      const content = [h(doc, "span", { class: "opf-automation-where", text: where }), h(doc, "span", { class: "opf-automation-text", text: read.text(use.path) })];
      if (!slide || !goTo) return h(doc, "li", { class: "opf-automation-place" }, ...content);
      const go = h(doc, "button", { type: "button", class: "opf-automation-place", title: "Show it on the slide" }, ...content);
      go.addEventListener("click", () => goTo(Number(slide[1]), use.path));
      return h(doc, "li", {}, go);
    }));
  }

  function row(key, label, value, missing, body) {
    const open = opened.has(key), bodyId = `${id}-${key}`;
    const toggle = h(doc, "button", { type: "button", class: "opf-automation-row", "aria-expanded": String(open), "aria-controls": bodyId, "data-key": `${key}:row` },
      icon(doc, "ChevronDown", 14), h(doc, "span", { class: "opf-automation-label", text: label }), h(doc, "span", { class: "opf-automation-value", ...(value ? {} : { "data-missing": "" }), text: value || missing }));
    const box = h(doc, "div", { class: "opf-automation-body", id: bodyId });
    box.hidden = !open;
    if (open) box.append(...body());
    toggle.addEventListener("click", () => {
      const next = box.hidden;
      if (next) { opened.add(key); box.replaceChildren(...body()); } else opened.delete(key);
      box.hidden = !next;
      toggle.setAttribute("aria-expanded", String(next));
    });
    return h(doc, "li", { class: "opf-automation-item", "data-variable": key }, toggle, box);
  }

  /** One undo step on a variable's own entry. A value typed over a file's is kept when the file is read again. */
  function write(field, change, message) {
    const entry = deck().variables?.[field.id];
    if (entry === undefined) return;
    const next = typeof entry === "string" ? change({ type: "color", value: entry }) : change(structuredClone(entry));
    // The variables of a locked part can always be filled in (docs/locks.md).
    try { editor.applyPatch([{ op: "replace", path: opfPathToJsonPointer(["variables", field.id]), value: typeof entry === "string" ? next.value ?? entry : next }], { source: "automation", label: message, rejectInvalid: true, locks: false }); tell(""); }
    catch (problem) { refuse(problem); drawn = undefined; }
    draw();
  }

  function fieldBody(field, read, fromFile, locked) {
    const long = field.formula?.length > 28 || field.kind === "list" || (field.kind === "text" && field.placeholder.length > 40), inputId = `${id}-in-${field.id}`;
    const formula = field.formula !== undefined, current = formula ? field.formula : field.defaultValue === undefined ? "" : valueToFieldText(field.kind, field.defaultValue);
    const input = h(doc, long ? "textarea" : "input", { id: inputId, class: "opf-automation-input", "data-key": `${field.id}:input`, "aria-label": `${field.label}: ${formula ? "formula" : "value"}`, ...(formula ? { "data-formula": "", spellcheck: "false" } : {}), ...(long ? { rows: "3" } : { type: "text" }), ...(field.kind === "number" ? { inputmode: "decimal" } : {}), ...(field.example === undefined ? {} : { placeholder: `For example ${display(field.example)}` }) });
    input.value = current.startsWith("data:") ? "" : current;
    input.readOnly = locked;
    let done = false; // Drawing again takes this field away, which makes it say "change" once more.
    const commit = () => {
      if (done || input.readOnly || input.value === current || (current.startsWith("data:") && input.value === "")) return;
      if (formula) {
        done = true;
        const next = input.value.trim();
        write(field, (entry) => { if (next) entry.formula = next; else { delete entry.formula; if (field.defaultValue !== undefined) entry.value = field.defaultValue; } return entry; }, `Changed ${field.label}`);
        return;
      }
      const parsed = fieldTextToValue(field.kind, input.value);
      if (!parsed.ok) { input.setAttribute("aria-invalid", "true"); refuse(parsed); return; }
      done = true;
      write(field, (entry) => {
        if (parsed.value === undefined) delete entry.value; else entry.value = parsed.value;
        if (field.kind !== "date") delete entry.translations;
        if (fromFile && parsed.value !== undefined) entry.keep = true;
        return entry;
      }, `Changed ${field.label}`);
    };
    input.addEventListener("change", commit);
    input.addEventListener("keydown", (event) => { if (event.key === "Enter" && !long && !event.isComposing) { event.preventDefault(); commit(); } });
    const parts = [];
    if (field.description) parts.push(h(doc, "p", { class: "opf-automation-note", text: field.description }));
    parts.push(input);
    if (formula) parts.push(h(doc, "p", { class: "opf-automation-note", text: "Worked out from the other values." }));
    if (fromFile && !formula && field.kind !== "color") {
      const keep = h(doc, "input", { type: "checkbox", "data-key": `${field.id}:keep` });
      keep.checked = deck().variables?.[field.id]?.keep === true;
      keep.disabled = locked;
      keep.addEventListener("change", () => write(field, (entry) => { if (keep.checked) entry.keep = true; else delete entry.keep; return entry; }, keep.checked ? `Kept ${field.label}` : `${field.label} follows the file`));
      parts.push(h(doc, "label", { class: "opf-automation-keep" }, keep, "Keep my value when new numbers come in"));
    }
    parts.push(places(field.uses, read));
    return parts;
  }

  function draw() {
    win.clearTimeout(timer);
    timer = undefined;
    if (destroyed) return;
    const presentation = deck(), locked = readOnly(), template = isTemplateDocument(presentation), slide = Math.min(getSlideIndex(), (presentation.slides?.length ?? 1) - 1);
    if (drawn && drawn[0] === presentation && drawn[1] === slide && drawn[2] === locked) return;
    drawn = [presentation, slide, locked];
    const read = reader(presentation), fields = listTemplateFields(presentation), made = presentation.madeFrom;
    const data = typeof made?.data === "string" ? made.data.split("/").at(-1) : "", line = made?.row && typeof made.row === "object" ? Object.entries(made.row).map(([key, value]) => `${key} ${value}`).join(", ") : made?.row === undefined ? "" : `line ${made.row}`;
    const needed = fields.filter((field) => field.status === "unfilled").length;
    source.textContent = !fields.length ? "This deck has no variables of its own." : template ? `A template. ${needed ? `${needed} ${needed === 1 ? "value is" : "values are"} still to fill in.` : "Every value has a default."}`
      : data ? `Filled from ${data}${line ? `, ${line}` : ""}.` : needed ? `${needed} ${needed === 1 ? "value is" : "values are"} still missing.` : "Every value is filled in.";
    top.hidden = locked || (!template && !fields.length);
    load.hidden = template;
    use.hidden = !template;
    use.disabled = needed > 0;
    const formatted = String(resolveVariables({ ...presentation, template: undefined, name: fields.map((field) => `{{${field.id}}}`).join("\n\n\n") }, {}, { partial: true }).presentation.name).split("\n\n\n");
    const ownRow = (field) => {
      const index = fields.indexOf(field);
      const kept = data && field.formula === undefined && presentation.variables?.[field.id]?.keep === true;
      const shown = field.defaultValue === undefined ? "" : field.kind === "image" || field.kind === "list" || field.kind === "color" ? display(field.defaultValue) : display(formatted[index]) || display(field.defaultValue);
      return row(field.id, field.label, shown, field.formula !== undefined ? (template ? "Worked out later" : "No answer") : template ? "Filled in later" : field.required ? "Needs a value" : "Empty", () => [...(kept ? [h(doc, "p", { class: "opf-automation-note", text: `Your value. ${data} does not change it.` })] : []), ...fieldBody(field, read, Boolean(data), locked)]);
    };
    const typed = fields.filter((field) => field.formula === undefined).map(ownRow), formulas = fields.filter((field) => field.formula !== undefined).map(ownRow);
    const auto = listBuiltins(presentation).filter((entry) => entry.available), used = auto.filter((entry) => entry.uses.length);
    const autoRow = (entry) => row(entry.name, entry.label, entry.scope === "deck" ? display(entry.value) : entry.kind === "image" ? "Logo" : read.onSlide(entry.name, slide), "Empty here", () => [
      h(doc, "p", { class: "opf-automation-note" }, "Write ", h(doc, "code", { text: entry.kind === "image" ? `var:${entry.name}` : `{{${entry.name}}}` }), entry.kind === "image" ? " as a picture's source to show it." : " in any text to show it."),
      ...(entry.uses.length ? [places(entry.uses, read)] : [])]);
    const more = auto.filter((entry) => !entry.uses.length);
    const focused = root.contains(doc.activeElement) ? doc.activeElement.dataset.key : undefined, scroll = list.scrollTop, moreOpen = list.querySelector("details")?.open;
    const part = (title, rows) => rows.length ? [h(doc, "h3", { class: "opf-changes-part", text: title }), h(doc, "ul", { class: "opf-automation-list", "aria-label": title }, ...rows)] : [];
    list.replaceChildren(...part("Filled in", typed), ...part("Worked out", [...formulas, ...used.map(autoRow)]));
    if (more.length) {
      const details = h(doc, "details", { class: "opf-automation-more" }, h(doc, "summary", { text: `${more.length} more you can use` }), h(doc, "ul", { class: "opf-automation-list" }, ...more.map(autoRow)));
      details.open = moreOpen === true;
      list.append(details);
    }
    list.scrollTop = scroll;
    if (focused) [...root.querySelectorAll("[data-key]")].find((node) => node.dataset.key === focused)?.focus({ preventScroll: true });
  }

  use.addEventListener("click", () => {
    try { fill.apply(); tell("This is a presentation now. Undo brings the template back."); heading.focus(); } catch (problem) { refuse(problem); }
    draw();
  });
  load.addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const chosen = file.files?.[0];
    if (!chosen) return;
    try {
      const { changed, kept, notGiven } = fill.refresh(await chosen.text());
      tell([changed.length ? `Changed: ${names(changed)}.` : "The file has the values this deck shows already.", kept.length ? `Kept as you set them: ${names(kept)}.` : "", notGiven.length ? `Not in the file: ${names(notGiven)}.` : ""].filter(Boolean).join(" "));
    } catch (problem) { refuse(problem); }
    file.value = "";
    draw();
  });
  draw();
  const later = () => { timer ??= win.setTimeout(() => {
    timer = undefined;
    // What someone is typing here stays until they are done.
    const node = doc.activeElement;
    if (root.contains(node) && node.dataset.key?.endsWith(":input") && node.value !== node.defaultValue && node.dataset.dirty) { later(); return; }
    draw();
  }, WAIT); };
  root.addEventListener("input", (event) => { if (event.target.dataset.key?.endsWith(":input")) event.target.dataset.dirty = "true"; });
  const off = editor.subscribe(later);
  return { element: root, refresh: draw, destroy() { destroyed = true; win.clearTimeout(timer); off(); root.remove(); } };
}

/** The panel as a Studio tab: `studio: { hostPanels: [automationPanel()] }`. */
export function automationPanel({ id = "automation", label = "Automation", ...options } = {}) {
  return {
    id, label,
    mount(element, editor) {
      const panel = createAutomationPanel(element, { editor: editor.session, readOnly: () => editor.readOnly, getSlideIndex: () => editor.slideIndex, goTo: (index, pointer) => editor.goTo(index, pointer.slice(1).replaceAll("/", ".")), ...options });
      const offs = ["readOnly", "slide"].map((name) => editor.on(name, () => panel.refresh()));
      return () => { for (const off of offs) off?.(); panel.destroy(); };
    },
  };
}
