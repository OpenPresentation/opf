// A library's pictures for the OPF viewer (`opf-maps:us-states`, docs/pictures.md). The viewer may load nothing from the web, so the
// server reads the file for it through the app-only tool read_picture and hands it over in pieces, as read_font_file does.
//
// The boundary: a caller names a picture, never an address. The address comes from a library the host registered, so the tool is no
// way to make the server request something else: https only, no redirect followed, at most PICTURE_LIMIT bytes in PICTURE_TIMEOUT, and
// only bytes that are a PNG, JPEG, GIF, WebP or SVG are handed over. Edge-safe: no Node builtin. The view imports `pictureFindings`.
import type { ExpandedPictures, Finding, LibraryPicture } from "@openpresentation/opf";

/** The largest picture the server reads for the viewer: 8 MB, the most a file of the public picture store holds. */
export const PICTURE_LIMIT = 8 * 1024 * 1024;
const PICTURE_TIMEOUT = 15_000;

/** Reads the file of a library's picture from the address its library gives. It rejects when it cannot. */
export type ReadPictureFile = (url: string) => Promise<Uint8Array>;

/** The media type of a picture by its first bytes, or undefined when it is none the viewer draws. */
export function pictureType(bytes: Uint8Array): string | undefined {
	const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
	if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
	if (text(0, 3) === "\xff\xd8\xff") return "image/jpeg";
	if (/^GIF8[79]a$/.test(text(0, 6))) return "image/gif";
	if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp";
	const head = new TextDecoder().decode(bytes.subarray(0, 4096)).replace(/^\uFEFF/, "");
	return /^\s*<(?:\?xml|!--|!doctype svg|svg)[\s>-]/i.test(head) && /<svg[\s>]/i.test(head) ? "image/svg+xml" : undefined;
}

const tooLarge = () => new Error(`it is larger than ${PICTURE_LIMIT / 1024 / 1024} MB.`);

/** The default reader: the runtime's `fetch`. A Worker may pass one that reads its own storage or cache (`deckApp.readPicture`). */
export async function fetchPicture(url: string, fetcher: typeof fetch = fetch): Promise<Uint8Array> {
	const response = await fetcher(url, { redirect: "manual", headers: { accept: "image/*" }, signal: AbortSignal.timeout(PICTURE_TIMEOUT) });
	if (response.status !== 200 || !response.body) {
		await response.body?.cancel().catch(() => {});
		throw new Error(`its address answered ${response.status}.`);
	}
	const pieces: Uint8Array[] = [];
	let size = 0;
	const reader = response.body.getReader();
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.length;
		if (size > PICTURE_LIMIT) {
			await reader.cancel().catch(() => {});
			throw tooLarge();
		}
		pieces.push(value);
	}
	const whole = new Uint8Array(size);
	let at = 0;
	for (const piece of pieces) {
		whole.set(piece, at);
		at += piece.length;
	}
	return whole;
}

/** The bytes of a data URI, base64 or percent-encoded. */
function dataBytes(uri: string): Uint8Array {
	const comma = uri.indexOf(",");
	const body = decodeURIComponent(uri.slice(comma + 1));
	return /;base64$/i.test(uri.slice(0, comma)) ? Uint8Array.from(atob(body), (character) => character.charCodeAt(0)) : new TextEncoder().encode(body);
}

/** The bytes and the type of a library's picture: from its data URI, or read from its https address. */
export async function pictureFile({ src }: Pick<LibraryPicture, "src">, read: ReadPictureFile): Promise<{ bytes: Uint8Array; mediaType: string }> {
	let bytes: Uint8Array;
	if (/^data:/i.test(src)) bytes = dataBytes(src);
	else if (URL.canParse(src) && new URL(src).protocol === "https:") bytes = await read(src);
	else throw new Error("its library gives no https address.");
	if (bytes.length > PICTURE_LIMIT) throw tooLarge();
	const mediaType = pictureType(bytes);
	if (!mediaType) throw new Error("its file is no PNG, JPEG, GIF, WebP or SVG picture.");
	return { bytes, mediaType };
}

/** The findings of the names no library could give a picture for, with the rule ids and paths the CLI's `validate` reports. */
export function pictureFindings(missing: ExpandedPictures<unknown>["missing"]): Finding[] {
	return missing.map(({ path, code, message, suggestions }) => ({
		ruleId: `render/${code}`,
		severity: "warning",
		category: "render",
		path,
		scope: "document",
		message: `${message}${suggestions?.length ? ` Did you mean ${suggestions.slice(0, 3).join(", ")}?` : ""}`,
		help: code === "picture-unknown" ? "The slide draws the unavailable-image placeholder. Correct the name, or write the picture's address." : "The slide draws the unavailable-image placeholder until the picture can be read.",
	}) as Finding);
}
