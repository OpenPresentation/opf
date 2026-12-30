import {
	CODE_NOMINAL_SIZE,
	type ComposedItem,
	LIST_NOMINAL_SIZE,
	type LayoutBox,
	PROSE_NOMINAL_SIZE,
	QUOTE_NOMINAL_SIZE,
	type SlideComposition,
	TABLE_NOMINAL_SIZE,
	layoutTable,
	minFontPx,
} from './composition.js';
import type { RuleSlide, ValidationRule } from './rule-context.js';
import { plainText, pointerOfDotted } from './rule-content.js';
import { type Rec, rec } from './rule-design.js';
import { slideAdvance, slideClips } from './playback.js';
import { mathPlaces } from './math-layout.js';
import { parseMath } from './math.js';
import { revealIssues } from './reveals.js';
import { splitWords } from './split-words.js';
import { type DesignOverride, designPrecedence as precedence, keepOperations, LEGACY_PRECEDENCE_KEYS } from './design-precedence.js';
import {
	CENTERED_BODY_CHARACTERS,
	CENTERED_BODY_LINES,
	CENTERED_NOTE_CHARACTERS,
	MONOTONY_RUN,
	SHRUNK_RATIO,
	TIGHT_GAP_INCHES,
	TIGHT_MARGIN_INCHES,
	centeredBodyRule,
	layoutMonotonyRule,
	textShrunkRule,
	wordSplitRule,
	titleSlideStyleIgnoredRule,
	tightSpacingRule,
	designPrecedenceRule,
	slideTimingRule,
	mathInvalidRule,
	revealEmptyRule,
} from './validation-rule-info.js';

/**
 * LH-19 and LH-31: info findings read from the composed geometry (fitted sizes, alignment, boxes) and from the slide sequence. None of them
 * changes what is drawn; each states a number the layout computed and the threshold it was compared with. Internal module.
 */

const round = (value: number, places = 1) => Math.round(value * 10 ** places) / 10 ** places;
/** Reference pixels per inch: the 13.33 x 7.5 in reference slide is 1280 x 720. */
const PX_PER_INCH = 96;
/** Fitted sizes and boxes are canvas pixels; dividing by this compares them with the 720 px reference slide. */
const canvasScale = (composition: SlideComposition) => Math.min(composition.width, composition.height) / 720;
const HEADINGS = new Set(['title', 'subtitle', 'tag']);
/** The bare id of a layout reference (`default:list` and `list` are the same record of the default catalog). */
const layoutId = (slide: Rec): string | undefined => (typeof slide.layout === 'string' && slide.layout ? slide.layout.slice(slide.layout.indexOf(':') + 1) : undefined);
/** Layout records whose slides open, divide or close a deck: never body slides, and they draw their headings centered on purpose. */
const FRAMING_LAYOUTS = new Set(['cover', 'section', 'closing']);

/** True when a value (a string, runs, list entries, table cells) sets an explicit run `fontSize`, which the fit honors as the author's choice. */
function setsRunSize(value: unknown, depth = 0): boolean {
	if (depth > 6 || value === null || typeof value !== 'object') return false;
	if (Array.isArray(value)) return value.some((entry) => setsRunSize(entry, depth + 1));
	const object = value as Rec;
	if (typeof object.fontSize === 'number') return true;
	return ['text', 'description', 'rows', 'columns', 'value'].some((key) => setsRunSize(object[key], depth + 1));
}

// ------------------------------------------------------------------ text-shrunk

/** The type role's starting size in reference pixels (WI-4): what composition asks for before it fits the text down. */
const ROLE_SIZE: Readonly<Record<string, number>> = { text: PROSE_NOMINAL_SIZE, list: LIST_NOMINAL_SIZE, bullets: LIST_NOMINAL_SIZE, table: TABLE_NOMINAL_SIZE, quote: QUOTE_NOMINAL_SIZE, code: CODE_NOMINAL_SIZE };

