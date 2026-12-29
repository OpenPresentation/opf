// The slide tools whose decks are text, and their file names. What reads and writes them (./slide-tools.ts) loads with the first such deck.

/** The slide tools whose decks are text: Marp and Slidev (Markdown), reveal.js (a web page). */
export type SlideToolFormat = "marp" | "slidev" | "reveal";
export const SLIDE_TOOLS: readonly SlideToolFormat[] = ["marp", "slidev", "reveal"];
export const isSlideTool = (format: string): format is SlideToolFormat => (SLIDE_TOOLS as readonly string[]).includes(format);
/** The media type of a deck of a slide tool. */
export const slideToolMedia = (format: SlideToolFormat): string => (format === "reveal" ? "text/html" : "text/markdown");

/** The slide tool a file name stands for: `.marp.md`, `.slidev.md`, `.reveal.html`. */
export function slideToolOf(file: string): SlideToolFormat | undefined {
	const [, tool, extension] = /\.(marp|slidev|reveal)\.(md|html?)$/i.exec(file) ?? [];
	const format = tool?.toLowerCase();
	return format !== undefined && (format === "reveal") === (extension?.toLowerCase() !== "md") ? (format as SlideToolFormat) : undefined;
}

/** Whether a plain name can hold a deck of this tool: `slides.md` for Marp and Slidev, `index.html` for reveal.js. */
export const fitsSlideTool = (file: string, format: SlideToolFormat): boolean => (format === "reveal" ? /\.html?$/i : /\.md$/i).test(file);

/** Whether a Markdown text is a Marp deck: its front matter says `marp: true`. */
export const isMarpText = (text: string): boolean => /^\uFEFF?---[ \t]*\r?\n(?:(?!---[ \t]*\r?$).*\r?\n)*?marp:[ \t]*true[ \t]*\r?$/m.test(text) && /^\uFEFF?---/.test(text);
