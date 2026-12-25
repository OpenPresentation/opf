/**
 * Timeline event status (FA-11): how a `done`, `current` or `planned` event looks in the SVG
 * preview and in the PPTX export. Core's timeline layout places the markers and the text and
 * records each event's status on them (see `TimelineLayout.markers` and `TimelineTextPart.status`).
 * This derives, from that geometry and the deck's colors, the shapes and text colors to draw, so
 * both engines draw the same marker in the same place and colors.
 *
 * - no status, `done`: a filled marker in the primary color, normal text (today's marker).
 * - `current` ("we are here"): the same filled marker inside a ring, and the label is bold
 *   (layout sets the weight, so the measured line breaks already include it).
 * - `planned`: a hollow marker (primary-color outline over the slide background) and muted text.
 *
 * Text colors are kept at 4.5:1 against the slide background, outlines and rings at 3:1.
 */
import type { TimelineLayout, TimelineTextPart } from './composition.js';
import { textColorForFill } from './color.js';
import { legible, normalize } from './legible-color.js';

export const TIMELINE_STATUSES = Object.freeze(['done', 'current', 'planned'] as const);
export const TIMELINE_TEXT_MIN_CONTRAST = 4.5;
export const TIMELINE_OUTLINE_MIN_CONTRAST = 3;

export interface TimelineStatusColors {
  /** The slide background the timeline sits on. */
  background: string;
  /** The marker color (the deck's primary color). */
  primary: string;
  /** The color of normal timeline text. */
  text: string;
  /** The muted color of planned events' text (the deck's secondary text). */
  mutedText: string;
}

export interface TimelineMarkerShape {
  /** `marker` is the event's dot (or hollow circle), `ring` the circle around a current event's dot. */
  role: 'marker' | 'ring';
  /** DrawingML preset name for native export. */
  shape: 'ellipse';
  cx: number;
  cy: number;
  /** Radius of the drawn ellipse (the marker's `radius`, or the ring's `ring.radius`, 1.6 times it). An outline is centered on the edge, so it reaches half its width beyond. */
  radius: number;
  /** Fill color; undefined means no fill (nothing draws inside the shape). */
  fill?: string;
  /** Outline; undefined means no outline. */
  stroke?: { color: string; width: number };
}

/** The shapes of one marker from `layout.markers`, back to front: the ring (current only), then the marker. */
export function timelineMarkerShapes(marker: TimelineLayout['markers'][number], colors: TimelineStatusColors): TimelineMarkerShape[] {
  const background = normalize(colors.background) ?? '#FFFFFF';
  const primary = normalize(colors.primary), outline = primary ? legible(primary, background, TIMELINE_OUTLINE_MIN_CONTRAST) : colors.primary;
  const shapes: TimelineMarkerShape[] = [];
  const width = marker.strokeWidth ?? 0;
  // The ring and the hollow marker are filled with the slide background so the connector does not show through them.
  if (marker.status === 'current' && marker.ring) {
    shapes.push({ role: 'ring', shape: 'ellipse', cx: marker.x, cy: marker.y, radius: marker.ring.radius, fill: colors.background, stroke: { color: outline, width } });
  }
  if (marker.status === 'planned') {
    shapes.push({ role: 'marker', shape: 'ellipse', cx: marker.x, cy: marker.y, radius: marker.radius, fill: colors.background, stroke: { color: outline, width } });
  } else {
    shapes.push({ role: 'marker', shape: 'ellipse', cx: marker.x, cy: marker.y, radius: marker.radius, fill: colors.primary });
  }
  return shapes;
}

/**
 * The color of one timeline text part: muted for a planned event, the normal text color otherwise, kept at >= 4.5:1. A status word
 * (LH-121, role `status`) is in the primary color for the current event and muted for the others.
 */
export function timelineTextColor(part: Pick<TimelineTextPart, 'status'> & { role?: TimelineTextPart['role'] }, colors: TimelineStatusColors): string {
  const background = normalize(colors.background) ?? '#FFFFFF';
  if (part.role === 'status' && part.status === 'current') { const primary = normalize(colors.primary); return primary ? legible(primary, background, TIMELINE_TEXT_MIN_CONTRAST) : colors.primary; }
  if (part.status !== 'planned' && part.role !== 'status') return colors.text;
  const muted = normalize(colors.mutedText);
  return muted ? legible(muted, background, TIMELINE_TEXT_MIN_CONTRAST) : colors.mutedText;
}

/** #1304: how one period block of `layout.ranges` is drawn: its rectangle (an outline stays inside the block), its fill, its outline and the color of a name on it. */
export function timelineBlockShape(range: NonNullable<TimelineLayout['ranges']>[number], colors: TimelineStatusColors): { box: { x: number; y: number; width: number; height: number }; fill: string; stroke?: { color: string; width: number }; text: string } {
  if (range.status !== 'planned') return { box: range.box, fill: colors.primary, text: textColorForFill(colors.primary, colors.background, colors.text) };
  const background = normalize(colors.background) ?? '#FFFFFF', primary = normalize(colors.primary);
  const width = Math.min(range.strokeWidth ?? 0, range.box.width / 2, range.box.height / 2), { x, y } = range.box;
  return {
    box: { x: x + width / 2, y: y + width / 2, width: range.box.width - width, height: range.box.height - width }, fill: colors.background,
    stroke: { color: primary ? legible(primary, background, TIMELINE_OUTLINE_MIN_CONTRAST) : colors.primary, width }, text: timelineTextColor({ status: 'planned', role: 'what' }, colors),
  };
}
