---
type: added
packages: [opf, cli, keyx]
---
Keynote files, both ways, in beta ([#1949](https://github.com/OpenPresentation/opf/issues/1949)): `convert("deck.opf.json", "deck.keyx")` and `opf convert deck.opf.json deck.keyx` save a Keynote Interchange Format file, the format Apple documents, with editable text, lists, tables, pictures, shapes, notes and the common charts with their data, and a `.keyx` file (or its bytes) that Keynote exported opens as a deck. The new package `@openpresentation/opf-keyx` (`toKeyx`, `fromKeyx`) does the work, an optional peer like opf-pptx. A Keynote document (`.key`) is refused with the way to export it. Equations are saved as shapes and open as equations again, and locks are in the file, though Keynote ignores them; the format has no click animations or comments.
