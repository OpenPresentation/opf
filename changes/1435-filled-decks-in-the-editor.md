---
type: changed
packages: [editor]
---
Filled decks in the editor ([#1435](https://github.com/OpenPresentation/opf/issues/1435)): the slides, layers, slide list and deck name show the values of a filled deck, and a text shows its `{{blanks}}` while it is edited. Templates still show their blanks. `variables: "authored"` brings back the old view.
- The fill panel keeps the variables in the deck, so values can be changed later. `apply({ flatten: true })` writes them into the slides and drops them, as before.
- `createTemplateFill(session).refresh(data)` and "New numbers from a file" take new values from CSV, TSV or JSON as one undo step.
- `templatePanel()` is the panel as a Studio tab.
