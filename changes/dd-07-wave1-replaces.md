---
type: changed
packages: [gallery, opf]
drawing: ["themes:minimal", "themes:classic", "themes:bold"]
native: [technical/diagrams#1, technical/localized-chart-references#1, gallery/business-functions/defect-escape-reduction-review#1]
---
DD-07 (breaking for documents that name a retired theme from the gallery): the theme records `minimal`, `classic` and `bold` are removed from the gallery, with no aliases; the wave 1 themes of DD-04 replace them by look: `studio` for `bold` and for decks that used `classic` only as the one there was, `gazette` for `classic` where a light, editorial look was meant, and `night` for `minimal`'s dark one. A document that still names one of the three ids draws with the engine default and reports `opf/unresolved-reference`; one that embeds the record keeps drawing as before. The examples, the first deck, the quickstart, the skill assets, the docs and the tests in the repository move to the new ids (pinned fixtures and receipts keep theirs until they are resealed), the generated example suite rotates `studio`, `gazette`, `gazette`, `night`, and the theme-variant docs name the new variants. The engine default theme (`ENGINE_DEFAULT_THEME`, the former `minimal`'s `dark2` background) is unchanged; it moves to `studio` in a later design-defaults step.
