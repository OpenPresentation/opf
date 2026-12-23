# Phased roadmap

| Item | State | Exit test |
| --- | --- | --- |
| ST-01 Discovery | Proposal written. Field and catalog inventory checked against the 47 shared routes | Inventory all schema and gallery families, document ownership, permissions and offline contract |
| ST-02 Pilot | All 128 notes covered. The local browser pilot passed, including PowerPoint comparison and an edit across both sites. Release capture publication and hosted verification pending | Browse 0.38.0 by topic or search, compare authentic captures, copy complete source, deep-link to a chart, edit either pane, inspect, validate and export |
| ST-03 Archives | Fresh tag replay with frozen and newly resolved packages, missed releases, archive search and browser checks passed locally. Hosted verification pending | Post-publish generator produces immutable, replayable tours. Report missing feature mappings, validate version and capture provenance, exercise rerun and repair paths |
| ST-04 Account pilot | Checked on the local Convex backend with test identities. Hosted Clerk verification pending | Save a private chart, reopen a pinned version, publish, discover, fork and revoke. Prove separation with two users and anonymous reads |
| ST-05 Reuse | Local browser checks passed for all 47 Studios with synthetic account reads. Hosted checks pending | Typed API and MCP reads, portable snapshots and lock files. Verify pinning, missing items, conflicts and offline use |
| ST-06 Visual families | All 47 adapters and embeddable panels passed local checks, including Catalog and Export | Keep the standalone layout editor available. Add the remaining families with real samples and shared contract tests |
| ST-07 Remaining inventory | All 47 Studio handoffs and draft downloads verified on local Workers. Unsaved return trip checked in Chart Studio. Accessibility, localization and rollout checks continue | Content, media, branding, intent, data authoring and portability adapters. Check keyboard, mobile, localization, font fidelity, accessibility and worker budgets |
| ST-08 Rollout | Local report, hide and restore drill passed. Hosted rollout pending | Verified previews, historical replay, cross-site navigation, moderation and rollback drills before production |

## Progress

### 2026-12-23

- **ST-03, ST-06, ST-07.** Rehearsed all 30 pending notes at `f85dcc655` using local development packages. Twenty-eight have examples across 32 slides. The two remaining notes cover editing a title while fonts load and keeping its keyboard hint accessible. The eight latest illustrated notes replayed offline with 15 examples. New archives record the intended Studio object. Older archives still replay without that field. The tour branch is at `505a9a99` and the combined branch at `51c3b98d`.
- **ST-03, ST-07.** In Edge, all 15 new embedded drafts retained their exact selection. At 390 and 1360 pixels the embedded and standalone editors both chose the intended shape from three shapes and the font scheme from the deck. The font example uses Roboto as its fallback. Two identical SVG renders each requested a font 651 times, with three searches on the first render and none on the second. Title edits with both faces available needed one measured pass. The missing-face check still requested Playfair Display Bold.

- **ST-03, ST-06, ST-07.** Rehearsed the same 26 notes from `41fd8d601` with locally prepared packages. Twenty now have demonstrations. All 17 Studio drafts reopened at their intended objects. Six notes still need examples for title editing, font handling and PowerPoint import. The release tour branch is at `c1ef292d` and the combined site branch at `baabc824`. Neither changes the 0.38.0 archive.
- **ST-03.** In Edge, the text and artwork PNG downloads matched their originals at 390 and 1360 pixels. The PowerPoint checks compare all 14 chart slices, six cells on a two-inch slide and two export seeds. The summer timetable kept identical SVG bytes while requests for its first header style fell from 330 to 168. Keyboard selection boxes matched the drawing at 320, 390 and 1360 pixels. The viewer chart measures 85,960 fewer bytes of base64 text for Roboto Regular and verifies the unpacked font.

- **ST-03, ST-06.** Rehearsed the 26 pending notes at OPF `41fd8d601` on prepared development packages. Fourteen have examples, including two new Font Scheme Studio drafts for three notes. One checks SVG families and embedded PDF fonts. One compares Inter widths with and without HarfBuzz and checks the complete fonts in the offline SVG. Twelve notes still need examples. The 0.38.0 tour stays frozen.
- **ST-05.** Private source downloads on the account branch `e1d8b88` follow receiving slide and block IDs. Deck Studio and MCP reject ambiguous or missing destinations before reading pins. A valid embedded deck remains available offline. Passed 558 Studio and MCP tests, the separate local account backend test and 16 Edge cases.

