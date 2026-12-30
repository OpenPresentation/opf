// opf-render, opf-pptx, opf-odp and opf-keyx are optional peer dependencies of core: core stays small (no native image or PDF engines, no
// font packs), and an application that only reads, validates or edits a deck never needs them. Core's Node build
// (and the opf CLI, through it) loads them the first time a call needs them, from core's own install location first (a
// project dependency, a global CLI install, an npx run with several --package flags) and from the working directory
// second (a project that has them installed while the CLI is global). Nothing is ever fetched.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { OPFApiError } from "../api-errors.js";
import { type Drawing, type FontProfileModule, type FontsNodeModule, KEYX_PACKAGE, type KeyxModule, ODP_PACKAGE, type OdpModule, PPTX_PACKAGE, type Peer, type PptxModule, RENDER_PACKAGE, type RenderModule } from "../engine/peers.js";
import type { VideoModule, WebPageModule } from "./web-page.js";

export * from "../engine/peers.js";

/** Peer ranges. The CLI checks the features it calls rather than the version, so a newer release in range keeps working. */
export const PEER_RANGES = { [RENDER_PACKAGE]: "^0.40.1", [PPTX_PACKAGE]: "^0.40.1", [ODP_PACKAGE]: "^0.40.1", [KEYX_PACKAGE]: "^0.40.1" } as const;

/**
 * What the renderer needs besides itself (RR-63): its converters and every font package are optional peers of opf-render, so a host
 * installs only the ones its outputs use. The versions are the ones the renderer is tested with (its `peerDependencies`).
 */
export const RENDER_EXTRAS = {
	/** The font packages of the base and office packs. A deck needs only the ones its faces use (opf-render loads faces on demand); `opf doctor <deck>` names them. */
	fonts: ["@expo-google-fonts/roboto@0.4.3", "@expo-google-fonts/roboto-mono@0.4.2", "@expo-google-fonts/caladea@0.4.2", "@expo-google-fonts/arimo@0.4.3", "@expo-google-fonts/tinos@0.4.2", "@expo-google-fonts/cousine@0.4.3", "@expo-google-fonts/gelasio@0.4.1", "@expo-google-fonts/noto-sans@0.4.2"],
	/** PNG output (and raster fallbacks): the SVG rasterizer, and sharp for WebP and rotated JPEG pictures. */
	png: ["resvg-napi@0.15.2", "sharp@^0.35.5"],
	/** PDF: vector mode (the default) needs nothing for text; raster mode needs pdf-lib; pictures in a vector PDF need sharp. */
	pdfRaster: ["pdf-lib@^1.17.1"],
	pdfPictures: ["sharp@^0.35.5"],
} as const;

const renderHint = () =>
	`  ${RENDER_PACKAGE} also needs its optional peers, by output:\n` +
	`    every format (fonts):  npm install ${RENDER_EXTRAS.fonts.join(" ")}\n` +
	`    png:                   npm install ${RENDER_EXTRAS.png.join(" ")}\n` +
	`    pdf:                   npm install ${RENDER_EXTRAS.pdfRaster.join(" ")}  (raster mode), ${RENDER_EXTRAS.pdfPictures.join(" ")}  (when the deck has pictures)\n` +
	`    svg:                   fonts only`;

const hint = (name: string) =>
	`${name} is not installed. It is an optional peer of @openpresentation/opf, loaded only by the file API of @openpresentation/opf in Node (convert, open) and the opf commands that need it. Install it next to the CLI or in your project:\n` +
	`  npm install -g ${name}@${PEER_RANGES[name as keyof typeof PEER_RANGES]}      (global CLI)\n` +
	`  npm install ${name}@${PEER_RANGES[name as keyof typeof PEER_RANGES]}      (project that calls convert or open of @openpresentation/opf, or depends on the CLI)\n` +
	`  npx -p @openpresentation/cli -p @openpresentation/opf-render${name === RENDER_PACKAGE ? "" : ` -p ${name}`} opf <command> ...      (one run)` +
	(name === RENDER_PACKAGE ? `\n${renderHint()}` : "");

function bases(): string[] {
	// Resolution starts at core's own file, then at the working directory. A CommonJS bundle of core has no import.meta.url (RR-63).
	const here: unknown = import.meta.url;
	return [...(typeof here === "string" ? [here] : []), pathToFileURL(path.join(process.cwd(), "noop.js")).href];
}

function locate(specifier: string): string | undefined {
	for (const base of bases()) {
		try {
			return createRequire(base).resolve(specifier);
		} catch (error) {
			// MODULE_NOT_FOUND: try the next base. A package without that export is also "not found".
			const code = (error as NodeJS.ErrnoException).code;
			if (code !== "MODULE_NOT_FOUND" && code !== "ERR_PACKAGE_PATH_NOT_EXPORTED") throw error;
		}
	}
	return undefined;
}

/**
 * A package as the engine would find it (RR-75, `opf doctor`): without `from`, resolve from core's location, then the working
 * directory. With `from`, use only that file's normal Node resolution chain, for the optional peers opf-render loads itself.
 * An unrelated core/global install cannot satisfy those peers. Undefined when it is not installed. Nothing is loaded.
 */
