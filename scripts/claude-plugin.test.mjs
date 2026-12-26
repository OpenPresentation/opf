import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { ANTIGRAVITY_MANIFEST, ANTIGRAVITY_MCP, check, checkOpenAI, frontMatter, localCode, MAX_SKILL_BODY_BYTES, OPENAI_MANIFEST, OPENAI_MCP, packOpenAI, pluginName, pluginText, renameSkills, pngSize, readmeWords, REPOSITORY_ROOT, setManifestVersion, sync } from './claude-plugin.mjs';

test('the plugin in this checkout passes', () => {
  assert.deepEqual(check(REPOSITORY_ROOT), []);
});

test('setManifestVersion changes only the top-level version', () => {
  const text = '{\n  "name": "opf",\n  "version": "0.1.0",\n  "author": { "version": "keep" }\n}\n';
  assert.equal(setManifestVersion(text, '0.2.0'), text.replace('"0.1.0"', '"0.2.0"'));
  assert.throws(() => setManifestVersion('{"name":"x"}', '1.0.0'), /no top-level "version"/);
});

test('pngSize reads a PNG header and refuses anything else', () => {
  const header = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(header);
  header.writeUInt32BE(512, 16);
  header.writeUInt32BE(512, 20);
  assert.deepEqual(pngSize(header), { width: 512, height: 512 });
  assert.equal(pngSize(Buffer.from('<svg/>')), null);
});

test('frontMatter and readmeWords', () => {
  assert.deepEqual(frontMatter('---\nname: a\ndescription: "b c"\n---\n# A\n'), { name: 'a', description: 'b c' });
  assert.equal(frontMatter('# no front matter\n'), null);
  assert.equal(readmeWords('one two\n```sh\nnot counted here\n```\nthree -'), 3);
});

