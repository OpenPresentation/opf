---
type: fixed
packages: [render]
---
The vector PDF draws a gradient with transparent stops (the scrim behind text on a picture) as a luminosity soft mask over the color gradient, so it fades what is under it. It was drawn opaque and covered the picture; the PDF of a picture slide with a tone differed from the PNG by a broad background, and the export reported `pdf-unsupported-paint`.
