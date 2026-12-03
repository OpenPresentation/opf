# Open and planned items in OPF (as of the 0.37.0 release)

Index for the decks study, so recommendations do not duplicate work that is already planned or open. Sources: REPO at the 0.37.0
release commit (`docs/programs/format-requests/`, `shapes/`, `layout-harvest/`, `format-audit/`, `native-testing/`,
`docs/handoff/2026-11-25/README.md`, `docs/BACKLOG.md`, `changes/`) and **one** call
`gh issue list --repo OpenPresentation/opf --state open --limit 500 --json number,title,labels` on 2026-11-27 (succeeded: 138 open
issues; raw output in `tools/open-issues.json`). Titles are summarized, not copied in full; states are as the source shows them.

Program state in short (measured by reading the burndowns):

- **Format requests (FR, 0.37.0)**: FR-01 to FR-11 done and shipped in 0.37.0. The burndown still lists FR-07 as `in-progress`
  (only part 1 logged), but its three parts (table `colorScale`, chart `bands` + `bullet`, `metric.gauge`) are in the 0.37.0 schema.
  Moved to **0.38 studies**: CR 8 slide templates (with CR 10 beat guidance / slide takeaway), CR 8 brand kits with CR 17 brand
  constants, CR 13 a variable computed from data. Cut to issues: opf#1433, opf#1434, opf#1435. Deferred: CR 18 repeat slide.
  Undecided schema proposals parked by the owner: opf#1275 (one fill vocabulary) and opf#1281 (six-column grid).
- **Shapes (SH)**: SH-01 to SH-27 all done. No open SH item.
- **Layout harvest (LH)**: 199 rows; open or not finished: LH-10, LH-16, LH-34, LH-41, LH-101, LH-106, LH-110, LH-121, LH-144,
  LH-159, LH-167, LH-177, LH-178, LH-183, LH-188, LH-189, LH-190, LH-191, LH-192 (proposal); LH-124 descoped; LH-187 and
  LH-193 to LH-199 "done, PR pending" (owner approved the sheets).
- **Format audit (FA)**: FA-00 to FA-37 integrated or approved; nothing open that touches the study's devices.
- **Native testing (NT)**: NT-00 to NT-09 opened 2026-11-25; NT-02 (Keynote driver, not run yet), NT-06 (LibreOffice runner,
  open follow-ups), NT-09 (Keynote export profile, held) still open.
- **`changes/`**: only `README.md` and `config.json`: no unreleased fragments after 0.37.0.
- **`docs/BACKLOG.md`**: slide transitions and content animations, deferred out of v1.

---

## Pictures

| Id | Title (short) | State | Covers |
| --- | --- | --- | --- |
| opf#1288 | Design: theme-level picture corner and matte | open | one picture corner radius / matte set by the theme |
| opf#1284 | Layouts: picture-led records (quote beside picture, statement over picture, mosaic, half hero) | open | new layout records built around pictures |
| opf#1422 | Ideas for later: two-face font schemes, two original themes, theme-level type and picture options | open | theme-level picture options (also in Themes) |
| LH-34 | Image callouts: labels as real text over a picture | review | `image.callouts` qualification |
| opf#1316 | Import: three differences after a PowerPoint save (table data, code runs, image crop) | open | import of image crop (I) |
| opf#1279 | Native video and audio in PPTX export | open | media, not pictures |
| opf#923 | Future: native PowerPoint video export, import and playback | open, descoped | media |

## Backgrounds

| Id | Title (short) | State | Covers |
| --- | --- | --- | --- |
| opf#1275 | Decide: one fill vocabulary for backgrounds and shapes (schema review O2) | open, decision parked by owner (FR decisions R4) | would give backgrounds the shape fill vocabulary (radial/path gradients); closest item to "radial glow background" |
| opf#1305 | Backgrounds: infer the tone from an author overlay or the picture; suggest it in the editor | open | text tone on picture backgrounds |
| opf#1300 | Decide: an authored deck background on message-only slides | open | accent surface vs authored background |
| opf#1287 | Design: optional ground rotation across content slides (theme variant) | open | alternating background grounds |
| opf#1418 | PPTX export: a semi-transparent slide background draws darker in Keynote | open | export fidelity |

## Free positioning and composition

