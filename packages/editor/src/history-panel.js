// CE-27: the History panel: every step of this session, newest first, with a click that goes back (or forward) to it, and the versions a host has
// saved, each to compare with the open deck or to bring back. Mount it in any element, or in the Studio with `historyPanel()`.
import { applyJsonPatch } from "./index.js";
import { changesSummary, deckChanges, describeChange } from "./changes.js";
import { createChangesPanel } from "./changes-panel.js";
import { el as h, icon } from "./export-dom.js";
import { panelLabel } from "./panel.js";

/** How many steps the list shows; undo goes further back. */
const STEPS = 100;
let counter = 0;

/** One step in words: the name the command gave it, else what it changed. */
function stepLabel(entry, before, after) {
  const named = entry.meta?.label;
  if (typeof named === "string" && named.trim()) return named.trim();
  if (entry.meta?.replaceDocument) return "Replaced the deck";
  const changes = deckChanges(before, after), needed = new Set(changes.flatMap((change) => change.needs)), own = changes.filter((change) => !needed.has(change.id));
  return own.length === 1 ? describeChange(own[0]).label : own.length ? changesSummary(changes).replace(/\.$/u, "") : "Small change";
}

/**
 * Mount the panel in `container`. Options: `editor` (a session; required), `versions` (`{ list(), load(id), save?(title) }`, the versions the host
 * keeps), `goToSlide(index)` for a click on a change of a comparison, and `locale` for the times. Returns `{ element, refresh(), destroy() }`.
 */
