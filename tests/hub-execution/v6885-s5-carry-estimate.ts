// v6.8.8.5 session 5, X4: "Carry onto the new tip" says what its press spends before it is pressed.
// The press starts a new job whose first act is a planning turn by the Lead. hubCommands.carryEstimate(jobId) prices that turn with the same
// planning figure the Revise button uses (estimatePlan, over the new job's own brief), and the thread's button shows it ("· plan est $…") in its
// text. Proves: the label comes from estimatePlan over the brief the press would start; it moves with the crew's models (it is a real figure, not
// a constant); asking for it starts nothing and spends nothing (no job, no ledger row, no provider request, no launcher call); the REAL
// HubThreadView button shows it before any press and pressing it is still what starts the job. Fixture is PR #122's shape (the F2 test's job).
// $0: no provider, no network, no clock.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createElement } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { role, heldEngine } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, getJobs, newJob, estimatePlan, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newBuildRecord } from '../../src/utils/hubBuild';
import { carryBrief } from '../../src/utils/hubCarryOnto';
import { makeBrief, briefGoal } from '../../src/utils/hubBrief';
import { formatUsd } from '../../src/utils/hubCost';
import { hubCommands } from '../../src/utils/hubCommands';
import { getLedger } from '../../src/utils/ledger';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { HubThreadView } from '../../src/components/HubThreadView';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};
const E = ['production-behavior', 'production-callsite'] as ['production-behavior', 'production-callsite'];
const STAGED = '9b59a307d647a535121df81756040617d48be624', TIP = '1f2e3d4' + 'c'.repeat(33), BRANCH = 'claude/trusting-bardeen-2ywdhk', ROOT = 'locai-studio-root';
const DIFF = Array.from({ length: 16 }, (_, i) => `--- a/src/f${i}.ts\n+++ b/src/f${i}.ts\n@@ -1,2 +1,3 @@\n context ${i}\n+added in f${i}\n`).join('');

let fetchCalls = 0;
globalThis.fetch = (async () => { fetchCalls++; throw new Error('no provider, no network'); }) as typeof fetch;
const launcherActions: string[] = [];
setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
  if (String(input).endsWith('/session')) return json({ ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } });
  const b = JSON.parse(String(init?.body)); launcherActions.push(b.action);
  return b.action === 'pr-state' ? json({ ok: true, value: { state: 'open', mergeable: false } }) : json({ ok: false, error: `unexpected ${b.action}`, code: 'refused' }, 400);
}) as typeof fetch);

function pr122(roles?: HubJob['roles']): HubJob {
  const j = newJob('Integrate gemini-4-neon into the Hub', '', 'Integrate gemini-4-neon.', { output: 'job', jobCeilingUsd: 3 } as never);
  j.id = 'job_old_carry';
  j.roles = roles ?? [role('lead', 'gpt', 'gpt-6.1-sol', { kind: 'lead', canWrite: false }), role('builder', 'anthropic', 'claude-opus-5-5'), role('checker', 'gemini', 'gemini-3.8-flash', { canWrite: false })];
  j.codeJob = { mode: 'fix', lane: 'ci-verified', source: { kind: 'root', rootId: ROOT }, staged: { at: 1, baseFingerprint: 'f', files: 3, label: 'self' },
    change: { id: 'c', kind: 'code-change', jobId: j.id, title: 't', revision: 1, files: Array.from({ length: 16 }, (_, i) => `~ src/f${i}.ts`), diffText: DIFF, diffHash: 'a1b2c3d4e5f6', checks: [], failingScripts: [], repairs: 0, ticketIds: [], createdAt: 1, updatedAt: 1 } } as never;
  j.build = { ...newBuildRecord(null, ROOT), base: { at: 1, branch: BRANCH, head: STAGED },
    events: [{ at: 5, kind: 'pr', text: 'Draft pull request #122 is open.', url: 'https://github.com/x/y/pull/122' }],
    pr: { at: 5, number: 122, url: 'https://github.com/x/y/pull/122', draft: true, target: BRANCH, branch: 'locai/job-x', sha: 'c'.repeat(40), targetMoved: { branch: BRANCH, from: STAGED, tip: TIP, commits: 36 }, mergeable: false } };
  j.acceptanceContract = { schema: 1, goal: j.goal, generatedBy: { provider: 'gemini', model: 'm', at: 1, artifactSeen: false }, criteria: ['It is listed.', 'It is priced.', 'Its request is built.'].map((statement, i) => ({ id: `AC-${i + 1}`, statement, evidenceKind: 'structural', verification: 'read the diff', required: true, mechanism: 'reviewer' })) } as never;
  return j;
}
/** The figure the press would be priced at, worked out here from the exported pieces: the brief the press starts, on this job's crew and folder. */
function expectedUsd(old: HubJob): number {
  const b = carryBrief(old), stored = makeBrief(b.ask, b.acceptance);
  return estimatePlan({ ...old, id: `${old.id}:carry-estimate`, name: b.name, goal: briefGoal(stored), brief: stored, pendingPlanRevision: undefined });
}

