# Phased roadmap

| Item | State | Exit test |
| --- | --- | --- |
| ST-01 Discovery | Proposed design written | Inventory all schema and gallery families, document ownership, permissions and offline contract |
| ST-02 Pilot | Verified locally on the candidate | Browse 0.38.0 by topic or search, compare authentic captures, copy complete source, deep-link to a chart, edit either pane, inspect, validate and export |
| ST-03 Archives | Generator and replay tests in place | Post-publish generator produces immutable, replayable tours. Report missing feature mappings, validate version and capture provenance, exercise rerun and repair paths |
| ST-04 Account pilot | Checked on the local Convex backend with test identities. Hosted Clerk verification pending | Save a private chart, reopen a pinned version, publish, discover, fork and revoke. Prove separation with two users and anonymous reads |
| ST-05 Reuse | Local pins for all families, Deck Studio and MCP bindings. Hosted checks pending | Typed API and MCP reads, portable snapshots and lock files. Verify pinning, missing items, conflicts and offline use |
| ST-06 Visual families | 47 shared adapters including Catalog and Export | Keep the standalone layout editor available. Add the remaining families with real samples and shared contract tests |
| ST-07 Remaining inventory | All families represented. Accessibility, localization and rollout checks continue | Content, media, branding, intent, data authoring and portability adapters. Check keyboard, mobile, localization, font fidelity, accessibility and worker budgets |
| ST-08 Rollout | Local report, hide and restore drill passed. Hosted rollout pending | Verified previews, historical replay, cross-site navigation, moderation and rollback drills before production |

## Progress

2026-12-21 — Version history in the account Studios now distinguishes the open revision from the latest. Restore appends a copy only while the displayed latest version is current. Drafts and pinned references stay intact. Sharing shows which revision each active download link exposes and lets the owner revoke that link independently of a gallery publication.

2026-12-21 — Private collections accept saved revisions, exact object pointers and public pins. Each bookmark can carry a private label and a Studio destination. A link to another Studio opens a separate tab. Version links find the first matching slide, while object links open an independent draft. Local Convex and browser tests exercised two identities, labels, filtering, cross-Studio links and withdrawal. The Clerk development scenario in `tests/signed-in/studio-collections.spec.ts` on .com still needs the hosted environment.

2026-12-21 — A shared Studio finder groups all 47 routes into the 12 inventory families and searches by task as well as name. Both sites supply their own links so Layout Studio retains its separate routes.

2026-12-21 — The site importer matched 321 compared PowerPoint images in 54 public JSON examples from the release-tier run on `bafb34098`. A local rehearsal outside the site checked both generation and late attachment to an immutable archive. No images were approved or published by that rehearsal. Keynote support has fixture coverage pending the revised operator run.

2026-12-21 — Public gallery cards and publication review render OPF locally. The Studio sends the reviewed digest for comparison with the server projection. The real local Convex isolate required OPF precompiled validators and a UI-independent embedding helper. Two synthetic identities and an anonymous reader exercised private bookmarks, publication, search, reporting, hiding, restoration and withdrawal. The separate identity and idempotency suites passed all 16 tests. The Cloudflare and Clerk configuration for a hosted test remains separate.

2026-12-21 — Deck Studio and the account MCP tool `bind_studio_objects` apply an adjacent JSON Pointer map to a copy of a deck. Review the result before accepting it. A separate private lock records the exact inputs and output. Tests cover historical revisions, withdrawal, missing pointers, catalog conflicts, offline replay and keeping the lock out of shared OPF. The test backend uses fixtures. Hosted identity verification remains open.

2026-12-21 — Catalog Studio inspects eight record kinds, keeps icon sets in their own Studio, traces consumers in the correct namespace and moves a selected record to custom. Export Studio stores options in `extensions["org.openpresentation.export"]`. Only Studio hosts interpret this extension. The comparison reads real PPTX bytes with the OPF importer, lists changed JSON paths and warnings and lets the author open a copy. This checks the engines. Native application testing remains a separate track.

2026-12-21 — Seven intent adapters. Narrative shows coverage by slide and edits a beat in a deck-local plan. Audience, Purpose and Tone show resolved planning guidance alongside the actual slide. Language supports deck tags and slide overrides. Social Platform distinguishes speaker metadata from organization footer links. Reference edits individual rich runs and can append a list of cited sources.

2026-12-21 — Image Studio edits fit, focus, masks, opacity and edge placement on blocks, with pixel cropping for local raster files. Video Studio uses the native linked play badge. Embed Studio edits the page, ratio and static preview without loading the site. Asset Studio edits a shared registry entry and can add a picture and a slide together. A video link still needs connectivity for playback.

2026-12-21 — Icon Studio selects individual slide marks, list items, metrics, groups, shapes and inherited styles. The existing icon picker offers catalog search and SVG import on its supported targets. Icon Set Studio edits embedded sets, including individual SVG paths. Copying a deck embeds referenced gallery glyphs.

2026-12-21 — Furniture edits one header or footer zone at deck or slide scope. Logo edits the selected organization's artwork and light or dark version. Watermark supports text or local images. Replacing an image rejects stale drafts and leaves other organizations and variants intact.

2026-12-21 — Dataset edits one named table for every consumer, including IDs with dots. Data Source edits provenance without contacting any connector. Variable and Template share typed inputs and the core variable resolver. Copy filled example leaves the template untouched.

