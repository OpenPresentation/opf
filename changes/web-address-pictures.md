---
type: fixed
packages: [opf, cli]
---
Exports from Node and the CLI download a picture at an https address wherever a deck shows one. A quote's photo, a card's surface picture and a shape's picture were drawn as the placeholder, and an icon at an https address was left out. An icon whose file cannot be read now gives the finding `render/icon-unloaded` in SVG, PNG, PDF, web page and video exports too; before, only the PowerPoint export said so.
