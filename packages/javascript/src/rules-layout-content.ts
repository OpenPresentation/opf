import { imageBackground, isShapeBlock, writtenRunSizes } from './composition.js';
import { intrinsicImageSize } from './image-aspect.js';
import { resolveReference } from './catalog-refs.js';
import type { FindingFix } from './generated/types/finding.js';
import type { RuleSlide, ValidationContext, ValidationRule } from './rule-context.js';
import { layoutRegionNames, renamedRegion } from './stale-records.js';
import { plainText, pointerOfDotted, runsOf, slidePayloads, type TextValue } from './rule-content.js';
import { type Rec, rec } from './rule-design.js';
import { resolveNarrative, unreferencedBeats } from './narrative-plan.js';
import { ruleInfo, MAX_FURNITURE_LINES, emptySlideRule, emptyTextRule, furnitureWrapsRule, layoutFailedRule, minFontRule, outsideRule, overflowRule, placeholderRule, regionFullRule, regionKindRule, regionUnknownRule, resolutionRule, unplacedRule, unresolvedRule, unusedBeatRule, iconDroppedRule, ruleNotDrawnRule, iconChipAdaptedRule, headingGapIgnoredRule, arrangementAdaptedRule, chartLabelCollisionRule, timelinePeriodShortRule, shapeOffSlideRule, blockSizeClampedRule, diagramHighlightAdaptedRule, diagramHighlightUnknownNameRule } from './validation-rule-info.js';

const PX_TO_PT = 0.75;
const round = (value: number, places = 1) => Math.round(value * 10 ** places) / 10 ** places;

// ------------------------------------------------------------------ layout

const pointAnchorRule = ruleInfo('opf/shape-anchor-missing');
// FR-15: an anchor, distribute or tracks composition finds it cannot honor. Format rules (validate reports the static cases without a
// layout); geometry adds these during an enabled layout audit but must not trigger one, so they are not in the check's also list.
const IGNORED_KEY_RULES = { 'anchor-ignored': ruleInfo('opf/anchor-ignored'), 'distribute-ignored': ruleInfo('opf/distribute-ignored'), 'tracks-ignored': ruleInfo('opf/tracks-ignored') } as const;
const IGNORED_KEY_HELP = {
	'anchor-ignored': "Remove the anchor, or give the block a cell of its own: side to side only a picture or shape of fixed proportions moves (text, a list, a table, a chart and a group keep the whole width; text's alignment lines up its lines), up and down a block that takes the whole height of its cell (a chart) has no room to move, a shape whose box fills its cell does not move (give it a size or an aspectRatio, or place its text with verticalAlign), and in a layout region with several blocks the region's anchor places them.",
	'distribute-ignored': "Give the column's blocks room (fewer or shorter blocks, no chart, video or covering picture in the column), or remove distribute.",
	'tracks-ignored': 'Set mode row on the container and give each group two or more blocks, or remove tracks.',
} as const;
const REGION_RULES = { 'region-unknown': regionUnknownRule, 'region-kind': regionKindRule, 'region-full': regionFullRule, 'layout-unplaced': unplacedRule } as const;

/**
 * OPF 0.35: a pin that names the 0.34 region of a built-in layout (`charts` on `chart`) gets the region's new name (RENAMED_REGIONS) as
 * its help and the safe fix `rename-region`, which puts the block back in the region it was pinned to. Undefined for any other pin.
 */
function renamedPin(context: ValidationContext, slide: RuleSlide, path: string, pin: unknown): { help: string; fix: FindingFix } | undefined {
	const reference = slide.slide.layout;
	if (typeof pin !== 'string' || typeof reference !== 'string') return undefined;
	const found = resolveReference(context.document, 'layouts', reference, { ...(context.options.catalogs ? { catalogs: context.options.catalogs } : {}) });
	if (!found || found.group !== 'default') return undefined;
	const next = renamedRegion(found.id, pin);
	if (next === undefined || !layoutRegionNames(found.record).has(next)) return undefined;
	return {
		help: `OPF 0.35 renamed region '${pin}' of the built-in layout '${found.id}' to '${next}' (the built-in layouts use the standard region names). Rename the pin (fix rename-region), which puts the block back in that region.`,
		fix: { id: 'rename-region', title: `Pin to ${next}`, kind: 'patch', safe: true, patch: [{ op: 'replace', path, value: next }] },
	};
}

