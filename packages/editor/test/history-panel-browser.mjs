// CE-27: the History tab of the Studio: the steps of the session, going back and forward to one, and the versions a host has saved.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage({ bundle: { extraEntry: `
  import { historyPanel } from './src/history-panel.js';
  window.historyPanel = historyPanel;
` } });
const { page, errors } = app;
page.setDefaultTimeout(8000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const deck = { name: "Review", language: "en-US", design: { theme: "studio", fontScheme: "roboto" }, slides: [{ id: "one", title: "Sales grew", blocks: [{ id: "a", text: "Every region is up" }] }, { id: "two", title: "Regions", blocks: [{ id: "b", text: "West grew the most" }] }] };
const older = { ...deck, slides: [{ ...deck.slides[0], title: "Sales were flat" }] };
try {
  await ev(async ({ document, older }) => {
    const store = window.store = [{ id: "v1", title: "Before the board meeting", author: "Dana", savedAt: "2026-05-04T09:30:00Z", document: older }];
    const versions = { list: async () => store, load: async (id) => store.find((version) => version.id === id).document, save: async (document) => { store.unshift({ id: `v${store.length + 1}`, title: "Saved by hand", document }); } };
    const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document, layout: "studio", studio: { hostPanels: [window.historyPanel({ versions, locale: "en-US" })] } });
    await ed.ready;
  }, { document: deck, older });
  await page.getByRole("tab", { name: "History" }).click();
  const panel = page.locator(".opf-history"), steps = panel.locator(".opf-history-step"), read = () => ev(() => window.ed.session.presentation), labels = () => steps.locator(".opf-changes-label").allInnerTexts();
  assert.deepEqual(await labels(), ["Opened the deck"]);

  await ev(() => { const { session } = window.ed; session.set("/slides/0/title", "Sales grew 14%"); session.set("/slides/1/blocks/0/text", "West and East grew"); session.applyPatch([{ op: "add", path: "/slides/-", value: { id: "three", title: "Next steps" } }], { label: "New slide" }); });
  assert.deepEqual(await labels(), ["New slide", "Text changed", "Title changed", "Opened the deck"]);
  assert.match(await steps.first().innerText(), /Now/u);

  // Back two steps in one click, by keyboard; the undone steps stay in the list; then forward again.
  await steps.nth(2).focus();
  await page.keyboard.press("Enter");
  assert.deepEqual((await read()).slides.map((slide) => slide.title), ["Sales grew 14%", "Regions"]);
  assert.equal((await read()).slides[1].blocks[0].text, "West grew the most");
  assert.deepEqual(await labels(), ["New slide", "Text changed", "Title changed", "Opened the deck"]);
  assert.equal(await panel.locator('[data-undone="true"]').count(), 2);
  assert.equal(await ev(() => document.activeElement.getAttribute("aria-current")), "step");
  await steps.first().click();
  assert.equal((await read()).slides.length, 3);
  if (shot) await page.screenshot({ path: `${shot}/history.png` });

  // A new edit after going back drops the undone steps.
  await steps.nth(1).click();
  await ev(() => window.ed.session.set("/slides/0/title", "Sales grew 15%"));
  assert.deepEqual(await labels(), ["Title changed", "Text changed", "Title changed", "Opened the deck"]);

  // Someone else's edit is no step here, and going back leaves it in the deck.
  await ev(() => window.ed.session.applyPatch([{ op: "replace", path: "/slides/1/title", value: "Theirs" }], { origin: "remote" }));
  assert.deepEqual(await labels(), ["Title changed", "Text changed", "Title changed", "Opened the deck"]);
  await steps.last().click();
  assert.equal((await read()).slides[1].title, "Theirs");
  assert.notEqual((await read()).slides[0].title, "Sales grew 15%");
  await steps.first().click();
  assert.equal((await read()).slides[0].title, "Sales grew 15%");
  assert.deepEqual(await labels(), ["Title changed", "Text changed", "Title changed", "Opened the deck"]);

  // What changed since the deck was opened, and since a saved version; bringing one back is a step like any other.
  await panel.getByRole("button", { name: "What changed since the deck was opened" }).click();
  assert.match(await page.locator(".opf-history-compare").innerText(), /2 slides edited\./u);
  await page.getByRole("button", { name: "Back to history" }).click();
  await panel.getByRole("button", { name: "Compare with Before the board meeting" }).click();
  await page.locator(".opf-history-compare .opf-changes-row").first().waitFor();
  assert.match(await page.locator(".opf-history-compare").innerText(), /1 slide added and 1 slide edited\./u);
  if (shot) await page.screenshot({ path: `${shot}/history-compare.png` });
  await page.getByRole("button", { name: "Back to history" }).click();
  await panel.getByRole("button", { name: "Save a version" }).click();
  await panel.getByRole("button", { name: "Bring back Saved by hand" }).waitFor();
  await panel.getByRole("button", { name: "Bring back Before the board meeting" }).click();
  await page.waitForFunction(() => window.ed.session.presentation.slides.length === 1);
  assert.equal((await labels())[0], "Brought back Before the board meeting");
  await ev(() => window.ed.session.undo());
  assert.equal((await read()).slides[0].title, "Sales grew 15%");
  assert.deepEqual(errors, []);
  console.log("history-panel-browser: ok");
} finally { await app.close(); }
