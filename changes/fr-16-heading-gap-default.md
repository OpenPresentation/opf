---
type: changed
packages: [opf, render, pptx, gallery, editor]
native: [full-feature-tour#3, layouts-ordinary#14, coverage-composition#4]
---
FR-16: the automatic space between a slide's heading group (tag, title, subtitle) and the body under it prefers 36 reference pixels (0.05 of the shorter edge, never less than `composition.gap`; it was the gap, 24 px), in automatic slides and in layout templates, and gives the 12 px back before any text drops a type step: the slide is composed with both, and the wider space is kept only when no text is set smaller, the body keeps its arrangement and no finding is added (a pyramid keeps PowerPoint's Basic Pyramid, a 2 x 2 card grid stays 2 x 2, a centered row stays centered). A dense grid at its limit keeps its type and the 24 px gap. An explicit `composition.headingGap` is kept exactly, with no fallback. Most titled slides draw their body 12 px lower (6 px for a body centered in the space under the headings); covers, slides without headings and stacked messages whose headings would move up are unchanged. The gallery's layout previews and the slide layouts of an exported file follow.
