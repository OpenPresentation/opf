// opf#506, opf#1951: `opf convert` saves decks for Marp, Slidev and reveal.js and opens them, by the file name or by --to and --from.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const executable = process.env.OPF_TEST_BIN ?? fileURLToPath(new URL("../dist/index.js", import.meta.url));
const DECK = {
	name: "Harbor plan",
	slides: [
		{ id: "cover", layout: "cover", title: "Harbor plan", subtitle: "2027" },
		{ id: "steps", title: "Next steps", list: ["Dredge the north basin", ["Order ", { text: "two", bold: true }, " cranes"]], notes: "Ask about the permit." },
		{ id: "volume", title: "Volume is up", chart: { type: "bar", data: { columns: ["Year", "Ships"], rows: [["2025", 410], ["2026", 502]] } } },
	],
};
let temp;
const run = (...args) => {
	const result = spawnSync(process.execPath, [executable, ...args], { cwd: temp, maxBuffer: 1 << 26 });
	let report;
	try { report = JSON.parse(result.stdout.toString() || result.stderr.toString()); } catch { report = undefined; }
	return { ...result, report };
};
const textAt = (name) => readFile(path.join(temp, name), "utf8");
before(async () => {
	temp = await mkdtemp(path.join(tmpdir(), "opf-convert-slide-tools-"));
	await writeFile(path.join(temp, "deck.opf.json"), JSON.stringify(DECK));
});
after(async () => { if (temp) await rm(temp, { recursive: true, force: true }); });

for (const [tool, name, media] of [["marp", "talk.marp.md", "talk.marp-media"], ["slidev", "talk.slidev.md", "public/talk.slidev-media"], ["reveal", "talk.reveal.html", "talk.reveal-media"]]) test(`${tool}: a deck is saved with its pictures beside it, and comes back the same`, async () => {
	const saved = run("convert", "deck.opf.json", name);
	assert.equal(saved.status, 0, saved.stderr.toString());
	assert.ok(saved.report.outputs.length > 1);
	const text = await textAt(name), folder = (await readdir(temp, { recursive: true })).map((file) => file.replaceAll("\\", "/")).filter((file) => /chart-1\.svg$/.test(file) && file.includes("talk"));
	assert.match(text, /Dredge the north basin/);
	assert.ok(folder.length >= 1, `the chart stands in ${media}`);
	const opened = run("convert", name, `${tool}.opf.json`);
	assert.equal(opened.status, 0, opened.stderr.toString());
	const { $schema, ...back } = JSON.parse(await textAt(`${tool}.opf.json`));
	assert.deepEqual(back, DECK);
	// The words changed in the file come back, in the same design.
	await writeFile(path.join(temp, name), text.replace("Dredge the north basin", "Dredge the south basin"));
	assert.equal(run("convert", name, `${tool}-edited.opf.json`).status, 0);
	const edited = JSON.parse(await textAt(`${tool}-edited.opf.json`));
	assert.equal(edited.slides[1].list[0], "Dredge the south basin");
	assert.deepEqual([edited.slides[0], edited.slides[2]], [DECK.slides[0], DECK.slides[2]]);
});

test("a plain .md or .html takes --to and --from; marp: true says enough", async () => {
	assert.equal(run("convert", "deck.opf.json", "plain.md").status, 2);
	assert.equal(run("convert", "deck.opf.json", "plain.md", "--to", "marp").status, 0);
	assert.equal(run("convert", "plain.md", "plain.opf.json").status, 0);
	assert.deepEqual(JSON.parse(await textAt("plain.opf.json")).slides, DECK.slides);
	assert.equal(run("convert", "deck.opf.json", "page.html", "--to", "reveal").status, 0);
	assert.equal(run("convert", "page.html", "page.opf.json", "--from", "reveal").status, 0);
	assert.deepEqual(JSON.parse(await textAt("page.opf.json")).slides, DECK.slides);
	assert.equal(run("convert", "page.html", "page2.opf.json").status, 2);
});

test("flags of one tool are refused elsewhere, and stdout takes one file", () => {
	assert.equal(run("convert", "deck.opf.json", "x.marp.md", "--reveal-path", "reveal").status, 2);
	assert.equal(run("convert", "deck.opf.json", "-", "--to", "marp").status, 2);
	const own = run("convert", "deck.opf.json", "own.reveal.html", "--reveal-path", "reveal.js/dist", "--embed-fonts", "none");
	assert.equal(own.status, 0, own.stderr.toString());
	assert.ok(!own.report.outputs.some(({ path: file }) => /\.(?:ttf|woff2)$/.test(file)));
});

test("a deck written by hand opens, with what was left out as a finding", async () => {
	await writeFile(path.join(temp, "hand.slidev.md"), "---\ntheme: default\n---\n\n# Hand made\n\n---\n\n# Two\n\n- a\n- b\n\n<Counter />\n");
	const opened = run("convert", "hand.slidev.md", "hand.opf.json");
	assert.equal(opened.status, 0, opened.stderr.toString());
	const deck = JSON.parse(await textAt("hand.opf.json"));
	assert.deepEqual(deck.slides.map(({ title }) => title), ["Hand made", "Two"]);
	assert.ok(opened.report.findings.some(({ ruleId, message }) => /slidev\/left-out$/.test(ruleId) && /Counter/.test(message)));
});
