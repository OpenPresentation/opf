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


## Type

### ex-gallery (101 decks)

| deck | title | title cont. | subtitle | body | caption | big num. | title %H | body %H | title/body | steps | families | faces | fam./slide | faces/slide | bold share | caps share | caps tracking em | spaced runs |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| advising-retention-review | 40.5 | 40.5 | 28.0 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.187 | 0.011 | 0.08 | 1 |
| airline-disruption-recovery-review | 40.5 | 40.5 | 23.0 | 12.0 |  | 57.0 | 7.5 | 2.22 | 3.37 | 13 | 2 | 3 | 2 | 3 | 0.268 | 0.004 | 0.08 | 1 |
| alumni-giving-campaign | 40.5 | 40.5 | 24.5 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.179 | 0.008 | 0.08 | 1 |
| ambulatory-access-recovery-plan | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 2 | 3 | 2 | 2.5 | 0.31 | 0.041 | 0.08 | 1 |
| apprenticeship-partnership-deck | 40.5 | 40.5 | 24.0 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.191 | 0.013 | 0.08 | 1 |
| arabic-digital-services-brief | 40.5 | 40.5 | 24.0 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.182 | 0.01 | 0.08 | 1 |
| athletics-budget-review | 40.5 | 40.5 | 18.0 | 12.0 |  | 90.0 | 7.5 | 2.22 | 3.38 | 13 | 3 | 5 | 2 | 3 | 0.255 | 0.006 | 0.08 | 1 |
| battery-line-supplier-readiness | 40.5 | 40.5 | 18.0 | 12.0 |  | 64.9 | 7.5 | 2.22 | 3.38 | 13 | 3 | 5 | 2 | 3 | 0.256 | 0.006 | 0.08 | 1 |
| boutique-hotel-revenue-recovery | 40.5 | 40.5 | 18.0 | 12.0 |  | 64.9 | 7.5 | 2.22 | 3.38 | 12 | 3 | 5 | 2 | 3 | 0.263 | 0.004 | 0.08 | 1 |
| branch-modernization-investment-case | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 2 | 3 | 2 | 2.5 | 0.327 | 0.037 | 0.08 | 1 |
| brazil-climate-adaptation-brief | 40.5 | 40.5 | 24.5 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.193 | 0.013 | 0.08 | 1 |
| broadband-public-hearing-deck | 40.5 | 40.5 | 19.0 | 12.0 |  | 52.1 | 7.5 | 2.22 | 3.38 | 12 | 3 | 5 | 2 | 3 | 0.264 | 0.006 | 0.08 | 1 |
| campus-energy-action-brief | 40.5 | 40.5 | 24.0 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.195 | 0.012 | 0.08 | 1 |
| claims-triage-operating-model | 40.5 | 40.5 |  | 27.5 | 15.0 |  | 7.5 | 5.09 | 1.47 | 5 | 1 | 2 | 1 | 2 | 0.345 | 0.02 | 0.08 | 1 |
| cold-chain-waste-reduction-review | 40.5 | 40.5 | 28.0 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.197 | 0.01 | 0.08 | 1 |
| compliance-readiness-review | 40.5 | 40.5 | 23.0 | 19.0 | 12.0 | 75.0 | 7.5 | 3.52 | 2.13 | 12 | 2 | 3 | 2 | 3 | 0.257 | 0.004 | 0.08 | 1 |
| construction-safety-stand-down | 40.5 | 40.5 | 19.5 | 12.0 |  | 42.0 | 7.5 | 2.22 | 3.37 | 12 | 3 | 5 | 2 | 3 | 0.269 | 0.004 | 0.08 | 1 |
| consulting-margin-recovery-plan | 40.5 | 40.5 | 28.0 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.196 | 0.015 | 0.08 | 1 |
| contract-cycle-time-brief | 40.5 | 40.5 | 24.5 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.197 | 0.012 | 0.08 | 1 |
| court-backlog-reduction-plan | 40.5 | 40.5 | 37.0 | 27.5 | 12.0 |  | 7.5 | 5.09 | 1.47 | 8 | 2 | 3 | 2 | 3 | 0.184 | 0.015 | 0.08 | 1 |
| curriculum-approval-brief | 40.5 | 40.5 | 19.5 | 12.0 |  | 42.0 | 7.5 | 2.22 | 3.37 | 12 | 3 | 5 | 2 | 3 | 0.253 | 0.007 | 0.08 | 1 |
| customer-qbr-renewal-deck | 40.5 | 40.5 | 24.0 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 9 | 2 | 3 | 2 | 3 | 0.178 | 0.002 |  | 0 |
| data-incident-postmortem | 40.5 | 40.5 | 32.0 | 27.5 | 12.0 |  | 7.5 | 5.09 | 1.47 | 9 | 2 | 3 | 2 | 3 | 0.214 | 0.012 | 0.08 | 1 |
| data-platform-migration-plan | 40.5 | 40.5 | 23.0 | 12.0 |  | 28.9 | 7.5 | 2.22 | 3.38 | 13 | 2 | 3 | 2 | 3 | 0.283 | 0.006 | 0.08 | 1 |
| data-story-academy-corporate-programs | 40.5 | 40.5 | 18.0 | 16.0 | 12.0 | 54.0 | 7.5 | 2.96 | 2.53 | 12 | 2 | 3 | 2 | 3 | 0.368 | 0.037 | 0.08 | 12 |
| data-storytelling-atlas | 40.5 | 40.5 | 18.0 | 12.0 |  | 90.0 | 7.5 | 2.22 | 3.38 | 13 | 3 | 5 | 2 | 3 | 0.27 | 0.006 | 0.08 | 1 |
| defect-escape-reduction-review | 40.5 | 40.5 | 28.0 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.196 | 0.012 | 0.08 | 1 |
| demand-generation-campaign-brief | 40.5 | 40.5 | 24.5 | 12.0 |  | 90.0 | 7.5 | 2.22 | 3.38 | 13 | 3 | 5 | 2 | 3 | 0.264 | 0.003 | 0.08 | 1 |
| developer-conference-talk | 40.5 | 40.5 | 27.5 | 24.5 | 12.0 |  | 7.5 | 4.54 | 1.65 | 10 | 2 | 3 | 2 | 3 | 0.205 | 0.012 | 0.08 | 1 |
| digital-services-modernization | 40.5 | 40.5 |  | 28.0 | 15.0 |  | 7.5 | 5.19 | 1.45 | 5 | 1 | 2 | 1 | 2 | 0.311 | 0.037 | 0.08 | 1 |
| district-literacy-acceleration-plan | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 1 | 2 | 1 | 2 | 0.326 | 0.028 | 0.08 | 1 |
| drive-thru-throughput-playbook | 40.5 | 40.5 | 27.5 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.222 | 0.019 | 0.08 | 1 |
| employee-town-hall-run-of-show | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 2 | 3 | 2 | 2.5 | 0.164 | 0.049 | 0.08 | 1 |
| engineering-capacity-planning | 40.5 | 40.5 | 18.0 | 12.0 |  | 64.9 | 7.5 | 2.22 | 3.38 | 13 | 3 | 5 | 2 | 3 | 0.278 | 0.004 | 0.08 | 1 |
| enterprise-account-expansion-plan | 40.5 | 40.5 | 35.0 | 27.5 | 12.0 |  | 7.5 | 5.09 | 1.47 | 7 | 2 | 3 | 2 | 3 | 0.225 | 0.004 | 0.08 | 1 |
| executive-workshop-facilitation | 40.5 | 40.5 | 28.0 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.191 | 0.006 | 0.08 | 1 |
| fan-experience-operations-brief | 40.5 | 40.5 | 24.5 | 12.0 |  |  | 7.5 | 2.22 | 3.37 | 10 | 2 | 3 | 2 | 3 | 0.199 | 0.01 | 0.08 | 1 |
| field-enablement-certification | 40.5 | 40.5 | 28.0 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.229 | 0.019 | 0.08 | 1 |
| food-bank-distribution-capacity-plan | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 1 | 2 | 1 | 2 | 0.317 | 0.045 | 0.08 | 1 |
| fy27-budget-tradeoff-deck | 40.5 | 40.5 |  | 37.0 | 15.0 |  | 7.5 | 6.85 | 1.09 | 6 | 2 | 3 | 2 | 2.5 | 0.323 | 0.016 | 0.08 | 1 |
| german-works-council-update | 40.5 | 40.5 | 27.5 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.195 | 0.011 | 0.08 | 1 |
| grant-equity-review | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 1 | 2 | 1 | 2 | 0.287 | 0.024 | 0.08 | 1 |
| grid-resilience-capital-plan | 40.5 | 40.5 | 28.0 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.195 | 0.011 | 0.08 | 1 |
| housing-zoning-council-brief | 40.5 | 40.5 | 23.0 | 12.0 |  | 75.0 | 7.5 | 2.22 | 3.38 | 13 | 2 | 3 | 2 | 3 | 0.254 | 0.006 | 0.08 | 1 |
| identity-incident-executive-brief | 40.5 | 40.5 | 27.5 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.204 | 0.006 | 0.08 | 1 |
| india-rural-payments-pilot | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 2 | 3 | 2 | 2.5 | 0.342 | 0.042 | 0.08 | 1 |
| investor-relations-update | 40.5 | 40.5 | 19.0 | 12.0 |  | 48.4 | 7.5 | 2.22 | 3.38 | 13 | 3 | 5 | 2 | 3 | 0.275 | 0.007 | 0.08 | 1 |
| japan-market-entry-readout | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 1 | 2 | 1 | 2 | 0.287 | 0.046 | 0.08 | 1 |
| kiosk-orientation-deck | 40.5 | 40.5 | 23.0 | 12.0 |  | 28.9 | 7.5 | 2.22 | 3.37 | 13 | 2 | 3 | 2 | 3 | 0.284 | 0.008 | 0.08 | 1 |
| library-modernization-roadmap | 40.5 | 40.5 | 23.0 | 12.0 |  | 27.7 | 7.5 | 2.22 | 3.38 | 13 | 2 | 3 | 2 | 3 | 0.272 | 0.006 | 0.08 | 1 |
| managed-detection-market-update | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 1 | 2 | 1 | 2 | 0.284 | 0.043 | 0.08 | 1 |
| manager-training-deck | 40.5 | 40.5 | 18.0 | 12.0 |  | 64.9 | 7.5 | 2.22 | 3.38 | 13 | 3 | 5 | 2 | 3 | 0.263 | 0.003 | 0.08 | 1 |
| mixed-use-leasing-pipeline-review | 40.5 | 40.5 | 23.0 | 12.0 |  | 28.9 | 7.5 | 2.22 | 3.37 | 13 | 2 | 3 | 2 | 3 | 0.282 | 0.009 | 0.08 | 1 |
| model-governance-review | 40.5 | 40.5 | 24.5 | 12.0 |  | 63.8 | 7.5 | 2.22 | 3.38 | 14 | 3 | 5 | 2 | 3 | 0.261 | 0.003 | 0.08 | 1 |
| monthly-board-update | 40.5 | 40.5 | 37.0 | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 7 | 1 | 2 | 1 | 2 | 0.31 | 0.025 | 0.08 | 1 |
| onboarding-experience-redesign | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 1 | 2 | 1 | 2 | 0.317 | 0.032 | 0.08 | 1 |
| online-program-launch-plan | 40.5 | 40.5 | 24.5 | 12.0 |  |  | 7.5 | 2.22 | 3.37 | 10 | 2 | 3 | 2 | 3 | 0.194 | 0.012 | 0.08 | 1 |
| parks-master-plan-workshop | 40.5 | 40.5 | 27.5 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.192 | 0.014 | 0.08 | 1 |
| partner-ecosystem-launch-kit | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 1 | 2 | 1 | 2 | 0.319 | 0.027 | 0.08 | 1 |
| photo-essay-portfolio | 40.5 | 40.5 | 19.0 | 12.0 |  | 54.4 | 7.5 | 2.22 | 3.38 | 12 | 3 | 5 | 2 | 3 | 0.265 | 0.003 | 0.08 | 1 |
| police-training-program-update | 40.5 | 40.5 | 24.5 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.181 | 0.009 | 0.08 | 1 |
| policy-briefing-for-advisors | 40.5 | 40.5 | 23.0 | 12.0 |  | 28.1 | 7.5 | 2.22 | 3.38 | 13 | 2 | 3 | 2 | 3 | 0.276 | 0.006 | 0.08 | 1 |
| port-dwell-time-improvement-plan | 40.5 | 40.5 | 23.0 | 12.0 |  | 49.9 | 7.5 | 2.22 | 3.38 | 13 | 2 | 3 | 2 | 3 | 0.27 | 0.007 | 0.08 | 1 |
| pricing-and-packaging-decision | 40.5 | 40.5 | 24.5 | 12.0 |  | 50.2 | 7.5 | 2.22 | 3.37 | 12 | 3 | 5 | 2 | 3 | 0.278 | 0.002 | 0.08 | 1 |
| product-launch-narrative | 40.5 | 40.5 | 24.5 | 12.0 |  | 64.9 | 7.5 | 2.22 | 3.38 | 13 | 3 | 5 | 2 | 3 | 0.264 | 0.005 | 0.079 | 1 |
| product-roadmap-decision-review | 40.5 | 40.5 | 32.0 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 13 | 2 | 3 | 2 | 3 | 0.291 | 0.003 | 0.079 | 1 |
| recycling-participation-campaign | 40.5 | 40.5 | 24.0 | 12.0 |  | 64.9 | 7.5 | 2.22 | 3.38 | 12 | 3 | 5 | 2 | 3 | 0.261 | 0.003 | 0.08 | 1 |
| regulatory-risk-brief | 40.5 | 40.5 | 28.0 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.174 | 0.007 | 0.077 | 1 |
| renewal-save-plan | 40.5 | 40.5 | 32.0 | 27.5 | 12.0 |  | 7.5 | 5.09 | 1.47 | 8 | 2 | 3 | 2 | 3 | 0.217 | 0.013 | 0.077 | 1 |
| research-findings-report | 40.5 | 40.5 | 19.0 | 12.0 |  | 42.0 | 7.5 | 2.22 | 3.37 | 11 | 3 | 5 | 2 | 3 | 0.269 | 0.006 | 0.08 | 1 |
| research-grant-pitch | 40.5 | 40.5 | 32.0 | 27.5 | 12.0 |  | 7.5 | 5.09 | 1.47 | 9 | 2 | 3 | 2 | 3 | 0.187 | 0.006 | 0.08 | 1 |
| retail-launch-readiness-deck | 40.5 | 40.5 | 28.0 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.187 | 0.009 | 0.08 | 1 |
| revenue-forecast-inspection | 40.5 | 40.5 | 24.0 | 18.0 | 12.0 | 64.9 | 7.5 | 3.33 | 2.25 | 12 | 3 | 5 | 2 | 3 | 0.264 | 0.007 | 0.08 | 1 |
| robotics-quality-escape-briefing | 40.5 | 40.5 | 27.5 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.208 | 0.016 | 0.08 | 1 |
| rural-broadband-expansion-proposal | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 1 | 2 | 1 | 2 | 0.339 | 0.04 | 0.08 | 1 |
| s-and-op-exception-review | 40.5 | 40.5 | 19.0 | 12.0 |  | 44.2 | 7.5 | 2.22 | 3.37 | 13 | 3 | 5 | 2 | 3 | 0.284 | 0.004 | 0.08 | 1 |
| satellite-maintenance-readiness-review | 40.5 | 40.5 | 32.0 | 27.5 | 12.0 |  | 7.5 | 5.09 | 1.47 | 9 | 2 | 3 | 2 | 3 | 0.193 | 0.006 | 0.08 | 1 |
| school-safety-preparedness-brief | 40.5 | 40.5 | 37.0 | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 7 | 1 | 2 | 1 | 2 | 0.296 | 0.035 | 0.073 | 1 |
| scope-3-reporting-readiness | 40.5 | 40.5 | 24.5 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.2 | 0.01 | 0.08 | 1 |
| seed-pitch-for-climate-risk-api | 40.5 | 40.5 |  | 32.0 | 15.0 |  | 7.5 | 5.93 | 1.27 | 6 | 1 | 2 | 1 | 2 | 0.316 | 0.023 | 0.08 | 1 |
| special-education-services-plan | 40.5 | 40.5 |  | 42.0 | 15.0 |  | 7.5 | 7.78 | 0.96 | 5 | 1 | 2 | 1 | 2 | 0.306 | 0.034 | 0.08 | 1 |
| stem-lab-funding-proposal | 40.5 | 40.5 |  | 32.0 | 16.5 |  | 7.5 | 5.93 | 1.27 | 6 | 1 | 2 | 1 | 2 | 0 | 0.031 | 0.08 | 1 |
| strategy-offsite-pre-read | 40.5 | 40.5 | 27.5 | 19.0 | 12.0 | 57.0 | 7.5 | 3.52 | 2.13 | 12 | 3 | 5 | 2 | 3 | 0.274 | 0.007 | 0.079 | 1 |
| streaming-churn-winback-strategy | 40.5 | 40.5 | 32.0 | 27.5 | 12.0 |  | 7.5 | 5.09 | 1.47 | 10 | 2 | 3 | 2 | 3 | 0.218 | 0.017 | 0.08 | 1 |
| student-mental-health-capacity-review | 40.5 | 40.5 | 28.0 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.197 | 0.011 | 0.08 | 1 |
| supplier-risk-heatmap | 40.5 | 40.5 | 23.0 | 12.0 |  | 40.9 | 7.5 | 2.22 | 3.37 | 13 | 2 | 3 | 2 | 3 | 0.267 | 0.004 | 0.08 | 1 |
| support-deflection-program | 40.5 | 40.5 | 28.0 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.202 | 0.012 | 0.078 | 1 |
| tailings-monitoring-investment-brief | 40.5 | 40.5 | 19.0 | 12.0 |  | 46.1 | 7.5 | 2.22 | 3.38 | 12 | 3 | 5 | 2 | 3 | 0.274 | 0.002 | 0.08 | 1 |
| tax-portal-modernization | 40.5 | 40.5 | 19.5 | 12.0 |  | 54.4 | 7.5 | 2.22 | 3.38 | 12 | 2 | 3 | 2 | 3 | 0.237 | 0.007 | 0.08 | 1 |
| transit-corridor-alternatives | 40.5 | 40.5 | 19.0 | 12.0 |  | 46.1 | 7.5 | 2.22 | 3.38 | 12 | 3 | 5 | 2 | 3 | 0.264 | 0.005 | 0.08 | 1 |
| trial-enrollment-rescue-plan | 40.5 | 40.5 | 28.0 | 23.0 | 12.0 |  | 7.5 | 4.26 | 1.76 | 9 | 2 | 3 | 2 | 3 | 0.189 | 0.011 | 0.08 | 1 |
| vaccination-outreach-briefing | 40.5 | 40.5 | 32.0 | 26.0 | 12.0 |  | 7.5 | 4.81 | 1.56 | 8 | 2 | 3 | 2 | 3 | 0.201 | 0.01 | 0.08 | 1 |
| veterinary-staffing-stabilization | 40.5 | 40.5 | 24.0 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 10 | 2 | 3 | 2 | 3 | 0.184 | 0.011 | 0.08 | 1 |
| video-demo-sales-narrative | 40.5 | 40.5 | 32.0 | 21.5 | 12.0 | 75.0 | 7.5 | 3.98 | 1.88 | 11 | 2 | 3 | 2 | 3 | 0.283 | 0.004 | 0.08 | 1 |
| visual-brand-system-sampler | 40.5 | 40.5 | 32.0 | 26.0 | 12.0 |  | 7.5 | 4.81 | 1.56 | 8 | 2 | 3 | 2 | 3 | 0.208 | 0.01 | 0.08 | 1 |
| water-stewardship-grower-brief | 40.5 | 40.5 | 19.0 | 12.0 |  | 46.1 | 7.5 | 2.22 | 3.38 | 11 | 3 | 5 | 2 | 3 | 0.273 | 0.004 | 0.08 | 1 |
| water-utility-capital-plan | 40.5 | 40.5 | 23.0 | 12.0 |  | 30.7 | 7.5 | 2.22 | 3.38 | 12 | 2 | 3 | 2 | 3 | 0.265 | 0.006 | 0.08 | 1 |
| wildfire-evacuation-preparedness | 40.5 | 40.5 | 18.0 | 12.0 |  | 64.9 | 7.5 | 2.22 | 3.38 | 11 | 3 | 5 | 2 | 3 | 0.236 | 0.007 | 0.08 | 1 |
| workforce-pathway-partnership | 40.5 | 40.5 | 18.0 | 12.0 |  | 64.9 | 7.5 | 2.22 | 3.38 | 13 | 3 | 5 | 2 | 3 | 0.252 | 0.006 | 0.08 | 1 |
| workforce-reskilling-initiative | 40.5 | 40.5 | 24.5 | 19.0 | 12.0 | 44.2 | 7.5 | 3.52 | 2.13 | 12 | 3 | 5 | 2 | 3 | 0.269 | 0.008 | 0.08 | 1 |
| workplace-occupancy-reset | 40.5 | 40.5 | 35.0 | 27.5 | 12.0 |  | 7.5 | 5.09 | 1.47 | 8 | 2 | 3 | 2 | 3 | 0.195 | 0.008 | 0.08 | 1 |
| **ex-gallery: median (range)** | 40.5 (40.5-40.5) | 40.5 (40.5-40.5) | 24.5 (18.0-37.0) | 16.0 (12.0-42.0) | 12.0 (12.0-16.5) | 54.2 (27.7-90.0) | 7.5 (7.5-7.5) | 2.96 (2.22-7.78) | 2.53 (0.96-3.38) | 10 (5-14) | 2 (1-3) | 3 (2-5) | 2 (1-2) | 3 (2-3) | 0.261 (0-0.368) | 0.009 (0.002-0.049) | 0.08 (0.073-0.08) | 1 (0-12) |

### ex-technical (59 decks)

