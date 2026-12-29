// The Brand tab of the Studio: what strays from the brand, going to it, fixing one or all, and following the deck.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage({ bundle: { extraEntry: `
  import { brandPanel } from './src/brand-panel.js';
  window.brandPanel = brandPanel;
` } });
const { page, errors } = app;
page.setDefaultTimeout(8000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const deck = { name: "Review", language: "en-US", design: { theme: "acme", fontScheme: "roboto" }, catalogs: { custom: { themes: { acme: { name: "Acme", extends: "studio", colorScheme: "acme" } }, colorSchemes: { acme: { name: "Acme", extends: "studio", accent1: "#0B5FFF" } } } }, slides: [
  { id: "one", title: "Sales by region", layout: "two-column", blocks: [{ id: "b", bullets: ["West grew the most", "East is steady"] }, { id: "c", chart: { type: "bar", colors: ["#0C60FE"], data: { columns: ["Region", "Sales"], rows: [["West", 4], ["East", 3]] } } }] },
  { id: "two", title: "Next steps", design: { colorScheme: "aurora" }, blocks: [{ id: "t", text: [{ text: "Agree on the " }, { text: "budget", color: "#E11D48" }] }] },
] };
const open = (options = {}) => ev(async ({ deck, options }) => {
  window.ed?.destroy();
  const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document: deck, layout: "studio", studio: { hostPanels: [window.brandPanel()] }, ...options });
  await ed.ready;
}, { deck, options });
const read = () => ev(() => window.ed.session.presentation);
try {
  await open();
  await page.getByRole("tab", { name: "Brand" }).click();
  const panel = page.locator(".opf-brand"), rows = panel.locator("[data-finding]"), count = (number) => page.waitForFunction((number) => document.querySelectorAll(".opf-brand [data-finding]").length === number, number);
  await count(3);
  assert.match(await panel.innerText(), /Acme\. 3 things stray from the brand\./u);
  assert.equal(await panel.getByRole("list", { name: "Brand colors" }).locator("li").count(), 10);
  if (shot) await page.screenshot({ path: `${shot}/brand.png` });

  // A click shows the thing on its slide.
  await panel.getByRole("button", { name: /^Text .*: color/u }).click();
  await page.waitForFunction(() => window.ed.slideIndex === 1);

  // One fix by keyboard; the focus goes on to the next thing.
  await panel.getByRole("button", { name: "Fix Chart: color, #0C60FE" }).focus();
  await page.keyboard.press("Enter");
  assert.deepEqual((await read()).slides[0].blocks[1].chart.colors, ["accent1"]);
  await count(2);
  assert.match(await ev(() => document.activeElement.getAttribute("aria-label")), /^Fix Slide: colors/u);

  // Someone else's edit shows up, then the rest goes in one step.
  await ev(() => window.ed.session.applyPatch([{ op: "replace", path: "/slides/0/title", value: [{ text: "Sales", fontFamily: "Comic Sans MS" }] }], { origin: "remote" }));
  await count(3);
  await panel.getByRole("button", { name: "Fix all 3" }).click();
  await count(0);
  assert.match(await panel.innerText(), /Everything follows the brand\./u);
  assert.equal((await read()).slides[1].design, undefined);
  await ev(() => window.ed.session.undo());
  await count(3);
  assert.equal(await rows.count(), 3);

  // Read-only: the list without its buttons.
  await open({ readOnly: true });
  await page.getByRole("tab", { name: "Brand" }).click();
  await count(3);
  assert.equal(await panel.getByRole("button", { name: /^Fix/u }).count(), 0);
  assert.deepEqual(errors, []);
  console.log("brand-panel-browser: ok");
} finally { await app.close(); }
