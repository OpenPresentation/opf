/**
 * opf#1958: the looks of a timeline beyond markers on a line: `style` (stems, gantt), `marker` (ring, badge), an event's `color`, `icon`,
 * `phase` and `start`, and the shapes that draw them. Core's layoutTimeline places everything; `timelineDrawing` paints it once in the
 * deck's colors, and the SVG preview and the PPTX export draw the same shapes. A timeline that uses none of these has no drawing of this
 * kind and is drawn as before.
 */
import type { TimelineLayout } from './composition.js';
import { colorContrast } from './color.js';
import type { IconPaint } from './icons.js';
import { legible, normalize } from './legible-color.js';
import { groundTint, type DiagramDrawing, type DiagramLabel, type DiagramShape } from './list-diagrams.js';
import { TIMELINE_OUTLINE_MIN_CONTRAST, TIMELINE_TEXT_MIN_CONTRAST, timelineBlockShape, timelineMarkerShapes, timelineTextColor, type TimelineStatusColors } from './timeline-status.js';

export const TIMELINE_STYLES = Object.freeze(['line', 'stems', 'gantt'] as const);
export type TimelineStyle = typeof TIMELINE_STYLES[number];
export const TIMELINE_MARKERS = Object.freeze(['dot', 'ring', 'badge'] as const);
export type TimelineMarkerKind = typeof TIMELINE_MARKERS[number];

/** The look a timeline is drawn with, its own fields first, then the design's. */
export interface TimelineLook {
  style: TimelineStyle;
  marker: TimelineMarkerKind;
  bleed: boolean;
  /** Whether the timeline is drawn with `timelineDrawing`: any look other than plain dots on a line or a bar of periods. */
  drawn: boolean;
}
type EventFields = { duration?: unknown; start?: unknown; phase?: unknown; color?: unknown; icon?: unknown };

const given = <T extends string>(values: readonly T[], value: unknown): T | undefined => (values as readonly unknown[]).includes(value) ? value as T : undefined;
/** The look of a timeline value (an array of events or the object form) under the design's `timeline` fields. */
export function timelineLook(value: unknown, design: { style?: unknown; marker?: unknown; bleed?: unknown } = {}): TimelineLook {
  const own = value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const list = Array.isArray(value) ? value : own.events, events = (Array.isArray(list) ? list : []).map(event => (event !== null && typeof event === 'object' ? event : {}) as EventFields);
  const has = (key: keyof EventFields) => events.some(event => event[key] !== undefined);
  const wide = given(TIMELINE_STYLES, design.style);
  const style = given(TIMELINE_STYLES, own.style) ?? (own.columns !== undefined || has('start') ? 'gantt' : wide === 'stems' && has('duration') ? 'line' : wide ?? 'line');
  const marker = given(TIMELINE_MARKERS, own.marker) ?? (has('icon') ? 'badge' : given(TIMELINE_MARKERS, design.marker) ?? 'dot');
  const bleed = style !== 'gantt' && (typeof own.bleed === 'boolean' ? own.bleed : design.bleed === true);
  return { style, marker, bleed, drawn: style !== 'line' || marker !== 'dot' || bleed || has('color') || has('phase') };
}

/** The columns each event's bar covers in a gantt timeline (0 is the first column's start), and how many columns the timeline has. */
export function timelineSpans(events: readonly { start?: number; duration?: number }[], columns = 0): { spans: { from: number; size: number }[]; units: number } {
  let next = 0;
  const spans = events.map(event => {
    const from = event.start !== undefined && Number.isFinite(event.start) ? Math.max(0, event.start - 1) : next, size = event.duration !== undefined && Number.isFinite(event.duration) && event.duration > 0 ? event.duration : 1;
    next = from + size;
    return { from, size };
  });
  return { spans, units: Math.max(1, columns, Math.ceil(Math.max(...spans.map(span => span.from + span.size)) - 1e-9)) };
}

/** The runs of neighboring events with the same `phase`. */
export function timelinePhases(events: readonly { phase?: string }[]): { name: string; from: number; to: number }[] {
  const phases: { name: string; from: number; to: number }[] = [];
  events.forEach((event, index) => {
    const last = phases.at(-1);
    if (typeof event.phase !== 'string' || event.phase.trim() === '') return;
    if (last && last.to === index - 1 && last.name === event.phase) last.to = index; else phases.push({ name: event.phase, from: index, to: index });
  });
  return phases;
}

