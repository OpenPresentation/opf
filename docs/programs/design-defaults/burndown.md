# Design defaults: burndown

Goal and boundary: [README.md](README.md). Decisions: [decisions.md](decisions.md). Status values: `todo`, `in-progress`, `done`, `partial`,
`waiting` (waiting on a format item or a decision), `descoped`. Whoever changes a step's state edits its row and appends a line to the progress
log in the same pull request. Every step also meets the definition of done in the README; the acceptance column lists what is particular to it.
F and L ids are the format and engine items of the separate session (Report 1); a step that needs one waits for it on `main`.

| ID | Item | Acceptance | Depends on | Status |
| --- | --- | --- | --- | --- |
| DD-00 | This program: README, burndown, decisions | Pages on `main`; `AGENTS.md` lists the program | none | done |
| DD-01 | Color schemes as tinted neutrals, one accent, tints and a ramp: one per wave 1 theme, the 14 existing ones reworked or retired | No default scheme has `#000000` or `#FFFFFF`; body contrast inside T4; palette discipline passes | P0.6; chart color adjustment for pale series | done (#1604; the engine default scheme changes with DD-07b) |
| DD-02 | Font pairings: twelve Latin heading/body schemes from bundled faces, two one-family schemes, the `pt-serif` type tag fixed | Each scheme draws with its own faces; `check:font-hotlinks` passes; a license record per face | DD-03; F5 for heading weight | done (#1584) |
| DD-03 | Weights and families for the pack: 500, 600, 300, 900 cuts, then Inter, DM Sans, Lato | Font tracker lists the cuts as drawn in preview and PowerPoint; same weight in both; both trackers regenerated | P0.7; F5 for text weight beyond bold | done (#1599 weights, #1600 Inter, DM Sans, Lato) |
| DD-04 | The default theme `studio`: record, scheme, font scheme, `design` defaults; replaces `classic`; becomes the engine default | A ten-slide deck naming only `theme: studio` meets T1-T4, T6, T9 with no per-slide `design`; sheet; PowerPoint pass | P0.2, P0.3, DD-01, DD-02, DD-05 | partial (records `studio`, `night`, `gazette` in #1610; becoming the engine default is DD-07b) |
| DD-05 | Tone follows role: `cover` and `closing` get a dark variant, `quote` a tint; examples use the role layouts | Regenerated corpus has a median of at least 3 background colors and 3 switches | none | done (#1585) |
| DD-06 | Furniture off; one mark per theme | T6 holds on the corpus and the showcase; one technical example keeps the furniture | P0.5; DD-20 for the freed bottom band; F6 for a title rule or edge bar | todo |
| DD-07 | Wave 1 themes `gazette`, `night` and `studio` replace `minimal`, `classic` and `bold` with no aliases. Each is a record with scheme and pairing. `duet` and `tonal` are waiting for F1; `plain` is waiting for the photographs (DD-10) | Each showcase inside its family ranges and T1-T12; no two themes share a ground or accent hue within 30 degrees; sheet; PowerPoint pass | DD-01, DD-02, DD-04; F1 (`duet`, `tonal`); DD-10 (`plain`) | in-progress (DD-07a: the three records replace `minimal`, `classic`, `bold` everywhere they are named; DD-07b: `studio` becomes the engine default, sequenced with the sibling session because it moves every pinned fixture); waiting (`duet`, `tonal`, `plain`) |
| DD-08 | The starter deck: seven slides on `studio`; the MCP starter and `docs/first-deck/` follow | Metric check passes; the first slide is not a lone title on a flat ground; pictures on at least 3 slides | DD-04, DD-10 | todo |
| DD-09 | Second treatments as layout records: `list-beside`, `metrics-beside`, `cover-split`, `section-picture`, `agenda-beside`, `numbers` | Each has a preview and passes the composition goldens and the layout-harvest matrix; each is used by at least two showcase decks; T8 | none for the six; F1 and L3 for more | in-progress |
| DD-10 | Picture set and manifest: about 60 photographs, artwork scripts, `photos.manifest.json`, `check:picture-licenses` | The check fails on a missing or disallowed license; package size inside the budget set with P0.1; T5 | P0.1 and the owner's yes on the candidate sheet | partial (photographs in #1603, `private` until the owner publishes a placeholder of `@openpresentation/photos` and adds its trusted publisher; artwork scripts todo) |
| DD-11 | A showcase deck per theme in `examples/showcase/<theme>/`, 12 to 14 slides | Metric check passes; `opf validate` with no warnings; export all native; sheet with "resembles a dataset slide?" no on every row; the owner signs off the first deck's sheet | DD-04 to DD-10 | todo |
| DD-12 | Layout samples with real content, a dark sample per layout | All previews inside T9 and T10; regenerated through the workflow | P0.4 (option A); DD-04, DD-10 | todo |
| DD-13 | Gallery corpus and slide-kind galleries (`examples/kinds/<kind>.opf.json`) | Corpus medians inside the gates; trackers regenerated | DD-04 to DD-10 | todo |
| DD-14 | The design standard for authors and models: `skills/opf-author/references/design-standard.md`, docs, MCP prompt | Three decks written by a model from short briefs meet at least 9 of T1-T12 | P0.4 (option A); DD-04, DD-11 | todo |
| DD-15 | The metric check: `pnpm check:defaults-metrics` and `scripts/defaults-targets.json` | Reproduces the study's numbers on the same decks within 5%; fails outside a gate; the targets file is owner-gated | DD-11 | partial (#1586; showcase and starter gates are report-only until DD-11 and DD-08) |
| DD-16 | Review sheets and the PowerPoint pass for every DD pull request | Sheet attached, export compared with the preview | none | in-progress |
| DD-17 | pptx.gallery, openpresentation.org and the README present the new defaults | Layout page, slide-kinds section, first-deck docs show the new defaults | The release that ships DD-04 to DD-13 | todo |
| DD-20 | Clean edges when there is no furniture | T7 on the showcase with no per-slide settings | DD-06 | waiting (FR-16, opf#1611, per-side `composition.padding`; held for the owner) |
| DD-21 | Eyebrow as a theme voice | Caps tracking at most 0.03 on themes that do not choose tracked labels | F5 | waiting |
| DD-22 | Charts that say one thing, by default | The `chart` sample has no chart title, axis titles or per-bar labels by default; pale scheme tints drawn as authored | F8, F9 | waiting |
| DD-23 | Tables: hairlines, tall rows, soft header | The `table` sample covers at least 60% of the body height with 2 to 5 rows | none | done (#1605) |
| DD-24 | Display sizes for covers, statements and lone numbers | T13 | none | waiting (FR-19, opf#1607, display titles; DD-24 becomes a default set through it) |
| DD-25 | Quiet arrangements: pale or outline nodes by default | A sample of each arrangement has at most one accent-filled node | L2, node styling | waiting |
| DD-26 | The contrast check sees panels | No false `opf/text-contrast` on the showcase | none | in-progress (#1614) |
| DD-27 | Rhythm findings: one background tone over eight or more slides, same title box on over half the slides, over 40 words | Fires on the 0.37.1 gallery corpus, silent on the showcase | DD-11 | todo |
| DD-30 | A theme style block: surface, icon chip, marker, title mark, eyebrow voice, picture cut, metric style, heading weight | Every wave 1 theme sets its surface, chip and mark in its record; samples of one layout differ by theme in more than color | F1, F4, F5, F6, F7 | waiting |
| DD-31 | Icon styles: large solid chip, chipless glyph, outline ring, one color per item | `pillars` and `list` samples show the theme's icon style | F4 | waiting |
| DD-32 | Metric treatments: label above a start-aligned value, change pill, progress ring, pictogram row | `metrics`, `scorecard`, `dashboard` offer two treatments each | F7; ring; pictogram chart | waiting |
| DD-33 | Tile boards: unequal spans, one dominant tile, the board to the edge | A `board` layout record with spans, used by three showcase decks | F11, F1, F17 | waiting |
| DD-34 | Takeaway surface: a tinted panel or tall card beside a chart | `chart-beside` and `table-beside` samples draw the aside as a panel from the theme | F1 on a layout region | waiting |
| DD-35 | Tint ramps across siblings | The `tonal` showcase uses ramps with no per-card color | F1 and an engine rule | waiting |
| DD-36 | Timeline looks: stems, alternating sides, edge-to-edge axis | `timeline` offers the stem form | L2 | waiting |
| DD-37 | Wave 2 themes: `blocks`, `pastel`, `glow` | Each showcase inside its family ranges, from `theme: x` and role layouts alone | Theme-level role-to-ground map (opf#1287); tints as grounds; radial gradient (F15); DD-30 | waiting |
| DD-38 | Picture architecture: margins on chosen sides, a plate under a title on a photo, one cut and one treatment per theme | `cover`, `image-beside`, `hero` samples differ by theme cut | F10; theme picture treatment (opf#1288) | waiting |
| DD-39 | Quote and logo stages: hanging marks, one emphasized phrase, logos on equal tiles | `quote` and `logos` samples | F16 | waiting |

There is no DD-18, DD-19, DD-28 or DD-29.

## Progress log

- 2026-12-04: program opened (DD-00).
- 2026-12-04: DD-15 in review: the check measures OPF's composed slides and matches the study on its seven proof decks (220 of 224 values within 5%, the four others explained by definition); no showcase deck yet, so the starter and the layout samples are measured report-only.
- 2026-12-04: DD-10 photographs in review: 63 pictures (12.6 MB at 1600 px, quality 70: the smallest size that still looks right on a full 1920x1080 slide, owner 2026-12-04 "as small as possible") in `packages/photos` with `photos.manifest.json` and `pnpm check:picture-licenses`; every license re-read at download, every picture inspected at full size (four of the 65 dropped, two of them replaced by alternates; 13 cropped or trimmed). Owner steps before it can be published: a placeholder `@openpresentation/photos@0.0.1` on npm and its trusted publisher. The artwork scripts are still todo.
- 2026-12-05: DD-02 (#1584), DD-05 (#1585), DD-15 (#1586, report-only gates until the showcase), DD-03 (#1599, #1600), DD-10 photographs (#1603), DD-01 (#1604), DD-23 (#1605) and the DD-04 records (#1610) merged. DD-01 and DD-23 each passed PowerPoint (COM) against their review sheets; DD-01 and DD-05 re-sealed the reference series-name route (stages 13 and 14) with a PowerPoint measurement.
- 2026-12-05: DD-07 split into DD-07a (records and named references) and DD-07b (engine default), DD-26 and DD-09 started. DD-20 and DD-24 wait for the sibling session's FR-16 and FR-19 (agreed with it); DD-26 owns back-layer panels, alpha and colored runs, FR-14 adds `surface` through DD-26's backdrop hook.
- 2026-12-05: P0.4 taken as option A (see decisions.md); DD-12 and DD-14 move from waiting to todo.
