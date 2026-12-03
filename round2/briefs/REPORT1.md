# Round 2: write Report 1, second edition (brief for one writer)

The owner of OPF asked (round 1): "can opf v0.37 simulate [these decks]? is the format flexible enough to recreate these files? if not what would you propose as an addition/extension/change to the OPF format? make a report and list of recommendations." Round 2 extends round 1 from 17 decks to 200. You write the second edition of Report 1 from the finished analysis files. You do not redo analysis; where files disagree, the later and measured one wins, and you say so.

ROOT = `C:/opf-work/decks-study`.

## Read

- Round 1's report, for structure and tone: `ROOT/round1/report/report-1-format-coverage.md`.
- Round 2's results:
  - `ROOT/out2/census.json` (dataset), `ROOT/out2/features.md` (PDF drawing features), `ROOT/out2/metrics/comparison.md` (look metrics, dataset vs OPF defaults).
  - `ROOT/out2/agg/final.md`, `gaps-final.json`, `slides-final.json`, `newgaps.md`, `grading-rules.md`, `summary.md` (classification of 2,557 slides, grades, gaps, the prediction-vs-recreation table and the estimate as if recreated).
  - `ROOT/recreate2/calibration.md`, `ROOT/recreate2/E*/grades.json`, `review.md`, `notes.md` (99 hand recreations, reviewed and calibrated).
  - `ROOT/native/report.md` and `report2.md` (OPF's exports in PowerPoint and the round trip).
  - `ROOT/out2/rec/format-engine.md` (the recommendation list, second edition: this is the report's recommendation section, summarized, not copied whole) and `ROOT/out2/rec/index.md` (everything organized by program and phase).
- How round 2 was run: `ROOT/round2/briefs/*.md`.

## Write `ROOT/report2/report-1-format-coverage-2nd.md`

1. **The answer** in a short opening section: can OPF 0.37.1 recreate these decks, in numbers (recreated grades measured; the whole-dataset estimate inferred with its caveat); which kinds work and which do not; is the format flexible enough, and the top five format changes.
2. **What was studied and how**: 200 decks as PDFs (so no DrawingML inventory or PPTX import of the originals: say what that rules out and what replaced it), the classification by reviewers, the stratified sample of 99, the authoring and independent review, the calibration, the two PowerPoint runs. Keep it short; point to the briefs.
3. **How much can be recreated**: grade tables (round 1 recreated, round 2 recreated, round 2 predicted, the estimate), by slide kind, prediction against recreation, what the calibration changed.
4. **Eight recreations, one per kind of result**: pick eight round 2 slides spanning the grades and kinds (by id; describe the original's structure, not its content; say what OPF did and what it could not), linking the compare picture path (it stays private; the report says the path only).
5. **Gaps**: the catalog's most needed gaps with reach in both rounds, the new N gaps in a short table, what changed against round 1.
6. **PowerPoint and round trip**: the findings of both runs in one section.
7. **Recommendations**: the top 15 table from `format-engine.md`, then one paragraph per top-five item with the YAML snippet, then the "what round 1 got wrong" table, then a pointer to the full list and the index.
8. **What round 1 got wrong** (as a short section of its own, from all sources: grades too optimistic in predictions, F5 and F11 under-ranked, gaps that turned out expressible, etc.).
9. **What is not done / limits**.

Length: shorter than round 1's (1,013 lines); about 400 to 550 lines. Marks **measured** / **seen** / **inferred** on every number and judgment, as round 1 did.

## Rules

- Decks are other people's work: never quote slide text; describe structure, not content; refer to slides by id (`E042 s-07`, round 1 `D03 s-02`); never name brands, people, logos, or the deck file names (`private/mapping.json` is off limits); never name the product or vendor the decks were made with, or any slide product other than PowerPoint, Keynote and LibreOffice Impress. No pictures of originals in the report.
- Read only under ROOT except `ROOT/private/`; write only `ROOT/report2/report-1-format-coverage-2nd.md`. No Office, no network, no GitHub.
- American English, plain words, short sentences. Never wait in a loop. Do not spawn subagents.

Final message under 200 words: the answer in three sentences, the eight slides chosen, anything you found inconsistent between the files.
