// CE-10: the host's rule for which parts of the deck may be edited, whichever way the edit is made.
import assert from "node:assert/strict";
import { createEditorSession } from "@openpresentation/opf-editor";

const deck = () => ({
  name: "Deck",
  slides: [
    { id: "intro", title: "One", blocks: [{ id: "x", text: "Free" }, { id: "y", text: "Also free" }] },
    { id: "legal", title: "Terms", text: "Do not change" },
    { id: "end", title: "End" },
  ],
});
const refused = (path, reason) => (error) => error.code === "edit-not-allowed" && error.path === path && (!reason || error.message === reason);

{ // One slide is off limits.
  const reason = "Legal owns this slide.", asked = [];
  const editor = createEditorSession(deck(), { canEdit: (path, { slide }) => { asked.push(path); return slide?.id === "legal" ? reason : true; } });
  const before = editor.presentation;
  assert.deepEqual(editor.canEdit("slides.1.title"), { allowed: false, reason });
  assert.deepEqual(editor.canEdit("/slides/0/title"), { allowed: true });
  editor.set("slides.0.title", "Changed");
  asked.length = 0;
  assert.throws(() => editor.set("slides.1.title", "No"), refused("/slides/1/title", reason));
  assert.deepEqual(asked, ["/slides/1/title"], "only the part that changes is asked about");
  assert.throws(() => editor.applyPatch([{ op: "remove", path: "/slides/1" }]), refused("/slides/1", reason));
  assert.throws(() => editor.applyPatch([{ op: "replace", path: "/slides", value: [] }]), refused("/slides/1", reason));
  // Pasting the whole deck as source is no way around it, and is fine when it leaves the slide alone.
  const pasted = editor.presentation;
  pasted.slides[2].title = "The end";
  editor.applyPatch([{ op: "replace", path: "", value: pasted }]);
  pasted.slides[1].text = "Changed";
  assert.throws(() => editor.applyPatch([{ op: "replace", path: "", value: pasted }]), refused("/slides/1/text", reason));
  // Moving another slide past it does not edit it.
  editor.applyPatch([{ op: "move", from: "/slides/2", path: "/slides/0" }]);
  assert.throws(() => editor.set("slides.2.title", "No"), refused("/slides/2/title", reason));
  editor.undo(); editor.undo(); editor.undo();
  assert.deepEqual(editor.presentation, before);
}
{ // Only text may change: no adding, removing or moving.
  const editor = createEditorSession(deck(), { canEdit: (path) => /\/(?:title|text)$/u.test(path) });
  editor.set("slides.0.blocks.0.text", "Edited");
  assert.throws(() => editor.applyPatch([{ op: "add", path: "/slides/-", value: { id: "new", title: "New" } }]), refused("/slides"));
  assert.throws(() => editor.applyPatch([{ op: "move", from: "/slides/0", path: "/slides/2" }]), refused("/slides"));
  assert.throws(() => editor.applyPatch([{ op: "remove", path: "/slides/0/blocks/1" }]), refused("/slides/0/blocks"));
  assert.throws(() => editor.set("slides.0.design", { theme: "x" }), refused("/slides/0/design"));
}
{ // The rule can change while the deck is open, and undo asks it as well.
  const events = [], editor = createEditorSession(deck());
  editor.set("slides.0.title", "Changed");
  editor.subscribe((event) => events.push(event.type));
  editor.setEditRule(() => false);
  assert.deepEqual(events, ["permissions"]);
  assert.throws(() => editor.undo(), refused("/slides/0/title"));
  assert.equal(editor.get("slides.0.title"), "Changed");
  editor.set("slides.0.title", "By the host", { unrestricted: true });
  assert.throws(() => editor.transact(() => { editor.set("name", "No"); }), { code: "edit-not-allowed" });
  editor.setEditRule(null);
  editor.undo(); editor.undo();
  assert.equal(editor.get("slides.0.title"), "One");
}
{ // Ids given to slides and blocks change nothing a person sees; a new deck's name does not follow its title where names are off limits.
  const bare = { name: "Untitled", slides: [{ title: "A", blocks: [{ text: "b" }] }] };
  const none = createEditorSession(bare, { canEdit: () => false });
  assert.ok(none.assignIds());
  const noName = createEditorSession({ ...bare, slides: [{ id: "s", title: "A" }] }, { nameFromOpeningTitle: true, canEdit: (path) => path !== "/name" });
  noName.set("slides.0.title", "B");
  assert.equal(noName.get("name"), "Untitled");
}
assert.throws(() => createEditorSession(deck(), { canEdit: "yes" }), TypeError);
console.log("edit rule: ok");
