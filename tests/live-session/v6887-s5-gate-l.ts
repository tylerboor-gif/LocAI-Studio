// v6.8.8.7 session 5, Gate L (Ty's rulings after his second measurement): the paid model's deep brain first with tools is live
// (L1), his trial changes only the private cloud (L4), and a replay withdraws every memory it kept (L5). Real router/intents.ts,
// brains/paidBrain.ts, telemetry/replay.ts; stub deps; made-up data; no clock, no network, no model. $0.
// Proves: L1 the records hold the ruled values and stay frozen, with the paid choice selected a turn reads deep-first with tools,
// for the private cloud too since v6.8.8.8 s3 (A0); L4 deepTrialApplies is false for both brains now and the trial changes
// no value (it turned the private cloud deep-first with tools while that one was split); L5 replayMemories withdraws a kept and a
// corrected memory of the replay's sentences, never an `already` one, plus a tai-learned memory made inside the run window, never an
// older one, another source or a deleted one, each id once; runConversationReplay withdraws in its finally (even when the run throws
// or is stopped), counts only removals that worked, and a removal that rejects does not throw. (L4's switch line and the chip are
// proved mounted in tests/mounted-ui/v6887-s4-checkup-rows.tsx.)
import '../support/setup';
import { strict as assert } from 'node:assert';
import { LIVE_DEEP_TOOLS, LIVE_TURN_ARRANGEMENT, DEEP_SEAT_BRAINS, deepTrialApplies, deepTrialOn, setDeepTrial, setArrangementForRun, turnArrangement, deepToolsOn } from '../../src/utils/tai/router/intents';
import { resetPaidBrainForTests, selectPaidCard, setPaidKeysForTests } from '../../src/utils/tai/brains/paidBrain';
import { replayMemories, runConversationReplay, REPLAY_TURNS, type ReplayDeps } from '../../src/utils/tai/telemetry/replay';
import type { TaiMemory } from '../../src/utils/tai/contracts/memory';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const clean = () => { setArrangementForRun(null); setDeepTrial(false); resetPaidBrainForTests(); localStorage.clear(); setPaidKeysForTests(() => 'made-up-key'); };

proves({ ...C, id: 'v6887.s5.l1.the_records_hold_the_ruled_values_frozen_and_a_turn_reads_them_per_seat', sourceRef: 'router/intents.ts LIVE_TURN_ARRANGEMENT, LIVE_DEEP_TOOLS, deepSeatNow' }, () => {
  // rewritten in v6.8.8.8 s3 (A0, Ty 12-10): the private cloud's records are deep-first with tools too; the proof is the same (frozen, read per seat)
  clean();
  try {
    assert.deepEqual([...DEEP_SEAT_BRAINS], ['pcc', 'paid']);
    assert.deepEqual(LIVE_TURN_ARRANGEMENT, { pcc: 'deep-first', paid: 'deep-first' }); assert.deepEqual(LIVE_DEEP_TOOLS, { pcc: true, paid: true });
    assert.ok(Object.isFrozen(LIVE_TURN_ARRANGEMENT) && Object.isFrozen(LIVE_DEEP_TOOLS), 'frozen');
    assert.throws(() => { (LIVE_TURN_ARRANGEMENT as Record<string, string>).pcc = 'split'; }); assert.equal(LIVE_TURN_ARRANGEMENT.pcc, 'deep-first');
    // nothing set, no paid choice: the private cloud is in the seat
    assert.equal(turnArrangement(), 'deep-first'); assert.equal(deepToolsOn(), true);
    assert.equal(turnArrangement('pcc'), 'deep-first'); assert.equal(deepToolsOn('pcc'), true);
    // the paid card selected: the paid model is in the seat
    selectPaidCard(true);
    assert.equal(turnArrangement(), 'deep-first'); assert.equal(deepToolsOn(), true);
    assert.equal(turnArrangement('paid'), 'deep-first'); assert.equal(deepToolsOn('paid'), true);
    assert.equal(turnArrangement('pcc'), 'deep-first', 'named, the private cloud still reads its own'); assert.equal(deepToolsOn('pcc'), true);
    // a run that holds the older arrangement beats the records, for either seat
    setArrangementForRun({ arrangement: 'split', deepTools: false });
    for (const b of DEEP_SEAT_BRAINS) { assert.equal(turnArrangement(b), 'split'); assert.equal(deepToolsOn(b), false); }
  } finally { clean(); }
});

