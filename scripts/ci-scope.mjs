#!/usr/bin/env node
// MR-14: which packages a change affects, which tier each runs, and which jobs the `verify` check must run
// (docs/programs/monorepo/README.md, section 4, "verify contents", step 1: `scope`).
//
// Input: a base and a head (git), or a list of changed paths. Output: JSON, a text summary or GitHub step outputs.
//   node scripts/ci-scope.mjs --base HEAD^1 --head HEAD --event pull_request
//   node scripts/ci-scope.mjs --files packages/render/src/charts.js spec/README.md --format text
//   node scripts/ci-scope.mjs --base origin/main --github-output --summary     # inside GitHub Actions
//
// How it decides (fails closed: a path or case it cannot classify runs everything):
//   1. Every changed path is classified (classifyPath): a package directory, a core input (spec/, examples/, skills/,
//      the docs core embeds), a file only some suites read (SUITE_RULES: the prose core embeds, the native qualification corpus),
//      a file only the root checks read (ROOT_ONLY: the plugin, the output comparison, other workflows), program or evidence
//      documentation (no package), or tooling (scripts/, ci.yml, the lockfile, root configuration: everything runs). Anything else
//      is unclassified and runs everything.
//   2. The directly changed packages run the `full` tier. Their transitive dependents, through the workspace graph, run the
//      `contract` tier (RR-53). A forced run (tooling, an unclassified path, any event other than a pull request) runs
//      every package at `full`. The label `full-ci` does not force one: it only starts the slow set (full-ci.yml).
//   3. Legs: ci.yml has ONE job, `check`, whose matrix is `legs` (`fromJSON(needs.scope.outputs.legs)`): one entry per leg of
//      every selected job, so a job the scope did not select has no entry and GitHub shows no "skipped" check for it. LEG_PLAN says
//      how many shards each package's tests get per tier and which browser suites run (`full` only; the editor's playground only
//      when the editor itself changed, not in a forced run: DIRECT_ONLY_KINDS, opf#1319); JOB_SHAPE says how each job
//      runs (container, checkout depth, timeout, what to build first), and each leg carries both. `lint` always has legs, so the
//      matrix is never empty (an empty matrix would make the whole job a skipped check).
//      The short jobs (GATE_JOBS, each under a minute of work) share ONE leg, `gates`: a leg each spent more time on setup than on
//      the check. Its `jobs` lists the ones the scope selected, and every step in ci.yml is guarded by `contains(matrix.jobs, ...)`.
//   4. Extra jobs: `goldens` when a golden input changed, `gallery-gates` (check:previews and check:stability, which run
//      in packages/integration) when gallery, core or render changed (the one edge the manifests cannot express: gallery
//      has no workspace dependency on an engine), `pack-shape` when any package changed, `audit` when the lockfile, the
//      workspace file or a package manifest changed (and on every push), `defaults-metrics` (DD-15, check:defaults-metrics: the
//      design-defaults metrics of the showcase decks, the starter and the layout samples) when an input of those decks changed
//      (DEFAULTS_METRICS_INPUT_PREFIXES), `lint` always.
//
// The graph is swappable (loadGraph): `manifests` reads the package manifests exactly as pnpm's filter graph does
// (dependencies, devDependencies and optionalDependencies that use workspace:, link: or file:; peers are not edges),
// `target` is the graph the plan fixes (TARGET_GRAPH), and `union` (the default) is both, so a package whose manifest is not
// wired yet (before MR-23) or not imported yet still has its dependents. A JSON file `{ "<id>": ["<dependency id>"] }`
// replaces the graph for experiments. scripts/ci-scope.test.mjs cross-checks the `manifests` graph against
// `pnpm --filter "...[<base>]"` on the six S5 scenarios.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** The nine published packages, the private integration package and the photographs (DD-10, private until its first publish), in dependency order (also the output order). */
export const PACKAGES = [
  { id: "gallery", dir: "packages/gallery", name: "@openpresentation/gallery" },
  { id: "core", dir: "packages/javascript", name: "@openpresentation/opf" },
  { id: "render", dir: "packages/render", name: "@openpresentation/opf-render" },
  { id: "pptx", dir: "packages/pptx", name: "@openpresentation/opf-pptx" },
  { id: "odp", dir: "packages/odp", name: "@openpresentation/opf-odp" },
  { id: "keyx", dir: "packages/keyx", name: "@openpresentation/opf-keyx" },
  { id: "editor", dir: "packages/editor", name: "@openpresentation/opf-editor" },
  { id: "cli", dir: "packages/cli", name: "@openpresentation/cli" },
  { id: "mcp", dir: "packages/mcp", name: "@openpresentation/mcp" },
  { id: "integration", dir: "packages/integration", name: "@openpresentation/integration" },
  { id: "photos", dir: "packages/photos", name: "@openpresentation/photos" },
];
export const PACKAGE_IDS = PACKAGES.map((pkg) => pkg.id);

