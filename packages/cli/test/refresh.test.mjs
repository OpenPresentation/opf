// opf#1435: `opf fill` writes a deck that remembers its template and data, and `opf refresh` brings in new numbers and a newer template.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const CLI_BIN = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const temp = await mkdtemp(path.join(tmpdir(), "opf-refresh-"));
after(() => rm(temp, { recursive: true, force: true }));
const run = (args, options = {}) => {
  const result = spawnSync(process.execPath, [CLI_BIN, ...args], { encoding: "utf8", cwd: temp, ...options });
  return { ...result, notes: result.stderr.split("\n").filter((line) => line.startsWith("note: ")) };
};
const write = (name, value) => writeFile(path.join(temp, name), typeof value === "string" ? value : JSON.stringify(value));
const read = async (name) => JSON.parse(await readFile(path.join(temp, name), "utf8"));
const template = (version = 7) => ({
  name: "Review", template: true, version,
  variables: { client: { type: "text" }, saved: { type: "number", format: "$#,##0" }, hours: { type: "number" } },
  slides: [{ id: "result", title: "{{client}} saved {{saved}} this quarter", text: "{{hours}} hours of work removed" }, { id: "next", title: "What comes next" }],
});
await mkdir(path.join(temp, "decks"));
await write("review.opf.json", template());
await write("clients.csv", "client,saved,hours\nInitech,12000,90\nGlobex,48200,260\n");

describe("opf refresh", () => {
  test("a filled deck names its files relative to itself, and new numbers keep an edited title", async () => {
    assert.equal(run(["fill", "review.opf.json", "clients.csv", "decks/{client}.opf.json"]).status, 0);
    const deck = await read("decks/globex.opf.json");
    assert.deepEqual(deck.madeFrom, { template: "../review.opf.json", templateVersion: 7, data: "../clients.csv", row: { client: "Globex" } });
    deck.slides[0].title = "{{client}} saved {{saved}}, twice the plan";
    deck.variables.hours.keep = true;
    await write("decks/globex.opf.json", deck);
    assert.equal(run(["refresh", "decks/globex.opf.json", "--check"]).status, 0, "the data is the same");
    await write("clients.csv", "client,saved,hours\nInitech,13000,95\nGlobex,61500,310\n");
    const check = run(["refresh", "decks/globex.opf.json", "--check"]);
    assert.equal(check.status, 1);
    assert.deepEqual(await read("decks/globex.opf.json"), deck, "--check writes nothing");
    const result = run(["refresh", "decks/globex.opf.json", "-i"]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.notes, [`note: 'hours' stays 260 ("keep": true); the data has 310`]);
    assert.deepEqual(JSON.parse(result.stdout).refresh, { changed: [{ id: "saved", from: 48200, to: 61500 }], kept: [{ id: "hours", value: 260, given: 310 }], notGiven: [] });
    const fresh = await read("decks/globex.opf.json");
    assert.equal(fresh.variables.saved.value, 61500);
    assert.equal(fresh.slides[0].title, "{{client}} saved {{saved}}, twice the plan");
    assert.deepEqual(fresh.madeFrom, deck.madeFrom);
  });

  test("--data and an output elsewhere rewrite the names, and the template's newer version is mentioned", async () => {
    await write("clients-q4.json", [{ client: "Globex", saved: 70000, hours: 1 }]);
    await write("review.opf.json", { ...template(8), slides: [...template().slides, { id: "thanks", title: "Thank you, {{client}}" }] });
    const result = run(["refresh", "decks/globex.opf.json", "q4.opf.json", "--data", "clients-q4.json"]);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.notes.some((line) => line.includes("../review.opf.json is now at version 8; this deck was filled from version 7")), result.stderr);
    assert.deepEqual((await read("q4.opf.json")).madeFrom, { template: "review.opf.json", templateVersion: 7, data: "clients-q4.json", row: { client: "Globex" } });
  });

  test("--template-was brings a newer template in; a collision writes nothing until --prefer picks a side", async () => {
    await write("review-7.opf.json", template());
    const merged = run(["refresh", "decks/globex.opf.json", "merged.opf.json", "--template-was", "review-7.opf.json"]);
    assert.equal(merged.status, 0, merged.stderr);
    const deck = await read("merged.opf.json");
    assert.deepEqual(deck.slides.map((slide) => slide.title), ["{{client}} saved {{saved}}, twice the plan", "What comes next", "Thank you, {{client}}"]);
    assert.equal(deck.madeFrom.templateVersion, 8);
    const next = template(9);
    next.slides[0].title = "A record quarter for {{client}}";
    await write("review-9.opf.json", next);
    const collided = run(["refresh", "decks/globex.opf.json", "never.opf.json", "--template-was", "review-7.opf.json", "--template", "review-9.opf.json"]);
    assert.equal(collided.status, 1);
    const error = JSON.parse(collided.stderr);
    assert.equal(error.code, "merge-conflict");
    assert.equal(error.refresh.merge.conflicts[0].path, "/slides/0/title");
    await assert.rejects(read("never.opf.json"));
    assert.equal(run(["refresh", "decks/globex.opf.json", "theirs.opf.json", "--template-was", "review-7.opf.json", "--template", "review-9.opf.json", "--prefer", "theirs"]).status, 0);
    assert.equal((await read("theirs.opf.json")).slides[0].title, "A record quarter for {{client}}");
  });

  test("--flatten writes the values into the slides and leaves no list of them", () => {
    const deck = JSON.parse(run(["fill", "review-7.opf.json", "-", "--flatten"], { input: JSON.stringify({ client: "Globex", saved: 5, hours: 2 }) }).stdout);
    assert.deepEqual(Object.keys(deck), ["name", "slides"]);
    assert.equal(deck.slides[0].title, "Globex saved $5 this quarter");
  });

  test("what cannot be refreshed says why", async () => {
    const code = (args, options) => JSON.parse(run(args, options).stderr).code;
    await write("gone.csv", "client,saved,hours\nInitech,1,2\n");
    assert.equal(code(["refresh", "decks/globex.opf.json", "--data", "gone.csv"]), "row-not-found");
    await write("plain.opf.json", { slides: [{ title: "Plain" }] });
    assert.equal(code(["refresh", "plain.opf.json", "--data", "gone.csv"]), "not-filled");
    assert.equal(code(["refresh", "plain.opf.json"]), "missing-value");
    // A deck from somebody else cannot pick a file of this computer by its full path.
    await write("odd.opf.json", { ...(await read("merged.opf.json")), madeFrom: { data: "/etc/hosts" } });
    assert.match(JSON.parse(run(["refresh", "odd.opf.json"]).stderr).error, /not a file beside it/);
    assert.equal(run(["refresh", "decks/globex.opf.json", "--template", "review-9.opf.json"]).status, 2);
    assert.equal(run(["fill", "review-7.opf.json", "clients.csv", "x-{n}.opf.json", "--flatten", "--row-key", "client"]).status, 2);
  });
});
