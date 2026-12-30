/**
 * Text along a curve (`textCurve`, opf#1954): one line of a shape's text drawn along a circle, an arch or a wave inside the shape's frame,
 * less its insets. Core places every letter, so the preview, the PNG and the PDF agree, and gives the box and adjust value of the matching
 * PowerPoint text effect (`textCircle`, `textArchUp`, `textArchDown`, `textWave1`), whose letters stay editable text.
 *
 * - `circle`: once around, clockwise from the bottom, so centered text has its middle at the top.
 * - `arch-up`: over the top half, left to right; `arch-down`: under the bottom half, left to right, the letters upright.
 * - `wave`: one wave across. PowerPoint moves the letters up and down without turning them, and so does this.
 */
export const TEXT_CURVES = ['circle', 'arch-up', 'arch-down', 'wave'] as const;
export type TextCurve = typeof TEXT_CURVES[number];
interface Box { x: number; y: number; width: number; height: number }
const round = (value: number) => Math.round(value * 1e6) / 1e6 || 0;

/** How far a letter rises over its baseline and falls under it, as shares of the type size: what keeps the letters inside the insets. */
const RISE = .78, FALL = .22;
/** How far under the curve of its text effect PowerPoint sets the letters, as a share of the type size (measured in PowerPoint 16.0). */
const DROP = .167;
/** The share of the curve text may take: a circle's ends stay apart, and a face PowerPoint measures a little wider still fits. */
const FILL: Record<TextCurve, number> = { circle: .96, 'arch-up': .98, 'arch-down': .98, wave: 1 };
/**
 * textWave1's adjust value: the wave's height as a share of the box's, 20% at most. PowerPoint stretches the letters' own ink (measured in
 * 16.0: every face, size and word, with and without descenders), not their line height, to what the wave leaves of the box, across as well as
 * down. So the box is the ink's height over WAVE_BAND, which keeps the letters at their size, and the wave is a third of the ink's height.
 */
