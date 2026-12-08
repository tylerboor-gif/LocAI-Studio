// v6.8.8.6 Gate V (V1), "one working state": hands/events.ts beginWork / endWork / whileWorking / currentWork / settleExecution,
// and every place that marks work (a capability read through the real dispatcher, "save this", the scribe's phases, a
// model's packet run, Hub jobs TIA started, the sleep pass). Real modules; fake executors, fake web and ask, fake Hub host and
// fake sleep status. $0, no network, no date dependence.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { beginWork, endWork, whileWorking, currentWork, currentExecution, publishExecution, clearExecution, settleExecution, subscribeExecution, resetWorkForTests } from '../../src/utils/tai/hands/events';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests, registerCapabilityExecutor, type Executor } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import '../../src/utils/tai/senses/calendar';
import { saveThis, type SaveDeps } from '../../src/utils/tai/save/saveThis';
import { attachScribeTransport, configureScribe, resetScribeForTests, startScribe, stopScribe, noteScribeEvent, scribeState, type ScribeTransport } from '../../src/utils/tai/scribe/scribeSession';
import { preparePacketFor } from '../../src/utils/tai/analyst/live';
import { resetPacketRunsForTests } from '../../src/utils/tai/analyst/runs';
import { loadAnalyst, setAnalystBackingForTests } from '../../src/utils/tai/analyst/store';
import type { PacketWeb } from '../../src/utils/tai/analyst/packet';
import type { LocalAsk } from '../../src/utils/tai/analyst/verify';
import { __resetDiscoveriesForTests, recordRawCatalog } from '../../src/utils/modelDiscovery';
import { __resetIntakeForTests } from '../../src/utils/modelIntake';
import { LOOKUP_STOPPED } from '../../src/utils/tai/browser/webLookup';
import { hubWorkLines, watchHubWork, setTaiHubHost, resetTaiHubForTests, type TaiHubHost } from '../../src/utils/tai/controls/taiHub';
import { sleepWorkCaption, watchSleepWork, SLEEP_WORK_ID } from '../../src/utils/tai/sleep/sleepWork';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6886.gate_v' as never, evidence: 'production-behavior' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));

/* ── the pure heart: hands/events.ts ── */
proves({ ...C, id: 'v6886.v1.current_work_is_the_working_view_first_else_the_newest_job_else_null', sourceRef: 'hands/events.ts currentWork' }, () => {
  resetWorkForTests();
  assert.equal(currentWork(), null, 'nothing marked: not working');
  const realNow = Date.now; let t = 5_000; Date.now = () => t;
  try {
    beginWork('a', 'Reading Mail'); t += 10; beginWork('b', 'Taking minutes');
    assert.deepEqual({ id: currentWork()!.id, caption: currentWork()!.caption }, { id: 'b', caption: 'Taking minutes' }, 'the newest job');
    t += 10; publishExecution({ taskId: 'browse-1', state: 'working', caption: 'Searching the web' });
    assert.equal(currentWork()!.id, 'browse-1', 'the working browser view comes first, though it is not the oldest or the newest by mark');
    assert.equal(currentWork()!.caption, 'Searching the web');
    publishExecution({ taskId: 'browse-1', state: 'waiting-approval' });
    assert.equal(currentWork()!.id, 'b', 'a view that is not working yields to the jobs');
    publishExecution({ taskId: 'browse-1', state: 'working', caption: '' , goal: 'Find the price' } as never);
    assert.equal(currentWork()!.caption, 'Find the price', 'no caption: the goal');
    clearExecution('browse-1'); endWork('b'); assert.equal(currentWork()!.id, 'a');
    endWork('a'); assert.equal(currentWork(), null); endWork('a'); assert.equal(currentWork(), null, 'ending an unknown id is harmless');
  } finally { Date.now = realNow; resetWorkForTests(); }
});