/**
 * MR-30: the legs of each package job per tier, [kind, count]. `tests` is the package's `test` script (full) or
 * `test:contract` (contract) split into `count` shards by scripts/ci-test-shards.mjs; `playground` and `browser` are the
 * quarantine runner's browser suites (scripts/quarantine.mjs run-suite <kind> --shard i/n), which only a changed package
 * (tier full) runs. core, cli, mcp, odp, keyx, gallery and integration have one `tests` leg whatever the tier (they have no contract suite).
 * opf#1319: the counts are sized from the weights of run 43550563504 (scripts/ci-test-weights.json, written by
 * scripts/ci-test-weights.mjs; scripts/ci-leg-minutes.mjs prints the planned minutes of every leg, about 70 s of setup plus the
 * shard's tests, plus 100 s of extra steps on `tests 1/n`): render full 4 x 326 s of 1205, contract 3; pptx full 6 x 372 s of
 * 2135 (4 shards planned 559 s each, 10.5 minutes a leg), contract 5 x about 360 s of 1802 (its contractExclude leaves out the
 * packaging boundaries and four example-wide checks of PPTX machinery, 333 s); editor tests 2 x 234 s; the editor playground suite 4 x about 200 s of
 * 796, and its standalone browser suite 5 shards (4 planned 9.1 minutes a leg once the library browser came in). The browser shards are
 * balanced by the same weights (scripts/quarantine.mjs). Aim: no leg over about 9 minutes, so `verify` stays near 10.
 */
export const LEG_PLAN = Object.freeze({
  // `lint` always runs. Normally: `static` is Biome, typecheck, the examples and the breaking-change gate; `checks` is the root
  // check:* suite (scripts/run-checks.mjs --shard i/n), 73 checks, about 60 s on a laptop with four at a time. For a docs-only
  // change (class `docs`, nothing forced) the one `docs` leg runs the checks mapped to the changed paths (scripts/check-changed.mjs:
  // Biome, check:text and the rest of scripts/checks.json "changed" rules); a push to main runs the full lint.
  lint: { full: [["static", 1], ["checks", 2]], docs: [["docs", 1]] },
  core: { full: [["tests", 1]], contract: [["tests", 1]] },
  cli: { full: [["tests", 1]], contract: [["tests", 1]] },
  // The deck view (show_deck's MCP App) runs in Chromium under the sandbox an MCP Apps host applies: one browser leg, full tier only.
  mcp: { full: [["tests", 1], ["browser", 1]], contract: [["tests", 1]] },
  integration: { full: [["tests", 1]], contract: [["tests", 1]] },
  render: { full: [["tests", 5], ["browser", 1]], contract: [["tests", 4]] },
  pptx: { full: [["tests", 8], ["browser", 1]], contract: [["tests", 7]] },
  odp: { full: [["tests", 1]], contract: [["tests", 1]] },
  keyx: { full: [["tests", 1]], contract: [["tests", 1]] },
  editor: { full: [["tests", 2], ["playground", 4], ["browser", 5]], contract: [["tests", 2]] },
});

/**
 * opf#1319: leg kinds that run only when the package itself changed, not when a run is forced (a tooling path, an unclassified
 * path, a push to main) without a change to it. The editor's playground suite (4 legs, about 22 runner minutes)
 * exercises the editor's own playground, so a pull request that changes packages/editor runs it; a run forced from elsewhere leaves it
 * to nightly.yml (editor-linux on Linux, editor-macos and editor-windows), which the release gate and the label full-ci also run.
 */
export const DIRECT_ONLY_KINDS = Object.freeze({ editor: ["playground"] });

/** The jobs that are not packages and have one `tests` leg (they have no tiers: a skipped one has no leg at all). */
export const SINGLE_JOBS = ["goldens"];

/**
 * The short jobs that share the one leg `gates` (measured 2026-12-22: 1 to 50 s of work each, after 25 to 60 s of setup in a leg of
 * its own). The leg builds every package once and runs the steps of the jobs the scope selected; a failed step does not hide the next.
 */
export const GATE_JOBS = ["audit", "gallery", "photos", "gallery-gates", "pack-shape", "defaults-metrics"];

/**
 * How each job runs, besides what it runs (LEG_PLAN): `browser` jobs run in the pinned Playwright image (the image string
 * itself stays in ci.yml, where check:playwright-pin reads it), `history` jobs check out the full history without file contents
 * (check:breaking and the stability gate read the release tags), `buildDeps` and `buildAlso` are the setup action's inputs,
 * `reuse` jobs build each package once (scripts/reuse-build.mjs) and `artifacts` is what a failed leg uploads.
 */