const WAVE = .2, WAVE_BAND = 1 - 2 * WAVE;
/** Where the ink of a line lies: over and under its baseline, and from the line's start, in the units of its type size. */
export interface LineInk { top: number; bottom: number; left: number; right: number }
const TALL = /[\p{Lu}\p{N}bdfhijklt!?&%$#@()[\]{}|/\\"'\u2018-\u201D]/u, MARKED = /[\p{Lu}]\p{M}/u, DEEP = /[gjpqy,;()[\]{}|Qµ]/u, LATIN = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]/u;
/** The ink of a line without its font: by the kinds of its letters, for a host that measures no outlines. */
export function estimatedInk(text: string, size: number, width: number): LineInk {
  const letters = [...text.normalize('NFD')], other = letters.some(letter => !LATIN.test(letter));
  const top = MARKED.test(letters.join('')) ? .92 : other || letters.some(letter => TALL.test(letter)) ? .72 : .53, bottom = other || letters.some(letter => DEEP.test(letter)) ? .21 : .01;
  return { top: top * size, bottom: bottom * size, left: 0, right: width };
}

/** One letter (a grapheme, or a whole word of a joined script) on the curve: its baseline's middle, and how it stands there. */
export interface CurvedGlyph {
  text: string;
  /** The fragment of the fitted line it belongs to (`richLines[0].fragments`), 0 for a plain text. */
  fragment: number;
  x: number; y: number; width: number;
  /** Degrees clockwise about (x, y); a wave's letters are slanted instead (`slant`: the slope of the line under them). */
  rotate?: number;
  slant?: number;
}
export interface ComposedTextCurve {
  kind: TextCurve;
  glyphs: CurvedGlyph[];
  /** The PowerPoint text effect: its preset, its adjust values in DrawingML units and the frame of the text it is applied to, turned by `rotate` degrees about its center. */
  warp: { preset: 'textCircle' | 'textArchUp' | 'textArchDown' | 'textWave1'; avLst: Record<string, number>; box: Box; rotate?: number };
}

/** The ellipse the letters stand on at a size: the inner box less the letters' rise (their fall, for text under the arch). */
function ellipse(kind: TextCurve, inner: Box, size: number): { cx: number; cy: number; a: number; b: number } {
  const inset = size * (kind === 'arch-down' ? FALL : RISE);
  return { cx: inner.x + inner.width / 2, cy: inner.y + inner.height / 2, a: Math.max(inner.width / 2 - inset, .01), b: Math.max(inner.height / 2 - inset, .01) };
}
const STEPS = 180;
/** Angle in degrees at each step of the curve, and the length walked to it. */
function walk(kind: TextCurve, a: number, b: number): { angles: number[]; lengths: number[] } {
  const [from, sweep] = kind === 'circle' ? [90, 360] : kind === 'arch-up' ? [180, 180] : [180, -180];
  const angles: number[] = [], lengths: number[] = [];
  let last: [number, number] | undefined, length = 0;
  for (let step = 0; step <= STEPS; step++) {
    const angle = from + sweep * step / STEPS, t = angle * Math.PI / 180, point: [number, number] = [a * Math.cos(t), b * Math.sin(t)];
    if (last) length += Math.hypot(point[0] - last[0], point[1] - last[1]);
    last = point;
    angles.push(angle);
    lengths.push(length);
  }
  return { angles, lengths };
}

/** The width a line of text may take on the curve at a type size, inside `inner`; 0 when letters of that size do not fit the box at all. */
export function curveRoom(kind: TextCurve, inner: Box, size: number, lineHeight: number): number {
  if (kind === 'wave') return lineHeight / WAVE_BAND <= inner.height + .5 ? inner.width : 0;
  const { a, b } = ellipse(kind, inner, size);
  // Letters taller than the ring is deep would meet in its middle.
  if (Math.min(a, b) < size * (kind === 'arch-down' ? 1.2 : .6)) return 0;
  return walk(kind, a, b).lengths[STEPS]! * FILL[kind];
}

/** The letters of a line on the curve. `pieces` are its letters in reading order with their places along the line. */
export function placeOnCurve(kind: TextCurve, inner: Box, size: number, lineHeight: number, width: number, pieces: readonly { text: string; fragment: number; x: number; width: number }[], alignment: 'left' | 'center' | 'right', ink?: LineInk): ComposedTextCurve {
  const share = alignment === 'left' ? 0 : alignment === 'right' ? 1 : .5;
  if (kind === 'wave') {
    const own = ink ?? estimatedInk(pieces.map(piece => piece.text).join(''), size, width), tall = Math.max(own.top + own.bottom, size * .1), across = Math.max(own.right - own.left, .01);
    const height = tall / WAVE_BAND, rise = height * WAVE, start = inner.x + (inner.width - width) * share, baseline = inner.y + inner.height / 2 + size * .3;
    const x = start + own.left, y = baseline - own.top - rise;
    // textWave1's curve: one cubic whose handles lie at a third and two thirds of the width, 10/3 of the wave's height up and then down.
    const reach = rise * 10 / 3;
    const glyphs = pieces.map((piece): CurvedGlyph => {
      const t = Math.min(1, Math.max(0, (piece.x + piece.width / 2 - own.left) / across));
      const slope = 3 * reach * (-6 * t * t + 6 * t - 1) / across;
      return { text: piece.text, fragment: piece.fragment, x: round(start + piece.x + piece.width / 2), y: round(baseline + 3 * t * (1 - t) * (2 * t - 1) * reach), width: round(piece.width), slant: round(slope) };
    });
    return { kind, glyphs, warp: { preset: 'textWave1', avLst: { adj1: WAVE * 100000, adj2: 0 }, box: { x: round(x), y: round(y), width: round(across), height: round(height) } } };
  }
  const { cx, cy, a, b } = ellipse(kind, inner, size), { angles, lengths } = walk(kind, a, b), total = lengths[STEPS]!, start = (total - width) * share;
  const glyphs = pieces.map((piece): CurvedGlyph => {
    const at = Math.min(total, Math.max(0, start + piece.x + piece.width / 2));
    let step = 1;
    while (step < STEPS && lengths[step]! < at) step++;
    const from = lengths[step - 1]!, to = lengths[step]!, angle = angles[step - 1]! + (angles[step]! - angles[step - 1]!) * (to > from ? (at - from) / (to - from) : 0);
    const t = angle * Math.PI / 180, direction = kind === 'arch-down' ? -1 : 1;
    const turn = Math.atan2(direction * b * Math.cos(t), -direction * a * Math.sin(t)) * 180 / Math.PI;
    return { text: piece.text, fragment: piece.fragment, x: round(cx + a * Math.cos(t)), y: round(cy + b * Math.sin(t)), width: round(piece.width), rotate: round(turn) };
  });
  const preset = kind === 'circle' ? 'textCircle' : kind === 'arch-up' ? 'textArchUp' : 'textArchDown';
  // PowerPoint sets the letters DROP under the effect's curve, so its curve lies that much outside theirs (inside, for text under the arch).
  const drop = size * DROP * (kind === 'arch-down' ? -1 : 1), frame = (w: number, h: number): Box => ({ x: round(cx - w), y: round(cy - h), width: round(2 * w), height: round(2 * h) });
  // textCircle runs once around only from the left (any other start shortens its way), so its frame is turned to start at the bottom.
  // The left is its default start; LibreOffice can drop the text where the value is written out.
  if (kind === 'circle') return { kind, glyphs, warp: { preset, avLst: {}, box: frame(b + drop, a + drop), rotate: 270 } };
  return { kind, glyphs, warp: { preset, avLst: { adj: kind === 'arch-up' ? 10800000 : 0 }, box: frame(a + drop, b + drop) } };
}

/** Scripts whose letters join or combine across a word: the word stays whole on the curve. */
const JOINED = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Mongolian}\p{Script=Nko}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}\p{Script=Sinhala}]/u;
/** The pieces of a text that turn on their own on a curve: its graphemes, or whole words of a joined script. */
export function curvePieces(text: string): string[] {
  return text.split(/(\s+)/u).filter(Boolean).flatMap(word => JOINED.test(word) ? [word] : typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word)].map(entry => entry.segment) : [...word]);
}
