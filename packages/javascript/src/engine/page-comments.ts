// The deck's review comments as notes on the pages of a PDF, and what an export says of the comments it leaves out.
import { locateComments } from "../comments.js";
import type { Diagnostic, Drawing } from "./peers.js";

const OUTPUT: Record<string, string> = { pdf: "PDF", png: "pictures", svg: "pictures", html: "web page", mp4: "video", odp: "LibreOffice file" };

/** What an export says of the comments it leaves out, or undefined for a deck without any. `count` counts them when only some are left out. */
export function omittedComments(presentation: unknown, format: string, count = locateComments(presentation).length): Diagnostic | undefined {
	if (!count) return undefined;
	const where = OUTPUT[format] ?? "output", one = count === 1;
	const asked = format === "pdf" ? ` Export with comments turned on to include ${one ? "it" : "them"}.` : "";
	return { code: "comments-omitted", path: "comments", count, message: `${one ? "1 comment of the deck is" : `${count} comments of the deck are`} not in the ${where}.${asked}` };
}

interface Box { x: number; y: number; width: number; height: number }
interface Drawn { width: number; height: number; items: { path?: string; box?: Box; frameBox?: Box }[] }
/** The side of a note's marker on a slide 720 units high, as the renderer draws it, and its distance from what it is about. */
const MARKER = 30, AWAY = 8;
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/**
 * Where the marker of a comment about `target` stands: in the free space beside its first line, left or right, else above it, so that it
 * covers nothing. A comment about the slide stands in an upper corner. Where every place is taken, it is the one that covers least.
 */
function markerPlace({ width, height, items }: Drawn, target: Box | undefined): { x: number; y: number } {
	const unit = Math.min(width, height) / 720, side = MARKER * unit, away = AWAY * unit;
	const places = target
		? [[target.x - side - away, target.y], [target.x + target.width + away, target.y], [target.x + target.width - side, target.y - side - away], [target.x, target.y - side - away]]
		: [[width - side - 2 * away, 2 * away], [2 * away, 2 * away]];
	const boxes = items.flatMap((item) => item.frameBox ?? item.box ?? []);
	let best: { x: number; y: number; covered: number } | undefined;
	for (const [x, y] of places as [number, number][]) {
		if (x < 0 || y < 0 || x + side > width || y + side > height) continue;
		const covered = boxes.reduce((sum, box) => sum + overlap({ x, y, width: side, height: side }, box), 0);
		if (!best || covered < best.covered - 1) best = { x, y, covered };
	}
	return best ?? { x: Math.max(0, target?.x ?? 0), y: Math.max(0, target?.y ?? 0) };
}

/**
 * The comments of each page of a PDF, with the places of their markers, in the renderer's form. `pages` are the slides written, by number.
 * A comment about the whole deck goes on the first page.
 */
export function pageComments(presentation: unknown, pages: readonly number[], renderer: Drawing, options: Record<string, unknown>): { comments: unknown[][]; left: number } {
	const comments: unknown[][] = pages.map(() => []), located = locateComments(presentation).map((entry) => ({ ...entry, page: entry.slideIndex === undefined ? 0 : pages.indexOf(entry.slideIndex + 1) }));
	const drawn = [...new Set(located.flatMap(({ page }) => (page < 0 ? [] : [pages[page]! - 1])))];
	const resolved = drawn.length ? (renderer.render.module.resolvePresentation?.(presentation, options, { slides: drawn }) as { slides: ({ geometry: Drawn } | undefined)[] } | undefined) : undefined;
	let left = 0;
	for (const { comment, about, pointer, page } of located) {
		if (page < 0) { left++; continue; }
		const path = about === "block" && pointer ? pointer.slice(1).replaceAll("/", ".") : undefined, geometry = resolved?.slides[pages[page]! - 1]?.geometry;
		const boxes = path === undefined || !geometry ? [] : geometry.items.flatMap((item) => (item.box && (item.path === path || item.path?.startsWith(`${path}.`)) ? [item.frameBox ?? item.box] : []));
		const x = Math.min(...boxes.map((box) => box.x)), y = Math.min(...boxes.map((box) => box.y));
		const target = boxes.length ? { x, y, width: Math.max(...boxes.map((box) => box.x + box.width)) - x, height: Math.max(...boxes.map((box) => box.y + box.height)) - y } : undefined;
		const { author, text, created, resolved: done, replies } = comment;
		comments[page]?.push({ ...(geometry ? markerPlace(geometry, target) : { x: 0, y: 0 }), author, text, created, resolved: done, replies: replies?.map((reply) => ({ author: reply.author, text: reply.text, created: reply.created })) });
	}
	return { comments, left };
}
