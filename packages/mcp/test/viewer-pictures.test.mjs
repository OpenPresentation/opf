// Picture libraries in the deck view: a deck names "opf-maps:us-states", and the view, which may load nothing from the web, gets the
// picture from the server through the app-only tool read_picture. Here: the tool and its boundary (names only, never an address), the
// checks of a server with libraries, and the view's own loader (app/pictures.ts, bundled as build-app bundles it) against that server.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { gallery } from "@openpresentation/gallery";
import { createOpfServer } from "../dist/index.js";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const scratch = await mkdtemp(path.join(tmpdir(), "opf-mcp-viewer-pictures-"));
after(() => rm(scratch, { recursive: true, force: true }));

/** A module of the view or the server as esbuild bundles it for the browser. */
async function bundled(file) {
	const esbuild = createRequire(createRequire(path.join(packageRoot, "package.json")).resolve("tsup"))("esbuild");
	const result = await esbuild.build({ entryPoints: [path.join(packageRoot, file)], absWorkingDir: packageRoot, bundle: true, format: "esm", platform: "browser", conditions: ["worker", "module"], write: false, logLevel: "silent" });
	const out = path.join(scratch, `${file.replaceAll("/", "-")}.mjs`);
	await writeFile(out, result.outputFiles[0].text);
	return import(pathToFileURL(out).href);
}

const MAP = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 32"><rect width="48" height="32" fill="#036"/></svg>';
const PNG = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
/** A PNG signature with 1.2 MB behind it: three pieces. */
const LARGE = new Uint8Array(1_200_000).map((_, index) => (index < PNG.length ? PNG[index] : index % 251));
const store = "https://media.example/";
const files = { "opf-maps/us-states.svg": new TextEncoder().encode(MAP), "opf-photos/harbor.png": LARGE, "opf-photos/page.jpg": new TextEncoder().encode("<!doctype html><title>Sign in</title>") };
const pictureLibraries = {
	source: "https://media.example",
	pictureLibraries: {
		"opf-maps": { name: "Maps", license: "CC0-1.0", credit: "opf.gallery", pictures: { "us-states": { src: `${store}opf-maps/us-states.svg`, png: `${store}opf-maps/us-states.png`, alt: "Map of the United States by state" }, world: { src: `data:image/svg+xml,${encodeURIComponent(MAP)}`, alt: "The world" } } },
		"opf-photos": async ({ pictures }) => ({ name: "Photos", license: "CC0-1.0", names: ["harbor", "page", "gone", "local"], pictures: Object.fromEntries(Object.entries({ harbor: { src: `${store}opf-photos/harbor.png`, alt: "A harbor", appearance: "dark" }, page: { src: `${store}opf-photos/page.jpg` }, gone: { src: `${store}opf-photos/gone.jpg` }, local: { src: "http://169.254.169.254/latest" } }).filter(([id]) => pictures.includes(id))) }),
	},
};

async function linked({ sources = { pictureLibraries }, requested = [], ...options } = {}) {
	const [a, b] = InMemoryTransport.createLinkedPair();
	const readPicture = async (url) => {
		requested.push(url);
		const file = files[url.slice(store.length)];
		if (!file) throw new Error("its address answered 404.");
		return file;
	};
	await createOpfServer({ version: "0.0.0-test", sources, deckApp: { readPicture }, ...options }).connect(b);
	const client = new Client({ name: "viewer-pictures", version: "1" });
	await client.connect(a);
	return client;
}
const call = (client, args) => client.callTool({ name: "read_picture", arguments: args });
const errorOf = (result) => (assert.equal(result.isError, true, JSON.stringify(result.structuredContent)), JSON.parse(result.content[0].text));

