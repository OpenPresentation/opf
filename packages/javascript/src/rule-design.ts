import { NAMED_COLOR_TEXT_CONTRAST, type ColorMap, type ColorVariant, type SchemeNeutrals, applyColorTransform, colorTransform, deckBackgroundIsChosen, deckBackgroundIsFixed, defaultSlideBackground, layoutColorVariant, normalizeColorVariant, normalizeHexColor, resolveColorRef, resolveColorRoles } from './color.js';
import { backgroundSettings } from './block-settings.js';
import { imageBackground, type FontFamilies } from './composition.js';
import { rememberedPicture } from './picture-names.js';
import type { UnresolvedReferenceDiagnostic } from './catalog-refs.js';
import type { SlideContext, SlideContextDiagnostic } from './slide-context.js';

/**
 * Design resolution and color math for the accessibility and layout rules of `validate`.
 *
 * The resolution mirrors what the opf-render preview and the PPTX export draw (slide design, then deck
 * design, then theme, then engine default, per field), because a check that reasons about a different
 * color than the one on screen is worse than none. Internal module.
 */

// biome-ignore lint/suspicious/noExplicitAny: authored JSON is walked untyped; every read is guarded.
export type Rec = Record<string, any>;
export const rec = (value: unknown): Rec =>
	value && typeof value === 'object' && !Array.isArray(value) ? (value as Rec) : {};

// ---------------------------------------------------------------- color math

