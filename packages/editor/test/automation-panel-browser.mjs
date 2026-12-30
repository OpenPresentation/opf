// The Automation tab of the Studio: every variable and what it turns into, changing one, going to a place, new numbers from a file, templates and read-only.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const app = await startStudioPage({ bundle: { extraEntry: `
  import { automationPanel } from './src/automation-panel.js';
  window.automationPanel = automationPanel;
` } });
const { page, errors } = app;
page.setDefaultTimeout(8000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const deck = {
  name: "Review for {{client}}", language: "en-US", speaker: [{ id: "mia", name: "Mia Chen" }],
  design: { theme: "studio", fontScheme: "roboto", footer: { start: { text: "{{speaker.name}}" }, end: { text: "{{slide.number}} of {{deck.slideCount}}" } } },
  madeFrom: { data: "../clients.csv", row: { client: "Globex" } },
  variables: { client: { type: "text", label: "Client", value: "Globex" }, saved: { type: "number", label: "Saved", value: 48200, format: "$#,##0" }, brand: "#0B5FFF" },
  slides: [{ id: "one", title: "{{client}} saved {{saved}}", blocks: [{ id: "a", text: [{ text: "Thanks, " }, { text: "{{client}}", bold: true }] }] }, { id: "two", title: "What {{client}} does next", list: ["Save {{saved}} again"] }],
};
const open = (document, options = {}) => ev(async ({ document, options }) => {
  window.ed?.destroy();
  const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document, layout: "studio", studio: { hostPanels: [window.automationPanel()] }, ...options });
  await ed.ready;
}, { document, options });
const panel = page.locator(".opf-automation"), item = (id) => panel.locator(`[data-variable="${id}"]`), value = (id) => item(id).locator(".opf-automation-value").innerText();
const shows = (id, text) => page.waitForFunction(({ id, text }) => document.querySelector(`[data-variable="${id}"] .opf-automation-value`)?.textContent === text, { id, text });
const variables = () => ev(() => window.ed.session.presentation.variables);
try {
  await open(deck);
  await page.getByRole("tab", { name: "Automation" }).click();
  assert.match(await panel.innerText(), /Filled from clients\.csv, client Globex\./u);
  assert.equal(await value("client"), "Globex");
  assert.equal(await value("saved"), "$48,200");
  assert.equal(await value("brand"), "#0B5FFF");
  assert.equal(await value("speaker.name"), "Mia Chen");
  assert.equal(await value("slide.number"), "1");
  assert.equal(await value("deck.slideCount"), "2");

  // A row opens by keyboard and lists the places, as readers see them. A click goes there; values that differ per slide follow.
  await item("saved").locator(".opf-automation-row").focus();
  await page.keyboard.press("Enter");
  assert.deepEqual(await item("saved").locator(".opf-automation-text").allInnerTexts(), ["Globex saved $48,200", "Save $48,200 again"]);
  await item("saved").getByRole("button", { name: /Slide 2/u }).click();
  await page.waitForFunction(() => window.ed.slideIndex === 1);
  await shows("slide.number", "2");

  // A changed value is one undo step, shows everywhere, and is kept when the file is read again.
  const input = item("saved").getByRole("textbox");
  await input.fill("many");
  await input.press("Enter");
  assert.equal(await input.getAttribute("aria-invalid"), "true");
  assert.equal((await variables()).saved.value, 48200);
  await input.fill("51000");
  await input.press("Enter");
  await shows("saved", "$51,000");
  assert.deepEqual((await variables()).saved, { type: "number", label: "Saved", value: 51000, format: "$#,##0", keep: true });
  assert.equal(await item("saved").getByRole("checkbox").isChecked(), true);
  const file = (text) => panel.locator("input[type=file]").setInputFiles({ name: "clients.csv", mimeType: "text/csv", buffer: Buffer.from(text) });
  await file("client,saved\nGlobex,60000\nInitech,1\n");
  await page.waitForFunction(() => /Kept as you set them: saved/u.test(document.querySelector(".opf-automation-said").textContent));
  assert.equal(await value("saved"), "$51,000");
  await item("saved").getByRole("checkbox").uncheck();
  await file("client,saved\nGlobex,60000\nInitech,1\n");
  await shows("saved", "$60,000");
  await ev(() => { window.ed.session.undo(); });
  await shows("saved", "$51,000");
  await ev(() => { window.ed.session.undo(); window.ed.session.undo(); });
  await shows("saved", "$48,200");

  // Another person's edit appears; what someone is typing here stays.
  await input.fill("7");
  await ev(() => window.ed.session.applyPatch([{ op: "replace", path: "/variables/client/value", value: "Initech" }], { origin: "remote" }));
  await page.waitForTimeout(500);
  assert.equal(await input.inputValue(), "7");
  await input.press("Enter");
  await shows("saved", "$7");
  await shows("client", "Initech");

  // A variable of a color deck written as plain text stays plain text.
  await item("brand").locator(".opf-automation-row").click();
  await item("brand").getByRole("textbox").fill("#112233");
  await item("brand").getByRole("textbox").press("Enter");
  await shows("brand", "#112233");
  assert.equal((await variables()).brand, "#112233");

  // A formula: its answer, changed in place; it follows the values and no file writes over it.
  await open({ ...deck, variables: { ...deck.variables, stores: { type: "number", label: "Stores", value: 12 }, each: { type: "number", label: "Per store", formula: "{{saved}} / {{stores}}", format: "$#,##0" }, total: { type: "number", label: "Total", formula: "sum('regions', 'Saved')" } },
    slides: [...deck.slides, { id: "three", title: "{{each}} per store", blocks: [{ id: "regions", table: { columns: ["Region", "Saved"], rows: [["North", 3], ["South", 4], ["Total", "var:total"]] } }] }] });
  await page.getByRole("tab", { name: "Automation" }).click();
  assert.equal(await value("each"), "$4,017");
  assert.equal(await value("total"), "7");
  await item("each").locator(".opf-automation-row").click();
  const formula = item("each").getByRole("textbox", { name: "Per store: formula" });
  assert.equal(await formula.inputValue(), "{{saved}} / {{stores}}");
  assert.equal(await item("each").getByRole("checkbox").count(), 0);
  await file("client,saved,stores,each\nGlobex,61500,15,1\nInitech,1,1,1\n");
  await shows("each", "$4,100");
  await formula.fill("{{saved}} / {{shops}}");
  await formula.press("Enter");
  await page.waitForFunction(() => /names '\{\{shops\}\}'/u.test(document.querySelector(".opf-automation [role=alert]").textContent));
  assert.equal((await variables()).each.formula, "{{saved}} / {{stores}}");
  await formula.fill("{{saved}} * 2");
  await formula.press("Enter");
  await shows("each", "$123,000");

  // Read-only: the values without a way to change them.
  await open(deck, { readOnly: true });
  await page.getByRole("tab", { name: "Automation" }).click();
  await item("saved").locator(".opf-automation-row").click();
  assert.equal(await item("saved").getByRole("textbox").getAttribute("readonly"), "");
  assert.equal(await panel.getByRole("button", { name: "New numbers from a file" }).isVisible(), false);

  // A template says what is filled in later.
  const { madeFrom, ...rest } = deck;
  await open({ ...rest, template: true, variables: { ...deck.variables, client: { type: "text", label: "Client", example: "Acme" } } });
  await page.getByRole("tab", { name: "Automation" }).click();
  assert.equal(await value("client"), "Filled in later");
  assert.match(await panel.innerText(), /A template\. 1 value is still to fill in\./u);
  const use = panel.getByRole("button", { name: "Use as a presentation" });
  assert.equal(await use.isDisabled(), true);
  await item("client").locator(".opf-automation-row").click();
  await item("client").getByRole("textbox").fill("Hooli");
  await item("client").getByRole("textbox").press("Enter");
  await use.click();
  await page.waitForFunction(() => window.ed.session.presentation.template === undefined);
  assert.equal(await value("client"), "Hooli");
  assert.equal((await ev(() => window.ed.session.presentation)).slides[0].title, "{{client}} saved {{saved}}");
  assert.deepEqual(errors, []);
  console.log("automation-panel-browser: ok");
} finally { await app.close(); }
