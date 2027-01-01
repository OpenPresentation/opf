import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { convert } from "@openpresentation/opf";
import { SlideDrawError, createOpfMcpServer } from "../dist/server.js";

// draw_slides: offered only when the host hands in the drawing. The pictures go back in the answer, and a call stays small.
const sources = { docs: [], examples: [], skills: {} };
const deck = { name: "Five", slides: ["One", "Two", "Three", "Four", "Five"].map((title) => ({ title })) };

async function linked(options) {
	const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
	await createOpfMcpServer({ version: "0", sources, ...options }).connect(serverSide);
	const client = new Client({ name: "draw-slides-test", version: "0" });
	await client.connect(clientSide);
	return client;
}
const call = (client, args) => client.callTool({ name: "draw_slides", arguments: args });
const failure = (result) => {
	assert.equal(result.isError, true);
	return JSON.parse(result.content[0].text);
};
/** A stand-in for the host's drawing: pictures of `bytes(scale)` bytes each. */
const standIn = (bytes = () => 10) => {
	const calls = [];
	const drawSlides = async (request) => {
		calls.push(request);
		return { slides: request.slides.map((slide) => ({ slide, width: 1280 * request.scale, height: 720 * request.scale, png: new Uint8Array(bytes(request.scale)).fill(slide) })) };
	};
	return { calls, drawSlides };
};

describe("draw_slides", () => {
	test("is not offered without a drawing, nor by a server that does no deck work", async () => {
		const { drawSlides } = standIn();
		for (const options of [{}, { drawSlides, processDecks: false, deckApp: { html: "<p>viewer</p>" } }]) {
			const client = await linked(options);
			assert.ok(!(await client.listTools()).tools.some((tool) => tool.name === "draw_slides"));
			assert.doesNotMatch(client.getInstructions(), /draw_slides/);
			await client.close();
		}
	});

	test("is a read-only tool that the instructions and start_here name", async () => {
		const client = await linked(standIn());
		const tool = (await client.listTools()).tools.find((entry) => entry.name === "draw_slides");
		assert.equal(tool.annotations.readOnlyHint, true);
		assert.equal(tool.annotations.openWorldHint, false);
		assert.doesNotMatch(tool.description, /\b(always|never|you must|do not|don't)\b/i);
		assert.match(client.getInstructions(), /draw_slides/);
		const path = (await client.callTool({ name: "start_here", arguments: { goal: "a board update" } })).structuredContent;
		const tools = path.steps.map((step) => step.tool).filter(Boolean);
		assert.equal(tools.indexOf("draw_slides"), tools.indexOf("validate_deck") + 1);
		await client.close();
	});

	test("draws the first four slides, or the ones asked for, and gives the pictures after the text in that order", async () => {
		const { calls, drawSlides } = standIn();
		const client = await linked({ drawSlides });
		const first = await call(client, { document: deck });
		assert.deepEqual(calls[0], { deck, slides: [1, 2, 3, 4], scale: 0.75 });
		assert.deepEqual(first.content.map((block) => block.type), ["text", "image", "image", "image", "image"]);
		assert.deepEqual(first.structuredContent, { ok: true, total: 5, slides: ["One", "Two", "Three", "Four"].map((title, index) => ({ slide: index + 1, title, width: 960, height: 540 })), findings: [] });
		const some = await call(client, { document: "name: Five\nslides:\n  - title: A\n  - title: B\n", format: "yaml", slides: [2, 1, 2], size: "large" });
		assert.deepEqual([calls[1].slides, calls[1].scale], [[1, 2], 1.25]);
		assert.match(some.content[0].text, /^Slides 1, 2 of 2, in this order\./);
		assert.deepEqual(some.content.slice(1).map((block) => [block.mimeType, Buffer.from(block.data, "base64")[0]]), [["image/png", 1], ["image/png", 2]]);
		await client.close();
	});

	test("draws nothing for a deck that is not valid, a slide the deck lacks, or more than four slides", async () => {
		const { calls, drawSlides } = standIn();
		const client = await linked({ drawSlides });
		const invalid = failure(await call(client, { document: { slides: [{ titel: 5, title: 7 }] } }));
		assert.equal(invalid.code, "invalid-document");
		assert.ok(invalid.findings.length);
		assert.deepEqual(failure(await call(client, { document: deck, slides: [5, 6] })), { ok: false, code: "unknown-slide", error: "The deck has 5 slides; there is no slide 6.", total: 5 });
		assert.equal((await call(client, { document: deck, slides: [1, 2, 3, 4, 5] })).isError, true);
		assert.equal(calls.length, 0);
		await client.close();
	});

	test("heavy pictures are drawn smaller once, and the last ones are left out when they still do not fit", async () => {
		const heavy = standIn((scale) => (scale === 0.5 ? 300_000 : 600_000));
		const client = await linked(heavy);
		const fits = await call(client, { document: deck });
		assert.deepEqual(heavy.calls.map((request) => request.scale), [0.75, 0.5]);
		assert.equal(fits.content.length, 5);
		assert.match(fits.content[0].text, /drawn smaller/);
		assert.equal(fits.structuredContent.leftOut, undefined);
		await client.close();
		const huge = await linked(standIn(() => 700_000));
		const part = await call(huge, { document: deck });
		assert.equal(part.content.length, 3);
		assert.deepEqual(part.structuredContent.leftOut, [3, 4]);
		await huge.close();
	});

	test("says the host's own reason, and hides any other error", async () => {
		const throwing = async (error) => {
			const client = await linked({ drawSlides: async () => { throw error; } });
			const body = failure(await call(client, { document: deck }));
			await client.close();
			return body;
		};
		assert.deepEqual(await throwing(new SlideDrawError("Too many pictures; try again in a minute.", "rate-limited")), { ok: false, code: "rate-limited", error: "Too many pictures; try again in a minute." });
		const hidden = await throwing(new Error("isolate abc exceeded memory at colo AMS"));
		assert.equal(hidden.code, "draw-failed");
		assert.doesNotMatch(hidden.error, /isolate|colo/);
	});

	test("with the renderer: real PNG pictures of the slides asked for", async () => {
		const drawSlides = async ({ deck: presentation, slides, scale }) => {
			const { files, findings } = await convert(presentation, { format: "png", slides, scale, paginate: false });
			return { slides: files.map(({ slide, width, height, bytes }) => ({ slide, width, height, png: bytes })), findings };
		};
		const client = await linked({ drawSlides });
		const result = await call(client, { document: deck, slides: [2, 5] });
		assert.deepEqual(result.structuredContent.slides, [{ slide: 2, title: "Two", width: 960, height: 540 }, { slide: 5, title: "Five", width: 960, height: 540 }]);
		for (const block of result.content.slice(1)) assert.equal(Buffer.from(block.data, "base64").subarray(1, 4).toString(), "PNG");
		await client.close();
	});
});
