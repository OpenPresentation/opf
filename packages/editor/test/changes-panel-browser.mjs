// CE-08, CE-09, CE-15: the Changes panel in the Studio: suggestions, a comparison and a merge, by mouse and keyboard.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage({ bundle: { extraEntry: `
  import { createProposal, createMerge } from './src/changes.js';
  import { createChangesPanel } from './src/changes-panel.js';
  window.changes = { createProposal, createMerge, createChangesPanel };
` } });
const { page, errors } = app;
const ev = (fn, arg) => page.evaluate(fn, arg);
const deck = {
  name: "Quarterly review", language: "en-US", design: { theme: "studio", fontScheme: "roboto" },
  slides: [
    { id: "intro", title: "Sales grew in the third quarter", text: "Revenue is up in every region." },
    { id: "regions", title: "Regions", blocks: [{ id: "west", text: "West grew the most" }, { id: "east", text: "East is flat" }] },
    { id: "next", title: "Next steps", list: ["Hire two people", "Open the Denver office"] },
  ],
};
const edited = (edit) => { const next = structuredClone(deck); edit(next); return next; };
try {
  await ev(async (document) => {
    const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document, layout: "studio", studio: { hostPanels: [{ id: "changes", label: "Changes", mount(element, editor) {
      window.done = [];
      window.panel = window.changes.createChangesPanel(element, { editor: editor.session, goToSlide: (index) => editor.goTo(index), onDone: (result) => window.done.push(result.kind) });
      return () => window.panel.destroy();
    } }] } });
    await ed.ready;
  }, deck);
  await page.getByRole("tab", { name: "Changes" }).click();
  const panel = page.locator(".opf-changes");
  const read = () => ev(() => window.ed.session.presentation);

  // Suggestions: accept one by keyboard, reject one, accept the rest, take it all back.
  const suggested = edited((next) => {
    next.slides[0].title = "Sales grew 14% in the third quarter";
    next.slides[1].blocks[1].text = "East held steady after two weak quarters";
    delete next.slides[2].list;
    next.slides[2].timeline = { events: [{ when: "October", what: "Hire two people" }, { when: "January", what: "Open the Denver office" }] };
    next.slides.push({ id: "thanks", title: "Thank you" });
  });
  await ev((document) => window.panel.showProposal(window.proposal = window.changes.createProposal(window.ed.session, { document, title: "Suggested changes", author: "Dana" })), suggested);
  assert.match(await panel.innerText(), /From Dana\. 1 slide added and 3 slides edited\./u);
  assert.equal(await panel.locator('[data-status="pending"]').count(), 4);
  if (shot) await page.screenshot({ path: `${shot}/changes-suggestions.png` });
  await panel.getByRole("button", { name: "Accept: Title changed" }).focus();
  await page.keyboard.press("Enter");
  assert.equal((await read()).slides[0].title, suggested.slides[0].title);
  assert.equal(await ev(() => document.activeElement.getAttribute("aria-label")), "Accept: Text changed", "the next decision has the focus");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  assert.equal(await panel.locator('[data-status="rejected"]').count(), 1);
  if (shot) await page.screenshot({ path: `${shot}/changes-decided.png` });
  await panel.getByRole("button", { name: "Text changed", exact: true }).click();
  assert.equal(await ev(() => window.ed.slideIndex), 1, "a click on a change shows its slide");
  await panel.getByRole("button", { name: "Accept all 2" }).click();
  assert.equal(await panel.locator(".opf-changes-error").innerText(), "");
  assert.deepEqual((await read()).slides.map((slide) => slide.title), ["Sales grew 14% in the third quarter", "Regions", "Next steps", "Thank you"]);
  assert.equal((await read()).slides[1].blocks[1].text, "East is flat");
  assert.deepEqual(await ev(() => window.done), ["proposal"]);
  await ev(() => window.ed.session.undo());
  assert.equal(await panel.locator('[data-status="pending"]').count(), 2, "an undone change is open again");
  await ev(() => window.ed.session.undo());
  assert.deepEqual(await read(), deck);

  // What changed between two versions.
  await ev(({ before, after }) => window.panel.showComparison({ before, after, title: "Since Monday" }), { before: deck, after: suggested });
  assert.equal(await panel.locator(".opf-changes-row").count(), 4);
  assert.equal(await panel.getByRole("button", { name: /Accept/u }).count(), 0);
  if (shot) await page.screenshot({ path: `${shot}/changes-compare.png` });

  // Two people's versions.
  await ev(() => { window.ed.session.set("slides.0.title", "A strong third quarter"); window.ed.session.set("slides.2.title", "What we do next"); });
  await ev(({ base, theirs }) => window.panel.showMerge(window.changes.createMerge(window.ed.session, { base, theirs }), { title: "Merge Dana's version" }), { base: deck, theirs: suggested });
  const merge = panel.locator(".opf-changes-foot button").first();
  assert.equal(await merge.innerText(), "1 left to choose");
  assert.equal(await merge.isDisabled(), true);
  if (shot) await page.screenshot({ path: `${shot}/changes-merge.png` });
  await panel.getByRole("button", { name: "Keep mine: A strong third quarter" }).click();
  assert.equal(await panel.locator('[data-side="mine"]').getAttribute("aria-pressed"), "true");
  assert.equal(await ev(() => document.activeElement.dataset.side), "mine", "the focus stays on the choice");
  await merge.click();
  assert.deepEqual((await read()).slides.map((slide) => slide.title), ["A strong third quarter", "Regions", "What we do next", "Thank you"]);
  assert.equal((await read()).slides[1].blocks[1].text, "East held steady after two weak quarters");
  assert.deepEqual(errors, []);
  console.log("changes panel: ok");
} finally {
  await app.close();
}
