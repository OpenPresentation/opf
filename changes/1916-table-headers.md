---
type: fixed
packages: [pptx]
---
PowerPoint keeps a table header that fills its column on its line, instead of moving its last letter to a second one ([#1916](https://github.com/OpenPresentation/opf/issues/1916)). The export takes the room PowerPoint needs from the cell margin on the text's far side, so the text and the columns stay where they are.
