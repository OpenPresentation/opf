---
type: fixed
packages: [opf, pptx]
---
A PowerPoint file exported by OPF 0.36 or 0.37 opens again as the deck it was made from. Since 0.38, a deck that used `listBullet`, `listStyle`, `imageFit`, a code block's `highlight` list or its own layout records lost that record on import: its theme, logo and layouts were dropped, and code blocks and tables came back as loose shapes or cells. The importer and `opf fix` now share one table of settings that moved.
