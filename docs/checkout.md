# Working with a small checkout

A depth-one clone contains source, licenses, schemas, examples, tests and the active visual baselines. The scanner budget applies before installing dependencies. A source build needs additional data.

## Setup

Run `pnpm install --frozen-lockfile` from the workspace root. The private workspace's postinstall restores pinned files and builds the two icon records. CI uses the same install. Consumers of published packages need no fetch step or network connection at runtime.

- For audits and trackers alone, run `node scripts/fetch-assets.mjs --fidelity` with Git and Node. This also prepares the standalone tracker workflow.
- For all pinned data, run `pnpm fetch:assets`. If lifecycle scripts are disabled, also run `node packages/gallery/scripts/build-icon-sets.mjs --restore` after installation.
- Run `pnpm build` for the packages. The PPTX build stages the exact ESM file from its pinned npm development dependency, checks the lock integrity, length and SHA-256, and preserves the browser ZIP mapping.
- Run `pnpm check:checkout-size` on a committed change. It measures a fresh depth-one clone of HEAD, including Git metadata. CI runs it for code and documentation changes. The limits are 96,000,000 bytes in total and 5,000,000 bytes per tracked file. A reviewed exact path in `scripts/check-checkout-size.mjs` can exempt one file from the latter. Its bytes still count toward the total.

## Data and provenance

[The asset lock](../scripts/assets.lock) names an immutable [source commit](https://github.com/OpenPresentation/opf/tree/c705937b24cc3bfc5117cd671cfdc1606470b71e) followed by SHA-256 and path for each file. The first restore fetches that snapshot into a temporary bare Git repository and reads only named blobs. It discards that repository afterward. This costs a one-time shallow transfer per clean workspace and requires GitHub access. [A second lock](../scripts/assets-2026-12.lock) does the same for files that were finished after that commit, from [its own source commit](https://github.com/OpenPresentation/opf/tree/1007d92525fffafe7aee53c894e9c3eaafdb79c1). No extra service, release credentials or branch is needed. A repeat restore with all files present verifies local hashes offline. A mismatch stops the restore. Save edits elsewhere before removing a mismatched cache file.

Ignored local copies use the original paths so existing relative links inside decks, evidence, scripts and tests still work.

| Inputs | Purpose |
| --- | --- |
| Font fidelity and release readiness | Historical parity, audits, snapshots, native comparisons and tracker inputs. Authored overrides stay in Git. The fetch step derives both tracker JSON files locally. The checked-in summaries include their digests. Detailed Markdown is under `artifacts/trackers/`. |
| Renderer fonts and photographs | All 131 original TTFs and 63 JPEGs, plus 24 example copies. The renderer and photo packages keep their manifests, license texts and original bytes. |
| Integration, package and script fixtures | The frozen 0.37 corpus, selected large measurements, raster images, native saves and regression data. |
| Published gallery comparison | The 684 gallery snippets from `de1ddff`. Standalone registry checks restore this one input on first use when the workspace install was skipped. |
| Finished records of December 2026 (second lock) | The native test summaries of releases 0.38.0 to 0.39.1, the PowerPoint files saved by earlier releases, the two video clips of the playback example, the photographs of the gallery previews, and the compiled image engine `packages/render/wasm/raster.wasm` (its sources and digest stay in Git). |
| Historical render baselines | Previous example and template hashes. The active example and template sets and review notes remain tracked. |
| Gallery icon sets | The existing generator recreates Lucide, Tabler, Phosphor, Material Symbols and Health Icons from the pinned npm packages. The index, notices and catalog hashes stay tracked. |

For a new or changed input, remove its old lock entry and ignore rule before tracking the replacement, or pin a reviewed immutable source containing the full set and update the affected hashes. Keep runtime licensing and manifest checks current. Refresh trackers with `pnpm build:font-tracker` then `pnpm build:gallery-tracker`. Commit only the summaries. Preserve the source commit or migrate the data before any future history rewrite.