| deck | title | title cont. | subtitle | body | caption | big num. | title %H | body %H | title/body | steps | families | faces | fam./slide | faces/slide | bold share | caps share | caps tracking em | spaced runs |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| asset-source-forms | 40.5 | 40.5 |  | 15.0 | 13.5 |  | 7.5 | 2.78 | 2.7 | 3 | 2 | 3 | 2 | 2 | 0.806 | 0 |  | 0 |
| bands-and-bullet | 40.5 | 40.5 |  | 15.0 |  |  | 7.5 | 2.78 | 2.7 | 2 | 2 | 3 | 2 | 2 | 0.394 | 0 |  | 0 |
| block-composition | 40.5 | 40.5 |  | 30.0 | 13.5 | 57.0 | 7.5 | 5.56 | 1.35 | 6 | 2 | 3 | 2 | 3 | 0.59 | 0 |  | 0 |
| catalog-overrides | 40.5 | 40.5 |  | 28.0 | 15.0 |  | 7.5 | 5.19 | 1.45 | 3 | 2 | 3 | 2 | 2 | 0.181 | 0 |  | 0 |
| chart-colors | 40.5 | 40.5 | 34.0 | 15.0 |  |  | 7.5 | 2.78 | 2.7 | 3 | 2 | 3 | 2 | 3 | 0.598 | 0 |  | 0 |
| chart-data-sources | 40.5 | 40.5 |  | 15.0 |  |  | 7.5 | 2.78 | 2.7 | 2 | 2 | 2 | 2 | 2 | 0.34 | 0 |  | 0 |
| chart-highlight | 40.5 | 40.5 |  | 15.0 |  |  | 7.5 | 2.78 | 2.7 | 2 | 2 | 3 | 2 | 3 | 0.493 | 0.12 | -0.005 | 0 |
| chart-point-overlays | 40.5 | 40.5 |  | 15.0 |  |  | 7.5 | 2.78 | 2.7 | 2 | 1 | 2 | 1 | 2 | 0.551 | 0 |  | 0 |
| chart-type-sampler | 40.5 | 40.5 |  | 13.5 |  |  | 7.5 | 2.5 | 3 | 3 | 2 | 3 | 2 | 3 | 0.324 | 0 |  | 0 |
| color-variants | 40.5 | 40.5 |  | 42.0 | 15.0 |  | 7.5 | 7.78 | 0.96 | 5 | 2 | 3 | 2 | 2 | 0.231 | 0 |  | 0 |
| columns | 40.5 | 40.5 |  | 37.0 |  |  | 7.5 | 6.85 | 1.09 | 2 | 2 | 2 | 2 | 2 | 0.15 | 0 |  | 0 |
| computed-metrics | 40.5 | 40.5 | 21.0 | 16.5 |  | 189.0 | 7.5 | 3.06 | 2.45 | 5 | 2 | 2 | 2 | 2 | 0.281 | 0.039 | 0.08 | 2 |
| content-payload-matrix | 40.5 | 40.5 |  | 42.0 | 13.5 | 189.0 | 7.5 | 7.78 | 0.96 | 11 | 3 | 5 | 2 | 3 | 0.477 | 0 |  | 0 |
| data-sources | 40.5 | 40.5 |  | 40.5 | 15.0 |  | 7.5 | 7.5 | 1 | 4 | 2 | 3 | 2 | 3 | 0.535 | 0 |  | 0 |
| design-backgrounds | 40.5 | 40.5 |  | 42.0 | 12.0 |  | 7.5 | 7.78 | 0.96 | 3 | 2 | 2 | 2 | 2 | 0.2 | 0 |  | 0 |
| diagrams | 40.5 | 40.5 |  | 40.5 | 15.0 |  | 7.5 | 7.5 | 1 | 9 | 2 | 3 | 2 | 2 | 0.358 | 0.007 |  | 0 |
| document-id | 48.4 | 48.4 | 40.5 | 32.0 | 28.0 |  | 9 | 5.93 | 1.51 | 4 | 2 | 2 | 2 | 2 | 0.109 | 0 |  | 0 |
| dot-diagrams | 40.5 | 40.5 |  | 40.5 | 15.0 |  | 7.5 | 7.5 | 1 | 7 | 2 | 2 | 2 | 2 | 0.335 | 0.006 |  | 0 |
| duration-timeline | 40.5 | 40.5 |  | 28.0 |  |  | 7.5 | 5.19 | 1.45 | 3 | 1 | 4 | 1 | 4 | 0.41 | 0 |  | 0 |
| dynamic-composition | 40.5 | 40.5 |  | 28.0 | 21.0 |  | 7.5 | 5.19 | 1.45 | 3 | 2 | 3 | 2 | 2 | 0.272 | 0 |  | 0 |
| embed | 40.5 | 40.5 | 30.0 | 21.0 |  |  | 7.5 | 3.89 | 1.93 | 3 | 2 | 2 | 2 | 2 | 0.629 | 0 |  | 0 |
| explicit-chart-reference-lines | 40.5 | 40.5 |  | 15.0 |  |  | 7.5 | 2.78 | 2.7 | 2 | 1 | 2 | 1 | 2 | 0.438 | 0 |  | 0 |
| full-feature-tour | 40.5 | 40.5 |  | 40.5 | 12.0 | 120.0 | 7.5 | 7.5 | 1 | 10 | 3 | 6 | 2 | 3 | 0.245 | 0.015 | -0 | 1 |
| gauges | 40.5 | 40.5 |  | 40.5 | 12.0 | 100.8 | 7.5 | 7.5 | 1 | 6 | 2 | 2 | 2 | 2 | 0.557 | 0 |  | 0 |
| grid-spans | 40.5 | 40.5 |  | 42.0 | 26.0 |  | 7.5 | 7.78 | 0.96 | 3 | 2 | 2 | 2 | 2 | 0.476 | 0 |  | 0 |
| header-footer-logo-set | 40.5 | 40.5 |  | 42.0 | 12.0 |  | 7.5 | 7.78 | 0.96 | 2 | 2 | 2 | 2 | 2 | 0.106 | 0 |  | 0 |
| icons-and-arrangements | 40.5 | 40.5 | 36.0 | 26.5 | 24.0 | 86.7 | 7.5 | 4.91 | 1.53 | 6 | 2 | 3 | 2 | 2 | 0.507 | 0 |  | 0 |
| image-callouts | 40.5 | 40.5 |  | 40.5 |  |  | 7.5 | 7.5 | 1 | 1 | 1 | 2 | 1 | 2 | 0.548 | 0 |  | 0 |
| inverted-pyramids | 40.5 | 40.5 | 36.0 | 30.0 |  |  | 7.5 | 5.56 | 1.35 | 3 | 2 | 2 | 2 | 2 | 0.212 | 0 |  | 0 |
| item-ids | 40.5 | 40.5 |  | 42.0 | 24.0 |  | 7.5 | 7.78 | 0.96 | 5 | 2 | 3 | 2 | 2.5 | 0.334 | 0.024 | -0.01 | 0 |
| language-and-writing | 40.5 | 40.5 |  | 56.0 | 40.5 |  | 7.5 | 10.4 | 0.72 | 2 | 2 | 2 | 2 | 2 | 0.24 | 0 |  | 0 |
| layout-sampler | 40.5 | 40.5 | 34.5 | 28.0 | 12.0 | 57.0 | 7.5 | 5.19 | 1.45 | 11 | 3 | 4 | 2 | 2 | 0.243 | 0 |  | 0 |
| localized-chart-references | 40.5 | 40.5 | 30.5 | 15.0 |  |  | 7.5 | 2.78 | 2.7 | 3 | 2 | 3 | 2 | 3 | 0.557 | 0 |  | 0 |
| localized-timeline | 40.5 | 40.5 |  | 42.0 | 30.5 |  | 7.5 | 7.78 | 0.96 | 3 | 2 | 3 | 2 | 3 | 0.651 | 0 |  | 0 |
| media-and-follow-up | 40.5 | 40.5 |  | 37.0 | 21.0 |  | 7.5 | 6.85 | 1.09 | 3 | 2 | 2 | 2 | 2 | 0.111 | 0 |  | 0 |
| metadata-array-forms | 40.5 | 40.5 |  | 42.0 |  |  | 7.5 | 7.78 | 0.96 | 1 | 2 | 2 | 2 | 2 | 0.149 | 0 |  | 0 |
| metrics-quotes-timeline | 40.5 | 40.5 |  | 42.0 | 16.5 | 189.0 | 7.5 | 7.78 | 0.96 | 7 | 2 | 3 | 2 | 2 | 0.384 | 0 |  | 0 |
| minimal | 40.5 | 40.5 |  | 42.0 |  |  | 7.5 | 7.78 | 0.96 | 2 | 2 | 2 | 2 | 2 | 0.304 | 0 |  | 0 |
| narrative-beats | 40.5 | 40.5 |  | 32.0 |  |  | 7.5 | 5.93 | 1.27 | 2 | 2 | 2 | 2 | 2 | 0.124 | 0 |  | 0 |
| plantuml-diagrams | 40.5 | 40.5 |  | 40.5 | 11.0 |  | 7.5 | 7.5 | 1 | 11 | 1 | 2 | 1 | 2 | 0.376 | 0.017 | -0 | 0 |
| promoted-region-grid | 40.5 | 40.5 |  | 42.0 | 13.5 |  | 7.5 | 7.78 | 0.96 | 6 | 2 | 3 | 2 | 3 | 0.592 | 0 |  | 0 |
| rich-text-runs | 40.5 | 40.5 |  | 42.0 | 18.0 |  | 7.5 | 7.78 | 0.96 | 4 | 2 | 4 | 2 | 4 | 0.262 | 0 |  | 0 |
| root-content | 40.5 | 40.5 |  | 28.0 | 23.0 |  | 7.5 | 5.19 | 1.45 | 4 | 2 | 3 | 2 | 3 | 0.285 | 0 |  | 0 |
| rows-chart | 40.5 | 40.5 |  | 42.0 | 13.5 |  | 7.5 | 7.78 | 0.96 | 3 | 2 | 3 | 2 | 2.5 | 0.34 | 0 |  | 0 |
| shape-effects | 40.5 | 40.5 |  | 40.5 | 16.0 |  | 7.5 | 7.5 | 1 | 4 | 2 | 3 | 2 | 2 | 0.5 | 0 |  | 0 |
| shape-overlays-rtl | 40.5 | 40.5 |  | 40.5 | 18.0 |  | 7.5 | 7.5 | 1 | 4 | 2 | 3 | 2 | 3 | 0.5 | 0 |  | 0 |
| shape-overlays | 40.5 | 40.5 | 37.0 | 21.0 | 17.0 | 120.0 | 7.5 | 3.89 | 1.93 | 8 | 2 | 2 | 2 | 2 | 0.253 | 0 |  | 0 |
| shapes | 40.5 | 40.5 |  | 40.5 | 21.0 |  | 7.5 | 7.5 | 1 | 5 | 2 | 4 | 2 | 2 | 0.398 | 0 |  | 0 |
| singleton-combo-reference-lines | 37.1 | 37.1 |  | 15.0 |  |  | 6.9 | 2.78 | 2.47 | 2 | 1 | 2 | 1 | 2 | 0.481 | 0 |  | 0 |
| slide-design-overrides | 40.5 | 40.5 |  | 42.0 | 15.0 |  | 7.5 | 7.78 | 0.96 | 5 | 2 | 3 | 2 | 2 | 0.327 | 0 |  | 0 |
| slide-links | 40.5 | 40.5 | 33.0 | 24.0 | 21.0 |  | 7.5 | 4.44 | 1.69 | 5 | 2 | 3 | 2 | 2 | 0.182 | 0 |  | 0 |
| slide-sections | 40.5 | 40.5 |  | 42.0 |  |  | 7.5 | 7.78 | 0.96 | 1 | 2 | 2 | 2 | 2 | 0.214 | 0 |  | 0 |
| table-and-code | 40.5 | 40.5 |  | 28.0 | 13.5 |  | 7.5 | 5.19 | 1.45 | 4 | 3 | 5 | 2.5 | 3.5 | 0.159 | 0 |  | 0 |
| table-cell-types | 40.5 | 40.5 |  | 24.0 |  |  | 7.5 | 4.44 | 1.69 | 2 | 2 | 3 | 2 | 3 | 0.579 | 0.019 | -0 | 0 |
| table-color-scale | 40.5 | 40.5 | 24.0 | 19.0 |  |  | 7.5 | 3.52 | 2.13 | 3 | 2 | 3 | 2 | 3 | 0.585 | 0.011 | -0.01 | 0 |
| trees-and-sets | 40.5 | 40.5 | 33.0 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 5 | 2 | 2 | 2 | 2 | 0.341 | 0 |  | 0 |
| typed-columns | 40.5 | 40.5 | 24.0 | 15.0 |  | 24.0 | 7.5 | 2.78 | 2.7 | 3 | 2 | 3 | 2 | 3 | 0.475 | 0.055 | -0 | 0 |
| variable-limits | 48.4 | 48.4 | 42.0 | 28.0 |  |  | 9 | 5.19 | 1.73 | 3 | 2 | 2 | 2 | 2 | 0.279 | 0 |  | 0 |
| variable-translations | 40.5 | 40.5 |  | 24.0 | 21.0 |  | 7.5 | 4.44 | 1.69 | 4 | 2 | 3 | 2 | 2.5 | 0.333 | 0 |  | 0 |
| **ex-technical: median (range)** | 40.5 (37.1-48.4) | 40.5 (37.1-48.4) | 33.5 (21.0-42.0) | 32.0 (12.0-56.0) | 15.0 (11.0-40.5) | 110.4 (24.0-189.0) | 7.5 (6.9-9) | 5.93 (2.22-10.4) | 1.35 (0.72-3.38) | 3 (1-11) | 2 (1-3) | 3 (2-6) | 2 (1-2.5) | 2 (2-4) | 0.34 (0.106-0.806) | 0 (0-0.12) | -0 (-0.01-0.08) | 0 (0-2) |

### ex-markdown (3 decks)

| deck | title | title cont. | subtitle | body | caption | big num. | title %H | body %H | title/body | steps | families | faces | fam./slide | faces/slide | bold share | caps share | caps tracking em | spaced runs |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| diagrams | 40.5 | 40.5 | 36.0 | 24.0 |  |  | 7.5 | 4.44 | 1.69 | 4 | 2 | 2 | 2 | 2 | 0.333 | 0.02 |  | 0 |
| outline | 56.2 | 56.2 |  | 28.0 |  |  | 10.4 | 5.19 | 2.01 | 2 | 2 | 2 | 2 | 2 | 0.415 | 0 |  | 0 |
| quarterly-review | 40.5 | 40.5 | 37.0 | 24.0 | 13.0 | 75.4 | 7.5 | 4.44 | 1.69 | 13 | 3 | 5 | 2 | 3 | 0.312 | 0 |  | 0 |
| **ex-markdown: median (range)** | 40.5 (40.5-56.2) | 40.5 (40.5-56.2) | 36.5 (36.0-37.0) | 24.0 (24.0-28.0) | 13.0 (13.0-13.0) | 75.4 (75.4-75.4) | 7.5 (7.5-10.4) | 4.44 (4.44-5.19) | 1.69 (1.69-2.01) | 4 (2-13) | 2 (2-3) | 2 (2-5) | 2 (2-2) | 2 (2-3) | 0.333 (0.312-0.415) | 0 (0-0.02) |  | 0 (0-0) |

### layouts (38 decks)

| deck | title | title cont. | subtitle | body | caption | big num. | title %H | body %H | title/body | steps | families | faces | fam./slide | faces/slide | bold share | caps share | caps tracking em | spaced runs |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| agenda | 40.5 | 40.5 |  | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 3 | 2 | 2 | 2 | 2 | 0.259 | 0 |  | 0 |
| chart-beside | 40.5 | 40.5 |  | 32.0 | 12.0 |  | 7.5 | 5.93 | 1.27 | 4 | 2 | 3 | 2 | 3 | 0.252 | 0 |  | 0 |
| chart | 40.5 | 40.5 |  | 21.0 | 12.0 |  | 7.5 | 3.89 | 1.93 | 4 | 2 | 3 | 2 | 3 | 0.204 | 0 |  | 0 |
| chevrons | 40.5 | 40.5 | 36.0 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 3 | 2 | 2 | 2 | 2 | 0.279 | 0 |  | 0 |
| closing | 56.2 | 56.2 |  | 28.0 | 12.0 |  | 10.4 | 5.19 | 2.01 | 3 | 2 | 3 | 2 | 3 | 0.354 | 0 |  | 0 |
| code | 40.5 | 40.5 |  | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 5 | 3 | 4 | 3 | 4 | 0.183 | 0 |  | 0 |
| comparison | 40.5 | 40.5 |  | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 3 | 2 | 3 | 2 | 3 | 0.288 | 0 |  | 0 |
| cover | 56.2 | 56.2 | 28.0 | 12.0 |  |  | 10.4 | 2.22 | 4.69 | 3 | 2 | 2 | 2 | 2 | 0.34 | 0 |  | 0 |
| cycle | 39.0 | 39.0 | 24.0 | 12.0 |  |  | 7.2 | 2.22 | 3.25 | 3 | 2 | 2 | 2 | 2 | 0.366 | 0 |  | 0 |
| dashboard | 40.5 | 40.5 | 17.0 | 13.5 | 12.0 | 57.0 | 7.5 | 2.5 | 3 | 7 | 2 | 3 | 2 | 3 | 0.281 | 0 |  | 0 |
| faq | 40.5 | 40.5 |  | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 3 | 2 | 3 | 2 | 3 | 0.307 | 0 |  | 0 |
| gallery | 40.5 | 40.5 |  | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 2 | 2 | 2 | 2 | 2 | 0.456 | 0 |  | 0 |
| hero | 40.5 | 40.5 |  | 21.0 | 12.0 |  | 7.5 | 3.89 | 1.93 | 3 | 2 | 2 | 2 | 2 | 0.052 | 0 |  | 0 |
| hierarchy | 40.5 | 40.5 |  | 40.5 | 12.0 |  | 7.5 | 7.5 | 1 | 3 | 2 | 2 | 2 | 2 | 0.367 | 0 |  | 0 |
| image-beside | 40.5 | 40.5 |  | 32.0 | 12.0 |  | 7.5 | 5.93 | 1.27 | 3 | 2 | 2 | 2 | 2 | 0.228 | 0 |  | 0 |
| image | 40.5 | 40.5 |  | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 2 | 2 | 2 | 2 | 2 | 0.439 | 0 |  | 0 |
| inverted-pyramid | 40.5 | 40.5 |  | 36.0 | 12.0 |  | 7.5 | 6.67 | 1.12 | 3 | 2 | 2 | 2 | 2 | 0.276 | 0 |  | 0 |
| list | 40.5 | 40.5 |  | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 3 | 2 | 2 | 2 | 2 | 0.115 | 0 |  | 0 |
| logos | 40.5 | 40.5 |  | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 2 | 2 | 2 | 2 | 2 | 0.373 | 0 |  | 0 |
| matrix | 36.0 | 36.0 |  | 36.0 | 12.0 |  | 6.7 | 6.67 | 1 | 3 | 2 | 2 | 2 | 2 | 0.236 | 0 |  | 0 |
| metrics | 40.5 | 40.5 | 34.0 | 21.0 | 12.0 | 57.0 | 7.5 | 3.89 | 1.93 | 7 | 2 | 2 | 2 | 2 | 0.137 | 0 |  | 0 |
| org-chart | 40.5 | 40.5 |  | 40.5 | 12.0 |  | 7.5 | 7.5 | 1 | 3 | 2 | 2 | 2 | 2 | 0.4 | 0 |  | 0 |
| pillars | 40.5 | 40.5 | 34.5 | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 4 | 2 | 3 | 2 | 3 | 0.323 | 0 |  | 0 |
| process | 40.5 | 40.5 | 34.5 | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 4 | 2 | 3 | 2 | 3 | 0.324 | 0 |  | 0 |
| pyramid | 40.5 | 40.5 |  | 36.0 | 12.0 |  | 7.5 | 6.67 | 1.12 | 3 | 2 | 2 | 2 | 2 | 0.242 | 0 |  | 0 |
| quote | 40.5 | 40.5 |  | 54.0 | 12.0 |  | 7.5 | 10.0 | 0.75 | 4 | 2 | 2 | 2 | 2 | 0.529 | 0 |  | 0 |
| scorecard | 60.0 | 60.0 | 17.0 | 15.0 | 12.0 | 100.8 | 11.1 | 2.78 | 4 | 6 | 2 | 2 | 2 | 2 | 0.218 | 0 |  | 0 |
| section | 56.2 | 56.2 | 28.0 | 12.0 |  |  | 10.4 | 2.22 | 4.69 | 3 | 2 | 2 | 2 | 2 | 0.25 | 0 |  | 0 |
| statement | 56.2 | 56.2 |  | 28.0 | 12.0 |  | 10.4 | 5.19 | 2.01 | 3 | 2 | 2 | 2 | 2 | 0.287 | 0 |  | 0 |
| table-beside | 40.5 | 40.5 |  | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 4 | 2 | 3 | 2 | 3 | 0.321 | 0 |  | 0 |
| table | 40.5 | 40.5 |  | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 4 | 2 | 3 | 2 | 3 | 0.35 | 0 |  | 0 |
| team | 40.5 | 40.5 | 34.5 | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 4 | 2 | 3 | 2 | 3 | 0.222 | 0 |  | 0 |
| text | 40.5 | 40.5 |  | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 3 | 2 | 2 | 2 | 2 | 0.063 | 0 |  | 0 |
| three-column | 40.5 | 40.5 |  | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 3 | 2 | 2 | 2 | 2 | 0.111 | 0 |  | 0 |
| timeline | 40.5 | 40.5 | 24.0 | 21.0 | 12.0 |  | 7.5 | 3.89 | 1.93 | 5 | 2 | 3 | 2 | 3 | 0.207 | 0 |  | 0 |
| two-column | 40.5 | 40.5 |  | 28.0 | 12.0 |  | 7.5 | 5.19 | 1.45 | 3 | 2 | 2 | 2 | 2 | 0.112 | 0 |  | 0 |
| venn | 40.5 | 40.5 | 30.0 | 12.0 |  |  | 7.5 | 2.22 | 3.38 | 3 | 2 | 2 | 2 | 2 | 0.347 | 0 |  | 0 |
| vertical-process | 36.0 | 36.0 |  | 12.0 |  |  | 6.7 | 2.22 | 3 | 3 | 2 | 2 | 2 | 2 | 0.312 | 0 |  | 0 |
| **layouts: median (range)** | 40.5 (36.0-60.0) | 40.5 (36.0-60.0) | 29.0 (17.0-36.0) | 28.0 (12.0-54.0) | 12.0 (12.0-12.0) | 57.0 (57.0-100.8) | 7.5 (6.7-11.1) | 5.19 (2.22-10.0) | 1.45 (0.75-4.69) | 3 (2-7) | 2 (2-3) | 2 (2-4) | 2 (2-3) | 2 (2-4) | 0.28 (0.052-0.529) | 0 (0-0) |  | 0 (0-0) |

### starter (1 decks)

| deck | title | title cont. | subtitle | body | caption | big num. | title %H | body %H | title/body | steps | families | faces | fam./slide | faces/slide | bold share | caps share | caps tracking em | spaced runs |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| starter | 56.2 | 56.2 |  | 56.0 |  |  | 10.4 | 10.4 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 0 |  | 0 |
| **starter: median (range)** | 56.2 (56.2-56.2) | 56.2 (56.2-56.2) |  | 56.0 (56.0-56.0) |  |  | 10.4 (10.4-10.4) | 10.4 (10.4-10.4) | 1 (1-1) | 1 (1-1) | 1 (1-1) | 1 (1-1) | 1 (1-1) | 1 (1-1) | 1 (1-1) | 0 (0-0) |  | 0 (0-0) |

## Line length and density

### ex-gallery (101 decks)

