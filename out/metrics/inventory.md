# Structural inventory of the dataset (from the PDFs)

Produced by `tools/inventory.py` (PyMuPDF 1.26.5) over `pdf/D01.pdf` ... `pdf/D17.pdf`; per-slide detail in
`inventory.json`. Everything here is **measured** unless marked otherwise. Lengths are pt on the 960 x 540 pt page.

## Headline facts (measured)

- 17 decks, 198 pages, every page 960 x 540 pt. No form fields, no embedded files, no optional-content layers, no
  annotations other than 14 URI links (in 5 decks), no document outline. Every font is embedded.
- **Text is real text everywhere.** 49,145 visible characters: 33,512 (68%) in TrueType/CID fonts and 15,633 (32%) in
  Type 3 fonts. The Type 3 fonts (26 font programs, in 8 decks; 88-100% of the text of D01, D05, D14, D15, D16) carry a
  ToUnicode map, so their text extracts with position, size and font. MuPDF reports them as `Unnamed-T3` with no color;
  `tools/pdfslide.py` names each Type 3 run by matching its (code, character) pairs against each Type 3 font's
  ToUnicode map (the descriptor gives the real name, e.g. `...-Bold`, and `FontWeight`), and takes its visible color
  from the glyph procedures, which MuPDF draws as 15,656 filled paths under the runs. Those paths are counted as
  glyphs, not drawings. This is what Poppler's "Bad bounding box in Type 3 glyph" was about: the Type 3 FontBBox is
  written upside down (y flipped), harmless for rendering.
- **Outlined text and raster text:** no deck draws a title or paragraph as paths without text. 153 small filled
  free-curve paths lie outside any text box (candidates for outlined glyphs); by their size and placement they are most
  likely icons, chart marks and decorative shapes (inferred, not checked one by one). Text inside pictures (screenshots of products, photos of signs) is
  not text and cannot be counted without OCR (no OCR engine on this machine): **not measured**.
- 28 characters (0.06%) are Type 3 text with no glyph path found under them (inferred: spaces or glyphs with empty
  procedures): ignored.
- **Fonts:** 68 font programs across the decks, 3-6 per deck (list at the end); mostly sans-serif families, with serif
  display faces in a few decks (D07 titles, seen); one icon font drawn as text (a symbol font with ligature names), which
  the metrics treat as icons, not text.
- **Pictures:** 217 placed images (189 at >= 1% of the page); 39 cover >= 90% of the page (full-slide backgrounds or
  full-bleed photos). Median effective resolution 233 ppi at 960 x 540 pt (69 pictures under 150 ppi). 127 are cropped
  by a clip, 72 have their corners cut by a non-rectangular clip (rounded rectangles, circles: measured by rendering,
  see the method note), 68 carry a soft mask, of which 32 have transparent corners (the alpha mask itself shapes the
  picture, e.g. organic outlines in D03).
- **Vector drawings (excluding Type 3 glyphs):** 3,048 paths: 1,025 rectangles (incl. page backgrounds), 406 rounded
  rectangles, 339 circles/ellipses, 845 straight lines, 172 polygons (triangles, arrows, chevrons), 256 free curves
  (icons, arcs of donut/ring charts, blobs). Stroke widths cluster at 0.75 pt (651 strokes), 1.5 pt (209), 2.25 pt (104).
  No dashed strokes. 47 shadings (gradients) in 7 decks. Transparency: many fills and strokes at opacity < 1 (tints over
  pictures, faint grid lines); 17 transparency groups with opacity < 1; no blend mode other than Normal.
- **Clip paths:** 972 unique clips per page, 198 of them curved; most are the writer's per-object bounds (one clip per
  shape box), the curved ones crop pictures and cards.

## What a PDF cannot tell (the study brief asked for these)

From PDF structure alone there is **no** slide master, slide layout or placeholder (a title is just the biggest text
near the top), no autofit or text-box settings (only where the glyphs ended up), no paragraph or list structure (a
bullet is a glyph or a small circle next to text), no animations, transitions, speaker notes, sections, comments or
hidden slides, no SmartArt as an object, no chart as an object (a chart is lines, rectangles, arcs and text; its data
are not recoverable as data), no table as an object (cells are rectangles and text), no grouping of shapes, no shape
names or alt text, no theme (color or font scheme slots: only the colors and fonts used), and no picture crop as a
separate property from the clip. Effects such as shadows or glows would be baked into pictures or shadings; none were
identified as such.

