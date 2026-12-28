// opf#1950: `opf convert` saves PowerPoint templates (.potx) and starts decks from them, by the file name or by the bytes.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const executable = process.env.OPF_TEST_BIN ?? fileURLToPath(new URL("../dist/index.js", import.meta.url));
const TYPE = "application/vnd.openxmlformats-officedocument.presentationml.template";
let temp;
const run = (...args) => {
	const result = spawnSync(process.execPath, [executable, ...args], { cwd: temp, maxBuffer: 1 << 26 });
	let report;
	try { report = JSON.parse(result.stdout.toString() || result.stderr.toString()); } catch { report = undefined; }
	return { ...result, report };
};
const deckAt = async (name) => JSON.parse(await readFile(path.join(temp, name), "utf8"));
before(async () => {
	temp = await mkdtemp(path.join(tmpdir(), "opf-convert-potx-"));
	await writeFile(path.join(temp, "deck.opf.json"), JSON.stringify({ name: "Brand", design: { theme: "gazette" }, slides: [{ layout: "cover", title: "Plan" }, { title: "Next", list: ["One", "Two"] }] }));
});
after(async () => { if (temp) await rm(temp, { recursive: true, force: true }); });

test("a deck's design is saved as a template, and a deck starts from it", async () => {
	const saved = run("convert", "deck.opf.json", "brand.potx");
	assert.equal(saved.status, 0, saved.stderr.toString());
	assert.equal(saved.report.outputs[0].mediaType, TYPE);
	const opened = run("convert", "brand.potx", "start.opf.json");
	assert.equal(opened.status, 0, opened.stderr.toString());
	const start = await deckAt("start.opf.json");
	assert.equal(start.design.theme, "gazette");
	assert.equal(start.slides.length, 1);
	assert.equal(start.slides[0].layout, "cover");
});

test("the file says that it is a template, whatever it is called", async () => {
	await copyFile(path.join(temp, "brand.potx"), path.join(temp, "renamed.pptx"));
	assert.equal(run("convert", "renamed.pptx", "renamed.opf.json").status, 0);
	assert.deepEqual(await deckAt("renamed.opf.json"), await deckAt("start.opf.json"));
});

test("--template-slides keep keeps the slides both ways, and applies to templates alone", async () => {
	assert.equal(run("convert", "deck.opf.json", "full.potx", "--template-slides", "keep").status, 0);
	assert.equal(run("convert", "full.potx", "full.opf.json", "--template-slides", "keep").status, 0);
	assert.deepEqual((await deckAt("full.opf.json")).slides.map(({ title }) => title), ["Plan", "Next"]);
	const left = run("convert", "full.potx", "left.opf.json");
	assert.ok(left.report.findings.some(({ ruleId }) => ruleId === "import/template-slides-left-out"));
	const refused = run("convert", "deck.opf.json", "deck.pdf", "--template-slides", "keep");
	assert.equal(refused.status, 2);
	assert.match(refused.stderr.toString(), /applies to a PowerPoint template/);
	assert.equal(run("convert", "deck.opf.json", "pictures.potx", "--as", "images").status, 2);
});
