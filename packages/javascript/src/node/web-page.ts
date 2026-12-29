// opf#1865: a deck as a web page that presents itself (`format: "html"`), and as an offline package (`zip: true`): that page, the deck with its
// media beside it, and an inventory with the SHA-256 of every file. Both open from a disk and make no request.
import { createHash } from "node:crypto";
import type { ExportFile } from "../engine/export.js";
import type { VideoRun, WebPageRun } from "../engine/host.js";
import { createZip } from "../engine/zip.js";

const MEGABYTE = 1024 * 1024;
/** The clips one page carries inside it. A package keeps them as files, where a browser can seek in them without reading them whole. */
const PAGE_CLIPS = 200 * MEGABYTE;
const CAPTIONS = 4 * MEGABYTE;

export interface WebPageModule {
	toWebPage(deck: unknown, options: Record<string, unknown>): Promise<string>;
}

type MediaKind = "video" | "captions" | "model";

interface Clip {
	bytes: Uint8Array;
	mediaType: string;
	extension: string;
}

/** What a clip's or caption's bytes are. A name or a server's media type is not trusted, and a sign-in page is not a clip. */
function clipType(bytes: Uint8Array, kind: MediaKind): { mediaType: string; extension: string } | undefined {
	if (kind === "captions") return bytes.length <= CAPTIONS && /^\uFEFF?WEBVTT(?:[ \t\r\n]|$)/.test(new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes.subarray(0, 64))) ? { mediaType: "text/vtt", extension: "vtt" } : undefined;
	if (kind === "model") return bytes.length > 12 && String.fromCharCode(...bytes.subarray(0, 4)) === "glTF" ? { mediaType: "model/gltf-binary", extension: "glb" } : undefined;
	if (bytes.length > 12 && String.fromCharCode(...bytes.subarray(4, 8)) === "ftyp") return { mediaType: "video/mp4", extension: "mp4" };
	return bytes.length > 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3 ? { mediaType: "video/webm", extension: "webm" } : undefined;
}

const PICTURES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg" };
const dataUri = ({ bytes, mediaType }: { bytes: Uint8Array; mediaType: string }) => `data:${mediaType};base64,${Buffer.from(bytes).toString("base64")}`;
const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** The files of a package, each stored once under `media/`, by the source the deck names. */
function mediaFolder() {
	const paths = new Map<string, string>(), byContent = new Map<string, string>(), names = new Set<string>();
	const files: { path: string; bytes: Uint8Array; mediaType: string; source: string }[] = [];
	return {
		files,
		paths,
		add(source: string, bytes: Uint8Array, mediaType: string, extension: string): string {
			const known = paths.get(source);
			if (known) return known;
			const hash = sha256(bytes);
			let path = byContent.get(hash);
			if (!path) {
				const last = source.replace(/[?#].*$/, "").split(/[\\/]/).at(-1) ?? "";
				const stem = last.replace(/\.[^.]*$/, "").normalize("NFKD").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "file";
				let name = `${stem}.${extension}`;
				for (let copy = 2; names.has(name.toLowerCase()); copy++) name = `${stem}-${copy}.${extension}`;
				names.add(name.toLowerCase());
				path = `media/${name}`;
				byContent.set(hash, path);
				files.push({ path, bytes, mediaType, source });
			}
			paths.set(source, path);
			return path;
		},
	};
}

/** Fields that hold words, code or a link, never the address of a media file. */
const WORDS = new Set(["text", "title", "subtitle", "tag", "notes", "name", "label", "alt", "description", "caption", "link", "source", "code", "id", "section", "author", "company"]);
/** The deck with the sources in `paths` pointing at the package's own files. */
function withPaths(value: unknown, paths: ReadonlyMap<string, string>): unknown {
	if (typeof value === "string") {
		const path = paths.get(value);
		return path === undefined ? value : `./${path}`; // A picture's path starts with `./` in the format.
	}
	if (Array.isArray(value)) return value.map((entry) => withPaths(entry, paths));
	if (!value || typeof value !== "object") return value;
	return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, WORDS.has(key) && typeof entry === "string" ? entry : withPaths(entry, paths)]));
}