const layoutRules: ValidationRule[] = [
	{
		info: overflowRule,
		// Format validates anchor identities in schema-check without composition. Geometry may add
		// the same located finding during an enabled layout audit, but must not trigger one.
		also: [unresolvedRule, layoutFailedRule, minFontRule, regionUnknownRule, regionKindRule, regionFullRule, unplacedRule, iconDroppedRule, ruleNotDrawnRule, iconChipAdaptedRule, headingGapIgnoredRule, arrangementAdaptedRule, chartLabelCollisionRule, timelinePeriodShortRule, shapeOffSlideRule, blockSizeClampedRule, diagramHighlightAdaptedRule, diagramHighlightUnknownNameRule],
		run(context) {
			// Diagnostics about deck-level settings (header, footer, design) repeat on every slide; report each once.
			const deckLevel = new Set<string>();
			for (const slide of context.slides) {
				if (slide.layoutError)
					context.report(layoutFailedRule, { path: slide.path, slide, message: `Layout failed: ${slide.layoutError}`, help: 'Fix the composition settings or content structure named in the message; geometry-based rules were skipped for this slide.' });
				for (const { diagnostic } of slide.layoutDiagnostics) {
					const path = pointerOfDotted(diagnostic.path);
					if (!path.startsWith('/slides/')) {
						const key = `${diagnostic.code}|${path}|${diagnostic.message}`;
						if (deckLevel.has(key)) continue;
						deckLevel.add(key);
					}
					if (diagnostic.code === 'text-overflow')
						context.report(overflowRule, { path, slide, message: diagnostic.message, help: 'Shorten the text, give it more space (fewer blocks, a different composition) or split the slide (paginate); raising the readable minimum makes it worse.' });
					// A cell narrower than composition's comfort threshold is a taste judgment, not a finding.
					else if (diagnostic.code === 'shape-anchor-missing') context.report(pointAnchorRule, {path, slide, message: diagnostic.message, help: 'Choose a plotted point in a qualified classic chart, or use a whole-block anchor.'});
					else if (diagnostic.code === 'small-cell') continue;
					else if (Object.hasOwn(IGNORED_KEY_RULES, diagnostic.code)) {
						const code = diagnostic.code as keyof typeof IGNORED_KEY_RULES;
						context.report(IGNORED_KEY_RULES[code], { path, slide, message: diagnostic.message, help: IGNORED_KEY_HELP[code] });
					}
					// LH-14: an icon the slide does not draw (no room even on the floor chip, or nothing it can mark).
					else if (diagnostic.code === 'icon-dropped')
						context.report(iconDroppedRule, { path, slide, message: diagnostic.message, help: 'Give the block more room where the message says what bounds it (a larger share in `composition.weights`, a larger region, fewer blocks beside it), use fewer or shorter entries, or remove the icon: chips are drawn only where the text keeps its size. An icon draws on the first-level entries of an unnumbered list, on a metric and on a group.' });
					// FR-18: a rule the slide asks for that draws nothing (no title, a tag in its place, a block not drawn).
					else if (diagnostic.code === 'rule-not-drawn')
						context.report(ruleNotDrawnRule, { path, slide, message: diagnostic.message, help: /no title/.test(diagnostic.message) ? 'Give the slide a title, or remove its design.title.rule.' : /tag/.test(diagnostic.message) ? "Put the rule below the title (rule 'below'), remove the tag, or remove the slide's design.title.rule." : "Remove the block's rule, or keep the block on the slide." });
					// FR-12: a chip drawn otherwise than written (its size smaller, a color that does not resolve, a multicolor icon).
					else if (diagnostic.code === 'icon-chip-adapted')
						context.report(iconChipAdaptedRule, { path, slide, message: diagnostic.message, help: /px, not/.test(diagnostic.message) ? 'Give the block more room (fewer blocks beside it, a larger region or share), or remove the chip\'s size to let it follow the text.' : /multicolor/.test(diagnostic.message) ? 'Use a one-color icon to draw it on a chip, or remove the chip\'s shape and colors.' : 'Use a scheme color (accent1 to accent6, dark1, light1), a hex color, or remove the color.' });
					// FR-16: a heading gap that moves nothing (no heading, a cover, a layout that does not set its body under the headings).
					else if (diagnostic.code === 'heading-gap-ignored')
						context.report(headingGapIgnoredRule, { path, slide, message: diagnostic.message, help: 'Remove headingGap, or give the slide what it acts on: a tag, title or subtitle over a body, on a layout whose heading rows hold only the title and subtitle.' });
					// SH-09: a pyramid or matrix drawn as cards or as a list (SH-18: a cycle as a list).
					else if (diagnostic.code === 'arrangement-adapted')
						context.report(arrangementAdaptedRule, { path, slide, message: diagnostic.message, help: /four entries/.test(diagnostic.message) ? 'Write four entries for the quadrants, or choose another layout for this many.' : 'Shorten the entries, write one level without descriptions, or choose another layout.' });
					// OPF 0.38: a diagram highlight on a family that takes none, or a link on a family without links.
					else if (diagnostic.code === 'diagram-highlight-adapted')
						context.report(diagramHighlightAdaptedRule, { path, slide, message: diagnostic.message, help: /takes no highlight/.test(diagnostic.message) ? 'Remove the highlight, or draw the diagram as a flowchart, graph, sankey, venn, chord, circle packing, arc or tile map diagram.' : 'Name the parts in highlight.nodes, or remove the entry.' });
					// OPF 0.38: a diagram highlight naming a node, set or link the diagram does not have (an error, as chart.highlight's unknown name is).
					else if (diagnostic.code === 'diagram-highlight-unknown-name')
						context.report(diagramHighlightUnknownNameRule, { path, slide, message: diagnostic.message, help: "Name a node or set by its id or label as the diagram draws it, and a link by its two ends ('A->B' or { from, to }), or remove the entry." });
					// An overlay shape or image callout with no part on the slide: advice, never an overflow.
					else if (diagnostic.code === 'shape-off-slide')
						context.report(shapeOffSlideRule, { path, slide, message: diagnostic.message, help: 'Write the position as fractions (0.2 for 20%), move the shape so part of it is on the slide, or remove it. A shape may hang over an edge; only one with nothing on the slide is reported.' });
					// FR-21: a size in pixels that does not fit the block's cell, drawn at the largest size that fits (advice, never an overflow).
					else if (diagnostic.code === 'block-size-clamped')
						context.report(blockSizeClampedRule, { path, slide, message: diagnostic.message, help: 'Lower the size (or write it as a fraction of the cell, up to 1), or give the block a larger cell: fewer blocks beside it, a larger share in `composition.weights`, a larger region.' });
					// A reference label that meets another label, a data line or a mark on both sides at both ends of its line: drawn as asked, and reported as what it is.
					else if (diagnostic.code === 'chart-label-collision')
						context.report(chartLabelCollisionRule, { path, slide, message: diagnostic.message, help: "Put the label at the other end of its line (labelPosition 'start' or 'end'), shorten it, or give the chart more room. Its text and value are kept." });
					// FR-07: band labels listed in the legend because they do not fit inside their bands: a composition diagnostic, not a finding.
					else if (diagnostic.code === 'chart-band-labels-in-legend') continue;
					// FR-14: a block's own surface in a layout region of surface emphasis, which only composition knows (the format rule
					// opf/surface-ignored reads the document alone, so `only: ['format']` composes nothing): content not drawn as authored.
					else if (diagnostic.code === 'surface-ignored')
						context.report(unresolvedRule, { path, slide, message: diagnostic.message, help: 'Remove the surface, or move the block out of the emphasis region (its region pin) if it needs a surface of its own.' });
					// FR-07, part 3: a gauge its region cannot hold, drawn as a plain metric: a composition diagnostic, not a finding.
					else if (diagnostic.code === 'metric-gauge-dropped') continue;
					// RR-105: a timeline period shorter than its marker (geometry, not overflow).
					else if (diagnostic.code === 'timeline-period-short')
						context.report(timelinePeriodShortRule, { path, slide, message: diagnostic.message, help: 'Give the timeline more room, or make its shortest period longer relative to the others.' });
					else if (Object.hasOwn(REGION_RULES, diagnostic.code)) {
						const renamed = diagnostic.code === 'region-unknown' ? renamedPin(context, slide, path, diagnostic.region) : undefined;
						context.report(REGION_RULES[diagnostic.code as keyof typeof REGION_RULES], { path, slide, message: diagnostic.message, help: renamed?.help ?? (diagnostic.code === 'layout-unplaced' ? 'Paginate the slide, choose a layout with more room, pin the block to a region with room, or remove a block.' : 'Pin the block to a region of the layout that accepts it and has room, or remove the pin.'), ...(renamed ? { fixes: [renamed.fix] } : {}) });
					}
					// A diagram whose source cannot be drawn (composition.ts composeDiagram): Mermaid, DOT and PlantUML errors alike.
					else if (diagnostic.message.startsWith('The diagram cannot be drawn'))
						context.report(unresolvedRule, { path, slide: path.startsWith('/slides/') ? slide : undefined, message: diagnostic.message, help: 'Fix the diagram source where the message points. OPF refuses what it does not draw: write it in the form the diagrams guide lists for that syntax, or remove it.' });
					else context.report(unresolvedRule, { path, slide: path.startsWith('/slides/') ? slide : undefined, message: diagnostic.message, help: 'Supply what the message asks for, or remove the setting that cannot be honored.' });
				}
				// E3: a size written on a run of a shape (a shape block or an overlay shape) or a table cell is drawn as written, under the floor
				// composition sizes text down to too (composition.minFontSizePx), as PowerPoint draws it: one under the minimum is a warning, one
				// between the minimum and that floor is noted. Overlay shapes are checked as blocks are.
				const overlayTexts: TextValue[] = (Array.isArray(slide.slide.shapes) ? (slide.slide.shapes as unknown[]) : []).flatMap((entry, index) =>
					Array.isArray(rec(entry).text) ? [{ path: `${slide.path}/shapes/${index}/text`, value: rec(entry).text as unknown[], role: 'body' as const, payload: `${slide.path}/shapes/${index}`, field: 'text' }] : []);
				const shapeBlocks = new Set(slide.payloads.filter((payload) => isShapeBlock(payload.node)).map((payload) => payload.path));
				const asWritten = (tv: TextValue) => tv.field === 'table' || overlayTexts.includes(tv) || shapeBlocks.has(tv.payload);
				const floorPt = round((slide.layoutError ? 16 : slide.composition?.composition.minFontSizePx ?? 16) * PX_TO_PT, 2);
				for (const tv of [...slide.texts, ...overlayTexts])
					for (const run of runsOf(tv)) {
						if (typeof run.style.fontSize !== 'number') continue;
						if (run.style.fontSize < context.thresholds.minFontSizePt)
							context.report(minFontRule, {
								path: `${run.path}/fontSize`,
								slide,
								message: `Text run is set to ${run.style.fontSize} pt, below the ${context.thresholds.minFontSizePt} pt minimum.`,
								help: 'Remove the size override so the text uses the fitted size, or raise it.',
								measured: { sizePt: run.style.fontSize, minimumPt: context.thresholds.minFontSizePt },
								fixes: [{ id: 'focus-font-size', title: 'Edit the size', kind: 'focus', safe: true, focus: { path: `${run.path}/fontSize`, field: 'fontSize' } }],
							});
						else if (run.style.fontSize < floorPt - 1e-9 && asWritten(tv))
							context.report(minFontRule, {
								path: `${run.path}/fontSize`,
								slide,
								severity: 'info',
								message: `Text run is set to ${run.style.fontSize} pt, under the ${floorPt} pt floor composition sizes text down to; it is drawn at the size written, as PowerPoint draws it.`,
								help: 'Keep it for fine print, or raise it if the text should read across a room.',
								measured: { sizePt: run.style.fontSize, minimumPt: floorPt },
								fixes: [{ id: 'focus-font-size', title: 'Edit the size', kind: 'focus', safe: true, focus: { path: `${run.path}/fontSize`, field: 'fontSize' } }],
							});
					}
				const composition = slide.composition;
				if (!composition) continue;
				// Fitted sizes are canvas-relative: divide by the canvas scale to compare them with the 13.33 x 7.5 in reference slide.
				const scale = Math.min(composition.width, composition.height) / 720;
				const limitPx = context.thresholds.minFontSizePt / PX_TO_PT;
				const small = (path: string, sizes: (number | undefined)[], label: string) => {
					const known = sizes.filter((size): size is number => size !== undefined);
					const sizePx = known.length ? Math.min(...known) / scale : undefined;
					if (sizePx === undefined || sizePx >= limitPx - 1e-6) return;
					context.report(minFontRule, {
						path,
						slide,
						message: `${label} is drawn at ${round(sizePx * PX_TO_PT)} pt${scale === 1 ? '' : ' (reference slide size)'}, below the ${context.thresholds.minFontSizePt} pt minimum.`,
						help: 'Shorten the text or give it more room so it can be drawn larger; check composition.minFontSizePx and run fontSize settings that force small type.',
						measured: { sizePt: round(sizePx * PX_TO_PT, 2), minimumPt: context.thresholds.minFontSizePt },
					});
				};
				for (const item of composition.items) {
					if (item.field === 'code' || item.field === 'table' || item.type === 'code' || item.type === 'table') continue;
					// E3: a shape whose every visible run has a written size draws those sizes; the run check above reports one under the minimum.
					if (item.field === 'shape' && writtenRunSizes(rec(item.payload).text)?.unsized === false) continue;
					const layout = item.quoteLayout ?? item.metricLayout ?? item.timelineLayout;
					if (layout) small(pointerOfDotted(item.path), (layout.parts as readonly Rec[]).map((part) => (part.visible === false ? undefined : part.fit?.fontSize)), 'The smallest text');
					else small(pointerOfDotted(item.path), [item.text?.fontSize], item.field === 'title' ? 'Title' : 'Text');
				}
			}
		},
	},
	{
		info: furnitureWrapsRule,
		run(context) {
			const reported = new Set<string>();
			for (const slide of context.slides)
				for (const part of slide.composition?.furniture?.parts ?? []) {
					if (part.type !== 'text' || part.fit.lines.length <= MAX_FURNITURE_LINES) continue;
					const path = pointerOfDotted(part.sourcePath ?? part.path);
					if (reported.has(path)) continue;
					reported.add(path);
					context.report(furnitureWrapsRule, {
						path,
						slide,
						message: `The ${part.kind} ${part.zone} text wraps onto ${part.fit.lines.length} lines (at most ${MAX_FURNITURE_LINES}).`,
						help: 'Shorten the text, or move sources and notes to a caption or the speaker notes; keep the footer for short repeated text.',
						measured: { lines: part.fit.lines.length, maximumLines: MAX_FURNITURE_LINES },
					});
				}
		},
	},
];

