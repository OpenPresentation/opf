import assert from "node:assert/strict";
import { startStudioPage, studioDeck } from "./support/studio-page.mjs";

const bundle = { extraEntry: `
  import { mountStudioPanel, mountObjectStudio, contentStudios } from './src/object-studio.js';
  import { studioKinds, studioExamples } from './src/studio-catalog.js';
  window.catalog = { studioKinds, studioExamples, contentStudios };
  window.panel = mountStudioPanel;
  window.chartGallery = options => mountObjectStudio(window.makeHost("gallery"), contentStudios.chart, {
    ...window.base(), ...options
  });
  window.deckStudio = document => mountObjectStudio(window.makeHost("deck"), contentStudios.deck, {
    ...window.base(), examples: [{label:"Test",document}]
  });
` };
const app = await startStudioPage({ bundle });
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
  // The raw payload keeps its link. A block for a different presentation
  // contains only the requested fields, in order, without source metadata.
  const revenue = { name: "Revenue", type: "number", format: "$#,##0", role: "measure", unit: "USD" };
  const ref = { dataset: "sales", fields: ["Quarter", "Revenue"] };
  const linked = {
    name: "Sales",
    datasets: { sales: {
      columns: [revenue, "Internal", "Quarter"], rows: [[12, "private", "Q1"], [24, "hidden", "Q2"]],
      datasource: { src: "./internal.csv" }, query: "Internal!A1",
    } },
    slides: [{ title: "Sales", blocks: [{ chart: { type: "column", data: ref } }, { table: { data: ref } }] }],
  };
  await ev(doc => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      writeText: async text => { window.copied = JSON.parse(text); },
    } });
    window.ed.setSourceText(JSON.stringify(doc), { rebase: false });
  }, linked);
  assert.equal(await ev(() => window.b.selectObject("slides.0.blocks.0.chart")), true);
  const copy = async (panel, name) => {
    await page.locator("#" + panel).getByRole("button", { name, exact: true }).click({ timeout: 5000 });
    return ev(() => window.copied);
  };
  const rows = [["Q1", 12], ["Q2", 24]];
  assert.deepEqual(await copy("b", "Copy chart"), linked.slides[0].blocks[0].chart);
  const chartBlock = await copy("b", "Copy block with data");
  assert.deepEqual(chartBlock, { chart: { type: "column", data: { columns: ["Quarter", revenue], rows } } });
  assert.equal(await ev(() => window.c.selectObject("slides.0.blocks.1.table")), true);
  assert.deepEqual(await copy("c", "Copy table"), { data: ref });
  const tableBlock = await copy("c", "Copy block with data");
  assert.deepEqual(tableBlock, { table: { columns: ["Quarter", { name: "Revenue", format: "$#,##0" }], rows } });
  assert.deepEqual(await ev(() => window.ed.getDocument()), linked);
  const fresh = { name: "Fresh", slides: [{ title: "Sales", blocks: [chartBlock, tableBlock] }] };
  await ev(doc => window.ed.setSourceText(JSON.stringify(doc), { rebase: false }), fresh);
  assert.deepEqual(await ev(() => window.ed.getDocument()), fresh);
  assert.equal(await ev(() => window.ed.session.validation.valid), true);
  await ev(() => { window.ed.destroy(); });
  assert.equal(await page.locator("#b > *, #c > *").count(), 0);
  // The same slide can advertise two different charts in the example gallery.
  // A broken selection must not disconnect the account's current save target.
  await ev(async document => {
    const pair = structuredClone(document);
    pair.slides.unshift({ title: "Opening" });
    const anonymous = structuredClone(document);
    for (const block of anonymous.slides[0].blocks) delete block.id;
    anonymous.slides[0].blocks[2].chart.legend = "right";
    window.imports = 0;
    window.galleryStudio = window.chartGallery({
      examples: [
        { label: "Opening", document, initialObject: "slides.0.blocks.2.chart" },
        { label: "Revenue", document: pair, slideIndex: 1, initialObject: "slides.1.blocks.0.chart" },
        { label: "Costs", document: pair, slideIndex: 1, initialObject: "slides.1.blocks.2.chart" },
        { label: "Removed", document: pair, slideIndex: 1, initialObject: "slides.1.blocks.3.chart" },
        { label: "Anonymous", document: anonymous, initialObject: "slides.0.blocks.2.chart" },
      ],
      beforeImport() { window.imports++; },
    });
    await window.galleryStudio.editor.ready;
  }, deck);
  const gallery = page.locator("#gallery");
  const example = gallery.locator("select[data-studio-field=Example]");
  const selection = () => ev(() => [window.galleryStudio.selectedObject, window.galleryStudio.editor.slideIndex, window.imports]);
  assert.deepEqual(await selection(), [path, 0, 0]);
  await example.selectOption("Revenue");
  assert.deepEqual(await selection(), ["slides.1.blocks.0.chart", 1, 1]);
  await gallery.getByRole("button", { name: "Browse examples" }).click();
  const search = gallery.getByRole("searchbox", { name: "Search examples" });
  await search.fill("Costs");
  await search.press("Enter");
  assert.deepEqual(await selection(), ["slides.1.blocks.2.chart", 1, 2]);
  await field("gallery").selectOption("left");
  await example.selectOption("Removed");
  assert.match(await gallery.locator(".opf-object-bar > output").innerText(), /selection is unavailable/);
  assert.deepEqual(await selection(), ["slides.1.blocks.2.chart", 1, 2]);
  const edited = await ev(() => window.galleryStudio.editor.getDocument().slides[1].blocks);
  assert.equal(edited[2].chart.legend, "left");
  assert.deepEqual(edited[0], blocks[0]);
  // Standalone controls and downloads must follow the same ID as embedded panels.
  const reorder = await ev(() => {
    const doc = structuredClone(window.galleryStudio.editor.getDocument());
    doc.slides[1].blocks.reverse();
    return JSON.stringify(doc);
  });
  const replaceSource = async text => {
    await gallery.locator(".cm-content").first().focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(text);
  };
  await replaceSource(reorder);
  await page.waitForFunction(() => window.galleryStudio.editor.getDocument().slides[1].blocks[0].id === "second");
  assert.deepEqual(await selection(), ["slides.1.blocks.0.chart", 1, 2]);
  assert.equal(await field("gallery").inputValue(), "left");
  const removed = JSON.parse(reorder);
  removed.slides[1].blocks.shift();
  await replaceSource(JSON.stringify(removed));
  await page.waitForFunction(() => window.galleryStudio.editor.getDocument().slides[1].blocks.length === 2);
  assert.deepEqual(await selection(), [undefined, 1, 2]);
  assert.equal(await gallery.getByRole("button", { name: "Copy chart", exact: true }).count(), 0);
  const pick = gallery.locator("select[data-studio-field=Object]");
  assert.equal(await pick.inputValue(), "Choose…");
  await ev(() => window.galleryStudio.editor.undo());
  assert.deepEqual(await selection(), ["slides.1.blocks.0.chart", 1, 2]);
  await ev(() => window.galleryStudio.editor.redo());
  await pick.selectOption("slides.1.blocks.1.chart");
  assert.deepEqual(await selection(), ["slides.1.blocks.1.chart", 1, 2]);
  await example.selectOption("Opening");
  assert.deepEqual(await selection(), [path, 0, 3]);
  await example.selectOption("Anonymous");
  const anonymous = await ev(() => window.galleryStudio.editor.getDocument());
  anonymous.slides[0].blocks.reverse();
  await replaceSource(JSON.stringify(anonymous));
  await page.waitForFunction(() => window.galleryStudio.editor.getDocument().slides[0].blocks[0].chart.legend === "right");
  assert.deepEqual(await selection(), ["slides.0.blocks.0.chart", 0, 4]);
  anonymous.slides[0].blocks.push(anonymous.slides[0].blocks[0]);
  await replaceSource(JSON.stringify(anonymous));
  await page.waitForFunction(() => window.galleryStudio.editor.getDocument().slides[0].blocks.length === 4);
  assert.deepEqual(await selection(), [undefined, 0, 4]);
  assert.equal(await pick.inputValue(), "Choose…");
  assert.deepEqual(await ev(() => window.galleryStudio.editor.getDocument()), anonymous);
  await pick.selectOption("slides.0.blocks.0.chart");
  assert.equal(await ev(() => window.galleryStudio.selectObject(null)), true);
  assert.equal(await pick.inputValue(), "Choose…");
  assert.deepEqual(await selection(), [undefined, 0, 4]);
  assert.deepEqual(await ev(() => window.galleryStudio.editor.getDocument()), anonymous);
  await pick.selectOption("slides.0.blocks.0.chart");
  assert.deepEqual(await selection(), ["slides.0.blocks.0.chart", 0, 4]);
  await ev(() => window.galleryStudio.destroy());
  await ev(async doc => {
    window.full = window.deckStudio(doc);
    await window.full.editor.ready;
    window.full.editor.select("slides.0.blocks.2.chart");
  }, deck);
  const toggle = page.getByRole("button", {name:"Chart controls",exact:true});
  // A host can refresh images or finish loading fonts during a keyboard edit.
  // Keep the live input, including its selection and any IME composition.
  const deckFields = page.locator("#deck .opf-object-fields").first();
  await deckFields.locator("summary").click();
  const name = deckFields.getByRole("textbox", { name: "Deck name" });
  await name.fill("Draft title");
  await name.evaluate(input => {
    window.draftInput = input;
    input.setSelectionRange(1, 4);
  });
  await ev(() => window.full.editor.refresh({ images: true }));
  assert.deepEqual(await ev(() => [
    document.activeElement === window.draftInput, window.draftInput.isConnected,
    window.draftInput.selectionStart, window.draftInput.selectionEnd,
  ]), [true, true, 1, 4]);
  assert.equal(await name.inputValue(), "Draft title");
  assert.equal(await ev(() => window.full.editor.session.canUndo), false);
  await deckFields.getByRole("button", { name: "Apply fields" }).click();
  assert.equal(await ev(() => window.full.editor.getDocument().name), "Draft title");
  await ev(() => window.full.editor.undo());
  assert.deepEqual(await ev(() => window.full.editor.getDocument()), deck);
  // A late submit from a detached form must never overwrite newer source.
  await ev(() => {
    const old = window.draftInput.form;
    old.dispatchEvent(new Event("submit", { cancelable: true }));
  });
  assert.match(await page.locator("#deck .opf-object-bar output").first().innerText(), /selection or source changed/);
  assert.deepEqual(await ev(() => window.full.editor.getDocument()), deck);
  assert.equal(await ev(() => window.full.editor.session.canUndo), false);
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
      const control = root.querySelector(".opf-object-bar :is(select, button, input, textarea)");
      await ed.refresh();
      if (!control?.isConnected || panel.selectedObject !== target.path) throw Error("Rebuilt unchanged " + kind);
      const inspector = root.querySelector(".opf-object-panel > details");
      inspector.open = true;
      inspector.dispatchEvent(new Event("toggle"));
      const source = inspector.querySelector("pre").textContent;
      if (!source || /Select an? /.test(source)) throw Error("Missing inspector for " + kind);
      if (root.querySelector(".opf-object-editor, [data-studio-field=Example]")) throw Error("Nested editor for " + kind);
      panel.destroy();
      if (ed.destroyed || root.childElementCount || ed.readSource().text !== before) throw Error("Mutated host for " + kind);
    }
    ed.destroy();
    return studioKinds.length;
  });
  assert.equal(count, 47);
  // Make local moves the selection to the copy. Undo returns to the original
  // record, while removing the copy in any other way asks for a new choice.
  const record = "catalogs.market.colorSchemes.sea", local = "catalogs.custom.colorSchemes.sea";
  await ev(async () => {
    const { studioExamples } = window.catalog;
    const document = studioExamples("catalog").map(item => item.document).find(doc => doc.catalogs.market);
    window.records = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document });
    await window.records.ready;
    window.recordPanel = window.panel(window.makeHost("records"), window.records, "catalog");
    window.recordPanel.selectObject("catalogs.market.colorSchemes.sea");
  });
  const makeCopy = page.locator("#records").getByRole("button", { name: "Make local" });
  await makeCopy.click({ timeout: 5000 });
  assert.equal(await ev(() => window.recordPanel.selectedObject), local);
  await ev(() => window.records.undo());
  assert.equal(await ev(() => window.recordPanel.selectedObject), record);
  await makeCopy.click();
  assert.equal(await ev(() => window.recordPanel.selectedObject), local);
  await ev(() => {
    const doc = structuredClone(window.records.getDocument());
    const { sea, ...others } = doc.catalogs.custom.colorSchemes;
    doc.catalogs.custom.colorSchemes = { ...others, renamed: sea };
    window.records.setSourceText(JSON.stringify(doc).replaceAll("custom:sea", "custom:renamed"), { rebase: false });
  });
  assert.equal(await ev(() => window.recordPanel.selectedObject), undefined);
  await ev(() => { window.recordPanel.destroy(); window.records.destroy(); });
  // One measured composition, one transaction, even after dragging the
  // range through several ratios. An external source edit replaces the form.
  await ev(async () => {
    const document = window.catalog.studioExamples("composition")[0].document;
    window.weights = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document });
    await window.weights.ready;
    window.ratio = window.panel(window.makeHost("ratio"), window.weights, "composition");
    window.ratio.selectObject("slides.0.composition");
  });
  const ratio = page.locator("#ratio .opf-track-weights");
  await ratio.locator("summary").click();
  const slider = ratio.getByRole("slider");
  assert.equal(await slider.inputValue(), "50");
  await slider.press("ArrowRight");
  await slider.press("ArrowLeft");
  await slider.press("PageUp");
  assert.equal(await slider.inputValue(), "60");
  assert.equal(await ratio.getByLabel("Column 1 weight").inputValue(), "3");
  assert.equal(await ratio.getByLabel("Column 2 weight").inputValue(), "2");
  assert.equal(await ev(() => window.weights.session.canUndo), false);
  await ratio.getByText("Apply weights").click();
  assert.deepEqual(await ev(() => window.weights.getDocument().slides[0].composition.weights), [3, 2]);
  await ev(() => window.weights.undo());
  assert.equal(await ev(() => window.weights.session.canUndo), false);
  await ratio.locator("summary").click();
  assert.equal(await slider.inputValue(), "50");
  await ev(() => {
    const old = document.querySelector("#ratio form");
    const doc = structuredClone(window.weights.getDocument());
    doc.slides[0].composition.weights = [1, 3];
    window.weights.setSourceText(JSON.stringify(doc), { rebase: false });
    old.dispatchEvent(new Event("submit", { cancelable: true }));
  });
  await ratio.locator("summary").click();
  assert.equal(await slider.inputValue(), "25");
  assert.deepEqual(await ev(() => window.weights.getDocument().slides[0].composition.weights), [1, 3]);
  await ev(() => { window.ratio.destroy(); window.weights.destroy(); });
  // OPF 0.40 keeps a block's fill, line and effects inside its shape or picture. Selecting the block finds them in a host's panel.
  const settings = { fill: ["accent2", "slides.0.blocks.0.shape.fill"], stroke: [{ color: "accent1", width: 3 }, "slides.0.blocks.0.shape.stroke"], effect: [{ blur: 12, distance: 6 }, "slides.0.blocks.0.shape.shadow"] };
  const found = await ev(async document => {
    const drawn = window.opfWs.createOpfEditor(window.makeHost("drawn"), { ...window.base(), layout: "canvas", document });
    await drawn.ready;
    drawn.select("slides.0.blocks.1.text");
    const panels = Object.fromEntries(["fill", "stroke", "effect"].map(kind => [kind, window.panel(window.makeHost("drawn-" + kind), drawn, kind)]));
    const read = () => Object.fromEntries(Object.entries(panels).map(([kind, panel]) => [kind, panel.selectedObject]));
    await new Promise(resolve => setTimeout(resolve));
    const plain = read(), status = window.document.querySelector("#drawn-effect").textContent;
    drawn.select("slides.0.blocks.0.shape");
    const shape = read();
    // Choosing another effect of the same shape in the panel keeps that choice, though the canvas reports the shape.
    panels.effect.selectObject("slides.0.blocks.0.shape.glow");
    const chosen = [panels.effect.selectedObject, drawn.selection.path];
    for (const panel of Object.values(panels)) panel.destroy();
    drawn.destroy();
    return { plain, shape, status, chosen };
  }, { name: "Drawn", design: studioDeck().design, slides: [{ title: "T", blocks: [{ shape: { name: "hexagon", fill: settings.fill[0], stroke: settings.stroke[0], shadow: settings.effect[0], glow: { radius: 8, color: "accent3" } } }, { text: "Beside it" }] }] });
  assert.deepEqual(found.shape, Object.fromEntries(Object.entries(settings).map(([kind, [, path]]) => [kind, path])));
  assert.deepEqual(found.chosen, ["slides.0.blocks.0.shape.glow", "slides.0.blocks.0.shape"]);
  assert.match(found.status, /Select an effect to edit\./);
  assert.deepEqual(found.plain, { fill: undefined, stroke: undefined, effect: undefined });
  assert.deepEqual(errors, []);
  console.log("Studio panels share selection, drafts, inspection and undo without owning the host.");
} finally { await app.close(); }