## Method notes and known weaknesses

- Path kinds are classified geometrically: a rounded rectangle is straight axis-aligned edges on its box with curves
  only in the corners (the writer draws each corner as 8 Bezier segments); an ellipse has all segment ends on the
  inscribed ellipse. A pill or a rounded rectangle without straight edges counts as an ellipse or a curve.
- "Corners cut" for a picture is measured by rendering: each image is replaced in a scratch, never-saved copy of the
  document by flat magenta, and the changed pixels are its visible region (this sees every clip, whatever the
  content-stream structure). A picture whose corner is covered by other content also counts as cut.
- Blocks and lines are MuPDF's, re-split where the font size changes by more than 10% (MuPDF merged a callout with
  the numeral beside it, e.g. D14 s-05).
- "Outlined glyph candidates" is a heuristic; it over-counts icons.

## Tables


### Structure

| deck | slides | page | font_programs | type3_fonts | chars | pct_type3 | outlined_cand | spans | blocks | lines | words |
|---|---|---|---|---|---|---|---|---|---|---|---|
| D01 | 12 | 960x540 | 4 | 3 | 2491 | 88.6 | 12 | 387 | 126 | 166 | 409 |
| D02 | 11 | 960x540 | 3 | 1 | 3716 | 38.1 | 3 | 368 | 105 | 185 | 522 |
| D03 | 11 | 960x540 | 3 | 0 | 3511 | 0.0 | 23 | 209 | 119 | 205 | 461 |
| D04 | 12 | 960x540 | 4 | 0 | 3491 | 0.0 | 0 | 263 | 193 | 233 | 549 |
| D05 | 10 | 960x540 | 6 | 6 | 3498 | 100.0 | 0 | 586 | 135 | 193 | 554 |
| D06 | 15 | 960x540 | 3 | 0 | 3755 | 0.0 | 26 | 224 | 126 | 205 | 543 |
| D07 | 12 | 960x540 | 4 | 0 | 2852 | 0.0 | 15 | 197 | 151 | 185 | 404 |
| D08 | 10 | 960x540 | 6 | 0 | 1378 | 0.0 | 7 | 129 | 108 | 126 | 247 |
| D09 | 11 | 960x540 | 3 | 0 | 2259 | 0.0 | 8 | 149 | 101 | 149 | 341 |
| D10 | 12 | 960x540 | 4 | 2 | 2678 | 44.9 | 4 | 318 | 138 | 192 | 398 |
| D11 | 12 | 960x540 | 3 | 1 | 3335 | 12.2 | 10 | 246 | 115 | 166 | 530 |
| D12 | 14 | 960x540 | 4 | 1 | 4001 | 0.1 | 13 | 234 | 134 | 229 | 571 |
| D13 | 11 | 960x540 | 3 | 0 | 1616 | 0.0 | 5 | 113 | 106 | 113 | 278 |
| D14 | 12 | 960x540 | 5 | 5 | 2435 | 100.0 | 5 | 451 | 135 | 173 | 406 |
| D15 | 10 | 960x540 | 4 | 4 | 1928 | 91.0 | 9 | 356 | 90 | 115 | 357 |
| D16 | 11 | 960x540 | 4 | 3 | 2778 | 97.6 | 3 | 422 | 125 | 156 | 421 |
| D17 | 12 | 960x540 | 5 | 0 | 3423 | 0.0 | 10 | 192 | 141 | 180 | 542 |
| **all** | 198 | 960x540 | 68 | 26 | 49145 | 31.8 | 153 | 4844 | 2148 | 2971 | 7533 |

### Pictures

