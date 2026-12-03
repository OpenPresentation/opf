# OPF decks study: round 2 (evidence branch, never merged)

Round 2 of the study, done on the owner's Windows computer with PowerPoint on 2026-12-03 against the published OPF 0.37.1 packages. Study only: nothing in OPF was changed, and no issue or pull request was opened.

## Dataset

200 decks as PDF (2,833 pages, all 960 x 540 pt): round 1's 17 decks plus 183 new ones. 79 repeated closing slides were excluded, leaving 2,557 round 2 slides (2,755 over both rounds). Decks are named by id only (E001 to E200); the id mapping, the originals, the recreation decks and every picture of an original stay in the owner's work folder.

## Results

Report 1, format coverage (`report/report-1-format-coverage-2nd.md`; private page https://claude.ai/artifact/K3uMJAzWafEns1DYuav81y):

| Round 2 | Slides | Exact | Close, minor | Close, visible | Only by drawing | Not possible |
| --- | --- | --- | --- | --- | --- | --- |
| Recreated by hand, calibrated (measured) | 99 | 2 | 15 | 43 | 39 | 0 |
| All slides, estimated as if recreated (inferred) | 2,557 | 45 | 428 | 1,210 | 874 | 0 |
| Predicted by reviewers, not recreated (inferred, too optimistic) | 2,458 | 216 | 1,020 | 933 | 287 | 2 |

Report 2, defaults upgrade (`report/report-2-defaults-upgrade-2nd.md`; private page https://claude.ai/artifact/BEFMVinuSGP5yKszYXtGXz): ten families of looks, the measured gap between the 200 decks and OPF's defaults, a six-theme proof on original content (`proof/`), ten Phase 0 decisions and the Design defaults (DD) plan.

All recommendations, organized by owning program and phase: `out/rec/index.md` (100 items and 10 decisions; details in `out/rec/format-engine.md` and `out/rec/defaults-plan.md`, machine-readable twins beside them).

PowerPoint: `native/report2.md` (80 OPF exports opened in PowerPoint 16 through the repository's native driver, read-only; every object native; fonts not embedded; importer defects found on the round trip).

## Layout

- `briefs/`: the briefs each agent worked from.
- `tools/`: the scripts (run Python with `-I`, paths as arguments). Recreation scripts are left out: they write decks that follow the originals' wording.
- `out/`: features, fonts and licenses, patterns and families (with the second reviewer's corrections), metrics summaries, classifications per deck, aggregates, recommendations.
- `recreate/`: per recreated deck only the grades, the review and the notes; `calibration.json` and `calibration.md` hold the one grading rule applied across reviewers.
- `native/`: PowerPoint reports and numbers.
- `proof/`: the theme proof (invented content, own renders, decks).
- `report/`: both reports in Markdown.
