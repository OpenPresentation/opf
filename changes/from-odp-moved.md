---
type: changed
packages: [pptx]
---
Breaking: `fromOdp` moved to the new package `@openpresentation/opf-odp`; import it from there. Its errors are `OPFOdpError` with the same codes. opf-pptx no longer depends on `@rgrove/parse-xml`.