| deck | images | img_ge1pct | img_cropped | img_curved | img_smask | img_smask_shaped | img_ppi_med |
|---|---|---|---|---|---|---|---|
| D01 | 13 | 12 | 1 | 2 | 4 | 3 | 310.0 |
| D02 | 8 | 8 | 3 | 4 | 2 | 1 | 160.0 |
| D03 | 4 | 4 | 4 | 0 | 1 | 1 | 396.0 |
| D04 | 14 | 6 | 12 | 10 | 9 | 0 | 300.0 |
| D05 | 22 | 17 | 18 | 9 | 1 | 1 | 72.0 |
| D06 | 14 | 14 | 8 | 7 | 10 | 9 | 314.0 |
| D07 | 11 | 10 | 7 | 2 | 1 | 1 | 237.0 |
| D08 | 10 | 10 | 5 | 4 | 3 | 3 | 253.0 |
| D09 | 9 | 9 | 6 | 0 | 4 | 0 | 204.0 |
| D10 | 13 | 13 | 8 | 1 | 4 | 0 | 136.0 |
| D11 | 6 | 6 | 2 | 0 | 4 | 4 | 267.0 |
| D12 | 17 | 17 | 6 | 7 | 12 | 1 | 288.0 |
| D13 | 15 | 15 | 13 | 6 | 1 | 0 | 305.0 |
| D14 | 12 | 12 | 6 | 1 | 4 | 0 | 211.0 |
| D15 | 10 | 10 | 6 | 4 | 2 | 2 | 244.0 |
| D16 | 29 | 29 | 22 | 15 | 0 | 0 | 72.0 |
| D17 | 10 | 9 | 0 | 0 | 6 | 6 | 316.0 |
| **all** | 217 | 201 | 127 | 72 | 68 | 32 | med 253 (72-396) |

### Vector drawings

| deck | paths | rect | roundrect | ellipse | line | polygon | curve | stroked | dashed | translucent | shadings | groups | blend_non_normal | clips | clips_curved |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D01 | 177 | 40 | 29 | 19 | 62 | 4 | 23 | 79 | 0 | 70 | 0 | 8 | 0 | 59 | 6 |
| D02 | 93 | 32 | 19 | 14 | 17 | 5 | 6 | 25 | 0 | 21 | 0 | 2 | 0 | 39 | 13 |
| D03 | 165 | 51 | 11 | 30 | 18 | 14 | 41 | 44 | 0 | 18 | 0 | 14 | 0 | 92 | 23 |
| D04 | 364 | 123 | 53 | 26 | 124 | 38 | 0 | 174 | 0 | 185 | 0 | 58 | 0 | 114 | 24 |
| D05 | 125 | 25 | 23 | 25 | 44 | 8 | 0 | 64 | 0 | 39 | 17 | 24 | 0 | 31 | 10 |
| D06 | 216 | 89 | 32 | 30 | 11 | 24 | 30 | 44 | 0 | 24 | 0 | 8 | 0 | 79 | 26 |
| D07 | 213 | 64 | 35 | 19 | 61 | 5 | 29 | 80 | 0 | 70 | 1 | 1 | 0 | 55 | 6 |
| D08 | 136 | 94 | 23 | 3 | 4 | 0 | 12 | 58 | 0 | 5 | 0 | 3 | 0 | 37 | 14 |
| D09 | 131 | 60 | 8 | 24 | 6 | 16 | 17 | 25 | 0 | 12 | 0 | 25 | 0 | 61 | 9 |
| D10 | 193 | 58 | 48 | 18 | 39 | 19 | 11 | 65 | 0 | 43 | 5 | 27 | 0 | 47 | 5 |
| D11 | 128 | 77 | 0 | 21 | 12 | 6 | 12 | 41 | 0 | 11 | 0 | 4 | 0 | 39 | 0 |
| D12 | 224 | 59 | 51 | 8 | 88 | 4 | 14 | 96 | 0 | 87 | 0 | 8 | 0 | 86 | 23 |
| D13 | 128 | 48 | 9 | 14 | 32 | 14 | 11 | 60 | 0 | 25 | 2 | 1 | 0 | 41 | 8 |
| D14 | 207 | 78 | 11 | 17 | 88 | 4 | 9 | 101 | 0 | 94 | 0 | 4 | 0 | 56 | 1 |
| D15 | 172 | 28 | 17 | 26 | 80 | 9 | 12 | 98 | 0 | 77 | 2 | 2 | 0 | 44 | 13 |
| D16 | 150 | 46 | 16 | 20 | 63 | 0 | 5 | 74 | 0 | 68 | 20 | 32 | 0 | 30 | 5 |
| D17 | 226 | 57 | 21 | 25 | 97 | 2 | 24 | 122 | 0 | 119 | 0 | 6 | 0 | 62 | 12 |
| **all** | 3048 | 1029 | 406 | 339 | 846 | 172 | 256 | 1250 | 0 | 968 | 47 | 227 | 0 | 972 | 198 |

### Links, annotations and other objects

