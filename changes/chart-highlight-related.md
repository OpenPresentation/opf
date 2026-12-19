---
type: added
packages: [opf, render, pptx, editor]
---
A related tier in chart highlights: `highlight.related` names the series and categories that belong with the highlighted mark (the second tier of a story), and they are drawn in a related color between the highlight color and the muted color. The default is the chart's own highlight color mixed halfway towards the background (a neutral stronger than the muted color when the highlight color is too pale to step down), so it follows the story color in any color scheme. A sixth named color, `related`, sets one for the whole deck in the color scheme, and `highlight.relatedColor` sets it for one chart. The preview and the PPTX export draw it on every chart type that takes a highlight except the stock chart and the sunburst. Decks without `highlight.related` draw exactly as before.
