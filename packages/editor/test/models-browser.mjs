// 3D models in the editor: the slide draws the model from its file with its labels, a changed view draws again and the show turns it live.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";
import { modelUri } from "../../javascript/test/support/model-file.mjs";

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage({ bundle: { extraEntry: `
  import * as liveModels from '@openpresentation/opf-render/live-models';
  window.liveModels = liveModels;
` } });
const { page, errors } = app;
page.setDefaultTimeout(20000);
const deck = { name: "Device", language: "en-US", design: { theme: "studio", fontScheme: "roboto" }, assets: { device: { src: modelUri() } }, slides: [
  { id: "device", title: "The device", model: { src: "asset:device", alt: "The device", view: { turn: 30, tilt: 15 }, labels: { Lid: "Steel lid" } } },
  { id: "words", title: "Words", text: "No model here." },
] };
const open = (models) => page.evaluate(async ([document, models]) => {
  window.ed?.destroy(); window.loads = 0;
  window.ed = window.opfWs.createOpfEditor(window.makeHost("host", 1200), { ...window.base(), document, ...(models ? { models: async () => { window.loads++; return window.liveModels; } } : {}) });
  await window.ed.ready;
}, [deck, models]);
const picture = () => page.evaluate(() => document.querySelector('.opf-canvas-preview image[data-opf-path="slides.0.model"]')?.getAttribute("href") ?? "");
try {
  // Without the option a sign with the model's name stands there.
  await open(false);
  await page.waitForFunction(() => [...document.querySelectorAll('.opf-canvas-preview [data-opf-path="slides.0.model"]')].some((node) => /The device/u.test(node.textContent)));
  assert.equal(await picture(), "");

  await open(true);
  await page.waitForFunction(() => /Steel lid/u.test(document.querySelector(".opf-canvas-preview").textContent));
  const first = await picture();
  assert.ok(first.startsWith("data:image/png"));
  if (shot) await page.screenshot({ path: `${shot}/editor-model.png` });
  await page.evaluate(() => { window.ed.session.applyPatch([{ op: "replace", path: "/slides/0/model/view/turn", value: 200 }]); });
  await page.waitForFunction((before) => { const image = document.querySelector('.opf-canvas-preview image[data-opf-path="slides.0.model"]'); return image && image.getAttribute("href") !== before; }, first);
  assert.equal(await page.evaluate(() => window.loads), 1, "a changed view does not read the file again");

  // The show turns the model live.
  await page.getByRole("button", { name: "Present", exact: true }).first().click();
  await page.waitForFunction(() => { const visit = (root) => [...root.querySelectorAll("*")].some((node) => node.matches("[data-opf-live-model]") || (node.shadowRoot && visit(node.shadowRoot))); return visit(document); });
  if (shot) await page.screenshot({ path: `${shot}/editor-model-show.png` });
  assert.deepEqual(errors, []);
  console.log("models-browser: passed");
} finally { await app.close(); }