test('a skill edited in skills/ but not synced fails, and sync repairs it', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'opf-plugin-'));
  try {
    for (const part of ['skills', 'plugins', '.claude-plugin', '.cursor-plugin', 'packages/mcp/package.json']) cpSync(path.join(REPOSITORY_ROOT, part), path.join(dir, part), { recursive: true });
    writeFileSync(path.join(dir, 'skills/opf-author/SKILL.md'), '---\nname: opf-author\ndescription: changed\n---\n# Changed\n');
    assert.match(check(dir).join('\n'), /opf-create\/SKILL\.md differs from skills\/opf-author/);
    sync(dir);
    assert.deepEqual(check(dir), []);
    writeFileSync(path.join(dir, 'packages/mcp/package.json'), '{ "version": "9.9.9" }\n');
    assert.match(check(dir).join('\n'), /not the packages' 9\.9\.9/);
    sync(dir);
    assert.deepEqual(check(dir), []);
    writeFileSync(path.join(dir, 'plugins/opf/mcp.json'), '{ "mcpServers": { "opf": { "url": "https://example.org/mcp" } } }\n');
    assert.match(check(dir).join('\n'), /mcp\.json names opf https:\/\/example\.org\/mcp/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the ChatGPT manifest flags fields over OpenAI\'s limits and a missing review case', () => {
  const read = (rel) => JSON.parse(readFileSync(path.join(REPOSITORY_ROOT, rel), 'utf8'));
  const manifest = read(OPENAI_MANIFEST);
  const mcp = read(OPENAI_MCP);
  const options = { pluginRoot: path.join(REPOSITORY_ROOT, 'plugins/opf'), version: manifest.version };
  assert.deepEqual(checkOpenAI(manifest, mcp, options), []);
  const changed = structuredClone(manifest);
  changed.extensions['com.openai'].interface.displayName = 'OpenPresentation MCP for decks and slides';
  changed.extensions['com.openai'].review.test_cases.negative.pop();
  const problems = checkOpenAI(changed, { ...mcp, mcpServers: { opf: { ...mcp.mcpServers.opf, headers: { Authorization: 'x' } } } }, options).join('\n');
  assert.match(problems, /displayName is \d+ characters; OpenAI allows 30/);
  assert.match(problems, /must not say MCP or Plugin/);
  assert.match(problems, /negative needs exactly 3/);
  assert.match(problems, /has headers/);
});

test('pack writes a ZIP of plugin.json, mcp.json, skills/ and the icon whose entries read back', () => {
  const { bytes, files } = packOpenAI(REPOSITORY_ROOT);
  assert.ok(files.includes('plugin.json') && files.includes('mcp.json') && files.includes('assets/icon.png'));
  assert.ok(files.some((file) => file.startsWith('skills/opf-view/')));
  assert.ok(!files.some((file) => file.startsWith('.claude-plugin/') || file === '.mcp.json'), 'Claude\'s manifests stay out');
  // Walk the local entries and read mcp.json back, deflated.
  const entries = new Map();
  for (let at = 0; bytes.readUInt32LE(at) === 0x04034b50;) {
    const size = bytes.readUInt32LE(at + 18);
    const nameLength = bytes.readUInt16LE(at + 26);
    const start = at + 30 + nameLength;
    entries.set(bytes.subarray(at + 30, start).toString('utf8'), inflateRawSync(bytes.subarray(start, start + size)));
    at = start + size;
  }
  assert.deepEqual([...entries.keys()], files);
  assert.deepEqual(JSON.parse(entries.get('mcp.json').toString('utf8')), JSON.parse(readFileSync(path.join(REPOSITORY_ROOT, OPENAI_MCP), 'utf8')));
  assert.deepEqual(packOpenAI(REPOSITORY_ROOT).bytes, bytes, 'the same tree gives the same ZIP');
});

test("a skill's scripts/ folder stays out of the plugin (Claude's directory takes programs only from Verified organizations)", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'opf-plugin-'));
  try {
    for (const part of ['skills', 'plugins', '.claude-plugin', '.cursor-plugin', 'packages/mcp/package.json']) cpSync(path.join(REPOSITORY_ROOT, part), path.join(dir, part), { recursive: true });
    assert.ok(existsSync(path.join(dir, 'skills/opf-inspect/scripts/opf-inspect.mjs')), 'the source skill keeps its helper');
    sync(dir);
    assert.ok(!existsSync(path.join(dir, 'plugins/opf/skills/opf-inspect/scripts')), 'the copy has no scripts/');
    assert.deepEqual(check(dir), []);
    cpSync(path.join(dir, 'skills/opf-inspect/scripts'), path.join(dir, 'plugins/opf/skills/opf-inspect/scripts'), { recursive: true });
    assert.match(check(dir).join('\n'), /opf-inspect\/scripts\/opf-inspect\.mjs is not in skills\/opf-inspect/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('pluginText leaves out what a skill marks for a local install and shows the plugin text instead', () => {
  const source = 'Validate it<!-- plugin:omit --> with `opf validate deck.opf.json`<!-- /plugin:omit --><!-- plugin:text  with `validate_deck` -->.\n\n<!-- plugin:omit -->\n```sh\nnpm install -g @openpresentation/cli\n```\n<!-- /plugin:omit -->\n\n## Next\n';
  assert.equal(pluginText(source), 'Validate it with `validate_deck`.\n\n## Next\n');
  assert.equal(pluginText('Unmarked.\n\n\n\nText'), 'Unmarked.\n\n\n\nText', 'a file with no marker is copied unchanged');
  assert.throws(() => pluginText('<!-- plugin:omit -->open'), /unmatched/);
});

test('localCode names steps that install or run code on the device', () => {
  assert.deepEqual(localCode('Call `validate_deck` and `show_deck`; the `opf/unresolved-reference` finding.'), []);
  assert.deepEqual(localCode('run `npx -y @openpresentation/mcp`'), ['an npx command']);
  assert.deepEqual(localCode('npm install -g @openpresentation/cli'), ['a package install or run']);
  assert.deepEqual(localCode('run `opf fix deck.opf.json -i`'), ['an opf CLI command']);
  assert.deepEqual(localCode('node skills/opf-inspect/scripts/opf-inspect.mjs version'), ['a node script']);
  assert.deepEqual(localCode('```sh\nls\n```'), ['a shell block']);
});

test('the check covers the Antigravity manifest, its MCP file and the length of a skill', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'opf-plugin-'));
  try {
    for (const part of ['skills', 'plugins', '.claude-plugin', '.cursor-plugin', 'packages/mcp/package.json']) cpSync(path.join(REPOSITORY_ROOT, part), path.join(dir, part), { recursive: true });
    const manifest = path.join(dir, ANTIGRAVITY_MANIFEST);
    writeFileSync(manifest, setManifestVersion(readFileSync(manifest, 'utf8'), '0.0.1').replace('assets/logo.png', 'assets/none.png'));
    writeFileSync(path.join(dir, ANTIGRAVITY_MCP), '{ "mcpServers": { "opf": { "serverUrl": "https://example.com/mcp" } } }\n');
    writeFileSync(path.join(dir, 'skills/opf-edit/SKILL.md'), `---\nname: opf-edit\ndescription: long\n---\n${'x'.repeat(MAX_SKILL_BODY_BYTES + 1)}\n`);
    const problems = check(dir).join('\n');
    assert.match(problems, /\.antigravity-plugin\/plugin\.json: version "0\.0\.1"/);
    assert.match(problems, /\.antigravity-plugin\/plugin\.json: logo "assets\/none\.png"/);
    assert.match(problems, /mcp_config\.json names opf https:\/\/example\.com\/mcp/);
    sync(dir);
    assert.match(check(dir).join('\n'), /opf-edit\/SKILL\.md: the text is \d+ bytes and Antigravity loads the first 24000/);
    assert.doesNotMatch(check(dir).join('\n'), /version "0\.0\.1"/, 'sync sets the version of every manifest');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a command left unmarked in a source skill fails the check of the plugin copy', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'opf-plugin-'));
  try {
    for (const part of ['skills', 'plugins', '.claude-plugin', '.cursor-plugin', 'packages/mcp/package.json']) cpSync(path.join(REPOSITORY_ROOT, part), path.join(dir, part), { recursive: true });
    writeFileSync(path.join(dir, 'skills/opf-layout/references/extra.md'), 'Run `opf paginate deck.opf.json -i`.\n');
    sync(dir);
    assert.match(check(dir).join('\n'), /opf-layout\/references\/extra\.md has an opf CLI command/);
    writeFileSync(path.join(dir, 'skills/opf-layout/references/extra.md'), 'Split the slide<!-- plugin:omit -->, or run `opf paginate deck.opf.json -i`<!-- /plugin:omit -->.\n');
    sync(dir);
    assert.deepEqual(check(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('three skills have another name in the plugin; paths and resource URIs keep the repository name', () => {
  assert.equal(pluginName('opf-author'), 'opf-create');
  assert.equal(pluginName('opf-presets'), 'opf-catalog');
  assert.equal(pluginName('opf-layout'), 'opf-layout');
  assert.equal(
    renameSkills('name: opf-author\nUse `opf-author` and the opf-presets skill; see opf://skills/opf-author and skills/opf-presets/SKILL.md, opf-authoring.'),
    'name: opf-create\nUse `opf-create` and the opf-catalog skill; see opf://skills/opf-author and skills/opf-presets/SKILL.md, opf-authoring.',
  );
  for (const name of ['opf-create', 'opf-catalog', 'opf-view']) assert.ok(existsSync(path.join(REPOSITORY_ROOT, 'plugins/opf/skills', name, 'SKILL.md')), name);
  for (const name of ['opf-author', 'opf-presets', 'opf-show']) assert.ok(!existsSync(path.join(REPOSITORY_ROOT, 'plugins/opf/skills', name)), name);
});

test('data import options stay in the local skill and the hosted copy keeps the content guidance', () => {
  const local = readFileSync(path.join(REPOSITORY_ROOT, 'skills/opf-author/SKILL.md'), 'utf8');
  const hosted = readFileSync(path.join(REPOSITORY_ROOT, 'plugins/opf/skills/opf-create/SKILL.md'), 'utf8');
  assert.match(local, /--dataset/);
  assert.match(hosted, /references\/content\.md/);
  assert.doesNotMatch(hosted, /--(?:dataset|date|into|id)\b/);
});

test('the OpenAI icon is a real copy of the Claude icon, and start_here names the plugin skill names', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'opf-plugin-'));
  try {
    for (const part of ['skills', 'plugins', '.claude-plugin', '.cursor-plugin', 'packages/mcp/package.json', 'packages/mcp/src/server.ts']) cpSync(path.join(REPOSITORY_ROOT, part), path.join(dir, part), { recursive: true });
    assert.deepEqual(check(dir), []);
    rmSync(path.join(dir, 'plugins/opf/assets/icon.png'));
    assert.match(check(dir).join('\n'), /assets\/icon\.png is missing/);
    writeFileSync(path.join(dir, 'plugins/opf/assets/icon.png'), readFileSync(path.join(dir, 'plugins/opf/assets/logo.png')));
    assert.match(check(dir).join('\n'), /assets\/icon\.png differs from/);
    cpSync(path.join(dir, 'plugins/opf/.claude-plugin/icon.png'), path.join(dir, 'plugins/opf/assets/icon.png'));
    const server = path.join(dir, 'packages/mcp/src/server.ts');
    writeFileSync(server, readFileSync(server, 'utf8').replace('"opf-presets": "opf-catalog"', '"opf-presets": "opf-presets"'));
    assert.match(check(dir).join('\n'), /PLUGIN_SKILL_NAMES .* is not PLUGIN_NAMES'/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
