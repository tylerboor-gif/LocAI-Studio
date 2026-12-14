// v6.8.8.8 session 5, Gate Z (Z2, Z3): nothing a test makes outlives it in Ty's conversation. Z2: a finished action record is
// withdrawn (marked, never deleted, never an open one, never twice) and the memory pack no longer offers it; a replay's keep
// (`memory.remember`) is matched by the turn a withdrawn memory names or by the run's window. Z3: an automation made for a test
// (`madeFor: 'test'`, kept from its first save) is never due in his next conversation or on his phone, a notice queued for it
// is never handed out, and a replay cancels the timers it set. Real: capabilities/actionRecords.ts, memory/withMemory.ts
// recordedActionLines, telemetry/replay.ts (keepRecordOf, runConversationReplay), scripts/tai-store/triggers.mjs. Stubbed: the
// replay's run, memory store, timers; the trigger store's clock. Made-up data; no real date, no network, no model. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beginAction, finishAction, withdrawActions, actionRecords, findAction, resetActionRecordsForTests, type ActionRecord } from '../../src/utils/tai/capabilities/actionRecords';
import { recordedActionLines } from '../../src/utils/tai/memory/withMemory';
import { keepRecordOf, runConversationReplay, REPLAY_TURNS, type ReplayDeps } from '../../src/utils/tai/telemetry/replay';
import type { TaiMemory } from '../../src/utils/tai/contracts/memory';
import { createTriggers, validateTrigger, dueInConversation } from '../../scripts/tai-store/triggers.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

/* ── Z2: withdrawActions ─────────────────────────────────────────────────────────────────────────────────── */
const T0 = 2_000_000, DAY = 86_400_000;
const begin = (actionId: string, o: Partial<ActionRecord> = {}) => beginAction({ actionId, activityId: `act-${actionId}`, capabilityId: 'memory.remember', title: 'Remember something', paramsDigest: 'p-0', params: 'text: made-up fact', approval: null, attemptedAt: T0, turnId: null, ...o } as never);
const done = (actionId: string, o: Partial<ActionRecord> = {}, outcome: 'completed' | 'failed' | 'uncertain' = 'completed') => { begin(actionId, o); finishAction(actionId, outcome, null); };

proves({ ...C, id: 'v6888.s5.z2.withdrawActions_marks_only_finished_matches_leaves_the_rest_and_is_idempotent', sourceRef: 'capabilities/actionRecords.ts withdrawActions' }, () => {
  resetActionRecordsForTests();
  done('a-done'); done('a-failed', {}, 'failed'); done('a-other', { capabilityId: 'sense.calendar.create', title: 'Create an event' });
  begin('a-open');   // no outcome yet: never marked
  const match = (r: ActionRecord) => r.capabilityId === 'memory.remember';
  assert.equal(withdrawActions(match, 'made-up reason', T0 + 5), 2, 'the two finished matches');
  assert.equal(findAction('a-done')!.withdrawnAt, T0 + 5); assert.equal(findAction('a-done')!.withdrawn, 'made-up reason'); assert.equal(findAction('a-failed')!.withdrawnAt, T0 + 5);
  assert.equal(findAction('a-open')!.withdrawnAt ?? null, null, 'an open record is never withdrawn'); assert.equal(findAction('a-open')!.outcome, null);
  assert.equal(findAction('a-other')!.withdrawnAt ?? null, null, 'another capability is left alone');
  assert.equal(actionRecords().length, 4, 'nothing is deleted: the audit stays');
  assert.equal(findAction('a-done')!.outcome, 'completed', 'its outcome is untouched');
  // twice: nothing changes, nothing counted, the first mark stands
  assert.equal(withdrawActions(match, 'a later reason', T0 + 99), 0);
  assert.equal(findAction('a-done')!.withdrawnAt, T0 + 5); assert.equal(findAction('a-done')!.withdrawn, 'made-up reason');
  // the open one, once it finishes, is a finished match and can then be withdrawn
  finishAction('a-open', 'completed', null); assert.equal(withdrawActions(match, 'now finished', T0 + 7), 1);
  assert.equal(withdrawActions(() => false, 'none'), 0);
  resetActionRecordsForTests();
});