// -------------------------------------------------------------------- fonts

const fontRules: ValidationRule[] = [
	{
		info: outsideRule,
		run(context) {
			for (const slide of context.slides) {
				const allowed = new Set(
					[slide.design.fonts.heading, slide.design.fonts.body, slide.design.fonts.code, slide.design.fonts.accent, slide.design.fontScheme.major, slide.design.fontScheme.minor]
						.filter((family): family is string => typeof family === 'string')
						.map((family) => family.toLowerCase()),
				);
				const reported = new Set<string>();
				for (const tv of slide.texts)
					for (const run of runsOf(tv)) {
						const family = run.style.fontFamily;
						if (typeof family !== 'string' || !family.trim() || allowed.has(family.trim().toLowerCase()) || reported.has(family.toLowerCase())) continue;
						reported.add(family.toLowerCase());
						context.report(outsideRule, {
							path: `${run.path}/fontFamily`,
							slide,
							message: `Text uses ${JSON.stringify(family)}, which is not in the font scheme (${[...new Set([slide.design.fonts.heading, slide.design.fonts.body])].join(' / ')}).`,
							help: 'Remove the fontFamily override to use the scheme font, or change the deck\'s font scheme so the family is part of it.',
							fixes: [{ id: 'remove-font-family', title: 'Use the scheme font', kind: 'patch', safe: false, patch: [{ op: 'remove', path: `${run.path}/fontFamily` }] }],
						});
					}
			}
		},
	},
];

