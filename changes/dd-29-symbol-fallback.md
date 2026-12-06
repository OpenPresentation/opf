---
type: fixed
packages: [render, pptx]
---
DD-29 (output-changing for slides whose text holds a symbol its face lacks, and for list bullets their face lacks): a
character the run's face lacks, such as an arrow, an operator, a check mark, a star or a geometric shape (U+2190 to
U+2BFF and the symbol planes), draws from the first loaded face of the glyph fallback chain that has it (Noto Sans, Noto
Sans Math, Noto Sans Symbols 2, Noto Sans Symbols) instead of failing with `missing-glyph`, and measurement, SVG, PNG and
PDF use that face. Such text reports the `Zsym` script, so `scripts: 'auto'`, `fonts.ensure` and the browser's
`ensureScripts` load the symbol faces it needs; without them `missing-glyph` names what to load (`details.scripts:
['Zsym']`). A list bullet its face lacks is drawn in Arial (previewed with Arimo) when that has it, else along the same
chain, and the PPTX writes that family as its `a:buFont`, so PowerPoint and the preview draw one glyph (opf#1636; new
`scriptFonts.bulletFace`, `BULLET_FONT_FAMILY` and `hasSymbolNotation`). Text runs keep the deck's font names. Under `substitutionPolicy:
'visual'` the `base` pack previews a deck that names no font scheme: the engine default font scheme's families (Figtree) draw
with Roboto, their declared visual alternate, reported as a visual substitution; under the metric policy that deck still
fails with `font-unavailable`.