export function locatePackage(name: string, from?: string): { manifest: string; version: string } | undefined {
	const starts = from === undefined ? bases() : [pathToFileURL(from).href];
	for (const base of starts) {
		const manifest = manifestFrom(name, base);
		if (!manifest) continue;
		try {
			return { manifest, version: (JSON.parse(readFileSync(manifest, "utf8")) as { version?: string }).version ?? "unknown" };
		} catch {
			return { manifest, version: "unknown" };
		}
	}
	return undefined;
}

/** A package's manifest from `base`: `<name>/package.json`, or (a package that does not export it, such as sharp) the folder of its entry that holds a manifest of that name. */
function manifestFrom(name: string, base: string): string | undefined {
	const require = createRequire(base);
	try {
		return require.resolve(`${name}/package.json`);
	} catch {
		// not exported, or not installed: try the entry
	}
	let entry: string;
	try {
		entry = require.resolve(name);
	} catch {
		return undefined;
	}
	for (let folder = path.dirname(entry); folder !== path.dirname(folder); folder = path.dirname(folder)) {
		const candidate = path.join(folder, "package.json");
		try {
			if ((JSON.parse(readFileSync(candidate, "utf8")) as { name?: string }).name === name) return candidate;
		} catch {
			// no manifest here
		}
	}
	return undefined;
}

const cache = new Map<string, Peer<unknown>>();

async function loadPeer<T>(name: string, subpath = ""): Promise<Peer<T>> {
	const key = `${name}${subpath}`;
	const cached = cache.get(key);
	if (cached) return cached as Peer<T>;
	const manifestPath = locate(`${name}/package.json`);
	const entry = locate(`${name}${subpath}`);
	if (!manifestPath || !entry) throw new OPFApiError(hint(name), "peer-not-installed", { details: { package: name, range: PEER_RANGES[name as keyof typeof PEER_RANGES] } });
	let module: T;
	try {
		module = (await import(pathToFileURL(entry).href)) as T;
	} catch (error) {
		throw new OPFApiError(`${name} is installed at ${path.dirname(manifestPath)} but did not load: ${(error as Error).message}`, "peer-load-failed", { details: { package: name }, cause: error });
	}
	const version = (JSON.parse(readFileSync(manifestPath, "utf8")) as { version?: string }).version ?? "unknown";
	const peer = { module, version, name };
	cache.set(key, peer);
	return peer;
}

function requireFeature(peer: Peer<unknown>, names: string[]) {
	const missing = names.filter((name) => typeof (peer.module as Record<string, unknown>)[name] !== "function");
	if (missing.length)
		throw new OPFApiError(`${peer.name}@${peer.version} does not provide ${missing.join(", ")}. Install ${peer.name}@${PEER_RANGES[peer.name as keyof typeof PEER_RANGES]}.`, "peer-too-old", { details: { package: peer.name } });
}

export interface Renderer extends Drawing {
	fonts: FontsNodeModule;
}

/** opf#1865: the web page writer, a file of the renderer that loads only for `html`. */
export async function loadWebPage(): Promise<WebPageModule> {
	const page = await loadPeer<WebPageModule>(RENDER_PACKAGE, "/web-page");
	requireFeature(page, ["toWebPage"]);
	return page.module;
}

/** opf#1865: the video recorder, loaded only for `mp4`. */
export async function loadVideo(): Promise<VideoModule> {
	const video = await loadPeer<VideoModule>(RENDER_PACKAGE, "/video-node");
	requireFeature(video, ["toVideo"]);
	return video.module;
}

export async function loadRenderer(): Promise<Renderer> {
	const render = await loadPeer<RenderModule>(RENDER_PACKAGE);
	requireFeature(render, ["toSvg", "toPng", "toPdf"]);
	const fonts = await loadPeer<FontsNodeModule>(RENDER_PACKAGE, "/fonts-node");
	requireFeature(fonts, ["loadFonts"]);
	return { render, fonts: fonts.module };
}

export async function loadOdp(): Promise<Peer<OdpModule>> {
	const odp = await loadPeer<OdpModule>(ODP_PACKAGE);
	requireFeature(odp, ["toOdp", "fromOdp"]);
	return odp;
}

export async function loadKeyx(): Promise<Peer<KeyxModule>> {
	const keyx = await loadPeer<KeyxModule>(KEYX_PACKAGE);
	requireFeature(keyx, ["toKeyx", "fromKeyx"]);
	return keyx;
}

/** opf#1971: font profiles and the font report, loaded only when a profile is given or a report is asked for. */
export async function loadFontProfile(): Promise<FontProfileModule> {
	const profile = await loadPeer<FontProfileModule>(RENDER_PACKAGE, "/font-profile");
	requireFeature(profile, ["readFontProfile", "fontProfileOptions", "fontReport"]);
	return profile.module;
}

export async function loadPptx(): Promise<Peer<PptxModule>> {
	const pptx = await loadPeer<PptxModule>(PPTX_PACKAGE);
	// `inventoryTypefaces` is the 0.14 name of `inventoryPptxTypefaces`: the check that tells the 0.14 API (`{ fonts }`, `{ presentation, signals }`) from the 0.13 one.
	requireFeature(pptx, ["toPptx", "fromPptx", "inventoryTypefaces"]);
	return pptx;
}