// ------------------------------------------------------------------- images

const resolutionRules: ValidationRule[] = [
	{
		info: resolutionRule,
		run(context) {
			const assets = context.document.assets;
			const seen = new Set<string>();
			const check = (path: string, value: unknown, box: { width: number; height: number }, cover: boolean, slide: (typeof context.slides)[number] | undefined) => {
				if (seen.has(path)) return;
				seen.add(path);
				const size = intrinsicImageSize(value, assets);
				if (!size || size.svg || box.width <= 0 || box.height <= 0) return;
				const scale = cover ? Math.max(box.width / size.width, box.height / size.height) : Math.min(box.width / size.width, box.height / size.height);
				const ppi = 96 / scale;
				if (ppi >= context.thresholds.minImagePpi) return;
				context.report(resolutionRule, {
					path,
					slide,
					message: `The ${size.width}x${size.height} px image is shown ${round(box.width / 96)} x ${round(box.height / 96)} in, about ${round(ppi, 0)} pixels per inch; ${context.thresholds.minImagePpi} are needed to look sharp.`,
					help: 'Use a larger source image, or show it smaller. Re-exporting a small image at a higher size does not add detail.',
					measured: { widthPx: size.width, heightPx: size.height, ppi: round(ppi, 0), minimumPpi: context.thresholds.minImagePpi },
				});
			};
			for (const slide of context.slides) {
				const composition = slide.composition;
				if (composition) {
					for (const item of composition.items) if (item.field === 'image') check(pointerOfDotted(item.path), item.value, item.image?.box ?? item.box, item.image?.fit !== 'contain', slide);
				}
				const background = slide.design.backgroundImage;
				if (background && background.fit !== 'tile') check(background.path, rec({ src: background.source }), slide.design.dimensions, background.fit !== 'contain', background.path.startsWith('/slides/') ? slide : undefined);
			}
		},
	},
];

