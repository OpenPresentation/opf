import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { DECK_APP_HTML, DECK_APP_URI, MCP_APP_MIME_TYPE, createOpfServer } from "../dist/index.js";
import { createOpfMcpServer } from "../dist/server.js";
import { installedFontFiles } from "../dist/stdio.js";
import { failure } from "./helpers/mcp-client.mjs";
const DECK_WIDGET_DESCRIPTION = "The OPF viewer is showing the deck: slides (Preview), its OPF source, or both. The user can edit it here and export PowerPoint, PDF and PNG where the device saves files. Do not repeat the deck's content; say in a line or two what it covers.";

// The deck view (an MCP App, SEP-1865): show_deck opens ui://opf/deck, read_font_file feeds it fonts, and a server that does no
// deck work (processDecks: false) leaves the checks to the view. test/deck-app-browser.mjs runs the view itself in Chromium.
const fontManifest = JSON.parse(readFileSync(new URL("../app-dist/deck-fonts.json", import.meta.url), "utf8"));
const deck = { name: "Quarterly update", language: "en-US", slides: [{ id: "intro", title: "Revenue grew 18%" }, { id: "next", title: "Next steps", blocks: [{ items: ["Hire", "Ship"] }] }] };

async function connected(options) {
	const server = createOpfServer({ version: "0.0.0-test", ...options });
	const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
	await server.connect(serverSide);
	const client = new Client({ name: "deck-app-test", version: "1.0.0" });
	await client.connect(clientSide);
	return client;
}

/** A whole font file, read in the pieces read_font_file returns. */
async function readWhole(client, file) {
	const pieces = [];
	let offset = 0;
	let total = Number.POSITIVE_INFINITY;
	while (offset < total) {
		const result = await client.callTool({ name: "read_font_file", arguments: { file, offset } });
		if (result.isError) return failure(result);
		assert.ok(!result.content[0].text.includes(result.structuredContent.bytes.slice(0, 40)), "the bytes are not repeated in the text");
		const bytes = Buffer.from(result.structuredContent.bytes, "base64");
		assert.ok(bytes.length <= 512 * 1024);
		pieces.push(bytes);
		offset += bytes.length;
		total = result.structuredContent.total;
	}
	return Buffer.concat(pieces);
}

