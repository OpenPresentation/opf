# Round 2: prove the proposed wave-1 themes in OPF 0.37.1 (brief for one engineer)

The defaults plan `C:/opf-work/decks-study/out2/rec/defaults-plan.md` (read sections Phase 0, DD-01 to DD-09, "The theme set") proposes a new default theme `studio` and wave-1 themes `duet`, `night`, `gazette`, `plain`, `tonal`, each said to be buildable from records alone today. Prove or disprove that with pictures. Round 1 did this for one theme: `C:/opf-work/decks-study/round1/proof/` (read `notes.md`; its decks show how a deck defines its own theme, color scheme, font scheme and layouts in `catalogs.custom`).

ROOT = `C:/opf-work/decks-study`. OPF CLI 0.37.1: `ROOT/opf0371/node_modules/.bin/opf` (never a repository build). Metrics: `ROOT/round1/tools/metrics.py` (see `ROOT/out2/metrics/` for how it was run on OPF's defaults; run Python as `ROOT/venv/Scripts/python.exe -I`).

## Do

1. One original content set (a fictional subject you invent; nothing from the dataset, no real company, person or brand), ten slides: cover, agenda, section opener, statement, list or ruled rows, three cards, chart with one highlighted value and a takeaway, metrics, picture + text, closing. Pictures: generate abstract placeholder artwork with Pillow (as round 1's `tools/proof/make_assets.py`), one treatment per deck; no downloaded or dataset pictures.
2. Six decks, one per theme, same content, each with the theme, color scheme and font scheme defined in `catalogs.custom` exactly as the plan specifies them (hues, neutrals, accent, ramp, font pairing from bundled faces only, furniture, tone by role via slide `variant`, title mark). Use only records and keys: no overlays, no per-run styling, no per-cell styles (the plan's P0.10 rule). Where the plan's spec cannot be said with records today, do the nearest and write down exactly what could not be said (key, value, which step needs which format item).
3. Validate, render PNG and PDF, export PPTX for each. Build `ROOT/proof2/compare/<slide>.png` (the six themes side by side for each slide, labeled) and `ROOT/proof2/overview-<theme>.png` (one sheet per theme). Also render the same content with OPF 0.37.1's untouched defaults (no `design`) as the baseline `default`.
4. Run the metrics on the seven PDFs and compare with the plan's target table (section 2 of the plan): body size, title/body ratio, margins, background luminance SD, dark share, furniture, body contrast, colors. Write `ROOT/proof2/metrics.md`.
5. `ROOT/proof2/notes.md`: per theme, what was buildable, what was not, defects seen in the render (mark seen), and the plan steps that the proof confirms or contradicts.

Write only under `ROOT/proof2/` and scripts under `ROOT/tools2/proof2/`.

## Rules

- Original content only; never a dataset deck's palette, wording, pictures or composition. Fonts: bundled OPF faces only.
- Never start PowerPoint or any Office application (the supervisor runs PowerPoint). No network, no GitHub, no repository edits.
- Never name the product or vendor the dataset decks were made with, or any slide product other than PowerPoint, Keynote and LibreOffice Impress. American English. Mark claims measured / seen / inferred.
- Never wait in a loop. Do not spawn subagents. `opf convert` needs `--force` to overwrite.

Final message under 250 words: per theme buildable or not and the main defect, the metric gaps left against the targets, the format items that blocked the plan.