test("read_picture gives the viewer a library's picture by name, in pieces, with what the library says of it", async () => {
	const requested = [];
	const client = await linked({ requested });
	const tool = (await client.listTools()).tools.find(({ name }) => name === "read_picture");
	assert.deepEqual(tool._meta, { ui: { visibility: ["app"] } }, "callable by the view only");
	const map = (await call(client, { name: "opf-maps:us-states" })).structuredContent;
	assert.deepEqual({ ...map, bytes: Buffer.from(map.bytes, "base64").toString() }, { name: "opf-maps:us-states", offset: 0, total: MAP.length, bytes: MAP, mediaType: "image/svg+xml", picture: { alt: "Map of the United States by state", credit: "opf.gallery", license: "CC0-1.0" } });
	assert.equal(Buffer.from((await call(client, { name: "opf-maps:world" })).structuredContent.bytes, "base64").toString(), MAP, "a library may hold the file itself");

	const pieces = [];
	for (let offset = 0; offset < LARGE.length; ) {
		const piece = (await call(client, { name: "opf-photos:harbor", offset })).structuredContent;
		assert.equal(piece.total, LARGE.length);
		pieces.push(Buffer.from(piece.bytes, "base64"));
		offset += pieces.at(-1).length;
	}
	assert.equal(pieces.length, 3);
	assert.ok(Buffer.concat(pieces).equals(Buffer.from(LARGE)));
	assert.equal(requested.filter((url) => url.endsWith("harbor.png")).length, 1, "one server reads the file once");
	await client.close();
});

test("read_picture takes a name, never an address, and hands over pictures only", async () => {
	const requested = [];
	const client = await linked({ requested });
	for (const name of ["https://internal.example/a.png", "http://169.254.169.254/", "file:///etc/passwd", "/etc/passwd", "../a.png", "data:image/png;base64,AA", "opf-maps:../../a", "opf-map:us-states"]) assert.equal(errorOf(await call(client, { name })).code, "picture-unknown", name);
	assert.deepEqual(errorOf(await call(client, { name: "opf-maps:us-state" })).suggestions, ["opf-maps:us-states"]);
	assert.equal(errorOf(await call(client, { name: "opf-photos:local" })).code, "picture-unloaded", "a library's http address is not read");
	assert.deepEqual(requested, []);
	assert.match(errorOf(await call(client, { name: "opf-photos:page" })).error, /no PNG, JPEG, GIF, WebP or SVG picture/);
	assert.match(errorOf(await call(client, { name: "opf-photos:gone" })).error, /answered 404/);
	await client.close();
});

test("the default reader follows no redirect and stops at 8 MB", async () => {
	const { fetchPicture, PICTURE_LIMIT, pictureType } = await bundled("src/pictures.ts");
	const asked = [];
	const answer = (response) => async (url, init) => (asked.push([url, init.redirect]), response);
	assert.deepEqual(await fetchPicture("https://a.example/a.png", answer(new Response(PNG))), PNG);
	assert.deepEqual(asked, [["https://a.example/a.png", "manual"]]);
	await assert.rejects(fetchPicture("https://a.example/a.png", answer(new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } }))), /answered 302/);
	let sent = 0;
	const endless = new ReadableStream({ pull(controller) { sent += 1; controller.enqueue(new Uint8Array(1024 * 1024)); } });
	await assert.rejects(fetchPicture("https://a.example/a.png", answer(new Response(endless))), /larger than 8 MB/);
	assert.ok(sent <= PICTURE_LIMIT / 1024 / 1024 + 3, "the rest is not read");
	assert.deepEqual([PNG, new Uint8Array([0xff, 0xd8, 0xff]), new TextEncoder().encode("GIF89a"), new TextEncoder().encode("RIFF0000WEBP"), new TextEncoder().encode(`<?xml version="1.0"?>\n${MAP}`), new TextEncoder().encode("<html><svg></svg></html>")].map(pictureType), ["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml", undefined]);
});

