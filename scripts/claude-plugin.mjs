#!/usr/bin/env node
// The OPF plugin for Claude (plugins/opf/, listed by .claude-plugin/marketplace.json at the repository root): the hosted OPF
// connector (.mcp.json), the skill opf-view (only here) and copies of the six skills of skills/, which stays the one source. Three
// skills have another name in the plugin (PLUGIN_NAMES): skills/opf-author is opf-create, skills/opf-presets is opf-catalog.
// A plugin's folder is all that is installed, so the copies are real files, never links.
// Grok Build reads .cursor-plugin/plugin.json and mcp.json from that folder and .cursor-plugin/marketplace.json at the root.
// Google Antigravity reads .antigravity-plugin/plugin.json and mcp_config.json from that folder.
// The same folder is the OPF plugin for ChatGPT: plugin.json at its root and .openai/mcp.json (packed as mcp.json) are the Agent Plugins manifests that
// OpenAI's plugin upload reads (extensions.com.openai holds the listing, the review test cases and the release notes); Claude
// and Grok Build ignore them. OpenAI's limits are from developers.openai.com/plugins/deploy/submission.
//
//   node scripts/claude-plugin.mjs sync     copy skills/<name>/ into plugins/opf/skills/<name>/ and set both manifests' version
//                                           to the shared package version
//   node scripts/claude-plugin.mjs check    fail when a copy differs from skills/, the version is behind, or the plugin breaks
//                                           a rule of the plugin directory's validation (README, license, icon, file kinds and sizes)
//                                           or of OpenAI's plugin submission (field limits, URLs, icons, 5 + 3 review cases)
//   node scripts/claude-plugin.mjs pack [out.zip]   write the ZIP to upload at platform.openai.com/plugins (default
//                                           dist/opf-chatgpt-plugin.zip): plugin.json, mcp.json, skills/ and the icon as assets/icon.png
//
// `pnpm check:claude-plugin` runs the check; `scripts/release.mjs prepare` sets the plugin's version with the packages'.
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';

export const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PLUGIN_DIR = 'plugins/opf';
export const MANIFEST = `${PLUGIN_DIR}/.claude-plugin/plugin.json`;
/** The Agent Plugins manifest and MCP configuration that OpenAI's plugin upload reads. */
export const OPENAI_MANIFEST = `${PLUGIN_DIR}/plugin.json`;
export const OPENAI_MCP = `${PLUGIN_DIR}/.openai/mcp.json`;
/** What goes into the ChatGPT ZIP: the portable components only (no Claude manifests, README or license needed there). */
export const OPENAI_PACKAGE = ['plugin.json', 'skills', 'assets/icon.png'];
/**
 * Files the ZIP carries under another path: mcp.json at the root is Grok Build's, so OpenAI's is .openai/mcp.json. ZIP path -> path
 * in the plugin folder. The icon is a real file at assets/icon.png (where OpenAI's guide puts icons and plugin.json's logo and
 * composerIcon point), a copy of Claude's .claude-plugin/icon.png, so the paths also resolve in the plugin folder and in
 * OpenPresentation/opf-plugin, not only in the ZIP; check keeps the two copies equal.
 */
export const OPENAI_RENAMED = { 'mcp.json': '.openai/mcp.json' };
/** The OpenAI icon and the Claude icon it copies. */
export const OPENAI_ICON = 'assets/icon.png';
export const CLAUDE_ICON = '.claude-plugin/icon.png';
/** Where the MCP server names the plugin's skill names (start_here), which must equal PLUGIN_NAMES for the source skills. */
export const SERVER_SOURCE = 'packages/mcp/src/server.ts';
/** The file in the plugin folder that a ZIP path comes from. */
const packedSource = (rel) => OPENAI_RENAMED[rel] ?? rel;
export const MARKETPLACE = '.claude-plugin/marketplace.json';
/** The same plugin for Grok Build (Cursor until 2026-11-30): its own manifest and MCP file beside Claude's, same skills. */
export const BUILD_MANIFEST = `${PLUGIN_DIR}/.cursor-plugin/plugin.json`;
export const BUILD_MCP = `${PLUGIN_DIR}/mcp.json`;
export const BUILD_MARKETPLACE = '.cursor-plugin/marketplace.json';
/** The same plugin for Google Antigravity: its own manifest and MCP file (a remote server's address is `serverUrl` there), same skills. */
export const ANTIGRAVITY_MANIFEST = `${PLUGIN_DIR}/.antigravity-plugin/plugin.json`;
export const ANTIGRAVITY_MCP = `${PLUGIN_DIR}/mcp_config.json`;
/** Antigravity loads only this much of a skill's text after the front matter; `agy plugin validate` warns above it. */
export const MAX_SKILL_BODY_BYTES = 24_000;
/** Every manifest that carries the packages' version. */
export const MANIFESTS = [MANIFEST, BUILD_MANIFEST, OPENAI_MANIFEST, ANTIGRAVITY_MANIFEST];
/** Skills that exist only in the plugin. */
export const PLUGIN_ONLY_SKILLS = ['opf-view'];
/**
 * The plugin's name of a source skill, where it differs. The copy's folder, its front matter `name` and every mention of a skill name
 * in the plugin's skills use the plugin name; a path or URI (`skills/opf-author/...`, `opf://skills/opf-presets`) keeps the source
 * name, because it names the repository folder or the connector's resource. `opf-show` was the plugin-only skill's name through 0.38.0.
 */
