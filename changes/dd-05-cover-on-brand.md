---
type: changed
packages: [gallery, render, pptx]
drawing: ["layouts:cover"]
---
DD-05 (output-changing for slides on the `cover` layout): the default `cover` record names `design.variant: "brand"`, as `closing` does, so a cover draws on the scheme's deep dark ground (dark2, or dark1 where the deck is already on dark2) with light text instead of on the content ground, and PowerPoint's own Cover layout carries it. `section` (accent1), `statement` and `quote` (`surface`, light2 on a light deck) and `closing` (`brand`) already named theirs; a slide's own `design.variant` or `design.background` and a fixed deck background still win. The `cover` layout preview is regenerated.
