---
type: changed
packages: [render]
---
FR-13: a title, block or run that names Arial at weight 900 is drawn in the preview as PowerPoint draws it, with the face Arial Black, where that face is loaded (a system font or `loadFonts({faces})`), and otherwise with Montserrat Black, the open face of about the same width the font policy names for Arial Black (bundled, OFL-1.1), instead of Arimo Bold. The `font-weight-substituted` warning then names the face and its stand-in (`weightFace: "Arial Black"`, `standIn: "Montserrat"`); a weight drawn as Arial Black itself is not reported. The PPTX is unchanged: it still names Arial Black.
