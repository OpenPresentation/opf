// Edits from elsewhere (another person, a server): they change the deck without becoming an undo step, and undo and redo keep working on the
// person's own edits only.
import assert from "node:assert/strict";
import test from "node:test";
import { createEditorSession } from "../src/index.js";
import { applyPatch, jsonEqual } from "@openpresentation/opf/patch";

const deck = () => ({
  $schema: "https://openpresentation.org/schema/opf/v1", name: "Plan",
  slides: [
    { id: "a", title: "First", blocks: [{ id: "a1", text: "One" }, { id: "a2", text: "Two" }] },
    { id: "b", title: "Second", blocks: [{ id: "b1", bullets: [{ id: "i1", text: "Red" }, { id: "i2", text: "Blue" }] }, { id: "b2", text: "Side" }] },
    { id: "c", title: "Third", text: "Last" },
  ],
});
const remote = { origin: "remote" };
const open = (options) => createEditorSession(deck(), { idPaths: true, ...options });
const set = (path, value, op = "replace") => [{ op, path, value }];

test("an edit from elsewhere changes the deck, is reported, and is no undo step", () => {
  const session = open(), events = [];
  session.subscribe((event) => events.push(event));
  const change = session.applyPatch(set("/slides/@b/title", "Theirs"), { ...remote, author: "Ana" });
  assert.equal(session.presentation.slides[1].title, "Theirs");
  assert.equal(session.canUndo, false);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "patch");
  assert.deepEqual(events[0].meta, { origin: "remote", author: "Ana" });
  assert.deepEqual(events[0].idPatches, set("/slides/@b/title", "Theirs"));
  assert.deepEqual(change.idPatches, events[0].idPatches);
});

test("undo takes back the person's own edit and leaves the other person's", () => {
  const session = open(), events = [];
  session.applyPatch(set("/slides/0/title", "Mine"));
  session.applyPatch(set("/slides/@b/title", "Theirs"), remote);
  session.subscribe((event) => events.push(event));
  assert.equal(session.snapshot().undoDepth, 1);
  session.undo();
  assert.deepEqual(session.presentation.slides.map((slide) => slide.title), ["First", "Theirs", "Third"]);
  assert.deepEqual(events[0].idPatches, set("/slides/@a/title", "First"));
  session.redo();
  assert.deepEqual(session.presentation.slides.map((slide) => slide.title), ["Mine", "Theirs", "Third"]);
});

test("a step stays right when the other person moves, adds or removes slides", () => {
  const session = open();
  session.applyPatch(set("/slides/1/title", "Mine"));
  session.applyPatch([{ op: "move", from: "/slides/1", path: "/slides/2" }, { op: "add", path: "/slides/0", value: { id: "n", title: "New" } }, { op: "remove", path: "/slides/@a" }], remote);
  session.undo();
  assert.deepEqual(session.presentation.slides.map((slide) => [slide.id, slide.title]), [["n", "New"], ["c", "Third"], ["b", "Second"]]);
});

test("where both changed the same place, the other person's value stays and undo goes on to the step before", () => {
  const session = open();
  session.applyPatch(set("/slides/2/title", "Earlier"));
  session.applyPatch(set("/slides/0/title", "Mine"));
  session.applyPatch(set("/slides/@a/title", "Theirs"), remote);
  session.undo();
  assert.deepEqual(session.presentation.slides.map((slide) => slide.title), ["Theirs", "Second", "Third"]);
  assert.equal(session.canUndo, false);
});

test("undo of an added slide keeps it when someone else wrote on it since", () => {
  const session = open();
  session.applyPatch(set("/slides/-", { id: "d", title: "Mine" }, "add"));
  session.applyPatch(set("/slides/@d/title", "Theirs"), remote);
  const events = [];
  session.subscribe((event) => events.push(event));
  assert.equal(session.undo(), null);
  assert.equal(session.presentation.slides[3].title, "Theirs");
  assert.equal(session.canUndo, false);
  assert.deepEqual(events.map((event) => [event.type, event.patches]), [["undo", []]]);
});

test("redo survives an edit from elsewhere; a new edit of one's own ends it", () => {
  const session = open();
  session.applyPatch(set("/slides/0/title", "Mine"));
  session.undo();
  session.applyPatch(set("/slides/@b/title", "Theirs"), remote);
  assert.equal(session.canRedo, true);
  session.redo();
  assert.deepEqual(session.presentation.slides.map((slide) => slide.title), ["Mine", "Theirs", "Third"]);
  session.undo();
  session.applyPatch(set("/slides/2/title", "Other"));
  assert.equal(session.canRedo, false);
});

