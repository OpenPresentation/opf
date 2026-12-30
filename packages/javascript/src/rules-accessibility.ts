import { blockSurfaceLayers, chartItemBackdrop, chartTextBackdrop, chartTextColor, slideChartBackdrop, colorTransform, readableSchemeColor, CHART_SERIES_MIN_LIGHTNESS_STEP, chartPaletteForFill, chartSchemeSeries, chartSeriesPalette, chartSlicePlan, colorContrast, type EmphasisSurface, emphasisSurface, normalizeHexColor, resolveChartColors, resolveColorRoles, tableHeaderColor, CHART_HIGHLIGHT_MUTED_MIN_CONTRAST, chartColorsAsWritten, type ChartBackdrop, chartHighlightAuthored, chartHighlightColors } from './color.js';
import { chartTextSize } from './chart-axis.js';
import { chartSeriesColors, chartSeriesRole, chartTakesStyle } from './chart-style.js';
import { chartDataLabelsForm, chartLabelsAtFoot, chartOptionTarget } from './chart-options.js';
import { type ComposedItem, type ComposedOverlayShape, type ComposedShape, type LayoutBox, drawingLuminance, minFontPx, sampledGrays, textInkBox } from './composition.js';
import type { ResolvedDesign } from './rule-design.js';
import { readingRows, visualReadingOrder } from './reading-order.js';
import { tableGrid } from './table.js';
import { resolveTableLook, tableCellFill, tableCellLook, tableGap } from './table-look.js';
import { timelineTextColor } from './timeline-status.js';
import { resolveChartData, tableKeyText } from './chart-data.js';
import type { Finding, FindingFix } from './generated/types/finding.js';
import type { RuleSlide, ValidationContext, ValidationRule } from './rule-context.js';
import { languageOfText } from './language-inference.js';
import {
	altOf,
	assetRefs,
	plainText,
	pointer,
	pointerOfDotted,
	runsOf,
	slidePayloads,
	sourceOfAsset,
	splitPointer,
	textValues,
} from './rule-content.js';
import {
	type BackdropSample,
	type Rec,
	backdropColors,
	blend,
	colorDifference,
	contrastRatio,
	lightnessDifference,
	readableColor,
	rec,
	resolveTextColor,
	simulateVision,
	visionModels,
	worstContrast,
} from './rule-design.js';
import { altRule, chartAltRule, chartColorRule, chartColorsRule, chartColorUnresolvedRule, contrastRule, duplicateTitleRule, languageRule, linkRule, missingTitleRule, onImageRule, poorAltRule, readingOrderRule } from './validation-rule-info.js';

// ----------------------------------------------------------------- contrast

const PX_TO_PT = 0.75;

interface TextSample {
	path: string;
	/** Opaque text color. */
	color: string;
	/** Rendered size in reference pixels (96 per inch). */
	sizePx: number;
	bold: boolean;
	backdrop: BackdropSample;
	source: 'default' | 'override';
	/** The JSON Pointer of the color value an override lives in, when the sample is an override. */
	colorPath?: string;
	label: string;
	/** FR-20: the text of a chart (its axis, legend and data labels): one note when it stands on a picture that cannot be measured, and its own help. */
	chart?: boolean;
}

const isLarge = (sizePx: number, bold: boolean) => {
	const pt = sizePx * PX_TO_PT;
	return pt >= 18 || (bold && pt >= 14);
};

const within = (box: LayoutBox, area: LayoutBox) => box.x >= area.x - 0.5 && box.y >= area.y - 0.5 && box.x + box.width <= area.x + area.width + 0.5 && box.y + box.height <= area.y + area.height + 0.5;
const overlaps = (box: LayoutBox, area: LayoutBox) => box.x < area.x + area.width && area.x < box.x + box.width && box.y < area.y + area.height && area.y < box.y + box.height;

function slideBackdrop(context: RuleSlide, box?: { x: number; y: number; width: number; height: number }): BackdropSample {
	const { design, composition } = context;
	const image = composition?.backgroundImage;
	if (image) {
		// A background picture is unknown pixels; a full-frame overlay bounds the color underneath. An edge-banded overlay covers only part of the frame.
		// LH-02: so does one of core's automatic scrims, over the text region it covers at full opacity (and, when the host measured the picture, its grays).
		const scrim = box ? image.scrims?.find((entry) => within(box, entry.text)) : undefined;
		const overlay = image.overlay && !image.overlay.edge
			? { color: resolveTextColor(image.overlay.color, design, '#000000') ?? '#000000', opacity: image.overlay.opacity }
			: scrim ? { color: scrim.color, opacity: scrim.opacity } : undefined;
		// RR-105: a duotone bounds the pixels to its own ramp, and an edge band the text reaches counts over the part it covers.
		const duotone = image.recolor?.type === 'duotone' ? ([resolveTextColor(image.recolor.dark, design, '#000000') ?? '#000000', resolveTextColor(image.recolor.light, design, '#FFFFFF') ?? '#FFFFFF'] as const) : undefined;
		const edge = image.overlay?.edge ? image.overlay : undefined, reach = box ?? { x: 0, y: 0, ...design.dimensions };
		const band = edge && overlaps(reach, edge.box) ? { color: resolveTextColor(edge.color, design, '#000000') ?? '#000000', opacity: edge.opacity, whole: within(reach, edge.box) } : undefined;
		// A drawing's colors are the slide's own, so what is under the text is known.
		const at = image.drawing && image.picture && !image.recolor ? image.picture.image : undefined;
		const grays = at ? sampledGrays(drawingLuminance(image.drawing!, design.colors.background), { left: (reach.x - at.x) / at.width, top: (reach.y - at.y) / at.height, right: (reach.x + reach.width - at.x) / at.width, bottom: (reach.y + reach.height - at.y) / at.height }) : scrim?.grays;
		return backdropColors({ kind: 'image', opacity: image.opacity ?? 1, base: '#FFFFFF' }, box, design.dimensions, { overlay, ...(grays ? { grays } : {}), ...(duotone ? { duotone } : {}), ...(band ? { band } : {}) });
	}
	const under = backdropColors(design.backdrop, box, design.dimensions);
	// opf#1783: core's automatic scrim over a gradient, over the text region it covers at full opacity.
	const scrim = box ? composition?.backgroundScrims?.find((entry) => within(box, entry.text)) : undefined;
	return scrim ? { ...under, colors: under.colors.map((color) => blend(scrim.color, color, scrim.opacity)) } : under;
}

/**
 * DD-26: where a text's backdrop comes from. A source answers for the text's ink box with the colors under it, or `undefined` when it
 * does not apply there; `undefined` from every source never happens (the slide source always answers). Sources are tried in order,
 * the first answer wins: the emphasis surface, the card fill, a back-layer shape, the slide.
 * FR-14: an item on a block, group or region `surface` has the surface as its first source (its fill; a picture with no whole-frame
 * scrim is unmeasurable), then the back-layer shapes and the slide; the emphasis and card sources do not apply to it.
 */
type BackdropSource = (box: LayoutBox | undefined) => BackdropSample | undefined;
/** The result of a source that knows the backdrop cannot be measured (a picture under the text): the sample is dropped, nothing is reported. */
const UNMEASURABLE: BackdropSample = { colors: [], unknown: true };

function resolveBackdrop(sources: readonly BackdropSource[], box?: LayoutBox): BackdropSample | undefined {
	for (const source of sources) {
		const found = source(box);
		if (found === UNMEASURABLE) return undefined;
		if (found) return found;
	}
	return undefined;
}

/** The alpha (0..1) a ColorRef carries: an eight-digit hex literal's alpha byte (also through a lighter or darker object, and a scheme slot). */
function colorAlpha(reference: unknown, design: ResolvedDesign): number {
	const transform = colorTransform(reference);
	if (transform) return colorAlpha(transform.color, design);
	if (typeof reference !== 'string') return 1;
	const text = /^#[0-9a-f]{8}$/i.test(reference.trim()) ? reference.trim() : /^#[0-9a-f]{8}$/i.test(String(design.colorScheme[reference.trim()] ?? '')) ? String(design.colorScheme[reference.trim()]) : '';
	return text ? Number.parseInt(text.slice(7), 16) / 255 : 1;
}

/**
 * DD-26: the colors a back-layer shape paints, each as [color, opacity]: a solid fill's color, a gradient's stops, a pattern's two colors.
 * `undefined` when the fill cannot be read (a picture, an unresolvable color): the backdrop is then unknown. `[]` for no fill.
 */
function shapePaint(entry: { shape: ComposedShape; picture?: ComposedOverlayShape["picture"] }, design: ResolvedDesign): [string, number][] | undefined {
	if (entry.picture) return undefined;
	const fill = entry.shape.fill, opacity = (fill as { opacity?: number }).opacity ?? 1;
	const paint = (reference: unknown): [string, number] | undefined => {
		const color = resolveTextColor(reference, design, '');
		return color ? [color, colorAlpha(reference, design) * opacity] : undefined;
	};
	let refs: unknown[];
	if (fill.type === 'none') return [];
	if (fill.type === 'solid') refs = [fill.color];
	else if (fill.type === 'gradient') refs = fill.gradient.stops.map((stop) => stop.color);
	else if (fill.type === 'pattern') refs = [fill.foreground ?? 'text', fill.background ?? 'background'];
	else return undefined;
	const painted = refs.map(paint);
	return painted.every((entry): entry is [string, number] => entry !== undefined) ? painted : undefined;
}

/** A shape whose frame is its outline: only then does the frame containing the text mean the text sits on the fill. */
const FILLS_ITS_FRAME = new Set(['rect', 'roundRect', 'round1Rect', 'round2SameRect', 'snip1Rect', 'snip2SameRect']);

/**
 * DD-26: the back-layer shape source. The shapes of `layer: "back"` are painted after the slide background and before the content, so each
 * one over the ink box is a layer of the backdrop, in drawing order (the topmost is the last). Over the colors beneath it (the slide's,
 * or a shape's below), a shape that contains the ink box gives its fill composited by its alpha and opacity; one that only overlaps
 * gives both (the worst case, as an edge band does). A picture or unreadable fill makes the backdrop unmeasurable.
 */
function backLayerSource(context: RuleSlide, under: BackdropSource): BackdropSource {
	const shapes = [...context.composition?.decoration ?? [], ...context.composition?.overlayShapes ?? []].filter((entry): entry is ComposedOverlayShape => entry.kind === 'shape' && entry.layer === 'back' && !entry.shape.hidden);
	return (box) => {
		const base = under(box);
		if (!shapes.length || !box || !base) return base;
		let colors = base.colors, unknown = base.unknown, touched = false;
		for (const entry of shapes) {
			const frame = entry.shape.box;
			if (!overlaps(box, frame)) continue;
			const painted = shapePaint(entry, context.design);
			if (painted === undefined) return UNMEASURABLE;
			if (!painted.length) continue;
			touched = true;
			const covers = within(box, frame) && FILLS_ITS_FRAME.has(entry.shape.preset ?? '') && !entry.shape.rotate;
			const composited = painted.flatMap(([color, alpha]) => (colors.length ? colors : [color]).map((beneath) => (alpha >= 1 ? color : blend(color, beneath, alpha))));
			colors = [...new Set(covers ? composited : [...colors, ...composited])];
			if (covers && painted.every(([, alpha]) => alpha >= 1)) unknown = false;
		}
		return touched ? { colors, unknown } : base;
	};
}

