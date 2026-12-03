# D06 (company profile, 15 slides): recreation notes

Deck: `D06.opf.json` (built by `tools/d456_build_D06.py`), renders in `render/`, side-by-sides in `compare/`, PPTX `D06.pptx`, grades in `grades.json`.
Recreated: s-01, s-03, s-04, s-07, s-09, s-11, s-14 (7 of 15). All **close**; none exact, none not possible.

## Fonts and colors

| | Original (measured, `out/D06.fonts`) | Used |
| --- | --- | --- |
| Headings, numbers | Gotham Bold / Medium (geometric sans) | Montserrat Bold (bundled; very close in character) |
| Body | Lato Regular | Source Sans 3 (bundled humanist sans) |

Colors (measured): cream #FFFCF2, warm grey #F1EDE2, charcoal #272727, blue #2290FF, green #56A031, orange #FF9920, yellow #FFDB49, cyan #4CD8FD, navy #25517D. Written as one six-accent scheme; tiles and cards name scheme slots.

## What worked well

- Mosaic cover (s-01): a custom layout of six square cells holds preset shapes (`flowChartDelay` for the D, `round2SameRect` with `adj1: 0.5` for the arch, `ellipse`, `rect`) and pictures masked by presets; with `aspectRatio: 1` it is nearly the same slide. All native presets and masked pictures in the PPTX.
- Stepped pyramid (s-14) as four rect shape blocks of decreasing `aspectRatio` in a column group: a clean result in a few lines.
- `layout` records with an empty `keep` region act as a spacer and place the captions under a drawn curve (s-04) and the chevron row at mid-slide (s-07).
- Custom paths in a full-slide `viewBox` draw the three-stage growth curve exactly (s-04), native custGeom in PPTX.
- `quote` + `emphasis` gives the dark quote card (s-14).
- PPTX: all native (doughnut chart, masked pictures, presets, custGeom); only the font info finding (measured).

## Gaps (slide that showed each)

1. **Per-block color variant / card fill** (F): cards of different colors on one slide (s-09, s-11) are back-layer overlays; metrics on them keep the slide's text and primary colors, so s-11 and the s-09 number cards had to become text blocks with colored runs. The validator then reports 19 false contrast warnings because it ignores back-layer panels (R, `opf/text-contrast`).
2. **Metric value on an accent slide** (R): the value is drawn in the primary color, which is the accent1 background (s-03, contrast 1:1 warned). A slide `colorScheme.primary` override made it white but the background turned a darker blue (measured #2874A6 vs #2290FF).
3. **Chart colors overridden by the contrast rule against the slide background, not the card behind the chart** (R): the white/light-blue ring became grey (s-09).
4. **Shape text growth** (R): one-line chevron text grows larger than its two-line siblings (s-07).
5. **Display title size** (R): run `fontSize` on titles not honored past the fit (s-01).
6. **Pyramid style** (F): `layout: pyramid` draws a triangle or a stepped pyramid with labels beside; stacked bars with labels inside needed shape blocks (s-14).
7. **Quote icon chip and rule** (F) (s-14).
8. **No growth-curve / stages-on-a-curve arrangement** (F): drawn (s-04).

## Predicted grades for slides not recreated

- s-02 (blue panel with title, text and a person photo overlapping the panel edge; right card with four icon items): **close**: picture crossing a panel edge needs a back-layer panel; icons via `lucide:`; card color via overlay (gap 1).
- s-05 (decorative column of a square, a stadium photo and a circle at the left; two-column problem/solution list with x and check icons): **close**: icons on items; decorative tiles via cells or overlays.
- s-06 (dark title panel left; light panel right with a four-node cycle of icon circles and labels with descriptions around): **close**: `layout: cycle` draws the ring, but icons in nodes and descriptions beside them are adapted (drawn alternative).
- s-08 (title + text left, 2 x 2 white logo tiles right): **close**: `layout: logos`; white tiles via card style (gap 1); logos replaced by placeholders.
- s-10 (milestones alternating above and below a full-width blue line): **close**: `layout: timeline` alternates; the axis does not bleed to the slide edges and text is centered.
- s-12 (yellow slide; four white icon tiles with label and description): **close**: icon cards from a short list with icons; white tile style and yellow background via `variant: accent4`.
- s-13 (team: four portraits on colored rounded squares, name under each, title left): **close**: `layout: team`; per-person colored backgrounds need overlays.
- s-15 (closing: name, address, contact lines with icons; mosaic of masked photos and shapes at the right): **close**: same technique as s-01; icons on contact lines.

## Validation

`opf validate D06.opf.json`: 0 errors, 19 warnings: 16 `opf/text-contrast` false positives (light runs on back-layer dark/colored panels; dark runs on the yellow/orange panels), 2 `opf/chart-colors-adjusted` (s-09 ring), 1 `opf/missing-slide-title` (s-03 has no title, as in the original); 3 info.
