// MR-40: the shape of the release workflows (release.yml, npm-publish.yml) against the plan (docs/programs/monorepo/README.md,
// section 5, D6, D7, D16, D17, D19) and against scripts/release.mjs, whose commands they call. Text-level on purpose, like
// ci-workflows.test.mjs: the repository has no YAML parser dependency, and actionlint covers the syntax.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { NAMES, PACKAGES } from './release.mjs';
import { PUBLISH_WORKFLOW } from './release-registry.mjs';
import { PUBLISHED } from './workspace-packages.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const publish = read('.github/workflows/npm-publish.yml');
const release = read('.github/workflows/release.yml');
const nightly = read('.github/workflows/nightly.yml');
const releaseScript = read('scripts/release.mjs');

/** [{ id, text }] for the two-space indented keys under `jobs:`. */
function jobsOf(text) {
  const jobs = [];
  for (const line of text.slice(text.indexOf('\njobs:\n') + 6).split('\n')) {
    if (/^\s*#/u.test(line)) continue;
    const start = /^ {2}([A-Za-z0-9_-]+):\s*$/u.exec(line);
    if (start) jobs.push({ id: start[1], text: '' });
    else if (jobs.length) jobs.at(-1).text += `${line}\n`;
  }
  return jobs;
}
const job = (text, id) => {
  const found = jobsOf(text).find((entry) => entry.id === id);
  assert.ok(found, `job ${id}`);
  return found;
};
const triggersOf = (text) => text.slice(text.indexOf('\non:'), text.indexOf('\npermissions:'));
const needsOf = (entry) => {
  const match = /^ {4}needs:\s*(\[[^\]]*\]|[A-Za-z0-9_-]+)\s*$/mu.exec(entry.text);
  return match ? match[1].replace(/[[\]]/gu, '').split(',').map((name) => name.trim()).filter(Boolean) : [];
};
const jobsWith = (text, pattern) => jobsOf(text).filter((entry) => pattern.test(entry.text)).map((entry) => entry.id);

test('the published packages: the script and the workspace agree, and the publisher workflow the verifier expects exists', () => {
  assert.deepEqual([...NAMES].sort(), PUBLISHED.map(({ name }) => name).sort());
  assert.deepEqual(PACKAGES.map(({ dir }) => dir).sort(), PUBLISHED.map(({ dir }) => dir).sort());
  assert.equal(PUBLISH_WORKFLOW, '.github/workflows/npm-publish.yml');
  assert.ok(existsSync(path.join(root, PUBLISH_WORKFLOW)));
});

test('npm-publish.yml: a v* tag, or a dispatch; never a pull request, a branch push or a reusable call (npm checks the calling workflow)', () => {
  const triggers = triggersOf(publish);
  assert.match(triggers, /^ {2}push:\n {4}tags: \['v\*'\]/mu);
  assert.match(triggers, /^ {2}workflow_dispatch:/mu);
  assert.doesNotMatch(triggers, /workflow_call|pull_request|branches:/u);
  assert.match(triggers, /dry-run:\n {8}description: [^\n]*\n {8}type: boolean\n {8}default: true/u, 'a dispatch rehearses unless told otherwise');
  assert.match(publish, /group: publish\n {2}cancel-in-progress: false/u);
  assert.match(publish, /^permissions:\n {2}contents: read$/mu);
});

test('npm-publish.yml: id-token is held by publish alone, contents: write by the two jobs that write the GitHub release, issues: write by report alone; no secret, no environment', () => {
  assert.deepEqual(jobsWith(publish, /id-token: write/u), ['publish']);
  assert.deepEqual(jobsWith(publish, /contents: write/u), ['release', 'assets']);
  assert.deepEqual(jobsWith(publish, /issues: write/u), ['report']);
  assert.doesNotMatch(publish, /secrets\.|create-github-app-token|NPM_TOKEN|NODE_AUTH_TOKEN/u);
  assert.doesNotMatch(publish, /^\s+environment:/mu, 'D7: no GitHub environment');
});

