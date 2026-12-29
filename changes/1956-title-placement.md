---
type: added
packages: [opf, render, pptx, editor]
native: [technical/title-placement#1, technical/title-placement#2, technical/title-placement#3]
---
**Titles under the body, narrower beside it, or hidden.** `design.title.position` takes `"bottom"`: the tag, title and subtitle stand at the foot of the slide and the body takes the height above them. `design.title.width` (0.15 to 0.6) sets how much of the width a title beside the body takes; it was always two fifths. `design.title.hidden: true` draws no title, and the picture or chart gets the whole slide, while the outline, screen readers and PowerPoint still know the slide's title: the export writes it as the slide's real title just above the slide edge, and the import reads a title placed off a slide back as hidden. The editor has a control for each. A deck that uses none of them draws as before. (#1956)