proves({ ...C, id: 'v6887.s5.l4.the_trial_applies_only_to_the_private_cloud_and_leaves_the_paid_values', sourceRef: 'router/intents.ts deepTrialApplies, turnArrangement, deepToolsOn' }, () => {
  // rewritten in v6.8.8.8 s3 (A0): both deep brains are live on deep brain first with tools, so the trial applies to neither and
  // changes nothing (it applied to the private cloud while that one was split and off); the run's held arrangement still beats it.
  clean();
  try {
    assert.equal(deepTrialOn(), false); assert.equal(deepTrialApplies('pcc'), false, 'trial off: applies to nothing'); assert.equal(deepTrialApplies('paid'), false); assert.equal(deepTrialApplies(), false);
    setDeepTrial(true);
    assert.equal(deepTrialOn(), true, 'the switch is still his');
    assert.equal(deepTrialApplies('pcc'), false, 'the private cloud is live on deep brain first: nothing left to try'); assert.equal(deepTrialApplies('paid'), false);
    assert.equal(turnArrangement('pcc'), LIVE_TURN_ARRANGEMENT.pcc); assert.equal(deepToolsOn('pcc'), LIVE_DEEP_TOOLS.pcc, 'the private cloud: its own records');
    assert.equal(turnArrangement('paid'), LIVE_TURN_ARRANGEMENT.paid); assert.equal(deepToolsOn('paid'), LIVE_DEEP_TOOLS.paid, 'the paid model: unchanged');
    // the seat in use decides when no brain is named: either way, nothing to try
    assert.equal(deepTrialApplies(), false, 'private cloud in the seat'); selectPaidCard(true); assert.equal(deepTrialApplies(), false, 'paid model in the seat');
    assert.equal(turnArrangement(), 'deep-first'); assert.equal(deepToolsOn(), true);
    // a run's held arrangement still beats the trial
    setArrangementForRun({ arrangement: 'split', deepTools: false }); assert.equal(turnArrangement('pcc'), 'split'); assert.equal(deepToolsOn('pcc'), false); setArrangementForRun(null);
    setDeepTrial(false); selectPaidCard(false);
    assert.equal(deepTrialApplies('pcc'), false); assert.equal(turnArrangement('pcc'), 'deep-first'); assert.equal(deepToolsOn('pcc'), true, 'trial off again: the records');
    assert.deepEqual(LIVE_TURN_ARRANGEMENT, { pcc: 'deep-first', paid: 'deep-first' }, 'no record changed');
  } finally { clean(); }
});

/* ── L5 ── */
const SINCE = 1_000_000, UNTIL = 1_900_000;
const [S1, S2, S3] = [REPLAY_TURNS[0]!.text, REPLAY_TURNS[1]!.text, REPLAY_TURNS[2]!.text];
const rec = (at: number, prompt: string, kept?: Record<string, unknown>) => ({ at, text: { prompt, response: 'Okay.' }, stages: {}, route: kept ? { kept } : {} }) as never;
const mem = (id: string, extra: Partial<TaiMemory> = {}): TaiMemory => ({ id, text: `Made-up fact ${id}.`, kind: 'fact', source: 'tai-learned', createdAt: SINCE + 100, updatedAt: SINCE + 100, sourceRefs: [], ...extra }) as TaiMemory;
const sorted = (a: string[]) => [...a].sort();

