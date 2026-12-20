# Gallery tracker (RR-41)

Generated from the [pinned inputs](../../checkout.md). Run `node scripts/fetch-assets.mjs --fidelity` for the full report in `artifacts/trackers/gallery-tracker.md` and the local `gallery-tracker.json` beside this page.

JSON SHA-256 `11e102702ac16ba894d04091e3123db7877dc9d2bc32caef44a532a244265b64`

## Summary

867 records; 551 addressed, 316 unaddressed. A record is addressed when it is done or deprecated, or when every gap is linked to an open RR item (todo, in-progress or review) or a pull request, or is descoped with an issue. A gap linked to a closed RR item is not addressed: the item claims a fix the measurement does not show yet (re-audit or reopen).

| Type | Records | Statuses | Addressed | Unaddressed |
| --- | ---: | --- | ---: | ---: |
| layouts | 300 | unknown 28, missing-spec 272 | 0 | 300 |
| color-schemes | 14 | done 14 | 14 | 0 |
| font-schemes | 93 | done 35, descoped 3, parity-near 35, font-gap 20 | 93 | 0 |
| languages | 93 | done 66, parity-near 14, font-gap 13 | 93 | 0 |
| backgrounds | 6 | done 6 | 6 | 0 |
| narratives | 48 | done 48 | 48 | 0 |
| charts | 27 | done 16, descoped 1, unknown 9, missing-export 1 | 17 | 10 |
| themes | 4 | done 1, parity-near 3 | 4 | 0 |
| audiences | 16 | done 16 | 16 | 0 |
| tones | 7 | done 7 | 7 | 0 |
| socials | 10 | done 10 | 10 | 0 |
| headers-footers | 10 | done 10 | 10 | 0 |
| blocks | 32 | done 24, parity-near 8 | 32 | 0 |
| image-treatments | 15 | done 15 | 15 | 0 |
| purposes | 9 | done 9 | 9 | 0 |
| fonts | 172 | done 143, font-gap 29 | 169 | 3 |
| slide-sizes | 10 | descoped 7, missing-gallery 3 | 7 | 3 |
| gallery-teasers | 1 | descoped 1 | 1 | 0 |

| Status | Records | Severity | Meaning |
| --- | ---: | ---: | --- |
| `done` | 420 | 0 | Every column passes: in the spec or catalog, composes, previews, exports and re-imports, parity perfect, switchable in the editor, shown on pptx.gallery, its fonts accepted, and a committed native PowerPoint evidence run names it. |
| `deprecated` | 0 | 0 | A catalog record deprecated in favour of another id (its `deprecation.replacedBy`); kept so documents resolve, not shown on pptx.gallery and not measured by decision. |
| `descoped` | 12 | 0 | Every remaining gap is descoped by a decision, with an issue that states the current behaviour, what full support needs and the evidence. |
| `works-unverified` | 0 | 1 | Every automated column passes, but no committed native PowerPoint evidence run names this value. |
| `unknown` | 37 | 1.5 | A column has no data source for this record (no audit, parity or probe measured it), so it is not known to work. |
| `parity-near` | 60 | 2 | The preview and the PPTX agree only within the near tolerance on at least one parity check (latest parity run). |
| `font-gap` | 62 | 2 | A font the value draws is not accepted in the font tracker (accepted means status qualified or documented-visual). |
| `missing-gallery` | 3 | 2 | Not shown on pptx.gallery: served only as catalog JSON, announced as coming, or without its card preview. |
| `missing-spec` | 272 | 2 | Not in the bundled core catalog: published only by the pptx.gallery catalog, or not published in any catalog. |
| `missing-editor` | 0 | 3 | The editor has no switch operation for this kind of value (FF-16, RR-06). |
| `parity-mismatch` | 0 | 4 | The preview and the PPTX disagree beyond the near tolerance on at least one parity check. |
| `native-mismatch` | 0 | 4 | Desktop PowerPoint reads the value differently from the exported file: a gated check of the RR-42 native run fails (opened, fonts, theme slots or colours, Presentation.Fonts, shape count or geometry, background, pictures, header/footer placeholders, fields, charts, notes or tags). |
| `missing-export` | 1 | 4 | The PPTX export fails, is not native, or does not re-import to the same value. |
| `missing-preview` | 0 | 4 | The preview fails or does not change for this value. |
| `broken` | 0 | 5 | The value does not validate or compose in core. |
