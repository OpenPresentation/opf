// Local images for render and export. A deck's relative image paths resolve against the deck's folder (or
// --asset-dir; the assetDir option of convert, which defaults to the input file's folder and has none for a deck object). Nothing outside that folder is read, and only image files are accepted, so a deck
// cannot pull another file on the machine into an output. Pictures at https addresses are downloaded by `prefetch` (opf#1865, ./remote-assets.ts) before anything is drawn. Data URIs need no resolver and are used as they are.
import { readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pictureSizesFrom } from "../image-aspect.js";
import { localAssetSources } from "../stats.js";
import { fetchRemote, REMOTE_LIMITS, RemoteAssetError, type RemoteOptions } from "./remote-assets.js";
import type { Reporter } from "./reporter.js";

const MEDIA: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml" };
const MAX_BYTES = 32 * 1024 * 1024;

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) => signature.every((value, index) => bytes[offset + index] === value);
function looksLike(type: string, bytes: Uint8Array) {
	switch (type) {
		case "image/png":
			return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47]);
		case "image/jpeg":
			return startsWith(bytes, [0xff, 0xd8, 0xff]);
		case "image/gif":
			return startsWith(bytes, [0x47, 0x49, 0x46, 0x38]);
		case "image/webp":
			return startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8);
		default:
			return /<svg[\s>]/i.test(new TextDecoder().decode(bytes.subarray(0, 4096)));
	}
}

export interface ResolvedImage {
	bytes: Uint8Array;
	mediaType: string;
}
type Outcome = { image: ResolvedImage } | { skipped: true } | { problem: "blocked" | "missing"; reason: string };

/** Raised by the PPTX resolver for a local image that cannot be read: opf-pptx would otherwise read the path itself, outside the asset directory. */
export class AssetError extends Error {
	readonly code = "asset-unresolved";
	constructor(
		message: string,
		readonly details: { path: string },
	) {
		super(message);
	}
}

/**
 * Whether `file` names a network share (or a device) other than the one `base` is on. Windows contacts the server as soon as such a path is
 * looked up, so it is refused before that. Never the case on other systems, where the root of every path is `/`.
 */
export function isForeignShare(base: string, file: string, paths: Pick<typeof path, "parse"> = path) {
	const root = paths.parse(file).root;
	return /^[\\/]{2}/.test(root) && root.toLowerCase() !== paths.parse(base).root.toLowerCase();
}

