// opf#1865: `opf convert deck.html` writes one page with everything inside, and `deck.zip --to html` an offline package whose inventory has
// the size and SHA-256 of every file. The page itself is played in a browser by opf-render's web-page-browser test.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const executable = process.env.OPF_TEST_BIN ?? fileURLToPath(new URL("../dist/index.js", import.meta.url));
const media = fileURLToPath(new URL("../../../examples/technical/assets/", import.meta.url));
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
let temp;
const run = (...args) => {
	const result = spawnSync(process.execPath, [executable, "convert", ...args], { cwd: temp, encoding: "utf8", maxBuffer: 1 << 26 });
	let report;
	try { report = JSON.parse(result.stdout || result.stderr); } catch { report = undefined; }
	return { ...result, report };
};
/** The stored entries of a zip. */
const unzip = (bytes) => {
	const entries = new Map();
	for (let at = 0; bytes.readUInt32LE(at) === 0x04034b50; ) {
		const size = bytes.readUInt32LE(at + 18), name = bytes.readUInt16LE(at + 26), extra = bytes.readUInt16LE(at + 28), start = at + 30 + name + extra;
		assert.equal(bytes.readUInt16LE(at + 8), 0, "stored");
		entries.set(bytes.toString("utf8", at + 30, at + 30 + name), bytes.subarray(start, start + size));
		at = start + size;
	}
	return entries;
};
before(async () => {
	temp = await mkdtemp(path.join(tmpdir(), "opf-convert-web-page-"));
	await mkdir(path.join(temp, "pictures"));
	await cp(path.join(media, "orbit.mp4"), path.join(temp, "arrival.mp4"));
	await cp(path.join(media, "orbit.mp4"), path.join(temp, "same clip.mp4"));
	await cp(path.join(media, "orbit.vtt"), path.join(temp, "arrival.vtt"));
	await writeFile(path.join(temp, "pictures/arrival.png"), PIXEL);
	await writeFile(path.join(temp, "page.mp4"), "<!doctype html><title>Sign in</title>");
	const slides = [
		{ title: "arrival.mp4", video: { src: "arrival.mp4", captions: "arrival.vtt", preview: "./pictures/arrival.png" } },
		{ title: "The same bytes", video: { src: "same clip.mp4", title: "Again" } },
		{ title: "A picture", image: "asset:ship" },
	];
	const deck = { name: "Harbor", language: "en-US", assets: { ship: { src: "./pictures/arrival.png", alt: "A ship" } }, slides, comments: [{ author: "Dana Reyes", email: "dana@example.com", text: "Is this the right ship?" }] };
	await writeFile(path.join(temp, "deck.opf.json"), JSON.stringify(deck));
	await writeFile(path.join(temp, "bad.opf.json"), JSON.stringify({ ...deck, slides: [{ title: "Not a clip", video: "page.mp4" }, { title: "Gone", video: "none.mp4" }] }));
});
after(() => rm(temp, { recursive: true, force: true }));

test("deck.html is one file with the clip, its captions and the slides inside", async () => {
	const { status, report, stderr } = run("deck.opf.json", "deck.html");
	assert.equal(status, 0, stderr);
	assert.equal(report.outputs[0].mediaType, "text/html");
	const html = await readFile(path.join(temp, "deck.html"), "utf8");
	assert.ok(html.includes(`data:video/mp4;base64,${(await readFile(path.join(temp, "arrival.mp4"))).toString("base64")}`));
	assert.ok(html.includes("data:text/vtt;base64,"));
	assert.ok(!html.includes(temp), "no path of this computer is in the page");
	for (const note of ["Dana Reyes", "dana@example.com", "right ship"]) assert.ok(!html.includes(note), "the page has no review comment");
	for (const source of ["same clip.mp4", "arrival.vtt", "pictures/"]) assert.ok(!html.includes(source), `the page does not say where the author keeps ${source}`);
	assert.match(html, /default-src 'none'/);
});