proves({ ...C, id: 'v6887.s5.l5.replayMemories_names_kept_and_corrected_and_the_runs_own_tai_learned_never_already_older_other_or_deleted', sourceRef: 'telemetry/replay.ts replayMemories' }, () => {
  // from the records: kept and corrected are withdrawn, `already` is not
  const records = [rec(SINCE + 10, S1, { outcome: 'kept', memoryId: 'm-kept' }), rec(SINCE + 20, S2, { outcome: 'corrected', memoryId: 'm-corr' }), rec(SINCE + 30, S3, { outcome: 'already', memoryId: 'm-already' })];
  assert.deepEqual(sorted(replayMemories(records, SINCE, [], UNTIL)), ['m-corr', 'm-kept']);
  // an `already` id is withdrawn only when it is also tai-learned made in the window
  assert.deepEqual(sorted(replayMemories(records, SINCE, [mem('m-already')], UNTIL)), ['m-already', 'm-corr', 'm-kept']);
  assert.deepEqual(sorted(replayMemories(records, SINCE, [mem('m-already', { createdAt: SINCE - 1 })], UNTIL)), ['m-corr', 'm-kept'], 'an already one made before the run stays');
  // records that are not the run's: before since, another sentence, no memory id, other outcomes
  const notOurs = [rec(SINCE - 5, S1, { outcome: 'kept', memoryId: 'o-old' }), rec(SINCE + 5, 'What is for dinner at my house?', { outcome: 'kept', memoryId: 'o-other' }),
    rec(SINCE + 6, S1, { outcome: 'kept' }), rec(SINCE + 7, S1, { outcome: 'kept', memoryId: '' }), rec(SINCE + 8, S2, { outcome: 'not-kept', memoryId: 'o-nk' }), rec(SINCE + 9, S3)];
  assert.deepEqual(replayMemories(notOurs, SINCE, [], UNTIL), []);
  // from the store: tai-learned inside [since, until] (both ends), nothing else
  const store = [mem('w-in'), mem('w-start', { createdAt: SINCE }), mem('w-end', { createdAt: UNTIL }), mem('w-before', { createdAt: SINCE - 1 }), mem('w-after', { createdAt: UNTIL + 1 }),
    mem('w-owner', { source: 'owner' }), mem('w-noticed', { source: 'tai-noticed' }), mem('w-imported', { source: 'imported' }), mem('w-verified', { source: 'tai-verified' }), mem('w-deleted', { deletedAt: SINCE + 200 })];
  assert.deepEqual(sorted(replayMemories([], SINCE, store, UNTIL)), ['w-end', 'w-in', 'w-start']);
  // each id once, whether named twice in the records or also in the store
  const dup = [rec(SINCE + 10, S1, { outcome: 'kept', memoryId: 'm-1' }), rec(SINCE + 11, S1, { outcome: 'corrected', memoryId: 'm-1' })];
  assert.deepEqual(replayMemories(dup, SINCE, [mem('m-1'), mem('m-1')], UNTIL), ['m-1']);
  // a deleted memory the records name is still named (the store ignores a remove of it); the store list leaves it out
  assert.deepEqual(replayMemories([], SINCE, [mem('d', { deletedAt: 5 })], UNTIL), []);
});

/** Stub deps: what the run does, what the records and the store hold, and what removeMemory is asked. */
function rig(o: { run?: () => Promise<unknown>; records?: unknown[]; store?: TaiMemory[]; remove?: (id: string) => Promise<boolean> } = {}) {
  const removed: string[] = [], log: string[] = [];
  const deps: ReplayDeps = { now: () => UNTIL, putRow: async () => undefined, flush: async () => { log.push('flush'); }, turns: async () => ({ turns: (o.records ?? []) as never[] }), closeErrand: async () => undefined, ownerName: 'Madeup Person',
    memories: async () => { log.push('memories'); return o.store ?? []; }, removeMemory: async id => { removed.push(id); return o.remove ? o.remove(id) : true; },
    run: (async () => { log.push('run'); return o.run ? o.run() : { state: 'finished', done: REPLAY_TURNS.length, total: REPLAY_TURNS.length }; }) as never };
  return { deps, removed, log };
}
// the stub clock is fixed at UNTIL, so the run starts and ends at UNTIL; its records are dated just after
const R = (id: string, outcome = 'kept') => rec(UNTIL + 5, S1, { outcome, memoryId: id });

