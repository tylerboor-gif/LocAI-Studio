// v6.8.8.7 session 2, Gate J3: the conversation replay runs under an arrangement for that run only. With 'deep-first' the
// run sees turnArrangement() 'deep-first' and deepToolsOn() true while it runs, and the live values are back after it, also
// when the run throws or is stopped; 'as-is' leaves the live values; replayPlan asks the account for the arrangement's calls
// and a null plan reads not allowed. Fake deps, made-up data, no model, no network, fixed clock. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runConversationReplay, replayPlan, replayCalls, REPLAY_ARRANGEMENTS, REPLAY_TURNS, type ReplayDeps } from '../../src/utils/tai/telemetry/replay';
import { turnArrangement, deepToolsOn, setArrangementForRun, LIVE_TURN_ARRANGEMENT, LIVE_DEEP_TOOLS } from '../../src/utils/tai/router/intents';
import type { PccPlan } from '../../src/utils/tai/brains/pccAccount';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const SINCE = 1_000_000;
const live = () => [turnArrangement(), deepToolsOn()];
const LIVE = [LIVE_TURN_ARRANGEMENT.pcc, LIVE_DEEP_TOOLS.pcc];   // v6.8.8.7 s4 M4: the records are per deep brain; no paid choice here, so the private cloud's
/** Fake deps whose run captures what a turn would see. */
const deps = (seen: Array<(string | boolean)[]>, run?: () => Promise<unknown>): ReplayDeps => ({
  now: () => SINCE, putRow: async () => undefined, flush: async () => undefined, turns: async () => ({ turns: [] }), closeErrand: async () => undefined, memories: async () => [], removeMemory: async () => true, ownerName: 'Madeup Person',
  run: (async () => { seen.push(live() as never); return run ? run() : { state: 'finished', done: REPLAY_TURNS.length, total: REPLAY_TURNS.length }; }) as never,
});

await provesAsync({ ...C, id: 'v6887.s2.j3.deep_first_run_sees_deep_first_and_tools_and_leaves_live_values', sourceRef: 'telemetry/replay.runConversationReplay, router/intents.setArrangementForRun' }, async () => {
  try {
    assert.deepEqual(live(), LIVE, 'before: the live values');
    const seen: Array<(string | boolean)[]> = [];
    await runConversationReplay({ arrangement: 'deep-first', deps: deps(seen) });
    assert.deepEqual(seen, [['deep-first', true]], 'during the run: deep-first with the deep brain\'s tools on');
    assert.deepEqual(live(), LIVE, 'after: the live values are back');
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6887.s2.j3.live_values_back_when_the_run_throws_or_is_stopped', sourceRef: 'telemetry/replay.runConversationReplay (finally)' }, async () => {
  try {
    const seen: Array<(string | boolean)[]> = [];
    await assert.rejects(runConversationReplay({ arrangement: 'deep-first', deps: deps(seen, async () => { throw new Error('the run failed'); }) }), /the run failed/);
    assert.deepEqual(seen, [['deep-first', true]], 'it ran under deep-first before it threw');
    assert.deepEqual(live(), LIVE, 'a run that throws leaves the live values');
    const stopped: Array<(string | boolean)[]> = [];
    const res = await runConversationReplay({ arrangement: 'deep-first', deps: deps(stopped, async () => ({ state: 'stopped', done: 3, total: REPLAY_TURNS.length })) });
    assert.equal(res.progress.state, 'stopped'); assert.deepEqual(stopped, [['deep-first', true]]);
    assert.deepEqual(live(), LIVE, 'a stopped run leaves the live values');
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6887.s2.j3.as_is_leaves_the_live_values', sourceRef: 'telemetry/replay.runConversationReplay' }, async () => {
  try {
    for (const arrangement of ['as-is', undefined] as const) {
      const seen: Array<(string | boolean)[]> = [];
      await runConversationReplay({ ...(arrangement ? { arrangement } : {}), deps: deps(seen) });
      assert.deepEqual(seen, [LIVE as never], `during an ${arrangement ?? 'unnamed'} run: the live values`);
      assert.deepEqual(live(), LIVE, 'after: the live values');
    }
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6887.s2.j3.replay_plan_returns_the_plan_and_null_reads_not_allowed', sourceRef: 'telemetry/replay.replayPlan, replayCalls' }, async () => {
  assert.deepEqual(REPLAY_ARRANGEMENTS.map(a => a.id), ['as-is', 'deep-first', 'on-device-first', 'deep-first-short', 'deep-first-short-w1', 'deep-first-short-w2']);   // v6.8.8.9 s2 (rule 19): the two wording pills, offered to the local seat only;   // v6.8.8.9 s1 (rule 19): the fourth pill, offered to the local seat only   // v6.8.8.8 s3 (A0): the third pill is the older arrangement, kept to be measured
  assert.deepEqual(REPLAY_ARRANGEMENTS.map(a => a.label), ['As she is', 'Deep brain first, with tools', 'On-device decision first', 'Deep brain first, short list', 'Deep brain first, short list · W1', 'Deep brain first, short list · W2']);   // v6.8.8.9 s1 (rule 19): the fourth pill's label
  assert.equal(replayCalls('deep-first'), REPLAY_TURNS.length, 'deep-first: about one call for each sentence');
  assert.equal(replayCalls('as-is'), replayCalls('deep-first'), 'v6.8.8.8 s3 (A0): "As she is" is deep brain first on the private cloud, so it asks every sentence too');
  assert.ok(replayCalls('on-device-first') < replayCalls('deep-first') && replayCalls('on-device-first') > 0, 'the on-device decision first answers some sentences on this Mac');
  const asked: Array<{ purpose: string; planned: number }> = [];
  const yes: PccPlan = { allowed: true, why: null, line: 'It will spend about 28 of the 40 left.' };
  const got = await replayPlan('deep-first', async o => { asked.push(o); return yes; });
  assert.deepEqual(got, yes); assert.deepEqual(asked, [{ purpose: 'checkup', planned: REPLAY_TURNS.length }], 'asked as a check-up for the arrangement\'s calls');
  const no: PccPlan = { allowed: false, why: 'check-budget', line: 'The checks have used their share.' };
  assert.deepEqual(await replayPlan('on-device-first', async () => no), no, 'a refusal is passed on as it came');
  const none = await replayPlan('on-device-first', async () => null);
  assert.equal(none.allowed, false, 'a null plan reads not allowed');
  assert.ok(none.line.length > 0 && none.why, 'and says why in words');
});

finishEvidenceSuite('v6887-s2-replay-arrangement');
