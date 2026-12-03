# Round 2: OPF's own exports in PowerPoint (step 5) and the PowerPoint round trip

Written by the supervisor from the analysis agent's data (`scores.json`, `roundtrip.json`, sheets in `sheets/` and `roundtrip-sheets/`); the agent could not write this file itself. Marks: **measured** (a script), **seen** (a person or reviewer looked at the picture).

## Run

- PowerPoint 16.0 (build 20625.20142) on Windows, through the repository's native-testing driver (`scripts/native-acceptance/apps/powerpoint/run.mjs`, read-only, no window, no edit cases), 2026-12-03, run directory `run-1/`. **measured**
- 44 files: the proof deck three ways (`proof-deck-0|A|B`), 10 probe decks (`probe-*`; `probe-r1-fill` is invalid by design and has no export), round 1's 17 recreation decks as exported with 0.37.0 (`rr1-0370-Dxx`) and again with 0.37.1 (`rr1-0371-Dxx`).
- The 0.37.0 and 0.37.1 exports are identical apart from `docProps` (every slide part, chart, theme and master the same). **measured** So every PowerPoint result below holds for both versions.

## 1. Opens

All 44 opened with no error, 0.08 to 0.59 s each; every file unchanged after the run; PowerPoint exited after Quit. **measured** A repair prompt cannot be seen in this mode (the driver opens without a window), so "no repair" is not established.

## 2. Looks (PowerPoint's picture against OPF's preview)

304 slides. Mean absolute difference on a blurred grayscale at 1280 x 720: median 3.96, mean 4.45, max 15.13 (D10 s-05); 15 slides above 8. **measured** The visible differences, from the sheets (**seen**):

| Difference | Slides | Cause |
| --- | --- | --- |
| Playfair Display titles drawn about 24% wider by PowerPoint; a title runs under the picture | D04 (every titled slide; s-02 runs under the picture) | PowerPoint uses its own installed or substituted face, not OPF's bundled copy; the export does not embed fonts |
| Fonts substituted: Figtree, Red Hat, Intos; Source Sans 3 bold drawn regular | several decks | same: fonts not available to PowerPoint |
| Eyebrow color differs on dark or accent slides | probe-p1 s-01, D01 s-04 | the preview and the export choose the eyebrow's text color differently |
| Chart text drawn black on a dark slide | probe-r1c (light-on-dark case) | the chart's text properties are not written for the dark surface |
| A title with `bold: false` drawn bold | proof-deck-B | the export does not write `b="0"` where the placeholder default is bold |
| Small text wrap and position shifts | many, all within a few pixels | text measurement differences |

## 3. Native objects

Nothing became a picture and nothing was dropped on any of the 304 slides. 9 objects `changed`: 8 tables lose the header-row flag in PowerPoint's reading (D09, D11), one letterboxed picture (probe-p1). **measured** Round 1's per-deck claim "every object native" is **confirmed** for all 17 decks.

## 4. Round trip (PowerPoint's own copy, imported with `opf convert`)

All 44 of PowerPoint's copies import. **measured** Findings by rule over the 44 imports:

| Rule | Count | Also when importing OPF's own export without PowerPoint (27 files) |
| --- | --- | --- |
| `import/content-card-reflow` | 63 | 34 |
| `import/unsupported-body-text-style` | 42 | 29 |
| `import/chart-option-adapted` | 24 | 12 |
| `import/color-reference-changed` | 9 | 5 |
| `import/content-structure-changed` | 8 | 4 |
| `import/table-data-provenance-changed` | 8 | 0 (PowerPoint only: D09, D11 tables) |
| `import/image-callout-import-reflow` | 1 | 1 |

So only the table provenance finding comes from PowerPoint's rewrite; everything else is OPF importing OPF. **measured**

The imported deck, rendered, against the original preview: 142 slides the same, 102 changed, 60 changed in background or layout; none became a picture. **measured** What changed (**seen**):

- **The deck's `design.variant: light1` and some slide variants are lost on import**, so light slides render on the theme default, dark (D11 s-03, probe-r1 s-01; decks D04, D06, D11, D12, D13 and the probes). The same happens importing OPF's own export: an importer defect, not PowerPoint.
- Card groups reflow: seven titled cards become one row of title-only cards and the text continues on new slides (D03 s-02); card text flows into two columns with headings outside the cards (D15 s-08); check icons become bullets (D01 s-05).
- Charts lose author colors and highlight, gain a legend (D04 s-03, D02 s-05, D08 s-05, D07 s-08 waterfall, probe-r1c lime to blue).
- Cover picture side flips (D10 s-01, D13 s-01); a table moves to the top (D09 s-05).
- 96 imported image references keep the source deck's relative paths and do not resolve beside the imported file (`render/unresolved-asset`).

## 5. Round 1's six engine findings in PowerPoint

| # | Finding | Verdict |
| --- | --- | --- |
| 1 | Chart color on a dark gradient: preview keeps the color, export writes the contrast-adjusted one | **confirmed** in PowerPoint's chart (probe-r1c, D10) |
| 2 | Icon cards drop their icons | **confirmed** (D08 s-10, D17 s-04 draw without icons in PowerPoint as in the preview) |
| 3 | Metric value on an accent slide drawn in the accent | **partly**: with round 1's workaround in the deck the export is right; without it the defect is in OPF's preview, not the export (the probe without the workaround was not opened in PowerPoint) |
| 4 | Contrast check ignores back-layer panels | **confirmed** with 0.37.1 `opf validate` (D06) |
| 5 | Invalid custom layout makes `opf validate` exit with internal-error | **confirmed** with 0.37.1 (D14) |
| 6 | Overlay text under 12 pt: preview draws 12 pt, export writes the authored size | **confirmed**: PowerPoint draws the authored 11 pt (probe-r1, slide `ov-sizes`) |

## New findings for the recommendation list

1. Importer: deck and slide `variant` lost (light decks come back dark). **measured + seen**
2. Fonts: the export neither embeds nor maps bundled faces, so PowerPoint substitutes (Playfair Display 24% wider; Figtree, Red Hat, Intos, Source Sans 3 bold). A deck whose fonts are not installed changes its line breaks in PowerPoint. **seen**
3. Text color choice on dark and accent surfaces differs between preview and export (eyebrows, chart text). **seen**
4. `bold: false` on a title is not written. **seen**
5. Importer: card reflow, chart colors and highlight, picture side, relative asset paths. **measured + seen**

## Not done

Repair prompts (not visible in this mode); editing in PowerPoint (edit cases were off); the finding-3 probe without the workaround in PowerPoint.
