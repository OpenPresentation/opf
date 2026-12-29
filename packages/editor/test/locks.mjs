// opf#1434 in the editor: the deck's own locks hold for every edit, and locking is a step of its own.
import assert from "node:assert/strict";
import { createEditorSession } from "@openpresentation/opf-editor";

const deck = (extra = {}) => ({
  name: "Offer", variables: { client: { type: "text", value: "Globex" } },
  slides: [
    { id: "intro", title: "Offer", blocks: [{ id: "a", text: "Free" }, { id: "b", text: "Locked block", locked: true }] },
    { id: "terms", title: "Terms", locked: true, blocks: [{ id: "c", text: "Net 30" }] },
    { id: "next", title: "Next", locked: "design", list: ["Sign"] },
  ],
  ...extra,
});
const refused = (lockedBy, message) => (error) => error.code === "edit-not-allowed" && error.details.lockedBy === lockedBy && (!message || message.test(error.message));
const session = (extra, options) => createEditorSession(deck(extra), options);

{ // Every way of editing is refused, and nothing changes.
  const editor = session(), before = editor.presentation;
  assert.throws(() => editor.set("slides.1.title", "No"), refused("/slides/1", /^Slide 2 is locked: only its variables can be filled in\.$/u));
  assert.throws(() => editor.applyPatch([{ op: "remove", path: "/slides/1" }]), refused("/slides/1"));
  assert.throws(() => editor.applyPatch([{ op: "remove", path: "/slides/0" }]), refused("/slides/0/blocks/1"));
  assert.throws(() => editor.set("slides.2.design", { theme: "minimal" }), refused("/slides/2", /look/u));
  assert.throws(() => editor.transact(() => { editor.set("slides.0.title", "Yes"); editor.set("slides.1.title", "No"); }), refused("/slides/1"));
  const pasted = editor.presentation;
  delete pasted.slides[1].locked;
  assert.throws(() => editor.applyPatch([{ op: "replace", path: "", value: pasted }], { source: "source-pane" }), refused("/slides/1", /unlock it first/u));
  assert.throws(() => editor.replaceDocument(pasted, { source: "history" }), refused("/slides/1"));
  assert.deepEqual(editor.presentation, before);
  assert.equal(editor.canUndo, false);
  // The open parts, the words of a design lock, variables, comments, and slides around a locked one.
  editor.set("slides.0.blocks.0.text", "Changed");
  editor.set("slides.2.title", "What is next");
  editor.set("variables.client.value", "Initech");
  editor.applyPatch([{ op: "add", path: "/comments", value: [{ id: "k", slide: "terms", author: "Dana", text: "Fine" }] }]);
  editor.applyPatch([{ op: "add", path: "/slides/0", value: { id: "cover", title: "Cover" } }]);
  // The app itself, and another deck in the place of this one.
  editor.set("slides.2.title", "By the app", { unrestricted: true });
  editor.replaceDocument({ slides: [{ title: "Another deck" }] });
  assert.equal(editor.presentation.slides.length, 1);
}
{ // What controls ask.
  const editor = session();
  const allowed = (path, change) => editor.canEdit(path, { change }).allowed;
  assert.deepEqual(editor.canEdit("slides.1.title"), { allowed: false, reason: "Slide 2 is locked: only its variables can be filled in.", lock: true, lockedBy: "/slides/1" });
  assert.deepEqual(editor.canEdit("slides.0.title"), { allowed: true });
  assert.deepEqual([allowed("/slides", "add"), allowed("/slides/1", "remove"), allowed("/slides/0", "remove"), allowed("/slides/1", "copy"), allowed("/slides/1/blocks", "add")], [true, false, false, true, false]);
  assert.deepEqual([allowed("/slides/2/title"), allowed("/slides/2/list/0"), allowed("/slides/2"), allowed("/slides/2/design/theme")], [true, true, false, false]);
  assert.deepEqual([allowed("/variables/client"), allowed("/comments")], [true, true]);
  assert.deepEqual(editor.lockAt("/slides/1/blocks/0"), { lock: true, lockedBy: "/slides/1" });
}
{ // Locking and unlocking are undo steps of their own; undo goes back over an edit made before the lock.
  const editor = session();
  editor.set("slides.0.title", "Edited");
  editor.setLock("/slides/0", true);
  assert.equal(editor.setLock("/slides/0", true), null);
  assert.throws(() => editor.set("slides.0.title", "No"), refused("/slides/0"));
  editor.undo(); editor.undo();
  assert.equal(editor.get("slides.0.title"), "Offer");
  editor.redo(); editor.redo();
  assert.equal(editor.get("slides.0.locked"), true);
  editor.setLock("slides.0", undefined);
  assert.equal("locked" in editor.presentation.slides[0], false);
  editor.setLock("", "design");
  assert.equal(editor.presentation.locked, "design");
  editor.setLock("/slides/0", false);
  editor.set("slides.0.design", { theme: "minimal" });
  assert.throws(() => editor.setLock("/slides/0/title", true), { code: "not-lockable" });
  assert.throws(() => editor.setLock("/slides/0", "all"), { code: "invalid-lock" });
}
{ // The host decides who may unlock.
  const editor = session({}, { canEdit: (path) => !path.endsWith("/locked") || "Only the author can unlock this." });
  assert.throws(() => editor.setLock("/slides/1", undefined), { message: "Only the author can unlock this." });
}
{ // Someone else's edits are taken as they are, and a lock they set holds for undo too.
  const editor = session();
  editor.set("slides.0.title", "Mine");
  editor.applyPatch([{ op: "replace", path: "/slides/1/title", value: "Theirs" }], { origin: "remote" });
  assert.equal(editor.get("slides.1.title"), "Theirs");
  editor.applyPatch([{ op: "add", path: "/slides/0/locked", value: true }], { origin: "remote" });
  assert.throws(() => editor.undo(), refused("/slides/0"));
  editor.setLock("/slides/0", undefined);
  editor.undo(); // the unlocking
  assert.equal(editor.get("slides.0.locked"), true);
}
console.log("locks: ok");
