# OPF decks study: round 1 (evidence branch, never merged)

This branch holds the own work of a study done for the owner of OPF on 2026-11-27, so that it can be resumed on another computer. It is not part of OPF and is never merged. `KICKOFF.md` is the prompt for the agent that continues it (round 2, on Windows with PowerPoint).

## The two questions

1. Can OPF 0.37 recreate a set of well-designed decks, and if not, what should the format add or change?
2. Can OPF's samples, defaults, examples and docs reach that level of quality (the look, never the content), and what is the plan to get there?

## State

- Study only. Nothing in OPF was changed, no issue and no pull request was opened. The owner said on 2026-11-27 "ok i'm interested in setting better defaults for sure" and then "ok hold off on implementing this for now, i want to study it in depth".
- The dataset was a zip of **17 PDF files (198 slides, all 960 x 540 pt), not PowerPoint files**. So round 1 has no inventory of PowerPoint's own XML and no measurement of import (`opf convert` does not read PDF). The originals were drawn with Poppler at 96 dpi.
- Everything was measured against the published 0.37.0 packages (a clean npm install, not a checkout).
- No exported file was opened in PowerPoint, Keynote or LibreOffice. Every statement about the PowerPoint export comes from reading the written XML.
- The owner has not yet answered whether the decks are his to show. Until he does, reports show only OPF renders and name slides by deck id (D01 to D17) and slide number.

## Results

