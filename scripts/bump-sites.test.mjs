// MR-52: scripts/bump-site.mjs (what a site bump changes and how big it is) and the shape of bump-sites.yml and of the site-side
// workflows drafted in docs/programs/monorepo/site-workflows/ (README.md, section 6, decisions D17 and D19). The workflow checks are
// text-level on purpose, like release-workflows.test.mjs: the repository has no YAML parser dependency, and actionlint covers the syntax.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LABELS, NAMES, bumpBranches, bumpKind, changedPaths, largest, lockfileCommand, main, manifestsOf, missingFromRegistry, planBump, pullRequestBody, runSiteScript, siteScript, siteScriptCommand, specifierFor, writeBump } from './bump-site.mjs';
import { PUBLISHED } from './workspace-packages.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const bump = read('.github/workflows/bump-sites.yml');
const code = (text) => text.replace(/^\s*#.*$/gmu, '');
const siteDir = path.join(root, 'docs/programs/monorepo/site-workflows');

function site(files) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'bump-site-'));
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`);
  }
  return dir;
}

const manifest = {
  name: 'a-site',
  dependencies: { '@openpresentation/gallery': '^5.0.0', '@openpresentation/opf': '0.25.0', '@openpresentation/opf-render': '0.25.0', react: '19.0.0' },
  devDependencies: { '@openpresentation/cli': '0.25.0', '@openpresentation/opf-editor': '0.25.3', '@openpresentation/opf-pptx': '0.25.0', typescript: '7.0.0' },
};

test('the script knows the seven packages of the workspace and no others', () => {
  assert.deepEqual([...NAMES].sort(), PUBLISHED.map(({ name }) => name).sort());
});

test('bumpKind: patch is the same major and minor; a minor of 0.x, a new major and any move down are not', () => {
  assert.equal(bumpKind('0.26.0', '0.26.0'), 'none');
  assert.equal(bumpKind('0.26.0', '0.26.1'), 'patch');
  assert.equal(bumpKind('0.25.3', '0.26.0'), 'minor');
  assert.equal(bumpKind('0.26.4', '0.27.0'), 'minor');
  assert.equal(bumpKind('0.26.0', '1.0.0'), 'major');
  assert.equal(bumpKind('5.0.0', '0.26.0'), 'major', 'the gallery joins the shared line from 5.0.0');
  assert.equal(bumpKind('0.26.2', '0.26.1'), 'major', 'a downgrade is never a patch');
  assert.equal(largest(['patch', 'none', 'minor']), 'minor');
  assert.equal(largest([]), 'none');
  assert.deepEqual(LABELS, { patch: 'auto-merge', minor: 'needs-review', major: 'needs-review' });
});

test('specifierFor keeps the site\'s style and refuses a style it does not understand', () => {
  assert.equal(specifierFor('0.25.0', '0.26.1'), '0.26.1');
  assert.equal(specifierFor('^5.0.0', '0.26.1'), '^0.26.1');
  assert.equal(specifierFor('~0.25.0', '0.25.2'), '~0.25.2');
  for (const odd of ['>=0.25.0', 'latest', 'workspace:*', 'npm:@x/y@1.0.0', '0.25.x', '']) assert.equal(specifierFor(odd, '0.26.1'), null, odd);
});

test('planBump reads every declared package and no other dependency, and the kind is the largest bump', () => {
  const dir = site({ 'package.json': manifest });
  const plan = planBump(dir, '0.26.0');
  assert.deepEqual(plan.changes.map((change) => `${change.name} ${change.from} ${change.to}`).sort(), [
    '@openpresentation/cli 0.25.0 0.26.0',
    '@openpresentation/gallery ^5.0.0 ^0.26.0',
    '@openpresentation/opf 0.25.0 0.26.0',
    '@openpresentation/opf-editor 0.25.3 0.26.0',
    '@openpresentation/opf-pptx 0.25.0 0.26.0',
    '@openpresentation/opf-render 0.25.0 0.26.0',
  ]);
  assert.equal(plan.kind, 'major');
  const patch = planBump(site({ 'package.json': { dependencies: { '@openpresentation/opf': '0.26.0', '@openpresentation/gallery': '^0.26.0' }, devDependencies: { '@openpresentation/opf-editor': '0.26.0' } } }), '0.26.1');
  assert.equal(patch.kind, 'patch');
  assert.equal(LABELS[patch.kind], 'auto-merge');
  assert.equal(planBump(site({ 'package.json': { dependencies: { '@openpresentation/opf': '0.26.1' } } }), '0.26.1').kind, 'none', 'a site already at the version has nothing to do (idempotent)');
  assert.throws(() => planBump(dir, '0.26.0-rc.0'), /not X\.Y\.Z/u, 'a canary never bumps a site');
  assert.throws(() => planBump(dir, 'patch'), /not X\.Y\.Z/u);
});

test('planBump reaches workspace members and the pin mirror a site keeps, and reports what it cannot rewrite', () => {
  const dir = site({
    'package.json': { dependencies: { '@openpresentation/opf': '0.25.0' } },
    'pnpm-workspace.yaml': 'packages:\n  - "."\n  - "sdk/typescript"\n  - "tools/*"\n',
    'sdk/typescript/package.json': { devDependencies: { '@openpresentation/opf-render': '0.25.0' } },
    'opf-reference-layer-pins.json': { description: 'x', packages: { '@openpresentation/opf': '0.25.0', '@openpresentation/opf-pptx': null } },
  });
  assert.deepEqual(manifestsOf(dir), ['package.json', 'sdk/typescript/package.json']);
  const plan = planBump(dir, '0.25.1');
  assert.deepEqual(plan.files.sort(), ['opf-reference-layer-pins.json', 'package.json', 'sdk/typescript/package.json']);
  assert.equal(plan.kind, 'patch');
  const odd = planBump(site({ 'package.json': { dependencies: { '@openpresentation/opf': '>=0.25.0' } } }), '0.25.1');
  assert.equal(odd.unsupported.length, 1);
});

test('writeBump edits only the specifiers and keeps the file\'s formatting', () => {
  const text = `{\n  "name": "a-site",\n\t"dependencies": {\n    "@openpresentation/opf": "0.25.0",\n    "@openpresentation/opf-render": "0.25.0",\n    "@openpresentation/gallery": "^5.0.0"\n  }\n}\n`;
  const dir = site({ 'package.json': text });
  writeBump(dir, planBump(dir, '0.26.0'));
  assert.equal(readFileSync(path.join(dir, 'package.json'), 'utf8'), text.replace('"0.25.0"', '"0.26.0"').replace('"0.25.0"', '"0.26.0"').replace('^5.0.0', '^0.26.0'));
});

test('the lockfile refresh follows the lockfile the site has and never installs or runs scripts', () => {
  assert.deepEqual(lockfileCommand(site({ 'package.json': {}, 'pnpm-lock.yaml': '' })), ['pnpm', ['install', '--lockfile-only', '--ignore-scripts']]);
  assert.deepEqual(lockfileCommand(site({ 'package.json': {}, 'package-lock.json': '{}' })), ['npm', ['install', '--package-lock-only', '--ignore-scripts']]);
  assert.throws(() => lockfileCommand(site({ 'package.json': {}, 'yarn.lock': '' })), /no pnpm-lock\.yaml/u);
});

test('main: bump writes the pins, reports the label for the workflow and the body for the pull request; published waits only a bounded time', async () => {
  const dir = site({ 'package.json': manifest });
  const output = path.join(dir, 'gh-output');
  const bodyFile = path.join(dir, 'body.md');
  const lines = [];
  const result = await main(['bump', '--site', dir, '--version', '0.26.0', '--write', '--github-output', output, '--body-file', bodyFile], { log: (line) => lines.push(line) });
  assert.equal(result.label, 'needs-review');
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')).dependencies['@openpresentation/opf'], '0.26.0');
  assert.match(readFileSync(output, 'utf8'), /^changed=true\nkind=major\nlabel=needs-review\nneeds_review=false\n$/u);
  assert.match(readFileSync(bodyFile, 'utf8'), /\*\*v0\.26\.0\*\*[\s\S]*not merged automatically/u);
  assert.match(pullRequestBody(planBump(site({ 'package.json': { dependencies: { '@openpresentation/opf': '0.26.0' } } }), '0.26.1')), /patch\*\* bump \(label `auto-merge`\)[^\n]*Native Preview have passed on this exact head/u);
  await assert.rejects(main(['bump', '--site', dir, '--version', '0.26.0', '--write', '--bogus']), /unknown option/u);

  const status = (found) => ({ status: found ? 0 : 1, stdout: found ? JSON.stringify(found) : '' });
  assert.deepEqual(missingFromRegistry('0.26.0', () => status('0.26.0')), []);
  assert.deepEqual(missingFromRegistry('0.26.0', (_c, args) => status(args[1].startsWith('@openpresentation/gallery') ? null : '0.26.0')), ['@openpresentation/gallery']);
  await assert.rejects(main(['published', '0.26.0'], { exec: () => status(null), log() {} }), /not on the registry at 0\.26\.0/u);
  await assert.doesNotReject(main(['published', '0.26.0'], { exec: () => status('0.26.0'), log() {} }));
});

test('bump-sites.yml: called after a release or dispatched by hand; the dispatch rehearses unless told otherwise; one leg per site', () => {
  const triggers = bump.slice(bump.indexOf('\non:'), bump.indexOf('\npermissions:'));
  assert.match(triggers, /^ {2}workflow_call:/mu);
  assert.match(triggers, /^ {2}workflow_dispatch:/mu);
  assert.doesNotMatch(triggers, /workflow_run|push:|schedule:|pull_request/u);
  assert.match(triggers, /secrets:\n {6}ECOSYSTEM_APP_PRIVATE_KEY:/u);
  assert.match(triggers, /workflow_dispatch:[\s\S]*dry-run:\n {8}description: [^\n]*\n {8}type: boolean\n {8}default: true/u);
  assert.match(triggers, /workflow_call:[\s\S]*dry-run:\n {8}description: [^\n]*\n {8}type: boolean\n {8}default: false/u);
  assert.match(bump, /^permissions:\n {2}contents: read$/mu);
  for (const [owner, repo, branch] of [['Data-Advantage', 'openpresentation-site', 'main'], ['Data-Advantage', 'pptx-gallery', 'main'], ['Data-Advantage', 'pptx-dev', 'master'], ['OpenPresentation', 'opf-gallery', 'main']]) {
    assert.ok(bump.includes(`{"owner":"${owner}","repo":"${repo}","branch":"${branch}"}`), `${owner}/${repo} on ${branch}`);
  }
  assert.match(bump, /node scripts\/bump-site\.mjs published "\$VERSION" --wait 5/u, 'the bump follows verification: the packages must be on the registry');
  assert.match(bump, /\^\(0\|\[1-9\]\[0-9\]\*\)\\\.\(0\|\[1-9\]\[0-9\]\*\)\\\.\(0\|\[1-9\]\[0-9\]\*\)\$/u, 'a stable X.Y.Z only');
});

test('bumpBranches: the first bump uses bot/opf-vX.Y.Z; a conflicting rerun moves to -2, -3, ...; later reruns continue on the highest', () => {
  assert.deepEqual(bumpBranches('bot/opf-v0.34.0', []), { current: 'bot/opf-v0.34.0', exists: false, next: 'bot/opf-v0.34.0-2' });
  assert.deepEqual(bumpBranches('bot/opf-v0.34.0', ['0123abcd\trefs/heads/bot/opf-v0.34.0']), { current: 'bot/opf-v0.34.0', exists: true, next: 'bot/opf-v0.34.0-2' });
  assert.deepEqual(bumpBranches('bot/opf-v0.34.0', ['a\trefs/heads/bot/opf-v0.34.0', 'b\trefs/heads/bot/opf-v0.34.0-2']), { current: 'bot/opf-v0.34.0-2', exists: true, next: 'bot/opf-v0.34.0-3' });
  assert.deepEqual(bumpBranches('bot/opf-v0.34.0', ['bot/opf-v0.34.0-10', 'bot/opf-v0.34.0-9']), { current: 'bot/opf-v0.34.0-10', exists: true, next: 'bot/opf-v0.34.0-11' });
  // Other versions, a -1, a non-numeric suffix and a lookalike whose dots are not dots are not bump branches of this version.
  assert.deepEqual(bumpBranches('bot/opf-v0.34.0', ['bot/opf-v0.34.1', 'bot/opf-v0.34.0-1', 'bot/opf-v0.34.0-x', 'bot/opf-v0x34x0-3', 'bot/opf-v0.34.01', 'refs/heads/bot/opf-v0.3.0-4']), { current: 'bot/opf-v0.34.0', exists: false, next: 'bot/opf-v0.34.0-2' });
  for (const invalid of ['bot/opf-v0.34.0-2', 'main', 'bot/opf-v0.34', undefined]) assert.throws(() => bumpBranches(invalid, []), /not a bump branch/u);
});

test('bump-site.mjs branch prints one field of the branch plan from git ls-remote output', async () => {
  const heads = path.join(mkdtempSync(path.join(os.tmpdir(), 'bump-branch-')), 'heads');
  writeFileSync(heads, 'aaa\trefs/heads/bot/opf-v0.34.0\nbbb\trefs/heads/bot/opf-v0.34.0-2\n');
  for (const [field, expected] of [['current', 'bot/opf-v0.34.0-2'], ['exists', 'true'], ['next', 'bot/opf-v0.34.0-3']]) {
    const lines = [];
    await main(['branch', '--base', 'bot/opf-v0.34.0', '--heads', heads, '--field', field], { log: (line) => lines.push(line) });
    assert.deepEqual(lines, [expected]);
  }
  await assert.rejects(main(['branch', '--base', 'bot/opf-v0.34.0', '--heads', heads, '--field', 'all']), /usage/u);
});

test('bump-sites.yml: the App token is per site repository and narrow; the pull request is opened, labeled and never merged', () => {
  assert.match(bump, /uses: actions\/create-github-app-token@[0-9a-f]{40}[^\n]*\n {8}with:\n {10}app-id: \$\{\{ vars\.ECOSYSTEM_APP_ID \}\}\n {10}private-key: \$\{\{ secrets\.ECOSYSTEM_APP_PRIVATE_KEY \}\}\n {10}owner: \$\{\{ matrix\.owner \}\}\n {10}repositories: \$\{\{ matrix\.repo \}\}\n {10}permission-contents: write\n {10}permission-pull-requests: write\n/u);
  assert.doesNotMatch(code(bump), /gh pr merge|\s--auto\b/u, 'D19: the workflow never merges');
  assert.match(bump, /gh pr create --repo "\$SITE" --base "\$BASE" --head "\$branch" --title "\$title" --body-file "\$RUNNER_TEMP\/body\.md" --label "\$LABEL"/u);
  assert.match(bump, /title="bump to v\$VERSION"/u);
  assert.match(bump, /branch="bot\/opf-v\$VERSION"/u);
  assert.doesNotMatch(code(bump), /git[^\n]*(?:--force|checkout -B)/u, 'published bump history is never rewritten');
  assert.match(bump, /git merge --no-edit "origin\/\$BASE"/u);
  assert.match(bump, /if \[ "\$existing" = true \] && ! git merge --no-edit "origin\/\$branch"; then\n\s+git merge --abort\n[\s\S]*?branch="\$fresh"\n/u, 'a conflict moves to a fresh branch');
  assert.match(bump, /BUMP_SITE: \$\{\{ github\.workspace \}\}\/opf\/scripts\/bump-site\.mjs/u);
  assert.match(bump, /gh label create auto-merge[\s\S]*gh label create needs-review/u);
  assert.match(bump, /Superseded by/u);
  assert.match(bump, /if \[ "\$DRY_RUN" = true \]; then[\s\S]*exit 0/u, 'a dry run pushes nothing');
  assert.ok(bump.indexOf('Dry run: nothing is pushed.') < bump.indexOf(' push origin'), 'the dry-run exit comes before the push');
  assert.doesNotMatch(code(bump), /npm publish|id-token|environment:|deploy/u);
});

test('bump-sites.yml: a failure to bump never fails the release: every step that can fail continues and the last step opens an issue', () => {
  for (const id of ['app', 'pm', 'bump', 'pr']) {
    assert.match(bump, new RegExp(`id: ${id}\\n(?: {8}if: [^\\n]*\\n)? {8}continue-on-error: true`, 'u'), `${id} continues on error`);
  }
  assert.match(bump, /fail-fast: false/u);
  assert.match(bump, /name: Report a failed bump\n {8}if: \$\{\{ always\(\) && \(steps\.app\.outcome == 'failure' \|\| steps\.pm\.outcome == 'failure' \|\| steps\.tag\.outcome == 'failure' \|\| steps\.bump\.outcome == 'failure' \|\| steps\.pr\.outcome == 'failure'\) \}\}/u);
  assert.match(bump, /GH_TOKEN: \$\{\{ github\.token \}\}\n {10}REPOSITORY/u, 'the issue is opened with the workflow token');
  assert.match(bump, /bump-sites-failed/u);
  assert.match(bump, /issues: write/u);
});

test('bump-sites.yml: every action is pinned to a full commit SHA, and the lockfile is refreshed with the site\'s own pnpm, without scripts', () => {
  for (const [, spec] of bump.matchAll(/^\s+(?:- )?uses: (\S+)/gmu)) assert.match(spec, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/u, spec);
  assert.match(bump, /corepack enable\n\s+pnpm --version/u);
  assert.match(bump, /--write --refresh-lockfile/u);
  assert.match(read('scripts/bump-site.mjs'), /--lockfile-only', '--ignore-scripts'/u);
});

test('the site-side workflows: one merge workflow per site, on the site\'s default branch, merging only a labeled patch bump with the App\'s token', () => {
  const sites = { 'openpresentation-site': 'main', 'pptx-gallery': 'main', 'pptx-dev': 'master' };
  assert.deepEqual(readdirSync(siteDir).filter((entry) => !entry.endsWith('.md')).sort(), Object.keys(sites).sort());
  for (const [name, branch] of Object.entries(sites)) {
    const file = `docs/programs/monorepo/site-workflows/${name}/opf-bump-merge.yml`;
    const text = read(file);
    assert.match(text, new RegExp(`Data-Advantage/${name} \\(default branch ${branch}\\)`, 'u'), `${name}: the header names the default branch`);
    assert.match(text, /\non:\n {2}workflow_run:\n {4}workflows: \[[^\]]+\]\n {4}types: \[completed\]\n/u, name);
    assert.doesNotMatch(text, /pull_request_target|\n {2}pull_request:|\n {2}push:/u, `${name}: runs no code of the pull request`);
    assert.doesNotMatch(code(text), /actions\/checkout|pnpm |npm /u, `${name}: checks nothing out and installs nothing`);
    assert.match(text, /startsWith\(github\.event\.workflow_run\.head_branch, 'bot\/opf-v'\)/u);
    assert.match(text, /github\.event\.workflow_run\.head_repository\.full_name == github\.repository/u, `${name}: no fork`);
    assert.match(text, /app-id: \$\{\{ secrets\.ECOSYSTEM_APP_ID \}\}\n {10}private-key: \$\{\{ secrets\.ECOSYSTEM_APP_PRIVATE_KEY \}\}/u, `${name}: the App's token`);
    assert.match(text, /GH_TOKEN: \$\{\{ steps\.app\.outputs\.token \}\}/u);
    assert.doesNotMatch(code(text), /GITHUB_TOKEN|github\.token/u, `${name}: a GITHUB_TOKEN merge would start no deploy workflow`);
    assert.match(text, /grep -qx needs-review <<<"\$labels" && stop/u);
    assert.match(text, /grep -qx auto-merge <<<"\$labels" \|\| stop/u);
    assert.match(text, /gh pr merge "\$number" --repo "\$REPO" --squash --delete-branch --match-head-commit "\$HEAD_SHA"/u);
    assert.match(text, /REQUIRED_CHECKS: \|\n {12}\S/u, `${name}: names the checks that must pass`);
    assert.doesNotMatch(code(text), /--auto|npm publish|deploy:/u);
    for (const [, spec] of text.matchAll(/^\s+(?:- )?uses: (\S+)/gmu)) assert.match(spec, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/u, `${name}: ${spec}`);
    // The default branch the guard compares with is read from the repository, so a rename cannot leave a stale name behind.
    assert.match(text, /DEFAULT_BRANCH: \$\{\{ github\.event\.repository\.default_branch \}\}/u);
  }
  const gallery = read('docs/programs/monorepo/site-workflows/pptx-gallery/build-and-smoke.yml');
  assert.match(gallery, /\n {2}build-and-smoke:\n {4}name: build-and-smoke\n {4}if: \$\{\{ startsWith\(github\.head_ref, 'bot\/opf-v'\)/u, 'the check the merge workflow requires exists');
  assert.match(gallery, /pnpm verify:published-editor/u);
  assert.match(read('docs/programs/monorepo/site-workflows/pptx-gallery/opf-bump-merge.yml'), /REQUIRED_CHECKS: \|\n {12}build-and-smoke\n/u);
});