/** The fitted body size of an item, or undefined when it has none, overflows (opf/text-overflow reports that) or the layout cannot be read. */
function fittedSize(item: ComposedItem, slide: RuleSlide, document: Rec): number | undefined {
	const body = (parts: readonly { role: string; fit?: { fontSize: number; overflow: boolean } }[] | undefined) => {
		const fit = parts?.find((part) => part.role === 'body')?.fit;
		return fit && !fit.overflow ? fit.fontSize : undefined;
	};
	if (item.field === 'quote') return body(item.quoteLayout?.parts);
	if (item.field === 'code') return body(item.codeLayout?.parts);
	if (item.field === 'table') {
		try {
			const table = layoutTable(item.value, item.box, { scale: canvasScale(slide.composition!), minFontSizePx: minFontPx(item.composition), fontFamily: slide.design.fonts.body, textMeasurement: slide.measurement, path: item.path, presentation: document, ...(item.tableHighlightColumns ? { highlightColumns: item.tableHighlightColumns } : {}), ...(item.tableLook ? { look: item.tableLook } : {}) });
			if (table.overflow) return undefined;
			const sizes = table.rows.flatMap((row) => row.cells.filter((cell) => !cell.header).map((cell) => cell.fit.fontSize));
			return sizes.length ? Math.min(...sizes) : undefined;
		} catch {
			return undefined;
		}
	}
	return item.text && !item.text.overflow ? item.text.fontSize : undefined;
}

const textShrunk: ValidationRule = {
	info: textShrunkRule,
	run(context) {
		for (const slide of context.slides) {
			const composition = slide.composition;
			if (!composition) continue;
			// FR-19: a heading that requested a size (a run's fontSize, or design.title.fontSize, titleSlide.title.fontSize or subtitle.fontSize) and is drawn smaller because the slide cannot hold it.
			for (const item of composition.items) {
				const requested = item.requestedSize;
				if (!requested || !HEADINGS.has(item.field) || requested.drawn >= requested.size - 0.01) continue;
				const what = item.field === 'tag' ? 'tag' : item.field;
				context.report(textShrunkRule, {
					path: pointerOfDotted(requested.path),
					slide,
					message: `The ${what} requests ${round(requested.size, 2)} pt and is drawn at ${round(requested.drawn, 2)} pt, ${Math.round((requested.drawn / requested.size) * 100)}% of it: the slide cannot hold it at the requested size.`,
					help: 'Shorten the heading, request a smaller size, or give it more of the slide (a layout without a body region, or fewer blocks).',
					measured: { requestedPt: round(requested.size, 2), drawnPt: round(requested.drawn, 2), ratio: round(requested.drawn / requested.size, 2) },
				});
			}
			const scale = canvasScale(composition);
			let worst: { item: ComposedItem; size: number; role: number; ratio: number } | undefined;
			let count = 0;
			for (const item of composition.items) {
				const role = ROLE_SIZE[item.field];
				if (role === undefined || HEADINGS.has(item.field) || setsRunSize(item.value)) continue;
				const size = fittedSize(item, slide, context.document);
				if (size === undefined) continue;
				const ratio = size / (role * scale);
				if (ratio > SHRUNK_RATIO + 1e-6) continue;
				count++;
				if (!worst || ratio < worst.ratio) worst = { item, size, role, ratio };
			}
			if (!worst) continue;
			const sizePx = round(worst.size / scale);
			const others = count > 1 ? ` ${count - 1} more block${count === 2 ? '' : 's'} on this slide ${count === 2 ? 'is' : 'are'} also at ${SHRUNK_RATIO * 100}% of the role size or less.` : '';
			context.report(textShrunkRule, {
				path: pointerOfDotted(worst.item.path),
				slide,
				message: `The ${worst.item.field === 'list' || worst.item.field === 'bullets' ? 'list' : worst.item.field} is fitted at ${sizePx} px, ${Math.round(worst.ratio * 100)}% of its ${worst.role} px starting size (reference slide); the slide is likely too dense.${others}`,
				help: 'Split the slide (opf paginate), move detail to the speaker notes, or shorten the text so it can be drawn nearer its role size.',
				measured: { sizePx, rolePx: worst.role, ratio: round(worst.ratio, 2), minimumRatio: SHRUNK_RATIO, blocks: count },
			});
		}
	},
};

