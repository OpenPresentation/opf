# E027 s-01, s-08 (startup pitch): notes

Files: `E027.opf.json`, `render/`, `compare/`, `E027.pptx`, `draft.json`. Scripts: `tools2/rc/g2/e027_s01.py`, `assets.py`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Display (title, statement) | Frick 0.3 Regular (Type3), a heavy grotesque | Arial Black (rendered by OPF as Montserrat Black; PowerPoint has Arial Black) |
| Body, dates, eyebrow | Inter 28pt Regular/Bold | Roboto |

Colors: background #1B1B1B, white text, cyan #00CDF6, yellow #E8C534, red-orange #FF3D00, pink #F5B5E8 fading to #2A2228.

## What OPF made easy

- s-01: masked pictures with presets (`round2SameRect`, `round1Rect`), native in PPTX as picture placeholders; custom paths in a 0..1 box with elliptical arcs give exact quarter- and half-round shapes; linear gradient fills native.
- A custom layout of keep-empty spacer regions in three nested splits places two pictures within a few pixels of the original.
- s-08: tag + long title + groups with icons compose natively; chips are solid accent with a dark glyph on the dark slide, as in the original.

## Gaps

- G06 (F): display title. s-01 needed a text block with run fontSize in a custom region (the slide has no title: `opf/missing-slide-title`). A slide title run of 109 pt drew at about 60 px. s-08: five-line statement at 34 px, and a 30 pt run made it smaller.
- new (R): a word wider than its text box is broken mid-word with no hyphen ('INVEST/OR', 'VENTUR/E') instead of being reported.
- G17 (F): pictures cannot be overlays among the flat shapes; the layout workaround keeps the art inside the content box (15 px shift).
- G48 (F): round1Rect radius capped at half the short side; custom paths needed.
- G08 (F): eyebrow forced to bold tracked caps.
- G09 (R): in icon groups the date becomes a small caps eyebrow; one run-sized block per group makes every icon drop (`opf/icon-dropped`) though the slide has room (G16-like). An items list keeps icons but draws gray cards with the icon beside the date.
- G13 (F): chip size fixed (55 px vs 88 px).

## Techniques worth reusing

Spacer regions (`empty: keep`) as a positioning grid for pictures; overlays measured against the rendered picture boxes; heavy display through a proprietary family name that OPF maps to a bundled heavy face.
