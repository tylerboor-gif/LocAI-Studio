// v6.8.8.6 Gate 0 (item 1): the test files that failed in this branch's most recent finished sandbox run, so the next
// push's quick lane runs them again whatever that push changed.
//
// Cause (12-04, the GPT-6.2 Sol and Astra job, branch locai/job-job_mx9fic89_l0dw): run 47425541068 went green on a commit
// where tests/exact-models/frontier-contracts.ts was failing. The lane plans from the branch's last green commit, else the
// push's "before", and the repair did not touch that test's files, so the lane did not choose it.
//
// Run by sandbox-ci.yml before the probe stage (read-only: this workflow's run history and its kept artifacts):
//   node scripts/ci-last-failed.mjs        env GH_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL, BRANCH, GITHUB_RUN_ID,
//                                          RUNNER_TEMP; appends LOCAI_QUICK_GREEN_BASE=<sha|none> and
//                                          LOCAI_QUICK_CARRY=<paths> to GITHUB_ENV
// It never fails the job: anything it cannot read is said in the log and nothing is carried.
//
// "Finished" is a run with a verdict: success, failure or timed out. A cancelled run (a newer push cut it off) or a
// skipped one has none, so the run before it is read. A green last run carries nothing.
//
// v6.8.8.6 session 1 close: it also chooses the quick lane's base (LOCAI_QUICK_GREEN_BASE, ci-quick-lane.mjs). Run
// 47562079350 was green on a branch whose gates were all pushed with [skip ci]: its lane planned from the push's "before"
// and tested none of them, and the next run would have planned from it. A green run is a base only when its own lane
// covered back to where the branch left main (its kept quick-lane-failed.json says `covers: true`); with none, `none`,
// and the lane plans from where the branch left main. Unreadable history: empty, and the lane keeps the push's "before".
// v6.8.8.8 session 7B (C2): a red run whose lane completed and covered the branch is a base too (see baseOf).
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

/* v6.8.8.8 s7B (C2): a red run's passes count. Run 48997211178 (4cfb62c3) went red on one check while its quick lane ran
   and covered the branch; the fix aa852729 changed four .md files, yet its lane planned from the green run before and
   ran again everything since. A finished run (green or red) whose quick lane completed and covered the branch is a base;
   a red base's failed files are carried, so what failed and what changed since are what runs again. */
/** The finished runs that may be the lane's base (green or red), newest first (at most `max`), other than this one. Pure. */
export function baseCandidates(runs, currentRunId = null, max = 5) {
  return [...(runs ?? [])].sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))
    .filter(r => String(r.id) !== String(currentRunId ?? '') && r.status === 'completed' && FINISHED.includes(r.conclusion)).slice(0, max);
}
/** Did that run's lane complete and cover everything since the branch left main (so its commit may be the next lane's
 *  base)? The lane's failed list is written only once the lane has finished its report. Pure. */
export const coversBranch = (failedList) => failedList?.covers === true;
/** Whether a finished run is a base, and what it carries: a red base carries its failed files. `kept`: its kept files
 *  (failedList, receipt) or `{ why }`. Pure. */
