import type { SlideComposition } from './composition.js';
import type { RuleSlide, ValidationRule } from './rule-context.js';
import { plainText } from './rule-content.js';
import { type Backdrop, blend, colorDifference } from './rule-design.js';
import {
	DENSE_SLIDE_WORDS,
	ONE_TONE_DELTA_E,
	ONE_TONE_RUN,
	PICTURE_GROUND_SHARE,
	backgroundMonotonyRule,
	manyWordsRule,
} from './validation-rule-info.js';

/**
 * DD-27: info findings on the rhythm of a deck, read from the slide sequence: one background tone over many slides in a row, and slides
 * that carry more than a reader takes in at a glance. Measured on 200 designed decks (design defaults, Report 2): a designed deck changes
 * its ground every few slides and keeps a slide to a few dozen words. None of them changes what is drawn. Internal module. (The plan's
 * third finding, the same title box on most content slides, waits for layouts with other title positions, L3.)
 */

const visible = (slide: RuleSlide) => slide.slide.hidden !== true;

/** The layouts a hint suggests: the role layouts and the second treatments (`list-beside` and the others), which change the ground and the arrangement. */
const ROLE_LAYOUTS_HINT = 'a role layout (cover, section, statement, quote) or a second treatment (list-beside, metrics-beside, cover-split, section-picture, agenda-beside, numbers)';

// ------------------------------------------------------------------ background-monotony

/** The single color a backdrop reads as: a solid fill, the mean of a gradient's stops, a pattern's ground; undefined for a picture. */
function groundColor(backdrop: Backdrop): string | undefined {
	switch (backdrop.kind) {
		case 'solid':
			return backdrop.color;
		case 'gradient': {
			const stops = backdrop.stops.map((stop) => stop.color);
			if (!stops.length) return undefined;
			// A running mean: the k-th stop weighs 1/k against the mean of the ones before it.
			return stops.slice(1).reduce((mean, color, index) => blend(color, mean, 1 / (index + 2)), stops[0]!);
		}
		case 'pattern':
			return backdrop.colors[0];
		default:
			return undefined;
	}
}

/** True when a picture covers at least PICTURE_GROUND_SHARE of the slide: its ground is the picture, not a flat tone. */
function pictureGround(composition: SlideComposition | undefined): boolean {
	if (!composition) return false;
	const area = composition.width * composition.height;
	return composition.items.some((item) => item.image !== undefined && (item.image.box.width * item.image.box.height) / area >= PICTURE_GROUND_SHARE - 1e-6);
}

const backgroundMonotony: ValidationRule = {
	info: backgroundMonotonyRule,
	run(context) {
		let run: { slide: RuleSlide; color: string }[] = [];
		const flush = () => {
			if (run.length >= ONE_TONE_RUN) {
				const first = run[0]!, last = run.at(-1)!;
				const spread = Math.max(...run.map((entry) => colorDifference(entry.color, first.color)));
				context.report(backgroundMonotonyRule, {
					path: first.slide.path,
					slide: first.slide,
					message: `Slides ${first.slide.index + 1} to ${last.slide.index + 1} (${run.length} in a row) are drawn on one background tone (${first.color}); a change of ground marks where the story turns.`,
					help: `Give the run a slide on another ground: ${ROLE_LAYOUTS_HINT}, a picture that fills the slide, or a dark or tint variant on one of its slides (design.variant "dark1", "light2" or "surface").`,
					measured: { slides: run.length, first: first.slide.index + 1, last: last.slide.index + 1, color: first.color, deltaE: Math.round(spread * 10) / 10, maximumDeltaE: ONE_TONE_DELTA_E, minimumRun: ONE_TONE_RUN },
				});
			}
			run = [];
		};
		for (const slide of context.slides) {
			// A hidden slide is not presented: it neither counts nor breaks a run.
			if (!visible(slide)) continue;
			const color = groundColor(slide.design.backdrop);
			// A picture ground is a tone of its own: it ends a run and starts none.
			if (color === undefined || pictureGround(slide.composition)) {
				flush();
				continue;
			}
			// Measured against the run's first slide, so a slow drift of near tones does not chain into one run.
			if (run.length && colorDifference(color, run[0]!.color) > ONE_TONE_DELTA_E) flush();
			run.push({ slide, color });
		}
		flush();
	},
};

// ------------------------------------------------------------------ many-words

/** Scripts written without spaces between words: their words are counted with the platform's word segmenter. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const WORDISH = /[\p{L}\p{N}]/u;
let segmenter: Intl.Segmenter | undefined | null;

/** The words of a text as a reader counts them: runs of non-space characters with a letter or digit; an unspaced script by its segmenter. */
export function countWords(text: string): number {
	let count = 0;
	for (const token of text.split(/\s+/)) {
		if (!WORDISH.test(token)) continue;
		if (UNSPACED.test(token)) {
			if (segmenter === undefined) segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;
			if (segmenter) {
				let words = 0;
				for (const segment of segmenter.segment(token)) if (segment.isWordLike) words++;
				count += Math.max(1, words);
				continue;
			}
		}
		count++;
	}
	return count;
}

const manyWords: ValidationRule = {
	info: manyWordsRule,
	run(context) {
		for (const slide of context.slides) {
			if (!visible(slide)) continue;
			// Every text drawn on the slide (headings, body, lists, table cells, quotes, metrics, timelines, callouts); never the notes.
			const words = slide.texts.reduce((sum, text) => sum + countWords(plainText(text.value)), 0);
			if (words <= DENSE_SLIDE_WORDS) continue;
			context.report(manyWordsRule, {
				path: slide.path,
				slide,
				message: `Slide ${slide.index + 1} carries ${words} words, more than ${DENSE_SLIDE_WORDS}; an audience reads it instead of listening.`,
				help: `Keep the point on the slide and move the detail to the speaker notes, split it (opf paginate), or say it with ${ROLE_LAYOUTS_HINT}.`,
				measured: { words, maximumWords: DENSE_SLIDE_WORDS },
			});
		}
	},
};

/** In report order: background-monotony, many-words. */
export const rhythmFindingRules: ValidationRule[] = [backgroundMonotony, manyWords];