proves({ ...C, id: 'v6886.v1.the_same_object_while_nothing_shown_changed_and_listeners_hear_each_change', sourceRef: 'hands/events.ts changedExecution (useSyncExternalStore compares by reference)' }, () => {
  resetWorkForTests(); let heard = 0; const off = subscribeExecution(() => { heard++; });
  beginWork('a', 'Reading Mail'); const first = currentWork(); assert.ok(first); assert.equal(heard, 1);
  beginWork('a', 'Reading Mail'); assert.equal(currentWork(), first, 'the same mark again: the same object'); assert.equal(heard, 1, 'and no news');
  beginWork('a', 'Reading Reminders'); assert.notEqual(currentWork(), first, 'a new caption is a new snapshot'); assert.equal(currentWork()!.caption, 'Reading Reminders'); assert.equal(heard, 2);
  const second = currentWork(); beginWork('z', 'Older?'); // a newer job takes over; then it ends and the first job's object is rebuilt, but a no-op end changes nothing
  endWork('nothing-here'); assert.equal(heard, 3, 'only the real change was heard');
  endWork('z'); assert.equal(currentWork()!.id, 'a');
  // An execution update that changes neither the shown id nor caption keeps the object (a step number moving is not news to readers).
  publishExecution({ taskId: 'b1', state: 'working', caption: 'Opening', step: 1 }); const view1 = currentWork();
  publishExecution({ taskId: 'b1', state: 'working', caption: 'Opening', step: 2 }); assert.equal(currentWork(), view1);
  clearExecution(); endWork('a'); assert.equal(currentWork(), null); void second; off(); resetWorkForTests();
});

await provesAsync({ ...C, id: 'v6886.v1.while_working_marks_for_the_run_and_ends_on_throw_with_the_same_value_and_error', sourceRef: 'hands/events.ts whileWorking' }, async () => {
  resetWorkForTests(); let during: string | undefined;
  const v = await whileWorking('w1', 'Doing it', async () => { during = currentWork()?.caption; return 42; });
  assert.equal(v, 42); assert.equal(during, 'Doing it'); assert.equal(currentWork(), null, 'ended after the value');
  const boom = new Error('it broke');
  await assert.rejects(whileWorking('w2', 'Doing it', async () => { assert.equal(currentWork()?.id, 'w2'); throw boom; }), e => e === boom);
  assert.equal(currentWork(), null, 'ended after the throw, and the same error came out');
  // Marked synchronously, before the first await, so a caller who checks straight after calling sees it.
  const p = whileWorking('w3', 'Slow', () => settle(10)); assert.equal(currentWork()?.id, 'w3'); await p; assert.equal(currentWork(), null);
});

proves({ ...C, id: 'v6886.v1.settle_execution_turns_a_working_task_into_stopped_and_leaves_others_alone', sourceRef: 'hands/events.ts settleExecution' }, () => {
  resetWorkForTests();
  publishExecution({ taskId: 'b1', state: 'working', caption: 'Reading the page' });
  settleExecution('other', 'x'); assert.equal(currentExecution()!.state, 'working', 'another task id: untouched');
  settleExecution('b1', LOOKUP_STOPPED);
  assert.equal(currentExecution()!.state, 'stopped'); assert.equal(currentExecution()!.caption, LOOKUP_STOPPED); assert.equal(currentWork(), null, 'a stopped view is not working');
  publishExecution({ taskId: 'b2', state: 'done', caption: 'Found it' }); settleExecution('b2'); assert.equal(currentExecution()!.state, 'done', 'a task that said how it ended keeps its word');
  publishExecution({ taskId: 'b3', state: 'working', caption: 'Going' }); settleExecution('b3'); assert.equal(currentExecution()!.caption, 'Stopped.', 'default caption');
  settleExecution('b3'); assert.equal(currentExecution()!.state, 'stopped', 'twice is harmless'); resetWorkForTests();
});

/* ── dispatchCapability: a read is working for as long as the executor runs ── */
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } })] } } },
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] },
  shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
