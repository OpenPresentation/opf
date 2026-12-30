---
type: fixed
packages: [pptx]
---
Opening a PowerPoint file no longer drops these without a word (#2059):
- A text box with vertical text, or with text along an arch, a circle or a wave, comes back as a shape with that text.
- Text effects and slide transitions OPF does not have are reported (`shape-property-dropped`, `slide-transition-changed`). A newer PowerPoint transition falls back to the older one its file names.
- A wavy, double or dotted underline and a double strikethrough come back as a plain line instead of no line.
