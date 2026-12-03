# Round 2: the 80 recreation decks in PowerPoint (brief for one engineer; analysis only)

The supervisor ran PowerPoint (the repository driver, read-only, no window, no edit cases) over the PowerPoint exports of round 2's hand recreations. ROOT = `C:/opf-work/decks-study`.

- Inputs: `ROOT/native/in2/rec2-<id>/rec2-<id>.pptx` with OPF's previews in `preview/` (`s.png` for one-slide decks, `s-1.png`, `s-2.png` for two). The decks themselves: `ROOT/recreate2/<id>/` (deck, `draft.json` maps deck slide to original slide number, `grades.json`).
- The run: `ROOT/native/run-2/` (`run.json`, `files/<id>/result.json`, PowerPoint's slide pictures and its resaved copy per file), log `ROOT/native/run-2.log`.
- The first run's method and scripts, to reuse with new paths: `ROOT/native/report.md` (what was measured and how), `ROOT/round2/briefs/NATIVE.md` (its brief), scripts `ROOT/tools2/n_*.py`, `n_*.sh`, `n_outcomes.mjs` (each has a usage header). OPF CLI 0.37.1: `ROOT/opf0371/node_modules/.bin/opf`.

## Do

1. **Opens**: per file, opened or not, time, any error (from `run.json`).
2. **Looks**: PowerPoint's picture against OPF's preview per slide (`n_pairs.py`, `n_score.py`): MAD and share24; side-by-side sheets in `ROOT/native/sheets2/`. Open every sheet with MAD above 8 and at least 20 others; describe each visible difference and its cause (**seen**), grouped as in `report.md` section 2.
3. **Native objects**: per slide, PowerPoint's probe kinds (pictures, charts, tables, shapes, text): anything that became a picture, dropped, or changed (`n_native.py`).
4. **Round trip**: import each resaved copy with `opf convert` (`n_roundtrip.sh` into `ROOT/native/roundtrip2/`), and as a control the original export (`n_import_only.sh` into `ROOT/native/roundtrip2-control/`); count findings by rule; render and compare the imported deck to the preview; open sheets for every slide that changed in background or layout and say what changed.
5. **Check round 1's and the first run's findings again on this set**: fonts not embedded (which families moved lines), text color on dark and accent surfaces, `bold: false`, chart colors darkened in the export (the authors reported the 3:1 adjustment written into the chart XML), overlay text under 12 pt, importer losing `variant`, card reflow, chart colors on import, relative asset paths.

Write `ROOT/native/report2.md` (same structure as `report.md`, marks **measured** / **seen**), `ROOT/native/scores2.json`, `ROOT/native/roundtrip2.json`. Scripts you add go in `ROOT/tools2/` with an `n2_` prefix.

## Rules

- Never start PowerPoint, Excel or any Office application; the run is done. Never open a file in any application. No network, no GitHub.
- Read only under ROOT; write only under `ROOT/native/` (the files and folders above) and `ROOT/tools2/n2_*`. Python as `ROOT/venv/Scripts/python.exe -I`.
- Decks are other people's designs: never quote slide text; refer to slides as `E042 s-07` (the original slide number, from `draft.json`). Never name the product or vendor the decks were made with, or any slide product other than PowerPoint, Keynote and LibreOffice Impress.
- American English. Never wait in a loop (no `until`/`sleep` polling). Do not spawn subagents.

Final message under 250 words: opens, MAD median and max, objects changed, round-trip findings by rule, which earlier findings hold, new findings.
