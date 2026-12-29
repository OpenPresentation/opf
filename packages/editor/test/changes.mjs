// CE-08 and CE-09: suggested changes accepted and rejected one by one, and the comparison of two versions in words.
import assert from "node:assert/strict";
import { createEditorSession } from "@openpresentation/opf-editor";
import { changesSummary, createMerge, createProposal, deckChanges, describeChange } from "@openpresentation/opf-editor/changes";

const PNG = `data:image/png;base64,${"A".repeat(2000)}`;
const deck = () => ({
  name: "Deck",
  slides: [
    { id: "intro", title: "Sales", blocks: [{ id: "x", text: "Up 5%" }, { id: "y", list: ["One", "Two"] }] },
    { id: "plan", title: "Plan", text: "Do it" },
    { id: "end", title: "End" },
  ],
});
const edited = (edit) => { const next = deck(); edit(next); return next; };
const ids = (changes) => changes.map((change) => change.id);
const statuses = (proposal) => Object.fromEntries(proposal.changes.map((change) => [change.id, change.status]));

{ // One change for each part a person would name.
  const changes = deckChanges(deck(), edited((next) => {
    next.name = "Deck 2";
    next.design = { theme: "x" };
    next.slides[0].title = "Sales in 2026";
    next.slides[0].blocks[0] = { id: "x", metric: { value: "5%" } };
    next.slides[0].blocks.reverse();
    next.slides.splice(1, 1);
    next.slides.push({ id: "more", title: "More" });
  }));
  assert.deepEqual(ids(changes).sort(), [
    "changed:/name", "removed:/slides/@plan", "changed:/slides/@intro/title", "moved:/slides/@intro/blocks/@y", "changed:/slides/@intro/blocks/@x",
    "added:/slides/@more", "added:/design/theme",
  ].sort());
  const label = Object.fromEntries(changes.map((change) => [change.id, describeChange(change)]));
  assert.deepEqual(label["changed:/slides/@intro/title"], { label: "Title changed", before: "Sales", after: "Sales in 2026" });
  assert.equal(label["changed:/slides/@intro/blocks/@x"].label, "Text replaced with metric");
  assert.equal(label["removed:/slides/@plan"].label, "Slide removed");
  assert.equal(label["added:/design/theme"].label, "Deck theme added");
  assert.equal(changesSummary(changes), "1 slide added, 1 slide removed and 1 slide edited. Deck name changed. Deck theme added.");
  assert.equal(changesSummary([]), "The two versions are the same.");
}
{ // Accept one, reject one, accept the rest: each decision is an ordinary edit that Undo takes back.
  const editor = createEditorSession(deck());
  const target = edited((next) => { next.slides[0].title = "Sales in 2026"; next.slides[1].text = "Do it now"; next.slides.push({ id: "more", title: "More" }); });
  const proposal = createProposal(editor, { document: target, author: "Assistant" });
  assert.deepEqual(statuses(proposal), { "changed:/slides/@intro/title": "pending", "changed:/slides/@plan/text": "pending", "added:/slides/@more": "pending" });
  assert.equal(editor.canUndo, false, "a suggestion changes nothing");
  proposal.accept("changed:/slides/@intro/title");
  assert.equal(editor.get("slides.0.title"), "Sales in 2026");
  proposal.reject("changed:/slides/@plan/text");
  assert.deepEqual(statuses(proposal), { "changed:/slides/@intro/title": "accepted", "changed:/slides/@plan/text": "rejected", "added:/slides/@more": "pending" });
  editor.undo();
  assert.equal(statuses(proposal)["changed:/slides/@intro/title"], "pending");
  assert.deepEqual(proposal.acceptAll(), { accepted: ["changed:/slides/@intro/title", "added:/slides/@more"], skipped: [] });
  assert.deepEqual(editor.presentation.slides.map((slide) => slide.title), ["Sales in 2026", "Plan", "End", "More"]);
  assert.equal(editor.get("slides.1.text"), "Do it");
  editor.undo();
  assert.deepEqual(editor.presentation, deck(), "accepting all is one step");
  proposal.restore("changed:/slides/@plan/text");
  proposal.acceptAll();
  assert.deepEqual(editor.presentation, target);
  assert.throws(() => proposal.accept("nope"), { code: "unknown-suggestion" });
}
{ // The deck moves on while the suggestion waits.
  const editor = createEditorSession(deck());
  const proposal = createProposal(editor, { document: edited((next) => { next.slides[0].title = "Suggested"; next.slides[1].title = "New plan"; next.slides[2].title = "The end"; }) });
  let calls = 0;
  proposal.subscribe(() => { calls += 1; });
  editor.applyPatch([{ op: "move", from: "/slides/1", path: "/slides/0" }]);
  editor.set("slides.1.title", "Typed by hand");
  editor.applyPatch([{ op: "remove", path: "/slides/2" }]);
  assert.equal(calls, 3);
  assert.deepEqual(statuses(proposal), { "changed:/slides/@intro/title": "outdated", "changed:/slides/@plan/title": "pending", "changed:/slides/@end/title": "outdated" });
  assert.throws(() => proposal.accept("changed:/slides/@intro/title"), { code: "suggestion-outdated" });
  assert.deepEqual(proposal.acceptAll(), { accepted: ["changed:/slides/@plan/title"], skipped: ["changed:/slides/@intro/title", "changed:/slides/@end/title"] });
  assert.equal(editor.get("slides.0.title"), "New plan");
  proposal.destroy();
  editor.undo();
  assert.equal(calls, 4);
}
{ // A suggestion written without ids is matched to the slides and blocks it came from, and a new one gets an id of its own.
  const bare = (value) => JSON.parse(JSON.stringify(value, (key, entry) => (key === "id" ? undefined : entry)));
  const editor = createEditorSession(bare(deck()));
  const target = bare(edited((next) => { next.slides[0].blocks[0].text = "Up 7%"; next.slides.splice(1, 0, { title: "Why", text: "Because" }); next.slides[0].blocks.push({ text: "More" }); }));
  const proposal = createProposal(editor, { document: target });
  assert.deepEqual(proposal.changes.map((change) => change.description.label), ["Text changed", "Text added", "Slide added"]);
  proposal.acceptAll();
  assert.deepEqual(bare(editor.presentation), target);
}
{ // A picture's file comes with the block that shows it, and stays one file.
  const editor = createEditorSession(deck());
  const target = edited((next) => { next.slides[1].image = { src: PNG, alt: "A chart" }; delete next.slides[1].text; next.slides[2].title = "Bye"; });
  const proposal = createProposal(editor, { document: target });
  const [picture] = proposal.changes.filter((change) => change.keys);
  assert.equal(picture.description.label, "Text replaced with picture");
  assert.equal(picture.needs.length, 1);
  const { accepted } = proposal.accept(picture.id);
  assert.equal(accepted.length, 2);
  assert.match(editor.get("slides.1.image.src"), /^asset:/u);
  assert.equal(Object.values(editor.get("assets"))[0].src ?? Object.values(editor.get("assets"))[0], PNG);
  assert.equal(proposal.changes.find((change) => change.id === picture.id).status, "accepted");
  assert.equal(editor.get("slides.2.title"), "End");
  editor.undo();
  assert.deepEqual(editor.presentation, deck());
}
{ // While it is still arriving, a suggestion can grow; decisions already made stay.
  const editor = createEditorSession(deck());
  const proposal = createProposal(editor, { patch: [{ op: "replace", path: "/slides/@intro/title", value: "First" }] });
  proposal.reject("changed:/slides/@intro/title");
  proposal.update({ patch: [{ op: "replace", path: "/slides/@intro/title", value: "First" }, { op: "replace", path: "/slides/@end/title", value: "Last" }] });
  assert.deepEqual(statuses(proposal), { "changed:/slides/@intro/title": "rejected", "changed:/slides/@end/title": "pending" });
  assert.throws(() => createProposal(editor, { patch: [{ op: "replace", path: "/slides/9/title", value: "x" }] }), { code: "invalid-suggestion" });
  assert.throws(() => createProposal(editor, {}), { code: "invalid-suggestion" });
}
{ // A change that would make the deck invalid is refused, and an edit rule holds for suggestions as well.
  const editor = createEditorSession(deck());
  const proposal = createProposal(editor, { document: edited((next) => { next.slides[0].title = 5; }) });
  assert.throws(() => proposal.acceptAll(), { code: "invalid-opf-edit" });
  editor.setEditRule((path, { slide }) => slide?.id !== "plan");
  const other = createProposal(editor, { document: edited((next) => { next.slides[1].title = "No"; }) });
  assert.throws(() => other.acceptAll(), { code: "edit-not-allowed" });
  assert.deepEqual(editor.presentation, deck());
}
{ // Two people's versions: what only one of them changed goes in, what both changed is a choice.
  const mine = edited((next) => { next.slides[0].title = "Mine"; next.slides[1].text = "Mine as well"; next.slides[0].blocks.reverse(); });
  const theirs = edited((next) => { next.slides[0].title = "Theirs"; next.slides[2].title = "The end"; next.slides.push({ id: "more", title: "More" }); next.slides[0].blocks[0].text = "Up 9%"; });
  const editor = createEditorSession(mine);
  const merge = createMerge(editor, { base: deck(), theirs });
  assert.deepEqual(ids(merge.changes), ["changed:/slides/@intro/blocks/@x/text", "changed:/slides/@end/title", "added:/slides/@more"]);
  assert.equal(merge.conflicts.length, 1);
  const [{ id, base, mine: here, theirs: there, label }] = merge.conflicts;
  assert.deepEqual([label, base, here, there], ["Title changed", "Sales", "Mine", "Theirs"]);
  assert.equal(merge.summary, "1 slide added and 2 slides edited. 1 change needs your choice.");
  assert.throws(() => merge.apply(), (error) => error.code === "merge-undecided" && error.details.ids[0] === id);
  assert.deepEqual(editor.presentation, mine, "nothing changes before the choice");
  merge.apply({ [id]: "mine" });
  assert.deepEqual(editor.presentation.slides.map((slide) => slide.title), ["Mine", "Plan", "The end", "More"]);
  assert.equal(editor.get("slides.0.blocks.1.text"), "Up 9%");
  assert.equal(editor.get("slides.1.text"), "Mine as well");
  editor.undo();
  assert.deepEqual(editor.presentation, mine);
  merge.apply({ [id]: "theirs" });
  assert.equal(editor.get("slides.0.title"), "Theirs");
  assert.throws(() => merge.apply({ [id]: "mine" }), { code: "merge-outdated" });
}
{ // One of them deleted what the other edited.
  const editor = createEditorSession(edited((next) => { next.slides.splice(1, 1); }));
  const merge = createMerge(editor, { base: deck(), theirs: edited((next) => { next.slides[1].text = "Better plan"; }) });
  assert.equal(merge.conflicts.length, 1);
  assert.equal(merge.conflicts[0].label, "Slide added");
  merge.apply({ [merge.conflicts[0].id]: "theirs" });
  assert.equal(editor.get("slides.1.text"), "Better plan");
  editor.undo();
  assert.equal(merge.apply({ [merge.conflicts[0].id]: "mine" }), null);
}
{ // Any two versions: accepting everything gives exactly the other version. Random edits, always the same ones.
  let seed = 7;
  const random = (limit) => { seed = (seed * 48271) % 2147483647; return seed % limit; };
  for (let round = 0; round < 200; round += 1) {
    const start = { name: "Deck", slides: Array.from({ length: 6 }, (_, at) => ({ id: `s${at}`, title: `Slide ${at}`, blocks: [0, 1, 2].map((n) => ({ id: `s${at}b${n}`, text: `Text ${n}` })) })) };
    const target = structuredClone(start);
    for (let step = 0; step < 1 + random(7); step += 1) {
      const list = random(2) ? target.slides : (target.slides[random(Math.max(1, target.slides.length))]?.blocks ?? target.slides);
      const at = random(Math.max(1, list.length)), what = random(4);
      if (what === 0 && list.length > 2) list.splice(at, 1);
      else if (what === 1) list.splice(at, 0, list === target.slides ? { id: `n${round}-${step}`, title: "New" } : { id: `n${round}-${step}`, text: "New" });
      else if (what === 2 && list.length) list.splice(random(list.length), 0, list.splice(at, 1)[0]);
      else if (list[at]) list[at][list === target.slides ? "title" : "text"] = `Edited ${step}`;
    }
    const editor = createEditorSession(start), proposal = createProposal(editor, { document: target });
    const { skipped } = proposal.acceptAll();
    assert.deepEqual(skipped, [], `round ${round}`);
    assert.deepEqual(editor.presentation, target, `round ${round}`);
    assert.ok(editor.validation.valid);
    if (proposal.changes.length) editor.undo();
    assert.deepEqual(editor.presentation, start, `round ${round} undone`);
  }
}
// Two kinds of content put in one block are one choice, and a file one side cleaned up stays when the other uses it (#1963).
{
  const start = { name: "D", slides: [{ id: "a", title: "A", blocks: [{ id: "x", text: "Flat" }, { id: "y", text: "Hire two" }] }], assets: { photo: "https://example.com/a.png" } };
  const mine = structuredClone(start), theirs = structuredClone(start);
  mine.slides[0].blocks[0] = { id: "x", list: ["Rent", "Pay"] };
  delete mine.assets;
  theirs.slides[0].blocks[0] = { id: "x", metric: { value: "3%", label: "Costs" } };
  theirs.slides[0].blocks[1] = { id: "y", image: { src: "asset:photo", alt: "Team" } };
  for (const side of ["mine", "theirs"]) {
    const editor = createEditorSession(mine), merged = createMerge(editor, { base: start, theirs });
    assert.deepEqual(merged.conflicts.map((conflict) => conflict.path), ["/slides/@a/blocks/@x"]);
    merged.apply({ [merged.conflicts[0].id]: side });
    assert.deepEqual(editor.presentation.slides[0].blocks, [side === "mine" ? mine.slides[0].blocks[0] : theirs.slides[0].blocks[0], theirs.slides[0].blocks[1]]);
    assert.deepEqual(editor.presentation.assets, start.assets);
    assert.ok(editor.validation.valid);
  }
}
console.log("changes: ok");
