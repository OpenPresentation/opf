---
type: fixed
packages: [pptx]
native: [combinations#2, combinations#5, combinations#6, combinations#7]
---
A left-to-right slide in a deck that opens with an Arabic or Hebrew slide reads left to right in the exported PowerPoint file (output-changing for such decks only). The file's default text direction follows the first slide, and the other slides did not state their own, so LibreOffice drew "min 6.2" for "6.2 min", moved question marks and brackets to the wrong end and put bullets on the right. Every paragraph of such a slide and its notes now says its direction.
