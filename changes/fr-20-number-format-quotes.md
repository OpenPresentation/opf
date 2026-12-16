---
type: changed
packages: [opf, render, pptx]
---
FR-20 (**breaking** for number formats with an unclosed quote; output-changing for number formats with quoted text): a number format's quoted text and backslash escapes print without the quotes or the backslash (`$#,##0"m"` shows `$12m`, `0.0\"` shows `12.0"`), in the preview and the export. A format with a quote that is not closed is now the error `number-format-invalid`; `opf fix` repairs it safely by escaping that quote (`0"m` becomes `0\"m`).
