---
type: added
packages: [opf, cli, render]
---
opf#1865: `convert` writes a deck as one web page (`deck.html`) that presents itself from a disk, without a network: slides, fonts, clips, captions and speaker notes are inside it, with the slideshow's controls. `deck.zip` with `--to html` (`format: "html"`) writes an offline package: the page, the deck, its media and an inventory with the size and SHA-256 of every file. `toWebPage` of `@openpresentation/opf-render/web-page` makes the page.
