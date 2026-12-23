---
type: fixed
packages: [mcp]
---
`convert` given YAML or Markdown text without `from` now says to pass `from` (its own argument) instead of `format`, which only `validate_deck` and `show_deck` take; a model that followed the old message called `convert` again with an argument it ignores.