// ------------------------------------------------------------------ word-split

/** OPF 0.38.2: a word or figure cut by a line break. One finding per slide, at the first one. */
const wordSplit: ValidationRule = {
	info: wordSplitRule,
	run(context) {
		for (const slide of context.slides) {
			const found = slide.composition?.items.flatMap(splitWords) ?? [];
			const first = found[0];
			if (!first) continue;
			const more = found.length > 1 ? ` ${found.length - 1} more text${found.length === 2 ? '' : 's'} on this slide ${found.length === 2 ? 'has' : 'have'} a split word.` : '';
			context.report(wordSplitRule, {
				path: pointerOfDotted(first.path),
				slide,
				message: `'${first.word}' does not fit on a line and is split as '${first.parts[0]}' and '${first.parts[1]}'.${more}`,
				help: 'Give the block more width (fewer blocks side by side, a stacked layout), set a smaller size, or use a shorter word.',
				measured: { splits: found.length },
			});
		}
	},
};

// ------------------------------------------------------------------ title-slide-style-ignored

// OPF 0.38: design.titleSlide styles the title and subtitle of a title slide (a slide whose layout record's type is title or section); set on another slide,
// it changes nothing. Reported only for the slide's own key: on the deck, a theme or a layout record it is meant for some slides only.
const titleSlideStyleIgnored: ValidationRule = {
	info: titleSlideStyleIgnoredRule,
	run(context) {
		for (const slide of context.slides) {
			const composition = slide.composition;
			const design = rec(slide.slide.design);
			if (!composition || design.titleSlide === undefined || composition.design.titleSlide) continue;
			context.report(titleSlideStyleIgnoredRule, {
				path: `${slide.path}/design/titleSlide`,
				slide,
				message: 'design.titleSlide styles the title and subtitle of a title slide (a slide whose layout record\'s type is title or section, such as a cover, a section or a closing); this slide is none.',
				help: 'Move the keys into `design.title` and `design.subtitle` to style this slide, or remove `design.titleSlide`.',
			});
		}
	},
};


// ------------------------------------------------------------------ centered-body

/** Text of a text or list payload, for its length. */
function itemText(item: ComposedItem): string {
	const value = item.value;
	if (typeof value === 'string' || (Array.isArray(value) && item.field === 'text')) return plainText(value as string | readonly unknown[]);
	if (!Array.isArray(value)) return '';
	return value
		.map((entry) => {
			if (typeof entry === 'string' || Array.isArray(entry)) return plainText(entry as string | readonly unknown[]);
			const text = rec(entry).text, description = rec(entry).description;
			return [text, description].map((part) => (typeof part === 'string' || Array.isArray(part) ? plainText(part as string | readonly unknown[]) : '')).join(' ');
		})
		.join('\n');
}

