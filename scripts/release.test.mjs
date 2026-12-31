// MR-40: scripts/release.mjs and scripts/release-registry.mjs on a fixture workspace and a fake registry. Nothing here touches
// the network, npm or the real repository.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { attachBundle, bundleNames, writeChecksum } from './release-mcpb.mjs';
import path from 'node:path';
import test from 'node:test';
import { checkPeerRanges, checkVersions } from './check-versions.mjs';
import {
  NAMES,
  NO_CHANGES,
  PACKAGES,
  REGISTRY_WAIT_MINUTES,
  backoffSeconds,
  checkPublish,
  checkTag,
  defaultDeps,
  defaultTag,
  main,
  npmSaysStaged,
  planPrepare,
  publishArgs,
  readReleaseManifest,
  registryLagMessage,
  releaseNotes,
  RELEASE_BODY_LIMIT,
  smoke,
  resolveVersion,
  setPeerHintsText,
  setPeerRangesText,
  setVersionText,
  sharedLine,
  stabilityOf,
  verifyRelease,
  waitForRegistry,
} from './release.mjs';
import { PUBLISH_WORKFLOW, REPOSITORY, SLSA, compareVersions, highest, isPrerelease, isVersion, npmRegistry, publishedRange, run, satisfies, verifyPackage } from './release-registry.mjs';

const GALLERY = '@openpresentation/gallery';
const CORE = '@openpresentation/opf';
const sha = (text) => createHash('sha512').update(text).digest();

// ---------------------------------------------------------------------------------------------------------------------
// A fixture workspace: nine manifests at one version, core's peers and PEER_RANGES, nine changelogs, changes/.

