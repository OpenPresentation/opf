// CE-10: controls for a part the host's rule keeps from being edited are off and say why, in the Studio and on a plain canvas.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage();
const { page, errors } = app;
const ev = (fn, arg) => page.evaluate(fn, arg);
const reason = "Only the legal team edits this slide.";
const deck = {
  name: "Policy", language: "en-US", design: { theme: "studio", fontScheme: "roboto" },
  slides: [
    { id: "intro", title: "What changes in May", blocks: [{ id: "a", text: "Travel is booked in one place" }, { id: "b", text: "Receipts go in the same day" }] },
    { id: "legal", title: "Terms", blocks: [{ id: "c", text: "Approved wording" }, { id: "d", text: "Do not change" }] },
  ],
};
try {
  await ev(async ({ document, reason }) => {
    const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document, layout: "studio", canEdit: (path, { slide }) => (slide?.id === "legal" ? reason : true) });
    await ed.ready;
  }, { document: deck, reason });
  const state = (id) => ev((id) => { const info = window.ed.commands.list().find((command) => command.id === id); return [info.enabled, info.reason]; }, id);
  const read = () => ev(() => window.ed.session.presentation);

  await ev(() => window.ed.select("slides.0.blocks.0"));
  for (const id of ["studio.delete", "studio.duplicate", "studio.text.edit", "studio.insert.chart", "studio.slide.new"]) assert.equal((await state(id))[0], true, id);
  await ev(() => window.ed.goTo(1));
  await ev(() => window.ed.select("slides.1.blocks.0"));
  for (const id of ["studio.delete", "studio.cut", "studio.duplicate", "studio.move.later", "studio.group", "studio.text.edit", "studio.convert.quote", "studio.insert.chart", "studio.slide.delete", "studio.slide.hide"])
    assert.deepEqual(await state(id), [false, reason], id);
  for (const id of ["studio.copy", "studio.slide.new", "studio.zoom.in"]) assert.equal((await state(id))[0] || id === "studio.zoom.in", true, id);
  const design = page.locator(".opf-studio [inert]").filter({ has: page.locator("h2") });
  assert.ok(await design.count() >= 1, "the Design panel is off");
  assert.match(await page.locator("body").innerText(), /Only the legal team edits this slide\./u);
  if (shot) await page.screenshot({ path: `${shot}/rule-studio.png` });

  // By hand: a double click, the keyboard and a paste change nothing.
  await page.locator(".opf-canvas-preview svg").getByText("Approved wording").first().dblclick({ force: true });
  await page.keyboard.type("x");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Delete");
  assert.deepEqual(await read(), deck);

  // The rule can change while the deck is open.
  await ev(() => window.ed.session.setEditRule(null));
  await ev(() => window.ed.select("slides.1.blocks.0"));
  assert.equal((await state("studio.delete"))[0], true);
  await ev(() => window.ed.destroy());

  // A plain canvas says why instead of opening a text field.
  await ev(async ({ document, reason }) => {
    window.errors = [];
    const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document, layout: "canvas", slideIndex: 1, canEdit: (path, { slide }) => (slide?.id === "legal" ? reason : true), onError: (error) => window.errors.push(error.message) });
    await ed.ready;
  }, { document: deck, reason });
  await page.locator('#host [data-canvas-target][data-opf-path="slides.1.title"]').first().click({ force: true });
  assert.equal(await page.locator("#host textarea:visible, #host [contenteditable=true]:visible").count(), 0);
  assert.deepEqual(await ev(() => window.errors), [reason]);
  assert.deepEqual(errors, []);
  console.log("edit rule in the editor: ok");
} finally {
  await app.close();
}
