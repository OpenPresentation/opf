// Other people and AI agents in the deck: over the slide, on the slide cards and in the source; and where this person is, for the host to send.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage();
const { page, errors } = app;
page.setDefaultTimeout(8000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const deck = { name: "Together", language: "en-US", design: { theme: "studio", fontScheme: "roboto" }, slides: [
  { id: "one", title: "Opening", blocks: [{ id: "a", text: "Every region is up" }] },
  { id: "two", title: "Sales grew in Europe", layout: "two-column", blocks: [{ id: "b", bullets: ["West grew the most", "East is steady", "South is new"] }, { id: "c", chart: { type: "bar", data: { columns: ["Region", "Sales"], rows: [["West", 4], ["East", 3], ["South", 1]] } } }] },
] };
const ana = { id: "ana", name: "Ana", color: "#0f766e", at: "/slides/@two/title", text: { start: 6, end: 10 }, pointer: { x: 0.3, y: 0.5 } };
const ben = { id: "ben", name: "Ben", color: "#b45309", at: "/slides/@two/blocks/@b" };
const agent = { id: "ag1", name: "Chart agent", kind: "agent", owner: "Ana", color: "#7c3aed", status: "editing", at: "/slides/@two/blocks/@c", holds: ["/slides/@two/blocks/@c"] };
const checker = { id: "ag2", name: "Fact checker", kind: "agent", owner: "Ben", color: "#be123c", status: "waiting", at: "/slides/@one", holds: ["/slides/@one"] };
const set = (list) => ev((list) => window.ed.setCollaborators(list), list);
const labels = () => page.locator(".opf-collaborators .opf-collaborator-label").allInnerTexts();
const near = (a, b, slack = 8) => Math.abs(a - b) <= slack;
try {
  await ev(async (document) => {
    window.places = [];
    const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document, layout: "studio", slideIndex: 1 });
    ed.on("presence", (place) => window.places.push(place));
    await ed.ready;
  }, deck);
  await page.locator(".opf-canvas-preview > svg").waitFor();

  await set([agent, ana, ben, checker]);
  assert.deepEqual((await labels()).sort(), ["Ana", "Ana", "Ben", "Chart agent for Ana · editing"]);
  // The agent's dashed frame lies around the chart it holds (or the card that the theme draws the chart on, a card inset around it); Ana's selection lies over the word.
  // A slide drawn again in that moment (its fonts arrived) replaces the element, which then has no box: ask once more.
  const rect = async (selector) => {
    for (let tries = 0; tries < 50; tries++) {
      const box = await page.locator(selector).first().boundingBox();
      if (box) return box;
      await page.waitForTimeout(50);
    }
    assert.fail(`${selector} has no box`);
  };
  const frame = await rect('.opf-collaborator-frame[data-id="ag1"]'), chart = await rect('.opf-canvas-preview [data-opf-path="slides.1.blocks.1.chart"], .opf-canvas-preview [data-opf-path="slides.1.blocks.1"]');
  assert.ok(near(frame.x, chart.x, 24) && near(frame.y, chart.y, 24), JSON.stringify([frame, chart]));
  assert.equal(await page.locator('.opf-collaborator-frame[data-id="ag1"]').evaluate((node) => getComputedStyle(node).borderTopStyle), "dashed");
  assert.equal(await page.locator('.opf-collaborator-frame[data-id="ben"]').evaluate((node) => getComputedStyle(node).borderTopStyle), "solid");
  const title = await rect('.opf-canvas-preview [data-opf-path="slides.1.title"]'), range = await rect('.opf-collaborator-range[data-id="ana"]');
  assert.ok(range.x > title.x + 20 && range.width > 20 && range.width < title.width / 2, JSON.stringify([title, range]));
  // The dots on the cards, with words for a screen reader.
  assert.deepEqual(await page.locator(".slide-card .opf-people .sr-only").allInnerTexts(), ["Here now: Fact checker for Ben", "Here now: Ana, Ben, Chart agent for Ana"]);
  assert.equal(await page.locator(".opf-collaborators").getAttribute("aria-hidden"), "true");
  if (shot) await page.screenshot({ path: `${shot}/collaborators.png` });

  // They stay with what they are at when the slides move, and are not drawn once it is gone.
  await ev(() => window.ed.session.applyPatch([{ op: "add", path: "/slides/0", value: { id: "new", title: "New" } }], { origin: "remote" }));
  await ev(() => window.ed.whenIdle());
  assert.equal((await labels()).length, 4);
  assert.equal(await page.locator('.slide-card[data-index="0"] .opf-people').count(), 0);
  await ev(() => window.ed.session.applyPatch([{ op: "remove", path: "/slides/@two/blocks/@c" }], { origin: "remote" }));
  await ev(() => window.ed.whenIdle());
  assert.deepEqual((await labels()).sort(), ["Ana", "Ana", "Ben"]);
  await ev(() => { window.ed.session.applyPatch([{ op: "remove", path: "/slides/@new" }], { origin: "remote" }); });

  // Many on one slide fold; a pointer that rests fades.
  const crowd = Array.from({ length: 8 }, (_, index) => ({ ...agent, id: `x${index}`, name: `Agent ${index}`, holds: [], at: "/slides/@two/title" }));
  await set([...crowd, ana]);
  assert.equal(await page.locator(".opf-collaborator-more").innerText(), "+5");
  assert.equal(await page.locator('.slide-card[data-index="1"] .opf-people-more').innerText(), "+5");
  assert.ok((await labels()).includes("Ana"), "people are never the ones folded away");
  if (shot) await page.screenshot({ path: `${shot}/collaborators-many.png` });
  await page.locator('.opf-collaborator-pointer[data-idle="true"]').waitFor({ timeout: 6000 });

  // The source: a bar beside what each is at or holds.
  await page.getByRole("button", { name: "Source", exact: true }).click();
  await set([ana, { ...agent, holds: ["/slides/@two/blocks/@b"] }]);
  await page.locator(".cm-line.opf-source-decoration-agent").first().waitFor();
  assert.deepEqual(await page.locator(".cm-line[data-label]").evaluateAll((nodes) => nodes.map((node) => node.dataset.label)), ["Ana", "Chart agent for Ana"]);
  if (shot) await page.screenshot({ path: `${shot}/collaborators-source.png` });

  // Nobody else: nothing is left behind.
  await set([]);
  assert.equal(await page.locator(".opf-collaborators, .opf-people, .cm-line[data-label]").count(), 0);

  // This person's own place.
  await ev(() => { window.places.length = 0; window.ed.canvas.beginEdit("slides.1.title"); });
  await page.keyboard.press("End");
  await page.waitForFunction(() => window.places.at(-1)?.text?.start === 20);
  const { pointer, ...own } = await ev(() => window.places.at(-1));
  assert.deepEqual(own, { at: "/slides/@two/title", text: { start: 20, end: 20 } });
  await ev(() => window.ed.canvas.commit());
  const canvas = await rect(".opf-canvas-preview > svg");
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 4);
  await page.waitForFunction(() => Math.abs((window.places.at(-1)?.pointer?.x ?? 0) - 0.5) < 0.01);
  await ev(() => window.ed.setSlide(0));
  await page.waitForFunction(() => window.places.at(-1)?.at === "/slides/@one");

  for (const list of [null, [{ id: "a" }], [ana, ana], [{ ...ana, color: "red;x:y" }], [{ ...ana, at: "slides.0" }], [{ ...ana, pointer: { x: 2, y: 0 } }], [{ ...agent, status: "asleep" }]])
    assert.equal(await ev((list) => { try { window.ed.setCollaborators(list); return "taken"; } catch (error) { return error.code; } }, list), "invalid-collaborators");
  assert.deepEqual(errors, []);
  console.log("collaborators-browser: ok");
} finally { await app.close(); }