test("a server with libraries announces them and reports a name none has; one without says nothing", async () => {
	const deck = { name: "Maps", language: "en", slides: [{ title: "Where", image: "opf-maps:us-state" }] };
	const client = await linked();
	const shown = await client.callTool({ name: "show_deck", arguments: { document: deck } });
	assert.deepEqual(shown.structuredContent.pictureLibraries, ["opf-maps", "opf-photos"]);
	assert.deepEqual((await client.callTool({ name: "open_editor", arguments: {} })).structuredContent.pictureLibraries, ["opf-maps", "opf-photos"]);
	for (const args of [{ document: deck }, { document: 'name: Maps\nslides:\n  - title: Where\n    image: "opf-maps:us-state"\n', format: "yaml" }]) {
		const report = (await client.callTool({ name: "validate_deck", arguments: args })).structuredContent;
		const found = report.findings.filter(({ ruleId }) => ruleId === "render/picture-unknown");
		assert.deepEqual(found.map(({ path: at, severity, message }) => [at, severity, message]), [["/slides/0/image", "warning", "The picture library opf-maps has no picture us-state. Did you mean opf-maps:us-states?"]]);
		assert.equal(report.valid, true);
		assert.equal(report.counts.warning, report.findings.filter(({ severity }) => severity === "warning").length);
	}
	await client.close();

	const none = await linked({ sources: {} });
	assert.equal((await none.listTools()).tools.some(({ name }) => name === "read_picture"), false);
	assert.equal("pictureLibraries" in (await none.callTool({ name: "show_deck", arguments: { document: deck } })).structuredContent, false);
	await none.close();
});

test("the view reads each picture once, a few at a time, and says why one is missing", async () => {
	const { serverPictures, PictureError } = await bundled("app/pictures.ts");
	const asked = [];
	let running = 0;
	let most = 0;
	let down = true;
	let clock = 0;
	const pictures = serverPictures(async (name) => {
		asked.push(name);
		most = Math.max(most, ++running);
		await new Promise((resolve) => setTimeout(resolve, 2));
		running -= 1;
		if (name === "opf-maps:us-state") throw new PictureError("The picture library opf-maps has no picture us-state.", true, ["opf-maps:us-states"]);
		if (name === "opf-photos:gone" && down) throw new PictureError("The picture opf-photos:gone could not be read: its address answered 503.");
		return { src: `data:image/png;base64,${btoa(name)}`, alt: name, license: "CC0-1.0", appearance: "dark", focus: { x: 0, y: 0 } };
	}, () => clock);
	const catalogs = [gallery, pictures.catalog];
	const names = Array.from({ length: 9 }, (_, index) => `opf-photos:p${index}`);
	const deck = { name: "Pictures", slides: [...names, names[0], "opf-maps:us-state", "opf-photos:gone", "./team.jpg", "https://a.example/a.png"].map((image) => ({ title: "A", image })) };
	assert.deepEqual(await pictures.load(deck, catalogs), { added: false, missing: [] }, "nothing is asked before the server announced its libraries");
	assert.deepEqual(asked, []);

	pictures.offer(["opf-maps", "opf-photos"]);
	const first = await pictures.load(deck, catalogs);
	assert.equal(first.added, true);
	assert.deepEqual([...asked].sort(), [...names, "opf-maps:us-state", "opf-photos:gone"].sort());
	assert.equal(most, 4);
	assert.deepEqual(first.missing.map(({ path: at, code, message, suggestions }) => [at, code, message, suggestions]), [
		["/slides/10/image", "picture-unknown", "The picture library opf-maps has no picture us-state.", ["opf-maps:us-states"]],
		["/slides/11/image", "picture-unloaded", "The picture opf-photos:gone could not be read: its address answered 503.", undefined],
	]);
	assert.equal(pictures.resolve(names[0]), `data:image/png;base64,${btoa(names[0])}`);
	assert.equal(pictures.resolve("./team.jpg"), undefined);

	assert.deepEqual((await pictures.catalog.pictureLibraries["opf-photos"]({ pictures: ["p0"] })).pictures, { p0: { src: pictures.resolve(names[0]), alt: names[0], appearance: "dark", focus: { x: 0, y: 0 } } }, "the export gets what the library says of a picture");

	asked.length = 0;
	down = false;
	assert.equal((await pictures.load(deck, catalogs)).added, false);
	assert.deepEqual(asked, [], "an edit asks for nothing again");
	clock = 60_000;
	const later = await pictures.load(deck, catalogs);
	assert.deepEqual([asked, later.added, later.missing.length], [["opf-photos:gone"], true, 1], "a picture that could not be read is tried again later; an unknown one is not");
});
