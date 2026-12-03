# E103 s-01, s-09 (photo-band cover; quote with a pinned attribution)

Files: `E103.opf.json` (built by `tools2/rc/g7/E103.py`), `render/`, `compare/`, `E103.pptx` (`pptx-convert.txt` holds the export report), `draft.json`. Placeholder pictures in `assets/` are Pillow gradients (`tools2/rc/g7/assets.py`); nothing was taken from the originals. PPTX structure read from the XML with `tools2/rc/g7/pptxscan.py`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| All text | Google Sans Flex Regular / Medium | Figtree Regular |

Colors (measured): ink #171715, secondary #595756; s-09 background #D5E1E1, quote marks #40372E, footer rule #9DA6A6.

## What OPF made easy

- s-01 in 40 lines: image block `placement: {edge: top, size: 0.633}`, a title run with `bold: false, fontSize: 67.5` and a subtitle. One-line display title at 67.5 pt is honored.
- s-09: quote text runs (`bold: false, fontSize: 39.4`), centered with the slide's `contentAlignment`; slide number in the footer as a native field.

## Gaps

- s-01: content inset fixed (title about 19 px further in). A custom layout with a bled media region in a column drew the picture over the whole slide and dropped the title (R, new; the placement route works).
- s-09: G51 quote marks (no color, size or hanging). G43 the quote sits high in its region despite `anchor: middle`; the attribution group (square portrait + name/role) needed a custom layout with a spacer, and its text is centered (slide-level alignment) with the picture lower than the text. G11 footer rule is an overlay line. G08 no medium weight. Slide number reads 2 in this two-slide deck.

## Techniques worth reusing

- A bottom-end attribution: layout `column [ body, row-split(auto) [ spacer(empty keep) , attrib ] ]`.
