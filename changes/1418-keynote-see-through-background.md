---
type: fixed
packages: [pptx, opf]
---
A PowerPoint file written for Keynote (`reader: "keynote"`, `--reader keynote`) shows a see-through slide background in its right color. Keynote lays such a background on black, so it came out much darker. The new `toPptx` option `backgroundOpacity: "mixed"` does this on its own ([#1418](https://github.com/OpenPresentation/opf/issues/1418)).
