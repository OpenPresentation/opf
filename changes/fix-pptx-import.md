---
type: fixed
packages: [pptx]
---
PowerPoint import now opens decks with uneven SmartArt text insets, line joins with a miter limit below 1, or tables wrapped for equations. It keeps the other cells and reports where equation layout or text could not be preserved. EMF and WMF pictures use an embedded SVG or raster alternative when available. Otherwise a placeholder preserves the picture’s place and alt text, and the import reports the unsupported format. Editable PowerPoint export keeps blank lines in rich headings so imported decks with those headings can be exported again.
