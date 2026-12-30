// The comments panel: the review comments of the deck, slide by slide, to read, write, answer and settle. Mount it in any element, or in the Studio
// with `commentsPanel()`, which also marks the parts of the slide that have open comments. Styles in src/styles/comments.css.
import { readPointer, toIdPointer } from "@openpresentation/opf/patch";
import { blockName } from "./changes-text.js";
import { createCommentMarkers } from "./comment-markers.js";
import { addComment, commentTarget, locateComments, removeComment, replyToComment, resolveComment } from "./comments.js";
import { el as h, icon } from "./export-dom.js";
import { panelLabel } from "./panel.js";
import { slideTitle } from "./rich-text.js";
import { shownText } from "./shown-text.js";

export { addComment, removeComment, replyToComment, resolveComment } from "./comments.js";

let counter = 0;
/** What a comment is followed by while others edit: its id, or without one what it says. Its place would change. */
const wordsKey = ({ comment }) => `#${JSON.stringify([comment.block, comment.slide, comment.author, comment.created, comment.text])}`;
const keyOf = (entry) => entry.comment.id ?? wordsKey(entry);
const isKey = (entry, key) => key !== null && (entry.comment.id === key || wordsKey(entry) === key);

/**
 * Mount the panel in `container`. Options: `editor` (a session; required), `author` (`{ name, email? }`, who writes here; without it the panel asks for
 * a name), `place()` (the pointer of what is selected, or of the shown slide, for a new comment), `goTo(pointer)` for a click on what a comment is
 * about, `readOnly()` and `locale`. Returns `{ element, show(pointer), refresh(), destroy() }`.
 */
