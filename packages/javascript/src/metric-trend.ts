/**
 * Metric trend mark (RR-07, FA-06, LH-53): the arrow and color that show `metric.trend` and
 * `metric.sentiment` in the SVG preview and the PPTX export. Core's metric layout places the arrow
 * (`trendBox`: before the delta, else the label or description, on its line) and draws no
 * trend word; this gives the arrow its shape and color so both engines draw it alike. The word
 * stays the text alternative (`ariaLabel`), never rewritten source text. The arrow always points the
 * way the trend does; its color (and the delta text color) follows the sentiment, which defaults
 * to the conventional reading of the trend (up positive, down negative, flat neutral). A sentiment draws in the color scheme's named
 * color for it (positive, negative, neutral) where the scheme sets one, else in the engine's own color, which is that named color's default.
 */
import type { MetricLayout } from './composition.js';
import { isDarkColor, ownNamedColor, sentimentColor, surfaceAltColor } from './color.js';
import { contrast, legible, luminance, normalize } from './legible-color.js';

export type MetricTrend = 'up' | 'down' | 'flat';
/** Whether a change is good news: the color of the trend mark. */
export type MetricSentiment = 'positive' | 'negative' | 'neutral';
/** The sentiment a trend has when the metric names none: up is positive, down negative, flat neutral. */
const METRIC_DEFAULT_SENTIMENT: Readonly<Record<MetricTrend, MetricSentiment>> = Object.freeze({ up: 'positive', down: 'negative', flat: 'neutral' });
/** The sentiment that colors a trend: the stated one, else the default for the trend. */
function metricEffectiveSentiment(trend: MetricTrend, sentiment?: MetricSentiment): MetricSentiment {
  return sentiment ?? METRIC_DEFAULT_SENTIMENT[trend];
}
/** The DrawingML preset geometry that draws each trend (`a:prstGeom prst`). */
export const METRIC_TREND_SHAPES: Readonly<Record<MetricTrend, 'upArrow' | 'downArrow' | 'rightArrow'>> = Object.freeze({ up: 'upArrow', down: 'downArrow', flat: 'rightArrow' });
export const METRIC_TREND_MIN_CONTRAST = 4.5;
/** LH-53: the arrow is this share of its line's font size square, and this share of it apart from the delta it precedes. */
export const METRIC_TREND_ARROW_SIZE = .72, METRIC_TREND_ARROW_GAP = .3;
/** WI-5 (P18, decision D3): the contrast a metric value keeps on a dark surface when it takes its color from the scheme. */
export const METRIC_VALUE_MIN_CONTRAST = 4.5;

/**
 * The color a metric value draws in: `color` (the scheme's primary) unless the background is dark ({@link isDarkColor}) and the color
 * falls short of {@link METRIC_VALUE_MIN_CONTRAST} (4.5:1) against it. Then (LH-57) the value takes `text`, the light text color of the dark
 * slide or card, so the number stays the strongest element instead of a lightened accent (Claude Design draws such values in the text
 * color); without `text` the color is lifted with {@link legible} as before. `text` is lifted to 4.5:1 too if it falls short. A light
 * surface and a color that already reaches 4.5:1 return `color` unchanged, and so does a value that is not an opaque hex. A metric value
 * never has an explicit color of its own, so the preview and the PPTX export both call this for every value, with the same inputs.
 */
export function metricValueColor(color: string, background: string, text?: string): string {
  const foreground = normalize(color), surface = normalize(background);
  if (!foreground || !surface || !isDarkColor(surface)) return color;
  if (contrast(foreground, surface) >= METRIC_VALUE_MIN_CONTRAST) return color;
  const light = text === undefined ? undefined : normalize(text);
  return legible(light ?? foreground, surface, METRIC_VALUE_MIN_CONTRAST);
}

export interface MetricTrendColorOptions {
  /** The slide background the metric text sits on. */
  background: string;
  /**
   * The color of a neutral sentiment: the color scheme's own `neutral` where it sets one ({@link metricSentimentColors}), else the slide's
   * secondary text slot (tx2: dark2 on a light slide, light2 on a dark one; core's `roles.neutrals.trendNeutral`).
   */
  neutral?: string;
  /** The color of a positive sentiment where the color scheme sets `positive` itself ({@link metricSentimentColors}); absent, the engine's green ({@link sentimentColor}). */
  positive?: string;
  /** The color of a negative sentiment where the color scheme sets `negative` itself ({@link metricSentimentColors}); absent, the engine's red ({@link sentimentColor}). */
  negative?: string;
  /** Whether the change is good news; absent, the trend's default (up positive, down negative, flat neutral). */
  sentiment?: MetricSentiment;
}

// Positive is good news, negative bad news, neutral neither: the color scheme's positive, negative and neutral, else the engine's green, red and
// secondary text color. Which one a trend gets is the sentiment's call (a falling latency is good news), not the arrow's: the arrow and
// the word carry the direction, the color carries the verdict.

/**
 * The color of a trend (or, with `options.sentiment`, of its sentiment), kept at >= 4.5:1 against the slide background: `options.positive`,
 * `options.negative` or `options.neutral` where given, else the engine's own ({@link sentimentColor}; a gray for neutral).
 */
