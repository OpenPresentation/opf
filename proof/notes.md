# Proof deck: default vs intended vs best today (OPF 0.37.0)

Subject (fictional, original): **Lumen Ridge Dark Sky Reserve, 2026 season review**: a community-run reserve that shields outdoor lights and runs public nights at an observatory. Nothing in it comes from the dataset. Eight slides: cover, big number, picture + text, card grid, chart with one highlighted value and a takeaway, timeline, table, closing.

Everything was rendered with the published 0.37.0 CLI (`opf037/node_modules/.bin/opf`), never a REPO build. Claims are marked **measured** (tool output), **seen** (I looked at the render) or **inferred**.

## Files

| Path | What |
| --- | --- |
| `deck-0.opf.json`, `deck-A.opf.json`, `deck-B.opf.json` | The three variants (generated; do not hand-edit) |
| `../tools/proof/build_decks.py` (+ `build_b.py`) | Builds all three from one content set; `run.sh` validates and renders PNGs; `compare.py` builds the sheets; `make_assets.py` makes the artwork |
| `assets/` | Generated placeholder artwork (Pillow; abstract night ridges, star trails; one treatment) |
| `render/0`, `render/A`, `render/B` | PNG per slide (1280 x 720); `render/deck-{0,A,B}.pdf` |
| `deck-A.pptx`, `deck-B.pptx` | PPTX export (not opened in any application) |
| `compare/slide-1..8.png` | Each slide: 0, A, B side by side, labeled |
| `compare/overview-{0,A,B}.png` | One 2 x 4 sheet per variant |
| `principles.md` | The 23 principles from the dataset study |
| `metrics.md` (+ `tmp/metrics.json`) | `tools/metrics.py` on the three PDFs |
| `tmp/validate-*.json`, `tmp/png-*.json`, `tmp/pdf-*.json`, `tmp/pptx-*.json` | Raw CLI reports |

## What each variant uses

- **0, untouched defaults.** `opf create`-style deck, no `design` at all; built-in layouts `cover`, `statement`, `image-beside`, `pillars`, `chart`, `timeline`, `table`, `closing`; same content and pictures. Result: the gallery's `minimal` theme (cool-horizon on dark navy, Aptos drawn with Intos) on every slide.
- **A, intended means only.** A deck-level theme `lumen` in `catalogs.custom` with its own color scheme (`lumen-night`: ink `#13222A`/`#1D3540`, paper `#F4F1EA`/`#E8E2D5`, one accent `#B8442C`, minor `#6F8F96`, `#C9A27E`) and font scheme (`lumen-type`: EB Garamond headings, Red Hat Text body, both bundled, OFL); theme design defaults (start alignment, `imageFit: cover`, `listStyle: rows`); per-slide `variant` for a dark/light rhythm; `tag` eyebrows; four custom layout records (`cover-split`, `number-beside`, `picture-end`, `table-note`) plus built-ins `pillars`, `chart-beside`, `timeline`, `closing`; a `metric` takeaway beside the chart; `chart.highlight` and `chart.referenceLines`; an image background on the closing slide. No overlays, no run styling, no per-cell styles.
- **B, best today.** A plus: title runs in the regular cut at set sizes (`bold: false`, `fontSize`); a full-accent number slide whose numeral is a text block with runs (the metric value is invisible there, see slide 2); back- and front-layer overlays for thin rings, dots and radial glows that bleed off the edge; overlay accent bars `at` each card; group eyebrows ("01".."04"); a marker overlay anchored to the 2026 data point; an image callout; styled table cells (dark header, accent "after" column); a "new moon" ring on the closing picture.

Pictures: no photographs. The dataset's best slides lean heavily on art-directed photography (60% of slides carry a picture, median 4 full-bleed per deck, **measured**), and OPF's examples have no comparable pictures today. The generated artwork stands in for that and is deliberately in the deck's palette.

## Verdict (seen)