/** FR-14: the design of the content on a surface: the surface's roles, its fill (the color its text reads worst on) as the background. */
const designOnSurface = (design: ResolvedDesign, on: EmphasisSurface): ResolvedDesign => ({ ...design, colors: { ...design.colors, background: on.fill, surface: on.roles.surface, text: on.roles.text, mutedText: on.roles.textSecondary, primary: on.roles.primary, secondary: on.roles.secondary, accent: on.roles.accent } });

/**
 * FR-14: the design a chart payload (`payloadPath`, a pointer) is drawn in: on a block's, group's or region's own surface the surface's
 * (core blockSurfaceLayers, as the engines draw it: the series and the chart colors stand on its fill), else the slide's.
 */
function chartDesign(slide: RuleSlide, payloadPath: string): ResolvedDesign {
	const composition = slide.composition, design = slide.design;
	if (!composition?.blockSurfaces?.length) return design;
	const at = `${payloadPath.replace(/^\//, '').split('/').join('.')}.chart`;
	const item = composition.items.find((entry) => entry.path === at || (entry.field === 'chart' && entry.path.startsWith(`${at}.`)));
	const entry = item?.blockSurface !== undefined ? composition.blockSurfaces[item.blockSurface] : undefined;
	if (!entry) return design;
	const on = blockSurfaceLayers(design.colorScheme, resolveColorRoles(design.colorScheme, { variant: design.variant, background: design.colors.background }), composition.blockSurfaces, design.variables)[item!.blockSurface!]!.on;
	return on ? designOnSurface(design, on) : design;
}

/** FR-20 (defect 5): the data label positions inside a mark, whose text the engines color against the mark (always 4.5:1 on an opaque one). */
const INSIDE_LABEL = new Set(['center', 'inside-end', 'inside-base']);
/** FR-20 (defect 5): the chart types whose labels sit inside the marks by default ('auto'): stacked bars and columns, and the treemap and funnel constructs. */
const INSIDE_BY_DEFAULT = /(stacked|treemap|funnel)/;

/**
 * FR-20 (release lead, 2026-12-19): the backdrop of a chart's text when the chart stands on the slide (core slideChartBackdrop): every color of
 * a gradient or pattern background, a picture's whole-frame overlay over white and over black, `unmeasurable` for a picture without one.
 */
function slideChartText(context: RuleSlide): ChartBackdrop | undefined {
	const { design, composition } = context;
	const image = composition?.backgroundImage;
	if (image) {
		const overlay = image.overlay;
		return slideChartBackdrop({ kind: 'picture', ...(overlay ? { overlay: { color: resolveTextColor(overlay.color, design, '#000000') ?? '#000000', opacity: overlay.opacity, ...(overlay.edge ? { edge: overlay.edge } : {}) } } : {}) });
	}
	const backdrop = design.backdrop;
	if (backdrop.kind === 'gradient') return slideChartBackdrop({ kind: 'gradient', stops: backdrop.stops });
	if (backdrop.kind === 'pattern') return slideChartBackdrop({ kind: 'pattern', colors: backdrop.colors });
	return undefined;
}

/**
 * FR-20 (defect 5): the text samples of a chart, in the colors the engines draw them: the axis labels, axis titles and legend in the chart
 * text color (core chartTextColor of the chart-text neutral, else the text color), and data labels outside the marks in the full text color
 * made readable. The engines choose each against every color the chart stands on (release lead, 2026-12-19): the card, the emphasis
 * surface or a solid background is one color; a gradient, pattern or scrimmed picture (of its surface, else of the slide) is every color of
 * it, at 4.5:1 on all of them where a candidate reaches it, else the best weakest contrast. `backdrop` is every color under the chart box. A
 * label inside a mark is not sampled: the engines color it against the mark (textColorForFill), so it reaches 4.5:1 on any opaque mark.
 */
function chartTextSamples(context: RuleSlide, item: NonNullable<RuleSlide['composition']>['items'][number], backdrop: BackdropSample, scale: number, emphasis: EmphasisSurface | undefined): TextSample[] {
	const { design, composition } = context;
	const chart = rec(item.value);
	const path = pointerOfDotted(item.path);
	const layers = item.blockSurface !== undefined && composition?.blockSurfaces?.length ? blockSurfaceLayers(design.colorScheme, resolveColorRoles(design.colorScheme, { variant: design.variant, background: design.colors.background }), composition.blockSurfaces, design.variables) : undefined;
	const on = item.blockSurface !== undefined ? layers?.[item.blockSurface]?.on : item.emphasis ? emphasis : undefined;
	// The color the engines draw the chart on and the roles of its text (render charts.js, PPTX addChartPayload).
	const fill = item.frameBox && item.blockSurface === undefined ? design.neutrals.card.hex : (on?.fill ?? design.colors.background);
	const neutral = on ? on.roles.neutrals.chartText.hex : design.neutrals.chartText.hex;
	const text = on ? on.roles.text : design.colors.text;
	// FR-20 (release lead, 2026-12-19): what the chart's text stands on, as the engines choose its color (core chartTextColor): every color of
	// its surface, else of the slide background (slideChartText); on a card or the emphasis surface the one fill.
	const surfaceBackdrop = item.blockSurface !== undefined ? layers?.[item.blockSurface]?.backdrop : undefined;
	const textBackdrop = chartTextBackdrop(item, chartItemBackdrop(item, surfaceBackdrop, slideChartText(context)), composition?.backgroundScrims ?? composition?.backgroundImage?.scrims);
	const chartText = chartTextColor(fill, textBackdrop, neutral, text), labelText = chartTextColor(fill, textBackdrop, text, [neutral]);
	const sizePx = chartTextSize({ width: item.box.width, height: item.box.height, scale, minFontSizePx: minFontPx(item.composition) });
	const samples: TextSample[] = [{ path, color: chartText, sizePx, bold: false, backdrop, source: 'default', label: 'Chart text (axis labels, axis titles and legend)', chart: true }];
	const labels = chartDataLabelsForm(chart);
	const position = labels !== null && typeof labels === 'object' ? String(rec(labels).position ?? 'auto') : 'auto';
	const type = String(chart.type ?? '').toLowerCase();
	const foot = chartLabelsAtFoot(chart, chartOptionTarget(type));
	const outside = position === 'auto' ? !foot && !INSIDE_BY_DEFAULT.test(type) : !INSIDE_LABEL.has(position);
	// LH-03: a small chart's default value labels (core chartLayerDataLabels: above a line point, at the outer end of a column) are data labels.
	const smallLabels = labels === undefined && !foot && item.chart?.layer?.small?.labels === true;
	if (((labels === true || (labels !== null && typeof labels === 'object')) && outside) || smallLabels)
		samples.push({ path: `${path}/dataLabels`, color: labelText, sizePx, bold: false, backdrop, source: 'default', label: 'Chart data label', chart: true });
	return samples;
}

/**
 * #1807: what text on a picture surface stands on where the picture's overlay is an edge band: the band's color over white and over black
 * (the worst cases of the picture under it) when the band covers the whole of the text, undefined when it covers part of it or none. A
 * surface that paints nothing of its own is read through to the surface it lies on.
 */
function pictureBand(context: RuleSlide, index: number, box: LayoutBox | undefined): BackdropSample | undefined {
	const { design } = context, surfaces = context.composition?.blockSurfaces ?? [];
	for (let at: number | undefined = index; at !== undefined; at = surfaces[at]!.parent) {
		const surface = surfaces[at]!.surface;
		if (typeof surface === 'string') return undefined;
		if (surface.image === undefined) {
			if (surface.fill !== undefined && surface.fill !== 'none') return undefined;
			continue;
		}
		// The scrim is a shape of its own above the picture (ComposedBlockSurface.items), over the band where the overlay has an edge.
		const overlay = rec(surface.overlay), scrim = surfaces[at]!.items.find((item) => item.path.endsWith('.surface.scrim'));
		const color = overlay.edge !== undefined && scrim && box && within(box, scrim.box) ? resolveTextColor(overlay.color, design, '') : '';
		if (!color) return undefined;
		const alpha = Number(overlay.opacity) * colorAlpha(overlay.color, design);
		return { colors: [...new Set(['#FFFFFF', '#000000'].map((under) => blend(color, under, alpha)))], unknown: false };
	}
	return undefined;
}

/**
 * #1595: the runs of a shape's text that name their own color, judged on the shape's fill as the engines choose the color of the rest
 * (core `textBackdrop`: a gradient's middle stop, a pattern's background). The rest needs no sample: core picks its color for the fill. A
 * fill that lets through what is behind it is read over `beneath`; without that (an overlay may lie on anything), the text is not judged.
 */
function shapeTextSamples(context: RuleSlide, item: ComposedOverlayShape | (ComposedItem & { shape: ComposedShape }), text: unknown, textPath: string, scale: number, beneath?: BackdropSample): TextSample[] {
	if (!Array.isArray(text) || item.shape.hidden) return [];
	const { design } = context, painted = shapePaint(item, design);
	if (!painted) return [];
	const on = resolveTextColor(item.shape.textBackdrop, design, '');
	const colors = painted.length && painted.every(([, alpha]) => alpha >= 1) && on ? [on]
		: beneath && !beneath.unknown ? (painted.length ? painted.flatMap(([color, alpha]) => beneath.colors.map((under) => blend(color, under, alpha))) : beneath.colors) : [];
	if (!colors.length) return [];
	const size = (item.text?.fontSize ?? 25 * scale) / scale;
	return runsOf({ path: textPath, value: text, role: 'body', payload: context.path, field: 'text' }).flatMap((run) => {
		const color = run.text.trim() && run.style.color ? resolveTextColor(run.style.color, design, '', { ground: on }) : '';
		return color ? [{ path: `${run.path}/color`, color, sizePx: typeof run.style.fontSize === 'number' ? run.style.fontSize / PX_TO_PT : size, bold: Boolean(run.style.bold) || item.shape.textBold, backdrop: { colors, unknown: false }, source: 'override' as const, colorPath: `${run.path}/color`, label: 'Colored text' }] : [];
	});
}

/** The color the design writes for a slide's title, subtitle or tag (a ColorRef), as composition resolved it for the slide; undefined without one. */
function ownHeadingColor(context: RuleSlide, field: string): unknown {
	return rec(rec(context.composition?.design)[field]).color;
}