export function createCommentsPanel(container, { editor, author, place = () => "", goTo, readOnly = () => false, locale } = {}) {
  if (typeof editor?.applyPatch !== "function") throw new TypeError("createCommentsPanel needs an editor session.");
  if (author !== undefined && !(typeof author?.name === "string" && author.name.trim())) throw new TypeError("author needs a name.");
  const doc = container.ownerDocument, id = `opf-comments-${++counter}`;
  const heading = h(doc, "h2", { class: "opf-changes-title", id: `${id}-title`, tabindex: "-1", text: "Comments" });
  const error = h(doc, "p", { class: "opf-changes-error", role: "alert" });
  const list = h(doc, "div", { class: "opf-changes-list" });
  const live = h(doc, "p", { class: "opf-changes-live", role: "status" });
  let destroyed = false, drawn = "", showResolved = false, current = null, replyTo = null, answer = null;

  const deck = () => editor.snapshot().presentation;
  const time = (at) => { const date = new Date(at); return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date); };
  const slideName = (index) => { const title = shownText(deck(), slideTitle(deck().slides?.[index])).trim(); return `Slide ${index + 1}${title ? `: ${title}` : ""}`; };
  const nameOf = (pointer) => {
    if (!pointer) return "The whole deck";
    const { value } = readPointer(deck(), pointer), [, , slide, inside] = pointer.split("/");
    return inside ? blockName(value) : slideName(Number(slide));
  };
  /** Why nothing can be written now, or null. */
  const refusal = () => { if (readOnly()) return "This deck is read-only."; const { allowed, reason } = editor.canEdit("/comments"); return allowed ? null : reason; };
  const button = (text, name, action, primary) => {
    const node = h(doc, "button", { type: "button", class: `opf-changes-button${primary ? " opf-changes-primary" : ""}`, "aria-label": name, text });
    node.addEventListener("click", action);
    return node;
  };
  /** Make an edit, then draw. A refused one says why and keeps what was typed. */
  function act(run, said) {
    error.textContent = "";
    try { const reason = refusal(); if (reason) throw new Error(reason); run(); live.textContent = said; draw(); return true; } catch (problem) { error.textContent = problem?.message || "This did not work."; return false; }
  }

  // ---- writing -------------------------------------------------------------------------------------------------------------------
  const nameField = author ? null : h(doc, "input", { class: "opf-comments-input", type: "text", autocomplete: "name", "aria-label": "Your name", placeholder: "Your name" });
  const writer = () => { const name = author?.name.trim() ?? nameField.value.trim(); if (!name) { nameField.focus(); throw new Error("Enter your name first."); } return { name, email: author?.email }; };
  const textOf = (field) => field.value.replace(/\r\n?/gu, "\n").trim();
  function field(label, send) {
    const node = h(doc, "textarea", { class: "opf-comments-input", rows: "2", "aria-label": label, placeholder: label });
    node.addEventListener("keydown", (event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); send(); } });
    return node;
  }
  const about = h(doc, "select", { class: "opf-comments-input", "aria-label": "What the comment is about" });
  const text = field("Write a comment", () => post());
  const send = button("Comment", "Add the comment", () => post(), true);
  const reason = h(doc, "p", { class: "opf-changes-summary" });
  const composer = h(doc, "div", { class: "opf-comments-new" }, about, nameField, text, h(doc, "div", { class: "opf-changes-actions" }, send));
  /** The choices follow the selection until something is typed; what a comment being written is about stays, by id. */
  function offer() {
    if (textOf(text) && about.options.length) return;
    const now = deck(), at = place(), target = at ? commentTarget(now, at) : "", slide = target.split("/").slice(0, 3).join("/");
    const choices = [...new Set([target, slide, ""])].map((pointer) => [pointer ? toIdPointer(now, pointer) : "", nameOf(pointer)]);
    if (choices.length === about.options.length && choices.every(([value, label], at) => about.options[at].value === value && about.options[at].text === label)) return;
    const manual = about.selectedOptions[0]?.value === "" && about.options.length > 1;
    about.replaceChildren(...choices.map(([value, label]) => h(doc, "option", { value, text: label })));
    about.selectedIndex = manual ? choices.length - 1 : 0;
  }
  function post() {
    const words = textOf(text);
    if (!words) { text.focus(); return; }
    act(() => { current = addComment(editor, { path: about.value, author: writer(), text: words }); text.value = ""; }, "Comment added.");
    offer();
  }
  function reply(key) {
    replyTo = key;
    answer = key === null ? null : field("Write a reply", sendReply);
    draw(true);
    answer?.focus();
  }
  function sendReply() {
    const words = textOf(answer), entry = locateComments(deck()).find((found) => isKey(found, replyTo));
    if (!words || !entry) return;
    const typed = answer, was = replyTo;
    replyTo = answer = null;
    if (!act(() => replyToComment(editor, entry.index, { author: writer(), text: words }), "Reply added.")) { replyTo = was; answer = typed; draw(true); }
    else focusRow(deck().comments[entry.index].id);
  }

  // ---- the list -------------------------------------------------------------------------------------------------------------------
  const rowOf = (key) => [...list.querySelectorAll(".opf-comments-thread")].find((node) => node.dataset.comment === key);
  function focusRow(key) { const row = rowOf(key); row?.focus({ preventScroll: true }); row?.scrollIntoView({ block: "nearest" }); }
  function said(entry, remove) {
    return h(doc, "div", { class: "opf-comments-entry" },
      h(doc, "div", { class: "opf-comments-by" }, h(doc, "span", { class: "opf-changes-label", text: entry.author }), h(doc, "span", { class: "opf-changes-status", text: entry.created ? time(entry.created) : "" }), remove),
      h(doc, "p", { class: "opf-comments-text", text: entry.text }));
  }
  function removal(one, index, at, key) {
    const node = button("", `Delete the reply by ${one.author}`, () => { act(() => removeComment(editor, index, at), "Reply deleted. Undo brings it back."); focusRow(key); });
    node.title = "Delete";
    node.append(icon(doc, "X", 13));
    return node;
  }
  function thread(entry, locked) {
    const { comment, index, pointer, about: kind } = entry, key = keyOf(entry), row = h(doc, "li", { class: "opf-changes-row opf-comments-thread", tabindex: "-1", "data-comment": key, "data-status": comment.resolved ? "resolved" : "open", "data-current": isKey(entry, current) ? "true" : undefined });
    if (kind === "block") {
      const go = h(doc, "button", { type: "button", class: "opf-changes-go opf-comments-about", text: nameOf(pointer) });
      go.addEventListener("click", () => { current = key; goTo?.(pointer); draw(true); });
      row.append(goTo ? go : h(doc, "span", { class: "opf-comments-about", text: nameOf(pointer) }));
    }
    const by = `the comment by ${comment.author}`;
    row.append(said(comment));
    if (comment.replies?.length) row.append(h(doc, "div", { class: "opf-comments-replies" }, ...comment.replies.map((one, at) => said(one, locked ? null : removal(one, index, at, key)))));
    if (locked) return row;
    if (isKey(entry, replyTo)) row.append(answer, h(doc, "div", { class: "opf-changes-actions" }, button("Send", "Send the reply", sendReply, true), button("Cancel", "Cancel the reply", () => { reply(null); focusRow(key); })));
    else row.append(h(doc, "div", { class: "opf-changes-actions" },
      comment.resolved ? null : button("Reply", `Reply to ${by}`, () => reply(key)),
      button(comment.resolved ? "Reopen" : "Resolve", `${comment.resolved ? "Reopen" : "Resolve"} ${by}`, () => {
        act(() => resolveComment(editor, index, !comment.resolved), comment.resolved ? "Comment reopened." : "Comment resolved.");
        if (rowOf(key)) focusRow(key); else heading.focus();
      }),
      button("Delete", `Delete ${by}`, () => { act(() => removeComment(editor, index), "Comment deleted. Undo brings it back."); heading.focus(); })));
    return row;
  }
  function draw(always = false) {
    if (destroyed) return;
    offer();
    const locked = refusal(), found = locateComments(deck()), settled = found.filter(({ comment }) => comment.resolved === true).length;
    composer.hidden = !!locked;
    reason.textContent = locked ?? "";
    const names = found.map(({ about: kind, slideIndex, pointer }) => [kind, slideIndex, slideIndex === undefined ? "" : slideName(slideIndex), kind === "block" ? nameOf(pointer) : ""]);
    const state = JSON.stringify([deck().comments ?? null, names, !!locked, showResolved]);
    if (state === drawn && !always) return;
    drawn = state;
    if (replyTo !== null && !found.some((entry) => isKey(entry, replyTo))) replyTo = answer = null;
    // What is being typed, and the focus, stay when someone else's comment arrives.
    const focused = list.contains(doc.activeElement) ? doc.activeElement : null, scroll = list.scrollTop, caret = focused === answer && answer ? [answer.selectionStart, answer.selectionEnd] : null, name = focused?.getAttribute("aria-label");
    const groups = new Map();
    for (const entry of found) {
      if (entry.comment.resolved && !showResolved) continue;
      const group = entry.about === "deck" ? -1 : entry.slideIndex ?? Infinity;
      groups.set(group, [...(groups.get(group) ?? []), entry]);
    }
    const nodes = [...groups.keys()].sort((a, b) => a - b).map((group, at) => {
      const label = panelLabel(doc, group === -1 ? "The whole deck" : group === Infinity ? "No longer in the deck" : slideName(group), { id: `${id}-group-${at}`, class: "opf-changes-group" });
      return h(doc, "div", {}, label, h(doc, "ul", { "aria-labelledby": label.id }, ...groups.get(group).map((entry) => thread(entry, locked))));
    });
    if (!nodes.length) nodes.push(h(doc, "p", { class: "opf-changes-summary", text: settled ? "No open comments." : "No comments yet." }));
    if (settled) nodes.push(h(doc, "div", { class: "opf-history-foot" }, button(showResolved ? "Hide resolved" : `Show ${settled} resolved`, showResolved ? "Hide resolved comments" : `Show ${settled} resolved ${settled === 1 ? "comment" : "comments"}`, () => { showResolved = !showResolved; draw(); list.querySelector(".opf-history-foot button")?.focus(); })));
    list.replaceChildren(...nodes);
    list.scrollTop = scroll;
    if (caret && answer) { answer.focus({ preventScroll: true }); answer.setSelectionRange(...caret); }
    else if (name) [...list.querySelectorAll("button")].find((node) => node.getAttribute("aria-label") === name)?.focus({ preventScroll: true });
  }

  const root = h(doc, "section", { class: "opf-changes opf-comments", "aria-labelledby": heading.id, "data-opf-component": "comments-panel" }, heading, reason, composer, error, list, live);
  container.append(root);
  draw();
  const off = editor.subscribe(() => draw());
  return {
    element: root,
    /** Bring the first open comment about the part at `pointer` into view and mark it. */
    show(pointer) {
      const entry = locateComments(deck()).find((found) => found.pointer === pointer && !found.comment.resolved);
      if (!entry) return false;
      current = keyOf(entry);
      draw(true);
      focusRow(current);
      return true;
    },
    refresh: () => draw(),
    destroy() { destroyed = true; off(); root.remove(); },
  };
}

