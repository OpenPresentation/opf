// The pictures of libraries a deck names ("opf-maps:us-states") in the view. The view cannot fetch, so each library the server offers is
// registered here as a loader that asks the server's app-only tool read_picture for the pictures a deck names, by name only. A picture
// that was read is kept as a data URI, so the slides, the PNG and PDF exports (through `resolve`) and the PowerPoint export (through the
// catalog, with its description and credit) all draw it. One that cannot be read keeps the placeholder, and `load` says why.
import { type ExpandedPictures, type LibraryPicture, type PictureLibraryRequest, expandPictures } from "@openpresentation/opf";

/** A picture as read_picture gives it, whole: its data URI and what its library says of it. */
export interface ServerPicture extends LibraryPicture {
	license?: string;
}
/** Why the server gave no picture; `unknown` when no library has it, so asking again is no use. */
export class PictureError extends Error {
	constructor(message: string, readonly unknown = false, readonly suggestions: readonly string[] = []) {
		super(message);
	}
}
/** Reads one picture by its name, or rejects (a PictureError when the server says why). */
export type ReadPicture = (name: string) => Promise<ServerPicture>;
type Missing = ExpandedPictures<unknown>["missing"];

/** How many pictures are read at once: a host relays each call through the conversation. */
const AT_ONCE = 4;
/** A picture that could not be read is asked for again after this long, not on every edit. */
const RETRY = 30_000;

export function serverPictures(read: ReadPicture, now: () => number = Date.now) {
	const kept = new Map<string, ServerPicture>();
	const failed = new Map<string, { error: PictureError; at: number }>();
	const reading = new Map<string, Promise<void>>();
	const waiting: (() => void)[] = [];
	let free = AT_ONCE;

	const readOne = async (name: string) => {
		if (free > 0) free -= 1;
		else await new Promise<void>((resolve) => waiting.push(resolve));
		try {
			kept.set(name, await read(name));
			failed.delete(name);
		} catch (error) {
			failed.set(name, { error: error instanceof PictureError ? error : new PictureError(error instanceof Error ? error.message : String(error)), at: now() });
		} finally {
			const next = waiting.shift();
			if (next) next();
			else free += 1;
		}
	};
	const ensure = (name: string): Promise<void> => {
		const failure = failed.get(name);
		if (kept.has(name) || (failure && (failure.error.unknown || now() - failure.at < RETRY))) return Promise.resolve();
		const pending = reading.get(name) ?? readOne(name).finally(() => reading.delete(name));
		reading.set(name, pending);
		return pending;
	};
	const loader = (library: string) => async ({ pictures: asked = [] }: PictureLibraryRequest = {}) => {
		await Promise.all(asked.map((picture) => ensure(`${library}:${picture}`)));
		const pictures: Record<string, LibraryPicture> = {};
		// `names` tells core what the library has: a picture that could not be read, and the server's nearest names, but no unknown one.
		const names = new Set<string>();
		let license = "";
		for (const picture of asked) {
			const found = kept.get(`${library}:${picture}`);
			const failure = failed.get(`${library}:${picture}`)?.error;
			if (found) {
				// The slides are drawn with the deck as written, so they cannot know the library's tone and focus of a background. They are
				// left out here too: the PowerPoint file then matches the slides. A deck that writes `appearance` gets it in both.
				const { license: own, appearance: _appearance, focus: _focus, ...rest } = found;
				license = own ?? license;
				pictures[picture] = rest;
			}
			if (!failure?.unknown) names.add(picture);
			for (const near of failure?.suggestions ?? []) if (near.startsWith(`${library}:`)) names.add(near.slice(library.length + 1));
		}
		return { name: library, license, pictures, names: [...names] };
	};
	const pictureLibraries: Record<string, ReturnType<typeof loader>> = {};

	return {
		/** The libraries as a catalog; `offer` fills it. */
		catalog: { source: "https://opf.gallery", pictureLibraries },
		/** The libraries the server announced (its show_deck or open_editor result names them). */
		offer(libraries: readonly string[]) {
			for (const library of libraries) pictureLibraries[library] ??= loader(library);
		},
		/** The data URI of a name, once it was read. */
		resolve: (src: string | undefined): string | undefined => (src === undefined ? undefined : kept.get(src.trim())?.src),
		/** Reads the pictures the deck names: whether the slides should redraw, and the names that have no picture. */
		async load(deck: unknown, catalogs: readonly unknown[]): Promise<{ added: boolean; missing: Missing }> {
			if (!Object.keys(pictureLibraries).length) return { added: false, missing: [] };
			const before = kept.size;
			const { missing } = await expandPictures(deck, { catalogs });
			return { added: kept.size > before, missing: missing.map((item) => ({ ...item, message: failed.get(item.reference)?.error.message ?? item.message })) };
		},
	};
}