export function createImageResolver(root: string | undefined, reporter: Reporter, passDirectory = "pass --asset-dir") {
	const base = root === undefined ? undefined : realpathSync(root);
	const cache = new Map<string, Outcome>();
	const sizes = new Map<string, { width: number; height: number; svg?: boolean } | undefined>();
	const shown = (source: string) => (source.length > 80 ? `${source.slice(0, 77)}...` : source);
	function load(source: string): Outcome {
		// Schemes (https:, data:, asset:) are never read here: `prefetch` has the pictures at https addresses, the engines handle the rest.
		if (/^[a-z][a-z0-9+.-]*:/i.test(source) && !/^file:/i.test(source) && !/^[a-z]:[\\/]/i.test(source)) return { skipped: true };
		if (base === undefined) return { problem: "blocked", reason: "no asset directory was given, so no local file is read." };
		let file: string;
		try {
			file = /^file:/i.test(source) ? fileURLToPath(source) : path.resolve(base, source);
		} catch {
			return { problem: "blocked", reason: "the path is not valid." };
		}
		if (isForeignShare(base, file)) return { problem: "blocked", reason: `it is outside the asset directory ${base}.` };
		let real: string;
		try {
			real = realpathSync(file);
		} catch {
			return { problem: "missing", reason: `no such file under ${base}.` };
		}
		const relative = path.relative(base, real);
		if (relative.startsWith("..") || path.isAbsolute(relative)) return { problem: "blocked", reason: `it is outside the asset directory ${base}.` };
		const mediaType = MEDIA[path.extname(real).toLowerCase()];
		if (!mediaType) return { problem: "blocked", reason: "only .png, .jpg, .jpeg, .gif, .webp and .svg files are read." };
		const info = statSync(real);
		if (!info.isFile() || info.size > MAX_BYTES) return { problem: "blocked", reason: `it is not a regular file under ${MAX_BYTES / 1024 / 1024} MB.` };
		const bytes = new Uint8Array(readFileSync(real));
		if (!looksLike(mediaType, bytes)) return { problem: "blocked", reason: `the content is not a ${mediaType} image.` };
		return { image: { bytes, mediaType } };
	}
	function read(source: string): Outcome {
		let outcome = cache.get(source);
		if (!outcome) {
			outcome = load(source);
			cache.set(source, outcome);
		}
		return outcome;
	}
	/** What a downloaded file is, by its bytes: a server's media type is not trusted, and a page (a sign-in, an error) is not a picture. */
	const pictureOf = (bytes: Uint8Array): Outcome => {
		const mediaType = Object.values(MEDIA).find((type) => looksLike(type, bytes));
		return mediaType && !/^\s*(?:<!doctype html|<html\b)/i.test(new TextDecoder().decode(bytes.subarray(0, 512))) ? { image: { bytes, mediaType } } : { problem: "blocked", reason: "the address does not lead to a PNG, JPEG, GIF, WebP or SVG picture." };
	};
	const sizeOf = pictureSizesFrom((source) => {
		const outcome = read(source);
		return "image" in outcome ? { data: outcome.image.bytes, mediaType: outcome.image.mediaType } : null;
	});
	return {
		/**
		 * opf#1865: download the pictures at web addresses, so the synchronous resolvers below have them. An address that cannot be used is
		 * kept with its reason and reported where the picture is drawn. `offline` downloads nothing and says so.
		 */
		prefetch: async (sources: readonly string[], { offline = false, signal, remote = {} }: { offline?: boolean; signal?: AbortSignal; remote?: Partial<RemoteOptions> } = {}): Promise<void> => {
			const wanted = sources.filter((source) => !cache.has(source));
			if (offline) {
				for (const source of wanted) cache.set(source, { problem: "blocked", reason: "this export is offline, so nothing is downloaded." });
				return;
			}
			const time = AbortSignal.timeout(REMOTE_LIMITS.seconds * 1000), stop = signal ? AbortSignal.any([signal, time]) : time;
			let next = 0, total = 0;
			const worker = async () => {
				while (next < wanted.length) {
					const source = wanted[next++]!;
					try {
						if (total >= REMOTE_LIMITS.total) throw new RemoteAssetError("the files of this deck are too large together.");
						const file = await fetchRemote(source, { maxBytes: MAX_BYTES, ...remote, signal: stop });
						total += file.bytes.length;
						cache.set(source, pictureOf(file.bytes));
					} catch (error) {
						signal?.throwIfAborted();
						cache.set(source, { problem: "blocked", reason: error instanceof RemoteAssetError ? error.message : "the download took too long." });
					}
				}
			};
			await Promise.all(Array.from({ length: Math.min(REMOTE_LIMITS.parallel, wanted.length) }, worker));
		},
		/** opf#1865: a clip's file for PowerPoint, from beside the deck or a web address, under the same rules as the pictures. */
		clip: async (source: string, { offline = false, signal, remote = {} }: { offline?: boolean; signal?: AbortSignal; remote?: Partial<RemoteOptions> } = {}): Promise<Uint8Array | null> => {
			if (/^https:/i.test(source)) {
				if (offline) return null;
				const time = AbortSignal.timeout(REMOTE_LIMITS.seconds * 1000);
				return (await fetchRemote(source, { maxBytes: REMOTE_LIMITS.video, ...remote, signal: signal ? AbortSignal.any([signal, time]) : time })).bytes;
			}
			if (/^[a-z][a-z0-9+.-]*:/i.test(source) || base === undefined) return null;
			let real: string;
			try {
				real = realpathSync(path.resolve(base, source));
			} catch {
				throw new AssetError(`The clip "${shown(source)}" was not found under ${base}.`, { path: source });
			}
			const relative = path.relative(base, real), info = statSync(real);
			if (relative.startsWith("..") || path.isAbsolute(relative)) throw new AssetError(`The clip "${shown(source)}" is outside the asset directory ${base}.`, { path: source });
			if (!info.isFile() || info.size > REMOTE_LIMITS.video) throw new AssetError(`The clip "${shown(source)}" is larger than ${REMOTE_LIMITS.video / 1024 / 1024} MB.`, { path: source });
			return new Uint8Array(readFileSync(real));
		},
		/** The reason a local source cannot be read (`missing`: no such file; `blocked`: outside the folder, not an image, too large), or undefined when it can, or is not a local file. */
		check: (source: string): { problem: "blocked" | "missing"; reason: string } | undefined => {
			const outcome = read(source);
			return "problem" in outcome ? outcome : undefined;
		},
		/** opf#1865: a picture that was read, as a file of an offline package. */
		picture: (source: string): ResolvedImage | undefined => {
			const outcome = read(source);
			return "image" in outcome ? outcome.image : undefined;
		},
		/** opf-render: a data URI string, or null for the placeholder (a missing file is reported by the renderer as unresolved-asset). */
		forSvg: (source: string | undefined, context: { path: string }): string | null => {
			if (!source) return null;
			const outcome = read(source);
			if ("image" in outcome) return `data:${outcome.image.mediaType};base64,${Buffer.from(outcome.image.bytes).toString("base64")}`;
			if ("problem" in outcome && outcome.problem === "blocked") reporter.add("cli", { code: "asset-blocked", path: context.path, message: `Image "${shown(source)}" was not read: ${outcome.reason}` });
			return null;
		},
		/** LH-145: the same data URI as `forSvg` for `measurePictures`, without reporting a file that cannot be read (the draw does). */
		forMeasure: (source: string | undefined): string | null => {
			if (!source) return null;
			const outcome = read(source);
			return "image" in outcome ? `data:${outcome.image.mediaType};base64,${Buffer.from(outcome.image.bytes).toString("base64")}` : null;
		},
		/** opf#1777: the pixel size of a picture that was read, for `pictureSizes`: the same number for the preview and the PowerPoint file. */
		size: (source: string): { width: number; height: number; svg?: boolean } | undefined => {
			if (!sizes.has(source)) sizes.set(source, sizeOf(source));
			return sizes.get(source);
		},
		/** opf-pptx: bytes and media type; null for URLs and references it handles itself. An unreadable local file throws asset-unresolved: opf-pptx before 0.24.1 stops the export, 0.24.1 and later leave the image out with a warning. */
		forPptx: (source: string, context: { path: string }) => {
			const outcome = read(source);
			if ("image" in outcome) return { data: outcome.image.bytes, mediaType: outcome.image.mediaType };
			if ("skipped" in outcome) return null;
			throw new AssetError(`Image "${shown(source)}" was not read: ${outcome.reason} Fix the path, embed the image as a data URI, or ${passDirectory}.`, { path: context.path });
		},
	};
}

