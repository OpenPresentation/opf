import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { check, frontMatter, pngSize, readmeWords, REPOSITORY_ROOT, setManifestVersion, sync } from './claude-plugin.mjs';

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
    assert.match(check(dir).join('\n'), /opf-author\/SKILL\.md differs from skills/);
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