export const JOB_SHAPE = Object.freeze({
  lint: { history: true, timeout: 20, reuse: true, artifacts: "artifacts/checks/*.log" },
  // GATE_JOBS: ci.yml builds every package once, then runs the selected jobs' steps (the stability gate reads the release tags).
  gates: { history: true, timeout: 25, reuse: true },
  // Core's tests load the renderer and PPTX (its optional peers) from their built dist.
  core: { history: true, timeout: 20, buildDeps: "@openpresentation/opf", buildAlso: "@openpresentation/opf-render @openpresentation/opf-pptx", reuse: true },
  cli: { history: true, timeout: 20, buildDeps: "@openpresentation/cli", reuse: true },
  // The MCP server's tests compare it with the built `opf` (a dev dependency) and run it in workerd; its browser leg runs the deck view.
  mcp: { browser: true, timeout: 20, buildDeps: "@openpresentation/mcp", reuse: true, artifacts: "packages/mcp/artifacts/**" },
  render: { browser: true, timeout: 30, buildDeps: "@openpresentation/opf-render", artifacts: "packages/render/artifacts/**" },
  pptx: { browser: true, timeout: 30, buildDeps: "@openpresentation/opf-pptx", artifacts: "packages/pptx/artifacts/**" },
  odp: { timeout: 20, buildDeps: "@openpresentation/opf-odp", reuse: true },
  keyx: { timeout: 20, buildDeps: "@openpresentation/opf-keyx", reuse: true },
  editor: { browser: true, timeout: 30, buildDeps: "@openpresentation/opf-editor", artifacts: "packages/editor/artifacts/**" },
  integration: { history: true, timeout: 25, buildDeps: "@openpresentation/integration", reuse: true },
  goldens: { browser: true, timeout: 20, buildDeps: "@openpresentation/opf-render", artifacts: "packages/render/artifacts/golden/**" },
});

/** The order of the legs in the matrix (and of the checks in a pull request). */
export const JOB_ORDER = ["lint", "gates", "core", "cli", "mcp", "render", "pptx", "odp", "keyx", "editor", "integration", "goldens"];

/**
 * The legs of one job at one tier, with everything the single matrix job needs:
 * [{ id, job, jobs, name, kind, index, count, tier, browser, fetchDepth, filter, timeout, buildDeps, buildAlso, reuse, artifacts }].
 * `id` is unique in a run (the artifact and the build-reuse token use it), `name` is the check name: `render (tests 1/4)`, `lint
 * (static)`, and just the job name (`core`) when the job has one leg. [] for a skipped job. `jobs` is what the leg answers for in
 * `verify`: its own job, or the selected GATE_JOBS for the leg `gates`.
 */
export function legsFor(job, tier, jobs = [job]) {
  if (tier === "skip") return [];
  const plan = SINGLE_JOBS.includes(job) || job === "gates" ? [["tests", 1]] : LEG_PLAN[job][tier];
  const shape = JOB_SHAPE[job];
  const total = plan.reduce((sum, [, count]) => sum + count, 0);
  return plan.flatMap(([kind, count]) =>
    Array.from({ length: count }, (_, position) => {
      const leg = count > 1 ? `${kind} ${position + 1}/${count}` : kind;
      return {
        id: `${job}-${leg.replace("/", "-").replace(" ", "-")}`,
        job,
        jobs,
        name: total > 1 || job === "lint" ? `${job} (${leg})` : job,
        kind,
        index: position + 1,
        count,
        tier,
        browser: shape.browser === true,
        fetchDepth: shape.history ? 0 : 1,
        filter: shape.history ? "blob:none" : "",
        timeout: shape.timeout,
        buildDeps: shape.buildDeps ?? "",
        buildAlso: shape.buildAlso ?? "",
        reuse: shape.reuse === true,
        artifacts: shape.artifacts ?? "",
      };
    }),
  );
}

/**
 * The graph pnpm will see once MR-23 has wired the workspace (plan, section 1): dependencies, devDependencies and
 * optionalDependencies between workspace packages; peers are not edges. Gallery has no workspace edge to an engine, core's
 * optional peers on render and pptx are not edges, and `integration` depends on what it imports (core, render, pptx and the
 * gallery; not the editor or the CLI, so a change there does not select it; its manifest says the same). `check:workspace-graph` (MR-10)
 * enforces this shape on the manifests.
 */
export const TARGET_GRAPH = Object.freeze({
  gallery: [],
  core: ["gallery"],
  render: ["core", "gallery"],
  pptx: ["core", "gallery", "render"],
  odp: ["core", "gallery", "render"],
  // opf-keyx holds copies of files of opf-odp, and its test compares them.
  keyx: ["core", "gallery", "render", "odp"],
  editor: ["core", "gallery", "render", "pptx"],
  cli: ["core", "gallery", "render", "pptx", "odp", "keyx"],
  // The MCP server bundles the editor into its deck view (packages/mcp/app), so an editor change rebuilds and tests it.
  mcp: ["core", "gallery", "render", "cli", "editor"],
  integration: ["gallery", "core", "render", "pptx"],
  // DD-10: the photographs depend on no package.
  photos: [],
});