export interface TimelineDrawingColors extends TimelineStatusColors { border: string }
const round = (value: number) => Math.round(value * 1000) / 1000;
const PHASE_PALE = .86;

/**
 * The shapes of a timeline with a look (`layout.look`), back to front, with the paint of its texts: a phase's name (`phases[].label`), a
 * colored event's name and a text on a bar. `colors` are the slide's; `eventColors` the resolved `color` of each event; `icons` says
 * which badges draw an icon in place of `numbers`.
 */
export function timelineDrawing(layout: TimelineLayout, options: { colors: TimelineDrawingColors; eventColors: readonly ({ hex: string; ref: unknown } | undefined)[]; numbers: readonly string[]; icons: readonly boolean[]; scale: number; snapFontSize: (px: number) => number }): DiagramDrawing {
  const { colors, scale } = options, shapes: DiagramShape[] = [], labels: DiagramLabel[] = [];
  const background: IconPaint = { hex: colors.background, role: 'bg1' }, text: IconPaint = { hex: colors.text, role: 'tx1' }, primary: IconPaint = { hex: colors.primary, role: 'primary' };
  const literal = (hex: string): IconPaint => ({ hex, role: 'ref', ref: hex }), border = literal(colors.border);
  const baseOf = (index: number): IconPaint => { const own = options.eventColors[index]; return own ? { hex: own.hex, role: 'ref', ref: own.ref } : primary; };
  const colorsOf = (index: number): TimelineStatusColors => ({ ...colors, primary: baseOf(index).hex });
  // A color computed from the event's keeps the theme's slot where it is that very color.
  const paintOf = (hex: string, base: IconPaint): IconPaint => normalize(hex) === normalize(base.hex) ? base : normalize(hex) === normalize(colors.background) ? background : normalize(hex) === normalize(colors.text) ? text : literal(hex);
  const reads = (on: string): IconPaint => (colorContrast(colors.background, on) ?? 0) >= (colorContrast(colors.text, on) ?? 0) ? background : text;
  const line = (index: number, from: { x: number; y: number }, to: { x: number; y: number }, color: IconPaint, width: number) => shapes.push({ role: 'mark', index, points: [[round(from.x), round(from.y)], [round(to.x), round(to.y)]], line: { color, width: round(width) },
    box: { x: round(Math.min(from.x, to.x)), y: round(Math.min(from.y, to.y)), width: round(Math.abs(to.x - from.x)), height: round(Math.abs(to.y - from.y)) } });
  const boxOf = (box: { x: number; y: number; width: number; height: number }) => ({ x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height) });

  const phases = layout.phases ?? [];
  const bands = () => phases.forEach((phase, order) => {
    const own = options.eventColors[phase.from], share = own ? 0 : layout.arrangement === 'band' || layout.arrangement === 'alternating' ? phases.length < 2 ? PHASE_PALE : PHASE_PALE * (1 - order / (phases.length - 1)) : PHASE_PALE;
    const fill = groundTint(own ? baseOf(phase.from) : primary, share, colors.background);
    shapes.push({ role: 'mark', index: phase.from, preset: 'roundRect', radius: round(Math.min(phase.box.height / 2, 5 * scale)), box: boxOf(phase.box), fill });
    phase.label.paint = reads(fill.hex);
  });
  if (layout.arrangement !== 'vertical') bands();
  // The grid, the line and its progress belong to no event (-1).
  for (const rule of layout.grid ?? []) line(-1, { x: rule.x1, y: rule.y1 }, { x: rule.x2, y: rule.y2 }, border, scale);
  const width = layout.lineWidth ?? 3 * scale;
  if (layout.connector) line(-1, { x: layout.connector.x1, y: layout.connector.y1 }, { x: layout.connector.x2, y: layout.connector.y2 }, border, width);
  if (layout.progress) line(-1, { x: layout.progress.x1, y: layout.progress.y1 }, { x: layout.progress.x2, y: layout.progress.y2 }, primary, width);
  // The bands of a timeline drawn down the slide stand on its line, which passes behind them.
  if (layout.arrangement === 'vertical') bands();
  for (const stem of layout.stems ?? []) line(stem.eventIndex, { x: stem.x, y: stem.y1 }, { x: stem.x, y: stem.y2 }, baseOf(stem.eventIndex), stem.width);
  const onBlock = new Map<number, IconPaint>();
  for (const range of layout.ranges ?? []) {
    const index = range.eventIndex, base = baseOf(index), shape = timelineBlockShape(range, colorsOf(index)), radius = layout.arrangement === 'gantt' ? Math.min(shape.box.height / 2, shape.box.width / 2, 5 * scale) : 0;
    onBlock.set(index, shape.stroke ? paintOf(shape.text, base) : reads(shape.fill));
    shapes.push({ role: 'node', index, path: range.path, box: boxOf(shape.box), preset: radius ? 'roundRect' : 'rect', ...(radius ? { radius: round(radius) } : {}), fill: paintOf(shape.fill, base), ...(shape.stroke ? { line: { color: paintOf(shape.stroke.color, base), width: round(shape.stroke.width) } } : {}) });
  }
  for (const link of layout.rangeLinks ?? []) line(link.eventIndex, { x: link.x1, y: link.y1 }, { x: link.x2, y: link.y2 }, border, scale);
  for (const marker of layout.markers) {
    const index = marker.eventIndex, base = baseOf(index);
    let ink = reads(base.hex);
    for (const shape of timelineMarkerShapes(marker, colorsOf(index))) {
      // A ring is drawn inside the marker's circle, so its outer edge is where a dot's would be.
      const hollow = shape.role === 'marker' && marker.kind === 'ring' && marker.status !== 'planned', stroke = hollow ? { color: legible(normalize(base.hex) ?? base.hex, normalize(colors.background) ?? '#FFFFFF', TIMELINE_OUTLINE_MIN_CONTRAST), width: marker.radius * .42 } : shape.stroke;
      const radius = hollow ? shape.radius - marker.radius * .21 : shape.radius;
      shapes.push({ role: shape.role === 'marker' ? 'node' : 'mark', index, ...(shape.role === 'marker' ? { path: marker.path } : {}), preset: 'ellipse', box: boxOf({ x: shape.cx - radius, y: shape.cy - radius, width: 2 * radius, height: 2 * radius }),
        fill: hollow ? background : paintOf(shape.fill ?? colors.background, base), ...(stroke ? { line: { color: paintOf(stroke.color, base), width: round(stroke.width) } } : {}) });
      if (shape.role === 'marker' && marker.status === 'planned') ink = paintOf(legible(normalize(base.hex) ?? base.hex, normalize(colors.background) ?? '#FFFFFF', TIMELINE_TEXT_MIN_CONTRAST), base);
    }
    if (marker.kind !== 'badge') continue;
    if (options.icons[index]) { marker.icon = { cx: round(marker.x), cy: round(marker.y), diameter: round(1.1 * marker.radius), paint: ink }; continue; }
    const fontSize = options.snapFontSize(marker.radius * .95);
    labels.push({ role: 'number', index, text: options.numbers[index]!, fontSize, baseline: round(marker.y + .35 * fontSize), box: boxOf({ x: marker.x - marker.radius, y: marker.y - .61 * fontSize, width: 2 * marker.radius, height: 1.22 * fontSize }), color: ink });
  }
  for (const mark of layout.rowIcons ?? []) mark.paint = paintOf(legible(normalize(baseOf(mark.eventIndex).hex) ?? colors.text, normalize(colors.background) ?? '#FFFFFF', TIMELINE_OUTLINE_MIN_CONTRAST), baseOf(mark.eventIndex));
  // The texts: a name in its event's color where it reads on the slide; a text on a bar in the color that reads there.
  for (const part of layout.parts) {
    const index = part.eventIndex;
    if (index === undefined) continue;
    if (part.onBlock) part.paint = onBlock.get(index) ?? text;
    else if (part.role === 'what' && options.eventColors[index]) part.paint = paintOf(legible(normalize(baseOf(index).hex) ?? colors.text, normalize(colors.background) ?? '#FFFFFF', TIMELINE_TEXT_MIN_CONTRAST), baseOf(index));
    else if (part.status === 'planned') part.paint = paintOf(timelineTextColor(part, colors), text);
  }
  return { shapes, labels };
}