export function baseOf(run, kept) {
  if (!kept || kept.why) return { base: false, carry: [], why: kept?.why ?? 'its kept files could not be read' };
  if (!coversBranch(kept.failedList)) return { base: false, carry: [], why: kept.failedList ? 'its lane covered only its own push' : 'its quick lane did not complete' };
  return { base: true, carry: run?.conclusion === 'success' ? [] : failedFilesOf(kept), why: null };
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
  const out = (k, v) => { if (env.GITHUB_ENV) appendFileSync(env.GITHUB_ENV, `${k}=${v}\n`); };
  const { GH_TOKEN: token, GITHUB_REPOSITORY: repo, GITHUB_API_URL: api = 'https://api.github.com', BRANCH: branch, GITHUB_RUN_ID: runId, RUNNER_TEMP: temp = '/tmp' } = env;
  if (!token || !repo || !branch) { say('No token, repository or branch: nothing carried; the lane plans from the push\'s "before".'); out('LOCAI_QUICK_CARRY', ''); return 0; }
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };
  const get = async (path) => { const r = await fetch(`${api}${path}`, { headers }); if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`); return r.json(); };
  const named = (run) => `run ${run.id} on ${String(run.head_sha).slice(0, 8)} (${run.conclusion})`;
  /** A run's kept files: the lane's failed list and the receipt. Null with the reason when they cannot be read. */
  const kept = async (run) => {
    const arts = await get(`/repos/${repo}/actions/runs/${run.id}/artifacts?per_page=30`);
    const art = (arts.artifacts ?? []).find(a => String(a.name).startsWith('locai-sandbox-') && !a.expired);
    if (!art) return { why: 'it kept no receipt artifact' };
    const r = await fetch(`${api}/repos/${repo}/actions/artifacts/${art.id}/zip`, { headers });
    if (!r.ok) return { why: `its artifact could not be downloaded (HTTP ${r.status})` };
    const dir = join(temp, `locai-last-runs-${run.id}`); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    try {
      const zip = join(dir, 'artifact.zip'); writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
      const unzip = spawnSync('unzip', ['-o', '-q', zip, '-d', dir], { encoding: 'utf8' });
      if (unzip.status !== 0) return { why: `its artifact could not be unpacked (${(unzip.stderr || unzip.error?.message || 'unzip failed').trim()})` };
      const read = (name) => { const p = join(dir, name); try { return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; } catch { return null; } };
      return { failedList: read('quick-lane-failed.json'), receipt: read('receipt.json') };
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  let list;
  try { list = await get(`/repos/${repo}/actions/workflows/sandbox-ci.yml/runs?branch=${encodeURIComponent(branch)}&event=push&status=completed&per_page=30`); }
  catch (e) { say(`The branch's sandbox runs could not be read (${e?.message ?? e}): nothing carried; the lane plans from the push's "before".`); out('LOCAI_QUICK_CARRY', ''); return 0; }
  // The lane's base: the newest finished run (green or red, C2) whose own lane completed and covered the whole branch, else
  // where the branch left main. A red base's failed files run again.
  let green = 'none', baseCarry = [];
  for (const run of baseCandidates(list.workflow_runs, runId)) {
    try {
      const b = baseOf(run, await kept(run));
      if (b.base) { green = run.head_sha; baseCarry = b.carry; say(`Base: the last sandbox run on ${branch} whose quick lane covered the whole branch: ${named(run)}${b.carry.length ? `; its ${b.carry.length} failed test file(s) run again` : ''}`); break; }
      say(`${named(run)} is not a base: ${b.why}.`);
    } catch (e) { say(`${named(run)} could not be read (${e?.message ?? e}); it is not a base.`); }
  }
  if (green === 'none') say(`No finished sandbox run on ${branch} covered the whole branch: the lane plans from where the branch left main.`);
  out('LOCAI_QUICK_GREEN_BASE', green);
  // The failed files of the branch's last finished run run again (and a red base's).
  const done = (files, why) => {
    say(why);
    files = [...new Set([...files, ...baseCarry])].sort();
    if (files.length) say(`Carried to this run's quick lane (${files.length}):\n${files.map(f => `  ${f}`).join('\n')}`);
    out('LOCAI_QUICK_CARRY', files.join(','));
    return 0;
  };
  try {
    const run = pickFinishedRun(list.workflow_runs, runId);
    if (!run) return done([], `No finished sandbox run on ${branch} before this one: nothing carried.`);
    if (run.conclusion === 'success') return done([], `This branch's last finished sandbox run is ${named(run)}: nothing failed, nothing carried.`);
    const k = await kept(run);
    if (k.why) return done([], `This branch's last finished sandbox run is ${named(run)}, and ${k.why}: nothing carried (its failures are not known here).`);
    const { failedList, receipt } = k;
    if (!failedList && !receipt) return done([], `${named(run)}: its artifact holds neither the quick lane's failed list nor a receipt (the run may have been cut off): nothing carried.`);
    const files = failedFilesOf({ failedList, receipt });
    return done(files, `This branch's last finished sandbox run is ${named(run)}: ${files.length} failed test file(s)${failedList ? '' : ' (from its receipt; it kept no full list, so at most ten per step)'}.`);
  } catch (e) {
    return done([], `The branch's last finished sandbox run could not be read (${e?.message ?? e}): nothing carried.`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(await main());
