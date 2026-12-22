#!/usr/bin/env node
// RR-46: changelog fragments. One file per change in `changes/<slug>.md` instead of an edit to the shared
// `## Unreleased` block, so two pull requests never conflict on CHANGELOG.md. A release-prep pull request runs
// `assemble`, which moves the fragments into a new release section and deletes them.
//
//   node scripts/changelog-fragments.mjs check                         validate every fragment (CI)
//   node scripts/changelog-fragments.mjs assemble --version X.Y.Z      move the fragments into CHANGELOG.md
//        [--package <name>] [--date YYYY-MM-DD] [--summary "<text>"] [--dry-run]
//   node scripts/changelog-fragments.mjs warn-missing --base <ref>     warn (never fail) when code changed
//                                                                      and the pull request has no fragment
//   node scripts/changelog-fragments.mjs warn-native [--base <ref>]   warn (never fail) about a new fragment that touches the
//                                                                      exported file and has no `native` key (NT-07)
// Every command takes --dir <directory>: the directory whose changes/ and changelog files are used (default the current one).
//
// Fragment format (changes/README.md):
//   ---
//   type: added | changed | fixed
//   packages: [opf]            (only in a repository with several changelogs; see changes/config.json)
//   drawing: ["layouts:hero"]  (MR-35, gallery fragments only: the existing records that now draw differently or are gone)
//   tour: [technical/relationship-charts#1]   (optional public example slides for the post-publication feature tour)
//   native: [coverage-charts#16]   (NT-07, optional: the slides that show the change in the exported file; or `native: none` + `native-reason: ...`)
//   ---
//   RR-17 (what and why): the text of one CHANGELOG bullet, without the leading "- ".
//
// One copy serves every package of the monorepo (the siblings' copies were identical to this one). Plain Node, no dependencies.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const TYPES = ['added', 'changed', 'fixed'];
const DEFAULT_CONFIG = { default: '', targets: { '': 'CHANGELOG.md' }, codePaths: ['src/'] };
const KEYS = new Set(['type', 'packages', 'drawing', 'native', 'native-reason', 'tour']);

// NT-07: `native: [deck#slide, ...]` names the slides that show the change in the exported file (a qualification deck id or an
// example path under examples/ without its extension, then a positive whole slide number); `native: none` needs `native-reason`.
const NATIVE_ENTRY = /^([A-Za-z0-9][A-Za-z0-9._/-]*)#([1-9][0-9]*)$/;
// A fragment that touches the exported file: it names pptx, opf or gallery and is changed or fixed, or it adds to pptx.
export function touchesExport(fragment) {
  const has = (...names) => fragment.packages.some((p) => names.includes(p));
  return fragment.type === 'added' ? has('pptx') : has('pptx', 'opf', 'gallery');
}

// MR-35: the record kinds of the gallery catalog a `drawing` entry may name (`<kind>:<id>`): the eight record kinds and the three
// display kinds of `catalogDisplay`. scripts/gallery-stability.mjs compares exactly these.
export const DRAWING_KINDS = ['layouts', 'themes', 'colorSchemes', 'fontSchemes', 'narratives', 'audiences', 'purposes', 'tones', 'chartTypes', 'languages', 'socialPlatforms'];
const DRAWING_ENTRY = /^([A-Za-z]+):([A-Za-z0-9][A-Za-z0-9._-]*)$/;