proves({ ...C, id: 'v6888.s5.z2.a_withdrawn_keep_is_offered_before_and_not_after_the_memory_pack_reads_the_records', sourceRef: 'memory/withMemory.ts recordedActionLines (withdrawnAt)' }, () => {
  resetActionRecordsForTests();
  done('keep-1', { attemptedAt: T0 });
  const now = T0 + 3_600_000, query = 'Do you remember what I asked you to keep?';
  const before = recordedActionLines(query, now);
  assert.equal(before.length, 1, 'a finished record sharing a word with the ask is offered'); assert.match(before[0]!.line, /Remember something/); assert.equal(before[0]!.id, 'action:keep-1');
  assert.equal(withdrawActions(r => r.actionId === 'keep-1', 'a replay kept this and withdrew it', now), 1);
  assert.deepEqual(recordedActionLines(query, now), [], 'withdrawn: not offered as something that stands');
  assert.deepEqual(recordedActionLines(query, now, actionRecords()), []);
  // a record of the same kind that was not withdrawn is still offered
  done('keep-2', { attemptedAt: T0 + 1_000 });
  assert.deepEqual(recordedActionLines(query, now).map(l => l.id), ['action:keep-2']);
  // and a window beyond the record days still leaves a withdrawn one out
  assert.deepEqual(recordedActionLines(query, T0 + 30 * DAY), []);
  resetActionRecordsForTests();
});

/* ── Z2: keepRecordOf ────────────────────────────────────────────────────────────────────────────────────── */
const SINCE = 1_000_000, UNTIL = 1_900_000;
const mem = (id: string, extra: Partial<TaiMemory> = {}): TaiMemory => ({ id, text: `Made-up fact ${id}.`, kind: 'fact', source: 'tai-learned', createdAt: SINCE + 100, updatedAt: SINCE + 100, sourceRefs: [], ...extra }) as TaiMemory;
const arec = (o: Partial<ActionRecord>): ActionRecord => ({ actionId: 'x', activityId: 'y', capabilityId: 'memory.remember', title: 'Remember something', paramsDigest: 'p', params: '', approval: null, attemptedAt: SINCE - 500_000, pageId: 'p', turnId: null, outcome: 'completed', outcomeAt: 1, detail: null, ...o });

proves({ ...C, id: 'v6888.s5.z2.keepRecordOf_matches_by_the_turn_a_withdrawn_memory_names_or_by_the_runs_window_and_nothing_else', sourceRef: 'telemetry/replay.ts keepRecordOf' }, () => {
  const memories = [mem('m-1', { sourceRefs: ['turn:t-7', 'other:zzz'] as never }), mem('m-2', { sourceRefs: ['turn:t-8'] as never }), mem('m-kept-by-owner', { sourceRefs: ['turn:t-9'] as never })];
  const match = keepRecordOf(memories, ['m-1', 'm-2'], SINCE, UNTIL);
  assert.equal(match(arec({ turnId: 't-7' })), true, 'by the turn a withdrawn memory names (even dated outside the window)');
  assert.equal(match(arec({ turnId: 't-8' })), true);
  assert.equal(match(arec({ turnId: 't-9' })), false, 'a turn only a memory that was not withdrawn names');
  assert.equal(match(arec({ turnId: 't-other', attemptedAt: SINCE - 1 })), false, 'a record outside the window on another turn');
  assert.equal(match(arec({ turnId: 't-other', attemptedAt: UNTIL + 1 })), false);
  assert.equal(match(arec({ turnId: null, attemptedAt: SINCE - 1 })), false);
  assert.equal(match(arec({ turnId: 't-other', attemptedAt: SINCE })), true, 'by the window (both ends)'); assert.equal(match(arec({ turnId: null, attemptedAt: UNTIL })), true);
  assert.equal(match(arec({ turnId: 't-7', capabilityId: 'sense.calendar.create' })), false, 'another capability is never matched, on the named turn or in the window');
  assert.equal(match(arec({ attemptedAt: SINCE + 5, capabilityId: 'sense.calendar.create' })), false);
  // nothing withdrawn: only the window
  const none = keepRecordOf(memories, [], SINCE, UNTIL);
  assert.equal(none(arec({ turnId: 't-7' })), false); assert.equal(none(arec({ attemptedAt: SINCE + 1 })), true);
});