test('npm-publish.yml: the pipeline is plan, build, publish, verify, release; the MCP bundle is off that path; every real-only job is skipped in a dry run', () => {
  assert.deepEqual(jobsOf(publish).map((entry) => entry.id), ['plan', 'build', 'mcpb', 'publish', 'verify', 'release', 'assets', 'report']);
  assert.deepEqual(needsOf(job(publish, 'build')), ['plan']);
  assert.deepEqual(needsOf(job(publish, 'mcpb')), ['plan']);
  assert.deepEqual(needsOf(job(publish, 'publish')), ['plan', 'build']);
  assert.deepEqual(needsOf(job(publish, 'verify')), ['plan', 'publish']);
  assert.deepEqual(needsOf(job(publish, 'release')), ['plan', 'verify']);
  assert.deepEqual(needsOf(job(publish, 'assets')), ['plan', 'mcpb', 'release']);
  // RR-107: nothing on the publication path waits for, or can be failed by, the bundle.
  for (const id of ['build', 'publish', 'verify', 'release']) assert.ok(!needsOf(job(publish, id)).some((name) => ['mcpb', 'assets'].includes(name)), id);
  for (const id of ['verify', 'release', 'assets']) assert.match(job(publish, id).text, /if: \$\{\{ needs\.plan\.outputs\.dry-run != 'true' \}\}/u, id);
  assert.doesNotMatch(job(publish, 'assets').text, /always\(\)|continue-on-error/u, 'assets runs only after a green bundle and a green release');
  assert.doesNotMatch(publish, /continue-on-error/u);
  const report = job(publish, 'report').text;
  assert.deepEqual(needsOf(job(publish, 'report')), ['plan', 'build', 'mcpb', 'publish', 'verify', 'release', 'assets']);
  assert.match(report, /if: \$\{\{ always\(\) && needs\.plan\.outputs\.dry-run != 'true' \}\}/u);
  assert.match(report, /--label release-failed --title "\$TITLE" --ignore mcpb,assets\n/u, 'a missing asset is not a failed release');
  assert.match(report, /--label release-assets-missing --title "\$TITLE" --ignore plan,build,publish,verify,release\n/u, 'missing assets have their own issue');
});

test('npm-publish.yml: a real publish needs a tag on main; only a dry run takes a version from the dispatch', () => {
  const plan = job(publish, 'plan').text;
  assert.match(plan, /\[ "\$REF_TYPE" = tag \] \|\| fail/u);
  assert.match(plan, /git merge-base --is-ancestor "\$GITHUB_SHA" origin\/main/u);
  assert.match(plan, /fetch-depth: 0/u);
  assert.match(plan, /version="\$\{REF_NAME#v\}"/u);
});

test('npm-publish.yml: build packs the six and stamps gitHead with this commit, smokes the tarballs and uploads them', () => {
  const build = job(publish, 'build').text;
  assert.match(build, /uses: \.\/\.github\/actions\/setup-workspace/u);
  assert.match(build, /if: \$\{\{ needs\.plan\.outputs\.dry-run == 'true' \}\}\n(?: {8}env:\n {10}VERSION: [^\n]*\n)? {8}run: node scripts\/release\.mjs prepare "\$VERSION" --no-stability --no-lockfile/u, 'only a rehearsal prepares in the runner');
  assert.ok(build.indexOf('run: pnpm build') < build.indexOf('release.mjs pack'));
  assert.match(build, /release\.mjs pack "\$VERSION" --commit "\$GITHUB_SHA" --out "\$RUNNER_TEMP\/tarballs"/u);
  assert.ok(build.indexOf('release.mjs pack') < build.indexOf('release.mjs smoke'));
  assert.match(build, /upload-artifact@[0-9a-f]{40}[^\n]*\n {8}with:\n {10}name: tarballs/u);
});

