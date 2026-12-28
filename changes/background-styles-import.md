---
type: fixed
packages: [pptx]
---
Slides whose Background Style was changed in PowerPoint import with colors that still follow the scheme:
- The background of such a slide (`p:bgRef` with a scheme color) is a theme background or a variant instead of a fixed hex color. Style 2 and style 3 on a slide of the other tone, which PowerPoint stores as its light or dark color map with a `bg2` background, import as `design.variant` `light2` and `dark2`.
- Title, list and quote text that took the new style's text color imports as inherited text. It used to come back with that color as a fixed hex, unreadable once the slide returned to another background. A color set by the author stays.
- A plain accent background imports as that accent (`{ "type": "solid", "color": "accent2" }`), with its opacity, instead of the hex it resolves to.
