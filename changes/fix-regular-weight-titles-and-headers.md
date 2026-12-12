---
type: fixed
packages: [opf, pptx]
native: none
native-reason: Output-changing only for a title run or table header cell the author set to bold false, and no corpus deck or example sets one; the PowerPoint pass of this change uses its own two-slide deck
---
A title run written `bold: false` is regular in PowerPoint: a run bound to the Title placeholder of a layout whose sample text is bold now says `b="0"` (the writer left it out, so the run inherited the placeholder's bold), in the default and the native body mode alike. A table header cell whose style says `bold: false` is drawn regular in the preview (core measured and drew every header bold) and written `b="0"` instead of `b="1"`, with `firstRow="1"` kept; import reads both back as `bold: false` only where it differs from what the text inherits. Decks without such a run or cell export and draw as before.
