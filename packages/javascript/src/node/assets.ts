// Local images for render and export. A deck's relative image paths resolve against the deck's folder (or
// --asset-dir; the assetDir option of convert, which defaults to the input file's folder and has none for a deck object). Nothing outside that folder is read, and only image files are accepted, so a deck
// cannot pull another file on the machine into an output. Pictures at https addresses are downloaded by `prefetch` (opf#1865, ./remote-assets.ts) before anything is drawn. Data URIs need no resolver and are used as they are.
import { readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OPFApiError } from "../api-errors.js";
import { localAssetSources } from "../stats.js";
import { fetchRemote, REMOTE_LIMITS, RemoteAssetError, type RemoteOptions } from "./remote-assets.js";
import { AssetError, type ImageResolver, MAX_PICTURE_BYTES as MAX_BYTES, type Outcome, PICTURE_TYPES as MEDIA, looksLike, pictureOf, pictureReader, shown } from "../engine/images.js";
import type { Reporter } from "../engine/reporter.js";

/** The folder a deck's relative picture paths resolve against, absolute; `invalid-option` when it is not a readable folder. */
export function assetRoot(directory: string | undefined, flags = false): string | undefined {
	if (directory === undefined) return undefined;
	const resolved = path.resolve(directory);
	try {
		if (!statSync(resolved).isDirectory()) throw new Error("not a directory");
	} catch (error) {
		throw new OPFApiError(`${flags ? "--asset-dir" : "assetDir"} ${directory} is not a readable directory (${(error as NodeJS.ErrnoException).code ?? (error as Error).message}).`, "invalid-option");
	}
	return resolved;
}

/**
 * Whether `file` names a network share (or a device) other than the one `base` is on. Windows contacts the server as soon as such a path is
 * looked up, so it is refused before that. Never the case on other systems, where the root of every path is `/`.
 */
export function isForeignShare(base: string, file: string, paths: Pick<typeof path, "parse"> = path) {
	const root = paths.parse(file).root;
	return /^[\\/]{2}/.test(root) && root.toLowerCase() !== paths.parse(base).root.toLowerCase();
}

export function createImageResolver(root: string | undefined, reporter: Reporter, passDirectory = "pass --asset-dir"): ImageResolver {
	const base = root === undefined ? undefined : realpathSync(root);
	const cache = new Map<string, Outcome>();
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
	return {
		...pictureReader({ load, cache, reporter, passDirectory }),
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
		clip: async (source: string, { offline = false, what = "clip", signal, remote = {} }: { offline?: boolean; what?: string; signal?: AbortSignal; remote?: Partial<RemoteOptions> } = {}): Promise<Uint8Array | null> => {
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
				throw new AssetError(`The ${what} "${shown(source)}" was not found under ${base}.`, { path: source });
			}
			const relative = path.relative(base, real), info = statSync(real);
			if (relative.startsWith("..") || path.isAbsolute(relative)) throw new AssetError(`The ${what} "${shown(source)}" is outside the asset directory ${base}.`, { path: source });
			if (!info.isFile() || info.size > REMOTE_LIMITS.video) throw new AssetError(`The ${what} "${shown(source)}" is larger than ${REMOTE_LIMITS.video / 1024 / 1024} MB.`, { path: source });
			return new Uint8Array(readFileSync(real));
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