// Each site's deploy gate (validateMergedPreview in its scripts/cf-deployment-proof.mjs) accepts a merge only when the squash tree is a tree
// its Native Preview accepted, so its merge waits for that check on the exact head and for a head that contains the default branch
// (pptx-dev #230 at 0.34.1 was merged by hand). The copies here mirror each site's .github/workflows/opf-bump-merge.yml.
test('every site merge workflow waits for the exact head\'s Native Preview and an up-to-date head, and admits what its opf:bump writes', () => {
  const sites = {
    'openpresentation-site': {
      workflows: '"Website verification", "Native Worker preview"',
      writes: ['package.json', 'starters/node/package.json', 'pnpm-lock.yaml', 'data/releases.json', 'data/schema-releases/0.34.1/opf.json', 'public/homepage-details/manifest.json', 'public/showcase/manifest.json', 'public/learn/render-identity.json', 'public/learn/lessons.json', 'public/learn/first-slide/step-1.svg'],
      never: ['scripts/opf-bump.mjs', 'app/page.tsx', 'data/releases.overrides.json', 'public/showcase/other.svg'],
    },
    'pptx-gallery': {
      workflows: '"Build and smoke", "Validate gallery registry", "Cloudflare Worker build", "Native Worker preview"',
      writes: ['package.json', 'pnpm-lock.yaml', 'data/opf-spec.json', 'data/layout-examples.json', 'public/layout-examples/agenda.svg', 'public/opf-editor/playground.js', 'styles/preview-fonts/intos.css'],
      never: ['scripts/opf-bump.mjs', 'app/page.tsx', 'data/catalog-display.json', 'fonts/upstream/carlito/OFL.txt', 'public/layout-examples/x.js'],
    },
    'pptx-dev': {
      workflows: '"Application compatibility", "Cloudflare build", "Native Worker preview"',
      writes: ['package.json', 'pnpm-lock.yaml', 'opf-reference-layer-pins.json', 'public/docs/opf/diagrams/manifest.json', 'public/docs/opf/diagrams/family-flowchart.svg'],
      never: ['scripts/opf-bump.mjs', 'public/docs/opf/diagrams/a.js', 'public/docs/opf/diagrams/sub/a.svg', 'lib/a.ts'],
    },
  };
  for (const [name, { workflows, writes, never }] of Object.entries(sites)) {
    const text = read(`docs/programs/monorepo/site-workflows/${name}/opf-bump-merge.yml`);
    const body = code(text);
    assert.ok(text.includes(`\n    workflows: [${workflows}]\n`), `${name}: the site's CI and its Native Preview wake the merge`);
    assert.match(text, /\|\| github\.event\.workflow_run\.path == '\.github\/workflows\/cf-native-preview\.yml'\) \}\}/u, `${name}: a Native Preview completion wakes the merge`);
    assert.match(text, /group: opf-bump-merge-\$\{\{ github\.repository \}\}/u, name);
    assert.match(body, /\[ "\$\(jq length <<<"\$bumps"\)" = 1 \] \|\| stop/u, `${name}: a Native Preview wake-up takes the one open bump pull request`);
    const merge = body.indexOf('gh pr merge ');
    for (const guard of ['marker="opf-sites-native-preview-v1:$number:$HEAD_SHA"', '.name == "Native Preview" and .app.slug == "github-actions" and .external_id == $marker', '[ "$preview" = success ] || stop', 'compare/$DEFAULT_BRANCH...$HEAD_SHA" --jq .behind_by', '[ "$behind" = 0 ] || stop']) {
      const at = body.indexOf(guard);
      assert.ok(at > 0 && at < merge, `${name}: ${guard} comes before the merge`);
    }
    const allowed = new RegExp(/ALLOWED_FILES: '([^']+)'/u.exec(text)[1], 'u');
    for (const file of writes) assert.match(file, allowed, `${name}: ${file}`);
    for (const file of never) assert.doesNotMatch(file, allowed, `${name}: ${file}`);
  }
});

