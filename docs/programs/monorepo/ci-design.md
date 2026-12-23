# Monorepo CI: design notes for MR-30

Status: drafted 2026-10-22 on `codex/mr-30-ci` (draft pull request [opf#798](https://github.com/OpenPresentation/opf/pull/798), base `monorepo/import`). The workflows have not run to completion on Actions (the first run, before MR-23, reached `scope`, the matrices, the Playwright containers, the setup action and the dependency builds; the branch is now stacked on MR-23 and MR-31 and passes every local step, but runs on Actions only after the import is pushed), so the durations below are **estimates** from that run, the old per-repository CI logs (2026-10-20) and local measurements; MR-32 replaces them with 20 measured runs. Plan: [README.md](README.md) section 4. Tracker: [burndown.md](burndown.md), MR-30 to MR-34.

## Files

| File | What it is |
| --- | --- |
| `.github/workflows/ci.yml` | `pull_request`, `push` to `main`, `workflow_dispatch`. Three jobs: `scope`, `check` (one matrix job holding every leg) and `verify`, the one required check. No `merge_group`, no `labeled` type, and no job with an `if:` apart from `verify`'s `always()` (see [No skipped checks](#no-skipped-checks)). |
| `.github/workflows/full-ci.yml` | The label `full-ci` (`pull_request` `labeled`) or `workflow_dispatch`: calls `nightly.yml` (`report: false`) as `slow set (only with the full-ci label)`. Not part of `verify`. |
| `.github/workflows/nightly.yml` | `schedule` (02:17 UTC), `workflow_dispatch` and `workflow_call`. Windows, macOS, Node 22 and 26, packed-install, registry consumers, the npm 12 consumer (`npm12-consumer`: the six packed packages installed by an exact npm 12 with its defaults, which skip install scripts and refuse git and remote dependencies), `pnpm audit`, platform residual, flake measurement (Sundays). Opens or updates the issue `nightly-red`. Called by `full-ci.yml` for the label `full-ci` and, from MR-40, by `npm-publish.yml` as the pre-release gate (`report: false`). |
| `.github/workflows/slow-checks.yml` | Tuesday 05:23 UTC, dispatch, or the label `slow-checks`. Full golden corpus with every slide kept, published matrix with the determinism grid, installed parity (the last two are ports of `published-matrix.yml` and `installed-parity.yml`). Issue `slow-checks-red` on a red schedule. |
| `.github/actions/setup-workspace/action.yml` | pnpm, Node 24, the pnpm store cache (`setup-node` `cache: pnpm`), `pnpm install --frozen-lockfile` of the whole workspace, optional build of one package's dependencies. In the Playwright container pnpm comes from the npm registry (the old per-repository logs show `pnpm/action-setup` taking 2.5 to 5 minutes there). |
| `scripts/ci-scope.mjs` | MR-14, extended: `legs`, the flat matrix of every selected job (`LEG_PLAN` says which legs a package has per tier, `JOB_SHAPE` how each job runs: container, checkout, timeout, builds). |
| `scripts/ci-verify.mjs` | The `verify` verdict: every job the scope selected has legs in the matrix and the matrix job succeeded, a job it skipped has no leg, an empty matrix or an unreadable scope output fails. |
| `scripts/ci-report-issue.mjs` | Opens, updates or closes one issue per label with the workflow token (`gh api`); `--dry-run`. |
| `scripts/ci-test-shards.mjs` | `--package render\|pptx\|editor --script test\|test:contract --shard i/n`: runs shard i of the package's `test` chain in `packages/<id>` (weights in `ci-test-weights.json`, shard 1 carries 100 s of extra steps; it reads the converted package scripts of MR-23: the root `../../scripts/run-tests.mjs` and the repeated `build:deps` step). The old `--sibling` mode stays until MR-34. |
| `scripts/quarantine.mjs`, `scripts/run-checks.mjs` | `--shard i/n` added (browser suites, root checks). opf#1319: a suite shard is balanced by the measured seconds of `ci-test-weights.json` (`browser-suites`) when it has them. |
| `scripts/ci-test-weights.mjs`, `scripts/ci-leg-minutes.mjs` | opf#1319: regenerate `ci-test-weights.json` from one full run's job logs (one `gh api .../runs/<id>/logs` download); print the planned minutes of every leg of a change. Every test shard and weighted suite shard prints its planned and measured seconds and warns (never fails) when they drift apart by more than half and two minutes. |
| `scripts/ci-workflows.test.mjs` (`pnpm check:ci-workflows`) | Shape test of the three workflows and the action against the plan and against `ci-scope`. |

## Job graph of `ci.yml`

`scope` (no install, about 30 s) runs `ci-scope.mjs` and publishes `jobs` (tier per job) and `legs` (the matrix: one entry per leg of every selected job). `check` is one job whose matrix is `legs`; each entry carries its job, leg kind and shard, whether it runs in the Playwright image, its checkout depth, timeout and what to build first, and the steps of `check` are guarded by `matrix.job` and `matrix.kind`. `verify` needs `scope` and `check` and runs `always()`. The check names are the old job names (`lint (static)`, `render (tests 1/4)`, `core`, `goldens`).

The "job" column below is the `job` of a leg, not a workflow job.

| Job | Runs when | Legs (full tier) | Contract tier (dependent of a changed package) | Where |
| --- | --- | --- | --- | --- |
| `lint` | always | `static` (Biome, typecheck, examples, breaking gate, changelog warning), `checks 1/2`, `checks 2/2` (the 73 root `check:*`); a docs-only change has the one `docs` leg instead (`check-changed.mjs`: Biome, `check:text` and the other mapped checks, no build) | same | ubuntu-24.04 |
| `audit` | the lockfile, `pnpm-workspace.yaml` or a `package.json` changed, or a push to `main` (not merely forced by the label or a tooling path) | 1 (`pnpm audit`; the nightly audits every night) | n/a | ubuntu-24.04 |
| `gallery` | gallery changed | 1 (license, verify, build, test, typecheck, pack dry run) | 1 | ubuntu-24.04 |
| `core` | core or gallery changed | 1 (`pnpm --filter opf test`) | 1 | ubuntu-24.04 |
| `cli` | any package it depends on, or itself | 1 | 1 | ubuntu-24.04 |
| `render` | render or core or gallery | `tests 1..4/4`, `browser` | `tests 1..3/3` (`test:contract`) | Playwright image |
| `pptx` | pptx or an upstream package | `tests 1..4/4`, `browser` | `tests 1..4/4` | Playwright image |
| `editor` | editor or an upstream package | `tests 1..2/2`, `playground 1..4/4`, `browser 1..2/2` (two shards since the source editor's keyboard suites, 2026-10-24) | `tests 1..2/2` | Playwright image |
| `integration` | gallery, core, render or pptx changed (its manifest and the target graph: not the editor or CLI) | 1 (`packages/integration`) | 1 | ubuntu-24.04 |
| `goldens` | a golden input changed | 1 (`test:golden`, changed slides as artifact) | n/a | Playwright image |
| `gallery-gates` | gallery, core or render changed | 1 (`check:previews`; `check:stability` reports only until MR-35) | n/a | ubuntu-24.04 |
| `pack-shape` | any package changed | 1 (build all, `npm pack --dry-run` of the six) | n/a | ubuntu-24.04 |
| `verify` (a job of its own) | always | `scripts/ci-verify.mjs`; on a push to `main` its last step opens, updates or closes the issue `main-red` (a `report main` job would be listed as skipped on every pull request) | | ubuntu-24.04 |

What each class of change runs (from `ci-scope.mjs`, graph = the plan's target graph):

| Change | Jobs | Legs |
| --- | --- | --- |
| docs, evidence, programs only | `lint` (docs leg) | 1 |
| editor only | `lint`, `editor`, `pack-shape` | 3 + 7 + 1 |
| CLI only | `lint`, `cli`, `pack-shape` | 3 + 1 + 1 |
| render | `lint`, `render`, `pptx`*, `editor`*, `cli`*, `integration`*, `goldens`, `gallery-gates`, `pack-shape` | 3 + 5 + 4 + 2 + 1 + 1 + 1 + 1 + 1 |
| pptx | `lint`, `pptx`, `editor`*, `cli`*, `integration`*, `pack-shape` | 3 + 5 + 2 + 1 + 1 + 1 |
| core, `spec/`, `examples/` | `lint`, `core`, `render`*, `pptx`*, `editor`*, `cli`*, `integration`*, `goldens`, `gallery-gates`, `pack-shape` | 3 + 1 + 3 + 4 + 2 + 1 + 1 + 1 + 1 + 1 |
| gallery records | the core row plus `gallery` | +1 |
| `scripts/`, workflows, lockfile, `full-ci`, push to main, dispatch | everything at full (`audit` too when the lockfile, the workspace file or a manifest changed, or on a push; the label also starts `full-ci.yml`) | 3 + 1 + 1 + 1 + 5 + 5 + 7 + 1 + 1 + 1 + 1 (27 legs, 29 jobs with `scope` and `verify`) |

(`*` = contract tier.)

### Narrowed on 2026-12-22

Measured over 2026-12-20 to 2026-12-22 (198 runs): a full run is 38 to 42 jobs and about 215 runner minutes, 20 jobs run at once, and a few merges in a row left pull requests waiting for hours. The tables above are the original design; these rules replace the rows they touch.

| What | Before | Now |
| --- | --- | --- |
| Files only the root checks read (every file directly in `scripts/` that no package and no other leg uses, `plugins/`, `conformance/`, `scripts/output-compare/`, `.gitignore`, workflows other than `ci.yml`) | everything at full | the full `lint` (3 legs) |
| Prose: `README.md`, `docs/*.md`, `skills/` | core and every dependent (22 legs) | `lint`, `gates`, core, CLI, MCP server (7 legs) |
| The six scripts only core's tests load (`CORE_TEST_SCRIPTS`) | everything at full | core, `gates` and the full `lint` |
| `scripts/native-acceptance/`, `scripts/libreoffice/` | everything at full | core, and the contract tier of render, PPTX, the editor and integration |
| `audit`, `gallery`, `photos`, `gallery-gates`, `pack-shape`, `defaults-metrics` | a leg each | one leg, `gates`, with the steps of the selected ones |
| Pushes to `main` | one full run per merge | the run in progress finishes and the newest merge waits; a run it replaces is cancelled before it starts |
| The label `full-ci` | the slow set, and everything at full in `ci.yml` | the slow set only |

The lists are `SHARED_SCRIPTS`, `ROOT_ONLY_PREFIXES`, `ROOT_ONLY_FILES`, `CORE_TEST_SCRIPTS` and `SUITE_RULES` in `scripts/ci-scope.mjs`. `scripts/ci-scope.test.mjs` scans the sources of the packages and the steps of `ci.yml` for readers and fails when a list is wrong; it runs in `lint`, so on every change to code.

## No skipped checks

GitHub lists a job whose `if:` is false as a **skipped** check, so the first version of `ci.yml` (one job per package, each with an `if:`) showed up to ten "skipped" entries on a pull request that touched one package, plus `audit`, `slow set (full-ci)` and `report main` on every pull request. They were harmless (`verify` is the only required check and counted skipped-by-scope as success) and noisy. What a pull request shows now is what ran, and nothing else:

| What was skipped | What replaced it |
| --- | --- |
| a package job the scope did not select (up to 10) | no entry. The per-package jobs are legs of **one** matrix job, `check`, and `scope` writes the matrix from the selection (`fromJSON(needs.scope.outputs.legs)`), so an unselected job has no matrix entry and no check. |
| `audit` | a leg `audit`, present only when the lockfile, `pnpm-workspace.yaml` or a package manifest changed, or on a push (an entry in the same matrix, not a job with an `if:`; a step inside another leg would have made `lint (static)` longer, the leg runs in parallel). |
| `slow set (full-ci)` | its own workflow, `full-ci.yml`, started by the label (`pull_request` `labeled`) or by hand, so a pull request without the label has no entry for it. It is no longer a need of `verify`: with the label, wait for it with `pr-gate --required all`. Adding another label shows one skipped `slow set` entry (`slow-checks.yml` behaves the same way), because the label is only known inside the run. After a push the set does not re-run by itself: remove and add the label again, or run the workflow on the branch. |
| `report main` | a last step of `verify` (`if:` push to `main`, `continue-on-error`). A skipped step is not a check. |

**Why an empty matrix cannot be the pattern.** An `include` list that is empty makes the job itself skipped (or an error), and a job-level `if: needs.scope.outputs.x != '[]'` is exactly the skipped entry this removes. So there is no per-package matrix that can be empty: one matrix holds everything, and `lint` is always selected (a docs-only change gets the one `docs` leg), so the matrix has at least one entry for every possible change. `scripts/ci-scope.test.mjs` asserts that for every kind of change, and `ci-verify.mjs` fails on an empty matrix. The remaining `scope` failure case (the matrix job skipped because `scope` failed) is red anyway.

**What `verify` still guarantees** (`scripts/ci-verify.mjs`, tested): `scope` succeeded; every job the scope selected has at least one leg in the matrix (a selected job without legs, or legs of a job the scope skipped, means the workflow and the scope drifted apart); `check`, which succeeds only when every leg succeeded, succeeded (a red, cancelled or skipped leg makes it not succeed); no other job that `verify` waits for failed. A change under `scripts/`, `.github/`, the lockfile or the workspace files still runs everything at full.

**Adding a job.** Add it to `JOB_SHAPE` (and `JOB_ORDER`, and `LEG_PLAN` when it has shards or tiers) in `scripts/ci-scope.mjs`, decide when the scope selects it, and add steps to `check` guarded by `matrix.job == '<job>'`. Do not add a job with an `if:` to `ci.yml`: `scripts/ci-workflows.test.mjs` fails on it. The container of a leg is an expression (`matrix.browser && '<image>' || ''`; an empty container runs on the host).

## Timing budget (estimate; MR-32 measures)

The only numbers measured on Actions are from the first run of `ci.yml` on the draft pull request (run 39775979434, before MR-23, so only core and the CLI were in the workspace and the package jobs failed at their first test step): `scope` 9 s in all; checkout of the full 508 MiB tree 6 to 11 s; `setup-workspace` 7 to 15 s (cache restore and a frozen install of two packages); building core and the CLI 14 s, building every package 17 s; container initialization 26 s plus 2 to 3 s to stop it; the root checks of one shard 28 s before the failures. A six-package install will take longer (45 font packages, Playwright, resvg, sharp), assumed 35 s. That gives a fixed cost per job of about **1.3 minutes on a host runner and 1.8 in the Playwright container** (job setup 1 s, checkout 10 s, setup 35 s, build of the dependencies 30 s, plus the container). Work per leg on top of that, from the old per-repository logs (2026-10-20), `scripts/ci-test-weights.json` and local runs:

| Leg | Work | Source | Total (min) |
| --- | --- | --- | --- |
| lint `static` | build 0.25, Biome 2 s, typecheck 8 s (local), examples and breaking gate about 1 | local, run 39775979434 | 2.9 |
| lint `checks i/2` | build 0.25 + half of the 58 s local suite (28 s measured on Actions) | run 39775979434 | 2.1 |
| gallery | build the renderer 0.5 + gates 1.5 (standalone gallery CI 30 to 40 s, S7) | S7 | 3.3 |
| core / cli | core test 31 s, CLI test 88 s locally, about 2x on a 4 vCPU runner | local | 2.3 / 3.8 |
| render tests | 250 s per shard of 4 (full), 210 s per shard of 3 (contract) | weights | 6.0 / 5.3 |
| render browser | browser 118 + fonts 66 + gate and rich about 50 s | old CI log | 5.7 |
| pptx tests | 262 s per shard of 4 (full), 242 s (contract: 868 of 948 s, its contract suite leaves out only 80 s) | weights | 6.2 / 5.8 |
| editor tests | 129 s per shard of 2 | weights | 4.0 |
| editor playground | 839 s in one job (old CI), 4 shards of about 210 s plus a 30 s playground build | old CI log | 5.8 |
| integration | build all 1.0 + tests (core's 13 engine tests, **not measured**, assumed 3 to 5 min) | none | 5.3 to 7.3 |
| goldens, pack-shape, gallery-gates | `golden.mjs` 10 s; build all and pack about 1; previews and stability about 1.5 | weights, S7, run 39775979434 | 2.3, 2.3, 3.5 |

Wall-clock of `verify` is `scope` 0.15 + the longest leg + `verify` 0.3, plus queueing when a run needs more than 20 concurrent jobs (a forced run has 29, a render pull request 21, an editor-only one 13, a docs-only one 3):

| Class | Longest leg | Estimate | Plan target p50 / p90 |
| --- | --- | --- | --- |
| docs only | lint `docs` leg (1.3 + checks mapped to the changed files about 0.5) | about 2.3 | 2 / 4 |
| leaf (editor, CLI) | editor playground 5.8 (editor), cli 3.8 (CLI) | 6.3 (editor), 4.3 (CLI) | 5 / 8 |
| render or pptx | pptx tests 6.2, render tests 6.0, `integration` | 6.7 to 8.0 | 7 / 11 |
| core, gallery, `spec/`, `examples/` | pptx contract 5.8, render contract 5.3, `integration` | 6.3 to 8.0 | 8 / 12 |
| tooling, lockfile, `full-ci`, main | 29 jobs, queueing | about 8 | 11 / 15 |

Read as: inside the plan's 5 to 8 minutes for code pull requests, a docs-only one about 2.3. The unmeasured part is `integration`: if it takes longer than assumed it sets the time of the engine and core classes (editor-only and CLI-only changes no longer select it). How the draft gets there: scoped jobs (a docs change runs one job family, an editor change no renderer shard), tiers (dependents run `test:contract`), sharding balanced by the RR-57 weights so the longest shard and not the sum sets the time (render 901 s, pptx 948 s and the editor playground suite are cut to about 4 minutes of work per shard), one pnpm store cache per OS keyed by the lockfile, `cancel-in-progress` per pull request, no Windows, macOS, Node 22 and 26 and no packed-install or registry consumers on the pull request, and one Playwright image string pinned by digest (`check:playwright-pin`) so a golden cannot drift between jobs. The remedies in the order the plan gives them, if MR-32 measures a miss: (1) build core and gallery once and upload `dist` (saves about 0.5 minute per job); (2) shard `integration`; (3) a sparse checkout without `docs/evidence` for jobs that do not read it (core, `lint` and the CLI do; checkout is only 6 to 11 s, so this is last); (4) none left for docs: the docs-only fast path is already in. Local measurements, 2026-10-22 (laptop, warm store): `pnpm lint` 2 s, `pnpm build` 12 s, `pnpm typecheck` 8 s, core tests 31 s, CLI tests 88 s, root checks 58 s with four at a time.

**Found on the first run:** `pnpm --filter X run test` exits 0 when X matches no package, so before MR-23 the jobs `integration` and `gallery-gates` passed without running anything. Every `pnpm --filter @openpresentation/<name>` call that runs a script now passes `--fail-if-no-match` (guarded by `check:ci-workflows`); only the dependency builds (`<name>^...`, legitimately empty for a package without workspace dependencies) do not.

## Rebalanced from measurements (opf#1319, 2026-11-14)

Measured on run 43550563504 (push to main at 280f07a76, every package at full): the tests of the sharded suites take render 1205 s, PPTX 2135 s, the editor 368 s, its playground suite 796 s and its standalone browser suite 1530 s (the weights of RR-57 said 883, 870 and 104 s, and every-n-th sharding put three of the four slowest browser tests in one 13.3-minute leg). A leg is about 70 s of setup plus its tests. Changes: PPTX full in 6 shards (was 4), its contract in 5 (was 4) with four more example-wide PPTX machinery checks full-tier only, the editor's standalone browser suite in 4 weighted shards (was 3, every n-th test), its wall-clock budgets (`startup-perf`, `studio-perf`: the `perf` suite) and, for a run the editor did not change, its playground suite moved to `nightly.yml` (`editor-linux`; Windows also runs `perf`). Planned longest leg (`node scripts/ci-leg-minutes.mjs`): 8.5 minutes for a forced run, a core-only, a render-only or a PPTX-only change (the unsharded `cli` leg as measured; the longest planned shard is PPTX at 7.4), 6.5 for an editor-only change, 2.3 for docs only; before, the sharded legs measured 9 to 16 minutes on the same tests with the stale weights. The unsharded `cli` (5.6 to 9.0 minutes measured) and `core` (7.8 to 8.9) legs are now the longest; they are the next to split if the wall clock must go lower. LibreOffice stays nightly and report-only.

## What the workflows assume from MR-23 and MR-31

Stacked on MR-23 (23a to 23e) and MR-31 (`codex/mr-30-ci` is based on `codex/mr-31-goldens`, which is based on `codex/mr-23e-root`), so every assumption below is now satisfied by the branch itself; the draft was reconciled with it on 2026-10-22. The one thing still not exercised is Actions itself (the stack runs there only after the owner pushes the import, MR-22).

1. **Workspace edges: satisfied (23a).** `pnpm-workspace.yaml` lists the seven projects with the plan's edges, so `pnpm --filter "<name>^..." run --if-present build` builds a package's dependencies. The whole workspace is installed in every job and the lockfile is complete (`pnpm install --frozen-lockfile` is the first step of every job and passes in a fresh clone).
2. **Integration: satisfied (23a).** `pnpm --filter @openpresentation/integration run test` runs core's engine tests.
3. **Root scripts the nightly calls: satisfied (23e).** `pack:ecosystem`, `test:packed-ecosystem`, `test:packed-browser`, `test:cli:packed`, `test:cli:packed:peers`, the registry scripts, `demo:editor`, `check:examples` and `check:breaking` exist and pack the six packages from the workspace with `pnpm pack` (`scripts/workspace-pack.mjs`).
4. **Package scripts the legs call: satisfied (23b to 23d)**, plus `test:golden` (MR-31: it builds the dependencies, then runs `test/golden.mjs`).
5. **Quarantine: satisfied.** The legs use the root `scripts/quarantine.mjs` (with `--shard`) in the package directory, each package keeps `test/quarantine.json` and `test/browser-suites.json`, and the root `check:quarantine` is `check-all` over the root and every package (23e).
6. **Build: root `pnpm build` is `pnpm -r --if-present run build` (23e).** The renderer's and PPTX's `dist` are untracked, so a job that reads them builds first. The `lint` legs, `pack-shape`, `node-range` and the nightly consumers run `pnpm build` (every package, topological, about 17 s on Actions); package jobs build only the dependencies of the package under test.
7. **The variable-font gate: satisfied (23b).** `test:variable-font-gate` and `test/platform-residual-probe.mjs` read `artifacts/render-archive/`, which `packages/render/scripts/fetch-archive-fixtures.mjs` fetches (sparse, blobless, pinned to opf-render 343fb84). The checkout steps of the draft are gone; the nightly's `platform-residual` runs the fetch script.
8. **Goldens: satisfied (MR-31).** The baseline is `packages/render/test/golden/opf-examples-png.fa-33-region-lists` (the in-repo `examples/` corpus digests to `70b9e5d4`), `test/golden.mjs` is part of the renderer's `test` and `test:contract`, and the `goldens` job runs `test:golden` in the pinned Playwright image to name the failure and keep the changed slides (`OPF_GOLDEN_ARTIFACTS=changed`). `golden.yml` (label `regenerate-goldens` or dispatch) rewrites the baseline in the same image and starts `ci.yml` by name on the pushed commit; `ci.yml` has `workflow_dispatch` for that. The core golden override, `core-golden.mjs`, the ecosystem lock's `golden` field and the three regeneration workflows are deleted in MR-31.
9. **Done in MR-34 ([opf#806](https://github.com/OpenPresentation/opf/pull/806)).** `release-plan.json` is deleted: the published-matrix and installed-parity scripts (and the nightly `registry` job) read `scripts/registry-plan.mjs`, the `latest` dist-tag of each package. Every workflow of the table below is deleted; the table is kept as the record of what replaced what.

## MR-34, MR-23 and MR-40: what is deleted

The files of the four imported packages' `.github/` (14 workflows and `packages/gallery/.github/bootstrap-engines.json`) are **inert**: GitHub reads only the repository root `.github/workflows`, so they cannot double-run. The plan deletes them in the MR-23 cleanup commit (README section 2, last row); MR-34 takes over whatever MR-23 leaves. No workflow is deleted in this pull request.

| Workflow | Replaced by | Deleted in | Runs next to the new ones until then |
| --- | --- | --- | --- |
| `opf-ci.yml` | `ci.yml` | MR-33 | yes (the required checks of the merge queue) |
| `ecosystem-ci.yml` | `ci.yml` (contract tiers), `nightly.yml` | MR-33 | yes |
| `cli-windows.yml` | `nightly.yml` `cli-portability` | MR-33 | yes |
| `engines-range.yml` | `nightly.yml` `node-range` | MR-33 | yes |
| `flake-repeat.yml` | `nightly.yml` `flake` | MR-33 | yes, nightly 03:23 UTC next to the Sunday flake job |
| `published-matrix.yml` | `slow-checks.yml` `published-matrix` | MR-34 | yes, Monday 05:23 (new one Tuesday) |
| `installed-parity.yml` | `slow-checks.yml` `installed-parity` | MR-34 | yes, Monday 05:41 |
| `ecosystem-roll.yml` | none (lock and roller removed) | MR-34 | yes |
| `candidate-gallery-qualification.yml` | none | MR-34 | only when called |
| `published-gallery-control.yml` | none | MR-34 | only when called |
| `regenerate-core-golden.yml` (and the renderer's `regenerate-goldens`, `regenerate-candidate-goldens`) | `golden.yml` | MR-31 (deleted in the stack) | gone |
| `release-train.yml`, `cli-publish.yml`, `npm-publish.yml` (old) | one `npm-publish.yml` (same file name) | MR-40 | yes |
| `tracker-refresh.yml` | stays | | |

Actions: `.github/actions/candidate-gallery` and `candidate-gallery-stage` (MR-34), `paths-changed` (MR-33, its only users are `cli-windows.yml`, `published-matrix.yml`, `installed-parity.yml`), `ecosystem-refs` (frozen shim, MR-60). Imported, inert, removed by MR-23 (or MR-34): `packages/render/.github/workflows/{ci,flake-repeat,npm-publish,platform-residual,regenerate-candidate-goldens,regenerate-goldens}.yml`, `packages/pptx/.github/workflows/{ci,flake-repeat,release}.yml`, `packages/editor/.github/workflows/{ci,flake-repeat,release}.yml`, `packages/gallery/.github/workflows/{ci,gallery-publish}.yml`, `packages/gallery/.github/bootstrap-engines.json`. The tests that read them (`candidate-gallery-ci`, `publish-source`, `publish-workflow-trust`, render's `candidate-goldens` and `golden-pinned-image`) go with them (README finding 6). `scripts/ci-diet.test.mjs` and the `checks.json` rules that name the old workflows are deleted or re-keyed in MR-33.

## Ordering with the ruleset (MR-33, OWNER)

`ci.yml` has no `merge_group` trigger. While the merge queue exists its required checks are the old ones, so `verify` must not become required before the queue is removed; the ruleset edit that removes the queue and makes `verify` the only required check is one change. The labels `nightly-red`, `slow-checks-red` and `slow-checks` were created on 2026-10-22 (`full-ci` and `main-red` existed); `scripts/ci-report-issue.mjs` also creates a label before opening an issue, so an issue never depends on auto-creation. The nightly has five macOS jobs (CLI and core, installed candidates, two editor playground shards, platform residual), the account limit.