2026-12-21 — Deck and Slide edit metadata through one undoable patch and preserve rich headings. Composition exposes slide and group arrangements separately. Group edits spacing and block order within the selected parent. The same discovery function supplies the editor, tour and library.

2026-12-21 — Twenty-one shared Studios. Text edits one run at a time, including links. List preserves the written `items` or `bullets` field together with its numbering and offers controls for indentation, levels and restarts. Paragraph and list copies stay separate when both share a block. Background edits the chosen deck or slide design field.

2026-12-21 — Public Studio revisions now have an independent publication ID and a digest over the embedded document. Added search and lookup through the account MCP and API, direct reuse from code, and public ZIP downloads. Local browser verification used a simulated public endpoint. It checked that a chart could be opened and downloaded without a private read, then withdrawn without losing an existing draft. Hosted verification, moderation and license review remain open.

2026-12-21 — Shape, connector, fill, stroke and effect use shared discovery on nested blocks and overlays. All 187 presets in the editor's shape gallery passed SVG rendering and editable PowerPoint geometry checks. Native application comparisons remain separate. A picture mask stays with the image. A connector can be reused between two neutral endpoints. Effect references retain the actual OPF field name, including inner shadows, reflections, soft edges and blur.

2026-12-21 — Layout is the thirteenth shared adapter. The standalone .org editor opens a deck at `/layout-studio/deck`, alongside its existing autosave and Playground flow. The shared workspace uses the editor's region designer. All 48 catalog layouts passed record validation, private extraction with offline validation and public projection tests. The reusable object is the layout selected by the pinned slide, with neutral examples in its regions. Public layout examples keep region geometry and omit the original deck's design and content. The .com pilot uses `/layout-studio`.

2026-12-21 — Twelve of the 47 planned Studios have shared adapters. The five design additions passed local browser checks for export, cross-site handoff and reuse. Private design snapshots preserve referenced catalog records from the selected revision. Public design studies permit registered catalog choices and a restricted set of overrides. The account tests use simulated identities. Hosted verification remains open.

2026-12-21 — The .org guide supplements the original archive with 23 more rendered slides. All 33 additions have demonstrations. The generator rehearsal and unresolved warnings are recorded in the site's feature tour guide. The first seven Studios passed the two local Workers' export, handoff and offline tests. Design Studios now share the editor's existing catalog switches and distinguish an authored deck value from the current slide's override. Heading styles use their actual title, subtitle or tag pointer. A surface belongs to the block it decorates.

The editor exports a data-only Studio catalog and a matching adapter registry. Each entry owns its starters and any specialized editing controls. Site routes use the same names. The adapter contract tests validate every starter, apply each control and undo the change. As each family lands, check the two site hosts, public projections and archive handoffs independently.

2026-12-21 — Notified the release operator. Isolated the program on local branches. Inspected the candidate demo, current schema, editor, gallery, MCP and both Astro hosts. No change to the release plan.

2026-12-21 — The three branches are named `codex/studios-tours`. The sites are testing the workspace editor, core, renderer, PPTX and gallery through local dependency links. Their published pins remain untouched. Keep the site branches in development until a later release contains the editor's new subpath. The site bump runs tour generation in the regenerable preview step. Before publishing 0.38.0, compare the candidate and tag, supply a curated plan for the released SHA, audit change coverage, and import verified native evidence. The candidate archive must never be relabeled.

The private pilot stores complete embedded decks through the existing authenticated versioned deck service. A chart can be addressed by a pin followed by a JSON Pointer, for example `opf-library:dk_0123456789abcdef01234567@2#/slides/0/blocks/0/chart`. The host helper materializes a normal chart block. Its optional `extensions["org.openpresentation.library"].reference` preserves the pointer for explicit reuse. Offline readers use the chart field. Treat the reference as untrusted input and never auto-fetch it. A plain copy omits the private reference. Dataset-dependent charts still need their complete deck.

The public pilot accepts a reviewed projection of an inline category or bubble chart. Each publication has a separate ID. The pilot proposes an explicit CC0 opt-in and a limit of 50 active publications per account. Review both before rollout. Outstanding work includes asset digests, finer-grained agent grants, richer publishing, moderator workflows and hosted end-to-end verification. The cross-site transfer uses the existing compressed OPF fragment format. Keep private links out of public examples and logs.

2026-12-21 — Both packaged local Workers passed the chart handoff test. The .com pilot now includes private collections of immutable pins. Local Convex tests cover anonymous and cross-user denial, publication, withdrawal and bookmark isolation. The .org generator uses the full package notes, reports unmapped entries, validates optional native capture metadata and replays the pinned 0.37.1 baseline. No live accounts or hosted infrastructure were changed.

2026-12-21 — The .com branch at `435fdb4` adds the authenticated `read_studio_object` MCP tool and a typed reader for chart, table, metric, diagram, timeline, quote and code. A deck pin lists supported paths. A field pin returns a standalone OPF example plus a separate private lock with source and snapshot hashes. The browser can open a chart pin as an independent draft and download an offline copy. The API honors optional `baseVersion` on version uploads. Chart Studio supplies it on every revision save and offers reload or fork on conflict. Tests exercised the real handlers against local storage doubles. Account deployment, asset-dependent objects, dependency refresh and hosted verification remain open. See `docs/studio-pilot.md` on the .com branch.