export interface VideoModule {
	toVideo(deck: unknown, options: Record<string, unknown>): Promise<{ bytes: Uint8Array; width: number; height: number; duration: number }>;
}
const notA = (source: string, kind: MediaKind) => new Error(`The file "${shown(source)}" is not ${{ video: "an MP4 or WebM clip", captions: "a WebVTT captions file", model: "a 3D model in the GLB format" }[kind]}.`);
const shown = (source: string) => (source.length > 80 ? `${source.slice(0, 77)}...` : source);

/** opf#1865: the deck as a video, recorded by the renderer in a browser that is installed on this computer. */
export async function writeVideo(module: VideoModule, run: VideoRun): Promise<ExportFile> {
	const { bytes, width, height } = await module.toVideo(run.presentation, {
		fonts: run.fonts, renderOptions: { ...run.renderOptions, catalogs: run.catalogs }, ...(run.date ? { date: run.date } : {}), continuation: run.continuation, onDiagnostic: run.report,
		clickSeconds: run.clickSeconds, ...(run.fps === undefined ? {} : { fps: run.fps }), ...(run.height === undefined ? {} : { height: run.height }),
		mediaResolver: async (source: string, { kind }: { kind: MediaKind }) => {
			const file = await run.clip(source);
			if (file && !clipType(file, kind)) throw notA(source, kind);
			return file;
		},
	});
	return { name: `${run.stem}.mp4`, type: "video/mp4", bytes, width, height };
}

export async function writeWebPage(module: WebPageModule, run: WebPageRun): Promise<ExportFile> {
	const folder = run.zip ? mediaFolder() : undefined;
	const missing: string[] = [];
	let carried = 0;
	const mediaResolver = async (source: string, { kind }: { kind: MediaKind }) => {
		let clip: Clip | undefined;
		try {
			const bytes = await run.clip(source);
			if (!bytes) { missing.push(source); return undefined; }
			const type = clipType(bytes, kind);
			if (!type) throw notA(source, kind);
			if (!folder && kind !== "captions") carried += bytes.length;
			if (carried > PAGE_CLIPS) throw new Error(`The clips and 3D models are over ${PAGE_CLIPS / MEGABYTE} MB together, too much for one page; export a package instead (a .zip output with format html).`);
			clip = { bytes, ...type };
		} catch (error) {
			missing.push(source);
			throw error;
		}
		const path = folder?.add(source, clip.bytes, clip.mediaType, clip.extension);
		// A page opened from a disk may not read a file beside it as text, so its captions and 3D models are always inside it.
		return path && kind === "video" ? path : dataUri(clip);
	};
	const html = await module.toWebPage(run.presentation, {
		fonts: run.fonts, renderOptions: { ...run.renderOptions, catalogs: run.catalogs }, ...(run.date ? { date: run.date } : {}), continuation: run.continuation, mediaResolver, onDiagnostic: run.report,
	});
	const page = new TextEncoder().encode(html);
	if (!folder) return { name: `${run.stem}.html`, type: "text/html", bytes: page };

	for (const source of run.pictures) {
		const picture = run.picture(source), extension = picture && PICTURES[picture.mediaType];
		if (picture && extension) folder.add(source, picture.bytes, picture.mediaType, extension);
		else missing.push(source);
	}
	// The package goes to an audience, so its deck has no review comments (docs/comments.md).
	const { comments: _comments, ...shared } = withPaths(run.presentation, folder.paths) as Record<string, unknown>;
	const deck = new TextEncoder().encode(`${JSON.stringify(shared, null, 2)}\n`);
	const files = [
		{ path: "index.html", bytes: page, mediaType: "text/html" },
		{ path: "deck.opf.json", bytes: deck, mediaType: "application/json" },
		...folder.files,
	].sort((a, b) => (a.path < b.path ? -1 : 1));
	const inventory = {
		// A web address says where a file came from; a path of the author's own computer is nobody else's business.
		files: files.map((file) => ({ path: file.path, mediaType: file.mediaType, bytes: file.bytes.length, sha256: sha256(file.bytes), ...("source" in file && /^https:/i.test(file.source) ? { source: file.source } : {}) })),
		...(missing.length ? { missing: [...new Set(missing)].sort() } : {}),
	};
	const entries = [...files.map((file) => ({ name: file.path, bytes: file.bytes })), { name: "inventory.json", bytes: new TextEncoder().encode(`${JSON.stringify(inventory, null, 2)}\n`) }];
	return { name: `${run.stem}.zip`, type: "application/zip", bytes: createZip(entries), entries: entries.map((entry) => entry.name).sort() };
}