| deck | chars/line med | chars/line p90 | wrapped line med | words/slide med | words/slide max | blocks/slide | objects/slide | objects max | empty (boxes) | empty (raster) |
|---|---|---|---|---|---|---|---|---|---|---|
| advising-retention-review | 12.0 | 18.0 | 14 | 37.0 | 55 | 12.0 | 17.5 | 59 | 0.612 | 0.7 |
| airline-disruption-recovery-review | 18.0 | 23.0 | 34.0 | 37 | 96 | 17 | 26 | 69 | 0.416 | 0.687 |
| alumni-giving-campaign | 23.0 | 26.0 |  | 36.5 | 54 | 6.5 | 14.5 | 55 | 0.657 | 0.716 |
| ambulatory-access-recovery-plan | 46 | 51.6 | 46 | 18.0 | 29 | 2.5 | 3 | 25 | 0.645 | 0.631 |
| apprenticeship-partnership-deck | 23.0 | 23.0 |  | 37.5 | 55 | 10.0 | 13.5 | 58 | 0.657 | 0.767 |
| arabic-digital-services-brief | 23.0 | 24.0 |  | 37.5 | 55 | 11.5 | 16.5 | 55 | 0.702 | 0.704 |
| athletics-budget-review | 22 | 29.4 | 30 | 38.0 | 100 | 14.5 | 18.0 | 65 | 0.629 | 0.732 |
| battery-line-supplier-readiness | 20 | 26.6 | 37 | 36.5 | 97 | 13.5 | 18.0 | 65 | 0.635 | 0.758 |
| boutique-hotel-revenue-recovery | 20 | 27.0 | 33 | 38.5 | 98 | 9 | 16.0 | 65 | 0.627 | 0.76 |
| branch-modernization-investment-case | 56.5 | 57.7 | 57 | 18.0 | 30 | 2.5 | 2.5 | 30 | 0.755 | 0.823 |
| brazil-climate-adaptation-brief | 21.0 | 23.0 |  | 37.0 | 55 | 10.0 | 16.0 | 55 | 0.633 | 0.743 |
| broadband-public-hearing-deck | 15.0 | 29.0 | 35.0 | 36.5 | 96 | 12.5 | 20.5 | 66 | 0.673 | 0 |
| campus-energy-action-brief | 19.0 | 23.0 |  | 36.0 | 53 | 10.5 | 16.0 | 55 | 0.698 | 0.78 |
| claims-triage-operating-model | 33.5 | 39.1 | 36 | 16.0 | 27 | 2.5 | 2.5 | 20 | 0.749 | 0.843 |
| cold-chain-waste-reduction-review | 19.0 | 23.0 |  | 37.5 | 53 | 12.0 | 16.5 | 55 | 0.635 | 0.746 |
| compliance-readiness-review | 10.5 | 55.0 | 37.0 | 36 | 92 | 19 | 26 | 69 | 0.377 | 0.681 |
| construction-safety-stand-down | 15 | 25.0 | 38 | 36.0 | 95 | 13.5 | 20.0 | 65 | 0.657 | 0.681 |
| consulting-margin-recovery-plan | 19.0 | 23.0 |  | 37.5 | 55 | 13.0 | 17.0 | 58 | 0.663 | 0.71 |
| contract-cycle-time-brief | 13.0 | 23.0 |  | 36.0 | 53 | 9.5 | 17.0 | 55 | 0.712 | 0.814 |
| court-backlog-reduction-plan | 14 | 49.8 | 14.0 | 35.0 | 54 | 12.5 | 17.0 | 58 | 0.658 | 0.716 |
| curriculum-approval-brief | 15 | 27.8 | 29 | 36.0 | 94 | 11.0 | 20.0 | 65 | 0.604 | 0.749 |
| customer-qbr-renewal-deck | 18.0 | 23.0 |  | 37.0 | 54 | 12.0 | 16.5 | 55 | 0.652 | 0.756 |
| data-incident-postmortem | 14 | 43.2 | 14.5 | 34.5 | 51 | 11.5 | 16.0 | 57 | 0.772 | 0.752 |
| data-platform-migration-plan | 13 | 20.8 | 32 | 36 | 94 | 18 | 27 | 69 | 0.367 | 0.279 |
| data-story-academy-corporate-programs | 23.5 | 34.1 | 25 | 58.0 | 92 | 13.0 | 14.0 | 29 | 0.767 | 0.464 |
| data-storytelling-atlas | 14 | 31.0 | 31 | 38.5 | 102 | 13.0 | 18.5 | 65 | 0.628 | 0.742 |
| defect-escape-reduction-review | 11.5 | 18.7 | 15 | 35.5 | 53 | 6.5 | 15.0 | 59 | 0.591 | 0.762 |
| demand-generation-campaign-brief | 20 | 26.6 | 29 | 36.0 | 97 | 11.5 | 18.5 | 65 | 0.633 | 0.722 |
| developer-conference-talk | 10 | 13.0 | 10.0 | 34.0 | 50 | 12.0 | 17.5 | 55 | 0.672 | 0.748 |
| digital-services-modernization | 41 | 47.2 | 42.5 | 18.5 | 29 | 2.5 | 2.5 | 27 | 0.754 | 0.85 |
| district-literacy-acceleration-plan | 40.5 | 41.3 | 40.5 | 18.5 | 29 | 2.5 | 2.5 | 28 | 0.765 | 0.873 |
| drive-thru-throughput-playbook | 12.0 | 21.5 | 14 | 37.0 | 54 | 5.5 | 15.0 | 58 | 0.581 | 0.163 |
| employee-town-hall-run-of-show | 38 | 42.0 | 38.5 | 18.0 | 29 | 2.5 | 2.5 | 26 | 0.784 | 0.866 |
| engineering-capacity-planning | 11 | 29.0 | 33 | 35.0 | 92 | 14.0 | 18.5 | 65 | 0.616 | 0.699 |
| enterprise-account-expansion-plan | 14 | 43.2 | 14.5 | 32.5 | 48 | 9.5 | 14.5 | 56 | 0.737 | 0.784 |
| executive-workshop-facilitation | 10.5 | 18.7 | 15 | 36.0 | 52 | 11.5 | 17.5 | 59 | 0.611 | 0.738 |
| fan-experience-operations-brief | 15.0 | 17.0 |  | 36.0 | 54 | 12.5 | 18.5 | 56 | 0.728 | 0 |
| field-enablement-certification | 12.0 | 21.5 | 14 | 34.5 | 50 | 11.0 | 17.5 | 58 | 0.619 | 0.268 |
| food-bank-distribution-capacity-plan | 37 | 44.4 | 36.0 | 19.5 | 31 | 2.5 | 2.5 | 26 | 0.727 | 0.814 |
| fy27-budget-tradeoff-deck | 38 | 42.8 | 42 | 17.0 | 28 | 2.5 | 3 | 23 | 0.615 | 0.609 |
| german-works-council-update | 12.0 | 18.0 | 14 | 34.5 | 52 | 11.0 | 18.5 | 60 | 0.611 | 0.235 |
| grant-equity-review | 34 | 39.0 | 37.5 | 18.0 | 28 | 5 | 5 | 35 | 0.738 | 0.855 |
| grid-resilience-capital-plan | 19.0 | 23.0 |  | 37.5 | 53 | 12.5 | 17.0 | 55 | 0.688 | 0.739 |
| housing-zoning-council-brief | 21.0 | 23.0 | 38.5 | 40 | 102 | 16 | 26 | 69 | 0.377 | 0.704 |
| identity-incident-executive-brief | 11.5 | 18.0 | 14 | 35.0 | 51 | 13.0 | 18.5 | 59 | 0.612 | 0.597 |
| india-rural-payments-pilot | 55.0 | 58.1 | 56 | 16.0 | 29 | 2.5 | 2.5 | 13 | 0.761 | 0.847 |
| investor-relations-update | 15 | 22.8 | 46 | 35.0 | 94 | 13.5 | 20.0 | 65 | 0.67 | 0.686 |
| japan-market-entry-readout | 49 | 55.0 | 53 | 18.5 | 30 | 2.5 | 3 | 28 | 0.685 | 0.669 |
| kiosk-orientation-deck | 15.0 | 22.8 | 36.5 | 36 | 98 | 14 | 25 | 69 | 0.37 | 0.731 |
| library-modernization-roadmap | 15.0 | 25.0 | 35.0 | 37 | 96 | 15 | 26 | 69 | 0.366 | 0.45 |
| managed-detection-market-update | 46 | 52.0 | 48 | 22.0 | 28 | 2.5 | 3 | 39 | 0.676 | 0.667 |
| manager-training-deck | 11 | 25.2 | 27 | 33.5 | 90 | 14.5 | 18.5 | 65 | 0.644 | 0.736 |
| mixed-use-leasing-pipeline-review | 15.0 | 28.1 | 36.5 | 38 | 103 | 15 | 26 | 69 | 0.37 | 0.468 |
| model-governance-review | 14 | 23.8 | 25 | 34.5 | 90 | 13.5 | 18.5 | 65 | 0.603 | 0.698 |
| monthly-board-update | 46.5 | 48.0 | 48 | 18.0 | 31 | 2.5 | 3 | 25 | 0.662 | 0.649 |
| onboarding-experience-redesign | 49.0 | 52.4 | 51 | 19.0 | 30 | 2.5 | 2.5 | 26 | 0.732 | 0.814 |
| online-program-launch-plan | 15.0 | 21.0 |  | 37.0 | 54 | 12.5 | 18.0 | 56 | 0.721 | 0.544 |
| parks-master-plan-workshop | 12.0 | 19.4 | 14 | 36.5 | 54 | 12.0 | 16.5 | 57 | 0.613 | 0.724 |
| partner-ecosystem-launch-kit | 37.0 | 39.6 | 37.0 | 18.5 | 28 | 2.5 | 2.5 | 26 | 0.739 | 0.832 |
| photo-essay-portfolio | 15 | 25.8 | 29 | 36.0 | 95 | 13.0 | 20.0 | 65 | 0.706 | 0.735 |
| police-training-program-update | 23.0 | 26.0 |  | 39.0 | 57 | 12.5 | 16.5 | 55 | 0.672 | 0.74 |
| policy-briefing-for-advisors | 15.0 | 20.6 | 36.0 | 37 | 96 | 11 | 27 | 70 | 0.367 | 0.226 |
| port-dwell-time-improvement-plan | 19.0 | 23.0 | 40.5 | 38 | 102 | 12 | 26 | 69 | 0.377 | 0.727 |
| pricing-and-packaging-decision | 15 | 23.4 | 38 | 35.0 | 95 | 14.5 | 21.5 | 66 | 0.633 | 0 |
| product-launch-narrative | 9 | 25.8 | 32 | 34.5 | 93 | 12.5 | 18.5 | 65 | 0.643 | 0.704 |
| product-roadmap-decision-review | 14 | 23.6 | 16 | 35 | 97 | 17 | 26 | 69 | 0.368 | 0.697 |
| recycling-participation-campaign | 22 | 26.8 | 28 | 36.5 | 94 | 14.5 | 18.0 | 65 | 0.631 | 0.738 |
| regulatory-risk-brief | 11.5 | 18.0 | 14 | 37.5 | 56 | 12.0 | 17.5 | 59 | 0.611 | 0.77 |
| renewal-save-plan | 10 | 46.0 | 10.5 | 35.0 | 51 | 5.5 | 13.0 | 53 | 0.681 | 0.792 |
| research-findings-report | 15 | 25.0 | 32 | 37.0 | 98 | 9 | 18.0 | 65 | 0.626 | 0.72 |
| research-grant-pitch | 14 | 45.8 | 14.5 | 36.5 | 54 | 11.0 | 16.0 | 57 | 0.706 | 0 |
| retail-launch-readiness-deck | 11.5 | 18.7 | 15 | 39.5 | 57 | 8 | 12.0 | 59 | 0.61 | 0.737 |
| revenue-forecast-inspection | 9 | 37.4 | 10 | 35.0 | 95 | 15.0 | 18.5 | 65 | 0.639 | 0.663 |
| robotics-quality-escape-briefing | 12.0 | 20.8 | 14 | 38.5 | 54 | 12.5 | 18.5 | 59 | 0.574 | 0.7 |
| rural-broadband-expansion-proposal | 36 | 39.0 | 37.5 | 15.5 | 28 | 2.5 | 2.5 | 13 | 0.693 | 0.812 |
| s-and-op-exception-review | 13 | 26.0 | 33 | 35.5 | 98 | 14.0 | 21.5 | 66 | 0.631 | 0.512 |
| satellite-maintenance-readiness-review | 14 | 45.4 | 14.0 | 36.5 | 53 | 11.5 | 18.0 | 59 | 0.776 | 0.781 |
| school-safety-preparedness-brief | 50.5 | 52.7 | 52 | 19.0 | 29 | 2.5 | 3 | 27 | 0.654 | 0.639 |
| scope-3-reporting-readiness | 12.0 | 23.0 |  | 35.5 | 52 | 11.0 | 17.0 | 55 | 0.684 | 0.782 |
| seed-pitch-for-climate-risk-api | 38 | 41.8 | 36 | 19.0 | 28 | 2.5 | 2.5 | 26 | 0.744 | 0.843 |
| special-education-services-plan | 40.5 | 48.1 | 42 | 17.5 | 28 | 2.5 | 2.5 | 29 | 0.762 | 0.807 |
| stem-lab-funding-proposal | 47.0 | 52.4 | 51 | 17.0 | 31 | 2.5 | 3 | 10 | 0.638 | 0.631 |
| strategy-offsite-pre-read | 13 | 51.0 | 29.0 | 36.0 | 99 | 12.0 | 18.0 | 66 | 0.608 | 0.617 |
| streaming-churn-winback-strategy | 10 | 46.0 | 10.5 | 35.0 | 52 | 9.5 | 16.5 | 57 | 0.722 | 0.559 |
| student-mental-health-capacity-review | 12.0 | 18.0 | 14 | 35.0 | 54 | 11.0 | 19.5 | 60 | 0.612 | 0.12 |
| supplier-risk-heatmap | 16.0 | 23.0 | 32.0 | 36 | 92 | 14 | 26 | 69 | 0.416 | 0.717 |
| support-deflection-program | 13.0 | 23.0 |  | 36.5 | 53 | 12.0 | 17.0 | 55 | 0.693 | 0.751 |
| tailings-monitoring-investment-brief | 15.0 | 27.0 | 48.0 | 35.5 | 93 | 14.5 | 20.0 | 65 | 0.619 | 0.698 |
| tax-portal-modernization | 23.0 | 30.0 | 34 | 39 | 99 | 11 | 15 | 69 | 0.374 | 0.712 |
| transit-corridor-alternatives | 15 | 28.2 | 42 | 36.5 | 97 | 13.5 | 20.0 | 65 | 0.691 | 0.757 |
| trial-enrollment-rescue-plan | 11.5 | 18.7 | 15 | 35.0 | 52 | 11.5 | 17.5 | 59 | 0.591 | 0.758 |
| vaccination-outreach-briefing | 10 | 44.4 | 11 | 36.0 | 53 | 9.5 | 14.5 | 53 | 0.663 | 0.737 |
| veterinary-staffing-stabilization | 22.0 | 23.0 |  | 37.0 | 55 | 12.5 | 16.5 | 55 | 0.706 | 0.703 |
| video-demo-sales-narrative | 14 | 45.2 | 18.0 | 37 | 101 | 11 | 21 | 69 | 0.379 | 0.716 |
| visual-brand-system-sampler | 10 | 46.0 | 10.5 | 35.0 | 51 | 11.5 | 16.0 | 54 | 0.669 | 0 |
| water-stewardship-grower-brief | 15 | 26.4 | 39 | 34.5 | 93 | 13.5 | 21.0 | 66 | 0.654 | 0 |
| water-utility-capital-plan | 15.0 | 24.0 | 35.5 | 37 | 95 | 11 | 22 | 70 | 0.365 | 0.229 |
| wildfire-evacuation-preparedness | 23 | 32.0 | 34 | 38.5 | 97 | 14.5 | 18.0 | 65 | 0.611 | 0.699 |
| workforce-pathway-partnership | 23 | 27.2 | 26 | 37.5 | 97 | 14.0 | 18.0 | 65 | 0.607 | 0.716 |
| workforce-reskilling-initiative | 9 | 39.2 | 14.5 | 36.5 | 97 | 14.5 | 21.5 | 66 | 0.679 | 0.532 |
| workplace-occupancy-reset | 14 | 44.2 | 14.0 | 34.0 | 51 | 11.0 | 17.0 | 58 | 0.717 | 0.792 |
| **ex-gallery: median (range)** | 15.0 (9-56.5) | 26.6 (13.0-58.1) | 32.0 (10.0-57) | 36.0 (15.5-58.0) | 54 (27-103) | 11.5 (2.5-19) | 17.5 (2.5-27) | 59 (10-70) | 0.645 (0.365-0.784) | 0.716 (0-0.873) |

### ex-technical (59 decks)

| deck | chars/line med | chars/line p90 | wrapped line med | words/slide med | words/slide max | blocks/slide | objects/slide | objects max | empty (boxes) | empty (raster) |
|---|---|---|---|---|---|---|---|---|---|---|
| asset-source-forms | 8.5 | 21.5 | 17 | 7 | 13 | 2 | 3.5 | 15 | 0.558 | 0.885 |
| bands-and-bullet | 4 | 11.0 |  | 30.0 | 34 | 17.5 | 32.5 | 50 | 0.501 | 0.504 |
| block-composition | 26 | 26.8 | 25.5 | 40 | 40 | 20 | 43 | 43 | 0.686 | 0.761 |
| catalog-overrides | 63 | 63.0 | 59.5 | 15 | 27 | 2 | 2 | 10 | 0.811 | 0.881 |
| chart-colors | 5 | 9 |  | 16 | 29 | 10 | 21 | 44 | 0.731 | 0.745 |
| chart-data-sources | 2 | 8.8 |  | 16 | 16 | 12 | 27 | 27 | 0.757 | 0.814 |
| chart-highlight | 4 | 13.0 | 4 | 16 | 29 | 10 | 15 | 41 | 0.741 | 0.784 |
| chart-point-overlays | 5 | 14.4 |  | 16 | 20 | 10 | 17 | 23 | 0.843 | 0.819 |
| chart-type-sampler | 5.5 | 9 |  | 24 | 26 | 21 | 41 | 46 | 0.77 | 0.764 |
| color-variants | 22.0 | 43.8 | 38 | 23 | 41 | 16 | 41 | 49 | 0.76 | 0.693 |
| columns | 14.5 | 29.1 | 19.0 | 19.0 | 21 | 3 | 3.5 | 4 | 0.742 | 0.816 |
| computed-metrics | 60 | 68.8 |  | 15.5 | 23 | 5 | 7 | 7 | 0.726 | 0.865 |
| content-payload-matrix | 13.0 | 33.6 | 25.0 | 11 | 19 | 3 | 4 | 33 | 0.823 | 0.894 |
| data-sources | 26 | 36.4 |  | 18 | 24 | 9 | 16 | 27 | 0.761 | 0.819 |
| design-backgrounds | 21 | 35.0 | 36.5 | 12 | 16 | 4 | 4 | 5 | 0.825 | 0.251 |
| diagrams | 32 | 42.6 |  | 18 | 44 | 8 | 28 | 36 | 0.781 | 0.821 |
| document-id | 52.5 | 55.8 | 53 | 33.5 | 48 | 2 | 2 | 2 | 0.802 | 0.861 |
| dot-diagrams | 37 | 40.4 |  | 16 | 36 | 9 | 22 | 30 | 0.769 | 0.816 |
| duration-timeline | 7 | 19.2 | 20 | 35 | 35 | 14 | 24 | 24 | 0.731 | 0.764 |
| dynamic-composition | 22 | 40.8 | 31.0 | 38.0 | 48 | 4.5 | 4.5 | 6 | 0.778 | 0.85 |
| embed | 33.0 | 46.6 |  | 11 | 12 | 3 | 5 | 5 | 0.505 | 0.885 |
| explicit-chart-reference-lines | 5 | 17.0 | 10 | 16 | 24 | 11 | 17 | 37 | 0.782 | 0.777 |
| full-feature-tour | 12.0 | 23.5 | 7.5 | 18.5 | 38 | 6.5 | 7 | 37 | 0.735 | 0.808 |
| gauges | 28.0 | 30.8 |  | 11.0 | 16 | 5 | 10.5 | 28 | 0.7 | 0.853 |
| grid-spans | 9.5 | 16.8 | 7 | 13.5 | 17 | 4.5 | 7 | 8 | 0.6 | 0.619 |
| header-footer-logo-set | 30.5 | 37.6 | 34.0 | 21.0 | 33 | 4.5 | 6 | 10 | 0.77 | 0.84 |
| icons-and-arrangements | 10.5 | 25.5 | 14.5 | 9 | 37 | 5 | 11.0 | 17 | 0.58 | 0.627 |
| image-callouts | 12.5 | 32.8 |  | 13 | 13 | 4 | 8 | 8 | 0.341 | 0.533 |
| inverted-pyramids | 22.0 | 28.9 | 22 | 23 | 41 | 3 | 7 | 9 | 0.608 | 0.669 |
| item-ids | 19.5 | 30.3 | 24.5 | 17.0 | 24 | 7.5 | 10.5 | 27 | 0.843 | 0.895 |
| language-and-writing | 28.5 | 29.7 | 27 | 13 | 13 | 2 | 2 | 2 | 0.774 | 0.867 |
| layout-sampler | 19.0 | 30.9 | 19.0 | 40.5 | 73 | 7 | 11.0 | 53 | 0.692 | 0.721 |
| localized-chart-references | 11.0 | 13.0 |  | 21 | 23 | 13 | 17 | 17 | 0.659 | 0.822 |
| localized-timeline | 10.0 | 17.5 | 10.0 | 17 | 17 | 10 | 15 | 15 | 0.786 | 0.834 |
| media-and-follow-up | 37 | 44.0 | 42.5 | 17.0 | 20 | 2 | 2.5 | 3 | 0.677 | 0.728 |
| metadata-array-forms | 37 | 41.8 | 43 | 13 | 13 | 2 | 2 | 2 | 0.823 | 0.893 |
| metrics-quotes-timeline | 14 | 34.4 | 33 | 19 | 27 | 5 | 7 | 16 | 0.774 | 0.876 |
| minimal | 15 | 19.4 | 18.0 | 11 | 16 | 2 | 2 | 2 | 0.872 | 0.926 |
| narrative-beats | 51 | 55.8 | 50.5 | 20.0 | 29 | 2 | 2 | 2 | 0.802 | 0.867 |
| plantuml-diagrams | 35.5 | 42.3 |  | 16.5 | 26 | 9 | 23.0 | 38 | 0.823 | 0.833 |
| promoted-region-grid | 11 | 22.4 | 23 | 14 | 20 | 11 | 17 | 18 | 0.675 | 0.718 |
| rich-text-runs | 15.0 | 22.5 | 22.0 | 12 | 24 | 3 | 3 | 5 | 0.885 | 0.929 |
| root-content | 30.0 | 32.4 | 31.0 | 13 | 22 | 2 | 2 | 3 | 0.877 | 0.911 |
| rows-chart | 22.5 | 37.0 | 23.5 | 19.5 | 21 | 7 | 8.5 | 13 | 0.704 | 0.785 |
| shape-effects | 24.5 | 36.6 |  | 10.0 | 13 | 5 | 12.5 | 17 | 0.508 | 0.603 |
| shape-overlays-rtl | 13 | 13.0 |  | 7 | 7 | 5 | 12 | 12 | 0.475 | 0.451 |
| shape-overlays | 22 | 47.4 | 47 | 14.0 | 31 | 5 | 12.5 | 32 | 0.534 | 0.597 |
| shapes | 22.0 | 34.1 |  | 9.5 | 19 | 4.5 | 11.0 | 20 | 0.54 | 0.651 |
| singleton-combo-reference-lines | 10 | 10.8 |  | 26 | 26 | 16 | 27 | 27 | 0.732 | 0.675 |
| slide-design-overrides | 23 | 34.0 | 29 | 13 | 34 | 2 | 3 | 18 | 0.799 | 0.811 |
| slide-links | 5.5 | 18.5 |  | 13 | 14 | 3 | 8 | 22 | 0.716 | 0.804 |
| slide-sections | 23 | 36.8 | 25.0 | 14.5 | 17 | 2 | 2 | 3 | 0.81 | 0.879 |
| table-and-code | 28 | 37.6 | 28 | 28.5 | 33 | 9 | 23.5 | 42 | 0.72 | 0.74 |
| table-cell-types | 6 | 13.4 |  | 12 | 21 | 8 | 36 | 40 | 0.707 | 0.808 |
| table-color-scale | 4 | 7 |  | 15 | 54 | 11 | 33 | 155 | 0.58 | 0.661 |
| trees-and-sets | 37 | 37.0 |  | 16 | 20 | 6 | 10 | 21 | 0.689 | 0.735 |
| typed-columns | 15.5 | 15.9 |  | 10 | 20 | 7 | 9 | 49 | 0.765 | 0.766 |
| variable-limits | 54 | 54.0 |  | 10.5 | 14 | 2 | 2 | 2 | 0.893 | 0.938 |
| variable-translations | 14.5 | 20.0 | 10.0 | 9.5 | 11 | 2.5 | 3.5 | 4 | 0.794 | 0.821 |
| **ex-technical: median (range)** | 19.5 (2-63) | 30.8 (7-68.8) | 25.0 (4-59.5) | 16 (7-40.5) | 23 (7-73) | 5 (2-21) | 10 (2-43) | 18 (2-155) | 0.742 (0.341-0.893) | 0.811 (0.251-0.938) |

### ex-markdown (3 decks)

| deck | chars/line med | chars/line p90 | wrapped line med | words/slide med | words/slide max | blocks/slide | objects/slide | objects max | empty (boxes) | empty (raster) |
|---|---|---|---|---|---|---|---|---|---|---|
| diagrams | 6.5 | 25.5 | 41 | 14 | 32 | 8 | 20 | 23 | 0.804 | 0.806 |
| outline | 24 | 24.0 |  | 7 | 7 | 2 | 2 | 2 | 0.921 | 0.953 |
| quarterly-review | 14 | 33.6 | 32.0 | 28 | 41 | 5 | 6 | 40 | 0.785 | 0.828 |
| **ex-markdown: median (range)** | 14 (6.5-24) | 25.5 (24.0-33.6) | 36.5 (32.0-41) | 14 (7-28) | 32 (7-41) | 5 (2-8) | 6 (2-20) | 23 (2-40) | 0.804 (0.785-0.921) | 0.828 (0.806-0.953) |

### layouts (38 decks)

| deck | chars/line med | chars/line p90 | wrapped line med | words/slide med | words/slide max | blocks/slide | objects/slide | objects max | empty (boxes) | empty (raster) |
|---|---|---|---|---|---|---|---|---|---|---|
| agenda | 23 | 24.6 |  | 26 | 26 | 8 | 12 | 12 | 0.854 | 0.895 |
| chart-beside | 23 | 23.0 | 23.0 | 48 | 48 | 19 | 30 | 30 | 0.704 | 0.713 |
| chart | 46 | 68.4 | 74 | 55 | 55 | 20 | 31 | 31 | 0.713 | 0.676 |
| chevrons | 37 | 37.0 |  | 14 | 14 | 6 | 10 | 10 | 0.315 | 0.436 |
| closing | 56 | 56.0 |  | 23 | 23 | 3 | 4 | 4 | 0.83 | 0.889 |
| code | 25 | 26.0 | 25.5 | 43 | 43 | 5 | 6 | 6 | 0.691 | 0.733 |
| comparison | 26 | 36.6 | 30.5 | 51 | 51 | 5 | 6 | 6 | 0.617 | 0.651 |
| cover | 37 | 37.0 |  | 17 | 17 | 3 | 5 | 5 | 0.376 | 0.418 |
| cycle | 37 | 37.0 |  | 16 | 16 | 6 | 14 | 14 | 0.763 | 0.796 |
| dashboard | 22.5 | 30.7 |  | 68 | 68 | 36 | 52 | 52 | 0.749 | 0.746 |
| faq | 18 | 38.4 | 38 | 41 | 41 | 8 | 10 | 10 | 0.764 | 0.787 |
| gallery | 37 | 37.0 |  | 9 | 9 | 2 | 5 | 5 | 0.3 | 0.299 |
| hero | 48.5 | 51.5 | 47 | 72 | 72 | 3 | 4 | 4 | 0.358 | 0.4 |
| hierarchy | 7 | 24.0 |  | 16 | 16 | 7 | 21 | 21 | 0.54 | 0.592 |
| image-beside | 24.5 | 26.7 | 26 | 28 | 28 | 3 | 4 | 4 | 0.589 | 0.63 |
| image | 37 | 37.0 |  | 11 | 11 | 2 | 3 | 3 | 0.481 | 0.485 |
| inverted-pyramid | 11.0 | 15.8 |  | 15 | 15 | 6 | 10 | 10 | 0.645 | 0.666 |
| list | 20 | 22.2 | 21.0 | 50 | 50 | 5 | 5 | 5 | 0.779 | 0.848 |
| logos | 37 | 37.0 |  | 8 | 8 | 2 | 5 | 5 | 0.762 | 0.77 |
| matrix | 11.0 | 11.0 |  | 19 | 19 | 6 | 10 | 10 | 0.521 | 0.517 |
| metrics | 48.5 | 82.5 | 91 | 50 | 50 | 13 | 14 | 14 | 0.715 | 0.731 |
| org-chart | 9 | 32.4 |  | 16 | 16 | 5 | 10 | 10 | 0.575 | 0.609 |
| pillars | 16 | 18.2 | 16.5 | 41 | 41 | 8 | 11 | 11 | 0.562 | 0.555 |
| process | 19 | 20.2 | 19.0 | 51 | 51 | 11 | 15 | 15 | 0.695 | 0.756 |
| pyramid | 9.5 | 13.8 |  | 16 | 16 | 6 | 10 | 10 | 0.538 | 0.609 |
| quote | 22.5 | 23.7 | 21 | 24 | 24 | 4 | 4 | 4 | 0.771 | 0.873 |
| scorecard | 20 | 22.4 |  | 32 | 32 | 12 | 15 | 15 | 0.312 | 0.475 |
| section | 37 | 37.0 |  | 12 | 12 | 3 | 4 | 4 | 0.915 | 0.948 |
| statement | 50 | 50.0 |  | 19 | 19 | 3 | 4 | 4 | 0.834 | 0.898 |
| table-beside | 24.5 | 26.7 | 26 | 41 | 41 | 13 | 41 | 41 | 0.708 | 0.733 |
| table | 48.5 | 63.3 | 67 | 41 | 41 | 15 | 43 | 43 | 0.63 | 0.657 |
| team | 15.0 | 18.9 | 14 | 42 | 42 | 8 | 11 | 11 | 0.57 | 0.578 |
| text | 19 | 21.6 | 19.5 | 54 | 54 | 5 | 5 | 5 | 0.725 | 0.798 |
| three-column | 15.0 | 19.0 | 15 | 57 | 57 | 5 | 8 | 8 | 0.528 | 0.532 |
| timeline | 48.5 | 68.9 | 74 | 53 | 53 | 10 | 14 | 14 | 0.711 | 0.777 |
| two-column | 28 | 31.6 | 29 | 39 | 39 | 4 | 6 | 6 | 0.671 | 0.674 |
| venn | 37 | 37.0 |  | 16 | 16 | 5 | 8 | 8 | 0.689 | 0.735 |
| vertical-process | 37 | 37.0 |  | 14 | 14 | 5 | 10 | 10 | 0.588 | 0.569 |
| **layouts: median (range)** | 24.8 (7-56) | 32.0 (11.0-82.5) | 26 (14-91) | 30.0 (8-72) | 30.0 (8-72) | 5.5 (2-36) | 10.0 (3-52) | 10.0 (3-52) | 0.68 (0.3-0.915) | 0.675 (0.299-0.948) |

