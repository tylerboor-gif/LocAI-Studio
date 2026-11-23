// v6.8.7.5 Gate 8 — stage hub-tai (`hub-tai-start`, `hub-tai-answer`) against a stand-in launcher serving the row TAI's Hub
// bridge wrote (src/utils/hubProbeRows.ts taiRow): pass, fail and not-run codes; one question per part with the full path
// to the row; owner time at the top; numbers and flags only; openWorst with each kind and launcherWaitWorstMs on both
// parts; a diagnosable failure is a FAIL with a code, never "not run".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as start from './probes/hub-tai-start.mjs';
import * as answer from './probes/hub-tai-answer.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
// As Checkpoint 4 leaves it: the job TAI started with the switch on and $1 / $3 set; the switch is off again by the time the probe runs.
const ROW = { hubOn: false, perJobSet: true, perDaySet: true, refusedWhileOff: 1, startedByTai: true, startedSwitchOn: true, startedLimitsSet: true,
  planning: false, planReady: true, estimateKnown: true, estimateCents: 42, perJobCents: 100, estimateInsidePerJob: true, todayCents: 42, perDayCents: 300, todayInsidePerDay: true, planCheckOk: true,
  goPressed: true, goByTai: true, waitingOnYou: false, accepted: false, stopped: false,
  questionsAsked: 1, questionsOpen: 0, questionsRelayed: 1, answersCarried: 1, answersSpoken: 1, answeredFromFact: 0, answersReachedOnce: 1, answersReachedTwice: 0,
  soundOnTurns: 3, soundOnMedianMs: 2400, soundOnLastMs: 2600, decidedOnTurns: 3, decisionOnMedianMs: 1150, undecidedOnTurns: 0, soundOffTurns: 1, soundOffMedianMs: 2300, soundOffLastMs: 2300, decidedOffTurns: 1, decisionOffMedianMs: 1100, undecidedOffTurns: 0,
  openWorst: 5, openEvents: 1, openReply: 1, openDesk: 0, openPoll: 2, openWarm: 0, openCall: 0, openHub: 1, launcherWaitWorstMs: 240 };

function standIn(rows, o = {}) {
  return async (url) => {
    if (o.down) throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } });
    const u = new URL(url), now = Date.now();
    if (u.pathname === '/tai/telemetry/retention') return Response.json({ days: 30 });
    if (u.pathname === '/tai/telemetry/bench') {
      const suite = u.searchParams.get('suite');
      return Response.json({ runs: [
        ...(suite === 'hub-tai' ? rows : []).map((m, i) => ({ suiteId: suite, source: { ...identity, dirty: false }, runId: 'r', at: now - 1000 + i, event: suite, metrics: m })),
        { suiteId: suite, source: { commit: 'c'.repeat(40), tree: identity.tree, dirty: false }, runId: 'old', at: now, event: suite, metrics: { ...ROW, estimateCents: 999 } },  // another commit never counts
      ] });
    }
    return Response.json({ error: 'unknown' }, { status: 404 });
  };
}
const ctx = (fetchImpl, answers = ['y'], extra = {}) => {
  const asked = [], said = [];
  return { asked, said, c: { identity, platform: 'darwin', fetchImpl, sleep: async () => {}, everyMs: 0, waitMs: 0, out: { write: t => said.push(t) }, ask: async q => { asked.push(q); return answers.shift() ?? ''; }, ...extra } };
};
const numbersAndFlags = m => Object.values(m).every(v => typeof v === 'number' || typeof v === 'boolean');
const LAG = ['openWorst', 'openEvents', 'openReply', 'openDesk', 'openPoll', 'openWarm', 'openCall', 'openHub', 'launcherWaitWorstMs'];

