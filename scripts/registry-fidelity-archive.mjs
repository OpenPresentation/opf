import {LOCKS, parseLock, restore} from './fetch-assets.mjs';
import {execFileSync, spawnSync} from 'node:child_process';
import path from 'node:path';
import {tar} from './archive-tar.mjs';

// Test support comes from the same immutable source as its tests. Runtime dist
// remains the separately verified registry installation linked by the caller.
// `prefix` is the package's directory inside the checkout (MR-34: `packages/render` in this repository, where the old
// repositories' commits are imported under packages/<directory>/); without it the package is the checkout's root.
// `folders` are the package's directories to take: its tests and the scripts they import, unless named (since 0.38.1 the PPTX smoke
// test imports scripts/pptxgenjs-package.mjs).
export function archiveRegistryFidelity({checkout, ref, repo, directory, prefix = '', source, folders = ['opf-render','opf-pptx'].includes(repo)?['test','scripts']:['test']}) {
 const archive=path.join(directory,'tests.tar');
 const base=prefix?prefix.replace(/\/+$/,'')+'/':'';
 execFileSync('git',['archive',ref,...folders.map(folder=>base+folder),'--output',archive],{cwd:checkout});
 tar(archive,'-xf',['-C',directory,...(prefix?['--strip-components',String(base.split('/').length-1)]:[])]);
 // Released tests use the asset locks from their own commit, never today's fixtures.
 for (const name of prefix ? LOCKS : []) {
   if (spawnSync('git', ['cat-file', '-e', ref + ':scripts/' + name], {cwd:checkout}).status !== 0) continue;
   const lock = parseLock(execFileSync('git', ['show', ref + ':scripts/' + name], {cwd:checkout, encoding:'utf8', maxBuffer:8*1024*1024}));
   lock.files = new Map([...lock.files].filter(([file]) => folders.some(folder => file.startsWith(base+folder+'/'))).map(([file, hash]) => [file.slice(base.length), hash]));
   restore({...lock, prefix: base}, directory, source);
 }
 return archive;
}
