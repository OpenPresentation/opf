// CE-12: an app's own pictures in Studio: the finder searches them, uploads go to the app or into the deck, and each use is one undo step.
import assert from "node:assert/strict";
import { resolveAssetStore, searchPictures, storePicture } from "../dist/asset-store.js";
import { startStudioPage } from "./support/studio-page.mjs";

const svg = (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${color}"/></svg>`;
const uri = (color) => `data:image/svg+xml;utf8,${encodeURIComponent(svg(color))}`;

// ---- without a page ------------------------------------------------------------------------------------------------------------------------
assert.deepEqual(resolveAssetStore(), {});
assert.throws(() => resolveAssetStore({ assetStore: { search: 3 } }), { code: "invalid-asset-store" });
{
  const old = () => "https://a.example/old.png", store = resolveAssetStore({ onAddAsset: old, assetStore: { search: ({ text }) => [{ src: " x.png ", title: text }, { title: "no address" }, null, { src: "y.png", thumbnail: "javascript:alert(1)" }] } });
  assert.equal(store.upload, old);
  assert.deepEqual(await searchPictures(store, { text: " cat " }), { items: [{ src: "x.png", thumbnail: "x.png", title: "cat" }, { src: "y.png" }] });
  await assert.rejects(searchPictures({ search: () => 3 }), { code: "invalid-asset-store" });
  const file = new File([svg("red")], "red.svg", { type: "image/svg+xml" });
  assert.deepEqual(await storePicture(store, file), { src: "https://a.example/old.png" });
  assert.equal((await storePicture({}, file)).image.mediaType, "image/svg+xml");
  await assert.rejects(storePicture({ upload: () => "" }, file), { code: "invalid-asset-reference" });
}

const shot = process.env.OPF_SHOTS;
const app = await startStudioPage();
const { page, errors } = app;
const ev = (fn, arg) => page.evaluate(fn, arg);
page.setDefaultTimeout(8000);
const deck = { name: "Pictures", language: "en-US", design: { theme: "studio", fontScheme: "roboto" }, slides: [{ id: "one", title: "Our work", blocks: [{ text: "What we make" }] }, { id: "two", title: "One picture", blocks: [{ image: { src: uri("gray"), alt: "Old", title: "Old", fit: "cover" }, caption: "Kept" }, { text: "Beside it" }] }] };
const names = ["Forest", "Lake", "Desert", "Harbor", "City", "Field", "Snow"], colors = ["#2f6b4f", "#4a7fa5", "#c99a5b", "#33506b", "#8a8f98", "#9db36a", "#dfe7ec"];
try {
  const mount = (upload) => ev(async ({ deck, pictures, upload }) => {
    window.ed?.destroy();
    window.asked = [];
    const assetStore = {
      search: async ({ text, cursor = 0 }) => { window.asked.push([text, cursor]); const found = pictures.filter((item) => item.title.toLowerCase().includes(text.toLowerCase())); return { items: found.slice(cursor, cursor + 6), ...(found.length > cursor + 6 ? { cursor: cursor + 6 } : {}) }; },
      ...(upload ? { upload: async ({ name, bytes, mediaType }) => { window.stored = [name, bytes.length, mediaType]; return { src: pictures[0].src, alt: "From the app" }; } } : {}),
    };
    const ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document: deck, layout: "studio", assetStore });
    await ed.ready;
  }, { deck, upload, pictures: names.map((title, index) => ({ title, alt: `A ${title.toLowerCase()}`, src: uri(colors[index]) })) });
  const read = () => ev(() => window.ed.session.presentation);
  /** The deck without the block ids Studio adds. */
  const plain = async () => { const deck = await read(); for (const slide of deck.slides) for (const block of slide.blocks) delete block.id; return deck; };
  const panel = page.locator(".opf-studio-pictures");
  const picture = (name) => panel.getByRole("option", { name, exact: true });

  // Insert asks the app for pictures; more pages follow; typing searches.
  await mount(true);
  await ev(() => window.ed.select("slides.0.blocks.0"));
  await ev(() => window.ed.commands.run("studio.insert.image"));
  await picture("Forest").waitFor();
  // It is no dialog: it stands in the right panel's place, the slide stays usable, and asking again leaves one finder.
  assert.equal(await page.locator("[aria-modal=true]:visible, dialog[open]").count(), 0);
  assert.ok(await ev(() => document.querySelector(".opf-studio-pictures").parentElement.matches(".opf-studio-right") && document.querySelector(".opf-studio-tabs").offsetParent === null));
  await ev(() => { window.ed.commands.run("studio.insert.image"); });
  await picture("Forest").waitFor();
  assert.equal(await panel.count(), 1);
  assert.equal(await panel.getByRole("option").count(), 6);
  await panel.getByRole("button", { name: "Show more" }).click();
  await picture("Snow").waitFor();
  await panel.getByRole("searchbox").fill("la");
  await page.waitForFunction(() => document.querySelectorAll(".opf-studio-picture").length === 1);
  await panel.getByRole("searchbox").fill("");
  await picture("Forest").waitFor();
  await picture("Lake").click();
  assert.equal(await panel.getByRole("textbox", { name: /Description/ }).inputValue(), "A lake");
  if (shot) await page.screenshot({ path: `${shot}/pictures.png` });
  await panel.getByRole("textbox", { name: /Description/ }).fill("The lake in May");
  await panel.getByRole("button", { name: "Use picture" }).click();
  await page.waitForFunction(() => window.ed.session.presentation.slides[0].blocks.length === 2);
  assert.deepEqual((await read()).slides[0].blocks[1], { id: "image-1", image: { src: uri(colors[1]), alt: "The lake in May" } });
  await ev(() => window.ed.session.undo());
  assert.deepEqual(await plain(), deck, "one undo step");

  // Escape closes without a change, and typing in the panel never reaches the slide's shortcuts.
  await ev(() => window.ed.commands.run("studio.insert.image"));
  await panel.getByRole("searchbox").fill("nothing like this");
  await page.getByText('Nothing found for "nothing like this".').waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await panel.count(), 0);
  assert.ok(await ev(() => document.querySelector(".opf-studio-tabs").offsetParent !== null), "the right panel is back");
  assert.deepEqual(await plain(), deck);

  // Replace keeps what belongs to the block; an upload goes to the app.
  await ev(() => window.ed.goTo(1));
  await ev(() => window.ed.select("slides.1.blocks.0"));
  await ev(() => window.ed.commands.run("studio.image.replace"));
  const files = { name: "new.svg", mimeType: "image/svg+xml", buffer: Buffer.from(svg("teal")) };
  await panel.locator('input[type="file"]').setInputFiles({ name: "notes.svg", mimeType: "image/svg+xml", buffer: Buffer.from("not a picture") });
  await panel.getByText(/is not a PNG, JPEG, GIF, WebP or SVG image/).waitFor();
  await panel.locator('input[type="file"]').setInputFiles(files);
  await panel.getByText("new.svg is ready.").waitFor();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.ed.session.presentation.slides[1].blocks[0].image.alt === "From the app");
  assert.deepEqual((await plain()).slides[1].blocks[0], { image: { src: uri(colors[0]), alt: "From the app", fit: "cover" }, caption: "Kept" });
  assert.equal((await ev(() => window.stored))[0], "new.svg");

  // On a phone's width the finder is the bottom sheet, and it goes with the choice.
  await ev(() => { document.querySelector("#host").style.width = "390px"; });
  await page.waitForFunction(() => document.querySelector(".opf-studio").dataset.width === "narrow");
  await ev(() => { window.ed.commands.run("studio.image.replace"); });
  await picture("Lake").click();
  if (shot) await page.screenshot({ path: `${shot}/pictures-narrow.png` });
  await panel.getByRole("button", { name: "Use picture" }).click();
  await page.waitForFunction(() => window.ed.session.presentation.slides[1].blocks[0].image.alt === "A lake");
  assert.equal(await ev(() => document.querySelector(".opf-studio").dataset.sheet), "");
  await ev(() => { document.querySelector("#host").style.width = "1400px"; });

  // Without an upload the deck keeps the picture as an asset, in the same undo step.
  await mount(false);
  await ev(() => window.ed.goTo(1));
  await ev(() => window.ed.select("slides.1.blocks.0"));
  await ev(() => window.ed.commands.run("studio.image.replace"));
  await panel.locator('input[type="file"]').setInputFiles(files);
  await panel.getByText("new.svg is ready.").waitFor();
  await panel.getByRole("button", { name: "Use picture" }).click();
  await page.waitForFunction(() => window.ed.session.presentation.assets?.new);
  assert.deepEqual((await read()).slides[1].blocks[0].image, { src: "asset:new", fit: "cover" });
  await ev(() => window.ed.session.undo());
  assert.deepEqual(await plain(), deck);
  assert.deepEqual(errors, []);
  console.log("asset store: ok");
} finally { await app.close(); }