test('npm-publish.yml: publish installs and builds nothing, uses npm 11.16.0 on Node 24, publishes the artifact with an explicit tag, and refuses any other top-level workflow', () => {
  const entry = job(publish, 'publish').text;
  assert.doesNotMatch(entry, /pnpm |npm ci|npm install(?! -g npm@11\.16\.0)/u, 'the published bytes are the tarballs of build');
  assert.match(entry, /node-version: 24/u);
  assert.match(entry, /registry-url: https:\/\/registry\.npmjs\.org/u);
  assert.match(entry, /npm install -g npm@11\.16\.0/u);
  assert.match(entry, /download-artifact@[0-9a-f]{40}[^\n]*\n {8}with:\n {10}name: tarballs/u);
  assert.match(entry, /release\.mjs publish "\$VERSION" --dir "\$RUNNER_TEMP\/tarballs" --tag "\$DIST_TAG"\n/u, 'every package gets an explicit --tag (D16)');
  assert.match(entry, /release\.mjs publish "\$VERSION" --dir "\$RUNNER_TEMP\/tarballs" --tag "\$DIST_TAG" --dry-run/u);
  assert.match(entry, /\*\/\.github\/workflows\/npm-publish\.yml@refs\/tags\/v\*\) ;;/u);
  assert.doesNotMatch(entry, /--provenance/u, 'provenance is added by release.mjs for a real publish and omitted for a dry run');
  assert.match(releaseScript, /dryRun \? \['--dry-run'\] : \['--provenance'\]/u);
});

test('npm-publish.yml: verify checks the registry against this commit and waits only for propagation; release creates the GitHub release once', () => {
  const verify = job(publish, 'verify').text;
  assert.match(verify, /release\.mjs verify "\$VERSION" --tag "\$DIST_TAG" --commit "\$GITHUB_SHA" --wait 10/u);
  // The registry lags the upload (v0.26.9: core ~20 min after npm exited 0): the wait is a verify step with a 60 minute budget,
  // before the checks, and the publish job neither waits nor fails for it.
  assert.match(verify, /release\.mjs await-registry "\$VERSION" --wait 60 /u);
  assert.ok(verify.indexOf('release.mjs await-registry') < verify.indexOf('release.mjs verify'), 'the registry wait comes first');
  const budget = Number(/await-registry[^\n]*--wait (\d+)/u.exec(verify)[1]);
  assert.ok(Number(/^ {4}timeout-minutes: (\d+)/mu.exec(verify)[1]) >= budget + 40, 'the job timeout covers the registry wait plus the checks');
  assert.ok(Number(/^ {8}timeout-minutes: (\d+)/mu.exec(verify)[1]) > budget, 'the wait step outlives its own budget');
  assert.doesNotMatch(job(publish, 'publish').text, /--wait/u, 'publish does not wait for registry visibility');
  assert.match(releaseScript, /export const REGISTRY_WAIT_MINUTES = 60;/u);
  assert.ok(Number(/^ {4}timeout-minutes: (\d+)/mu.exec(job(release, 'watch').text)[1]) >= 30 + 30 + Number(/^ {4}timeout-minutes: (\d+)/mu.exec(verify)[1]), 'release.yml follows the publish run for at least build + publish + verify');
  assert.match(verify, /release\.mjs smoke "\$VERSION" --registry/u);
  const entry = job(publish, 'release').text;
  assert.match(entry, /gh release view "\$TAG"/u);
  assert.match(entry, /--verify-tag/u);
  assert.match(entry, /--prerelease/u);
  assert.match(entry, /release\.mjs notes "\$VERSION"/u);
});

