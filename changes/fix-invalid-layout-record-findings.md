---
type: fixed
packages: [opf, render, cli]
native: none
native-reason: Validation and error reporting only; the exported file of a valid deck is unchanged, and an invalid layout record was never exported
---
A custom layout record that cannot be composed (a region named with a reserved word such as `top`, a region size outside 0 to 100, regions nested four deep) is reported as a finding with a path and a message instead of an internal error: `opf validate` lists it and exits 1 (it exited 2 with `internal-error`), and the renderer's boundary check refuses the document as `invalid-opf` with the same findings, as `opf convert` already did as `invalid-document`. A size the schema refuses is reported by `opf/layout-template` at the size itself (`/regions/1/size`) in place of the schema's "must match exactly one schema in oneOf" one level up. The renderer's boundary check now also covers the layout records the document embeds; a document without an invalid layout record is unaffected. Conformance cases cover each invalid form and a valid three-level record.
