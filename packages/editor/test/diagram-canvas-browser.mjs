// Editing a diagram on the slide: its boxes and links are buttons over the drawing, and every change writes the diagram's text.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage();
const { page, errors } = app;
const ev = (fn, arg) => page.evaluate(fn, arg);
const FLOW = "flowchart LR\n  Plan --> Build{Ready?}\n  Build -->|yes| Ship\n  Build -->|no| Plan";
const deck = {
  name: "Process", language: "en-US", design: { theme: "studio", fontScheme: "roboto" },
  slides: [{ id: "flow", title: "How we ship", diagram: FLOW }, { id: "two", title: "Two", blocks: [{ text: "Beside it" }, { diagram: { syntax: "dot", source: "digraph { a -> b }", alt: "Two boxes" } }] }, { id: "pie", title: "Share", diagram: "pie\n  \"A\" : 3\n  \"B\" : 5" }],
};
page.setDefaultTimeout(8000);
try {
  await ev(async (document) => { const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document, layout: "studio" }); await ed.ready; }, deck);
  const source = () => ev(() => { const value = window.ed.session.get(window.at ?? "slides.0.diagram"); return value.source ?? value; });
  const part = (label) => page.getByRole("button", { name: label, exact: true });
  const bar = (label) => page.locator(".opf-studio-diagram-bar").getByRole("button", { name: label, exact: true });
  const box = async (locator) => locator.boundingBox();

  // Before: the picture shows no parts. A double click opens the box under the pointer.
  const middle = async () => { const at = await page.locator(".opf-studio-frame").boundingBox(); return [at.x + at.width / 2, at.y + at.height * 0.6]; };
  await page.mouse.dblclick(...await middle());
  await page.locator(".opf-studio-diagram").waitFor();
  assert.equal(await page.locator(".opf-studio-diagram-part").count(), 6, "three boxes and three links");
  // The buttons lie on the drawing: the one of a box covers the text the slide shows.
  const drawn = await page.locator(".opf-canvas-preview svg").getByText("Ship", { exact: true }).last().boundingBox(), over = await box(part("Ship"));
  assert.ok(over.x <= drawn.x && over.y <= drawn.y && over.x + over.width >= drawn.x + drawn.width && over.y + over.height >= drawn.y + drawn.height, "a button lies over its box");

  // Rename by double click; Enter keeps it, one undo step brings it back.
  await part("Ship").dblclick();
  await page.keyboard.type("Ship it");
  if (shot) await page.screenshot({ path: `${shot}/diagram-rename.png` });
  await page.keyboard.press("Enter");
  assert.equal(await source(), FLOW.replace("Ship", "Ship[Ship it]"));
  await part("Ship it").waitFor();
  assert.equal(await part("Ship it").getAttribute("aria-pressed"), "true");
  if (shot) await page.screenshot({ path: `${shot}/diagram-selected.png` });
  await page.keyboard.press("Control+z");
  assert.equal(await source(), FLOW);
  await part("Ship").waitFor();

  // Escape in the field leaves the text; a link takes and loses its text.
  await part("Plan").dblclick();
  await page.keyboard.type("Nothing");
  await page.keyboard.press("Escape");
  assert.equal(await source(), FLOW);
  await part("Link from Plan to Ready?").dblclick();
  await page.keyboard.type("then");
  await page.keyboard.press("Enter");
  assert.equal(await source(), FLOW.replace("Plan -->", "Plan -->|then|"));
  await part("Link from Ready? to Plan: no").click();
  await page.keyboard.press("Delete");
  const cut = "flowchart LR\n  Plan -->|then| Build{Ready?}\n  Build -->|yes| Ship";
  assert.equal(await source(), cut);

  // Add a box from the selected one, name it straight away, and link it back.
  await part("Ship").click();
  await bar("Add box").click();
  await page.keyboard.type("Measure");
  await page.keyboard.press("Enter");
  assert.equal(await source(), `${cut}\n  Ship --> newStep[Measure]`);
  await part("Measure").click();
  await bar("Link").click();
  if (shot) await page.screenshot({ path: `${shot}/diagram-link.png` });
  await part("Plan").click();
  assert.equal(await source(), `${cut}\n  Ship --> newStep[Measure]\n  newStep --> Plan`);
  // The line of a link picks it too, and the arrow keys walk the parts.
  await part("Measure").click();
  await page.keyboard.press("ArrowLeft");
  assert.notEqual(await page.evaluate(() => document.activeElement.dataset.part), "node:newStep");
  await part("Measure").click();
  await bar("Remove").click();
  assert.equal(await source(), cut);
  assert.equal(await bar("Rename").getAttribute("aria-disabled"), "true", "nothing is selected after a removal");

  // A refusal says why and changes nothing.
  await part("Plan").dblclick();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.keyboard.press("Enter");
  assert.match(await page.locator(".opf-studio").innerText(), /A box needs some text\./u);
  assert.equal(await source(), cut);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".opf-studio-diagram-input").count(), 0);

  // Escape twice, Done and a press elsewhere finish; the diagram stays selected as a block.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".opf-studio-diagram").count(), 0);
  await page.keyboard.press("Enter");
  await page.locator(".opf-studio-diagram").waitFor();
  await bar("Done").click();
  assert.equal(await page.locator(".opf-studio-diagram").count(), 0);
  await page.keyboard.press("Enter");
  await page.locator(".opf-studio-frame").click({ position: { x: 60, y: 60 } });
  assert.equal(await page.locator(".opf-studio-diagram").count(), 0);

  // A DOT diagram beside text, through the command; its object keeps its other fields.
  await ev(() => { window.at = "slides.1.blocks.1.diagram"; return window.ed.goTo(1); });
  await ev(() => window.ed.select("slides.1.blocks.1"));
  await page.locator('.opf-studio-box.is-selected[data-type="diagram"]').waitFor({ state: "attached" });
  await ev(() => window.ed.commands.run("studio.diagram.edit"));
  await part("b").dblclick();
  await page.keyboard.type("Second");
  await page.keyboard.press("Enter");
  assert.deepEqual(await ev(() => window.ed.session.get("slides.1.blocks.1.diagram")), { syntax: "dot", source: 'digraph { a -> b; b [label="Second"]; }', alt: "Two boxes" });
  // Edit as text opens the text of the same diagram.
  await bar("Edit as text").click();
  assert.equal(await page.locator(".opf-studio-diagram").count(), 0);
  await page.locator(".opf-studio textarea:visible").first().waitFor();
  await page.keyboard.press("Escape");

  // A pie is text only, so it opens its text straight away.
  await ev(() => window.ed.goTo(2));
  await page.mouse.dblclick(...await middle());
  await page.locator(".opf-studio textarea:visible").first().waitFor();
  assert.equal(await page.locator(".opf-studio-diagram").count(), 0);
  await page.keyboard.press("Escape");

  // The host's rule holds here too.
  await ev(() => { window.ed.session.setEditRule(() => "Only the owner edits this."); return window.ed.goTo(0); });
  await page.mouse.dblclick(...await middle());
  assert.equal(await page.locator(".opf-studio-diagram").count(), 0);
  assert.deepEqual(errors, []);
  console.log("diagram on the slide: ok");
} finally { await app.close(); }