await provesAsync({ ...C, id: 'v6886.v1.a_read_through_the_dispatcher_shows_working_during_the_executor_and_not_after', sourceRef: 'capabilities/dispatch.ts dispatchCapability READ_WORK' }, async () => {
  resetDispatcherForTests(); resetShortcutPrefsForTests(); setDispatchInputsForTests(inputs); resetWorkForTests();
  const seen: Array<string | undefined> = [];
  const exec: Executor = async () => { seen.push(currentWork()?.caption); await settle(5); seen.push(currentWork()?.caption); return { value: { events: [], ms: 1 } }; };
  const out = await dispatchCapability({ id: 'sense.calendar.read', requestedBy: 'owner-intent', exec });
  assert.equal(out.status, 'ran'); assert.deepEqual(seen, ['Reading the calendar', 'Reading the calendar'], 'working for the whole of the executor');
  assert.equal(currentWork(), null, 'and not after');
  // A registered executor (the production path) is also inside it; a throwing executor still ends it.
  registerCapabilityExecutor('sense.calendar.read', async () => { seen.push(currentWork()?.caption); throw new Error('calendar is shut'); });
  const bad = await dispatchCapability({ id: 'sense.calendar.read', requestedBy: 'owner-intent' });
  assert.equal(bad.status, 'failed'); assert.equal(seen[seen.length - 1], 'Reading the calendar'); assert.equal(currentWork(), null, 'a failed read is not left working');
  // Another capability is not a "read": it shows nothing.
  let other: string | null | undefined = 'unset';
  await dispatchCapability({ id: 'projects.files.list', args: { project: 'Meetings' }, requestedBy: 'owner-intent', exec: async () => { other = currentWork()?.caption ?? null; return { value: [] }; } });
  assert.equal(other, null, 'only the five reads are working');
  // The five reads' words: marked only while an executor runs. A read the dispatcher refuses (not ready here) never shows.
  const want: Array<[string, string]> = [['sense.mail.read', 'Reading Mail'], ['sense.mail.message', 'Reading Mail'], ['sense.reminders.read', 'Reading Reminders'], ['sense.contacts.read', 'Reading Contacts'], ['sense.calendar.read', 'Reading the calendar']];
  let ranCount = 0;
  for (const [id, caption] of want) {
    resetWorkForTests(); let during: string | null | undefined = 'unset';
    const out = await dispatchCapability({ id, requestedBy: 'owner-intent', exec: async () => { during = currentWork()?.caption ?? null; return { value: 1 }; } });
    if (out.status === 'ran') { ranCount++; assert.equal(during, caption, id); } else assert.equal(during, 'unset', `${id}: refused, so the executor never ran and nothing showed`);
    assert.equal(currentWork(), null, `${id} ends`);
  }
  assert.ok(ranCount >= 1, 'at least the calendar read ran in this fixture');
  // A refused read never shows: calendar consent off.
  resetWorkForTests(); setDispatchInputsForTests(() => ({ ...inputs(), consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: false }] as never[] } }));
  const everSeen: Array<string | null> = []; const offSeen = subscribeExecution(() => { everSeen.push(currentWork()?.caption ?? null); });
  let hit = false; const p = dispatchCapability({ id: 'sense.calendar.read', requestedBy: 'owner-intent', exec: async () => { hit = true; return { value: 1 }; } });
  assert.equal(currentWork(), null, 'not marked the moment it is asked');
  const refused = await p; offSeen();
  assert.equal(refused.status, 'refused'); assert.equal(hit, false); assert.equal(currentWork(), null);
  assert.deepEqual(everSeen, [], 'a refused read never showed working: no change was ever published');
  resetDispatcherForTests(); setDispatchInputsForTests(null);
});

