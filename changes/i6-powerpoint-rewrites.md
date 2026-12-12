---
type: fixed
packages: [pptx]
native: none
native-reason: Import only; the exported file does not change, byte for byte (test/import-powerpoint-rewrites.mjs pins it).
---
I6 (decks study): an OPF export saved in PowerPoint without changes keeps more of its chart and table records and slide backgrounds on import. Before it compares the native evidence with the records, the importer now normalizes four rewrites a PowerPoint save makes without changing what the slide shows. The four are CR LF line breaks in cached chart categories, so a chart highlight that names one returns; the `General` code a save writes into the cache of a series whose labels are hidden, read back as the code the record gives that column; a shared table edge that the save leaves as one line; and a picture crop's zero edges, which the save drops. Each normalization is the identity on the exporter's own output, so no export or stored hash moves, and a real number format edit is still `chart-data-provenance-changed`. Still open: the whitespace inside a back picture (an image background with alt text) and two table cells whose styles state different lines for a shared edge still report a change after a save; both need an export change.
