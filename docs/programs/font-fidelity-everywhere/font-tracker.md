# Per-font fidelity tracker (FF-40)

Generated from the [pinned inputs](../../checkout.md). Run `node scripts/fetch-assets.mjs --fidelity` for the full report in `artifacts/trackers/font-tracker.md` and the local `font-tracker.json` beside this page.

JSON SHA-256 `1d685159247d8c9d0f0462d8ada6b01f22e54f32628624da0d3f3abcf39188a2`

## Summary

172 records: 172 policy families. 172 route to a face that opf-render bundles (a code-table route counts when every face of its chain is bundled); 0 do not. 7 records were read by the committed parity run in a way that is stale against main (rerun needed).

| Status | Count | Severity | Meaning |
| --- | --- | --- | --- |
| `loading-gap` | 0 | 3 | The family's preview face is not bundled by opf-render, so every host falls back to another face. A face that is bundled but not yet released to one host (the gallery editor) is noted in hostLoading and the next action, not counted as a gap. |
| `style-gap` | 0 | 2.5 | The preview face is bundled, but styles the family needs are missing from the bundle. |
| `policy-gap` | 0 | 2 | A face ships in the renderer but the family has no row in the font policy registry. |
| `needs-special-path` | 0 | 3 | No ordinary look-alike can serve the family and no code-table route is bundled for it: it needs a dedicated math, emoji or symbol-encoding path. |
| `code-table` | 0 | 1.5 | A symbol-encoded family (Symbol, Wingdings, Webdings) previews through a code table (FF-45, opf-render#94 and #95): each code maps to Unicode and draws with the first loaded open Noto symbol face at the verified font's advance. The route is bundled and verified in opf-render's node, browser and raster tests; native PowerPoint verification of symbol runs is not recorded, and the open glyphs differ in shape from the originals. |
| `visual-gap` | 0 | 2 | A bundled visual look-alike is routed, with styles present; metric qualification, appearance or measurement work remains. |
| `script-gap` | 25 | 2 | A bundled Noto script face is routed. The script corpus (FF-44) qualifies its coverage and shaping and measures the installed original where there is one; no open face is metric-compatible, so the route stays visual, and the native PowerPoint comparison (FF-46) and any recorded appearance gap (compact originals, serif originals) remain. |
| `baseline-needed` | 4 | 1 | An open family is bundled with the styles it needs; a fresh per-host verification and acceptance record is the remaining work. |
| `metric-measured` | 0 | 0.5 | A metric-tier route measured against the real font in four styles on the source path (width bar met). Vertical metrics and line breaks are not yet recorded, and per-host and native verification remain, so it is not verified. |
| `documented-visual` | 65 | 0.5 | RR-17: a bundled visual look-alike with its own fixture in every host (node, browser, editor, gallery editor) and its measured gaps against the real font recorded (widths per style, line breaks, vertical metrics, outlines, coverage). Reflow against the real font is expected and documented; native PowerPoint verification (FF-46) remains. |
| `qualified` | 78 | 0.1 | RR-17: an open family that draws as itself, or a metric route whose four-style widths and line breaks are within the bar, with its own fixture in every host (node, browser, editor, gallery editor). Native PowerPoint verification (FF-46) remains. |

| Phase | Count | Owner's phase |
| --- | --- | --- |
| 1 | 4 | Reconcile and baseline |
| 2 | 0 | Loading and style coverage |
| 3 | 0 | Aptos compatibility |
| 4 | 25 | Remaining replacements |
| 5 | 143 | Native verification and parity |

Phase is the earliest owner phase with unfinished work for the family. Phase 5 (native verification and the full parity rerun) applies to every record: native verification is 169 verified, 0 partial, 0 failed, 3 unverified (see Native evidence).

| Class | Count |
| --- | --- |
| proprietary-latin | 53 |
| proprietary-script | 42 |
| open | 74 |
| special | 3 |

| Host | Verified | Unverified | NA |
| --- | --- | --- | --- |
| node | 145 | 27 | 0 |
| browser | 144 | 28 | 0 |
| editor | 145 | 27 | 0 |
| galleryEditor | 145 | 27 | 0 |
| galleryCards | 100 | 44 | 28 |

`verified` means per-family evidence exists in a repository; `unverified` means a face is routed but no per-family acceptance exists; `NA` means no intended face exists to load in that host. Hosts: `node` (opf-render registries; the default `prepareNodeFonts` pack is `base`, Roboto only, and the office, open and script packs load only when requested), `browser` (opf-render browser registry), `editor` (the opf-editor playground), `galleryEditor` (the vendored opf-editor bundle inside pptx.gallery, 33 eager faces) and `galleryCards` (pptx.gallery's self-hosted preview webfonts for cards and pages, upright regular and bold only). Loading routes per host are in each record's `hostLoading`.
