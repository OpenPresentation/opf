import assert from "node:assert/strict";
import { startStudioPage, studioDeck } from "./support/studio-page.mjs";

const app = await startStudioPage({ bundle: { extraEntry: `
  import { mountStudioPanel, mountObjectStudio, contentStudios } from './src/object-studio.js';
  import { studioKinds, studioExamples } from './src/studio-catalog.js';
  window.catalog = { studioKinds, studioExamples, contentStudios };
  window.panel = mountStudioPanel;
  window.deckStudio = document => mountObjectStudio(window.makeHost("deck"), contentStudios.deck, {
    ...window.base(), examples: [{label:"Test",document}]
  });
` } });
const { page, errors } = app;
const ev = (fn, arg) => page.evaluate(fn, arg);
try {
  const deck = studioDeck();
  const blocks = deck.slides.at(-1).blocks;
  blocks.push({ ...structuredClone(blocks[0]), id: "second" });
  deck.slides = [deck.slides.at(-1)];
  const path = "slides.0.blocks.2.chart";
  await ev(async document => {
    const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document });
    await ed.ready;
    ed.select("slides.0.blocks.2.chart");
    window.a = window.panel(window.makeHost("a"), ed, "chart");
    window.b = window.panel(window.makeHost("b"), ed, "chart");
    window.c = window.panel(window.makeHost("c"), ed, "table");
  }, deck);
  const field = id => page.locator("#" + id + " select[data-studio-field=Legend]");
  await field("a").waitFor({timeout:5000});
  assert.equal(await ev(() => window.a.selectedObject), path);
  assert.equal(await ev(() => window.c.selectedObject), undefined);
  assert.equal(await ev(() => window.ed.session.canUndo), false);
  await ev(async document => {
    const other = window.other = window.opfWs.createOpfEditor(window.makeHost("other"), {
      ...window.base(), layout: "canvas", document,
    });
    await other.ready;
    window.side = window.panel(window.makeHost("side"), other, "chart");
    other.select("slides.0.blocks.2.chart");
  }, deck);
  await field("side").waitFor({timeout:5000});
  await field("a").selectOption("left");
  assert.equal(await field("b").inputValue(), "left");
  assert.deepEqual(await ev(() => window.other.getDocument()), deck);
  assert.equal(await ev(() => window.other.session.canUndo), false);
  await field("side").selectOption("right");
  assert.equal(await field("a").inputValue(), "left");
  await ev(() => window.other.destroy());
  const changed = await ev(() => JSON.parse(window.ed.readSource().text));
  assert.equal(changed.slides[0].blocks[2].chart.legend, "left");
  assert.deepEqual(changed.slides[0].blocks[0], blocks[0]);
  assert.equal(await page.locator("#host .opf-canvas-preview svg").count() > 0, true);
  await page.locator("#b details").first().locator("summary").click();
  assert.equal(JSON.parse(await page.locator('#b pre[aria-label="Object JSON"]').innerText()).legend, "left");
  await page.locator("#a").getByRole("button", { name: "Edit data" }).click();
  assert.equal(await page.locator("#a .opf-object-tools").isVisible(), true);
  await ev(() => window.ed.setReadOnly(true));
  assert.equal(await page.locator("#a .opf-object-tools").isVisible(), false);
  assert.equal(await field("b").count(), 0);
  await ev(() => window.ed.setReadOnly(false));
  assert.equal(await field("b").inputValue(), "left");
  await ev(() => { window.a.destroy(); window.a.destroy(); window.ed.undo(); });
  assert.equal(await page.locator("#a > *").count(), 0);
  assert.deepEqual(await ev(() => window.ed.getDocument()), deck);
  assert.equal(await ev(() => window.ed.session.canUndo), false);
  await ev(() => window.ed.redo());
  assert.equal(await field("b").inputValue(), "left");
  await ev(() => window.ed.setSourceText('{"slides":', { rebase: false }));
  assert.equal(await field("b").count(), 0);
  await page.locator("#b").getByRole("button", {name:"Show first error"}).click();
  assert.equal(await ev(() => window.ed.readSource().text), '{"slides":');
  await ev(doc => window.ed.setSourceText(JSON.stringify(doc), { rebase: false }), changed);
  await ev(() => window.ed.select("slides.0.blocks.1.table"));
  assert.equal(await ev(() => window.c.selectedObject), "slides.0.blocks.1.table");
  assert.equal(await field("b").count(), 0);
  await ev(() => window.b.selectObject("slides.0.blocks.2.chart"));
  await ev(() => window.ed.session.applyPatch([{ op: "move", from: "/slides/0/blocks/2", path: "/slides/0/blocks/0" }]));
  assert.equal(await ev(() => window.b.selectedObject), "slides.0.blocks.0.chart");
  await ev(() => window.ed.session.applyPatch([{ op: "remove", path: "/slides/0/blocks/0" }]));
  assert.equal(await ev(() => window.b.selectedObject), undefined);
  assert.equal(await field("b").count(), 0);
  await ev(() => { window.ed.destroy(); });
  assert.equal(await page.locator("#b > *, #c > *").count(), 0);
  await ev(async doc => {
    window.full = window.deckStudio(doc);
    await window.full.editor.ready;
    window.full.editor.select("slides.0.blocks.2.chart");
  }, deck);
  const toggle = page.getByRole("button", {name:"Chart controls",exact:true});
  await toggle.click();
  const panel = page.getByRole("region", {name:"Chart controls"});
  await panel.getByRole("combobox", {name:"Legend"}).selectOption("right", {timeout:5000});
  assert.equal(await page.getByRole("button", { name: "Copy deck", exact: true }).count(), 1);
  assert.equal(await page.getByRole("button", { name: "Show in source", exact: true }).count(), 1);
  assert.equal(await ev(() => window.full.editor.getDocument().slides[0].blocks[2].chart.legend), "right");
  await toggle.click();
  assert.equal(await panel.count(), 0);
  await ev(() => window.full.editor.undo());
  assert.deepEqual(await ev(() => window.full.editor.getDocument()), deck);
  const more = page.getByRole("combobox", {name:"More controls"});
  assert.equal(await more.locator("option", {hasText:"Diagram Studio"}).count(), 0);
  await more.selectOption({label:"Slide Studio"});
  const slide = page.getByRole("region", {name:"Slide controls"});
  await slide.getByRole("combobox", {name:"In slideshow"}).selectOption("No", {timeout:5000});
  assert.equal(await ev(() => window.full.editor.getDocument().slides[0].hidden), true);
  await more.selectOption({label:"Close panel"});
  assert.equal(await slide.count(), 0);
  await ev(() => window.full.editor.undo());
  assert.deepEqual(await ev(() => window.full.editor.getDocument()), deck);
  await page.getByRole("button", {name:"Table controls",exact:true}).click();
  await page.getByRole("region", {name:"Table controls"}).getByRole("button", {name:"Edit data"}).click({timeout:5000});
  assert.equal(await page.locator("#deck .opf-object-tools").isVisible(), true);
  await ev(() => window.full.editor.setSourceText('{"slides":', { rebase: false }));
  assert.equal(await page.getByRole("button", {name:"Show first error"}).count(), 1);
  await ev(() => window.full.destroy());
  assert.equal(await page.locator("#deck > *").count(), 0);
  const count = await ev(async () => {
    const { studioKinds, studioExamples, contentStudios } = window.catalog;
    const root = window.makeHost("sidebar");
    const ed = window.opfWs.createOpfEditor(window.makeHost(), {
      ...window.base(), document: studioExamples("chart")[0].document, layout: "source",
    });
    await ed.ready;
    for (const kind of studioKinds) {
      const doc = structuredClone(studioExamples(kind)[0].document);
      if (kind === "dataset") doc.datasets["orders.2026"] = Object.values(doc.datasets)[0];
      if (!ed.setDocument(doc)) throw Error("Could not open " + kind);
      const before = ed.readSource().text;
      const panel = window.panel(root, ed, kind);
      const target = contentStudios[kind].objects(ed.getDocument(), 0).at(-1);
      if (!panel.selectObject(target.path)) throw Error("Selection failed for " + kind);
      await Promise.resolve();
      if (panel.selectedObject !== target.path) throw Error("Lost selection for " + kind);
      const inspector = root.querySelector(".opf-object-panel > details");
      inspector.open = true;
      inspector.dispatchEvent(new Event("toggle"));
      const source = inspector.querySelector("pre").textContent;
      if (!source || source.includes("Select a ")) throw Error("Missing inspector for " + kind);
      if (root.querySelector(".opf-object-editor, [data-studio-field=Example]")) throw Error("Nested editor for " + kind);
      panel.destroy();
      if (ed.destroyed || root.childElementCount || ed.readSource().text !== before) throw Error("Mutated host for " + kind);
    }
    ed.destroy();
    return studioKinds.length;
  });
  assert.equal(count, 47);
  assert.deepEqual(errors, []);
  console.log("Studio panels share selection, drafts, inspection and undo without owning the host.");
} finally { await app.close(); }