### starter (1 decks)

| deck | chars/line med | chars/line p90 | wrapped line med | words/slide med | words/slide max | blocks/slide | objects/slide | objects max | empty (boxes) | empty (raster) |
|---|---|---|---|---|---|---|---|---|---|---|
| starter | 21 | 21.0 |  | 2 | 2 | 1 | 1 | 1 | 0.931 | 0.961 |
| **starter: median (range)** | 21 (21-21) | 21.0 (21.0-21.0) |  | 2 (2-2) | 2 (2-2) | 1 (1-1) | 1 (1-1) | 1 (1-1) | 0.931 (0.931-0.931) | 0.961 (0.961-0.961) |

## Margins and grid

### ex-gallery (101 decks)

| deck | left | right | top | bottom | main left | main right | main top | main bottom | title x | title y | title x sd | title y sd | left edges/slide | gutter |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| advising-retention-review | 43.2 | 44.2 | 24.4 | 22.5 | 43.2 | 88.4 | 67.0 | 154.3 | 43.2 | 60.1 | 0.4 | 0 | 4.5 | 23.6 |
| airline-disruption-recovery-review | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 60.1 | 0.3 | 0 | 6 | 25.4 |
| alumni-giving-campaign | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 380.4 | 60.1 | 43.7 | 0 | 4.5 | 107.2 |
| ambulatory-access-recovery-plan | 43.2 | 108.6 | 52.6 | 119.8 | 43.2 | 204.4 | 52.6 | 173.5 | 43.7 | 45.7 | 0.5 | 0 | 2 |  |
| apprenticeship-partnership-deck | 43.7 | 43.7 | 24.4 | 22.5 | 43.7 | 43.7 | 24.4 | 22.5 | 201.2 | 60.1 | 21.9 | 0 | 5 | 84.2 |
| arabic-digital-services-brief | 43.7 | 44.1 | 24.4 | 22.5 | 43.7 | 44.1 | 24.4 | 22.5 | 201.2 | 60.1 | 21.9 | 0 | 6 | 119.7 |
| athletics-budget-review | 43.9 | 44.1 | 24.4 | 22.5 | 43.9 | 44.1 | 24.4 | 22.5 | 216.2 | 60.1 | 18.9 | 0 | 6 | 129.7 |
| battery-line-supplier-readiness | 43.9 | 44.1 | 24.4 | 22.5 | 43.9 | 44.1 | 24.4 | 22.5 | 216.2 | 60.1 | 18.9 | 0 | 6 | 131.5 |
| boutique-hotel-revenue-recovery | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 409.7 | 60.1 | 37.7 | 0 | 5 | 24.2 |
| branch-modernization-investment-case | 50.7 | 73.4 | 51.5 | 101.7 | 92.6 | 112.8 | 51.5 | 154.9 | 314.1 | 44.5 | 27.8 | 0 | 2.5 |  |
| brazil-climate-adaptation-brief | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 380.4 | 60.1 | 43.7 | 0 | 5.5 | 23.7 |
| broadband-public-hearing-deck | 43.7 | 44.1 | 24.4 | 22.5 | 43.7 | 44.1 | 24.4 | 22.5 | 345.2 | 60.1 | 59.5 | 0 | 6 | 56.7 |
| campus-energy-action-brief | 43.7 | 44.1 | 24.4 | 22.5 | 43.7 | 44.1 | 24.4 | 22.5 | 201.2 | 60.1 | 21.9 | 0 | 6 | 22.5 |
| claims-triage-operating-model | 48.1 | 40.1 | 53.9 | 101.8 | 128.5 | 40.1 | 53.9 | 156.0 | 379.9 | 50.0 | 48.6 | 0 | 2.5 |  |
| cold-chain-waste-reduction-review | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 380.4 | 60.1 | 43.7 | 0 | 6 | 41.4 |
| compliance-readiness-review | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 130.2 | 67.0 | 141.7 | 43.2 | 60.1 | 0.3 | 0 | 6 | 19.6 |
| construction-safety-stand-down | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 450.1 | 60.1 | 35.6 | 0 | 6 | 35.1 |
| consulting-margin-recovery-plan | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 380.4 | 60.1 | 43.7 | 0 | 6 | 86.8 |
| contract-cycle-time-brief | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 380.4 | 60.1 | 43.7 | 0 | 5 | 23.7 |
| court-backlog-reduction-plan | 43.9 | 44.2 | 24.4 | 22.5 | 64.8 | 98.8 | 67.0 | 143.0 | 331.8 | 60.1 | 87.7 | 0 | 6 | 24.8 |
| curriculum-approval-brief | 44.1 | 43.2 | 24.4 | 22.5 | 44.1 | 43.2 | 24.4 | 22.5 | 450.1 | 60.1 | 35.6 | 0 | 5.5 | 35.1 |
| customer-qbr-renewal-deck | 43.7 | 44.1 | 24.4 | 22.5 | 43.7 | 44.1 | 24.4 | 22.5 | 201.2 | 60.1 | 21.9 | 0 | 6 | 22.5 |
| data-incident-postmortem | 44.1 | 44.2 | 52.6 | 21.5 | 64.8 | 122.1 | 52.6 | 155.2 | 331.8 | 45.7 | 62.2 | 0 | 6 | 24.8 |
| data-platform-migration-plan | 43.2 | 44.1 | 24.4 | 21.5 | 43.2 | 44.1 | 24.4 | 21.5 | 43.2 | 60.1 | 0.3 | 0 | 6 | 27.3 |
| data-story-academy-corporate-programs | 43.2 | 44.0 | 46.6 | 23.2 | 43.2 | 65.9 | 46.6 | 102.0 | 43.2 | 73.6 | 40.4 | 61.0 | 5 | 83.8 |
| data-storytelling-atlas | 43.9 | 43.2 | 24.4 | 22.5 | 43.9 | 43.2 | 24.4 | 22.5 | 409.7 | 60.1 | 37.7 | 0 | 6 | 24.2 |
| defect-escape-reduction-review | 43.2 | 44.2 | 24.4 | 22.5 | 43.2 | 127.6 | 67.0 | 147.2 | 43.2 | 60.1 | 0.4 | 0 | 3 | 21.1 |
| demand-generation-campaign-brief | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 409.7 | 60.1 | 37.7 | 0 | 6 | 24.2 |
| developer-conference-talk | 43.9 | 43.2 | 24.4 | 21.5 | 65.3 | 43.2 | 67.0 | 145.4 | 423.8 | 60.1 | 43.7 | 0 | 6 | 44.9 |
| digital-services-modernization | 70.3 | 66.3 | 52.1 | 99.3 | 70.3 | 85.9 | 52.1 | 165.1 | 204.7 | 45.8 | 23.0 | 0 | 2.5 |  |
| district-literacy-acceleration-plan | 48.0 | 43.2 | 52.5 | 95.5 | 111.6 | 43.2 | 52.5 | 153.7 | 397.4 | 42.5 | 46.2 | 0 | 2.5 |  |
| drive-thru-throughput-playbook | 43.2 | 44.2 | 52.6 | 22.5 | 43.2 | 78.0 | 52.6 | 150.1 | 43.2 | 45.7 | 0.4 | 0 | 3 | 96.2 |
| employee-town-hall-run-of-show | 48.0 | 97.3 | 52.1 | 97.2 | 59.4 | 120.7 | 52.1 | 152.1 | 229.8 | 36.1 | 20.4 | 0 | 2.5 |  |
| engineering-capacity-planning | 43.7 | 44.1 | 24.4 | 22.5 | 43.7 | 44.1 | 24.4 | 22.5 | 216.2 | 60.1 | 18.9 | 0 | 6 | 23.0 |
| enterprise-account-expansion-plan | 44.7 | 44.2 | 52.6 | 21.5 | 64.8 | 77.9 | 52.6 | 143.3 | 331.8 | 45.7 | 28.3 | 0 | 6 | 24.8 |
| executive-workshop-facilitation | 43.2 | 44.2 | 24.4 | 22.5 | 43.2 | 107.2 | 67.0 | 154.3 | 43.2 | 60.1 | 0.4 | 0 | 4.5 | 21.1 |
| fan-experience-operations-brief | 43.9 | 43.2 | 24.4 | 21.5 | 43.9 | 43.2 | 24.4 | 21.5 | 423.8 | 60.1 | 43.7 | 0 | 6 | 34.6 |
| field-enablement-certification | 43.2 | 44.2 | 52.6 | 22.4 | 43.2 | 88.2 | 52.6 | 159.8 | 43.2 | 45.7 | 0.4 | 0 | 4.5 | 97.3 |
| food-bank-distribution-capacity-plan | 50.7 | 43.2 | 49.9 | 113.2 | 74.3 | 43.2 | 49.9 | 160.6 | 411.9 | 43.2 | 43.0 | 0 | 2.5 |  |
| fy27-budget-tradeoff-deck | 43.3 | 145.6 | 51.5 | 110.1 | 43.3 | 145.6 | 51.5 | 149.4 | 43.5 | 44.5 | 0.1 | 0 | 2 |  |
| german-works-council-update | 43.2 | 44.2 | 24.4 | 22.5 | 43.2 | 88.2 | 67.0 | 152.7 | 43.2 | 60.1 | 0.4 | 0 | 4.5 | 23.6 |
| grant-equity-review | 89.7 | 43.2 | 51.5 | 93.2 | 89.7 | 43.2 | 51.5 | 154.7 | 401.7 | 44.5 | 52.1 | 0 | 2.5 |  |
| grid-resilience-capital-plan | 43.7 | 44.1 | 24.4 | 22.5 | 43.7 | 44.1 | 24.4 | 22.5 | 201.2 | 60.1 | 21.9 | 0 | 6 | 22.5 |
| housing-zoning-council-brief | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 60.1 | 0.3 | 0 | 6 | 19.6 |
| identity-incident-executive-brief | 43.2 | 44.2 | 24.4 | 22.5 | 43.2 | 93.2 | 67.0 | 152.7 | 43.2 | 60.1 | 0.4 | 0 | 4.5 | 23.6 |
| india-rural-payments-pilot | 50.7 | 146.3 | 52.6 | 118.1 | 110.6 | 146.3 | 52.6 | 153.3 | 353.2 | 45.7 | 22.0 | 0 | 2.5 |  |
| investor-relations-update | 44.1 | 44.2 | 24.4 | 21.5 | 44.1 | 44.2 | 24.4 | 21.5 | 345.2 | 60.1 | 55.0 | 0 | 6 | 56.7 |
| japan-market-entry-readout | 43.2 | 111.2 | 52.1 | 111.8 | 43.2 | 162.2 | 52.1 | 164.0 | 43.5 | 45.1 | 0.3 | 0 | 2 |  |
| kiosk-orientation-deck | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 60.1 | 0.3 | 0 | 6 | 27.3 |
| library-modernization-roadmap | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 60.1 | 0.3 | 0 | 6 | 27.3 |
| managed-detection-market-update | 43.2 | 93.6 | 52.5 | 114.5 | 43.2 | 175.7 | 52.5 | 163.7 | 43.5 | 42.5 | 0.2 | 0 | 2 |  |
| manager-training-deck | 43.7 | 44.1 | 24.4 | 22.5 | 43.7 | 44.1 | 24.4 | 22.5 | 216.2 | 60.1 | 18.9 | 0 | 6 | 23.0 |
| mixed-use-leasing-pipeline-review | 43.2 | 44.1 | 24.4 | 22.4 | 43.2 | 44.1 | 24.4 | 22.4 | 43.2 | 60.1 | 0.3 | 0 | 6 | 84.0 |
| model-governance-review | 43.9 | 43.2 | 24.4 | 22.5 | 43.9 | 43.2 | 24.4 | 22.5 | 387.0 | 60.1 | 38.6 | 71.0 | 6 | 24.2 |
| monthly-board-update | 43.2 | 115.8 | 51.6 | 114.9 | 43.2 | 198.1 | 51.6 | 159.6 | 43.4 | 45.2 | 0.2 | 0 | 2 |  |
| onboarding-experience-redesign | 50.7 | 93.7 | 51.8 | 109.5 | 107.1 | 113.9 | 51.8 | 153.0 | 318.9 | 44.4 | 27.2 | 0 | 2.5 |  |
| online-program-launch-plan | 43.9 | 43.2 | 24.4 | 22.5 | 43.9 | 43.2 | 24.4 | 22.5 | 423.8 | 60.1 | 43.7 | 0 | 6 | 34.6 |
| parks-master-plan-workshop | 43.2 | 44.2 | 52.6 | 22.5 | 43.2 | 87.8 | 52.6 | 159.8 | 43.2 | 45.7 | 0.4 | 0 | 4.5 | 23.6 |
| partner-ecosystem-launch-kit | 48.1 | 43.2 | 51.6 | 96.2 | 118.6 | 43.2 | 51.6 | 154.5 | 421.8 | 46.0 | 50.7 | 0 | 2.5 |  |
| photo-essay-portfolio | 43.7 | 44.2 | 24.4 | 21.5 | 43.7 | 44.2 | 24.4 | 21.5 | 345.2 | 60.1 | 30.4 | 0 | 6 | 56.7 |
| police-training-program-update | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 380.4 | 60.1 | 43.7 | 0 | 6 | 112.2 |
| policy-briefing-for-advisors | 43.2 | 44.1 | 24.4 | 21.5 | 43.2 | 44.1 | 24.4 | 21.5 | 43.2 | 60.1 | 0.3 | 0 | 5 | 27.3 |
| port-dwell-time-improvement-plan | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 60.1 | 0.3 | 75.1 | 6 | 19.6 |
| pricing-and-packaging-decision | 43.7 | 43.2 | 24.4 | 21.5 | 43.7 | 43.2 | 24.4 | 21.5 | 450.1 | 60.1 | 35.6 | 0 | 6 | 22.6 |
| product-launch-narrative | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 387.0 | 60.1 | 38.6 | 71.0 | 5 | 24.2 |
| product-roadmap-decision-review | 43.2 | 44.1 | 24.4 | 21.5 | 43.2 | 94.2 | 67.0 | 140.8 | 43.2 | 60.1 | 0.3 | 0 | 6 | 27.3 |
| recycling-participation-campaign | 43.9 | 44.1 | 24.4 | 22.5 | 43.9 | 44.1 | 24.4 | 22.5 | 216.2 | 60.1 | 18.9 | 0 | 6 | 133.1 |
| regulatory-risk-brief | 43.2 | 44.2 | 24.4 | 22.5 | 43.2 | 96.7 | 67.0 | 152.7 | 43.2 | 60.1 | 0.4 | 0 | 4.5 | 23.6 |
| renewal-save-plan | 43.7 | 43.2 | 52.6 | 22.5 | 177.8 | 43.2 | 52.6 | 143.3 | 423.8 | 45.7 | 160.2 | 0 | 4.5 | 26.4 |
| research-findings-report | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 450.1 | 60.1 | 35.6 | 0 | 5 | 35.1 |
| research-grant-pitch | 44.1 | 44.2 | 52.6 | 21.5 | 64.8 | 97.3 | 52.6 | 155.2 | 331.8 | 45.7 | 41.1 | 0 | 6 | 24.8 |
| retail-launch-readiness-deck | 43.2 | 44.2 | 24.4 | 22.5 | 43.2 | 100.5 | 67.0 | 152.7 | 43.2 | 60.1 | 0.4 | 0 | 4.5 | 21.1 |
| revenue-forecast-inspection | 43.7 | 44.1 | 24.4 | 22.5 | 54.0 | 54.6 | 67.0 | 133.5 | 204.6 | 60.1 | 19.3 | 71.0 | 6 | 83.3 |
| robotics-quality-escape-briefing | 43.2 | 44.2 | 24.4 | 22.5 | 43.2 | 71.3 | 67.0 | 142.9 | 43.2 | 60.1 | 0.4 | 0 | 4.5 | 96.6 |
| rural-broadband-expansion-proposal | 50.7 | 79.7 | 51.9 | 113.4 | 63.1 | 79.7 | 51.9 | 158.9 | 201.2 | 41.6 | 24.6 | 0 | 2.5 |  |
| s-and-op-exception-review | 44.1 | 43.2 | 24.4 | 22.5 | 44.1 | 43.2 | 24.4 | 22.5 | 450.1 | 60.1 | 35.6 | 0 | 6 | 44.9 |
| satellite-maintenance-readiness-review | 43.9 | 44.1 | 24.4 | 22.5 | 64.8 | 79.8 | 67.0 | 148.5 | 331.8 | 60.1 | 45.5 | 0 | 6 | 24.8 |
| school-safety-preparedness-brief | 43.2 | 136.4 | 51.8 | 114.8 | 43.2 | 246.2 | 51.8 | 158.9 | 43.9 | 44.4 | 0.7 | 0 | 2 |  |
| scope-3-reporting-readiness | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 380.4 | 60.1 | 43.7 | 0 | 6 | 23.7 |
| seed-pitch-for-climate-risk-api | 54.5 | 43.2 | 52.5 | 105.4 | 131.8 | 43.2 | 52.5 | 163.5 | 376.4 | 42.5 | 49.5 | 0 | 2.5 |  |
| special-education-services-plan | 48.0 | 141.1 | 52.1 | 93.8 | 86.8 | 152.9 | 52.1 | 141.8 | 355.1 | 45.1 | 22.5 | 0 | 2.5 |  |
| stem-lab-funding-proposal | 43.2 | 108.3 | 52.5 | 111.0 | 43.2 | 108.3 | 52.5 | 153.2 | 43.4 | 42.5 | 0.1 | 0 | 2 |  |
| strategy-offsite-pre-read | 43.7 | 44.2 | 24.4 | 21.5 | 63.1 | 144.6 | 67.0 | 130.4 | 345.2 | 60.1 | 58.2 | 0 | 5 | 56.7 |
| streaming-churn-winback-strategy | 44.3 | 43.2 | 52.6 | 22.5 | 130.8 | 43.2 | 52.6 | 143.3 | 423.8 | 45.7 | 43.7 | 0 | 5.5 | 88.1 |
| student-mental-health-capacity-review | 43.2 | 44.2 | 24.4 | 22.5 | 43.2 | 92.5 | 67.0 | 152.7 | 43.2 | 60.1 | 0.4 | 0 | 4.5 | 23.6 |
| supplier-risk-heatmap | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 60.1 | 0.3 | 0 | 6 | 25.4 |
| support-deflection-program | 43.7 | 44.1 | 24.4 | 22.5 | 43.7 | 44.1 | 24.4 | 22.5 | 201.2 | 60.1 | 21.9 | 0 | 6 | 22.5 |
| tailings-monitoring-investment-brief | 44.1 | 44.2 | 24.4 | 22.5 | 44.1 | 44.2 | 24.4 | 22.5 | 345.2 | 60.1 | 25.5 | 0 | 6 | 56.7 |
| tax-portal-modernization | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 60.1 | 0.3 | 75.1 | 6 | 19.6 |
| transit-corridor-alternatives | 43.7 | 44.2 | 24.4 | 22.5 | 43.7 | 44.2 | 24.4 | 22.5 | 345.2 | 60.1 | 46.8 | 0 | 6 | 84.0 |
| trial-enrollment-rescue-plan | 43.2 | 44.2 | 24.4 | 22.5 | 43.2 | 162.1 | 67.0 | 147.2 | 43.2 | 60.1 | 0.4 | 0 | 4.5 | 21.1 |
| vaccination-outreach-briefing | 44.1 | 43.2 | 52.6 | 22.5 | 63.2 | 43.2 | 52.6 | 143.2 | 423.8 | 45.7 | 140.4 | 0 | 6 | 26.4 |
| veterinary-staffing-stabilization | 43.7 | 44.1 | 24.4 | 22.5 | 43.7 | 44.1 | 24.4 | 22.5 | 201.2 | 60.1 | 21.9 | 0 | 6 | 131.6 |
| video-demo-sales-narrative | 43.2 | 44.1 | 24.4 | 22.5 | 43.2 | 105.4 | 67.0 | 152.6 | 43.2 | 60.1 | 0.3 | 0 | 5 | 19.6 |
| visual-brand-system-sampler | 43.7 | 43.2 | 52.6 | 21.5 | 63.2 | 43.2 | 52.6 | 142.8 | 423.8 | 45.7 | 145.5 | 0 | 6 | 26.4 |
| water-stewardship-grower-brief | 44.1 | 44.2 | 24.4 | 22.4 | 44.1 | 44.2 | 24.4 | 22.4 | 345.2 | 60.1 | 37.1 | 0 | 6 | 29.3 |
| water-utility-capital-plan | 43.2 | 44.1 | 24.4 | 21.5 | 43.2 | 44.1 | 24.4 | 21.5 | 43.2 | 60.1 | 0.3 | 0 | 4 | 27.3 |
| wildfire-evacuation-preparedness | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 409.7 | 60.1 | 37.7 | 0 | 6 | 66.7 |
| workforce-pathway-partnership | 43.7 | 43.2 | 24.4 | 22.5 | 43.7 | 43.2 | 24.4 | 22.5 | 409.7 | 60.1 | 37.7 | 0 | 5.5 | 41.4 |
| workforce-reskilling-initiative | 44.1 | 43.2 | 24.4 | 21.5 | 63.2 | 43.2 | 67.0 | 135.9 | 450.1 | 60.1 | 35.6 | 0 | 6 | 86.7 |
| workplace-occupancy-reset | 43.9 | 44.2 | 24.4 | 22.4 | 64.8 | 107.8 | 67.0 | 136.6 | 331.8 | 60.1 | 40.0 | 0 | 6 | 25.1 |
| **ex-gallery: median (range)** | 43.7 (43.2-89.7) | 44.1 (40.1-146.3) | 24.4 (24.4-53.9) | 22.5 (21.5-119.8) | 43.7 (43.2-177.8) | 44.1 (40.1-246.2) | 46.6 (24.4-67.0) | 102.0 (21.5-173.5) | 229.8 (43.2-450.1) | 60.1 (36.1-73.6) | 23.0 (0.1-160.2) | 0 (0-75.1) | 6 (2-6) | 26.4 (19.6-133.1) |

### ex-technical (59 decks)

