// v6.8.7.5 Gate 5 — stage hub-chess (`hub-chess-build`, `hub-chess-play`) against a stand-in launcher serving the Hub
// page's own rows (src/utils/hubProbeRows.ts): pass, fail and not-run codes, one question per part, counts and flags only,
// and the first-open counts carried on the play part. "It passes only if the model moves."
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as build from './probes/hub-chess-build.mjs';
import * as play from './probes/hub-chess-play.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
const BUILD = { fromBrief: true, briefLines: 1, questionsAsked: 1, questionsAnswered: 1, tasks: 2, tasksDone: 2, repairs: 0, planCheckOk: true, go: 1, steer: 1, notesDeliveredOnce: 1,
  liveModels: 1, liveApproved: true, liveDeclined: false, criteria: 6, provenLive: 1, rehearsed: 4, reviewed: 1, notProven: 0, failedOrNotRun: 0,
  finished: true, stopped: false, pausedForDecision: false, accepted: false, openWorst: 4, openEvents: 1, openReply: 1, openDesk: 0, openPoll: 1, openWarm: 0, openCall: 1, openHub: 2, launcherWaitWorstMs: 4200 };
const PLAY = { receipts: 9, liveModelCompleted: 3, modelRefused: 0, modelFailed: 0, stateSaved: 4, stateRead: 1, undeclared: 0, permissionDenied: 0 };
const OPEN = { firstOpen: true, windowMs: 5000, stageHeightChanges: 3, frameSizeReports: 7, scrollbarToggles: 2, lastStageHeight: 640 };

function standIn(bySuite, o = {}) {
  const asked = [];
  const fetchImpl = async (url) => {
    if (o.down) throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } });
    const u = new URL(url), now = Date.now();
    if (u.pathname === '/tai/telemetry/retention') return Response.json({ days: 30 });
    if (u.pathname === '/tai/telemetry/bench') {
      const suite = u.searchParams.get('suite'); asked.push(suite);
      return Response.json({ runs: [
        ...(bySuite[suite] ?? []).map((m, i) => ({ suiteId: suite, source: { ...identity, dirty: false }, runId: 'r', at: now - 1000 + i, event: suite, metrics: m })),
        { suiteId: suite, source: { commit: 'c'.repeat(40), tree: identity.tree, dirty: false }, runId: 'old', at: now, event: suite, metrics: { liveModelCompleted: 9, fromBrief: true, finished: true } },  // another commit never counts
      ] });
    }
    return Response.json({ error: 'unknown' }, { status: 404 });
  };
  return { fetchImpl, suites: asked };
}
const ctx = (fetchImpl, answers = ['y'], extra = {}) => {
  const asked = [], said = [];
  return { asked, said, c: { identity, platform: 'darwin', fetchImpl, sleep: async () => {}, everyMs: 0, waitMs: 0, out: { write: t => said.push(t) },
    ask: async q => { asked.push(q); return answers.shift() ?? ''; }, ...extra } };
};
const numbersAndFlags = m => Object.values(m).every(v => typeof v === 'number' || typeof v === 'boolean');

test('build passes for a job that started from the box, passed its plan check and ran on one Go', async () => {
  const { c, asked, said } = ctx(standIn({ 'hub-build': [BUILD] }).fetchImpl);
  const r = await build.run(c);
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'BUILT_LIVE_PROOF_APPROVED');
  assert.equal(asked.length, 1, 'one question, one y'); assert.ok(asked[0].startsWith(build.ASK)); assert.match(asked[0], /Hub › Mission Control ›/);
  assert.match(said[0], /Expected owner time/);
  assert.ok(numbersAndFlags(r.metrics), 'numbers and flags only');
  assert.equal(r.metrics.openWorst, 4); assert.equal(r.metrics.openEvents, 1); assert.equal(r.metrics.openCall, 1);
  assert.equal(r.metrics.openHub, 2); assert.equal(r.metrics.launcherWaitWorstMs, 4200, 'Gate 6c: the Hub streams and the longest launcher wait are reported');
  assert.deepEqual(sanitizeResult('hub-chess-build', r).metrics, r.metrics, 'nothing is dropped by the receipt');
});

test('build names what is missing', () => {
  const c = m => build.classifyBuild({ metrics: { ...BUILD, ...m } });
  assert.equal(c({ fromBrief: false }).code, 'NOT_FROM_BRIEF');
  assert.equal(c({ go: 0 }).code, 'NO_GO');
  assert.equal(c({ planCheckOk: false }).code, 'PLAN_CHECK_FAILED');
  assert.equal(c({ questionsAnswered: 0 }).code, 'QUESTION_NOT_ANSWERED');
  assert.equal(c({ tasksDone: 0 }).code, 'NOTHING_BUILT');
  assert.equal(c({ liveApproved: false }).code, 'LIVE_PROOF_NOT_ASKED', 'a model outside the crew with no answer at Go is a failure');
  assert.deepEqual([c({ liveApproved: false, liveDeclined: true }).status, c({ liveApproved: false, liveDeclined: true }).code], ['pass', 'BUILT_LIVE_PROOF_DECLINED']);
  assert.equal(c({ liveModels: 0, liveApproved: false }).code, 'BUILT');
  assert.deepEqual([c({ finished: false }).status, c({ finished: false }).code], ['not-run', 'JOB_NOT_ENDED']);
  assert.equal(c({ finished: false, pausedForDecision: true }).status, 'pass', 'paused for your decision counts as ended');
  assert.equal(build.classifyBuild(null).code, 'NO_BUILD_ROW');
});

