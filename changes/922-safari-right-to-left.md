---
type: fixed
packages: [render, editor]
---
Safari draws Hebrew and Arabic lines in the right order: the full stop at the end of the line on the left, and numbers and words of another script, such as a product name, in their place. Safari ignores isolate marks in SVG text, so the renderer writes embedding marks instead; other browsers, PNG and PDF look as before. In the editor, the cursor, selection and formatting of right-to-left rich text count the letters and not these marks ([#922](https://github.com/OpenPresentation/opf/issues/922)).
