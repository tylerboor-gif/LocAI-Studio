// v6.8.8.6 Gate 0 (item 1): the test files that failed in this branch's most recent finished sandbox run, so the next
// push's quick lane runs them again whatever that push changed.
//
// Cause (12-04, the GPT-6.2 Sol and Astra job, branch locai/job-job_mx9fic89_l0dw): run 47425541068 went green on a commit
// where tests/exact-models/frontier-contracts.ts was failing. The lane plans from the branch's last green commit, else the
// push's "before", and the repair did not touch that test's files, so the lane did not choose it.
//
// Run by sandbox-ci.yml before the probe stage (read-only: this workflow's run history and its kept artifacts):
//   node scripts/ci-last-failed.mjs        env GH_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL, BRANCH, GITHUB_RUN_ID,
//                                          RUNNER_TEMP; appends LOCAI_QUICK_CARRY=<paths> to GITHUB_ENV
// It never fails the job: anything it cannot read is said in the log and nothing is carried.
//
// "Finished" is a run with a verdict: success, failure or timed out. A cancelled run (a newer push cut it off) or a
// skipped one has none, so the run before it is read. A green last run carries nothing.
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const FINISHED = Object.freeze(['success', 'failure', 'timed_out']);
const TEST_PATH = /^(tests\/[A-Za-z0-9._@\-/]+\.(ts|tsx|mts|mjs)|scripts\/[A-Za-z0-9._@\-/]+\.test\.mjs)$/;

/** The branch's most recent finished run other than this one, from the API's list (newest first), or null. Pure. */
export function pickFinishedRun(runs, currentRunId = null) {
  const sorted = [...(runs ?? [])].sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
  return sorted.find(r => String(r.id) !== String(currentRunId ?? '') && r.status === 'completed' && FINISHED.includes(r.conclusion)) ?? null;
}

/** The failed test files a finished run kept: the quick lane's own list (quick-lane-failed.json, every file) and the
 *  receipt's failing files of every step (fail1 … fail10). Test paths only, each once, sorted. Pure. */
export function failedFilesOf({ failedList = null, receipt = null } = {}) {
  const out = new Set();
  for (const f of failedList?.files ?? []) if (TEST_PATH.test(String(f))) out.add(String(f));
  for (const r of receipt?.results ?? []) {
    if (r?.status !== 'fail') continue;
    for (const [k, v] of Object.entries(r.detail ?? {})) if (/^fail\d+$/.test(k) && TEST_PATH.test(String(v))) out.add(String(v));
  }
  return [...out].sort();
}

async function main(env = process.env) {
  const say = (s) => console.log(s);
  const done = (files, why) => {
    say(why);
    if (files.length) say(`Carried to this run's quick lane (${files.length}):\n${files.map(f => `  ${f}`).join('\n')}`);
    if (env.GITHUB_ENV) appendFileSync(env.GITHUB_ENV, `LOCAI_QUICK_CARRY=${files.join(',')}\n`);
    return 0;
  };
  const { GH_TOKEN: token, GITHUB_REPOSITORY: repo, GITHUB_API_URL: api = 'https://api.github.com', BRANCH: branch, GITHUB_RUN_ID: runId, RUNNER_TEMP: temp = '/tmp' } = env;
  if (!token || !repo || !branch) return done([], 'No token, repository or branch: nothing carried.');
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };
  const get = async (path) => { const r = await fetch(`${api}${path}`, { headers }); if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`); return r.json(); };
  try {
    const list = await get(`/repos/${repo}/actions/workflows/sandbox-ci.yml/runs?branch=${encodeURIComponent(branch)}&event=push&status=completed&per_page=30`);
    const run = pickFinishedRun(list.workflow_runs, runId);
    if (!run) return done([], `No finished sandbox run on ${branch} before this one: nothing carried.`);
    const named = `run ${run.id} on ${String(run.head_sha).slice(0, 8)} (${run.conclusion})`;
    if (run.conclusion === 'success') return done([], `This branch's last finished sandbox run is ${named}: nothing failed, nothing carried.`);
    const arts = await get(`/repos/${repo}/actions/runs/${run.id}/artifacts?per_page=30`);
    const art = (arts.artifacts ?? []).find(a => String(a.name).startsWith('locai-sandbox-') && !a.expired);
    if (!art) return done([], `This branch's last finished sandbox run is ${named}, and it kept no receipt artifact: nothing carried (its failures are not known here).`);
    const r = await fetch(`${api}/repos/${repo}/actions/artifacts/${art.id}/zip`, { headers });
    if (!r.ok) return done([], `${named}: its artifact could not be downloaded (HTTP ${r.status}): nothing carried.`);
    const dir = join(temp, 'locai-last-failed'); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    const zip = join(dir, 'artifact.zip'); writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
    const unzip = spawnSync('unzip', ['-o', '-q', zip, '-d', dir], { encoding: 'utf8' });
    if (unzip.status !== 0) return done([], `${named}: its artifact could not be unpacked (${(unzip.stderr || unzip.error?.message || 'unzip failed').trim()}): nothing carried.`);
    const read = (name) => { const p = join(dir, name); try { return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; } catch { return null; } };
    const failedList = read('quick-lane-failed.json'), receipt = read('receipt.json');
    const files = failedFilesOf({ failedList, receipt });
    rmSync(dir, { recursive: true, force: true });
    if (!failedList && !receipt) return done([], `${named}: its artifact holds neither the quick lane's failed list nor a receipt (the run may have been cut off): nothing carried.`);
    return done(files, `This branch's last finished sandbox run is ${named}: ${files.length} failed test file(s)${failedList ? '' : ' (from its receipt; it kept no full list, so at most ten per step)'}.`);
  } catch (e) {
    return done([], `The branch's last finished sandbox run could not be read (${e?.message ?? e}): nothing carried.`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(await main());
