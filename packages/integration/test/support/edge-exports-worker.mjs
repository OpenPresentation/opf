// CE-02, CE-03: the Worker of edge-exports.test.mjs: `convert` and `open` of the package root on an edge server, with the engines a
// Worker imports. A GET says it is up; a POST converts one document and answers with the files, their bytes as base64.
import * as opf from "@openpresentation/opf";
import { gallery } from "@openpresentation/gallery";
import * as pptx from "@openpresentation/opf-pptx";
import * as render from "@openpresentation/opf-render/export-edge";
import raster from "@openpresentation/opf-render/raster.wasm";
import harfbuzz from "harfbuzzjs/dist/harfbuzz.wasm";

const bytesOf = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
const textOf = (bytes) => {
	let binary = "";
	for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
	return btoa(binary);
};
// Kept between requests, as a Worker keeps them.
let rasterizer, fonts;

export default {
	async fetch(request, env) {
		if (request.method === "GET") return new Response("ready");
		const { deck, bytes, pictures = {}, options = {}, open = false } = await request.json();
		try {
			const catalogs = [gallery];
			const input = bytes === undefined ? deck : bytesOf(bytes);
			if (open) return Response.json({ deck: await opf.open(input, { ...options, catalogs, engines: { pptx } }) });
			// A deck written as a deck is not drawn, so it takes no fonts and no pictures.
			if (options.format === "json") {
				const { files } = await opf.convert(input, { catalogs, engines: { pptx }, ...options });
				return Response.json({ files: files.map((file) => ({ ...file, bytes: textOf(file.bytes) })) });
			}
			rasterizer ??= await render.loadRasterizer(raster);
			fonts ??= await render.loadPreviewFonts("https://assets.local/", { fetch: (url, init) => env.ASSETS.fetch(url, init), registryOptions: { shapeWasm: harfbuzz } });
			const { files, findings } = await opf.convert(input, {
				catalogs,
				engines: { render, pptx, rasterizer },
				fonts,
				readPicture: (source) => (pictures[source] === undefined ? undefined : bytesOf(pictures[source])),
				...options,
			});
			return Response.json({ files: files.map((file) => ({ ...file, bytes: textOf(file.bytes) })), findings });
		} catch (error) {
			return Response.json({ error: { name: error.name, code: error.code, message: error.message, stack: error.stack, findings: error.findings } });
		}
	},
};