| deck | left | right | top | bottom | main left | main right | main top | main bottom | title x | title y | title x sd | title y sd | left edges/slide | gutter |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| asset-source-forms | 43.7 | 412.6 | 52.6 | 197.8 | 43.7 | 412.6 | 52.6 | 197.8 | 43.7 | 45.7 | 0.4 | 0 | 2 |  |
| bands-and-bullet | 43.2 | 56.4 | 52.6 | 52.6 | 43.2 | 56.4 | 52.6 | 52.6 | 43.2 | 45.7 | 0 | 0 | 10.5 | 63.6 |
| block-composition | 43.2 | 116.6 | 52.6 | 74.8 | 43.2 | 523.3 | 52.6 | 103.7 | 43.2 | 45.7 |  |  | 9 |  |
| catalog-overrides | 43.2 | 135.1 | 52.6 | 178.6 | 43.2 | 135.1 | 52.6 | 185.7 | 43.2 | 45.7 | 0.5 | 0 | 1 |  |
| chart-colors | 43.2 | 154.2 | 52.6 | 52.6 | 43.2 | 154.2 | 52.6 | 52.6 | 43.2 | 45.7 | 0.4 | 0.2 | 6 |  |
| chart-data-sources | 43.2 | 182.5 | 52.6 | 52.6 | 43.2 | 182.5 | 52.6 | 52.6 | 43.2 | 45.7 |  |  | 6 |  |
| chart-highlight | 43.2 | 58.2 | 52.6 | 56.9 | 43.2 | 58.2 | 52.6 | 56.9 | 43.2 | 45.7 | 0 | 0 | 7 |  |
| chart-point-overlays | 43.2 | 131.1 | 51.6 | 82.9 | 43.2 | 131.1 | 51.6 | 82.9 | 43.2 | 46.1 | 0 | 0 | 4 |  |
| chart-type-sampler | 43.2 | 53.4 | 52.6 | 140.8 | 43.2 | 53.4 | 52.6 | 140.8 | 43.2 | 45.7 | 0 | 0 | 13 |  |
| color-variants | 43.2 | 74.4 | 52.6 | 151.7 | 43.2 | 565.5 | 52.6 | 446.9 | 43.7 | 45.7 | 0.3 | 0 | 8 |  |
| columns | 43.2 | 73.2 | 52.6 | 142.2 | 43.2 | 73.2 | 52.6 | 142.2 | 43.2 | 45.7 | 0 | 0 | 2.5 | 18.0 |
| computed-metrics | 43.7 | 190.0 | 52.6 | 96.2 | 43.7 | 190.0 | 52.6 | 96.2 | 43.7 | 45.7 | 0.4 | 0 | 5 |  |
| content-payload-matrix | 43.2 | 222.2 | 52.6 | 168.3 | 43.2 | 667.0 | 52.6 | 446.9 | 43.2 | 45.7 | 0.3 | 0 | 2 |  |
| data-sources | 43.2 | 70.9 | 52.6 | 52.6 | 43.2 | 440.4 | 52.6 | 446.9 | 43.2 | 45.7 | 0.5 | 0 | 7 |  |
| design-backgrounds | 43.2 | 44.1 | 52.6 | 22.5 | 43.2 | 254.6 | 52.6 | 169.7 | 43.2 | 45.7 | 0 | 0 | 1 |  |
| diagrams | 43.2 | 92.8 | 52.6 | 140.4 | 43.2 | 341.7 | 52.6 | 446.9 | 43.7 | 45.7 | 0.3 | 0 | 8 | 21.8 |
| document-id | 43.2 | 90.1 | 140.0 | 179.4 | 43.2 | 90.1 | 140.0 | 179.4 | 43.2 | 131.7 | 0 | 86.0 | 1 |  |
| dot-diagrams | 43.2 | 87.0 | 52.6 | 179.9 | 43.2 | 277.3 | 52.6 | 446.9 | 43.7 | 45.7 | 0.4 | 0 | 7 | 24.4 |
| duration-timeline | 43.2 | 62.7 | 51.6 | 86.8 | 43.2 | 62.7 | 51.6 | 86.8 | 43.2 | 46.1 |  |  | 12 |  |
| dynamic-composition | 43.2 | 80.8 | 52.6 | 133.7 | 43.2 | 133.1 | 52.6 | 133.7 | 43.2 | 45.7 | 0 | 0 | 2 | 45.3 |
| embed | 43.2 | 328.2 | 52.6 | 176.8 | 43.2 | 328.2 | 52.6 | 176.8 | 43.2 | 45.7 | 0.2 | 0 | 2 |  |
| explicit-chart-reference-lines | 43.2 | 111.0 | 51.6 | 53.0 | 43.2 | 111.0 | 51.6 | 53.0 | 43.2 | 46.1 | 0 | 0 | 10 |  |
| full-feature-tour | 43.2 | 44.2 | 52.6 | 22.4 | 43.2 | 540.0 | 52.6 | 319.9 | 43.2 | 45.7 | 0.3 | 0 | 3 | 41.8 |
| gauges | 43.2 | 247.0 | 52.6 | 120.7 | 43.2 | 378.3 | 52.6 | 166.1 | 43.2 | 45.7 | 0 | 0 | 5 |  |
| grid-spans | 43.2 | 268.7 | 52.6 | 82.9 | 43.5 | 268.7 | 52.6 | 156.6 | 43.5 | 45.7 | 0.2 | 0 | 3.5 | 18.0 |
| header-footer-logo-set | 43.2 | 191.8 | 38.5 | 106.9 | 43.2 | 271.1 | 59.8 | 160.1 | 43.2 | 52.9 | 0 | 7.2 | 3 |  |
| icons-and-arrangements | 43.2 | 127.8 | 52.6 | 127.2 | 43.2 | 127.8 | 52.6 | 127.2 | 43.2 | 45.7 | 147.9 | 81.3 | 4.5 | 18.0 |
| image-callouts | 43.2 | 180.6 | 51.6 | 118.4 | 43.2 | 180.6 | 51.6 | 118.4 | 43.2 | 46.1 |  |  | 4 | 123.4 |
| inverted-pyramids | 43.2 | 57.8 | 52.6 | 65.7 | 43.2 | 57.8 | 52.6 | 65.7 | 43.2 | 45.7 | 0 | 0 | 2 |  |
| item-ids | 43.2 | 228.6 | 52.6 | 147.9 | 43.5 | 423.3 | 52.6 | 308.3 | 44.0 | 45.7 | 0.2 | 0 | 3.5 |  |
| language-and-writing | 43.2 | 209.1 | 52.6 | 168.2 | 43.2 | 209.1 | 246.9 | 168.2 | 43.2 | 45.7 |  |  | 1 |  |
| layout-sampler | 43.2 | 44.2 | 52.6 | 22.4 | 43.2 | 99.9 | 52.6 | 150.8 | 43.2 | 45.7 | 167.1 | 80.7 | 4 | 18.0 |
| localized-chart-references | 43.2 | 104.6 | 51.5 | 53.3 | 43.2 | 104.6 | 51.5 | 53.3 | 43.2 | 44.5 | 0 | 0.1 | 13 |  |
| localized-timeline | 43.2 | 84.1 | 52.6 | 103.9 | 43.2 | 84.1 | 52.6 | 144.1 | 43.2 | 45.7 |  |  | 8 | 62.2 |
| media-and-follow-up | 43.2 | 176.6 | 52.6 | 101.2 | 43.2 | 374.2 | 52.6 | 303.2 | 43.2 | 45.7 | 0 | 0 | 1 |  |
| metadata-array-forms | 43.2 | 176.5 | 52.6 | 185.7 | 43.2 | 176.5 | 52.6 | 185.7 | 44.1 | 45.7 |  |  | 1 |  |
| metrics-quotes-timeline | 43.2 | 185.3 | 52.6 | 91.6 | 43.2 | 185.3 | 52.6 | 150.4 | 43.2 | 45.7 | 0 | 0 | 5 | 72.4 |
| minimal | 43.2 | 489.2 | 52.6 | 168.2 | 43.2 | 489.2 | 52.6 | 168.2 | 43.2 | 45.7 | 0.5 | 91.2 | 1 |  |
| narrative-beats | 43.2 | 138.4 | 52.6 | 177.3 | 43.2 | 138.4 | 52.6 | 177.3 | 43.5 | 45.7 | 0.2 | 0 | 1 |  |
| plantuml-diagrams | 43.2 | 118.3 | 51.9 | 121.3 | 43.2 | 177.4 | 51.9 | 447.6 | 43.2 | 40.4 | 0.3 | 0 | 8 | 82.2 |
| promoted-region-grid | 43.2 | 184.6 | 52.6 | 100.5 | 43.2 | 184.6 | 52.6 | 117.5 | 43.2 | 45.7 | 0 | 0 | 6 |  |
| rich-text-runs | 43.2 | 415.0 | 52.6 | 183.9 | 43.2 | 566.9 | 52.6 | 185.7 | 43.2 | 45.7 | 0.2 | 0 | 2 |  |
| root-content | 43.2 | 395.6 | 52.6 | 185.7 | 43.2 | 395.6 | 52.6 | 185.7 | 43.2 | 45.7 | 0 | 81.1 | 1 |  |
| rows-chart | 43.2 | 266.4 | 52.6 | 98.3 | 43.2 | 266.4 | 52.6 | 98.3 | 43.2 | 45.7 | 0 | 0 | 4 |  |
| shape-effects | 43.2 | 188.2 | 52.6 | 115.2 | 43.2 | 495.9 | 52.6 | 446.9 | 43.2 | 45.7 | 0 | 0 | 5 | 69.0 |
| shape-overlays-rtl | 43.2 | 35.4 | 52.6 | 68.0 | 43.2 | 718.9 | 52.6 | 446.9 | 43.2 | 45.7 |  |  | 4 | 18.0 |
| shape-overlays | 43.2 | 157.9 | 52.6 | 86.2 | 43.2 | 157.9 | 52.6 | 132.1 | 43.2 | 45.7 | 145.5 | 0 | 3.5 | 66.0 |
| shapes | 43.2 | 153.1 | 52.6 | 112.0 | 43.2 | 536.5 | 52.6 | 446.9 | 43.2 | 45.7 | 0.2 | 0 | 4.5 | 18.0 |
| singleton-combo-reference-lines | 43.2 | 53.0 | 50.9 | 53.0 | 43.2 | 53.0 | 50.9 | 53.0 | 43.2 | 45.9 |  |  | 7 |  |
| slide-design-overrides | 43.2 | 248.2 | 52.6 | 148.3 | 43.2 | 399.5 | 52.6 | 200.8 | 43.2 | 45.7 | 104.6 | 75.0 | 2 | 40.4 |
| slide-links | 43.2 | 415.9 | 52.6 | 176.0 | 43.2 | 415.9 | 52.6 | 176.0 | 43.2 | 45.7 | 0.4 | 74.8 | 2 |  |
| slide-sections | 43.2 | 157.9 | 52.6 | 154.2 | 43.2 | 157.9 | 52.6 | 154.2 | 43.2 | 45.7 | 0 | 0 | 1 |  |
| table-and-code | 43.2 | 86.9 | 52.6 | 158.0 | 43.2 | 86.9 | 52.6 | 158.0 | 43.2 | 45.7 | 0 | 0 | 7 |  |
| table-cell-types | 43.2 | 141.9 | 52.6 | 176.0 | 43.2 | 141.9 | 52.6 | 176.0 | 43.2 | 45.7 | 0.2 | 0 | 6 |  |
| table-color-scale | 43.2 | 50.7 | 52.6 | 238.3 | 43.2 | 50.7 | 52.6 | 238.3 | 43.2 | 45.7 | 0.3 | 0 | 4 | 118.6 |
| trees-and-sets | 43.2 | 255.4 | 52.6 | 22.4 | 43.2 | 255.4 | 52.6 | 22.4 | 43.2 | 45.7 | 0.2 | 0 | 5 | 65.9 |
| typed-columns | 43.2 | 172.8 | 52.6 | 52.6 | 43.2 | 172.8 | 52.6 | 52.6 | 43.2 | 45.7 | 0 | 0 | 6 |  |
| variable-limits | 43.2 | 464.1 | 140.0 | 181.2 | 43.2 | 464.1 | 140.0 | 181.2 | 43.7 | 131.7 | 0.4 | 86.0 | 1 |  |
| variable-translations | 43.2 | 624.5 | 52.6 | 256.5 | 43.2 | 624.5 | 52.6 | 256.5 | 43.4 | 45.7 | 0.1 | 0 | 1 |  |
| **ex-technical: median (range)** | 43.2 (43.2-43.7) | 153.1 (35.4-624.5) | 52.6 (38.5-140.0) | 118.4 (22.4-256.5) | 43.2 (43.2-43.7) | 185.3 (50.7-718.9) | 52.6 (50.9-246.9) | 166.1 (22.4-447.6) | 43.2 (43.2-44.1) | 45.7 (40.4-131.7) | 0.2 (0-167.1) | 0 (0-91.2) | 4 (1-13) | 43.5 (18.0-123.4) |

### ex-markdown (3 decks)

| deck | left | right | top | bottom | main left | main right | main top | main bottom | title x | title y | title x sd | title y sd | left edges/slide | gutter |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| diagrams | 43.2 | 85.4 | 52.6 | 156.9 | 43.2 | 85.4 | 52.6 | 156.9 | 43.2 | 45.7 | 0.2 | 0 | 5 | 65.2 |
| outline | 43.2 | 501.6 | 227.3 | 214.0 | 43.2 | 501.6 | 227.3 | 214.0 | 43.2 | 217.7 |  |  | 1 |  |
| quarterly-review | 43.2 | 114.6 | 52.6 | 137.1 | 43.2 | 125.2 | 52.6 | 150.0 | 43.7 | 45.7 | 0.4 | 0 | 2 | 57.4 |
| **ex-markdown: median (range)** | 43.2 (43.2-43.2) | 114.6 (85.4-501.6) | 52.6 (52.6-227.3) | 156.9 (137.1-214.0) | 43.2 (43.2-43.2) | 125.2 (85.4-501.6) | 52.6 (52.6-227.3) | 156.9 (150.0-214.0) | 43.2 (43.2-43.7) | 45.7 (45.7-217.7) | 0.3 (0.2-0.4) | 0 (0-0) | 2 (1-5) | 61.3 (57.4-65.2) |

### layouts (38 decks)

| deck | left | right | top | bottom | main left | main right | main top | main bottom | title x | title y | title x sd | title y sd | left edges/slide | gutter |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| agenda | 43.2 | 267.4 | 52.6 | 22.4 | 43.2 | 267.4 | 52.6 | 154.8 | 43.2 | 45.7 |  |  | 2 |  |
| chart-beside | 43.7 | 45.7 | 52.6 | 22.4 | 43.7 | 45.7 | 52.6 | 140.2 | 43.7 | 45.7 |  |  | 11 |  |
| chart | 43.2 | 142.1 | 52.6 | 22.4 | 43.2 | 229.6 | 52.6 | 46.0 | 43.2 | 45.7 |  |  | 10 | 117.7 |
| chevrons | 43.2 | 214.1 | 52.6 | 22.4 | 43.2 | 214.1 | 52.6 | 22.4 | 43.2 | 45.7 |  |  | 5 |  |
| closing | 43.2 | 124.4 | 377.3 | 22.4 | 43.2 | 124.4 | 377.3 | 54.9 | 44.1 | 367.8 |  |  | 1 |  |
| code | 43.2 | 64.0 | 52.6 | 22.4 | 43.2 | 64.0 | 52.6 | 152.9 | 43.2 | 45.7 |  |  | 3 | 18.0 |
| comparison | 43.2 | 93.1 | 52.6 | 22.4 | 43.2 | 93.1 | 52.6 | 62.5 | 43.2 | 45.7 |  |  | 3 | 48.7 |
| cover | 43.7 | 490.1 | 328.3 | 22.4 | 43.7 | 490.1 | 328.3 | 22.4 | 44.1 | 318.7 |  |  | 1 |  |
| cycle | 43.2 | 124.9 | 107.7 | 22.4 | 43.2 | 124.9 | 107.7 | 22.4 | 43.2 | 223.3 |  |  | 5 |  |
| dashboard | 43.2 | 55.1 | 52.6 | 22.4 | 43.2 | 55.1 | 52.6 | 22.4 | 43.2 | 45.7 |  |  | 26 |  |
| faq | 43.2 | 56.3 | 52.6 | 22.4 | 43.2 | 56.3 | 52.6 | 53.0 | 44.2 | 45.7 |  |  | 2 |  |
| gallery | 43.2 | 369.3 | 52.6 | 22.4 | 43.2 | 369.3 | 52.6 | 22.4 | 43.2 | 45.7 |  |  | 1 | 17.0 |
| hero | 43.2 | 401.9 | 52.6 | 22.4 | 43.2 | 401.9 | 52.6 | 170.2 | 43.2 | 45.7 |  |  | 1 |  |
| hierarchy | 43.2 | 120.6 | 52.6 | 22.4 | 43.2 | 120.6 | 52.6 | 66.4 | 43.2 | 45.7 |  |  | 6 | 65.9 |
| image-beside | 43.2 | 80.3 | 52.6 | 22.4 | 43.2 | 80.3 | 52.6 | 159.9 | 43.2 | 45.7 |  |  | 2 |  |
| image | 43.2 | 414.6 | 52.6 | 22.4 | 43.2 | 414.6 | 52.6 | 22.4 | 43.2 | 45.7 |  |  | 1 |  |
| inverted-pyramid | 43.2 | 86.9 | 52.6 | 22.4 | 43.2 | 86.9 | 52.6 | 68.4 | 43.2 | 45.7 |  |  | 2 |  |
| list | 43.2 | 81.7 | 52.6 | 22.4 | 43.2 | 81.7 | 52.6 | 182.3 | 43.2 | 45.7 |  |  | 3 | 22.0 |
| logos | 43.2 | 523.5 | 52.6 | 22.4 | 43.2 | 523.5 | 52.6 | 22.4 | 43.2 | 45.7 |  |  | 1 | 17.0 |
| matrix | 43.2 | 76.1 | 137.7 | 22.4 | 43.2 | 76.1 | 137.7 | 132.0 | 445.0 | 131.6 |  |  | 3 | 18.0 |
| metrics | 43.7 | 58.1 | 52.6 | 22.4 | 62.4 | 58.1 | 52.6 | 58.6 | 192.6 | 45.7 |  |  | 12 | 139.2 |
| org-chart | 43.2 | 217.8 | 52.6 | 22.4 | 43.2 | 217.8 | 52.6 | 103.2 | 43.2 | 45.7 |  |  | 4 | 66.4 |
| pillars | 43.7 | 75.7 | 52.6 | 22.4 | 43.7 | 75.7 | 52.6 | 142.5 | 43.7 | 45.7 |  |  | 4 | 18.0 |
| process | 43.2 | 62.7 | 52.6 | 22.4 | 43.2 | 62.7 | 52.6 | 110.3 | 43.7 | 45.7 |  |  | 3 | 48.6 |
| pyramid | 43.7 | 355.3 | 52.6 | 22.4 | 44.2 | 355.3 | 52.6 | 71.7 | 44.2 | 45.7 |  |  | 5 |  |
| quote | 43.7 | 269.3 | 147.0 | 22.4 | 56.7 | 344.1 | 231.1 | 189.1 | 44.1 | 140.2 |  |  | 2 |  |
| scorecard | 43.7 | 62.1 | 52.6 | 22.4 | 43.7 | 62.1 | 52.6 | 22.4 | 790.2 | 286.4 |  |  | 5 | 18.0 |
| section | 43.2 | 488.4 | 386.3 | 22.4 | 43.2 | 488.4 | 386.3 | 22.4 | 43.6 | 376.8 |  |  | 1 |  |
| statement | 43.2 | 121.4 | 227.6 | 22.4 | 43.2 | 121.4 | 227.6 | 204.6 | 43.2 | 218.1 |  |  | 1 |  |
| table-beside | 43.7 | 49.2 | 52.6 | 22.4 | 43.7 | 49.2 | 52.6 | 168.5 | 43.7 | 45.7 |  |  | 7 |  |
| table | 43.2 | 50.7 | 52.6 | 22.4 | 43.2 | 50.7 | 52.6 | 136.1 | 43.2 | 45.7 |  |  | 8 |  |
| team | 43.2 | 58.5 | 52.6 | 22.4 | 43.2 | 58.5 | 52.6 | 148.6 | 43.2 | 45.7 |  |  | 4 | 18.0 |
| text | 43.2 | 51.3 | 52.6 | 22.4 | 43.2 | 51.3 | 52.6 | 156.2 | 43.2 | 45.7 |  |  | 3 | 15.4 |
| three-column | 43.2 | 58.1 | 52.6 | 22.4 | 43.2 | 58.1 | 52.6 | 136.5 | 43.2 | 45.7 |  |  | 4 | 18.0 |
| timeline | 43.2 | 71.4 | 52.6 | 22.4 | 43.2 | 71.4 | 52.6 | 45.9 | 43.2 | 45.7 |  |  | 7 |  |
| two-column | 43.2 | 87.9 | 52.6 | 22.4 | 43.2 | 87.9 | 52.6 | 171.7 | 43.2 | 45.7 |  |  | 3 | 18.0 |
| venn | 43.7 | 313.6 | 52.6 | 22.4 | 43.7 | 313.6 | 52.6 | 22.4 | 43.7 | 45.7 |  |  | 4 |  |
| vertical-process | 43.2 | 223.1 | 85.9 | 22.4 | 43.2 | 223.1 | 85.9 | 22.4 | 583.3 | 79.8 |  |  | 3 |  |
| **layouts: median (range)** | 43.2 (43.2-43.7) | 90.5 (45.7-523.5) | 52.6 (52.6-386.3) | 22.4 (22.4-22.4) | 43.2 (43.2-62.4) | 90.5 (45.7-523.5) | 52.6 (52.6-386.3) | 70.1 (22.4-204.6) | 43.2 (43.2-790.2) | 45.7 (45.7-376.8) |  |  | 3 (1-26) | 18.0 (15.4-139.2) |

### starter (1 decks)

| deck | left | right | top | bottom | main left | main right | main top | main bottom | title x | title y | title x sd | title y sd | left edges/slide | gutter |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| starter | 43.2 | 426.1 | 248.7 | 235.1 | 43.2 | 426.1 | 248.7 | 235.1 | 43.2 | 239.1 |  |  | 1 |  |
| **starter: median (range)** | 43.2 (43.2-43.2) | 426.1 (426.1-426.1) | 248.7 (248.7-248.7) | 235.1 (235.1-235.1) | 43.2 (43.2-43.2) | 426.1 (426.1-426.1) | 248.7 (248.7-248.7) | 235.1 (235.1-235.1) | 43.2 (43.2-43.2) | 239.1 (239.1-239.1) |  |  | 1 (1-1) |  |

## Color

### ex-gallery (101 decks)