| deck | links | annots | fields | embedded_files | layers |
|---|---|---|---|---|---|
| D01 | 0 | 0 | 0 | 0 | 0 |
| D02 | 4 | 0 | 0 | 0 | 0 |
| D03 | 0 | 0 | 0 | 0 | 0 |
| D04 | 0 | 0 | 0 | 0 | 0 |
| D05 | 0 | 0 | 0 | 0 | 0 |
| D06 | 2 | 0 | 0 | 0 | 0 |
| D07 | 0 | 0 | 0 | 0 | 0 |
| D08 | 0 | 0 | 0 | 0 | 0 |
| D09 | 3 | 0 | 0 | 0 | 0 |
| D10 | 0 | 0 | 0 | 0 | 0 |
| D11 | 0 | 0 | 0 | 0 | 0 |
| D12 | 3 | 0 | 0 | 0 | 0 |
| D13 | 0 | 0 | 0 | 0 | 0 |
| D14 | 0 | 0 | 0 | 0 | 0 |
| D15 | 0 | 0 | 0 | 0 | 0 |
| D16 | 2 | 0 | 0 | 0 | 0 |
| D17 | 0 | 0 | 0 | 0 | 0 |
| **all** | 14 | 0 | 0 | 0 | 0 |

### Font programs (name | type | embedded: number of decks)

- Inter28pt-Medium|Type0|emb: 4
- Inter28pt-Regular|Type0|emb: 3
- Inter28pt-SemiBold|Type0|emb: 2
- Lato-Regular|Type0|emb: 2
- NunitoSans10pt-Bold|Type0|emb: 2
- Quicksand-Bold|Type0|emb: 2
- Sentient-Bold|Type3|emb: 2
- Sentient-Medium|Type3|emb: 2
- CabinetGrotesk-Black|Type3|emb: 1
- CabinetGrotesk-Bold|Type3|emb: 1
- CabinetGrotesk-Regular|Type3|emb: 1
- ClashGrotesk-Semibold|Type3|emb: 1
- DMSans-Regular|Type0|emb: 1
- EBGaramond-SemiBold|Type0|emb: 1
- Epilogue-Bold|Type0|emb: 1
- Epilogue-Regular|Type0|emb: 1
- Epilogue-SemiBold|Type0|emb: 1
- Fraunces72pt-SemiBold|Type0|emb: 1
- FunnelDisplay-Medium|Type0|emb: 1
- FunnelDisplay-Medium|Type3|emb: 1
- GoogleSansFlex120pt-Medium|Type0|emb: 1
- GoogleSansFlex120pt-Regular|Type0|emb: 1
- GothamBold|Type0|emb: 1
- GothamMedium|Type0|emb: 1
- IBMPlexSans-Medium|Type0|emb: 1
- IBMPlexSans-Regular|Type0|emb: 1
- IBMPlexSans-SemiBold|Type0|emb: 1
- Inter28pt-Bold|Type0|emb: 1
- LTSuperior-Bold|Type3|emb: 1
- LTSuperior-Medium|Type3|emb: 1
- LTSuperior-Regular|Type3|emb: 1
- LTSuperior-SemiBold|Type3|emb: 1
- LTSuperiorMono-Bold|Type3|emb: 1
- LTSuperiorMono-Medium|Type3|emb: 1
- Lekton-Regular|Type0|emb: 1
- Literata-Medium|Type3|emb: 1
- MaterialSymbolsOutlined-Regular|Type3|emb: 1
- MonaSans-Bold|Type0|emb: 1
- NotoSansCJKjp-Regular|Type3|emb: 1
- NotoSerif-Bold|Type0|emb: 1
- NotoSerif-Medium|Type0|emb: 1
- NotoSerif-SemiBold|Type0|emb: 1
- NunitoSans10pt-Medium|Type0|emb: 1
- Poppins-Bold|Type0|emb: 1
- Poppins-Regular|Type0|emb: 1
- RadioCanadaBig-Bold|Type0|emb: 1
- RadioCanadaBig-Regular|Type0|emb: 1
- RadioCanadaBig-SemiBold|Type0|emb: 1
- Roboto-Bold|Type0|emb: 1
- Satoshi-Bold|Type3|emb: 1
- Satoshi-Medium|Type3|emb: 1
- Satoshi-Regular|Type3|emb: 1
- Sentient-Regular|Type3|emb: 1
- SourceSansPro-Regular|Type0|emb: 1
- Switzer-Bold|Type3|emb: 1
- Switzer-Medium|Type3|emb: 1
- Switzer-Regular|Type3|emb: 1
- Switzer-Semibold|Type3|emb: 1