/* ── Z2 and Z3: the replay's finally ─────────────────────────────────────────────────────────────────────── */
let clock = SINCE;
const S1 = REPLAY_TURNS[0]!.text;
const keepOf = (id: string) => ({ at: SINCE + 10, text: { prompt: S1, response: 'Okay.' }, stages: {}, route: { kept: { outcome: 'kept', memoryId: id } } }) as never;
function rig(o: { store?: TaiMemory[]; records?: unknown[]; withdraw?: ReplayDeps['withdrawActions']; timers?: () => Promise<Array<{ id: string; label: string; setAt: number; endsAt: number }> | null>; cancel?: (id: string) => Promise<unknown> } = {}) {
  clock = SINCE;
  const cancelled: string[] = [], matchers: Array<(r: ActionRecord) => boolean> = [], reasons: string[] = [];
  const deps: ReplayDeps = { now: () => clock, putRow: async () => undefined, flush: async () => undefined, turns: async () => ({ turns: (o.records ?? []) as never[] }), closeErrand: async () => undefined, ownerName: 'Madeup Person',
    memories: async () => o.store ?? [], removeMemory: async () => true,
    run: (async () => { clock = UNTIL; return { state: 'finished', done: REPLAY_TURNS.length, total: REPLAY_TURNS.length }; }) as never,
    withdrawActions: o.withdraw ?? ((m, why) => { matchers.push(m); reasons.push(why); return 2; }),
    timers: o.timers ?? (async () => []), cancelTimer: async (id: string) => { cancelled.push(id); return o.cancel ? o.cancel(id) : undefined; } };
  return { deps, cancelled, matchers, reasons };
}

await provesAsync({ ...C, id: 'v6888.s5.z2.the_replay_reports_actionsWithdrawn_and_hands_withdrawActions_a_matcher_that_matches_the_keeps_record', sourceRef: 'telemetry/replay.ts runConversationReplay (keepRecordOf, withdrawActions)' }, async () => {
  const r = rig({ records: [keepOf('m-kept')], store: [mem('m-kept', { sourceRefs: ['turn:t-keep'] as never }), mem('m-old', { createdAt: SINCE - 10, sourceRefs: ['turn:t-old'] as never })] });
  const res = await runConversationReplay({ deps: r.deps });
  assert.equal(res.memoriesWithdrawn, 1); assert.equal(res.actionsWithdrawn, 2, 'the count is what withdrawActions returned');
  assert.equal(r.matchers.length, 1); assert.match(r.reasons[0]!, /replay/i);
  const m = r.matchers[0]!;
  assert.equal(m(arec({ turnId: 't-keep', attemptedAt: SINCE - 900_000 })), true, 'the keep named by the withdrawn memory\'s turn');
  assert.equal(m(arec({ turnId: 't-old', attemptedAt: SINCE - 900_000 })), false, 'the turn of a memory that was not withdrawn');
  assert.equal(m(arec({ turnId: 't-else', attemptedAt: UNTIL + 5 })), false); assert.equal(m(arec({ turnId: 't-else', attemptedAt: SINCE + 20 })), true, 'inside the window');
  assert.equal(m(arec({ turnId: 't-keep', capabilityId: 'sense.calendar.create' })), false);
  // the real withdrawActions, end to end: the record of the keep is marked, one of his own keeps outside the window is not
  resetActionRecordsForTests();
  done('keep-replay', { turnId: 't-keep', attemptedAt: SINCE - 900_000 }); done('keep-his', { turnId: 't-his', attemptedAt: SINCE - 900_000 });
  const real = rig({ records: [keepOf('m-kept')], store: [mem('m-kept', { sourceRefs: ['turn:t-keep'] as never })], withdraw: withdrawActions });
  const out = await runConversationReplay({ deps: real.deps });
  assert.equal(out.actionsWithdrawn, 1); assert.ok(findAction('keep-replay')!.withdrawnAt); assert.equal(findAction('keep-his')!.withdrawnAt ?? null, null);
  resetActionRecordsForTests();
  // nothing kept: the matcher is still asked and the count is what it returns (0 here)
  const none = rig({ withdraw: () => 0 }); assert.equal((await runConversationReplay({ deps: none.deps })).actionsWithdrawn, 0);
});

