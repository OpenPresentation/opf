---
type: changed
packages: [pptx]
native: none
native-reason: The PowerPoint pass of this change is run by hand on its evidence deck (three cover slides); no deck of the native-app corpus measures a subtitle placeholder yet.
---
FR-13: a cover's subtitle is PowerPoint's Subtitle placeholder (`<p:ph type="subTitle" idx="1"/>`), as its title is the Title placeholder, so PowerPoint's Outline view, Reset and Change Layout treat it as the slide's subtitle. It is bound on a slide whose layout declares one (the cover and section layouts and every other opener), at its measured position and size, by the title's rules: a one-line subtitle is its measured line, and a wrapped one is one box of core's lines (or PowerPoint's own wrap where that keeps them); one that cannot be one box keeps its line boxes and says why (`native-body-fallback`). It is written with no autofit and no space before or after its paragraphs, as the text box was drawn. A content slide's subtitle is unchanged, and import reads a bound subtitle back as the subtitle.
