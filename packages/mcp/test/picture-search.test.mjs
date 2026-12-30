import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { PictureSearchError, createOpfMcpServer, galleryPictureSearch } from "../dist/server.js";

// search_pictures: offered only when the host hands in a search. The server passes on names, https files and licenses, nothing else.
const sources = { docs: [], examples: [], skills: {} };
const map = { name: "opf-maps:us-states", title: "US states", library: "OPF Maps", gallery: "maps", shape: "wide", colors: "many", license: "CC0-1.0", use: "Free to use", file: "https://media.opf.gallery/opf-maps/us-states.svg", page: "https://opf.gallery/maps/opf-maps/us-states" };

async function linked(options) {
	const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
	await createOpfMcpServer({ version: "0", sources, ...options }).connect(serverSide);
	const client = new Client({ name: "picture-search-test", version: "0" });
	await client.connect(clientSide);
	return client;
}
const call = (client, args) => client.callTool({ name: "search_pictures", arguments: args });
const failure = (result) => {
	assert.equal(result.isError, true);
	return JSON.parse(result.content[0].text);
};
const answering = (body, status = 200) => {
	const calls = [];
	const fetcher = async (url, init) => {
		calls.push({ url: new URL(url), init });
		return Response.json(body, { status });
	};
	return { calls, fetcher };
};

describe("search_pictures", () => {
	test("is not offered without a search", async () => {
		const client = await linked({});
		assert.ok(!(await client.listTools()).tools.some((tool) => tool.name === "search_pictures"));
		await client.close();
	});

	test("asks the gallery with the query and filters only, and gives the file where no library is registered", async () => {
		const { calls, fetcher } = answering({ query: "states", total: 9, count: 1, pictures: [{ ...map, score: 125 }] });
		const client = await linked({ searchPictures: galleryPictureSearch(undefined, fetcher) });
		const tool = (await client.listTools()).tools.find((entry) => entry.name === "search_pictures");
		assert.equal(tool.annotations.readOnlyHint, true);
		assert.equal(tool.annotations.openWorldHint, true);
		assert.doesNotMatch(tool.description, /\b(always|never|you must|do not|don't)\b/i);
		const { structuredContent } = await call(client, { query: " us & states ", gallery: "maps", shape: "wide", limit: 5 });
		assert.deepEqual(structuredContent, { query: "us & states", total: 9, returned: 1, pictures: [{ image: map.file, ...map }] });
		assert.equal(calls[0].url.origin + calls[0].url.pathname, "https://opf.gallery/api/pictures");
		assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), { q: "us & states", gallery: "maps", shape: "wide", limit: "5" });
		assert.deepEqual(calls[0].init.headers, { accept: "application/json" });
		await client.close();
	});

	test("gives the short name where the server registers the library", async () => {
		const pictureLibraries = { pictureLibraries: { "opf-maps": { name: "OPF Maps", pictures: { "us-states": { src: map.file } } } } };
		const client = await linked({ sources: { ...sources, pictureLibraries }, searchPictures: () => ({ total: 1, pictures: [map] }) });
		assert.equal((await call(client, { query: "states" })).structuredContent.pictures[0].image, "opf-maps:us-states");
		await client.close();
	});

	test("leaves out a picture without a safe address or a license, and more than the limit", async () => {
		const pictures = [{ ...map, file: "http://example.com/a.svg" }, { ...map, file: "javascript:alert(1)" }, { ...map, license: undefined }, { ...map, name: "no library" }, map, map, map];
		const client = await linked({ searchPictures: () => ({ total: 7, pictures }) });
		assert.equal((await call(client, { query: "states" })).structuredContent.returned, 3);
		assert.equal((await call(client, { query: "states", limit: 2 })).structuredContent.returned, 2);
		await client.close();
	});

	test("reports an unknown filter with the names the service has", async () => {
		const { fetcher } = answering({ error: "unknown_value", message: "Unknown library.", available: ["unsplash", "opf-maps"] }, 400);
		const client = await linked({ searchPictures: galleryPictureSearch("https://gallery.example/api/pictures", fetcher) });
		const report = failure(await call(client, { query: "states", library: "maps" }));
		assert.equal(report.code, "unknown-id");
		assert.equal(report.error, "Unknown library. Use one of: unsplash, opf-maps.");
		await client.close();
	});

	test("says the service did not answer, without its own message", async () => {
		const down = answering({}, 503).fetcher;
		const searches = [galleryPictureSearch(undefined, down), galleryPictureSearch(undefined, answering("text").fetcher), () => Promise.reject(new Error("secret binding"))];
		for (const searchPictures of searches) {
			const client = await linked({ searchPictures });
			const report = failure(await call(client, { query: "states" }));
			assert.equal(report.code, "picture-search-unavailable");
			assert.doesNotMatch(report.error, /secret|503/);
			await client.close();
		}
		assert.ok(new PictureSearchError("x") instanceof Error);
	});
});
