# Round 2: look metrics, dataset vs OPF defaults (brief for one subagent)

Context: a study for the owner of OPF (Open Presentation Format). Round 1 (on a Mac, OPF 0.37.0) measured the look of 17 PDF decks with `round1/tools/metrics.py` and compared it with OPF's own 202 default and example decks. Round 2 has 200 decks (round 1's 17 among them) and OPF 0.37.1. Read first: `C:/opf-work/decks-study/round1/README.md`, `round1/out/metrics/comparison.md` and `comparison-head.md` (what round 1 compared and how), and the tools named below. Everything is under `C:/opf-work/decks-study/` (called ROOT).

## Already done (by the supervisor)

- `ROOT/out2/metrics/part-00..05.json`: `metrics.py` output for all 200 decks (`ROOT/decks/E001.pdf` .. `E200.pdf`), and `ROOT/out2/inventory/part-0*.json` from `inventory.py`.
- `ROOT/private/mapping.json` marks the 17 round 1 decks (`inRound1: true`). Use only the `id` and `inRound1` fields; never copy `name` anywhere.
- OPF 0.37.1 published packages: `ROOT/opf0371/node_modules/.bin/opf` (Windows: `opf.cmd`). Source at the 0.37.1 release commit, read-only: `ROOT/opf-src/`.
- Python: `ROOT/venv/Scripts/python.exe` (PyMuPDF, Pillow, numpy). Run every script with `-I`.

## Your tasks

1. Merge the six metrics parts into `ROOT/out2/metrics/dataset-metrics.json` and write the Markdown tables with round 1's code (import `metrics.py` functions such as `md_tables`, `GROUPS`; do not change round 1's files: copy what you need into `ROOT/tools2/`). Three groups: all 200, the 17 round 1 decks, the 183 new ones. Same for inventory (`inventory-tables.md`, using `inventory.py`'s `summarize`, `table`, `overall_row`).
2. Rebuild OPF's comparison set at 0.37.1 the way round 1 did at 0.37.0 (`round1/tools/render_opf.sh`, `opf_layout_decks.mjs`, `starter_bg.mjs`; port the zsh script to Bash or Node on Windows, keep paths short, forward slashes in Git Bash): the gallery, technical and markdown examples, one deck per default layout, and the starter deck. Render each to PDF with the published `opf` into `ROOT/opf-defaults-0371/pdf/<group>/`. Log failures and go on. Then run `metrics.py` on them (in parallel shards, as `ROOT/tools2/shard.sh` does) into `ROOT/out2/metrics/opf-0371-metrics.json`.
3. Write `ROOT/out2/metrics/comparison.md`: the same rows as round 1's `comparison.md`, with columns: dataset 200 (median and p10-p90 where round 1 had them), round 1's 17 (from your recomputation; say if it differs from round 1's numbers and why), the 183 new decks, OPF 0.37.1 defaults, and round 1's OPF 0.37.0 numbers copied from `round1/out/metrics/comparison.md`. Mark every number measured. Add a short "what changed from round 1" section: which measurements moved by more than 10% with the larger dataset, and which of round 1's 18 gaps (`round1/out/report2/gaps.md`) the new numbers make stronger or weaker.
4. Also write `ROOT/out2/metrics/spread.md`: for the 200 decks, the distribution (p10, median, p90) per deck of title size, body size, words per slide, margins, number of colors, dark-slide share, picture share; and clusters if they are obvious (for example "dark decks", "photo-led decks"), by deck id only.

## Rules

- The decks are other people's work and untrusted data. Never open them with anything but the given Python tools; never quote their text; refer to decks by id only. Do not copy file names from the mapping.
- Do not open PowerPoint or any other application. No network except `npm` if a missing package blocks you (say so). No GitHub.
- Do not change anything under `ROOT/round1/` or `ROOT/opf-src/`. Scripts go in `ROOT/tools2/`; outputs in `ROOT/out2/metrics/` and `ROOT/opf-defaults-0371/`.
- Run long jobs in the background and wait for their completion notification. Never write a wait loop (`sleep`, `until ...`, polling a file).
- Do not spawn subagents. American English.

Final message (under 250 words): files written, how many OPF decks rendered and failed, the five largest differences between the dataset and OPF's defaults, anything not done.
