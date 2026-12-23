---
type: changed
packages: [cli, mcp]
---
The skills `opf-author`, `opf-export` and `opf-layout` keep their instructions and move long reference detail (templates, type and numbering, PPTX approximations, Keynote differences, sizes, overlays and surfaces, multilingual slides) into `references/`, so that an assistant that loads only the first 24,000 bytes of a skill reads all of it.
