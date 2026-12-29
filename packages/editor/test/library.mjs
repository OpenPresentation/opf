import assert from "node:assert/strict";
import { gallery } from "@openpresentation/gallery";
import { resolveReference, validate } from "@openpresentation/opf";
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
const newer = await pick(urlSource("https://orchard.example/new", { fetch: respond(changed) }), "themes", "night");
assert.throws(() => applyLibraryRecord(editor, newer, { slideIndex: 1 }), { code: "library-record-differs" });
assert.deepEqual(editor.presentation, before);
// The document's own records.
const own = await listLibrary(editor.presentation, documentSource(), "themes");
assert.deepEqual(own.map((record) => record.reference), ["orchard-example:night"]);
applyLibraryRecord(editor, own[0]);
assert.equal(editor.presentation.design.theme, "orchard-example:night");

// A record that builds on others (`extends`) is shown whole and brings all of them: from its own catalog, from the others of its source (a document
// that embeds them), or, when the deck finds the same record itself, from there.
const studio = gallery.colorSchemes.studio;
const catalogs = [gallery];
const layered = {
  source: "https://layers.example/",
  themes: {
    top: { name: "Top", extends: "middle", colorScheme: "tinted" },
    middle: { name: "Middle", extends: "base", fontScheme: "press" },
    base: { ...gallery.themes.night, name: "Base" },
    lost: { name: "Lost", extends: "gone" },
    loop: { name: "Loop", extends: "loop", colorScheme: "tinted" },
  },
  colorSchemes: { tinted: { name: "Tinted", extends: "studio", accent1: "#123456" } },
  fontSchemes: orchard.fontSchemes,
};
const layers = urlSource("https://layers.example/catalog.json", { fetch: respond(layered) });
const top = (await listLibrary(deck(), layers, "themes", { catalogs })).find((record) => record.id === "top");
assert.equal(top.record.background !== undefined, gallery.themes.night.background !== undefined, "with what the record below gives");
assert.equal(top.record.extends, undefined);
const tinted = (await listLibrary(deck(), layers, "colorSchemes", { catalogs }))[0];
assert.deepEqual([tinted.record.accent1, tinted.record.accent2], ["#123456", studio.accent2]);
const layeredDeck = session();
applyLibraryRecord(layeredDeck, top);
const copied = layeredDeck.presentation.catalogs["layers-example"];
assert.deepEqual([Object.keys(copied.themes), Object.keys(copied.colorSchemes), Object.keys(copied.fontSchemes)], [["top", "middle", "base"], ["tinted"], ["press"]]);
assert.deepEqual(copied.themes.top, layered.themes.top, "as it is written");
const whole = resolveReference(layeredDeck.presentation, "themes", "layers-example:top", { catalogs });
assert.equal(whole.extends.problem, undefined);
assert.deepEqual(whole.extends.chain.map((record) => record.id), ["top", "middle", "base"]);
assert.equal(resolveReference(layeredDeck.presentation, "colorSchemes", "tinted", { catalogs, group: "layers-example" }).record.accent2, studio.accent2);
assert.equal(validate(layeredDeck.presentation, { catalogs }).findings.some((finding) => finding.severity === "error"), false);
assert.equal(applyLibraryRecord(layeredDeck, top).changed, false);
layeredDeck.undo();
assert.deepEqual(layeredDeck.presentation, deck(), "one step");
// What cannot come along stops the choice, with the deck as it was.
const lost = (await listLibrary(deck(), layers, "themes", { catalogs })).filter((record) => ["lost", "loop"].includes(record.id));
assert.throws(() => applyLibraryRecord(layeredDeck, lost[0]), { code: "library-record-incomplete" });
const alone = createEditorSession(deck());
assert.throws(() => applyLibraryRecord(alone, { ...tinted, context: { catalogs: { library: layered } } }), { code: "library-record-incomplete" }, "nothing has the scheme below");
applyLibraryRecord(alone, tinted);
assert.deepEqual(Object.keys(alone.presentation.catalogs["layers-example"].colorSchemes), ["tinted", "studio"], "a deck without the gallery gets the scheme below too");
assert.deepEqual(layeredDeck.presentation, deck());
// A deck that embeds its own older studio scheme: the copy is what its author saw, not this gallery's.
const older = { ...studio, accent2: "#654321" };
const authored = { ...deck(), catalogs: { default: { source: gallery.source, colorSchemes: { studio: older } }, custom: { colorSchemes: { mine: { name: "Mine", extends: "studio", accent1: "#0B5FFF" } } } } };
const mine = (await listLibrary(deck(), urlSource("https://decks.example/mine", { fetch: respond(authored) }), "colorSchemes", { catalogs })).find((record) => record.id === "mine");
assert.equal(mine.record.accent2, "#654321");
const borrowed = session();
const { reference } = applyLibraryRecord(borrowed, mine);
assert.equal(resolveReference(borrowed.presentation, "colorSchemes", reference, { catalogs }).record.accent2, "#654321");
assert.equal(resolveReference(borrowed.presentation, "colorSchemes", "studio", { catalogs }).record.accent2, studio.accent2, "the deck's own reference keeps its meaning");

// A document at an address is a library too; anything else says so, and a failed read is tried again.
const published = urlSource("https://decks.example/a.opf.json", { fetch: respond(editor.presentation) });
assert.deepEqual((await listLibrary(deck(), published, "themes")).map((record) => record.id), ["night"]);
await assert.rejects(listLibrary(deck(), urlSource("https://decks.example/b", { fetch: respond({ hello: 1 }) }), "themes"), { code: "empty-library" });
let tries = 0;
const flaky = urlSource("https://decks.example/c", { fetch: async () => { if (!tries++) throw Error("offline"); return new Response(JSON.stringify(orchard)); } });
await assert.rejects(listLibrary(deck(), flaky, "themes"), /offline/);
assert.equal((await listLibrary(deck(), flaky, "themes")).length, 1);

console.log(JSON.stringify({ passed: true, applied }));
