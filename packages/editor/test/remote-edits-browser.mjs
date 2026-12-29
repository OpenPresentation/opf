// Someone else's edits arrive while a person works on the canvas: what is being typed, the caret and the selection stay.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const app = await startStudioPage();
const { page, errors } = app;
page.setDefaultTimeout(8000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const deck = { name: "Together", language: "en-US", design: { theme: "studio", fontScheme: "roboto" }, slides: [
  { id: "one", title: "Opening", blocks: [{ id: "a", text: "Every region is up" }] },
  { id: "two", title: "Sales grew in Europe", blocks: [{ id: "b", text: "West grew the most" }, { id: "c", text: ["West ", { text: "grew", bold: true }, " the most"] }] },
] };
const remote = (patches) => ev((patches) => { window.ed.session.applyPatch(patches, { origin: "remote" }); }, patches);
const slides = () => ev(() => window.ed.session.presentation.slides);
const state = () => ev(() => {
  const input = document.activeElement, { canvas } = window.ed;
  return { path: canvas.editingPath, slide: canvas.slideIndex, shown: window.ed.slideIndex, value: input.value, at: [input.selectionStart, input.selectionEnd] };
});
const frame = () => ev(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const open = async (path) => {
  await ev(async (document) => {
    window.ed?.destroy();
    const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document, layout: "studio", slideIndex: 1 });
    await ed.ready;
  }, deck);
  await page.locator(".opf-canvas-preview > svg").waitFor();
  if (path) await ev((path) => window.ed.canvas.beginEdit(path), path);
};
const added = [{ op: "add", path: "/slides/0", value: { id: "new", title: "New first slide" } }, { op: "replace", path: "/slides/@two/blocks/@b/text", value: "East grew the most" }];
try {
  // The slide being typed on moves down and another block of it changes: the typing goes on where it was.
  await open("slides.1.title");
  await page.keyboard.press("Home");
  await page.keyboard.type("Our ");
  await frame();
  await remote(added);
  await frame();
  assert.deepEqual(await state(), { path: "slides.2.title", slide: 2, shown: 2, value: "Our Sales grew in Europe", at: [4, 4] });
  await page.keyboard.type("big ");
  // The same text changes too, in other words: both are kept.
  await remote([{ op: "replace", path: "/slides/@two/title", value: "Sales grew in Asia" }]);
  await page.keyboard.type("new ");
  await ev(() => window.ed.canvas.commit());
  let [, , two] = await slides();
  assert.equal(two.title, "Our big new Sales grew in Asia");
  assert.equal(two.blocks[0].text, "East grew the most");
  await ev(() => window.ed.session.undo());
  assert.equal((await slides())[2].title, "Sales grew in Asia", "undo takes back only what this person typed");

  // Both change the same word: the one typed last stays, and undo brings the other back.
  await ev(() => window.ed.canvas.beginEdit("slides.2.title"));
  await page.keyboard.type("Revenue fell");
  await remote([{ op: "replace", path: "/slides/@two/title", value: "Profit grew in Asia" }]);
  await ev(() => window.ed.canvas.commit());
  assert.equal((await slides())[2].title, "Revenue fell");
  await ev(() => window.ed.session.undo());
  assert.equal((await slides())[2].title, "Profit grew in Asia");

  // An edit given up, or that changed nothing, leaves the other person's words.
  await ev(() => window.ed.canvas.beginEdit("slides.2.title"));
  await remote([{ op: "replace", path: "/slides/@two/title", value: "Theirs" }]);
  await ev(() => window.ed.canvas.commit());
  assert.equal((await slides())[2].title, "Theirs");

  // Formatted text.
  await open("slides.1.blocks.1.text");
  await page.keyboard.press("End");
  await page.keyboard.type(" again");
  await frame();
  await remote(added);
  await remote([{ op: "replace", path: "/slides/@two/blocks/@c/text", value: ["East ", { text: "grew", bold: true }, " the most"] }]);
  await frame();
  assert.equal((await state()).path, "slides.2.blocks.1.text");
  await page.keyboard.type("!");
  await ev(() => window.ed.canvas.commit());
  assert.deepEqual((await slides())[2].blocks[1].text, ["East ", { text: "grew", bold: true }, " the most again!"]);

  // The slide being typed on is removed: the edit ends, and says why.
  await open("slides.1.title");
  await page.keyboard.type("Lost");
  await remote([{ op: "remove", path: "/slides/@two" }]);
  assert.equal(await ev(() => window.ed.canvas.editingPath), null);
  assert.deepEqual((await slides()).map((slide) => slide.title), ["Opening"]);

  // With nothing being typed, the slide on show and the selected block stay the same ones.
  await open();
  const box = await page.locator('[data-canvas-target][data-opf-path="slides.1.blocks.0.text"]').boundingBox();
  await page.mouse.click(box.x + 20, box.y + 10);
  const selected = await ev(() => window.ed.selection);
  await remote(added);
  await frame();
  assert.equal(await ev(() => window.ed.slideIndex), 2);
  assert.deepEqual(selected.map(({ key, path }) => [key, path]), [["/slides/@two/blocks/@b", "/slides/1/blocks/0"]]);
  assert.deepEqual((await ev(() => window.ed.selection)).map(({ key, path }) => [key, path]), [["/slides/@two/blocks/@b", "/slides/2/blocks/0"]]);
  assert.deepEqual(errors, []);
  console.log("remote-edits-browser: ok");
} finally { await app.close(); }
