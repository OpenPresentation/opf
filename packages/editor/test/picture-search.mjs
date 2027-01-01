// The picture search of "Add content": what the request holds, which answers are used, and the one patch that copies a picture into the deck.
import assert from "node:assert/strict";
import { createEditorSession } from "../dist/index.js";
import { galleryPictureSearch, loadPicture, pictureCredit, preparePictureInsert } from "../dist/picture-search.js";

const picture = (name, more = {}) => ({ name: `opf-graphics:${name}`, title: "Team meeting", library: "OPF Graphics", gallery: "graphics", license: "CC0-1.0", use: "Free, also for client work", file: `https://media.example/${name}.svg`, page: `https://gallery.example/${name}`, ...more });
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20"/></svg>';
const answering = (body, { status = 200, type = "application/json" } = {}) => {
  const calls = [];
  return Object.assign(async (url, init) => { calls.push({ url: String(url), init }); return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": type } }); }, { calls });
};

// The request: the words and the kind only. Over all kinds icons come last, and what cannot be used is left out.
{
  const fetcher = answering({ total: 9, pictures: [picture("icon", { gallery: "icons" }), picture("plain", { file: "http://media.example/a.svg" }), picture("clip", { gallery: "motion" }), picture("no-license", { license: undefined }), picture("one"), picture("two")] });
  const found = await galleryPictureSearch("https://gallery.example/api/pictures", fetcher)({ query: "team meeting", limit: 3 });
  assert.deepEqual(found.pictures.map(({ name }) => name), ["opf-graphics:one", "opf-graphics:two", "opf-graphics:icon"]);
  assert.equal(found.total, 9);
  assert.deepEqual([...new URL(fetcher.calls[0].url).searchParams.keys()], ["q", "limit"]);
  assert.equal(fetcher.calls[0].init.credentials, "omit");
  assert.equal(fetcher.calls[0].init.referrerPolicy, "no-referrer");
  await galleryPictureSearch("https://gallery.example/api/pictures", fetcher)({ query: "x", gallery: "icons", limit: 12 });
  assert.equal(new URL(fetcher.calls[1].url).search, "?q=x&gallery=icons&limit=12");
}
await assert.rejects(galleryPictureSearch("https://gallery.example/api/pictures", answering("down", { status: 503 }))({ query: "x" }), /did not answer/);

// The file is checked as an upload is.
const image = await loadPicture(picture("team-meeting"), { fetcher: answering(SVG, { type: "image/svg+xml" }) });
assert.equal(image.mediaType, "image/svg+xml");
await assert.rejects(loadPicture(picture("x"), { fetcher: answering("<html></html>", { type: "text/html" }) }), /not a PNG/);
await assert.rejects(loadPicture(picture("x"), { fetcher: answering(SVG.replace("<rect", "<script>1</script><rect"), { type: "image/svg+xml" }) }), /script/);
await assert.rejects(loadPicture(picture("x"), { fetcher: answering("", { status: 404 }) }), /could not be loaded/);
await assert.rejects(loadPicture(picture("x", { file: "http://media.example/a.svg" })), /https/);

// One undoable step: the asset with its credit, and the block that names it. A second copy gets an id of its own.
{
  const deck = { name: "Deck", slides: [{ title: "Plan", list: ["One", "Two"] }] };
  const editor = createEditorSession(deck);
  const prepared = preparePictureInsert(editor.presentation, "/slides/0", picture("team-meeting"), image, 1);
  editor.applyPatch(prepared.patches, { rejectInvalid: true });
  const { assets, slides } = editor.presentation;
  assert.deepEqual(slides[0].blocks, [{ list: ["One", "Two"] }, { image: "asset:team-meeting" }]);
  assert.match(assets["team-meeting"].src, /^data:image\/svg\+xml;base64,/);
  assert.equal(assets["team-meeting"].alt, "Team meeting");
  assert.equal(assets["team-meeting"].description, "OPF Graphics, CC0-1.0. Free, also for client work. https://gallery.example/team-meeting");
  editor.applyPatch(preparePictureInsert(editor.presentation, "/slides/0", picture("team-meeting"), image, 2).patches, { rejectInvalid: true });
  assert.deepEqual(Object.keys(editor.presentation.assets), ["team-meeting", "team-meeting-2"]);
  editor.undo(); editor.undo();
  assert.deepEqual(structuredClone(editor.presentation), deck);
}
assert.equal(pictureCredit(picture("x", { use: "Keep the notice", author: "Jo Doe", page: undefined })), "OPF Graphics, CC0-1.0. Keep the notice. Jo Doe.");
console.log("Picture search passed.");
