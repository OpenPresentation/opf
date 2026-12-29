# Native shape graphics in PowerPoint

Measured with PowerPoint 16.0.20625 on Windows, 2026-12-29, from `graphic-test/graphics.pptx` (commit 666b0977, 60 slides). Evidence only, not for merging.

## Comparison with the expected pictures

All 60 graphics match in place, shape, colors, gradients, round dots and light or dark ground. Every graphic is one group of native shapes and uses theme colors only.

Three slides differ in weight at 1280 pixels. "Weight" is the total darkness of the graphic compared with the expected picture (1.00 = same).

| Slide | 1280 px | 3840 px | Note |
| --- | --- | --- | --- |
| 53 Line wave divider | 1.31 | 1.15 | lines look heavier |
| 56 Line beam divider | 1.27 | 1.08 | lines look heavier |
| 60 Dot frame | 0.86 | 0.97 | dots look slightly smaller |

Lines on 53 and 56 are 14793 EMU, 1.55 px at 1280 wide. A ratio of about 1.3 fits PowerPoint drawing them 2 px wide. The other line graphics exported at 3840 px (2, 5, 14, 41) measured 1.07 to 1.12 there, and 0.98 to 0.99 at 1280 px.

The text uses a substitute font (Figtree is not installed), so it is a little narrower and the bullets are larger.

## Theme

- Accent 1 set to red: slides 1, 4, 10 and 13 turn red, with all gradients and tints.
- Style 4 on slide 1: ground dark, text light, graphic stays red and fades into the dark ground.
- Style 1 on slide 4: ground light, text dark; edges and highlights change from light to dark.
- Saved, closed and reopened: slides 1 and 4 are identical.

## Move and scale

Slide 1: the group moved 50 points right and down and was scaled to 60 percent (386.19 to 231.71 points). It stayed one group with the same 9 items, undistorted.

Line widths do not scale with the group. Slides 9 and 14 were scaled too, as an extra. The dots are round-capped lines, so they keep their size (for example 3.09 points before and after) while their spacing shrinks, and slide 9 looks crowded at the top. On slide 14 the lines look slightly heavier.

## Errors

None. Every file opened and saved without an error and no window title said "Repaired". PowerPoint's alerts were off, so a message box would not have appeared.

## Files

`sheet-1` to `sheet-5`: expected beside PowerPoint. `sheet-6`: theme and scale tests. The other pictures are the single exports of those tests.