function collectSamples(context: RuleSlide): TextSample[] {
	const measurement = context.measurement;
	const { design, composition } = context;
	if (!composition) return [];
	const samples: TextSample[] = [];
	// LH-54: text in a card (`frameBox`) sits on the card fill, which on a dark slide is the mixed card surface, not the scheme surface.
	const surface: BackdropSample = { colors: [design.neutrals.card.hex], unknown: false };
	// LH-06: the slide's emphasis surface (core emphasisSurface), the backdrop and the colors of every item drawn on it.
	const emphasis = composition.emphasis ? emphasisSurface(design.colorScheme, { dark: design.dark, map: design.map, background: design.colors.background }) : undefined;
	const surfaceDesign: ResolvedDesign | undefined = emphasis ? { ...design, colors: { ...design.colors, background: emphasis.fill, surface: emphasis.roles.surface, text: emphasis.roles.text, mutedText: emphasis.roles.textSecondary, primary: emphasis.roles.primary, secondary: emphasis.roles.secondary, accent: emphasis.roles.accent } } : undefined;
	const emphasisBackdrop: BackdropSample | undefined = emphasis ? { colors: [emphasis.fill], unknown: false } : undefined;
	// FR-14 (study V1): text on an authored block, group or region surface is judged in the surface's roles (core blockSurfaceColors, as the
	// engines draw it) on every color it may sit on (core blockSurfaceBackdrop: a translucent fill blended over the slide or over the surface
	// it lies on, every stop of a gradient, a picture's scrim over white and over black, a contained picture's fill; core blockSurfaceLayers
	// reads them in their stack); a surface with no fill leaves what is behind it (the outer surface, else the slide),
	// and a picture with no whole-frame scrim that covers its fill (or a fill that does not resolve) is an unmeasurable backdrop (DD-26's
	// UNMEASURABLE: its samples are dropped).
	const surfaceRoles = composition.blockSurfaces?.length ? resolveColorRoles(design.colorScheme, { variant: design.variant, background: design.colors.background }) : undefined;
	// A surface on another is read over that one (core blockSurfaceLayers).
	const blockSurfaces = (surfaceRoles ? blockSurfaceLayers(design.colorScheme, surfaceRoles, composition.blockSurfaces ?? [], design.variables) : []).map(({ on, backdrop: colors }) => {
		const backdrop = colors === 'unmeasurable' ? UNMEASURABLE : colors ? ({ colors, unknown: false } as BackdropSample) : undefined;
		return { design: on ? designOnSurface(design, on) : design, backdrop };
	});
	const scale = Math.min(design.dimensions.width, design.dimensions.height) / 720;
	const panels = backLayerSource(context, (box) => slideBackdrop(context, box));
	const slideTexts = composition.items.some((item) => item.shape) ? textValues(context.slide, context.path) : [];
	for (const item of composition.items) {
		// LH-06: an item on the emphasis surface is drawn in the surface's roles on its fill.
		const onSurface = item.blockSurface !== undefined ? blockSurfaces[item.blockSurface] : undefined;
		const itemDesign = onSurface ? onSurface.design : item.emphasis && surfaceDesign ? surfaceDesign : design;
		// FR-20 (defect 5): a chart's own text (axis labels, axis titles, the legend, data labels outside the marks) is judged in the colors the
		// engines draw it in (chartTextSamples), against the chart's backdrop.
		if (item.field === 'chart' || item.type === 'chart') {
			const chartSources: BackdropSource[] = onSurface ? [() => onSurface.backdrop, panels] : [() => (item.emphasis ? emphasisBackdrop : undefined), () => (item.frameBox ? surface : undefined), panels];
			// FR-20 (release lead, 2026-12-19): on a picture surface that cannot be measured, the chart's text is kept for one note (its axis
			// and legend sample, with DD-26's UNMEASURABLE backdrop), not dropped as other text there is.
			if (onSurface?.backdrop === UNMEASURABLE) samples.push(...chartTextSamples(context, item, UNMEASURABLE, scale, emphasis).slice(0, 1));
			const chartBackdropSample = onSurface?.backdrop === UNMEASURABLE ? undefined : resolveBackdrop(chartSources, item.box);
			// #1778: a slide picture without an overlay cannot be measured either: the chart's text gets the note its marks get.
			if (chartBackdropSample?.unknown && slideChartText(context) === 'unmeasurable') samples.push(...chartTextSamples(context, item, UNMEASURABLE, scale, emphasis).slice(0, 1));
			else if (chartBackdropSample) samples.push(...chartTextSamples(context, item, chartBackdropSample, scale, emphasis));
			continue;
		}
		if (['image', 'video', 'embed', 'model', 'code'].includes(item.field) || item.type === 'image' || item.type === 'video' || item.type === 'embed' || item.type === 'model' || item.type === 'code') continue;
		// DD-26: one list of backdrop sources (see BackdropSource); an unmeasurable backdrop (a picture panel) drops the item's samples.
		// FR-14: an item on an authored surface is judged on the surface's fill or, with none, on what is behind it (its frameBox is the
		// surface's own frame, not a card).
		const sources: BackdropSource[] = onSurface ? [(box) => (onSurface.backdrop === UNMEASURABLE ? pictureBand(context, item.blockSurface!, box) : undefined), () => onSurface.backdrop, panels] : [() => (item.emphasis ? emphasisBackdrop : undefined), () => (item.frameBox ? surface : undefined), panels];
		const backdrop = resolveBackdrop(sources, textInkBox(item, measurement));
		const itemPath = pointerOfDotted(item.path);
		if (item.shape) {
			const textPath = itemPath.replace(/\/shape$/, '/text');
			samples.push(...shapeTextSamples(context, item as ComposedItem & { shape: ComposedShape }, slideTexts.find((entry) => entry.path === textPath)?.value, textPath, scale, backdrop));
			continue;
		}
		if (!backdrop) continue;
		const heading = item.field === 'title' || item.field === 'subtitle' || item.field === 'tag';
		const baseSize = (item.text?.fontSize ?? 25 * scale) / scale;
		const bold = item.field === 'title';
		const label = item.field === 'title' ? 'Title' : item.field === 'subtitle' ? 'Subtitle' : item.field === 'tag' ? 'Tag' : 'Text';
		if (item.field === 'table') {
			const grid = tableGrid(item.value, item.path);
			// DD-23: a header cell is drawn on the ground mixed toward the text (core tableHeaderColor), a body cell with no fill of its own on
			// the ground itself: the card's fill in a card, else the slide (or surface) backdrop.
			const ground = !onSurface && item.frameBox && !item.emphasis ? design.neutrals.card.hex : itemDesign.colors.background;
			const header = tableHeaderColor(ground, itemDesign.colors.text);
			// OPF 0.40: the look of the table (table.style, design.table) gives its cells a fill and a text color under their own.
			const look = item.tableLook, headerRows = Number(grid.hasHeaders), gap = tableGap(item.value);
			const featured = new Set(item.tableHighlightColumns ?? []);
			const paint = { ground, text: itemDesign.colors.text, highlight: resolveTextColor('highlight', itemDesign, itemDesign.colors.primary) || itemDesign.colors.primary };
			for (const row of grid.rows)
				for (const cell of row) {
					const cellLook = look || gap ? tableCellLook(look ?? resolveTableLook([]), cell, { headerRows, gap, empty: cell.icon === undefined && tableKeyText(cell.value) === '' }) : undefined;
					const drawn = cellLook || featured.has(cell.column) ? tableCellFill({ header: cell.header, style: cell.style, ...(cellLook ? { look: cellLook } : {}), ...(featured.has(cell.column) ? { highlighted: true as const } : {}) }, paint) : undefined;
					const fillRef = drawn ? drawn.hex ?? resolveTextColor(drawn.ref, itemDesign, '') : resolveTextColor(cell.style.fill, itemDesign, '');
					const cellBackdrop: BackdropSample = fillRef ? { colors: [fillRef], unknown: false } : cell.header && !drawn ? { colors: [header], unknown: false } : backdrop;
					const cellGround = cellBackdrop === backdrop ? undefined : cellBackdrop.colors[0];
					const cellPath = pointerOfDotted(cell.valuePath);
					const stylePath = pointerOfDotted(cell.path) + '/style/color';
					if (cell.style.color != null) {
						const color = resolveTextColor(cell.style.color, itemDesign, itemDesign.colors.text, { ground: cellGround });
						if (color) samples.push({ path: stylePath, color, sizePx: 15, bold: cell.header, backdrop: cellBackdrop, source: 'override', colorPath: stylePath, label: 'Table cell text' });
					} else if (cellLook?.color !== undefined && !featured.has(cell.column) && tableKeyText(cell.value) !== '') {
						const color = resolveTextColor(cellLook.color, itemDesign, itemDesign.colors.text, { ground: cellGround });
						if (color) samples.push({ path: cellPath, color, sizePx: 15, bold: cell.header, backdrop: cellBackdrop, source: 'override', label: 'Table cell text' });
					}
					if (Array.isArray(cell.value))
						cell.value.forEach((run: unknown, index: number) => {
							const colorRef = rec(run).color;
							if (colorRef == null || colorRef === '') return;
							const color = resolveTextColor(colorRef, itemDesign, itemDesign.colors.text, { ground: cellGround });
							if (color) samples.push({ path: `${cellPath}/${index}/color`, color, sizePx: rec(run).fontSize ? Number(rec(run).fontSize) / PX_TO_PT : 15, bold: Boolean(rec(run).bold) || cell.header, backdrop: cellBackdrop, source: 'override', colorPath: `${cellPath}/${index}/color`, label: 'Table cell text' });
						});
				}
			continue;
		}
		const parts: { path: string; sizePx: number; color: string; label: string; colorPath?: string }[] = [];
		const layoutOf = item.quoteLayout ?? item.metricLayout ?? item.timelineLayout;
		// OPF 0.40: a metric's own `color` draws its value (and a unit on its line), resolved as the engines do.
		const valueGround = onSurface ? itemDesign.colors.background : item.frameBox && !item.emphasis ? design.neutrals.card.hex : itemDesign.colors.background, ownValueColor = item.metricLayout ? rec(item.value).color : undefined;
		const valueColor = ownValueColor === undefined ? undefined : resolveTextColor(ownValueColor, itemDesign, itemDesign.colors.text, { ground: valueGround });
		const valueRole = (role: string) => role === 'value' || (role === 'unit' && item.metricLayout?.arrangement === 'inline-unit');
		if (layoutOf)
			for (const part of layoutOf.parts as readonly Rec[]) {
				// #1304: a name on a solid block has a color chosen for the block's fill (timelineBlockShape); on a hollow one it is on the slide.
				if (!part.fit || part.visible === false || part.onBlock && part.status !== 'planned') continue;
				const role = String(part.role ?? '');
				parts.push({
					path: typeof part.path === 'string' && part.path.startsWith('slides.') ? pointerOfDotted(part.path) : itemPath,
					sizePx: part.fit.fontSize / scale,
					color: role === 'footer' ? itemDesign.colors.mutedText : typeof part.paint?.hex === 'string' ? part.paint.hex : valueColor && valueRole(role) ? valueColor : item.timelineLayout ? timelineTextColor(part as { status?: 'done' | 'current' | 'planned' }, { background: itemDesign.colors.background, primary: itemDesign.colors.primary, text: itemDesign.colors.text, mutedText: itemDesign.colors.mutedText }) : itemDesign.colors.text,
					label: item.field === 'quote' ? (role === 'footer' ? 'Quote attribution' : 'Quote') : item.field === 'metric' ? (role === 'value' ? 'Metric value' : 'Metric label') : 'Timeline text',
					...(ownValueColor !== undefined && valueRole(role) ? { colorPath: `${itemPath}/color` } : {}),
				});
			}
		else if (heading && ownHeadingColor(context, item.field) !== undefined) {
			// #1592: a title, subtitle or tag whose color the design sets (design.title.color) is judged in that color, on the tag's chip when it has one.
			const own = ownHeadingColor(context, item.field), chip = item.field === 'tag' ? composition.tagChip : undefined;
			// On a chip the engines keep the tag's color only where it reads, so only a color the chip itself sets can be too faint.
			const reference = chip ? chip.color : own, fill = chip ? resolveTextColor(chip.fill ?? 'primary', itemDesign, itemDesign.colors.primary) : undefined;
			const color = reference === undefined ? undefined : resolveTextColor(reference, itemDesign, itemDesign.colors.text, fill ? { ground: fill } : {});
			const written = `${context.path}/design/${item.field}/color`, onSlide = !chip && rec(rec(rec(context.slide).design)[item.field]).color !== undefined;
			if (color) samples.push({ path: itemPath, color, sizePx: baseSize, bold, backdrop: fill ? { colors: [fill], unknown: false } : backdrop, source: 'override', ...(onSlide ? { colorPath: written } : {}), label });
		}
		else parts.push({ path: itemPath, sizePx: baseSize, color: itemDesign.colors.text, label: heading || item.field === 'text' ? label : item.field === 'list' || item.field === 'bullets' ? 'List text' : label });
		// Explicit run colors in rich text, list entries and similar.
		const owners = textValues({ [item.field]: item.value }, '').map((owner) => ({ ...owner, path: pointer(...splitPointer(itemPath), ...splitPointer(owner.path).slice(1)) }));
		// #1595: a text whose every run names its own color draws nothing in the theme's color, so only those runs are judged.
		const recolored = new Set(owners.filter((owner) => typeof owner.value !== 'string' && runsOf(owner).every((run) => !run.text.trim() || !!run.style.color && !!resolveTextColor(run.style.color, itemDesign, ''))).map((owner) => owner.path));
		for (const part of parts) if (!recolored.has(part.path)) samples.push({ path: part.path, color: part.color, sizePx: part.sizePx, bold, backdrop, ...(part.colorPath ? { source: 'override' as const, colorPath: part.colorPath } : { source: 'default' as const }), label: part.label });
		for (const owner of owners) {
			if (typeof owner.value === 'string') continue;
			for (const run of runsOf(owner)) {
				if (run.style.color == null || run.style.color === '') continue;
				const color = resolveTextColor(run.style.color, itemDesign, itemDesign.colors.text, {});
				if (!color) continue;
				const size = typeof run.style.fontSize === 'number' ? run.style.fontSize / PX_TO_PT : baseSize;
				samples.push({ path: `${run.path}/color`, color, sizePx: size, bold: Boolean(run.style.bold) || bold, backdrop, source: 'override', colorPath: `${run.path}/color`, label: 'Colored text' });
			}
		}
	}
	for (const entry of composition.overlayShapes ?? [])
		if (entry.kind === 'shape') samples.push(...shapeTextSamples(context, entry, rec((context.slide.shapes as unknown[] | undefined)?.[entry.index]).text, `${context.path}/shapes/${entry.index}/text`, scale));
	// DD-26: the numeral of a step badge is drawn in the color readable on the primary, on a circle in the primary (renderSteps). A badge
	// with a check mark has no numeral; a ruled row's numeral (`numeral`) is text on the slide in the tag color, and is not a circle.
	const numeralColor = readableSchemeColor(design.colors.primary, { neutrals: design.neutrals, text: design.colors.text, background: design.colors.background }).hex;
	for (const step of composition.steps ?? [])
		for (const badge of step.badges)
			if (badge.label && !badge.check && !badge.numeral)
				samples.push({ path: pointerOfDotted(badge.path), color: numeralColor, sizePx: badge.fontSize / scale, bold: true, backdrop: { colors: [design.colors.primary], unknown: false }, source: 'default', label: 'Step number' });
	// Header and footer text is drawn in the muted text color at the slide edge.
	// DD-26: furniture over a picture panel is unmeasurable and dropped, as body text is (no fallback to the slide's colors).
	for (const part of composition.furniture?.parts ?? []) {
		if (part.type !== 'text') continue;
		const backdrop = resolveBackdrop([panels], part.box);
		if (backdrop)
			samples.push({ path: pointerOfDotted(part.sourcePath ?? part.path), color: design.colors.mutedText, sizePx: ((part as { fit?: { fontSize: number } }).fit?.fontSize ?? 13 * scale) / scale, bold: false, backdrop, source: 'default', label: part.kind === 'header' ? 'Header text' : 'Footer text' });
	}
	return samples;
}