test("deck.zip --to html is a package that names, sizes and checksums every file", async () => {
	const { status, report, stderr } = run("deck.opf.json", "deck.zip", "--to", "html");
	assert.equal(status, 0, stderr);
	const bytes = await readFile(path.join(temp, "deck.zip")), entries = unzip(bytes);
	assert.deepEqual([...entries.keys()], ["deck.opf.json", "index.html", "inventory.json", "media/arrival.mp4", "media/arrival.png", "media/arrival.vtt"]);
	assert.deepEqual(report.outputs[0].entries, [...entries.keys()]);
	const inventory = JSON.parse(entries.get("inventory.json"));
	assert.deepEqual(inventory.files.map((file) => file.path), [...entries.keys()].filter((name) => name !== "inventory.json"));
	for (const file of inventory.files) {
		assert.equal(file.bytes, entries.get(file.path).length);
		assert.equal(file.sha256, createHash("sha256").update(entries.get(file.path)).digest("hex"));
	}
	assert.equal(inventory.missing, undefined);
	const deck = JSON.parse(entries.get("deck.opf.json"));
	assert.equal(deck.comments, undefined, "the deck of a package has no review comments");
	assert.ok(!entries.get("index.html").includes("dana@example.com"));
	assert.equal(deck.slides[0].title, "arrival.mp4", "words that look like a path stay words");
	assert.deepEqual(deck.slides[0].video, { src: "./media/arrival.mp4", captions: "./media/arrival.vtt", preview: "./media/arrival.png" });
	assert.equal(deck.slides[1].video.src, "./media/arrival.mp4", "one file for the same bytes");
	assert.equal(deck.assets.ship.src, "./media/arrival.png");
	assert.ok(!entries.get("index.html").includes("data:video/mp4"), "the page plays the file beside it");
	// The package's own deck exports again, from the package alone.
	const folder = path.join(temp, "unpacked");
	for (const [name, content] of entries) { await mkdir(path.dirname(path.join(folder, name)), { recursive: true }); await writeFile(path.join(folder, name), content); }
	const again = run("unpacked/deck.opf.json", "again.zip", "--to", "html");
	assert.equal(again.status, 0, again.stderr);
	const second = await readFile(path.join(temp, "again.zip"));
	assert.deepEqual(unzip(second).get("deck.opf.json"), entries.get("deck.opf.json"));
	run("unpacked/deck.opf.json", "third.zip", "--to", "html");
	assert.deepEqual(await readFile(path.join(temp, "third.zip")), second, "the same bytes every time");
});

test("a file that is no clip, or is not there, is reported and left out", async () => {
	const { status, report, stderr } = run("bad.opf.json", "bad.zip", "--to", "html");
	assert.equal(status, 0, stderr);
	assert.equal(report.findings.filter((found) => found.ruleId === "html/clip-not-embedded").length, 2);
	assert.deepEqual(JSON.parse(unzip(await readFile(path.join(temp, "bad.zip"))).get("inventory.json")).missing, ["none.mp4", "page.mp4"]);
	assert.equal(run("bad.opf.json", "strict.html", "--fail-on", "warning").status, 1);
});

test("slides and hidden-slide flags do not apply to a page", () => {
	for (const flags of [["--slides", "1"], ["--include-hidden"], ["--scale", "2"], ["--reader", "keynote"]]) assert.equal(run("deck.opf.json", "flags.html", ...flags).status, 2, flags.join(" "));
});

test("deck.mp4 takes its own flags only, and says what to install without a browser", () => {
	for (const flags of [["--slides", "1"], ["--include-hidden"], ["--fps", "0"], ["--height", "x"], ["--scale", "2"]]) assert.equal(run("deck.opf.json", "flags.mp4", ...flags).status, 2, flags.join(" "));
	for (const output of ["flags.pdf", "flags.opf.yaml"]) assert.equal(run("deck.opf.json", output, "--click-seconds", "4").status, 2, output);
	const result = spawnSync(process.execPath, [executable, "convert", "deck.opf.json", "none.mp4"], { cwd: temp, encoding: "utf8", env: { ...process.env, OPF_BROWSER: path.join(temp, "no-browser") } });
	assert.notEqual(result.status, 0);
	assert.match(result.stdout + result.stderr, /There is no browser at/);
});