export const PLUGIN_NAMES = { 'opf-author': 'opf-create', 'opf-presets': 'opf-catalog', 'opf-show': 'opf-view' };
export const pluginName = (name) => PLUGIN_NAMES[name] ?? name;
const SKILL_NAME = new RegExp(`(?<![\\w/.-])(${Object.keys(PLUGIN_NAMES).join('|')})(?![\\w/-])`, 'gu');
/** `text` with each source skill name that the plugin renames replaced by its plugin name, outside paths and URIs. */
export function renameSkills(text) {
  return text.replace(SKILL_NAME, (name) => PLUGIN_NAMES[name]);
}
/** The package whose version the plugin carries (all seven share one). */
export const VERSION_SOURCE = 'packages/mcp/package.json';

const NAME = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const MAX_TEXT_BYTES = 256 * 1024;
const MAX_FILES = 512;
const IMAGE = /\.(png|jpe?g|gif|webp|svg)$/i;
const SYSTEM_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini', '__MACOSX']);

/** Every file below `dir`, as paths relative to it with forward slashes, sorted. Links are reported, not followed. */
export function listFiles(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(base, full).split(path.sep).join('/');
    if (entry.isSymbolicLink()) out.push({ rel, link: true });
    else if (entry.isDirectory()) listFiles(full, base, out);
    else out.push({ rel });
  }
  return out;
}

/**
 * The files of a source skill that go into the plugin: all but its `scripts/` folder. Claude's directory takes scripts and other
 * programs only from Verified organizations, so the plugin carries a skill's instructions, references and assets, and a skill that
 * has a helper script says where to get it (skills/opf-inspect).
 */
export const PLUGIN_EXCLUDED = /^scripts\//u;
export function skillFiles(dir) {
  return listFiles(dir).filter(({ rel }) => !PLUGIN_EXCLUDED.test(rel));
}

/**
 * The plugin copy of a skill's Markdown file. The plugin runs no code on the user's device, so a source skill marks what is for a
 * local install (a CLI command, an npm or npx install, a helper script) and the copy leaves it out:
 *
 *   <!-- plugin:omit -->text for a local install<!-- /plugin:omit -->   dropped from the copy, inline or across lines
 *   <!-- plugin:text what the plugin copy says instead -->              hidden in the source, plain text in the copy
 *
 * Every other file is copied byte for byte.
 */
const OMIT = /<!-- plugin:omit -->[\s\S]*?<!-- \/plugin:omit -->/gu;
const PLUGIN_TEXT = /<!-- plugin:text ([\s\S]*?) -->/gu;
export function pluginText(text) {
  if (!text.includes('<!-- plugin:')) return text;
  const out = text
    .replace(OMIT, '')
    .replace(PLUGIN_TEXT, '$1')
    .replace(/\n{3,}/gu, '\n\n');
  if (/<!-- \/?plugin:/u.test(out)) throw new Error('an unmatched plugin:omit marker');
  return out;
}
export function pluginCopy(rel, bytes) {
  if (/\.md$/u.test(rel)) return Buffer.from(renameSkills(pluginText(bytes.toString('utf8'))));
  if (/\.ya?ml$/u.test(rel)) return Buffer.from(renameSkills(bytes.toString('utf8')));
  return bytes;
}

/**
 * Text in the plugin's skills that tells Claude to install or run code on the device: the plugin directory refuses a plugin that does
 * so without a person's approval, and the plugin's README says it runs none.
 */
export const LOCAL_CODE = [
  [/\bnpx\s/u, 'an npx command'],
  [/\b(?:npm\s+(?:i|add|install|exec|run)|pnpm\s+[\w:-]+|yarn\s+[\w:-]+)\b/u, 'a package install or run'],
  [/`opf\s+[a-z-]+/u, 'an opf CLI command'],
  [/\bnode\s+[\w./-]+\.m?js\b/u, 'a node script'],
  [/```(?:sh|bash|shell|console|zsh|powershell)\b/u, 'a shell block'],
];
export function localCode(text) {
  return LOCAL_CODE.filter(([pattern]) => pattern.test(text)).map(([, what]) => what);
}

