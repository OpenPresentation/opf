---
type: changed
packages: [pptx]
---
PowerPoint export no longer ships PptxGenJS. `@openpresentation/opf-pptx` drops its vendored copies of the PptxGenJS fork and JSZip and the dependencies `@node-projects/jszip` and `pako`, and it no longer replaces `Math.random` during an export; `options.seed` has no effect. Exported files are byte-identical except for two corrections: the colors of a pie, doughnut or scatter chart with more slices or series than its palette repeat in order, as in the preview, instead of at random; and table cell margins on very small slides are no longer read as inches.
