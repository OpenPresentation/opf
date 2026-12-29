/** The largest deck (its JSON in bytes) that goes in a link: 200,000. */
export declare const MAX_LINK_BYTES: number;
/** A link to `url` that carries the deck after `#`, where no server sees it, or `null` when the deck is too large for one. `params` go after it in the fragment. */
export declare function createDeckLink(presentation: unknown, url: string | URL, options?: { params?: Record<string, string>; maxBytes?: number }): Promise<string | null>;
/** Whether a link, or a page's `location.hash`, carries a deck. */
export declare function hasDeckLink(link: string | URL): boolean;
/** The deck in a link or in a page's `location.hash`, with the fragment's other parameters, or `null` when it carries none. Throws `invalid-link` or `link-too-large`. The deck is not checked here: open it in a session like any file. */
export declare function readDeckLink(link: string | URL, options?: { maxBytes?: number }): Promise<{ presentation: Record<string, unknown>; params: Record<string, string> } | null>;
