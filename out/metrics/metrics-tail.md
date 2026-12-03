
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
