// The Changes panel: one list for suggested changes (accept and reject), for the comparison of two versions (read only), and for bringing in
// another person's version (choose where both changed the same thing). The model is `./changes.js`; this draws it. Mount it in any element, for
// example a Studio panel. Styles in src/styles/changes.css (classes `opf-changes-*`).
import { el as h, icon } from "./export-dom.js";
import { changesSummary, deckChanges, describeChange, suggestedDeck } from "./changes.js";
import { panelLabel } from "./panel.js";
import { slideTitle } from "./rich-text.js";

const STATUS = { accepted: "Accepted", rejected: "Rejected", outdated: "The deck has changed here since" };
let counter = 0;

/**
 * Mount the panel in `container`. Options: `editor` (a session; required), `goToSlide(index, change)` (a click on a change shows its slide) and
 * `onDone({ kind })` (the person finished: `kind` is `proposal` when nothing is left to decide, `merge` when the versions were merged).
 */
export function createChangesPanel(container, { editor, goToSlide, onDone } = {}) {
  if (typeof editor?.applyPatch !== "function") throw new TypeError("createChangesPanel needs an editor session.");
  const doc = container.ownerDocument, id = `opf-changes-${++counter}`;
  const heading = h(doc, "h2", { class: "opf-changes-title", id: `${id}-title`, tabindex: "-1" });
  const summary = h(doc, "p", { class: "opf-changes-summary" });
  const list = h(doc, "div", { class: "opf-changes-list" });
  const error = h(doc, "p", { class: "opf-changes-error", role: "alert" });
  const live = h(doc, "p", { class: "opf-changes-live", role: "status" });
  const foot = h(doc, "div", { class: "opf-changes-foot" });
  const root = h(doc, "section", { class: "opf-changes", "aria-labelledby": heading.id, "data-opf-component": "changes-panel" }, heading, summary, error, list, foot, live);
  container.append(root);
  let view = null, stop = () => {}, choices = {};

  const button = (label, action, { primary = false, name, pressed } = {}) => {
    const node = h(doc, "button", { type: "button", class: `opf-changes-button${primary ? " opf-changes-primary" : ""}`, "aria-label": name, "aria-pressed": pressed === undefined ? undefined : String(pressed), text: label });
    node.addEventListener("click", action);
    return node;
  };
  const run = (action, said) => {
    error.textContent = "";
    try { action(); if (said) live.textContent = said; } catch (problem) { error.textContent = problem.code === "invalid-opf-edit" ? "This would leave the deck with an error, so nothing was changed." : problem.message; }
  };

  const places = () => new Map((editor.snapshot().presentation.slides ?? []).map((slide, index) => [slide.id, index]));
  /** The before and after of a change: struck out and new, as text, never by color alone. */
  const texts = ({ before, after }) => [
    before && before !== after ? h(doc, "del", { class: "opf-changes-before", text: before }) : null,
    after ? h(doc, "ins", { class: "opf-changes-after", text: after }) : null,
  ];
  const row = (change, { label, before, after }, extra = [], attributes = {}) => {
    const at = change.slide === undefined ? undefined : places().get(change.slide);
    const name = h(doc, "span", { class: "opf-changes-label", text: label });
    const head = at !== undefined && goToSlide ? h(doc, "button", { type: "button", class: "opf-changes-go", title: "Show this slide" }, name) : name;
    if (head !== name) head.addEventListener("click", () => goToSlide(at, change));
    return h(doc, "li", { class: "opf-changes-row", "data-change": change.id, ...attributes }, head, ...texts({ before, after }), ...extra);
  };
  /** Rows under one heading for each slide, in deck order, with the deck's own settings first. */
  const grouped = (entries, build) => {
    const where = places(), slides = editor.snapshot().presentation.slides ?? [], groups = new Map();
    for (const entry of entries) {
      const key = entry.slide ?? "";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(entry);
    }
    const order = [...groups].sort(([a], [b]) => (a === "" ? -1 : where.get(a) ?? 1e9) - (b === "" ? -1 : where.get(b) ?? 1e9));
    return order.map(([key, items], index) => {
      const at = where.get(key), title = items.find((item) => item.title)?.title;
      const text = key === "" ? "Whole deck" : at === undefined ? (items.some((item) => item.type === "removed") ? "Removed slide" : "New slide") : [`Slide ${at + 1}`, slideTitle(slides[at]) || title].filter(Boolean).join(" · ");
      const label = panelLabel(doc, text, { id: `${id}-group-${index}`, class: "opf-changes-group" });
      return h(doc, "div", {}, label, h(doc, "ul", { "aria-labelledby": label.id }, ...items.map(build)));
    });
  };

  // Files and data come with the change that uses them, so they are not decisions of their own.
  const decisions = (changes) => {
    const needed = new Set(changes.flatMap((change) => change.needs));
    return changes.filter((change) => !needed.has(change.id));
  };

  const draw = {
    proposal({ proposal }) {
      const changes = decisions(proposal.changes), pending = changes.filter((change) => change.status === "pending");
      heading.textContent = proposal.title ?? "Suggested changes";
      summary.textContent = [proposal.author ? `From ${proposal.author}.` : "", changesSummary(proposal.changes)].filter(Boolean).join(" ");
      list.replaceChildren(...grouped(changes, (change) => {
        const { label } = change.description;
        const actions = change.status === "pending"
          ? [button("Accept", () => decide(() => proposal.accept(change.id), `Accepted: ${label}`), { name: `Accept: ${label}` }), button("Reject", () => decide(() => proposal.reject(change.id), `Rejected: ${label}`), { name: `Reject: ${label}` })]
          : [h(doc, "span", { class: "opf-changes-status" }, change.status === "accepted" ? icon(doc, "Check", 13) : null, STATUS[change.status]), change.status === "rejected" ? button("Take back", () => decide(() => proposal.restore(change.id), `Not rejected any more: ${label}`), { name: `Take back the rejection: ${label}` }) : null];
        return row(change, change.description, [h(doc, "div", { class: "opf-changes-actions" }, ...actions)], { "data-status": change.status });
      }));
      foot.replaceChildren(...(pending.length ? [
        button(`Accept all ${pending.length}`, () => decide(() => proposal.acceptAll(), "Accepted all suggested changes. Undo takes them back in one step."), { primary: true }),
        button("Reject all", () => decide(() => proposal.rejectAll(), "Rejected the rest.")),
      ] : [h(doc, "span", { class: "opf-changes-status", text: "Nothing left to decide." })]));
    },
    comparison({ changes, title }) {
      heading.textContent = title ?? "What changed";
      summary.textContent = changesSummary(changes);
      list.replaceChildren(...grouped(decisions(changes), (change) => row(change, describeChange(change))));
      foot.replaceChildren();
    },
    merge({ merge, title }) {
      heading.textContent = title ?? "Merge versions";
      summary.textContent = merge.summary;
      const left = merge.conflicts.filter((conflict) => !choices[conflict.id]).length;
      const pick = (conflict, side, text) => button("", () => { choices[conflict.id] = side; redraw(conflict.id, side); }, { pressed: choices[conflict.id] === side, name: `${side === "mine" ? "Keep mine" : "Take theirs"}: ${text || "without it"}` });
      const conflicts = grouped(merge.conflicts, (conflict) => {
        const options = [["mine", "Mine", conflict.mine], ["theirs", "Theirs", conflict.theirs]].map(([side, name, text]) => {
          const node = pick(conflict, side, text);
          node.classList.add("opf-changes-choice");
          node.dataset.side = side;
          node.append(h(doc, "span", { class: "opf-changes-side", text: name }), h(doc, "span", { text: text || "Removed" }));
          return node;
        });
        return row(conflict, { label: conflict.label, before: conflict.base && `Before: ${conflict.base}`, after: "" }, [h(doc, "div", { class: "opf-changes-choices", role: "group", "aria-label": `Choose for: ${conflict.label}` }, ...options)]);
      });
      const clean = decisions(merge.changes);
      list.replaceChildren(
        ...(conflicts.length ? [h(doc, "h3", { class: "opf-changes-part", text: "You both changed this" }), ...conflicts] : []),
        ...(clean.length ? [h(doc, "h3", { class: "opf-changes-part", text: "Only they changed this" }), ...grouped(clean, (change) => row(change, change.description))] : []),
      );
      const finish = button(left ? `${left} left to choose` : "Merge", () => run(() => { merge.apply(choices); clear(); onDone?.({ kind: "merge" }); }, "Merged. Undo takes it back in one step."), { primary: true });
      finish.disabled = left > 0;
      foot.replaceChildren(finish, button("Cancel", () => { clear(); onDone?.({ kind: "cancel" }); }));
    },
  };

  /** Draw again and keep the focus where the person was working. */
  function redraw(changeId, side) {
    if (view) draw[view.kind](view);
    if (changeId === undefined) return;
    const rowNode = [...list.querySelectorAll("[data-change]")].find((node) => node.dataset.change === changeId);
    (side ? rowNode?.querySelector(`[data-side="${side}"]`) : rowNode?.querySelector("button"))?.focus();
  }
  function decide(action, said) {
    const before = [...list.querySelectorAll('[data-status="pending"]')].map((node) => node.dataset.change);
    const at = before.indexOf(doc.activeElement?.closest?.("[data-change]")?.dataset.change);
    run(action, said);
    if (at < 0) { if (!root.contains(doc.activeElement)) heading.focus(); } else {
      // The next open decision takes the focus, so a list can be worked through with Enter alone.
      const open = [...list.querySelectorAll('[data-status="pending"]')];
      const next = open.find((node) => before.indexOf(node.dataset.change) >= at) ?? open.at(-1);
      (next?.querySelector(".opf-changes-actions button") ?? heading).focus();
    }
    if (view?.kind === "proposal" && !view.proposal.changes.some((change) => change.status === "pending")) onDone?.({ kind: "proposal" });
  }
  function clear() {
    stop();
    stop = () => {};
    view = null;
    heading.textContent = "Changes";
    summary.textContent = "Nothing to review.";
    error.textContent = "";
    list.replaceChildren();
    foot.replaceChildren();
  }
  const show = (next) => {
    clear();
    live.textContent = "";
    view = next;
    draw[view.kind](view);
  };

  clear();
  return {
    element: root,
    /** Show suggested changes (`createProposal`); the list follows the deck and the suggestion as either changes. */
    showProposal(proposal) { show({ kind: "proposal", proposal }); stop = proposal.subscribe(() => redraw()); },
    /** Show what changed from `before` to `after` (default: the open deck). */
    showComparison({ before, after = editor.snapshot().presentation, title }) { show({ kind: "comparison", title, changes: deckChanges(before, suggestedDeck(before, after)) }); },
    /** Show another version to bring in (`createMerge`); Merge is enabled once every conflict has a choice. */
    showMerge(merge, { title } = {}) { choices = {}; show({ kind: "merge", merge, title }); },
    clear,
    destroy() { stop(); view = null; root.remove(); },
  };
}