type Rgb = [number, number, number];
const toRgb = (hex: string): Rgb => {
	const n = normalizeHexColor(hex) ?? '#000000';
	return [1, 3, 5].map((at) => Number.parseInt(n.slice(at, at + 2), 16)) as Rgb;
};
const toHex = (rgb: readonly number[]): string =>
	`#${rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
const linear = (c: number) => {
	const n = c / 255;
	return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
};
const delinear = (c: number) => {
	const v = Math.max(0, Math.min(1, c));
	return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
};

/** `fg` over `bg` at `alpha` (0..1), in sRGB space like every renderer's compositing. */
export function blend(fg: string, bg: string, alpha: number): string {
	const a = Math.max(0, Math.min(1, alpha)),
		f = toRgb(fg),
		b = toRgb(bg);
	return toHex(f.map((c, i) => c * a + (b[i] ?? 0) * (1 - a)));
}

export const relativeLuminance = (hex: string): number => {
	const [r, g, b] = toRgb(hex);
	return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};

/** WCAG 2.x contrast ratio of two opaque colors, 1..21. */
export function contrastRatio(a: string, b: string): number {
	const x = relativeLuminance(a),
		y = relativeLuminance(b);
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function lab(hex: string): [number, number, number] {
	const [r, g, b] = toRgb(hex).map(linear) as Rgb;
	const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047,
		y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b,
		z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
	const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
	const fx = f(x),
		fy = f(y),
		fz = f(z);
	return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
/** CIE76 color difference. Crude but monotone and cheap; thresholds are calibrated for it. */
export function colorDifference(a: string, b: string): number {
	const [l1, a1, b1] = lab(a),
		[l2, a2, b2] = lab(b);
	return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** LH-35: the CIE L* step between two colors, what tells them apart in grayscale or to a reader who sees no hue. */
export function lightnessDifference(a: string, b: string): number {
	return Math.abs(lab(a)[0] - lab(b)[0]);
}

const CVD_MATRICES = {
	// Machado, Oliveira and Fernandes (2009), severity 1.0, applied to linear sRGB.
	protanopia: [
		[0.152286, 1.052583, -0.204868],
		[0.114503, 0.786281, 0.099216],
		[-0.003882, -0.048116, 1.051998],
	],
	deuteranopia: [
		[0.367322, 0.860646, -0.227968],
		[0.280085, 0.672501, 0.047413],
		[-0.01182, 0.04294, 0.968881],
	],
	tritanopia: [
		[1.255528, -0.076749, -0.178779],
		[-0.078411, 0.930809, 0.147602],
		[0.004733, 0.691367, 0.3039],
	],
} as const;
export type VisionModel = keyof typeof CVD_MATRICES | 'grayscale';
export const visionModels: readonly VisionModel[] = ['protanopia', 'deuteranopia', 'tritanopia', 'grayscale'];

/** The color as seen under a color-vision deficiency (or printed in grayscale). */
export function simulateVision(hex: string, model: VisionModel): string {
	const rgb = toRgb(hex).map(linear);
	if (model === 'grayscale') {
		const y = 0.2126 * (rgb[0] ?? 0) + 0.7152 * (rgb[1] ?? 0) + 0.0722 * (rgb[2] ?? 0);
		const v = delinear(y);
		return toHex([v, v, v]);
	}
	const m = CVD_MATRICES[model];
	return toHex(m.map((row) => delinear(row[0] * (rgb[0] ?? 0) + row[1] * (rgb[1] ?? 0) + row[2] * (rgb[2] ?? 0))));
}

// ------------------------------------------------------------- design resolve

export interface BackdropGradient {
	kind: 'gradient';
	angle: number;
	stops: { color: string; position: number }[];
}
export type Backdrop =
	| { kind: 'solid'; color: string }
	| BackdropGradient
	| { kind: 'pattern'; colors: string[] }
	| { kind: 'image'; opacity: number; base: string };

export interface ResolvedDesign {
	theme: Rec;
	colorScheme: Rec;
	fontScheme: Rec;
	fonts: FontFamilies;
	dimensions: { width: number; height: number };
	/** The slide background after design resolution. */
	backdrop: Backdrop;
	/** The preview's choice: light text (`light1`) on a dark background color, else the `text` role (`dark1`). */
	dark: boolean;
	/** RR-96: the variant, its map over the scheme's slots (for PPTX `clrMap`), the six accents in its order and the scheme-derived neutrals. */
	variant: ColorVariant;
	map: ColorMap;
	accents: string[];
	neutrals: SchemeNeutrals;
	colors: {
		background: string;
		surface: string;
		text: string;
		mutedText: string;
		primary: string;
		secondary: string;
		accent: string;
	};
	variables: Rec;
	/** A picture used as the slide background (the preview draws it behind everything), with the pointer of the background value. */
	backgroundImage?: { source: unknown; fit: 'cover' | 'contain' | 'stretch' | 'tile'; path: string };
	/** Where the font scheme reference is written, for diagnostics. */
	fontSchemePath: string;
	unresolvedFontScheme?: string;
}

const PAGE = '#FFFFFF';
export const colorFrom = (scheme: Rec, slot: unknown, fallback: string): string =>
	typeof slot === 'string' ? (slot.startsWith('#') ? (normalizeHexColor(slot) ?? fallback) : (normalizeHexColor(scheme[slot]) ?? fallback)) : fallback;

/**
 * The background the preview draws. Like the preview, a solid, gradient-stop or pattern color is a ColorRef: a hex color, a
 * color-scheme slot or role name, or a var:<id> reference (anything unresolvable falls back: the scheme's default slide
 * background, the text color for a pattern's foreground); opacity composites over `ground` (white, or a named dark variant's color).
 */
function backdropOf(definition: unknown, scheme: Rec, text: string, variables: Rec, ground: string, canvasColor?: string): Backdrop {
	const resolve = (value: unknown, fallback: string) => backgroundColorRef(value, scheme, variables, fallback);
	const canvas = canvasColor ?? defaultSlideBackground(scheme);
	if (!definition) return { kind: 'solid', color: canvas };
	if (imageBackground(definition)) return { kind: 'image', opacity: imageBackground(definition)?.opacity ?? 1, base: canvas };
	const bg = rec(backgroundSettings(definition)),
		opacity = typeof bg.opacity === 'number' ? Math.max(0, Math.min(1, bg.opacity)) : 1;
	switch (bg.type) {
		case 'theme':
			return { kind: 'solid', color: blend(colorFrom(scheme, bg.slot, canvas), ground, opacity) };
		case 'solid':
			return { kind: 'solid', color: blend(resolve(bg.color, PAGE), ground, opacity) };
		case 'gradient': {
			const stops = (Array.isArray(rec(bg.gradient).stops) ? rec(bg.gradient).stops : []) as Rec[];
			return {
				kind: 'gradient',
				angle: Number(rec(bg.gradient).angle ?? 90),
				stops: stops.map((stop, index) => ({
					color: blend(resolve(stop.color, canvas), ground, opacity),
					position: typeof stop.position === 'number' ? stop.position : index / Math.max(1, stops.length - 1),
				})),
			};
		}
		case 'pattern': {
			const pattern = rec(bg.pattern);
			return {
				kind: 'pattern',
				colors: [
					blend(resolve(pattern.backgroundColor, PAGE), ground, opacity),
					blend(resolve(pattern.foregroundColor, text), ground, opacity),
				],
			};
		}
		case 'image':
			return { kind: 'image', opacity, base: canvas };
		default:
			return { kind: 'solid', color: canvas };
	}
}

/**
 * A solid or pattern background color: a literal, a `var:` variable, or a slot or role that does not depend on the
 * background itself (so the background, surface and text roles resolve through the scheme alone, as in the preview).
 */
function backgroundColorRef(value: unknown, scheme: Rec, variables: Rec, fallback: string): string {
	// SH-02: the lighter or darker form resolves its base the same way.
	const transform = colorTransform(value);
	if (transform) return applyColorTransform(backgroundColorRef(transform.color, scheme, variables, fallback), transform);
	if (typeof value !== 'string') return fallback;
	const literal = normalizeHexColor(value);
	if (literal) return literal;
	const roles = resolveColorRoles(scheme);
	return resolveColorRef(value.trim(), {
		colorScheme: scheme,
		roles: { primary: roles.primary, secondary: roles.secondary, accent: roles.accent },
		variables,
		fallback,
	});
}

/**
 * The single color the preview's text-color choice reads: the resolved slide background of a theme, shortcut, solid or
 * pattern background, else undefined (no background, a picture or a gradient, which has no single color), where the choice
 * falls back to the scheme's default slide background. Opacity is not applied. A solid or pattern color is a ColorRef, resolved
 * like the preview does: a literal, a `var:` variable, a slot or a role that does not depend on the background itself.
 */
export function decisionColor(definition: unknown, scheme: Rec, variables: Rec = {}): string | undefined {
	if (!definition) return undefined;
	const canvas = defaultSlideBackground(scheme);
	const reference = (value: unknown) => backgroundColorRef(value, scheme, variables, PAGE);
	if (imageBackground(definition)) return undefined;
	const bg = rec(backgroundSettings(definition));
	switch (bg.type) {
		case 'theme':
			return colorFrom(scheme, bg.slot, canvas);
		case 'solid':
			return reference(bg.color);
		case 'pattern':
			return reference(rec(bg.pattern).backgroundColor);
		default:
			return undefined;
	}
}

/** opf#2065: {@link decisionColor} as the slide shows it: a see-through color laid on what is under it (`ground` of the roles). */
function shownColor(definition: unknown, scheme: Rec, variables: Rec, variant?: ColorVariant): string | undefined {
	const color = decisionColor(definition, scheme, variables), opacity = rec(backgroundSettings(definition)).opacity;
	return color && typeof opacity === 'number' && opacity < 1 ? blend(color, resolveColorRoles(scheme, { variant }).ground, Math.max(0, opacity)) : color;
}

/** The nine grays a picture's pixels are bounded by when nothing is known of them (the ramp `opf/text-on-image` reads). */
const PICTURE_STEPS = [0, 32, 64, 96, 128, 160, 192, 224, 255];
/** How much better one text color's worst contrast must be than the other's for a picture to take its tone. */
const TONE_MARGIN = 1.2;

/**
 * RR-105: the colors a picture background can show, from what the document says of it: a duotone recolor bounds its pixels to the
 * ramp from its dark to its light color (else any gray, or the measured `grays`), the picture's opacity lays them over the scheme's
 * default slide background, and an overlay of the author's lays its color over them (a full-frame overlay over every pixel; an edge
 * band over some, so both sets count).
 */
export function pictureColors(definition: unknown, scheme: Rec, variables: Rec = {}, grays?: readonly [number, number]): string[] {
	const picture = imageBackground(definition);
	if (!picture) return [];
	const resolve = (value: unknown, fallback: string) => backgroundColorRef(value, scheme, variables, fallback);
	const recolor = rec(picture.recolor);
	const steps = grays ? [...new Set([grays[0], ...PICTURE_STEPS.filter((v) => v > grays[0] && v < grays[1]), grays[1]])] : PICTURE_STEPS;
	const duotone = recolor.dark !== undefined && recolor.light !== undefined;
	const dark = duotone ? resolve(recolor.dark, '#000000') : '#000000', light = duotone ? resolve(recolor.light, '#FFFFFF') : '#FFFFFF';
	const base = defaultSlideBackground(scheme), opacity = picture.opacity ?? 1;
	const pixels = steps.map((step) => blend(blend(light, dark, step / 255), base, opacity));
	const overlay = rec(picture.overlay), alpha = typeof overlay.opacity === 'number' ? Math.max(0, Math.min(1, overlay.opacity)) : undefined;
	if (overlay.color === undefined || alpha === undefined) return pixels;
	const color = resolve(overlay.color, '#000000'), covered = pixels.map((pixel) => blend(color, pixel, alpha));
	return overlay.edge === undefined ? covered : [...pixels, ...covered];
}

/** #1305: the colors a gradient background shows: its stops in order and the color halfway between each two, over the default slide background by its opacity. */
function gradientColors(definition: unknown, scheme: Rec, variables: Rec): string[] {
	const background = rec(backgroundSettings(definition)), stops = rec(background.gradient).stops, base = defaultSlideBackground(scheme);
	if (!Array.isArray(stops)) return [];
	const opacity = typeof background.opacity === 'number' ? background.opacity : 1;
	const colors = [...stops].sort((a, b) => Number(rec(a).position ?? 0) - Number(rec(b).position ?? 0)).map((stop) => backgroundColorRef(rec(stop).color, scheme, variables, base));
	return colors.flatMap((color, index) => (index ? [blend(color, colors[index - 1]!, 0.5), color] : [color])).map((color) => blend(color, base, opacity));
}

/**
 * RR-105: the tone a picture background that names none implies (ImageBackground.tone): `dark` when the light text of the dark1 variant
 * reads better than the dark text of light1 over the worst of {@link pictureColors} (by {@link TONE_MARGIN}), `light` the other way, else
 * undefined (an unknown photograph with nothing over it, where the automatic scrim keeps either readable). A duotone in dark colors or a
 * dark overlay strong enough makes a picture dark; a picture with neither stays as it was. `grays`, when a host measured the picture
 * under the text, bounds the pixels instead of the full ramp.
 *
 * #1305: a gradient that names no appearance takes one the same way, over its stops and the colors halfway between them (its opacity
 * lays them over the scheme's default slide background).
 */
export function pictureTone(definition: unknown, scheme: Rec, variables: Rec = {}, grays?: readonly [number, number]): 'dark' | 'light' | undefined {
	const picture = imageBackground(definition), gradient = backgroundSettings(definition)?.type === 'gradient' ? gradientColors(definition, scheme, variables) : [];
	if (!gradient.length && (!picture || (picture.recolor === undefined && picture.overlay === undefined && picture.opacity === undefined && !grays))) return undefined;
	const colors = gradient.length ? gradient : pictureColors(definition, scheme, variables, grays);
	const worst = (text: string) => Math.min(...colors.map((color) => contrastRatio(text, color)));
	const onDark = worst(resolveColorRoles(scheme, { variant: { background: 'dark1' } }).text), onLight = worst(resolveColorRoles(scheme, { variant: { background: 'light1' } }).text);
	return onDark >= onLight * TONE_MARGIN ? 'dark' : onLight >= onDark * TONE_MARGIN ? 'light' : undefined;
}

/** What the design says about the slide's colors: a variant (a map over the scheme), a single background color, or neither (light1 by default). */
export interface ColorChoice {
	variant?: ColorVariant;
	/** The color of a solid or pattern background fill, when it chooses light or dark by its luminance. */
	background?: string;
	/** The variant is the tone the background's colors imply (pictureTone), not one the design names. */
	implied?: boolean;
	/** The background definition that is actually drawn: a variant at a more specific level than the theme's background hides that background (the slide is the variant's bg1), a picture or gradient with no tone stays. Present, possibly undefined, only when the choice decided it. */
	drawn?: { definition: unknown };
}

/**
 * The variant or background color that decides a slide's roles (RR-96). `levels` are the design records from the most specific to the
 * least: the slide's design, the deck's design, then the theme record. At each level, in order:
 *
 * 1. a `variant` wins (a solid or pattern background at the same level still supplies the fill color);
 * 2. a theme-slot background (`"dark1"`) is the variant of that slot;
 * 3. a picture or gradient background with an `appearance`, or one its colors imply (pictureTone), is the dark1 or light1 variant; without either only a variant of a less specific
 *    level can still apply, and otherwise the default (light) holds, as before;
 * 4. any other background (a solid or pattern color) decides by its luminance, with no variant.
 *
 * A slide's variant replaces the deck's whole, accent order included. A variant also hides a background of a less specific level (a deck
 * variant over the theme's background: the slide is the variant's bg1), reported as `drawn`.
 */
export function colorChoice(levels: readonly Rec[], scheme: Rec, variables: Rec = {}): ColorChoice {
	let variantOnly = false;
	let picture: { definition: unknown } | undefined;
	for (const level of levels) {
		const definition = level.background, background = backgroundSettings(definition);
		const themeSlot = background?.type === 'theme' ? (background.slot as ColorVariant['background']) : undefined;
		const isPicture = background?.type === 'image' || background?.type === 'gradient';
		const variant = normalizeColorVariant(level.variant);
		if (variant) {
			const fill = definition !== undefined && !variantOnly && !themeSlot && !isPicture ? shownColor(definition, scheme, variables, variant) : undefined;
			const own = definition !== undefined && !variantOnly && !themeSlot;
			return { variant, ...(fill ? { background: fill } : {}), drawn: variantOnly ? picture! : { definition: own ? definition : undefined } };
		}
		if (variantOnly || definition === undefined || definition === null || definition === false) continue;
		if (themeSlot) return { variant: { background: themeSlot } };
		if (isPicture) {
			// RR-105, #1305: a picture or gradient that names no appearance takes the one its colors imply (pictureTone), when they imply one.
			const named = rec(background).appearance, tone = named ?? rememberedPicture(rec(background).src)?.appearance ?? pictureTone(definition, scheme, variables);
			if (tone === 'dark' || tone === 'light') return { variant: { background: tone === 'dark' ? 'dark1' : 'light1' }, ...(named === undefined ? { implied: true } : {}) };
			variantOnly = true;
			picture = { definition };
			continue;
		}
		return { background: shownColor(definition, scheme, variables) };
	}
	return {};
}

/**
 * The design levels {@link colorChoice} reads for one slide, most specific first (LH-01): the slide's design, then its layout record's
 * variant, then the deck's design, then the theme record. A layout's `design.variant` outranks the deck and the theme and loses to the
 * slide's own variant or background (docs/programs/layout-harvest/README.md, Decisions). Without an accent order of its own it keeps the one
 * the deck and the theme give, so a dark-alt deck's section slide keeps the deck's accents. A tone-relative value (`surface`, `brand`) is
 * resolved against the variant the deck and the theme give (its bg1 slot and whether it is dark).
 *
 * LH-103: only over a scheme-based background. A fixed background the deck or the theme draws (a hex or `var:` color, a gradient, a
 * pattern, a picture; deckBackgroundIsFixed) beats the layout's variant: the levels are the slide's, the deck's and the theme's, so the
 * slide keeps that background and its tone or luminance decides the text, as on a slide with no layout variant.
 *
 * LH-164: `surface` is the accent variant a message-only slide takes (messageSurface); it stands where a layout's variant would, under the
 * same conditions, and replaces the layout's tone-relative `surface` (the statement's).
 */
export function colorLevels(slideDesign: Rec, layout: unknown, deckDesign: Rec, theme: Rec, scheme: Rec, variables: Rec = {}, surface?: ColorVariant): Rec[] {
	if (!(surface ?? layoutColorVariant(layout)) || deckBackgroundIsFixed(deckDesign, theme.background) || (surface && !layoutColorVariant(layout) && deckBackgroundIsChosen(deckDesign, theme.background))) return [slideDesign, deckDesign, theme];
	const below = colorChoice([deckDesign, theme], scheme, variables);
	const deck = resolveColorRoles(scheme, { background: below.background, variant: below.variant });
	const variant = surface ?? layoutColorVariant(layout, { background: deck.map.bg1, dark: deck.dark })!;
	const accents = variant.accents ?? below.variant?.accents;
	return [slideDesign, { variant: accents ? { ...variant, accents } : variant }, deckDesign, theme];
}

/**
 * Effective design of one slide: the same fields and the same defaults as the opf-render preview, including
 * its choice of text color from the luminance of the background (a gradient background counts as light, as
 * the preview treats it).
 */
export function resolveDesign(document: Rec, index: number, context: SlideContext): ResolvedDesign {
	const deck = rec(document.design),
		// LH-02: the slide's own design (its background, tone or variant); `rec` of the slides array is empty, which dropped it.
		own = rec(rec(Array.isArray(document.slides) ? document.slides[index] : undefined).design);
	// The slide -> deck -> theme -> font scheme chain is resolveSlideContext's; the layout and accessibility rules read the same records it composes with.
	const { options, diagnostics, resolved } = context;
	const { theme, colorScheme, fontScheme, fontSchemePath } = resolved;
	const fontPath = `/${fontSchemePath.split('.').join('/')}`;
	const fontDiagnostic = diagnostics.find((diagnostic: SlideContextDiagnostic): diagnostic is UnresolvedReferenceDiagnostic => diagnostic.code === 'unresolved-reference' && diagnostic.kind === 'fontSchemes');
	const dimensions = { width: options.width as number, height: options.height as number };
	const variables = rec(document.variables);
	// The preview derives the dark/light decision from one color, as the slide shows it: see shownColor.
	const choice = colorChoice(colorLevels(own, resolved.layout, deck, theme, colorScheme, variables, resolved.messageSurface?.variant), colorScheme, variables);
	const roles = resolveColorRoles(colorScheme, { background: choice.background, variant: choice.variant, implied: choice.implied });
	const dark = roles.dark;
	const text = roles.text;
	const backdrop = backdropOf(choice.drawn ? choice.drawn.definition : own.background ?? deck.background ?? theme.background, colorScheme, text, variables, roles.ground, roles.map.bg1 === 'light1' ? undefined : roles.background);
	const picture = imageBackground(choice.drawn ? choice.drawn.definition : own.background ?? deck.background ?? theme.background);
	const backgroundImage: ResolvedDesign['backgroundImage'] =
		picture && own.background !== undefined
			? { source: picture.src, fit: picture.fit, path: `/slides/${index}/design/background` }
			: picture && deck.background !== undefined
				? { source: picture.src, fit: picture.fit, path: '/design/background' }
				: undefined;
	return {
		theme,
		colorScheme,
		fontScheme,
		fonts: options.fontFamilies as FontFamilies,
		dimensions,
		backdrop,
		dark,
		variant: roles.variant,
		map: roles.map,
		accents: roles.accents,
		neutrals: roles.neutrals,
		colors: {
			background: roles.background,
			surface: roles.surface,
			text,
			mutedText: roles.textSecondary,
			primary: roles.primary,
			secondary: roles.secondary,
			accent: roles.accent,
		},
		variables,
		...(backgroundImage ? { backgroundImage } : {}),
		fontSchemePath: fontPath,
		...(fontDiagnostic ? { unresolvedFontScheme: fontDiagnostic.reference } : {}),
	};
}

/**
 * A text/background color in a content run: the author's ColorRef resolved the way the preview resolves it. `text` is for a color text is drawn
 * in: a named color then keeps its contrast against the background, or against `text.ground`, the fill under it (a table cell, a shape).
 */
export function resolveTextColor(reference: unknown, design: ResolvedDesign, fallback: string, text?: { ground?: string }): string | undefined {
	const transform = colorTransform(reference);
	if (transform) { const base = resolveTextColor(transform.color, design, fallback, text); return base === undefined ? undefined : applyColorTransform(base, transform); }
	if (typeof reference !== 'string' || !reference.trim()) return undefined;
	const literal = normalizeHexColor(reference);
	if (literal) return literal;
	return resolveColorRef(reference.trim(), {
		colorScheme: design.colorScheme,
		roles: {
			primary: design.colors.primary,
			secondary: design.colors.secondary,
			accent: design.colors.accent,
			background: design.colors.background,
			surface: design.colors.surface,
			text: design.colors.text,
			textSecondary: design.colors.mutedText,
		},
		variables: design.variables,
		fallback,
		...(text ? { namedColorContrast: NAMED_COLOR_TEXT_CONTRAST, namedColorGround: text.ground } : {}),
	});
}

// --------------------------------------------------------------- backdrops

export interface BackdropSample {
	/** Opaque colors the text can sit on, worst candidates first not guaranteed. */
	colors: string[];
	/** True when the real backdrop depends on picture pixels core does not read, so `colors` bounds it. */
	unknown: boolean;
}

export interface BackgroundImageLayer {
	/** Overlay color and opacity over the picture, when the background image has a full-frame overlay. */
	overlay?: { color: string; opacity: number };
	opacity?: number;
	/** LH-02: the darkest and lightest gray (0 to 255) the host measured under the text, which then bounds the picture instead of the full ramp. */
	grays?: readonly [number, number];
	/** RR-105: a duotone recolor's dark and light colors, which every pixel of the picture lies between. */
	duotone?: readonly [string, string];
	/** RR-105: an overlay of the author's limited to an edge band that the text box reaches: its colors count beside the uncovered ones. */
	band?: { color: string; opacity: number; whole: boolean };
}

const GRAY_RAMP = [0, 32, 64, 96, 128, 160, 192, 224, 255].map((v) => toHex([v, v, v]));

/**
 * Backdrop colors under a text box. A gradient is sampled across the box using the preview's own gradient
 * geometry; a pattern contributes both of its colors; a picture is unknown, bounded by a gray ramp through
 * any full-frame overlay (so an overlay dark or opaque enough makes the contrast certain).
 */
export function backdropColors(
	backdrop: Backdrop,
	box: { x: number; y: number; width: number; height: number } | undefined,
	size: { width: number; height: number },
	layer?: BackgroundImageLayer,
): BackdropSample {
	switch (backdrop.kind) {
		case 'solid':
			return { colors: [backdrop.color], unknown: false };
		case 'pattern':
			return { colors: [...backdrop.colors], unknown: false };
		case 'gradient': {
			const stops = [...backdrop.stops].sort((a, b) => a.position - b.position);
			if (!stops.length) return { colors: [PAGE], unknown: false };
			const angle = (backdrop.angle * Math.PI) / 180,
				c = Math.cos(angle),
				s = Math.sin(angle),
				region = box ?? { x: 0, y: 0, width: size.width, height: size.height };
			const colors = new Set<string>();
			for (let i = 0; i <= 4; i++)
				for (let j = 0; j <= 4; j++) {
					const px = (region.x + (region.width * i) / 4) / size.width,
						py = (region.y + (region.height * j) / 4) / size.height,
						t = Math.max(0, Math.min(1, 0.5 + (px - 0.5) * c + (py - 0.5) * s));
					const after = stops.findIndex((stop) => stop.position >= t);
					if (after < 0) colors.add(stops[stops.length - 1]!.color);
					else if (after === 0) colors.add(stops[0]!.color);
					else {
						const lo = stops[after - 1]!,
							hi = stops[after]!,
							span = hi.position - lo.position || 1;
						colors.add(blend(hi.color, lo.color, (t - lo.position) / span));
					}
				}
			// Stops outside the sampled range are not under the text, so they are not included.
			return { colors: [...colors], unknown: false };
		}
		case 'image': {
			const opacity = layer?.opacity ?? backdrop.opacity;
			const ramp = layer?.grays ? [...new Set([layer.grays[0], ...[0, 32, 64, 96, 128, 160, 192, 224, 255].filter((v) => v > layer.grays![0] && v < layer.grays![1]), layer.grays[1]])].map((v) => toHex([v, v, v])) : GRAY_RAMP;
			const colors = ramp.map((gray) => {
				// RR-105: a duotone maps each gray to the ramp between its two colors.
				const pixel = layer?.duotone ? blend(layer.duotone[1], layer.duotone[0], toRgb(gray)[0] / 255) : gray;
				let color = blend(pixel, backdrop.base, opacity);
				if (layer?.overlay) color = blend(layer.overlay.color, color, layer.overlay.opacity);
				return color;
			});
			// RR-105: a box inside an edge band sits on the band alone; one that reaches past it on both.
			const band = layer?.band;
			if (band) return { colors: [...(band.whole ? [] : colors), ...colors.map((color) => blend(band.color, color, band.opacity))], unknown: true };
			return { colors, unknown: true };
		}
	}
}

/** Smallest contrast of `text` against every backdrop color, with the color that produced it. */
export function worstContrast(text: string, sample: BackdropSample): { ratio: number; against: string } {
	let worst = { ratio: Infinity, against: sample.colors[0] ?? PAGE };
	for (const color of sample.colors) {
		const ratio = contrastRatio(text, color);
		if (ratio < worst.ratio) worst = { ratio, against: color };
	}
	return worst;
}

/** A readable replacement for `preferred` over every backdrop color: the theme text color when it passes, else black or white. */
export function readableColor(candidates: readonly string[], sample: BackdropSample, minimum: number): string | undefined {
	for (const candidate of [...candidates, '#000000', '#FFFFFF'])
		if (worstContrast(candidate, sample).ratio >= minimum) return candidate;
	return undefined;
}