| deck | text colors | text col./slide | shape colors | raster colors | raster col./slide | bg share | contrast med | body contrast | contrast p10 | contrast min | below WCAG | dark share | dark/light switches |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| advising-retention-review | 4 | 2 | 5 | 5 | 3 | 0.558 | 16.9 | 16.9 | 9.92 | 6.53 | 0 | 0 | 0 |
| airline-disruption-recovery-review | 4 | 2 | 6 | 3 | 2 | 0.912 | 16.9 | 9.79 | 9.79 | 2.28 | 0.018 | 0 | 0 |
| alumni-giving-campaign | 5 | 3 | 7 | 5 | 4 | 0.702 | 16.9 | 9.91 | 9.68 | 5.12 | 0 | 0 | 0 |
| ambulatory-access-recovery-plan | 3 | 1.5 | 4 | 4 | 2.5 | 0.67 | 18.4 | 18.4 | 6.44 | 6.15 | 0 | 0 | 0 |
| apprenticeship-partnership-deck | 5 | 3 | 4 | 4 | 2 | 0.918 | 17.7 | 10.3 | 10.3 | 5.76 | 0 | 0 | 0 |
| arabic-digital-services-brief | 7 | 3 | 5 | 4 | 3 | 0.694 | 16.9 | 9.97 | 9.8 | 3.42 | 0.007 | 0 | 0 |
| athletics-budget-review | 7 | 3 | 7 | 4 | 2 | 0.876 | 16.9 | 9.79 | 6.84 | 1.68 | 0.021 | 0 | 0 |
| battery-line-supplier-readiness | 7 | 3 | 8 | 4 | 2 | 0.919 | 16.9 | 10.3 | 7.24 | 1.68 | 0.017 | 0 | 0 |
| boutique-hotel-revenue-recovery | 7 | 3 | 9 | 4 | 2.5 | 0.873 | 16.9 | 10.3 | 7.3 | 1.49 | 0.017 | 0 | 0 |
| branch-modernization-investment-case | 4 | 2 | 4 | 4 | 2.5 | 0.938 | 20.8 | 20.8 | 6.95 | 6.76 | 0 | 0 | 0 |
| brazil-climate-adaptation-brief | 5 | 3 | 4 | 4 | 2.5 | 0.881 | 17.7 | 10.3 | 10.3 | 6.85 | 0 | 0 | 0 |
| broadband-public-hearing-deck | 7 | 3 | 8 | 5 | 2 | 0.552 | 16.9 | 10.3 | 7.58 | 4.61 | 0 | 0 | 0 |
| campus-energy-action-brief | 5 | 3 | 4 | 4 | 2 | 0.887 | 17.7 | 10.3 | 10.3 | 6.63 | 0 | 0 | 0 |
| claims-triage-operating-model | 2 | 2 | 5 | 3 | 2 | 0.95 | 21.0 | 21.0 | 9.16 | 6.84 | 0 | 1 | 0 |
| cold-chain-waste-reduction-review | 5 | 3 | 5 | 5 | 2.5 | 0.887 | 16.9 | 9.79 | 7.08 | 6.66 | 0 | 0 | 0 |
| compliance-readiness-review | 6 | 3 | 10 | 7 | 3 | 0.543 | 16.9 | 16.9 | 6.53 | 2.28 | 0.018 | 0.11 | 2 |
| construction-safety-stand-down | 5 | 2 | 9 | 5 | 3 | 0.829 | 17.1 | 17.1 | 8.42 | 7.08 | 0 | 1 | 0 |
| consulting-margin-recovery-plan | 5 | 3 | 5 | 6 | 4 | 0.702 | 16.9 | 9.91 | 7.41 | 5.11 | 0 | 0 | 0 |
| contract-cycle-time-brief | 5 | 3 | 6 | 3 | 3 | 0.938 | 17.7 | 10.3 | 7.39 | 6.85 | 0 | 0 | 0 |
| court-backlog-reduction-plan | 5 | 2 | 7 | 7 | 3.5 | 0.887 | 17.9 | 17.9 | 8.25 | 5.16 | 0 | 1 | 0 |
| curriculum-approval-brief | 6 | 2.5 | 8 | 4 | 2 | 0.893 | 16.9 | 9.79 | 9.79 | 4.68 | 0 | 0 | 0 |
| customer-qbr-renewal-deck | 5 | 3 | 5 | 5 | 2.5 | 0.887 | 16.9 | 9.79 | 7.01 | 6.66 | 0 | 0 | 0 |
| data-incident-postmortem | 5 | 3 | 5 | 0 | 0 | 0.575 | 15.2 | 15.2 | 7.49 | 5.9 | 0 | 0 | 0 |
| data-platform-migration-plan | 5 | 3 | 7 | 3 | 2 | 0.564 | 16.9 | 10.2 | 7.36 | 4.55 | 0 | 0 | 0 |
| data-story-academy-corporate-programs | 6 | 3 | 3 | 0 | 0 | 0.597 | 12.2 | 7.05 | 3.8 | 3.28 | 0.067 | 0.25 | 6 |
| data-storytelling-atlas | 7 | 3 | 8 | 4 | 2 | 0.873 | 16.9 | 9.79 | 6.91 | 1.49 | 0.015 | 0 | 0 |
| defect-escape-reduction-review | 4 | 2 | 6 | 3 | 2.5 | 0.923 | 16.9 | 16.9 | 9.79 | 6.66 | 0 | 0 | 0 |
| demand-generation-campaign-brief | 7 | 3 | 10 | 5 | 2.5 | 0.865 | 16.9 | 9.79 | 6.91 | 1.49 | 0.017 | 0 | 0 |
| developer-conference-talk | 4 | 2 | 5 | 4 | 2 | 0.886 | 16.9 | 16.9 | 9.79 | 6.66 | 0 | 0 | 0 |
| digital-services-modernization | 3 | 1.5 | 4 | 2 | 2 | 0.956 | 20.8 | 20.8 | 7.17 | 6.95 | 0 | 0 | 0 |
| district-literacy-acceleration-plan | 5 | 2 | 6 | 2 | 2 | 0.961 | 21.0 | 21.0 | 9.16 | 6.86 | 0 | 1 | 0 |
| drive-thru-throughput-playbook | 5 | 3 | 8 | 3 | 2.5 | 0.564 | 16.9 | 16.9 | 7.36 | 6.53 | 0 | 0 | 0 |
| employee-town-hall-run-of-show | 5 | 2 | 4 | 2 | 2 | 0.95 | 20.8 | 20.8 | 6.95 | 4.59 | 0 | 0 | 0 |
| engineering-capacity-planning | 7 | 3 | 7 | 6 | 2.5 | 0.731 | 16.9 | 10.3 | 7.24 | 1.68 | 0.014 | 0 | 0 |
| enterprise-account-expansion-plan | 4 | 2 | 6 | 6 | 3 | 0.899 | 17.9 | 17.9 | 10.5 | 7.61 | 0 | 1 | 0 |
| executive-workshop-facilitation | 5 | 3 | 5 | 4 | 2.5 | 0.648 | 16.9 | 16.9 | 7.34 | 6.53 | 0 | 0 | 0 |
| fan-experience-operations-brief | 6 | 2 | 6 | 2 | 2 | 0.641 | 17.7 | 10.2 | 10.2 | 4.69 | 0 | 0 | 0 |
| field-enablement-certification | 5 | 3 | 4 | 0 | 0 | 0.256 | 16.9 | 16.9 | 7.34 | 6.46 | 0 | 0 | 0 |
| food-bank-distribution-capacity-plan | 3 | 1 | 5 | 4 | 2.5 | 0.937 | 21.0 | 21.0 | 17.0 | 4.68 | 0 | 1 | 0 |
| fy27-budget-tradeoff-deck | 3 | 1.5 | 4 | 4 | 2.5 | 0.639 | 18.1 | 18.1 | 8.92 | 6.04 | 0 | 0 | 0 |
| german-works-council-update | 7 | 3 | 5 | 0 | 0 | 0.256 | 16.9 | 16.9 | 7.34 | 4.48 | 0.008 | 0 | 0 |
| grant-equity-review | 2 | 1.5 | 6 | 2 | 2 | 0.964 | 21.0 | 21.0 | 9.16 | 8.63 | 0 | 1 | 0 |
| grid-resilience-capital-plan | 5 | 3 | 5 | 5 | 2.5 | 0.878 | 17.7 | 10.3 | 10.3 | 6.85 | 0 | 0 | 0 |
| housing-zoning-council-brief | 4 | 2 | 6 | 3 | 2 | 0.92 | 16.9 | 9.79 | 9.79 | 2.28 | 0.018 | 0 | 0 |
| identity-incident-executive-brief | 4 | 2 | 7 | 7 | 4 | 0.647 | 10.5 | 10.5 | 10.5 | 4.84 | 0 | 1 | 0 |
| india-rural-payments-pilot | 3 | 2 | 2 | 3 | 2 | 0.954 | 20.8 | 20.8 | 7.41 | 4.62 | 0 | 0 | 0 |
| investor-relations-update | 5 | 2 | 8 | 5 | 3 | 0.849 | 17.3 | 17.1 | 8.34 | 4.53 | 0 | 1 | 0 |
| japan-market-entry-readout | 4 | 2 | 4 | 2 | 2 | 0.708 | 18.8 | 18.8 | 6.82 | 1.55 | 0.013 | 0 | 0 |
| kiosk-orientation-deck | 5 | 3 | 6 | 4 | 2 | 0.93 | 16.9 | 9.79 | 7.03 | 4.74 | 0 | 0 | 0 |
| library-modernization-roadmap | 4 | 2 | 8 | 5 | 3 | 0.544 | 10.5 | 17.1 | 8.17 | 4.63 | 0 | 1 | 0 |
| managed-detection-market-update | 5 | 2 | 4 | 4 | 2.5 | 0.706 | 18.9 | 18.9 | 6.31 | 4.82 | 0 | 0 | 0 |
| manager-training-deck | 7 | 3 | 7 | 5 | 2 | 0.882 | 16.9 | 10.3 | 7.24 | 1.68 | 0.014 | 0 | 0 |
| mixed-use-leasing-pipeline-review | 4 | 2 | 8 | 4 | 3 | 0.556 | 10.5 | 17.1 | 8.34 | 1.68 | 0.001 | 1 | 0 |
| model-governance-review | 7 | 3 | 8 | 6 | 3.5 | 0.696 | 16.6 | 9.91 | 7.1 | 4.52 | 0 | 0 | 0 |
| monthly-board-update | 3 | 1.5 | 4 | 4 | 2.5 | 0.688 | 19.4 | 19.4 | 6.79 | 6.48 | 0 | 0 | 0 |
| onboarding-experience-redesign | 2 | 1.5 | 4 | 4 | 2.5 | 0.948 | 20.8 | 20.8 | 7.41 | 6.95 | 0 | 0 | 0 |
| online-program-launch-plan | 5 | 3 | 5 | 0 | 0 | 0.243 | 15.8 | 9.37 | 8.94 | 5.97 | 0 | 0 | 0 |
| parks-master-plan-workshop | 5 | 3 | 5 | 5 | 2.5 | 0.917 | 16.9 | 16.9 | 7.03 | 5.18 | 0 | 0 | 0 |
| partner-ecosystem-launch-kit | 3 | 1.5 | 6 | 3 | 2 | 0.943 | 21.0 | 21.0 | 9.24 | 8.63 | 0 | 1 | 0 |
| photo-essay-portfolio | 5 | 2 | 8 | 5 | 3 | 0.887 | 17.1 | 17.1 | 8.34 | 7.08 | 0 | 1 | 0 |
| police-training-program-update | 5 | 3 | 5 | 5 | 2.5 | 0.881 | 16.9 | 9.79 | 7.08 | 4.8 | 0 | 0 | 0 |
| policy-briefing-for-advisors | 5 | 3 | 9 | 4 | 3 | 0.552 | 16.9 | 10.2 | 9.79 | 4.74 | 0 | 0 | 0 |
| port-dwell-time-improvement-plan | 4 | 2 | 9 | 3 | 3 | 0.546 | 16.9 | 10.0 | 9.79 | 4.58 | 0 | 0 | 0 |
| pricing-and-packaging-decision | 6 | 2.5 | 9 | 5 | 2 | 0.591 | 17.7 | 10.2 | 10.2 | 4.68 | 0 | 0 | 0 |
| product-launch-narrative | 7 | 3 | 9 | 6 | 4 | 0.691 | 16.7 | 9.91 | 7.1 | 4.52 | 0 | 0 | 0 |
| product-roadmap-decision-review | 5 | 3 | 6 | 5 | 3 | 0.922 | 16.9 | 16.9 | 6.94 | 1.47 | 0.002 | 0 | 0 |
| recycling-participation-campaign | 7 | 3 | 7 | 4 | 2 | 0.873 | 16.9 | 10.3 | 7.24 | 1.68 | 0.017 | 0 | 0 |
| regulatory-risk-brief | 5 | 3 | 4 | 3 | 2 | 0.655 | 16.9 | 16.9 | 10.3 | 6.53 | 0 | 0 | 0 |
| renewal-save-plan | 4 | 2 | 7 | 2 | 2 | 0.897 | 16.9 | 16.9 | 9.79 | 6.66 | 0 | 0 | 0 |
| research-findings-report | 5 | 2 | 11 | 5 | 3 | 0.859 | 17.1 | 17.1 | 8.42 | 7.75 | 0 | 1 | 0 |
| research-grant-pitch | 5 | 3 | 6 | 5 | 2.5 | 0.565 | 17.7 | 17.7 | 7.58 | 6.85 | 0 | 0 | 0 |
| retail-launch-readiness-deck | 4 | 3 | 7 | 7 | 2 | 0.653 | 16.9 | 16.9 | 10.3 | 4.68 | 0 | 0 | 0 |
| revenue-forecast-inspection | 7 | 3 | 7 | 7 | 3.5 | 0.671 | 16.9 | 16.9 | 7.03 | 4.52 | 0 | 0 | 0 |
| robotics-quality-escape-briefing | 5 | 3 | 5 | 4 | 2.5 | 0.906 | 16.9 | 16.9 | 7.03 | 6.66 | 0 | 0 | 0 |
| rural-broadband-expansion-proposal | 3 | 1.5 | 2 | 3 | 2 | 0.937 | 20.8 | 20.8 | 7.17 | 6.95 | 0 | 0 | 0 |
| s-and-op-exception-review | 7 | 3 | 7 | 0 | 0 | 0.243 | 15.7 | 9.28 | 6.65 | 4.58 | 0 | 0.1 | 2 |
| satellite-maintenance-readiness-review | 7 | 3 | 5 | 0 | 0 | 0.585 | 15.2 | 15.2 | 7.49 | 3.86 | 0.009 | 0 | 0 |
| school-safety-preparedness-brief | 4 | 2 | 4 | 4 | 2.5 | 0.683 | 18.4 | 18.4 | 6.44 | 5.03 | 0 | 0 | 0 |
| scope-3-reporting-readiness | 5 | 3 | 5 | 3 | 2.5 | 0.912 | 17.7 | 10.3 | 7.39 | 6.22 | 0 | 0 | 0 |
| seed-pitch-for-climate-risk-api | 3 | 1.5 | 5 | 4 | 2.5 | 0.947 | 21.0 | 21.0 | 17.0 | 6.85 | 0 | 1 | 0 |
| special-education-services-plan | 4 | 2 | 4 | 3 | 2 | 0.945 | 20.8 | 20.8 | 6.95 | 5.21 | 0 | 0 | 0 |
| stem-lab-funding-proposal | 3 | 1.5 | 6 | 6 | 2 | 0.669 | 18.1 | 18.1 | 6.33 | 5.23 | 0 | 0 | 0 |
| strategy-offsite-pre-read | 7 | 3 | 7 | 0 | 0 | 0.451 | 15.1 | 10.5 | 6.3 | 4.52 | 0 | 0 | 0 |
| streaming-churn-winback-strategy | 5 | 3 | 6 | 0 | 0 | 0.243 | 15.8 | 16.3 | 7.31 | 5.97 | 0 | 0 | 0 |
| student-mental-health-capacity-review | 5 | 3 | 6 | 3 | 2.5 | 0.547 | 16.9 | 16.9 | 8.23 | 1.45 | 0.004 | 0 | 0 |
| supplier-risk-heatmap | 5 | 3 | 7 | 3 | 2 | 0.534 | 16.9 | 10.3 | 7.34 | 1.45 | 0.018 | 0 | 0 |
| support-deflection-program | 5 | 3 | 5 | 4 | 2 | 0.89 | 16.9 | 9.79 | 7.01 | 6.66 | 0 | 0 | 0 |
| tailings-monitoring-investment-brief | 7 | 3 | 7 | 6 | 2.5 | 0.882 | 16.9 | 9.79 | 7.06 | 4.61 | 0 | 0 | 0 |
| tax-portal-modernization | 4 | 2 | 9 | 7 | 4 | 0.545 | 16.9 | 9.98 | 9.79 | 4.58 | 0 | 0 | 0 |
| transit-corridor-alternatives | 8 | 3 | 6 | 4 | 2 | 0.917 | 16.9 | 9.79 | 7.06 | 4.12 | 0.004 | 0 | 0 |
| trial-enrollment-rescue-plan | 6 | 3 | 5 | 3 | 2 | 0.627 | 16.9 | 16.9 | 7.34 | 4.61 | 0 | 0 | 0 |
| vaccination-outreach-briefing | 4 | 2 | 6 | 6 | 3 | 0.891 | 17.9 | 17.9 | 10.5 | 7.75 | 0 | 1 | 0 |
| veterinary-staffing-stabilization | 7 | 3 | 5 | 4 | 3 | 0.692 | 16.9 | 9.97 | 9.8 | 3.44 | 0.016 | 0 | 0 |
| video-demo-sales-narrative | 4 | 3 | 10 | 3 | 3 | 0.545 | 16.9 | 16.9 | 7.34 | 2.28 | 0.015 | 0 | 0 |
| visual-brand-system-sampler | 4 | 2 | 6 | 3 | 2 | 0.631 | 17.7 | 17.7 | 10.2 | 6.84 | 0 | 0 | 0 |
| water-stewardship-grower-brief | 7 | 3 | 8 | 5 | 2 | 0.557 | 16.9 | 10.3 | 7.41 | 4.61 | 0 | 0 | 0 |
| water-utility-capital-plan | 4 | 3 | 8 | 0 | 0 | 0.379 | 16.9 | 9.13 | 8.93 | 4.71 | 0 | 0 | 0 |
| wildfire-evacuation-preparedness | 7 | 3 | 8 | 5 | 2 | 0.771 | 16.9 | 10.3 | 7.3 | 1.49 | 0.024 | 0 | 0 |
| workforce-pathway-partnership | 7 | 3 | 6 | 5 | 3 | 0.784 | 16.9 | 10.3 | 7.3 | 1.49 | 0.017 | 0 | 0 |
| workforce-reskilling-initiative | 7 | 3 | 9 | 0 | 0 | 0.247 | 15.7 | 16.3 | 6.7 | 4.29 | 0.004 | 0.1 | 2 |
| workplace-occupancy-reset | 6 | 2.5 | 5 | 4 | 2 | 0.921 | 16.9 | 16.9 | 6.66 | 4.5 | 0 | 0.17 | 2 |
| **ex-gallery: median (range)** | 5 (2-8) | 3 (1-3) | 6 (2-11) | 4 (0-7) | 2.5 (0-4) | 0.784 (0.243-0.964) | 16.9 (10.5-21.0) | 16.3 (7.05-21.0) | 7.39 (3.8-17.0) | 4.74 (1.45-8.63) | 0 (0-0.067) | 0 (0-1) | 0 (0-6) |

### ex-technical (59 decks)

| deck | text colors | text col./slide | shape colors | raster colors | raster col./slide | bg share | contrast med | body contrast | contrast p10 | contrast min | below WCAG | dark share | dark/light switches |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| asset-source-forms | 2 | 1 | 4 | 2 | 1 | 0.932 | 17.5 | 17.5 | 8.17 | 8.17 | 0 | 1 | 0 |
| bands-and-bullet | 3 | 2 | 8 | 6 | 5.5 | 0.581 | 8.17 | 8.17 | 8.17 | 5.42 | 0 | 1 | 0 |
| block-composition | 2 | 2 | 5 | 4 | 4 | 0.895 | 17.5 | 17.5 | 8.17 | 5.13 | 0 | 1 | 0 |
| catalog-overrides | 3 | 1 | 4 | 2 | 2 | 0.965 | 20.8 | 20.8 | 5.54 | 5.54 | 0 | 0.33 | 1 |
| chart-colors | 2 | 2 | 10 | 5 | 5 | 0.83 | 17.5 | 17.5 | 8.17 | 8.17 | 0 | 1 | 0 |
| chart-data-sources | 4 | 4 | 5 | 1 | 1 | 0.965 | 8.17 | 8.17 | 4.71 | 4.71 | 0 | 1 | 0 |
| chart-highlight | 2 | 2 | 5 | 3 | 3 | 0.832 | 17.5 | 17.5 | 8.17 | 5.13 | 0 | 1 | 0 |
| chart-point-overlays | 2 | 2 | 5 | 3 | 3 | 0.916 | 20.8 | 20.8 | 6.95 | 6.95 | 0 | 0 | 0 |
| chart-type-sampler | 3 | 2 | 6 | 3 | 2 | 0.857 | 8.17 | 8.17 | 8.17 | 4.47 | 0.064 | 1 | 0 |
| color-variants | 4 | 1 | 8 | 5 | 2 | 0.835 | 18.4 | 18.4 | 6.95 | 5.13 | 0 | 0.43 | 3 |
| columns | 1 | 1 | 4 | 3 | 2.5 | 0.909 | 17.5 | 17.5 | 17.5 | 14.0 | 0 | 1 | 0 |
| computed-metrics | 3 | 2 | 5 | 2 | 2 | 0.925 | 17.5 | 17.5 | 17.5 | 4.86 | 0 | 1 | 0 |
| content-payload-matrix | 4 | 1 | 7 | 4 | 2 | 0.961 | 17.5 | 17.5 | 5.13 | 4.63 | 0 | 1 | 0 |
| data-sources | 2 | 2 | 5 | 4 | 3 | 0.899 | 17.5 | 17.5 | 17.5 | 5.13 | 0 | 1 | 0 |
| design-backgrounds | 2 | 2 | 2 | 4 | 2 | 0.604 | 15.7 | 15.7 | 4.95 | 3.18 | 0 | 0 | 0 |
| diagrams | 2 | 1 | 10 | 4 | 2 | 0.907 | 20.8 | 20.8 | 16.1 | 3.01 | 0.008 | 0.14 | 1 |
| document-id | 1 | 1 | 2 | 2 | 2 | 0.964 | 17.5 | 17.5 | 17.5 | 17.5 | 0 | 1 | 0 |
| dot-diagrams | 3 | 1 | 7 | 2 | 2 | 0.881 | 20.8 | 20.8 | 18.2 | 10.2 | 0 | 0.2 | 2 |
| duration-timeline | 3 | 3 | 3 | 3 | 3 | 0.926 | 20.8 | 20.8 | 17.2 | 5.03 | 0 | 0 | 0 |
| dynamic-composition | 2 | 1 | 2 | 2 | 2 | 0.953 | 17.5 | 17.5 | 17.5 | 4.71 | 0 | 1 | 0 |
| embed | 1 | 1 | 4 | 1 | 2 | 0.972 | 17.5 | 17.5 | 17.5 | 15.4 | 0 | 1 | 0 |
| explicit-chart-reference-lines | 2 | 2 | 6 | 2 | 2 | 0.848 | 20.8 | 20.8 | 6.95 | 6.95 | 0 | 0 | 0 |
| full-feature-tour | 9 | 2.5 | 8 | 5 | 2 | 0.931 | 18.9 | 18.9 | 8.09 | 4.52 | 0 | 0.3 | 3 |
| gauges | 2 | 1 | 6 | 4 | 4 | 0.917 | 17.5 | 17.5 | 15.4 | 10.1 | 0 | 1 | 0 |
| grid-spans | 1 | 1 | 4 | 3 | 3 | 0.678 | 17.5 | 17.5 | 14.0 | 14.0 | 0 | 1 | 0 |
| header-footer-logo-set | 1 | 1 | 3 | 3 | 2 | 0.94 | 5.13 | 5.13 | 5.13 | 5.13 | 0 | 1 | 0 |
| icons-and-arrangements | 4 | 2 | 7 | 2 | 2 | 0.679 | 18.4 | 15.2 | 5.13 | 5.03 | 0 | 0.1 | 2 |
| image-callouts | 1 | 1 | 1 | 2 | 2 | 0.67 | 20.8 | 20.8 | 20.8 | 20.8 | 0 | 0 | 0 |
| inverted-pyramids | 1 | 1 | 2 | 3 | 3 | 0.803 | 20.8 | 20.8 | 20.8 | 20.8 | 0 | 0 | 0 |
| item-ids | 2 | 1 | 4 | 3 | 2 | 0.966 | 17.5 | 17.5 | 15.4 | 4.71 | 0 | 1 | 0 |
| language-and-writing | 1 | 1 | 2 | 2 | 2 | 0.958 | 5.13 | 5.13 | 5.13 | 5.13 | 0 | 1 | 0 |
| layout-sampler | 5 | 2 | 5 | 4 | 2 | 0.818 | 20.8 | 18.4 | 15.2 | 2.69 | 0.004 | 0.08 | 6 |
| localized-chart-references | 2 | 2 | 6 | 2 | 2 | 0.942 | 17.5 | 17.5 | 8.17 | 8.17 | 0 | 1 | 0 |
| localized-timeline | 2 | 2 | 4 | 2 | 2 | 0.944 | 17.5 | 17.5 | 15.4 | 4.71 | 0 | 1 | 0 |
| media-and-follow-up | 1 | 1 | 2 | 2 | 2 | 0.8 | 17.5 | 17.5 | 17.5 | 17.5 | 0 | 1 | 0 |
| metadata-array-forms | 1 | 1 | 2 | 2 | 2 | 0.968 | 5.13 | 5.13 | 5.13 | 5.13 | 0 | 1 | 0 |
| metrics-quotes-timeline | 2 | 1 | 6 | 2 | 2 | 0.942 | 17.5 | 17.5 | 15.4 | 7.71 | 0 | 1 | 0 |
| minimal | 1 | 1 | 3 | 3 | 2 | 0.977 | 17.5 | 17.5 | 5.13 | 5.13 | 0 | 1 | 0 |
| narrative-beats | 1 | 1 | 3 | 3 | 2 | 0.964 | 17.5 | 17.5 | 5.13 | 5.13 | 0 | 1 | 0 |
| plantuml-diagrams | 3 | 2 | 8 | 3 | 2 | 0.905 | 18.4 | 20.8 | 15.5 | 5.56 | 0 | 0 | 0 |
| promoted-region-grid | 2 | 1 | 6 | 3 | 3 | 0.77 | 17.5 | 17.5 | 14.0 | 8.17 | 0 | 1 | 0 |
| rich-text-runs | 2 | 1 | 3 | 2 | 2 | 0.979 | 17.5 | 5.31 | 5.13 | 4.64 | 0 | 1 | 0 |
| root-content | 1 | 1 | 3 | 3 | 2 | 0.976 | 17.5 | 17.5 | 5.13 | 4.64 | 0 | 1 | 0 |
| rows-chart | 2 | 1.5 | 6 | 3 | 2.5 | 0.871 | 17.5 | 17.5 | 14.0 | 8.17 | 0 | 1 | 0 |
| shape-effects | 2 | 2 | 7 | 4 | 2 | 0.668 | 12.5 | 20.8 | 5.13 | 5.07 | 0 | 0 | 0 |
| shape-overlays-rtl | 2 | 2 | 6 | 3 | 3 | 0.506 | 13.0 | 17.5 | 5.13 | 5.13 | 0 | 1 | 0 |
| shape-overlays | 2 | 2 | 6 | 5 | 3 | 0.664 | 17.5 | 13.1 | 13.0 | 5.13 | 0 | 1 | 0 |
| shapes | 2 | 1 | 11 | 5 | 3 | 0.702 | 17.5 | 17.5 | 5.13 | 4.11 | 0 | 1 | 0 |
| singleton-combo-reference-lines | 2 | 2 | 6 | 3 | 3 | 0.835 | 20.8 | 6.95 | 6.95 | 6.95 | 0 | 0 | 0 |
| slide-design-overrides | 5 | 1 | 4 | 2 | 2 | 0.954 | 19.2 | 20.8 | 17.2 | 5.21 | 0 | 0 | 0 |
| slide-links | 1 | 1 | 5 | 3 | 2 | 0.896 | 17.5 | 17.5 | 5.13 | 5.13 | 0 | 1 | 0 |
| slide-sections | 1 | 1 | 3 | 3 | 2 | 0.963 | 17.5 | 17.5 | 5.13 | 5.13 | 0 | 1 | 0 |
| table-and-code | 3 | 2 | 7 | 5 | 3.5 | 0.832 | 17.5 | 17.5 | 10.4 | 4.67 | 0 | 1 | 0 |
| table-cell-types | 2 | 1 | 4 | 2 | 2 | 0.897 | 17.5 | 17.5 | 5.13 | 5.13 | 0 | 1 | 0 |
| table-color-scale | 2 | 2 | 20 | 7 | 6 | 0.752 | 17.5 | 8.56 | 5.13 | 4.69 | 0 | 1 | 0 |
| trees-and-sets | 3 | 2 | 2 | 4 | 3 | 0.784 | 17.2 | 17.2 | 5.13 | 5.13 | 0 | 0 | 0 |
| typed-columns | 2 | 2 | 5 | 4 | 3 | 0.884 | 17.5 | 17.5 | 5.13 | 5.13 | 0 | 1 | 0 |
| variable-limits | 1 | 1 | 2 | 1 | 1.5 | 0.978 | 17.5 | 17.5 | 17.5 | 17.5 | 0 | 1 | 0 |
| variable-translations | 2 | 1.5 | 3 | 1 | 1 | 0.859 | 17.5 | 17.5 | 4.71 | 4.71 | 0 | 1 | 0 |
| **ex-technical: median (range)** | 2 (1-9) | 1 (1-4) | 5 (1-20) | 3 (1-7) | 2 (1-6) | 0.899 (0.506-0.979) | 17.5 (5.13-20.8) | 17.5 (5.13-20.8) | 8.17 (4.71-20.8) | 5.13 (2.69-20.8) | 0 (0-0.064) | 1 (0-1) | 0 (0-6) |

