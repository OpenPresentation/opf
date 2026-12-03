# Round 2: the 80 recreation decks in PowerPoint and the PowerPoint round trip

Written by the supervisor from the analysis agent's text (the agent could not write this file itself). Data: `scores2.json` (opens, looks, fonts, `bold: false`, small overlay text, seen notes) and `roundtrip2.json` (imports, findings by rule, variants, charts, round-trip scores and the importer/PowerPoint split). Sheets: `sheets2/<id>/s-NN.png` (OPF 0.37.1 preview against PowerPoint 16.0) and `roundtrip2-sheets/<id>/s-NN.png` (preview of the original against the preview after the round trip). NN is the original slide number from `recreate2/<id>/draft.json`. Work files in `work2/`. Scripts: `tools2/n2_*` plus the first run's `n_*`. Marks: **measured** (a script), **seen** (a reviewer looked at the sheet).

## Run

- PowerPoint 16.0 (build 20625.20142) on Windows 10.0.26300, through the repository's native-testing driver (read-only, no window, no edit cases). Fonts mode `installed`, OPF 0.37.1. Run 2026-12-03 19:35:21 to 19:36:26 UTC, run directory `run-2/`. **measured**
- 80 files (`rec2-<id>`), one deck per original deck: 99 slides (61 one-slide decks, 19 two-slide decks). **measured**

## 1. Opens

- All 80 opened with no error; every step finished for every file (open, render, probe, resave, close). **measured**
- Open time 0.05 to 0.27 s, median 0.06 s. **measured**
- Every file unchanged after the run; PowerPoint exited after Quit. **measured**
- A repair prompt cannot be seen in this mode, so "no repair" is not established.

## 2. Looks (PowerPoint's picture against OPF's preview)

Mean absolute difference on a blurred grayscale at 1280 x 720. **measured**

- 99 slides: median 2.71, mean 3.39, max 13.46 (E016 s-17); 4 above 8 (E016 s-17, E027 s-01, E027 s-08, E026 s-04), 19 above 5.
- Lower than the first run (median 3.96, max 15.13).

A whole-picture shift search (`n2_shift.py`, within 6 px) finds PowerPoint's content higher on 36 of 99 slides (1 to 6 px at 1280 x 720) and lower on none. **measured** On dark slides full of white text (E026 s-04, E027 s-08) this offset alone pushes the score above 8. **seen**

47 sheets opened (the 4 above 8, the next 21 by score, 17 more dark or accent slides, 5 with small overlay text):

