# Showcase decks

One deck per theme that shows what the theme draws when a deck names only the theme and a layout per slide (design defaults program, DD-11). Each is 14 slides on an invented subject, with photographs from `packages/photos`.

| Theme | Deck | Subject |
| --- | --- | --- |
| `studio` | [`studio/studio.opf.json`](./studio/studio.opf.json) | Larkmoor Tool Library: year three in review |
| `night` | [`night/night.opf.json`](./night/night.opf.json) | Osterly Valley skyglow survey 2026 |
| `gazette` | [`gazette/gazette.opf.json`](./gazette/gazette.opf.json) | Fenwick Grain Trust: harvest report 2026 |

The decks are the reference for `pnpm check:defaults-metrics`, which measures every deck matching `examples/showcase/*/*.opf.json` against `scripts/defaults-targets.json` and fails outside a target.

The decks are in the repository only: they are not in the examples catalog of `@openpresentation/opf` (`opf create --example`) or in the MCP server, because each carries copies of its photographs (18 files, 3.3 MB; no photograph is used by two decks). Follow-up: when the photo package (DD-10) is published, the decks name its files instead of copies and ship with the other examples.

Each deck embeds the records it references (`opf embed -i`), so it validates and renders without a registered catalog. After a change to a theme or layout record, run `opf embed -i` on the three decks again to take the current records.