// A site owns what its bump touches: its own `pnpm opf:bump`, run by bump-site.mjs; a site without one gets the generic pins.
test('a site\'s own opf:bump script is found, called with the version and the checkout, and never given more than that', () => {
  assert.equal(siteScript(site({ 'package.json': manifest })), null);
  assert.equal(siteScript(site({ 'package.json': { ...manifest, scripts: { 'opf:bump': 'node scripts/opf-bump.mjs' } } })), 'node scripts/opf-bump.mjs');
  assert.equal(siteScript(path.join(os.tmpdir(), 'bump-site-does-not-exist')), null);
  assert.deepEqual(siteScriptCommand({ version: '0.26.1' }), ['pnpm', ['run', 'opf:bump', '0.26.1']]);
  assert.deepEqual(siteScriptCommand({ version: '0.26.1', checkout: '/work/opf' }), ['pnpm', ['run', 'opf:bump', '0.26.1', '--opf', path.resolve('/work/opf')]]);
  assert.throws(() => siteScriptCommand({ version: 'v0.26.1' }), /not X\.Y\.Z/u, 'a canary or a tag name never reaches a site script');
  const calls = [];
  runSiteScript({ site: '/work/site', version: '0.26.1', checkout: '/work/opf' }, (command, args, options) => {
    calls.push([command, args, options.cwd, options.env.OPF_CHECKOUT]);
    return { status: 0 };
  });
  assert.deepEqual(calls, [['pnpm', ['run', 'opf:bump', '0.26.1', '--opf', path.resolve('/work/opf')], '/work/site', path.resolve('/work/opf')]]);
  assert.throws(() => runSiteScript({ site: '/s', version: '0.26.1' }, () => ({ status: 3 })), /failed in \/s \(3\)/u);
  const git = (stdout, status = 0) => () => ({ status, stdout, stderr: 'boom' });
  assert.equal(changedPaths('/s', git(' M data/releases.json\n?? scripts/new.mjs\n')), 2);
  assert.equal(changedPaths('/s', git('')), 0);
  assert.throws(() => changedPaths('/s', git('', 128)), /git status failed in \/s: boom/u);
});