await provesAsync({ ...C, id: 'v6888.s5.z3.the_replay_cancels_a_timer_set_inside_its_window_and_not_one_set_before_it', sourceRef: 'telemetry/replay.ts runConversationReplay (timers, cancelTimer)' }, async () => {
  const timers = [{ id: 't-before', label: 'a', setAt: SINCE - 1, endsAt: UNTIL + 9_000 }, { id: 't-start', label: 'b', setAt: SINCE, endsAt: UNTIL + 9_000 }, { id: 't-inside', label: 'c', setAt: SINCE + 500, endsAt: UNTIL + 9_000 }, { id: 't-end', label: 'd', setAt: UNTIL, endsAt: UNTIL + 9_000 }, { id: 't-after', label: 'e', setAt: UNTIL + 1, endsAt: UNTIL + 9_000 }];
  const r = rig({ timers: async () => timers });
  const res = await runConversationReplay({ deps: r.deps });
  assert.deepEqual(r.cancelled, ['t-start', 't-inside', 't-end'], 'only the ones set inside the run (both ends)'); assert.equal(res.timersCancelled, 3);
  // a cancel that rejects is not counted and does not stop the rest; a failing list cancels nothing and never throws
  const bad = rig({ timers: async () => timers, cancel: async (id) => { if (id === 't-inside') throw new Error('timers down'); } });
  assert.equal((await runConversationReplay({ deps: bad.deps })).timersCancelled, 2); assert.deepEqual(bad.cancelled, ['t-start', 't-inside', 't-end']);
  const down = rig({ timers: async () => { throw new Error('list down'); } }); const dres = await runConversationReplay({ deps: down.deps });
  assert.equal(dres.timersCancelled, 0); assert.deepEqual(down.cancelled, []);
  const nul = rig({ timers: async () => null }); assert.equal((await runConversationReplay({ deps: nul.deps })).timersCancelled, 0);
});

/* ── Z3: the trigger store ───────────────────────────────────────────────────────────────────────────────── */
const MON = new Date(2026, 10, 2, 8, 0).getTime();   // a made-up Monday, 08:00 local, on the store's own fake clock
function world() {
  let now = MON;
  const store = createTriggers({ dir: mkdtempSync(join(tmpdir(), 'locai-z3-')), now: () => now, autoTick: false });
  const api = async (method: 'GET' | 'POST', path: string, body: unknown = {}) => {
    let code = 0, out: any = null;
    await store.handleLocal(new URL(`http://launcher.invalid/tai/triggers${path}`), { method, socket: null } as never, (c: number, b: unknown) => { code = c; out = b; }, async () => ({ b: body, body } as never));
    return { code, body: out };
  };
  const save = async (name: string, extra: Record<string, unknown> = {}) => {
    const v = await api('POST', '/save', { name, kind: 'schedule', schedule: { time: '09:00', days: [0, 1, 2, 3, 4, 5, 6] }, action: { kind: 'say', text: 'Stand up and stretch.' }, delivery: { mac: false, remote: false, nextConversation: true }, ...extra });
    assert.equal(v.code, 200, JSON.stringify(v.body));
    const t = v.body.triggers.find((x: any) => x.name === name); await api('POST', '/enable', { id: t.id, enabled: true }); return t.id as string;
  };
  const nextNotices = () => store.notices('next') as Array<{ triggerId: string; text: string }>;
  const runOutcome = async (id: string, text: string) => {   // Run now, claim it as the window would, and report its outcome
    const rn = await api('POST', '/run-now', { id }); assert.equal(rn.code, 200);
    store.runnerHeartbeat('z3-runner');
    const claimed = await api('GET', '/next?runnerId=z3-runner'); assert.equal(claimed.code, 200); assert.ok(claimed.body.run, 'the run was handed out');
    const o = await api('POST', '/outcome', { runId: claimed.body.run.id, status: 'done', text, headline: text, delivered: { mac: 'requested' } }); assert.equal(o.code, 200);
  };
  return { store, api, save, nextNotices, runOutcome, set: (t: number) => { now = t; }, state: () => store._state() };
}

proves({ ...C, id: 'v6888.s5.z3.dueInConversation_is_the_flag_and_never_for_a_test', sourceRef: 'triggers.mjs dueInConversation' }, () => {
  assert.equal(dueInConversation({ delivery: { nextConversation: true } }), true);
  assert.equal(dueInConversation({ delivery: { nextConversation: false } }), false);
  assert.equal(dueInConversation({ delivery: { nextConversation: true }, madeFor: 'test' }), false, 'never for a test, whatever its delivery says');
  assert.equal(dueInConversation({ delivery: { nextConversation: true }, madeFor: null }), true);
  assert.equal(dueInConversation({}), false); assert.equal(dueInConversation(null), false);
});