test('play passes only if a live model call completed, and carries the first-open counts', async () => {
  const s = standIn({ 'hub-play': [PLAY], 'hub-open': [{ ...OPEN, firstOpen: false, stageHeightChanges: 0 }, OPEN, { ...OPEN, firstOpen: false, stageHeightChanges: 1 }] });
  const { c, asked } = ctx(s.fetchImpl);
  const r = await play.run(c);
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MODEL_MOVED');
  assert.equal(asked.length, 1, 'one question, one y'); assert.match(asked[0], /Open artifact, play three moves/);
  assert.deepEqual([r.metrics.openMeasured, r.metrics.firstOpen, r.metrics.stageHeightChanges, r.metrics.frameSizeReports, r.metrics.scrollbarToggles], [true, true, 3, 7, 2], 'the FIRST open of the artifact is the one reported');
  assert.ok(numbersAndFlags(r.metrics));
  assert.deepEqual(sanitizeResult('hub-chess-play', r).metrics, r.metrics);
  assert.ok(s.suites.includes('hub-open'));
});

test('play fails with the cause when the model never moved', () => {
  const c = m => play.classifyPlay({ metrics: { ...PLAY, liveModelCompleted: 0, ...m } });
  assert.deepEqual([c({}).status, c({}).code], ['fail', 'MODEL_NEVER_ASKED']);
  assert.equal(c({ undeclared: 2 }).code, 'CALL_UNDECLARED');
  assert.equal(c({ permissionDenied: 1 }).code, 'PERMISSION_DENIED');
  assert.equal(c({ modelRefused: 1 }).code, 'MODEL_REFUSED');
  assert.equal(c({ modelFailed: 1 }).code, 'MODEL_CALL_FAILED');
  assert.equal(c({ receipts: 0 }).code, 'PAGE_ASKED_THE_HOST_FOR_NOTHING');
  assert.equal(play.classifyPlay({ metrics: { ...PLAY, undeclared: 1 } }).code, 'MODEL_MOVED_BUT_A_CALL_WAS_UNDECLARED');
  assert.equal(play.classifyPlay(null).code, 'NO_PLAY_ROW');
  assert.equal(play.classifyPlay({ metrics: PLAY }, 1, null).metrics.openMeasured, false, 'no first-open row is reported as not measured, never as zeros that look measured');
});

test('not running, nobody at the keyboard, and a skip are NOT RUN, and nothing is asked twice', async () => {
  assert.equal((await build.run(ctx(standIn({}, { down: true }).fetchImpl).c)).code, 'LOCAI_NOT_RUNNING');
  assert.equal((await play.run(ctx(standIn({}).fetchImpl, [], { ask: null }).c)).code, 'OWNER_CHECK_NEEDED');
  const skip = ctx(standIn({ 'hub-play': [PLAY] }).fetchImpl, ['s']);
  assert.equal((await play.run(skip.c)).code, 'OWNER_SKIPPED'); assert.equal(skip.asked.length, 1);
  const waiting = ctx(standIn({ 'hub-play': [] }).fetchImpl);
  const r = await play.run(waiting.c);
  assert.deepEqual([r.status, r.code], ['not-run', 'NO_PLAY_ROW']);
});

test('the stage is listed: kit, launcher, then build and play', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['hub-chess'], ['kit-self-check', 'locai-launcher', 'hub-chess-build', 'hub-chess-play']);
  for (const id of ['hub-chess-build', 'hub-chess-play']) { assert.equal(list.probes[id].kind, 'module'); assert.match(list.probes[id].title, /Counts/); }
});

test('Gate 6c: the Hub stream count and the launcher wait are reported, never judged', () => {
  const c = m => build.classifyBuild({ metrics: { ...BUILD, ...m } });
  assert.equal(c({ openWorst: 6, openPoll: 4, openHub: 3, launcherWaitWorstMs: 60_000 }).status, 'pass', 'a crowded run with a long wait still passes on its own terms');
  const old = c({ openHub: undefined, launcherWaitWorstMs: undefined });
  assert.equal(old.status, 'pass'); assert.deepEqual([old.metrics.openHub, old.metrics.launcherWaitWorstMs], [0, 0], 'a row from before Gate 6c reads 0');
});
