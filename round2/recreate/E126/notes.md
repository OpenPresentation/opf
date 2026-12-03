# E126 s-25 (picture band and statement): notes

Files: `E126.opf.json`, `assets/band.png`, `render/s.png`, `compare/s-25.png`, `E126.pptx`, `draft.json`, `validate.json`, `pptx.json`.

## Fonts and colors
- Original (measured): Raleway Black (statement, 56 pt), Raleway Regular (small line, 20 pt).
- Used: Raleway Bold and Regular (Black is not bundled).
- Colors: white slide, orange #FF702C statement, navy #00143F small line.

## What OPF made easy
- `placement: {edge: top, size: 0.475}` gives the band in one line; a text block with two runs (20 pt navy, 56 pt bold orange) is drawn at the asked sizes.

## Gaps (all on s-25)
- G06 the statement cannot be the title at 56 pt (title run drawn about 30 pt), so the slide has no title.
- G18 thin margin around the band faked with three white overlays.
- G08 no black weight; plain kicker above the statement only as a run.