A is clearly better than 0 on every slide: tinted neutrals and one accent instead of navy-on-navy, a serif/sans pairing, light/dark rhythm (background luminance sd 0.004 to 0.40, dark/light switches 0 to 4, **measured**), pictures that bleed, a numeral as the hero, a takeaway number beside the chart. B adds the last 10-20%: lighter display type, a full-accent slide, quiet repeated decoration, the card accent bars and the data marker. Neither reaches the dataset's polish on type scale, card styling and table/timeline finish; the gaps are below.

## Validation and export

- `opf validate`: **0** 0 errors, 0 warnings, 0 info; **A** 0 / 0 / 1 info; **B** 0 / 0 / 1 info (the info on both: `opf/text-on-image`, closing title on a picture) (**measured**). Earlier passes of B raised, and I fixed: `text-contrast` (accent `#D4553A` too light for text on paper, cream on accent 3.61:1; accent darkened to `#B8442C`), metric value 1.00:1 on an accent slide, `text-overflow` in a chart-point pill and an image callout, `icon-dropped` (four icons lost when group eyebrows were added), `shape-off-slide` (two decorative dots placed wholly off the slide).
- PNG: no findings for A and B (**measured**). PDF: B has `pdf/pdf-unsupported-paint` x2 (the radial glows' transparent stops drawn opaque in the vector PDF) and `pdf/pdf-raster-fallback` x1 (the closing ring's glow rasterized) (**measured**; R).
- PPTX (A and B): only `pptx/typeface-not-office-safe` (EB Garamond, Red Hat Text) (**measured**). Unzipped B and read the XML (**measured**): the chart is a native `c:chart`, the table a native `a:tbl`, the three pictures `p:pic`, every overlay a native `p:sp` (radial `a:gradFill path="circle"` with `a:alpha`, `prstDash dash`, `a:glow`, rotation `10800000` for the marker), backgrounds `p:bg`; A's icon chips are `a:custGeom`. Nothing became a picture. Files are 9.6 MB, almost all the three PNG artworks (3.7 MB, 2.9 MB, 2.9 MB). Not opened in PowerPoint, Keynote or Impress.

## Measured against the dataset (`metrics.md` vs `out/metrics/dataset-metrics.md`, pt on a 960 x 540 page)

| Metric | Dataset median (range) | 0 | A | B |
| --- | --- | --- | --- | --- |
| Title | 37.5 (30-41) | 40.5 | 40.5 | 40.0 |
| Body | 15.0 (15-19) | **28.0** | **21.0** | **21.0** |
| Title / body | 2.5 (1.97-2.75) | **1.45** | 1.93 | 1.90 |
| Big number | 43 (22-113) | 174 | 120 | 120 (150 on slide 2) |
| Bold share | 0.28 | 0.29 | 0.34 | 0.19 |
| Words / slide | 34.5 | 40.5 | 50 | 51 |
| Empty share (raster) | 0.51 | 0.73 | 0.54 | 0.50 |
| Left margin | 37.5 | 43.2 | 43.2 | 43.2 |
| Text colors / slide | 2 | 1 | 2 | 1 |
| Background luminance sd | 0.33 | **0.004** | 0.40 | 0.40 |
| Dark/light switches | 5 | **0** | 4 | 6 |
| Slides with a picture | 0.60 | 0.25 | 0.38 | 0.62 (counts B's rasterized glow) |
| Eyebrow slides | 2 | 0 | 7 | 7 |

The one number that still separates OPF from the dataset after A and B is **body size**: 21-28 pt against 15 pt, so the hierarchy is flatter (title/body 1.9 vs 2.5) and lines are longer (wrapped line median 42 vs 29.5 characters). An author cannot fix it without shrinking the whole hierarchy (see slide 3).

## Per slide: what stopped me (F format, R renderer, X PPTX export, D default value or catalog record, fixable without a format change)

In this list **D (record)** means a theme, scheme, layout or example the gallery could ship; **D (engine default)** means an engine default value or rule that could change without a schema change.

1. **Cover.** 0: navy field, small 30 pt title, picture half; reads as a template. A: `cover-split` record with eyebrow, title bottom-left, picture bleeding; good, but the title is 42 pt (56 px) where a designed cover sets 60-80 pt. B: title runs at `fontSize: 66` in the regular cut: drawn at 55 pt (**measured**, capped by the fit), plus thin rings and a dot over the picture.
   - D (record): a cover layout with a true display title and eyebrow; the built-in `cover` puts a rule and a small title. D (engine default): cover title role size.
   - R: title run `fontSize` is capped below the requested size (66 asked, 55 drawn).
   - F: heading weight is a font scheme property nobody can set; regular-weight display needs `bold: false` on every title run.
2. **Big number.** 0: black slide, 130 pt numeral, label and description in tiny type stacked under it. A: `number-beside` record: numeral left, paragraph right, light2 field; good. B: full-accent slide; the metric value is drawn in the accent, so on an accent slide it vanished (contrast 1.00:1, validator warned) and became a text block with runs in the display face; rings bleed off the bottom right.
   - D (record): a number-beside layout. D (engine default): the metric label under a hero numeral is 15 pt, the description smaller still.
   - R: metric value keeps the accent color on an accent background (should switch to the inverse).
   - F: no key for the metric value's color or face; no lining-figure switch (EB Garamond's old-style "1,284" and "85" with descenders, **seen**).