// Hosts load either the normal or the layered stylesheet. Their compact
// desktop rules also apply on phones unless the editor keeps the touch sizes.
const phone = await startStudioPage({
  bundle, layered: true, viewport: { width: 320, height: 720 }, context: { hasTouch: true, isMobile: true },
});
try {
  await phone.page.addStyleTag({ content: `
    .opf-object-bar :is(button, select), .opf-object-fields textarea { font-size: 13px }
    .opf-object-fields input { min-height: 32px }
  ` });
  await phone.page.evaluate(async doc => {
    window.full = window.deckStudio(doc);
    document.querySelector("#deck").style.width = "320px";
    await window.full.editor.ready;
    const root = window.makeHost("slide", 320, 720);
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    dialog.append(root);
    dialog.show();
    const panel = window.panel(root, window.full.editor, "slide");
    panel.selectObject("slides.0");
    for (const details of document.querySelectorAll("#deck > details, .opf-object-panel > details, .opf-object-fields")) {
      details.open = true;
    }
  }, studioDeck());
  const sizes = await phone.page.evaluate(() => {
    const list = document.querySelectorAll(
      ":is(.opf-object-bar, #deck > details, .opf-object-panel > details) :is(select, button, input, textarea, summary)");
    return [...list].filter(el => el.checkVisibility()).map(el => ({
      name: el.name || el.dataset.studioField || el.textContent,
      height: el.getBoundingClientRect().height,
      width: el.getBoundingClientRect().width,
      font: el.matches("input, select, textarea") ? parseFloat(getComputedStyle(el).fontSize) : null,
    }));
  });
  for (const name of ["name", "notes", "Example", "In slideshow", "Complete deck"]) {
    assert.ok(sizes.some(entry => entry.name === name), name);
  }
  assert.deepEqual(sizes.filter(s => s.height < 44 || s.width < 44 || (s.font !== null && s.font < 16)), []);
  assert.deepEqual(phone.errors, []);
} finally { await phone.close(); }
