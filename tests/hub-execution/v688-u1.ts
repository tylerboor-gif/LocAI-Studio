// v6.8.8 U1 (item 2) — a Hub job Ty rejected ends on TAI's side too. Rejecting the result (hub.ts ownerReject: status done,
// disposition rejected) read, in TAI's view of the job, as "Waiting on you: the crew has finished its tasks…", so its row
// on "What TAI is working on" never ended and nothing about it was true. Real Hub commands with a canned engine, TAI's
// start and Go, then the Hub's own reject. $0, no network.
import '../support/setup';
import { role, until, connections } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, subscribeJobs, deriveJobPhase, isJobRunning, isJobPlanning, isJobBusy, ownerReject, type HubEngineDeps, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { hubCommands } from '../../src/utils/hubCommands';
import { needsYou } from '../../src/utils/hubShell';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { HUB_CAPABILITY_ID } from '../../src/utils/tai/capabilities/declared';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { saveHubLimits } from '../../src/utils/tai/controls/limits';
import { setTaiHubHost, startFromWords, taiHubView, reportOn, resetTaiHubForTests } from '../../src/utils/tai/controls/taiHub';
import { syncTaiHub, hubRowId, resetHubBridgeForTests } from '../../src/utils/tai/controls/bridge';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string) => getJobs().find(j => j.id === id)!;
type Run = Parameters<HubEngineDeps['runTurn']>[0];
const userOf = (a: Run) => { const first = (a as { messages?: Array<{ content: unknown }> }).messages?.[0]?.content; return typeof first === 'string' ? first : Array.isArray(first) ? first.map((p: { text?: string }) => p.text ?? '').join('\n') : ''; };
const crew = () => [role('lead', 'kimi', 'kimi-k2.6', { kind: 'lead', name: 'Lead', canWrite: false }), role('writer', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
const PLAN = { tasks: [{ title: 'Write the note', detail: 'Write a short welcome note.', role: 'writer', dependsOn: [] }], acceptanceCriteria: [{ id: 'c1', statement: 'The note says hello.', evidenceKind: 'content', verification: 'Read the note.', required: true, mechanism: 'reviewer', covers: [1] }] };
const engine = {
  onSpend: () => {}, getConnections: () => connections,
  runTurn: async (a: Run) => {
    const user = userOf(a);
    const reply = /HOST CRITERIA/.test(user) ? JSON.stringify({ scripts: [] }) : /Produce a plan as JSON ONLY|PROTOCOL REPAIR/.test(user) ? JSON.stringify(PLAN) : 'done';
    (a as { onCost?: (n: number) => void }).onCost?.(0.001); (a as { onChunk?: (s: string) => void }).onChunk?.(reply); (a as { onFinishReason?: (s: string) => void }).onFinishReason?.('stop');
  },
} as unknown as HubEngineDeps;
const commands = hubCommands(engine);
const phaseOf = (j: HubJob) => deriveJobPhase(j, { running: isJobRunning(j.id), planning: isJobPlanning(j.id) });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: null, consent: null, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
const WORDS = 'Write me a short welcome note for new members and save it as a file.';
function hostUp() {
  resetDispatcherForTests(); resetShortcutPrefsForTests(); resetTaiHubForTests(); resetHubBridgeForTests(); setDispatchInputsForTests(inputs); setJobs([]);
  setTaiHubHost({ commands, jobs: getJobs, subscribe: subscribeJobs, crew: () => ({ roles: crew() }), view: job => ({ phase: phaseOf(job), needs: needsYou([job], phaseOf).map(n => n.kind) }) });
  setCapabilitySwitch(HUB_CAPABILITY_ID, true); saveHubLimits({ perJobUsd: 1, perDayUsd: 3 });
}
/** TAI starts a job from Ty's words, the plan lands inside the limits and TAI presses Go; the run ends. */
async function startedAndRun(queue: ReturnType<typeof createJobQueue>, deps: Parameters<typeof syncTaiHub>[0]) {
  const s = await startFromWords(WORDS, { turnId: 't1', sessionId: 's1' });
  assert.ok(s.jobId, s.text);
  const id = s.jobId!;
  await syncTaiHub(deps);
  await until(() => J(id).status === 'planned' || !!J(id).planFailure, 'the plan landed');
  await syncTaiHub(deps);
  await until(() => !!J(id).consentAt, 'TAI pressed Go inside the limits');
  await until(() => taiHubView(J(id)).phase === 'result' && !isJobRunning(id) && !isJobBusy(id), 'the crew has finished and nothing is in flight', 8000);
  await new Promise(r => setTimeout(r, 300));
  await syncTaiHub(deps);
  assert.ok(queue.get(hubRowId(id)), 'the row is on the board while the job is open');
  return id;
}


await provesAsync({ claim: 'v688.u1.ended_hub_jobs_leave_today', id: 'v688.u1.a_rejected_hub_job_ends_on_tais_side', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hub.ownerReject → taiHub.taiHubView (rejected → cancelled) → bridge.syncTaiHub → jobs/queue mirror' }, async () => {
  hostUp();
  const said: string[] = [], queue = createJobQueue();
  const deps = { queue, say: async (t: string) => { said.push(t); return true; }, conversation: () => ({ live: true, replyActive: false, ownerSpeaking: false }) };
  const id = await startedAndRun(queue, deps);
  assert.equal(queue.get(hubRowId(id))!.state, 'waiting-on-you', 'before: waiting on Ty');
  // Ty rejects the result in the Hub (its own reject, as the Reject button calls it).
  assert.ok(ownerReject(id, 'model', 'Not what I asked for.'), 'the Hub took the reject');
  assert.equal(J(id).objectiveDisposition, 'rejected'); assert.equal(J(id).status, 'done');
  const v = taiHubView(J(id));
  assert.equal(v.phase, 'rejected'); assert.equal(v.state, 'cancelled', 'ended, by Ty');
  assert.doesNotMatch(v.line, /Waiting on you/, 'never "waiting on you" for a job Ty rejected');
  const before = said.length;
  await syncTaiHub(deps);
  const row = queue.get(hubRowId(id))!;
  assert.equal(row.state, 'cancelled', 'the row ends (Today drops it: tests/mounted-ui/v688-u1.tsx)'); assert.equal(row.progress, 'Rejected by you.');
  assert.ok(said.slice(before).every(l => !/waiting on you/i.test(l)), `nothing said that it waits on Ty: ${JSON.stringify(said.slice(before))}`);
  assert.match(reportOn(J(id)), /has ended: you rejected the result/, 'asked about it, TAI says it ended, not that it is "not moving"');
  await until(() => getJobs().every(j => !isJobRunning(j.id) && !isJobPlanning(j.id)), 'settled', 8000);
  resetTaiHubForTests(); resetHubBridgeForTests(); setJobs([]);
});

finishEvidenceSuite('v6.8.8 U1 · a rejected Hub job ends on TAI\'s side · canned engine · $0');