/** A local image reference that `convert` could not read. */
export interface AssetProblem {
	/** The JSON Pointer of the first place the deck spells the source (the registry entry for an `asset:` reference). */
	path: string;
	source: string;
	problem: "blocked" | "missing";
	reason: string;
}

function pointerToString(value: unknown, source: string, pointer = ""): string | undefined {
	if (value === source) return pointer;
	if (value === null || typeof value !== "object") return undefined;
	for (const [key, child] of Object.entries(value)) {
		const found = pointerToString(child, source, `${pointer}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`);
		if (found !== undefined) return found;
	}
	return undefined;
}

/**
 * The deck's local image sources that do not resolve under `root`, by the rules `convert` reads them with (relative to the folder,
 * nothing outside it, only image files). `root` must be an existing folder. Reads files, so it lives here and not in core `validate`.
 */
export function localAssetProblems(deck: unknown, root: string): AssetProblem[] {
	const resolver = createImageResolver(root, { add() {} } as unknown as Reporter);
	const problems: AssetProblem[] = [];
	for (const source of localAssetSources(deck)) {
		const found = resolver.check(source);
		if (found) problems.push({ path: pointerToString(deck, source) ?? "", source, ...found });
	}
	return problems;
}

/**
 * RR-105: `ensureIcons`'s `readSource` for the icons a deck names as SVG files: read as `convert` reads its images (relative to `root`,
 * nothing outside it, only image files; nothing is fetched), so `validate` and `convert` see the same icons. A source that cannot be read
 * stays unloaded. `resolver` reuses an image resolver a caller already has.
 */
export function iconSourceReader(root: string | undefined, resolver: Pick<ReturnType<typeof createImageResolver>, "forMeasure"> = createImageResolver(root, { add() {} } as unknown as Reporter)) {
	return async (source: string): Promise<string | undefined> => {
		const uri = resolver.forMeasure(source);
		return uri?.startsWith("data:image/svg+xml;base64,") ? Buffer.from(uri.slice(26), "base64").toString("utf8") : undefined;
	};
}
