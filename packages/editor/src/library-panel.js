// CE-22: the library browser. Records by kind with a picture of each (a theme as a small slide, a color scheme as swatches, a layout as its
// regions, a font scheme in its own face), a search over names, descriptions and keywords, and one click to apply one to the presentation or a
// slide as ONE undoable edit (src/library.js). `mountLibrary` fills a container, such as a library page; `createLibraryPicker` puts the same browser
// in a dialog that closes on a choice. Results are buttons in one Tab stop: arrow keys move among them. Nothing is applied without a click or
// Enter, including what a host's `suggest` proposes. Plain DOM; styles in src/styles/library.css and design-menu.css (the drawings).
import { resolveReference } from "@openpresentation/opf";
import { mergeCatalogs } from "./catalogs.js";
import { el } from "./export-dom.js";
import { applyLibraryRecord, appliesToSlide, documentSource, gallerySource, LIBRARY_KINDS, listLibrary, searchLibrary } from "./library.js";
import { faceOf, layoutThumb, recordId, swatches, themeThumb } from "./record-preview.js";
import { currentSwitchValue } from "./switches.js";

const DEFAULT_LABELS = {
  title: "Library",
  kinds: { themes: "Themes", colorSchemes: "Colors", fontSchemes: "Fonts", layouts: "Layouts", narratives: "Narratives", audiences: "Audiences", purposes: "Purposes", tones: "Tones" },
  search: "Search the library",
  source: "From",
  target: "Apply to",
  deck: "Whole presentation",
  /** `slide` is 0-based. */
  slide: (slide) => `Slide ${slide + 1}`,
  suggest: "Suggest",
  suggesting: "Finding suggestions…",
  suggested: (count) => (count === 1 ? "1 suggestion" : `${count} suggestions`),
  noSuggestions: "No suggestions. Try another search.",
  loading: "Loading…",
  retry: "Try again",
  count: (count) => (count === 1 ? "1 result" : `${count} results`),
  empty: "Nothing here yet.",
  noMatch: (query) => `Nothing matches “${query}”.`,
  applied: (name, target) => `${name} applied to ${target}.`,
  already: (name) => `${name} is already in use.`,
  shadowed: (count) => `${count === 1 ? "1 slide keeps" : `${count} slides keep`} its own.`,
  undo: "Undo",
  undone: "Undone.",
  close: "Close",
};
let ids = 0;

