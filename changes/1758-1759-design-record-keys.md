---
type: fixed
packages: [opf]
---
opf#1759, opf#1758: a theme record refuses a key it does not declare, as layout, font-scheme and color-scheme records do (publisher `x-*` members are accepted). A deck whose embedded theme carries such a key, for example a misspelled `colourScheme`, is now invalid; before, the key was ignored without a word. A color role (`text`, `background`, `primary`, ...) written on a color-scheme record, which was already invalid, no longer changes the drawing; write it on `design.colorScheme`.
