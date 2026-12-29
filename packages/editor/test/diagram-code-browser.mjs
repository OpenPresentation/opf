// The Diagram Studio's code box on a page: it shows the diagram's text with real lines above the deck's source, redraws while typing, keeps the
// last drawing when the text cannot be drawn and says why, starts from another type, adds lines, follows the deck, undoes, and works in a panel.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const bundle = { extraEntry: `
  import { mountObjectStudio, mountStudioPanel, contentStudios } from './src/object-studio.js';
  import { studioExamples } from './src/studio-catalog.js';
  // The page has only Roboto.
  const design = { theme: 'studio', fontScheme: 'roboto' };
  const starters = () => studioExamples('diagram').map((entry) => ({ ...entry, document: { ...entry.document, design } }));
  window.openStudio = (examples = starters()) => {
    const host = window.makeHost('studio', innerWidth, 900);
    host.dataset.opfObjectStudio = 'diagram';
    window.studio = mountObjectStudio(host, contentStudios.diagram, { ...window.base(), examples });
    return window.studio.editor.ready;
  };
  window.diagramPanel = mountStudioPanel;
` };
const app = await startStudioPage({ bundle });
const { page, errors } = app;
const box = page.locator("#studio .opf-diagram-code");
const code = box.locator(".cm-content");
const status = box.locator("output");
const slide = page.locator("#studio .opf-canvas-preview > svg").first();
const diagram = () => page.evaluate(() => window.studio.editor.getDocument().slides[0].blocks[0].diagram);
const text = () => code.evaluate((el) => [...el.querySelectorAll(".cm-line")].map((line) => line.textContent).join("\n"));
const until = (check, what) => page.waitForFunction(check, undefined, { timeout: 8000 }).catch(() => assert.fail(what));
const type = async (value) => { await code.click(); await page.keyboard.press("ControlOrMeta+a"); await page.keyboard.insertText(value); };
try {
  await page.evaluate(() => { document.querySelector("#host").remove(); return window.openStudio(); });
  await box.waitFor({ timeout: 8000 });
  const start = await diagram();
  assert.equal(await text(), start.source, "the text has real lines");
  assert.equal(await box.evaluate((el) => el.parentElement.classList.contains("opf-ws-source")), true, "above the deck's source, so the slide stays in view");
  assert.equal(await box.locator("select").inputValue(), "flowchart");
  assert.match(await box.locator("p").innerText(), /Written in Mermaid/);
  assert.equal(await page.evaluate(() => window.studio.editor.session.canUndo), false, "opening edits nothing");

  // Typing redraws the slide, keeps the caret, and the deck's source follows.
  await code.locator(".cm-line").last().click();
  await page.keyboard.press("End");
  await page.keyboard.type("\nD --> E[Refund]", { delay: 5 });
  await page.waitForFunction(() => document.querySelector("#studio .opf-canvas-preview > svg")?.textContent.includes("Refund"), undefined, { timeout: 8000 });
  assert.match((await diagram()).source, /D --> E\[Refund\]$/);
  assert.equal((await diagram()).alt, start.alt);
  assert.equal(await code.evaluate((el) => el.contains(document.activeElement) || el === document.activeElement), true, "typing keeps the focus");
  assert.match(await page.locator("#studio .opf-ws-source-host .cm-content").innerText(), /Refund/);

  // Text that cannot be drawn: the reason, the marked line, and the last drawing.
  const good = await diagram();
  await type("flowchart LR\n  A[Order] --> B\n  B --> C[Ship");
  await until(() => document.querySelector("#studio .opf-diagram-code output").textContent.includes("Line 3: a closing ] is missing."), "says what is missing");
  assert.match(await status.innerText(), /keeps the last diagram that works/);
  assert.equal(await box.locator(".opf-diagram-code-problem").innerText(), "  B --> C[Ship");
  assert.deepEqual(await diagram(), good);
  await page.keyboard.type("]");
  await until(() => !document.querySelector("#studio .opf-diagram-code output").textContent, "the message goes when the text is right");
  assert.match((await diagram()).source, /C\[Ship\]$/);

  // Leaving the box applies at once: a copy made right after typing holds the last words.
  await page.keyboard.type("\nC --> D[Done]", { delay: 1 });
  await code.evaluate((el) => el.blur());
  assert.match((await diagram()).source, /D\[Done\]$/);

  // Another type to start from, a line to add to it with its words selected, and undo back to the person's own text.
  const own = await diagram();
  await box.locator("select").selectOption({ label: "Sequence" });
  await until(() => window.studio.editor.getDocument().slides[0].blocks[0].diagram.source.startsWith("sequenceDiagram"), "a sequence");
  assert.equal((await diagram()).alt, undefined, "the old description does not stay on another diagram");
  await box.getByRole("button", { name: "Message", exact: true }).click();
  await page.keyboard.type("Track parcel");
  await page.waitForFunction(() => document.querySelector("#studio .opf-canvas-preview > svg")?.textContent.includes("Track parcel"), undefined, { timeout: 8000 });
  for (let n = 0; n < 12 && (await text()) !== own.source; n++) await page.keyboard.press("ControlOrMeta+z");
  assert.equal(await text(), own.source, "Undo in the box brings the old code back");
  await until(() => window.studio.editor.getDocument().slides[0].blocks[0].diagram.source.startsWith("flowchart"), "and the slide");

  // Pasted DOT and PlantUML are recognized.
  await type("digraph {\n  Idea -> Launch\n}");
  await until(() => window.studio.editor.getDocument().slides[0].blocks[0].diagram.syntax === "dot", "DOT");
  assert.match(await box.locator("p").innerText(), /Written in Graphviz DOT/);
  await type("@startuml\nAda -> Bo : Hello\n@enduml");
  await until(() => window.studio.editor.getDocument().slides[0].blocks[0].diagram.syntax === "plantuml", "PlantUML");

  // The deck's own controls and Undo change the box; a broken deck source pauses it.
  await box.locator("select").selectOption({ label: "Flowchart" });
  await until(() => window.studio.editor.getDocument().slides[0].blocks[0].diagram.syntax === undefined, "Mermaid again");
  await page.locator("#studio select[data-studio-field=Direction]").selectOption("TB");
  assert.match(await text(), /^flowchart TB/);
  await page.evaluate(() => window.studio.editor.undo());
  assert.match(await text(), /^flowchart LR/);
  const source = page.locator("#studio .opf-ws-source-host .cm-content");
  await source.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("x");
  await until(() => document.querySelector("#studio .opf-diagram-code .cm-content").contentEditable === "false", "paused");
  await page.keyboard.press("Backspace");
  await until(() => document.querySelector("#studio .opf-diagram-code .cm-content").contentEditable === "true", "and back");
  await page.evaluate(() => window.studio.editor.setReadOnly(true));
  assert.equal(await box.locator("select").isDisabled(), true);
  await page.evaluate(() => window.studio.editor.setReadOnly(false));

  // A highlight survives the moments a box's name is half typed, and goes with the box.
  await page.evaluate(async () => {
    window.studio.destroy();
    await window.openStudio([{ label: "Highlight", document: { name: "Plan", design: { theme: "studio", fontScheme: "roboto" }, slides: [{ title: "Plan", blocks: [{ diagram: { source: "flowchart LR\n  A[Plan] --> B[Ship]", highlight: { nodes: ["Ship"] } } }] }] } }]);
  });
  await box.waitFor();
  await type("flowchart LR\n  A[Plan] --> B[Shi]");
  await until(() => window.studio.editor.getDocument().slides[0].blocks[0].diagram.source.endsWith("[Shi]"), "half a name is drawn");
  assert.equal((await diagram()).highlight, undefined);
  await type("flowchart LR\n  A[Plan] --> B[Ship]");
  await until(() => window.studio.editor.getDocument().slides[0].blocks[0].diagram.highlight?.nodes[0] === "Ship", "the highlight is back");

  // A panel on another editor has its own box.
  await page.evaluate(async () => {
    window.studio.destroy();
    const document_ = { name: "Panel", design: { theme: "studio", fontScheme: "roboto" }, slides: [{ title: "Panel", blocks: [{ text: "Beside" }, { diagram: "flowchart LR\n  A --> B" }] }] };
    window.ed = window.opfWs.createOpfEditor(window.makeHost("host", 900, 700), { ...window.base(), layout: "canvas", document: document_ });
    await window.ed.ready;
    window.side = window.diagramPanel(window.makeHost("side", 360, 700), window.ed, "diagram");
    window.side.selectObject("slides.0.blocks.1.diagram");
  });
  const panel = page.locator("#side .opf-diagram-code");
  await panel.waitFor();
  await panel.getByRole("button", { name: "Decision", exact: true }).click();
  await until(() => window.ed.getDocument().slides[0].blocks[1].diagram === "flowchart LR\n  A --> B\n  B --> C{Approved?}", "a string stays a string");
  assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth), "fits a narrow panel");
  await page.evaluate(() => window.side.destroy());
  assert.equal(await page.locator(".opf-diagram-code").count(), 0);

  // On a phone the box is above the deck's source and nothing is cut off.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { window.ed.destroy(); document.querySelector("#host").remove(); return window.openStudio(); });
  await box.waitFor();
  assert.ok(await box.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1));
  assert.deepEqual(errors, []);
  console.log("diagram code browser checks passed");
} catch (error) {
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  console.error(errors.join("\n"));
  throw error;
} finally {
  await app.close();
}
