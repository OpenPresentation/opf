# Filled dots in PowerPoint

Measured with PowerPoint 16.0.20625 on Windows, 2026-12-29, from `dots-test` (commit 08ac6260): `graphics.pptx` (60 slides) and `backgrounds.pptx` (24 slides). Evidence only, not for merging.

## Comparison

All 34 slides with an expected picture match: 24 in `graphics.pptx`, 10 in `backgrounds.pptx`. No dots are missing and none are misplaced. The total darkness of the graphics slides is 0.94 to 1.01 times the expected picture; the lowest is slide 60, Dot frame (0.94, was 0.86 with round-capped lines).

The text uses a substitute font (Figtree is not installed), so it is a little narrower and the bullets are larger.

## Dots that touch (graphics 36, 39, 42, 45, 54, 57)

Exported at 3840 px and searched for ground color enclosed by dots. There are no holes or white spots inside dots. The largest enclosed area is 2 pixels at 3840 px, in the natural gap between neighboring dots. Where partly transparent dots overlap, the overlap looks stronger (more opaque).

## Group scaled to 60 percent (graphics 9, 36, 54)

Dots shrink with the graphic. Each group kept its item count (7, 12 and 16).

## Opening time

`Presentations.Open`, PowerPoint already running, file on the local disk.

| File | First | Second | Third |
| --- | --- | --- | --- |
| graphics.pptx | 0.60 s | 0.29 s | 0.33 s |
| backgrounds.pptx | 0.18 s | 0.16 s | 0.17 s |

## Errors

None. No window title said "Repaired". PowerPoint's alerts were off, so a message box would not have appeared.

## Files

`sheet-1`, `sheet-2`: graphics, expected beside PowerPoint. `sheet-3`: backgrounds. `sheet-4`: touching dots at 3840 px. `sheet-5` and `scaled60-*`: groups at 60 percent.
