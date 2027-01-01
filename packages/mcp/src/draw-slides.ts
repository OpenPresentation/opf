// draw_slides: pictures of a deck's slides for the model that wrote it. The server draws nothing itself: the host hands in the drawing
// (options.drawSlides), as it does the picture search. The pictures go back in the answer; nothing is stored and no address is made.
// Edge-safe: no Node builtin.
import type { Finding } from "@openpresentation/opf";

/** The most slides one call draws: a picture costs the model about as much as a page of text. */
export const DRAW_SLIDES_MAX = 4;
/** The most bytes of pictures one answer carries. Above it the slides are drawn smaller once, then the last ones are left out. */
export const DRAW_BYTES_MAX = 1_500_000;
/** The pixel scales: 960 x 540 and 1600 x 900 for a widescreen slide. The second is for small text. */
export const DRAW_SCALES = { normal: 0.75, large: 1.25 } as const;
const SMALL_SCALE = 0.5;

export interface DrawSlidesRequest {
	/** The deck, checked: valid OPF. */
	deck: Record<string, unknown>;
	/** The slides to draw, from 1, each a slide of the deck; at most four. */
	slides: number[];
	/** The pixel scale: at 1 a widescreen slide is 1280 x 720 pixels. */
	scale: number;
}
export interface DrawnSlide {
	/** The slide, from 1. */
	slide: number;
	width: number;
	height: number;
	png: Uint8Array;
}
/** Draws slides as the renderer does: `convert(deck, { format: "png", paginate: false, ... })` of core. Throws `SlideDrawError` to say why not. */
export type DrawSlides = (request: DrawSlidesRequest) => Promise<{ slides: DrawnSlide[]; findings?: readonly Finding[] }>;

/** A reason the host gives for not drawing, such as a limit: the caller sees its message and code. Any other error is reported as `draw-failed`. */
export class SlideDrawError extends Error {
	constructor(
		message: string,
		readonly code: string,
	) {
		super(message);
	}
}

/** Draws within DRAW_BYTES_MAX: again at a smaller scale when the pictures are too heavy, then without the last ones. */
export async function drawWithin(draw: DrawSlides, request: DrawSlidesRequest): Promise<{ slides: DrawnSlide[]; findings: readonly Finding[]; smaller: boolean; left: number[] }> {
	const weight = (slides: readonly DrawnSlide[]) => slides.reduce((sum, slide) => sum + slide.png.length, 0);
	let drawn = await draw(request);
	const smaller = weight(drawn.slides) > DRAW_BYTES_MAX;
	if (smaller) drawn = await draw({ ...request, scale: SMALL_SCALE });
	const slides = [...drawn.slides];
	while (slides.length > 1 && weight(slides) > DRAW_BYTES_MAX) slides.pop();
	return { slides, findings: drawn.findings ?? [], smaller, left: drawn.slides.slice(slides.length).map((slide) => slide.slide) };
}