const centeredBody: ValidationRule = {
	info: centeredBodyRule,
	run(context) {
		for (const slide of context.slides) {
			const composition = slide.composition;
			if (!composition) continue;
			const body = composition.items.filter((item) => !HEADINGS.has(item.field));
			const framing = FRAMING_LAYOUTS.has(layoutId(slide.slide) ?? '');
			// A lone text block (alone on the slide, or alone in its layout region, such as the note of the metrics record) is a statement
			// or a note: the statement, metrics, cover, section and closing records center it on purpose, so it may run one line longer.
			const lone = (item: ComposedItem) => body.length === 1 || (item.region !== undefined && body.filter((other) => other.region === item.region).length === 1);
			let worst: { item: ComposedItem; lines: number; characters: number } | undefined;
			let count = 0;
			// A list drawn as a diagram centers each entry in its own node.
			const drawn = new Set(composition.arrangements?.map((arrangement) => arrangement.path));
			for (const item of body) {
				if (drawn.has(item.path)) continue;
				if (item.alignment !== 'center' || !['text', 'list', 'bullets'].includes(item.field) || !item.text) continue;
				const lines = item.text.lines.length, characters = itemText(item).trim().length;
				// A short note wraps in a narrow cell without being running text.
				if (characters <= CENTERED_NOTE_CHARACTERS) continue;
				if (item.field === 'text' && lone(item) ? framing || lines <= CENTERED_BODY_LINES + 1 : lines <= CENTERED_BODY_LINES && characters <= CENTERED_BODY_CHARACTERS) continue;
				count++;
				if (!worst || lines > worst.lines) worst = { item, lines, characters };
			}
			if (!worst) continue;
			const { item, lines, characters } = worst;
			const others = count > 1 ? ` ${count - 1} more long centered block${count === 2 ? ' is' : 's are'} on this slide.` : '';
			context.report(centeredBodyRule, {
				path: pointerOfDotted(item.path),
				slide,
				message: `A centered ${item.field === 'text' ? 'paragraph' : 'list'} of ${lines} line${lines === 1 ? '' : 's'} (${characters} characters); every line starts at a different place, which is harder to read.${others}`,
				help: 'Align body text to the start (align "start" on the block, its group or the slide design), or shorten it to a statement of one or two lines.',
				measured: { lines, characters, maximumLines: CENTERED_BODY_LINES, maximumCharacters: CENTERED_BODY_CHARACTERS, blocks: count },
			});
		}
	},
};

// ------------------------------------------------------------------ tight-spacing

interface Spaced {
	path: string;
	box: LayoutBox;
	exempt: boolean;
}
/** The parent of a block path: `slides.0.blocks.1.blocks.2` -> `slides.0.blocks.1`. A payload field (`slides.0.blocks.1.text`) belongs to its block. */
const blockPath = (item: ComposedItem): string => {
	const parts = item.path.split('.');
	return parts.length > 2 && /^\d+$/.test(parts.at(-2) ?? '') ? parts.slice(0, -1).join('.') : item.path;
};
const parentPath = (path: string): string => path.split('.').slice(0, -2).join('.');

/** Distance between two boxes that face each other across one axis; undefined when they overlap or only meet corner to corner. */
function facingGap(a: LayoutBox, b: LayoutBox): number | undefined {
	const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
	const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
	if (across > 0 && down > 0) return undefined;
	if (across > 0) return Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height);
	if (down > 0) return Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width);
	return undefined;
}