/** An edge pnpm links inside the workspace (with link-workspace-packages=false only these specifiers). */
const isWorkspaceSpec = (spec) => typeof spec === "string" && /^(workspace:|link:|file:)/.test(spec);

/**
 * Read the package manifests under `root` into `{ graph, present, names }`. `graph` maps a package id to the ids it depends
 * on, with exactly the edges pnpm's filter graph sees; a package whose manifest does not exist is absent from `present` and
 * has no edges.
 */
export function readManifestGraph(root, packages = PACKAGES) {
  const manifests = new Map();
  for (const pkg of packages) {
    const file = path.join(root, pkg.dir, "package.json");
    if (!existsSync(file)) continue;
    manifests.set(pkg.id, JSON.parse(readFileSync(file, "utf8")));
  }
  const names = new Map(packages.map((pkg) => [pkg.name, pkg.id]));
  for (const [id, manifest] of manifests) if (manifest.name) names.set(manifest.name, id);
  const graph = Object.fromEntries(packages.map((pkg) => [pkg.id, []]));
  for (const [id, manifest] of manifests) {
    const edges = new Set();
    for (const field of ["dependencies", "devDependencies", "optionalDependencies"]) {
      for (const [dependency, spec] of Object.entries(manifest[field] ?? {})) {
        if (names.has(dependency) && isWorkspaceSpec(spec) && names.get(dependency) !== id) edges.add(names.get(dependency));
      }
    }
    graph[id] = [...edges];
  }
  return { graph, present: [...manifests.keys()], names };
}

function unionGraph(...graphs) {
  const merged = {};
  for (const id of PACKAGE_IDS) merged[id] = [...new Set(graphs.flatMap((graph) => graph[id] ?? []))];
  return merged;
}

/** `source`: "manifests", "target", "union" (default), or the path of a JSON file `{ id: [dependency ids] }`. */
export function loadGraph(root, source = "union") {
  if (source === "target") return { graph: { ...TARGET_GRAPH }, source, present: PACKAGE_IDS.slice() };
  if (source === "manifests") return { ...readManifestGraph(root), source };
  if (source === "union") {
    const manifests = readManifestGraph(root);
    return { graph: unionGraph(manifests.graph, TARGET_GRAPH), source, present: manifests.present };
  }
  const custom = JSON.parse(readFileSync(path.resolve(root, source), "utf8"));
  return { graph: unionGraph({}, custom), source: `file:${source}`, present: PACKAGE_IDS.slice() };
}

/** `ids` plus everything that depends on one of them, directly or through other packages (what `...[base]` selects). */
export function withDependents(graph, ids) {
  const selected = new Set(ids);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [id, dependencies] of Object.entries(graph)) {
      if (!selected.has(id) && dependencies.some((dependency) => selected.has(dependency))) {
        selected.add(id);
        grew = true;
      }
    }
  }
  return PACKAGE_IDS.filter((id) => selected.has(id));
}

/** A dependency cycle in `graph`, as ["a", "b", "a"], or null. */
export function findCycle(graph) {
  const state = new Map();
  const visit = (id, trail) => {
    if (state.get(id) === 2) return null;
    if (state.get(id) === 1) return [...trail.slice(trail.indexOf(id)), id];
    state.set(id, 1);
    for (const dependency of graph[id] ?? []) {
      const cycle = visit(dependency, [...trail, id]);
      if (cycle) return cycle;
    }
    state.set(id, 2);
    return null;
  };
  for (const id of Object.keys(graph)) {
    const cycle = visit(id, []);
    if (cycle) return cycle;
  }
  return null;
}

// --- Path map ---------------------------------------------------------------------------------------------------------

const TOOLING_PREFIXES = ["scripts/", ".github/", "test/"];
const TOOLING_FILES = new Set([
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "package.json",
  "biome.json",
  ".nvmrc",
  ".gitattributes",
  ".npmrc",
  ".gitignore",
]);
/**
 * Root files that only the root checks read (`lint` runs every one of them): no package source, package test or other leg of ci.yml
 * does. scripts/ci-scope.test.mjs proves it for this list, so add a path only when that test accepts it. The other workflows are here
 * because `verify` runs none of them; ci.yml and the setup action stay tooling.
 */
