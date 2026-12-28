---
type: changed
packages: [opf]
---
**Breaking:** a deck that wants no default catalog writes `catalogs: { "default": "none" }`. It was `false`. Layout records are on `https://openpresentation.org/schema/opf-layout/v1` again (they were on v2). `opf fix` rewrites both.