proves({ claim: undefined as never, id: 'v6885.s5.x4.carry_estimate_is_the_planning_figure_for_the_new_jobs_own_brief', evidence: E, sourceRef: 'hubCommands.carryEstimate / hubJob.estimatePlan' }, () => {
  const old = pr122(); setJobs([old]);
  const r = hubCommands(heldEngine().deps).carryEstimate(old.id);
  assert.equal(r.ok, true, r.reason);
  assert.ok(Number.isFinite(r.usd) && r.usd! > 0, `a positive figure, was ${r.usd}`);
  assert.equal(r.usd, expectedUsd(old), 'the same figure estimatePlan gives for the new job\'s brief on this crew');
  assert.equal(r.label, `est ${formatUsd(r.usd!)}`);
  assert.match(r.label!, /^est \$\d/);
  /* not the old job's own plan figure: the new job plans its own brief */
  assert.notEqual(r.usd, estimatePlan(old), 'the figure is for the new job\'s brief, not a copy of this job\'s revise figure');
  assert.equal(hubCommands(heldEngine().deps).carryEstimate('job_missing').ok, false, 'a job that is not there has no figure');
});

proves({ claim: undefined as never, id: 'v6885.s5.x4.carry_estimate_follows_the_crew_it_would_start_with', evidence: E, sourceRef: 'hubCommands.carryEstimate over the carried crew' }, () => {
  const cheap = pr122([role('lead', 'gemini', 'gemini-3.8-flash', { kind: 'lead', canWrite: false }), role('builder', 'gemini', 'gemini-3.8-flash')]);
  const dear = pr122([role('lead', 'anthropic', 'claude-opus-5-5', { kind: 'lead', canWrite: false }), role('builder', 'anthropic', 'claude-opus-5-5')]);
  setJobs([cheap, { ...dear, id: 'job_old_dear' }]);
  const c = hubCommands(heldEngine().deps).carryEstimate(cheap.id), d = hubCommands(heldEngine().deps).carryEstimate('job_old_dear');
  assert.ok(c.ok && d.ok, `${c.reason} ${d.reason}`);
  assert.ok(d.usd! > c.usd!, `a Lead on Opus 5.5 plans for more ($${d.usd}) than one on Flash ($${c.usd}): the figure is priced on the crew, not a constant`);
});

proves({ claim: undefined as never, id: 'v6885.s5.x4.carry_estimate_refuses_a_job_that_cannot_be_carried_and_never_throws', evidence: E, sourceRef: 'hubCommands.carryEstimate ← hubCarryOnto.carryOffer' }, () => {
  const plain = newJob('Plain job', '', 'x', { output: 'job' } as never); plain.id = 'job_plain_carry';
  const noChange = pr122(); noChange.id = 'job_nochange_carry'; noChange.codeJob = { ...noChange.codeJob!, change: undefined } as never;
  setJobs([plain, noChange]);
  const commands = hubCommands(heldEngine().deps);
  for (const id of [plain.id, noChange.id]) {
    let r: ReturnType<typeof commands.carryEstimate> | undefined;
    assert.doesNotThrow(() => { r = commands.carryEstimate(id); }, `${id}: a job that cannot be carried is refused, not thrown at`);
    assert.equal(r!.ok, false, id); assert.ok((r!.reason ?? '').length > 0, `${id}: it says why`);
    assert.equal(r!.usd, undefined, `${id}: and gives no figure`);
  }
});

await provesAsync({ claim: undefined as never, id: 'v6885.s5.x4.asking_for_the_figure_spends_and_starts_nothing', evidence: E, sourceRef: 'hubCommands.carryEstimate (a read)' }, async () => {
  const old = pr122(); setJobs([old]);
  const before = { jobs: getJobs().length, ledger: getLedger().length, fetches: fetchCalls, launcher: launcherActions.length, log: getJobs()[0].log.length };
  const commands = hubCommands(heldEngine().deps);
  for (let i = 0; i < 3; i++) commands.carryEstimate(old.id);
  assert.deepEqual({ jobs: getJobs().length, ledger: getLedger().length, fetches: fetchCalls, launcher: launcherActions.length, log: getJobs()[0].log.length }, before, 'no job, ledger row, provider request, launcher call or log line');
  assert.equal(getJobs()[0].carriedTo, undefined, 'the old job is not marked carried by a figure');
  assert.equal(getJobs()[0].build?.pr?.number, 122);
});

const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
await provesAsync({ claim: undefined as never, id: 'v6885.s5.x4.the_button_shows_the_plan_figure_before_the_press_and_the_press_still_starts', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubThreadView Entry carryCost (data-carry-onto-new-tip)' }, async () => {
  const old = pr122(); setJobs([old]);
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(createElement(HubThreadView, { job: old, engine: heldEngine().deps as never, size: 'job' })));
    await settle();
    const buttons = () => [...host.querySelectorAll('[data-carry-onto-new-tip]')] as HTMLButtonElement[];
    assert.equal(buttons().length, 1, 'one carry button');
    const label = hubCommands(heldEngine().deps).carryEstimate(old.id).label!;
    assert.equal(buttons()[0].textContent, `Carry onto the new tip… · plan ${label}`, 'its text carries the plan figure before any press');
    assert.match(buttons()[0].textContent ?? '', /· plan est \$\d/);
    assert.match(buttons()[0].title, new RegExp(`planning turn only \\(${label.replace(/[$]/g, '\\$')}\\)`), 'its hover text says what the press pays for');
    assert.equal(getJobs().length, 1, 'nothing started by showing it');
    assert.equal(getLedger().length, 0, 'nothing spent by showing it');
    assert.equal(fetchCalls, 0, 'no provider request by showing it');
    await act(async () => buttons()[0].click()); await settle(100);
    assert.equal(getJobs().length, 2, 'the press is what starts the new job');
    assert.ok(getJobs().some(j => j.carriedFrom?.jobId === old.id), 'and it carries this job\'s change');
  } finally { await act(async () => root.unmount()); host.remove(); setJobs([]); }
});

finishEvidenceSuite('v6885-s5-carry-estimate');
