// The Studio asks and lists in its side panel or in a bar of its own; nothing it opens stands over the page as a modal.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage();
const { page, errors } = app;
const ev = (fn, arg) => page.evaluate(fn, arg);
page.setDefaultTimeout(8000);
let native = 0;
page.on("dialog", (dialog) => { native += 1; dialog.dismiss(); });
const deck = { name: "Quarterly review", language: "en-US", design: { theme: "studio", fontScheme: "roboto" }, slides: [{ id: "one", title: "Sales grew", text: "In every region." }, { id: "two", title: "Two columns", layout: "two-column", blocks: [{ id: "l", text: "Left" }, { id: "r", text: "Right" }] }] };
const side = page.locator(".opf-studio-side");
const run = (id) => ev((id) => { window.ed.commands.run(id); }, id);
/** The one side panel is open, in the right panel's place, and no modal is anywhere. */
async function inSide(name) {
  await side.waitFor();
  const at = await ev(() => ({ count: document.querySelectorAll(".opf-studio-side").length, right: Boolean(document.querySelector(".opf-studio-right > .opf-studio-side")), modal: [...document.querySelectorAll("dialog[open], [aria-modal=true]")].filter((node) => node.getClientRects().length).length, focus: Boolean(document.activeElement.closest(".opf-studio-side")) }));
  assert.deepEqual(at, { count: 1, right: true, modal: 0, focus: true }, name);
  if (shot) await page.screenshot({ path: `${shot}/${name}.png` });
}
const gone = async (name) => { assert.equal(await side.count(), 0, name); assert.ok(await page.locator(".opf-studio-tabs").isVisible(), `${name}: Design and Review are back`); };
try {
  await ev(async (deck) => { const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document: deck, layout: "studio" }); await ed.ready; }, deck);

  await page.locator(".opf-studio-box").first().focus();
  await page.keyboard.press("Shift+Slash");
  await inSide("shortcuts");
  // The slide stays usable beside it, and one panel takes the other's place.
  await run("studio.insert.video");
  await inSide("video");
  await page.getByRole("textbox", { name: "Video address" }).fill("https://video.example/talk.mp4");
  await page.getByRole("button", { name: "Insert video" }).click();
  await gone("a video");
  assert.match(JSON.stringify(await ev(() => window.ed.session.presentation.slides[0])), /talk\.mp4/);
  await ev(() => window.ed.session.undo());

  // A section's name, from the slide list's own menu.
  await page.locator(".slide-card").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: /Add section here/ }).click();
  await inSide("section");
  await page.keyboard.press("Escape");
  await gone("a section");

  // The agent handoff.
  await page.getByRole("button", { name: /^Export/ }).first().click();
  await page.locator('.opf-export-item[data-kind="agent"]').click();
  await inSide("handoff");
  await page.keyboard.press("Escape");
  await gone("the handoff");

  // The Design tab takes the panel back.
  await run("studio.insert.video");
  await inSide("video-again");
  await ev(() => window.ed.showPanel("review"));
  await gone("another panel");

  // Leaving a layout with unsaved changes asks in the layout's bar.
  await ev(() => { window.ed.setSlide(1); });
  await run("studio.layout.edit");
  await page.locator("[data-handoff=back]").waitFor();
  const before = await ev(() => window.ed.view);
  assert.equal(before, "layouts");
  await page.locator(".opf-studio-layouts input[type=text]").first().fill("My columns");
  await page.keyboard.press("Tab");
  await page.locator("[data-handoff=back]").click();
  await page.getByText("This layout has changes you haven't saved.").waitFor();
  if (shot) await page.screenshot({ path: `${shot}/leave.png` });
  await page.getByRole("button", { name: "Keep editing" }).click();
  assert.equal(await ev(() => window.ed.view), "layouts");
  await page.locator("[data-handoff=back]").click();
  await page.getByRole("button", { name: "Leave without saving" }).click();
  assert.equal(await ev(() => window.ed.view), "slide");

  // The crop tool stays with the slide, also on a phone's width.
  for (const width of [1400, 390]) {
    await ev(async (width) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 400, height: 300 });
      canvas.getContext("2d").fillRect(0, 0, 400, 300);
      window.ed.destroy();
      const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost("host", width, 860), { ...window.base(), layout: "studio", document: { name: "Picture", language: "en-US", design: { theme: "studio", fontScheme: "roboto" }, slides: [{ id: "p", title: "One", blocks: [{ id: "i", image: { src: canvas.toDataURL("image/png"), alt: "A square" } }] }] } });
      await ed.ready;
      ed.select("slides.0.blocks.0");
    }, width);
    await page.waitForFunction(() => window.ed.commands.list().find((entry) => entry.id === "studio.image.crop").enabled);
    await run("studio.image.crop");
    await page.locator(".opf-crop").waitFor();
    if (shot) await page.screenshot({ path: `${shot}/crop-${width}.png` });
    assert.deepEqual(await ev(() => { const crop = document.querySelector(".opf-crop"), a = crop.getBoundingClientRect(), b = document.querySelector(".opf-studio-canvasarea").getBoundingClientRect(); return [crop.getAttribute("aria-modal"), a.top >= b.top && a.left >= b.left && a.right <= b.right + 1 && a.bottom <= b.bottom + 1]; }), [null, true], `${width}: inside the slide's area`);
    await page.locator(".opf-crop-apply").waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".opf-crop").waitFor({ state: "detached" });
  }
  assert.equal(native, 0, "no browser prompt");
  assert.deepEqual(errors, []);
  console.log("no popups: ok");
} finally { await app.close(); }