/**
 * #1639: the surfaces whose picture is under their text with nothing that bounds its colors (no whole-frame overlay, and no fill that shows
 * around it, and no edge band over the whole text): one entry per surface, at the surface, or at its first text where a layout record's region has it. A chart there has its own note.
 */
function textOnPictureSurfaces(context: RuleSlide): string[] {
	const { design, composition } = context;
	if (!composition?.blockSurfaces?.length) return [];
	const layers = blockSurfaceLayers(design.colorScheme, resolveColorRoles(design.colorScheme, { variant: design.variant, background: design.colors.background }), composition.blockSurfaces, design.variables);
	const found = new Map<number, string>();
	for (const item of composition.items) {
		const index = item.blockSurface;
		if (index === undefined || found.has(index) || layers[index]!.backdrop !== 'unmeasurable' || !item.text && !item.quoteLayout && !item.metricLayout && !item.timelineLayout && item.field !== 'table') continue;
		const entry = composition.blockSurfaces[index]!;
		if (rec(entry.surface).image === undefined || pictureBand(context, index, textInkBox(item, context.measurement))) continue;
		found.set(index, entry.region === undefined ? `${pointerOfDotted(entry.path)}/surface` : pointerOfDotted(item.path));
	}
	return [...found.values()];
}

/**
 * #1697: the first chip of a slide that sits on a background picture shown without an overlay (`overlay: "none"`) in a color OPF chose: a tag's,
 * a number's or an icon's chip without a `fill` (its paint is then no authored reference, role `ref`) takes its color from the slide's ground
 * color, which the picture hides. A chip on a card or
 * another surface is on that surface's fill.
 */
function chipOnPicture(context: RuleSlide): { path: string; color: string } | undefined {
	const { design, composition } = context, image = composition?.backgroundImage;
	if (!composition || !image || image.overlay || image.scrims?.length || (image.opacity ?? 1) <= 0) return undefined;
	if (composition.tagChip && composition.tagChip.fill === undefined) return { path: pointerOfDotted(composition.tagChip.path), color: design.colors.primary };
	const onSlide = new Set(composition.items.filter((item) => item.blockSurface === undefined && !item.emphasis && !item.frameBox).map((item) => item.path));
	for (const item of composition.items) {
		if (!onSlide.has(item.path) || !item.text || !('listEntries' in item.text)) continue;
		for (const entry of item.text.listEntries) if (entry.numberChip && entry.numberChip.colors.chip.role !== 'ref') return { path: `${pointerOfDotted(item.path)}/${entry.index}`, color: entry.numberChip.colors.chip.hex };
	}
	for (const icon of composition.icons ?? [])
		if (icon.chip.shape !== 'none' && icon.colors.chip.role !== 'ref' && [...onSlide].some((path) => icon.owner === path || icon.owner.startsWith(`${path}.`))) return { path: pointerOfDotted(icon.path), color: icon.colors.chip.hex };
	return undefined;
}

const contrastRules: ValidationRule[] = [
	{
		info: contrastRule,
		also: [onImageRule],
		run(context) {
			const { thresholds } = context;
			for (const slide of context.slides) {
				const aggregated = new Map<string, { diagnostic: Finding; extra: number }>();
				const imageReported = { done: false };
				for (const sample of collectSamples(slide)) {
					const large = isLarge(sample.sizePx, sample.bold),
						needed = large ? thresholds.contrastLarge : thresholds.contrastNormal;
					// FR-20 (release lead, 2026-12-19): a chart's text on a picture surface that cannot be measured (DD-26's UNMEASURABLE) gets one
					// note that its contrast cannot be checked, as its colors do (opf/chart-color-contrast); its color is the one chosen for the fill.
					if (sample.chart && sample.backdrop.unknown && !sample.backdrop.colors.length) {
						context.report(onImageRule, {
							path: sample.path,
							slide,
							message: `The chart's text cannot be checked for contrast: the chart sits on a picture, whose colors the document does not give.`,
							help: 'Give the picture a whole-frame overlay (a scrim), or put the chart on a solid or gradient surface, so its text can be measured; until then check the chart on the picture yourself.',
							measured: { ratio: null, needed, textColor: sample.color },
						});
						continue;
					}
					const worst = worstContrast(sample.color, sample.backdrop);
					if (worst.ratio >= needed) continue;
					if (sample.backdrop.unknown) {
						// RR-105: text that stays below the threshold over every color the picture can show here is low contrast for certain:
						// a warning of its own for each such text, whatever the picture.
						const best = Math.max(...sample.backdrop.colors.map((color) => contrastRatio(sample.color, color)));
						if (best < needed) {
							context.report(onImageRule, {
								path: sample.path,
								slide,
								severity: 'warning',
								message: `${sample.label} color ${sample.color} is too faint on this background picture: over every color the picture can show here its contrast is at most ${best.toFixed(1)}:1, and ${needed}:1 is needed at this size.`,
								help: 'Set the background\'s tone (dark or light) so the text color follows the picture, give the text a readable color, or make the overlay strong enough for the text to read.',
								measured: { ratio: round(worst.ratio), best: round(best), needed, textColor: sample.color },
							});
							continue;
						}
						if (!imageReported.done) {
							imageReported.done = true;
							context.report(onImageRule, {
								path: sample.path,
								slide,
								message: `${sample.label} sits on a background picture. Contrast cannot be guaranteed from the document (against the lightest or darkest possible pixels it is as low as ${worst.ratio.toFixed(1)}:1; ${needed}:1 is needed at this size).`,
								help: `${slide.composition?.backgroundImage?.overlay ? 'Add' : 'Remove overlay: "none" so core draws its automatic scrim behind the text, add'} a full-frame overlay to the image background (design.background.image.overlay: a color and an opacity high enough that text passes on any picture), use a solid or gradient background behind text, or place text on a card.`,
								measured: { ratio: round(worst.ratio), needed, textColor: sample.color },
							});
						}
						continue;
					}
					const key = `${sample.source === 'default' ? 'default' : sample.path}|${sample.color}|${worst.against}|${large}`;
					const known = aggregated.get(key);
					if (known && sample.source === 'default') {
						known.extra++;
						continue;
					}
					const fixes: FindingFix[] = [];
					if (sample.colorPath) {
						const preferred = readableColor([slide.design.colors.text], sample.backdrop, needed);
						if (preferred !== undefined) {
							const value = preferred.toUpperCase() === slide.design.colors.text.toUpperCase() ? 'text' : preferred;
							// Not safe (OPF 0.35): it replaces a color the author wrote with one the check chose, so the slide looks different, and
							// other repairs keep the author's intent (a darker shade of the same hue, another background, removing the override). A
							// person chooses it; `fix` never applies it, even with `audits`.
							fixes.push({ id: 'use-readable-color', title: value === 'text' ? 'Use the slide text color' : `Use ${preferred}`, kind: 'patch', safe: false, patch: [{ op: 'replace', path: sample.colorPath, value }] });
						}
					}
					const diagnostic = context.report(contrastRule, {
						path: sample.path,
						slide,
						message: `${sample.label} color ${sample.color} on ${worst.against} has a contrast ratio of ${worst.ratio.toFixed(2)}:1; ${needed}:1 is needed for ${large ? 'large' : 'normal'} text.`,
						help: sample.chart
							? 'The engines draw the chart\'s text in the color that reads best on everything the chart stands on, and no color reaches the contrast needed on all of it (a backdrop that runs from light to dark). Put the chart on a card or a solid surface to fix it, or give the slide or surface a background of closer colors.'
							: sample.source === 'override'
								? 'Pick a color with enough contrast against the background, or remove this color override so the theme chooses a readable text color.'
								: 'The theme text color is unreadable on this background. Change the slide or deck background, the color scheme (dark1/light1), or give the text an explicit readable color.',
						measured: { ratio: round(worst.ratio), needed, large, sizePt: round(sample.sizePx * PX_TO_PT), textColor: sample.color, backgroundColor: worst.against },
						fixes,
					});
					if (sample.source === 'default') aggregated.set(key, { diagnostic, extra: 0 });
				}
				for (const path of textOnPictureSurfaces(slide))
					context.report(onImageRule, {
						path,
						slide,
						message: 'The text on this picture surface cannot be checked for contrast: the document does not give the colors of the picture under it.',
						help: 'Give the surface a whole-frame overlay (a scrim), or a fill with the picture at fit "contain" beside the text, so its text can be measured; until then check the text on the picture yourself.',
						measured: { ratio: null, needed: thresholds.contrastNormal },
					});
				const chip = chipOnPicture(slide);
				if (chip)
					context.report(onImageRule, {
						path: chip.path,
						slide,
						message: `The chip's color ${chip.color} was chosen for the slide's background color, not for the background picture it sits on, so it may not stand out there.`,
						help: "Set the chip's fill to a color that stands out on the picture, or give the background picture a whole-frame overlay.",
						measured: { ratio: null, needed: thresholds.contrastLarge, chipColor: chip.color },
					});
				// LH-02: text on a picture with core's automatic scrim reads at 4.5:1; the note says so, and how to choose otherwise.
				const scrim = slide.composition?.backgroundImage?.scrims?.[0];
				if (scrim && !imageReported.done) {
					const background = slide.composition!.backgroundImage!.path;
					context.report(onImageRule, {
						path: /^(slides\.\d+\.)?design\.background$/.test(background) ? pointerOfDotted(background) : `${slide.path}/title`,
						slide,
						message: `Text sits on a background picture. Core draws an automatic scrim behind it (the slide background color ${scrim.color} at ${Math.round(scrim.opacity * 100)}%, ${scrim.form === 'band' ? 'a band across the text' : `a gradient from the ${scrim.edge} edge`}), so it reads at ${scrim.target}:1 or better over ${scrim.basis === 'sampled' ? 'the picture under it' : 'any picture'}.`,
						help: 'Set design.background.image.overlay to choose your own scrim, or overlay: "none" to show the picture without one; contrast then depends on the picture.',
						measured: { ratio: round(scrim.contrast), needed: scrim.target, scrimOpacity: scrim.opacity, textColor: slide.design.colors.text },
					});
				}
				for (const { diagnostic, extra } of aggregated.values())
					if (extra) {
						diagnostic.message += ` ${extra} more text element${extra === 1 ? '' : 's'} on this slide ${extra === 1 ? 'has' : 'have'} the same problem.`;
						if (diagnostic.measured) diagnostic.measured.alsoAffected = extra;
					}
			}
		},
	},
];