export const ROOT_ONLY_PREFIXES = ["plugins/", ".claude-plugin/", "conformance/", "scripts/output-compare/", ".github/workflows/", ".github/ISSUE_TEMPLATE/"];
export const ROOT_ONLY_FILES = new Set([".gitignore", ".github/dependabot.yml", ".github/CODEOWNERS", ".github/PULL_REQUEST_TEMPLATE.md"]);
/**
 * The files directly in scripts/ that package code or a leg of ci.yml other than `lint` runs, imports or reads: a change to one runs
 * everything. Every other file directly in scripts/ is a tool or a root check, which the full `lint` covers. The test in
 * scripts/ci-scope.test.mjs finds the readers in the sources and fails when one is missing here (`lint` runs that test on every code
 * change). A directory under scripts/ runs everything unless a rule above or below names it.
 */
export const SHARED_SCRIPTS = new Set(["archive-tar.mjs", "assets-2026-12.lock", "assets.lock", "changelog-fragments.mjs", "check-font-hotlinks.mjs", "check-one-core.mjs", "check-picture-licenses.mjs", "check-picture-licenses.test.mjs", "ci-report-issue.mjs", "ci-scope.mjs", "ci-test-shards.mjs", "ci-test-weights.json", "ci-test-weights.mjs", "ci-verify.mjs", "defaults-metrics.mjs", "defaults-metrics.test.mjs", "defaults-targets.json", "fetch-assets.mjs", "font-hotlink-allowlist.json", "gallery-editor-imports.mjs", "gallery-stability-fixtures.mjs", "gallery-stability.mjs", "global-prefix.mjs", "isolated-core.mjs", "package-manager.mjs", "quarantine.mjs", "registry-plan.mjs", "reuse-build.mjs", "run-tests.mjs", "stub-peers.mjs", "typecheck.mjs", "version-shapes.mjs", "workspace-pack.mjs", "workspace-packages.mjs"]);
/**
 * Files that some suites read and the others cannot see, with the tier of each suite they select (and nothing else but lint and
 * `pack-shape`). `content` is the prose the core build embeds and the CLI and the MCP server serve: no engine reads it.
 * `coreTests` is CORE_TEST_SCRIPTS. `native` is the native qualification corpus and harness: tests of these packages load its decks and helpers (never one that their
 * contract tier leaves out, scripts/ci-scope.test.mjs checks both).
 */
export const SUITE_RULES = Object.freeze({
  content: { core: "full", cli: "contract", mcp: "contract" },
  coreTests: { core: "full" },
  native: { core: "full", render: "contract", pptx: "contract", editor: "contract", integration: "contract" },
});
/** Files directly in scripts/ that only core's tests load (the same test checks it): they select core and the full `lint`. */
export const CORE_TEST_SCRIPTS = new Set(["build-validate-docs.mjs", "catalog-free-budget.json", "check-catalog-free.mjs", "check-packed-types.mjs", "generate-example-suite.mjs", "link-ecosystem.mjs"]);
const isContent = (rel) => rel === "README.md" || rel.startsWith("skills/") || /^docs\/[^/]+\.md$/.test(rel) || /^docs\/(quickstart|first-deck)\/.*\.md$/.test(rel);
// Documentation, records and tracking that no package or script reads at run time. `lint` (the root check:* suite) still
// runs for them, and it is what gates them.
const DOCS_FILES = new Set(["AGENTS.md", "CONTRIBUTING.md", "PRODUCT.md", "SECURITY.md", "CODE_OF_CONDUCT.md", "LICENSE", "CHANGELOG.md", "llms.txt", ".mailmap", ".git-blame-ignore-revs"]);
const DOCS_PREFIXES = ["changes/", "legacy/", ".claude/", "docs/programs/"];
// Core inputs that the engines read too: spec/, examples/, docs/fixtures/ holds decks the packages' tests load, and docs/quickstart/ and docs/first-deck/ are the decks and commands
// that the quickstart tests and check:first-deck run. Every other deck (*.opf.json) under docs/ is an input too.
const CORE_PREFIXES = ["spec/", "examples/", "docs/fixtures/", "docs/quickstart/", "docs/first-deck/"];

const isEvidence = (rel) => rel.startsWith("docs/evidence/") && !rel.endsWith(".opf.json");

/**
 * Classify one changed path (repository-relative, forward slashes).
 *   { kind: "package", package: id }   a package directory, or a core input (package: "core")
 *   { kind: "suites", rule }           only the suites of SUITE_RULES[rule] read it
 *   { kind: "root" }                   only the root checks read it (the full `lint`)
 *   { kind: "docs" }                   no package is affected; `lint` gates it
 *   { kind: "all", reason }            everything runs at `full` (tooling, workflows, root configuration, anything unknown)
 */