| Id | Title (short) | State | Covers |
| --- | --- | --- | --- |
| opf#1281 | Layouts: a shared six-column grid for templates (schema decision) | open, decision parked by owner | grid-based placement in layout records |
| opf#1256 | Research: should an overlay shape's geometry flip in a right-to-left deck? | open | overlays in RTL |
| opf#1402 | Layout: four one-item blocks draw as narrow columns; three-column anchors short content to the bottom | open | grid quality |
| opf#1412 | Layout sweep 2026-11-23: 55 slides that waste or misplace space | open | composition quality |
| opf#1302 | Layout: remaining whitespace cases (radar row, chartPrimary top, label-less metric rows, avatar teams) | open | composition quality |
| opf#1301 | Layout: display-size caps for short lists, portrait slides and lone charts | open | sizing |
| opf#1232 / LH-10 | Fallback lists exceed the reading measure | open / reopened | reading measure |
| LH-144 | Pages of one paginated slide share type sizes | in progress | pagination |
| LH-101 | Lone metric grows to display size; lone code panel takes the body height | in progress | big numerals (sizing) |
| LH-187, LH-193 to LH-199 | Team fill, short blocks centered, layout records anchor content, tables/charts use space, short bodies grow, diagrams fill, like content keeps arrangement | done, PR pending | composition quality |
| CR 8 (study, 0.38) | Slide templates | study | reusable slide templates (with narrative beats) |
| CR 18 | Repeat slide construct | deferred | repeated slide structure |

## Shapes and effects

| Id | Title (short) | State | Covers |
| --- | --- | --- | --- |
| SH-01..SH-27 | Shapes program | all done | presets, paths, fills, strokes, effects, overlays, connectors, SmartArt, chart-point anchors, signed origins |
| opf#1308 | Authoring guardrails (path strings, number formats, word breaks in small shapes, connector routing, link underline) | open | authoring help for shapes |
| opf#1093 | Text of a flipped asymmetric preset sits mirrored in PowerPoint, not in the preview | open | export fidelity |
| opf#1113 | Overlay shapes anchored to a chart data point | open issue (SH-25 shipped in 0.34) | chart callouts |

## Charts

| Id | Title (short) | State | Covers |
| --- | --- | --- | --- |
| FR-07 | Table color scale, chart bands and bullet chart, metric gauge | shipped in 0.37.0 (burndown row stale) | bands, bullet, gauge |
| opf#1541 | Keynote draws bands and a bullet chart as one stacked bar chart | open | export fidelity (Keynote) |
| opf#1527 | Bands with a scheme color nearly vanish on dark variants (charts, gauges) | open | band contrast |
| opf#1523 | Bands: default step and label contrast short in one catalog variant | open | band defaults |
| opf#1536 | Column chart with legend none still leaves its plot to PowerPoint | open | export plot area |
| opf#1494 | Keynote: highlighted chart shows its series twice in the legend, gray marker | open (bug) | highlight in Keynote |
| opf#1306 | Charts: follow-ups from the 0.34 coverage decks (reference labels over data labels, lone gap point, world chart, Pareto) | open | chart details |
| opf#1299 | Classic-chart fallback for histogram, waterfall, Pareto | open | export |
| opf#1295 | Move chart overlay labels into native chart labels | open | export editability |
| opf#1277 | Write the composed plot area and axis scaling for every classic chart | open | export fidelity |
| opf#1276 | Reference lines on stacked chart types | open | reference lines |
| opf#1092 | Histogram bin labels and Pareto axis differ in PowerPoint | open | export fidelity |
| opf#927 | Report unsupported native per-series line colors on import | open | import |
| opf#924 | Region map chart: offline native map export | parked | world chart |
| opf#240 | Chart data from external spreadsheets | open, descoped | data |
| LH-110 | Explicit reference lines | implemented, awaiting qualification | reference lines |
| LH-124 | A list with one entry per bar becomes the bar labels | descoped | chart + list pairing |

## Diagrams

| Id | Title (short) | State | Covers |
| --- | --- | --- | --- |
| opf#1310 | Decide: PPTX strategy for org charts, hierarchies and Venn diagrams | open | live SmartArt vs shapes |
| opf#1482 | Qualification manifest expects live SmartArt on two slides that 0.36.0 writes as shapes | open (bug) | SmartArt export |
| opf#1128 | SmartArt: inverted pyramid arrangement | open issue (SH-24 shipped in 0.34) | pyramids |
| opf#1273 | Decide after 0.34: D2 as a diagram language (recommended against) | open (owner excluded D2 from 0.34) | diagram languages |
| opf#1304 | Timeline durations: period bands faint under evenly spaced markers | open | proportional timelines |
| LH-16 | Duration-proportional timeline | review | gantt-like timelines |
| LH-41 | Several timelines stack as bands | in progress | timelines |
| LH-121 | Timeline status connector and status words | implemented | timelines |
| opf#510 | Roadmap: Mermaid diagram block | open (the block shipped; roadmap issue still open) | diagrams |

## Tables