// ------------------------------------------------------------------ content

const PLACEHOLDERS: { pattern: RegExp; label: string }[] = [
	{ pattern: /lorem ipsum|dolor sit amet|consectetur adipiscing/i, label: 'lorem ipsum' },
	{ pattern: /\b(click|tap) to (add|edit|enter)\b|\b(add|enter|insert|type) (a |your |the )?(title|subtitle|text|heading|caption|content|name|description)( here)?\s*$/i, label: 'a template prompt' },
	{ pattern: /\b(your|the) (title|subtitle|name|company|text|logo|content) (goes )?here\b|\b(title|subtitle|text|heading|content|description) (goes )?here\b/i, label: 'a template prompt' },
	{ pattern: /\[(insert|add|your|enter|name|title|date|company|tbd|tbc|todo|placeholder)[^\]]{0,40}\]/i, label: 'a bracketed prompt' },
	{ pattern: /\b(TBD|TBC|TODO|FIXME)\b|\bXXX+\b|\?\?\?/, label: 'a TBD/TODO marker' },
	{ pattern: /^\s*(title|subtitle|heading|text|slide title|new slide|untitled( slide| presentation)?|presentation title|sample text|placeholder)\s*$/i, label: 'a template default' },
];

const contentRules: ValidationRule[] = [
	{
		info: placeholderRule,
		run(context) {
			for (const slide of context.slides)
				for (const tv of slide.texts) {
					const text = plainText(tv.value);
					const hit = PLACEHOLDERS.find(({ pattern }) => pattern.test(text));
					if (!hit) continue;
					context.report(placeholderRule, {
						path: tv.path,
						slide,
						message: `Text looks like ${hit.label}: ${JSON.stringify(text.length > 60 ? `${text.slice(0, 57)}...` : text)}.`,
						help: 'Replace it with the real content, or delete the element.',
						fixes: [{ id: 'focus-text', title: 'Edit the text', kind: 'focus', safe: true, focus: { path: tv.path, field: 'text' } }],
					});
				}
		},
	},
	{
		info: emptyTextRule,
		run(context) {
			for (const slide of context.slides)
				for (const tv of slide.texts) {
					if (['table', 'table-header', 'list-description', 'callout'].includes(tv.role)) continue;
					if (plainText(tv.value).trim() !== '') continue;
					context.report(emptyTextRule, {
						path: tv.path,
						slide,
						message: `The ${tv.role === 'list' ? 'list item' : tv.role === 'body' ? 'text' : tv.role} is empty.`,
						help: 'Write the text, or remove the field so the slide does not carry an empty element.',
						fixes: [{ id: 'focus-text', title: 'Edit the text', kind: 'focus', safe: true, focus: { path: tv.path, field: 'text' } }],
					});
				}
		},
	},
	{
		info: unusedBeatRule,
		run(context) {
			const narrative = resolveNarrative(context.document, context.options);
			if (!narrative) return;
			const id = String(context.document.narrative);
			for (const { beat, index } of unreferencedBeats(context.document, narrative))
				context.report(unusedBeatRule, {
					path: '/narrative',
					message: `Beat ${JSON.stringify(beat)} (${index + 1} of ${narrative.beats.length}) of narrative ${JSON.stringify(id)} has no slide that references it.`,
					help: `Add a slide with "beat": ${JSON.stringify(beat)}, or list the beat on the slide that covers it. If the deck deliberately skips the beat, ignore this finding.`,
					measured: { beat, position: index + 1, beats: narrative.beats.length },
				});
		},
	},
	{
		info: emptySlideRule,
		run(context) {
			for (const slide of context.slides) {
				if (slide.slide.layout === 'blank') continue;
				const has = (value: unknown) => value !== undefined && value !== null && !(typeof value === 'string' && value.trim() === '') && !(Array.isArray(value) && value.length === 0);
				const hasText = slide.texts.some((tv) => plainText(tv.value).trim() !== '');
				const hasObject = slidePayloads(slide.slide, slide.path).some((p) => ['image', 'video', 'embed', 'chart', 'table', 'code', 'metric', 'quote', 'timeline', 'diagram'].some((field) => has(p.node[field])));
				const hasBackgroundImage = imageBackground(rec(slide.slide.design).background) !== undefined;
				if (hasText || hasObject || hasBackgroundImage) continue;
				context.report(emptySlideRule, { path: slide.path, slide, message: `Slide ${slide.index + 1} has no title and no content.`, help: 'Add content, delete the slide, or give it the blank layout if it is intentionally empty.' });
			}
		},
	},
];

export const layoutContentRules: ValidationRule[] = [
	...layoutRules,
	...fontRules,
	...resolutionRules,
	...contentRules,
];