test('main: a site with its own script is bumped by it, and what Git sees afterwards decides changed and the label', async () => {
  const ran = [];
  const siteExec = (command, args, options) => {
    ran.push([command, ...args, options.cwd]);
    return { status: 0 };
  };
  const owned = site({ 'package.json': { ...manifest, dependencies: { '@openpresentation/opf': '0.26.0', '@openpresentation/gallery': '^0.26.0' }, devDependencies: {}, scripts: { 'opf:bump': 'node scripts/opf-bump.mjs' } } });
  const output = path.join(owned, 'gh-output');
  const bodyFile = path.join(owned, 'body.md');
  const result = await main(['bump', '--site', owned, '--version', '0.26.1', '--write', '--opf-checkout', '/work/opf', '--github-output', output, '--body-file', bodyFile], { log() {}, siteExec, gitStatus: () => ({ status: 0, stdout: ' M package.json\n M data/releases.json\n?? scripts/x.mjs\n' }) });
  assert.deepEqual(ran, [['pnpm', 'run', 'opf:bump', '0.26.1', '--opf', path.resolve('/work/opf'), owned]]);
  assert.equal(JSON.parse(readFileSync(path.join(owned, 'package.json'), 'utf8')).dependencies['@openpresentation/opf'], '0.26.0', 'bump-site.mjs edits nothing itself when the site has a script');
  assert.equal(result.ownScript, true);
  assert.equal(result.changedFiles, 3);
  assert.match(readFileSync(output, 'utf8'), /^changed=true\nkind=patch\nlabel=auto-merge\nneeds_review=false\n$/u, 'the kind is read before the script moves the pins');
  assert.match(readFileSync(bodyFile, 'utf8'), /regenerated by its own `pnpm opf:bump 0\.26\.1` \(3 changed paths[\s\S]*merges it once the site's checks and its Native Preview have passed on this exact head/u);

  // pins already at the version, generated files differ: a change, but nobody reviewed it
  const again = await main(['bump', '--site', owned, '--version', '0.26.0', '--write', '--github-output', output], { log() {}, siteExec, gitStatus: () => ({ status: 0, stdout: ' M public/opf-editor/index.html\n' }) });
  assert.equal(again.kind, 'none');
  assert.equal(again.label, 'needs-review');
  assert.match(readFileSync(output, 'utf8'), /changed=true\nkind=none\nlabel=needs-review\nneeds_review=false\n$/u);

  // nothing changed: no pull request
  const quiet = await main(['bump', '--site', owned, '--version', '0.26.0', '--write', '--github-output', output], { log() {}, siteExec, gitStatus: () => ({ status: 0, stdout: '' }) });
  assert.equal(quiet.changed, false);
  assert.match(readFileSync(output, 'utf8'), /changed=false\nkind=none\nlabel=\nneeds_review=false\n$/u);

  // a failing site script fails the bump (the workflow reports it and the release stays green)
  await assert.rejects(main(['bump', '--site', owned, '--version', '0.26.1', '--write'], { log() {}, siteExec: () => ({ status: 1 }), gitStatus: () => ({ status: 0, stdout: '' }) }), /failed in/u);
  // without --write nothing runs
  ran.length = 0;
  await main(['bump', '--site', owned, '--version', '0.26.1'], { log() {}, siteExec });
  assert.deepEqual(ran, []);
});

test('a patch with a recoverable generator failure opens a repair PR; a hard failure still refuses publication', async () => {
  const owned = site({ 'package.json': { dependencies: { '@openpresentation/opf': '0.26.0' }, scripts: { 'opf:bump': 'node scripts/opf-bump.mjs' } } });
  const githubOutput = path.join(owned, 'gh-output');
  const bodyFile = path.join(owned, 'body.md');
  const args = ['bump', '--site', owned, '--version', '0.26.1', '--write', '--github-output', githubOutput, '--body-file', bodyFile];
  const report = (status) => (_command, _args, { env }) => {
    writeFileSync(env.OPF_BUMP_REVIEW_FILE, JSON.stringify({ steps: ['tutorial previews'] }));
    return { status };
  };
  const gitStatus = () => ({ status: 0, stdout: ' M package.json\n M pnpm-lock.yaml\n' });
  const result = await main(args, { log() {}, gitStatus, siteExec: report(0) });
  assert.equal(result.kind, 'patch');
  assert.equal(result.changed, true);
  assert.equal(result.label, 'needs-review');
  assert.match(readFileSync(githubOutput, 'utf8'), /label=needs-review\nneeds_review=true\n/u);
  assert.match(readFileSync(bodyFile, 'utf8'), /generation failed for tutorial previews/u);
  assert.doesNotMatch(readFileSync(bodyFile, 'utf8'), /merges it once|was regenerated/u);
  await assert.rejects(main(args, { log() {}, gitStatus, siteExec: report(1) }), /failed in/u);
});

test('bump-sites.yml: the site is checked out without credentials, its script gets the release tag of this repository, and only publication holds the App token', () => {
  // The tag is a checkout of its own (opf-tag): pptx-gallery imports the gallery package's preview sources from it, so they are files,
  // and it reads the renderer's version from packages/render/package.json (opf#1417).
  assert.match(bump, /- name: Check out the release tag\n {8}id: tag\n {8}if: \$\{\{ steps\.app\.outcome == 'success' \}\}\n {8}continue-on-error: true\n {8}uses: actions\/checkout@[0-9a-f]{40} # v[\d.]+\n {8}with:\n {10}ref: refs\/tags\/v\$\{\{ inputs\.version \}\}\n {10}persist-credentials: false\n {10}sparse-checkout: \|\n {12}scripts\n {12}packages\/gallery\n {12}packages\/render\n {10}sparse-checkout-cone-mode: true\n {10}path: opf-tag\n/u, 'every site reads the tag, not only pptx-gallery');
  assert.match(bump, /repository: \$\{\{ matrix\.owner \}\}\/\$\{\{ matrix\.repo \}\}\n {10}ref: \$\{\{ matrix\.branch \}\}\n {10}token: \$\{\{ steps\.app\.outputs\.token \}\}\n {10}persist-credentials: false\n {10}path: site/u);
  assert.match(bump, /- name: Bump the site \(pnpm opf:bump\)\n {8}id: bump\n {8}if: \$\{\{ steps\.pm\.outcome == 'success' && steps\.tag\.outcome == 'success' \}\}\n {8}continue-on-error: true\n {8}env:\n(?: {10}#[^\n]*\n)? {10}GH_TOKEN: \$\{\{ github\.token \}\}\n {8}run: node opf\/scripts\/bump-site\.mjs bump --site site --version "\$VERSION" --write --refresh-lockfile --opf-checkout opf-tag --github-output/u);
  assert.doesNotMatch(bump, /--vendor-editor|VENDOR_EDITOR|vendor\[@\]/u, 'the pptx-gallery bundle is the site script\'s business now');
  assert.match(bump, /steps\.tag\.outcome == 'failure' \|\| steps\.bump\.outcome == 'failure'/u);
  // the token reaches Git only as an extra header of the fetch and the push, masked
  assert.match(bump, /auth="\$\(printf 'x-access-token:%s' "\$GH_TOKEN" \| base64 -w0\)"\n\s+echo "::add-mask::\$auth"/u);
  assert.match(bump, /-c "http\.https:\/\/github\.com\/\.extraheader=AUTHORIZATION: basic \$auth" push origin "HEAD:refs\/heads\/\$branch"/u);
  assert.doesNotMatch(code(bump), /persist-credentials: true/u);
  assert.match(bump, /git add -A/u, 'every regenerated file is committed with the pins');
  assert.match(bump, /if \[ "\$NEEDS_REVIEW" = true \]; then[\s\S]*?gh pr edit "\$prior" --repo "\$SITE" --add-label needs-review --remove-label auto-merge\n\s+fi\n\s+fi\n\s+git [^\n]+ push origin/u, 'an existing repair PR is relabeled before its head changes');
  const docs = read('docs/programs/monorepo/site-workflows/README.md');
  assert.match(docs, /pnpm opf:bump/u, 'the install notes describe the site scripts');
  assert.match(read('docs/programs/monorepo/site-workflows/pptx-gallery/opf-bump-merge.yml'), /ALLOWED_FILES: '/u);
});

// Execute the exact publication block against local Git repositories. No GitHub,
// credential, release, deployment, or fake Git implementation is involved.
const publishBlock = bump.split('          # BEGIN history-preserving publication\n')[1]?.split('          # END history-preserving publication')[0]?.replace(/^ {10}/gmu, '');
const gitBash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
function publicationFixture(mode) {
  const dir = mkdtempSync(path.join(root, 'artifacts/bump-history-'));
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(dir, 'gitconfig'), GIT_TERMINAL_PROMPT: '0', GIT_MERGE_AUTOEDIT: 'no' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '');
  const git = (cwd, ...args) => {
    const result = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
    assert.equal(result.status, 0, `${args.join(' ')}: ${result.stderr}`);
    return result.stdout.trim();
  };
  const remote = path.join(dir, 'remote.git'), seed = path.join(dir, 'seed'), job = path.join(dir, 'job'), bin = path.join(dir, 'bin');
  mkdirSync(seed); mkdirSync(bin);
  git(dir, 'init', '--bare', '--initial-branch=main', remote);
  git(seed, 'init', '--initial-branch=main');
  git(seed, 'config', 'user.name', 'Fixture'); git(seed, 'config', 'user.email', 'fixture@example.invalid');
  writeFileSync(path.join(seed, 'pins.txt'), '0.33.0\n');
  git(seed, 'add', '.'); git(seed, 'commit', '-m', 'initial'); git(seed, 'remote', 'add', 'origin', remote); git(seed, 'push', 'origin', 'main');
  const existing = !['new', 'closed'].includes(mode);
  if (existing) {
    git(seed, 'checkout', '-b', 'bot/opf-v0.34.0');
    writeFileSync(path.join(seed, 'pins.txt'), ['conflict', 'after-fresh'].includes(mode) ? 'reviewed-custom-version\n' : '0.34.0\n');
    writeFileSync(path.join(seed, 'manual.txt'), 'reviewed branch work\n');
    git(seed, 'add', '.'); git(seed, 'commit', '-m', 'reviewed bump'); git(seed, 'push', 'origin', 'bot/opf-v0.34.0'); git(seed, 'checkout', 'main');
  }
  // after-fresh: an earlier rerun met that conflict and published bot/opf-v0.34.0-2, which this run continues.
  if (mode === 'after-fresh') {
    git(seed, 'checkout', '-b', 'bot/opf-v0.34.0-2', 'main');
    writeFileSync(path.join(seed, 'pins.txt'), '0.34.0\n');
    writeFileSync(path.join(seed, 'manual.txt'), 'reviewed fresh-branch work\n');
    git(seed, 'add', '.'); git(seed, 'commit', '-m', 'fresh bump'); git(seed, 'push', 'origin', 'bot/opf-v0.34.0-2'); git(seed, 'checkout', 'main');
  }
  const previous = existing ? git(seed, 'rev-parse', 'origin/bot/opf-v0.34.0') : null;
  const previousFresh = mode === 'after-fresh' ? git(seed, 'rev-parse', 'origin/bot/opf-v0.34.0-2') : null;
  const cloneArgs = mode === 'full-history' ? [] : ['--depth=1'];
  git(dir, 'clone', ...cloneArgs, '--branch', 'main', pathToFileURL(remote).href, job);
  assert.equal(git(job, 'rev-parse', '--is-shallow-repository'), mode === 'full-history' ? 'false' : 'true', 'exercise both shallow and full-history fetch paths');
  writeFileSync(path.join(seed, 'upstream.txt'), 'latest default-branch work\n');
  git(seed, 'add', '.'); git(seed, 'commit', '-m', 'latest main'); git(seed, 'push', 'origin', 'main');
  const latestMain = git(seed, 'rev-parse', 'HEAD');
  writeFileSync(path.join(job, 'pins.txt'), '0.34.0\n');
  const fakeGh = `#!/usr/bin/env bash
set -euo pipefail
n=0
[ ! -f "$FIXTURE_COUNT" ] || n="$(cat "$FIXTURE_COUNT")"
n=$((n+1)); printf '%s' "$n" > "$FIXTURE_COUNT"
if [ "$n" = 2 ] && [ "$FIXTURE_MODE" = concurrent ]; then
  git -C "$FIXTURE_WRITER" checkout bot/opf-v0.34.0 >/dev/null
  printf 'concurrent writer\\n' > "$FIXTURE_WRITER/concurrent.txt"
  git -C "$FIXTURE_WRITER" add concurrent.txt
  git -C "$FIXTURE_WRITER" commit -m 'concurrent reviewed work' >/dev/null
  git -C "$FIXTURE_WRITER" push origin bot/opf-v0.34.0 >/dev/null
fi
if [ "$FIXTURE_MODE" = closed ] || { [ "$FIXTURE_MODE" = closes ] && [ "$n" = 2 ]; }; then printf '1\\n'; else printf '0\\n'; fi
`;
  writeFileSync(path.join(bin, 'gh'), fakeGh, { mode: 0o755 });
  const wrapper = `set -euo pipefail\nif command -v cygpath >/dev/null; then FIXTURE_BIN="$(cygpath -u "$FIXTURE_BIN")"; FIXTURE_COUNT="$(cygpath -u "$FIXTURE_COUNT")"; FIXTURE_WRITER="$(cygpath -u "$FIXTURE_WRITER")"; export FIXTURE_COUNT FIXTURE_WRITER; fi\nexport PATH="$FIXTURE_BIN:$PATH"\n${publishBlock}`;
  const script = path.join(dir, 'publish.sh'); writeFileSync(script, wrapper);
  const result = spawnSync(gitBash, [script], { cwd: job, encoding: 'utf8', env: { ...env, FIXTURE_BIN: bin, FIXTURE_COUNT: path.join(dir, 'calls'), FIXTURE_WRITER: seed, FIXTURE_MODE: mode, GH_TOKEN: 'unit-token', BUMP_SITE: path.join(root, 'scripts/bump-site.mjs'), SITE: 'Data-Advantage/pptx-gallery', BASE: 'main', NEEDS_REVIEW: 'false', branch: 'bot/opf-v0.34.0', title: 'bump to v0.34.0' }, timeout: 30_000 });
  return { dir, remote, job, seed, git, previous, previousFresh, latestMain, result };
}
for (const mode of ['new', 'existing', 'full-history', 'conflict', 'after-fresh', 'closed', 'closes', 'concurrent']) {
  test(`bump publication: ${mode} preserves history or refuses without overwriting it`, () => {
    assert.ok(publishBlock, 'the tested block exists in the actual workflow');
    mkdirSync(path.join(root, 'artifacts'), { recursive: true });
    const f = publicationFixture(mode);
    if (['new', 'existing', 'full-history'].includes(mode)) {
      assert.equal(f.result.status, 0, f.result.stderr + f.result.stdout);
      const head = f.git(f.remote, 'rev-parse', 'refs/heads/bot/opf-v0.34.0');
      f.git(f.remote, 'merge-base', '--is-ancestor', f.latestMain, head);
      if (f.previous) {
        f.git(f.remote, 'merge-base', '--is-ancestor', f.previous, head);
        assert.equal(f.git(f.remote, 'show', `${head}:manual.txt`), 'reviewed branch work');
      }
      assert.equal(f.git(f.remote, 'show', `${head}:upstream.txt`), 'latest default-branch work');
      assert.equal(f.git(f.remote, 'show', `${head}:pins.txt`), '0.34.0');
      assert.equal(f.git(f.job, 'rev-parse', '--is-shallow-repository'), 'false');
    } else if (['conflict', 'after-fresh'].includes(mode)) {
      // RR-107: a conflicting existing branch is neither failed nor forced; the regenerated work goes to a fresh branch (or the
      // fresh branch an earlier rerun made), and bot/opf-v0.34.0 stays byte-for-byte where it was.
      assert.equal(f.result.status, 0, f.result.stderr + f.result.stdout);
      assert.equal(f.git(f.remote, 'rev-parse', 'refs/heads/bot/opf-v0.34.0'), f.previous, 'the conflicting branch is untouched');
      const head = f.git(f.remote, 'rev-parse', 'refs/heads/bot/opf-v0.34.0-2');
      f.git(f.remote, 'merge-base', '--is-ancestor', f.latestMain, head);
      assert.equal(f.git(f.remote, 'show', head + ':pins.txt'), '0.34.0');
      assert.equal(f.git(f.remote, 'show', head + ':upstream.txt'), 'latest default-branch work');
      const contains = spawnSync('git', ['--git-dir', f.remote, 'merge-base', '--is-ancestor', f.previous, head]);
      assert.notEqual(contains.status, 0, 'the conflicting history is not merged into the fresh branch');
      if (mode === 'conflict') assert.match(f.result.stdout, /::warning::bot\/opf-v0\.34\.0 conflicts[^\n]*publishing to bot\/opf-v0\.34\.0-2/u);
      else {
        f.git(f.remote, 'merge-base', '--is-ancestor', f.previousFresh, head);
        assert.equal(f.git(f.remote, 'show', head + ':manual.txt'), 'reviewed fresh-branch work');
        const third = spawnSync('git', ['--git-dir', f.remote, 'rev-parse', '--verify', 'refs/heads/bot/opf-v0.34.0-3'], { encoding: 'utf8' });
        assert.notEqual(third.status, 0, 'a clean rerun continues on -2 and makes no -3');
      }
    } else {
      assert.notEqual(f.result.status, 0, 'unsafe update must fail');
      const head = spawnSync('git', ['--git-dir', f.remote, 'rev-parse', '--verify', 'refs/heads/bot/opf-v0.34.0'], { encoding: 'utf8' });
      if (mode === 'closed') assert.notEqual(head.status, 0, 'a closed head is never created');
      else if (mode === 'concurrent') {
        assert.equal(head.status, 0); assert.notEqual(head.stdout.trim(), f.previous);
        assert.equal(f.git(f.remote, 'show', `${head.stdout.trim()}:concurrent.txt`), 'concurrent writer');
        f.git(f.remote, 'merge-base', '--is-ancestor', f.previous, head.stdout.trim());
        assert.match(f.result.stderr, /rejected|fetch first|non-fast-forward/u);
      } else assert.equal(head.stdout.trim(), f.previous, 'the existing remote branch remains byte-for-byte at the same commit');
    }
  });
}