| Id | Title (short) | State | Covers |
| --- | --- | --- | --- |
| FR-07 part 1 | `table.colorScale` | shipped in 0.37.0 | heatmap tables |
| opf#1294 | PPTX export: a real slide master and a table style | open | native table style (and master) |
| opf#1316 | Import: table data after a PowerPoint save | open | import |
| opf#366 | Native tab positions and mixed-size table paragraphs drift | open (post-v1) | export precision |

## Text and typography

| Id | Title (short) | State | Covers |
| --- | --- | --- | --- |
| LH-188 | One-message slides grow by message length (statement, quote, lone figure) | in progress | big type |
| LH-189 | Display leading and tracking (display text tracks −1.5%, caps labels +8%) | in progress | automatic tracking; no author key |
| LH-190 | `opf/text-shrunk` reports one full type step under role size | open | shrink visibility |
| LH-191 | Tests pin arrangement growth and exported run sizes | open | size promises |
| LH-192 | Opt-in PowerPoint shrink-on-overflow on export | proposed, waits for owner | autofit |
| opf#1280 | Decide the autofit mode of exported text boxes | open | autofit |
| opf#1292 | PPTX export: native body text by default | open (owner decision pending, handoff 2026-11-25) | editable paragraphs |
| opf#1291 | Every slide title is the Title placeholder | open | export structure |
| opf#1322 | Browsers place tracked display text up to one letter spacing off | open | tracking rendering |
| opf#1315 | Balance display text lines in scripts without word spaces | open | line balancing |
| opf#1317 | One baseline model for all titles in PPTX | open | export fidelity |
| opf#1309 | PowerPoint fidelity gaps at 0.34 (text offset, Aptos Display large, Roboto SemiBold, condensed caps) | open | export fidelity |
| opf#1127, opf#1091, opf#1089 | Wrapped native title, small-run titles offset, native body re-wrap in cards | open | export fidelity |
| opf#1458 | Right-to-left text in headers/footers, punctuation, editor input | open | RTL |
| opf#1313 | The language's digits in slide numbers, list markers, extended charts | open | numbers |
| opf#1530, opf#1507 | Long dates with U+202F; named dates as fixed text in non-English decks | open | dates |
| opf#1303, opf#1400, opf#582, opf#581, opf#278 | Script fonts and line breaking (Arabic, Indic, CJK, Thai) | open | scripts |
| LH-177, LH-183 | Segoe UI Light weights; Yu Gothic weight | implemented | font weights in preview |
| opf#509 | Roadmap: math (equation runs and blocks) | open | math |

## Themes, design defaults and quality

| Id | Title (short) | State | Covers |
| --- | --- | --- | --- |
| opf#1422 | Font schemes that pair two faces, two original themes, theme-level type and picture options | open | serif/sans pairings, theme type scale |
| opf#1285 | Gallery: five new themes on open fonts | open | more themes |
| opf#934 | Publish four legacy gallery font pairings as OPF font schemes | open | font pairings |
| opf#1283 | Equal-size title and subtitle as a theme option | open | theme typography option |
| opf#1289 | A start-aligned fact record as a theme choice | open | layout/theme option |
| opf#1282 | Side-title records (title in the first column, body beside it) | open | layouts |
| opf#1286 | A contents record with end-aligned numbers | open | agenda/contents layout |
| opf#1287 | Ground rotation across content slides | open | backgrounds per slide |
| opf#1288 | Theme-level picture corner and matte | open | pictures |
| opf#1293 | PPTX: reference theme fonts so Design > Fonts restyles the deck | open | export of fonts |
| opf#1296 | PPTX: embed the deck's bundled fonts | open | fonts in export |
| opf#1294 | PPTX: a real slide master | open | master (export side only) |
| CR 8 + CR 17 (study, 0.38) | Brand kits and brand constants | study | brand-level design values |
| CR 10 (study, 0.38) | Beat guidance and slide takeaway | study | narrative |
| opf#1433 | Catalog records that build on another record (`extends`, `rev`) | open (idea) | theme/record inheritance |
| opf#1434 | Locks and a fill-only template mode | open (study) | templates |
| opf#1435 | Fill provenance on a filled deck | open (future) | templates |

## Icons

| Id | Title (short) | State | Covers |
| --- | --- | --- | --- |
| opf#1307 | Icons: follow-ups after RR-63 (PPTX round trip of dropped icons, registry keys, hosting, editor loading) | open | icon plumbing |
| opf#516 | Roadmap: icons from locally installed Iconify sets | open | icon sources |
| opf#1094 | `opf/reading-order` warns on a row of icon groups drawn as cards | open | icon cards |
| LH-159, LH-167 | Icon browser on pptx.gallery; sites register the icon sets | in progress | sites |

## Examples and gallery