const round = (value: number) => Math.round(value * 100) / 100;

// ----------------------------------------------------------------- alt text

const GENERIC_ALT = /^(image|picture|photo|photograph|graphic|img|icon|figure|screenshot|untitled|alt|alt text|logo)$/i;
const FILE_ALT = /(\.(png|jpe?g|gif|svg|webp|bmp|tiff?|heic|avif)$)|^(img|dsc|image|screenshot|screen shot|photo|pic)[ _-]?\d+/i;
const GENERIC_CHART_ALT = /^((a|an|the)\s+)?([a-z-]+\s+){0,2}(chart|graph|plot|diagram|figure)$/i;
const kindLabel = (kind: string) =>
	({ chart: 'Chart', image: 'Image', video: 'Video', model: '3D model', furniture: 'Header/footer image', speaker: 'Speaker photo', 'quote-photo': 'Quote photo', 'quote-logo': 'Quote logo', organization: 'Organization logo' })[kind] ?? 'Picture';

function altFixes(path: string, value: unknown): FindingFix[] {
	const decorative: FindingFix =
		typeof value === 'string'
			? { id: 'mark-decorative', title: 'Mark as decorative (empty alt)', kind: 'patch', safe: false, patch: [{ op: 'replace', path, value: { src: value, alt: '' } }] }
			: { id: 'mark-decorative', title: 'Mark as decorative (empty alt)', kind: 'patch', safe: false, patch: [{ op: 'add', path: `${path}/alt`, value: '' }] };
	return [{ id: 'focus-alt', title: 'Write alt text', kind: 'focus', safe: true, focus: { path, field: 'alt', value } }, decorative];
}

const altRules: ValidationRule[] = [
	{
		info: altRule,
		run(context) {
			const seen = new Set<string>();
			context.slides.forEach((slide, index) => {
				for (const ref of assetRefs(context.document, slide.slide, slide.path, index === 0)) {
					if (seen.has(ref.path)) continue;
					seen.add(ref.path);
					let alt = altOf(ref.value, context.document.assets, context.document.variables, context.document.template === true);
					if (ref.kind === 'video' && !alt) alt = typeof rec(ref.value).title === 'string' ? rec(ref.value).title : undefined;
					if (alt !== undefined && alt.trim() !== '') continue;
					if (alt === '') continue; // explicit decorative opt-out
					const hasText = alt !== undefined;
					const organization = ref.kind === 'organization' ? rec(Array.isArray(context.document.organization) ? context.document.organization[0] : context.document.organization).name : undefined;
					context.report(altRule, {
						path: ref.path,
						slide: ref.path.startsWith('/slides/') ? slide : undefined,
						message: `${kindLabel(ref.kind)} has ${hasText ? 'blank' : 'no'} alt text.`,
						help: `Describe what the ${ref.kind === 'organization' ? 'logo shows' : 'picture shows or why it is here'}${typeof organization === 'string' ? ` (for a logo, the organization name, ${organization}, is usually right)` : ''}, or set alt to "" if it is purely decorative.`,
						fixes: altFixes(ref.path, ref.value),
					});
				}
			});
		},
	},
	{
		info: poorAltRule,
		run(context) {
			const seen = new Set<string>();
			context.slides.forEach((slide, index) => {
				for (const ref of assetRefs(context.document, slide.slide, slide.path, index === 0)) {
					if (seen.has(ref.path)) continue;
					seen.add(ref.path);
					const alt = altOf(ref.value, context.document.assets, context.document.variables, context.document.template === true)?.trim();
					if (!alt) continue;
					const source = sourceOfAsset(ref.value);
					const problem =
						GENERIC_ALT.test(alt) ? 'is a generic word' : FILE_ALT.test(alt) ? 'looks like a file name' : /^(https?:\/\/|data:|www\.)/i.test(alt) || (source && alt === source) ? 'is a URL' : /^(image|picture|photo|graphic) of\b/i.test(alt) ? 'starts with "image of", which a screen reader already announces' : alt.length > 250 ? `is ${alt.length} characters long; aim for a sentence or two` : undefined;
					if (!problem) continue;
					context.report(poorAltRule, {
						path: `${ref.path}${typeof ref.value === 'object' ? '/alt' : ''}`,
						slide: ref.path.startsWith('/slides/') ? slide : undefined,
						message: `${kindLabel(ref.kind)} alt text ${JSON.stringify(alt.length > 60 ? `${alt.slice(0, 57)}...` : alt)} ${problem}.`,
						help: 'Write what a person who cannot see the picture needs to know, in plain words and without a leading "image of".',
						fixes: [{ id: 'focus-alt', title: 'Edit alt text', kind: 'focus', safe: true, focus: { path: ref.path, field: 'alt', value: ref.value } }],
					});
				}
				for (const payload of slidePayloads(slide.slide, slide.path)) {
					const chart = rec(payload.node.chart);
					const alt = typeof chart.alt === 'string' ? chart.alt.trim() : '';
					if (!alt) continue;
					const problem = GENERIC_ALT.test(alt) || GENERIC_CHART_ALT.test(alt) ? 'is a generic word, not what the data shows' : /^(https?:\/\/|data:|www\.)/i.test(alt) ? 'is a URL' : /^(image|picture|photo|graphic|chart|graph) of\b/i.test(alt) ? 'starts with "chart of" or "image of", which a screen reader already announces' : alt.length > 250 ? `is ${alt.length} characters long; aim for a sentence or two` : undefined;
					if (!problem) continue;
					const path = `${payload.path}/chart/alt`;
					if (seen.has(path)) continue;
					seen.add(path);
					context.report(poorAltRule, {
						path,
						slide,
						message: `Chart alt text ${JSON.stringify(alt.length > 60 ? `${alt.slice(0, 57)}...` : alt)} ${problem}.`,
						help: 'State what the chart shows: its point and the key numbers, in a sentence or two.',
						fixes: [{ id: 'focus-alt', title: 'Edit alt text', kind: 'focus', safe: true, focus: { path: `${payload.path}/chart`, field: 'alt', value: chart.alt } }],
					});
				}
			});
		},
	},
];

// -------------------------------------------------------------- slide titles

const titleRules: ValidationRule[] = [
	{
		info: missingTitleRule,
		run(context) {
			for (const slide of context.slides) {
				const title = slide.slide.title;
				// A title is a string or TextRun[]; either counts by its plain text.
				if ((typeof title === 'string' || Array.isArray(title)) && plainText(title).trim() !== '') continue;
				context.report(missingTitleRule, {
					path: slide.path,
					slide,
					message: `Slide ${slide.index + 1} has no title.`,
					help: 'Give the slide a short, specific title. If the design has no room for a visible title, keep it short; the title also names the slide for assistive technology.',
					fixes: [{ id: 'focus-title', title: 'Write a title', kind: 'focus', safe: true, focus: { path: `${slide.path}/title`, field: 'title' } }],
				});
			}
		},
	},
	{
		info: duplicateTitleRule,
		run(context) {
			const first = new Map<string, number>();
			for (const slide of context.slides) {
				const title = typeof slide.slide.title === 'string' || Array.isArray(slide.slide.title) ? plainText(slide.slide.title).trim().replace(/\s+/g, ' ').toLowerCase() : '';
				if (!title) continue;
				const earlier = first.get(title);
				if (earlier === undefined) first.set(title, slide.index);
				else
					context.report(duplicateTitleRule, {
						path: `${slide.path}/title`,
						slide,
						message: `Slide ${slide.index + 1} has the same title as slide ${earlier + 1}: ${JSON.stringify(plainText(slide.slide.title).trim())}.`,
						help: 'Make the titles distinct so each slide can be told apart in an outline or by assistive technology.',
						fixes: [{ id: 'focus-title', title: 'Edit the title', kind: 'focus', safe: true, focus: { path: `${slide.path}/title`, field: 'title' } }],
					});
			}
		},
	},
];

// -------------------------------------------------------------- reading order

