// `search_pictures`: finds a picture for a slide by words. The server holds no pictures: the host hands in the search (an index of its
// own, or the public one of opf.gallery through `galleryPictureSearch`). Edge-safe: no Node builtin.
import { z } from "zod";

/** What a caller of `search_pictures` asks for. */
export interface PictureQuery {
	query: string;
	/** Only this kind: `photos`, `graphics`, `maps`, ... The search says which it has. */
	gallery?: string;
	/** Only this library, such as `opf-maps`. */
	library?: string;
	shape?: "wide" | "tall" | "square";
	/** `one` for pictures in a single color, `many` for the others. */
	colors?: "one" | "many";
	limit: number;
}

const httpsUrl = z.string().max(2048).regex(/^https:\/\//);
const pictureSchema = z.object({
	name: z.string().max(300).regex(/^[a-z0-9][a-z0-9-]*:[^\s:]+$/),
	title: z.string().max(500),
	library: z.string().max(200),
	gallery: z.string().max(100),
	shape: z.string().max(20).optional(),
	colors: z.string().max(20).optional(),
	license: z.string().max(200),
	licenseUrl: httpsUrl.optional(),
	use: z.string().max(500).optional(),
	author: z.string().max(500).optional(),
	file: httpsUrl,
	page: httpsUrl.optional(),
});

/** A picture the search found: its name (`library:picture`), its file and what its license asks for. */
export type FoundPicture = z.infer<typeof pictureSchema>;

export interface PictureSearchResult {
	/** All matches, also the ones left out by `limit`. */
	total: number;
	pictures: FoundPicture[];
}

/** The search behind `search_pictures`. To refuse a filter it does not know, it throws a `PictureSearchError`. */
export type SearchPictures = (query: PictureQuery) => Promise<PictureSearchResult> | PictureSearchResult;

/** A filter the search does not have. Its message reaches the caller; that of any other error does not. */
export class PictureSearchError extends Error {}

const TIMEOUT = 10_000;
const answerSchema = z.object({ total: z.number().int().min(0), pictures: z.array(z.unknown()) });
const refusalSchema = z.object({ error: z.literal("unknown_value"), message: z.string().max(200), available: z.array(z.string().max(100)).max(200) });

/** The public search of opf.gallery (`GET /api/pictures`), or of a gallery hosted elsewhere. It sends the query and nothing else. */
export function galleryPictureSearch(endpoint: string | URL = "https://opf.gallery/api/pictures", fetcher: typeof fetch = (input, init) => fetch(input, init)): SearchPictures {
	return async ({ query, gallery, library, shape, colors, limit }) => {
		const url = new URL(endpoint);
		for (const [key, value] of Object.entries({ q: query, gallery, library, shape, colors, limit })) if (value !== undefined) url.searchParams.set(key, String(value));
		const response = await fetcher(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT) });
		if (response.status === 400) {
			const refusal = refusalSchema.safeParse(await response.json().catch(() => undefined));
			if (refusal.success) throw new PictureSearchError(`${refusal.data.message} Use one of: ${refusal.data.available.join(", ")}.`);
		}
		if (!response.ok) {
			await response.body?.cancel().catch(() => {});
			throw new Error(`The picture search answered ${response.status}.`);
		}
		return checkedPictures(await response.json());
	};
}

/** The answer of a search with only the fields the tool passes on. An entry without a usable name, license or https file is left out. */
export function checkedPictures(answer: unknown): PictureSearchResult {
	const { total, pictures } = answerSchema.parse(answer);
	return { total, pictures: pictures.flatMap((entry) => pictureSchema.safeParse(entry).data ?? []) };
}