| Id | Title (short) | State | Covers |
| --- | --- | --- | --- |
| opf#1412 | Layout sweep: 55 candidate slides | open | default quality |
| opf#933 | Per-kind subpath exports and a size gate (gallery) | open | packaging |
| opf#293 | Slide sizes and purposes: editor switches, aspect-ratio page | open, descoped | gallery pages |
| opf#514 | Roadmap: Markdown conveniences (include, column slots, split images, agenda, code line numbers) | open | authoring |

## Export fidelity and native testing

| Id | Title (short) | State | Covers |
| --- | --- | --- | --- |
| NT-02, NT-06, NT-09 | Keynote driver (not run), LibreOffice runner follow-ups, Keynote export profile (held) | open | native-app testing |
| opf#1538 | Release 0.37.0: candidate, native-app runs and known differences | open | 0.37 native runs |
| opf#1468 | Native app testing: one corpus, one command, per-app drivers | open | program issue |
| opf#1466, opf#1416, opf#1314, opf#1278 | Keynote and PowerPoint for Mac rounds and differences | open | Keynote/Mac fidelity |
| opf#1298 | Opt-in export route for Keynote | open | Keynote |
| opf#1290 | Small native-feel fixes (workbook author, notes size, default alt, properties, names) | open | PPTX polish |
| opf#926, opf#925, opf#1272 | LibreOffice baseline, long-text overflow, promote LibreOffice | open | LibreOffice |
| opf#928, opf#929 | Keynote list overlap; owned native harnesses | open | export tests |
| opf#1480, opf#1479, opf#1478, opf#1229, opf#1103 | Import of Keynote-saved, foreign and LibreOffice-saved PPTX | open | import (I) |
| opf#87 | Roadmap: native PowerPoint compatibility acceptance | open | acceptance |

(Infrastructure, packaging, editor and site issues among the 138 are not listed: opf#1543, 1540, 1522, 1487, 1486, 1485, 1484,
1471, 1459, 1327, 1328, 1321, 1319, 1318, 1312, 1311, 1297, 1274, 1266, 1220, 1139, 932, 930, 922, 921, 920, 362, 298, 297,
251, 250, 517, 515, 513, 512, 511, 508, 506, 505.)

---

## Devices from the dataset with no open item

From the study's context list. "Partial" means an item touches the area but not the device itself.

| Device | Open item? |
| --- | --- |
| Free position, size, rotation and layering of pictures (photo overlapping a card, photo bleeding partly off the slide) | **none** |
| Custom-path (non-preset) picture masks | **none** (documented as deliberately excluded in `docs/image-treatments.md`) |
| Shadow, glow or soft edge on pictures | **none** (documented as deliberately excluded) |
| Picture fill on shapes / overlays | **none** |
| Radial gradient and glow backgrounds | partial: opf#1275 (unifying the fill vocabulary would allow radial background gradients) |
| Split two-color backgrounds | **none** |
| Master-level or theme-level decoration (shapes on every slide) | partial: opf#1294 is the PPTX slide master, not format decoration; CR 8/CR 17 studies |
| Per-card fills, bento grids with spans | **none** (opf#1281 six-column grid is the nearest) |
| Text color that follows an author-colored surface; contrast check for back-layer overlays | **none** |
| Free text box alignment (start/end) and per-block alignment | **none** |
| Author keys for letter spacing, all caps, font weight, line spacing | **none** (LH-189 is automatic tracking only; opf#1422 asks for theme-level type) |
| Very large numerals | partial: LH-101, LH-188 (automatic growth) |
| Eyebrow labels, slide numbers top left | none needed (expressible) |
| Serif/sans pairings | covered: opf#1422, opf#934, opf#1285 |
| Device mockups | **none** |
| Chart: highlight in a chosen color, per-point colors in one series | **none** |
| Chart: rounded bars | **none** |
| Chart: progress ring, doughnut center label, hole size | **none** (gauge shipped as a half arc in FR-07) |
| Chart: callouts on a point | covered (SH-25 shipped; opf#1113 open) |
| Small multiples | **none** (LH-33/LH-93 shared axes are done) |
| Pyramids, 2x2 matrices | covered (shipped); opf#1310, opf#1482 open on export |
| SWOT with headed quadrants | **none** |
| Interlocking rings, hexagon clusters, hub and spoke | **none** |
| Flow / merge diagrams | covered by Mermaid/DOT (shipped) |
| Gantt-style roadmaps, horizontal timelines | partial: LH-16, LH-41, opf#1304 |
| Pricing columns with one raised column | **none** (featured card by color exists, LH-131) |
| Agenda with numbered badges | covered (shipped); opf#1286 contents record with end-aligned numbers |
| Icons in colored circles with chosen colors | **none** (opf#1307 is plumbing) |