const readingOrderRules: ValidationRule[] = [
	{
		info: readingOrderRule,
		run(context) {
			for (const slide of context.slides) {
				const composition = slide.composition;
				if (!composition) continue;
				const body = composition.items.filter((item) => !['title', 'subtitle', 'tag'].includes(item.field));
				const title = composition.items.find((item) => item.field === 'title');
				// Above means over the title's own columns: content in a column beside the title (a title and a list side by side) is
				// read after it left to right, whatever its height.
				const isAbove = (item: (typeof body)[number]) => item.box.y + item.box.height <= title!.box.y + 1 && item.box.x < title!.box.x + title!.box.width && title!.box.x < item.box.x + item.box.width;
				// OPF 0.38.2: a layout with a picture at the slide's edge beside its title puts it at the top of a slide taller than it is wide.
				const isTopPicture = (item: (typeof body)[number]) => composition.height > composition.width && (item.field === 'image' || item.field === 'video') && item.box.y <= 0 && item.box.x <= 0 && item.box.width >= composition.width;
				// OPF 0.40: a title the design sets under its content (design.title.position "bottom") is read first and drawn last on purpose.
				const above = title && composition.design.title?.position !== 'bottom' && body.find((item) => isAbove(item) && !isTopPicture(item));
				if (above) {
					context.report(readingOrderRule, {
						path: pointerOfDotted(above.path),
						slide,
						message: `Content ${JSON.stringify(shortField(above.path))} is drawn above the title but is read after it.`,
						help: 'Move the title above the content or change the layout so the title is the first thing on the slide.',
					});
				}
				if (body.length < 2) continue;
				// OPF 0.19: on a template slide the expected order is the binding order (the regions in reading order, then the
				// blocks of each region, a grid row by row), not the visual order of the boxes: side-by-side regions and a
				// group's picture over its caption read region by region and block by block. Placed images and the row below
				// the grid are not in a region and are not compared.
				const regions = composition.regions;
				const ordered = regions ? body.filter((item) => item.region !== undefined) : body;
				if (ordered.length < 2) continue;
				const visual = regions ? bindingOrder(ordered, regions) : visualOrder(ordered, slide.rtl, undefined, placedCells(slide));
				const composed = ordered.map((item) => item.path);
				const index = composed.findIndex((path, i) => path !== visual[i]);
				if (index < 0) continue;
				const name = (path: string) => shortField(path);
				context.report(readingOrderRule, {
					path: pointerOfDotted(composed[index]!),
					slide,
					message: `Reading order differs from visual order: ${JSON.stringify(name(composed[index]!))} is read at ${ordinal(index)} but appears at ${ordinal(visual.indexOf(composed[index]!))}. Composed order: ${composed.map(name).join(', ')}; visual order: ${visual.map(name).join(', ')}.`,
					help: "Reorder the blocks (or place them in other cells of the slide's grid) so the composed order follows the visual order, or use blocks with an explicit composition instead of cells.",
					measured: { firstMismatch: index, composed: composed.length },
				});
			}
		},
	},
];

/** A template slide's items in binding order: by region (reading order), then by the block that holds them, then as composed. */
function bindingOrder(items: readonly { path: string; region?: string }[], regions: readonly { name: string; content: readonly string[]; overflow?: readonly string[] }[]): string[] {
	const rank = new Map(regions.map((region, index) => [region.name, index]));
	const blockRank = (item: { path: string; region?: string }) => {
		const region = regions.find((entry) => entry.name === item.region);
		const blocks = region ? [...region.content, ...(region.overflow ?? [])] : [];
		const found = blocks.findIndex((block) => item.path === block || item.path.startsWith(`${block}.`));
		return found < 0 ? blocks.length : found;
	};
	return items
		.map((item, index) => ({ item, index, region: rank.get(item.region ?? '') ?? regions.length, block: blockRank(item) }))
		.sort((a, b) => a.region - b.region || a.block - b.block || a.index - b.index)
		.map((entry) => entry.item.path);
}
type Placed = { path: string; box: { x: number; y: number; width: number; height: number } };
/** The cell a block was given, for a block whose own anchor places it inside that cell (its box only says where the anchor moved it). */
type CellOf = (blockPath: string, box: Placed['box']) => Placed['box'] | undefined;
/**
 * FR-14 (row alignment): a block the author places in its cell (its own `anchor` y: a card at the middle or the foot of its row), or a
 * group whose own `composition.anchor` y places its blocks lower in their card, is read where its cell is, not where the anchor moved it
 * inside the cell: the cell of its container's flow that holds the block's box. So is any group: beside a card with a much longer heading,
 * the texts of a short card end above the middle of the long card's, and the drawn texts alone would look like two rows.
 */
function placedCells(slide: RuleSlide): CellOf | undefined {
	const flows = slide.composition?.flows;
	if (!flows?.length) return undefined;
	return (blockPath, box) => {
		const recordOf = (value: unknown): Record<string, unknown> | undefined => typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
		let block: unknown = slide.slide;
		for (const part of blockPath.split('.').slice(2)) block = Array.isArray(block) ? block[Number(part)] : recordOf(block)?.[part];
		const own = recordOf(block);
		if (!Array.isArray(own?.blocks) && recordOf(own?.anchor)?.y === undefined && recordOf(recordOf(own?.composition)?.anchor)?.y === undefined) return undefined;
		const flow = flows.find((entry) => entry.path === blockPath.slice(0, blockPath.lastIndexOf('.blocks.')));
		if (!flow) return undefined;
		const x = box.x + box.width / 2, y = box.y + box.height / 2;
		const column = flow.columns.find((track) => x >= flow.box.x + track.offset - 0.5 && x <= flow.box.x + track.offset + track.size + 0.5);
		const row = flow.rows.find((track) => y >= flow.box.y + track.offset - 0.5 && y <= flow.box.y + track.offset + track.size + 0.5);
		return column && row ? { x: flow.box.x + column.offset, y: flow.box.y + row.offset, width: column.size, height: row.size } : undefined;
	};
}
function visualOrder(items: readonly Placed[], rtl: boolean, base = items[0]?.path.match(/^slides\.\d+/)?.[0] ?? '', cellOf?: CellOf): string[] {
	// RR-105: a block is one unit of the reading order: the blocks of a slide (or of a group) are ordered by the boxes that hold them, and
	// a group's own items are read before the next block, in their own visual order. Three team cards side by side read card by card
	// (picture, then name), not all pictures first.
	const units = new Map<string, Placed[]>();
	for (const item of items) {
		const rest = item.path.startsWith(`${base}.`) ? item.path.slice(base.length + 1) : '';
		const key = /^blocks\.\d+/.exec(rest)?.[0] ?? rest.split('.')[0] ?? '';
		(units.get(key) ?? units.set(key, []).get(key)!).push(item);
	}
	if (units.has('')) return flatOrder(items, rtl);
	if (units.size === 1) return visualOrder(items, rtl, `${base}.${[...units.keys()][0]}`, cellOf);
	const placed = [...units].map(([key, members]) => {
		const left = Math.min(...members.map((item) => item.box.x)), top = Math.min(...members.map((item) => item.box.y));
		const right = Math.max(...members.map((item) => item.box.x + item.box.width)), bottom = Math.max(...members.map((item) => item.box.y + item.box.height));
		const box = { x: left, y: top, width: right - left, height: bottom - top };
		return { path: key, members, box: cellOf?.(`${base}.${key}`, box) ?? box };
	});
	const order = flatOrder(placed, rtl);
	return order.flatMap((key) => {
		const unit = placed.find((entry) => entry.path === key)!;
		return unit.members.length > 1 ? visualOrder(unit.members, rtl, `${base}.${key}`, cellOf) : unit.members.map((item) => item.path);
	});
}
function flatOrder(items: readonly Placed[], rtl: boolean): string[] {
	// The same ordering composeSlide uses for the cells of a slide's grid. A right-to-left deck's boxes may be mirrored (or, before the
	// mirroring lands, not), so only the row order is checked there: each row keeps its composed order.
	if (rtl) return readingRows(items).flatMap((row) => row.map((item) => item.path));
	return visualReadingOrder(items).map((item) => item.path);
}
const shortField = (path: string) => path.replace(/^slides\.\d+\./, '');
const ordinal = (index: number) => `position ${index + 1}`;

// ----------------------------------------------------------------- link text

const GENERIC_LINKS = new Set(['click here', 'click', 'here', 'link', 'this link', 'this', 'read more', 'more', 'learn more', 'see more', 'more info', 'more information', 'details', 'download', 'url', 'website', 'web site', 'page', 'this page', 'visit', 'go']);
const linkRules: ValidationRule[] = [
	{
		info: linkRule,
		run(context) {
			for (const slide of context.slides)
				for (const tv of slide.texts) {
					if (typeof tv.value === 'string') continue;
					const runs = runsOf(tv);
					for (let i = 0; i < runs.length; i++) {
						const run = runs[i]!;
						const link = run.style.link;
						if (typeof link !== 'string') continue;
						let text = run.text;
						let last = i;
						while (runs[last + 1] && runs[last + 1]!.style.link === link) text += runs[++last]!.text;
						const normalized = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
						const problem = !text.trim() ? 'is blank' : GENERIC_LINKS.has(normalized) ? 'is generic' : /^(https?:\/\/|www\.)\S{30,}$/i.test(text.trim()) ? 'is a long raw URL' : undefined;
						i = last;
						if (!problem) continue;
						context.report(linkRule, {
							path: run.path,
							slide,
							message: `Link text ${JSON.stringify(text.trim().slice(0, 50))} ${problem}; the destination is ${link.length > 60 ? `${link.slice(0, 57)}...` : link}.`,
							help: 'Use text that names the destination or action, for example "Q3 financial results (PDF)", instead of "click here".',
							fixes: [{ id: 'focus-link', title: 'Edit the text', kind: 'focus', safe: true, focus: { path: run.valuePath, field: 'link', value: link } }],
						});
					}
				}
		},
	},
];

// ------------------------------------------------------- charts and language

/** The deck roles and variables a `chart.colors` entry resolves against. */
const chartColorContext = (design: ResolvedDesign) => ({
	roles: { primary: design.colors.primary, secondary: design.colors.secondary, accent: design.colors.accent, background: design.colors.background, surface: design.colors.surface, text: design.colors.text, textSecondary: design.colors.mutedText },
	variables: design.variables,
});

/**
 * FR-20: what a chart's marks stand on. `fill` is the one color the engines judge and shade the chart against: the card for a chart in a
 * card, else the slide background (no chart has a panel, LH-105). `backdrop` is what the contrast rule measures, through the DD-26
 * sources opf/text-contrast uses: the card, else the slide backdrop under the chart box (every color a gradient takes there) with the
 * back-layer shapes over it; `undefined` when it cannot be measured (a picture). Without a composed chart item it is the slide background.
 * `engine` is the backdrop the engines shade an authored color against under `colorContrast: adjust` (a chart on a block, group or region
 * surface: every color of it, or `unmeasurable`); without it they shade against `fill` alone.
 */
