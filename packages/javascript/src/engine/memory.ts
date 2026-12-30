// CE-03: the engine with nothing but what the call gives it: the engines as modules, the fonts as a handle and a function that reads
// the deck's pictures. It is the whole host of a browser or an edge server, and in Node what a caller gives wins over what is installed.
import { OPFApiError } from "../api-errors.js";
import type { EngineHost } from "./host.js";
import { AssetError, type ImageResolver, MAX_PICTURE_BYTES, type Outcome, pictureOf, pictureReader, shown } from "./images.js";
import { type Drawing, KEYX_PACKAGE, type KeyxModule, ODP_PACKAGE, type OdpModule, PPTX_PACKAGE, type Peer, type PptxModule, RENDER_PACKAGE, type RenderModule } from "./peers.js";
import type { Reporter } from "./reporter.js";

/** The engines of a call, as the modules the caller imported. */
export interface ConvertEngines {
	/**
	 * Draws the slides: `import * as render from` `@openpresentation/opf-render/export-browser` in a page, `@openpresentation/opf-render/export-edge` on an edge server.
	 */
	render?: object;
	/** Reads and writes PowerPoint files: `import * as pptx from "@openpresentation/opf-pptx"`. */
	pptx?: object;
	/** Reads and writes LibreOffice files: `import * as odp from "@openpresentation/opf-odp"`. */
	odp?: object;
	/** Reads and writes Keynote Interchange Format files: `import * as keyx from "@openpresentation/opf-keyx"`. */
	keyx?: object;
	/** With `/export-edge`: the PNG engine, `await loadRasterizer(wasm)`. */
	rasterizer?: object;
	/** For `raster: true`: `import * as pdfLib from "pdf-lib"`. */
	pdfLib?: object;
}

/** Gives the bytes of a file the deck names by path or https address, or nothing when it cannot be read. */
export type ReadPicture = (source: string) => Uint8Array | null | undefined | Promise<Uint8Array | null | undefined>;

const READS_AT_ONCE = 4;

const missing = (what: string, how: string, name: string) => new OPFApiError(`This conversion needs ${what}: pass ${how}.`, "engine-missing", { details: { package: name } });

function moduleOf<T>(module: object, name: string, option: string, functions: readonly string[]): Peer<T> {
	const absent = functions.filter((key) => typeof (module as Record<string, unknown>)[key] !== "function");
	if (absent.length) throw new OPFApiError(`${option} does not provide ${absent.join(", ")}: pass the module of ${name}.`, "invalid-option", { details: { package: name } });
	return { module: module as T, version: "unknown", name };
}

function drawing({ render, rasterizer, pdfLib }: ConvertEngines): Drawing {
	const peer = moduleOf<RenderModule>(render as object, `${RENDER_PACKAGE}/export-browser or ${RENDER_PACKAGE}/export-edge`, "engines.render", ["toSvg", "toPng", "toPdf"]);
	const module = peer.module as RenderModule & { svgRasterizer?: (options: object) => { webpToPng(bytes: Uint8Array): Uint8Array } };
	const own = { ...(rasterizer ? { rasterizer } : {}), ...(pdfLib ? { pdfLib } : {}) };
	const withOwn = (call: (...values: never[]) => unknown) => (source: unknown, options?: object) => call(source as never, { ...own, ...options } as never);
	return {
		render: {
			...peer,
			module: {
				...(module.OPFRenderError ? { OPFRenderError: module.OPFRenderError } : {}),
				toSvg: module.toSvg,
				// What a Marp, Slidev or reveal.js deck is read from.
				...(module.drawSlide && module.resolvePresentation ? { drawSlide: module.drawSlide, resolvePresentation: module.resolvePresentation } : {}),
				toPng: withOwn(module.toPng) as RenderModule["toPng"],
				toPdf: withOwn(module.toPdf) as RenderModule["toPdf"],
				// An edge server measures and decodes pictures with the PNG engine; without it every scrim is sized for any picture.
				...(module.measurePictures && (rasterizer || !module.svgRasterizer) ? { measurePictures: withOwn(module.measurePictures) as NonNullable<RenderModule["measurePictures"]> } : {}),
				...(module.prepareModels ? { prepareModels: withOwn(module.prepareModels) as NonNullable<RenderModule["prepareModels"]> } : {}),
				...(rasterizer && module.svgRasterizer ? { webpToPng: module.svgRasterizer(own).webpToPng } : {}),
			},
		},
	};
}

