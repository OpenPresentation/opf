# D11 recreation notes (lesson plan, warm cream, multi-accent)

Recreated: s-01, s-03, s-04, s-05, s-08, s-09, s-11 (7 of 12). Deck `D11.opf.json`; renders `render/s-N.png` in that order; `compare/s-NN.png`; PPTX `D11.pptx`, `pptx-x/`, `pptx-summary.txt`, `pptx-report.json`. Placeholders `assets/` are my own line-art doodles and flat fills.

## Fonts and colors
- Original (`out/D11.fonts`): Literata Medium (serif headings), Google Sans Flex Regular/Medium (body).
- Used: Lora (headings; set regular with `bold: false` on the cover, no medium face), Figtree (body).
- Colors (measured): cream background #F7F0E4, yellow #EFBF64, sage #A4A98D, lilac #D1C4D4, salmon #D99B88, terracotta #C96D4B, blue #6B9BCC, text #0A0A0A / #4A4A4A. Set as one custom scheme (accent1-6); per-slide backgrounds as hex.

## What worked well
- One color scheme with six accents covered every colored element (chevrons, badges, table fills).
- `layout: timeline` drew an alternating above/below timeline from six events in 31 lines.
- `listStyle: rows` + `numbering` gave the ruled numbered list of s-09 (native PowerPoint numbering).
- Overlay badges `at: {block, edge: top, offset}` follow each card or chevron wherever composition puts it (s-05, s-08).
- `wedgeRectCallout` with `adjust` drew the speech bubble (s-11), native in PPTX.

## Gaps (slide that showed it)
1. **Shape text alignment and growth**: chevron labels centered and grown to one large sibling size (s-08). F/R.
2. **Per-entry color and numbered markers** in timeline, chevrons and numbered lists (s-04, s-08, s-09). F.
3. **Table**: no fixed column widths, no cell spacing, no picture in a cell, rows do not fill height (s-03). F.
4. **Card height and badge inset**: cards in a row stretch to full height; a badge straddling the card overlaps its heading (s-05). R/F.
5. **Quote styling**: no centered alignment or hanging accent quote marks; `layout: quote` changed the slide surface and put the title inside the bubble (s-11). F/R.
6. **Layout chevrons** cannot take descriptions or per-step colors, so the slide was built from groups (s-08). F.
7. **Heading weight**: medium weight not reachable (s-01). F.
8. **variant accentN + contentBox** made cards transparent outlines (s-05). R.

## PPTX
Findings: `pptx/native-body-fallback` (the cover's wrapped title became separate text boxes, not the Title placeholder) and `pptx/typeface-not-office-safe` (Figtree, Lora). All objects native: three `a:tbl`, chevron/ellipse/wedgeRectCallout presets, `buAutoNum` numbering, pictures for the two placeholders.

## Predicted grades for slides not recreated
- s-02 (objectives list with small colored icon chips + square picture card): **close**, icon chip color per entry and picture card inset (F).
- s-06 (2x2 numbered list + blue panel with illustration bleeding to the edge): **close**, colored square numbers (F); panel via placement works.
- s-07 (square picture on a yellow tile + question with rule and notes): **close**, the tile behind the picture needs a back overlay (F).
- s-10 (four icon cards with colored icon chips on yellow): **close**, icon chip style/size (F).
- s-12 (split: sage panel with illustration, yellow panel with heading, rule and short lists): **close**, rule and panel colors via overlays (F).