/** The names of the source skills: the folders of skills/ that hold a SKILL.md. */
export function sourceSkills(root) {
  return readdirSync(path.join(root, 'skills'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(root, 'skills', entry.name, 'SKILL.md')))
    .map((entry) => entry.name)
    .sort();
}

/** `text` (plugin.json) with its top-level version replaced; the rest of the file is untouched. */
export function setManifestVersion(text, version) {
  const pattern = /^(\s{2}"version":\s*)"[^"]*"/m;
  if (!pattern.test(text)) throw new Error(`${MANIFEST} has no top-level "version"`);
  return text.replace(pattern, `$1"${version}"`);
}

/** Width and height of a PNG, or null when `bytes` is not a complete PNG header. */
export function pngSize(bytes) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || signature.some((byte, index) => bytes[index] !== byte)) return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** The front matter of a SKILL.md as { name, description }, or null. Only plain `key: value` lines are read. */
export function frontMatter(text) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split('\n')) {
    const field = /^([a-z-]+):\s*(.*)$/.exec(line);
    if (field) fields[field[1]] = field[2].replace(/^"(.*)"$/, '$1');
  }
  return fields;
}

/** Words of a README outside fenced code blocks (the directory counts these, at least 40). */
export function readmeWords(text) {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .split(/\s+/)
    .filter((word) => /[A-Za-z0-9]/.test(word)).length;
}

export function sync(root = REPOSITORY_ROOT) {
  const target = path.join(root, PLUGIN_DIR, 'skills');
  mkdirSync(target, { recursive: true });
  const names = sourceSkills(root);
  for (const entry of readdirSync(target, { withFileTypes: true })) {
    if (entry.isDirectory() && !names.map(pluginName).includes(entry.name) && !PLUGIN_ONLY_SKILLS.includes(entry.name)) rmSync(path.join(target, entry.name), { recursive: true });
  }
  for (const name of names) {
    const from = path.join(root, 'skills', name);
    const to = path.join(target, pluginName(name));
    rmSync(to, { recursive: true, force: true });
    for (const { rel, link } of skillFiles(from)) {
      if (link) throw new Error(`skills/${name}/${rel} is a link; the plugin needs real files`);
      mkdirSync(path.dirname(path.join(to, rel)), { recursive: true });
      writeFileSync(path.join(to, rel), pluginCopy(rel, readFileSync(path.join(from, rel))));
    }
  }
  const version = JSON.parse(readFileSync(path.join(root, VERSION_SOURCE), 'utf8')).version;
  for (const rel of MANIFESTS) {
    const file = path.join(root, rel);
    if (existsSync(file)) writeFileSync(file, setManifestVersion(readFileSync(file, 'utf8'), version));
  }
  return { skills: names, version };
}

