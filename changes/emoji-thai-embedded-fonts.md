---
type: fixed
packages: [render]
---
Emoji and one Thai and Lao vowel no longer go missing where fonts are embedded (output-changing for slides that have them). An SVG with embedded faces drew gaps for emoji, because cutting Noto Color Emoji to the slide's characters dropped its color tables; the cut face now keeps the COLRv1 and OT-SVG glyphs it needs, about 100 to 300 KB on a slide with emoji. The vowel am (U+0E33, U+0EB3) keeps the two letters browsers split it into. A vector PDF left emoji out without a word; it now draws them in one color with Noto Emoji, like the PNG, and reports `pdf-glyph-missing` when no loaded face has them.