proves({ ...C, id: 'v6888.s5.z3.validateTrigger_keeps_madeFor_test_from_the_first_save_and_forces_its_delivery_off', sourceRef: 'triggers.mjs validateTrigger' }, () => {
  const base = { name: 'x', kind: 'schedule', schedule: { time: '15:00', days: [1] }, action: { kind: 'say', text: 'Stretch.' }, delivery: { mac: true, remote: true, nextConversation: true } };
  const owner = validateTrigger(base).trigger!;
  assert.equal(owner.madeFor, undefined, 'an owner automation carries no mark'); assert.deepEqual(owner.delivery, { mac: true, remote: true, nextConversation: true });
  const test = validateTrigger({ ...base, madeFor: 'test' }).trigger!;
  assert.equal(test.madeFor, 'test'); assert.deepEqual(test.delivery, { mac: true, remote: false, nextConversation: false }, 'neither the phone nor the next conversation, though asked');
  // an edit cannot drop it ...
  const edited = validateTrigger({ ...base, madeFor: null, delivery: { mac: true, remote: true, nextConversation: true } }, test).trigger!;
  assert.equal(edited.madeFor, 'test'); assert.equal(edited.delivery.remote, false); assert.equal(edited.delivery.nextConversation, false);
  // ... nor add it to an owner automation
  const stays = validateTrigger({ ...base, madeFor: 'test' }, owner).trigger!;
  assert.equal(stays.madeFor, undefined, 'an owner trigger saved again with madeFor test stays an owner trigger'); assert.equal(stays.delivery.nextConversation, true); assert.equal(stays.delivery.remote, true);
  assert.equal(validateTrigger({ ...base, madeFor: 'something-else' }).trigger!.madeFor, undefined, 'only "test" is a mark');
});

await provesAsync({ ...C, id: 'v6888.s5.z3.a_test_trigger_never_yields_a_next_notice_after_a_missed_run_or_a_run_outcome_while_an_owner_trigger_does', sourceRef: 'triggers.mjs keepSayForNext, outcome route, notices' }, async () => {
  const w = world();
  const ownerId = await w.save('Owner stretch'), testId = await w.save('Probe stretch', { madeFor: 'test' });
  const rec = w.state().triggers.find((t: any) => t.id === testId); assert.equal(rec.madeFor, 'test'); assert.equal(rec.delivery.nextConversation, false, 'forced off at the save');
  // the store's own routes also hold when the record itself says next-conversation (a record saved by an older build)
  rec.delivery.nextConversation = true; rec.delivery.remote = true;
  // a missed run (LocAI was closed at 09:00): the owner's is kept for his next conversation, the test's is not
  w.set(new Date(2026, 10, 3, 9, 30).getTime()); w.store.tick();
  const missed = w.nextNotices();
  assert.deepEqual(missed.map(n => n.triggerId), [ownerId], 'only the owner automation is told next conversation'); assert.match(missed[0]!.text, /Stand up and stretch/);
  // a run outcome with text: the owner's is queued for next (and remote), the test's neither
  await w.runOutcome(ownerId, 'Owner words.'); await w.runOutcome(testId, 'Test words.');
  assert.deepEqual(w.nextNotices().map(n => n.triggerId), [ownerId]);
  assert.equal(w.store.notices('remote').some((n: any) => n.triggerId === testId), false, 'never to his phone');
  assert.equal(w.store.notices('remote').some((n: any) => n.triggerId === ownerId), false, 'the owner one asked for no phone delivery here (remote false)');
  assert.equal(w.state().notices.some((n: any) => n.triggerId === testId), false, 'nothing was even queued for the test automation');
});

await provesAsync({ ...C, id: 'v6888.s5.z3.a_notice_queued_for_a_trigger_before_it_was_marked_is_not_handed_out_and_an_owner_trigger_saved_again_as_test_stays_owner', sourceRef: 'triggers.mjs notices(channel); save route (existing)' }, async () => {
  const w = world();
  const id = await w.save('Closed stretch');
  w.set(new Date(2026, 10, 3, 9, 30).getTime()); w.store.tick();
  assert.equal(w.nextNotices().length, 1, 'an owner automation: its late notice is handed out');
  // saved again as madeFor test: it stays an owner trigger and its notice still stands
  const again = await w.api('POST', '/save', { id, name: 'Closed stretch', kind: 'schedule', schedule: { time: '09:00', days: [0, 1, 2, 3, 4, 5, 6] }, action: { kind: 'say', text: 'Stand up and stretch.' }, delivery: { mac: false, remote: false, nextConversation: true }, madeFor: 'test' });
  assert.equal(again.code, 200); const t = again.body.triggers.find((x: any) => x.id === id);
  assert.equal(t.madeFor ?? null, null); assert.equal(t.delivery.nextConversation, true); assert.equal(w.nextNotices().length, 1);
  // a trigger that the record marks as a test (from the first save) has its earlier notice held back
  w.state().triggers.find((x: any) => x.id === id).madeFor = 'test';
  assert.deepEqual(w.nextNotices(), [], 'a notice queued earlier for a test automation is not handed out');
  assert.equal(w.state().notices.length > 0, true, 'it is kept, only not handed out');
});

finishEvidenceSuite('v6888-s5-gate-z');
