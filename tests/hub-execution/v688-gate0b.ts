// v6.8.8 Gate 0b — TAI and the Hub after a restart, the Go flag after a Stop, and what was running in a freeze. Production
// code throughout: the Hub's own commands with a canned engine, TAI's start and Go, the bridge, the job queue, the delivery
// watcher, the probe row writer and the long-task measurement. $0, no network.
//   · item 3: a job that had already ended (accepted, or stopped) before this run of LocAI is not put back on TAI's board,
//     so nothing can say it again and Today does not list it; a job that ends while its row is up still moves to done.
//   · item 5: goPressed says Go was pressed, also after a Stop (which withdraws the approval).
//   · item 4: the five longest freezes carry the Long Animation Frame scripts that overlapped them, names and numbers only,
//     stored beside the row's counts (which stay numbers and flags); where Chrome gives none, exactly what it returned.
import '../support/setup';
import { role, until, connections } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, subscribeJobs, deriveJobPhase, isJobRunning, isJobPlanning, isJobBusy, type HubEngineDeps, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { hubCommands } from '../../src/utils/hubCommands';
import { needsYou } from '../../src/utils/hubShell';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { HUB_CAPABILITY_ID } from '../../src/utils/tai/capabilities/declared';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { saveHubLimits } from '../../src/utils/tai/controls/limits';
import { setTaiHubHost, startFromWords, taiHubView, stopHubJob, resetTaiHubForTests } from '../../src/utils/tai/controls/taiHub';
import { syncTaiHub, hubRowId, hubJobStats, resetHubBridgeForTests } from '../../src/utils/tai/controls/bridge';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { startJobDelivery } from '../../src/utils/tai/jobs/conversation';
import { taiRow, goWasPressed, probeRowWriter } from '../../src/utils/hubProbeRows';
import { noteLongTask, noteLongFrame, freezesBetween, fileNameOf, watchLongTasks, resetLongTasksForTests } from '../../src/utils/perf/longTasks';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string) => getJobs().find(j => j.id === id)!;
const patch = (id: string, f: (j: HubJob) => Partial<HubJob>) => setJobs(getJobs().map(j => (j.id === id ? { ...j, ...f(j) } : j)));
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
let startedTurns = 0;   // v6.8.8.5 session 3 (Gate C3, T6): one start per turn, so each start here is a turn of its own
async function startedAndRun(queue: ReturnType<typeof createJobQueue>, deps: Parameters<typeof syncTaiHub>[0]) {
  const s = await startFromWords(WORDS, { turnId: `t1-${++startedTurns}`, sessionId: 's1' });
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

/* ── item 3: an accepted (or stopped) job from before the restart is not announced again, nor listed ── */
await provesAsync({ claim: 'v688.gate0b.accepted_not_announced_after_restart', id: 'v688.gate0b.ended_jobs_are_not_put_back_on_the_board_at_boot', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'bridge.syncTaiHub (ended and not on the board → no row) → jobs/queue mirror; standing/live.ts and jobs/conversation.ts read the board' }, async () => {
  hostUp();
  const said: string[] = [], queue = createJobQueue();
  const deps = { queue, say: async (t: string) => { said.push(t); return true; }, conversation: () => ({ live: true, replyActive: false, ownerSpeaking: false }) };
  const accepted = await startedAndRun(queue, deps);
  // Ty accepts in the Hub (the record his Accept writes), while LocAI is open: the row moves to done, once (Gate 8).
  patch(accepted, () => ({ status: 'done', objectiveDisposition: 'accepted', summary: 'A two-line welcome note, saved as welcome.md.' }));
  await syncTaiHub(deps);
  assert.equal(taiHubView(J(accepted)).phase, 'accepted');
  assert.equal(queue.get(hubRowId(accepted))!.state, 'done', 'accepted while its row was up: done on Today, as before');
  // A second job TAI started and Ty stopped while LocAI was open (after its run, before he accepted anything).
  const stopped = await startedAndRun(queue, deps);
  assert.ok(stopHubJob(J(stopped)).ok);
  await syncTaiHub(deps);
  assert.equal(taiHubView(J(stopped)).phase, 'stopped');
  // A third job is still waiting on Ty when LocAI restarts: it must come back.
  const open = (await startFromWords(WORDS, { turnId: 't3', sessionId: 's1' })).jobId!;
  await until(() => J(open).status === 'planned' || !!J(open).planFailure, 'its plan landed');
  await until(() => !isJobRunning(open) && !isJobPlanning(open), 'it settled', 8000);
  patch(open, () => ({ thread: [...(J(open).thread ?? []), { id: 'q-open', at: Date.now(), kind: 'question', roleId: 'writer', taskId: J(open).tasks[0]?.id, text: 'Which colour?', status: 'open' }] as never }));
  assert.equal(taiHubView(J(open)).phase, 'asking');

  /* ── LocAI restarts: a fresh board, nothing announced yet in this run, the same Hub record. ── */
  resetHubBridgeForTests();
  const boot = createJobQueue(), heard: string[] = [];
  const bootDeps = { queue: boot, say: async (t: string) => { heard.push(t); return true; }, conversation: () => ({ live: true, replyActive: false, ownerSpeaking: false }) };
  const stopDelivery = startJobDelivery({ queue: boot, say: async t => { heard.push(t); return true; }, conversation: () => ({ live: true, sessionId: 's1', replyActive: false, ownerSpeaking: false }), retryMs: 1, tries: 1 });
  try {
    await syncTaiHub(bootDeps);
    await syncTaiHub(bootDeps);
    assert.equal(boot.get(hubRowId(accepted)), null, 'the job accepted before the restart is not on the board: not under "What TAI is working on"');
    assert.equal(boot.get(hubRowId(stopped)), null, 'nor the one stopped before it');
    /* What the standing layer speaks (standing/live.ts: a finished "You asked" row with a result) and what the heartbeat
       counts as "finished since last time" (standing/beat.ts) are both read from this board: there is nothing for them. */
    assert.equal(boot.jobs().filter(j => j.origin === 'conversation' && j.state === 'done' && j.result).length, 0, 'no finished row with a result for the speaker');
    assert.ok(heard.every(l => !/accepted|welcome note, saved/i.test(l)), `nothing about the old jobs was said: ${JSON.stringify(heard)}`);
    assert.equal(boot.get(hubRowId(open))?.state, 'waiting-on-you', 'a job still waiting on Ty comes back to the board');
  } finally { stopDelivery(); }
  await until(() => getJobs().every(j => !isJobRunning(j.id) && !isJobPlanning(j.id)), 'settled', 8000);
  resetTaiHubForTests(); resetHubBridgeForTests(); setJobs([]);
});

/* ── item 5: goPressed after a Stop ── */
await provesAsync({ claim: 'v688.gate0b.go_pressed_survives_stop', id: 'v688.gate0b.go_pressed_says_go_was_pressed_after_a_stop', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hubProbeRows.taiRow goPressed ← goWasPressed (consentAt | authorityEnvelope.approvedAt | plan.approved); hub.stopJobByOwner clears consentAt' }, async () => {
  hostUp();
  const queue = createJobQueue(), deps = { queue };
  const s = await startFromWords(WORDS, { turnId: 't1', sessionId: 's1' });
  const id = s.jobId!;
  await until(() => J(id).status === 'planned' || !!J(id).planFailure, 'the plan landed');
  assert.equal(goWasPressed(J(id)), false, 'before any Go: not pressed');
  await syncTaiHub(deps);
  await until(() => !!J(id).consentAt, 'TAI pressed Go');
  await until(() => taiHubView(J(id)).phase === 'result' && !isJobRunning(id) && !isJobBusy(id), 'the crew has finished and nothing is in flight', 8000);
  await new Promise(r => setTimeout(r, 300));
  assert.ok(hubJobStats(id).goByTai > 0);
  const row = () => taiRow(J(id), { hubOn: true, perJobUsd: 1, perDayUsd: 3, todayUsd: 0, refusedWhileOff: 0, phase: taiHubView(J(id)).phase, estimateUsd: 0.01, stats: hubJobStats(id) });
  assert.deepEqual([row().goPressed, row().goByTai], [true, true]);
  assert.ok(stopHubJob(J(id)).ok, 'Stop (the Hub\'s own, as TAI\'s "stop" and Today\'s button use)');
  assert.equal(J(id).consentAt, undefined, 'Stop withdraws the approval (a reopened job needs a fresh Go): this is what goPressed read');
  assert.deepEqual([row().goPressed, row().goByTai, row().stopped], [true, true, true], 'after the Stop: stopped, and Go was pressed, by TAI');
  assert.equal(goWasPressed({ consentAt: undefined, authorityEnvelope: undefined, events: [{ at: 1, type: 'plan.approved' }] } as never), true, 'the event alone is enough');
  assert.equal(goWasPressed(null), false);
  await until(() => getJobs().every(j => !isJobRunning(j.id) && !isJobPlanning(j.id)), 'settled', 8000);
  resetTaiHubForTests(); resetHubBridgeForTests(); setJobs([]);
});

/* ── item 4: what was running in the five longest freezes ── */
proves({ claim: 'v688.gate0b.freeze_attribution', id: 'v688.gate0b.longest_freezes_carry_the_scripts_chrome_named', evidence: 'production-behavior', sourceRef: 'perf/longTasks.ts watchLongTasks (one observer: longtask + long-animation-frame) → freezesBetween → hubProbeRows.probeRowWriter extra.freezes' }, () => {
  resetLongTasksForTests();
  const origin = 1_000_000;
  // One observer, both entry types, as Chrome offers them.
  const made: Array<{ types: string[]; cb: (l: { getEntries(): unknown[] }) => void }> = [];
  class PO { cb: (l: { getEntries(): unknown[] }) => void; types: string[] = []; constructor(cb: (l: { getEntries(): unknown[] }) => void) { this.cb = cb; made.push(this); } observe(o: { type: string }) { this.types.push(o.type); } disconnect() {} static supportedEntryTypes = ['element', 'event', 'long-animation-frame', 'longtask', 'navigation'] }
  watchLongTasks({ PerformanceObserver: PO, performance: { timeOrigin: origin } });
  assert.deepEqual(made.map(m => m.types), [['longtask', 'long-animation-frame']], 'counts from Long Tasks, attribution from Long Animation Frames, one observer');
  const longtask = (l: { getEntries(): unknown[] }) => made[0].cb({ getEntries: () => l.getEntries().map(e => ({ entryType: 'longtask', ...(e as object) })) });
  const loaf = (l: { getEntries(): unknown[] }) => made[0].cb({ getEntries: () => l.getEntries().map(e => ({ entryType: 'long-animation-frame', ...(e as object) })) });
  // Six freezes; the five longest are kept, longest first.
  longtask({ getEntries: () => [100, 200, 300, 400, 500, 600].map((t, i) => ({ startTime: t * 100, duration: [4825, 90, 1200, 700, 2666, 60][i] })) });
  loaf({ getEntries: () => [
    { startTime: 10000, duration: 4830, scripts: [
      { sourceURL: 'https://locai.local/assets/index-BUc5wpLl.js?v=3#x', sourceFunctionName: 'syncTaiHub', invokerType: 'user-callback', invoker: 'BUTTON#secret-name.onclick', duration: 4100, sourceCharPosition: 123 },
      { sourceURL: 'https://locai.local/assets/hub-Dk2.js', sourceFunctionName: 'deriveJobPhase', invokerType: 'resolve-promise', duration: 500 },
      { sourceURL: '', sourceFunctionName: '', invokerType: 'event-listener', duration: 20 },
      { sourceURL: 'https://locai.local/a.js', sourceFunctionName: 'tiny', invokerType: 'classic-script', duration: 5 } ] },
    { startTime: 50000, duration: 2670, scripts: [] },
  ] });
  const f = freezesBetween(origin, origin + 100_000);
  assert.equal(f.source, 'LOAF_SCRIPTS');
  assert.deepEqual(f.worst.map(w => w.ms), [4825, 2666, 1200, 700, 90], 'the five longest, longest first');
  assert.deepEqual(f.worst[0], { ms: 4825, frames: 1, scripts: [
    { file: 'index-BUc5wpLl.js', fn: 'syncTaiHub', invoker: 'user-callback', ms: 4100 },
    { file: 'hub-Dk2.js', fn: 'deriveJobPhase', invoker: 'resolve-promise', ms: 500 },
    { file: '', fn: '', invoker: 'event-listener', ms: 20 } ] }, 'file name only (no folder, query or fragment), function name, invoker type, duration: the three longest scripts');
  assert.doesNotMatch(JSON.stringify(f), /secret-name|onclick|locai\.local|sourceCharPosition|123/, 'never the invoker (element ids), a host, a folder or a position');
  assert.deepEqual(f.worst[1], { ms: 2666, frames: 1, scripts: [] }, 'a frame whose script list Chrome returned empty: said so (one frame, no scripts)');
  assert.deepEqual(f.worst[2], { ms: 1200, frames: 0, scripts: [] }, 'no frame overlapped this freeze');
  assert.deepEqual(f.entryTypes, ['element', 'event', 'long-animation-frame', 'longtask', 'navigation'], 'what Chrome offers, as it named it');
  assert.equal(freezesBetween(origin + 200_000, origin + 300_000).source, 'NO_FREEZES');
  assert.equal(fileNameOf('chrome-extension://abcdef/content/inject.js?x=1'), 'inject.js');
  assert.equal(fileNameOf('blob:'), 'blob');
  // Every script list empty: LOAF_NO_SCRIPTS. No long-animation-frame at all: LOAF_UNSUPPORTED with what was offered.
  resetLongTasksForTests();
  watchLongTasks({ PerformanceObserver: PO, performance: { timeOrigin: origin } });
  made[made.length - 1].cb({ getEntries: () => [{ entryType: 'longtask', startTime: 0, duration: 300 }, { entryType: 'long-animation-frame', startTime: 0, duration: 300, scripts: [] }] });
  assert.equal(freezesBetween(origin, origin + 1000).source, 'LOAF_NO_SCRIPTS');
  resetLongTasksForTests();
  class Old { cb: (l: { getEntries(): unknown[] }) => void; types: string[] = []; constructor(cb: (l: { getEntries(): unknown[] }) => void) { this.cb = cb; made.push(this); } observe(o: { type: string }) { this.types.push(o.type); } disconnect() {} static supportedEntryTypes = ['longtask', 'navigation'] }
  watchLongTasks({ PerformanceObserver: Old, performance: { timeOrigin: origin } });
  assert.deepEqual(made[made.length - 1].types, ['longtask'], 'no Long Animation Frames offered: Long Tasks only, as before');
  noteLongTask({ startTime: 0, duration: 400 }, origin);
  assert.deepEqual(freezesBetween(origin, origin + 1000), { source: 'LOAF_UNSUPPORTED', entryTypes: ['longtask', 'navigation'], worst: [{ ms: 400, frames: 0, scripts: [] }] });
  resetLongTasksForTests();
  assert.equal(freezesBetween(0, 1).source, 'NOT_MEASURED');
  noteLongFrame({ startTime: 0, duration: 10, scripts: [] }, origin);   // under 50 ms: not kept
  // Stored beside the row's counts: the counts stay numbers and flags.
  const stored: Array<Record<string, unknown>> = [];
  const write = probeRowWriter<{ longTasks: number }>('hub-tai', { store: async r => { stored.push(r); }, now: () => 5 });
  write({ longTasks: 6 }, { freezes: f });
  assert.deepEqual(stored[0].metrics, { longTasks: 6 });
  assert.deepEqual(stored[0].freezes, f, 'the freezes beside the counts, on the same stored row');
  assert.equal(write({ longTasks: 6 }, { freezes: f }), false, 'unchanged: not written again');
  assert.equal(write({ longTasks: 6 }, { freezes: { ...f, worst: f.worst.slice(0, 1) } }), true, 'a change in the freezes is a new row');
  resetLongTasksForTests();
});

finishEvidenceSuite('v6.8.8 Gate 0b · TAI and the Hub after a restart, goPressed after a Stop, what was running in a freeze · $0');
