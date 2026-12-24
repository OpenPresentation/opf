#!/usr/bin/env node
// One long gate per commit. release.yml's `plan` job asks this script whether the slow set (nightly.yml: Windows, macOS, Node 22 and
// 26, the packed-install, registry and npm 12 consumers) has already passed on exactly the commit being released. If it has, the
// `gate` job is not run again: a Nightly, the dry run and the real release used to run the same 40 or so jobs three times.
//
// What counts, and nothing else does (anything unreadable or unexpected means "run the gate"):
//   - a finished run of nightly.yml or release.yml for the same commit SHA, started by its schedule or by hand;
//   - the whole run ended in success;
//   - it really ran the set: every family of GATE_FAMILIES has a job, and all of them succeeded. A dry run that skipped the gate, or
//     that reused an earlier one, has no such jobs, so evidence is never passed on second hand and its age is never refreshed;
//   - it started at most MAX_AGE_HOURS ago (runner images and the registry move, the commit does not).
//
//   GH_TOKEN=... node scripts/release-gate.mjs --repo owner/name --sha <40 hex>
// Prints what it decided and writes `gate-run=<run URL, or empty>` to GITHUB_OUTPUT. Exit code 0 either way; 2 on wrong usage.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const MAX_AGE_HOURS = 48;
export const GATE_WORKFLOWS = ['nightly.yml', 'release.yml'];
/** The start of the names of the jobs that make up the gate (nightly.yml; a test keeps the two in step). Report-only jobs are not here. */
export const GATE_FAMILIES = [
  'CLI and core (windows',
  'CLI and core (macos',
  'Installed candidates (windows',
  'Installed candidates (macos',
  'pptx on Windows',
  'editor playground on macOS',
  'editor browser suites on Windows',
  'editor browser suites on Linux',
  'Node 22 ',
  'Node 26 ',
  'Packed install (Linux)',
  'Registry consumers',
  'npm 12',
  'Dependency audit',
];

/** A job of a called workflow is listed as "gate / <name>". */
const ownName = (name) => name.split(' / ').at(-1);

/** Why this run is not evidence for `sha`, or null when it is. `jobs` are the jobs of its latest attempt. */
export function refusal({ run, jobs, sha, now = Date.now(), maxAgeHours = MAX_AGE_HOURS }) {
  if (run?.head_sha !== sha) return 'it tested another commit';
  if (!['schedule', 'workflow_dispatch'].includes(run.event)) return `it was started by ${run.event}`;
  if (run.status !== 'completed' || run.conclusion !== 'success') return `it is ${run.conclusion ?? run.status}`;
  const age = (now - Date.parse(run.created_at)) / 3600000;
  if (!(age >= 0 && age <= maxAgeHours)) return `it is older than ${maxAgeHours} hours`;
  for (const family of GATE_FAMILIES) {
    const members = (jobs ?? []).filter((entry) => ownName(entry.name).startsWith(family));
    if (members.length === 0) return `it did not run "${family.trim()}"`;
    const bad = members.find((entry) => entry.conclusion !== 'success');
    if (bad) return `"${ownName(bad.name)}" is ${bad.conclusion ?? bad.status}`;
  }
  return null;
}

/** The first run that is evidence for `sha`. `api(path)` returns the parsed answer of the GitHub REST API. */
export function findEvidence({ repo, sha, api, now = Date.now(), log = () => {} }) {
  for (const workflow of GATE_WORKFLOWS) {
    let runs;
    try {
      runs = api(`repos/${repo}/actions/workflows/${workflow}/runs?head_sha=${sha}&status=success&per_page=50`).workflow_runs;
    } catch (error) {
      log(`${workflow}: the runs could not be read (${String(error.message).split('\n')[0]})`);
      continue;
    }
    for (const run of runs ?? []) {
      let reason;
      try {
        const jobs = [];
        for (let page = 1; ; page += 1) {
          const answer = api(`repos/${repo}/actions/runs/${run.id}/jobs?filter=latest&per_page=100&page=${page}`);
          jobs.push(...answer.jobs);
          if (jobs.length >= answer.total_count || answer.jobs.length === 0) break;
        }
        reason = refusal({ run, jobs, sha, now });
      } catch (error) {
        reason = `its jobs could not be read (${String(error.message).split('\n')[0]})`;
      }
      if (!reason) return run;
      log(`${run.html_url}: not used, ${reason}`);
    }
  }
  return null;
}

export function main(argv = process.argv.slice(2), env = process.env, api = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }))) {
  const value = (flag) => argv[argv.indexOf(flag) + 1];
  const [repo, sha] = ['--repo', '--sha'].map((flag) => (argv.includes(flag) ? value(flag) : ''));
  if (argv.length !== 4 || !/^[\w.-]+\/[\w.-]+$/u.test(repo ?? '') || !/^[0-9a-f]{40}$/u.test(sha ?? '')) throw new Error('usage: release-gate.mjs --repo owner/name --sha <40 hex>');
  const run = findEvidence({ repo, sha, api, log: console.log });
  const line = run ? `The gate already passed on ${sha.slice(0, 12)}: ${run.html_url} (${run.created_at}). It does not run again.` : `No earlier gate counts for ${sha.slice(0, 12)}: it runs now.`;
  console.log(line);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${line}\n`);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `gate-run=${run?.html_url ?? ''}\n`);
  return run;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(`release-gate: ${error.message ?? error}`);
    process.exitCode = 2;
  }
}
