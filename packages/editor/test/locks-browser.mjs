// opf#1434 in the Studio: a locked slide or block switches its controls off and says why, and the padlock locks and unlocks what is selected.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage();
const { page, errors } = app;
const ev = (fn, arg) => page.evaluate(fn, arg);
const deck = {
  name: "Offer", language: "en-US", design: { theme: "studio", fontScheme: "roboto" },
  slides: [
    { id: "offer", title: "Move every store in ten weeks", blocks: [{ id: "a", text: "We start with twelve stores in the north." }, { id: "b", text: "Prices hold until 30 June.", locked: true }] },
    { id: "terms", title: "Terms", locked: true, blocks: [{ id: "c", text: "Payment within 30 days." }, { id: "d", text: "Either side may stop with a month of notice." }] },
    { id: "steps", title: "Next steps", locked: "design", list: ["Sign the offer", "Meet the team"] },
  ],
};
try {
  await ev(async (document) => { const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document, layout: "studio" }); await ed.ready; }, deck);
  const state = (id) => ev((id) => { const info = window.ed.commands.list().find((command) => command.id === id); return [info.enabled, info.reason]; }, id);
  const read = () => ev(() => window.ed.session.presentation);
  const lock = page.locator(".opf-studio-lock");
  const reason = "Slide 2 is locked: only its variables can be filled in.";

  // A locked slide.
  await ev(() => window.ed.goTo(1));
  await ev(() => window.ed.select("slides.1.blocks.0"));
  for (const id of ["studio.text.edit", "studio.convert.quote"]) assert.deepEqual(await state(id), [false, reason], id);
  for (const id of ["studio.delete", "studio.cut", "studio.move.later", "studio.group", "studio.insert.chart", "studio.slide.delete", "studio.slide.hide"]) { const [on, why] = await state(id); assert.equal(on, false, id); assert.match(why, /^Slide 2 is locked: /u, id); }
  for (const id of ["studio.copy", "studio.slide.new", "studio.slide.duplicate"]) assert.equal((await state(id))[0], true, id);
  assert.equal(await page.locator(".opf-studio-design-notice").innerText(), reason);
  assert.equal(await page.locator(".opf-studio-design-body[inert]").count(), 1);
  assert.equal(await lock.getAttribute("aria-label"), "Block: locked");
  await page.locator(".opf-canvas-preview svg").getByText("Payment within").first().dblclick({ force: true });
  await page.keyboard.type("x");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Delete");
  assert.deepEqual(await read(), deck, "nothing changed by hand");
  assert.deepEqual(await page.locator(".slide-card .slide-lock").evaluateAll((all) => all.map((mark) => mark.getAttribute("aria-label"))), ["Locked", "Design locked"]);
  if (shot) { await page.waitForTimeout(500); await page.screenshot({ path: `${shot}/locked.png` }); }

  // Unlock the slide with the padlock: one undo step, and everything works again.
  await ev(() => window.ed.select("slides.1"));
  assert.equal(await lock.getAttribute("aria-label"), "Slide: locked");
  await lock.click();
  assert.deepEqual(await page.locator('[role="menuitemcheckbox"][aria-checked="true"]').allInnerTexts().then((all) => all.map((text) => text.split("\n")[0])), ["Locked"]);
  if (shot) await page.screenshot({ path: `${shot}/menu.png` });
  await page.getByRole("menuitemcheckbox", { name: /^Not locked/u }).click();
  assert.equal("locked" in (await read()).slides[1], false);
  assert.equal(await page.locator(".opf-studio-design-notice").isVisible(), false);
  assert.equal(await page.locator(".opf-studio-design-body[inert]").count(), 0);
  await ev(() => window.ed.session.undo());
  assert.deepEqual(await read(), deck);

  // A design lock: the words change, the look does not.
  await ev(() => window.ed.goTo(2));
  await ev(() => window.ed.select("slides.2.title"));
  assert.equal((await state("studio.text.edit"))[0], true);
  assert.match((await state("studio.insert.chart"))[1], /its design/u);
  assert.equal(await page.locator(".opf-studio-layers .opf-studio-row-lock, .opf-studio-row .opf-studio-row-lock").first().getAttribute("aria-label"), "Design locked");

  // Lock one block from the command, in an open slide; its neighbor stays open.
  await ev(() => window.ed.goTo(0));
  await ev(() => window.ed.select("slides.0.blocks.0"));
  assert.equal((await state("studio.delete"))[0], true);
  assert.equal((await state("studio.unlock"))[1], "This is not locked.");
  await ev(() => window.ed.commands.run("studio.lock"));
  assert.equal((await read()).slides[0].blocks[0].locked, true);
  assert.equal((await state("studio.delete"))[0], false);
  assert.equal((await state("studio.duplicate"))[0], true, "a copy is a new block");
  await ev(() => window.ed.commands.run("studio.unlock"));
  assert.equal("locked" in (await read()).slides[0].blocks[0], false);
  assert.deepEqual(errors, []);
  console.log("locks in the Studio: ok");
} finally {
  await app.close();
}