function fixture({ version = '0.26.0', fragments = {}, changelogVersions = {} } = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'release-test-'));
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  for (const { dir, name } of PACKAGES) {
    const manifest = { name, version, type: 'module', dependencies: { zod: '^3.0.0' } };
    if (name === CORE) manifest.peerDependencies = { '@openpresentation/opf-pptx': `^${version}`, '@openpresentation/opf-render': `^${version}` };
    write(`packages/${dir}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
  }
  write('packages/javascript/src/node/peers.ts', `export const PEER_RANGES = { [RENDER_PACKAGE]: "^${version}", [PPTX_PACKAGE]: "^${version}" } as const;\n`);
  write('pnpm-workspace.yaml', `packages:\n${PACKAGES.map(({ dir }) => `  - "packages/${dir}"`).join('\n')}\n`);
  const targets = { opf: 'CHANGELOG.md', cli: 'packages/cli/CHANGELOG.md', render: 'packages/render/CHANGELOG.md', pptx: 'packages/pptx/CHANGELOG.md', odp: 'packages/odp/CHANGELOG.md', keyx: 'packages/keyx/CHANGELOG.md', editor: 'packages/editor/CHANGELOG.md', gallery: 'packages/gallery/CHANGELOG.md', mcp: 'packages/mcp/CHANGELOG.md' };
  write('changes/config.json', `${JSON.stringify({ default: 'opf', targets, codePaths: ['packages/'] })}\n`);
  for (const [key, file] of Object.entries(targets)) write(file, `# Changelog\n\n## Unreleased\n\n## ${changelogVersions[key] ?? '0.25.0'} (2026-10-21)\n\n- earlier\n`);
  for (const [slug, text] of Object.entries(fragments)) write(`changes/${slug}.md`, text);
  return { root, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

const fragment = (type, packages, body, drawing) => `---\ntype: ${type}\npackages: [${packages.join(', ')}]\n${drawing ? `drawing: [${drawing.map((id) => `"${id}"`).join(', ')}]\n` : ''}---\n${body}\n`;

/** A fake registry: `latest` and `versions` per package. */
function fakeRegistry({ latest = {}, published = {} } = {}) {
  const base = { [CORE]: '0.25.0', '@openpresentation/cli': '0.25.0', '@openpresentation/opf-render': '0.25.0', '@openpresentation/opf-pptx': '0.25.0', '@openpresentation/opf-editor': '0.25.3', [GALLERY]: '5.0.0' };
  const tags = { ...base, ...latest };
  return {
    distTags: async (name) => ({ latest: tags[name] }),
    manifest: async (name, version) => (published[name]?.includes(version) ? { name, version } : null),
  };
}

const noStability = { schemaChanged: false, schema: { previous: 4, candidate: 4 }, kinds: {}, content: {} };
const removedLayout = { schemaChanged: false, schema: { previous: 4, candidate: 4 }, kinds: { layouts: { compared: 3, changed: [], removed: ['hero'], added: [] } }, content: {} };

// ---------------------------------------------------------------------------------------------------------------------

test('versions: precedence, prerelease, the highest', () => {
  assert.equal(compareVersions('0.26.0', '0.25.3'), 1);
  assert.equal(compareVersions('0.26.0-rc.0', '0.26.0'), -1);
  assert.equal(compareVersions('0.26.0-rc.2', '0.26.0-rc.10'), -1);
  assert.equal(compareVersions('0.26.0', '5.0.0'), -1);
  assert.equal(highest(['0.25.0', '0.25.3', '0.9.9', 'junk']), '0.25.3');
  assert.ok(isVersion('0.26.0-rc.0') && !isVersion('0.26.0+build') && !isVersion('v0.26.0'));
  assert.ok(isPrerelease('0.26.0-rc.0') && !isPrerelease('0.26.0'));
  assert.equal(defaultTag('0.26.0-rc.0'), 'next');
  assert.equal(defaultTag('0.26.0'), 'latest');
});

test('the publish order is dependency order, gallery first, the MCP server last, and covers exactly the nine', () => {
  assert.deepEqual(NAMES, [GALLERY, CORE, '@openpresentation/opf-render', '@openpresentation/opf-pptx', '@openpresentation/opf-odp', '@openpresentation/opf-keyx', '@openpresentation/opf-editor', '@openpresentation/cli', '@openpresentation/mcp']);
});

test('text edits change the version, core peers and PEER_RANGES and nothing else', () => {
  const manifest = '{\n  "name": "x",\n  "version": "0.26.0",\n  "dependencies": { "zod": "^0.26.0" },\n  "peerDependencies": {\n    "@openpresentation/opf-pptx": "^0.26.0",\n    "left-pad": "^0.26.0"\n  }\n}\n';
  assert.equal(setVersionText(manifest, '0.27.0').match(/"version": "([^"]+)"/)[1], '0.27.0');
  assert.ok(setVersionText(manifest, '0.27.0').includes('"zod": "^0.26.0"'));
  const peers = setPeerRangesText(manifest, '0.27.0');
  assert.ok(peers.includes('"@openpresentation/opf-pptx": "^0.27.0"'));
  assert.ok(peers.includes('"left-pad": "^0.26.0"'), 'a peer outside the nine is not touched');
  assert.equal(setPeerHintsText('export const PEER_RANGES = { [R]: "^0.26.0", [P]: "^0.26.0" } as const;', '0.27.0'), 'export const PEER_RANGES = { [R]: "^0.27.0", [P]: "^0.27.0" } as const;');
  assert.throws(() => setPeerHintsText('nothing', '0.27.0'), /PEER_RANGES/);
  assert.throws(() => setVersionText('{}', '1.0.0'), /no top-level/);
});

test('resolveVersion: explicit, patch and minor of the line, nothing else', () => {
  assert.equal(resolveVersion('0.26.0-rc.0', '0.25.0'), '0.26.0-rc.0');
  assert.equal(resolveVersion('patch', '0.26.0'), '0.26.1');
  assert.equal(resolveVersion('minor', '0.26.3'), '0.27.0');
  assert.throws(() => resolveVersion('major', '0.26.0'), /patch or minor/);
  assert.throws(() => resolveVersion('0.26.0+x', '0.26.0'), /build metadata/);
  assert.throws(() => resolveVersion('patch', '0.26.0-rc.0'), /prerelease/);
});

test('dist-tag rules: a release goes to latest, a prerelease never does', () => {
  assert.deepEqual(checkTag('0.26.0', 'latest'), []);
  assert.deepEqual(checkTag('0.26.0-rc.0', 'next'), []);
  assert.match(checkTag('0.26.0-rc.0', 'latest')[0], /prerelease/);
  assert.match(checkTag('0.26.0', 'next')[0], /release/);
  assert.match(checkTag('0.26.0', 'beta')[0], /one of latest, next/);
});

test('sharedLine ignores the gallery and any latest at or above the version (a package this release already published)', () => {
  const latest = { [GALLERY]: '5.0.0', [CORE]: '0.25.0', '@openpresentation/cli': '0.24.1', '@openpresentation/opf-render': '0.25.0', '@openpresentation/opf-pptx': '0.25.0', '@openpresentation/opf-editor': '0.25.3' };
  assert.equal(sharedLine(latest, '0.26.0'), '0.25.3');
  assert.equal(sharedLine({ ...latest, [CORE]: '0.26.0' }, '0.26.0'), '0.25.3');
  assert.equal(sharedLine({ [GALLERY]: '5.0.0' }, '0.26.0'), undefined);
});

// ---------------------------------------------------------------------------------------------------------------------
// prepare

test('prepare plans a release: one version everywhere, peers, nine changelogs, fragments consumed', async () => {
  const { root, cleanup } = fixture({ fragments: { 'a-core': fragment('added', ['opf', 'render'], 'Core and render change.'), 'b-gallery': fragment('added', ['gallery'], 'A new layout.') } });
  try {
    const plan = await planPrepare({ root, input: '0.26.0', stability: noStability, registry: fakeRegistry(), date: '2026-10-23' });
    assert.equal(plan.version, '0.26.0');
    assert.equal(plan.previous, '0.25.3');
    assert.equal(plan.tag, 'v0.26.0');
    assert.equal(plan.distTag, 'latest');
    const byFile = Object.fromEntries(plan.writes.map(({ file, text }) => [file.split(path.sep).join("/"), text]));
    for (const { dir } of PACKAGES) assert.equal(JSON.parse(byFile[`packages/${dir}/package.json`]).version, '0.26.0');
    assert.deepEqual(JSON.parse(byFile['packages/javascript/package.json']).peerDependencies, { '@openpresentation/opf-pptx': '^0.26.0', '@openpresentation/opf-render': '^0.26.0' });
    assert.ok(byFile['packages/javascript/src/node/peers.ts'].includes('"^0.26.0"'));
    // check:versions accepts the result
    const members = PACKAGES.map(({ dir }) => ({ dir: `packages/${dir}`, manifest: JSON.parse(byFile[`packages/${dir}/package.json`]) }));
    assert.deepEqual([...checkVersions(members), ...checkPeerRanges(members, byFile['packages/javascript/src/node/peers.ts'])], []);
    // changelogs: every package has the section; untouched ones say so; touched ones carry the fragment
    assert.match(byFile['CHANGELOG.md'], /## 0\.26\.0 \(2026-10-23\)\n\n- Core and render change\./);
    assert.match(byFile['packages/render/CHANGELOG.md'], /- Core and render change\./);
    assert.match(byFile['packages/gallery/CHANGELOG.md'], /- A new layout\./);
    for (const file of ['packages/cli/CHANGELOG.md', 'packages/pptx/CHANGELOG.md', 'packages/odp/CHANGELOG.md', 'packages/keyx/CHANGELOG.md', 'packages/editor/CHANGELOG.md', 'packages/mcp/CHANGELOG.md']) assert.match(byFile[file], new RegExp(`## 0\\.26\\.0 \\(2026-10-23\\)\\n\\n${NO_CHANGES}\\n`), file);
    assert.deepEqual(plan.removes.sort(), [path.join('changes', 'a-core.md'), path.join('changes', 'b-gallery.md')]);
  } finally {
    cleanup();
  }
});

test('prepare sets the version of the plugin for Claude when the checkout has one', async () => {
  const { root, cleanup } = fixture({ fragments: { 'a-core': fragment('added', ['opf'], 'A change.') } });
  try {
    mkdirSync(path.join(root, 'plugins/opf/.claude-plugin'), { recursive: true });
    writeFileSync(path.join(root, 'plugins/opf/.claude-plugin/plugin.json'), '{\n  "name": "opf",\n  "version": "0.25.3"\n}\n');
    const plan = await planPrepare({ root, input: '0.26.0', stability: noStability, registry: fakeRegistry(), date: '2026-10-23' });
    const write = plan.writes.find(({ file }) => file === 'plugins/opf/.claude-plugin/plugin.json');
    assert.equal(JSON.parse(write.text).version, '0.26.0');
  } finally {
    cleanup();
  }
});

test('a prerelease sets the versions but leaves every changelog and every fragment alone; its notes come from the fragments', async () => {
  const { root, cleanup } = fixture({ fragments: { 'a-core': fragment('added', ['opf', 'render'], 'Core and render change.'), 'b-gallery': fragment('fixed', ['gallery'], 'Gallery fix.') } });
  try {
    const plan = await planPrepare({ root, input: '0.26.0-rc.0', stability: noStability, registry: fakeRegistry(), date: '2026-10-23' });
    assert.equal(plan.distTag, 'next');
    assert.deepEqual(plan.removes, [], 'no fragment is consumed');
    const files = plan.writes.map(({ file }) => file).sort();
    assert.deepEqual(files, [...PACKAGES.map(({ dir }) => `packages/${dir}/package.json`), 'packages/javascript/src/node/peers.ts'].sort(), 'CHANGELOG.md and the package changelogs are untouched');
    assert.ok(plan.writes.every(({ text }) => !text.includes('0.26.0-rc.0 (')), 'no changelog section for the rc');
    // The GitHub release notes are assembled from the fragments, in memory.
    for (const { file, text } of plan.writes) writeFileSync(path.join(root, file), text);
    const body = releaseNotes(root, '0.26.0-rc.0', { date: '2026-10-23' });
    assert.match(body, /## @openpresentation\/opf\n\n- Core and render change\./);
    assert.match(body, /## @openpresentation\/opf-render\n\n- Core and render change\./);
    assert.match(body, /## @openpresentation\/gallery\n\n- Gallery fix\./);
    assert.match(body, /Released with the set, no changes: `@openpresentation\/opf-pptx`, `@openpresentation\/opf-odp`, `@openpresentation\/opf-keyx`, `@openpresentation\/opf-editor`, `@openpresentation\/cli`, `@openpresentation\/mcp`\./);
    assert.ok(existsSync(path.join(root, 'changes/a-core.md')) && readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').includes('## Unreleased\n\n## 0.25.0'));
    // The stable release that follows still has every note.
    const stable = await planPrepare({ root, input: '0.26.0', stability: noStability, registry: fakeRegistry(), date: '2026-10-24' });
    assert.match(stable.writes.find(({ file }) => file === 'CHANGELOG.md').text, /## 0\.26\.0 \(2026-10-24\)\n\n- Core and render change\./);
    assert.equal(stable.removes.length, 2);
  } finally {
    cleanup();
  }
});

test('prepare --dry-run writes nothing; prepare writes the plan, deletes the fragments and records the outputs', async () => {
  const { root, cleanup } = fixture({ fragments: { 'a-core': fragment('fixed', ['opf'], 'A fix.') } });
  const logs = [];
  const deps = { registry: fakeRegistry(), log: (line) => logs.push(line), pnpm: () => assert.fail('--no-lockfile'), runStability: () => assert.fail('--stability is given') };
  const stabilityFile = path.join(root, 'stability.json');
  writeFileSync(stabilityFile, JSON.stringify({ result: noStability, verdict: { ok: true } }));
  try {
    const before = readFileSync(path.join(root, 'packages/cli/package.json'), 'utf8');
    await main(['prepare', '0.26.0', '--dir', root, '--stability', stabilityFile, '--no-lockfile', '--dry-run'], deps);
    assert.equal(readFileSync(path.join(root, 'packages/cli/package.json'), 'utf8'), before);
    assert.ok(existsSync(path.join(root, 'changes/a-core.md')));
    const output = path.join(root, 'github-output.txt');
    await main(['prepare', '0.26.0', '--dir', root, '--stability', stabilityFile, '--no-lockfile', '--github-output', output, '--date', '2026-10-23'], deps);
    assert.equal(JSON.parse(readFileSync(path.join(root, 'packages/cli/package.json'), 'utf8')).version, '0.26.0');
    assert.ok(!existsSync(path.join(root, 'changes/a-core.md')));
    assert.deepEqual(readdirSync(path.join(root, 'changes')).sort(), ['config.json']);
    assert.equal(readFileSync(output, 'utf8'), 'version=0.26.0\nprevious=0.25.3\ntag=v0.26.0\ndist-tag=latest\nbump=patch\ncommit-message=release v0.26.0\n');
  } finally {
    cleanup();
  }
});

test('prepare runs pnpm to refresh the lockfile and fails when pnpm fails', async () => {
  const { root, cleanup } = fixture();
  try {
    const calls = [];
    const deps = { registry: fakeRegistry(), log() {}, pnpm: (args, options) => {
        calls.push([args, options.cwd]);
        return { status: 0 };
      },
    };
    await main(['prepare', '0.26.0', '--dir', root, '--no-stability'], deps);
    assert.deepEqual(calls, [[['install', '--lockfile-only', '--ignore-scripts'], root]]);
    await assert.rejects(() => main(['prepare', '0.26.1', '--dir', root, '--no-stability'], { ...deps, pnpm: () => ({ status: 1, stdout: '', stderr: 'ERR_PNPM' }) }), /ERR_PNPM/);
  } finally {
    cleanup();
  }
});

test('prepare ships a declared drawing change in a patch or a minor, and refuses a patch when a record id was removed or CATALOG_SCHEMA changed', async () => {
  const declared = { 'g-draw': fragment('changed', ['gallery'], 'Hero moved.', ['layouts:hero']) };
  const { root, cleanup } = fixture({ version: '0.26.0', fragments: declared });
  const registry = fakeRegistry({ latest: { [CORE]: '0.26.0', '@openpresentation/cli': '0.26.0', '@openpresentation/opf-render': '0.26.0', '@openpresentation/opf-pptx': '0.26.0', '@openpresentation/opf-editor': '0.26.0', [GALLERY]: '0.26.0' } });
  try {
    const patch = await planPrepare({ root, input: 'patch', stability: noStability, registry });
    assert.equal(patch.version, '0.26.1');
    assert.match(patch.writes.find(({ file }) => file === path.join('packages', 'gallery', 'CHANGELOG.md')).text, /Drawing change.*`layouts:hero`/);
    await assert.rejects(planPrepare({ root, input: 'patch', stability: removedLayout, registry }), /0\.26\.1 after 0\.26\.0 is not a minor bump.*removed record id: layouts:hero/s, 'declaring a removal does not make it a patch');
    const plan = await planPrepare({ root, input: 'minor', stability: noStability, registry });
    assert.equal(plan.version, '0.27.0');
    assert.equal(plan.bump, 'patch', 'the least this release needs');
    const gallery = plan.writes.find(({ file }) => file === path.join('packages', 'gallery', 'CHANGELOG.md')).text;
    assert.match(gallery, /Drawing change.*`layouts:hero`/);
    // The release commit has no fragments, so check:stability reads the declarations from this record.
    const record = plan.writes.find(({ file }) => file === 'packages/gallery/release-drawing.json');
    assert.deepEqual(JSON.parse(record.text), { version: '0.27.0', drawing: ['layouts:hero'] });
  } finally {
    cleanup();
  }
  const plain = fixture({ version: '0.26.0' });
  try {
    await assert.rejects(planPrepare({ root: plain.root, input: '0.26.1', stability: removedLayout, registry }), /removed record id: layouts:hero/);
    await assert.rejects(planPrepare({ root: plain.root, input: '0.26.1', stability: { ...noStability, schemaChanged: true, schema: { previous: 4, candidate: 5 } }, registry }), /CATALOG_SCHEMA 4 -> 5/);
    assert.equal((await planPrepare({ root: plain.root, input: '0.26.1', stability: noStability, registry })).bump, 'patch');
  } finally {
    plain.cleanup();
  }
});

test('prepare refuses a failing check:stability, a version not above the previous release and a version already on npm', async () => {
  const { root, cleanup } = fixture();
  try {
    await assert.rejects(planPrepare({ root, input: '0.26.0', stability: { ...noStability, verdictOk: false }, registry: fakeRegistry() }), /check:stability fails/);
    await assert.rejects(planPrepare({ root, input: '0.25.3', previous: '0.25.3', stability: noStability, registry: fakeRegistry() }), /not above the previous release 0\.25\.3/);
    await assert.rejects(planPrepare({ root, input: '0.26.0', stability: noStability, registry: fakeRegistry({ published: { [CORE]: ['0.26.0'] } }) }), /@openpresentation\/opf@0\.26\.0 is already on npm/);
    await assert.rejects(planPrepare({ root, input: 'patch', stability: noStability, registry: undefined }), /pass --previous/);
    assert.equal((await planPrepare({ root, input: 'patch', previous: '0.26.0', stability: noStability, registry: undefined })).version, '0.26.1');
  } finally {
    cleanup();
  }
});

test('stabilityOf reads the --json file of gallery-stability and a bare result', () => {
  assert.equal(stabilityOf(undefined), undefined);
  assert.deepEqual(stabilityOf({ result: noStability, verdict: { ok: false } }), { ...noStability, verdictOk: false });
  assert.deepEqual(stabilityOf(noStability), noStability);
});

// ---------------------------------------------------------------------------------------------------------------------
// the publish gate and publish

test('checkPublish: the first train goes to the gallery below its 5.0.0 because it compares with the shared line', async () => {
  const gate = await checkPublish(fakeRegistry(), '0.26.0', 'latest');
  assert.deepEqual(gate.problems, []);
  assert.equal(gate.previous, '0.25.3');
  assert.deepEqual(gate.skip, []);
});

test('checkPublish: a version at or below a package\'s latest, a wrong tag and a missing shared line are refused', async () => {
  const gate = await checkPublish(fakeRegistry({ latest: { '@openpresentation/opf-pptx': '0.26.0' } }), '0.26.0', 'latest');
  assert.deepEqual(gate.problems, ['@openpresentation/opf-pptx@0.26.0 is not above its `latest` 0.26.0']);
  assert.match((await checkPublish(fakeRegistry(), '0.26.0-rc.0', 'latest')).problems[0], /prerelease/);
  assert.deepEqual((await checkPublish(fakeRegistry(), '0.26.0-rc.0', 'next')).problems, []);
  const empty = { distTags: async (name) => (name === GALLERY ? { latest: '5.0.0' } : {}), manifest: async () => null };
  assert.match((await checkPublish(empty, '0.26.0', 'latest')).problems.join(), /no shared line/);
});

test('checkPublish: a re-run after a partial publish skips the published ones and still passes the rest', async () => {
  const done = [GALLERY, CORE];
  const registry = fakeRegistry({ latest: { [GALLERY]: '0.26.0', [CORE]: '0.26.0' }, published: { [GALLERY]: ['0.26.0'], [CORE]: ['0.26.0'] } });
  const gate = await checkPublish(registry, '0.26.0', 'latest');
  assert.deepEqual(gate.problems, []);
  assert.deepEqual(gate.skip, done);
  assert.equal(gate.previous, '0.25.3');
});

function tarballs(version = '0.26.0') {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'release-tarballs-'));
  const packages = PACKAGES.map(({ name }) => {
    const filename = `${name.replace('@', '').replace('/', '-')}-${version}.tgz`;
    writeFileSync(path.join(dir, filename), `tarball of ${name}`);
    return { name, version, filename, integrity: `sha512-${sha(`tarball of ${name}`).toString('base64')}` };
  });
  writeFileSync(path.join(dir, 'release-manifest.json'), JSON.stringify({ version, tag: `v${version}`, commit: 'a'.repeat(40), packages }));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

const nameOfTarball = (file) => PACKAGES.find(({ name }) => path.basename(file).replace(/-\d[^/]*\.tgz$/, '') === name.replace('@', '').replace('/', '-')).name;

/** Deps whose registry serves a version once `npm` has "published" it, `lag` polls later (`never`: names that never appear). */
function publishDeps({ published = {}, lag = 0, never = [], output = (name) => ({ stdout: `+ ${name}@0.26.0\n`, stderr: 'npm notice publish\n' }), version = '0.26.0', fail } = {}) {
  const calls = [];
  const logs = [];
  const seen = new Map();
  const bustedLooks = [];
  const base = fakeRegistry({ published });
  let clock = 0;
  const registry = {
    ...base,
    manifest: async (name, v, options) => {
      if (seen.has(name) && v === version) {
        if (options?.bust) bustedLooks.push(name);
        seen.set(name, seen.get(name) - 1);
        return seen.get(name) < 0 && !never.includes(name) ? { name, version } : null;
      }
      return base.manifest(name, v);
    },
  };
  const deps = {
    registry,
    calls,
    logs,
    bustedLooks,
    get clock() {
      return clock;
    },
    log: (line) => logs.push(line),
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
    npm: (args) => {
      calls.push(args);
      const name = nameOfTarball(args[1]);
      if (fail?.(calls.length)) return { status: 1, stdout: '', stderr: 'E403 not a trusted publisher' };
      seen.set(name, lag);
      return { status: 0, ...output(name) };
    },
  };
  return deps;
}

test('publish runs npm publish per tarball in dependency order with an explicit --tag and --provenance, skips what is on npm, prints npm output and, given --wait, polls the registry', async () => {
  const { dir, cleanup } = tarballs();
  try {
    const deps = publishDeps({ published: { [GALLERY]: ['0.26.0'] }, lag: 2 });
    const results = await main(['publish', '0.26.0', '--dir', dir, '--wait', '5', '--poll', '15'], deps);
    assert.deepEqual(results.map(({ status }) => status), ['skipped', ...NAMES.slice(1).map(() => 'published')]);
    assert.deepEqual(deps.calls.map((args) => nameOfTarball(args[1])), NAMES.slice(1));
    for (const args of deps.calls) {
      assert.deepEqual(args.slice(2), ['--access', 'public', '--provenance', '--tag', 'latest']);
      assert.ok(path.isAbsolute(args[1]));
    }
    // npm's stdout and stderr are in the log, per package, and so is the wait
    assert.ok(deps.logs.includes(`  npm: + ${CORE}@0.26.0`), deps.logs.join('\n'));
    assert.ok(deps.logs.includes('  npm: npm notice publish'));
    assert.ok(deps.logs.some((line) => line.startsWith(`  not served yet: ${CORE}`)), deps.logs.join('\n'));
    assert.ok(deps.logs.includes(`published ${CORE}@0.26.0: visible on the registry`));
    assert.ok(deps.bustedLooks.length > 0, 'every look is a cache-busting one');
  } finally {
    cleanup();
  }
});

test('publish: a package npm accepted but the registry does not serve yet is pending, not a failure; the rest is still published in order (the v0.26.9 core case)', async () => {
  const { dir, cleanup } = tarballs();
  try {
    const deps = publishDeps({ never: [CORE], output: () => ({ stdout: '', stderr: '' }) });
    const results = await main(['publish', '0.26.0', '--dir', dir], deps);
    assert.deepEqual(results.map(({ name, status }) => [name, status]), NAMES.map((name) => [name, name === CORE ? 'pending' : 'published']));
    assert.deepEqual(deps.calls.map((args) => nameOfTarball(args[1])), NAMES, 'every package is uploaded, in dependency order, even with core pending');
    assert.ok(deps.logs.includes(`published ${GALLERY}@0.26.0: visible on the registry`));
    assert.ok(deps.logs.some((line) => line.startsWith(`pending ${CORE}@0.26.0: npm accepted it (exit 0)`) && line.includes('not a failure')), deps.logs.join('\n'));
    assert.ok(deps.logs.some((line) => line.includes(`await-registry 0.26.0\` waits up to ${REGISTRY_WAIT_MINUTES} min`)));
    assert.equal(deps.clock, 0, 'publish does not sleep by default: the wait belongs to the verify job');
  } finally {
    cleanup();
  }
});

test('publish: a re-run skips versions already on npm even when the earlier run left one pending', async () => {
  const { dir, cleanup } = tarballs();
  try {
    const deps = publishDeps({ published: Object.fromEntries(NAMES.map((name) => [name, ['0.26.0']])) });
    const results = await main(['publish', '0.26.0', '--dir', dir], deps);
    assert.ok(results.every(({ status }) => status === 'skipped'));
    assert.equal(deps.calls.length, 0);
  } finally {
    cleanup();
  }
});

test('publish fails on a staged result unless --expect-staged, and a staged package is never waited for', async () => {
  const { dir, cleanup } = tarballs();
  try {
    const staged = { never: NAMES, output: (name) => ({ stdout: `+ ${name}@0.26.0 (staged with id abc123)\n`, stderr: '' }) };
    await assert.rejects(main(['publish', '0.26.0', '--dir', dir], publishDeps(staged)), /npm staged @openpresentation\/gallery@0\.26\.0 instead of publishing it.*npm stage approve/s);
    const deps = publishDeps(staged);
    const results = await main(['publish', '0.26.0', '--dir', dir, '--expect-staged'], deps);
    assert.deepEqual(new Set(results.map(({ status }) => status)), new Set(['staged']));
    assert.ok(deps.logs.includes(`staged ${CORE}@0.26.0: awaiting maintainer approval on npm`));
  } finally {
    cleanup();
  }
});

test('publish --dry-run passes --dry-run and no --provenance, waits for nothing; a prerelease defaults to --tag next', async () => {
  assert.deepEqual(publishArgs('/t.tgz', 'next', { dryRun: true }), ['publish', '/t.tgz', '--access', 'public', '--dry-run', '--tag', 'next']);
  const { dir, cleanup } = tarballs('0.26.0-rc.0');
  try {
    const deps = publishDeps({ never: NAMES, version: '0.26.0-rc.0' });
    const results = await main(['publish', '0.26.0-rc.0', '--dir', dir, '--dry-run'], deps);
    assert.equal(deps.calls.length, 9);
    assert.ok(results.every(({ status }) => status === 'dry-run'));
    assert.ok(deps.calls.every((args) => !args.includes('--provenance') && args.at(-1) === 'next' && args.includes('--dry-run')));
  } finally {
    cleanup();
  }
});

test('publish stops at the first failure and says what is already on npm; a changed tarball or a refused gate publishes nothing', async () => {
  const { dir, cleanup } = tarballs();
  try {
    const failing = publishDeps({ fail: (call) => call === 3 });
    await assert.rejects(main(['publish', '0.26.0', '--dir', dir], failing), /failed \(exit 1\).*re-run to continue.*E403/s);
    assert.ok(failing.logs.includes('  npm: E403 not a trusted publisher'), 'a failure prints npm output too');
    assert.equal(failing.calls.length, 3, 'nothing after the failed package is published');
    const never = { registry: fakeRegistry({ latest: { [CORE]: '0.26.0' } }), log() {}, npm: () => assert.fail('the gate refuses first') };
    await assert.rejects(main(['publish', '0.26.0', '--dir', dir], never), /not above its `latest`/);
    writeFileSync(path.join(dir, 'openpresentation-cli-0.26.0.tgz'), 'tampered');
    await assert.rejects(main(['publish', '0.26.0', '--dir', dir], { ...never, registry: fakeRegistry() }), /differs from the digest/);
    assert.throws(() => readReleaseManifest(dir, '0.27.0'), /is for 0\.26\.0/);
  } finally {
    cleanup();
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// the registry wait

/** A registry that serves `name@version` once the fake clock reaches `appearsAt[name]` ms; `flaky` names fail with HTTP 503 until `flakyUntil`. */
function lagRegistry(appearsAt, { flaky = [], flakyUntil = 0 } = {}) {
  const clock = { now: 0 };
  const looks = [];
  const logs = [];
  const sleeps = [];
  const deps = {
    clock,
    looks,
    logs,
    sleeps,
    registry: {
      manifest: async (name, version, options) => {
        looks.push({ at: clock.now, name, version, bust: Boolean(options?.bust) });
        if (flaky.includes(name) && clock.now < flakyUntil) throw new Error(`GET /${name}/${version}: HTTP 503`);
        return clock.now >= (appearsAt[name] ?? 0) ? { name, version } : null;
      },
    },
    now: () => clock.now,
    sleep: async (ms) => {
      sleeps.push(ms / 1000);
      clock.now += ms;
    },
    log: (line) => logs.push(line),
  };
  return deps;
}

const minutes = (count) => count * 60_000;

test('backoffSeconds starts at the poll interval, grows by half and stops at the cap', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((attempt) => backoffSeconds(attempt, 15, 120)), [15, 23, 34, 51, 76, 114, 120, 120]);
  assert.equal(backoffSeconds(0, 0, 120), 1, 'never a zero-second busy loop');
  assert.equal(backoffSeconds(3, 10, 20), 20);
});

test('waitForRegistry: one cache-busting look and no sleeping when everything is served or the budget is 0', async () => {
  const served = lagRegistry({});
  const result = await waitForRegistry(served, NAMES, '0.26.0', { waitMinutes: 60 });
  assert.deepEqual(result.pending, []);
  assert.deepEqual(Object.keys(result.visible), NAMES);
  assert.equal(served.looks.length, 9);
  assert.ok(served.looks.every((look) => look.bust && look.at === 0), 'every look asks with the cache-busting option');
  assert.deepEqual(served.sleeps, []);
  const lagging = lagRegistry({ [CORE]: minutes(20) });
  const single = await waitForRegistry(lagging, NAMES, '0.26.0', { waitMinutes: 0 });
  assert.deepEqual(single.pending, [CORE]);
  assert.deepEqual(lagging.sleeps, [], 'a zero budget looks once and returns');
});

test('waitForRegistry: core served after 20 minutes is waited for with backoff, asking only for what is still missing', async () => {
  const deps = lagRegistry({ [CORE]: minutes(20) });
  const result = await waitForRegistry(deps, NAMES, '0.26.9', { waitMinutes: 60, pollSeconds: 15, maxPollSeconds: 120 });
  assert.deepEqual(result.pending, []);
  assert.ok(result.visible[CORE] >= minutes(20) && result.visible[CORE] < minutes(22), `core visible after ${result.visible[CORE]} ms`);
  assert.equal(result.visible[GALLERY], 0);
  assert.deepEqual(deps.sleeps.slice(0, 7), [15, 23, 34, 51, 76, 114, 120]);
  assert.ok(deps.sleeps.slice(6).every((seconds) => seconds === 120), 'the interval stops growing at --max-poll');
  assert.deepEqual([...new Set(deps.looks.filter((look) => look.at > 0).map((look) => look.name))], [CORE], 'served packages are not asked again');
  assert.ok(deps.logs.some((line) => line.startsWith(`  ${CORE}@0.26.9 is served by the registry (after 2`)), deps.logs.join('\n'));
  assert.ok(deps.logs.some((line) => /not served yet: @openpresentation\/opf; waited 0s of 60 min, next look in 15s/.test(line)));
});

test('waitForRegistry: the budget is a hard limit, the last look happens at the deadline and a lookup error counts as not served yet', async () => {
  const deps = lagRegistry({ [CORE]: minutes(90) }, { flaky: [GALLERY], flakyUntil: minutes(2) });
  const result = await waitForRegistry(deps, NAMES, '0.26.9', { waitMinutes: 10, pollSeconds: 15, maxPollSeconds: 120 });
  assert.deepEqual(result.pending, [CORE]);
  assert.ok(result.visible[GALLERY] >= minutes(2), 'a 503 from the registry is retried, not thrown');
  assert.equal(deps.clock.now, minutes(10), 'sleeps are clamped to the deadline, so the budget is not overrun');
  assert.equal(deps.looks.filter((look) => look.name === CORE).at(-1).at, minutes(10), 'the final look is at the deadline');
  assert.ok(deps.logs.some((line) => line.includes('registry lookup failed (GET /@openpresentation/gallery/0.26.9: HTTP 503)')));
});

test('await-registry: succeeds once all nine are served (default budget 60 minutes) and fails with the staged guidance only after the budget', async () => {
  const slow = lagRegistry({ [CORE]: minutes(22) });
  const result = await main(['await-registry', '0.26.9'], slow);
  assert.ok(result.visible[CORE] >= minutes(22));
  assert.ok(slow.logs.includes(`waiting up to ${REGISTRY_WAIT_MINUTES} min for the registry to serve 9 packages at 0.26.9`));
  assert.ok(slow.logs.includes('the registry serves all 9 packages at 0.26.9'));

  const staged = lagRegistry({ [CORE]: minutes(500) });
  await assert.rejects(main(['await-registry', '0.26.9', '--wait', '30', '--poll', '30', '--max-poll', '60'], staged), (error) => {
    assert.match(error.message, /npm accepted @openpresentation\/opf@0\.26\.9 \(exit 0\) but the registry still does not serve it after 30 min/);
    assert.match(error.message, /may be staged and awaiting maintainer approval \(Staged Packages tab of https:\/\/www\.npmjs\.com\/package\/<name>; `npm stage list <name>`\)/);
    assert.match(error.message, /re-run the failed jobs/);
    return true;
  });
  assert.equal(staged.clock.now, minutes(30));
  assert.ok(staged.sleeps.every((seconds) => seconds <= 60));
  assert.match(registryLagMessage([CORE, GALLERY], '0.26.9', 5), /npm accepted @openpresentation\/opf@0\.26\.9, @openpresentation\/gallery@0\.26\.9 \(exit 0\) but the registry still does not serve them after 5 min\. Each may be staged/);
  await assert.rejects(main(['await-registry', 'latest'], slow), /usage: release\.mjs await-registry/);
});

test('npmRegistry.manifest: bust adds a unique query string to the version document; every request is no-cache', async () => {
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({ url, headers: init.headers });
    return { status: 404, ok: false, json: async () => ({}) };
  };
  const registry = npmRegistry({ fetchImpl });
  assert.equal(await registry.manifest(CORE, '0.26.9'), null);
  assert.equal(await registry.manifest(CORE, '0.26.9', { bust: true }), null);
  assert.equal(await registry.manifest(CORE, '0.26.9', { bust: true }), null);
  assert.equal(requests[0].url, 'https://registry.npmjs.org/@openpresentation%2fopf/0.26.9');
  assert.match(requests[1].url, /^https:\/\/registry\.npmjs\.org\/@openpresentation%2fopf\/0\.26\.9\?cachebust=[0-9a-z]+$/);
  assert.notEqual(requests[1].url, requests[2].url, 'two looks never share a URL');
  assert.ok(requests.every((request) => request.headers['cache-control'] === 'no-cache'));
});

test('npmRegistry.distTags: a name npm does not have yet has no tags; any other refusal stops the release', async () => {
  const answer = (statuses) => npmRegistry({ fetchImpl: async (url) => { const status = url.includes('/dist-tags') ? statuses.tags : statuses.package; return { status, ok: status === 200, json: async () => ({ latest: '0.39.1' }) }; } });
  assert.deepEqual(await answer({ tags: 200 }).distTags(CORE), { latest: '0.39.1' });
  assert.deepEqual(await answer({ tags: 401, package: 404 }).distTags('@openpresentation/new'), {});
  await assert.rejects(answer({ tags: 401, package: 200 }).distTags(CORE), /HTTP 401/);
  await assert.rejects(answer({ tags: 503 }).distTags(CORE), /HTTP 503/);
});

test('npmSaysStaged recognizes npm stage publish output and not a plain publish', () => {
  assert.ok(npmSaysStaged('+ @openpresentation/opf@0.26.0 (staged with id 8f3c)'));
  assert.ok(npmSaysStaged('npm notice stage package @x/y@1.0.0 has been staged with tag next'));
  assert.ok(!npmSaysStaged('+ @openpresentation/opf@0.26.0\nnpm notice Publishing to https://registry.npmjs.org/ with tag next and public access'));
});

// ---------------------------------------------------------------------------------------------------------------------
// verify

const COMMIT = 'c'.repeat(40);
const SIBLINGS = NAMES;

/** A manifest and attestation bundle as the registry serves them for a release published by npm-publish.yml on the tag. */
function published(name, version, { gitHead = COMMIT, ref = `refs/tags/v${version}`, path: workflowPath = PUBLISH_WORKFLOW, source = COMMIT, deps = {}, drop } = {}) {
  const integrity = `sha512-${sha(name + version).toString('base64')}`;
  const statement = {
    subject: [{ name: `pkg:npm/${name}@${version}`, digest: { sha512: sha(name + version).toString('hex') } }],
    predicate: { buildDefinition: { externalParameters: { workflow: { repository: REPOSITORY, path: workflowPath, ref } }, resolvedDependencies: [{ digest: { gitCommit: source } }] }, runDetails: { metadata: { invocationId: 'run/1' } } },
  };
  const bundle = { attestations: [{ predicateType: SLSA, bundle: { dsseEnvelope: { payload: Buffer.from(JSON.stringify(statement)).toString('base64') } } }] };
  const manifest = { name, version, gitHead, dist: { integrity, attestations: drop === 'attestations' ? undefined : { url: `https://registry/attestations/${name}`, provenance: { predicateType: SLSA } } }, dependencies: deps };
  return { manifest, bundle };
}

function verifyDeps(entries, { tags, audit } = {}) {
  const registry = {
    manifest: async (name) => entries[name]?.manifest ?? null,
    distTags: async (name) => tags?.[name] ?? { latest: entries[name]?.manifest.version },
    attestations: async (url) => Object.values(entries).find((entry) => url.endsWith(entry.manifest.name))?.bundle ?? null,
    auditSignatures: (name, version) => audit?.(name, version) ?? { ok: true, report: { verified: [{ name, version, attestations: {} }], invalid: [], missing: [] } },
  };
  return { registry, now: () => 0, sleep: async () => {}, log() {} };
}

const expectation = (extra = {}) => ({ version: '0.26.0', commit: COMMIT, tag: 'v0.26.0', distTag: 'latest', siblings: SIBLINGS, ...extra });

test('verifyPackage passes a release published by npm-publish.yml on its tag from the release commit', async () => {
  const entry = published(CORE, '0.26.0', { deps: { '@openpresentation/gallery': '^0.26.0', zod: '^3.0.0' } });
  const result = await verifyPackage(verifyDeps({ [CORE]: entry }), { name: CORE }, expectation({ changelogHas: () => true }));
  assert.ok(result.ok, JSON.stringify(result.checks.filter((check) => !check.ok)));
  assert.deepEqual(result.checks.map((check) => check.name), ['npm version', 'gitHead', 'dist-tag', 'lockstep ranges', 'changelog', 'dist.attestations', 'SLSA provenance', 'npm audit signatures']);
});

test('verifyPackage fails on each thing the canary exists to catch', async () => {
  const failing = async (options, expect = {}, deps = {}) => {
    const result = await verifyPackage(verifyDeps({ [CORE]: published(CORE, '0.26.0', options) }, deps), { name: CORE }, expectation(expect));
    return result.checks.filter((check) => !check.ok).map((check) => check.name);
  };
  assert.deepEqual(await failing({ gitHead: 'd'.repeat(40) }), ['gitHead']);
  assert.deepEqual(await failing({ gitHead: null }), ['gitHead']);
  assert.deepEqual(await failing({ ref: 'refs/heads/main' }), ['SLSA provenance']);
  assert.deepEqual(await failing({ path: '.github/workflows/release.yml' }), ['SLSA provenance']);
  assert.deepEqual(await failing({ source: 'd'.repeat(40) }), ['SLSA provenance']);
  assert.deepEqual(await failing({ drop: 'attestations' }), ['dist.attestations']);
  assert.deepEqual(await failing({}, {}, { tags: { [CORE]: { latest: '0.25.0', next: '0.26.0' } } }), ['dist-tag']);
  assert.deepEqual(await failing({}, { changelogHas: () => false }), ['changelog']);
  assert.deepEqual(await failing({ deps: { '@openpresentation/gallery': 'workspace:^' } }), ['lockstep ranges']);
  assert.deepEqual(await failing({ deps: { '@openpresentation/gallery': '^0.25.0' } }), ['lockstep ranges']);
  assert.deepEqual(await failing({}, {}, { audit: () => ({ ok: false, report: { verified: [], invalid: [{ name: CORE }], missing: [] } }) }), ['npm audit signatures']);
  const absent = await verifyPackage(verifyDeps({}), { name: CORE }, expectation());
  assert.deepEqual(absent.checks, [{ name: 'npm version', ok: false, detail: `${CORE}@0.26.0 is not on the registry` }]);
});

test('verifyPackage waits for the attestation bundle only while it is a 404', async () => {
  const entry = published(CORE, '0.26.0');
  let calls = 0;
  const deps = verifyDeps({ [CORE]: entry });
  deps.registry.attestations = async () => (++calls < 3 ? null : entry.bundle);
  let clock = 0;
  deps.now = () => clock;
  deps.sleep = async (ms) => {
    clock += ms;
  };
  const ok = await verifyPackage(deps, { name: CORE }, expectation(), { waitMinutes: 5, pollSeconds: 30 });
  assert.ok(ok.ok);
  assert.equal(calls, 3);
  calls = -100;
  const late = await verifyPackage(deps, { name: CORE }, expectation(), { waitMinutes: 1, pollSeconds: 30 });
  assert.match(late.checks.find((check) => check.name === 'SLSA provenance').detail, /still not propagated after 1 min/);
});

test('verifyRelease checks all nine in order and reports the failing ones', async () => {
  const { root, cleanup } = fixture({ changelogVersions: { opf: '0.26.0', cli: '0.26.0', render: '0.26.0', pptx: '0.26.0', odp: '0.26.0', keyx: '0.26.0', editor: '0.26.0', gallery: '0.26.0', mcp: '0.26.0' } });
  try {
    const entries = Object.fromEntries(NAMES.map((name) => [name, published(name, '0.26.0')]));
    const ok = await verifyRelease(verifyDeps(entries), '0.26.0', { commit: COMMIT, root });
    assert.ok(ok.ok, JSON.stringify(ok.results.map((entry) => entry.checks.filter((check) => !check.ok))));
    assert.deepEqual(ok.results.map((entry) => entry.name), NAMES);
    const bad = await verifyRelease(verifyDeps({ ...entries, [GALLERY]: published(GALLERY, '0.26.0', { gitHead: 'e'.repeat(40) }) }), '0.26.0', { commit: COMMIT, root });
    assert.deepEqual(bad.results.filter((entry) => !entry.ok).map((entry) => entry.name), [GALLERY]);
    // `verify` reads the root changelog of the checkout: a package without a section fails
    const missing = await verifyRelease(verifyDeps(entries), '0.27.0', { commit: COMMIT, root });
    assert.ok(!missing.ok);
  } finally {
    cleanup();
  }
});

test('notes: the release body is grouped by package and names the packages released with no change', async () => {
  const { root, cleanup } = fixture({ fragments: { a: fragment('added', ['opf', 'cli'], 'Shared.'), b: fragment('fixed', ['gallery'], 'Gallery fix.') } });
  try {
    const plan = await planPrepare({ root, input: '0.26.0', stability: noStability, registry: fakeRegistry(), date: '2026-10-23' });
    for (const { file, text } of plan.writes) writeFileSync(path.join(root, file), text);
    const body = releaseNotes(root, '0.26.0');
    assert.match(body, /^## @openpresentation\/gallery\n\n### |^## @openpresentation\/gallery\n\n- Gallery fix\./m);
    assert.match(body, /## @openpresentation\/opf\n\n- Shared\./);
    assert.match(body, /## @openpresentation\/cli\n\n- Shared\./);
    assert.match(body, /Released with the set, no changes: `@openpresentation\/opf-render`, `@openpresentation\/opf-pptx`, `@openpresentation\/opf-odp`, `@openpresentation\/opf-keyx`, `@openpresentation\/opf-editor`, `@openpresentation\/mcp`\./);
    assert.throws(() => releaseNotes(root, '0.27.0'), /has no 0\.27\.0 section/);
  } finally {
    cleanup();
  }
});

test('notes: a body longer than a GitHub release allows becomes links to each package changelog at the tag', async () => {
  const { root, cleanup } = fixture({ fragments: { a: fragment('added', ['opf', 'cli'], 'Shared.') } });
  try {
    const plan = await planPrepare({ root, input: '0.26.0', stability: noStability, registry: fakeRegistry(), date: '2026-10-23' });
    for (const { file, text } of plan.writes) writeFileSync(path.join(root, file), text);
    const full = releaseNotes(root, '0.26.0');
    assert.equal(releaseNotes(root, '0.26.0', { limit: full.length }), full);
    const short = releaseNotes(root, '0.26.0', { limit: 10 });
    assert.match(short, /^The notes of 0\.26\.0 are longer than a GitHub release allows \([\d,]+ characters\), so they are in each package's changelog at v0\.26\.0:/);
    assert.match(short, /- \[@openpresentation\/opf\]\(https:\/\/github\.com\/OpenPresentation\/opf\/blob\/v0\.26\.0\/CHANGELOG\.md\)/);
    assert.match(short, /- \[@openpresentation\/cli\]\(https:\/\/github\.com\/OpenPresentation\/opf\/blob\/v0\.26\.0\/packages\/cli\/CHANGELOG\.md\)/);
    assert.ok(short.length < RELEASE_BODY_LIMIT);
  } finally {
    cleanup();
  }
});

test('notes: the highlights of docs/releases lead the page, whole or as links, with their addresses at the tag', async () => {
  const { root, cleanup } = fixture({ fragments: { a: fragment('added', ['opf'], 'Shared.') } });
  try {
    const plan = await planPrepare({ root, input: '0.26.0', stability: noStability, registry: fakeRegistry(), date: '2026-10-23' });
    for (const { file, text } of plan.writes) writeFileSync(path.join(root, file), text);
    const plain = releaseNotes(root, '0.26.0');
    mkdirSync(path.join(root, 'docs', 'releases'), { recursive: true });
    writeFileSync(path.join(root, 'docs', 'releases', '0.26.0.md'), '## What is new\n\n![a]({images}/a.jpg) [guide](https://example.com/{tag})\n');
    const lead = '## What is new\n\n![a](https://raw.githubusercontent.com/OpenPresentation/opf/v0.26.0/docs/images/releases/0.26.0/a.jpg) [guide](https://example.com/v0.26.0)\n\n';
    assert.equal(releaseNotes(root, '0.26.0'), `${lead}${plain}`);
    const short = releaseNotes(root, '0.26.0', { limit: 10 });
    assert.ok(short.startsWith(`${lead}## Full changelog\n\nThe notes of 0.26.0 are longer than a GitHub release allows`), short);
    // Even oversized highlights cannot prevent creation of the release.
    writeFileSync(path.join(root, 'docs', 'releases', '0.26.0.md'), 'x'.repeat(RELEASE_BODY_LIMIT));
    const linksOnly = releaseNotes(root, '0.26.0');
    assert.ok(linksOnly.length <= RELEASE_BODY_LIMIT);
    assert.ok(linksOnly.startsWith('The notes of 0.26.0'));
    assert.ok(linksOnly.includes('github.com/OpenPresentation/opf/blob/v0.26.0/CHANGELOG.md'));
  } finally {
    cleanup();
  }
});

test('smoke installs the nine tarballs together with overrides to themselves, then renders, resolves and runs the CLI and the MCP server', () => {
  const { dir, cleanup } = tarballs();
  const deck = path.join(dir, 'deck.json');
  writeFileSync(deck, '{}');
  try {
    const seen = [];
    const exec = (command, args, options) => {
      const manifest = JSON.parse(readFileSync(path.join(options.cwd, 'package.json'), 'utf8'));
      seen.push({ command: path.basename(command), args, dependencies: manifest.dependencies, overrides: manifest.overrides, files: readdirSync(options.cwd).sort() });
      const mcp = args[0].includes('mcp');
      return { status: 0, stdout: args.at(-1) === '--version' ? (mcp ? '0.26.0\n' : '{"cli":"0.26.0","opf":"0.26.0"}') : 'ok\n', stderr: '' };
    };
    const log = smoke(dir, '0.26.0', { deck, exec });
    assert.equal(log.length, 4);
    assert.deepEqual(seen.map((step) => step.args[0]), ['install', 'smoke.mjs', path.join('node_modules', '@openpresentation', 'cli', 'dist', 'index.js'), path.join('node_modules', '@openpresentation', 'mcp', 'dist', 'bin.js')]);
    assert.deepEqual(Object.keys(seen[0].dependencies), NAMES);
    assert.deepEqual(seen[0].dependencies, Object.fromEntries(readReleaseManifest(dir, '0.26.0').packages.map(({ name, filename }) => [name, `file:${path.resolve(dir, filename)}`])));
    assert.deepEqual(seen[0].overrides, Object.fromEntries(NAMES.map((name) => [name, `$${name}`])));
    assert.deepEqual(seen[1].files, ['deck.opf.json', 'package.json', 'smoke.mjs']);
    assert.throws(() => smoke(dir, '0.26.0', { deck, exec: (_command, args) => ({ status: 0, stdout: args.at(-1) === '--version' ? (args[0].includes('mcp') ? '0.26.0' : '{"cli":"0.25.0","opf":"0.26.0"}') : 'ok', stderr: '' }) }), /CLI reports cli 0\.25\.0/);
    assert.throws(() => smoke(dir, '0.26.0', { deck, exec: (_command, args) => ({ status: 0, stdout: args.at(-1) === '--version' ? (args[0].includes('mcp') ? '0.25.0' : '{"cli":"0.26.0","opf":"0.26.0"}') : 'ok', stderr: '' }) }), /opf-mcp reports 0\.25\.0/);
    seen.length = 0;
    smoke(undefined, '0.26.0', { deck, registry: true, exec });
    assert.deepEqual(seen[0].dependencies, Object.fromEntries(NAMES.map((name) => [name, '0.26.0'])));
    assert.equal(seen[0].overrides, undefined);
    assert.throws(() => smoke(dir, '0.26.0', { deck, exec: () => ({ status: 1, stdout: '', stderr: 'ERESOLVE' }) }), /smoke: npm install .* failed.*ERESOLVE/s);
  } finally {
    cleanup();
  }
});

test('verifyRelease does not look for a changelog section of a prerelease', async () => {
  const { root, cleanup } = fixture();
  try {
    const entries = Object.fromEntries(NAMES.map((name) => [name, published(name, '0.26.0-rc.0')]));
    const result = await verifyRelease(verifyDeps(entries, { tags: Object.fromEntries(NAMES.map((name) => [name, { latest: '0.25.0', next: '0.26.0-rc.0' }])) }), '0.26.0-rc.0', { commit: COMMIT, root });
    assert.ok(result.ok, JSON.stringify(result.results.map((entry) => entry.checks.filter((check) => !check.ok))));
    assert.ok(result.results.every((entry) => entry.checks.every((check) => check.name !== 'changelog')));
  } finally {
    cleanup();
  }
});

test('`release.mjs verify` with the dependency wiring the workflow uses (defaultDeps over a stubbed fetch) verifies a published set', async () => {
  // v0.26.0-rc.0 failed with "deps.npm.manifest is not a function": the unit tests passed hand-made deps, never defaultDeps().
  const { root, cleanup } = fixture();
  try {
    const version = '0.26.0-rc.0';
    const entries = Object.fromEntries(NAMES.map((name) => [name, published(name, version)]));
    const asked = [];
    const json = (body) => ({ ok: true, status: 200, json: async () => body });
    const fetchImpl = async (url) => {
      asked.push(url);
      const attested = Object.values(entries).find((entry) => url === `https://registry/attestations/${entry.manifest.name}`);
      if (attested) return json(attested.bundle);
      const distTags = /^https:\/\/registry\.npmjs\.org\/-\/package\/(.+)\/dist-tags$/.exec(url);
      if (distTags) return json({ latest: '0.25.0', next: version });
      const manifest = /^https:\/\/registry\.npmjs\.org\/(.+)\/([^/]+)$/.exec(url);
      const entry = manifest && entries[decodeURIComponent(manifest[1])];
      return entry && entry.manifest.version === manifest[2] ? json(entry.manifest) : { ok: false, status: 404 };
    };
    const logs = [];
    const deps = { ...defaultDeps({}, { fetchImpl }), log: (line) => logs.push(line) };
    const result = await main(['verify', version, '--tag', 'next', '--commit', COMMIT, '--no-audit', '--dir', root], deps);
    assert.ok(result.ok, logs.join('\n'));
    assert.equal(asked.filter((url) => url.endsWith(`/${version}`)).length, NAMES.length);
    assert.ok(logs.includes(`release ${version} verified: all 9 packages`));
    // a package the registry lacks is reported, not thrown on
    delete entries[CORE];
    await assert.rejects(main(['verify', version, '--tag', 'next', '--commit', COMMIT, '--no-audit', '--dir', root], deps), /NOT verified \(@openpresentation\/opf\)/);
  } finally {
    cleanup();
  }
});

test('publishedRange: what pnpm pack writes for a workspace specifier', () => {
  assert.equal(publishedRange('workspace:^', '0.26.8'), '^0.26.8');
  assert.equal(publishedRange('workspace:~', '0.26.8'), '~0.26.8');
  assert.equal(publishedRange('workspace:*', '0.26.8'), '0.26.8');
  assert.equal(publishedRange('workspace:^0.26.0', '0.26.8'), '^0.26.0');
  assert.equal(publishedRange('^0.25.1', '0.26.8'), '^0.25.1');
  assert.equal(satisfies('0.26.8', publishedRange('workspace:^', '0.26.8')), true);
});

test('satisfies: caret, tilde, exact, comparators, x-ranges, hyphen and ||', () => {
  assert.equal(satisfies('0.13.1', '^0.13.1'), true);
  assert.equal(satisfies('0.13.9', '^0.13.1'), true);
  assert.equal(satisfies('0.13.0', '^0.13.1'), false);
  assert.equal(satisfies('0.14.0', '^0.13.1'), false);
  assert.equal(satisfies('0.0.3', '^0.0.3'), true);
  assert.equal(satisfies('0.0.4', '^0.0.3'), false);
  assert.equal(satisfies('1.9.0', '^1.2.3'), true);
  assert.equal(satisfies('2.0.0', '^1.2.3'), false);
  assert.equal(satisfies('0.13.5', '~0.13.1'), true);
  assert.equal(satisfies('0.14.0', '~0.13.1'), false);
  assert.equal(satisfies('0.14.0', '0.14.0'), true);
  assert.equal(satisfies('0.14.1', '0.14.0'), false);
  assert.equal(satisfies('0.14.2', '0.14'), true);
  assert.equal(satisfies('0.15.0', '0.14.x'), false);
  assert.equal(satisfies('3.0.0', '*'), true);
  assert.equal(satisfies('0.14.0', '>=0.13.0 <0.15.0'), true);
  assert.equal(satisfies('0.15.0', '>=0.13.0 <0.15.0'), false);
  assert.equal(satisfies('0.14.0', '>= 0.14.0'), true);
  assert.equal(satisfies('0.14.0', '>0.14.0'), false);
  assert.equal(satisfies('0.14.0', '<=0.14.0'), true);
  assert.equal(satisfies('0.13.5', '0.13.0 - 0.13.9'), true);
  assert.equal(satisfies('0.14.0', '0.13.0 - 0.13.9'), false);
  assert.equal(satisfies('0.14.0', '^0.13.1 || ^0.14.0'), true);
  assert.equal(satisfies('0.14.0-dev.0', '^0.14.0'), false);
  assert.throws(() => satisfies('0.14.0', 'latest'), /Unsupported version or range/);
});

test('run starts pnpm and npm by their bare names on every platform', () => {
  // On Windows both are .cmd files; `release.mjs prepare` spawned pnpm.cmd without a shell and failed with EINVAL.
  for (const command of ['pnpm', 'npm']) {
    const result = run(command, ['--version']);
    assert.equal(result.status, 0, `${command}: ${result.stderr}`);
    assert.match(result.stdout.trim(), /^\d+\.\d+\.\d+/);
  }
});

// RR-107: fake GitHub release assets, real local checksums. No network or GitHub mutation is performed by these tests.
function bundleFixture(t, remote = {}, local = 'new checked bundle') {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'release-mcpb-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const version = '0.34.0';
  const names = bundleNames(version);
  writeFileSync(path.join(directory, names.bundle), local);
  writeChecksum(version, directory);
  const commands = [];
  const uploaded = new Map();
  const gh = (args) => {
    commands.push(args);
    if (args[1] === 'view') return JSON.stringify({assets: Object.keys(remote).map(name => ({name}))});
    if (args[1] === 'download') {
      const name = args[args.indexOf('--pattern') + 1];
      writeFileSync(path.join(args[args.indexOf('--dir') + 1], name), remote[name]);
    } else if (args[1] === 'upload') {
      for (const file of args.slice(3)) uploaded.set(path.basename(file), readFileSync(file, 'utf8'));
    } else assert.fail(`Unexpected gh operation: ${args.join(' ')}`);
    return '';
  };
  return {directory, version, names, commands, uploaded, deps: {gh, log() {}}};
}
const bundleSum = (bytes, name) => `${createHash('sha256').update(bytes).digest('hex')}  ${name}\n`;

test('MCP bundle release assets have exact versioned names and standard SHA-256 files', t => {
  assert.deepEqual(bundleNames('0.34.0-rc.1'), {bundle: 'opf-0.34.0-rc.1.mcpb', checksum: 'opf-0.34.0-rc.1.mcpb.sha256'});
  for (const invalid of ['latest', '../0.34.0', '0.34.0/elsewhere', undefined]) assert.throws(() => bundleNames(invalid), /exact release version/);
  const f = bundleFixture(t);
  assert.equal(readFileSync(path.join(f.directory, f.names.checksum), 'utf8'), bundleSum('new checked bundle', f.names.bundle));
});

test('MCP bundle attachment uploads both missing files and never edits notes or clobbers assets', t => {
  const f = bundleFixture(t);
  assert.deepEqual(attachBundle(f.version, f.directory, f.deps), Object.values(f.names));
  assert.equal(f.uploaded.get(f.names.bundle), 'new checked bundle');
  assert.equal(f.uploaded.get(f.names.checksum), bundleSum('new checked bundle', f.names.bundle));
  assert.equal(f.commands.filter(args => args[1] === 'upload').length, 1);
  assert.ok(f.commands.every(args => !args.includes('--clobber') && !['edit','create','delete'].includes(args[1])));
});

test('MCP bundle attachment preserves and verifies an existing pair even when the rebuild bytes differ', t => {
  const names = bundleNames('0.34.0');
  const f = bundleFixture(t, {[names.bundle]: 'original zip bytes', [names.checksum]: bundleSum('original zip bytes', names.bundle)});
  assert.deepEqual(attachBundle(f.version, f.directory, f.deps), []);
  assert.equal(f.uploaded.size, 0);
  assert.equal(f.commands.filter(args => args[1] === 'download').length, 2);
});

test('MCP bundle partial retry hashes the existing bundle when only its checksum is missing', t => {
  const names = bundleNames('0.34.0');
  const f = bundleFixture(t, {[names.bundle]: 'original uploaded zip'});
  assert.deepEqual(attachBundle(f.version, f.directory, f.deps), [names.checksum]);
  assert.deepEqual([...f.uploaded], [[names.checksum, bundleSum('original uploaded zip', names.bundle)]]);
});

test('MCP bundle partial retry adds a missing bundle only when the existing checksum matches it', t => {
  const names = bundleNames('0.34.0');
  const f = bundleFixture(t, {[names.checksum]: bundleSum('new checked bundle', names.bundle)});
  assert.deepEqual(attachBundle(f.version, f.directory, f.deps), [names.bundle]);
  assert.deepEqual([...f.uploaded], [[names.bundle, 'new checked bundle']]);
});

test('MCP bundle retry refuses remote checksum mismatches without overwriting anything', t => {
  const names = bundleNames('0.34.0');
  for (const remote of [
    {[names.checksum]: bundleSum('different bytes', names.bundle)},
    {[names.bundle]: 'original bytes', [names.checksum]: bundleSum('different bytes', names.bundle)},
  ]) {
    const f = bundleFixture(t, remote);
    assert.throws(() => attachBundle(f.version, f.directory, f.deps), /inconsistent|does not describe/);
    assert.equal(f.uploaded.size, 0);
  }
});

test('MCP bundle attachment checks artifact integrity before any GitHub request', t => {
  const f = bundleFixture(t);
  writeFileSync(path.join(f.directory, f.names.bundle), 'tampered after checksum');
  assert.throws(() => attachBundle(f.version, f.directory, f.deps), /SHA-256 does not match/);
  assert.equal(f.commands.length, 0);
});

// RR-107: release.yml judges the finished publish run by its jobs: the publication decides, missing bundle assets only warn.
test('the publish run is judged by its publication jobs; a red MCP bundle job is "assets missing", not a failed release', async (t) => {
  const { ASSET_JOBS, PUBLICATION_JOBS, judgePublishRun, main } = await import('./release-publish-run.mjs');
  const jobs = (overrides = {}) => [...PUBLICATION_JOBS, ...ASSET_JOBS, 'report'].map((name) => ({ name, conclusion: overrides[name] ?? 'success' }));
  assert.deepEqual(judgePublishRun(jobs()), { published: true, failed: [], assetsMissing: [] });
  assert.deepEqual(judgePublishRun(jobs({ 'attach the MCP bundle': 'failure' })), { published: true, failed: [], assetsMissing: [{ name: 'attach the MCP bundle', conclusion: 'failure' }] });
  assert.deepEqual(judgePublishRun(jobs({ 'MCP bundle': 'failure', 'attach the MCP bundle': 'skipped' })).assetsMissing.map(({ name }) => name), ASSET_JOBS);
  assert.equal(judgePublishRun(jobs({ report: 'failure' })).published, true, 'the reporter does not decide the release');
  for (const name of PUBLICATION_JOBS) {
    for (const conclusion of ['failure', 'cancelled', 'skipped', '']) {
      const result = judgePublishRun(jobs({ [name]: conclusion }));
      assert.equal(result.published, false, `${name} ${conclusion || 'still running'}`);
      assert.deepEqual(result.failed.map((entry) => entry.name), [name]);
    }
  }
  assert.deepEqual(judgePublishRun(jobs().filter(({ name }) => name !== 'verify the registry')).failed, [{ name: 'verify the registry', conclusion: 'missing' }], 'a job that is not in the run is not green');
  assert.equal(judgePublishRun([]).published, false);

  const directory = mkdtempSync(path.join(os.tmpdir(), 'release-publish-run-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'jobs.json');
  const env = { GITHUB_OUTPUT: path.join(directory, 'output'), GITHUB_STEP_SUMMARY: path.join(directory, 'summary') };
  writeFileSync(file, JSON.stringify({ jobs: jobs({ 'MCP bundle': 'failure', 'attach the MCP bundle': 'skipped' }) }));
  const lines = [];
  assert.equal(main([file], env, (line) => lines.push(line)).published, true);
  assert.match(lines.join('\n'), /::warning title=Release assets missing::.*MCP bundle \(failure\)/u);
  assert.equal(readFileSync(env.GITHUB_OUTPUT, 'utf8'), 'assets=missing\n');
  assert.doesNotMatch(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /::/u);
  writeFileSync(file, JSON.stringify({ jobs: jobs({ publish: 'failure' }) }));
  assert.equal(main([file], {}, () => {}).published, false);
  assert.throws(() => main([], {}, () => {}), /usage/u);
});
