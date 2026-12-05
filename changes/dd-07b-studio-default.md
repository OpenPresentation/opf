---
type: changed
packages: [opf, render, pptx, editor]
native: [technical/minimal#1, technical/chart-type-sampler#1]
---
DD-07b: a deck that names no theme draws as `studio`, the gallery's default theme. The engine defaults (`spec/reference/engine-defaults.json`, exported as `ENGINE_DEFAULT_THEME`, `ENGINE_DEFAULT_COLOR_SCHEME` and `ENGINE_DEFAULT_FONT_SCHEME`) are now the drawing fields of the `studio` theme (an off-white `light1` background at widescreen, with its variants), the `studio` color scheme and the `figtree` font scheme, in place of the former `minimal` theme's navy `dark2` background, the pre-DD-01 `cool-horizon` slots and Aptos. The same holds for a theme, color scheme or font scheme reference that resolves nowhere. The preview, pagination, the validator, the editor and the PowerPoint export all read the one default, with or without the gallery registered; a deck with no theme and the same deck with `design.theme: "studio"` compose, preview and export the same slides (only the exported theme's name differs). A deck that wants the former look names its theme (`night` for the dark one) and its schemes.
