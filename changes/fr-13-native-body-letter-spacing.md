---
type: fixed
packages: [pptx]
native: none
native-reason: Only the opt-in native body (bodyText "native") changes, and no deck of the native-app corpus exports with it.
---
FR-13: the PPTX export's native body (`bodyText: "native"`) keeps a block's `letterSpacing`: every run of the Body placeholder (and the placeholder's default run) carries it as `spc` in hundredths of a point at the run's size, as the measured line boxes write it. It was dropped with no diagnostic, so PowerPoint drew the text unspaced and could take a word up onto an earlier line; the native wrap check already measured core's lines with the spacing. A run's own `letterSpacing` still keeps the measured shapes.
