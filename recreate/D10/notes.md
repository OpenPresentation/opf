# D10 recreation notes (financial report, dark, lime accent)

Recreated: s-01, s-02, s-03, s-04, s-05, s-06, s-08, s-09, s-12 (9 of 12). Deck: `D10.opf.json`, renders `render/s-N.png` (in that order), side by side `compare/s-NN.png`, PPTX `D10.pptx` (unzipped in `pptx-x/`, summary `pptx-summary.txt`, full report `pptx-report.json`).

## Fonts and colors
- Original (measured, `out/D10.fonts`): Sentient Bold/Medium (serif display) for headings, Inter Medium/SemiBold for body.
- Used: PT Serif (headings, bold), Figtree (body). Roboto was the first body choice but its font package is not installed with the published 0.37.0 renderer (`opf convert` fails with `font-resource-unavailable`); only the families in `opf-render/fonts/` render.
- Colors (measured by pixel sampling): background a vertical gradient #1E1D1A to #34322E, cards #352F2E, lime #D7E662 (panels) and #D9EF00 (bars), blue-gray #96B9BE, beige #DAD4BF, mint #B8D4CB, olive #818C12. Set once as a custom color scheme (dark1 #1C1B18, dark2 #352F2E, accent1-6) plus a deck gradient background; worked as intended.

## What worked well
- Custom color scheme + `design.background` gradient + `variant: dark1`: every chart, gauge and card followed the dark palette without hex per element.
- `placement: {edge: start, size: 0.41}` gave the half-bleed photo of s-04 in one line.
- Chart point anchors (`at: {block, series, point}`) put the value bubble exactly on the Q3 bar (s-04) and the ringed value on the line (s-08); a connector glued to an anchored dot made the pointer label. Native in PPTX.
- Custom layouts in `catalogs.custom` fixed the cover's anchor and split in 10 lines.
- Overlay shapes with custom `path` drew the converging bands of s-06 precisely; `donut` + `blockArc` presets with `adjust` drew the progress rings of s-09; both export as native shapes.
- Run `fontSize` in overlay shape text is honored (measured in the SVG: 15 pt -> 20 px, 30 pt -> 40 px).

## Gaps (slide that showed it)
1. **Ring KPI**: `metric.gauge` draws only a half arc with min/max ticks; full progress rings had to be drawn (s-08, s-09). F.
2. **Heading display size**: title run `fontSize: 72` drawn at 57 pt (measured 76.44 px); headings are capped by the fit (s-01). R.
3. **Metric value color/font**: values always in the accent color and labels in the body face (s-03, s-08). F.
4. **Per-category color on a one-series chart** (s-04 olive Q4 bar); `highlight` mutes others to gray instead. F.
5. **Pie label per slice** (size, inside/outside) and start angle (s-05). F.
6. **Shape text horizontal alignment**: always centered (s-06 band labels). F.
7. **Heading column share** with `titlePosition: start` fixed at 2/5 (s-08, s-12). F.
8. **Region/panel background**: side panels need back-layer overlay rectangles (s-02, s-05, s-12). F.
9. **Card style**: `contentBox` cards are rounded with a hairline and inset pictures; no radius/border/bleed keys (s-03). F.
10. **Shape text floor**: an 11 pt overlay label is raised to about 17 pt and overflows its ring (s-08). R (by design, but no opt-out).
11. **Number format quoted literal** `$0"m"` prints the quotes (s-08). R.
12. **Category labels rotate** at 15 categories in a 60% wide chart where the original fits them horizontally (s-08). R.
13. **PPTX chart colors darker than the preview** (measured: column #D9EF00 preview vs #8F9D00 in chart1.xml; pie #D7E662 vs #919B42 in chart2.xml). X.

## PPTX
`opf convert` printed only `pptx/typeface-not-office-safe` (Figtree, PT Serif). All objects native: column, pie and line charts as `c:chart`; tables none; paths as `a:custGeom`; rings as `donut`/`blockArc`; connector as `p:cxnSp`; gradient background as `p:bg/a:gradFill`. Nothing became a picture except the three photos.

## Predicted grades for slides not recreated
- s-07 (margin bento: metric tiles + 3D picture): **close**, same gaps as s-03 (metric value color, card style, picture inset).
- s-10 (title beside, column chart with three differently colored bars): **close**, per-category colors on one series not possible (F).
- s-11 (three icon circles with heading and text, centered): **close**, icon chip size/shape fixed (F).
