---
type: added
packages: [opf, render, pptx, editor]
native: [technical/text-align#1, text-align#2, text-align#3]
---
Horizontal text alignment (FR-17). `align` (`start`, `center`, `end`) on a text, metric or shape block and on an overlay shape sets where its text sits; the block wins over the design's `contentAlignment`, and in a right-to-left deck `start` is the right edge. A text run's `align` aligns its own paragraph (the first run in it that sets one), so a quote can be centered over an attribution at the end edge inside one shape. Shape and overlay text is still centered unless `align` is given, so existing decks draw and export as before. A list, bullets, picture or group with `align` is one located error (`opf/align-unsupported-payload`). The SVG preview and the PPTX export write `algn` on the paragraphs (with `rtl` for right-to-left paragraphs); the PPTX import reads shape and overlay `align` and per-paragraph run alignment back. The editor's shape controls gain a Text alignment select.