/** The panel as a Studio tab, with markers on the slide: `studio: { hostPanels: [commentsPanel({ author: { name } })] }`. */
export function commentsPanel({ id = "comments", label = "Comments", markers = true, ...options } = {}) {
  return {
    id, label,
    mount(element, editor, { canvas, show } = {}) {
      const { session } = editor, slidePointer = () => `/slides/${editor.slideIndex}`;
      const panel = createCommentsPanel(element, {
        editor: session,
        place: () => editor.selection?.at?.(-1)?.path || slidePointer(),
        goTo: (pointer) => editor.goTo(Number(pointer.split("/")[2]), pointer.slice(1).replaceAll("/", ".")),
        readOnly: () => editor.readOnly,
        ...options,
      });
      const marks = !markers || !canvas ? null : createCommentMarkers(canvas, {
        read() {
          const { presentation } = session.snapshot(), found = new Map();
          for (const { comment, pointer, slideIndex } of locateComments(presentation)) if (slideIndex === editor.slideIndex && !comment.resolved) found.set(pointer, (found.get(pointer) ?? 0) + 1);
          return [...found].map(([pointer, count]) => ({ pointer, count, name: pointer === slidePointer() ? "this slide" : blockName(readPointer(presentation, pointer).value) }));
        },
        onOpen: (pointer) => { show(); panel.show(pointer); },
      });
      const paint = () => marks?.paint();
      const stops = [editor.on("render", paint), session.subscribe(paint), ...["selection", "slide", "readOnly"].map((name) => editor.on(name, () => { panel.refresh(); paint(); }))];
      return () => { for (const stop of stops) stop?.(); marks?.destroy(); panel.destroy(); };
    },
  };
}
