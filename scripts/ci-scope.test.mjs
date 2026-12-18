import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { JOB_ORDER, JOB_SHAPE, LEG_PLAN, PACKAGE_IDS, SINGLE_JOBS, PACKAGES, TARGET_GRAPH, changedFiles, classifyPath, findCycle, isDependencyFile, isGoldenInput, legsFor, loadGraph, readManifestGraph, renderMarkdown, renderText, run, scope, withDependents } from './ci-scope.mjs';

const byId = Object.fromEntries(PACKAGES.map((pkg) => [pkg.id, pkg]));
const targetScope = (files, extra = {}) => scope({ files, graph: TARGET_GRAPH, ...extra });
const tiersOf = (decision) => Object.fromEntries(Object.entries(decision.packages).filter(([, tier]) => tier !== 'skip'));

function write(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof value === 'string' ? value : `${JSON.stringify(value, null, 2)}\n`);
}

// A workspace of the six target packages plus integration, with the manifests the plan fixes (D12): runtime edges and peers
// `workspace:^`, devDependency edges `workspace:*`, core's optional peers on the engines (not edges) and a registry pin of
// a workspace package name that pnpm must not treat as an edge.
// Every package but the photographs (DD-10), which depend on no package, depends on the gallery directly or through core.
const ON_GALLERY = PACKAGE_IDS.filter((id) => id !== 'photos');

function writeWorkspace(root) {
  write(path.join(root, 'package.json'), { name: 'root', private: true });
  write(path.join(root, 'pnpm-workspace.yaml'), 'packages:\n  - "packages/*"\n');
  const runtime = { core: ['gallery'], pptx: ['core', 'gallery'], render: ['core'], editor: ['core'], cli: ['core', 'gallery'] };
  for (const pkg of PACKAGES) {
    const dependencies = {};
    const devDependencies = {};
    for (const dependency of TARGET_GRAPH[pkg.id]) {
      if ((runtime[pkg.id] ?? []).includes(dependency)) dependencies[byId[dependency].name] = 'workspace:^';
      else devDependencies[byId[dependency].name] = 'workspace:*';
    }
    const manifest = { name: pkg.name, version: '0.26.0', ...(pkg.id === 'integration' ? { private: true } : {}), dependencies, devDependencies };
    if (pkg.id === 'core') {
      // Optional peers on the engines are not graph edges; the old registry pins must not become edges either.
      manifest.peerDependencies = { [byId.render.name]: 'workspace:^', [byId.pptx.name]: 'workspace:^' };
      manifest.peerDependenciesMeta = { [byId.render.name]: { optional: true }, [byId.pptx.name]: { optional: true } };
      manifest.devDependencies = { ...manifest.devDependencies, [byId.render.name]: '0.25.0', [byId.pptx.name]: '0.25.0' };
    }
    write(path.join(root, pkg.dir, 'package.json'), manifest);
  }
}

const git = (cwd, ...args) => {
  const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout;
};