await provesAsync({ ...C, id: 'v6887.s5.l5.the_replay_withdraws_what_it_kept_in_its_finally_even_when_the_run_throws_or_is_stopped', sourceRef: 'telemetry/replay.ts runConversationReplay finally (memories, removeMemory)' }, async () => {
  const records = [R('m-kept'), R('m-corr', 'corrected'), R('m-already', 'already')];
  const store = [mem('m-learned', { createdAt: UNTIL }), mem('m-owner', { createdAt: UNTIL, source: 'owner' }), mem('m-old', { createdAt: UNTIL - 5_000_000 }), mem('m-gone', { createdAt: UNTIL, deletedAt: UNTIL })];
  for (const how of ['finished', 'stopped', 'throws'] as const) {
    const r = rig({ records, store, run: async () => { if (how === 'throws') throw new Error('the run broke'); return { state: how, done: 3, total: REPLAY_TURNS.length }; } });
    const res = await runConversationReplay({ deps: r.deps }).then(x => ({ x }), e => ({ e: String(e.message) }));
    if (how === 'throws') assert.equal((res as { e: string }).e, 'the run broke', 'the failure still reaches its caller'); else {
      const x = (res as { x: { progress: { state: string }; memoriesWithdrawn: number } }).x; assert.equal(x.progress.state, how); assert.equal(x.memoriesWithdrawn, 3, `${how}: three withdrawn`); }
    assert.deepEqual(sorted(r.removed), ['m-corr', 'm-kept', 'm-learned'], `${how}: exactly the expected ids, once each`);
    assert.deepEqual(r.log.slice(0, 3), ['run', 'flush', 'memories'], `${how}: after the run and the flush`);
  }
  // an aborted signal: the run reports stopped, the finally still withdraws
  const ac = new AbortController(), r = rig({ records, store, run: async () => { ac.abort(); return { state: 'stopped', done: 1, total: REPLAY_TURNS.length }; } });
  const res = await runConversationReplay({ deps: r.deps, signal: ac.signal }); assert.equal(res.progress.state, 'stopped'); assert.deepEqual(sorted(r.removed), ['m-corr', 'm-kept', 'm-learned']); assert.equal(res.memoriesWithdrawn, 3);
  // nothing kept: nothing asked, none withdrawn
  const none = rig({ store: [mem('m-old', { createdAt: SINCE - 1 })], records: [R('m-x', 'already')] });
  const out = await runConversationReplay({ deps: none.deps }); assert.deepEqual(none.removed, []); assert.equal(out.memoriesWithdrawn, 0);
});

await provesAsync({ ...C, id: 'v6887.s5.l5.memoriesWithdrawn_counts_only_removals_that_worked_and_a_failing_removal_or_list_never_throws', sourceRef: 'telemetry/replay.ts runConversationReplay finally (.then(r => r !== false, () => false))' }, async () => {
  const records = [R('a'), R('b'), R('c'), R('d')];
  const r = rig({ records, remove: async id => { if (id === 'b') throw new Error('store down'); if (id === 'c') return false; return true; } });
  const res = await runConversationReplay({ deps: r.deps });
  assert.deepEqual(r.removed, ['a', 'b', 'c', 'd'], 'every one was tried, a failure does not stop the rest'); assert.equal(res.memoriesWithdrawn, 2, 'only a and d worked'); assert.equal(res.progress.state, 'finished');
  // the list failing: nothing from the store, the records' ids are still withdrawn, nothing throws
  const bad = rig({ records: [R('a')] }); bad.deps.memories = async () => { throw new Error('list down'); };
  const res2 = await runConversationReplay({ deps: bad.deps }); assert.deepEqual(bad.removed, ['a']); assert.equal(res2.memoriesWithdrawn, 1);
});

finishEvidenceSuite('v6887-s5-gate-l');
