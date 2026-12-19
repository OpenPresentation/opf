import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { check, checkOpenAI, frontMatter, OPENAI_MANIFEST, OPENAI_MCP, packOpenAI, pngSize, readmeWords, REPOSITORY_ROOT, setManifestVersion, sync } from './claude-plugin.mjs';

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
    for (const part of ['skills', 'plugins', '.claude-plugin', 'packages/mcp/package.json']) cpSync(path.join(REPOSITORY_ROOT, part), path.join(dir, part), { recursive: true });
    writeFileSync(path.join(dir, 'skills/opf-author/SKILL.md'), '---\nname: opf-author\ndescription: changed\n---\n# Changed\n');
    assert.match(check(dir).join('\n'), /opf-author\/SKILL\.md differs from skills/);
    sync(dir);
    assert.deepEqual(check(dir), []);
    writeFileSync(path.join(dir, 'packages/mcp/package.json'), '{ "version": "9.9.9" }\n');
    assert.match(check(dir).join('\n'), /not the packages' 9\.9\.9/);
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
  assert.ok(files.some((file) => file.startsWith('skills/opf-show/')));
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
    for (const part of ['skills', 'plugins', '.claude-plugin', 'packages/mcp/package.json']) cpSync(path.join(REPOSITORY_ROOT, part), path.join(dir, part), { recursive: true });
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
