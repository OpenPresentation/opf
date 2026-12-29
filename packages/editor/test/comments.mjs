// Review comments in a session: they stay on something that exists, their ids, and the edits behind the comments panel.
import assert from "node:assert/strict";
import test from "node:test";
import { addComment, removeComment, replyToComment, resolveComment } from "../src/comments.js";
import { createEditorSession } from "../src/index.js";

const author = { name: "Dana" };
const deck = (more = {}) => ({ name: "Deck", slides: [{ title: "One", blocks: [{ text: "first" }, { id: "b", text: "second" }] }, { id: "two", title: "Two" }], ...more });
const about = (session) => (session.presentation.comments ?? []).map(({ text, block, slide }) => [text, block ? `block ${block}` : slide ? `slide ${slide}` : "deck"]);

test("a comment names its block, slide or the deck, and gives the block an id", () => {
  const session = createEditorSession(deck());
  addComment(session, { path: "/slides/0/blocks/0/text", author, text: "a" });
  addComment(session, { path: "/slides/@two", author: { name: "Sam", email: "sam@example.com" }, text: "b" });
  addComment(session, { author, text: "c" });
  assert.deepEqual(about(session), [["a", "block block-1"], ["b", "slide two"], ["c", "deck"]]);
  assert.equal(session.presentation.slides[0].blocks[0].id, "block-1");
  assert.equal(session.presentation.comments[1].email, "sam@example.com");
  assert.equal(new Set(session.presentation.comments.map(({ id }) => id)).size, 3);
  assert.ok(session.validation.valid);
  session.undo(); session.undo(); session.undo();
  assert.deepEqual(session.presentation, deck());
});

test("reply, resolve, reopen and delete are one undo step each", () => {
  const session = createEditorSession(deck({ comments: [{ block: "b", author: "Dana", text: "a" }] }));
  replyToComment(session, 0, { author: { name: "Sam" }, text: "yes" });
  resolveComment(session, 0, true);
  resolveComment(session, 0, true);
  assert.equal(session.presentation.comments[0].resolved, true);
  assert.equal(session.snapshot().undoDepth, 2);
  resolveComment(session, 0, false);
  assert.equal("resolved" in session.presentation.comments[0], false);
  removeComment(session, 0, 0);
  assert.equal("replies" in session.presentation.comments[0], false);
  removeComment(session, 0);
  assert.equal("comments" in session.presentation, false);
  session.undo();
  assert.equal(session.presentation.comments.length, 1);
});

test("comments follow their block, move to the slide when it goes, and go with the slide", () => {
  const session = createEditorSession(deck({ comments: [{ block: "b", author: "Dana", text: "a" }, { slide: "two", author: "Dana", text: "s" }] }));
  // Moved to another slide in one edit: nothing to do.
  session.transact((open) => { open.applyPatch([{ op: "remove", path: "/slides/0/blocks/1" }]); open.applyPatch([{ op: "add", path: "/slides/1/blocks", value: [{ id: "b", text: "second" }] }]); });
  assert.deepEqual(about(session), [["a", "block b"], ["s", "slide two"]]);
  session.applyPatch([{ op: "remove", path: "/slides/1/blocks" }]);
  assert.deepEqual(about(session), [["a", "slide two"], ["s", "slide two"]]);
  session.undo();
  assert.deepEqual(about(session)[0], ["a", "block b"]);
  session.transact((open) => open.applyPatch([{ op: "remove", path: "/slides/1" }]));
  assert.equal(session.presentation.comments, undefined);
  session.undo();
  assert.equal(session.presentation.comments.length, 2);
  // Source typed by hand stays as it was typed.
  session.applyPatch([{ op: "remove", path: "/slides/1" }], { source: "source-pane" });
  assert.equal(session.presentation.comments.length, 2);
});

test("assignIds gives comments and replies the same ids for everyone, and edits then name them", () => {
  const document = deck({ comments: [{ author: "Dana", text: "a", replies: [{ author: "Sam", text: "r" }] }, { id: "comment-1", author: "Dana", text: "b" }] });
  const one = createEditorSession(document, { idPaths: true }), two = createEditorSession(document);
  one.assignIds(); two.assignIds();
  assert.deepEqual(one.presentation, two.presentation);
  assert.deepEqual(one.presentation.comments.map(({ id }) => id), ["comment-2", "comment-1"]);
  assert.equal(one.presentation.comments[0].replies[0].id, "reply-1");
  assert.equal(one.assignIds(), null);
  let sent;
  one.subscribe((event) => { sent = event.idPatches; });
  resolveComment(one, 0, true);
  assert.deepEqual(sent, [{ op: "add", path: "/comments/@comment-2/resolved", value: true }]);
  // Someone else put a comment in front of it meanwhile.
  two.applyPatch([{ op: "add", path: "/comments/0", value: { id: "x", author: "Lee", text: "c" } }]);
  two.applyPatch(sent, { origin: "remote" });
  assert.equal(two.presentation.comments[1].resolved, true);
});

test("a person who may only comment can, also on a block without an id", () => {
  const session = createEditorSession(deck(), { canEdit: (path) => path.startsWith("/comments") || "Only comments here." });
  addComment(session, { path: "/slides/0/blocks/0", author, text: "a" });
  addComment(session, { path: "/slides/0", author, text: "b" });
  assert.equal(session.presentation.comments.length, 2);
  assert.throws(() => session.set("/slides/1/title", "x"), { code: "edit-not-allowed" });
});