function chartBackdrop(slide: RuleSlide, payloadPath: string, compose: boolean): { fill: string; backdrop?: BackdropSample; card: boolean; engine?: ChartBackdrop } {
	const background = slide.design.colors.background;
	const item = compose ? slide.composition?.items.find((entry) => (entry.field === 'chart' || entry.type === 'chart') && [payloadPath, `${payloadPath}/chart`].includes(pointerOfDotted(entry.path))) : undefined;
	// FR-14: a chart on a block's, group's or region's own surface stands on that surface (core blockSurfaceLayers, as the engines draw it):
	// its fill, every color of a gradient or translucent fill over what is behind it; a picture surface is unmeasurable; a surface with no fill
	// leaves the slide below. Its frameBox is the surface's own frame, not a card.
	const surfaces = slide.composition?.blockSurfaces;
	if (item?.blockSurface !== undefined && surfaces?.length) {
		const design = slide.design;
		const layer = blockSurfaceLayers(design.colorScheme, resolveColorRoles(design.colorScheme, { variant: design.variant, background: design.colors.background }), surfaces, design.variables)[item.blockSurface];
		const fill = layer?.on?.fill ?? background;
		// FR-20 (owner, 2026-12-19): `engine` is what the engines shade an adjusted color against (core chartPaletteForFill's backdrop).
		if (layer?.backdrop === 'unmeasurable') return { fill, card: true, engine: 'unmeasurable' };
		if (layer?.backdrop) return { fill, backdrop: { colors: layer.backdrop, unknown: false }, card: true, engine: layer.backdrop };
	}
	if (item?.frameBox && item.blockSurface === undefined) {
		const card = slide.design.neutrals.card.hex;
		return { fill: card, backdrop: { colors: [card], unknown: false }, card: true };
	}
	if (!item) return { fill: background, backdrop: { colors: [background], unknown: false }, card: false };
	// FR-20 (schema review H1/M2): a chart on the slide stands on every color of the slide background (core chartItemBackdrop and
	// slideChartBackdrop, as the engines decide it): adjust shades against all of them, or keeps the color as written on a picture without a
	// whole-frame scrim; with one, the scrim over white and over black is what it is measured against.
	const engine = chartItemBackdrop(item, undefined, slideChartText(slide));
	if (engine === 'unmeasurable') return { fill: background, card: false, engine };
	if (engine && slide.composition?.backgroundImage) return { fill: background, backdrop: { colors: [...engine], unknown: false }, card: false, engine };
	const backdrop = resolveBackdrop([backLayerSource(slide, (box) => slideBackdrop(slide, box))], item.box);
	return { fill: background, backdrop: backdrop && !backdrop.unknown ? backdrop : undefined, card: false, ...(engine !== undefined ? { engine } : {}) };
}

/** OPF 0.40: the names of a chart's plotted series, which `series[].name` names. */
function plottedSeries(chart: Rec, document: unknown): string[] {
	const resolved = Array.isArray(chart.series) ? resolveChartData(chart, document) : undefined;
	return resolved?.ok ? resolved.columns.slice(resolved.hasX ? 2 : 1).map(String) : [];
}

/** OPF 0.40: the entries of `chart.series` a chart draws. */
const seriesEntries = (chart: Rec): { series: Rec; index: number }[] => Array.isArray(chart.series) && chartTakesStyle(chart.type) ? chart.series.map((entry: unknown, index: number) => ({ series: rec(entry), index })) : [];

/**
 * FR-20: a chart's authored colors with where each one is written: every `colors` entry, then the series' own (`names` in plotted order; `slot`
 * is the series' place in the palette), then `highlight.color` and `highlight.mutedColor`.
 */
function authoredChartColors(chart: Rec, at: string, names: readonly string[] = []): { entry: unknown; path: string; label: string; muted: boolean; slot?: number }[] {
	const highlight = rec(chart.highlight);
	const base = `${at}/chart`;
	return [
		...(Array.isArray(chart.colors) ? chart.colors.map((entry: unknown, index: number) => ({ entry, path: `${base}/colors/${index}`, label: `Chart color ${index + 1}`, muted: false, slot: index })) : []),
		...seriesEntries(chart).flatMap(({ series, index }) => {
			const line = chartSeriesRole(chart, String(series.name), names) === 'line', stroke = rec(series.stroke).color, slot = names.indexOf(String(series.name));
			// An outline shows a pale fill's edge, so the fill alone need not stand out.
			const own = line || stroke !== undefined ? { entry: stroke, path: `${base}/series/${index}/stroke/color` } : { entry: series.fill, path: `${base}/series/${index}/fill` };
			return own.entry === undefined || own.entry === 'none' ? [] : [{ ...own, label: `The color of the series ${JSON.stringify(series.name)}`, muted: false, ...(slot >= 0 && (line || stroke === undefined) ? { slot } : {}) }];
		}),
		...(highlight.color !== undefined ? [{ entry: highlight.color, path: `${base}/highlight/color`, label: 'The highlight color', muted: false }] : []),
		...(highlight.mutedColor !== undefined ? [{ entry: highlight.mutedColor, path: `${base}/highlight/mutedColor`, label: 'The muted color', muted: true }] : []),
	];
}

// 0.38: a stock chart's four series are drawn as up and down bars in the positive and negative colors, not in the palette.
const chartSkip = /(histogram|box|pareto|waterfall|world|map|stock)/;
// 0.38: a sunburst takes one palette color per top-level branch (its distinct categories).
const perCategory = /(pie|doughnut|treemap|funnel|sunburst)/;
// LH-161: only a circle has a last slice beside the first.
const circular = /(pie|doughnut)/;

