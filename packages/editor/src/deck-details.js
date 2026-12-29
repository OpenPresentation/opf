// CE-24: who a deck is for, who presents it and whose brand it carries, as three plain sections over the schema form (object-form.js).
import { prepareImageAsset, readImageFile } from "./assets.js";
import { createObjectForm } from "./object-form.js";
import { listSwitchOptions } from "./switches.js";

const SECTIONS = [
  { key: "audience", title: "Audience", one: "audience", empty: "Who is this deck for?", first: ["name", "seniority", "technicalFluency", "decisionPower", "attentionBudgetMinutes"], labels: { attentionBudgetMinutes: "Minutes they will give you", decisionPower: "What they decide", technicalFluency: "Technical knowledge" } },
  { key: "speaker", title: "Speakers", one: "speaker", empty: "Who presents it?", first: ["name", "role", "email", "photo"], labels: { role: "Job title" }, picture: "photo" },
  { key: "organization", title: "Brand", one: "organization", empty: "Whose brand does it carry?", first: ["name", "logo", "tagline", "domain"], labels: { domain: "Website", legalName: "Legal name" }, picture: "logo" },
];

/** Mount the sections. `catalogs` adds the audiences they hold to the choices. Returns `{ element, refresh(), destroy() }`. */
export function createDeckDetails(container, { session, catalogs, maxImageBytes, onStatus, sections = SECTIONS.map((section) => section.key) } = {}) {
  const doc = container.ownerDocument, element = doc.createElement("div"), forms = new Set();
  const el = (tag, className, text) => { const node = doc.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
  element.className = "opf-details";
  container.append(element);
  let shape = "", destroyed = false;
  const listOf = (key) => { const value = session.presentation[key]; return value === undefined ? [] : Array.isArray(value) ? value : [value]; };
  const pathOf = (key, index) => Array.isArray(session.presentation[key]) ? `/${key}/${index}` : `/${key}`;
  const say = (message) => onStatus?.(message);

  function store(key, items, label) {
    // One is written on its own and several as a list, as an author would; a list stays a list.
    const before = session.presentation[key], value = !items.length ? undefined : Array.isArray(before) || items.length > 1 ? items : items[0];
    try { session.applyPatch([value === undefined ? { op: "remove", path: `/${key}` } : { op: before === undefined ? "add" : "replace", path: `/${key}`, value }], { source: "form", label, rejectInvalid: true }); draw(); return true; }
    catch (error) { say(error.message); return false; }
  }
  function button(text, label, run) {
    const node = el("button", "opf-form-button", text);
    node.type = "button";
    if (label !== text) node.setAttribute("aria-label", label);
    node.addEventListener("click", run);
    return node;
  }
  function freeId(items, word) {
    const taken = new Set(items.map((item) => item.id));
    let number = items.length + 1;
    while (taken.has(`${word}-${number}`)) number += 1;
    return `${word}-${number}`;
  }
  const audiences = () => listSwitchOptions(session.presentation, "audiences", { catalogs: catalogs ?? session.catalogs });

  /** An audience written as a word: one of the known ones, or the person's own words, until it needs more than that. */
  function word(section, item, index) {
    const row = el("div", "opf-form-field"), id = `opf-details-${section.key}-${index}`, caption = el("label", "opf-form-label", "Who"), input = el("input"), list = el("datalist");
    const known = audiences(), match = known.find((option) => option.id === item);
    caption.htmlFor = input.id = id;
    list.id = `${id}-list`;
    input.setAttribute("list", list.id);
    input.value = match?.label ?? item;
    input.dataset.path = pathOf(section.key, index);
    for (const option of known) list.append(Object.assign(el("option"), { value: option.label ?? option.id }));
    input.addEventListener("change", () => {
      const typed = input.value.trim(), items = listOf(section.key).slice(), chosen = known.find((option) => (option.label ?? option.id).toLowerCase() === typed.toLowerCase());
      if (!typed) { input.value = match?.label ?? item; return; }
      items[index] = chosen?.id ?? typed;
      store(section.key, items, "Changed the audience");
    });
    row.append(caption, input, list);
    if (match?.description) row.append(el("p", "opf-form-note", match.description));
    row.append(button("Add details", `Add details to ${match?.label ?? item}`, () => { const items = listOf(section.key).slice(); items[index] = match ? { id: item } : { name: item }; store(section.key, items, "Added details to the audience"); }));
    return row;
  }
  /** Upload the picture of a speaker or the logo of a brand into the deck. */
  function picture(section, index) {
    const input = el("input"), label = section.picture === "logo" ? "Upload logo" : "Upload photo";
    input.type = "file";
    input.accept = "image/*";
    input.hidden = true;
    input.addEventListener("change", async () => {
      const file = input.files?.[0], before = listOf(section.key)[index];
      input.value = "";
      if (!file) return;
      try {
        const image = await readImageFile(file, { maxBytes: maxImageBytes });
        if (destroyed || listOf(section.key)[index]?.id !== before?.id) return;
        const asset = prepareImageAsset(session.presentation, image, { alt: before?.name }), path = `${pathOf(section.key, index)}/${section.picture}`;
        session.applyPatch([...asset.patches, { op: before?.[section.picture] === undefined ? "add" : "replace", path, value: asset.reference }], { source: "form", label, rejectInvalid: true });
        draw();
      } catch (error) { say(error.message); }
    });
    const wrap = el("div", "opf-form-upload");
    wrap.append(button(label, label, () => input.click()), input);
    return wrap;
  }

  function draw() {
    if (destroyed) return;
    for (const form of forms) form.destroy();
    forms.clear();
    const focused = element.contains(doc.activeElement) ? doc.activeElement.dataset.path ?? doc.activeElement.getAttribute("aria-label") : undefined;
    element.replaceChildren(...SECTIONS.filter((section) => sections.includes(section.key)).map((section) => {
      const items = listOf(section.key), host = el("section", "opf-details-section");
      host.setAttribute("aria-label", section.title);
      host.append(el("h3", "opf-details-title", section.title));
      if (!items.length) host.append(el("p", "opf-form-note", section.empty));
      items.forEach((item, index) => {
        const card = el("div", "opf-details-card"), name = typeof item === "string" ? item : item.name ?? item.id ?? section.one;
        if (typeof item === "string") card.append(word(section, item, index));
        else {
          forms.add(createObjectForm(card, { session, path: pathOf(section.key, index), first: section.first, labels: section.labels, onError: say }));
          if (section.picture) card.append(picture(section, index));
        }
        card.append(button("Remove", `Remove ${name}`, () => store(section.key, listOf(section.key).filter((_, at) => at !== index), `Removed ${name}`)));
        host.append(card);
      });
      host.append(button(items.length ? `Add another ${section.one}` : `Add ${/^[aeiou]/.test(section.one) ? "an" : "a"} ${section.one}`, `Add ${section.one}`, () => {
        const next = section.key === "audience" ? "Everyone" : { id: freeId(items.filter((item) => typeof item === "object"), section.one), name: section.key === "speaker" ? "New speaker" : "New organization" };
        if (!store(section.key, [...listOf(section.key), next], `Added ${section.one}`)) return;
        const field = element.querySelector(`[data-path="${pathOf(section.key, items.length)}${typeof next === "string" ? "" : "/name"}"]`);
        field?.focus();
        field?.select?.();
      }));
      return host;
    }));
    shape = signature();
    if (focused) [...element.querySelectorAll("[data-path], button")].find((node) => (node.dataset.path ?? node.getAttribute("aria-label")) === focused)?.focus({ preventScroll: true });
  }
  /** The forms follow their own fields; the sections are drawn again when what they list changed. */
  const signature = () => JSON.stringify(SECTIONS.map(({ key }) => [Array.isArray(session.presentation[key]), ...listOf(key).map((item) => typeof item === "string" ? item : { id: item.id })]));
  const off = session.subscribe(() => { if (!destroyed && signature() !== shape) draw(); });
  draw();
  return { element, refresh: draw, destroy() { destroyed = true; off?.(); for (const form of forms) form.destroy(); element.remove(); } };
}

/** The sections as a Studio tab: `studio: { hostPanels: [deckDetailsPanel()] }`. */
export function deckDetailsPanel({ id = "deck-details", label = "Deck", ...options } = {}) {
  return { id, label, mount(element, editor) { const details = createDeckDetails(element, { session: editor.session, ...options }); return () => details.destroy(); } };
}
