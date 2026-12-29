---
type: changed
packages: [opf, cli, render, editor]
---
A filled deck keeps its blanks and remembers where it came from ([#1435](https://github.com/OpenPresentation/opf/issues/1435)), so new numbers no longer cost your edits ([docs/filled-decks.md](https://github.com/OpenPresentation/opf/blob/main/docs/filled-decks.md)).
- `opf fill` and `fill` leave `{{client}}` in the slides, store the values in `variables`, and write `madeFrom`: the template and its `version`, the data file, and the deck's row. `--flatten` (`flatten: true`) writes the words into the slides as before; `--combine` still does.
- New: `opf refresh <deck>` and `refresh` read the data again and change only the values. A variable with `"keep": true` is left alone. `--template-was` brings in a newer version of the template; a place that both sides changed is listed and never overwritten silently.
- New on a deck: `madeFrom`, and `version`, a number to raise with every change to a template.
- `deckNames(deck)` gives the name, description and file name with the blanks filled in. PDF titles, web pages, the slideshow and file names use it.
