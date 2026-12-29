// The pictures of an export: how a picture that was read reaches the renderer and the PowerPoint writer, and what is said about one that
// was not. Where the bytes come from is the host's: files and the network (../node/assets.ts) or the caller's function (./memory.ts).
import { pictureSizesFrom } from "../image-aspect.js";
import { toBase64 } from "./bytes.js";
import type { Reporter } from "./reporter.js";

export const PICTURE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml" };
/** The largest picture read. */
export const MAX_PICTURE_BYTES = 32 * 1024 * 1024;

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) => signature.every((value, index) => bytes[offset + index] === value);
export function looksLike(type: string, bytes: Uint8Array) {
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
export type Outcome = { image: ResolvedImage } | { skipped: true } | { problem: "blocked" | "missing"; reason: string };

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

/** A source as a message shows it. */
export const shown = (source: string) => (source.length > 80 ? `${source.slice(0, 77)}...` : source);

/** What a downloaded file is, by its bytes: a server's media type is not trusted, and a page (a sign-in, an error) is not a picture. */
export const pictureOf = (bytes: Uint8Array): Outcome => {
	const mediaType = Object.values(PICTURE_TYPES).find((type) => looksLike(type, bytes));
	return mediaType && !/^\s*(?:<!doctype html|<html\b)/i.test(new TextDecoder().decode(bytes.subarray(0, 512))) ? { image: { bytes, mediaType } } : { problem: "blocked", reason: "the address does not lead to a PNG, JPEG, GIF, WebP or SVG picture." };
};

/** What the exporters ask about pictures. */
export type PictureReader = ReturnType<typeof pictureReader>;
/** A host's resolver: the reader, and what the host reads before anything is drawn. */
export interface ImageResolver extends PictureReader {
	/** Read the pictures that need waiting for (`web`: https addresses; `files`: paths), so the reader's synchronous calls have them. */
	prefetch(web: readonly string[], options?: { offline?: boolean; files?: readonly string[]; [test: string]: unknown }): Promise<void>;
	/** A clip's, caption's or 3D model's file, or null when the host reads none. */
	clip(source: string, options?: { offline?: boolean; what?: string; [test: string]: unknown }): Promise<Uint8Array | null>;
}

/** The reader over `load`, which gives a source's outcome without waiting; `cache` holds the outcomes, `prefetch`'s among them. */
export function pictureReader({ load, cache, reporter, passDirectory }: { load: (source: string) => Outcome; cache: Map<string, Outcome>; reporter: Reporter; passDirectory: string }) {
	const sizes = new Map<string, { width: number; height: number; svg?: boolean } | undefined>();
	function read(source: string): Outcome {
		let outcome = cache.get(source);
		if (!outcome) {
			outcome = load(source);
			cache.set(source, outcome);
		}
		return outcome;
	}
	const sizeOf = pictureSizesFrom((source) => {
		const outcome = read(source);
		return "image" in outcome ? { data: outcome.image.bytes, mediaType: outcome.image.mediaType } : null;
	});
	return {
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
		/** LH-14: the text of an icon's SVG file (`ensureIcons`'s `readSource`), or undefined for any other source. */
		icon: async (source: string): Promise<string | undefined> => {
			const outcome = read(source);
			return "image" in outcome && outcome.image.mediaType === "image/svg+xml" ? new TextDecoder("utf-8", { ignoreBOM: true }).decode(outcome.image.bytes) : undefined;
		},
		/** opf-render: a data URI string, or null for the placeholder (a missing file is reported by the renderer as unresolved-asset). */
		forSvg: (source: string | undefined, context: { path: string }): string | null => {
			if (!source) return null;
			const outcome = read(source);
			if ("image" in outcome) return `data:${outcome.image.mediaType};base64,${toBase64(outcome.image.bytes)}`;
			if ("problem" in outcome && outcome.problem === "blocked") reporter.add("cli", { code: "asset-blocked", path: context.path, message: `Image "${shown(source)}" was not read: ${outcome.reason}` });
			return null;
		},
		/** LH-145: the same data URI as `forSvg` for `measurePictures`, without reporting a file that cannot be read (the draw does). */
		forMeasure: (source: string | undefined): string | null => {
			if (!source) return null;
			const outcome = read(source);
			return "image" in outcome ? `data:${outcome.image.mediaType};base64,${toBase64(outcome.image.bytes)}` : null;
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
