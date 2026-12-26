import assert from "node:assert/strict";
import test from "node:test";
import { gallery } from "@openpresentation/gallery";
import { galleryIconSets } from "@openpresentation/gallery/icon-sets";
import { validate } from "@openpresentation/opf";
import { contentStudios, createStudioDraft, readStudioDraft } from "../dist/object-studio.js";
import { studioExamples, studioKinds } from "../dist/studio-catalog.js";

const key = "org.openpresentation.studio";
const catalogs = [gallery, galleryIconSets()];
const chart = { type: "column", data: { columns: ["Region", "Trips"], rows: [["East", 4]] } };
const deck = { name: "Traffic", slides: [{ title: "Intro" }, { blocks: [{ chart }, { chart: { ...chart, legend: "left" } }] }] };
const target = contentStudios.chart.objects(deck, 1)[1];
const blob = value => new Blob([JSON.stringify(value)]);

test("every Studio starter round trips with its last selected object and unrelated extensions", async () => {
  for (const kind of studioKinds) for (const { document, label } of studioExamples(kind)) {
    const input = { ...document, extensions: { ...document.extensions, "example.private": { keep: true } } };
    const before = JSON.stringify(input);
    const object = contentStudios[kind].objects(input, 0).at(-1);
    const file = await createStudioDraft(kind, input, 0, object, catalogs);
    assert.equal(file.type, "application/json");
    assert.equal(JSON.stringify(input), before, label);
    const result = await readStudioDraft(file, kind);
    assert.equal(result.slideIndex, 0);
    assert.equal(result.initialObject, object.path, label);
    assert.deepEqual(result.document.extensions, input.extensions, label);
    assert.ok(validate(result.document, { catalogs: [] }).valid, label);
  }
});

test("the transport marker restores a nested selection and leaves no save destination", async () => {
  const file = await createStudioDraft("chart", deck, 1, target);
  const serialized = JSON.parse(await file.text());
  const marker = serialized.extensions[key];
  assert.deepEqual(marker, { format: "opf-studio-draft/1", kind: "chart", slide: 1, object: "/slides/1/blocks/1/chart" });
  assert.deepEqual(await readStudioDraft(file, "chart"), { document: deck, slideIndex: 1, initialObject: target.path });
  await assert.rejects(createStudioDraft("chart", serialized, 1, target), /already contains/);
  await assert.rejects(createStudioDraft("chart", deck, 0, target), /selected chart is missing/);
  await assert.rejects(readStudioDraft(file, "table"), /Chart Studio/);
  for (const change of [{ slide: -1 }, { slide: "1" }, { slide: 0 }, { object: "/slides/1/blocks/2/chart" }, { format: "unknown" }]) {
    await assert.rejects(readStudioDraft(blob({ ...deck, extensions: { [key]: { ...marker, ...change } } }), "chart"));
  }
  await assert.rejects(readStudioDraft(blob(deck), "chart"), /Download Studio draft/);
  await assert.rejects(readStudioDraft(new Blob([new Uint8Array([0xff])]), "chart"), /OPF JSON/);
  await assert.rejects(readStudioDraft({ size: 50 * 1024 * 1024 + 1 }, "chart"), /50 MiB/);
});