3. **Picture + text.** 0: `image-beside` draws the picture inset and `contain`, left, beside a bullet list. A: `picture-end` record with a bled picture and a numbered `rows` list: close to the standard. B: image callout added; it draws as a white box with body-size text and overflowed at 22 characters until I shortened it.
   - D (record): a picture-beside layout that bleeds and covers by default (the built-in uses `imageFit: contain` and margins).
   - D (engine default): the list is drawn at 24 pt/17 pt where the dataset uses 15/11; I tried `composition.maxFontSizePx: 22` and the descriptions and timeline labels dropped to about 8-10 pt (**seen**), so it was reverted.
   - F: no type scale in a theme (body, caption, label sizes); image callout style (fill, size, alignment) not settable.
4. **Card grid.** 0 and A: `pillars` draws the icon chip above the card, not in it, and the cards stretch to the slide with empty bottoms; `composition.columns: 4` on the slide was ignored (2 x 2) (**seen**). B: dark2 field, group eyebrows "01".."04", accent bars `at` each card; icons had to go (`icon-dropped`).
   - D (engine default): icon inside the card (top-left) and card height from content; four cards in one row when they fit.
   - R: slide `composition.columns` not applied on a `pillars` slide (or not documented as ignored).
   - F: card style (fill, outline, radius, top rule) and per-card surface not settable; overlays used as card fills do not change the text color; icon chip color/size/position not settable.
5. **Chart.** 0: default `chart` layout, takeaway as small text under the chart. A: `chart-beside` with a `metric` "+14%" and a sentence, `highlight` on 2026, a dashed `referenceLines` at 100: closest to the dataset of all slides. B: a small triangle marker anchored to the 2026 point (a pill with text overflowed at the 16 px floor).
   - D (record): the plain `chart` layout should put a takeaway metric beside the chart, as `chart-beside` does.
   - F: overlay text has a 12 pt floor, so a small data tag cannot be drawn; the highlighted bar's data label cannot be styled.
6. **Timeline.** Default timeline on a dark field: clean, but it floats in the middle third with no stems, no axis bleed and centered labels (**seen**). B adds a glow, three thin rings and a few dots; that helps the field, not the timeline.
   - D (engine default): timeline axis to the slide edges, larger year labels in the display face.
   - F: no timeline style keys (stems, alternation above/below, marker style, label alignment).
