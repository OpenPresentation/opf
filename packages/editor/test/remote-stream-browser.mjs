// #1966: edits made elsewhere can arrive faster than the editor draws one. The shown slide follows at once, an edit of another slide draws
// nothing on the canvas, and the slide list, the panels and the check follow in one update for all of them.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const app = await startStudioPage();
const { page, errors } = app;
page.setDefaultTimeout(60000);
const deck = { name: "Stream", language: "en-US", design: { theme: "studio", fontScheme: "roboto" }, slides: Array.from({ length: 30 }, (_, at) => ({ id: `s${at}`, title: `Section ${at}`, blocks: [{ id: `b${at}`, text: `Text of section ${at}, steady in every region.` }] })) };
try {
  const found = await page.evaluate(async (document) => {
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    let renders = 0, syncs = 0;
    const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document, layout: "studio" });
    ed.on("render", () => { renders += 1; });
    ed.on("sync", () => { syncs += 1; });
    await ed.ready;
    await ed.review.whenIdle();
    await pause(100);
    const canvas = () => window.document.querySelector(".opf-canvas-preview").textContent.replace(/\s+/g, " ");
    const card = (at) => window.document.querySelectorAll(".slide-card")[at].textContent;
    const remote = (path, value, op = "replace") => ed.session.applyPatch([{ op, path, ...(value === undefined ? {} : { value }) }], { origin: "remote" });
    const out = {};

    // Twenty edits of other slides: no drawing of the canvas, one update, and the check waits for it.
    renders = syncs = 0;
    const checked = ed.review.validation;
    for (let round = 0; round < 20; round += 1) { remote(`/slides/${1 + round % 5}/title`, `Other ${round}`); await pause(10); }
    out.others = { renders, document: ed.session.snapshot().presentation.slides[5].title, checkedMeanwhile: ed.review.validation !== checked };
    await ed.whenIdle();
    out.settled = { syncs, renders, card: card(5) };
    await ed.review.whenIdle();
    out.checkedAfter = ed.review.validation !== checked;

    // The shown slide: drawn before the call returns, then again soon while edits keep coming, the last one always.
    await pause(100);
    remote("/slides/@s0/title", "Shown first");
    out.shownAtOnce = canvas().includes("Shown first");
    renders = 0;
    for (let round = 0; round < 30; round += 1) remote("/slides/0/title", `Shown ${round}`);
    out.burst = renders;
    await ed.whenIdle();
    out.shownLast = canvas().includes("Shown 29");

    // What is not a slide can change every slide's look.
    await pause(100);
    const before = window.document.querySelector(".opf-canvas-preview").innerHTML;
    remote("/design/colorScheme", "burnt-orange", "add");
    out.design = window.document.querySelector(".opf-canvas-preview").innerHTML !== before;
    await ed.whenIdle();

    // An edit of this person ends the wait: everything is up to date when it returns.
    remote("/slides/3/title", "Theirs");
    ed.session.set("/slides/4/title", "Mine");
    await ed.whenIdle();
    out.own = [card(3), card(4)];

    // The shown slide is removed while others change.
    remote("/slides/2/title", "Before the removal");
    remote("/slides/0", undefined, "remove");
    await ed.whenIdle();
    out.removed = { count: window.document.querySelectorAll(".slide-card").length, canvas: canvas() };

    // An editor taken away meanwhile leaves nothing behind.
    remote("/slides/2/title", "Last");
    const idle = ed.whenIdle();
    ed.destroy();
    out.destroyed = await Promise.race([Promise.resolve(idle).then(() => true), pause(2000).then(() => false)]);
    await pause(400);
    return out;
  }, deck);
  console.log(JSON.stringify(found));
  assert.equal(found.others.renders, 0, "an edit of another slide does not draw the shown one");
  assert.match(found.others.document, /^Other/);
  assert.equal(found.others.checkedMeanwhile, false, "the check waits while edits arrive");
  assert.ok(found.settled.syncs <= 4, `twenty edits took ${found.settled.syncs} updates`);
  assert.match(found.settled.card, /Other 19/);
  assert.equal(found.checkedAfter, true);
  assert.equal(found.shownAtOnce, true);
  assert.ok(found.burst <= 2, `thirty edits at once drew the slide ${found.burst} times`);
  assert.equal(found.shownLast, true);
  assert.equal(found.design, true);
  assert.match(found.own[0], /Theirs/);
  assert.match(found.own[1], /Mine/);
  assert.equal(found.removed.count, 29);
  assert.match(found.removed.canvas, /Other/);
  assert.equal(found.destroyed, true);
  assert.deepEqual(errors, []);
  console.log("remote-stream-browser: ok");
} finally { await app.close(); }
