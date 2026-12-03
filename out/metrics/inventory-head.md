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

