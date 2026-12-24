---
type: fixed
packages: [opf]
---
opf#1778, opf#1639, opf#1697: `opf/text-on-image` notes three things on a picture that it left unsaid: a chart's text on a slide picture without an overlay, the text on a surface whose picture has no overlay, and a chip whose color OPF chose for the slide's background color while a bare picture covers it. Each gets one info note with the change that removes it.
