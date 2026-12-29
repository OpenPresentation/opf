// opf#505: `opf convert` saves LibreOffice files (.odp) and opens them, by the file name or by the bytes.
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
	temp = await mkdtemp(path.join(tmpdir(), "opf-convert-odp-"));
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

test("a deck is saved as .odp, whole, with its clip, and says what it drew another way", async () => {
	const { status, report, stderr } = run("convert", "deck.opf.json", "deck.odp");
	assert.equal(status, 0, stderr.toString());
	assert.equal(report.odp.package, "@openpresentation/opf-odp");
	assert.deepEqual(report.findings.filter((item) => item.ruleId.startsWith("odp/")).map((item) => item.ruleId), ["odp/chart-drawn-as-shapes"]);
	const bytes = await readFile(path.join(temp, "deck.odp"));
	assert.equal(bytes.toString("latin1", 30, 85), "mimetypeapplication/vnd.oasis.opendocument.presentation");
	assert.ok(bytes.includes("Media/clip1.mp4"), "the clip is in the file");
	const piped = run("convert", "deck.opf.json", "-", "--to", "odp");
	assert.equal(piped.status, 0);
	assert.ok(piped.stdout.equals(bytes), "stdout has the same bytes");
});

test("an .odp opens as a deck, and is drawn from there", async () => {
	assert.equal(run("convert", "deck.opf.json", "open.odp").status, 0);
	const opened = run("convert", "open.odp", "back.opf.json");
	assert.equal(opened.status, 0, opened.stderr.toString());
	const deck = JSON.parse(await readFile(path.join(temp, "back.opf.json"), "utf8"));
	assert.deepEqual(deck.slides.map((slide) => slide.title), ["Plan", "Numbers", "Funnel", "Clip"]);
	assert.equal(deck.slides[3].hidden, true);
	assert.deepEqual(deck.slides[1].blocks.find((block) => block.type === "chart").chart.data.rows, [["May", 4], ["June", 6]]);
	// The bytes say what they are, whatever the file is called.
	await cp(path.join(temp, "open.odp"), path.join(temp, "template.otp"));
	assert.equal(run("convert", "template.otp", "template.opf.json").status, 0);
	const drawn = run("convert", "open.odp", "slide.svg", "--slides", "1");
	assert.equal(drawn.status, 0, drawn.stderr.toString());
	assert.match(await readFile(path.join(temp, "slide.svg"), "utf8"), /First step/);
});

test("options of other formats, and a file that is no presentation, are refused", async () => {
	const some = run("convert", "deck.opf.json", "some.odp", "--slides", "1");
	assert.equal(some.status, 2);
	assert.equal(some.report.code, "invalid-option");
	await writeFile(path.join(temp, "broken.odp"), "not a zip");
	const broken = run("convert", "broken.odp", "broken.opf.json");
	assert.equal(broken.status, 1);
	assert.ok(broken.report.findings.some((item) => item.severity === "error" && item.ruleId.startsWith("import/")), JSON.stringify(broken.report));
});