export function createHistoryPanel(container, { editor, versions, goToSlide, locale } = {}) {
  if (typeof editor?.exportHistory !== "function") throw new TypeError("createHistoryPanel needs an editor session.");
  if (versions !== undefined && (typeof versions?.list !== "function" || typeof versions.load !== "function")) throw new TypeError("versions needs list() and load(id).");
  const doc = container.ownerDocument, id = `opf-history-${++counter}`, opened = editor.snapshot().presentation;
  const heading = h(doc, "h2", { class: "opf-changes-title", id: `${id}-title`, tabindex: "-1", text: "History" });
  const error = h(doc, "p", { class: "opf-changes-error", role: "alert" });
  const list = h(doc, "div", { class: "opf-changes-list" });
  const live = h(doc, "p", { class: "opf-changes-live", role: "status" });
  const main = h(doc, "section", { class: "opf-changes opf-history", "aria-labelledby": heading.id, "data-opf-component": "history-panel" }, heading, error, list, live);
  const compared = h(doc, "div", { class: "opf-history-compare" });
  const root = h(doc, "div", { class: "opf-history-root" }, main, compared);
  compared.hidden = true;
  container.append(root);
  /** The words and the time of the steps made so far, by their place in the undo stack. */
  let steps = [], saved = [], comparison = null, destroyed = false, moving = false, asked = 0;

  const time = (at) => new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(at);
  const day = (at) => { const date = new Date(at); return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date); };
  const button = (label, name, action) => {
    const node = h(doc, "button", { type: "button", class: "opf-changes-button", "aria-label": name, text: label });
    node.addEventListener("click", action);
    return node;
  };
  const fail = (problem) => { if (!destroyed) error.textContent = problem?.message || "This did not work."; };

  /** Words for the steps that have none yet, walking back from the open deck. */
  function describe(history) {
    const depth = history.undo.length, first = Math.max(0, depth - STEPS);
    let after = editor.snapshot().presentation;
    for (let at = depth - 1; at >= first && !steps[at]; at -= 1) {
      let before = after;
      try { before = applyJsonPatch(after, history.undo[at].inversePatches); } catch { break; }
      steps[at] = { label: stepLabel(history.undo[at], before, after) };
      after = before;
    }
    let ahead = editor.snapshot().presentation;
    for (let at = depth; at < depth + history.redo.length; at += 1) {
      const entry = history.redo[history.redo.length - 1 - (at - depth)];
      if (steps[at]) { if (steps[at + 1] || at + 1 === depth + history.redo.length) continue; }
      let next = ahead;
      try { next = applyJsonPatch(ahead, entry.patches); } catch { break; }
      steps[at] ??= { label: stepLabel(entry, ahead, next) };
      ahead = next;
    }
  }
  /** Go to the state after `count` steps. */
  function goTo(count) {
    error.textContent = "";
    moving = true;
    try {
      const depth = () => editor.snapshot().undoDepth;
      while (depth() > count && editor.undo({ source: "history" }));
      while (depth() < count && editor.redo({ source: "history" }));
      live.textContent = count === 0 ? "Back to the deck as it was opened." : `Now at: ${steps[count - 1]?.label ?? `step ${count}`}.`;
    } catch (problem) { fail(problem); } finally { moving = false; }
    draw();
    list.querySelector('[aria-current="step"]')?.focus();
  }
  function step(count, label, at, depth) {
    const node = h(doc, "button", { type: "button", class: "opf-history-step", "aria-current": count === depth ? "step" : undefined, "data-undone": count > depth ? "true" : undefined },
      h(doc, "span", { class: "opf-changes-label", text: label }),
      h(doc, "span", { class: "opf-changes-status" }, count === depth ? icon(doc, "Check", 13) : null, count === depth ? "Now" : count > depth ? "Undone" : at ? time(at) : ""));
    node.addEventListener("click", () => goTo(count));
    return h(doc, "li", {}, node);
  }
  function compare(before, title) {
    comparison?.destroy();
    compared.replaceChildren(button("Back to history", "Back to history", () => { closeComparison(); heading.focus(); }));
    comparison = createChangesPanel(compared, { editor, goToSlide });
    comparison.showComparison({ before, title });
    main.hidden = true;
    compared.hidden = false;
    compared.querySelector("button").focus();
  }
  function closeComparison() {
    comparison?.destroy();
    comparison = null;
    compared.replaceChildren();
    compared.hidden = true;
    main.hidden = false;
  }
  async function withVersion(version, run) {
    error.textContent = "";
    try { const document = await versions.load(version.id); if (!destroyed) run(document); } catch (problem) { fail(problem); }
  }
  function savedRow(version) {
    const title = version.title || day(version.savedAt) || "Saved version", about = [version.title ? day(version.savedAt) : "", version.author].filter(Boolean).join(", ");
    return h(doc, "li", { class: "opf-changes-row" }, h(doc, "span", { class: "opf-changes-label", text: title }), about ? h(doc, "span", { class: "opf-changes-status", text: about }) : null,
      h(doc, "div", { class: "opf-changes-actions" },
        button("Compare", `Compare with ${title}`, () => withVersion(version, (document) => compare(document, `Since ${title}`))),
        button("Bring back", `Bring back ${title}`, () => withVersion(version, (document) => {
          editor.replaceDocument(document, { source: "history", label: `Brought back ${title}`, rejectInvalid: true });
          live.textContent = `Brought back ${title}. Undo returns to the deck you had.`;
        }))));
  }
  function draw() {
    if (destroyed) return;
    let { undoDepth: depth, redoDepth } = editor.snapshot();
    const unnamed = () => { for (let at = Math.max(0, depth - STEPS); at < depth + redoDepth; at += 1) if (!steps[at]) return true; return false; };
    steps.length = Math.min(steps.length, depth + redoDepth);
    if (unnamed()) {
      describe(editor.exportHistory());
      // Steps of which someone else's edits left nothing are gone from the exported history.
      ({ undoDepth: depth, redoDepth } = editor.snapshot());
      steps.length = Math.min(steps.length, depth + redoDepth);
    }
    const total = depth + redoDepth, first = Math.max(0, depth - STEPS);
    const rows = [];
    for (let count = total; count > first; count -= 1) rows.push(step(count, steps[count - 1]?.label ?? "Edit", steps[count - 1]?.at, depth));
    if (first === 0) rows.push(step(0, "Opened the deck", undefined, depth));
    const session = panelLabel(doc, "This session", { id: `${id}-session`, class: "opf-changes-group" }), nodes = [h(doc, "div", {}, session, h(doc, "ul", { "aria-labelledby": session.id }, ...rows))];
    if (depth && editor.snapshot().presentation !== opened) nodes[0].append(h(doc, "div", { class: "opf-history-foot" }, button("What changed", "What changed since the deck was opened", () => compare(opened, "Since the deck was opened"))));
    if (versions) {
      const label = panelLabel(doc, "Saved versions", { id: `${id}-saved`, class: "opf-changes-group" });
      nodes.push(h(doc, "div", {}, label, saved.length ? h(doc, "ul", { "aria-labelledby": label.id }, ...saved.map(savedRow)) : h(doc, "p", { class: "opf-changes-summary", text: "None yet." }),
        typeof versions.save === "function" ? h(doc, "div", { class: "opf-history-foot" }, button("Save a version", "Save a version", async () => {
          error.textContent = "";
          try { await versions.save(editor.presentation); live.textContent = "Saved a version."; await refresh(); } catch (problem) { fail(problem); }
        })) : null));
    }
    const focused = list.contains(doc.activeElement) ? doc.activeElement.getAttribute("aria-label") : null, scroll = list.scrollTop;
    list.replaceChildren(...nodes);
    list.scrollTop = scroll;
    if (focused) [...list.querySelectorAll("button")].find((node) => node.getAttribute("aria-label") === focused)?.focus({ preventScroll: true });
  }
  /** Ask the host for its versions again, and draw. */
  async function refresh() {
    const turn = ++asked;
    draw();
    if (!versions) return;
    try { const found = await versions.list(); if (destroyed || turn !== asked) return; saved = Array.isArray(found) ? found : []; draw(); } catch (problem) { fail(problem); }
  }
  const off = editor.subscribe((event) => {
    const { presentation, undoDepth, redoDepth } = event.snapshot;
    if (event.type === "patch") {
      // Someone else's edit is no step of this session.
      if (event.meta?.origin === "remote") return;
      steps.length = Math.min(steps.length, undoDepth - 1);
      steps[undoDepth - 1] = { label: stepLabel(event, applyJsonPatch(presentation, event.inversePatches), presentation), at: Date.now() };
    } else if (event.type === "restore") steps = [];
    // Steps with nothing left to take back were passed over, so the words no longer line up.
    else if (event.type === "undo" || event.type === "redo") { if (undoDepth + redoDepth !== steps.length) steps = []; }
    else return;
    if (!moving) draw();
  });
  void refresh();
  return { element: root, refresh, destroy() { destroyed = true; off(); comparison?.destroy(); root.remove(); } };
}

/** The panel as a Studio tab: `studio: { hostPanels: [historyPanel({ versions })] }`. */
export function historyPanel({ id = "history", label = "History", ...options } = {}) {
  return { id, label, mount(element, editor) { const panel = createHistoryPanel(element, { editor: editor.session, goToSlide: (index) => editor.goTo(index), ...options }); return () => panel.destroy(); } };
}
