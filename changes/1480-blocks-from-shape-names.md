---
type: added
packages: [pptx]
---
A deck that comes back from Keynote imports as OPF blocks again. Keynote drops the records OPF import reads but keeps the shape names, so titles, text, lists, code, metrics, quotes and timelines are now rebuilt from the names and the current text. Before, most came back as one loose text per drawn line ([#1480](https://github.com/OpenPresentation/opf/issues/1480)).
