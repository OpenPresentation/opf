# E187 s-07 (closing statement): notes

Files: `E187.opf.json`, `assets/glyph.png`, `render/s.png`, `compare/s-07.png`, `E187.pptx`, `draft.json`, `validate.json`, `pptx.json`.

## Fonts and colors
- Original (measured): Arimo Bold 60 pt (Proxima Nova elsewhere in the deck).
- Used: Arimo Bold (bundled, the same family).
- Colors: linear gradient left to right #FD297C to #FE7557, white glyph and text.

## What OPF made easy
- The gradient background (`angle: 0`), a contained picture and a 60 pt bold run in a column composition.

## Gaps (all on s-07)
- New (R): a custom layout `direction: column` with a media region (size 0.42) before the title region drew the picture over the whole slide with the title across it (probe `tools2/rc/g6/probe/layout187.opf.json`, `out/layout187.png`); no title below a picture otherwise (titlePosition top|start), so the statement is a text block and the slide warns missing title (G49).
- G08 line spacing; G43 the group sits about 30 px high.