for (const [name, part, pass] of [['start', start, 'STARTED_AND_TAI_PRESSED_GO'], ['answer', answer, 'SPOKEN_ANSWER_REACHED_THE_MEMBER_ONCE']]) {
  test(`${name} passes on Checkpoint 4's row: one instruction, one y, the full path, owner time first, numbers and flags only`, async () => {
    const { c, asked, said } = ctx(standIn([ROW]));
    const r = await part.run(c);
    assert.deepEqual([r.status, r.code], ['pass', pass]);
    assert.equal(asked.length, 1, 'one instruction, one y'); assert.ok(asked[0].startsWith(part.ASK));
    // Ty's 11-22 ruling (v6.8.8 decision 6): the path to her space reads TIA.
    assert.match(asked[0], /TIA › Today › What TIA is working on/, 'the full path to the row');
    assert.match(said[0], /Expected owner time/, 'owner time stated at the top');
    assert.ok(numbersAndFlags(r.metrics), 'numbers and flags only');
    assert.deepEqual(LAG.map(k => r.metrics[k]), [5, 1, 1, 0, 2, 0, 0, 1, 240], 'openWorst with each kind, and launcherWaitWorstMs');
    assert.equal(r.metrics.estimateCents, 42, 'this commit\'s row, not another commit\'s');
    assert.deepEqual([r.metrics.soundOnMedianMs, r.metrics.soundOffMedianMs, r.metrics.decisionOnMedianMs, r.metrics.decisionOffMedianMs, r.metrics.soundOnTurns, r.metrics.soundOffTurns], [2400, 2300, 1150, 1100, 3, 1], 'end of speech to first sound, Hub on and off, as numbers');
    assert.deepEqual(sanitizeResult(`hub-tai-${name}`, r).metrics, r.metrics, 'nothing is dropped by the receipt');
    assert.doesNotMatch(part.ASK, /\b(press|click|say|ask TAI|switch)\b/i, 'the probe asks for nothing the checkpoint did not: it only reads');
  });
}

test('start reports a diagnosable failure as a failure with a code, never as not run', async () => {
  const c = m => start.classifyStart({ metrics: { ...ROW, ...m } });
  const failed = m => { const r = c(m); assert.equal(r.status, 'fail', JSON.stringify(m)); return r.code; };
  assert.equal(failed({ startedByTai: false }), 'NO_JOB_STARTED_BY_TAI');
  assert.equal(failed({ startedSwitchOn: false }), 'STARTED_WITH_THE_SWITCH_OFF');
  assert.equal(failed({ startedLimitsSet: false }), 'STARTED_WITHOUT_BOTH_LIMITS');
  assert.equal(failed({ planning: true, planReady: false }), 'PLAN_NOT_READY_YET');
  assert.equal(failed({ planReady: false, questionsOpen: 1 }), 'PLAN_WAITING_ON_YOUR_ANSWER');
  assert.equal(failed({ planReady: false, stopped: true }), 'STOPPED_BEFORE_A_PLAN');
  assert.equal(failed({ estimateKnown: false, estimateInsidePerJob: false }), 'PLAN_HAS_NO_ESTIMATE');
  assert.equal(failed({ estimateCents: 180, estimateInsidePerJob: false, goByTai: false, goPressed: false }), 'ESTIMATE_OVER_THE_PER_JOB_LIMIT');
  assert.equal(failed({ estimateCents: 180, estimateInsidePerJob: false }), 'TAI_PRESSED_GO_OVER_THE_PER_JOB_LIMIT', 'the fault this stage exists to catch');
  assert.equal(failed({ planCheckOk: false }), 'TAI_PRESSED_GO_WITH_A_FAILED_PLAN_CHECK');
  assert.deepEqual([c({ goByTai: false }).status, c({ goByTai: false }).code], ['pass', 'STARTED_AND_YOU_PRESSED_GO']);
  assert.deepEqual([c({ goByTai: false, goPressed: false, waitingOnYou: true }).status, c({ goByTai: false, goPressed: false, waitingOnYou: true }).code], ['pass', 'STARTED_PLAN_WAITING_ON_YOU'], 'a plan that waits for Go is a pass: the job exists and is inside the limit');
  assert.equal(c({ hubOn: false }).status, 'pass', 'the switch being off NOW is reported, never judged (the checkpoint switches it off first)');
  assert.equal(c({ openWorst: 7, openHub: 4, launcherWaitWorstMs: 90_000 }).status, 'pass', 'the lag numbers are reported, never judged');
  assert.equal(c({ soundOnMedianMs: 9000, soundOffTurns: 0, soundOffMedianMs: 0 }).status, 'pass', 'the speed numbers are reported, never judged');
  const waiting = await start.run(ctx(standIn([{ ...ROW, planning: true, planReady: false }])).c);
  assert.deepEqual([waiting.status, waiting.code], ['fail', 'PLAN_NOT_READY_YET'], 'still planning after the wait is a FAIL with its code');
});

