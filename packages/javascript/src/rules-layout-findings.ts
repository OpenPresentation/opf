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
} from './composition.js';
import type { RuleSlide, ValidationRule } from './rule-context.js';
import { plainText, pointerOfDotted } from './rule-content.js';
import { type Rec, rec } from './rule-design.js';
import { unresolvedPosition } from './title-keys.js';
import { precedenceJson, slidePrecedence } from './design-precedence.js';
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
	openerStyleIgnoredRule,
	tightSpacingRule,
	titlePositionUnresolvedRule,
	designPrecedenceRule,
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
const ROLE_SIZE: Readonly<Record<string, number>> = { text: PROSE_NOMINAL_SIZE, items: LIST_NOMINAL_SIZE, bullets: LIST_NOMINAL_SIZE, table: TABLE_NOMINAL_SIZE, quote: QUOTE_NOMINAL_SIZE, code: CODE_NOMINAL_SIZE };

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
			const table = layoutTable(item.value, item.box, { scale: canvasScale(slide.composition!), minFontSizePx: item.composition.minFontSizePx, fontFamily: slide.design.fonts.body, textMeasurement: slide.measurement, path: item.path, presentation: document });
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
			// FR-19: a heading that requested a size (a run's fontSize, or design.title.fontSize, opener.title.fontSize or subtitle.fontSize) and is drawn smaller because the slide cannot hold it.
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
				if (ratio >= SHRUNK_RATIO - 1e-6) continue;
				count++;
				if (!worst || ratio < worst.ratio) worst = { item, size, role, ratio };
			}
			if (!worst) continue;
			const sizePx = round(worst.size / scale);
			const others = count > 1 ? ` ${count - 1} more block${count === 2 ? '' : 's'} on this slide ${count === 2 ? 'is' : 'are'} also below ${SHRUNK_RATIO * 100}% of the role size.` : '';
			context.report(textShrunkRule, {
				path: pointerOfDotted(worst.item.path),
				slide,
				message: `The ${worst.item.field === 'items' || worst.item.field === 'bullets' ? 'list' : worst.item.field} is fitted at ${sizePx} px, ${Math.round(worst.ratio * 100)}% of its ${worst.role} px starting size (reference slide); the slide is likely too dense.${others}`,
				help: 'Split the slide (opf paginate), move detail to the speaker notes, or shorten the text so it can be drawn nearer its role size.',
				measured: { sizePx, rolePx: worst.role, ratio: round(worst.ratio, 2), minimumRatio: SHRUNK_RATIO, blocks: count },
			});
		}
	},
};

// ------------------------------------------------------------------ opener-style-ignored

// OPF 0.38: design.opener styles the title and subtitle of an opener (a slide whose layout record says opener: true); set on another slide,
// it changes nothing. Reported only for the slide's own key: on the deck, a theme or a layout record it is meant for some slides only.
const openerStyleIgnored: ValidationRule = {
	info: openerStyleIgnoredRule,
	run(context) {
		for (const slide of context.slides) {
			const composition = slide.composition;
			const design = rec(slide.slide.design);
			if (!composition || design.opener === undefined || composition.design.opener) continue;
			context.report(openerStyleIgnoredRule, {
				path: `${slide.path}/design/opener`,
				slide,
				message: 'design.opener styles the title and subtitle of an opener (a slide whose layout record says opener: true, such as a cover, section, statement or closing); this slide is none.',
				help: 'Move the keys into `design.title` and `design.subtitle` to style this slide, or remove `design.opener`.',
			});
		}
	},
};

// ------------------------------------------------------------------ title-position-unresolved