function makeRepo() {
  const root = mkdtempSync(path.join(tmpdir(), 'ci-scope-'));
  git(root, 'init', '-q', '-b', 'main');
  writeWorkspace(root);
  for (const pkg of PACKAGES) write(path.join(root, pkg.dir, 'src', 'index.js'), 'export {};\n');
  write(path.join(root, 'spec', 'README.md'), 'spec\n');
  write(path.join(root, 'scripts', 'run-tests.mjs'), '\n');
  write(path.join(root, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', 'base');
  git(root, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  return root;
}

function branchWith(root, name, files) {
  git(root, 'checkout', '-q', '-B', name, 'origin/main');
  for (const file of files) {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, `${existsLine(target)}// ${name}\n`);
  }
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', name);
}
const existsLine = (target) => {
  try {
    return readFileSync(target, 'utf8');
  } catch {
    return '';
  }
};

const pnpmVersion = spawnSync('pnpm', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32' });
const pnpmAvailable = pnpmVersion.status === 0;

/** The projects pnpm selects for `filter`, as package ids (the workspace root is reported as "root"). */
function pnpmSelect(root, filter) {
  const result = spawnSync('pnpm', ['--filter', filter, 'list', '--depth', '-1', '--json'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' });
  assert.equal(result.status, 0, `pnpm --filter ${filter}: ${result.stderr}`);
  const names = new Map([['root', 'root'], ...PACKAGES.map((pkg) => [pkg.name, pkg.id])]);
  return JSON.parse(result.stdout || '[]').map((project) => names.get(project.name) ?? project.name);
}

test('TARGET_GRAPH is acyclic, gallery has no workspace edge, core only depends on gallery, integration on what it imports', () => {
  assert.equal(findCycle(TARGET_GRAPH), null);
  assert.deepEqual(TARGET_GRAPH.gallery, []);
  assert.deepEqual(TARGET_GRAPH.core, ['gallery']);
  assert.deepEqual(new Set(TARGET_GRAPH.integration), new Set(['gallery', 'core', 'render', 'pptx']), 'integration imports core, render, pptx and the gallery, not the editor or the CLI');
  for (const id of PACKAGE_IDS) assert.ok(id in TARGET_GRAPH, id);
  assert.deepEqual(findCycle({ a: ['b'], b: ['c'], c: ['a'] }), ['a', 'b', 'c', 'a']);
});

test('readManifestGraph sees pnpm edges only: workspace:, link: and file: in dependencies, devDependencies, optionalDependencies', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'ci-scope-manifests-'));
  try {
    writeWorkspace(root);
    const { graph, present } = readManifestGraph(root);
    assert.deepEqual(present, PACKAGE_IDS);
    for (const id of PACKAGE_IDS) assert.deepEqual(new Set(graph[id]), new Set(TARGET_GRAPH[id]), `${id} edges equal the plan's graph`);
    // Peers and registry pins are not edges: core lists render and pptx as optional peers and devDependency pins.
    assert.equal(graph.core.includes('render'), false);
    assert.equal(graph.core.includes('pptx'), false);
    write(path.join(root, byId.cli.dir, 'package.json'), { name: byId.cli.name, dependencies: { [byId.core.name]: '^0.25.0' }, optionalDependencies: { [byId.render.name]: 'link:../render' }, devDependencies: { [byId.pptx.name]: 'file:../pptx' } });
    assert.deepEqual(new Set(readManifestGraph(root).graph.cli), new Set(['render', 'pptx']), 'a registry range is not an edge; link: and file: are');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('graph sources: manifests, target, union (fail closed) and a JSON file', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'ci-scope-sources-'));
  try {
    // Only core and the CLI exist, as in the repository before the import; the CLI is not wired to gallery yet.
    for (const id of ['core', 'cli']) write(path.join(root, byId[id].dir, 'package.json'), { name: byId[id].name, dependencies: id === 'cli' ? { [byId.core.name]: 'workspace:*' } : { [byId.gallery.name]: '^5.0.0' } });
    const manifests = loadGraph(root, 'manifests');
    assert.deepEqual(manifests.present, ['core', 'cli']);
    assert.deepEqual(manifests.graph.core, [], 'a registry range of gallery is not an edge');
    assert.deepEqual(manifests.graph.cli, ['core']);
    assert.equal(withDependents(manifests.graph, ['gallery']).join(), 'gallery', 'manifests alone do not see that core depends on gallery');
    const union = loadGraph(root, 'union');
    assert.equal(withDependents(union.graph, ['gallery']).join(), ON_GALLERY.join(), 'the union keeps the target edges, so a gallery change affects every package but the photographs');
    assert.deepEqual(loadGraph(root, 'target').graph, TARGET_GRAPH);
    write(path.join(root, 'graph.json'), { cli: ['render'] });
    assert.deepEqual(loadGraph(root, 'graph.json').graph.cli, ['render']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the real repository manifests have no cycle and the union graph is acyclic', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const source of ['manifests', 'union']) assert.equal(findCycle(loadGraph(root, source).graph), null, source);
});

test('classifyPath: package directories, core inputs, documentation, tooling and the unknown', () => {
  const cases = [
    ['packages/javascript/src/annotations.ts', { kind: 'package', package: 'core' }],
    ['packages/cli/src/args.ts', { kind: 'package', package: 'cli' }],
    ['packages/render/src/charts.js', { kind: 'package', package: 'render' }],
    ['packages/render/test/golden/a.sha256.json', { kind: 'package', package: 'render' }],
    ['packages/pptx/vendor/pptxgenjs/x.js', { kind: 'package', package: 'pptx' }],
    ['packages/editor/src/a.js', { kind: 'package', package: 'editor' }],
    ['packages/gallery/catalog/layouts/hero.json', { kind: 'package', package: 'gallery' }],
    ['packages/integration/test/a.mjs', { kind: 'package', package: 'integration' }],
    ['packages/render/docs/evidence/native/log.txt', { kind: 'docs' }],
    ['packages/render/docs/evidence/native/deck.opf.json', { kind: 'package', package: 'render' }],
    ['packages/render/docs/usage.md', { kind: 'package', package: 'render' }],
    ['spec/README.md', { kind: 'package', package: 'core' }],
    ['spec/schemas/opf.schema.json', { kind: 'package', package: 'core' }],
    ['examples/minimal.opf.json', { kind: 'package', package: 'core' }],
    ['skills/opf-author/SKILL.md', { kind: 'package', package: 'core' }],
    ['README.md', { kind: 'package', package: 'core' }],
    ['docs/cli.md', { kind: 'package', package: 'core' }],
    ['docs/fixtures/color-references.opf.json', { kind: 'package', package: 'core' }],
    ['docs/evidence/native/deck.opf.json', { kind: 'package', package: 'core' }],
    ['docs/evidence/native/shot.png', { kind: 'docs' }],
    ['docs/programs/monorepo/README.md', { kind: 'docs' }],
    ['docs/quickstart/step.md', { kind: 'package', package: 'core' }],
    ['docs/first-deck/deck.opf.json', { kind: 'package', package: 'core' }],
    ['docs/demos/partner/partner-demo.opf.json', { kind: 'package', package: 'core' }],
    ['docs/demos/partner/verification.json', { kind: 'docs' }],
    ['docs/programs/x/deck.opf.json', { kind: 'docs' }],
    ['docs/plans/x.md', { kind: 'docs' }],
    ['AGENTS.md', { kind: 'docs' }],
    ['CHANGELOG.md', { kind: 'docs' }],
    ['changes/mr-14-ci-scope.md', { kind: 'docs' }],
    ['.claude/settings.json', { kind: 'docs' }],
    ['scripts/run-tests.mjs', { kind: 'all', reason: 'tooling' }],
    ['test/quarantine.json', { kind: 'all', reason: 'tooling' }],
    ['pnpm-lock.yaml', { kind: 'all', reason: 'tooling' }],
    ['pnpm-workspace.yaml', { kind: 'all', reason: 'tooling' }],
    ['package.json', { kind: 'all', reason: 'tooling' }],
    ['biome.json', { kind: 'all', reason: 'tooling' }],
    ['.nvmrc', { kind: 'all', reason: 'tooling' }],
    ['.gitattributes', { kind: 'all', reason: 'tooling' }],
    ['.github/workflows/ci.yml', { kind: 'all', reason: 'workflow' }],
    ['.github/actions/x/action.yml', { kind: 'all', reason: 'tooling' }],
    ['.github/dependabot.yml', { kind: 'all', reason: 'tooling' }],
    ['packages/newthing/package.json', { kind: 'all', reason: 'unknown package directory packages/newthing' }],
    ['somewhere/else.txt', { kind: 'all', reason: 'unclassified' }],
    ['./spec/README.md', { kind: 'package', package: 'core' }],
  ];
  for (const [file, expected] of cases) assert.deepEqual(classifyPath(file), expected, file);
});

test('every package directory of the plan has a path rule, and a prefix of another package does not match', () => {
  for (const pkg of PACKAGES) assert.deepEqual(classifyPath(`${pkg.dir}/x`), { kind: 'package', package: pkg.id });
  assert.equal(classifyPath('packages/javascript-extra/x').kind, 'all', 'packages/javascript-extra is not packages/javascript');
});

test('S5 scenarios against the real `pnpm --filter "...[base]"`', { skip: pnpmAvailable ? false : 'pnpm is not installed' }, () => {
  const root = makeRepo();
  try {
    const scenarios = [
      ['editor-only', ['packages/editor/src/index.js']],
      ['CLI-only', ['packages/cli/src/index.js']],
      ['renderer', ['packages/render/src/index.js']],
      ['PPTX', ['packages/pptx/src/index.js']],
      ['core', ['packages/javascript/src/index.js']],
      ['cross-cutting', ['packages/javascript/src/index.js', 'packages/render/src/index.js', 'packages/editor/src/index.js']],
      ['gallery records', ['packages/gallery/src/index.js']],
      ['integration', ['packages/integration/src/index.js']],
      ['photos', ['packages/photos/src/index.js']],
    ];
    const { graph } = loadGraph(root, 'manifests');
    for (const [name, files] of scenarios) {
      branchWith(root, `scenario-${name.replace(/\W+/g, '-')}`, files);
      const decision = scope({ files: changedFiles('origin/main', 'HEAD', root), graph });
      // The changed-only filter is checked on the cross-cutting scenario; the others compare the affected set, which contains it.
      const pnpmChanged = name === 'cross-cutting' ? pnpmSelect(root, '[origin/main]') : null;
      const pnpmAffected = pnpmSelect(root, '...[origin/main]');
      if (pnpmChanged) assert.deepEqual(decision.changed, PACKAGE_IDS.filter((id) => pnpmChanged.includes(id)), `${name}: changed`);
      assert.deepEqual(decision.affected, PACKAGE_IDS.filter((id) => pnpmAffected.includes(id)), `${name}: changed plus dependents`);
      assert.equal(decision.forced, false, name);
    }
    // The plan's S5 table, spelled out, so a graph change that keeps both sides equal still has to be deliberate.
    const expected = {
      // The MCP server bundles the editor into its deck view, so an editor change also tests it.
      'editor-only': ['editor', 'mcp'],
      'CLI-only': ['cli', 'mcp'],
      renderer: ['render', 'pptx', 'editor', 'cli', 'mcp', 'integration'],
      PPTX: ['pptx', 'editor', 'cli', 'mcp', 'integration'],
      core: ['core', 'render', 'pptx', 'editor', 'cli', 'mcp', 'integration'],
      'cross-cutting': ['core', 'render', 'pptx', 'editor', 'cli', 'mcp', 'integration'],
      'gallery records': ON_GALLERY,
      integration: ['integration'],
      // DD-10: nothing depends on the photographs yet.
      photos: ['photos'],
    };
    for (const [name, files] of scenarios) assert.deepEqual(scope({ files, graph }).affected.sort(), [...expected[name]].sort(), name);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('root-owned paths: pnpm selects only the root project, so the path map decides (the reason ci-scope exists)', { skip: pnpmAvailable ? false : 'pnpm is not installed' }, () => {
  const root = makeRepo();
  try {
    const { graph } = loadGraph(root, 'manifests');
    const cases = [
      ['spec/README.md', 'core', (d) => d.changed.join() === 'core'],
      ['docs/programs/monorepo/README.md', 'docs', (d) => d.changed.length === 0 && d.forced === false],
      ['scripts/run-tests.mjs', 'all', (d) => d.forced === true],
      ['pnpm-lock.yaml', 'all', (d) => d.forced === true],
      ['.github/workflows/ci.yml', 'all', (d) => d.forced === true],
    ];
    for (const [file, tier, holds] of cases) {
      branchWith(root, `root-${file.replace(/\W+/g, '-')}`, [file]);
      assert.deepEqual(pnpmSelect(root, '...[origin/main]'), ['root'], `pnpm selects only the root for ${file}`);
      const decision = scope({ files: changedFiles('origin/main', 'HEAD', root), graph });
      assert.equal(decision.tier, tier, `${file}: class`);
      assert.ok(holds(decision), file);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('tiers: changed packages run full, dependents contract, the rest skip', () => {
  const editor = targetScope(['packages/editor/src/a.js']);
  assert.deepEqual(tiersOf(editor), { editor: 'full', mcp: 'contract' }, 'an editor-only change selects the MCP server (its deck view bundles the editor), not integration');
  assert.equal(editor.tier, 'leaf');
  assert.equal(editor.jobs.goldens, 'skip');
  assert.equal(editor.jobs['gallery-gates'], 'skip');

  const cli = targetScope(['packages/cli/src/a.ts']);
  assert.deepEqual(tiersOf(cli), { cli: 'full', mcp: 'contract' }, 'a CLI-only change selects the MCP server (it compares itself with `opf`) and not integration');
  assert.equal(cli.tier, 'leaf');

  const render = targetScope(['packages/render/src/charts.js']);
  assert.deepEqual(tiersOf(render), { render: 'full', pptx: 'contract', editor: 'contract', cli: 'contract', mcp: 'contract', integration: 'contract' });
  assert.equal(render.tier, 'engine');
  assert.equal(render.jobs.goldens, 'full');
  assert.equal(render.jobs['gallery-gates'], 'full');

  const pptx = targetScope(['packages/pptx/src/native-body.js']);
  assert.deepEqual(tiersOf(pptx), { pptx: 'full', editor: 'contract', cli: 'contract', mcp: 'contract', integration: 'contract' });
  assert.equal(pptx.tier, 'engine');
  assert.equal(pptx.jobs.goldens, 'skip', 'pptx changes do not touch the golden corpus');
  assert.equal(pptx.jobs['gallery-gates'], 'skip');

  const core = targetScope(['packages/javascript/src/annotations.ts']);
  assert.deepEqual(tiersOf(core), { core: 'full', render: 'contract', pptx: 'contract', editor: 'contract', cli: 'contract', mcp: 'contract', integration: 'contract' });
  assert.equal(core.tier, 'core');
  assert.equal(core.jobs.goldens, 'full');
  assert.equal(core.jobs['gallery-gates'], 'full');

  const cross = targetScope(['packages/javascript/src/a.ts', 'packages/render/src/a.js', 'packages/editor/src/a.js']);
  assert.deepEqual(tiersOf(cross), { core: 'full', render: 'full', editor: 'full', pptx: 'contract', cli: 'contract', mcp: 'contract', integration: 'contract' });
  assert.deepEqual(cross.changed, ['core', 'render', 'editor']);
});

test('edge case: gallery records only affect every package at the contract tier and run the goldens and the gallery gates', () => {
  const decision = targetScope(['packages/gallery/catalog/layouts/hero.json', 'packages/gallery/previews/layouts/hero.svg']);
  assert.deepEqual(decision.changed, ['gallery']);
  assert.deepEqual(decision.affected, ON_GALLERY);
  assert.equal(decision.packages.gallery, 'full');
  for (const id of ON_GALLERY.filter((name) => name !== 'gallery')) assert.equal(decision.packages[id], 'contract', id);
  assert.equal(decision.packages.photos, 'skip', 'the photographs do not depend on the gallery');
  assert.equal(decision.jobs.goldens, 'full');
  assert.equal(decision.jobs['gallery-gates'], 'full');
  assert.equal(decision.tier, 'core');
  assert.equal(decision.forced, false);
});

test('edge case: docs only (programs, evidence, root documents, changes) runs lint and nothing else', () => {
  const decision = targetScope(['docs/programs/monorepo/burndown.md', 'docs/evidence/native/shot.png', 'AGENTS.md', 'changes/x.md', 'docs/plans/a.md', 'llms.txt']);
  assert.equal(decision.tier, 'docs');
  assert.deepEqual(decision.changed, []);
  assert.deepEqual(decision.affected, []);
  assert.deepEqual(decision.required, ['lint']);
  assert.equal(decision.forced, false);
  assert.deepEqual(decision.legs.map((leg) => leg.name), ['lint (docs)'], 'the one docs leg and no other entry');
});

test('edge case: a docs/*.md file is a core input (the core build embeds it), an evidence deck too', () => {
  const doc = targetScope(['docs/cli.md']);
  assert.deepEqual(doc.changed, ['core']);
  assert.equal(doc.packages.core, 'full');
  assert.equal(doc.jobs.goldens, 'skip', 'a markdown file is not a golden input');
  const deck = targetScope(['docs/evidence/native/a.opf.json']);
  assert.deepEqual(deck.changed, ['core']);
});

test('edge case: spec/ and examples/ map to core, examples also run the goldens', () => {
  const spec = targetScope(['spec/schemas/opf.schema.json']);
  assert.deepEqual(spec.changed, ['core']);
  assert.equal(spec.packages.render, 'contract');
  assert.equal(spec.jobs.goldens, 'skip');
  const examples = targetScope(['examples/minimal.opf.json']);
  assert.deepEqual(examples.changed, ['core']);
  assert.equal(examples.jobs.goldens, 'full');
  const reference = targetScope(['spec/reference/engine-defaults.json']);
  assert.equal(reference.jobs.goldens, 'full');
});

test('edge case: lockfile only, root configuration, scripts and workflows run everything at full', () => {
  for (const file of ['pnpm-lock.yaml', 'pnpm-workspace.yaml', 'package.json', 'biome.json', '.nvmrc', 'scripts/run-tests.mjs', '.github/workflows/ci.yml', '.gitattributes', 'test/quarantine.json']) {
    const decision = targetScope([file]);
    assert.equal(decision.forced, true, file);
    assert.equal(decision.tier, 'all', file);
    assert.deepEqual(decision.affected, PACKAGE_IDS, file);
    for (const id of PACKAGE_IDS) assert.equal(decision.packages[id], 'full', `${file}: ${id}`);
    assert.deepEqual(decision.skipped.filter((job) => job !== 'audit'), [], file); // audit follows the changed files and pushes, not the force
    assert.deepEqual(decision.unclassified, [], `${file} is classified`);
  }
});

test('edge case: unclassified paths and unknown package directories fail closed and are reported', () => {
  const decision = targetScope(['somewhere/else.txt', 'packages/newthing/index.js', 'docs/programs/a.md']);
  assert.equal(decision.forced, true);
  assert.deepEqual(decision.unclassified, ['somewhere/else.txt', 'packages/newthing/index.js']);
  assert.equal(decision.tier, 'all');
});

test('edge case: a package manifest change selects that package and its dependents', () => {
  const decision = targetScope(['packages/pptx/package.json']);
  assert.deepEqual(decision.changed, ['pptx']);
  assert.equal(decision.packages.editor, 'contract');
  assert.equal(decision.jobs['pack-shape'], 'full');
});

test('edge case: package evidence logs are documentation, a package change in the same diff is not', () => {
  const evidence = targetScope(['packages/pptx/docs/evidence/native/log.txt']);
  assert.equal(evidence.tier, 'docs');
  assert.deepEqual(evidence.required, ['lint']);
  const mixed = targetScope(['packages/pptx/docs/evidence/native/log.txt', 'packages/pptx/src/a.js']);
  assert.deepEqual(mixed.changed, ['pptx']);
});

test('edge case: events other than a pull request, the label full-ci and an empty diff run everything', () => {
  for (const event of ['push', 'schedule', 'workflow_dispatch', 'release']) {
    const decision = targetScope(['docs/programs/a.md'], { event });
    assert.equal(decision.forced, true, event);
    assert.equal(decision.tier, 'all', event);
    assert.deepEqual(decision.skipped.filter((job) => job !== 'audit'), [], event);
  }
  const labelled = targetScope(['packages/editor/src/a.js'], { labels: ['full-ci'] });
  assert.equal(labelled.forced, true);
  assert.equal(labelled.packages.core, 'full');
  assert.equal(targetScope(['packages/editor/src/a.js'], { labels: ['bug'] }).forced, false);
  assert.equal('slow' in labelled, false, 'the slow set is its own workflow (full-ci.yml), the scope only forces the full tier');
  const empty = targetScope([]);
  assert.equal(empty.forced, true);
  assert.match(empty.reasons.join(' '), /no changed paths/);
});

test('required and skipped partition the jobs; the legs name the jobs that run', () => {
  const decision = targetScope(['packages/render/src/a.js']);
  assert.deepEqual([...decision.required, ...decision.skipped].sort(), Object.keys(decision.jobs).sort());
  assert.deepEqual([...new Set(decision.legs.map((leg) => leg.job))], ['lint', 'cli', 'mcp', 'render', 'pptx', 'editor', 'integration', 'goldens', 'gallery-gates', 'pack-shape', 'defaults-metrics']);
  assert.equal(decision.jobs.lint, 'full', 'lint always runs');
});

test('legs: every package has a plan for both tiers, a skipped job has no legs, browser suites only run at full', () => {
  assert.deepEqual(Object.keys(LEG_PLAN).sort(), ['lint', ...PACKAGE_IDS].sort());
  assert.deepEqual(Object.keys(JOB_SHAPE).sort(), [...Object.keys(LEG_PLAN), ...SINGLE_JOBS].sort(), 'every job has a shape');
  assert.deepEqual([...JOB_ORDER].sort(), Object.keys(JOB_SHAPE).sort(), 'and a place in the matrix');
  for (const id of Object.keys(LEG_PLAN)) {
    assert.deepEqual(legsFor(id, 'skip'), []);
    for (const tier of id === 'lint' ? ['full', 'docs'] : ['full', 'contract']) {
      const legs = legsFor(id, tier);
      assert.ok(legs.length > 0, `${id} ${tier}`);
      assert.ok(legs.some((leg) => leg.kind === (id === 'lint' ? (tier === 'docs' ? 'docs' : 'static') : 'tests')), `${id} ${tier} runs its tests`);
    }
    if (id !== 'lint') assert.deepEqual(legsFor(id, 'contract').filter((leg) => leg.kind !== 'tests'), [], `${id}: a dependent runs no browser suite`);
  }
  for (const id of SINGLE_JOBS) {
    assert.deepEqual(legsFor(id, 'skip'), [], id);
    assert.deepEqual(legsFor(id, 'full').map((leg) => leg.name), [id], `${id} has one leg named like the job`);
  }
  assert.deepEqual(legsFor('render', 'full').map((leg) => leg.name), ['render (tests 1/5)', 'render (tests 2/5)', 'render (tests 3/5)', 'render (tests 4/5)', 'render (tests 5/5)', 'render (browser)']);
  assert.deepEqual(legsFor('editor', 'full').map((leg) => leg.name), ['editor (tests 1/2)', 'editor (tests 2/2)', 'editor (playground 1/4)', 'editor (playground 2/4)', 'editor (playground 3/4)', 'editor (playground 4/4)', 'editor (browser 1/4)', 'editor (browser 2/4)', 'editor (browser 3/4)', 'editor (browser 4/4)']);
  assert.deepEqual(legsFor('pptx', 'full').map((leg) => leg.name), ['pptx (tests 1/8)', 'pptx (tests 2/8)', 'pptx (tests 3/8)', 'pptx (tests 4/8)', 'pptx (tests 5/8)', 'pptx (tests 6/8)', 'pptx (tests 7/8)', 'pptx (tests 8/8)', 'pptx (browser)']);
  assert.deepEqual(legsFor('pptx', 'contract').map((leg) => `${leg.index}/${leg.count}`), ['1/7', '2/7', '3/7', '4/7', '5/7', '6/7', '7/7']);
  assert.deepEqual(legsFor('lint', 'full').map((leg) => leg.name), ['lint (static)', 'lint (checks 1/2)', 'lint (checks 2/2)']);
  assert.deepEqual(legsFor('core', 'full').map((leg) => leg.name), ['core'], 'the old check names are kept');
});

test('a leg carries everything the matrix job needs, and its id is unique', () => {
  const keys = ['artifacts', 'browser', 'buildAlso', 'buildDeps', 'count', 'fetchDepth', 'filter', 'id', 'index', 'job', 'kind', 'name', 'reuse', 'tier', 'timeout'];
  const all = targetScope(['scripts/anything.mjs']).legs;
  for (const leg of all) {
    assert.deepEqual(Object.keys(leg).sort(), keys, leg.name);
    assert.equal(typeof leg.timeout, 'number', leg.name);
    assert.ok([0, 1].includes(leg.fetchDepth), leg.name);
    assert.equal(leg.filter, leg.fetchDepth === 0 ? 'blob:none' : '', `${leg.name}: a history checkout has no file contents`);
  }
  assert.equal(new Set(all.map((leg) => leg.id)).size, all.length, 'ids are unique');
  assert.equal(new Set(all.map((leg) => leg.name)).size, all.length, 'and so are the check names');
  assert.deepEqual([...new Set(all.filter((leg) => leg.browser).map((leg) => leg.job))], ['mcp', 'render', 'pptx', 'editor', 'goldens'], 'the Playwright image jobs');
  assert.deepEqual(all.filter((leg) => leg.job === 'core').map((leg) => [leg.buildDeps, leg.buildAlso, leg.reuse]), [['@openpresentation/opf', '@openpresentation/opf-render @openpresentation/opf-pptx', true]]);
});

test('DD-15: the defaults-metrics leg runs when an input of the measured decks changed', () => {
  const runs = (files) => targetScope(files).jobs['defaults-metrics'];
  for (const file of ['examples/showcase/studio/studio.opf.json', 'packages/gallery/catalog/layouts/a.json', 'spec/reference/font-policy.json', 'packages/javascript/src/compose/a.ts', 'packages/render/src/a.js', 'packages/cli/src/create.ts', 'scripts/defaults-targets.json']) {
    assert.equal(runs([file]), 'full', file);
  }
  for (const file of ['docs/programs/a.md', 'packages/editor/src/a.js', 'packages/pptx/src/a.js', 'packages/cli/src/convert.ts', 'packages/mcp/src/a.ts']) {
    assert.equal(runs([file]), 'skip', file);
  }
  assert.deepEqual(legsFor('defaults-metrics', 'full').map((leg) => [leg.name, leg.buildAlso]), [['defaults-metrics', '@openpresentation/cli @openpresentation/opf-render']]);
});

test('legs follow the decision: only jobs that run have legs, forced runs have every leg, and the matrix is never empty', () => {
  const jobsOf = (decision) => [...new Set(decision.legs.map((leg) => leg.job))];
  const engine = targetScope(['packages/render/src/a.js']);
  assert.deepEqual(jobsOf(engine), ['lint', 'cli', 'mcp', 'render', 'pptx', 'editor', 'integration', 'goldens', 'gallery-gates', 'pack-shape', 'defaults-metrics']);
  assert.deepEqual(jobsOf(targetScope(['packages/editor/src/a.js'])), ['lint', 'mcp', 'editor', 'pack-shape'], 'an editor-only change runs no cli, integration, goldens or gallery leg (the MCP server bundles the editor)');
  assert.equal(engine.legs.filter((leg) => leg.job === 'render').length, 6);
  assert.equal(engine.legs.filter((leg) => leg.job === 'lint').length, 3, 'lint always has its legs');
  assert.equal(engine.legs.filter((leg) => leg.job === 'pptx').length, 7, 'a dependent runs its contract suite in seven shards');
  assert.equal(engine.legs.some((leg) => leg.job === 'gallery' || leg.job === 'core' || leg.job === 'audit'), false);
  const forced = targetScope(['scripts/anything.mjs']);
  assert.equal(forced.legs.filter((leg) => leg.job === 'render').length, 6);
  // opf#1319: the editor's playground legs run when the editor itself changed, not in a forced run (nightly.yml runs them).
  assert.deepEqual(forced.legs.filter((leg) => leg.job === 'editor').map((leg) => leg.kind), ['tests', 'tests', 'browser', 'browser', 'browser', 'browser']);
  assert.deepEqual(targetScope(['docs/programs/a.md'], { labels: ['full-ci'] }).legs.filter((leg) => leg.kind === 'playground'), [], 'the label full-ci runs them in full-ci.yml');
  assert.deepEqual(targetScope(['docs/programs/a.md'], { event: 'push' }).legs.filter((leg) => leg.kind === 'playground'), []);
  for (const files of [['packages/editor/src/a.js'], ['packages/editor/test/browser-suites.json', 'scripts/a.mjs']]) {
    assert.deepEqual(targetScope(files).legs.filter((leg) => leg.job === 'editor').map((leg) => leg.kind), ['tests', 'tests', 'playground', 'playground', 'playground', 'playground', 'browser', 'browser', 'browser', 'browser'], files.join());
  }
  assert.equal(targetScope(['packages/javascript/src/a.ts']).legs.some((leg) => leg.kind === 'playground'), false, 'a dependent never ran them');
  assert.equal(forced.legs.filter((leg) => leg.job === 'gallery').length, 1);
  assert.deepEqual(jobsOf(forced), JOB_ORDER.filter((job) => job !== 'audit'), 'every job but the audit');
  const docs = targetScope(['docs/programs/monorepo/README.md']);
  assert.deepEqual(jobsOf(docs), ['lint'], 'a docs-only change runs lint and nothing else');
  assert.deepEqual(docs.legs.map((leg) => leg.kind), ['docs'], 'and lint is the one lightweight docs leg');
  const lintKinds = (decision) => decision.legs.filter((leg) => leg.job === 'lint').map((leg) => leg.kind);
  assert.deepEqual(lintKinds(targetScope(['packages/editor/src/a.js'])), ['static', 'checks', 'checks']);
  assert.deepEqual(lintKinds(targetScope(['docs/programs/a.md'], { event: 'push' })), ['static', 'checks', 'checks'], 'a push to main runs the full lint');
  assert.deepEqual(lintKinds(targetScope(['docs/programs/a.md'], { labels: ['full-ci'] })), ['static', 'checks', 'checks']);
  // Whatever the change, lint has legs: an empty matrix would make the one matrix job a skipped check.
  for (const files of [['docs/a.md'], ['packages/cli/src/a.ts'], ['scripts/a.mjs'], ['somewhere/else.txt'], []]) assert.ok(targetScope(files).legs.length > 0, files.join());
});

test('audit runs when the lockfile, the workspace file or a package manifest changed, and on a push; not because a run was forced otherwise', () => {
  for (const file of ['pnpm-lock.yaml', 'pnpm-workspace.yaml', 'package.json', 'packages/render/package.json', 'packages/javascript/package.json']) assert.equal(isDependencyFile(file), true, file);
  for (const file of ['packages/render/src/package.json', 'packages/render/package.json.md', 'docs/package.json']) assert.equal(isDependencyFile(file), false, file);
  assert.equal(targetScope(['pnpm-lock.yaml']).jobs.audit, 'full');
  assert.equal(targetScope(['pnpm-workspace.yaml']).jobs.audit, 'full');
  assert.equal(targetScope(['packages/editor/package.json', 'packages/editor/src/a.js']).jobs.audit, 'full');
  assert.deepEqual(targetScope(['pnpm-lock.yaml']).legs.filter((leg) => leg.job === 'audit').map((leg) => leg.name), ['audit'], 'an audit leg, not a step of another leg');
  for (const input of [{ files: ['packages/editor/src/a.js'] }, { files: ['docs/a.md'] }, { files: ['scripts/a.mjs'] }, { files: ['packages/editor/src/a.js'], event: 'workflow_dispatch' }, { files: ['packages/editor/src/a.js'], labels: ['full-ci'] }]) {
    const decision = targetScope(input.files, input);
    assert.equal(decision.jobs.audit, 'skip', JSON.stringify(input));
    assert.equal(decision.legs.some((leg) => leg.job === 'audit'), false, `${JSON.stringify(input)}: no leg, so no skipped check`);
  }
  assert.equal(targetScope(['docs/a.md'], { event: 'push' }).jobs.audit, 'full', 'always on a push to main');
});

test('isGoldenInput lists the corpus inputs only', () => {
  for (const file of ['packages/render/src/a.js', 'packages/render/fonts/x.woff2', 'packages/render/test/golden/a.sha256.json', 'packages/javascript/src/composition.ts', 'packages/gallery/catalog/a.json', 'examples/a.opf.json', 'spec/reference/font-policy.json']) assert.equal(isGoldenInput(file), true, file);
  for (const file of ['packages/render/test/a.mjs', 'packages/pptx/src/a.js', 'packages/editor/src/a.js', 'packages/cli/src/a.ts', 'docs/cli.md', 'packages/javascript/test/a.mjs']) assert.equal(isGoldenInput(file), false, file);
});

test('changedFiles lists the paths of the pull request (three-dot), both sides of a rename and odd file names', () => {
  const root = makeRepo();
  try {
    git(root, 'checkout', '-q', '-B', 'feature', 'origin/main');
    write(path.join(root, 'packages/editor/src/with space.js'), 'a\n');
    mkdirSync(path.join(root, 'docs', 'programs'), { recursive: true });
    git(root, 'mv', 'packages/render/src/index.js', 'docs/programs/moved.js');
    git(root, 'add', '-A');
    git(root, 'commit', '-qm', 'feature');
    // main moves on after the branch point: the three-dot diff must not list main's own change.
    git(root, 'checkout', '-q', '-B', 'main', 'origin/main');
    write(path.join(root, 'scripts/other.mjs'), 'x\n');
    git(root, 'add', '-A');
    git(root, 'commit', '-qm', 'main moved');
    git(root, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    git(root, 'checkout', '-q', 'feature');
    assert.deepEqual(changedFiles('origin/main', 'HEAD', root).sort(), ['docs/programs/moved.js', 'packages/editor/src/with space.js', 'packages/render/src/index.js']);
    const decision = scope({ files: changedFiles('origin/main', 'HEAD', root), graph: TARGET_GRAPH });
    assert.deepEqual(decision.changed, ['render', 'editor'], 'moving a renderer file out of the package still selects the renderer');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('run: --files, formats, GitHub outputs and the fail-closed fallback when the diff cannot be read', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'ci-scope-run-'));
  try {
    const output = path.join(root, 'output.txt');
    const summary = path.join(root, 'summary.md');
    const env = { GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary };
    const { decision, text } = run(['--files', 'packages/render/src/a.js', 'spec/README.md', '--github-output', '--summary', '--graph', 'target'], env);
    assert.deepEqual(decision.changed, ['core', 'render']);
    assert.equal(decision.graph, 'target');
    assert.deepEqual(JSON.parse(text).changed, ['core', 'render']);
    const lines = Object.fromEntries(readFileSync(output, 'utf8').trim().split('\n').map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
    assert.equal(lines.tier, 'core');
    assert.deepEqual(JSON.parse(lines.changed), ['core', 'render']);
    assert.deepEqual(JSON.parse(lines.jobs), decision.jobs);
    assert.deepEqual(JSON.parse(lines.legs), decision.legs);
    assert.equal('matrix' in lines || 'slow' in lines, false, 'the outputs are the ones ci.yml reads');
    assert.equal(lines.forced, 'false');
    assert.match(readFileSync(summary, 'utf8'), /\| render \| full \|/);
    assert.match(run(['--files', 'spec/README.md', '--format', 'text'], {}).text, /^ci-scope: 1 changed path, class core/);
    assert.match(renderText(decision), /jobs:/);
    assert.match(renderMarkdown(decision), /^### ci-scope \(shadow\)/);
    // A base that does not exist: the diff cannot be read, so everything runs.
    const failed = run(['--base', 'no-such-ref', '--head', 'HEAD'], {}, root).decision;
    assert.equal(failed.forced, true);
    assert.equal(failed.tier, 'all');
    assert.match(failed.reasons[0], /could not list the changed paths/);
    assert.equal(run(['--files', 'spec/README.md', '--event', ''], { GITHUB_EVENT_NAME: 'push' }).decision.event, 'push', 'an empty --event falls back to the workflow event');
    assert.equal(run(['--files', 'spec/README.md'], {}).decision.event, 'pull_request', 'a local run is a pull request');
    assert.throws(() => run(['--frobnicate'], {}), /unknown argument/);
    assert.throws(() => run(['--format', 'yaml'], {}), /--format must be/);
    assert.throws(() => run(['--base'], {}), /needs a value/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the command line prints JSON and exits 2 on a bad argument', () => {
  const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ci-scope.mjs');
  const ok = spawnSync(process.execPath, [script, '--files', 'packages/cli/src/a.ts'], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.deepEqual(JSON.parse(ok.stdout).changed, ['cli']);
  const bad = spawnSync(process.execPath, [script, '--nope'], { encoding: 'utf8' });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /unknown argument/);
});