/* ── "save this" ── */
await provesAsync({ ...C, id: 'v6886.v1.save_this_is_working_while_it_writes_and_saves_and_not_after', sourceRef: 'save/saveThis.ts saveThis → whileWorking(save:<turn>)' }, async () => {
  resetWorkForTests(); resetDispatcherForTests(); setDispatchInputsForTests(inputs);
  const during: Array<{ id?: string; caption?: string }> = [];
  const deps: SaveDeps = { read: async () => ({ what: 'write-up', where: 'project', project: 'Studio' }),
    write: async () => { during.push({ id: currentWork()?.id, caption: currentWork()?.caption }); return ''; } };
  const line = await saveThis('Save a write-up of what we decided.', { currentTurnId: 't-42', history: [], onText: () => undefined, onRoute: () => undefined } as never, deps);
  assert.match(line, /couldn't write that up/); assert.deepEqual(during, [{ id: 'save:t-42', caption: 'Saving this' }]);
  assert.equal(currentWork(), null, 'not working after');
  const thrown = await saveThis('Save a write-up.', { currentTurnId: 't-43', history: [], onText: () => undefined, onRoute: () => undefined } as never, { read: async () => { throw new Error('no apple'); }, write: async () => { throw new Error('no deep seat'); } });
  assert.match(thrown, /couldn't write|nothing/i); assert.equal(currentWork(), null, 'a failed save is not left working');
  resetDispatcherForTests(); setDispatchInputsForTests(null);
});

/* ── the scribe's phases ── */
await provesAsync({ ...C, id: 'v6886.v1.the_scribe_phases_say_taking_minutes_then_writing_the_minutes_then_nothing', sourceRef: 'scribe/scribeSession.ts set() MINUTES_CAPTION' }, async () => {
  resetScribeForTests(); resetWorkForTests();
  const phases: Array<[string, string | undefined]> = []; let atMinutes: string | undefined;
  const cmds: string[] = [];
  const t: ScribeTransport = { kind: 'standalone', command: async b => { cmds.push(String(b.cmd)); return { ok: true, status: 200, body: {} }; } };
  configureScribe({ brains: () => ({}), cloudAvailable: () => false, onMinutes: async () => { atMinutes = currentWork()?.caption; } });
  attachScribeTransport(t);
  const watch = () => phases.push([scribeState().phase, currentWork()?.caption]);
  const off = subscribeExecution(watch);
  assert.equal(await startScribe({ origin: 'tap' }), true);
  assert.equal(scribeState().phase, 'starting'); assert.equal(currentWork()?.caption, 'Taking minutes', 'starting');
  noteScribeEvent({ type: 'scribeStarted', wallStart: 1, capSec: 600 } as never);
  assert.equal(scribeState().phase, 'scribing'); assert.equal(currentWork()?.caption, 'Taking minutes', 'scribing');
  await stopScribe(); assert.equal(scribeState().phase, 'stopping'); assert.equal(currentWork()?.caption, 'Taking minutes', 'stopping');
  noteScribeEvent({ type: 'scribeStopped', reason: 'stop' } as never);
  for (let i = 0; i < 200 && scribeState().phase !== 'done'; i++) await settle(10);
  assert.equal(scribeState().phase, 'done'); assert.equal(atMinutes, 'Writing the minutes', 'while the minutes are written');
  assert.equal(currentWork(), null, 'done: nothing');
  assert.ok(phases.some(([p, c]) => p === 'writing' && c === 'Writing the minutes'));
  assert.ok(cmds.includes('scribeStart') && cmds.includes('scribeStop'));
  off();
  // A reset ends it (a scribe left mid-meeting by a test never leaves the mark behind).
  attachScribeTransport(t); assert.equal(await startScribe({ origin: 'tap' }), true); assert.equal(currentWork()?.caption, 'Taking minutes');
  resetScribeForTests(); assert.equal(currentWork(), null);
});

/* ── a model's packet run ── */
const neon = () => { __resetDiscoveriesForTests(); __resetIntakeForTests(); resetPacketRunsForTests(); recordRawCatalog('gemini', [{ id: 'gemini-4-neon', displayName: 'Gemini 4 Neon' }]); return { provider: 'gemini' as const, model: 'gemini-4-neon', firstSeenAt: 1_000, facts: { displayName: 'Gemini 4 Neon' } } as never; };
await provesAsync({ ...C, id: 'v6886.v1.a_packet_run_is_working_from_start_to_end_including_when_it_fails', sourceRef: 'analyst/live.ts preparePacketFor beginWork/endWork (packet:<key>)' }, async () => {
  let mem: string | null = null; setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } }); await loadAnalyst();
  resetWorkForTests(); const ask: LocalAsk = async () => ({ value: '', source: 'not_found' } as never);
  // Web pages off: the run ends cleanly (web-off). Working is seen from inside the run.
  const seen: Array<{ id?: string; caption?: string }> = [];
  const off: PacketWeb = { pagesOn: async () => { seen.push({ id: currentWork()?.id, caption: currentWork()?.caption }); return false; }, read: async () => [], rank: async () => [] };
  const run = await preparePacketFor(neon(), { ask, web: off });
  assert.equal(run.state, 'web-off', run.text); assert.equal(seen.length, 1);
  assert.equal(seen[0].caption, 'Gathering the facts on Gemini 4 Neon'); assert.match(seen[0].id!, /^packet:/);
  assert.equal(currentWork(), null, 'ended with the run');
  // A run that throws (a web whose pagesOn cannot even be read): it says it did not finish and the mark is gone.
  const marks: Array<string | undefined> = [];
  const web = { get pagesOn(): never { marks.push(currentWork()?.caption); throw new Error('the web fell over'); }, read: async () => [], rank: async () => [] } as unknown as PacketWeb;
  const bad = await preparePacketFor(neon(), { ask, web });
  assert.deepEqual(marks, ['Gathering the facts on Gemini 4 Neon'], 'the failure happened inside the marked run');
  assert.equal(bad.state, 'failed', `${bad.state} ${bad.text}`); assert.match(bad.text ?? '', /didn’t finish: the web fell over/); assert.equal(currentWork(), null, 'a failed run is not left working');
  // Stopped by Ty (the signal): ends too.
  const ac = new AbortController(); ac.abort();
  const stopped = await preparePacketFor(neon(), { ask, web: { pagesOn: async () => true, read: async () => [], rank: async () => [] }, signal: ac.signal });
  assert.equal(stopped.state, 'stopped'); assert.equal(currentWork(), null, 'a stopped run is not left working');
  // One run per model at a time: the second call while one runs does not mark twice, and the mark ends once.
  let release: () => void = () => undefined; const gate = new Promise<void>(r => { release = r; });
  const slow: PacketWeb = { pagesOn: async () => { await gate; return false; }, read: async () => [], rank: async () => [] };
  const d = neon(); const first = preparePacketFor(d, { ask, web: slow }); await settle(5);
  assert.equal(currentWork()?.caption, 'Gathering the facts on Gemini 4 Neon', 'working while it waits');
  const second = await preparePacketFor(d, { ask, web: slow }); assert.equal(second.state, 'running', 'the running one is returned');
  assert.ok(currentWork(), 'the second call ending did not end the first one\'s mark');
  release(); await first; assert.equal(currentWork(), null);
  setAnalystBackingForTests(null);
});

