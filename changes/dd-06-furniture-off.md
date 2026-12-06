---
type: changed
packages: [opf]
---
DD-06 (output-changing for the bundled gallery example decks): page furniture is off in every default. The 100 generated
gallery example decks no longer set a header (section label and brand icon), a footer (organization, a status line, the
slide number) or a watermark, which 80 of them carried on every slide; the engine, the catalog records and the `opf create`
starter never set any. `examples/technical/header-footer-logo-set.opf.json` stays the furniture example. Each wave 1 theme
has one small mark, the short rule above the display title of a cover, section, statement or closing in the theme's accent
(`docs/default-catalog.md`, "Furniture is off; a theme has one mark"); a deck that wants a page number sets `design.footer`.