test('npm-publish.yml: builds and checks a full MCP bundle in its own job, retains exactly its versioned assets, and attaches them after the GitHub release exists', () => {
  const build = job(publish, 'build').text;
  const bundle = job(publish, 'mcpb').text;
  const releaseJob = job(publish, 'release').text;
  const assets = job(publish, 'assets').text;
  // RR-107: the bundle's unlocked npm install never runs in the runner that packs the published tarballs.
  assert.doesNotMatch(build, /mcpb/u, 'build and pack does not build the bundle');
  assert.match(bundle, /uses: \.\/\.github\/actions\/setup-workspace/u);
  assert.match(bundle, /persist-credentials: false/u);
  assert.doesNotMatch(bundle, /permissions:|id-token|contents: write|GH_TOKEN/u, 'the bundle job holds no write permission and no token');
  assert.match(bundle, /if: \$\{\{ needs\.plan\.outputs\.dry-run == 'true' \}\}\n(?: {8}env:\n {10}VERSION: [^\n]*\n)? {8}run: node scripts\/release\.mjs prepare "\$VERSION" --no-stability --no-lockfile/u, 'a rehearsal bundles the scratch version');
  assert.ok(bundle.indexOf('run: pnpm build') < bundle.indexOf('run build:mcpb --check'));
  assert.match(bundle, /pnpm --filter @openpresentation\/mcp run build:mcpb --check/u);
  assert.doesNotMatch(bundle, /--no-script-fonts/u, 'the public bundle carries all pinned script fonts');
  assert.match(bundle, /release-mcpb\.mjs checksum "\$VERSION" --dir packages\/mcp\/artifacts/u);
  assert.match(bundle, /name: mcpb\n {10}path: \|\n {12}packages\/mcp\/artifacts\/opf-\$\{\{ needs\.plan\.outputs\.version \}\}\.mcpb\n {12}packages\/mcp\/artifacts\/opf-\$\{\{ needs\.plan\.outputs\.version \}\}\.mcpb\.sha256/u);
  assert.match(read('packages/mcp/scripts/build-mcpb.mjs'), /run\("npm", \["install", [^\n]*"--ignore-scripts"/u, 'no dependency lifecycle script runs in the bundle install');
  // The GitHub release (notes) is created exactly as before the bundle existed; it downloads nothing.
  assert.doesNotMatch(releaseJob, /mcpb|download-artifact/u);
  assert.match(releaseJob, /preserving its notes\."\n {12}exit 0\n/u);
  assert.match(assets, /name: mcpb\n {10}path: \$\{\{ runner\.temp \}\}\/mcpb/u);
  assert.match(assets, /release-mcpb\.mjs attach "\$VERSION" --dir "\$RUNNER_TEMP\/mcpb"/u);
  assert.doesNotMatch(assets, /exit 0|release edit|release create|--clobber/u, 'existing notes survive and a retry still repairs missing assets');
});

test('release.yml judges the publish run by the job names npm-publish.yml really has', async () => {
  const { ASSET_JOBS, PUBLICATION_JOBS } = await import('./release-publish-run.mjs');
  const names = new Map(jobsOf(publish).map((entry) => [entry.id, /^ {4}name: ([^\n]+)$/mu.exec(entry.text)?.[1]]));
  assert.deepEqual(PUBLICATION_JOBS, ['plan', 'build', 'publish', 'verify', 'release'].map((id) => names.get(id)));
  assert.deepEqual(ASSET_JOBS, ['mcpb', 'assets'].map((id) => names.get(id)));
});

test('every action is pinned to a full commit SHA', () => {
  for (const [name, text] of [['npm-publish.yml', publish], ['release.yml', release]]) {
    for (const [, spec] of text.matchAll(/^\s+(?:- )?uses: (\S+)/gmu)) {
      if (spec.startsWith('./')) continue;
      assert.match(spec, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/u, `${name}: ${spec}`);
    }
  }
});

test('release.yml: dispatch with a version and a dry run that defaults to true; no push, no schedule', () => {
  const triggers = triggersOf(release);
  assert.match(triggers, /^ {2}workflow_dispatch:/mu);
  assert.doesNotMatch(triggers, /push:|schedule:|pull_request/u);
  assert.match(triggers, /version:\n {8}description: [^\n]*\n {8}required: true/u);
  assert.match(triggers, /dry-run:\n {8}description: [^\n]*\n {8}type: boolean\n {8}default: true/u);
  assert.match(release, /group: release\n {2}cancel-in-progress: false/u);
  assert.deepEqual(jobsOf(release).map((entry) => entry.id), ['plan', 'gate', 'prepare', 'commit', 'watch', 'sites', 'plugin', 'rehearse']);
});

test('release.yml: the pre-release gate is nightly.yml called with no issue reporting, and the caller grants what nightly asks for', () => {
  const gate = job(release, 'gate').text;
  assert.match(gate, /uses: \.\/\.github\/workflows\/nightly\.yml\n {4}with:\n {6}report: false\n {6}libreoffice: false\n/u, 'the gate skips the report-only LibreOffice leg');
  assert.match(triggersOf(nightly), /^ {2}workflow_call:/mu);
  assert.match(gate, /contents: read\n {6}issues: write/u);
  assert.deepEqual(jobsWith(nightly, /issues: write/u), ['report']);
  assert.match(job(release, 'gate').text, /if: \$\{\{ inputs\.skip-gate != true && needs\.plan\.outputs\.gate-run == '' \}\}/u, 'one gate per commit');
  assert.match(job(release, 'plan').text, /if: \$\{\{ inputs\.fresh-gate != true && inputs\.skip-gate != true \}\}\n[\s\S]*run: node scripts\/release-gate\.mjs --repo "\$GITHUB_REPOSITORY" --sha "\$GITHUB_SHA"/u);
  assert.match(job(release, 'plan').text, /actions: read/u);
  assert.match(job(release, 'plan').text, /\[ "\$SKIP_GATE" != true \] \|\| fail/u, 'a real release never skips the gate');
});

test('release.yml: plan demands main and a green verify for a real release; prepare refuses early and uploads a patch', () => {
  const plan = job(release, 'plan').text;
  assert.match(plan, /\[ "\$REF" = refs\/heads\/main \] \|\| fail/u);
  assert.match(plan, /check_name=verify/u);
  assert.match(plan, /checks: read/u);
  const prepare = job(release, 'prepare').text;
  assert.deepEqual(needsOf(job(release, 'prepare')), ['plan']);
  assert.match(prepare, /run: pnpm build\n/u);
  assert.match(prepare, /git diff --exit-code/u);
  assert.match(prepare, /release\.mjs prepare "\$VERSION" --github-output "\$GITHUB_OUTPUT"/u);
  assert.doesNotMatch(prepare, /--no-stability/u, 'the real prepare applies the stability gate');
  assert.match(prepare, /scripts\/check-versions\.mjs/u);
  assert.match(prepare, /name: release-patch/u);
  assert.doesNotMatch(prepare, /git push|git commit|create-github-app-token/u, 'prepare holds no token and pushes nothing');
});

test('release.yml: only the commit job holds the App token; it waits for the gate and the patch, commits the tested head to main and pushes the tag with the token', () => {
  assert.deepEqual(jobsWith(release, /create-github-app-token/u), ['commit']);
  // `sites` and `plugin` pass the key to bump-sites.yml and sync-plugin.yml, reusable workflows that mint their own tokens; nothing
  // else sees it.
  assert.deepEqual(jobsWith(release, /ECOSYSTEM_APP_PRIVATE_KEY/u), ['commit', 'sites', 'plugin']);
  const commit = job(release, 'commit');
  assert.deepEqual(needsOf(commit), ['plan', 'prepare', 'gate']);
  // A skipped gate skips every job below it unless the condition says otherwise, so each one spells out what it needs.
  assert.match(commit.text, /if: \$\{\{ !cancelled\(\) && needs\.plan\.result == 'success' && needs\.plan\.outputs\.dry-run != 'true' && needs\.prepare\.result == 'success' && \(needs\.gate\.result == 'success' \|\| \(needs\.gate\.result == 'skipped' && needs\.plan\.outputs\.gate-run != ''\)\) \}\}/u);
  assert.match(job(release, 'watch').text, /if: \$\{\{ !cancelled\(\) && needs\.commit\.result == 'success' && needs\.plan\.outputs\.dry-run != 'true' \}\}/u);
  assert.match(commit.text, /app-id: \$\{\{ vars\.ECOSYSTEM_APP_ID \}\}/u);
  assert.match(commit.text, /repositories: opf\n {10}permission-contents: write/u);
  assert.match(commit.text, /token: \$\{\{ steps\.app\.outputs\.token \}\}/u);
  assert.match(commit.text, /\[ "\$\(git rev-parse HEAD\)" = "\$TESTED" \] \|\| fail/u, 'main moving during the run stops the release');
  assert.match(commit.text, /git ls-remote --exit-code --tags origin/u, 'a tag is never reused');
  assert.match(commit.text, /git apply --index/u);
  assert.match(commit.text, /git push origin HEAD:main\n[^\n]*git tag "\$TAG"\n[^\n]*git push origin "\$TAG"/u, 'the commit lands before the tag');
  assert.doesNotMatch(release, /gh pr merge|--force|push -f/u);
});

test('release.yml: a real run follows the publish run on the tag; a dry run dispatches npm-publish.yml with dry-run=true and follows it', () => {
  const watch = job(release, 'watch').text;
  assert.match(watch, /--workflow npm-publish\.yml --event push --branch "\$TAG"/u);
  assert.match(watch, /gh run watch "\$id" --repo "\$REPOSITORY" --interval 30\n/u, 'a polite interval: the quota is shared');
  // RR-107: the run is judged by its publication jobs, so missing MCP bundle assets warn and do not stop the site bumps.
  assert.match(watch, /gh run view "\$id" --repo "\$REPOSITORY" --json jobs > "\$RUNNER_TEMP\/publish-jobs\.json"\n {10}node scripts\/release-publish-run\.mjs "\$RUNNER_TEMP\/publish-jobs\.json"/u);
  assert.match(watch, /persist-credentials: false/u);
  assert.doesNotMatch(watch, /continue-on-error|\|\| true/u);
  assert.match(watch, /actions: read/u);
  const rehearse = job(release, 'rehearse').text;
  assert.match(rehearse, /gh workflow run npm-publish\.yml --repo "\$REPOSITORY" --ref "\$REF" -f dry-run=true/u);
  assert.match(rehearse, /needs\.plan\.outputs\.dry-run == 'true'/u);
  assert.match(rehearse, /actions: write/u);
  assert.deepEqual(jobsWith(release, /actions: write/u), ['rehearse']);
});

test('release.yml: the sites are bumped only after the whole publish run succeeded, for a real stable release, and never fail the release', () => {
  const sites = job(release, 'sites');
  assert.deepEqual(needsOf(sites), ['plan', 'prepare', 'watch']);
  assert.match(sites.text, /if: \$\{\{ !cancelled\(\) && needs\.watch\.result == 'success' && needs\.plan\.outputs\.dry-run != 'true' && !contains\(needs\.prepare\.outputs\.version, '-'\) \}\}/u, 'a dry run and a prerelease bump nothing');
  assert.match(sites.text, /uses: \.\/\.github\/workflows\/bump-sites\.yml/u);
  assert.match(sites.text, /contents: read\n {6}issues: write/u, 'the caller grants what the failure reporter asks for');
  assert.match(sites.text, /ECOSYSTEM_APP_PRIVATE_KEY: \$\{\{ secrets\.ECOSYSTEM_APP_PRIVATE_KEY \}\}/u);
  assert.doesNotMatch(release, /gh pr merge/u);
});

test('release.yml: the plugin repository is synced from the tag after the publication, for a real stable release, and never fails the release', () => {
  const plugin = job(release, 'plugin');
  assert.deepEqual(needsOf(plugin), ['plan', 'prepare', 'watch']);
  assert.match(plugin.text, /if: \$\{\{ !cancelled\(\) && needs\.watch\.result == 'success' && needs\.plan\.outputs\.dry-run != 'true' && !contains\(needs\.prepare\.outputs\.version, '-'\) \}\}/u);
  assert.match(plugin.text, /uses: \.\/\.github\/workflows\/sync-plugin\.yml/u);
  assert.match(plugin.text, /ref: \$\{\{ needs\.prepare\.outputs\.tag \}\}/u);
  const sync = readFileSync(new URL('../.github/workflows/sync-plugin.yml', import.meta.url), 'utf8');
  assert.match(sync, /repositories: opf-plugin\n {10}permission-contents: write/u, 'the token reaches opf-plugin only');
  assert.match(sync, /continue-on-error: true/u, 'a failed copy never fails a release');
  assert.match(sync, /persist-credentials: false\n {10}sparse-checkout: plugins\/opf/u, 'the opf checkout keeps no credentials');
  assert.match(sync, /rsync -a --delete --exclude \.git --exclude CONTRIBUTING\.md \.\.\/opf\/plugins\/opf\/ \.\//u);
});

test('every release.mjs command the workflows call exists, and the workflows name no retired release machinery', () => {
  for (const text of [publish, release]) {
    for (const [, command] of text.matchAll(/scripts\/release\.mjs (\w[\w-]*)/gu)) assert.match(releaseScript, new RegExp(`command === '${command}'`, 'u'), `release.mjs has ${command}`);
    assert.doesNotMatch(text.replace(/^\s*#.*$/gmu, ''), /release-train|ci-evidence|release-plan\.json|candidate-gallery|cli-publish|publish-source/u);
  }
});

test('the first publish of the gallery below its own 5.0.0 is covered: the tag is explicit and the gate compares with the shared line', () => {
  assert.match(releaseScript, /'--tag', tag/u);
  assert.match(releaseScript, /name === GALLERY \? previous : latest\[name\]/u);
});

// Current runbook quantities describe the publisher roster, not the six authoring skills or historical format limits.
const countWords = new Map(
  [
    'zero',
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
    'ten',
    'eleven',
    'twelve',
  ].map((word, index) => [word, index]),
);
function releaseRosterErrors(text, count) {
  const errors = [];
  for (const match of text.matchAll(
    /\b(all|other)\s+(\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:published\s+)?(packages|manifests|uploads)\b/giu,
  )) {
    const actual = countWords.get(match[2].toLowerCase()) ?? Number(match[2]),
      expected = count - (match[1].toLowerCase() === 'other' ? 1 : 0);
    if (actual !== expected) errors.push({ claim: match[0], actual, expected });
  }
  for (const match of text.matchAll(
    /\bregistry\s+serves\s+all\s+(\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/giu,
  )) {
    const actual = countWords.get(match[1].toLowerCase()) ?? Number(match[1]);
    if (actual !== count)
      errors.push({ claim: match[0], actual, expected: count });
  }
  return errors;
}
const currentReleaseInstructions = [
  ['AGENTS.md', '## Releases'],
  ['packages/render/AGENTS.md', null],
  ['docs/release-process.md', null],
  ['packages/render/README.md', '## Release Lane'],
  ['packages/pptx/README.md', '## Release Lane'],
  ['packages/editor/README.md', '## Release Lane'],
];
for (const [file, heading] of currentReleaseInstructions)
  test(`current release instructions match publisher roster: ${file}`, () => {
    const text = read(file),
      start = heading ? text.indexOf(heading) : 0;
    assert.ok(start >= 0, `${file} release section exists`);
    const tail = text.slice(start),
      end = heading ? tail.indexOf('\n## ', heading.length) : -1,
      section = end < 0 ? tail : tail.slice(0, end);
    assert.deepEqual(
      releaseRosterErrors(section, NAMES.length),
      [],
      `${file} current package/manifests/registry quantities`,
    );
  });
test('current release roster enumeration includes every authoritative published npm name', () => {
  for (const [file, section] of [
    [
      'docs/release-process.md',
      read('docs/release-process.md').split('\n## Release:')[0],
    ],
    [
      'packages/render/README.md',
      read('packages/render/README.md')
        .split('## Release Lane')[1]
        .split('\n## ')[0],
    ],
  ]) {
    const named = [
      ...new Set(section.match(/@openpresentation\/[a-z-]+/gu)),
    ].sort();
    assert.deepEqual(
      named,
      [...NAMES].sort(),
      `${file} release roster names match the publisher`,
    );
  }
});
test('release quantity guard distinguishes the package roster, its other members and unrelated counts', () => {
  assert.deepEqual(
    releaseRosterErrors(
      `All ${NAMES.length} packages; other ${NAMES.length - 1} packages; all ${NAMES.length} manifests; registry serves all ${NAMES.length}`,
      NAMES.length,
    ),
    [],
  );
  assert.ok(
    releaseRosterErrors(`all ${NAMES.length - 1} uploads`, NAMES.length).length,
  );
  assert.ok(
    releaseRosterErrors(`other ${NAMES.length} packages`, NAMES.length).length,
  );
  assert.deepEqual(
    releaseRosterErrors(
      'all six skills; six historical WebP cases',
      NAMES.length,
    ),
    [],
  );
});
