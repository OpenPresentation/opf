---
type: changed
packages: [gallery]
---
DD-12: the layout previews draw real content. Every layout's sample slide is rewritten on one invented subject at the density of a designed slide (a median of 27 words, with icons, metrics, labelled entries and a photograph in each of the eight layouts with a picture region), names only its layout and is drawn on the default theme, `studio`; the "Illustrative example" footer is gone. Each layout has a second preview of the same slide on the dark theme, `night`: `@openpresentation/gallery/previews` adds `darkLayoutPreviews`, `darkLayoutPreviewIndex`, `getLayoutPreview(id, "dark")` and `layoutPreviewSamples` (the subject, each ground's theme, and the photographs each preview shows). A preview with a photograph embeds a JPEG of at most 640 px as a data URI; the photographs are CC0 or public domain and `PHOTOS.md` in the package lists them. The package grows by about 0.45 MB packed.
