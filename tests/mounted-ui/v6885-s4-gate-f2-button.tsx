// v6.8.8.5 session 4, Gate F2: the thread of a repository job whose target moved shows "Carry onto the new tip…" (data-carry-onto-new-tip)
// under the draft's line; pressing it starts the new job and says so; once carried (or when the target did not move) the button is gone.
// The REAL HubThreadView (react-dom, a held engine). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { HubThreadView } from '../../src/components/HubThreadView';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newBuildRecord } from '../../src/utils/hubBuild';
import { heldEngine, role } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};
const STAGED = '9b59a307d647a535121df81756040617d48be624', TIP = '1f2e3d4' + 'c'.repeat(33), BRANCH = 'claude/trusting-bardeen-2ywdhk';
const DIFF = '--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1 +1,2 @@\n x\n+y\n';
function pr122(over: Partial<NonNullable<HubJob['build']>['pr']> = {}): HubJob {
  const j = newJob('Integrate gemini-4-neon into the Hub', '', 'Integrate it.', { output: 'job', jobCeilingUsd: 3 } as never);
  j.roles = [role('lead', 'claude', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('builder', 'gpt', 'gpt-6-sol')];
  j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 1 }, change: { files: ['~ src/a.ts'], diffText: DIFF, diffHash: 'abc123' } } as never;
  j.build = { ...newBuildRecord(null, 'self'), events: [{ at: 5, kind: 'pr', text: 'Draft pull request #122 is open.', url: 'https://github.com/x/y/pull/122' }],
    pr: { at: 5, number: 122, url: 'https://github.com/x/y/pull/122', draft: true, target: BRANCH, branch: 'locai/job-x', targetMoved: { branch: BRANCH, from: STAGED, tip: TIP, commits: 36 }, mergeable: false, ...over } };
  return j;
}
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
async function mount(job: HubJob) {
  setJobs([job]);
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<HubThreadView job={job} engine={heldEngine().deps as never} size="job" />));
  await settle();
  /** The workspace hands the thread the job as the store now holds it. */
  const refresh = async (id: string) => { await act(async () => root.render(<HubThreadView job={getJobs().find(j => j.id === id)!} engine={heldEngine().deps as never} size="job" />)); await settle(); };
  return { host, refresh, async close() { await act(async () => root.unmount()); host.remove(); } };
}
const buttons = (host: Element) => [...host.querySelectorAll('[data-carry-onto-new-tip]')] as HTMLButtonElement[];

await provesAsync({ claim: undefined as never, id: 'v6885.s4.f2.the_button_shows_when_the_target_moved_and_pressing_it_starts_the_job', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubThreadView Entry action carry-onto-new-tip → commands.carryOntoNewTip' }, async () => {
  const old = pr122(), m = await mount(old);
  try {
    assert.equal(buttons(m.host).length, 1, 'one button');
    assert.match(buttons(m.host)[0].textContent ?? '', /Carry onto the new tip/);
    await act(async () => buttons(m.host)[0].click()); await settle(100);
    assert.equal(getJobs().length, 2, 'the new job exists');
    assert.ok(getJobs().some(j => j.carriedFrom?.pr?.number === 122));
    await m.refresh(old.id);
    assert.equal(getJobs().find(j => j.id === old.id)?.carriedTo !== undefined, true, 'the old job names its carrier');
    assert.equal(buttons(m.host).length, 0, 'the button is gone once the change is carried');
    assert.doesNotMatch(m.host.textContent ?? '', /Started a new job that carries/, 'no success sentence');
  } finally { await m.close(); setJobs([]); }
});

await provesAsync({ claim: undefined as never, id: 'v6885.s4.f2.no_button_when_the_target_did_not_move_or_the_change_is_already_carried', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubThreadView / buildThreadEntries' }, async () => {
  for (const [label, job] of [['target not moved', pr122({ targetMoved: undefined, mergeable: true })], ['already carried', { ...pr122(), carriedTo: { jobId: 'j', name: 'n', at: 1 } }]] as const) {
    const m = await mount(job as HubJob);
    try { assert.equal(buttons(m.host).length, 0, label); assert.match(m.host.textContent ?? '', /Draft pull request #122 is open/, 'the line itself is still there'); } finally { await m.close(); setJobs([]); }
  }
});

finishEvidenceSuite('v6885-s4-gate-f2-button');
