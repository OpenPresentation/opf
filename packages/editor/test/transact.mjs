// CE-07: several edits as one undo step and one event.
import assert from "node:assert/strict";
import { createEditorSession } from "@openpresentation/opf-editor";

const deck = () => ({ name: "Deck", slides: [{ id: "a", title: "One" }, { id: "b", title: "Two" }] });
const open = (options) => {
  const editor = createEditorSession(deck(), options), events = [];
  editor.subscribe((event) => events.push(event));
  return { editor, events };
};

{
  const { editor, events } = open({ idPaths: true });
  const before = editor.presentation;
  const change = editor.transact(() => {
    editor.set("slides.0.title", "First");
    assert.equal(editor.get("slides.0.title"), "First", "an edit sees the ones before it");
    assert.equal(editor.snapshot().presentation.slides[0].title, "First");
    editor.applyPatch([{ op: "move", from: "/slides/0", path: "/slides/1" }]);
    editor.transact(() => editor.set("slides.0.title", "Second"));
  }, { source: "test" });
  assert.deepEqual(editor.presentation.slides.map((slide) => slide.title), ["Second", "First"]);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "patch");
  assert.equal(events[0].meta.source, "test");
  assert.deepEqual(events[0].idPatches.map((patch) => patch.path), ["/slides/@a/title", "/slides/1", "/slides/@b/title"]);
  assert.equal(events[0].snapshot.undoDepth, 1);
  assert.equal(change.patches.length, 3);
  assert.equal(change.validation.valid, true);
  const after = editor.presentation;
  editor.undo();
  assert.deepEqual(editor.presentation, before);
  editor.redo();
  assert.deepEqual(editor.presentation, after);
}
{ // An error takes back every edit made so far, and the redo steps stay.
  const { editor, events } = open();
  editor.set("name", "Renamed");
  editor.undo();
  events.length = 0;
  const before = editor.snapshot();
  assert.throws(() => editor.transact(() => { editor.set("slides.0.title", "Lost"); throw new Error("stop"); }), /stop/u);
  assert.equal(editor.snapshot(), before, "nothing changed, so the snapshot is the same one");
  assert.equal(events.length, 0);
  assert.equal(editor.canRedo, true);
  editor.set("name", "Works again");
  assert.equal(events.length, 1);
}
{ // Only the end result has to be valid.
  const { editor } = open({ rejectInvalid: true });
  editor.transact(() => { editor.set("slides.0.nonsense", true); editor.applyPatch([{ op: "remove", path: "/slides/0/nonsense" }, { op: "replace", path: "/slides/0/title", value: "Fine" }]); });
  assert.equal(editor.get("slides.0.title"), "Fine");
  assert.throws(() => editor.transact(() => editor.set("slides.0.title", 5)), { code: "invalid-opf-edit" });
  assert.equal(editor.get("slides.0.title"), "Fine");
}
{ // Nothing changed: no step and no event.
  const { editor, events } = open();
  assert.equal(editor.transact(() => {}), null);
  assert.equal(editor.transact(() => { editor.set("name", "X"); editor.set("name", "Deck"); }), null);
  assert.equal(events.length, 0);
  assert.equal(editor.canUndo, false);
}
{ // What cannot be part of one step is refused, and so is waiting.
  const { editor } = open();
  editor.set("name", "X");
  for (const run of [() => editor.undo(), () => editor.redo(), () => editor.setCatalogs([]), () => editor.restoreState({ presentation: deck() })]) assert.throws(() => editor.transact(run), { code: "in-transaction" });
  assert.throws(() => editor.transact(async () => {}), { code: "async-transaction" });
  assert.throws(() => editor.transact("no"), { code: "invalid-transaction" });
  assert.equal(editor.get("name"), "X");
}
{ // A new deck follows its opening title inside one step too, and an error does not end that.
  const { editor } = open({ nameFromOpeningTitle: true });
  assert.throws(() => editor.transact(() => { editor.set("name", "Mine"); throw new Error("stop"); }));
  editor.transact(() => editor.set("slides.0.title", "Sales in 2026"));
  assert.equal(editor.get("name"), "Sales in 2026");
  editor.undo();
  assert.equal(editor.get("name"), "Deck");
}
console.log("transact: ok");
