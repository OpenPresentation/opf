# Design defaults: decisions

The ten Phase 0 decisions of the program. The study's plan is private and outside this repository, so this page is the record. Program:
[README.md](README.md); steps: [burndown.md](burndown.md).

Who decided, for all ten: **Owner, 2026-12-04, through the coordinator's brief: option A on all ten, with Report 2's changes; vetoable.** An
overruled decision changes its row here and the burndown rows that depend on it.

| ID | Decision | Option taken | Who decided | Note |
| --- | --- | --- | --- | --- |
| P0.1 | Photographs in the defaults | A: about 60 photographs, public domain or CC0 only, in their own package with a manifest and a check | Owner, 2026-12-04, through the coordinator's brief; vetoable | Candidates are shown to the owner as a picture sheet first and added only after his yes. DD-10 |
| P0.2 | The default theme | A: `studio`, light, one accent, a two-ground rhythm, becomes the engine default | Owner, 2026-12-04, through the coordinator's brief; vetoable | A recolored default until F6 and F3 land. DD-04 |
| P0.3 | Which themes | A, changed: nine themes in two waves | Owner, 2026-12-04, through the coordinator's brief; vetoable | Wave 1 is `gazette`, `night`, `studio`; they replace `minimal`, `classic`, `bold` with no aliases. `duet` and `tonal` wait for F1; `plain` waits for the photographs; wave 2 (`blocks`, `pastel`, `glow`) waits for its format items. DD-07, DD-37 |
| P0.4 | The type scale | A: body 16-18, title 36-40, ratio 1.9-2.6, no talk density | Coordinator, 2026-12-05, under the owner's delegation of 2026-12-04 ("make a call"); vetoable | The owner may overrule from the DD-12 before/after sheet; statements and lone numbers keep growing. T9, DD-12, DD-14 |
| P0.5 | Furniture | A: off by default; each theme names one small mark | Owner, 2026-12-04, through the coordinator's brief; vetoable | DD-06 |
| P0.6 | Color scheme contrast | A: no default scheme keeps `#000000` or `#FFFFFF`; body contrast 7-13:1 on light grounds and 11-15:1 on dark; never under WCAG AA | Owner, 2026-12-04, through the coordinator's brief; vetoable | DD-01 |
| P0.7 | Font weights and families | A: 500 and 600 cuts of bundled faces first, then Inter, DM Sans and Lato | Owner, 2026-12-04, through the coordinator's brief; vetoable | Licenses verified from primary sources; only OFL-1.1, Apache-2.0, MIT, UFL-1.0; pinned files, never hotlinked. DD-03 |
| P0.8 | Showcase decks | A: `examples/showcase/<theme>/`, one deck per theme, listed first | Owner, 2026-12-04, through the coordinator's brief; vetoable | The generated corpus stays as coverage. DD-11 |
| P0.9 | Where the work is tracked | A: this program, one program and one burndown for records and engine defaults | Owner, 2026-12-04, through the coordinator's brief; vetoable | DD-00 |
| P0.10 | How a default look is made | A: showcase, starter and samples use records and composition only; everything exports native | Owner, 2026-12-04, through the coordinator's brief; vetoable | No overlays, no per-slide patches. DD-11, DD-08, DD-12 |

## Later decisions

| Date | Decision | Who decided | Note |
| --- | --- | --- | --- |
| 2026-12-04 | Reseal the pinned fixtures a DD change moves (byte locks, the reference series-name route), and add the 65-picture candidate set | Owner, 2026-12-04 ("My answer is yes to both") | Each reseal is listed with its reason in the pull request; the route is measured again in PowerPoint |
| 2026-12-04 | Photograph size: the smallest that still looks right on a full slide, 1600 px long edge at quality 70 | Owner, 2026-12-04 ("as small as possible"); the size picked by the coordinator | DD-10 |
| 2026-12-04 | Ask the owner only when blocked; otherwise decide for the users and record the call here as vetoable | Owner, 2026-12-04 | Applies to every open DD point |
| 2026-12-05 | Chart text never falls back to pure black or white while a scheme color reaches 4.5:1: axis and legend text take the primary text color, labels inside marks the text, then the background color | Coordinator, at the starting session's request; vetoable | DD-01; `check:defaults-metrics` counts pure-black chart text only where a scheme color would have worked |
| 2026-12-05 | DD-07 in two pull requests: the records and named references first (DD-07a), the engine default after (DD-07b) | Coordinator; vetoable | DD-07b moves every pinned fixture that relies on the default, so it is sequenced with the sibling session's reseals |
| 2026-12-05 | Order with the sibling session: DD-20 after FR-16, DD-24 after FR-19, DD-26 before or beside FR-14 | Coordinator and the sibling session; vetoable | DD-20 builds on the per-side padding; DD-24 becomes a default through FR-19's display-title key |
| 2026-12-18 | Restore the themes `minimal`, `classic` and `bold` next to `studio`, `night` and `gazette`; this overrules the "replace, no aliases" part of P0.3 | Owner, 2026-12-18, on the "OPF 0.38 decisions" page | DD-07b; the restore is open as a draft pull request until it merges, and the burndown row follows it |
| 2026-12-19 | `@openpresentation/photos` is not part of 0.38.0 and stays private; the owner prefers pointers to photographs in the gallery over shipping them in a package, and the shape of that is not decided | Owner, 2026-12-19, round-3 decisions (item 10) | Changes the P0.1 route (a package of its own); DD-10 and its publish step are parked |
