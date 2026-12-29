// The Comments tab of the Studio and the markers on the slide: reading, writing, answering and settling, by mouse and keyboard, while others edit.
import assert from "node:assert/strict";
import { startStudioPage } from "./support/studio-page.mjs";

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage({ bundle: { extraEntry: `
  import { commentsPanel } from './src/comments-panel.js';
  window.commentsPanel = commentsPanel;
` } });
const { page, errors } = app;
page.setDefaultTimeout(8000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const deck = { name: "Review", language: "en-US", design: { theme: "studio", fontScheme: "roboto" }, slides: [
  { id: "results", title: "Tests pass in every region", layout: "two-column", blocks: [{ id: "b", bullets: ["West grew the most", "East is steady", "South is new"] }, { id: "c", chart: { type: "bar", data: { columns: ["Region", "Sales"], rows: [["West", 4], ["East", 3], ["South", 1]] } } }] },
  { id: "next", title: "Next steps", blocks: [{ text: "Agree on the budget" }] },
], comments: [
  { block: "c", author: "Dana Reyes", created: "2026-12-21T09:00:00Z", text: "Where do these numbers come from?", replies: [{ author: "Sam Okoye", created: "2026-12-21T10:30:00Z", text: "The sales report of Friday." }] },
  { slide: "results", author: "Sam Okoye", created: "2026-12-21T11:00:00Z", text: "Is this title still true?" },
  { author: "Dana Reyes", text: "Send this to finance before Friday." },
  { slide: "next", author: "Dana Reyes", text: "Done already.", resolved: true },
] };
const comments = () => ev(() => window.ed.session.presentation.comments);
const marker = (name) => page.locator(".opf-comment-markers").getByRole("button", { name });
const open = (document, options = {}) => ev(async ({ document, options }) => {
  window.ed?.destroy();
  const { author, ...rest } = options;
  const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost("host", options.width ?? 1400), { ...window.base(), document, layout: "studio", studio: { hostPanels: [window.commentsPanel({ ...(author ? { author } : {}), locale: "en-US" })] }, ...rest });
  await ed.ready;
}, { document, options });
try {
  await open(deck, { author: { name: "Ana Ruiz" } });
  await marker("1 comment on Chart").waitFor();
  if (shot) await page.screenshot({ path: `${shot}/comments-markers.png` });

  // The marker stands beside its chart (or the card that the theme draws the chart on, a card inset around it) and opens the comment in the side panel, not in a popup.
  const mark = await marker(/on Chart/u).boundingBox(), chart = await page.locator('.opf-canvas-preview [data-opf-path="slides.0.blocks.1.chart"], .opf-canvas-preview [data-opf-path="slides.0.blocks.1"]').first().boundingBox();
  assert.ok(mark.x > chart.x + chart.width / 2 && mark.y >= chart.y - 24 && mark.y < chart.y + chart.height / 2, JSON.stringify([mark, chart]));
  await marker(/on Chart/u).click();
  const panel = page.locator(".opf-comments"), rows = panel.locator(".opf-comments-thread"), alert = panel.getByRole("alert");
  assert.equal(await page.getByRole("tab", { name: "Comments" }).getAttribute("aria-selected"), "true");
  assert.match(await ev(() => document.activeElement.textContent), /Where do these numbers/u);
  assert.equal(await rows.count(), 3);
  assert.deepEqual(await panel.locator(".opf-changes-group").allInnerTexts().then((all) => all.map((text) => text.toLowerCase())), ["the whole deck", "slide 1: tests pass in every region"]);
  if (shot) await page.screenshot({ path: `${shot}/comments-panel.png` });

  // An answer by keyboard, kept while someone else's comment arrives.
  await panel.getByRole("button", { name: "Reply to the comment by Dana Reyes" }).last().click();
  await page.keyboard.type("Checked, they are");
  await ev(() => window.ed.session.applyPatch([{ op: "add", path: "/comments/0", value: { id: "lee", block: "b", author: "Lee", text: "Too long?" } }], { origin: "remote" }));
  await rows.nth(3).waitFor();
  await page.keyboard.type(" right.");
  await page.keyboard.press("Control+Enter");
  let now = (await comments()).find(({ block }) => block === "c");
  assert.deepEqual([now.replies.at(-1).author, now.replies.at(-1).text], ["Ana Ruiz", "Checked, they are right."]);
  assert.ok(now.id && now.replies.every(({ id }) => id));

  // A new comment is about what is selected; what it is about stays while it is being written.
  await ev(() => window.ed.select("slides.0.blocks.0"));
  const box = panel.getByRole("textbox", { name: "Write a comment" }), about = panel.getByRole("combobox");
  assert.match(await about.evaluate((node) => node.selectedOptions[0].text), /^Bullets "West grew/u);
  await box.fill("Say which year.");
  await ev(() => window.ed.goTo(1));
  await page.waitForFunction(() => window.ed.slideIndex === 1);
  await panel.getByRole("button", { name: "Add the comment" }).click();
  assert.deepEqual((({ block, author, text }) => ({ block, author, text }))((await comments()).at(-1)), { block: "b", author: "Ana Ruiz", text: "Say which year." });
  assert.equal(await box.inputValue(), "");
  assert.match(await about.evaluate((node) => node.selectedOptions[0].text), /^Slide 2: Next steps/u);

  // Back to the block from the comment; the count is on its marker.
  await panel.getByRole("button", { name: /^Bullets/u }).last().click();
  await marker(/^2 comments on Bullets/u).waitFor();

  // Resolved comments leave the slide and the list until asked for.
  await panel.getByRole("button", { name: "Resolve the comment by Sam Okoye" }).click();
  await marker(/on this slide/u).waitFor({ state: "detached" });
  await panel.getByRole("button", { name: "Show 2 resolved comments" }).click();
  await panel.getByRole("button", { name: "Reopen the comment by Sam Okoye" }).click();
  await marker("1 comment on this slide").waitFor();

  // A deleted block leaves its comments on the slide; one undo brings both back.
  await ev(() => window.ed.session.applyPatch([{ op: "remove", path: "/slides/0/blocks/0" }]));
  await marker("3 comments on this slide").waitFor();
  await ev(() => window.ed.session.undo());
  await marker(/^2 comments on Bullets/u).waitFor();
  if (shot) await page.screenshot({ path: `${shot}/comments-after.png` });

  // Without an author the panel asks for a name; on a phone a marker opens the bottom sheet.
  await open(deck, { width: 420 });
  await marker(/on Chart/u).click();
  await rows.first().waitFor();
  assert.ok(await rows.first().isVisible());
  await box.fill("From a phone");
  await panel.getByRole("button", { name: "Add the comment" }).click();
  assert.match(await alert.innerText(), /Enter your name/u);
  assert.equal(await box.inputValue(), "From a phone");
  await panel.getByRole("textbox", { name: "Your name" }).fill("Kim");
  await panel.getByRole("button", { name: "Add the comment" }).click();
  assert.equal((await comments()).at(-1).author, "Kim");
  if (shot) await page.screenshot({ path: `${shot}/comments-phone.png` });

  // Read-only: everything can be read, nothing written.
  await open(deck, { author: { name: "Ana" }, readOnly: true });
  await marker(/on Chart/u).click();
  assert.equal(await box.isVisible(), false);
  assert.equal(await panel.getByRole("button", { name: /^(Reply|Resolve|Delete)/u }).count(), 0);
  assert.match(await panel.innerText(), /read-only/u);
  assert.deepEqual(errors, []);
  console.log("comments-panel-browser: ok");
} finally { await app.close(); }