### ex-markdown (3 decks)

| deck | text colors | text col./slide | shape colors | raster colors | raster col./slide | bg share | contrast med | body contrast | contrast p10 | contrast min | below WCAG | dark share | dark/light switches |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| diagrams | 1 | 1 | 6 | 2 | 2 | 0.91 | 20.8 | 20.8 | 18.2 | 18.2 | 0 | 0 | 0 |
| outline | 1 | 1 | 2 | 2 | 2 | 0.981 | 17.5 | 17.5 | 17.5 | 17.5 | 0 | 1 | 0 |
| quarterly-review | 9 | 2 | 6 | 4 | 2 | 0.942 | 20.8 | 20.8 | 6.95 | 4.38 | 0 | 0 | 0 |
| **ex-markdown: median (range)** | 1 (1-9) | 1 (1-2) | 6 (2-6) | 2 (2-4) | 2 (2-2) | 0.942 (0.91-0.981) | 20.8 (17.5-20.8) | 20.8 (17.5-20.8) | 17.5 (6.95-18.2) | 17.5 (4.38-18.2) | 0 (0-0) | 0 (0-1) | 0 (0-0) |

### layouts (38 decks)

| deck | text colors | text col./slide | shape colors | raster colors | raster col./slide | bg share | contrast med | body contrast | contrast p10 | contrast min | below WCAG | dark share | dark/light switches |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| agenda | 3 | 3 | 3 | 2 | 2 | 0.962 | 20.8 | 20.8 | 17.2 | 5.13 | 0 | 0 | 0 |
| chart-beside | 3 | 3 | 4 | 4 | 4 | 0.881 | 20.8 | 20.8 | 6.95 | 6.95 | 0 | 0 | 0 |
| chart | 3 | 3 | 4 | 4 | 4 | 0.872 | 20.8 | 20.8 | 6.95 | 6.95 | 0 | 0 | 0 |
| chevrons | 3 | 3 | 2 | 2 | 2 | 0.501 | 17.2 | 17.2 | 5.13 | 5.13 | 0 | 1 | 0 |
| closing | 1 | 1 | 2 | 2 | 2 | 0.962 | 17.5 | 17.5 | 15.4 | 15.4 | 0 | 1 | 0 |
| code | 5 | 6 | 3 | 3 | 3 | 0.83 | 20.8 | 20.8 | 17.2 | 4.71 | 0 | 0 | 0 |
| comparison | 3 | 3 | 2 | 3 | 3 | 0.792 | 20.8 | 20.8 | 17.2 | 17.2 | 0 | 0 | 0 |
| cover | 2 | 2 | 2 | 2 | 2 | 0.477 | 20.8 | 17.2 | 17.2 | 17.2 | 0 | 0 | 0 |
| cycle | 3 | 3 | 3 | 2 | 2 | 0.856 | 17.2 | 17.2 | 5.13 | 5.13 | 0 | 0 | 0 |
| dashboard | 4 | 4 | 4 | 5 | 5 | 0.9 | 20.8 | 20.8 | 6.95 | 5.03 | 0 | 0 | 0 |
| faq | 2 | 2 | 2 | 3 | 3 | 0.949 | 17.2 | 17.2 | 17.2 | 17.2 | 0 | 0 | 0 |
| gallery | 2 | 2 | 1 | 2 | 2 | 0.363 | 17.2 | 17.2 | 17.2 | 17.2 | 0 | 0 | 0 |
| hero | 2 | 2 | 1 | 2 | 2 | 0.551 | 20.8 | 20.8 | 20.8 | 17.2 | 0 | 0 | 0 |
| hierarchy | 2 | 2 | 2 | 3 | 3 | 0.729 | 18.2 | 20.8 | 17.2 | 17.2 | 0 | 0 | 0 |
| image-beside | 2 | 2 | 1 | 2 | 2 | 0.74 | 20.8 | 20.8 | 17.2 | 17.2 | 0 | 0 | 0 |
| image | 2 | 2 | 1 | 2 | 2 | 0.532 | 17.2 | 17.2 | 17.2 | 17.2 | 0 | 0 | 0 |
| inverted-pyramid | 2 | 2 | 2 | 3 | 3 | 0.76 | 20.8 | 20.8 | 17.2 | 17.2 | 0 | 0 | 0 |
| list | 2 | 2 | 1 | 2 | 2 | 0.959 | 20.8 | 20.8 | 17.2 | 17.2 | 0 | 0 | 0 |
| logos | 2 | 2 | 1 | 1 | 1 | 0.807 | 17.2 | 17.2 | 17.2 | 17.2 | 0 | 0 | 0 |
| matrix | 3 | 3 | 2 | 2 | 2 | 0.593 | 17.2 | 5.13 | 5.13 | 5.13 | 0 | 0 | 0 |
| metrics | 4 | 4 | 2 | 3 | 3 | 0.842 | 20.8 | 17.5 | 17.2 | 5.03 | 0 | 0 | 0 |
| org-chart | 3 | 3 | 2 | 3 | 3 | 0.698 | 17.2 | 20.8 | 5.13 | 5.13 | 0 | 0 | 0 |
| pillars | 2 | 2 | 2 | 3 | 3 | 0.62 | 15.2 | 15.2 | 15.2 | 15.2 | 0 | 0 | 0 |
| process | 3 | 3 | 3 | 3 | 3 | 0.928 | 17.2 | 17.2 | 17.2 | 5.13 | 0 | 0 | 0 |
| pyramid | 3 | 3 | 2 | 2 | 2 | 0.675 | 17.2 | 5.13 | 5.13 | 5.13 | 0 | 0 | 0 |
| quote | 2 | 2 | 1 | 2 | 2 | 0.947 | 18.4 | 18.4 | 15.2 | 15.2 | 0 | 0 | 0 |
| scorecard | 3 | 3 | 2 | 3 | 3 | 0.563 | 18.4 | 18.4 | 17.2 | 4.45 | 0 | 0 | 0 |
| section | 1 | 1 | 2 | 2 | 2 | 0.98 | 5.13 | 5.13 | 5.13 | 5.13 | 0 | 1 | 0 |
| statement | 1 | 1 | 2 | 2 | 2 | 0.963 | 5.13 | 5.13 | 5.13 | 5.13 | 0 | 1 | 0 |
| table-beside | 3 | 3 | 3 | 4 | 4 | 0.829 | 20.8 | 20.8 | 5.13 | 5.13 | 0 | 0 | 0 |
| table | 3 | 3 | 3 | 3 | 3 | 0.771 | 20.8 | 20.8 | 5.13 | 5.13 | 0 | 0 | 0 |
| team | 2 | 2 | 2 | 3 | 3 | 0.627 | 15.2 | 15.2 | 15.2 | 15.2 | 0 | 0 | 0 |
| text | 2 | 2 | 1 | 2 | 2 | 0.947 | 20.8 | 20.8 | 17.2 | 17.2 | 0 | 0 | 0 |
| three-column | 2 | 2 | 2 | 2 | 2 | 0.591 | 18.4 | 18.4 | 17.2 | 17.2 | 0 | 0 | 0 |
| timeline | 2 | 2 | 3 | 2 | 2 | 0.931 | 20.8 | 20.8 | 17.2 | 17.2 | 0 | 0 | 0 |
| two-column | 2 | 2 | 2 | 2 | 2 | 0.721 | 18.4 | 18.4 | 17.2 | 17.2 | 0 | 0 | 0 |
| venn | 2 | 2 | 2 | 4 | 4 | 0.784 | 17.2 | 17.2 | 10.0 | 10.0 | 0 | 0 | 0 |
| vertical-process | 3 | 3 | 3 | 2 | 2 | 0.654 | 17.2 | 17.2 | 5.13 | 5.13 | 0 | 0 | 0 |
| **layouts: median (range)** | 2 (1-5) | 2 (1-6) | 2 (1-4) | 2 (1-5) | 2 (1-5) | 0.788 (0.363-0.98) | 18.4 (5.13-20.8) | 18.4 (5.13-20.8) | 17.2 (5.13-20.8) | 12.6 (4.45-17.2) | 0 (0-0) | 0 (0-1) | 0 (0-0) |

### starter (1 decks)

| deck | text colors | text col./slide | shape colors | raster colors | raster col./slide | bg share | contrast med | body contrast | contrast p10 | contrast min | below WCAG | dark share | dark/light switches |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| starter | 1 | 1 | 2 | 2 | 2 | 0.983 | 17.5 | 17.5 | 17.5 | 17.5 | 0 | 1 | 0 |
| **starter: median (range)** | 1 (1-1) | 1 (1-1) | 2 (2-2) | 2 (2-2) | 2 (2-2) | 0.983 (0.983-0.983) | 17.5 (17.5-17.5) | 17.5 (17.5-17.5) | 17.5 (17.5-17.5) | 17.5 (17.5-17.5) | 0 (0-0) | 1 (1-1) | 0 (0-0) |

## Pictures

### ex-gallery (101 decks)

| deck | slides w/ picture | area med | area mean | pictures | full-bleed | corners cut by clip | soft mask | shaped by alpha | rounded shapes | corner radius |
|---|---|---|---|---|---|---|---|---|---|---|
| advising-retention-review | 0.17 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 5 | 6 |
| airline-disruption-recovery-review | 0.22 | 0 | 0.087 | 2 | 1 | 0 | 1 | 1 | 13 | 6 |
| alumni-giving-campaign | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| ambulatory-access-recovery-plan | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 6 |
| apprenticeship-partnership-deck | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| arabic-digital-services-brief | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| athletics-budget-review | 0.2 | 0 | 0.079 | 2 | 1 | 0 | 1 | 1 | 1 | 14.0 |
| battery-line-supplier-readiness | 0.2 | 0 | 0.079 | 2 | 1 | 0 | 1 | 1 | 1 | 14.0 |
| boutique-hotel-revenue-recovery | 0.2 | 0 | 0.079 | 2 | 1 | 0 | 1 | 1 | 1 | 14.0 |
| branch-modernization-investment-case | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| brazil-climate-adaptation-brief | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| broadband-public-hearing-deck | 0.1 | 0 | 0.001 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| campus-energy-action-brief | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| claims-triage-operating-model | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| cold-chain-waste-reduction-review | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| compliance-readiness-review | 0.22 | 0 | 0.087 | 2 | 1 | 0 | 1 | 1 | 13 | 6 |
| construction-safety-stand-down | 0.1 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| consulting-margin-recovery-plan | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| contract-cycle-time-brief | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| court-backlog-reduction-plan | 0.17 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| curriculum-approval-brief | 0.1 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| customer-qbr-renewal-deck | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| data-incident-postmortem | 1 | 1 | 1 | 7 | 6 | 0 | 1 | 1 | 0 |  |
| data-platform-migration-plan | 0.11 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 13 | 6 |
| data-story-academy-corporate-programs | 1 | 1 | 1 | 16 | 16 | 0 | 16 | 0 | 0 |  |
| data-storytelling-atlas | 0.2 | 0 | 0.079 | 2 | 1 | 0 | 1 | 1 | 1 | 14.0 |
| defect-escape-reduction-review | 0.17 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 5 | 6 |
| demand-generation-campaign-brief | 0.2 | 0 | 0.079 | 2 | 1 | 0 | 1 | 1 | 1 | 14.0 |
| developer-conference-talk | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| digital-services-modernization | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| district-literacy-acceleration-plan | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| drive-thru-throughput-playbook | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 5 | 6 |
| employee-town-hall-run-of-show | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| engineering-capacity-planning | 0.2 | 0 | 0.079 | 2 | 1 | 0 | 1 | 1 | 1 | 14.0 |
| enterprise-account-expansion-plan | 0.17 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| executive-workshop-facilitation | 0.17 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 5 | 6 |
| fan-experience-operations-brief | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| field-enablement-certification | 1 | 1 | 1 | 7 | 6 | 0 | 1 | 1 | 5 | 6 |
| food-bank-distribution-capacity-plan | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| fy27-budget-tradeoff-deck | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 6 |
| german-works-council-update | 1 | 1 | 1 | 7 | 6 | 0 | 1 | 1 | 5 | 6 |
| grant-equity-review | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| grid-resilience-capital-plan | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| housing-zoning-council-brief | 0.22 | 0 | 0.087 | 2 | 1 | 0 | 1 | 1 | 13 | 6 |
| identity-incident-executive-brief | 0.17 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 5 | 6 |
| india-rural-payments-pilot | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| investor-relations-update | 0.1 | 0 | 0.001 | 1 | 0 | 0 | 1 | 1 | 1 | 14.0 |
| japan-market-entry-readout | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 6 |
| kiosk-orientation-deck | 0.11 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 13 | 6 |
| library-modernization-roadmap | 0.11 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 13 | 6 |
| managed-detection-market-update | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 6 |
| manager-training-deck | 0.2 | 0 | 0.079 | 2 | 1 | 0 | 1 | 1 | 1 | 14.0 |
| mixed-use-leasing-pipeline-review | 0.11 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 13 | 6 |
| model-governance-review | 0.2 | 0 | 0.073 | 6 | 3 | 0 | 2 | 2 | 1 | 14.0 |
| monthly-board-update | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 6 |
| onboarding-experience-redesign | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| online-program-launch-plan | 1 | 1 | 1 | 7 | 6 | 0 | 1 | 1 | 0 |  |
| parks-master-plan-workshop | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 5 | 6 |
| partner-ecosystem-launch-kit | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| photo-essay-portfolio | 0.1 | 0 | 0.001 | 1 | 0 | 0 | 1 | 1 | 1 | 14.0 |
| police-training-program-update | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| policy-briefing-for-advisors | 0.11 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 13 | 6 |
| port-dwell-time-improvement-plan | 0.22 | 0 | 0.086 | 6 | 3 | 0 | 2 | 2 | 13 | 6 |
| pricing-and-packaging-decision | 0.1 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| product-launch-narrative | 0.2 | 0 | 0.073 | 6 | 3 | 0 | 2 | 2 | 1 | 14.0 |
| product-roadmap-decision-review | 0.11 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 13 | 6 |
| recycling-participation-campaign | 0.2 | 0 | 0.079 | 2 | 1 | 0 | 1 | 1 | 1 | 14.0 |
| regulatory-risk-brief | 0.17 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 5 | 6 |
| renewal-save-plan | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| research-findings-report | 0.1 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| research-grant-pitch | 0.17 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| retail-launch-readiness-deck | 0.17 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 5 | 6 |
| revenue-forecast-inspection | 0.2 | 0 | 0.102 | 4 | 2 | 0 | 2 | 2 | 1 | 14.0 |
| robotics-quality-escape-briefing | 0.17 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 5 | 6 |
| rural-broadband-expansion-proposal | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| s-and-op-exception-review | 1 | 1 | 1 | 11 | 10 | 0 | 1 | 1 | 0 |  |
| satellite-maintenance-readiness-review | 1 | 1 | 1 | 7 | 6 | 0 | 1 | 1 | 0 |  |
| school-safety-preparedness-brief | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 6 |
| scope-3-reporting-readiness | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| seed-pitch-for-climate-risk-api | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| special-education-services-plan | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| stem-lab-funding-proposal | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 6 |
| strategy-offsite-pre-read | 1 | 1 | 1 | 11 | 10 | 0 | 1 | 1 | 1 | 14.0 |
| streaming-churn-winback-strategy | 1 | 1 | 1 | 7 | 6 | 0 | 1 | 1 | 0 |  |
| student-mental-health-capacity-review | 0.17 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 5 | 6 |
| supplier-risk-heatmap | 0.22 | 0 | 0.087 | 2 | 1 | 0 | 1 | 1 | 13 | 6 |
| support-deflection-program | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| tailings-monitoring-investment-brief | 0.1 | 0 | 0.001 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| tax-portal-modernization | 0.22 | 0 | 0.086 | 6 | 3 | 0 | 2 | 2 | 13 | 6 |
| transit-corridor-alternatives | 0.1 | 0 | 0.001 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| trial-enrollment-rescue-plan | 0.17 | 0 | 0.002 | 1 | 0 | 0 | 1 | 1 | 5 | 6 |
| vaccination-outreach-briefing | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| veterinary-staffing-stabilization | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| video-demo-sales-narrative | 0.22 | 0 | 0.087 | 2 | 1 | 0 | 1 | 1 | 13 | 6 |
| visual-brand-system-sampler | 0.17 | 0 | 0.003 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| water-stewardship-grower-brief | 0.1 | 0 | 0.001 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| water-utility-capital-plan | 1 | 1 | 1 | 10 | 9 | 0 | 1 | 1 | 13 | 6 |
| wildfire-evacuation-preparedness | 0.2 | 0 | 0.079 | 2 | 1 | 0 | 1 | 1 | 1 | 14.0 |
| workforce-pathway-partnership | 0.2 | 0 | 0.079 | 2 | 1 | 0 | 1 | 1 | 1 | 14.0 |
| workforce-reskilling-initiative | 1 | 1 | 1 | 11 | 10 | 0 | 1 | 1 | 0 |  |
| workplace-occupancy-reset | 0.33 | 0 | 0.011 | 2 | 0 | 0 | 2 | 2 | 0 |  |
| **ex-gallery: median (range)** | 0.17 (0-1) | 0 (0-1) | 0.003 (0-1) | 1 (0-16) | 0 (0-16) | 0 (0-0) | 1 (0-16) | 1 (0-2) | 0 (0-13) | 6 (6-14.0) |

### ex-technical (59 decks)

| deck | slides w/ picture | area med | area mean | pictures | full-bleed | corners cut by clip | soft mask | shaped by alpha | rounded shapes | corner radius |
|---|---|---|---|---|---|---|---|---|---|---|
| asset-source-forms | 0.25 | 0 | 0.074 | 1 | 0 | 0 | 1 | 0 | 0 |  |
| bands-and-bullet | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| block-composition | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| catalog-overrides | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| chart-colors | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| chart-data-sources | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| chart-highlight | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| chart-point-overlays | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| chart-type-sampler | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| color-variants | 0.14 | 0 | 0.143 | 1 | 1 | 0 | 1 | 0 | 0 |  |
| columns | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 6 |
| computed-metrics | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6 | 17.0 |
| content-payload-matrix | 0.09 | 0 | 0.048 | 1 | 0 | 0 | 1 | 0 | 1 | 17.0 |
| data-sources | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| design-backgrounds | 0.2 | 0 | 0.2 | 1 | 1 | 0 | 0 | 0 | 0 |  |
| diagrams | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 46 | 6.5 |
| document-id | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| dot-diagrams | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 30 | 7.5 |
| duration-timeline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| dynamic-composition | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| embed | 0.33 | 0 | 0.157 | 1 | 0 | 0 | 0 | 0 | 2 | 9 |
| explicit-chart-reference-lines | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| full-feature-tour | 0.2 | 0 | 0.071 | 2 | 0 | 1 | 1 | 1 | 0 |  |
| gauges | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 43.2 |
| grid-spans | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5 | 6 |
| header-footer-logo-set | 0.5 | 0.03 | 0.03 | 1 | 0 | 0 | 1 | 1 | 0 |  |
| icons-and-arrangements | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 21 | 8.2 |
| image-callouts | 1 | 0.587 | 0.587 | 1 | 0 | 0 | 1 | 0 | 0 |  |
| inverted-pyramids | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 12 | 6 |
| item-ids | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| language-and-writing | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| layout-sampler | 0.13 | 0 | 0.056 | 11 | 3 | 0 | 11 | 0 | 45 | 6 |
| localized-chart-references | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| localized-timeline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| media-and-follow-up | 0.5 | 0.177 | 0.177 | 1 | 0 | 0 | 0 | 0 | 0 |  |
| metadata-array-forms | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| metrics-quotes-timeline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 17.0 |
| minimal | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| narrative-beats | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| plantuml-diagrams | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 44 | 7.5 |
| promoted-region-grid | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 6 |
| rich-text-runs | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| root-content | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| rows-chart | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 6 |
| shape-effects | 1 | 0.362 | 0.37 | 20 | 0 | 1 | 20 | 20 | 6 | 30.7 |
| shape-overlays-rtl | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 47.5 |
| shape-overlays | 0.5 | 0.015 | 0.092 | 8 | 1 | 0 | 7 | 7 | 7 | 26.6 |
| shapes | 0.5 | 0.053 | 0.107 | 15 | 0 | 6 | 8 | 4 | 15 | 22.8 |
| singleton-combo-reference-lines | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| slide-design-overrides | 0.2 | 0 | 0.051 | 1 | 0 | 0 | 0 | 0 | 1 | 6 |
| slide-links | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 57.1 |
| slide-sections | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| table-and-code | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 6 |
| table-cell-types | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| table-color-scale | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| trees-and-sets | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 11 | 8.5 |
| typed-columns | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| variable-limits | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| variable-translations | 0.5 | 0.126 | 0.126 | 2 | 0 | 0 | 2 | 2 | 0 |  |
| **ex-technical: median (range)** | 0 (0-1) | 0 (0-0.587) | 0 (0-0.587) | 0 (0-20) | 0 (0-3) | 0 (0-6) | 0 (0-20) | 0 (0-20) | 0 (0-46) | 8.2 (6-57.1) |

### ex-markdown (3 decks)

| deck | slides w/ picture | area med | area mean | pictures | full-bleed | corners cut by clip | soft mask | shaped by alpha | rounded shapes | corner radius |
|---|---|---|---|---|---|---|---|---|---|---|
| diagrams | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 11 | 9.3 |
| outline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| quarterly-review | 0.11 | 0 | 0.039 | 1 | 1 | 0 | 0 | 0 | 3 | 18.5 |
| **ex-markdown: median (range)** | 0 (0-0.11) | 0 (0-0) | 0 (0-0.039) | 0 (0-1) | 0 (0-1) | 0 (0-0) | 0 (0-0) | 0 (0-0) | 3 (0-11) | 13.9 (9.3-18.5) |

### layouts (38 decks)

| deck | slides w/ picture | area med | area mean | pictures | full-bleed | corners cut by clip | soft mask | shaped by alpha | rounded shapes | corner radius |
|---|---|---|---|---|---|---|---|---|---|---|
| agenda | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| chart-beside | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| chart | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| chevrons | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| closing | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| code | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| comparison | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 6 |
| cover | 1 | 0.492 | 0.492 | 1 | 1 | 0 | 1 | 0 | 0 |  |
| cycle | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| dashboard | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| faq | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| gallery | 1 | 0.638 | 0.638 | 3 | 0 | 0 | 3 | 0 | 0 |  |
| hero | 1 | 0.404 | 0.404 | 1 | 1 | 0 | 1 | 0 | 0 |  |
| hierarchy | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 10 | 8.5 |
| image-beside | 1 | 0.227 | 0.227 | 1 | 0 | 0 | 1 | 0 | 0 |  |
| image | 1 | 0.461 | 0.461 | 1 | 0 | 0 | 1 | 0 | 0 |  |
| inverted-pyramid | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4 | 6 |
| list | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| logos | 1 | 0.191 | 0.191 | 3 | 0 | 0 | 3 | 0 | 0 |  |
| matrix | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4 | 36.1 |
| metrics | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 6 |
| org-chart | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| pillars | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 6 |
| process | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| pyramid | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| quote | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| scorecard | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 6 |
| section | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| statement | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| table-beside | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| table | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| team | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 6 |
| text | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| three-column | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 6 |
| timeline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| two-column | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 6 |
| venn | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| vertical-process | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 11.3 |
| **layouts: median (range)** | 0 (0-1) | 0 (0-0.638) | 0 (0-0.638) | 0 (0-3) | 0 (0-1) | 0 (0-0) | 0 (0-3) | 0 (0-0) | 0 (0-10) | 6 (6-36.1) |

### starter (1 decks)

| deck | slides w/ picture | area med | area mean | pictures | full-bleed | corners cut by clip | soft mask | shaped by alpha | rounded shapes | corner radius |
|---|---|---|---|---|---|---|---|---|---|---|
| starter | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| **starter: median (range)** | 0 (0-0) | 0 (0-0) | 0 (0-0) | 0 (0-0) | 0 (0-0) | 0 (0-0) | 0 (0-0) | 0 (0-0) | 0 (0-0) |  |

## Rhythm and consistency

### ex-gallery (101 decks)