test("a document from the server replaces the open one without an undo step, and own steps still work", () => {
  const session = open();
  session.applyPatch(set("/slides/0/title", "Mine"));
  const server = session.presentation;
  server.slides[1].title = "Theirs";
  server.slides.push({ id: "z", title: "Added" });
  const events = [];
  session.subscribe((event) => events.push(event));
  session.replaceDocument(server, remote);
  assert.deepEqual(session.presentation, server);
  assert.equal(events[0].patches.some((patch) => patch.path === ""), false);
  assert.equal(session.snapshot().undoDepth, 1);
  session.undo();
  assert.deepEqual(session.presentation.slides.map((slide) => slide.title), ["First", "Theirs", "Third", "Added"]);
  session.replaceDocument(session.presentation, remote);
  assert.equal(events.length, 2, "an equal document changes nothing");
});

test("the rule for this person does not stop other people's edits; a group and an invalid edit can", () => {
  const session = open({ canEdit: () => false });
  assert.throws(() => session.applyPatch(set("/slides/0/title", "Mine")), { code: "edit-not-allowed" });
  session.applyPatch(set("/slides/0/title", "Theirs"), remote);
  assert.throws(() => session.transact(() => session.applyPatch(set("/slides/0/title", "X"), remote)), { code: "in-transaction" });
  assert.throws(() => session.applyPatch(set("/slides/0/title", 5), { ...remote, rejectInvalid: true }), { code: "invalid-opf-edit" });
  assert.equal(session.presentation.slides[0].title, "Theirs");
});

test("the exported history holds only own steps and restores", () => {
  const session = open();
  session.applyPatch(set("/slides/0/title", "Mine"));
  session.applyPatch(set("/slides/2/title", "Mine too"));
  session.applyPatch(set("/slides/@b/title", "Theirs"), remote);
  session.undo();
  session.applyPatch([{ op: "move", from: "/slides/2", path: "/slides/0" }], remote);
  const { undo, redo } = session.exportHistory();
  assert.deepEqual([undo.length, redo.length], [1, 1]);
  const copy = createEditorSession(deck());
  copy.restoreState({ presentation: session.presentation, undo, redo });
  copy.redo(); copy.undo(); copy.undo();
  assert.deepEqual(copy.presentation.slides.map((slide) => slide.title), ["Third", "First", "Theirs"]);
});

test("random edits by two people: undoing everything leaves only the other person's deck", () => {
  let seed = 7;
  const random = (count) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % count; };
  for (let round = 0; round < 150; round += 1) {
    const session = open();
    let minted = 0, theirsOnly = deck();
    const edit = (who) => {
      const { slides } = session.presentation;
      // Each person writes on their own slides, but both add and move slides anywhere.
      const own = slides.filter((slide) => (who === "mine" ? slide.id === "a" || slide.id.startsWith("mine") : slide.id !== "a" && !slide.id.startsWith("mine")));
      const kind = random(3), at = own[random(own.length)];
      if (kind === 0) return set(`/slides/@${at.id}/title`, `${who} ${minted++}`);
      if (kind === 1) return set("/slides/-", { id: `${who}-${minted++}`, title: "New" }, "add");
      return set(`/slides/@${at.id}/notes`, `${who} ${minted++}`, "add");
    };
    for (let count = 0; count < 14; count += 1) {
      const kind = random(6);
      if (kind < 2) session.applyPatch(edit("mine"));
      else if (kind < 4) { const patch = edit("theirs"); session.applyPatch(patch, remote); theirsOnly = applyPatch(theirsOnly, patch); }
      else if (kind === 4) session.undo();
      else session.redo();
      if (random(8) === 0) session.exportHistory();
      assert.equal(session.validation.valid, true);
    }
    const end = session.presentation;
    let steps = 0;
    while (session.canUndo) { session.undo(); steps += 1; }
    const sorted = (value) => ({ ...value, slides: [...value.slides].sort((x, y) => (x.id < y.id ? -1 : 1)) });
    assert.ok(jsonEqual(sorted(session.presentation), sorted(theirsOnly)), `round ${round}: only the other person's work is left`);
    for (let count = 0; count < steps; count += 1) session.redo();
    assert.ok(jsonEqual(sorted(session.presentation), sorted({ ...end, slides: end.slides })), `round ${round}: redo brings it all back`);
  }
});
