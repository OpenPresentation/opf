import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_BIN = path.resolve(__dirname, "../dist/index.js");
const TEMPLATE = path.resolve(__dirname, "fixtures/template.opf.json");

// The words on the slides are read here, so every fill writes them there (--flatten); refresh.test.mjs covers the deck that keeps its variables.
const run = (args, options = {}) => spawnSync(process.execPath, [CLI_BIN, ...args, ...(args[0] === "fill" && args.length > 1 ? ["--flatten"] : [])], { encoding: "utf8", ...options });
const temp = await mkdtemp(path.join(tmpdir(), "opf-fill-"));
after(() => rm(temp, { recursive: true, force: true }));
const file = async (name, text) => {
  const target = path.join(temp, name);
  await writeFile(target, text);
  return target;
};

describe("opf fill", () => {
  test("a template validates as incomplete, not invalid", () => {
    const result = run(["validate", TEMPLATE]);
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.valid, true);
    assert.equal(report.template, true);
    assert.deepEqual(report.unfilledVariables, ["client", "revenue", "kickoff", "wins"]);
  });

  test("a formula is worked out from the filled values", async () => {
    const deck = await file("formula.json", JSON.stringify({ template: true, variables: { saved: { type: "number" }, stores: { type: "number" }, each: { type: "number", format: "$#,##0", formula: "{{saved}} / {{stores}}" } }, slides: [{ title: "{{each}} per store" }] }));
    const result = run(["fill", deck, await file("formula-data.json", JSON.stringify({ saved: 61500, stores: 15 }))]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).slides[0].title, "$4,100 per store");
  });

  test("fills one JSON object into one deck on stdout", async () => {
    const data = await file("one.json", JSON.stringify({ client: "Globex", revenue: 1250000, kickoff: "2026-10-01", wins: ["Shipped v2", "Won renewal"] }));
    const result = run(["fill", TEMPLATE, data]);
    assert.equal(result.status, 0, result.stderr);
    const deck = JSON.parse(result.stdout);
    assert.equal("template" in deck, false);
    assert.equal(deck.slides[0].title, "Quarterly review: Globex");
    assert.equal(deck.slides[0].subtitle, "Kickoff October 1, 2026");
    assert.deepEqual(deck.slides[1].bullets, ["Revenue $1,250,000", "Shipped v2", "Won renewal"]);
    assert.equal(deck.slides[2].chart.data.rows[0][1], 1250000);
    const report = JSON.parse(result.stderr);
    assert.equal(report.ok, true);
    assert.equal(report.command, "fill");
    assert.equal(report.outputs[0].file, "-");
    assert.equal(report.fill.complete, true);
  });

  test("an unfilled required variable fails, and --partial keeps the rest of the template", async () => {
    const data = await file("partial.json", JSON.stringify({ client: "Globex" }));
    const failed = run(["fill", TEMPLATE, data]);
    assert.equal(failed.status, 1);
    assert.match(JSON.parse(failed.stderr).error, /revenue/);
    const partial = run(["fill", TEMPLATE, data, "--partial"]);
    assert.equal(partial.status, 0, partial.stderr);
    const deck = JSON.parse(partial.stdout);
    assert.equal(deck.template, true);
    assert.deepEqual(Object.keys(deck.variables).sort(), ["kickoff", "revenue", "wins"]);
    assert.equal(deck.slides[0].title, "Quarterly review: Globex");
    assert.deepEqual(JSON.parse(partial.stderr).fill.unfilled, ["revenue", "kickoff", "wins"]);
  });

  test("--examples previews a template with no data", () => {
    const result = run(["fill", TEMPLATE, "--examples"]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).slides[0].title, "Quarterly review: Acme Corp");
  });

  test("one deck per CSV row through a name pattern, names from a column, blanks use the declared value", async () => {
    const csv = await file("rows.csv", ['client,revenue,kickoff,wins', 'Globex,1250000,2026-10-01,"Shipped v2\nWon renewal"', '"Initech, Inc.",980000.5,2026-11-15,"One"', ""].join("\n"));
    const outDir = path.join(temp, "decks");
    const result = run(["fill", TEMPLATE, csv, path.join(outDir, "qbr-{client}.opf.json")]);
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.fill.records, 2);
    assert.deepEqual(report.outputs.map((item) => item.record), [1, 2]);
    assert.deepEqual((await readdir(outDir)).sort(), ["qbr-globex.opf.json", "qbr-initech-inc.opf.json"]);
    const second = JSON.parse(await readFile(path.join(outDir, "qbr-initech-inc.opf.json"), "utf8"));
    assert.equal(second.slides[0].title, "Quarterly review: Initech, Inc.");
    assert.deepEqual(second.slides[1].bullets, ["Revenue $980,000.5", "One"]);
    // Existing outputs are never replaced without --force.
    assert.equal(run(["fill", TEMPLATE, csv, path.join(outDir, "qbr-{client}.opf.json")]).status, 1);
    assert.equal(run(["fill", TEMPLATE, csv, path.join(outDir, "qbr-{client}.opf.json"), "--force"]).status, 0);
    // {n} numbers the decks, and the extension names the form.
    assert.equal(run(["fill", TEMPLATE, csv, path.join(outDir, "deck-{n}.opf.yaml")]).status, 0);
    assert.match(await readFile(path.join(outDir, "deck-2.opf.yaml"), "utf8"), /Initech/);
  });

  test("several records need a name pattern or --combine; --combine joins the slides with unique ids", async () => {
    const csv = await file("combine.csv", ["client,revenue,kickoff,wins", "A,1,2026-01-01,x", "B,2,2026-01-02,y"].join("\n"));
    const refused = run(["fill", TEMPLATE, csv]);
    assert.equal(refused.status, 2);
    assert.match(JSON.parse(refused.stderr).error, /{n}/);
    assert.equal(run(["fill", TEMPLATE, csv, path.join(temp, "one-name.opf.json")]).status, 2, "one file name for several decks");
    const combined = run(["fill", TEMPLATE, csv, "--combine"]);
    assert.equal(combined.status, 0, combined.stderr);
    const deck = JSON.parse(combined.stdout);
    assert.equal(deck.slides.length, 6);
    assert.equal(new Set(deck.slides.map((slide) => slide.id)).size, 6);
    assert.deepEqual(deck.slides.map((slide) => slide.title).filter((title) => title.startsWith("Quarterly")), ["Quarterly review: A", "Quarterly review: B"]);
  });

  test("a bad value is reported with its variable and writes nothing", async () => {
    const csv = await file("bad.csv", ["client,revenue,kickoff,wins", "A,lots,2026-01-01,x"].join("\n"));
    const outDir = path.join(temp, "bad-decks");
    const result = run(["fill", TEMPLATE, csv, path.join(outDir, "deck-{n}.opf.json")]);
    assert.equal(result.status, 1);
    const error = JSON.parse(result.stderr);
    assert.match(error.error, /revenue/);
    assert.equal(error.code, "fill-failed");
    assert.equal(error.errors[0].id, "revenue");
    await assert.rejects(readdir(outDir));
  });

  test("the second argument is always the data, - reads it from stdin, and the third is the output", async () => {
    const values = JSON.stringify({ client: "Initech", revenue: 5, kickoff: "2026-12-01", wins: ["One"] });
    // Named like a deck, it is still the data: a missing file is a read error, never an output.
    const missing = run(["fill", TEMPLATE, path.join(temp, "looks-like-output.opf.json")]);
    assert.equal(missing.status, 2);
    assert.equal(JSON.parse(missing.stderr).code, "input-not-found");
    assert.equal(existsSync(path.join(temp, "looks-like-output.opf.json")), false);
    const deckNamed = await file("values.opf.json", values);
    const fromDeckName = run(["fill", TEMPLATE, deckNamed]);
    assert.equal(fromDeckName.status, 0, fromDeckName.stderr);
    assert.equal(JSON.parse(fromDeckName.stdout).slides[0].title, "Quarterly review: Initech");
    // A pattern as the second argument is data too (a file name with braces).
    assert.equal(run(["fill", TEMPLATE, path.join(temp, "deck-{n}.opf.json")]).status, 2);
    const piped = run(["fill", TEMPLATE, "-"], { input: values });
    assert.equal(piped.status, 0, piped.stderr);
    assert.equal(JSON.parse(piped.stdout).slides[0].title, "Quarterly review: Initech");
    assert.equal(JSON.parse(piped.stderr).input[1].file, "-");
    const pipedCsv = run(["fill", TEMPLATE, "-", path.join(temp, "piped", "qbr-{client}.opf.json")], { input: "client,revenue,kickoff,wins\nAcme,1,2026-01-01,x\nBeta,2,2026-01-02,y\n" });
    assert.equal(pipedCsv.status, 0, pipedCsv.stderr);
    assert.deepEqual((await readdir(path.join(temp, "piped"))).sort(), ["qbr-acme.opf.json", "qbr-beta.opf.json"]);
    const named = run(["fill", TEMPLATE, deckNamed, path.join(temp, "named.opf.json")]);
    assert.equal(named.status, 0, named.stderr);
    assert.equal(JSON.parse(await readFile(path.join(temp, "named.opf.json"), "utf8")).slides[0].title, "Quarterly review: Initech");
  });

  test("a value over its variable's limits is reported before anything is written, and the decks are still written (FR-09)", async () => {
    const limited = await file("limited.opf.json", JSON.stringify({ name: "Limits", template: true, variables: { headline: { type: "text", maxLength: 12, maxLines: 1 }, agenda: { type: "list", maxItems: 2 } }, slides: [{ id: "cover", title: "{{headline}}" }, { id: "agenda", title: "Agenda", list: "var:agenda" }] }));
    const data = await file("limited.json", JSON.stringify([{ headline: "Short", agenda: ["a"] }, { headline: "A headline that is far too long to fit one line", agenda: ["a", "b", "c"] }]));
    const result = run(["fill", limited, data, path.join(temp, "limited-{n}.opf.json")]);
    assert.equal(result.status, 0, result.stderr);
    const warnings = result.stderr.split("\n").filter((line) => line.startsWith("warning: opf/variable-overflow"));
    assert.deepEqual(warnings.map((line) => line.replace(/ \S+: .*$/, "")), [
      "warning: opf/variable-overflow record 2",
      "warning: opf/variable-overflow record 2",
      "warning: opf/variable-overflow record 2 slide 1",
    ]);
    assert.ok(warnings.some((line) => line.includes("/variables/headline") && line.includes("maxLength is 12")));
    assert.ok(warnings.some((line) => line.includes("/variables/agenda") && line.includes("maxItems is 2")));
    assert.ok(warnings.some((line) => line.includes("/slides/0/title") && line.includes("maxLines is 1")));
    assert.deepEqual((await readdir(temp)).filter((name) => name.startsWith("limited-")).sort(), ["limited-1.opf.json", "limited-2.opf.json"]);
    const within = run(["fill", limited, await file("within.json", JSON.stringify({ headline: "Short", agenda: ["a"] }))]);
    assert.equal(within.status, 0, within.stderr);
    assert.equal(within.stderr.includes("variable-overflow"), false);
  });

  test("overflow follows a filled example and the record translation actually drawn", async () => {
    const template = await file("translated-limit.opf.json", JSON.stringify({
      name: "Limit", template: true, language: "en",
      variables: { headline: { type: "text", example: "Example", maxLength: 4, maxLines: 1 } },
      slides: [{ title: "{{headline}}" }, { language: "de", title: "{{headline}}" }],
    }));
    const example = run(["fill", template, "--examples"]);
    assert.equal(example.status, 0, example.stderr);
    assert.match(example.stderr, /warning: opf\/variable-overflow .*maxLength is 4/);
    const data = await file("translated-limit.json", JSON.stringify({ headline: { value: "Hi", translations: { de: { value: "Ein sehr langer Titel ".repeat(18).trim() } } } }));
    const result = run(["fill", template, data]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /warning: opf\/variable-overflow slide 2 .*maxLines is 1/);
    assert.doesNotMatch(result.stderr, /warning: opf\/variable-overflow slide 1/);
  });

  test("a value without translations removes a variable's translations and says so; a record may give its own (FR-10)", async () => {
    const bilingual = await file("bilingual.opf.json", JSON.stringify({ name: "Bilingual", language: "de", template: true, variables: { cta: { type: "text", value: "Book a demo", translations: { de: { value: "Demo buchen" } } } }, slides: [{ title: "{{cta}}" }, { language: "en", title: "{{cta}}" }] }));
    const own = run(["fill", bilingual]);
    assert.equal(own.status, 0, own.stderr);
    assert.deepEqual(JSON.parse(own.stdout).slides.map((slide) => slide.title), ["Demo buchen", "Book a demo"]);
    const replaced = run(["fill", bilingual, await file("cta.json", JSON.stringify({ cta: "Join us" }))]);
    assert.equal(replaced.status, 0, replaced.stderr);
    assert.deepEqual(JSON.parse(replaced.stdout).slides.map((slide) => slide.title), ["Join us", "Join us"]);
    assert.match(replaced.stderr, /note: the translations of 'cta' were removed/);
    assert.deepEqual(JSON.parse(replaced.stderr.slice(replaced.stderr.indexOf("{"))).fill.translationsRemoved, [{ id: "cta", records: [1] }]);
    const given = run(["fill", bilingual, await file("cta-own.json", JSON.stringify({ cta: { value: "Join us", translations: { de: { value: "Mach mit" } } } }))]);
    assert.equal(given.status, 0, given.stderr);
    assert.deepEqual(JSON.parse(given.stdout).slides.map((slide) => slide.title), ["Mach mit", "Join us"]);
    assert.equal(given.stderr.includes("were removed"), false);
  });

  test("usage mistakes exit 2", () => {
    assert.equal(run(["fill"]).status, 2);
    for (const removed of [["--name", "x"], ["--out-dir", temp], ["--output", "x.json"], ["--data", "x.csv"], ["--format", "csv"]]) assert.equal(run(["fill", TEMPLATE, ...removed]).status, 2, removed[0]);
    assert.equal(run(["fill", TEMPLATE, "--data-format", "csv"]).status, 2, "--data-format describes data that was not given");
    assert.equal(run(["fill", TEMPLATE, "x.csv", "--data-format", "xml"]).status, 2);
  });
});