export function classifyPath(file) {
  const rel = file.replace(/^\.\//, "");
  for (const pkg of PACKAGES) {
    if (!rel.startsWith(`${pkg.dir}/`)) continue;
    // Native-evidence logs and documents under a package are not read by its tests (decks, *.opf.json, are).
    if (isEvidence(rel.slice(pkg.dir.length + 1))) return { kind: "docs" };
    return { kind: "package", package: pkg.id };
  }
  if (rel.startsWith("packages/")) return { kind: "all", reason: `unknown package directory ${rel.split("/").slice(0, 2).join("/")}` };
  if (rel.startsWith("docs/evidence/")) return isEvidence(rel) ? { kind: "docs" } : { kind: "package", package: "core" };
  if (rel === ".github/workflows/ci.yml") return { kind: "all", reason: "workflow" };
  if (ROOT_ONLY_FILES.has(rel) || ROOT_ONLY_PREFIXES.some((prefix) => rel.startsWith(prefix))) return { kind: "root" };
  if (rel.startsWith("scripts/") && CORE_TEST_SCRIPTS.has(rel.slice("scripts/".length))) return { kind: "suites", rule: "coreTests" };
  if (/^scripts\/[^/]+$/.test(rel) && !SHARED_SCRIPTS.has(rel.slice("scripts/".length))) return { kind: "root" };
  if (rel.startsWith("scripts/native-acceptance/") || rel.startsWith("scripts/libreoffice/")) return { kind: "suites", rule: "native" };
  if (isContent(rel)) return { kind: "suites", rule: "content" };
  if (TOOLING_FILES.has(rel) || TOOLING_PREFIXES.some((prefix) => rel.startsWith(prefix))) return { kind: "all", reason: "tooling" };
  if (CORE_PREFIXES.some((prefix) => rel.startsWith(prefix))) return { kind: "package", package: "core" };
  if (rel.startsWith("docs/") && rel.endsWith(".opf.json") && !rel.startsWith("docs/programs/")) return { kind: "package", package: "core" };
  if (rel.startsWith("docs/") || DOCS_FILES.has(rel) || DOCS_PREFIXES.some((prefix) => rel.startsWith(prefix))) return { kind: "docs" };
  return { kind: "all", reason: "unclassified" };
}

/** Inputs of the golden corpus (plan, section 4): the renderer, examples, core's geometry sources, gallery. Superset on purpose. */
export const GOLDEN_INPUT_PREFIXES = [
  "packages/render/src/",
  "packages/render/fonts/",
  "packages/render/test/golden/",
  "packages/javascript/src/",
  "packages/gallery/",
  "spec/reference/",
  "examples/",
];
/** The lockfile, the workspace file (its overrides and catalog) or any package manifest: what `pnpm audit` reads. */
export const isDependencyFile = (file) => file === "pnpm-lock.yaml" || file === "pnpm-workspace.yaml" || file === "package.json" || /^packages\/[^/]+\/package\.json$/.test(file);
export const isGoldenInput = (file) => GOLDEN_INPUT_PREFIXES.some((prefix) => file.startsWith(prefix));
/**
 * DD-15: inputs of the design-defaults metrics (check:defaults-metrics): the example decks (the showcase lives in examples/showcase/),
 * the gallery's records and layout samples, the reference data, the composition engine (core) and the renderer that draws what is
 * measured, and the starter that `opf create` writes. Its own script, targets and fixture are under scripts/, which runs everything.
 */
export const DEFAULTS_METRICS_INPUT_PREFIXES = ["examples/", "packages/gallery/", "spec/reference/", "packages/javascript/src/", "packages/render/src/", "packages/cli/src/create.ts"];
export const isDefaultsMetricsInput = (file) => DEFAULTS_METRICS_INPUT_PREFIXES.some((prefix) => file.startsWith(prefix));

// --- The decision -----------------------------------------------------------------------------------------------------

/** What the last job of a light run is called. `verify` is the required check, so a light run must never report under that name. */
export const LIGHT_VERDICTS = Object.freeze({ draft: "draft checks", superseded: "superseded by a newer merge" });

/** Overall change class, the rows of the plan's target table (section 4). */
const classOf = ({ forced, changed, suites, root }) => {
  if (forced) return "all";
  if (changed.includes("core") || changed.includes("gallery")) return "core";
  if (changed.includes("render") || changed.includes("pptx")) return "engine";
  if (changed.length > 0) return "leaf";
  if (suites.size > 0) return "suites";
  if (root > 0) return "root";
  return "docs";
};

/**
 * The decision for one change.
 * `light` runs only the `lint` legs, and the run then reports under the name LIGHT_VERDICTS gives it, never as `verify`:
 *   - "draft": a draft pull request. Marking it ready starts a new run with everything the change selects;
 *   - "superseded": a push to main that a newer push replaced before its run began. The newest push gets the whole run.
 * @param {{ files: string[], graph: Record<string, string[]>, event?: string, light?: "draft"|"superseded"|null }} input
 */
export function scope({ files, graph, event = "pull_request", light = null }) {
  if (light !== null && !Object.hasOwn(LIGHT_VERDICTS, light)) throw new Error(`light is draft or superseded, not ${light}`);
  const reasons = [];
  const changed = new Set();
  const unclassified = [];
  const suites = new Set();
  const classes = { package: {}, docs: 0, root: 0, all: [] };
  let forced = false;
  if (event !== "pull_request") {
    forced = true;
    reasons.push(`${event} runs always run everything`);
  }
  if (files.length === 0) {
    forced = true;
    reasons.push("no changed paths could be listed");
  }
  for (const file of files) {
    const result = classifyPath(file);
    if (result.kind === "package") {
      changed.add(result.package);
      classes.package[result.package] = (classes.package[result.package] ?? 0) + 1;
    } else if (result.kind === "docs") classes.docs += 1;
    else if (result.kind === "root") classes.root += 1;
    else if (result.kind === "suites") suites.add(result.rule);
    else {
      classes.all.push(file);
      forced = true;
      if (result.reason === "unclassified" || result.reason.startsWith("unknown package")) unclassified.push(file);
    }
  }
  if (classes.all.length > 0) reasons.push(`${classes.all.length} changed path${classes.all.length === 1 ? "" : "s"} run everything (${[...new Set(classes.all.map((file) => classifyPath(file).reason))].join(", ")}): ${classes.all.slice(0, 3).join(", ")}${classes.all.length > 3 ? ", ..." : ""}`);

  const changedIds = PACKAGE_IDS.filter((id) => changed.has(id));
  const dependents = withDependents(graph, changedIds);
  const suiteTier = (id) => [...suites].map((rule) => SUITE_RULES[rule][id]).sort().at(-1); // "full" sorts after "contract"
  const tiers = Object.fromEntries(PACKAGE_IDS.map((id) => [id, forced || changed.has(id) || suiteTier(id) === "full" ? "full" : dependents.includes(id) || suiteTier(id) ? "contract" : "skip"]));
  const affected = PACKAGE_IDS.filter((id) => tiers[id] !== "skip");
  const lintOnly = !forced && changedIds.length === 0 && suites.size === 0;
  if (lintOnly) reasons.push(classes.root > 0 ? "only the root checks read the changed paths" : `all ${files.length} changed paths are documentation or records that no package reads`);
  for (const rule of suites) reasons.push(`paths of the class ${rule} select only the suites that read them (${Object.keys(SUITE_RULES[rule]).join(", ")})`);

  const goldens = forced || files.some(isGoldenInput);
  const galleryGates = forced || ["gallery", "core", "render"].some((id) => changed.has(id));
  const packShape = forced || affected.length > 0;
  const defaultsMetrics = forced || files.some(isDefaultsMetricsInput);
  // `audit` (pnpm audit): when the lockfile, the workspace file or a package manifest changed, and on every push (to main). A new
  // advisory must not fail an unrelated pull request, so a tooling path does not select it (the nightly audits
  // every night).
  const audit = event === "push" || files.some(isDependencyFile);
  const jobs = {
    lint: "full",
    ...tiers,
    audit: audit ? "full" : "skip",
    goldens: goldens ? "full" : "skip",
    "gallery-gates": galleryGates ? "full" : "skip",
    "pack-shape": packShape ? "full" : "skip",
    "defaults-metrics": defaultsMetrics ? "full" : "skip",
  };
  if (light) {
    for (const name of Object.keys(jobs)) if (name !== "lint") jobs[name] = "skip";
    reasons.push(light === "draft" ? "a draft runs only lint; the rest runs when it is marked ready for review" : "a newer push to main replaced this one, so only the static lint leg runs here");
  }
  const gates = GATE_JOBS.filter((job) => jobs[job] !== "skip");
  // A docs-only change has the one light leg; a file of the root checks needs all of them.
  const lintTier = lintOnly && classes.root === 0 ? "docs" : "full";
  return {
    event,
    verdict: light ? LIGHT_VERDICTS[light] : "verify",
    files: files.length,
    forced,
    tier: classOf({ forced, changed: changedIds, suites, root: classes.root }),
    changed: changedIds,
    affected,
    packages: tiers,
    jobs,
    required: Object.entries(jobs).filter(([, tier]) => tier !== "skip").map(([name]) => name),
    skipped: Object.entries(jobs).filter(([, tier]) => tier === "skip").map(([name]) => name),
    legs: JOB_ORDER.flatMap((job) => (job === "gates" ? legsFor(job, gates.length > 0 ? "full" : "skip", gates) : legsFor(job, job === "lint" ? lintTier : jobs[job]))).filter((leg) => changed.has(leg.job) || !DIRECT_ONLY_KINDS[leg.job]?.includes(leg.kind)).filter((leg) => light !== "superseded" || leg.kind === "static"),
    unclassified,
    reasons,
  };
}

// --- Git and CLI ------------------------------------------------------------------------------------------------------

/** Paths changed between the merge base of `base` and `head` and `head`, both sides of a rename listed. */
export function changedFiles(base, head = "HEAD", cwd = process.cwd()) {
  const out = execFileSync("git", ["diff", "-z", "--name-only", "--no-renames", `${base}...${head}`], { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  return out.split("\0").filter(Boolean);
}

export function renderText(decision) {
  const lines = [];
  lines.push(`ci-scope: ${decision.files} changed path${decision.files === 1 ? "" : "s"}, class ${decision.tier}${decision.forced ? " (forced: everything runs at full)" : ""}`);
  for (const reason of decision.reasons) lines.push(`  - ${reason}`);
  lines.push(`changed:  ${decision.changed.join(", ") || "(no package)"}`);
  lines.push(`affected: ${decision.affected.join(", ") || "(no package)"}`);
  lines.push(`jobs:     ${Object.entries(decision.jobs).map(([name, tier]) => `${name}=${tier}`).join(" ")}`);
  lines.push(`legs:     ${decision.legs.length} (${decision.legs.map((leg) => leg.name).join(", ")})`);
  return lines.join("\n");
}

export function renderMarkdown(decision) {
  const rows = Object.entries(decision.jobs).map(([name, tier]) => `| ${name} | ${tier} |`);
  return [
    "### ci-scope (shadow)",
    "",
    `Class **${decision.tier}**${decision.forced ? " (forced: everything runs at full)" : ""}; ${decision.files} changed path${decision.files === 1 ? "" : "s"}.`,
    ...decision.reasons.map((reason) => `- ${reason}`),
    "",
    `Changed packages: ${decision.changed.map((id) => `\`${id}\``).join(", ") || "none"}. Affected: ${decision.affected.map((id) => `\`${id}\``).join(", ") || "none"}.`,
    "",
    "| Job | Tier |",
    "| --- | --- |",
    ...rows,
    "",
  ].join("\n");
}

function parseArgs(argv) {
  const options = { format: "json", files: null };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = () => {
      index += 1;
      if (index >= argv.length) throw new Error(`${arg} needs a value`);
      return argv[index];
    };
    if (arg === "--base") options.base = value();
    else if (arg === "--head") options.head = value();
    else if (arg === "--event") options.event = value();
    else if (arg === "--graph") options.graph = value();
    else if (arg === "--format") options.format = value();
    else if (arg === "--light") options.light = value() || null;
    else if (arg === "--github-output") options.githubOutput = true;
    else if (arg === "--summary") options.summary = true;
    else if (arg === "--files") {
      options.files = [];
      while (index + 1 < argv.length && !argv[index + 1].startsWith("--")) options.files.push(argv[++index]);
    } else throw new Error(`unknown argument ${arg}`);
  }
  if (!["json", "text", "markdown"].includes(options.format)) throw new Error(`--format must be json, text or markdown, not ${options.format}`);
  return options;
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function run(argv, env = process.env, cwd = process.cwd()) {
  const options = parseArgs(argv);
  const event = options.event || env.GITHUB_EVENT_NAME || "pull_request";
  let files = options.files;
  let listError = null;
  if (!files) {
    try {
      files = changedFiles(options.base ?? "origin/main", options.head ?? "HEAD", cwd);
    } catch (error) {
      // Fail closed: an unreadable diff runs everything.
      files = [];
      listError = error.message.split("\n")[0];
    }
  }
  const { graph, source } = loadGraph(repoRoot, options.graph ?? "union");
  const decision = scope({ files, graph, event, light: options.light ?? null });
  if (listError) decision.reasons.unshift(`could not list the changed paths (${listError})`);
  decision.graph = source;
  const text = options.format === "text" ? renderText(decision) : options.format === "markdown" ? renderMarkdown(decision) : JSON.stringify(decision, null, 2);
  if (options.githubOutput && env.GITHUB_OUTPUT) {
    appendFileSync(
      env.GITHUB_OUTPUT,
      [`tier=${decision.tier}`, `verdict=${decision.verdict}`, `forced=${decision.forced}`, `changed=${JSON.stringify(decision.changed)}`, `affected=${JSON.stringify(decision.affected)}`, `jobs=${JSON.stringify(decision.jobs)}`, `legs=${JSON.stringify(decision.legs)}`, `required=${JSON.stringify(decision.required)}`, ""].join("\n"),
    );
  }
  if (options.summary && env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${renderMarkdown(decision)}\n`);
  return { decision, text };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    console.log(run(process.argv.slice(2)).text);
  } catch (error) {
    console.error(`ci-scope: ${error.message}`);
    process.exit(2);
  }
}