test('answer reports a diagnosable failure as a failure with a code, never as not run', async () => {
  const c = m => answer.classifyAnswer({ metrics: { ...ROW, ...m } });
  const failed = m => { const r = c(m); assert.equal(r.status, 'fail', JSON.stringify(m)); return r.code; };
  assert.equal(failed({ startedByTai: false }), 'NO_JOB_STARTED_BY_TAI');
  assert.equal(failed({ questionsAsked: 0, questionsRelayed: 0, answersCarried: 0 }), 'NO_QUESTION_WAS_ASKED');
  assert.equal(failed({ questionsRelayed: 0 }), 'QUESTION_NOT_RELAYED');
  assert.equal(failed({ questionsRelayed: 0, answeredFromFact: 1 }), 'TAI_ANSWERED_ITSELF_NOTHING_RELAYED');
  assert.equal(failed({ answersCarried: 0, questionsOpen: 1 }), 'QUESTION_STILL_WAITING_ON_YOU');
  assert.equal(failed({ answersCarried: 0 }), 'ANSWER_NOT_CARRIED_BY_TAI', 'answered on the Hub\'s own screen instead');
  assert.equal(failed({ answersReachedTwice: 1 }), 'ANSWER_REACHED_THE_MEMBER_TWICE');
  assert.equal(failed({ answersReachedOnce: 0 }), 'ANSWER_DID_NOT_REACH_THE_MEMBER');
  assert.equal(failed({ answersSpoken: 0 }), 'ANSWER_WAS_TYPED_NOT_SPOKEN');
  const none = await answer.run(ctx(standIn([{ ...ROW, questionsAsked: 0, questionsRelayed: 0, answersCarried: 0, answersSpoken: 0, answersReachedOnce: 0 }])).c);
  assert.deepEqual([none.status, none.code], ['fail', 'NO_QUESTION_WAS_ASKED'], 'through the stage');
});

test('not running, nobody at the keyboard, a skip and no row for this commit are NOT RUN', async () => {
  assert.equal((await start.run(ctx(standIn([], { down: true })).c)).code, 'LOCAI_NOT_RUNNING');
  assert.equal((await answer.run(ctx(standIn([ROW]), [], { ask: null }).c)).code, 'OWNER_CHECK_NEEDED');
  const skip = ctx(standIn([ROW]), ['s']);
  assert.equal((await answer.run(skip.c)).code, 'OWNER_SKIPPED'); assert.equal(skip.asked.length, 1);
  for (const part of [start, answer]) { const empty = await part.run(ctx(standIn([])).c); assert.deepEqual([empty.status, empty.code], ['not-run', 'NO_TAI_HUB_ROW'], 'a row from another commit never counts'); }
});

test('the stage is listed: kit, launcher, then start and answer', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['hub-tai'], ['kit-self-check', 'locai-launcher', 'hub-tai-start', 'hub-tai-answer']);
  for (const id of ['hub-tai-start', 'hub-tai-answer']) { assert.equal(list.probes[id].kind, 'module'); assert.match(list.probes[id].title, /Counts and flags only; never spends, creates or sends/); }
});
