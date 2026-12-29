---
type: changed
packages: [opf]
---
**Breaking:** a deck that wants no default catalog writes `catalogs: { "default": "none" }`. It was `false`. `opf fix` rewrites it. A layout record in a file of its own names the schema `https://openpresentation.org/schema/opf-layout/v1` (it was v2, with the same keys).
