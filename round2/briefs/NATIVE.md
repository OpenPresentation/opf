# Round 2: PowerPoint results for OPF's own exports (brief for one subagent)

Context: a study for the owner of OPF (Open Presentation Format). Round 1 (Mac, no PowerPoint) made claims about OPF's PowerPoint export from reading the written XML only. The supervisor has now opened OPF's exports in PowerPoint 16.0 on Windows through the repository's native-testing driver. Your job is to turn the run into findings. You never start PowerPoint or any Office application yourself.

ROOT = `C:/opf-work/decks-study`. OPF 0.37.1 CLI: `ROOT/opf0371/node_modules/.bin/opf`. Python: `ROOT/venv/Scripts/python.exe -I` (PyMuPDF, Pillow, numpy). Repository checkout (read-only, for the driver's documentation and the result format): `C:/Users/micha/Source/opf/.claude/worktrees/furniture-headers-footers-eli5-8eb405` (read `docs/native-testing.md`, `scripts/native-acceptance/apps/powerpoint/README.md`, `scripts/native-acceptance/core/result/README.md`).

## Inputs

- `ROOT/native/in/<name>/<name>.pptx` and `ROOT/native/in/<name>/preview/*.png` (OPF's own preview of the same deck, one PNG per slide). Names: `proof-deck-0|A|B` (an original proof deck three ways: untouched defaults, better choices, hand-set overlays), `probe-*` (round 1's small probe decks; `probe-r1-fill` is invalid by design and has no export), `rr1-0370-Dxx` (round 1's 17 recreation decks as round 1 exported them with 0.37.0; previews are round 1's 0.37.0 renders), `rr1-0371-Dxx` (the same decks exported again with 0.37.1 with fresh previews). 0.37.1 changed no renderer or export code (its changelog), so 0.37.0 and 0.37.1 should match; say where they do not.
- `ROOT/native/run-1/`: the driver's run directory: per file a `result.json`, PowerPoint's picture of every slide (1920 x 1080), PowerPoint's own copy (`resaved.pptx`), `powerpoint-raw.json` and `powerpoint-run.json`. Find the exact layout by listing it.
- Round 1's claims: `ROOT/round1/README.md` ("Engine findings worth an issue each", six items), `ROOT/round1/out/report1/gaps.json` (cause X gaps G25, G53, G54, G55 and every gap that says "measured ... in the PPTX"), and each recreation's `pptx` field in `ROOT/round1-private/opf-decks-study/recreate/Dxx/grades.json` (what round 1 said the export wrote: `nativeObjects`, findings, notes).

## Tasks

1. **Opens**: per file, did PowerPoint open it (`open` verb), any error, timings. Repair prompts cannot be seen in this mode; say so.
2. **Looks**: for every slide, PowerPoint's picture against OPF's preview. Resize both to 1280 x 720, compute a difference score (mean absolute difference on a slightly blurred grayscale, and the share of pixels that differ by more than 24 levels), and build a labeled side-by-side sheet: left "OPF 0.37.x preview", right "PowerPoint 16.0", the deck and slide in the label, inside the image (the owner rejects unlabeled pictures). Write sheets to `ROOT/native/sheets/<name>/s-NN.png`. Then look at every sheet whose score is above the median of its deck and at least one per deck, and describe each visible difference in one line (text wrap or size, font substitution, chart drawing, missing or moved object, color). Mark each **seen**.
3. **Native**: from `result.json` per slide, count objects by kind and outcome (`native`, `changed`, `picture`, `dropped`); list every picture (rendered-as-image) object and what it was in OPF. Compare with round 1's per-deck `pptx.nativeObjects` and notes: confirmed, wrong, or not checkable.
4. **Round trip**: import every `resaved.pptx` (PowerPoint's own copy) with `opf convert <resaved.pptx> <ROOT/native/roundtrip/<name>/<name>.opf.json>`; record whether it imports and every finding by rule id (count per rule over all files). Render the imported deck to PNG (`opf convert ... s.png`) and score it against the original preview as in task 2 (sheets labeled "OPF preview of the original" / "OPF preview after PowerPoint round trip" in `ROOT/native/roundtrip-sheets/`). Report: what came back the same, changed, became a picture, or was lost, with the slides that show it.
5. **Round 1's six engine findings**: for each, say whether PowerPoint confirms it, using the probe decks and recreations (finding 1: `probe-r1c` and D10's chart slides, PowerPoint's own chart colors via `powerpoint-raw.json` where it records fills; finding 2: D08 s-10 and D17 s-04 icons; finding 3: the metric on an accent slide, D06 s-03 if it is among the recreated slides; finding 6: `probe-r1` overlay sizes). Findings 4 and 5 are validator behavior: re-run `opf validate` with 0.37.1 on the deck round 1 named (D06 for contrast warnings, D14 for the invalid custom layout: find the files under `ROOT/round1-private/opf-decks-study/` and `ROOT/native/src/`) and say whether it still holds.

## Output

`ROOT/native/report.md`: one table per task, then a list "round 1 claims checked" (claim, verdict confirmed / wrong / partly, evidence path), and "new findings" (anything PowerPoint shows that round 1 did not know), each marked measured or seen. Keep it under about 400 lines; details in JSON beside it (`ROOT/native/scores.json`, `ROOT/native/roundtrip.json`).

## Rules

- Never start, attach to or script PowerPoint, Excel or any application; the supervisor does that. Never open a `.pptx` in an application. Reading it as a zip is fine.
- The recreation decks follow other people's slides closely: their text and pictures stay in ROOT, never quoted at length in the report (refer to slides as `D07 s-03`). Never name the product or vendor the originals came from, or any slide product other than PowerPoint, Keynote, LibreOffice Impress.
- Scripts go in `ROOT/tools2/` and take paths as arguments; run Python with `-I`. Do not change `ROOT/round1/`, `ROOT/round1-private/` or the repository.
- Long jobs run in the background; wait for their completion notification. Never write a wait loop.
- Do not spawn subagents. American English. No network, no GitHub.

Final message under 300 words: headline numbers (files opened, slides compared, median score, objects by outcome, round trip imports and top rules), round 1 claims confirmed vs wrong, the three most important new findings, anything not done.
