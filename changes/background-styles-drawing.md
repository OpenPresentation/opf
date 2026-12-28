---
type: changed
packages: [opf, render, pptx, editor]
---
Diagrams, gauges and cards stay visible on every background, the way PowerPoint draws its own:
- The nodes of a diagram keep the scheme's first accent and have a thin outline in `light1` on every background. The outline used to be the slide's background color, so a diagram on a slide in its own color showed only its text. The front cards of a hierarchy are `light1` with `dark1` text, and the lines of a tree take the text color where the accent is hard to see (under 3:1).
- The value arc of a gauge has the same `light1` outline, like the slices of a PowerPoint doughnut chart.
- On the `light2` variant cards are `light1` instead of the slide's own color: its map is now `bg2 = light1`. PowerPoint files that carry the earlier map still import as `light2`.
- `arrangementPaint` (`@openpresentation/opf/composition`) takes the color scheme as a fifth argument, and `metricGaugeDrawing` takes `light`, the scheme's `light1`. New: `arrangementText`, the text color on a node and the fill under it.
- A word in a named color (`positive`, `negative`, ...) in a diagram is made readable against its node, not against the slide.
