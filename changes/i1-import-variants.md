---
type: fixed
packages: [pptx]
native: none
native-reason: The drawn slides are unchanged; the export only adds the stated variant to the OPF document and slide records (customer-data tags PowerPoint keeps but does not show).
---
I1 (decks study): the deck's and each slide's `design.variant` survive a PowerPoint round trip. Import reads the slide master's default color map as `light1` (a light deck on a scheme whose engine default is dark came back dark, and text set dark on it vanished), and the document and slide records now keep the stated variant as a top-level `variant` key, so a variant the design also implies (`dark2` on a deck that names no theme) and a slide variant equal to the deck's return as written while the package's color map still gives them. A map changed in PowerPoint is imported as observed, and a deck that stated no variant still gains none.
