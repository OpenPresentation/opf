// CE-24: the plain schema form for any object, and the deck's audience, speakers and brand as a Studio tab.
import assert from "node:assert/strict";
import { validate } from "@openpresentation/opf";
import { startStudioPage } from "./support/studio-page.mjs";

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage({ bundle: { extraEntry: `
  import { createObjectForm, fieldLabel } from './src/object-form.js';
  import { deckDetailsPanel } from './src/deck-details.js';
  window.forms = { createObjectForm, fieldLabel, deckDetailsPanel };
` } });
const { page, errors } = app;
page.setDefaultTimeout(8000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const deck = { name: "Plan", language: "en-US", design: { theme: "studio", fontScheme: "roboto" }, speaker: { id: "ana", name: "Ana Reyes", role: "Finance lead" }, slides: [{ id: "one", title: "Where we stand", chart: { type: "bar", data: { columns: ["Region", "Sales"], rows: [["East", 3], ["West", 5]] } } }] };
try {
  assert.deepEqual(await ev(() => ["attentionBudgetMinutes", "id", "c-suite", "legalName"].map(window.forms.fieldLabel)), ["Attention budget minutes", "ID", "Executive", "Legal name"]);
  await ev(async (document) => {
    const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document, layout: "studio", studio: { hostPanels: [window.forms.deckDetailsPanel()] } });
    await ed.ready;
  }, deck);
  const read = () => ev(() => window.ed.session.presentation), undo = () => ev(() => window.ed.session.undo());
  await page.getByRole("tab", { name: "Deck", exact: true }).click();
  const panel = page.locator(".opf-details"), speakers = panel.getByRole("region", { name: "Speakers" }), audience = panel.getByRole("region", { name: "Audience" }), brand = panel.getByRole("region", { name: "Brand" });

  // A field saves when it is left, as one undo step; clearing it takes the key away; a needed one stays.
  await speakers.getByLabel("Job title").fill("Chief financial officer");
  await page.keyboard.press("Tab");
  assert.equal((await read()).speaker.role, "Chief financial officer");
  await undo();
  assert.equal((await read()).speaker.role, "Finance lead");
  assert.equal(await speakers.getByLabel("Job title").inputValue(), "Finance lead", "an undo shows in the form");
  await speakers.getByLabel("Job title").fill("");
  await page.keyboard.press("Enter");
  assert.equal("role" in (await read()).speaker, false);
  await speakers.getByLabel("Name (needed)").fill("");
  await page.keyboard.press("Enter");
  assert.equal((await read()).speaker.name, "Ana Reyes");
  assert.equal(await speakers.getByRole("alert").filter({ hasText: "Name is needed." }).count(), 1);
  await speakers.getByLabel("Name (needed)").fill("Ana Reyes");
  await page.keyboard.press("Enter");

  // A second speaker makes a list; taking it away leaves a list of one; the last one takes the key.
  await speakers.getByRole("button", { name: "Add speaker" }).click();
  await page.keyboard.type("Ben Okafor");
  await page.keyboard.press("Enter");
  assert.deepEqual((await read()).speaker.map((item) => item.name), ["Ana Reyes", "Ben Okafor"]);
  assert.equal(new Set((await read()).speaker.map((item) => item.id)).size, 2);

  // The audience: a known one by its name, then its details.
  await audience.getByRole("button", { name: "Add audience" }).click();
  await page.keyboard.type("Plant managers");
  await page.keyboard.press("Enter");
  assert.equal((await read()).audience, "Plant managers");
  await audience.getByRole("button", { name: "Add details" }).click();
  await audience.getByLabel("Seniority").selectOption({ label: "Manager" });
  await audience.getByLabel("Minutes they will give you").fill("15");
  await page.keyboard.press("Tab");
  assert.deepEqual((await read()).audience, { name: "Plant managers", seniority: "manager", attentionBudgetMinutes: 15 });
  await audience.getByText("More fields").click();
  await audience.getByLabel("Keywords").fill("safety\n\n cost ");
  await page.keyboard.press("Tab");
  assert.deepEqual((await read()).audience.keywords, ["safety", "cost"]);

  // The brand, with a logo kept in the deck.
  await brand.getByRole("button", { name: "Add organization" }).click();
  await page.keyboard.type("Northwind");
  await page.keyboard.press("Enter");
  await brand.locator('input[type="file"]').setInputFiles({ name: "logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="#246"/></svg>') });
  await page.waitForFunction(() => window.ed.session.presentation.organization?.logo);
  assert.equal((await read()).organization.name, "Northwind");
  assert.deepEqual(validate(await read()).errors ?? [], []);
  if (shot) await page.screenshot({ path: `${shot}/deck-details.png` });

  await speakers.getByRole("button", { name: "Remove Ben Okafor" }).click();
  await speakers.getByRole("button", { name: "Remove Ana Reyes" }).click();
  assert.equal("speaker" in (await read()), false);

  // Any other object: every field of the schema is there, a group is made with its first field and goes with its last.
  const failed = await ev(() => {
    const session = window.ed.session, bad = [];
    for (const path of ["/slides/0", "/slides/0/chart", "/design", "/audience", "/organization"]) {
      const host = document.createElement("div");
      document.body.append(host);
      try { const form = window.forms.createObjectForm(host, { session, path }); if (!host.querySelector("[data-path], details")) bad.push([path, "empty"]); for (const group of host.querySelectorAll("details")) group.open = true; form.destroy(); } catch (error) { bad.push([path, error.message]); }
      host.remove();
    }
    return bad;
  });
  assert.deepEqual(failed, []);
  assert.deepEqual(errors, []);
  console.log("object-form-browser: ok");
} finally { await app.close(); }
