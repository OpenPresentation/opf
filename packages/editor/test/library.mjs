import assert from "node:assert/strict";
import { gallery } from "@openpresentation/gallery";
import { validate } from "@openpresentation/opf";
import { createEditorSession } from "../src/index.js";
import { applyLibraryRecord, documentSource, gallerySource, LIBRARY_KINDS, listLibrary, prepareLibraryRecord, searchLibrary, urlSource } from "../src/library.js";

const deck = () => ({ name: "Orchard", design: { theme: "studio" }, slides: [{ title: "Harvest", text: "Apples" }, { title: "Frost", text: "Pears" }] });
const session = (document = deck()) => createEditorSession(document, { catalogs: [gallery] });
const library = gallerySource([gallery]);
const pick = async (source, kind, id, document = deck()) => (await listLibrary(document, source, kind)).find((record) => record.id === id);

// Every gallery record of every kind is listed, found and applied, and one undo restores the deck.
let applied = 0;
for (const kind of Object.keys(LIBRARY_KINDS)) {
  const records = await listLibrary(deck(), library, kind);
  assert.equal(records.length, Object.keys(gallery[kind]).length, kind);
  assert.equal(new Set(records.map((record) => record.key)).size, records.length, "keys are unique");
  for (const record of records) {
    const editor = session();
    const change = applyLibraryRecord(editor, record, { slideIndex: kind === "layouts" ? 1 : undefined });
    assert.equal(editor.validation.valid, true, record.key);
    assert.equal(editor.presentation.catalogs, undefined, "a registered record is referenced, not copied");
    if (!change.changed) continue;
    applied++;
    editor.undo();
    assert.deepEqual(editor.presentation, deck(), record.key);
    assert.equal(editor.canUndo, false, "one step");
  }
}
assert.ok(applied > 100);

const night = await pick(library, "themes", "night");
assert.deepEqual(searchLibrary(await listLibrary(deck(), library, "themes"), " NIGHT ").map((record) => record.id).includes("night"), true);
assert.deepEqual(searchLibrary([night], "night orchard"), []);

// The deck or one slide.
const scoped = session();
assert.equal(applyLibraryRecord(scoped, night, { slideIndex: 1 }).scope, "slide");
assert.equal(scoped.presentation.design.theme, "studio");
assert.equal(scoped.presentation.slides[1].design.theme, "night");
assert.deepEqual(applyLibraryRecord(scoped, await pick(library, "themes", "gazette")).shadowed, [1], "the slide keeps its own");
assert.throws(() => prepareLibraryRecord(deck(), { ...night, kind: "layouts" }), { code: "library-needs-slide" });
await assert.rejects(listLibrary(deck(), library, "charts"), { code: "unknown-library-kind" });

// Another catalog's theme brings its schemes in a group of its own. The deck's gallery references keep working, and the deck is valid alone.
const orchard = {
  source: "https://www.orchard.example/catalog",
  themes: { night: { name: "Orchard night", colorScheme: "bark", fontScheme: "press", "x-order": 3 } },
  colorSchemes: { bark: { ...gallery.colorSchemes[Object.keys(gallery.colorSchemes)[0]], name: "Bark" } },
  fontSchemes: { press: { ...gallery.fontSchemes[Object.keys(gallery.fontSchemes)[0]], name: "Press" } },
};
let reads = 0;
const respond = (body) => async (_url, init) => { reads++; assert.equal(init.credentials, "omit"); return new Response(JSON.stringify(body)); };
const remote = urlSource("https://orchard.example/catalog.json", { fetch: respond(orchard) });
assert.equal(remote.label, "orchard.example");
assert.equal(reads, 0, "nothing is read before it is asked for");
const theirs = await pick(remote, "themes", "night");
await listLibrary(deck(), remote, "colorSchemes");
assert.equal(reads, 1, "and it is read once");
const editor = session();
assert.equal(applyLibraryRecord(editor, theirs, { slideIndex: 0 }).reference, "orchard-example:night");
assert.equal(editor.presentation.design.theme, "studio");
assert.equal(editor.presentation.catalogs.default, undefined);
const group = editor.presentation.catalogs["orchard-example"];
assert.equal(group.source, orchard.source);
assert.deepEqual(Object.keys(group.themes.night), ["name", "colorScheme", "fontScheme"]);
assert.ok(group.colorSchemes.bark && group.fontSchemes.press);
assert.equal(validate(editor.presentation, { catalogs: [gallery] }).findings.some((finding) => finding.severity === "error"), false);
// A second record joins the same group; the same record again changes nothing.
applyLibraryRecord(editor, await pick(remote, "colorSchemes", "bark"), { slideIndex: 1 });
assert.deepEqual(Object.keys(editor.presentation.catalogs), ["orchard-example"]);
assert.equal(applyLibraryRecord(editor, theirs, { slideIndex: 0 }).changed, false);
// A changed record never replaces the version the deck holds.
const changed = { ...orchard, themes: { night: { ...orchard.themes.night, name: "Orchard dusk" } } };
const before = editor.presentation;
assert.throws(() => applyLibraryRecord(editor, { ...theirs, record: changed.themes.night, catalog: changed }, { slideIndex: 1 }), { code: "library-record-differs" });
assert.deepEqual(editor.presentation, before);
// The document's own records.
const own = await listLibrary(editor.presentation, documentSource(), "themes");
assert.deepEqual(own.map((record) => record.reference), ["orchard-example:night"]);
applyLibraryRecord(editor, own[0]);
assert.equal(editor.presentation.design.theme, "orchard-example:night");

// A document at an address is a library too; anything else says so, and a failed read is tried again.
const published = urlSource("https://decks.example/a.opf.json", { fetch: respond(editor.presentation) });
assert.deepEqual((await listLibrary(deck(), published, "themes")).map((record) => record.id), ["night"]);
await assert.rejects(listLibrary(deck(), urlSource("https://decks.example/b", { fetch: respond({ hello: 1 }) }), "themes"), { code: "empty-library" });
let tries = 0;
const flaky = urlSource("https://decks.example/c", { fetch: async () => { if (!tries++) throw Error("offline"); return new Response(JSON.stringify(orchard)); } });
await assert.rejects(listLibrary(deck(), flaky, "themes"), /offline/);
assert.equal((await listLibrary(deck(), flaky, "themes")).length, 1);

console.log(JSON.stringify({ passed: true, applied }));
