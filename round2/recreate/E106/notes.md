# E106 s-02, s-04: recreation notes

Deck `E106.opf.json`, assets by `tools2/rc/g8/e106_assets.py` (line glyph, pink texture), `render/s-1.png` (s-02), `render/s-2.png` (s-04), `compare/`, `E106.pptx`, `draft.json`.

## Fonts and colors

| | Original (measured) | Used |
| --- | --- | --- |
| Text | Epilogue SemiBold 37.5 pt title, Regular 18 pt body, 11.2 pt axis | Work Sans Bold / Regular (bundled) |
| s-02 | background #F7FAFB, glyph #333 with #11A9E2 dot | same (own light-bulb glyph) |
| s-04 | frame #490934, panels #FDFAFA, bars #D690C3 and #E9C4DE, text #2F173B | same authored; bars drawn #BC7EAB / #8C6B83 after the contrast rule |

## What OPF made easy

- s-02: a centered small picture with a 3 x 3 custom layout of empty `keep` spacer regions; exact.
- s-04: picture background + one back-layer path with an even-odd hole (outer rect plus a reversed inner rect) frames the banner; two back-layer rects make the panels; a custom layout places title, chart and note; caption `position: above` gives the chart heading.

## Gaps

- G24 (R, visible): the lighter forecast bars are darkened to 3:1 against the light background, so they come out darker than the actuals (emphasis inverted), same in the PPTX chart.
- G23 (F): per-point color needs a two-series stacked column with nulls.
- New (F): a picture panel behind the heading that is not the slide background; solved by making the picture the background and masking the rest.
- G02 (F): panels are absolute overlays, not region surfaces; a spacer region keeps the note text off the panel edge.
- G27 (F, minor): chart heading is a small regular caption; G28 axis line and gridlines differ.
- G44 / G49 (s-02): an image block cannot be sized; slide without a title warns.

## Techniques worth reusing

- Frame with a hole: one overlay `path` `M0 0H1280V720H0Z M50 50V247H1230V50Z` in a 1280 x 720 viewBox, over a picture background, gives a banner picture inside a margin (native custGeom).
- A caption above a chart sits above the region top; leave room or it lands on the frame.
