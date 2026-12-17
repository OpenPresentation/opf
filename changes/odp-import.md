---
type: added
packages: [pptx]
---
`fromOdp(bytes, { onDiagnostic })` imports an OpenDocument presentation (`.odp`, as LibreOffice Impress saves it) as valid OPF:
titles and subtitles, bulleted and numbered lists with their levels, formatted text, tables, pictures, charts with their data,
preset shapes as overlay shapes, diagrams in place (framed text boxes, glued connectors, routed and loose lines with arrowheads, polylines and paths), speaker notes, solid backgrounds and hidden slides. It is plain JavaScript on the bytes (Node,
browsers, edge runtimes) with the ZIP and XML limits of PPTX import, and reports what it leaves out (dimension lines, formula-drawn custom shapes,
non-chart objects, WMF/EMF pictures). The reader is adapted from officeParser 8.9.0 (MIT); see `DEPENDENCY-NOTES.md`.
