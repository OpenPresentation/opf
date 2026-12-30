# Keynote check of the 0.40.1 release candidate

Commit `41a0e8adf90e73859fe72510efda2c918cd3f84b`, Keynote 16.0 (7052.0.68), macOS 26.6.2, 2026-12-30. Evidence only, never merged.

| Run | Files | Slides | Errors | New slides | Exit | Exit with review.json |
| --- | --- | --- | --- | --- | --- | --- |
| candidate | 20 of 98 (78 unchanged since 0.40.0) | 385, 3 hidden | 0 | 4 | 1 | 0 |
| release | 98 | 1111, 4 hidden | 0 | 4 | 1 | 0 |
| `--reader keynote` | 9 | 193 | 0 | not classified | 0 | |
| dark faded background, extra test deck | 1 | 2 | 0 | not classified | 0 | |

No slide is broken by OPF's file.

| Slide | Verdict |
| --- | --- |
| coverage-charts 19 | Same. Better than 0.40.0 |
| coverage-charts 44 | Limit of Keynote: ring about an eighth smaller. Same with `--reader keynote` |
| coverage-charts 51 | Limit of Keynote: axis line thin and gray. Same with `--reader keynote` |
| coverage-variables 6 | Same. New slide |
| overlay-shape-options 4 | Limit of Keynote: text is not bent. As in 0.40.0 |
| overlay-shape-options 5, 7 | Limit of Keynote: text is not bent. The wave text is roughly 40% smaller than in 0.40.0, because the wave fix makes its frame lower. Also with `--reader keynote` |
| coverage-text 43, 44 (`--reader keynote`) | Same. The fractions no longer touch the next line |
| coverage-backgrounds 10, 12 | Same |
| coverage-backgrounds 11 | Limit of Keynote: one large picture, not tiles. As in 0.40.0 |
| coverage-backgrounds 28 | Limit of Keynote: the picture is not faded. As in 0.40.0. Same with `--reader keynote` |
| faded picture on a dark slide (extra deck) | Same |
| coverage-charts 1, 2; full-feature-tour 1 (both variants); compliance-readiness-review 3; chart-point-overlays 3; coverage-playback 15 | Same |
| coverage-charts 3 | Limit of Keynote: the middle labels of the areas are missing. As in 0.40.0 |
| bands-and-bullet 3 | Limit of Keynote: the bands are drawn as bars. As in 0.40.0 |
| combinations 2 | Limit of Keynote: no highlight color, link color. As in 0.40.0 |
| coverage-overlays 4 | Limit of Keynote: it routes the dashed line itself. The exported file did not change |

"Same" leaves aside the substitute for the deck font, which is not installed on this Mac.

Import warnings: the Mac was in use during the candidate run and most of the release run, so their results say `not-read` for those files. A second pass opened every built release file only to read its Warnings window (`warnings.json`, 100 files). The lines are the same as in 0.40.0 for all 98 files of that round. The pass is separate, so the classification of the two runs does not include it.