const tightSpacing: ValidationRule = {
	info: tightSpacingRule,
	run(context) {
		for (const slide of context.slides) {
			const composition = slide.composition;
			if (!composition) continue;
			const scale = canvasScale(composition);
			const gapLimit = TIGHT_GAP_INCHES * PX_PER_INCH * scale, marginLimit = TIGHT_MARGIN_INCHES * PX_PER_INCH * scale;
			const bled = new Set((composition.regions ?? []).filter((region) => region.bleed).map((region) => region.name));
			// The visible extent: a card's frame, a picture's frame, else the cell. Headings sit in the title area, furniture in its bands.
			const spaced: Spaced[] = composition.items
				.filter((item) => !HEADINGS.has(item.field))
				.map((item) => ({ path: blockPath(item), box: item.frameBox ?? item.image?.box ?? item.box, exempt: (item.region !== undefined && bled.has(item.region)) || item.image?.placement !== undefined }));
			for (const group of composition.groups) spaced.push({ path: group.path, box: group.box, exempt: false });
			let margin: { entry: Spaced; distance: number } | undefined;
			// FR-16: a padding of 0 is a choice: a side the slide sets to 0 (the number 0 sets all four) is an edge its blocks are meant to reach,
			// and its margin is not measured. `start` and `end` follow the slide's direction.
			const padding = composition.composition.padding, rtl = composition.direction === 'rtl';
			const logical = { top: 'top', bottom: 'bottom', left: rtl ? 'end' : 'start', right: rtl ? 'start' : 'end' } as const;
			const open = (side: 'top' | 'right' | 'bottom' | 'left') => padding === 0 || (typeof padding === 'object' && padding !== null && padding[logical[side]] === 0);
			for (const entry of spaced) {
				if (entry.exempt) continue;
				const { x, y, width, height } = entry.box;
				const distance = Math.min(open('left') ? Infinity : x, open('top') ? Infinity : y, open('right') ? Infinity : composition.width - x - width, open('bottom') ? Infinity : composition.height - y - height);
				if (distance < marginLimit - 0.01 && (!margin || distance < margin.distance)) margin = { entry, distance };
			}
			let gap: { a: Spaced; b: Spaced; distance: number } | undefined;
			const siblings = new Map<string, Spaced[]>();
			for (const entry of spaced) siblings.set(parentPath(entry.path), [...(siblings.get(parentPath(entry.path)) ?? []), entry]);
			// Only a gap the author set is reported: the slide's (or its layout record's) composition.gap, or a group's own. Without one the
			// engine's default applies, 1/30 of the container's shorter side, which in a short nested group is a few pixels (a default of the
			// engine, not of the deck).
			const groupGap = new Map(composition.groups.map((group) => [group.path, group.composition.gap]));
			const authoredGap = (parent: string) => (groupGap.has(parent) ? groupGap.get(parent) : composition.composition.gap) !== undefined;
			for (const [parent, list] of siblings) {
				if (!authoredGap(parent)) continue;
				for (let i = 0; i < list.length; i++)
					for (let j = i + 1; j < list.length; j++) {
						if (list[i]!.exempt || list[j]!.exempt) continue;
						const distance = facingGap(list[i]!.box, list[j]!.box);
						if (distance !== undefined && distance < gapLimit - 0.01 && (!gap || distance < gap.distance)) gap = { a: list[i]!, b: list[j]!, distance };
					}
			}
			const inches = (px: number) => round(px / scale / PX_PER_INCH, 2);
			if (gap)
				context.report(tightSpacingRule, {
					path: pointerOfDotted(gap.b.path),
					slide,
					message: `Two blocks are ${inches(gap.distance)} in apart (${pointerOfDotted(gap.a.path)} and ${pointerOfDotted(gap.b.path)}); at least ${TIGHT_GAP_INCHES} in keeps them apart as separate ideas.`,
					help: 'Raise composition.gap, use fewer blocks or nested groups on the slide, or split it (opf paginate).',
					measured: { gapInches: inches(gap.distance), minimumGapInches: TIGHT_GAP_INCHES },
				});
			if (margin)
				context.report(tightSpacingRule, {
					path: pointerOfDotted(margin.entry.path),
					slide,
					message: `A block is ${inches(margin.distance)} in from the slide edge; at least ${TIGHT_MARGIN_INCHES} in keeps content clear of the edge, where projectors and screens crop.`,
					help: 'Raise composition.padding or a surface padding; for a picture meant to reach the edge, place it on the edge (placement) or use a bleed region.',
					measured: { marginInches: inches(margin.distance), minimumMarginInches: TIGHT_MARGIN_INCHES },
				});
		}
	},
};

// ------------------------------------------------------------------ layout-monotony