/* ── Hub jobs TIA started ── */
const job = (id: string, o: Record<string, unknown> = {}) => ({ id, name: `Job ${id}`, goal: 'Do a thing', roles: [{ model: 'm' }], tasks: [], tai: { startedAt: 1 }, status: 'running', ...o });
const host = (jobs: unknown[], phase: (j: { id: string }) => string): TaiHubHost & { fire(): void } => {
  const subs = new Set<() => void>();
  return { commands: {} as never, jobs: () => jobs as never, crew: () => ({ roles: [] }), view: j => ({ phase: phase(j as never) as never, needs: [] }), subscribe: f => { subs.add(f); return () => { subs.delete(f); }; }, fire: () => { for (const f of [...subs]) f(); } };
};
await provesAsync({ ...C, id: 'v6886.v1.hub_work_lines_are_the_jobs_tia_started_that_are_planning_or_working', sourceRef: 'controls/taiHub.ts hubWorkLines, watchHubWork' }, async () => {
  resetTaiHubForTests(); resetWorkForTests();
  const phases: Record<string, string> = { a: 'running', b: 'planning', c: 'running', d: 'awaiting-approval', e: 'running' };
  const jobs = [job('a'), job('b'), job('c', { tai: undefined }), job('d'), job('e', { archivedAt: 5 })];
  const h = host(jobs, j => phases[j.id]!); const unset = setTaiHubHost(h);
  const lines = hubWorkLines(jobs as never);
  assert.deepEqual([...lines.keys()], ['hub:a', 'hub:b'], 'TIA-started (tai set), not archived, planning or working only');
  assert.equal(lines.get('hub:a'), 'Job a · working in the Hub'); assert.equal(lines.get('hub:b'), 'Job b · planning in the Hub');
  // The watcher: reads again on each change of the Hub's jobs, ends what stopped, ends all on stop.
  const stop = watchHubWork();
  assert.ok(currentWork(), 'working at once'); assert.match(currentWork()!.id, /^hub:/);
  phases.a = 'result'; phases.b = 'running'; h.fire();
  assert.equal(currentWork()!.id, 'hub:b'); assert.equal(currentWork()!.caption, 'Job b · working in the Hub', 'a changed phase changes the line');
  phases.b = 'result'; h.fire(); assert.equal(currentWork(), null, 'every job finished: not working');
  phases.a = 'running'; h.fire(); assert.equal(currentWork()!.id, 'hub:a');
  stop(); assert.equal(currentWork(), null, 'stopping the watcher ends its marks'); phases.a = 'planning'; h.fire(); assert.equal(currentWork(), null, 'and it no longer listens');
  // No host loaded: nothing to watch, nothing marked; a host arriving later is picked up.
  unset(); const stop2 = watchHubWork(); assert.equal(currentWork(), null);
  phases.a = 'running'; const h2 = host(jobs, j => phases[j.id]!); const unset2 = setTaiHubHost(h2); assert.ok(currentWork(), 'a Hub host that arrives is read'); 
  unset2(); assert.equal(currentWork(), null, 'and its leaving ends the marks'); stop2(); resetTaiHubForTests(); resetWorkForTests();
});

