// Review comments in the editor: the edits behind the comments panel, and what keeps comments in place when the deck changes.
import { locateComments, moveComments } from "@openpresentation/opf";
import { formatPointer, parsePointer, readPointer, resolveIdPointer } from "@openpresentation/opf/patch";
import { collectReservedPresentationIds, newId } from "./presentation-ids.js";

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const listOf = (value) => (Array.isArray(value) ? value : []);

/** Every id a comment could name: those of slides and what is on them, overlay shapes included. */
function deckIds(document) {
  const ids = new Set(collectReservedPresentationIds(document));
  for (const slide of listOf(document?.slides)) for (const shape of listOf(slide?.shapes)) if (typeof shape?.id === "string") ids.add(shape.id);
  return ids;
}
function commentIds(document) {
  return new Set(listOf(document?.comments).flatMap((comment) => [comment, ...listOf(comment?.replies)]).map((entry) => entry?.id).filter(Boolean));
}

/** The edit that keeps the comments of `after` on something that exists. An edit to the comments themselves is the person's own. */
export function commentsAfter(before, after) {
  if (!listOf(after?.comments).length) return [];
  const taken = deckIds(after);
  return moveComments(before, after, { newId: () => { const id = newId("slide", taken); taken.add(id); return id; } });
}

/** Ids for the comments and replies that have none (PowerPoint gives none). Counted, so that everyone who gives the same deck its ids gives it the same ones. */
export function commentIdPatch(document) {
  const taken = commentIds(document), patch = [];
  const claim = (entry, path, word) => {
    if (!isObject(entry) || entry.id) return;
    let number = 1;
    while (taken.has(`${word}-${number}`)) number += 1;
    taken.add(`${word}-${number}`);
    patch.push({ op: "add", path: `${path}/id`, value: `${word}-${number}` });
  };
  listOf(document?.comments).forEach((comment, index) => {
    claim(comment, `/comments/${index}`, "comment");
    listOf(comment?.replies).forEach((reply, at) => claim(reply, `/comments/${index}/replies/${at}`, "reply"));
  });
  return patch;
}

/** The slide, block, group or overlay shape that `path` (index form) is or lies in; "" for the deck. */
export function commentTarget(document, path) {
  const tokens = parsePointer(path);
  if (tokens[0] !== "slides" || !isObject(readPointer(document, formatPointer(tokens.slice(0, 2))).value)) return "";
  if (tokens[2] === "shapes" && tokens.length > 3) return formatPointer(tokens.slice(0, 4));
  let end = 2;
  while (tokens[end] === "blocks" && tokens.length > end + 1) end += 2;
  return formatPointer(tokens.slice(0, end));
}

const entryOf = (author, text) => ({ author: author.name, ...(author.email ? { email: author.email } : {}), created: new Date().toISOString().replace(/\.\d+Z$/u, "Z"), text });
/** `patch` as one undo step, with ids for the comments that have none, so that another person's edit can name them too. */
const commit = (session, patch, label) => session.applyPatch([...commentIdPatch(session.presentation), ...patch], { source: "comments", label, rejectInvalid: true });

/** Write a comment about the part at `path` (a pointer, also by id; "" is the whole deck). Returns the id of the comment. */
export function addComment(session, { path = "", author, text }) {
  const document = session.presentation, target = commentTarget(document, resolveIdPointer(document, path)), tokens = parsePointer(target), patch = [];
  const about = {};
  if (target) {
    let { id } = readPointer(document, target).value;
    const isSlide = tokens.length === 2;
    if (!id) patch.push({ op: "add", path: `${target}/id`, value: (id = newId(isSlide ? "slide" : tokens.at(-2) === "shapes" ? "shape" : "block", deckIds(document))) });
    about[isSlide ? "slide" : "block"] = id;
  }
  const taken = commentIds(document);
  for (const { value } of commentIdPatch(document)) taken.add(value);
  const comment = { id: newId("comment", taken), ...about, ...entryOf(author, text) };
  patch.push(Array.isArray(document.comments) ? { op: "add", path: "/comments/-", value: comment } : { op: "add", path: "/comments", value: [comment] });
  commit(session, patch, "Added a comment");
  return comment.id;
}

export function replyToComment(session, index, { author, text }) {
  const document = session.presentation, taken = commentIds(document);
  for (const { value } of commentIdPatch(document)) taken.add(value);
  const reply = { id: newId("reply", taken), ...entryOf(author, text) };
  commit(session, [Array.isArray(document.comments[index].replies) ? { op: "add", path: `/comments/${index}/replies/-`, value: reply } : { op: "add", path: `/comments/${index}/replies`, value: [reply] }], "Replied to a comment");
}

export function resolveComment(session, index, resolved) {
  const path = `/comments/${index}/resolved`;
  if ((session.presentation.comments[index].resolved === true) === resolved) return;
  commit(session, [resolved ? { op: "add", path, value: true } : { op: "remove", path }], resolved ? "Resolved a comment" : "Reopened a comment");
}

/** Remove a comment with its replies, or with `reply` only that reply. A list that is empty goes. */
export function removeComment(session, index, reply) {
  const { comments } = session.presentation, inside = reply !== undefined, list = inside ? comments[index].replies : comments;
  const path = inside ? `/comments/${index}/replies` : "/comments";
  commit(session, [{ op: "remove", path: list.length === 1 ? path : `${path}/${inside ? reply : index}` }], inside ? "Deleted a reply" : "Deleted a comment");
}

export { locateComments };
