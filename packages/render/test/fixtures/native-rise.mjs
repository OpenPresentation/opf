// opf#1556: how far (px) the preview lifts a line from core's baseline, one size below the line's top, to the one PowerPoint gives its fonts.
import {nativeFirstBaseline} from '../../dist/fonts.js';

export const nativeRise = (style, size) => size * (1 - nativeFirstBaseline([style].flat().map(item => item.sourceFontFamily ?? item.fontFace?.family ?? item.fontFamily)));

/** The same for a line of runs (core's RichTextLine): its largest runs count, and a line whose runs are all smaller than its slot stays. */
export function nativeLineRise(line) {
  const sizeOf = run => run.nominalSize ?? run.fontSize, largest = Math.max(...line.fragments.map(sizeOf)), ascent = line.baseline - line.y;
  return ascent >= largest * .75 * 1.35 ? 0 : nativeRise(line.fragments.filter(run => sizeOf(run) >= largest - .01).map(run => run.style), ascent);
}
