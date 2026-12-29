---
type: fixed
packages: [opf]
---
`merge` and `opf merge` no longer build a deck that does not validate from two that do (#1963): when the two sides put different kinds of content in the same block, that is reported as one conflict instead of keeping both, and a file that one side removed from `assets` stays when the other side uses it.