const chartRules: ValidationRule[] = [
	{
		info: chartColorRule,
		run(context) {
			for (const slide of context.slides)
				for (const payload of slidePayloads(slide.slide, slide.path)) {
					const chart = rec(payload.node.chart);
					// RR-54: inline data, a dataset reference and the series mapping resolve to [category, (x,) ...series].
					const resolved = resolveChartData(chart, context.document);
					if (!resolved.ok) continue;
					const data = { columns: resolved.columns.filter((_, index) => !(resolved.hasX && index === 1)), rows: resolved.rows };
					const type = String(chart.type ?? '').toLowerCase();
					if (chartSkip.test(type)) continue;
					const slices = perCategory.test(type);
					const count = slices ? (type === 'sunburst' ? new Set(data.rows.map((row) => String(row[0] ?? ''))).size : data.rows.length) : data.columns.length - 1;
					if (count < 2) continue;
					// LH-105: a chart has no panel; its series stand on the slide background, softened as the engines draw them. FR-14: on a surface
					// of its own (or its group's or region's), on the surface's fill.
					const design = chartDesign(slide, payload.path);
					const surface = design.colors.background;
					const paletteContext = chartColorContext(design), colors = slices ? chart.colors : chartSeriesColors(chart, data.columns.slice(1).map(String));
					const palette = chartPaletteForFill(surface, context.chartPalette ?? chartSeriesPalette(slide.design.colorScheme, colors, paletteContext), { legible: context.chartPalette === undefined ? chartSchemeSeries(colors, slide.design.colorScheme, paletteContext) : undefined, soften: context.chartPalette === undefined, asWritten: chartColorsAsWritten(chart) });
					if (!palette.length) continue;
					// LH-161: a pie's or doughnut's last slice is moved off the first (at most 20 L*) when they would read as one tone, else every slice gets a
					// surface-colored border, which separates the pair by shape (core chartSlicePlan), as the engines draw it.
					const slicePlan = circular.test(type) && context.chartPalette === undefined ? chartSlicePlan(surface, palette, count, { legible: chartSchemeSeries(chart.colors, slide.design.colorScheme, paletteContext) }) : undefined;
					const drawn = slicePlan?.colors ?? palette;
					const used = Array.from({ length: Math.min(count, 24) }, (_, i) => drawn[i % drawn.length]!);
					const pairs: { a: number; b: number; model: string; difference: number }[] = [];
					for (let a = 0; a < used.length; a++)
						for (let b = a + 1; b < used.length; b++) {
							let worst = { model: 'normal vision', difference: colorDifference(used[a]!, used[b]!) };
							for (const model of visionModels) {
								const difference = colorDifference(simulateVision(used[a]!, model), simulateVision(used[b]!, model));
								if (difference < worst.difference) worst = { model, difference };
							}
							if (worst.difference < context.thresholds.minSeriesColorDifference) pairs.push({ a, b, ...worst });
							// LH-35: neighboring series (and a pie's neighboring slices, the last beside the first) also differ in lightness, the cue that
							// survives without hue: under the engines' own step (CHART_SERIES_MIN_LIGHTNESS_STEP, 11 L*) they read as one tone.
							else if (b === a + 1 || (circular.test(type) && !slicePlan?.bordered && a === 0 && b === used.length - 1 && used.length > 2)) {
								const lightness = lightnessDifference(used[a]!, used[b]!);
								if (lightness < CHART_SERIES_MIN_LIGHTNESS_STEP) pairs.push({ a, b, model: 'lightness', difference: lightness });
							}
						}
					const cycles = count > palette.length;
					if (!pairs.length && !cycles) continue;
					pairs.sort((x, y) => x.difference - y.difference);
					const names = slices ? (type === 'sunburst' ? [...new Set(data.rows.map((row: unknown[]) => String(row?.[0] ?? '')))] : data.rows.map((row: unknown[]) => String(row?.[0] ?? ''))) : data.columns.slice(1).map(String);
					const describe = (p: (typeof pairs)[number]) => `${JSON.stringify(names[p.a] ?? `#${p.a + 1}`)} and ${JSON.stringify(names[p.b] ?? `#${p.b + 1}`)} (${p.model}, difference ${p.difference.toFixed(1)})`;
					context.report(chartColorRule, {
						path: `${payload.path === slide.path ? slide.path : payload.path}/chart`,
						slide,
						message: `${slices ? 'Slices' : 'Series'} may be hard to tell apart without color: ${pairs.slice(0, 3).map(describe).join('; ')}${cycles ? `${pairs.length ? '; ' : ''}${count} ${slices ? 'slices' : 'series'} exceed the ${palette.length}-color palette, so colors repeat` : ''}.`,
						help: 'Show fewer series per chart (split into two charts), state the key values in the slide text or a table next to the chart, or choose a chart type whose categories sit on an axis instead of in a legend.',
						measured: { series: count, confusablePairs: pairs.length, minDifference: pairs[0] ? round(pairs[0].difference) : null },
					});
				}
		},
	},
	{
		info: chartColorsRule,
		run(context) {
			for (const slide of context.slides)
				for (const payload of slidePayloads(slide.slide, slide.path)) {
					const chart = rec(payload.node.chart);
					const names = plottedSeries(chart, context.document), entries = authoredChartColors(chart, payload.path === slide.path ? slide.path : payload.path, names);
					if (!entries.length) continue;
					// FR-20: measured against what the chart stands on (chartBackdrop: the card, else the backdrop under the chart box).
					const { fill, backdrop, card, engine } = chartBackdrop(slide, payload.path, true);
					// FR-20: an authored color is drawn as written (colorContrast: as-written, the default) or lighter or darker at 3:1 (adjust).
					const asWritten = chartColorsAsWritten(chart);
					const design = chartDesign(slide, payload.path);
					const colorContext = chartColorContext(design);
					const resolved = resolveChartColors(entries.map(({ entry }) => entry), slide.design.colorScheme, colorContext);
					const base = `${payload.path === slide.path ? slide.path : payload.path}/chart`;
					if (!backdrop) {
						// FR-20 (owner, 2026-12-19, defect 1): on a picture without a whole-frame scrim the colors cannot be measured; say so once per chart.
						if (!resolved.some((color) => color !== undefined && color.length !== 9)) continue;
						context.report(chartColorsRule, {
							path: base,
							slide,
							message: `The chart's colors cannot be checked for contrast: the chart sits on a picture, whose colors the document does not give${asWritten ? '' : ', so colorContrast: adjust draws them as written'}.`,
							help: 'Give the picture a whole-frame overlay (a scrim), or put the chart on a solid or gradient surface, so its colors can be measured; until then check the chart on the picture yourself.',
							measured: { contrast: null, panel: null },
						});
						continue;
					}
					// FR-20 (owner, 2026-12-19, defect 4): under adjust the color measured is the one the engines draw (core chartPaletteForFill and
					// chartHighlightColors with the same backdrop), against every color of the backdrop.
					const scheme = slide.design.colorScheme;
					const drawnPalette = asWritten ? undefined : chartPaletteForFill(fill, chartSeriesPalette(scheme, chartSeriesColors(chart, names), colorContext), { legible: chartSchemeSeries(chartSeriesColors(chart, names), scheme, colorContext), ...(engine !== undefined ? { backdrop: engine } : {}) });
					const drawnAccent = asWritten ? undefined : chartHighlightColors(fill, design.colors.primary, design.colors.text, chartHighlightAuthored(chart, scheme, colorContext, engine)).accent;
					resolved.forEach((color, index) => {
						const { path, label, muted, slot } = entries[index]!;
						// Unresolved colors are opf/chart-color-unresolved; translucent ones are not measured.
						if (color === undefined || color.length === 9) return;
						const floor = muted ? CHART_HIGHLIGHT_MUTED_MIN_CONTRAST : 3;
						const drawn = (muted || /\/stroke\/color$/.test(path) && slot === undefined ? undefined : slot !== undefined ? drawnPalette?.[slot] : drawnAccent) ?? color;
						const drawnHex = normalizeHexColor(drawn) ?? drawn;
						const worst = worstContrast(drawnHex, backdrop);
						if (worst.ratio >= floor) return;
						const shadedFrom = !muted && !asWritten && drawnHex.toUpperCase() !== color.toUpperCase();
						const surface = normalizeHexColor(worst.against) ?? worst.against;
						const where = card ? `the card the chart sits in (${surface})` : backdrop.colors.length > 1 ? `the background under the chart (${surface}, its least contrasting point)` : `the slide background (${surface})`;
						const short = card ? 'the card' : 'the background under the chart';
						context.report(chartColorsRule, {
							path,
							slide,
							message: muted
								? `${label} (${color}) has ${worst.ratio.toFixed(1)}:1 contrast against ${where}, under the ${CHART_HIGHLIGHT_MUTED_MIN_CONTRAST}:1 the default muted color keeps, so the marks that are not highlighted may not be seen.`
								: asWritten
									? `${label} (${color}) has ${worst.ratio.toFixed(1)}:1 contrast against ${where}; it is drawn as written, under the 3:1 a chart mark needs to be seen.`
									: `${label} (${color}) is drawn as ${drawnHex}${shadedFrom ? ', shaded from the written color (colorContrast: adjust),' : ' (colorContrast: adjust)'} and has ${worst.ratio.toFixed(1)}:1 contrast against ${where}, under the 3:1 a chart mark needs: ${engine !== undefined ? `no one shade reaches 3:1 against every part of ${short}${shadedFrom ? '' : ' and keeps the series apart, so it is drawn as written'}` : `it is shaded against ${normalizeHexColor(fill) ?? fill} alone, and this background varies`}.`,
							help: muted
								? `Choose a muted color with at least ${CHART_HIGHLIGHT_MUTED_MIN_CONTRAST}:1 contrast against ${short}, or leave mutedColor out to use the default.`
								: asWritten
									? `Choose a color with at least 3:1 contrast against ${short}, or set chart.colorContrast to "adjust" to draw it lighter or darker until it has.`
									: `Choose a color that already has at least 3:1 contrast against every part of ${short}, or put the chart on a background of fewer colors, so the chart shows a color that holds everywhere.`,
							measured: { contrast: round(worst.ratio), panel: surface, ...(asWritten || muted ? {} : { drawn: drawnHex }) },
						});
					});
				}
		},
	},
	{
		info: chartColorUnresolvedRule,
		run(context) {
			for (const slide of context.slides)
				for (const payload of slidePayloads(slide.slide, slide.path)) {
					const chart = rec(payload.node.chart);
					const root = payload.path === slide.path ? slide.path : payload.path;
					// #1737: the strokes of reference lines and error bars name a color too.
					const strokes = (['referenceLines', 'errorBars'] as const).flatMap((field) =>
						(Array.isArray(chart[field]) ? chart[field] : []).flatMap((line, index) => {
							const color = rec(rec(line).stroke).color;
							return color === undefined ? [] : [{ entry: color, path: `${root}/chart/${field}/${index}/stroke/color`, label: `The stroke color of ${field === 'errorBars' ? 'error bars' : 'reference line'} ${index + 1}`, muted: false, stroke: true }];
						}));
					// OPF 0.40: the lines and labels of the axes, the markers and labels of single series, and the chart's labels.
					const part = (entry: unknown, at: string, label: string) => entry === undefined || entry === 'none' ? [] : [{ entry, path: `${root}/chart/${at}`, label, muted: false, stroke: true }];
					const labelParts = (labels: Rec, at: string, whose: string) => [...part(labels.color, `${at}/color`, `The color of ${whose}`), ...part(labels.chip, `${at}/chip`, `The box color of ${whose}`)];
					const styles = !chartTakesStyle(chart.type) ? [] : (['category', 'value', 'secondary'] as const).flatMap((axis) => {
						const style = rec(rec(chart.axes)[axis]);
						return (['gridlines', 'labels', 'line'] as const).flatMap((key) => part(rec(style[key]).color, `axes/${axis}/${key}/color`, `The color of the ${axis} axis's ${key}`));
					});
					styles.push(...seriesEntries(chart).flatMap(({ series, index }) => [...part(rec(series.marker).fill, `series/${index}/marker/fill`, `The marker color of the series ${JSON.stringify(series.name)}`), ...labelParts(rec(series.dataLabels), `series/${index}/dataLabels`, `the labels of the series ${JSON.stringify(series.name)}`)]), ...labelParts(rec(chart.dataLabels), 'dataLabels', 'the data labels'));
					const entries = [...authoredChartColors(chart, root).map((entry) => ({ ...entry, stroke: false })), ...strokes, ...styles];
					if (!entries.length) continue;
					const resolved = resolveChartColors(entries.map(({ entry }) => entry), slide.design.colorScheme, chartColorContext(chartDesign(slide, payload.path)));
					resolved.forEach((color, index) => {
						if (color !== undefined) return;
						const { entry, path, label, muted, stroke } = entries[index]!;
						const instead = stroke ? /stroke\/color$|gridlines|line\/color$/.test(path) ? 'the default line color is used' : 'the default color is used' : muted ? 'the default muted color is used' : label === 'The highlight color' ? 'the primary color is used' : 'the palette color of that position is used';
						context.report(chartColorUnresolvedRule, {
							path,
							slide,
							message: `${label} (${JSON.stringify(entry)}) cannot be resolved, so ${instead}.`,
							help: 'Use a hex color, a color-scheme name such as "accent2", or the id of a color variable the deck defines (var:<id>).',
						});
					});
				}
		},
	},
	{
		info: chartAltRule,
		run(context) {
			for (const slide of context.slides) {
				const payloads = slidePayloads(slide.slide, slide.path).filter((p) => !p.node.blocks && !p.node.composition || p.root);
				const charts = payloads.filter((p) => p.node.chart !== undefined);
				if (!charts.length) continue;
				const textual = (p: { node: Rec }) => ['text', 'list', 'bullets', 'table', 'quote', 'metric', 'timeline'].some((field) => p.node[field] !== undefined && p.node[field] !== '' && !(Array.isArray(p.node[field]) && p.node[field].length === 0));
				const textBeside = payloads.some(textual) || ((typeof slide.slide.subtitle === 'string' || Array.isArray(slide.slide.subtitle)) && plainText(slide.slide.subtitle).trim() !== '');
				const where = (chart: (typeof charts)[number]) => (charts.length > 1 ? `chart ${charts.indexOf(chart) + 1} on slide ${slide.index + 1}` : `chart on slide ${slide.index + 1}`);
				const focusAlt = (chart: (typeof charts)[number]): FindingFix => ({ id: 'focus-alt', title: 'Write alt text', kind: 'focus', safe: true, focus: { path: `${chart.path}/chart`, field: 'alt', value: rec(chart.node.chart).alt } });
				let reported = false;
				for (const chart of charts) {
					const alt = rec(chart.node.chart).alt;
					if (typeof alt === 'string' && alt.trim() !== '') continue;
					if (alt === '') {
						context.report(chartAltRule, {
							path: `${chart.path}/chart/alt`,
							slide,
							message: `The ${where(chart)} is marked decorative (empty alt), so assistive technology skips it.`,
							help: 'Keep the empty alt only if the chart adds nothing the slide text does not already say. Otherwise describe what it shows: its point and the key numbers.',
							fixes: [focusAlt(chart)],
						});
						continue;
					}
					if (textBeside || reported) continue;
					reported = true;
					context.report(chartAltRule, {
						path: `${chart.path}/chart`,
						slide,
						message: `The ${where(chart)} has no alt text and no text beside it that states what it shows.`,
						help: "Set chart.alt to a sentence with the chart's point and key numbers, or add a subtitle, text block or table with them, so the message does not depend on seeing the chart.",
						fixes: [focusAlt(chart), { id: 'focus-subtitle', title: 'Write a subtitle', kind: 'focus', safe: true, focus: { path: `${slide.path}/subtitle`, field: 'text' } }],
					});
				}
			}
		},
	},
];

const languageRules: ValidationRule[] = [
	{
		info: languageRule,
		run(context) {
			if (context.document.language !== undefined) return;
			// v0.35: with no language set, a slide written in a right-to-left script is laid out as that script's language
			// (language-inference.ts). The finding says which slides, so the author can confirm it or choose another.
			const read = new Map<string, number[]>();
			for (const slide of context.slides) {
				const tag = slide.slide.language === undefined ? languageOfText(context.document, slide.index) : undefined;
				if (tag) read.set(tag, [...(read.get(tag) ?? []), slide.index + 1]);
			}
			const NAMES: Record<string, string> = { ar: 'Arabic', he: 'Hebrew' };
			const list = (numbers: number[]) => (numbers.length === 1 ? `slide ${numbers[0]} is` : `slides ${numbers.slice(0, -1).join(', ')} and ${numbers.at(-1)} are`);
			const notes = [...read].map(([tag, numbers]) => {
				const name = NAMES[tag] ?? tag;
				const who = numbers.length === context.slides.length ? (numbers.length === 1 ? 'Its slide is' : 'Its slides are') : `${list(numbers).replace(/^s/, 'S')}`;
				return `${who} written in the ${name} script, so OPF lays ${numbers.length === 1 ? 'it' : 'them'} out as ${name} ("${tag}"): right to left, with that language's default fonts.`;
			});
			const first = [...read.keys()][0];
			context.report(languageRule, {
				path: '',
				message: ['The presentation has no language set.', ...notes].join(' '),
				help: !first
					? 'Set `language` to a BCP 47 tag, for example "en-US".'
					: read.size === 1 && read.get(first)?.length === context.slides.length
						? `Set \`language\` to say so, for example "${first}", or to another BCP 47 tag to choose differently.`
						: `Set the deck's \`language\` to its main language, and \`language\` on those slides to say so (for example "${first}") or to choose differently.`,
				fixes: [{ id: 'focus-language', title: 'Set the language', kind: 'focus', safe: true, focus: { path: '/language', field: 'language' } }],
			});
		},
	},
];

export const accessibilityRules: ValidationRule[] = [
	...contrastRules,
	...altRules,
	...titleRules,
	...readingOrderRules,
	...linkRules,
	...chartRules,
	...languageRules,
];

export type { ValidationContext, RuleSlide };
export { plainText };