// Splits a flow list such as `["layouts:hero", "themes:night"]` or `[a, b]` into its entries (quotes optional).
function flowList(text) {
  const list = /^\[(.*)\]$/.exec(text);
  if (!list) return null;
  return list[1].split(',').map((entry) => entry.trim().replace(/^(["'])(.*)\1$/, '$2')).filter(Boolean);
}

export function loadConfig(root) {
  const file = path.join(root, 'changes', 'config.json');
  if (!existsSync(file)) return DEFAULT_CONFIG;
  const config = JSON.parse(readFileSync(file, 'utf8'));
  return { ...DEFAULT_CONFIG, ...config };
}

// Parses `---` front matter of `type`, `packages` and `drawing` (flow lists) and returns the entry text.
export function parseFragment(name, text, config = DEFAULT_CONFIG) {
  const fail = (message) => {
    throw new Error(`changes/${name}: ${message}`);
  };
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text);
  if (!match) fail('missing front matter (--- type: added|changed|fixed ---)');
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim()) continue;
    const pair = /^([a-z][a-z-]*):\s*(.*?)\s*$/.exec(line);
    if (!pair || !KEYS.has(pair[1])) fail(`unknown front matter line "${line}" (allowed keys: ${[...KEYS].join(', ')})`);
    if (pair[1] in meta) fail(`duplicate key "${pair[1]}"`);
    meta[pair[1]] = pair[2];
  }
  if (!TYPES.includes(meta.type)) fail(`type must be one of ${TYPES.join(', ')} (got "${meta.type ?? ''}")`);
  let packages = [];
  if ('packages' in meta) {
    const list = /^\[(.*)\]$/.exec(meta.packages);
    if (!list) fail('packages must be a list such as [opf] or []');
    packages = list[1].split(',').map((entry) => entry.trim()).filter(Boolean);
  }
  const known = Object.keys(config.targets);
  if (known.length === 1 && known[0] === '') {
    if (packages.length) fail('this repository has one changelog; drop "packages"');
  } else {
    for (const pkg of packages) if (!known.includes(pkg)) fail(`unknown package "${pkg}" (known: ${known.join(', ')})`);
    if (new Set(packages).size !== packages.length) fail('duplicate package');
  }
  // MR-35: `drawing` declares the existing gallery records (and removed ids) that the change makes draw differently.
  let drawing = [];
  if ('drawing' in meta) {
    const entries = flowList(meta.drawing);
    if (!entries) fail('drawing must be a list such as ["layouts:hero", "themes:night"]');
    if (!entries.length) fail('drawing is empty; drop the line when no existing record changes');
    if (!packages.includes('gallery')) fail('drawing belongs to a gallery change: add gallery to "packages"');
    for (const entry of entries) {
      const parts = DRAWING_ENTRY.exec(entry);
      if (!parts) fail(`drawing entry "${entry}" is not <kind>:<id> (for example layouts:hero)`);
      if (!DRAWING_KINDS.includes(parts[1])) fail(`drawing entry "${entry}" names an unknown kind (known: ${DRAWING_KINDS.join(', ')})`);
    }
    if (new Set(entries).size !== entries.length) fail('duplicate drawing entry');
    drawing = entries;
  }
  // NT-07: `native` lists the slides that show the change in the exported file, or is `none` with a `native-reason`.
  let native = null;
  let nativeReason = '';
  if ('native-reason' in meta) {
    nativeReason = meta['native-reason'].replace(/^(["'])(.*)\1$/, '$2');
    if (meta.native !== 'none') fail('native-reason belongs to "native: none"');
    if (!nativeReason) fail('native-reason is empty; write one sentence');
  }
  if ('native' in meta) {
    if (meta.native === 'none') {
      if (!nativeReason) fail('"native: none" needs native-reason: <one sentence>');
      native = [];
    } else {
      const entries = flowList(meta.native);
      if (!entries?.length) fail('native must be a list such as [coverage-charts#16, chart-type-sampler#1] or none');
      native = entries.map((entry) => {
        const parts = NATIVE_ENTRY.exec(entry);
        if (!parts) fail(`native entry "${entry}" is not <deck>#<slide> with a positive whole slide number (for example coverage-charts#16)`);
        return { deck: parts[1], slide: Number(parts[2]) };
      });
      if (new Set(entries).size !== entries.length) fail('duplicate native entry');
    }
  }
  // Tour selections name public JSON examples directly. They never register native test cases.
  let tour;
  if ('tour' in meta) {
    const entries = flowList(meta.tour);
    if (!entries?.length) fail('tour must list public example slides such as [technical/relationship-charts#1]');
    if (new Set(entries).size !== entries.length) fail('duplicate tour entry');
    tour = entries.map((entry) => {
      const parts = NATIVE_ENTRY.exec(entry);
      if (!parts || !Number.isSafeInteger(Number(parts[2])) || parts[1].split('/').some((part) => !part || part === '.' || part === '..') ||
          parts[1].startsWith('examples/') || parts[1].endsWith('.opf.json')) {
        fail(`tour entry "${entry}" must be an example path without examples/ or .opf.json followed by #<slide>`);
      }
      return { deck: parts[1], slide: Number(parts[2]) };
    });
  }
  const body = match[2].replace(/^\s*\n/, '').replace(/\s+$/, '');
  if (!body.trim()) fail('empty entry');
  if (/^\s*[-*]\s/.test(body)) fail('write the entry text without the leading "- "');
  return { slug: name.replace(/\.md$/, ''), type: meta.type, packages, drawing, native, nativeReason, ...(tour && { tour }), body };
}

// Report stale selections to the author. The site reviews coverage after publication.
export function tourWarnings(root, fragments) {
  const warnings = [];
  const decks = new Map();
  for (const fragment of fragments) {
    for (const { deck, slide } of fragment.tour ?? []) {
      if (!decks.has(deck)) {
        let slides;
        try {
          const base = realpathSync(path.join(root, 'examples'));
          const file = realpathSync(path.join(base, deck + '.opf.json'));
          if (file.startsWith(base + path.sep)) slides = JSON.parse(readFileSync(file, 'utf8')).slides;
        } catch {
          // A missing or unreadable example cannot supply a public slide.
        }
        decks.set(deck, Array.isArray(slides) ? slides : []);
      }
      const selected = decks.get(deck)[slide - 1];
      if (!selected || selected.hidden) warnings.push(`changes/${path.basename(fragment.file)}: tour slide ${deck}#${slide} is unavailable or hidden`);
    }
  }
  return warnings;
}

// NT-07: the decks a `native` entry may name: the ids of the qualification manifest, or an example path under examples/.
export function nativeDeckExists(root, deck) {
  const manifest = path.join(root, 'scripts', 'native-acceptance', 'qualification', 'manifest.json');
  if (existsSync(manifest)) {
    try {
      if (JSON.parse(readFileSync(manifest, 'utf8')).decks?.some((d) => d.id === deck)) return true;
    } catch {
      // an unreadable manifest is reported by its own check; fall through to the examples
    }
  }
  return ['.opf.json', '.opf.md', '.json', '.md'].some((ext) => existsSync(path.join(root, 'examples', `${deck}${ext}`)));
}

export function unknownNativeDecks(root, fragments) {
  const problems = [];
  for (const fragment of fragments) {
    for (const { deck } of fragment.native ?? []) {
      if (!nativeDeckExists(root, deck)) problems.push(`changes/${path.basename(fragment.file)}: native deck "${deck}" is neither a qualification deck id nor an example under examples/`);
    }
  }
  return problems;
}

// For the native-app runner (`pnpm native`): the slides of every unreleased fragment that names some.
export function nativeSlides(root = process.cwd()) {
  const out = [];
  for (const fragment of readFragments(root)) {
    for (const { deck, slide } of fragment.native ?? []) out.push({ fragment: fragment.slug, deck, slide });
  }
  return out;
}

// Fragments that touch the exported file and say nothing about native apps, among the files added on this branch.
export function missingNative(fragments) {
  return fragments.filter((f) => touchesExport(f) && f.native === null);
}

export function readFragments(root, config = loadConfig(root)) {
  const dir = path.join(root, 'changes');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md') && name.toLowerCase() !== 'readme.md')
    .sort()
    .map((name) => ({ file: path.join(dir, name), ...parseFragment(name, readFileSync(path.join(dir, name), 'utf8'), config) }));
}

// Entries for one target: fragments naming it, plus (for the default target) fragments naming no package.
export function selectFragments(fragments, pkg, config) {
  return fragments.filter((f) => f.packages.includes(pkg) || (f.packages.length === 0 && pkg === config.default));
}

// MR-13: a fragment may name a package only when that package's changelog is in the repository, so a fragment for a
// package that has not been imported yet fails `check` instead of failing the release-prep assemble. Fragments naming
// no package go to the default target.
export function missingChangelogs(root, fragments, config) {
  const missing = [];
  for (const fragment of fragments) {
    for (const pkg of fragment.packages.length ? fragment.packages : [config.default]) {
      const target = config.targets[pkg];
      if (target !== undefined && !existsSync(path.join(root, target))) missing.push(`changes/${path.basename(fragment.file)}: package "${pkg}" has no changelog at ${target}`);
    }
  }
  return missing;
}

export function orderFragments(fragments) {
  const rank = (f) => TYPES.indexOf(f.type);
  return [...fragments].sort((a, b) => rank(a) - rank(b) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

// Splits a section body into bullets (a "- " at column 0 starts one); the rest is kept inside its bullet.
export function splitBullets(body) {
  const bullets = [];
  let intro = '';
  for (const line of body.split('\n')) {
    if (line.startsWith('- ')) bullets.push(line.slice(2));
    else if (bullets.length) bullets[bullets.length - 1] += `\n${line}`;
    else intro += `${line}\n`;
  }
  return { intro: intro.trim(), bullets: bullets.map((b) => b.replace(/\s+$/, '')) };
}

// Takes the changelog text and returns { text, leftover }: a new release section sits under `## Unreleased`,
// which stays as an empty heading; bullets someone still wrote under Unreleased by hand go into the new section.
export function assembleChangelog(text, { version, date, summary = '', entries }) {
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error(`"${version}" is not a semantic version`);
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const heading = /^## (.*)$/;
  const sections = [];
  lines.forEach((line, index) => {
    const m = heading.exec(line);
    if (m) sections.push({ title: m[1].trim(), index });
  });
  if (sections.some((s) => s.title === version || s.title.startsWith(`${version} `))) {
    throw new Error(`CHANGELOG already has a section for ${version}`);
  }
  const unreleased = sections.findIndex((s) => /^unreleased$/i.test(s.title));
  let head;
  let leftoverBody = '';
  let rest;
  if (unreleased >= 0) {
    const start = sections[unreleased].index;
    const end = sections[unreleased + 1]?.index ?? lines.length;
    head = lines.slice(0, start);
    leftoverBody = lines.slice(start + 1, end).join('\n').trim();
    rest = lines.slice(end);
  } else {
    const first = sections[0]?.index ?? lines.length;
    head = lines.slice(0, first);
    rest = lines.slice(first);
  }
  const { intro, bullets: leftover } = splitBullets(leftoverBody);
  if (intro) throw new Error('text under ## Unreleased that is not a bullet; move it into a fragment or pass --summary');
  const previous = rest.join('\n').split(/\n## /)[0];
  const loose = /^- .*\n\n- /m.test(previous);
  const bullets = [...leftover, ...entries.map((e) => e.body)];
  // MR-40: a package with no change still gets its section when the release passes a summary ("released with the set").
  if (!bullets.length && !summary.trim()) throw new Error('nothing to assemble: no fragments and nothing under ## Unreleased');
  const title = `## ${version}${date ? ` (${date})` : ''}`;
  const section = [title, '', ...(summary ? [summary.trim(), ...(bullets.length ? [''] : [])] : []), ...(bullets.length ? [bullets.map((b) => `- ${b}`).join(loose ? '\n\n' : '\n')] : [])];
  const trimmedHead = head.join('\n').replace(/\s+$/, '');
  const base = `${trimmedHead}\n\n## Unreleased`;
  const tail = rest.join('\n').replace(/^\n+/, '');
  return { text: `${base}\n\n${section.join('\n')}\n${tail ? `\n${tail}` : ''}`.replace(/\n*$/, '\n'), leftover: leftover.length };
}

// Rewrites a fragment so it no longer names `pkg`; returns null when nothing is left to assemble.
export function withoutPackage(fragmentText, pkg) {
  const match = /^(---\r?\n)([\s\S]*?)(\r?\n---\r?\n[\s\S]*)$/.exec(fragmentText);
  let remaining = 0;
  const meta = match[2].replace(/^packages:\s*\[(.*)\]\s*$/m, (_, list) => {
    const rest = list.split(',').map((x) => x.trim()).filter((x) => x && x !== pkg);
    remaining = rest.length;
    return `packages: [${rest.join(', ')}]`;
  });
  // The `drawing` declaration belongs to the gallery changelog (MR-35): once that one is assembled it goes too.
  const kept = pkg === 'gallery' ? meta.replace(/^drawing:.*\r?\n?/m, '').replace(/\r?\n$/, '') : meta;
  return remaining ? `${match[1]}${kept}${match[3]}` : null;
}

export function assemble(root, options, write = true) {
  const config = loadConfig(root);
  const pkg = options.package ?? config.default;
  if (!(pkg in config.targets)) throw new Error(`unknown package "${pkg}" (known: ${Object.keys(config.targets).join(', ')})`);
  const fragments = readFragments(root, config);
  const picked = orderFragments(selectFragments(fragments, pkg, config));
  const file = path.join(root, config.targets[pkg]);
  // MR-35: the gallery's bullet lists the declared ids, which is how its release notes carry the drawing changes.
  const entries = picked.map((f) => (pkg === 'gallery' && f.drawing.length ? { ...f, body: `${f.body}\n  Drawing change (existing records that draw differently or are gone): ${f.drawing.map((id) => `\`${id}\``).join(', ')}.` } : f));
  const { text, leftover } = assembleChangelog(readFileSync(file, 'utf8'), { ...options, entries });
  if (write) {
    writeFileSync(file, text);
    for (const fragment of picked) {
      const left = fragment.packages.length > 1 ? withoutPackage(readFileSync(fragment.file, 'utf8'), pkg) : null;
      if (left) writeFileSync(fragment.file, left);
      else unlinkSync(fragment.file);
    }
  }
  return { file, text, fragments: picked.length, leftover };
}

// True when a changed file is package code the changelog should mention.
export function needsFragment(changedFiles, config = DEFAULT_CONFIG) {
  const touchesCode = changedFiles.some((f) => config.codePaths.some((prefix) => f.startsWith(prefix)));
  const hasFragment = changedFiles.some((f) => /^changes\/(?!README\.md$)[^/]+\.md$/i.test(f));
  const touchesChangelog = changedFiles.some((f) => Object.values(config.targets).includes(f));
  return touchesCode && !hasFragment && !touchesChangelog;
}

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) out._.push(arg);
    else if (arg === '--dry-run') out.dryRun = true;
    else out[arg.slice(2)] = argv[++i];
  }
  return out;
}

function main(argv) {
  const [command] = argv;
  const options = args(argv.slice(1));
  const root = path.resolve(options.dir ?? process.cwd());
  const config = loadConfig(root);
  if (command === 'check') {
    const fragments = readFragments(root, config);
    const missing = [...missingChangelogs(root, fragments, config), ...unknownNativeDecks(root, fragments)];
    if (missing.length) throw new Error(missing.join('\n'));
    for (const message of tourWarnings(root, fragments)) console.warn('warning: ' + message);
    console.log(`changes/: ${fragments.length} fragment(s) valid`);
    return 0;
  }
  if (command === 'assemble') {
    if (!options.version) throw new Error('Usage: assemble --version X.Y.Z [--package <name>] [--date YYYY-MM-DD] [--summary "<text>"] [--dry-run]');
    const date = options.date ?? new Date().toISOString().slice(0, 10);
    const result = assemble(root, { version: options.version, date, summary: options.summary ?? '', package: options.package }, !options.dryRun);
    console.log(`${options.dryRun ? 'would assemble' : 'assembled'} ${result.fragments} fragment(s) and ${result.leftover} Unreleased bullet(s) into ${path.relative(root, result.file)} ${options.version}`);
    if (options.dryRun) console.log(result.text.split('\n## ')[2] ? `## ${result.text.split('\n## ')[2]}` : '');
    return 0;
  }
  if (command === 'warn-missing') {
    if (!options.base) throw new Error('Usage: warn-missing --base <ref>');
    const changed = execFileSync('git', ['diff', '--name-only', '--relative', `${options.base}...HEAD`], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
    if (needsFragment(changed, config)) {
      console.log('::warning title=No changelog fragment::This pull request changes package code but adds no changes/<slug>.md. Add a fragment if the change is user-facing (see changes/README.md); ignore this for internal changes.');
    } else {
      console.log('changelog fragment check: nothing to warn about');
    }
    return 0;
  }
  if (command === 'warn-native') {
    const base = options.base ?? 'origin/main';
    const git = (...a) => spawnSync('git', ['-c', 'core.quotepath=off', ...a], { cwd: root, encoding: 'utf8' });
    const mergeBase = git('merge-base', base, 'HEAD');
    if (mergeBase.status !== 0) {
      console.log(`native fragment check: no ${base} to compare with; skipped`);
      return 0;
    }
    const names = new Set();
    for (const a of [['diff', '--name-only', '--relative', '--diff-filter=A', mergeBase.stdout.trim(), '--', 'changes'], ['ls-files', '--others', '--exclude-standard', '--', 'changes']]) {
      for (const line of git(...a).stdout.split('\n').filter(Boolean)) names.add(path.basename(line));
    }
    const added = readFragments(root, config).filter((f) => names.has(path.basename(f.file)));
    const missing = missingNative(added);
    for (const f of missing) {
      const message = `changes/${f.slug}.md: this change touches the exported file; add native: [deck#slide] naming the slide that shows it, or native: none with native-reason (see changes/README.md)`;
      console.log(process.env.GITHUB_ACTIONS ? `::warning file=changes/${f.slug}.md,title=No native slide::${message}` : `warning: ${message}`);
    }
    if (!missing.length) console.log('native fragment check: nothing to warn about');
    return 0;
  }
  throw new Error('Usage: changelog-fragments.mjs check | assemble --version X.Y.Z | warn-missing --base <ref> | warn-native --base <ref> [--dir <directory>]');
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
// Keeps the module path available to tests that spawn the CLI.
export const SCRIPT = fileURLToPath(import.meta.url);