/** Mount the library browser in `container`. See `library-panel.d.ts` for the options and what it returns. */
export function mountLibrary(container, options = {}) {
  if (!container?.ownerDocument) throw new TypeError("A DOM container is required.");
  const { editor, suggest, onApply, onStatus } = options;
  if (typeof editor?.applyPatch !== "function" || typeof editor.subscribe !== "function") throw new TypeError("mountLibrary needs an editor session.");
  const doc = container.ownerDocument;
  const labels = { ...DEFAULT_LABELS, ...options.labels, kinds: { ...DEFAULT_LABELS.kinds, ...options.labels?.kinds } };
  const catalogsNow = () => mergeCatalogs(editor.catalogs, typeof options.catalogs === "function" ? options.catalogs() : options.catalogs);
  const sources = options.sources ?? [gallerySource(catalogsNow), documentSource()];
  const kinds = (options.kinds ?? Object.keys(LIBRARY_KINDS)).filter((kind) => Object.hasOwn(LIBRARY_KINDS, kind));
  if (!sources.length || !kinds.length) throw new TypeError("A library needs at least one source and one kind.");
  const id = `opf-library-${++ids}`;
  const slideNow = () => Math.min(Math.max(0, options.getSlideIndex?.() ?? 0), Math.max(0, editor.presentation.slides.length - 1));

  let kind = kinds.includes(options.kind) ? options.kind : kinds[0];
  let source = sources[0];
  let records = [];
  let proposed;
  let readOnly = Boolean(options.readOnly);
  let applying = false;
  let destroyed = false;
  let loading;
  let asking;

  const button = (text, props = {}) => el(doc, "button", { type: "button", text, ...props });
  const field = (label, control) => el(doc, "label", { class: "opf-library-field" }, el(doc, "span", { text: label }), control);
  const kindButtons = new Map(kinds.map((value) => [value, button(labels.kinds[value], { "data-kind": value })]));
  const nav = el(doc, "div", { class: "opf-library-kinds", role: "group", "aria-label": labels.title }, ...kindButtons.values());
  nav.hidden = kinds.length < 2;
  const search = el(doc, "input", { type: "search", class: "opf-library-search", placeholder: labels.search, "aria-label": labels.search, autocomplete: "off", spellcheck: "false" });
  const suggestButton = button(labels.suggest);
  suggestButton.hidden = !suggest;
  const sourceSelect = el(doc, "select", {}, ...sources.map((entry) => el(doc, "option", { value: entry.id, text: entry.label })));
  const sourceField = field(labels.source, sourceSelect);
  sourceField.hidden = sources.length < 2;
  const deckOption = el(doc, "option", { value: "deck", text: labels.deck });
  const slideOption = el(doc, "option", { value: "slide" });
  const targetSelect = el(doc, "select", {}, deckOption, slideOption);
  const targetField = field(labels.target, targetSelect);
  const count = el(doc, "p", { class: "opf-library-count", id: `${id}-count`, role: "status" });
  const retry = button(labels.retry);
  retry.hidden = true;
  const results = el(doc, "div", { class: "opf-library-results", role: "group", "aria-describedby": `${id}-count` });
  const note = el(doc, "span", { role: "status" });
  const undo = button(labels.undo);
  const foot = el(doc, "div", { class: "opf-library-foot" }, note, undo);
  const root = el(doc, "div", { class: "opf-library" }, nav, el(doc, "div", { class: "opf-library-bar" }, search, suggestButton, sourceField, targetField), count, retry, results, foot);
  container.append(root);

  const cards = () => [...results.children];
  const slideTarget = () => kind === "layouts" || (appliesToSlide(kind) && targetSelect.value === "slide");

  function say(message, undoable = false) {
    note.textContent = message;
    undo.hidden = !undoable;
    foot.hidden = !message;
    if (message) onStatus?.(message);
  }

  // The scheme a theme names, from the catalog the theme came from.
  function schemeOf(record, field, schemes) {
    const reference = recordId(record.record[field]);
    if (typeof reference !== "string") return undefined;
    if (record.catalog?.[schemes]?.[reference]) return record.catalog[schemes][reference];
    const group = record.reference?.includes(":") ? record.reference.split(":")[0] : undefined;
    return resolveReference(editor.presentation, schemes, reference, { catalogs: catalogsNow(), ...(group ? { group } : {}) })?.record;
  }

  function preview(record) {
    const given = options.preview?.(record);
    if (typeof given === "string") return el(doc, "img", { class: "opf-library-image", src: given, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
    if (given) return given;
    if (kind === "themes") return themeThumb(doc, record.record, schemeOf(record, "colorScheme", "colorSchemes"));
    if (kind === "layouts") return layoutThumb(doc, record.record);
    if (kind === "colorSchemes") return swatches(doc, record.record);
    if (kind !== "fontSchemes" || typeof record.record.major !== "string") return null;
    const sample = el(doc, "span", { class: "opf-library-type", "aria-hidden": "true" }, el(doc, "span", { text: "Ag" }), el(doc, "span", { text: [...new Set([record.record.major, record.record.minor])].filter(Boolean).join(" · ") }));
    sample.firstChild.style.fontFamily = faceOf(record.record.major);
    sample.lastChild.style.fontFamily = faceOf(record.record.minor ?? record.record.major);
    return sample;
  }

  function inUse(record) {
    const catalogs = catalogsNow();
    const value = currentSwitchValue(editor.presentation, LIBRARY_KINDS[kind], { catalogs, ...(slideTarget() ? { slideIndex: slideNow() } : {}) }).value;
    return [value].flat().map(recordId).some((reference) => {
      if (typeof reference !== "string") return false;
      if (record.reference !== undefined) return record.reference === reference;
      const found = resolveReference(editor.presentation, kind, reference, { catalogs });
      return found?.id === record.id && found.source === record.catalog.source;
    });
  }

  function card(record) {
    const node = button("", { class: "opf-library-card", "data-kind": kind, "data-key": record.key, "aria-pressed": "false", tabindex: "-1" });
    const picture = preview(record);
    if (picture) node.append(picture);
    node.append(el(doc, "strong", { text: record.label }));
    if (record.description) node.append(el(doc, "small", { text: record.description }));
    node.addEventListener("click", () => choose(record));
    return node;
  }

  function mark() {
    for (const [value, node] of kindButtons) node.setAttribute("aria-pressed", String(value === kind));
    const hasSlides = editor.presentation.slides.length > 0;
    targetField.hidden = !appliesToSlide(kind) || !hasSlides;
    deckOption.disabled = kind === "layouts";
    slideOption.textContent = labels.slide(slideNow());
    if (kind === "layouts") targetSelect.value = "slide";
    const byKey = new Map(records.map((record) => [record.key, record]));
    for (const node of cards()) {
      node.setAttribute("aria-pressed", String(inUse(byKey.get(node.dataset.key))));
      node.disabled = readOnly || (kind === "layouts" && !hasSlides);
    }
    rove();
  }

  // One result is in the Tab order: the focused one, else the one in use, else the first.
  function rove(to) {
    const list = cards();
    const keep = to ?? list.find((node) => node === doc.activeElement) ?? list.find((node) => node.getAttribute("aria-pressed") === "true") ?? list[0];
    for (const node of list) node.tabIndex = node === keep ? 0 : -1;
  }

  function paint() {
    const query = search.value.trim();
    const list = proposed ?? (query ? searchLibrary(records, query) : records);
    results.setAttribute("aria-label", labels.kinds[kind]);
    results.dataset.kind = kind;
    results.replaceChildren(...list.map(card));
    results.scrollTop = 0;
    count.textContent = proposed ? (list.length ? labels.suggested(list.length) : labels.noSuggestions) : list.length ? labels.count(list.length) : query ? labels.noMatch(query) : labels.empty;
    mark();
  }

  // Read the open kind from the open source. A slower answer for something no longer shown is dropped.
  async function load() {
    loading?.abort();
    asking?.abort();
    const mine = (loading = new AbortController());
    proposed = undefined;
    records = [];
    results.replaceChildren();
    retry.hidden = true;
    count.textContent = labels.loading;
    results.setAttribute("aria-busy", "true");
    mark();
    try {
      const found = await listLibrary(editor.presentation, source, kind);
      if (mine.signal.aborted) return;
      records = found;
      paint();
    } catch (error) {
      if (mine.signal.aborted) return;
      count.textContent = error?.message ?? String(error);
      retry.hidden = false;
    }
    results.removeAttribute("aria-busy");
  }

  function choose(record) {
    if (destroyed || readOnly) return;
    // Applying the record in use again would reset the colors and fonts chosen on top of a theme.
    if (inUse(record)) {
      say(labels.already(record.label));
      onApply?.({ record, changed: false });
      return;
    }
    const slideIndex = slideTarget() ? slideNow() : undefined;
    let change;
    applying = true;
    try {
      change = applyLibraryRecord(editor, record, { catalogs: catalogsNow(), slideIndex });
    } catch (error) {
      say(error?.message ?? String(error));
      return;
    } finally {
      applying = false;
      mark();
    }
    const kept = change.shadowed?.length ? ` ${labels.shadowed(change.shadowed.length)}` : "";
    say(change.changed ? labels.applied(record.label, slideIndex === undefined ? labels.deck.toLowerCase() : labels.slide(slideIndex).toLowerCase()) + kept : labels.already(record.label), change.changed);
    onApply?.({ record, changed: change.changed, change });
  }

  async function ask() {
    asking?.abort();
    const mine = (asking = new AbortController());
    count.textContent = labels.suggesting;
    suggestButton.disabled = true;
    try {
      const answer = await suggest({ kind, query: search.value.trim(), records, presentation: editor.presentation, slideIndex: slideTarget() ? slideNow() : undefined, signal: mine.signal });
      if (mine.signal.aborted) return;
      // Only records this library lists: a suggestion names one by its key or its id.
      const named = [answer ?? []].flat().map((entry) => records.find((record) => record.key === entry) ?? records.find((record) => record.id === entry));
      proposed = [...new Set(named.filter(Boolean))];
      paint();
    } catch (error) {
      if (!mine.signal.aborted) count.textContent = error?.message ?? String(error);
    } finally {
      if (asking === mine) suggestButton.disabled = false;
    }
  }

  function open(next) {
    if (!kindButtons.has(next) || next === kind) return;
    if (kind === "layouts") targetSelect.value = "deck";
    kind = next;
    load();
  }

  nav.addEventListener("click", (event) => open(event.target.closest?.("[data-kind]")?.dataset.kind));
  search.addEventListener("input", () => {
    asking?.abort();
    suggestButton.disabled = false;
    proposed = undefined;
    if (!results.hasAttribute("aria-busy") && retry.hidden) paint();
  });
  search.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      cards().find((node) => node.tabIndex === 0)?.focus();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (search.value.trim() && results.childElementCount === 1) results.firstElementChild.click();
    }
  });
  results.addEventListener("keydown", (event) => {
    const list = cards();
    const at = list.indexOf(doc.activeElement);
    if (at < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    const columns = Math.max(1, list.filter((node) => node.offsetTop === list[0].offsetTop).length);
    const forward = doc.defaultView.getComputedStyle(results).direction === "rtl" ? -1 : 1;
    const to = { ArrowRight: at + forward, ArrowLeft: at - forward, ArrowDown: at + columns, ArrowUp: at - columns, Home: 0, End: list.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    if (event.key === "ArrowUp" && to < 0) search.focus();
    else if (list[to]) {
      rove(list[to]);
      list[to].focus();
    }
  });
  sourceSelect.addEventListener("change", () => {
    source = sources.find((entry) => entry.id === sourceSelect.value) ?? source;
    load();
  });
  targetSelect.addEventListener("change", mark);
  suggestButton.addEventListener("click", ask);
  retry.addEventListener("click", load);
  undo.addEventListener("click", () => {
    applying = true;
    editor.undo();
    applying = false;
    say(labels.undone);
    mark();
    cards().find((node) => node.tabIndex === 0)?.focus();
  });
  // Undo here takes back the library's own edit: any later change to the document retires it.
  const unsubscribe = editor.subscribe(() => {
    if (applying) return;
    undo.hidden = true;
    if (source.embedded) load();
    else mark();
  });
  say("");
  const ready = load();

  return {
    element: root,
    ready,
    focus: () => search.focus(),
    open(next, { query = "" } = {}) {
      const same = next === undefined || next === kind;
      search.value = query;
      proposed = undefined;
      say("");
      if (same) paint();
      else open(next);
    },
    refresh: load,
    setReadOnly(value) {
      readOnly = Boolean(value);
      mark();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      loading?.abort();
      asking?.abort();
      unsubscribe();
      root.remove();
    },
  };
}

/** The library browser in a dialog that closes when a record is chosen. See `library-panel.d.ts`. */
export function createLibraryPicker(container, options = {}) {
  if (!container?.ownerDocument) throw new TypeError("A DOM container is required.");
  const doc = container.ownerDocument;
  const labels = { ...DEFAULT_LABELS, ...options.labels };
  const close = el(doc, "button", { type: "button", text: labels.close });
  const dialog = el(doc, "dialog", { class: "opf-library-dialog", "aria-label": labels.title }, el(doc, "div", { class: "opf-library-head" }, el(doc, "h2", { text: labels.title }), close));
  container.append(dialog);
  const library = mountLibrary(dialog, {
    ...options,
    onApply(result) {
      dialog.close();
      options.onApply?.(result);
    },
  });
  close.addEventListener("click", () => dialog.close());
  // A click on the backdrop lands on the dialog itself.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  return {
    element: dialog,
    library,
    open(kind, given) {
      library.open(kind, given);
      if (!dialog.open) dialog.showModal();
      library.focus();
    },
    close: () => dialog.close(),
    destroy() {
      dialog.close();
      library.destroy();
      dialog.remove();
    },
  };
}