Report 1, format coverage (`report/report-1-format-coverage.md`; private page https://claude.ai/artifact/EvUmvHY5wFtMVSLH1ieChb):

| | All 198 slides | The 125 recreated by hand |
| --- | --- | --- |
| Exact | 1 | 0 |
| Close, minor differences | 53 | 29 |
| Close, visible differences | 113 | 74 |
| Only by drawing with free shapes | 28 | 20 |
| Not possible | 3 | 2 |

73 of the 198 grades are predictions from the slide's description, not recreations. 55 gaps: 42 in the format, 9 in the renderer, 4 in the PowerPoint export (`out/report1/gaps.json`). Format recommendations in rank order (`out/report1/recommendations.md`): F1 `surface` on any block, group or region; F4 marker and icon-chip style, icons on shapes and overlays; F2 `align` on blocks and overlays; F9 chart title, data labels, axes and series options; F7 metric color, label position and a ring gauge; F3 a display title size; F10 pictures on the overlay layer; F8 chart point colors, highlight color and a contrast opt-out. Layout records: radial, linked rings, converging bands, hexagons, stairs, path, gantt.

Report 2, defaults upgrade plan (`report/report-2-defaults-upgrade.md`; private page https://claude.ai/artifact/7M5fQJ9SayybvgXg81sV4Y): the dataset's look measured with `tools/metrics.py` against 202 OPF decks rendered at 0.37.0 (`out/metrics/comparison.md`), 18 ranked gaps (`out/report2/gaps.md`), a proof deck built three ways (`proof/`), and a phased plan (`out/report2/plan.md`): Phase 0 the owner's decisions, Phase 1 defaults with no format change, Phase 2 engine, Phase 3 format.

Engine findings worth an issue each (measured, not filed):

1. Chart colors on a dark gradient background: the preview keeps the authored color, the PowerPoint export writes the contrast-adjusted one (`#D9EF00` drawn, `#8F9D00` written).
2. Icon cards: group icons are dropped (`opf/icon-dropped`) on two slides that then grade "not possible".
3. A metric value on an accent-colored slide is drawn in the accent itself (contrast 1:1).
4. The contrast check ignores back-layer panels (16 false warnings on one deck), and chart contrast is measured against the slide, not against the card behind the chart.
5. An invalid custom layout makes `opf validate` exit with `internal-error` instead of a finding.
6. Overlay text under 12 pt: the preview draws 12 pt, the PowerPoint export writes the authored size.

## What is here

| Path | What |
| --- | --- |
| `KICKOFF.md` | The prompt for round 2 |
| `BRIEF.md`, `RECREATE.md` | The briefs round 1's subagents worked from: facts, rules, how to recreate and grade a slide, the `grades.json` shape |
| `report/` | The two reports as Markdown, and `src/` with the supervisor's own sections. Picture links to recreation renders point at files that are not on this branch |
| `out/classify/` | A description of each of the 198 slides (kind, background, pictures, charts, shapes, layout, what is hardest), by deck id |
| `out/metrics/` | The PDF inventory and the look measurements of the dataset and of OPF's decks, and their comparison |
| `out/opf-capabilities.md`, `out/open-items.md` | What OPF 0.37.0 can say, device by device, and which open program items and issues cover a gap |
| `out/assets-inventory.md`, `out/assets-inv/` | OPF's existing layouts, themes, color and font schemes and examples |
| `out/report1/` | Grades for all 198 slides (`slides.json`, `slides.csv`), the 55 gaps, the shares, recommendations and strengths |
| `out/report2/` | The measured standard, the 18 gaps with an OPF default render for each (`gaps/`), assets, the plan |
| `recreate/Dxx/` | For each deck: `grades.json` (per slide: grade, differences with cause and key, what would fix it, what the export wrote) and `notes.md` |
| `proof/` | An original deck ("Lumen Ridge Dark Sky Reserve", invented) three ways: untouched defaults, better choices within 0.37.0, and with hand-set overlays; principles, notes, measurements, comparison pictures |
| `probe/` | Small probe decks that settled contested claims (title size cap, `fill` on groups, shape text alignment, chart color adjustment) |
| `tools/` | Every script. `metrics.py`, `inventory.py`, `pdfslide.py` and `compare.py` run on any PDF; `build_report.py` turns a report into a page; `r1_*.py` consolidate grades |

## What is not here, and where it is

| Not on the branch | Why | Where |
| --- | --- | --- |
| The 17 original PDF files, their page pictures, contact sheets, extracted text and per-file metadata | Other people's work | The owner's `OPF Decks.zip`, and the private zip below |
| Side-by-side comparison pictures and the 45-page decision-examples PDF | They show the originals | The private zip |
| The 17 recreated OPF decks, their placeholder pictures, renders and `.pptx` exports, and the scripts that build three of them | Their wording follows the originals sentence by sentence, too closely for a public branch | The private zip (`recreate/Dxx/`) |
| Renders of OPF's own 202 decks, the rendered proof decks, the proof deck's generated artwork | Large and reproducible (`tools/render_opf.sh`, `tools/proof/run.sh`, `tools/proof/make_assets.py`) | Rebuild |
| `out/metrics/opf-metrics.json` (7 MB) | Size; its tables are in `opf-metrics.md` | Rebuild, or the private zip |

The private zip is `opf-decks-study-round1.zip`: the whole study folder without the Python and Node environments. The owner carries it to the new computer himself. It is never pushed or uploaded.

## Setup (as round 1 did it)

```
python -m venv venv            # then: pip install pymupdf pillow numpy markdown-it-py
npm install @openpresentation/cli@0.37.0 @openpresentation/opf@0.37.0 @openpresentation/opf-render@0.37.0 @openpresentation/opf-pptx@0.37.0 @openpresentation/gallery@0.37.0 @resvg/resvg-js
```

The `opf` command is then `node_modules/.bin/opf` (`validate`, `convert` to png, pdf, pptx or svg, `schema`, `catalog`). A font that is not bundled fails with `render/font-unavailable`: the font packs are optional peer packages (`@expo-google-fonts/*`).

## Porting notes

- Round 1's layout was `~/opf-work/opf-decks-study/` with `pdf/D01.pdf` to `D17.pdf`, `orig/Dxx/s-NN.png` (1280 x 720), `venv/` and `opf037/`. Most Python tools take their paths as arguments. These hard-code that root and need an edit: `tools/cls_*.py`, `tools/cls_lib.py`, `tools/clsh.py`, `tools/clsmk.py`, `tools/build_inventory.mjs`, `tools/rcx_cmp_deck.py`, `tools/rx_grades_d13_15.py`, `tools/proof/compare.py`.
- The shell scripts (`tools/*.sh`, `tools/proof/run.sh`) were written for zsh on macOS.
- Local paths in this branch were rewritten: `~` stands for the home folder of the Mac the study ran on, `<opf-checkout>` for the OPF checkout at the 0.37.0 release commit.

## How this copy was made

The study folder was lost from the Mac after the study, and on 2026-12-03 it was rebuilt by replaying the session's recorded commands and file writes in their original order (760 commands). The rebuild reproduces the reports' numbers exactly: 198 slides graded 1 / 53 / 113 / 28 / 3, 125 recreated, 55 gaps (42 / 9 / 4), report lengths, and the 45-page examples PDF. One input was not repeated: the list of open GitHub issues behind `out/open-items.md` (the page itself is the original text).

## Round 2

Round 2 (200 decks, PowerPoint on Windows, OPF 0.37.1, 2026-12-03) is in `round2/`; start with `round2/README.md`. All recommendations of both rounds, organized by program and phase: `round2/out/rec/index.md`.
