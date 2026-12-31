# OPF Release Process

For the four-repository event/gate/target matrix and current agent deployment authority, see [CI/CD contract](ci-cd.md). Package publication still uses only the Release and tag-triggered trusted-publisher workflows described here.

Use Node 24 (`24.x`) for all future source, candidate and registry verification.
The packages declare the open-ended `engines.node` `>=22` (RR-20, tested on Node 22, 24 and 26 by the `node-range`
CI legs, which run in the nightly workflow, before every release and on pull requests labeled `full-ci`); a closed range such as `24.x` makes npm on any other Node silently install an older release, and
`pnpm check:engines-range` fails on one, including in a lockfile that pins a release made after the fix.
The next releases must document the [Node 24 migration](migrations/node24.md)
and use new versions. Historical dual-runtime release records remain unchanged.

This document is the release runbook for the nine published packages of this repository:
[`@openpresentation/opf`](https://www.npmjs.com/package/@openpresentation/opf) (core, `packages/javascript`),
`@openpresentation/cli`, `@openpresentation/opf-render`, `@openpresentation/opf-pptx`, `@openpresentation/opf-odp`, `@openpresentation/opf-keyx`, `@openpresentation/opf-editor`,
`@openpresentation/gallery` and `@openpresentation/mcp` (the MCP server, first published with 0.27.0; its first publish needs the
trusted-publisher entry of `docs/programs/monorepo/owner-steps.md`, O1b). They are released together, at one version, with one tag.

## Release: one click

> Historical cutover: this workflow lane was introduced for the canary `0.26.0-rc.0` (MR-41), then 0.26.0 (MR-44). Releases up to 0.25.x were made from the four old repositories with
> a per-package train; that process is retired and not described here.

**One version, one tag, one workflow.** All nine packages carry the same version (`pnpm check:versions`); a release is the tag
`vX.Y.Z` on a commit of `main`, published by `.github/workflows/npm-publish.yml` in dependency order: gallery, core, render,
PPTX, editor, CLI, MCP. In 0.x a breaking change is a minor release and everything else a patch. Prereleases (`0.26.0-rc.0`) go to
the dist-tag `next`, releases to `latest`; both are passed explicitly to `npm publish --tag` for every package.

### Run a release

Actions, **Release**, **Run workflow** on `main`:

| Input | Meaning |
| --- | --- |
| `version` | `X.Y.Z`, `X.Y.Z-rc.N`, or `patch` / `minor` of the shared line (the highest `latest` of core, CLI, render, PPTX, editor and MCP) |
| `dry-run` | Default **true**: rehearse everything up to `npm publish --dry-run`; nothing is committed, tagged or published. Set false for the real release |
| `skip-gate` | A dry run only: skip the slow gate |
| `fresh-gate` | Run the slow gate even when it already passed on this commit |

Run it with `dry-run` true first. After the rehearsal succeeds, and after the native-app run on that commit (below) passes, run the same version on `main` with `dry-run` false for the real release. The jobs:

1. **plan**: a real release runs on `main`, and the check `verify` is green for its head (one API call, no waiting).
2. **gate** (parallel with prepare): `nightly.yml` called on that commit: Windows, macOS, Node 22 and 26, the packed-install,
   registry and npm 12 consumers. A red leg stops the release before anything is committed or tagged. The gate runs **once per
   commit**: when a Nightly or a Release run on exactly this commit, started by the schedule or by hand in the last 48 hours,
   passed as a whole with every gate job in it, `plan` links that run and the gate is skipped (`scripts/release-gate.mjs`). So
   the real run after a green dry run does not repeat it. A failed, partial, older or unreadable run is no evidence, and the gate
   runs. A new job in `nightly.yml` must be added to `GATE_FAMILIES` in that script (a test fails until it is).
3. **prepare** (parallel with gate): `node scripts/release.mjs prepare <version>` in the runner: sets the nine versions, core's
   peer ranges and `PEER_RANGES` (`packages/javascript/src/node/peers.ts`), assembles every `changes/` fragment into its package
   changelog (a package without a fragment gets "No package changes; released with the set."), applies the gallery stability gate
   and the version rules below, refreshes the lockfile, and uploads the result as a patch. A **prerelease** (`X.Y.Z-rc.N`) only sets the versions: it leaves every changelog and `changes/` alone, and its GitHub release notes are assembled from the fragments (`release.mjs notes`), so the stable release that follows carries every note. A refused version fails here, in two
   minutes.
4. **commit and tag** (real release, after gate and prepare): with the GitHub App's token (a bypass actor on the `main` ruleset)
   applies the patch as one commit `release vX.Y.Z` on exactly the commit the gate tested, pushes it to `main`, then pushes the
   tag `vX.Y.Z`. If `main` moved during the run, or the tag exists, it stops. A tag pushed with the App's token starts
   `npm-publish.yml` (a tag pushed with `GITHUB_TOKEN` would not).
5. **npm-publish.yml** on the tag: `plan` (the tag is on `main`), `build` (one install and build, `pnpm pack` of the nine,
   `scripts/stamp-githead.mjs` adds `gitHead` to each tarball because `pnpm pack` omits it, a smoke test installs the nine
   tarballs together, renders the quickstart deck and runs the CLI), `mcpb` (beside `build`, in its own runner: builds and checks
   the full Claude Desktop MCP bundle with all script fonts and retains it with its SHA-256; nothing on the publication path
   needs it), `publish` (the only job with `id-token: write`; the
   pre-publish gate, then `npm publish <tarball> --access public --provenance --tag <tag>` nine times, printing npm's own output; a version already on npm is
   skipped. Once npm accepted an upload the package is published: if the registry does not serve it yet it is logged as
   **pending**, which is not a failure, and the job goes on), `verify` (below: it first waits for the registry), `release` (the GitHub release, notes grouped by package), `assets` (after
   `mcpb` and `release`: attaches the checked versioned `.mcpb` and its `.sha256` file to that release) and `report` (a failed
   publication opens the issue "Release vX.Y.Z failed", labeled `release-failed`; missing bundle assets open a separate issue,
   labeled `release-assets-missing`, because the packages are live).
6. **follow the publish run** (the Release run waits for it and judges its publication jobs with
   `scripts/release-publish-run.mjs`: it is green when the nine packages are published and verified and the GitHub release
   exists; missing bundle assets are a warning there and do not hold back the site bumps).

Time target: about 20 minutes from the click to nine verified packages (measured in MR-44).

### Native-app run (between the dry run and the real run)

The commit of `main` that the dry run tested is the release candidate. Before the real run, an agent on the Mac, with Keynote
running, runs `pnpm native keynote --tier candidate --release <version>` (the smoke tier plus the files whose
slides changed since the last release) and then `--tier release` on a checkout of that commit, and every
`new` item is reviewed. A run that exits with 2 is not a pass. A reviewed difference that is OPF's defect and first seen in this
candidate blocks the release until it is fixed (a new candidate, run again) or the owner accepts it in writing on the release's
tracking issue; a limit of Keynote is recorded and does not block (decision D1). PowerPoint on Windows keeps its before-merge
pass, and the Impress nightly leg reports only. If `main` moves before the real run, its new head is a new candidate. Both runs
pass `--release <the version being released>`; after the release, the Keynote summary is written from the reviewed candidate
run without opening Keynote again (`--from-run <dir> --release <version> --write-summary`) and committed with the updated known
records in a small pull request. The rules, who does what and how to read a result: [native-testing.md](native-testing.md).

### Version rules

- `prepare` refuses a version that is not above the shared line's previous release, and one already on npm for any package
  (a published version is never reused; fix forward).
- **The gallery stability rule** (`scripts/gallery-stability.mjs`, `pnpm check:stability`; see
  [default-catalog.md](default-catalog.md)): a removed record id or a `CATALOG_SCHEMA` change needs a **minor** release; `prepare`
  refuses a patch. New records and changed looks go in any release, as long as a gallery fragment declares the change (its
  `drawing` entry), so the release notes name it. An undeclared one is refused. From 1.0 on
  no record is removed and no published theme, color scheme or font scheme changes its look within a major version, declared or not. The baseline is the gallery's `latest` dist-tag, never its highest version.
- **The publish gate** (`release.mjs check-publish`, run by `publish`): each package's version is above its own registry
  `latest`, except the gallery, which is compared with the shared line, because its `latest` was 5.0.0 before it joined the
  shared 0.x line (D16). A stable version needs `latest`, a prerelease must not take it. 5.0.0 and the older gallery versions
  stay published and are never deprecated; because they are above the shared line, every gallery publish names its tag explicitly.
- The shared line cannot use 1.0.0 to 5.0.0 (taken by the gallery): the first stable major for all nine is 6.0.0.

### Trusted publishing

All nine packages have the trusted publisher: GitHub Actions, organization `OpenPresentation`, repository `opf`, workflow filename
`npm-publish.yml`, no environment (owner steps O1 in `docs/programs/monorepo/owner-steps.md`). npm checks the entry against
the **top-level** workflow of the run, not against a reusable workflow that contains `npm publish`, so `npm-publish.yml` is the
workflow that starts on the tag and `release.yml` only pushes the tag. `publish` refuses to publish from any other top-level
workflow. A publish fails with `E404` or `E403 ... not a trusted publisher` when an entry is wrong: fix the entry and re-run
the workflow on the tag. There is no `NPM_TOKEN`, and no local publish: the provenance gate applies to every release.

**A package's first version.** npm takes a trusted publisher only for a package that exists, so the owner publishes the first version of a
new package by hand and adds the entry right after. `@openpresentation/opf-odp` and `@openpresentation/opf-keyx` are new on the shared line: until their entries are there, `npm-publish.yml` cannot publish them.

### Retry and failure

A failed `npm-publish.yml` run is fixed and run again on the same tag: Actions, **Publish OPF npm packages**, **Run workflow**,
ref `vX.Y.Z`, `dry-run` false (or re-run the failed run). Versions already on npm are skipped, so it continues where it stopped.
A partial publish is safe: the `^X.Y.Z` floors point at packages that exist, because the order is dependency order. A real
defect in a published version is fixed forward with the next patch and a new tag; tags are never moved. If `prepare` or the gate
fails, nothing was committed: fix the cause and run the release again.

### Fallback: a release pull request

If no App token is available, or a person prefers review: on a branch run `pnpm release:prepare X.Y.Z`
(`node scripts/release.mjs prepare X.Y.Z`; it needs `pnpm build` first for the stability gate), open the pull request, merge it
on green, then on `main` run `git tag vX.Y.Z && git push origin vX.Y.Z`. The publish workflow is the same.

### Verify

The registry serves an accepted upload some time after `npm publish` exits 0: 1 to 7 minutes for v0.26.0-rc.0 and about 20 for core
in v0.26.9. That lag is waited out in the `verify` job, never failed in `publish` (a lagging package used to fail the publish job
and skip verify and the GitHub release; a manual `gh run rerun --failed` was the fix). The `verify` job runs, in order:

1. `node scripts/release.mjs await-registry X.Y.Z --wait 60 --poll 15 --max-poll 120`: for each package still missing, requests
   the version's own registry document (`/@scope%2fname/X.Y.Z`) with `Cache-Control: no-cache` and a unique query string, so
   neither the npm CLI cache nor a CDN's cached 404 answers. The first look is immediate; the interval starts at 15 s, grows by
   half each round up to 120 s, and each round logs which packages are still missing and for how long. A served package is not
   asked again. Only when the 60 minute budget is spent does it fail, with the staged-package guidance (see Troubleshooting). A
   lookup that errors (HTTP 5xx) counts as not served yet.
2. `node scripts/release.mjs verify X.Y.Z --tag <dist-tag> --commit <release commit> --wait 10 --poll 30`, which waits only for the
   attestation bundle and the scratch install (a few more minutes), and then the smoke test against the registry
   (`release.mjs smoke X.Y.Z --registry`).

For all nine packages `verify` checks the registry manifest,
`gitHead` and the provenance source commit equal to the release commit, the provenance workflow `npm-publish.yml` on
`refs/tags/vX.Y.Z`, the subject digest, the dist-tag, that no manifest carries a `workspace:` range and every sibling range is
`^X.Y.Z`, `npm audit signatures`, and that each package changelog has the version's section. If the budget is spent, re-run the
failed jobs (`gh run rerun --failed`): `publish` is not repeated, because it succeeded. By hand:

```sh
node scripts/release.mjs verify X.Y.Z --tag latest            # exit 0 when all nine verify
npm view @openpresentation/opf@X.Y.Z gitHead dist.attestations.url
npm view @openpresentation/gallery dist-tags --json           # latest is X.Y.Z; 5.0.0 stays published
```

### Claude Desktop release assets

The `mcpb` job of `npm-publish.yml` runs `pnpm --filter @openpresentation/mcp run build:mcpb --check` in its own runner (its
own checkout, install and build) and retains only `opf-X.Y.Z.mcpb` and `opf-X.Y.Z.mcpb.sha256` as the `mcpb` workflow
artifact. This is the full bundle, including all pinned script fonts. Its `npm install` resolves the bundle's third-party
dependencies and font packages from the registry without a lockfile, with `--ignore-scripts`, and never in the runner that
packs the published tarballs; a registry problem or a slow download fails this job only, because `publish` and `verify` do not
need it. The zip entries carry a fixed time, so the same files give the same bytes. A rehearsal builds and checks the bundle
too, without creating a release or uploading public assets.

The order on a real release: `release` creates the GitHub release with its notes first, exactly as it does without a bundle;
then the `assets` job downloads the checked artifact and attaches the two files. If `mcpb` or `assets` fails, the packages and
the release notes are already live: the publish run shows the red job, `report` opens or updates the `release-assets-missing`
issue (not `release-failed`), and the Release run reports "assets missing" as a warning and still bumps the sites. To recover,
re-run the failed job of the publish run (Re-run failed jobs, or `gh run rerun <run-id> --failed`); it only attaches the missing
files. Reruns preserve release notes and existing assets. They verify an existing bundle/checksum pair, add a missing checksum
from the already uploaded bundle's bytes, or add a missing bundle only if its bytes match the existing checksum. A mismatch fails
instead of replacing a public asset. Retry through the existing trusted workflow; never repair a release with `--clobber`. The
`mcpb` artifact is kept for 14 days: re-run a failed `assets` job within that time (if `mcpb` itself failed, its re-run builds
a new artifact).

### `scripts/release.mjs`

| Command | Does |
| --- | --- |
| `prepare <version> [--dry-run] [--no-stability] [--previous V]` | the prepare step above (`--dry-run` writes nothing) |
| `pack <version> --commit <sha> --out <dir>` | `pnpm pack` of the nine, `gitHead` stamped, `release-manifest.json` with digests |
| `smoke <version> (--dir <dir> \| --registry)` | install the nine together, render, resolve, run the CLI |
| `check-publish <version> [--tag t]` | the pre-publish gate |
| `publish <version> --dir <dir> [--tag t] [--dry-run] [--wait minutes] [--poll seconds] [--expect-staged]` | the gate, then `npm publish` in dependency order: npm's output is printed; after all nine uploads each package gets one registry look (`--wait`, default 0, polls longer) and one not served yet is logged **pending**, never a failure; a staged result fails unless `--expect-staged` |
| `await-registry <version> [--wait minutes] [--poll seconds] [--max-poll seconds]` | waits (default 60 min, backoff 15 s to 120 s, cache-busting) until the registry serves all nine; fails only when the budget is spent |
| `verify <version> [--tag t] [--commit sha] [--wait minutes]` | the registry and provenance check (a prerelease has no changelog section to check) |
| `notes <version> [--out file]` | the GitHub release body: the highlights of `docs/releases/<version>.md` ([how to write them](releases/README.md)), then the changelogs, or links to them when they are too long |
| `order` | the publish order |

### After a release: the sites

After a **stable** release, `release.yml` calls `.github/workflows/bump-sites.yml` (a prerelease never does). For each of the
four sites (`Data-Advantage/openpresentation-site` and `Data-Advantage/pptx-gallery` on `main`, `Data-Advantage/pptx-dev` on
`master`, `OpenPresentation/opf-gallery` on `main`) it opens one pull request, "bump to vX.Y.Z", from the branch `bot/opf-vX.Y.Z`. What a bump touches is the site's own
business, so each site owns one script, `pnpm opf:bump <X.Y.Z> [--opf <checkout>]` (`scripts/opf-bump.mjs` of the site), that sets its
`@openpresentation/*` pins, refreshes its lockfile, regenerates every file it derives from the release (a release history from the
registry and these release notes, a pin mirror, preview fonts, chart previews, the vendored editor bundle, a homepage manifest) and runs
the checks of its own CI that read them; `scripts/bump-site.mjs` decides the label and calls it (a site without one gets only the
generic pins and lockfile). A bump needs no human edit to be green; one that does (a release that changes behavior or removes a
document the site links) fails the site's CI and stays open. A patch bump is labeled
`auto-merge`; a minor or major bump (a breaking change in 0.x) is labeled `needs-review` and stays open. The workflow only opens
and labels the pull request and never merges it: the site's own CI merges an `auto-merge` pull request after its
`build-and-smoke` job passes, using the GitHub App's token so that the merge starts the site's deploy workflows (D19; the sites
are private repositories in a Free-plan organization and have no rulesets or required checks). A bump that cannot be made opens
an issue in this repository (`bump-sites-failed`) and never fails the release. To run it again, or for a release made by the pull-request
fallback or from a tag, use Actions, **Bump sites**, **Run workflow** with the version. The App, its secrets and the site-side
workflows are owner steps O4 and O8 (`docs/programs/monorepo/owner-steps.md`); the workflow files for the sites are in
`docs/programs/monorepo/site-workflows/`.

### After a release: the plugin repository

Claude's plugin directory and the Grok Build and Antigravity marketplaces take a plugin from a GitHub repository, and this one is too large for them.
After a **stable** release, `release.yml` also calls `.github/workflows/sync-plugin.yml`, which copies `plugins/opf` at the tag to
the root of `OpenPresentation/opf-plugin` and pushes one commit to its `main` (nothing when the copy is unchanged). The directories
follow that branch. The copy keeps that repository's own `CONTRIBUTING.md`, which sends changes here. It uses the release App's token
for `opf-plugin` only, so the App needs access to that repository (an owner step). A failed copy is an error annotation on the run and
never fails the release; to copy again, use Actions, **Sync the plugin repository**, **Run workflow** with a tag or `main`.

### Who may release

The owner authorized agents to prepare and publish npm releases on 2026-09-29 (`AGENTS.md`). A release is made only through
`release.yml` (or the pull-request fallback) and `npm-publish.yml`, only when one is required and only with every gate green,
the Keynote gate of [native-testing.md](native-testing.md) included;
agents never publish from a laptop, never skip the gate and never pass a different `--tag` to make a check pass. Dry runs are
free at any time.

## Geometry-moving core releases

Core composition changes that move geometry make the preview and the PPTX export drift when the renderer and the exporter resolve
different core versions. This cannot happen between the packages of this repository: all nine are released at one version, and
their runtime dependencies and peers on each other are `workspace:^`, published as `^X.Y.Z`, so the floor of every sibling is the
release itself. Do not hand-edit those ranges, and do not release one package alone.

## Renderer font-count gate (RR-90)

The installed-consumer check (`scripts/test-packed-ecosystem.mjs`) and `test:gallery-lazy-fonts` compare the number of vendored faces a renderer lists as lazy fonts with `scripts/lazy-font-counts.mjs`. A renderer release whose fonts did not change needs no new entry. The gate hashes the renderer package's font set, which is 143 files: `dist/font-manifest.js` and every file under `fonts/` (faces, licenses, `PROVENANCE.json`, `NOTICE.md`). An unlisted version, stable or a prerelease (`X.Y.Z-rc.N`), passes when that hash is in `REVIEWED_FONT_SETS` and its measured count equals the count recorded there.

It fails closed, with a message that says what changed, when:

- the font files differ from every reviewed set (the message prints the new hashes): review what changed, then add the set to `REVIEWED_FONT_SETS` and the version's count to `LAZY_FONT_COUNTS`;
- the font files are a reviewed set but the count differs: find out why the count moved, then add an entry;

A prerelease is held to the same rule as the stable version: its label neither admits nor refuses it, its font files and count do.

To review a set, pack the release (`npm pack @openpresentation/opf-render@<version>`), run `hashFontSet` from `scripts/lazy-font-counts.mjs` over the unpacked `package/` folder, and record the result with the versions you checked. Every existing `LAZY_FONT_COUNTS` entry stays and keeps its own rule.

## Troubleshooting

- **The tag or version check fails** (`npm-publish.yml`, job `plan`): the tag does not point at a commit of `main`, or the version
  is not well formed. Inspect the exact tag. Never move or re-push a release tag; fix a real error on `main` and release the
  next version. A transient failure is retried on the same unchanged tag.
- **`E404`, `E403` or `ENEEDAUTH` from `npm publish`**: the trusted publisher of that package is missing or wrong. It must be
  organization `OpenPresentation`, repository `opf`, workflow filename `npm-publish.yml`, no environment, and the `publish` job
  needs `id-token: write`. Fix the entry in npm (owner step O1) and re-run the workflow on the tag.
- **`verify` fails at "Wait for the registry" with "npm accepted X (exit 0) but the registry still does not serve it after 60
  min"**, or `publish` fails with "npm staged X": npm returned success (or staged the upload) but the version is not installable.
  Ordinary registry lag never gets here: it is logged as pending in `publish` and waited out in `verify`. Open the package on
  npmjs.com, Staged Packages tab, or run `npm stage list <name>` as a maintainer: a staged version must be approved with 2FA
  (`npm stage approve <stage-id>`; trusted-publishing OIDC tokens cannot approve). Otherwise check npm's status page and, once
  the version is served, re-run the failed jobs of the run (`gh run rerun --failed`); the packages already served are skipped.
- **A version is already on npm**: `publish` skips it; do not try to publish it again. Verify the package and continue.
- **The gate is red**: the failing leg of `nightly.yml` is in the Release run. Fix it on `main` and release again; nothing was
  committed. A flaky leg is quarantined (`pnpm check:quarantine`), never skipped for a release.
- **`release.yml` stopped with "main moved"**: a commit landed on `main` after the run started, and the gate had tested the
  earlier one. Run the release again.
- **A nightly failure**: the `nightly-red` issue lists the failing legs and the run; it never blocks a pull request, and the
  release gate refuses to publish on the same failure.
