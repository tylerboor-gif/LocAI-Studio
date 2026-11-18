// v6.8.7.5 Gate 6c — a running Hub job crowds the page's six connections. Ty's hub-chess receipt (b06f9924): six held
// at once during a Hub run (poll 4, call 2; events, reply and desk 0), so the always-on polls never gave way, and the
// Hub's own provider streams were not counted. (1) A Hub stream open means the polls stop holding; closed, they hold
// again. (2) Each Hub provider request, through the REAL scheduler and worker turn, is counted from send to settle,
// including when it fails, and counting changes nothing about it. $0 — scripted provider boundary, no network.
import { scriptedEngine, role, until } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, type HubJob, type HubTask, type JobSettings } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import {
  holdOpen, crowded, pollHoldMs, onCrowded, openNow, openWorst, noteLauncherWait, watchLauncherWaits, launcherWaitWorst,
  resetLauncherPoolForTests, QUICK_POLL_GAP_MS,
} from '../../src/utils/launcherPool';
import { buildRow } from '../../src/utils/hubProbeRows';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

proves({ ...C, id: 'v6875.gate6c.hub_stream_crowds_and_polls_give_way', sourceRef: 'launcherPool.ts CROWDING / pollHoldMs / onCrowded' }, () => {
  resetLauncherPoolForTests();
  const t0 = Date.now();
  const polls = [holdOpen('poll'), holdOpen('poll'), holdOpen('poll'), holdOpen('poll')];
  assert.equal(crowded(), false, 'four always-on polls alone crowd nothing');
  assert.equal(pollHoldMs(20_000), 20_000, 'with no Hub stream open a poll holds as before');
  let gaveWay = 0; const off = onCrowded(() => { gaveWay++; });
  const hub = holdOpen('hub');
  assert.equal(crowded(), true, 'a Hub provider stream crowds, like a conversation');
  assert.equal(pollHoldMs(20_000), 0, 'the polls stop holding a connection while it is open');
  assert.equal(pollHoldMs(25_000), 0, 'the capture shield too');
  assert.ok(gaveWay >= 1, 'a poll already holding one is told to give it back');
  const second = holdOpen('hub');
  second();
  assert.equal(pollHoldMs(20_000), 0, 'one Hub stream still open: still crowded');
  hub();
  assert.equal(crowded(), false); assert.equal(pollHoldMs(20_000), 20_000, 'the last Hub stream closed: polls hold again');
  const worst = openWorst(t0, Date.now() + 1)!;
  assert.deepEqual([worst.total, worst.kinds.poll, worst.kinds.hub], [6, 4, 2], 'the receipt says how many Hub streams were open');
  for (const p of polls) p(); off();
  assert.equal(openNow().total, 0);
  assert.equal(QUICK_POLL_GAP_MS, 1000, 'a poll that gives way asks again a second later (unchanged)');
});