/** A slide with body content: anything besides the title, subtitle and tag. */
const hasBody = (slide: RuleSlide): boolean => slide.payloads.some((payload) => ['text', 'list', 'bullets', 'image', 'video', 'views', 'embed', 'model', 'chart', 'table', 'code', 'metric', 'quote', 'timeline', 'diagram', 'math', 'blocks'].some((field) => {
	const value = payload.node[field];
	return value !== undefined && value !== null && !(Array.isArray(value) && value.length === 0) && !(typeof value === 'string' && value.trim() === '');
}));

const layoutMonotony: ValidationRule = {
	info: layoutMonotonyRule,
	run(context) {
		let run: RuleSlide[] = [];
		const flush = () => {
			if (run.length >= MONOTONY_RUN) {
				const first = run[0]!, last = run.at(-1)!, layout = String(first.slide.layout);
				context.report(layoutMonotonyRule, {
					path: `${first.path}/layout`,
					slide: first,
					message: `Slides ${first.index + 1} to ${last.index + 1} (${run.length} in a row) all use the layout ${JSON.stringify(layout)}.`,
					help: 'Vary the structure the content asks for (a comparison, a chart, a statement, a picture), or merge or split slides so the sequence does not repeat one arrangement.',
					measured: { layout, slides: run.length, first: first.index + 1, last: last.index + 1, minimumRun: MONOTONY_RUN },
				});
			}
			run = [];
		};
		for (const slide of context.slides) {
			// A hidden slide is not presented: it neither counts nor breaks a run.
			if (slide.slide.hidden === true) continue;
			const id = layoutId(slide.slide);
			if (!id || FRAMING_LAYOUTS.has(id) || !hasBody(slide)) {
				flush();
				continue;
			}
			if (run.length && layoutId(run[0]!.slide) !== id) flush();
			run.push(slide);
		}
		flush();
	},
};

/** In report order: text-shrunk, word-split, display-title-ignored, centered-body, tight-spacing, layout-monotony. */
/**
 * OPF 0.38: a deck's or theme's design value that a layout record overrides on some slides (design-precedence.ts): one finding per key,
 * value and record, listing its slides.
 */