describe("the deck view", () => {
	test("show_deck names its view, and read_font_file is for the view only", async () => {
		const client = await connected({ deckApp: { readFontFile: installedFontFiles() } });
		const { tools } = await client.listTools();
		const show = tools.find((tool) => tool.name === "show_deck");
		assert.deepEqual(show._meta, { ui: { resourceUri: DECK_APP_URI }, "ui/resourceUri": DECK_APP_URI });
		assert.deepEqual(show.inputSchema.required, ["document"]);
		assert.deepEqual(show.inputSchema.properties.view.enum, ["preview", "source", "both"]);
		const fonts = tools.find((tool) => tool.name === "read_font_file");
		assert.deepEqual(fonts._meta, { ui: { visibility: ["app"] } });
		assert.match(client.getInstructions(), /show_deck/);
		await client.close();
	});

	test("the viewer's URI changes with its HTML, and earlier URIs still read as the current view", async () => {
		// A host caches a view by its URI (ChatGPT: "Treat the resource URI as a cache key"): a new viewer needs a new URI.
		assert.match(DECK_APP_URI, /^ui:\/\/opf\/deck\/[0-9a-f]{12}$/);
		assert.equal(DECK_APP_URI.slice(-12), createHash("sha256").update(DECK_APP_HTML).digest("hex").slice(0, 12));
		const client = await connected({});
		const viewers = (await client.listResources()).resources.filter((resource) => resource.uri.startsWith("ui://"));
		assert.deepEqual(viewers.map((resource) => resource.uri), [DECK_APP_URI], "one viewer is listed: the current one");
		// A host that read the tools before an update asks by the URI it has: up to 0.34 the plain ui://opf/deck, then an earlier hash.
		for (const uri of ["ui://opf/deck", "ui://opf/deck/0123456789ab"]) {
			const [content] = (await client.readResource({ uri })).contents;
			assert.equal(content.uri, uri);
			assert.equal(content.text, DECK_APP_HTML, uri);
			assert.deepEqual(content._meta, { ui: { prefersBorder: false, preferredDisplayMode: "fullscreen", csp: { connectDomains: [], resourceDomains: [] } }, "openai/widgetDomain": "https://openpresentation.org", "openai/widgetDescription": DECK_WIDGET_DESCRIPTION });
		}
		await assert.rejects(client.readResource({ uri: "ui://opf/other" }), /not found/i);
		await client.close();
	});

	test("ui://opf/deck is one self-contained HTML page", async () => {
		const client = await connected({});
		const listed = (await client.listResources()).resources.find((resource) => resource.uri === DECK_APP_URI);
		assert.equal(listed.mimeType, MCP_APP_MIME_TYPE);
		const [content] = (await client.readResource({ uri: DECK_APP_URI })).contents;
		assert.equal(content.mimeType, "text/html;profile=mcp-app");
		assert.equal(content.text, DECK_APP_HTML);
		// The content item asks for the side panel; the list entry keeps only the border preference.
		assert.deepEqual(content._meta, { ui: { prefersBorder: false, preferredDisplayMode: "fullscreen", csp: { connectDomains: [], resourceDomains: [] } }, "openai/widgetDomain": "https://openpresentation.org", "openai/widgetDescription": DECK_WIDGET_DESCRIPTION });
		assert.deepEqual(listed._meta, { ui: { prefersBorder: false } });
		assert.match(content.text, /^<!doctype html>/);
		// Nothing for the sandbox to load: no external script, stylesheet, image or font, and no font CDN.
		assert.doesNotMatch(content.text, /<(script|link|img)[^>]+(src|href)=["']?https?:/i);
		assert.doesNotMatch(content.text, /@import\s+(url\(|["'])|fonts\.(googleapis|gstatic)\.com/);
		assert.equal((content.text.match(/<script type="module">/g) ?? []).length, 1);
		await client.close();
	});

	test("show_deck checks the deck and answers in text for a client without MCP Apps", async () => {
		const client = await connected({});
		const result = await client.callTool({ name: "show_deck", arguments: { document: deck, view: "both", slide: 2 } });
		assert.equal(result.isError, undefined);
		assert.match(result.content[0].text, /^Prepared "Quarterly update" \(2 slides\)/);
		assert.match(result.content[0].text, /Slides: 1\. Revenue grew 18%; 2\. Next steps\./);
		assert.match(result.content[0].text, /Checks: 0 errors, \d+ warnings/);
		assert.deepEqual(JSON.parse(result.content[1].text), deck);
		const { viewer, ...rest } = result.structuredContent;
		assert.deepEqual({ ...rest, findings: undefined, counts: undefined }, { opened: true, display: "unconfirmed", checked: true, view: "both", slide: 2, iconSets: ["lucide", "tabler", "phosphor", "phosphor-fill", "material-symbols", "material-symbols-fill", "health-icons", "health-icons-fill"], format: "json", name: "Quarterly update", slides: 2, outline: [{ slide: 1, title: "Revenue grew 18%" }, { slide: 2, title: "Next steps" }], valid: true, findings: undefined, counts: undefined });
		assert.match(viewer.session, /^deck-[0-9a-f]{32}$/, "derived from the deck name");
		assert.match(result.content[0].text, new RegExp(`Viewer session: ${viewer.session}\. `));
		const yaml = await client.callTool({ name: "show_deck", arguments: { document: "name: Y\nslides:\n  - title: One\n", format: "yaml" } });
		assert.deepEqual(yaml.structuredContent.outline, [{ slide: 1, title: "One" }]);
		// A deck the server cannot read still opens: the view shows its text and the syntax error.
		const broken = await client.callTool({ name: "show_deck", arguments: { document: "{ not json" } });
		assert.equal(broken.isError, undefined);
		assert.equal(broken.structuredContent.checked, true);
		assert.equal(broken.structuredContent.valid, false);
		const unknown = await client.callTool({ name: "show_deck", arguments: { document: "slides are here" } });
		assert.equal(unknown.structuredContent.checked, false);
		assert.match(unknown.content[0].text, /could not be read/);
		assert.ok(unknown.structuredContent.viewer?.session, "the parse-error path still carries the viewer key");
		await client.close();
	});

	test("show_deck and open_editor mint viewer keys: the caller's session, else one derived from the deck's name, ordered without a counter", async () => {
		const client = await connected({});
		const first = (await client.callTool({ name: "show_deck", arguments: { document: deck } })).structuredContent.viewer;
		const again = (await client.callTool({ name: "show_deck", arguments: { document: deck } })).structuredContent.viewer;
		assert.equal(again.session, first.session, "a newer version of the same deck (the same name) is the same session, with no key passed back");
		assert.ok(again.createdAt >= first.createdAt && Number.isInteger(again.tie) && again.tie >= 0, "ordered by the server's clock, with a random tie-break");
		assert.equal(Object.keys(again).sort().join(), "createdAt,session,tie", "no sequence: the server counts nothing");
		// The name is normalized: case, surrounding space and runs of spaces do not make another deck.
		const respelled = (await client.callTool({ name: "show_deck", arguments: { document: { ...deck, name: "  quarterly   UPDATE " } } })).structuredContent.viewer;
		assert.equal(respelled.session, first.session);
		const other = (await client.callTool({ name: "show_deck", arguments: { document: { ...deck, name: "Another deck" } } })).structuredContent.viewer;
		assert.notEqual(other.session, first.session, "a deck with another name stays independent");
		const yaml = (await client.callTool({ name: "show_deck", arguments: { document: "name: Quarterly update\nslides:\n  - title: One\n", format: "yaml" } })).structuredContent.viewer;
		assert.equal(yaml.session, first.session, "YAML text names the same deck");
		const nameless = (await client.callTool({ name: "show_deck", arguments: { document: { slides: [{ title: "A" }] } } })).structuredContent.viewer;
		const nameless2 = (await client.callTool({ name: "show_deck", arguments: { document: { slides: [{ title: "A" }] } } })).structuredContent.viewer;
		assert.notEqual(nameless.session, nameless2.session, "a deck without a name has a session of its own");
		// An explicit session wins, both to replace a viewer and to keep two apart.
		const kept = (await client.callTool({ name: "show_deck", arguments: { document: deck, session: "draft-b" } })).structuredContent.viewer;
		assert.equal(kept.session, "draft-b");
		const editor = (await client.callTool({ name: "open_editor", arguments: { session: first.session } })).structuredContent.viewer;
		assert.equal(editor.session, first.session);
		const invalid = (await client.callTool({ name: "show_deck", arguments: { document: deck, session: "has spaces/and slashes" } })).structuredContent.viewer;
		assert.equal(invalid.session, first.session, "a session that is not a key is ignored and the deck's own is used");
		// open_editor derives its session from the deck it opens.
		const starter = (await client.callTool({ name: "open_editor", arguments: {} })).structuredContent.viewer;
		const starter2 = (await client.callTool({ name: "open_editor", arguments: {} })).structuredContent.viewer;
		assert.equal(starter.session, starter2.session);
		const titled = (await client.callTool({ name: "open_editor", arguments: { title: "Quarterly update" } })).structuredContent.viewer;
		assert.equal(titled.session, first.session, "a starter deck named like an open deck replaces its viewer");
		await client.close();
	});

	test("CR 7: a deck's document id keys its viewer session, so two decks with one name stay apart and a rename keeps the session", async () => {
		const client = await connected({});
		const show = async (document) => (await client.callTool({ name: "show_deck", arguments: { document } })).structuredContent.viewer.session;
		const one = await show({ id: "0192f4c8-6b1e-7c3a-9d42-5e8f1a7b3c90", name: "Untitled", slides: [{ title: "A" }] });
		const two = await show({ id: "0192f4c8-7d2a-7b51-8c3e-4a6d9e1f2b05", name: "Untitled", slides: [{ title: "B" }] });
		assert.notEqual(one, two, "two decks both called Untitled no longer share a session");
		assert.match(one, /^deck-[0-9a-f]{32}$/);
		assert.equal(await show({ id: "0192f4c8-6b1e-7c3a-9d42-5e8f1a7b3c90", name: "Renamed", slides: [{ title: "A" }] }), one, "the same id is the same session after a rename");
		assert.equal(await show(JSON.stringify({ id: "0192f4c8-6b1e-7c3a-9d42-5e8f1a7b3c90", slides: [{ title: "A" }] })), one, "JSON text with the id, and no name, is the same deck");
		assert.equal(await show("id: 0192f4c8-6b1e-7c3a-9d42-5e8f1a7b3c90\nname: Other\nslides:\n  - title: A\n"), one, "YAML text names the same deck by its id");
		assert.notEqual(await show({ id: "0192F4C8-6B1E-7C3A-9D42-5E8F1A7B3C90", slides: [{ title: "A" }] }), one, "the id is opaque: compared exactly, not case-folded");
		const byName = await show({ name: "Untitled", slides: [{ title: "A" }] });
		assert.notEqual(byName, one, "a deck without an id still falls back to its name, which is not its id's session");
		assert.equal(await show({ name: " untitled ", slides: [{ title: "C" }] }), byName);
		await client.close();
	});

	test("the server names itself for a client's connector list: title, website and an icon it needs no request for", async () => {
		const client = await connected({});
		const info = client.getServerVersion();
		assert.equal(info.name, "opf");
		assert.equal(info.title, "OpenPresentation (OPF)");
		assert.equal(info.websiteUrl, "https://www.openpresentation.org");
		assert.equal(info.icons.length, 1);
		assert.deepEqual({ ...info.icons[0], src: undefined }, { src: undefined, mimeType: "image/svg+xml", sizes: ["any"] });
		assert.match(Buffer.from(info.icons[0].src.replace(/^data:image\/svg\+xml;base64,/, ""), "base64").toString("utf8"), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*viewBox="0 0 64 64"/);
		await client.close();
	});

	test("unconfirmed views offer the original source and local file-open route in both server modes", async () => {
		const source = '\uFEFF{ "name": "Local deck", "slides": [{ "title": "One" }] }\r\n';
		for (const processDecks of [true, false]) {
			const client = await connected({ processDecks });
			for (const [document, format] of [[source, "json"], ["name: Y\nslides:\n  - title: One\n", "yaml"], ["# Deck\n\n## One\n", "markdown"], ["{ invalid", "json"]]) {
				const shown = await client.callTool({ name: "show_deck", arguments: { document, format } });
				assert.equal(shown.structuredContent.display, "unconfirmed");
				assert.equal(shown.content[1].text, document);
				assert.match(shown.content[0].text, /https:\/\/www\.openpresentation\.org\/playground and say “Choose Open and select the saved file/);
			}
			const mismatch = await client.callTool({ name: "show_deck", arguments: { document: deck, format: "markdown" } });
			assert.equal(mismatch.structuredContent.format, "json");
			assert.match(mismatch.content[0].text, /an \.opf\.json file/);
			assert.deepEqual(JSON.parse(mismatch.content[1].text), deck);
			const entry = await client.callTool({ name: "open_editor", arguments: {} });
			assert.deepEqual(JSON.parse(entry.content[1].text), entry.structuredContent.document);
			// The model said the server "doesn't directly export PPTX or PDF": the description and the instructions say where it does.
			const exports = /Where the client can save files the viewer exports PowerPoint, PDF and PNG; otherwise the opf CLI (does \(opf convert deck\.opf\.json deck\.pptx\)|makes them on the user's machine)\./;
			assert.match((await client.listTools()).tools.find((tool) => tool.name === "show_deck").description, exports);
			assert.match(client.getInstructions(), exports);
			await client.close();
		}
	});

	test("open_editor is the entry point: all inputs optional, a useful starter deck from {}, a bundled example by slug", async () => {
		const client = await connected({});
		const { tools } = await client.listTools();
		const entry = tools.find((tool) => tool.name === "open_editor");
		assert.deepEqual(entry._meta, { ui: { resourceUri: DECK_APP_URI }, "ui/resourceUri": DECK_APP_URI, "openai/ui": { entrypoints: [{ type: "global" }] } });
		assert.equal(entry._meta.ui.visibility, undefined, "visible to the model");
		assert.equal(entry.title, "OPF editor");
		assert.equal(entry.inputSchema.type, "object");
		assert.equal(entry.inputSchema.required, undefined, "every input is optional");
		assert.deepEqual(Object.keys(entry.inputSchema.properties).sort(), ["example", "session", "title"]);
		assert.ok(entry.title.length <= 60 && !/claude|anthropic/i.test(entry.title), entry.title);
		assert.doesNotMatch(entry.name, /__|\.\.|\._|_\./);
		assert.ok(entry.description.split("\n")[0].length <= 200);
		assert.doesNotMatch(JSON.stringify(entry), /studio/i, "the editor, not a studio");
		for (const name of ["show_deck", "open_editor"]) assert.match(tools.find((tool) => tool.name === name).description, /same deck \(the same id, or with no id the same name\) replaces the viewer/, `${name} says a new call replaces the open viewer`);
		assert.deepEqual(tools.find((tool) => tool.name === "show_deck").inputSchema.required, ["document"], "show_deck still needs its deck");
		const empty = await client.callTool({ name: "open_editor", arguments: {} });
		assert.equal(empty.isError, undefined);
		assert.equal(empty.structuredContent.editor, true);
		assert.equal(empty.structuredContent.nameFromOpeningTitle, true);
		assert.equal(empty.structuredContent.name, "Untitled deck");
		assert.equal(empty.structuredContent.example, null);
		assert.ok(empty.structuredContent.examples.length > 5 && empty.structuredContent.examples.every((item) => typeof item.slug === "string"));
		assert.match(empty.content[0].text, /^Prepared a starter deck "Untitled deck" \(7 slides\)\./);
		// DD-08: core's starter, the deck opf create writes: seven slides on studio that name a layout each and no design.
		assert.deepEqual(empty.structuredContent.document.slides.map((slide) => slide.id), ["cover", "agenda", "idea", "numbers", "chart", "statement", "closing"]);
		assert.deepEqual(empty.structuredContent.document.design, { theme: "studio" });
		assert.equal(empty.structuredContent.document.slides[0].title, "Your title in two to five words");
		const checked = await client.callTool({ name: "validate_deck", arguments: { document: empty.structuredContent.document, failOn: "warning" } });
		assert.equal(checked.structuredContent.ok, true, `the starter deck is clean: ${JSON.stringify(checked.structuredContent.findings)}`);
		const titled = await client.callTool({ name: "open_editor", arguments: { title: "Board update" } });
		assert.equal(titled.structuredContent.nameFromOpeningTitle, undefined);
		assert.equal(titled.structuredContent.document.name, "Board update");
		assert.equal(titled.structuredContent.document.slides[0].title, "Board update");
		const example = await client.callTool({ name: "open_editor", arguments: { example: "columns" } });
		assert.equal(example.structuredContent.nameFromOpeningTitle, undefined);
		assert.equal(example.structuredContent.example, "columns");
		assert.ok(example.structuredContent.slides > 0);
		// A title with an example names the example deck, and the result says so.
		const renamed = await client.callTool({ name: "open_editor", arguments: { example: "columns", title: "My columns" } });
		assert.equal(renamed.structuredContent.document.name, "My columns");
		assert.equal(renamed.structuredContent.name, "My columns");
		assert.match(renamed.content[0].text, /the example deck columns, named "My columns"/);
		const unknown = await client.callTool({ name: "open_editor", arguments: { example: "colums" } });
		assert.equal(unknown.isError, undefined, "an unknown example still opens the editor");
		assert.equal(unknown.structuredContent.example, null);
		assert.match(unknown.content[0].text, /no bundled example colums\. Did you mean columns\?/);
		await client.close();
	});

	test("read_font_file serves every face the view may ask for, in pieces, and nothing else", async () => {
		const client = await connected({ deckApp: { readFontFile: installedFontFiles() } });
		for (const face of fontManifest.extra) {
			const bytes = await readWhole(client, face.file);
			assert.ok(Buffer.isBuffer(bytes), `${face.file}: ${JSON.stringify(bytes)}`);
			assert.equal(createHash("sha256").update(bytes).digest("hex"), face.sha256, face.file);
		}
		const fontsNode = await import("@openpresentation/opf-render/fonts-node");
		const office = await fontsNode.loadFonts({ pack: "office" });
		const intos = office.registry.lazyFonts.find((face) => face.family === "Intos");
		assert.equal(createHash("sha256").update(await readWhole(client, intos.file)).digest("hex"), intos.sha256);
		const japanese = fontsNode.scriptFontPackages("all").find((pkg) => pkg.name.endsWith("/noto-sans-jp"));
		const face = japanese.faces[0];
		const whole = await readWhole(client, `script-fonts/noto-sans-jp/${face.file}`);
		assert.ok(whole.length > 512 * 1024, "a large face takes several pieces");
		assert.equal(createHash("sha256").update(whole).digest("hex"), face.sha256);
		for (const file of ["../package.json", "fonts/../../package.json", "embedded/Comic-Sans-400-normal.ttf", "script-fonts/noto-sans-jp/../package.json", "/etc/passwd"]) {
			assert.equal((await readWhole(client, file)).code, "unknown-font", file);
		}
		await client.close();
	});

	test("without a font reader the view gets no read_font_file, and deckApp: false leaves the view out", async () => {
		const plain = await connected({});
		const names = (await plain.listTools()).tools.map((tool) => tool.name);
		assert.ok(names.includes("show_deck") && !names.includes("read_font_file"));
		await plain.close();
		const none = await connected({ deckApp: false });
		const without = (await none.listTools()).tools.map((tool) => tool.name);
		assert.ok(!without.includes("show_deck"));
		assert.ok(!(await none.listResources()).resources.some((resource) => resource.uri === DECK_APP_URI));
		await none.close();
	});

	test("processDecks: false does no deck work: show_deck only opens the view, and validate_deck and convert are gone", async () => {
		const client = await connected({ processDecks: false });
		const names = (await client.listTools()).tools.map((tool) => tool.name).sort();
		assert.deepEqual(names, ["get_catalog_record", "get_schema", "list_examples", "open_editor", "read_example_files", "read_icons", "search_catalog", "search_docs", "search_icons", "search_shapes", "show_deck", "start_here"]);
		assert.deepEqual((await client.listPrompts()).prompts.map((prompt) => prompt.name).sort(), ["author_deck", "choose_layout", "learn_opf"]);
		assert.doesNotMatch(client.getInstructions(), /validate_deck|convert/);
		const result = await client.callTool({ name: "show_deck", arguments: { document: deck } });
		const { viewer: key, ...opened } = result.structuredContent;
		assert.deepEqual(opened, { opened: true, display: "unconfirmed", checked: false, view: "preview", iconSets: ["lucide", "tabler", "phosphor", "phosphor-fill", "material-symbols", "material-symbols-fill", "health-icons", "health-icons-fill"], format: "json" });
		assert.ok(key.session && key.createdAt > 0 && Number.isInteger(key.tie));
		assert.match(result.content[0].text, /does not check decks itself/);
		// Not even a broken deck is read.
		const broken = await client.callTool({ name: "show_deck", arguments: { document: "{ not json" } });
		assert.deepEqual({ ...broken.structuredContent, viewer: undefined }, { opened: true, display: "unconfirmed", checked: false, view: "preview", iconSets: ["lucide", "tabler", "phosphor", "phosphor-fill", "material-symbols", "material-symbols-fill", "health-icons", "health-icons-fill"], viewer: undefined });
		const path = (await client.callTool({ name: "start_here", arguments: { goal: "a board update" } })).structuredContent;
		assert.equal(path.validate.tool, "show_deck");
		assert.ok(path.steps.every((step) => step.tool !== "validate_deck" && step.tool !== "convert"));
		for (const name of ["learn_opf", "author_deck", "choose_layout"]) {
			const prompt = await client.getPrompt({ name, arguments: name === "author_deck" ? { brief: "x" } : name === "choose_layout" ? { content: "x" } : {} });
			assert.doesNotMatch(JSON.stringify(prompt.messages), /validate_deck/, name);
		}
		await client.close();
		assert.throws(() => createOpfMcpServer({ version: "0", sources: { docs: [], examples: [], skills: {} }, processDecks: false }), /processDecks: false needs deckApp/);
	});
});