proves({ ...C, id: 'v6875.gate6c.launcher_wait_is_numbers_only', sourceRef: 'launcherPool.ts noteLauncherWait / watchLauncherWaits / launcherWaitWorst; hubProbeRows.buildRow' }, () => {
  resetLauncherPoolForTests();
  assert.equal(launcherWaitWorst(0, Date.now()), null, 'nothing watched: nothing measured');
  let cb: ((l: { getEntries(): unknown[] }) => void) | null = null; let observed = '';
  class FakeObserver { constructor(f: typeof cb) { cb = f; } observe(o: { type: string }) { observed = o.type; } disconnect() { /* */ } }
  watchLauncherWaits({ PerformanceObserver: FakeObserver, performance: { timeOrigin: 1_000_000 } });
  assert.equal(observed, 'resource');
  assert.equal(launcherWaitWorst(0, 2_000_000), 0, 'watched and nothing waited: 0');
  cb!({ getEntries: () => [
    { name: 'http://localhost:5173/launcher/tai/memory', startTime: 100, fetchStart: 100, requestStart: 4_300 },   // waited 4.2 s
    { name: 'http://localhost:5173/launcher/tai/native/invoke', startTime: 5_000, fetchStart: 5_000, requestStart: 5_900 },
    { name: 'http://localhost:5173/openai/v1/responses', startTime: 200, fetchStart: 200, requestStart: 9_200 },     // not a launcher request
    { name: 'http://localhost:5173/launcher/tai/triggers', startTime: 300, fetchStart: 300, requestStart: 0 },        // send time hidden
  ] });
  assert.equal(launcherWaitWorst(1_000_000, 1_010_000), 4200);
  assert.equal(launcherWaitWorst(1_004_000, 1_010_000), 900, 'only requests that started in the window');
  noteLauncherWait({ name: '/launcher/x', startTime: 0, fetchStart: 0, requestStart: 0.4 }, 0);
  const job = newJob('Row', '', 'x', {} as never);
  const row = buildRow(job, { total: 6, kinds: { poll: 2, call: 1, hub: 3 } }, 4200.4);
  assert.deepEqual([row.openWorst, row.openHub, row.openPoll, row.launcherWaitWorstMs], [6, 3, 2, 4200]);
  assert.equal(buildRow(job, null, null).launcherWaitWorstMs, 0, 'nothing measured reads as 0, a number');
  assert.ok(Object.values(row).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers and flags only');
  resetLauncherPoolForTests();
});

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const task = (id: string, roleId: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId, status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function crewJob(name: string, tasks: HubTask[], settings: Partial<JobSettings> = {}): HubJob {
  const j = newJob(name, '', 'Short notes.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0, ...settings } as never);
  j.roles = [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead' }), role('writer', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
  j.tasks = tasks;
  setJobs(prev => [...prev, j]);
  assert.equal(approvePlanRevision(j.id), true);
  return getJobs().find(x => x.id === j.id)!;
}
const gate = () => { let open!: () => void; const wait = new Promise<void>(r => { open = r; }); return { wait, open }; };

await provesAsync({ ...C, id: 'v6875.gate6c.hub_request_counted_send_to_settle', sourceRef: 'hub.ts runHubWorkerTurnInner whileOpen(hub, deps.runTurn)' }, async () => {
  resetLauncherPoolForTests();
  const inFirst = gate(), releaseFirst = gate(), inSecond = gate(), releaseSecond = gate();
  const seenAtSend: number[] = []; const order: string[] = [];
  const eng = scriptedEngine({ tasks: {
    'Good note': async () => { seenAtSend.push(openNow().kinds.hub ?? 0); order.push('good'); inFirst.open(); await releaseFirst.wait; return 'done'; },
    'Bad note': async () => { seenAtSend.push(openNow().kinds.hub ?? 0); order.push('bad'); inSecond.open(); await releaseSecond.wait; throw new Error('provider said 500'); },
  } });
  const job = crewJob('Counted', [task('Good note', 'writer'), task('Bad note', 'writer', { dependsOn: ['Good note'], order: 1 })]);
  assert.equal(openNow().kinds.hub, undefined, 'nothing open before the run');
  const run = runJob(eng.deps, job.id);
  await inFirst.wait;
  assert.equal(openNow().kinds.hub, 1, 'open while the provider request is in flight');
  assert.equal(pollHoldMs(20_000), 0, 'and the always-on polls give way meanwhile');
  releaseFirst.open();
  await inSecond.wait;
  assert.equal(openNow().kinds.hub, 1, 'the first settled (closed), the second is open: one, not two');
  releaseSecond.open();
  await run.catch(() => undefined);
  await until(() => getJobs().find(j => j.id === job.id)!.tasks.find(t => t.id === 'Bad note')!.status !== 'doing', 'the failed task settles');
  assert.deepEqual(seenAtSend, [1, 1], 'counted from the moment each request was sent');
  assert.deepEqual(order, ['good', 'bad'], 'counting reorders nothing');
  assert.equal(openNow().kinds.hub, undefined, 'the failed request is closed too: nothing is left open');
  assert.equal(pollHoldMs(20_000), 20_000, 'and the polls hold again');
  assert.equal(eng.calls.filter(c => c.title === 'Bad note').length, 1, 'counting retries nothing: one send for the failed request');
});

finishEvidenceSuite('v6875-gate6c');
