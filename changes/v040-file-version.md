---
type: added
packages: [opf, render, pptx, editor, cli]
---
A file can name the version of the format it is written for: `"opf": "1.2"`. This is an optional hint: no file needs it, and OPF's tools never add it. A tool for an earlier version of the same line now opens a file that has it instead of refusing it: it leaves out the settings and values it does not know, draws a labeled box for content it does not know, and warns about each (`opf/newer-version`). Saving the file keeps every part. A file for a later line, from 2.0 on, is refused with the version it needs (`opf/unsupported-version`). Without a later version in the file an unknown key is still an error. The editor raises an earlier version when it saves a file that names one. New in core: `deckForThisVersion`, `documentVersion`, `withFormatVersion` and `FORMAT_VERSION`. YAML and Markdown read `opf: 1.10` as the text 1.10.