/** OPF 0.38: a slide whose layout or theme does not resolve, so whether it keeps the deck's or theme's design.title.position is unknown (unresolvedPosition). */
const titlePositionUnresolved: ValidationRule = {
	info: titlePositionUnresolvedRule,
	run(context) {
		for (const slide of context.slides) {
			const found = unresolvedPosition(context.document, slide.index, context.options.catalogs ? { catalogs: context.options.catalogs } : {});
			if (!found) continue;
			const add = JSON.stringify({ design: { title: { position: found.position } } });
			const operations = rec(slide.slide.design).title !== undefined ? [{ op: 'add' as const, path: `${slide.path}/design/title/position`, value: found.position }]
				: slide.slide.design !== undefined ? [{ op: 'add' as const, path: `${slide.path}/design/title`, value: { position: found.position } }]
				: [{ op: 'add' as const, path: `${slide.path}/design`, value: { title: { position: found.position } } }];
			const fixes = [{ id: 'keep-title-position', title: `Keep the title ${found.position === 'start' ? 'beside the body' : 'on top'} on this slide`, kind: 'patch' as const, safe: false, patch: operations }];
			if (found.kind === 'layout')
				context.report(titlePositionUnresolvedRule, {
					path: `${slide.path}/layout`,
					slide,
					message: `Slide ${slide.index + 1}'s layout "${found.layout}" does not resolve, so whether it keeps design.title.position ${JSON.stringify(found.position)} is unknown: from OPF 0.38 a layout record's position beats the deck's and the theme's.`,
					help: `If "${found.layout}" sets another design.title.position and the slide should keep ${JSON.stringify(found.position)} (as until OPF 0.37), add ${add} to this slide; otherwise nothing is needed.`,
					measured: { layout: found.layout, position: String(found.position) },
					fixes,
				});
			else
				context.report(titlePositionUnresolvedRule, {
					path: slide.slide.design !== undefined && rec(slide.slide.design).theme !== undefined ? `${slide.path}/design/theme` : '/design/theme',
					slide,
					message: `Slide ${slide.index + 1}'s theme "${found.theme}" does not resolve, so whether it set design.title.position (titlePosition until OPF 0.37) is unknown: until 0.37 a theme's position beat the layout record's; from 0.38 the record wins.`,
					help: `If theme "${found.theme}" set design.title.position ${JSON.stringify(found.position)} and the slide should keep it, add ${add} to this slide; otherwise nothing is needed.`,
					measured: { theme: found.theme, position: String(found.position) },
					fixes,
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
			for (const item of body) {
				if (item.alignment !== 'center' || !['text', 'items', 'bullets'].includes(item.field) || !item.text) continue;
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
				help: 'Align body text to the start (contentAlignment "start" on the slide or block design), or shorten it to a statement of one or two lines.',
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
					help: 'Raise composition.padding or the design contentBox inset; for a picture meant to reach the edge, place it on the edge (placement) or use a bleed region.',
					measured: { marginInches: inches(margin.distance), minimumMarginInches: TIGHT_MARGIN_INCHES },
				});
		}
	},
};

// ------------------------------------------------------------------ layout-monotony

/** A slide with body content: anything besides the title, subtitle and tag. */
const hasBody = (slide: RuleSlide): boolean => slide.payloads.some((payload) => ['text', 'items', 'bullets', 'image', 'video', 'embed', 'chart', 'table', 'code', 'metric', 'quote', 'timeline', 'diagram', 'blocks'].some((field) => {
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

/** In report order: text-shrunk, display-title-ignored, centered-body, tight-spacing, layout-monotony. */
/** OPF 0.38: a slide whose shared design keys the order cannot decide offline (design-precedence.ts slidePrecedence). */
const designPrecedence: ValidationRule = {
	info: designPrecedenceRule,
	run(context) {
		for (const slide of context.slides) {
			const found = slidePrecedence(context.document, slide.index, context.options.catalogs ? { catalogs: context.options.catalogs } : {});
			if (!found || !('unresolved' in found)) continue;
			const { kind, reference, keys } = found.unresolved, names = Object.keys(keys).join(', '), add = precedenceJson(keys);
			const operations = slide.slide.design !== undefined ? Object.entries(keys).map(([key, value]) => ({ op: 'add' as const, path: `${slide.path}/design/${key}`, value })) : [{ op: 'add' as const, path: `${slide.path}/design`, value: keys }];
			const fixes = [{ id: 'keep-design-keys', title: `Keep ${names} on this slide`, kind: 'patch' as const, safe: false, patch: operations }];
			if (kind === 'layout')
				context.report(designPrecedenceRule, {
					path: `${slide.path}/layout`,
					slide,
					message: `Slide ${slide.index + 1}'s layout "${reference}" does not resolve, so whether ${names} of the deck or theme still reach it is unknown: from OPF 0.38 a layout record's value beats the deck's and the theme's.`,
					help: `If "${reference}" sets ${names} itself and the slide should keep the deck's (as until OPF 0.37), add ${add} to this slide; otherwise nothing is needed.`,
					measured: { layout: reference, keys: names },
					fixes,
				});
			else
				context.report(designPrecedenceRule, {
					path: slide.slide.design !== undefined && rec(slide.slide.design).theme !== undefined ? `${slide.path}/design/theme` : '/design/theme',
					slide,
					message: `Slide ${slide.index + 1}'s theme "${reference}" does not resolve, so whether it set ${names} is unknown: until OPF 0.37 a theme's value beat the layout record's; from 0.38 the record wins.`,
					help: `If theme "${reference}" sets ${names} and the slide should keep the theme's values, write them in this slide's design (the record's now: ${add}); otherwise nothing is needed.`,
					measured: { theme: reference, keys: names },
					fixes,
				});
		}
	},
};

export const layoutFindingRules: ValidationRule[] = [textShrunk, openerStyleIgnored, titlePositionUnresolved, designPrecedence, centeredBody, tightSpacing, layoutMonotony];
