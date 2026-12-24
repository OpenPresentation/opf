---
type: fixed
packages: [pptx]
---
`fromPptx` reads the bullets and numbers PowerPoint's content placeholder takes from the slide layout and master, so an ordinary bullet slide imports as a list with its levels instead of plain text. Only placeholders of the type `body` had them.