/** The deck's pictures through the caller's function, or none. */
function images(readPicture: ReadPicture | undefined, reporter: Reporter): ImageResolver {
	const cache = new Map<string, Outcome>();
	const load = (source: string): Outcome => (/^(?:data|asset):/i.test(source) ? { skipped: true } : { problem: "blocked", reason: "no readPicture was given, so only the pictures inside the deck are read." });
	const read = async (source: string): Promise<Outcome> => {
		const bytes = await (readPicture as ReadPicture)(source);
		if (!bytes) return { problem: "missing", reason: "readPicture gave no file for it." };
		if (bytes.length > MAX_PICTURE_BYTES) return { problem: "blocked", reason: `it is larger than ${MAX_PICTURE_BYTES / 1024 / 1024} MB.` };
		return pictureOf(bytes);
	};
	return {
		...pictureReader({ load, cache, reporter, passDirectory: "pass readPicture" }),
		async prefetch(web, { offline = false, files = [] } = {}) {
			if (!readPicture) return;
			const wanted = [...new Set([...files, ...web])];
			if (offline) for (const source of web) cache.set(source, { problem: "blocked", reason: "this export is offline, so nothing is downloaded." });
			let next = 0;
			const worker = async () => {
				while (next < wanted.length) {
					const source = wanted[next++] as string;
					if (cache.has(source)) continue;
					try {
						cache.set(source, await read(source));
					} catch (error) {
						cache.set(source, { problem: "blocked", reason: `readPicture failed: ${error instanceof Error ? error.message : String(error)}` });
					}
				}
			};
			await Promise.all(Array.from({ length: Math.min(READS_AT_ONCE, wanted.length) }, worker));
		},
		async clip(source, { offline = false, what = "clip" } = {}) {
			if (!readPicture || (offline && /^https:/i.test(source))) return null;
			const bytes = await readPicture(source);
			if (!bytes) throw new AssetError(`The ${what} "${shown(source)}" was not read: readPicture gave no file for it.`, { path: source });
			return bytes;
		},
	};
}

/** `host` with the engines and the picture function of a call in place of its own. */
export function withCallersOwn(host: EngineHost, options: { engines?: ConvertEngines; readPicture?: ReadPicture }): EngineHost {
	const { engines, readPicture } = options ?? {};
	if (engines !== undefined && (engines === null || typeof engines !== "object")) throw new OPFApiError("engines must be an object: { render, pptx, odp, keyx, rasterizer, pdfLib }.", "invalid-option");
	if (readPicture !== undefined && typeof readPicture !== "function") throw new OPFApiError("readPicture must be a function that gives the bytes of a file the deck names.", "invalid-option");
	if (!engines && !readPicture) return host;
	return {
		...host,
		...(engines?.render ? { loadRenderer: async () => drawing(engines) } : {}),
		...(engines?.pptx ? { loadPptx: async () => moduleOf<PptxModule>(engines.pptx as object, PPTX_PACKAGE, "engines.pptx", ["toPptx", "fromPptx"]) } : {}),
		...(engines?.odp ? { loadOdp: async () => moduleOf<OdpModule>(engines.odp as object, ODP_PACKAGE, "engines.odp", ["toOdp", "fromOdp"]) } : {}),
		...(engines?.keyx ? { loadKeyx: async () => moduleOf<KeyxModule>(engines.keyx as object, KEYX_PACKAGE, "engines.keyx", ["toKeyx", "fromKeyx"]) } : {}),
		...(readPicture ? { images: (_assetDir, reporter) => images(readPicture, reporter) } : {}),
	};
}

const nodeOnly = (format: string) => async (): Promise<never> => {
	throw new OPFApiError(`format ${format} needs Node.`, "node-only", { details: { format } });
};
const needsHandle = async (): Promise<never> => {
	throw new OPFApiError("This conversion measures and draws text, so it needs fonts: pass the handle of loadFonts() from @openpresentation/opf-render/fonts-browser in a page, or /export-edge on an edge server.", "fonts-missing");
};

/** A browser or an edge server: no files, no installed packages, no fonts and no catalogs but those of the call. */
export const memoryHost: EngineHost = {
	catalogs: () => [],
	async loadRenderer() {
		throw missing("the renderer", 'engines.render, `import * as render from "@openpresentation/opf-render/export-browser"` in a page or "/export-edge" on an edge server', RENDER_PACKAGE);
	},
	async loadPptx() {
		throw missing("the PowerPoint engine", 'engines.pptx, `import * as pptx from "@openpresentation/opf-pptx"`', PPTX_PACKAGE);
	},
	async loadKeyx() {
		throw missing("the Keynote engine", 'engines.keyx, `import * as keyx from "@openpresentation/opf-keyx"`', KEYX_PACKAGE);
	},
	async loadOdp() {
		throw missing("the LibreOffice engine", 'engines.odp, `import * as odp from "@openpresentation/opf-odp"`', ODP_PACKAGE);
	},
	presenters: { html: nodeOnly("html"), mp4: nodeOnly("mp4") },
	listFonts: needsHandle,
	prepareFonts: needsHandle,
	images: (_assetDir, reporter) => images(undefined, reporter),
};
