---
type: changed
packages: [gallery, opf]
native: [technical/diagrams#1, technical/localized-chart-references#1, gallery/business-functions/defect-escape-reduction-review#1]
---
DD-07: the repository moves from the themes `minimal`, `classic` and `bold` to the wave 1 themes of DD-04, chosen by look: `studio` for `bold` and for decks that used `classic` only as the one there was, `gazette` for `classic` where a light, editorial look was meant, and `night` for `minimal`'s dark one. The examples, the first deck, the quickstart, the skill assets, the docs and the tests move to the new ids (pinned fixtures and receipts keep theirs until they are resealed), the generated example suite rotates `studio`, `gazette`, `gazette`, `night`, and the theme-variant docs name the new variants. The three older themes stay in the gallery beside the wave 1 themes, so a document that names one of them still resolves it. The engine default theme (`ENGINE_DEFAULT_THEME`, the `dark2` background of `minimal`) is unchanged; it moves to `studio` in a later design-defaults step.
