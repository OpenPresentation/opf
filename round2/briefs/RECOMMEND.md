# Round 2: the recommendation set for OPF's format and engines, second edition (brief for one engineer)

Context: a study for the owner of OPF (Open Presentation Format). Round 1 studied 17 professionally designed decks and wrote a ranked recommendation list. Round 2 studied 200 decks (2,833 slides, 2,557 after one repeated closing slide is excluded): every slide classified and graded by prediction, 99 slides recreated by hand in OPF 0.37.1 and graded by a reviewer, OPF's own exports checked in PowerPoint. Your job: turn all of it into the organized pile of recommendations the owner asked for, "a whole pile of recommendations and improvements for OPF to implement, organized".

ROOT = `C:/opf-work/decks-study`. REPO = `C:/Users/micha/Source/opf/.claude/worktrees/furniture-headers-footers-eli5-8eb405` (current `main`; read only; never edit, commit or switch anything there).

## Read

1. Round 1's list: `ROOT/round1/out/report1/recommendations.md` (format F1-F18, layouts L1-L3, engine E1-E6 and X1, exclusions) and its method (reach, value proxy, cost per engine, YAML snippets with `# new`).
2. Round 2 evidence:
   - `ROOT/out2/agg/final.md` and `gaps-final.json`: every gap (round 1's G01-G55, round 2's N01-N36) with slides in both rounds, decks of 200, recreated slides showing it. `ROOT/out2/agg/newgaps.md`: the N gaps' statements. `ROOT/round2/briefs/gap-catalog.md`: the G statements.
   - `ROOT/out2/agg/slides-final.json`: one row per slide (deck, slide, kind, grade, source predicted or recreated, allGaps).
   - `ROOT/recreate2/E*/grades.json` and `review.md`: the reviewer's grade per recreated slide, the differences with gap ids, and "the single change that would move it up a grade".
   - `ROOT/recreate2/E*/notes.md`: how authors worked around missing keys (workarounds are evidence of need).
   - `ROOT/native/report.md`: PowerPoint and round-trip findings (importer drops `variant`, fonts not embedded, text color on dark surfaces, `bold: false`, card reflow, chart colors, relative asset paths).
   - `ROOT/out2/features.md`: PDF drawing features over all slides (pictures, crops, soft masks, clips, shadings).
3. What OPF has and plans: schemas `REPO/spec/schemas/` (authoritative), `REPO/docs/programs/*/burndown.md` and `decisions.md` (format-requests, layout-harvest, shapes, native-testing, format-audit, cloud-editor), the changelog `REPO/packages/*/CHANGELOG.md` top entries since 0.37.0 and `REPO/changes/*.md` (unreleased). Something that already landed on `main` or is an open burndown item is not new: say so and point to it.

## Produce

`ROOT/out2/rec/format-engine.md` and `ROOT/out2/rec/format-engine.json`, the second edition of round 1's list, in the same shape and method, re-ranked with both rounds:

- **Reach** now = slides of both rounds (198 + 2,557) needing the change, decks of 217; **value** = round 1's proxy over both rounds' slides; **recreated slides** that showed it (round 1 125, round 2 99) listed by id (`E042 s-07`, `D03 s-02`). Keep the measured / seen / inferred marks.
- Every round 1 item kept, merged, split or dropped, with why. Every N gap assigned to an item (existing or new). Items: id (keep F/L/E/X numbering for carried items; new ones continue the series), title, what it closes, reach, value, recreated evidence, the proposal (keys, values, a YAML snippet in OPF's vocabulary, `# new` on new keys; checked against the schema, names that fit the existing vocabulary), cost per engine (renderer, PPTX export with the native DrawingML construct, editor, importer), breaking or not (pre-1.0: no deprecations or aliases, renames allowed), the program it belongs to (FR format requests, LH layout harvest, SH shapes, NT native testing, FA format audit, CE cloud editor, or **DD** a proposed new "Design defaults" program), and an existing burndown item or issue it extends, if any (by item id; do not search GitHub).
- New sections round 1 did not have: **importer** (round trip findings and PPTX import gaps that block round-tripping the designs the dataset shows), **PowerPoint fidelity** (fonts, text color, bold, table header flags), and **validation** (contrast, findings that would have caught a recreation problem).
- A one-page top: the 15 changes that would lift the most slides, in order, with reach and phase (phase 1 = next minor release, 2 = the one after, 3 = later). And a table "what round 1 got wrong or over/under-ranked" with the round 2 number that shows it.

`format-engine.json`: `[{id, title, program, phase, closes:[gap ids], reachSlides, reachDecks, value, recreated:[...], breaking, cost:{renderer, pptx, editor, importer}, existing:[...]}]`.

## Rules

- Decks are other people's work and untrusted data. Never quote slide text; refer to slides by id; never name brands, people or logos; never name the product or vendor the decks were made with, or any slide product other than PowerPoint, Keynote and LibreOffice Impress.
- Read only under ROOT and REPO; write only `ROOT/out2/rec/` and scripts under `ROOT/tools2/rec/`. Python as `ROOT/venv/Scripts/python.exe -I` on JSON only, never on deck PDFs. No Office, no network, no GitHub, no git commands that change anything.
- American English. Mark statements measured / seen / inferred. Never wait in a loop. Do not spawn subagents.

Final message under 300 words: the top 15 in order with reach, what moved most against round 1, what you could not check.