7. **Table.** 0: full-width table, blue header, right-aligned numbers. A: `table-note` record, table beside a "-85%" metric; the header is a solid accent bar (heavy) and the table body a tinted surface. B: per-cell styles for a dark header and an accent header on the "after" column, bold after-values.
   - D (engine default): table header style (quiet: no fill or dark neutral, hairline rules) and minus sign U+2212 in percent formats ("-85%" is drawn with a hyphen).
   - R: the table does not fill or center in its region (`anchor: middle` on the region was not honored, **seen**); a supporting text in the aside region became a full-width band at the foot, outside the aside.
   - F: no column emphasis key; header style only per cell; accent text on the table's tinted body is 4.17:1 (the body tint is not settable).
8. **Closing.** 0: plain black slide, title bottom. A: image background (the wide ridge artwork) with `appearance: dark`, title at the top (the `closing` record anchors bottom; with this background the title went to the top, cause not determined). B: regular-weight title, a "new moon" ring with a soft glow.
   - D (record): a closing layout for a picture background with the title in the sky and contact lines under it.
   - R (PDF): the glow on an overlay is rasterized in the vector PDF; transparent radial stops are drawn opaque in vector PDF.

## The D list (fixable by shipping better records or defaults; the core of an upgrade plan)

1. **Themes with tinted neutrals and one accent**, each with light and dark variants, replacing navy-on-navy `minimal` as the default (0 had background luminance sd 0.004, no rhythm). (record)
2. **Font schemes that pair a display serif heading with a sans body from bundled faces** (EB Garamond + Red Hat Text, Playfair Display + Source Sans 3, Libre Caslon Text + Figtree, Lora + Work Sans); the 93 records have none. (record)
3. **Body size default**: stop growing short bodies to 21-28 pt; the dataset's body is 15 pt and title/body 2.5. (engine default)
4. **Picture layouts that bleed and cover by default**: `picture-end/start` and `cover-split` as in this proof; `image-beside` today insets and contains. (record)
5. **A number-beside layout and a chart layout whose takeaway is a metric beside the chart.** (record)
6. **Accent that works on both light and dark**: schemes should ship a text-safe accent for light slides and use `variant.accents` to pick a brighter one on dark slides (my first accent failed 4.5:1 on paper). (record)
7. **Card grid defaults**: icon inside the card, card height from content, a row of four when it fits. (engine default)
8. **Quiet table defaults**: no solid accent header, hairline rows, table centered and filling its region, real minus sign in number formats. (engine default)
9. **Display sizes**: cover and closing titles at 60-80 pt; hero numeral label at a readable 18-20 pt. (engine default)
10. **Examples with real, art-directed pictures in one treatment** (duotone `recolor` in the palette), and an example per principle (rhythm, full-accent slide, picture half), so authors and agents copy good patterns. (record / example)
11. Timeline default: axis to the edges, years in the display face. (engine default)
12. A closing layout for a picture background. (record)

## The F list (needs a format change)

1. **Type scale and weights in the theme**: body, caption, label, title and display sizes and the heading weight (regular vs bold). Today only per-run `fontSize`/`bold`, capped by the fit, or `maxFontSizePx`, which scales the whole hierarchy down.
2. **Card / surface style**: fill, outline, radius, top rule per deck or per group, and a per-group `variant` so text colors follow a card's surface.
3. **Theme-level decoration**: repeated rings, rules and glows on every slide or every dark slide; today copied as overlays onto each slide.
4. **Metric value color and face**, and a lining-figure switch for display faces with old-style figures.
5. **Small annotation text**: overlay and callout text has a 12 pt floor and fixed panel styling, so data tags and picture labels cannot be designed.
6. Also seen: timeline style keys; table column emphasis and header style; icon chip style and placement; radial/gradient backgrounds at theme level.

## Not done

- The PPTX files were not opened in any application (by the brief), so native fidelity is XML-level only.
- No real photography; every picture is generated abstract artwork.
- Only four art-direction passes; B's timeline and table remain plain, and I did not try drawing a custom timeline with overlays.
- The closing slide's title position (top instead of the layout's bottom anchor) was not diagnosed.
- PDF metrics count B's rasterized glow as a picture.
