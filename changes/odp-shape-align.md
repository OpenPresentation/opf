---
type: fixed
packages: [pptx]
native: none
native-reason: Import only; the exported file is unchanged.
---
`fromOdp`: text in overlay shapes keeps its horizontal alignment. A left-aligned label in an OpenDocument diagram was
centered (the overlay default); the paragraph's `fo:text-align`, the frame's style chain or its text area alignment now
set the shape's `align` (`start`, `center`, `end`, logical in right-to-left text), with the OpenDocument default `start`
when nothing sets it, and a paragraph aligned otherwise carries its own run `align`.
