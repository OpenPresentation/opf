// opf#1949: `opf convert` saves Keynote Interchange Format files (.keyx) and opens them, by the file name or by the bytes.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const executable = process.env.OPF_TEST_BIN ?? fileURLToPath(new URL("../dist/index.js", import.meta.url));
const media = fileURLToPath(new URL("../../../examples/technical/assets/", import.meta.url));
let temp;
const run = (...args) => {
	const result = spawnSync(process.execPath, [executable, ...args], { cwd: temp, maxBuffer: 1 << 26 });
	let report;
	try { report = JSON.parse(result.stdout.toString() || result.stderr.toString()); } catch { report = undefined; }
	return { ...result, report };
};
before(async () => {
	temp = await mkdtemp(path.join(tmpdir(), "opf-convert-keyx-"));
	await cp(path.join(media, "orbit.mp4"), path.join(temp, "orbit.mp4"));
	await writeFile(path.join(temp, "deck.opf.json"), JSON.stringify({
		name: "Both ways",
		slides: [
			{ title: "Plan", list: ["First step", "Second step"] },
			{ title: "Numbers", chart: { type: "column", data: { columns: ["Month", "Sales"], rows: [["May", 4], ["June", 6]] } } },
			{ title: "Funnel", chart: { type: "funnel", data: { columns: ["Stage", "People"], rows: [["Seen", 40], ["Bought", 6]] } } },
			{ title: "Clip", video: { src: "orbit.mp4", alt: "An orbit" }, hidden: true },
		],
	}));
});
after(async () => { if (temp) await rm(temp, { recursive: true, force: true }); });

test("a deck is saved as .keyx, whole, with its clip, and says what it left out", async () => {
	const { status, report, stderr } = run("convert", "deck.opf.json", "deck.keyx");
	assert.equal(status, 0, stderr.toString());
	assert.equal(report.keyx.package, "@openpresentation/opf-keyx");
	assert.deepEqual(report.findings.filter((item) => item.ruleId.startsWith("keyx/")).map((item) => item.ruleId).sort(), ["keyx/chart-drawn-as-shapes", "keyx/hidden-slide-shown"]);
	const bytes = await readFile(path.join(temp, "deck.keyx"));
	assert.match(bytes.toString("latin1"), /Data\/[^\0]*\.mp4/, "the clip is in the file");
	const piped = run("convert", "deck.opf.json", "-", "--to", "keyx");
	assert.equal(piped.status, 0);
	assert.ok(piped.stdout.equals(bytes), "stdout has the same bytes");
});

test("a .keyx opens as a deck, by its name or its bytes, and is drawn from there", async () => {
	assert.equal(run("convert", "deck.opf.json", "open.keyx").status, 0);
	const opened = run("convert", "open.keyx", "back.opf.json");
	assert.equal(opened.status, 0, opened.stderr.toString());
	const deck = JSON.parse(await readFile(path.join(temp, "back.opf.json"), "utf8"));
	assert.deepEqual(deck.slides.map((slide) => slide.title), ["Plan", "Numbers", "Funnel", "Clip"]);
	assert.deepEqual(deck.slides[1].blocks.find((block) => block.type === "chart").chart.data.rows, [["May", 4], ["June", 6]]);
	const { open } = await import("@openpresentation/opf");
	assert.equal((await open(await readFile(path.join(temp, "open.keyx")))).slides.length, 4, "bytes say what they are");
	const drawn = run("convert", "open.keyx", "slide.svg", "--slides", "1");
	assert.equal(drawn.status, 0, drawn.stderr.toString());
	assert.match(await readFile(path.join(temp, "slide.svg"), "utf8"), /First step/);
});

test("a Keynote document is refused with the way to export it", async () => {
	await writeFile(path.join(temp, "talk.key"), "PK");
	const refused = run("convert", "talk.key", "talk.opf.json");
	assert.equal(refused.status, 2);
	assert.match(refused.report.error, /export it as a Keynote Interchange Format file \(\.keyx\) or as PowerPoint/);
	assert.equal(run("convert", "deck.opf.json", "some.keyx", "--slides", "1").report.code, "invalid-option");
});