const designPrecedence: ValidationRule = {
	info: designPrecedenceRule,
	run(context) {
		const options = context.options.catalogs ? { catalogs: context.options.catalogs } : {};
		// A slide whose layout or theme does not resolve is left to `fix` (FixResult.manual) under the 0.37 gate: a 0.38 deck with a theme
		// the validator cannot read would otherwise hear of it on every run, and a 0.37 key is a schema error, which stops these checks.
		const { overrides } = precedence(context.document, options);
		const slideOf = (index: number) => context.slides.find((entry) => entry.index === index);
		const groups = new Map<string, DesignOverride[]>();
		for (const entry of overrides) {
			const id = JSON.stringify([entry.key, entry.from, entry.theme ?? '', entry.value, entry.layout]);
			groups.set(id, [...(groups.get(id) ?? []), entry]);
		}
		const list = (items: readonly string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
		const deckDesign = rec(rec(context.document).design);
		for (const group of groups.values()) {
			const { key, value, from, theme, layout, record } = group[0]!, name = `design.${key}`, shown = key === 'header' || key === 'footer' ? 'zones' : JSON.stringify(value);
			const slides = group.map((entry) => entry.slide);
			const where = slides.length === 1 ? `slide ${slides[0]! + 1}` : `slides ${list(slides.map((index) => String(index + 1)))}`;
			const owner = from === 'deck' ? `the deck's ${name} ${shown}` : `theme \`${theme}\`'s ${name} ${shown}`;
			const flat = key === 'title.align' ? 'titleAlignment' : key === 'title.position' ? 'titlePosition' : undefined;
			const path = from === 'theme' ? '/design/theme' : flat && deckDesign[flat] !== undefined ? `/design/${flat}` : `/design/${key.replaceAll('.', '/')}`;
			const patch = group.flatMap((entry) => keepOperations(context.document, entry.slide, entry.keep));
			const first = slideOf(slides[0]!);
			// A 0.37 deck's value of a key whose winner 0.38 changed is kept by `opf fix --written-for 0.37`; the other keys are 0.38's.
			const legacy = LEGACY_PRECEDENCE_KEYS.includes(key) ? ' A deck written for OPF 0.37 or earlier keeps every such value with `opf fix --written-for 0.37`.' : '';
			context.report(designPrecedenceRule, {
				path,
				...(first ? { slide: first } : {}),
				message: `Layout \`${layout}\` sets its own ${name} (${JSON.stringify(record)}), so ${owner} does not reach ${where}. Write ${name} on ${slides.length === 1 ? 'the slide' : 'a slide'} to change it there.`,
				help: `A layout record beats the deck and the theme (slide, layout record, deck, theme). The fix writes ${shown} on ${where}.${legacy} To take the layout's value, nothing is needed.`,
				measured: { key, from, slides: slides.map((index) => String(index + 1)).join(', '), layouts: layout },
				fixes: [{ id: 'keep-design-keys', title: `Write ${name} ${shown} on ${where}`, kind: 'patch' as const, safe: false, changesDrawing: true, patch }],
			});
		}
	},
};

/** opf#1865: a slide that moves on by time needs a length. Hidden slides are not played. */
const slideTiming: ValidationRule = {
	info: slideTimingRule,
	run(context) {
		const options = context.options.catalogs ? { catalogs: context.options.catalogs } : {};
		for (const slide of context.slides) {
			if (slide.slide.hidden === true) continue;
			const { on, after } = slideAdvance(context.document, slide.index, options), name = `Slide ${slide.index + 1}`;
			const clip = after === 'video' ? slideClips(slide.slide)[0] : undefined;
			const problem = after === undefined ? (on === 'click' ? undefined : `${name} moves on by time, but nothing says after how long.`)
				: after !== 'video' ? undefined
				: !clip ? `${name} waits for its video, but it has none.`
				: clip.loop ? `${name} waits for a video that loops, so it never ends.` : undefined;
			if (!problem) continue;
			const own = rec(slide.slide.design).advance !== undefined;
			context.report(slideTimingRule, {
				path: own ? `${slide.path}/design/advance` : slide.path,
				slide,
				message: problem,
				help: after === undefined ? 'Set design.advance.after to a number of seconds, or to "video" on a slide with a clip.' : !clip ? 'Set design.advance.after to a number of seconds, or add the clip.' : 'Remove loop from the clip, or set design.advance.after to a number of seconds.',
			});
		}
	},
};
/** opf#250: a `reveal` that shows nothing one at a time. */
const revealEmpty: ValidationRule = {
	info: revealEmptyRule,
	run(context) {
		for (const slide of context.slides) for (const { keys, message, help } of revealIssues(context.document, slide.index)) context.report(revealEmptyRule, { path: `${slide.path}/${keys.join('/')}`, slide, message, help });
	},
};
/** opf#509: an equation OPF cannot read, at the place of the mistake. */
const mathInvalid: ValidationRule = {
	info: mathInvalidRule,
	run(context) {
		for (const slide of context.slides) for (const { path, tex } of mathPlaces(slide.slide, slide.path)) {
			const issue = parseMath(tex).issue;
			if (!issue) continue;
			const near = tex.slice(issue.at, issue.at + issue.length);
			context.report(mathInvalidRule, { path, slide, message: `The equation cannot be drawn: ${issue.message.replace(/\.$/, '')} (character ${issue.at + 1}${near.trim() ? `, at "${near}"` : ''}).`, help: 'Correct the LaTeX at that place. docs/math.md lists what an equation can hold.' });
		}
	},
};
export const layoutFindingRules: ValidationRule[] = [slideTiming, revealEmpty, mathInvalid, textShrunk, wordSplit, titleSlideStyleIgnored, designPrecedence, centeredBody, tightSpacing, layoutMonotony];
