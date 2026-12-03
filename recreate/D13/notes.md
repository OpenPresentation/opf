# D13 recreation notes (project proposal look)

Deck: `D13.opf.yaml` (8 slides: s-01, 02, 03, 05, 06, 09, 10, 11). Renders `render/s-1..8.png`, side by sides `compare/s-NN.png`, PPTX `D13.pptx` (report `pptx-report.json`). `opf validate`: 0 errors, 6 warnings (title contrast of the tinted cover title, two slides without a title, reading order on s-02, two chart colors adjusted for contrast), 1 info.

## Fonts and colors
- Original (measured, `out/D13.fonts`): Radio Canada Big Regular/SemiBold/Bold. Used: Figtree 400/700 (bundled; closest geometric-humanist sans). Figtree has no U+2713, so check marks became paths.
- Colors (measured from pictures): canvas #F9F6F0, text #3F3D2E, dark panel #313126, lime #DEDEA9, sage #BDBAA0, olive #6F6F55, tan line #D4B48C, bar #A3A585. Written once as a custom colorScheme on the deck; it worked (dark agenda half = `variant: dark2`, lime slides = solid background).

## What worked well
- Deck-level custom color and font scheme, `variant` per slide, picture bled to one edge with `placement` (s-02, s-11), `mirror` to put the cover picture left.
- Overlay shapes with fractional x/y and glued connectors: the chevron rows (s-03) and the hub diagram (s-05) look the same as the original once drawn, and export as native presets and connectors.
- Chart point anchors (`at: {block, point, series}`) put the $1.9M circle exactly on the March point of the line chart.
- Every object exported natively to PPTX (no pictures of charts, shapes or text).

## Gaps (slide that showed it)
- Title display size capped near 75 px; run `fontSize` on the title ignored (s-01). F.
- Built-in cover always draws an accent rule; needed a custom layout to drop it (s-01). F (minor).
- Numbered list: no thin rule between number and entry (s-02). F.
- Chevrons arrangement is one row, one style: no wrap, no per-step outline/fill (s-03). F.
- No radial/hub-and-spoke arrangement; overlays cannot carry an icon (s-05). F.
- Card fill color not settable (`contentBox` draws outlined tints) (s-06). F.
- No value-axis min/max (s-06). F.
- Chart colors are contrast-adjusted against the slide even inside a light card (s-06). R.
- `at.point` on a bar chart beside a second chart fails with `shape-anchor-missing` (s-06). R.
- Timeline: no stems/leader lines, no end label, label hierarchy fixed (s-09). F.
- Big metric: value much smaller than the original, no raised currency sign, no divider rule (s-10). R/F.
- Shape text cannot be left-aligned; half-rounded pill needs a custom path; placement has no margin amount (s-11). F.

## Predicted grades for slides not recreated
- s-04 team (title and text left, 2x2 portraits with names right): close — `team` layout draws cards around people and a title above, not a borderless 2x2 grid beside a start-positioned title; would need titlePosition start plus card-less team.
- s-07 competitors (three stacked photos bled to the left, numbered list right): close — three pictures in one bled column need a custom layout of three media regions; numbered list with thin separators as in s-02.
- s-08 target audience (three photo cards with bold caption and two-line text on sage): close — `gallery`/`pillars` with captions draws it; card color and caption styling differ.