export function metricTrendColor(trend: MetricTrend, options: MetricTrendColorOptions): string {
  const background = normalize(options.background) ?? '#FFFFFF';
  const sentiment = metricEffectiveSentiment(trend, options.sentiment);
  if (sentiment === 'neutral') return legible(normalize(options.neutral) ?? (luminance(background) < .5 ? '#CBD5E1' : '#475569'), background, METRIC_TREND_MIN_CONTRAST);
  const own = normalize(sentiment === 'positive' ? options.positive : options.negative);
  return own ? legible(own, background, METRIC_TREND_MIN_CONTRAST) : sentimentColor(sentiment === 'positive' ? 'positive' : 'negative', background);
}

/**
 * The colors a metric's sentiment takes from `colorScheme`: `positive`, `negative` and `neutral` where the scheme sets them itself (core
 * ownNamedColor), each resolved with `resolve` (the engine's ColorRef resolver for the slide, so a slot or role follows the color map). A
 * name the scheme leaves out is absent, and the metric draws the engine's own color for it, which is what that name defaults to: so a scheme
 * without named colors draws its metrics exactly as before named colors existed.
 */
export function metricSentimentColors(colorScheme: Record<string, unknown>, resolve: (reference: string) => string | undefined): Pick<MetricTrendColorOptions, 'positive' | 'negative' | 'neutral'> {
  const out: Pick<MetricTrendColorOptions, 'positive' | 'negative' | 'neutral'> = {};
  for (const name of ['positive', 'negative', 'neutral'] as const) {
    if (ownNamedColor(name, colorScheme) === undefined) continue;
    const hex = normalize(resolve(name));
    if (hex) out[name] = hex;
  }
  return out;
}

export interface MetricTrendMark {
  trend: MetricTrend;
  /** The sentiment the color follows: the metric's own, else the default for the trend. */
  sentiment: MetricSentiment;
  /** DrawingML preset name for native export. */
  shape: 'upArrow' | 'downArrow' | 'rightArrow';
  /** Arrow bounding box in layout pixels (96 per inch). */
  box: { x: number; y: number; width: number; height: number };
  /** The arrow outline as polygon points in layout pixels: the preset geometry at default adjustments. */
  points: [number, number][];
  color: string;
  /** Text alternative for the arrow. */
  ariaLabel: string;
  /** Path of the trend field the mark belongs to. */
  path: string;
}

/** Outline of the DrawingML upArrow, downArrow or rightArrow preset (adj1 = adj2 = 50000) in `box`. */
export function metricTrendPoints(shape: MetricTrendMark['shape'], box: MetricTrendMark['box']): [number, number][] {
  const { x: l, y: t, width: w, height: h } = box, r = l + w, b = t + h, hc = l + w / 2, vc = t + h / 2, ss = Math.min(w, h);
  if (shape === 'rightArrow') {
    const x1 = r - ss * .5, y1 = vc - h * .25, y2 = vc + h * .25;
    return [[l, y1], [x1, y1], [x1, t], [r, vc], [x1, b], [x1, y2], [l, y2]];
  }
  const dy = ss * .5, x1 = hc - w * .25, x2 = hc + w * .25;
  if (shape === 'upArrow') {
    const y2 = t + dy;
    return [[l, y2], [hc, t], [r, y2], [x2, y2], [x2, b], [x1, b], [x1, y2]];
  }
  const y2 = b - dy;
  return [[l, y2], [x1, y2], [x1, t], [x2, t], [x2, y2], [r, y2], [hc, b]];
}

/**
 * The arrow for a laid-out metric, or undefined when the metric has no trend or core placed no arrow. LH-53: core's metric layout places
 * it (`layout.trendBox`: square, METRIC_TREND_ARROW_SIZE of its line's size, on the baseline before the delta, else before the label or
 * the description); the trend word is not drawn and is the arrow's text alternative. The color follows `options.sentiment`, else the
 * layout's own (`metric.sentiment`), else the trend's default.
 */
export function metricTrendMark(layout: MetricLayout, options: MetricTrendColorOptions): MetricTrendMark | undefined {
  const part = layout.parts.find(candidate => candidate.role === 'trend');
  if (!part || !layout.trendBox) return undefined;
  const trend = part.text.trim() as MetricTrend;
  if (!Object.hasOwn(METRIC_TREND_SHAPES, trend)) return undefined;
  const shape = METRIC_TREND_SHAPES[trend], box = { ...layout.trendBox };
  const sentiment = metricEffectiveSentiment(trend, options.sentiment ?? layout.sentiment);
  return { trend, sentiment, shape, box, points: metricTrendPoints(shape, box), color: metricTrendColor(trend, { ...options, sentiment }), ariaLabel: `Trend: ${trend}`, path: part.path };
}


/**
 * LH-137: the fill of a metric's delta pill (`MetricLayout.deltaPill`) on `backdrop` (the slide, card or emphasis surface under the metric):
 * the backdrop moved toward the text color, as a table's banded row is (core surfaceAltColor), so the pill reads as a step off its backdrop
 * and the text keeps 4.5:1 on it. Engines color the delta and its trend arrow against this fill (metricTrendMark's `background`).
 */
export function metricPillFill(backdrop: string, text: string): string {
  return surfaceAltColor(backdrop, text);
}
