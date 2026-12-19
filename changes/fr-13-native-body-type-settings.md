---
type: changed
packages: [pptx]
native: none
native-reason: Only the opt-in native body (bodyText "native") changes, and no deck of the native-app corpus exports with it; the PowerPoint pass of this change is run by hand on its evidence deck.
---
FR-13: with the native body on (`bodyText: "native"`, `--body-text native`), a paragraph or simple list that uses FR-13's type settings is written into PowerPoint's Body placeholder carrying them, instead of falling back to one text box per line: `lineSpacing` as the paragraphs' exact line spacing, `paragraphSpacing` as space before each later paragraph, a numeric `fontWeight` as the weight's face (as the line boxes write it), `letterSpacing` on the block or on a run as `spc`, and `caps` as `cap="all"` or `cap="small"`. The native wrap check measures core's lines with the same settings, so a paragraph whose line break is too close to call still keeps its line boxes (`native-body-fallback`, reason `tight-wrap`). The default export is unchanged.