| deck | bg lum sd | bg colors | title box repeat | page no. recur. | eyebrow slides | eyebrow fixed | eyebrow caps |
|---|---|---|---|---|---|---|---|
| advising-retention-review | 0.01 | 1 | 1 | 1 | 6 | 0.83 | 0.17 |
| airline-disruption-recovery-review | 0.132 | 1 | 1 | 1 | 9 | 0.89 | 0.11 |
| alumni-giving-campaign | 0.003 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| ambulatory-access-recovery-plan | 0 | 1 | 1 | 0 | 1 | 0.25 | 1 |
| apprenticeship-partnership-deck | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| arabic-digital-services-brief | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| athletics-budget-review | 0.142 | 1 | 0.38 | 1 | 10 | 0.9 | 0.1 |
| battery-line-supplier-readiness | 0.154 | 1 | 0.38 | 1 | 10 | 0.9 | 0.1 |
| boutique-hotel-revenue-recovery | 0.162 | 1 | 0.25 | 1 | 10 | 0.9 | 0.1 |
| branch-modernization-investment-case | 0 | 1 | 0.5 | 0 | 1 | 0.25 | 1 |
| brazil-climate-adaptation-brief | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| broadband-public-hearing-deck | 0.021 | 1 | 0.38 | 1 | 10 | 0.9 | 0.1 |
| campus-energy-action-brief | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| claims-triage-operating-model | 0 | 1 | 0.5 | 0.25 | 1 | 0.25 | 1 |
| cold-chain-waste-reduction-review | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| compliance-readiness-review | 0.288 | 2 | 1 | 1 | 9 | 0.89 | 0.11 |
| construction-safety-stand-down | 0.013 | 2 | 0.25 | 1 | 10 | 0.9 | 0.1 |
| consulting-margin-recovery-plan | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| contract-cycle-time-brief | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| court-backlog-reduction-plan | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| curriculum-approval-brief | 0 | 1 | 0.25 | 1 | 10 | 0.9 | 0.1 |
| customer-qbr-renewal-deck | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0 |
| data-incident-postmortem | 0.001 | 1 | 0.5 | 1 | 1 | 0.17 | 1 |
| data-platform-migration-plan | 0.019 | 1 | 1 | 1 | 9 | 0.89 | 0.11 |
| data-story-academy-corporate-programs | 0.377 | 2 | 0.79 | 0.06 | 14 | 0.69 | 0.86 |
| data-storytelling-atlas | 0.15 | 1 | 0.25 | 1 | 10 | 0.9 | 0.1 |
| defect-escape-reduction-review | 0 | 1 | 1 | 1 | 6 | 0.83 | 0.17 |
| demand-generation-campaign-brief | 0.149 | 1 | 0.25 | 1 | 10 | 0.9 | 0.1 |
| developer-conference-talk | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| digital-services-modernization | 0 | 1 | 0.5 | 0 | 1 | 0.25 | 1 |
| district-literacy-acceleration-plan | 0 | 1 | 0.5 | 0.25 | 1 | 0.25 | 1 |
| drive-thru-throughput-playbook | 0.021 | 1 | 1 | 1 | 1 | 0.17 | 1 |
| employee-town-hall-run-of-show | 0 | 1 | 0.5 | 0.25 | 1 | 0.25 | 1 |
| engineering-capacity-planning | 0.154 | 1 | 0.38 | 1 | 10 | 0.9 | 0.1 |
| enterprise-account-expansion-plan | 0 | 1 | 0.5 | 1 | 1 | 0.17 | 1 |
| executive-workshop-facilitation | 0.018 | 1 | 1 | 1 | 6 | 0.83 | 0.17 |
| fan-experience-operations-brief | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| field-enablement-certification | 0.049 | 1 | 1 | 1 | 1 | 0.17 | 1 |
| food-bank-distribution-capacity-plan | 0 | 1 | 0.5 | 0 | 1 | 0.25 | 1 |
| fy27-budget-tradeoff-deck | 0.059 | 1 | 1 | 0.25 | 1 | 0.25 | 1 |
| german-works-council-update | 0.048 | 1 | 1 | 1 | 6 | 0.83 | 0.17 |
| grant-equity-review | 0 | 1 | 0.5 | 0 | 1 | 0.25 | 1 |
| grid-resilience-capital-plan | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| housing-zoning-council-brief | 0.129 | 1 | 1 | 1 | 9 | 0.89 | 0.11 |
| identity-incident-executive-brief | 0.02 | 2 | 1 | 1 | 6 | 0.83 | 0.17 |
| india-rural-payments-pilot | 0 | 1 | 0.5 | 0 | 1 | 0.25 | 1 |
| investor-relations-update | 0 | 1 | 0.38 | 1 | 10 | 0.9 | 0.1 |
| japan-market-entry-readout | 0.045 | 1 | 1 | 0 | 1 | 0.25 | 1 |
| kiosk-orientation-deck | 0 | 1 | 1 | 1 | 9 | 0.89 | 0.11 |
| library-modernization-roadmap | 0.021 | 2 | 1 | 1 | 9 | 0.89 | 0.11 |
| managed-detection-market-update | 0.044 | 1 | 1 | 0.25 | 1 | 0.25 | 1 |
| manager-training-deck | 0.154 | 1 | 0.38 | 1 | 10 | 0.9 | 0.1 |
| mixed-use-leasing-pipeline-review | 0.021 | 2 | 1 | 1 | 9 | 0.89 | 0.11 |
| model-governance-review | 0.008 | 1 | 0.25 | 1 | 9 | 0.8 | 0.11 |
| monthly-board-update | 0 | 1 | 1 | 0 | 1 | 0.25 | 1 |
| onboarding-experience-redesign | 0 | 1 | 0.5 | 0.25 | 1 | 0.25 | 1 |
| online-program-launch-plan | 0.071 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| parks-master-plan-workshop | 0 | 1 | 1 | 1 | 1 | 0.17 | 1 |
| partner-ecosystem-launch-kit | 0 | 1 | 0.5 | 0.25 | 1 | 0.25 | 1 |
| photo-essay-portfolio | 0 | 1 | 0.38 | 1 | 10 | 0.9 | 0.1 |
| police-training-program-update | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| policy-briefing-for-advisors | 0.019 | 1 | 1 | 1 | 9 | 0.89 | 0.11 |
| port-dwell-time-improvement-plan | 0.017 | 1 | 0.86 | 1 | 8 | 0.78 | 0.12 |
| pricing-and-packaging-decision | 0.014 | 1 | 0.25 | 1 | 10 | 0.9 | 0.1 |
| product-launch-narrative | 0.008 | 1 | 0.25 | 1 | 9 | 0.8 | 0.11 |
| product-roadmap-decision-review | 0 | 1 | 1 | 1 | 9 | 0.89 | 0.11 |
| recycling-participation-campaign | 0.154 | 1 | 0.38 | 1 | 10 | 0.9 | 0.1 |
| regulatory-risk-brief | 0.023 | 1 | 1 | 1 | 6 | 0.83 | 0.17 |
| renewal-save-plan | 0 | 1 | 0.5 | 1 | 1 | 0.17 | 1 |
| research-findings-report | 0.013 | 2 | 0.25 | 1 | 10 | 0.9 | 0.1 |
| research-grant-pitch | 0.02 | 1 | 0.5 | 1 | 1 | 0.17 | 1 |
| retail-launch-readiness-deck | 0.018 | 1 | 1 | 1 | 6 | 0.83 | 0.17 |
| revenue-forecast-inspection | 0.006 | 1 | 0.38 | 1 | 9 | 0.8 | 0.11 |
| robotics-quality-escape-briefing | 0 | 1 | 1 | 1 | 6 | 0.83 | 0.17 |
| rural-broadband-expansion-proposal | 0 | 1 | 0.5 | 0 | 1 | 0.25 | 1 |
| s-and-op-exception-review | 0.249 | 2 | 0.25 | 1 | 10 | 0.9 | 0.1 |
| satellite-maintenance-readiness-review | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| school-safety-preparedness-brief | 0.052 | 1 | 1 | 0 | 1 | 0.25 | 1 |
| scope-3-reporting-readiness | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| seed-pitch-for-climate-risk-api | 0 | 1 | 0.5 | 0.25 | 1 | 0.25 | 1 |
| special-education-services-plan | 0 | 1 | 0.5 | 0.25 | 1 | 0.25 | 1 |
| stem-lab-funding-proposal | 0 | 1 | 1 | 0 | 1 | 0.25 | 1 |
| strategy-offsite-pre-read | 0.172 | 2 | 0.38 | 1 | 10 | 0.9 | 0.1 |
| streaming-churn-winback-strategy | 0.051 | 1 | 0.5 | 1 | 1 | 0.17 | 1 |
| student-mental-health-capacity-review | 0.019 | 1 | 1 | 1 | 6 | 0.83 | 0.17 |
| supplier-risk-heatmap | 0.14 | 1 | 1 | 1 | 9 | 0.89 | 0.11 |
| support-deflection-program | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| tailings-monitoring-investment-brief | 0 | 1 | 0.38 | 1 | 10 | 0.9 | 0.1 |
| tax-portal-modernization | 0.017 | 1 | 0.86 | 1 | 8 | 0.78 | 0.12 |
| transit-corridor-alternatives | 0 | 1 | 0.38 | 1 | 10 | 0.9 | 0.1 |
| trial-enrollment-rescue-plan | 0.023 | 1 | 1 | 1 | 6 | 0.83 | 0.17 |
| vaccination-outreach-briefing | 0 | 1 | 0.5 | 1 | 1 | 0.17 | 1 |
| veterinary-staffing-stabilization | 0 | 1 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| video-demo-sales-narrative | 0.138 | 1 | 1 | 1 | 9 | 0.89 | 0.11 |
| visual-brand-system-sampler | 0 | 1 | 0.5 | 1 | 1 | 0.17 | 1 |
| water-stewardship-grower-brief | 0.021 | 1 | 0.38 | 1 | 10 | 0.9 | 0.1 |
| water-utility-capital-plan | 0.064 | 1 | 1 | 1 | 9 | 0.89 | 0.11 |
| wildfire-evacuation-preparedness | 0.163 | 1 | 0.25 | 1 | 10 | 0.9 | 0.1 |
| workforce-pathway-partnership | 0.162 | 1 | 0.25 | 1 | 10 | 0.9 | 0.1 |
| workforce-reskilling-initiative | 0.246 | 2 | 0.25 | 1 | 10 | 0.9 | 0.1 |
| workplace-occupancy-reset | 0.313 | 2 | 0.5 | 1 | 6 | 0.83 | 0.17 |
| **ex-gallery: median (range)** | 0.008 (0-0.377) | 1 (1-2) | 0.5 (0.25-1) | 1 (0-1) | 6 (1-14) | 0.83 (0.17-0.9) | 0.17 (0-1) |

### ex-technical (59 decks)

| deck | bg lum sd | bg colors | title box repeat | page no. recur. | eyebrow slides | eyebrow fixed | eyebrow caps |
|---|---|---|---|---|---|---|---|
| asset-source-forms | 0 | 1 | 1 | 0 | 0 | 0 |  |
| bands-and-bullet | 0 | 1 | 1 | 0.25 | 0 | 0 |  |
| block-composition |  | 1 | 1 | 1 | 0 | 0 |  |
| catalog-overrides | 0.402 | 2 | 1 | 0 | 0 | 0 |  |
| chart-colors | 0 | 1 | 1 | 0.33 | 0 | 0 |  |
| chart-data-sources |  | 1 | 1 | 1 | 0 | 0 |  |
| chart-highlight | 0 | 1 | 1 | 0.33 | 0 | 0 |  |
| chart-point-overlays | 0 | 1 | 1 | 0.33 | 0 | 0 |  |
| chart-type-sampler | 0 | 1 | 1 | 0.33 | 0 | 0 |  |
| color-variants | 0.473 | 3 | 1 | 0.29 | 0 | 0 |  |
| columns | 0 | 1 | 1 | 0 | 0 | 0 |  |
| computed-metrics | 0 | 1 | 1 | 0 | 0 | 0 |  |
| content-payload-matrix | 0.042 | 2 | 1 | 0 | 0 | 0 |  |
| data-sources | 0 | 1 | 1 | 0.33 | 0 | 0 |  |
| design-backgrounds | 0.287 | 3 | 1 | 1 | 0 | 0 |  |
| diagrams | 0.347 | 2 | 1 | 0 | 0 | 0 |  |
| document-id | 0 | 1 | 0.5 | 0 | 0 | 0 |  |
| dot-diagrams | 0.396 | 2 | 1 | 0 | 0 | 0 |  |
| duration-timeline |  | 1 | 1 | 0 | 0 | 0 |  |
| dynamic-composition | 0 | 1 | 1 | 0 | 0 | 0 |  |
| embed | 0 | 1 | 1 | 0 | 0 | 0 |  |
| explicit-chart-reference-lines | 0 | 1 | 1 | 0.2 | 0 | 0 |  |
| full-feature-tour | 0.387 | 3 | 1 | 1 | 1 | 0.1 | 1 |
| gauges | 0 | 1 | 1 | 0 | 0 | 0 |  |
| grid-spans | 0 | 1 | 1 | 0 | 0 | 0 |  |
| header-footer-logo-set | 0.073 | 2 | 0.5 | 0.5 | 1 | 0.5 | 0 |
| icons-and-arrangements | 0.247 | 2 | 0.62 | 0 | 2 | 0.1 | 0 |
| image-callouts |  | 1 | 1 | 0 | 0 | 0 |  |
| inverted-pyramids | 0 | 1 | 1 | 0 | 0 | 0 |  |
| item-ids | 0 | 1 | 1 | 0 | 0 | 0 |  |
| language-and-writing |  | 1 | 1 | 0 | 0 | 0 |  |
| layout-sampler | 0.233 | 3 | 0.76 | 0.96 | 1 | 0.02 | 0 |
| localized-chart-references | 0 | 1 | 1 | 0 | 0 | 0 |  |
| localized-timeline |  | 1 | 1 | 0 | 0 | 0 |  |
| media-and-follow-up | 0 | 1 | 1 | 0 | 0 | 0 |  |
| metadata-array-forms |  | 1 | 1 | 0 | 0 | 0 |  |
| metrics-quotes-timeline | 0 | 1 | 1 | 0 | 0 | 0 |  |
| minimal | 0.068 | 2 | 0.33 | 0 | 0 | 0 |  |
| narrative-beats | 0.073 | 2 | 1 | 0 | 0 | 0 |  |
| plantuml-diagrams | 0 | 1 | 1 | 0 | 0 | 0 |  |
| promoted-region-grid | 0 | 1 | 1 | 0.33 | 0 | 0 |  |
| rich-text-runs | 0.068 | 2 | 1 | 0 | 0 | 0 |  |
| root-content | 0.068 | 2 | 0.67 | 0 | 0 | 0 |  |
| rows-chart | 0 | 1 | 1 | 0 | 0 | 0 |  |
| shape-effects | 0 | 1 | 1 | 0 | 0 | 0 |  |
| shape-overlays-rtl |  | 1 | 1 | 1 | 0 | 0 |  |
| shape-overlays | 0.008 | 2 | 0.75 | 0.17 | 0 | 0 |  |
| shapes | 0 | 1 | 1 | 0 | 0 | 0 |  |
| singleton-combo-reference-lines |  | 1 | 1 | 1 | 0 | 0 |  |
| slide-design-overrides | 0 | 1 | 0.33 | 0.2 | 0 | 0 |  |
| slide-links | 0.068 | 2 | 0.67 | 0 | 0 | 0 |  |
| slide-sections | 0.063 | 2 | 1 | 0 | 0 | 0 |  |
| table-and-code | 0 | 1 | 1 | 0 | 0 | 0 |  |
| table-cell-types | 0 | 1 | 1 | 0 | 0 | 0 |  |
| table-color-scale | 0 | 1 | 1 | 0.67 | 0 | 0 |  |
| trees-and-sets | 0 | 1 | 1 | 0 | 0 | 0 |  |
| typed-columns | 0 | 1 | 1 | 0 | 0 | 0 |  |
| variable-limits | 0 | 1 | 0.5 | 0 | 0 | 0 |  |
| variable-translations | 0.001 | 1 | 1 | 0 | 0 | 0 |  |
| **ex-technical: median (range)** | 0 (0-0.473) | 1 (1-3) | 1 (0.33-1) | 0 (0-1) | 0 (0-2) | 0 (0-0.5) | 0 (0-1) |

### ex-markdown (3 decks)

| deck | bg lum sd | bg colors | title box repeat | page no. recur. | eyebrow slides | eyebrow fixed | eyebrow caps |
|---|---|---|---|---|---|---|---|
| diagrams | 0 | 1 | 1 | 0 | 0 | 0 |  |
| outline |  | 1 | 1 | 0 | 0 | 0 |  |
| quarterly-review | 0 | 1 | 1 | 0.11 | 1 | 0.11 | 0 |
| **ex-markdown: median (range)** | 0 (0-0) | 1 (1-1) | 1 (1-1) | 0 (0-0.11) | 0 (0-1) | 0 (0-0.11) | 0 (0-0) |

### layouts (38 decks)

| deck | bg lum sd | bg colors | title box repeat | page no. recur. | eyebrow slides | eyebrow fixed | eyebrow caps |
|---|---|---|---|---|---|---|---|
| agenda |  | 1 | 1 | 1 | 0 | 0 |  |
| chart-beside |  | 1 | 1 | 0 | 0 | 0 |  |
| chart |  | 1 | 1 | 0 | 0 | 0 |  |
| chevrons |  | 1 | 1 | 0 | 0 | 0 |  |
| closing |  | 1 | 1 | 0 | 0 | 0 |  |
| code |  | 1 | 1 | 0 | 0 | 0 |  |
| comparison |  | 1 | 1 | 0 | 0 | 0 |  |
| cover |  | 1 | 1 | 0 | 0 | 0 |  |
| cycle |  | 1 | 1 | 0 | 0 | 0 |  |
| dashboard |  | 1 | 1 | 0 | 0 | 0 |  |
| faq |  | 1 | 1 | 0 | 0 | 0 |  |
| gallery |  | 1 | 1 | 0 | 0 | 0 |  |
| hero |  | 1 | 1 | 0 | 0 | 0 |  |
| hierarchy |  | 1 | 1 | 0 | 0 | 0 |  |
| image-beside |  | 1 | 1 | 0 | 0 | 0 |  |
| image |  | 1 | 1 | 0 | 0 | 0 |  |
| inverted-pyramid |  | 1 | 1 | 0 | 0 | 0 |  |
| list |  | 1 | 1 | 0 | 0 | 0 |  |
| logos |  | 1 | 1 | 0 | 0 | 0 |  |
| matrix |  | 1 | 1 | 0 | 0 | 0 |  |
| metrics |  | 1 | 1 | 0 | 0 | 0 |  |
| org-chart |  | 1 | 1 | 0 | 0 | 0 |  |
| pillars |  | 1 | 1 | 0 | 0 | 0 |  |
| process |  | 1 | 1 | 1 | 0 | 0 |  |
| pyramid |  | 1 | 1 | 0 | 0 | 0 |  |
| quote |  | 1 | 1 | 0 | 0 | 0 |  |
| scorecard |  | 1 | 1 | 0 | 0 | 0 |  |
| section |  | 1 | 1 | 0 | 0 | 0 |  |
| statement |  | 1 | 1 | 0 | 0 | 0 |  |
| table-beside |  | 1 | 1 | 0 | 0 | 0 |  |
| table |  | 1 | 1 | 0 | 0 | 0 |  |
| team |  | 1 | 1 | 0 | 0 | 0 |  |
| text |  | 1 | 1 | 0 | 0 | 0 |  |
| three-column |  | 1 | 1 | 0 | 0 | 0 |  |
| timeline |  | 1 | 1 | 0 | 0 | 0 |  |
| two-column |  | 1 | 1 | 0 | 0 | 0 |  |
| venn |  | 1 | 1 | 0 | 0 | 0 |  |
| vertical-process |  | 1 | 1 | 0 | 0 | 0 |  |
| **layouts: median (range)** |  | 1 (1-1) | 1 (1-1) | 0 (0-1) | 0 (0-0) | 0 (0-0) |  |

### starter (1 decks)

| deck | bg lum sd | bg colors | title box repeat | page no. recur. | eyebrow slides | eyebrow fixed | eyebrow caps |
|---|---|---|---|---|---|---|---|
| starter |  | 1 | 1 | 0 | 0 | 0 |  |
| **starter: median (range)** |  | 1 (1-1) | 1 (1-1) | 0 (0-0) | 0 (0-0) | 0 (0-0) |  |


## Definitions and known weaknesses of each metric

Checked by looking (seen): D07 s-03, D12 s-05, D14 s-05, D03 s-01 (dataset) and athletics-budget-review s-02, the
`metrics` layout sample and the starter (OPF). Title size, left/top/bottom margins, picture boxes and contrast matched
what the pictures show after three fixes made during the check: text opacity is now applied before contrast (D12 s-05
body text is black at 80% opacity: 18.3:1 declared, 11.5:1 seen); MuPDF lines that mix sizes are split (D14 s-05 had a
callout merged with a numeral); the title is the topmost of the big lines, not simply the biggest (D14 s-05 picked a
50 pt callout over the 37.5 pt title); and page width is the page's own (many OPF gallery examples are 4:3, 16:10, A4 or
Letter, not 16:9).

- **Text runs** come from MuPDF's text trace: real fonts directly; Type 3 runs (32% of the dataset's text) are named by
  matching their character codes with each Type 3 font's ToUnicode map and colored from the glyph paths under them.
  Text in an icon font (name contains symbol/icon/awesome/emoji/wingding) is dropped. Text inside pictures is not seen.
- **Type scale:** sizes rounded to 0.5 pt, merged while within 8% of the smallest size of the step, weighted by
  characters; a step counts if it holds at least 0.5% of the characters. *Title* = per slide, the topmost line among
  lines at least 70% of the biggest non-numeric line, then the median over slides; it can pick a big statement or a
  card heading on a slide without a title. *Body* = the step with the most characters (on a chart- or table-heavy deck
  this can be the table text). *Subtitle* = the most used step between 1.12 x body and 0.92 x title. *Caption* = the
  smallest step under body with at least 2% of characters. *Big numerals* = runs that are mostly digits and at least
  1.5 x body. Weight comes from the font name (or the Type 3 descriptor); faces with a non-standard name may default to
  400. Tracking is the median gap between a glyph's advance and the next glyph's origin, in em; kerning shows up as noise
  of about 0.01 em.
- **Line length:** lines within 12% of the body size; "wrapped" lines are those that are not the last line of a block of
  two or more lines. Blocks are MuPDF blocks re-split by size and spacing; a centered or justified paragraph and a
  table row are both "lines".
- **Objects per slide:** text blocks + all images + drawn shapes (page-size backgrounds excluded; small shapes under 60 pt
  that touch are merged into one object, so an icon is one object but a chart's small bars may also merge).
- **Empty area:** *boxes* = share of a 4 pt grid not covered by a text line box, a picture (except one covering 90% of
  the page or more) or a drawn shape under 90% of the page; *raster* = share of 16 px cells (at 1280 wide) that are flat
  (spread <= 6 levels) and within 12 RGB units of the slide's modal color. A large flat panel in another color counts
  as content in both.
- **Margins:** from the slide edge to the nearest visible text box (all text, and "main" text >= 0.8 x body), median
  over the deck. Pictures and shapes are not counted (a slide with a left photo has a large left text margin). Text
  boxes are MuPDF's glyph boxes, which include the font's ascent, so the top margin is a few points smaller than the
  distance to the cap height.
- **Title position:** the title line's block box on content slides (not the first and last); SD in pt;
  "repeat" = share of content slides within 8 pt of the modal position. Varying layouts make the SD large by design.
- **Left edges:** distinct left edges (4 pt tolerance) of text blocks with 2+ characters per slide; centered text adds
  edges.
- **Gutters:** horizontal gaps of 4-144 pt between same-row (top within 10 pt), similar-height (within 25%) cards,
  pictures, or, when a slide has fewer than two of those, text blocks. A chart's bars and table columns can count.
- **Colors:** clustered with CIE76 distance < 10, heaviest first. *Raster colors* exclude picture areas and count colors
  holding at least 1% of the remaining area (a slide that is all picture has 0). Antialiasing and soft shadows can add a
  color; gradients add several.
- **Contrast:** WCAG 2 ratio between the run's color (blended with the background by its opacity) and the modal color
  of the raster in the run's box among pixels not close to the text color. Over a photo the "background" is the photo's
  modal color, which can be optimistic or pessimistic. A raster check (98th-percentile pixel against the same
  background) is stored per run as `contrast_raster`. "Below WCAG" uses 4.5:1, or 3:1 for 18 pt+ or 14 pt+ bold at the
  540-pt scale, a convention, since a slide's viewing size is unknown.
- **Dark slide:** relative luminance of the background under 0.179 (where white and black text contrast equally); the
  background is the modal raster color, or the mean color when pictures cover half the slide and no color holds 25%.
- **Pictures:** images of at least 1% of the slide; visible region measured by rendering with the image replaced by
  flat magenta (sees every clip); "full-bleed" = the visible box touches two or more edges; "corners cut" = at least one
  2 x 2 px corner of the visible box is not image (a corner covered by other content also counts); "shaped by alpha" =
  the soft mask is transparent in a corner. An alpha-shaped picture still counts as full-bleed if its box touches.
- **Page number and eyebrow:** a 1-3 digit run no bigger than 1.2 x body in the outer band (140 pt from left/right, 80
  pt from top/bottom) at the same place (16 pt cells) across slides; an eyebrow is the first small non-numeric run (at
  most 70% of the title size) ending at most 90 pt above the title, at the same place (12 pt cells).
- **Difference size** in `comparison.md`: (OPF median - dataset median) / the dataset's interquartile range of deck
  values (10% of the median when the IQR is 0). Metrics where the dataset IQR is tiny (eyebrow and page-number
  recurrence) get huge sizes; the ranked list in `comparison.md` is chosen by visual weight with this number as a guide.
