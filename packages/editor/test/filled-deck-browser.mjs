// opf#1435 in the editor: a filled deck shows its values on the slide, a text is typed with its blanks, and the Fill in tab changes the values.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage({ bundle: { extraEntry: "import { templatePanel } from './src/template-panel.js'; window.templatePanel = templatePanel;" } });
const { page, errors } = app;
const ev = (fn, arg) => page.evaluate(fn, arg);
const deck = {
  name: "Review for {{client}}", language: "en-US", design: { theme: "studio", fontScheme: "roboto" },
  madeFrom: { template: "review.opf.json", data: "clients.csv", row: { client: "Globex" } },
  variables: { client: { type: "text", label: "Client", value: "Globex" }, saved: { type: "number", label: "Saved", value: 48200, format: "$#,##0" }, stores: { type: "number", label: "Stores", value: 12 } },
  slides: [
    { id: "one", title: "{{client}} saved {{saved}} this quarter", blocks: [{ id: "a", text: "{{stores}} stores of {{client}} buy together now." }, { id: "b", metric: { value: "{{saved}}", label: "saved" } }] },
    { id: "two", title: "Terms for {{client}}", locked: true, text: "Payment within 30 days." },
  ],
};
try {
  await ev(async (document) => { const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost("host", 1240, 760), { ...window.base(), document, layout: "studio", studio: { hostPanels: [window.templatePanel()] } }); await ed.ready; await ed.whenIdle(); }, deck);
  const read = () => ev(() => window.ed.session.presentation);
  const slide = page.locator(".opf-canvas-preview svg").first();
  const shown = async (text) => { await page.waitForFunction((text) => document.querySelector(".opf-canvas-preview svg")?.textContent.replace(/\s+/g, " ").includes(text), text, { timeout: 5000 }); };
  const name = page.locator(".opf-title-input");

  await shown("Globex saved $48,200 this quarter");
  assert.equal(await name.inputValue(), "Review for Globex");

  // Typing: the blanks are on the slide while this text is edited, the other texts keep their words.
  await slide.getByText("Globex saved").first().dblclick({ force: true });
  await shown("{{client}} saved {{saved}} this quarter");
  await shown("12 stores of Globex");
  const input = page.locator(".opf-inline-input");
  assert.equal(await input.inputValue(), deck.slides[0].title);
  assert.equal(await input.evaluate((node) => getComputedStyle(node).color), "rgba(0, 0, 0, 0)", "the drawn text is what is seen");
  await page.keyboard.press("End");
  await page.keyboard.type(" in {{stores}} stores");
  await shown("this quarter in {{stores}} stores");
  await page.keyboard.press("Control+Enter");
  await shown("Globex saved $48,200 this quarter in 12 stores");
  assert.equal((await read()).slides[0].title, `${deck.slides[0].title} in {{stores}} stores`);
  await slide.getByText("Globex saved").first().dblclick({ force: true });
  await shown("{{client}} saved");
  await page.keyboard.press("Escape");
  await shown("Globex saved $48,200");

  // The name: shown filled in, edited as written.
  await name.click();
  assert.equal(await name.inputValue(), deck.name);
  await page.keyboard.press("Escape");
  assert.equal(await name.inputValue(), "Review for Globex");

  // The tab: a value typed there, then a file. A locked slide takes new values too.
  await page.getByRole("tab", { name: "Fill in" }).click();
  const panel = page.locator(".opf-template-panel"), update = panel.getByRole("button", { name: "Update the presentation" });
  assert.equal(await panel.getByLabel(/^Client/).first().inputValue(), "Globex");
  assert.equal(await update.isDisabled(), true);
  if (shot) await page.locator("#host").screenshot({ path: `${shot}/fill.png` });
  await panel.getByLabel(/^Client/).first().fill("Initech");
  await update.click();
  await shown("Initech saved $48,200");
  assert.equal((await read()).variables.client.value, "Initech");
  await ev(() => window.ed.session.undo());
  await panel.locator("summary", { hasText: "New numbers from a file" }).click();
  await panel.getByLabel("Data file").setInputFiles({ name: "q4.csv", mimeType: "text/csv", buffer: Buffer.from("client,saved,stores\nInitech,1,2\nGlobex,61500,15\n") });
  await shown("Globex saved $61,500 this quarter in 15 stores");
  assert.match(await panel.locator(".opf-template-live").innerText(), /^Changed: saved, stores\.$/u);
  await panel.getByLabel("Data file").setInputFiles({ name: "other.csv", mimeType: "text/csv", buffer: Buffer.from("client,saved\nInitech,1\nHooli,2\n") });
  await page.waitForFunction(() => document.querySelector(".opf-template-live").dataset.error === "true");
  assert.equal((await read()).variables.saved.value, 61500);

  // A template keeps its blanks on the slide until it is filled.
  await ev(() => window.ed.session.applyPatch([{ op: "add", path: "/template", value: true }]));
  await shown("{{client}} saved {{saved}}");
  assert.equal(await name.inputValue(), deck.name);
  assert.deepEqual(errors, []);
  console.log("filled deck in the Studio: ok");
} finally {
  await app.close();
}
