# OPF 0.37.0 defaults, measured with the same script

`tools/metrics.py` (unchanged) over OPF's own PDF renders; per-slide and per-deck values in `opf-metrics.json`,
structural counts in `opf-inventory.json` / `opf-inventory-tables.md`, thumbnails in `out/sheets-opf/`.

## What was rendered (measured)

- CLI: the published 0.37.0 install at `opf037/` (`opf --version`: cli 0.37.0, opf 0.37.0). Command:
  `opf convert <deck> <out>.pdf` and `.png` (default size, 1280 px wide for 16:9), driven by `tools/render_opf.sh`
  (4 at a time, log in `opf-defaults/render.log`; 203 decks in 2 min 11 s).
- **Text check first:** an OPF PDF keeps text as text. PyMuPDF reads every run with font name, size and color (embedded
  TrueType subsets, e.g. `IntosDisplay-Bold` at 75 pt on the starter's 1280 x 720 pt page). No SVG or signal fallback
  was needed. OPF pages are 1280 x 720 pt for 16:9 (the dataset is 960 x 540); the metrics scale every page to 540 pt
  high, so sizes compare directly (OPF 54 pt = 40.5 pt here).
- **Decks:** (1) every example in REPO `examples/`: 101 gallery examples (`examples/gallery/*/`), 60 technical examples
  and 3 Markdown examples; 1 technical example (`multilingual-slides`) did not render: it needs script fonts for Arabic
  and Japanese that are optional packages not on this machine (`invalid-document`: no loaded font has U+0644), so 163
  example decks; (2) one deck per default-catalog layout (38 layouts): the gallery package has no sample decks, only SVG
  previews, so `tools/opf_layout_decks.mjs` builds each layout's one-slide deck with the same code the gallery uses for
  its previews (`packages/gallery/scripts/editorial-previews.mjs`, imported read-only from REPO; decks written to
  `opf-defaults/src/layouts/`); (3) the starter from `opf create` (one slide, "Untitled presentation"). 202 decks,
  1,049 slides.
- **Optional font packages:** the first render failed with `font-resource-unavailable` (Cousine, an optional peer of
  opf-render). `--fonts <dir>` cannot supply a face the renderer already knows (`duplicate-font-face`), so the eight
  `@expo-google-fonts/*` packages the renderer lists (arimo, caladea, cousine, gelasio, noto-sans, roboto,
  roboto-mono, tinos, at the pinned versions) were **copied from REPO's own pnpm store** into
  `~/opf-work/opf-decks-study/node_modules/`, where Node finds them from `opf037/`. Nothing was downloaded and `opf037/`
  itself was not changed.
- **Page sizes are not all 16:9** (measured): gallery examples are 1280 x 720 (29), 1280 x 800 (12), 960 x 720 (17),
  960 x 600 (11), A4 landscape (16) and Letter landscape (16); technical, Markdown, layout and starter decks are all
  1280 x 720. `comparison.md` therefore also shows the 16:9 gallery examples alone.

## Fonts the renderer actually drew (measured from the PDFs)

The default font scheme asks for **Aptos / Aptos Display**, which are not installed here. The renderer drew them as
**Intos / Intos Display** (`Intos-Regular`, `Intos-Bold`, `IntosDisplay-Bold`, embedded in 175 of 202 PDFs), the
renderer's bundled replacement, documented in REPO `docs/design-resolution.md` as metric-compatible with Aptos (same
advance widths). Other faces drawn: Cousine (27 decks, code), Roboto Mono (6), Roboto (5), and the open families that
themes and font schemes name (Arimo, Barlow, Bitter, Carlito, Figtree, Libre Caslon Text, Montserrat, Open Sans, PT
Serif, Red Hat Display/Text, Work Sans, Anton: 1-3 decks each).

**Does it distort the comparison?** Little (inferred). Because Intos has Aptos's advance widths, line breaks, line
lengths, text box sizes, margins and every geometric metric are what Aptos would give. Sizes, colors and contrast come
from the document, not the face. What differs is the glyph shapes and stroke weight, so the *look* of OPF's type (its
color on the page) is Intos's, and the face names in the type table read "Intos". Weight shares are unaffected (the
bold faces map one to one).

## Summary in ten lines (measured; gallery examples unless named)

1. Titles: one size everywhere, 40.5 pt (54 pt on the 1280 x 720 page), 7.5% of slide height, vs 37.5 pt in the
   dataset. The starter's title is 56 pt and its only text.
2. Body: 16 pt in gallery examples (23 pt in the 16:9 ones), 28-30 pt in technical examples and layout samples;
   title / body is 2.5 in gallery examples but about 1.4 in the technical and layout decks (body nearly as big as the
   title).
3. Scale steps: 10 in gallery examples, 3 in technical examples and layout samples (dataset 12).
4. Families and faces match the dataset (2 and 3); weights too (26% bold).
5. A section label at a fixed place on 83% of slides, letterspaced all-caps on covers (+0.08 em), and a footer with
   a page number on every slide; the dataset has almost none of these.
6. Furniture sits at the very edge: text 24 pt from the top (the label) and 22 pt from the bottom (the footer);
   main text starts 47-53 pt down.
7. Titles do not move (y SD 0), and decks have one background (luminance SD 0.008; 1 background color).
8. Contrast is near maximal: body text 16-18:1, no text under WCAG.
9. Pictures: 17% of gallery-example slides have one, 0% of technical and layout slides; no rounded shapes or rounded
   pictures in the median deck.
10. More empty space: 65-76% of the slide is empty (dataset 49-51%).