- **ST-06, ST-07.** Composition and Group Studios edit measured track weights. The embedded panel follows source edits, rejects stale form submissions and commits a ratio in one undo step. Offline Edge checks at 320 and 1360 pixels covered the harbor repair draft, a nested group and draft export. The archived slide `example-76e77d25a613-47` also opened with its original 3:2 split and exported an edited 1:1 split.
- **ST-07.** Rehearsed edit, clear and undo for 39 targets in the 147 starters and 60 in the release archive. The other 104 archived targets had a single track or used a layout record. The offline 320-pixel Edge check found 484 visible toolbar controls with disclosures closed and 615 with them open. All 47 pages fit the viewport in both states.
- **ST-03.** Rehearsed pending tour inputs from OPF `951acdc3a` with local development packages. All three additions, five of thirteen changes and three of eight fixes had verified demonstrations. The other thirteen notes still need examples. The new walkthroughs check a viewer overflow repair and compare the approved chart label measurements across six engines. The rehearsal left the published 0.38.0 archive unchanged.

- **ST-05, ST-07.** Added shared draft import and export to the editor. A Studio can transfer an unsaved deck with its exact slide and object without an account. The receiving host reviews the copy and owns its undo and save behavior. Files keep the existing version 1 JSON format.
- **ST-07.** All 147 starter drafts reopened at their selected targets. In Edge, the 14-slide Gazette file returned from the account site to the public site with a new, unsaved legend on slide six. The account URL and write count stayed fixed. The 47 local account-site checks used simulated private reads and confirmed that draft files retained notes without adding the account ID. Hosted verification remains open.

### 2026-12-22

- **ST-06.** Added standalone and borrowed React components for all registered Studio kinds. Tested Chart Studio under React 18 and 19 Strict Mode. Switching a shared panel to Table and back kept the editor, and one undo reverted the chart edit after detaching the panel.

- **ST-07.** All 47 panels kept their controls through a host redraw in Edge. Verified draft text, selection, one-step undo and rejection of stale form submissions in Deck Studio. At a simulated 320px phone width, the 47 offline Studios showed 605 toolbar controls with fields expanded. All met the 44px touch minimum and fields used at least 16px text. Real-device and hosted checks remain open.
- **ST-06.** Mounted all 47 panel kinds in a host editor with the new PowerPoint writer. Verified selection, inspection and clean detachment. Deck Studio offers More controls for available objects. The tour can switch panels on one draft. All 137 paired browser cases passed, including a diagram edit, a slide edit, undo and transfer to Diagram Studio. Local package checks passed.
- **ST-01, ST-06, ST-07.** Mapped 188 definitions, 142 major-object properties, 17 schemas and 12 catalog directories. All 147 starters passed draft import. All 47 local Studios rendered, downloaded and reopened their own files under a strict script policy.
- **ST-02.** Draft #1843 adds the shared editor. Chart and Table panels run in Deck Studio and disposable tour copies. Verified exact selection, read-only events, independent sessions, undo and invalid drafts. The local Workers passed 136 browser cases, including a 1.66 MB OPF file transfer.
- **ST-03.** Replayed the release at `2c7d61f936542c68e73139414406d89ee63b3e21` with locked and freshly resolved packages. Reproduced 1,347 previews and 209 decks. Checked 24 additional slides and 21 walkthroughs. Keep 260 matched PowerPoint images private pending approval. Keynote captures remain with the operator.
- **ST-04, ST-05.** Tested private history, pinned reuse, cross-user denial, publication, fork and withdrawal on local Convex with synthetic identities and in-memory blobs. Verified offline snapshots and explicit updates using stable IDs.
- **ST-08.** Rebuild both sites after the editor and renderer ship. Verify hosted identities, tenant and asset isolation, rate limits, native approvals, cross-site transfers, moderation and rollback before launch.

### 2026-12-21

Notified the release operator, inspected the original tour and repositories, and separated the 167-example candidate from the release archive. Documented ownership and implemented the pilot independently of release gates.