/** Problems with the plugin, as strings; empty when it passes. */
export function check(root = REPOSITORY_ROOT) {
  const problems = [];
  const pluginRoot = path.join(root, PLUGIN_DIR);
  const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
  const json = (rel) => {
    try {
      return JSON.parse(read(rel));
    } catch (error) {
      problems.push(`${rel}: ${error.message}`);
      return null;
    }
  };

  // The copies of skills/.
  const names = sourceSkills(root);
  const skillsDir = path.join(pluginRoot, 'skills');
  const present = existsSync(skillsDir) ? readdirSync(skillsDir).sort() : [];
  for (const name of names) {
    const copyName = pluginName(name);
    const at = `${PLUGIN_DIR}/skills/${copyName}`;
    if (!present.includes(copyName)) {
      problems.push(`${at} is missing: run node scripts/claude-plugin.mjs sync`);
      continue;
    }
    const source = skillFiles(path.join(root, 'skills', name));
    const copy = listFiles(path.join(skillsDir, copyName));
    const sourceSet = new Set(source.map((file) => file.rel));
    const copySet = new Set(copy.map((file) => file.rel));
    for (const { rel } of source) {
      if (!copySet.has(rel)) problems.push(`${at}/${rel} is missing: run node scripts/claude-plugin.mjs sync`);
      else if (!pluginCopy(rel, readFileSync(path.join(root, 'skills', name, rel))).equals(readFileSync(path.join(skillsDir, copyName, rel)))) {
        problems.push(`${at}/${rel} differs from skills/${name}/${rel}: edit skills/, then run node scripts/claude-plugin.mjs sync`);
      }
    }
    for (const { rel } of copy) if (!sourceSet.has(rel)) problems.push(`${at}/${rel} is not in skills/${name}: run node scripts/claude-plugin.mjs sync`);
  }
  const copies = names.map(pluginName);
  for (const name of present) {
    if (!copies.includes(name) && !PLUGIN_ONLY_SKILLS.includes(name)) problems.push(`${PLUGIN_DIR}/skills/${name} is neither a copy of a skill of skills/ nor a plugin-only skill`);
  }
  for (const name of [...copies, ...PLUGIN_ONLY_SKILLS]) {
    const file = path.join(skillsDir, name, 'SKILL.md');
    if (!existsSync(file)) {
      problems.push(`${PLUGIN_DIR}/skills/${name}/SKILL.md is missing`);
      continue;
    }
    const fields = frontMatter(readFileSync(file, 'utf8'));
    if (!fields) problems.push(`${PLUGIN_DIR}/skills/${name}/SKILL.md has no front matter`);
    else {
      if (fields.name !== name) problems.push(`${PLUGIN_DIR}/skills/${name}/SKILL.md: name is ${JSON.stringify(fields.name)}, not ${name}`);
      if (!fields.description) problems.push(`${PLUGIN_DIR}/skills/${name}/SKILL.md has no description`);
    }
    const body = Buffer.byteLength(readFileSync(file, 'utf8').replace(/^---\n[\s\S]*?\n---\n/u, ''));
    if (body > MAX_SKILL_BODY_BYTES) problems.push(`${PLUGIN_DIR}/skills/${name}/SKILL.md: the text is ${body} bytes and Antigravity loads the first ${MAX_SKILL_BODY_BYTES}: move detail into the source skill's references/`);
    const stale = Object.keys(PLUGIN_NAMES).filter((old) => new RegExp(`(?<![\\w/.-])${old}(?![\\w/-])`, 'u').test(readFileSync(file, 'utf8')));
    if (stale.length) problems.push(`${PLUGIN_DIR}/skills/${name}/SKILL.md names ${stale.join(', ')}; the plugin calls it ${stale.map(pluginName).join(', ')}`);
  }

  // No step that installs or runs code on the device, in any skill of the plugin.
  for (const name of present) {
    for (const { rel, link } of listFiles(path.join(skillsDir, name))) {
      if (link || !/\.(md|ya?ml|txt)$/u.test(rel)) continue;
      for (const what of localCode(readFileSync(path.join(skillsDir, name, rel), 'utf8'))) {
        problems.push(`${PLUGIN_DIR}/skills/${name}/${rel} has ${what}: mark it <!-- plugin:omit --> in the source skill (the plugin runs no code on the device)`);
      }
    }
  }

  // The manifest.
  const manifest = json(MANIFEST);
  if (manifest) {
    if (!NAME.test(manifest.name ?? '')) problems.push(`${MANIFEST}: name ${JSON.stringify(manifest.name)} is not lowercase letters, digits and hyphens`);
    for (const key of ['description', 'version', 'author', 'license', 'privacyPolicyUrl', 'icon']) if (!manifest[key]) problems.push(`${MANIFEST}: ${key} is missing`);
    const version = JSON.parse(read(VERSION_SOURCE)).version;
    if (manifest.version !== version) problems.push(`${MANIFEST}: version ${manifest.version} is not the packages' ${version}: run node scripts/claude-plugin.mjs sync`);
    for (const key of ['homepage', 'documentationUrl', 'supportUrl', 'privacyPolicyUrl', 'termsOfServiceUrl']) {
      if (manifest[key] !== undefined && !/^https:\/\//.test(manifest[key])) problems.push(`${MANIFEST}: ${key} is not an https:// URL`);
    }
    if (manifest.icon) {
      const icon = path.join(pluginRoot, manifest.icon);
      if (!icon.startsWith(pluginRoot + path.sep) || !existsSync(icon)) problems.push(`${MANIFEST}: icon ${manifest.icon} is not a file in the plugin`);
      else {
        const size = pngSize(readFileSync(icon));
        if (!size) problems.push(`${MANIFEST}: icon ${manifest.icon} is not a PNG`);
        else if (size.width !== size.height || size.width < 512) problems.push(`${MANIFEST}: icon is ${size.width}x${size.height}; it must be square and at least 512 px`);
      }
    }
  }

  // The connector.
  const mcp = json(`${PLUGIN_DIR}/.mcp.json`);
  if (mcp) {
    const servers = Object.entries(mcp.mcpServers ?? {});
    if (!servers.length) problems.push(`${PLUGIN_DIR}/.mcp.json names no server`);
    for (const [name, server] of servers) {
      if (!['http', 'sse', 'ws'].includes(server.type)) problems.push(`${PLUGIN_DIR}/.mcp.json: ${name} has type ${JSON.stringify(server.type)}; a remote server is http`);
      if (!/^(https|wss):\/\//.test(server.url ?? '')) problems.push(`${PLUGIN_DIR}/.mcp.json: ${name} url is not https://`);
      if (server.command || server.headers) problems.push(`${PLUGIN_DIR}/.mcp.json: ${name} must be a remote server with no command and no headers`);
    }
  }

  // The marketplace at the repository root.
  const marketplace = json(MARKETPLACE);
  if (marketplace) {
    if (!marketplace.name || !marketplace.owner?.name) problems.push(`${MARKETPLACE}: name and owner.name are required`);
    const entry = (marketplace.plugins ?? []).find((plugin) => plugin.name === manifest?.name);
    if (!entry) problems.push(`${MARKETPLACE} does not list the plugin ${manifest?.name}`);
    else if (path.posix.normalize(entry.source ?? '') !== PLUGIN_DIR) problems.push(`${MARKETPLACE}: source of ${entry.name} is ${entry.source}, not ./${PLUGIN_DIR}`);
    for (const key of ['icon', 'documentationUrl', 'supportUrl', 'privacyPolicyUrl', 'termsOfServiceUrl']) {
      if (entry && key in entry) problems.push(`${MARKETPLACE}: ${key} belongs in ${MANIFEST}, not in the marketplace entry`);
    }
  }

  // The Grok Build manifest, MCP file and marketplace: the same plugin, name, version and server as Claude's.
  const build = json(BUILD_MANIFEST);
  if (build && manifest) {
    for (const key of ['name', 'version', 'license']) if (build[key] !== manifest[key]) problems.push(`${BUILD_MANIFEST}: ${key} ${JSON.stringify(build[key])} is not ${MANIFEST}'s ${JSON.stringify(manifest[key])}: run node scripts/claude-plugin.mjs sync`);
    if (!build.description) problems.push(`${BUILD_MANIFEST}: description is missing`);
    const logo = build.logo ?? '';
    if (!logo || logo.startsWith('/') || logo.split('/').includes('..') || !existsSync(path.join(pluginRoot, logo))) problems.push(`${BUILD_MANIFEST}: logo ${JSON.stringify(logo)} is not a relative path to a file in the plugin`);
  }
  const buildMcp = json(BUILD_MCP);
  if (buildMcp && mcp) {
    const urls = (servers) => Object.entries(servers ?? {}).map(([name, server]) => `${name} ${server.url}`).sort().join(', ');
    if (urls(buildMcp.mcpServers) !== urls(mcp.mcpServers)) problems.push(`${BUILD_MCP} names ${urls(buildMcp.mcpServers) || 'no server'}, not ${PLUGIN_DIR}/.mcp.json's ${urls(mcp.mcpServers)}`);
    for (const [name, server] of Object.entries(buildMcp.mcpServers ?? {})) if (server.command || server.headers) problems.push(`${BUILD_MCP}: ${name} must be a remote server with no command and no headers`);
  }
  const buildMarketplace = json(BUILD_MARKETPLACE);
  if (buildMarketplace) {
    if (!buildMarketplace.name || !buildMarketplace.owner?.name) problems.push(`${BUILD_MARKETPLACE}: name and owner.name are required`);
    const entry = (buildMarketplace.plugins ?? []).find((plugin) => plugin.name === build?.name);
    if (!entry) problems.push(`${BUILD_MARKETPLACE} does not list the plugin ${build?.name}`);
    else if (path.posix.normalize(entry.source ?? '') !== PLUGIN_DIR) problems.push(`${BUILD_MARKETPLACE}: source of ${entry.name} is ${entry.source}, not ./${PLUGIN_DIR}`);
  }

  // The Antigravity manifest and MCP file: the same plugin, name, version and server as Claude's.
  const antigravity = json(ANTIGRAVITY_MANIFEST);
  if (antigravity && manifest) {
    for (const key of ['name', 'version', 'license']) if (antigravity[key] !== manifest[key]) problems.push(`${ANTIGRAVITY_MANIFEST}: ${key} ${JSON.stringify(antigravity[key])} is not ${MANIFEST}'s ${JSON.stringify(manifest[key])}: run node scripts/claude-plugin.mjs sync`);
    for (const key of ['displayName', 'description', 'author', 'suggestedPrompts']) if (!antigravity[key]) problems.push(`${ANTIGRAVITY_MANIFEST}: ${key} is missing (the Antigravity Marketplace requires it)`);
    if ((antigravity.suggestedPrompts ?? []).length > 3) problems.push(`${ANTIGRAVITY_MANIFEST}: at most 3 suggestedPrompts`);
    const logo = antigravity.logo ?? '';
    if (!logo || logo.startsWith('/') || logo.split('/').includes('..') || !existsSync(path.join(pluginRoot, logo))) problems.push(`${ANTIGRAVITY_MANIFEST}: logo ${JSON.stringify(logo)} is not a relative path to a file in the plugin`);
  }
  const antigravityMcp = json(ANTIGRAVITY_MCP);
  if (antigravityMcp && mcp) {
    const claude = Object.entries(mcp.mcpServers ?? {}).map(([name, server]) => `${name} ${server.url}`).sort().join(', ');
    const own = Object.entries(antigravityMcp.mcpServers ?? {}).map(([name, server]) => `${name} ${server.serverUrl}`).sort().join(', ');
    if (own !== claude) problems.push(`${ANTIGRAVITY_MCP} names ${own || 'no server'}, not ${PLUGIN_DIR}/.mcp.json's ${claude}`);
    for (const [name, server] of Object.entries(antigravityMcp.mcpServers ?? {})) if (server.command || server.headers) problems.push(`${ANTIGRAVITY_MCP}: ${name} must be a remote server with no command and no headers`);
  }

  // The ChatGPT manifests.
  const openai = json(OPENAI_MANIFEST);
  if (openai) problems.push(...checkOpenAI(openai, json(OPENAI_MCP), { pluginRoot, version: JSON.parse(read(VERSION_SOURCE)).version }));

  // README, license and the files the directory accepts.
  const readme = path.join(pluginRoot, 'README.md');
  if (!existsSync(readme)) problems.push(`${PLUGIN_DIR}/README.md is missing`);
  else if (readmeWords(readFileSync(readme, 'utf8')) < 40) problems.push(`${PLUGIN_DIR}/README.md has fewer than 40 words outside code blocks`);
  if (!existsSync(path.join(pluginRoot, 'LICENSE'))) problems.push(`${PLUGIN_DIR}/LICENSE is missing`);
  if (existsSync(path.join(pluginRoot, 'bin'))) problems.push(`${PLUGIN_DIR}/bin/ stops the plugin from installing in chat`);
  const files = listFiles(pluginRoot);
  if (files.length > MAX_FILES) problems.push(`${PLUGIN_DIR} has ${files.length} files; the directory holds more than ${MAX_FILES} for a reviewer`);
  for (const { rel, link } of files) {
    const full = path.join(pluginRoot, rel);
    if (link) problems.push(`${PLUGIN_DIR}/${rel} is a link; commit a real file`);
    else if (rel.split('/').some((part) => SYSTEM_FILES.has(part))) problems.push(`${PLUGIN_DIR}/${rel} is a system file`);
    else if (!IMAGE.test(rel) && lstatSync(full).size > MAX_TEXT_BYTES) problems.push(`${PLUGIN_DIR}/${rel} is over 256 KiB`);
    else if (/\.(zip|pdf|ico|mcpb|dxt|exe)$/i.test(rel)) problems.push(`${PLUGIN_DIR}/${rel} is a binary the directory holds for a reviewer`);
  }

  // The OpenAI icon is a copy of Claude's, so every manifest's icon path resolves in the folder itself.
  const openaiIcon = path.join(pluginRoot, OPENAI_ICON);
  const claudeIcon = path.join(pluginRoot, CLAUDE_ICON);
  if (!existsSync(openaiIcon)) problems.push(`${PLUGIN_DIR}/${OPENAI_ICON} is missing: copy ${PLUGIN_DIR}/${CLAUDE_ICON}`);
  else if (existsSync(claudeIcon) && !readFileSync(openaiIcon).equals(readFileSync(claudeIcon))) problems.push(`${PLUGIN_DIR}/${OPENAI_ICON} differs from ${PLUGIN_DIR}/${CLAUDE_ICON}: copy it again`);

  // The server's start_here names the plugin's name of a renamed source skill; it must be PLUGIN_NAMES' (opf-view has no source skill).
  const serverFile = path.join(root, SERVER_SOURCE);
  if (existsSync(serverFile)) {
    const map = /const PLUGIN_SKILL_NAMES[^=]*=\s*(\{[^}]*\})/u.exec(readFileSync(serverFile, 'utf8'));
    const expected = Object.fromEntries(Object.entries(PLUGIN_NAMES).filter(([source]) => !PLUGIN_ONLY_SKILLS.includes(PLUGIN_NAMES[source]) && sourceSkills(root).includes(source)));
    let found = null;
    try {
      found = map ? JSON.parse(map[1]) : null;
    } catch {
      found = null;
    }
    if (!found) problems.push(`${SERVER_SOURCE}: no PLUGIN_SKILL_NAMES map for start_here`);
    else if (JSON.stringify(Object.entries(found).sort()) !== JSON.stringify(Object.entries(expected).sort())) problems.push(`${SERVER_SOURCE}: PLUGIN_SKILL_NAMES ${JSON.stringify(found)} is not PLUGIN_NAMES' ${JSON.stringify(expected)}`);
  }
  return problems;
}

const HTTPS = /^https:\/\/[^/@\s]+(\/\S*)?$/;
/** The size of a square PNG, JPEG, WebP or SVG icon OpenAI accepts, or a problem string. */
function iconProblem(file, rel) {
  if (!existsSync(file)) return `${rel} is not a file in the plugin`;
  const bytes = readFileSync(file);
  if (bytes.length > 5 * 1024 * 1024) return `${rel} is over 5 MiB`;
  if (/\.svg$/i.test(rel)) return null;
  const size = pngSize(bytes);
  if (!size) return `${rel} is not a PNG (this check reads PNG only)`;
  if (size.width !== size.height || size.width < 48 || size.width > 4096) return `${rel} is ${size.width}x${size.height}; OpenAI wants a square of 48 to 4096 px`;
  return null;
}

/**
 * Problems with the ChatGPT manifests (plugin.json and mcp.json, Agent Plugins 1.0.0), as strings: the public-submission limits of
 * developers.openai.com/plugins/deploy/submission ("Manifest fields") and the plugin guidelines' naming rules.
 */
export function checkOpenAI(manifest, mcp, { pluginRoot, version }) {
  const problems = [];
  const where = OPENAI_MANIFEST;
  const text = (value, max, field) => {
    if (typeof value !== 'string' || !value.trim()) problems.push(`${where}: ${field} is missing`);
    else if ([...value].length > max) problems.push(`${where}: ${field} is ${[...value].length} characters; OpenAI allows ${max}`);
  };
  if (manifest.$schema !== 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json') problems.push(`${where}: $schema is not the Agent Plugins 1.0.0 schema`);
  if (!NAME.test(manifest.name ?? '') || /--/.test(manifest.name)) problems.push(`${where}: name ${JSON.stringify(manifest.name)} is not lowercase letters, digits and single hyphens`);
  if (manifest.version !== version) problems.push(`${where}: version ${manifest.version} is not the packages' ${version}: run node scripts/claude-plugin.mjs sync`);
  if ((manifest.keywords ?? []).length > 25) problems.push(`${where}: more than 25 keywords`);
  for (const key of Object.keys(manifest)) {
    if (!['$schema', 'name', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords', 'extensions'].includes(key)) problems.push(`${where}: ${key} is not an Agent Plugins field`);
  }
  const ext = manifest.extensions?.['com.openai'];
  if (!ext) return [...problems, `${where}: extensions.com.openai is missing`];
  if ('hooks' in ext || 'apps' in ext) problems.push(`${where}: hooks and app references keep a plugin out of the public directory`);
  if (JSON.stringify(manifest).match(/test_credentials|reviewer_instructions/)) problems.push(`${where}: reviewer credentials and instructions go in the dashboard, never in the ZIP`);
  const ui = ext.interface ?? {};
  text(ui.displayName, 30, 'interface.displayName');
  text(ui.shortDescription, 30, 'interface.shortDescription');
  text(ui.longDescription, 4000, 'interface.longDescription');
  text(ui.developerName, 80, 'interface.developerName');
  text(ui.category, 80, 'interface.category');
  if (/\b(MCP|plugin)\b/i.test(ui.displayName ?? '')) problems.push(`${where}: interface.displayName must not say MCP or Plugin`);
  const caps = ui.capabilities ?? [];
  if (caps.length > 20 || caps.some((cap) => typeof cap !== 'string' || cap.length > 120)) problems.push(`${where}: interface.capabilities takes at most 20 labels of at most 120 characters`);
  for (const key of ['websiteURL', 'supportURL', 'privacyPolicyURL', 'termsOfServiceURL']) {
    if (!HTTPS.test(ui[key] ?? '') || ui[key].length > 1024) problems.push(`${where}: interface.${key} must be an https:// URL (required for MCP review)`);
  }
  const prompts = ui.defaultPrompt === undefined ? [] : [ui.defaultPrompt].flat();
  if (prompts.length > 3 || prompts.some((prompt) => prompt.length > 128) || new Set(prompts).size !== prompts.length) problems.push(`${where}: interface.defaultPrompt takes up to three different prompts of at most 128 characters`);
  if (ui.brandColor !== undefined && !/^#[0-9A-Fa-f]{6}$/.test(ui.brandColor)) problems.push(`${where}: interface.brandColor is not #RRGGBB`);
  for (const key of ['logo', 'composerIcon']) {
    const rel = ui[key];
    if (typeof rel !== 'string' || !rel.startsWith('./')) {
      problems.push(`${where}: interface.${key} must be a ./ path in the plugin`);
      continue;
    }
    const source = packedSource(rel.slice(2));
    const file = path.join(pluginRoot, source);
    if (!file.startsWith(pluginRoot + path.sep)) problems.push(`${where}: interface.${key} leaves the plugin`);
    else if (!OPENAI_PACKAGE.some((part) => source === part || source.startsWith(`${part}/`)) && !(rel.slice(2) in OPENAI_RENAMED)) problems.push(`${where}: interface.${key} ${rel} is not in the ZIP`);
    else {
      const problem = iconProblem(file, `${PLUGIN_DIR}/${source}`);
      if (problem) problems.push(`${where}: interface.${key}: ${problem}`);
    }
  }
  const cases = ext.review?.test_cases ?? {};
  if ((cases.positive ?? []).length !== 5) problems.push(`${where}: review.test_cases.positive needs exactly 5 cases for the first MCP review`);
  if ((cases.negative ?? []).length !== 3) problems.push(`${where}: review.test_cases.negative needs exactly 3 cases`);
  for (const [kind, list] of Object.entries(cases)) {
    for (const [index, item] of (list ?? []).entries()) {
      const fields = kind === 'positive' ? ['description', 'prompt', 'tools_triggered', 'expected_behavior'] : ['description', 'prompt'];
      for (const field of fields) if (typeof item[field] !== 'string' || !item[field].trim()) problems.push(`${where}: review.test_cases.${kind}[${index}].${field} is missing`);
    }
  }
  // mcp.json: one remote server, no sign-in, no headers.
  if (!mcp) return [...problems, `${OPENAI_MCP} is missing`];
  if (mcp.$schema !== 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json') problems.push(`${OPENAI_MCP}: $schema is not the Agent Plugins 1.0.0 MCP schema`);
  const servers = Object.entries(mcp.mcpServers ?? {});
  if (servers.length !== 1) problems.push(`${OPENAI_MCP}: plugin-level test cases need exactly one MCP server`);
  for (const [name, server] of servers) {
    if (server.type !== 'streamable-http') problems.push(`${OPENAI_MCP}: ${name} type is ${JSON.stringify(server.type)}, not streamable-http`);
    if (!HTTPS.test(server.url ?? '')) problems.push(`${OPENAI_MCP}: ${name} url is not https://`);
    if (server.headers && Object.keys(server.headers).length) problems.push(`${OPENAI_MCP}: ${name} has headers; public servers take none`);
    if (!['none', 'oauth', 'mixed'].includes(server.extensions?.['com.openai']?.auth?.type)) problems.push(`${OPENAI_MCP}: ${name} needs extensions.com.openai.auth.type`);
  }
  return problems;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** The ChatGPT ZIP as bytes: OPENAI_PACKAGE's files, deflated, in a fixed order with a fixed date, so the same tree gives the same ZIP. */
export function packOpenAI(root = REPOSITORY_ROOT) {
  const pluginRoot = path.join(root, PLUGIN_DIR);
  const files = [
    ...listFiles(pluginRoot).filter(({ rel }) => OPENAI_PACKAGE.some((part) => rel === part || rel.startsWith(`${part}/`))),
    ...Object.keys(OPENAI_RENAMED).map((rel) => ({ rel })),
  ].sort((a, b) => a.rel.localeCompare(b.rel));
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { rel, link } of files) {
    if (link) throw new Error(`${PLUGIN_DIR}/${rel} is a link`);
    const data = readFileSync(path.join(pluginRoot, packedSource(rel)));
    const packed = deflateRawSync(data, { level: 9 });
    const name = Buffer.from(rel, 'utf8');
    const crc = crc32(data);
    const head = (signature, central) => {
      const buffer = Buffer.alloc(central ? 46 : 30);
      let at = 0;
      const u32 = (value) => { buffer.writeUInt32LE(value >>> 0, at); at += 4; };
      const u16 = (value) => { buffer.writeUInt16LE(value, at); at += 2; };
      u32(signature);
      if (central) u16(20);
      u16(20); u16(0x0800); u16(8); u16(0); u16(0x5b21); // version, UTF-8 names, deflate, 00:00, 2025-09-01
      u32(crc); u32(packed.length); u32(data.length); u16(name.length); u16(0);
      if (central) { u16(0); u16(0); u16(0); u32(0); u32(offset); }
      return buffer;
    };
    const local = Buffer.concat([head(0x04034b50, false), name, packed]);
    centrals.push(Buffer.concat([head(0x02014b50, true), name]));
    locals.push(local);
    offset += local.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return { bytes: Buffer.concat([...locals, directory, end]), files: files.map(({ rel }) => rel) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [command] = process.argv.slice(2);
  if (command === 'sync') {
    const result = sync();
    console.log(`plugin: ${result.skills.length} skills copied, version ${result.version}`);
  } else if (command === 'check') {
    const problems = check();
    if (problems.length) {
      console.error(`check:claude-plugin: ${problems.length} problem(s)\n  - ${problems.join('\n  - ')}`);
      process.exit(1);
    }
    console.log(`check:claude-plugin: ${PLUGIN_DIR} matches skills/ and passes the directory's file rules`);
  } else if (command === 'pack') {
    const problems = check();
    if (problems.length) {
      console.error(`pack: fix these first\n  - ${problems.join('\n  - ')}`);
      process.exit(1);
    }
    const out = path.resolve(process.argv[3] ?? path.join(REPOSITORY_ROOT, 'dist/opf-chatgpt-plugin.zip'));
    const { bytes, files } = packOpenAI();
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, bytes);
    console.log(`pack: ${out} (${files.length} files, ${bytes.length} bytes) for platform.openai.com/plugins`);
  } else {
    console.error('usage: node scripts/claude-plugin.mjs sync|check|pack [out.zip]');
    process.exit(2);
  }
}
