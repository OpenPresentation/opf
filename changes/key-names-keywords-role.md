---
type: changed
packages: [opf, cli, render, pptx, editor, gallery, mcp]
---
**Two keys have clearer names (breaking).** The search words of a deck, an audience, purpose, language or tone, and every catalog record are `keywords` (they were `tags`, one letter from `tag`, the words over a slide's title). A speaker's job title is `role` (it was `title`, the word for a slide's heading), and a text shows it with `{{speaker.role}}` or `{{speaker.<id>.role}}`. A deck that writes an old name fails validation with the new name in the message, and `opf fix` renames it, texts included. PowerPoint files exported before 0.39 still import. Hosts: a gallery icon set's search file is `<set>.keywords.json`, a set loads it with `{ keywords: true }`, `search_icons` and `search_catalog` return `keywords`, and `opf stats` reports `deck.keywords` and a speaker's `role`. See [Updating from 0.38 to 0.39](docs/migrations/0.39.md).

A deck that guesses at a key now gets a finding that names the right one, with a fix to review: `title`, `sources` or `tag` on the deck (`name`, `references`, `keywords`), `step` on a slide (`beat`), `position` on a block (`region`) and `arrange` (`composition`).

Removed from the schemas: `audience.schema.json:properties.tags`, `chart-type.schema.json:properties.tags`, `color-scheme.schema.json:properties.tags`, `font-scheme.schema.json:properties.tags`, `icon-set.schema.json:properties.tags`, `language.schema.json:properties.tags`, `layout.schema.json:properties.tags`, `narrative.schema.json:properties.tags`, `opf.schema.json:properties.tags`, `purpose.schema.json:properties.tags`, `social-platform.schema.json:properties.tags`, `theme.schema.json:properties.tags`, `tone.schema.json:properties.tags`. Each is `properties.keywords` now.