| Difference | Slides | Cause |
| --- | --- | --- |
| Text lines 1 to 6 px higher | 36 slides (**measured**); main difference on E026 s-04 and s-18, E027 s-08, E060 s-13, E114 s-02 | PowerPoint places the first line differently from OPF's text layout |
| Font substituted: different face, same line breaks | Figtree (20 decks; seen on E041, E060, E081, E101, E103, E104, E119, E142, E184), Red Hat Display (E077, E182), Arimo (E187), Bitter and Gelasio (E147: the serif subtitle becomes sans), Carlito (small text, E026, E040) | Neither installed nor an Office cloud font (**measured**, `n2_fonts.py`); the export embeds no fonts (0 of 80) |
| Same family, different metrics | Playfair Display wider and larger (E040 s-16); Montserrat about 4% taller (E185 s-05, **measured**); Arial Black wider (E027 s-01) | PowerPoint uses the Office cloud copy or the installed face; the preview uses OPF's bundled face or its stand-in |
| Bold drawn regular | E016 s-12 and s-17, E074 s-13, E093 s-08, E132 s-01 | Source Sans 3 installed only as Regular and Semibold on this machine; 9 decks use it |
| `bold: false` title drawn bold | E013 s-08, E044 s-10, E089 s-05 and s-24, E103 s-01, E124 s-05, E142 s-12, E177 s-14 | No `b="0"` written; the layout's title placeholder defaults to `b="1"`. 17 runs in 15 decks (**measured**) |
| Text in a shape at a different size | E177 s-14 (authored 18 pt; preview about 24 pt, ink 33% wider, **measured**); E013 s-08 badges; E068 s-09 (210 pt letters 17% larger in PowerPoint, **measured**) | The preview fits shape text to the shape; the export writes the authored size with no autofit |
| Overlay text under 12 pt drawn smaller | E124 s-05, E044 s-10 | Preview draws at least 12 pt; export writes the authored size. 33 shapes in 4 decks, 9.6 to 11.5 pt (**measured**) |
| Chart on a dark gradient: text black, lines darker | E179 s-09 | Chart text written as `000000`; series colors written darkened (#C88557, #4B98B6 for #F9A66C, #7EC8E8); the preview keeps the authored colors here |
| Chart value axis scale | E016 s-17: preview 0-200,000 by 50,000; PowerPoint 0-180,000 by 20,000 | No axis maximum or major unit written (**measured** in `chart1.xml`) |
| Chart annotation bracket dotted, not solid | E077 s-07 | Line dash drawn differently |
| Small chart shifts | E013 s-08, E089 s-24, E106 s-04, E142 s-12 | Plot area, axis label size, legend marker size differ by a few px |

Eyebrow and tag colors on dark and accent slides match on every slide opened (E027, E089, E101, E108, E132, E177). **seen**

## 3. Native objects

1,693 objects in 99 slides: picture 92, list 96, shape 566, text 785, connector 44, title 86, chart 15, footer 5, table 3, notes 1. Every object native: none became a picture, none dropped, none changed. The 3 tables keep `firstRow="1"` (round 1 lost the flag on D09 and D11). **measured** The 2 slides graded `nativeObjects: some` (E077, E194; chart callouts as free shapes over the chart) are confirmed. **measured**

## 4. Round trip (PowerPoint's copy imported with `opf convert`)

All 80 of PowerPoint's copies import, and all 80 of OPF's own exports (control). **measured**

| Rule | PowerPoint's copy | OPF's export (control) |
| --- | --- | --- |
| `import/shape-property-dropped` (custom geometry) | 22 in 6 decks | 22 |
| `import/unsupported-body-text-style` | 15 in 14 decks | 15 |
| `import/content-structure-changed` | 9 in 8 decks | 9 |
| `import/chart-option-adapted` | 6 in 4 decks | 6 |
| `import/table-data-provenance-changed` | 3 (E074, E129, E197) | 0 |
| `import/chart-data-provenance-changed` | 2 (E013, E164) | 0 |
| `import/design-reference-changed` | 2 (E026, E081) | 0 |
| `import/color-reference-changed` | 2 | 2 |
| `import/list-line-role-changed` | 1 | 1 |
| `import/content-card-reflow` | 1 | 1 |

Only the provenance and reference rules come from PowerPoint's rewrite, each from a harmless rewrite: every table (as in round 1); the chart number format `$#,##0"k"` rewritten as `\$#,##0"k"` (E013); a picture `srcRect` with zero edges dropped (E026 s-18). **measured**

58 image references in 28 decks keep the source deck's relative `assets/` paths (`render/unresolved-asset`), the same when importing OPF's own export. **measured**

Imported decks rendered against the original preview: 41 the same, 45 changed, 13 changed in background or layout (median 1.57); none became a picture. The control import matches the PowerPoint round trip within 1.0 on every slide, so every change below comes from the importer; only E013 s-08 (loses its `$k` axis format) and E164 s-17 (loses its highlight) differ, both after the chart-provenance finding. **measured + seen**

- **Deck and slide `variant` lost.** Deck `light1` lost in 15 of 15 decks, `dark2` in 4 of 4, `dark1` in 1 of 22 (E146), `light2` in 0 of 3; slide variants 4 of 8 (E005 s-13, E103 s-09, E108 s-41, E179 s-09). All 13 slides changed in background or layout are light decks that come back dark (E013 s-08, E022 s-12, E028 s-10, E029 s-09, E039 s-03, E044 s-10, E060 s-13, E082 s-06, E083 s-02, E086 s-16, E122 s-08, E182 s-03, E183 s-08); text set explicitly dark stays dark and vanishes. **measured + seen**
- **Custom-geometry paths scrambled.** The importer regroups path commands by type (all moves, then lines, then curves): outline icons drawn as overlay paths become zigzags (E022 s-12, E028 s-10, E044 s-10, E083 s-02, E122 s-08); a decorative band comes back skewed (E106 s-04). **measured** against the slide XML, **seen**.
- **Slide structure not restored; cards flatten into one row** (`content-structure-changed`, also on OPF's own export): E184 s-03, E093 s-04, E175 s-03, E027 s-01, E147 s-01. **seen**
- **Charts lose authored colors**: 13 of 13 color lists dropped (bars silently, lines with a finding), plus 3 `dataLabels` and 3 `legend` settings; the highlight moves to the wrong bars (E013, E089 s-24, E106 s-04). **measured + seen**
- Others: E026 s-18 loses the photo behind its panel; E185 s-05 loses `dark2` and its 228 pt accent metric comes back small and white; E086 s-16 list with sub-lines becomes a two-column list with rules; E116 s-10 chart gains a title. **seen**

## 5. Earlier findings checked again

| Finding | Verdict | Evidence |
| --- | --- | --- |
| Fonts not embedded; PowerPoint substitutes | **Holds** (0 of 80 embed; widths change, line breaks held on slides opened) | E040 s-16, E147 s-01, E016 s-12 |
| Text color on dark and accent surfaces | **Partly holds**: eyebrows match; chart text black on a dark gradient (E179 s-09) | E179 s-09, E089 s-24 |
| `bold: false` not written | **Holds** (17 runs, 15 decks) | `work2/boldfalse.json` |
| Chart colors darkened in the export (3:1) | **Holds** (E013, E016, E106, E116, E139, E142, E179, E194) | `work2/charts.txt` |
| Overlay text under 12 pt | **Holds** (33 shapes, 4 decks) | E124 s-05 |
| Importer loses `variant` | **Holds**; the largest round-trip defect | `work2/variant.json` |
| Card reflow on import | **Holds in another form** (structure lost, 8 decks) | E184 s-03, E175 s-03 |
| Chart colors on import | **Holds** (13 of 13) | `work2/chartimport.json` |
| Relative asset paths | **Holds** (58 refs, 28 decks) | `roundtrip2/<deck>/render-assets.json` |
| Tables lose the header flag in PowerPoint | **Not reproduced** (3 tables keep `firstRow`) | section 3 |

## New findings

1. **Importer scrambles custom geometry** (commands regrouped by type); 22 more custom-geometry shapes dropped. **measured + seen**
2. **Shape text size differs**: the preview fits text to its shape, the export writes the authored size; up to a third different in PowerPoint (E013 s-08, E068 s-09, E177 s-14). **measured + seen**
3. **Harmless PowerPoint rewrites trip the importer's provenance checks** (escaped `$` in a number format, zero `srcRect` edges dropped, every table); a chart highlight is lost this way (E164 s-17). **measured**
4. **Text sits higher in PowerPoint**: 1 to 6 px on 36 of 99 slides, never lower. **measured**
5. **Chart axis scale not written**, so PowerPoint picks a different scale (E016 s-17). **measured + seen**

## Not done

Repair prompts (not visible in this mode); editing in PowerPoint (edit cases off); a line-by-line check of every slide for changed line breaks (47 of 99 opened).