/* ── the sleep pass ── */
proves({ ...C, id: 'v6886.v1.sleep_work_caption_words', sourceRef: 'sleep/sleepWork.ts sleepWorkCaption' }, () => {
  assert.equal(sleepWorkCaption(null), null); assert.equal(sleepWorkCaption(undefined), null);
  assert.equal(sleepWorkCaption({ state: 'idle', open: null }), null); assert.equal(sleepWorkCaption({ state: 'paused' as never, open: null }), null);
  assert.equal(sleepWorkCaption({ state: 'running', open: null }), 'Sleep pass');
  assert.equal(sleepWorkCaption({ state: 'running', open: { passId: 'p', steps: 9, done: 4 } }), 'Sleep pass · step 5 of 9');
  assert.equal(sleepWorkCaption({ state: 'running', open: { passId: 'p', steps: 9, done: 9 } }), 'Sleep pass · step 9 of 9', 'never past the last step');
  assert.equal(sleepWorkCaption({ state: 'running', open: { passId: 'p', steps: 0, done: 0 } }), 'Sleep pass', 'no steps known');
});
await provesAsync({ ...C, id: 'v6886.v1.the_sleep_watcher_reads_nothing_before_firstms', sourceRef: 'sleep/sleepWork.ts watchSleepWork firstMs (TIA appearing reads nothing from the launcher)' }, async () => {
  resetWorkForTests(); let reads = 0;
  const stop = watchSleepWork({ everyMs: 5, firstMs: 80, read: async () => { reads++; return { state: 'running', open: null } as never; }, visible: () => true });
  await settle(40); assert.equal(reads, 0, 'nothing read before firstMs'); assert.equal(currentWork(), null);
  await settle(120); assert.ok(reads > 0, 'asks after firstMs'); assert.equal(currentWork()?.caption, 'Sleep pass');
  stop(); assert.equal(currentWork(), null);
  // stopped before firstMs: never reads
  let r2 = 0; const stop2 = watchSleepWork({ everyMs: 5, firstMs: 40, read: async () => { r2++; return { state: 'idle', open: null } as never; } }); stop2(); await settle(100); assert.equal(r2, 0, 'stopping before the first ask cancels it');
});
await provesAsync({ ...C, id: 'v6886.v1.the_sleep_watcher_marks_while_it_runs_skips_a_hidden_page_and_ends_on_stop', sourceRef: 'sleep/sleepWork.ts watchSleepWork' }, async () => {
  resetWorkForTests();
  let status: { state: string; open: { passId: string; steps: number; done: number } | null } = { state: 'running', open: { passId: 'p', steps: 3, done: 0 } }, reads = 0, shown = true, fail = false;
  const stop = watchSleepWork({ everyMs: 8, firstMs: 0, read: async () => { reads++; if (fail) throw new Error('launcher down'); return status as never; }, visible: () => shown });
  await settle(30);
  assert.equal(currentWork()?.id, SLEEP_WORK_ID); assert.equal(currentWork()?.caption, 'Sleep pass · step 1 of 3');
  status = { state: 'running', open: { passId: 'p', steps: 3, done: 1 } }; await settle(30); assert.equal(currentWork()?.caption, 'Sleep pass · step 2 of 3', 'it follows the pass');
  status = { state: 'idle', open: null }; await settle(30); assert.equal(currentWork(), null, 'finished: not working');
  status = { state: 'running', open: null }; shown = false; const before = reads; await settle(30); assert.equal(reads, before, 'a hidden page does not ask'); assert.equal(currentWork(), null);
  shown = true; await settle(30); assert.equal(currentWork()?.caption, 'Sleep pass', 'asks again when shown');
  fail = true; await settle(30); assert.equal(currentWork(), null, 'the launcher not answering: nothing is known to run');
  fail = false; await settle(30); assert.ok(currentWork());
  stop(); assert.equal(currentWork(), null, 'stopping ends it'); const after = reads; await settle(30); assert.equal(reads, after, 'and it stops asking'); resetWorkForTests();
});

finishEvidenceSuite('v6.8.8.6 Gate V1: one working state (events.ts, dispatcher reads, save this, scribe, packet runs, Hub jobs, sleep pass)');
