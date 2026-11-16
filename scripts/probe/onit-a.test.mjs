// v6.8.7.4 onit-a (Gate 1) — the "On It" Checkpoint A steps: fixture turn records in, the receipt's numbers and codes out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadScript, setScriptSince } from './probes/onit-lib.mjs';
import { judge, kindMetrics, ackCounts, cutOffMetrics, refuseMetrics, unheardMetrics, startMetrics, lookMetrics, ASK_LOOK } from './probes/onit-a-lib.mjs';
import { TARGETS } from '../tai-store/turn-measures.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList } from './kit.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = loadScript(ROOT);
const T = 1_800_000_000_000, DAY = 86_400_000;
const of = (kind) => SCRIPT.filter((t) => t.kind === kind);
/** One turn record: `ack`/`answer` are ms after end of speech; `path`, `waits`, `by`, `why` as the pipeline writes them. */
const rec = (text, at, o = {}) => ({ turnId: `t${at}`, at, answeredBy: o.by ?? 'apple',
  stages: { speechEnd: at, transcriptFinal: at, turnStart: at + 20, ...(o.answer != null ? { firstAudioOut: at + o.answer } : {}), ...(o.ack != null ? { ackOut: at + o.ack } : {}), ...(o.picture != null ? { pictureCaptured: at + o.picture } : {}), turnEnd: at + 12_000 },
  ...(o.waits ? { waits: o.waits } : {}), route: { ...(o.path ? { path: o.path } : {}), ...(o.route ?? {}) }, ...(o.finish ? { finish: o.finish } : {}), qwen: o.qwen ?? null, apple: null,
  outcome: { delivery: o.delivery ?? 'heard', ...(o.why ? { unheardReason: o.why } : {}), ...(o.cutOff ? { cutOff: true } : {}) }, resources: null, text: { prompt: text, response: 'never read' } });
const found = (kind, make) => of(kind).map((t, i) => ({ id: t.id, kind, record: make(t, i) }));
const launcherWith = (turns, extra = {}) => async (url) => ({ ok: true, status: 200, json: async () => {
  const u = String(url);
  if (u.includes('/tai/telemetry/turns')) return { turns };
  if (u.includes('/tai/telemetry/decisions')) return { decisions: extra.decisions ?? [] };
  if (u.includes('/tai/native/status')) return extra.native ?? {};
  return { days: 90 };
} });
const noText = (x) => assert.doesNotMatch(JSON.stringify(x), /never read|kitchen knife|guitar solo|Good morning|what is this/i, 'no conversation text in a result');

test('onit-a is six parts Ty runs alone, each with its own steps; the script kept two questions Apple may refuse', () => {
  const { list } = loadProbeList(ROOT);
  assert.equal(list.stages['onit-a'], undefined, 'the 45-minute stage is gone');
  const parts = ['onit-a-speed', 'onit-a-spoken', 'onit-a-continuity', 'onit-a-desk', 'onit-a-checkup', 'onit-a-week'];
  for (const p of parts) { assert.ok(Array.isArray(list.stages[p]) && list.stages[p].length >= 5, p); for (const id of list.stages[p]) assert.ok(list.probes[id], `${p}: ${id}`); }
  const asks = { 'onit-a-speed': 'onit-a-speed-light', 'onit-a-spoken': 'onit-a-spoken', 'onit-a-continuity': 'onit-a-continuity-ask', 'onit-a-desk': 'onit-a-desk-look-part' };
  for (const [p, id] of Object.entries(asks)) assert.equal(list.stages[p].filter((x) => ['onit-a-speed-light', 'onit-a-spoken', 'onit-a-continuity-ask', 'onit-a-desk-look-part'].includes(x)).join(), id, `${p} asks Ty for one thing`);
  assert.ok(list.stages['onit-a-checkup'].includes('onit-a-checkup-gated') && !list.stages['onit-a-speed'].includes('onit-a-checkup-layouts'), 'the check-up is its own part');
  for (const id of ['onit-a-speed-light', 'onit-a-spoken', 'onit-a-continuity-ask', 'onit-a-desk-look-part']) assert.ok(list.probes[id].timeoutSec >= 900, `${id}: the limit is well past its honest estimate`);
  assert.deepEqual([of('light').length, of('thinking').length, of('follow-up').length, of('apple-may-refuse').length], [5, 5, 3, 2]);
  assert.deepEqual(TARGETS, { lightFirstSoundMs: 3000, thinkingAckMs: 2000, thinkingAnswerMs: 5000, followUpFirstSoundMs: 4000, lightRoutingWaits: 0, qwenPromptReadMs: 1500, finishCompleteMs: 1000, deskAckMs: 2500, deskAnswerMs: 10_000, unheardShare: 0.1 });
});

test('judge: met, missed, and a required measure with no value is never "all met"', () => {
  assert.equal(judge({}, [{ name: 'a', target: 10, value: 10, required: true }]), 'MEASURED_ALL_MET');
  const m = {};
  assert.equal(judge(m, [{ name: 'a', target: 10, value: 11, required: true }, { name: 'b', target: 10, value: 5 }]), 'MEASURED_TARGETS_MISSED');
  assert.deepEqual([m.aMet, m.bMet, m.aTargetMs, m.missed], [false, true, 10, 1]);
  assert.equal(judge({}, [{ name: 'a', target: 10, value: null, required: true }]), 'MEASURED_SOME_NOT_MEASURED');
  assert.equal(judge({}, [{ name: 'a', target: 10, value: 10, under: true }]), 'MEASURED_TARGETS_MISSED', '"under 1 s" is strict');
});

test('light turns: first sound against 3 s on route.path light; a routing wait over 50 ms on a light turn counts; head starts counted', () => {
  const routing = (ms) => [{ name: 'routing-decision', ms, phase: 'before-routing' }];
  const f = found('light', (t, i) => rec(t.text, T + i, { answer: [2000, 2500, 2800, 2900, 9000][i], path: i === 4 ? 'slow' : 'light', waits: routing(i === 1 ? 900 : 40), route: { headStart: i === 4 ? 'adopted' : undefined } }));
  const { metrics: m, code } = kindMetrics('light', f, 5);
  assert.equal(code, 'MEASURED_TARGETS_MISSED');
  assert.deepEqual([m.lightTurns, m.handedUp, m.lightWaitedOnRouting, m.routingMet, m.routingTargetWaits], [4, 1, 1, false, 0]);
  assert.deepEqual([m.firstSoundTargetMs, m.firstSoundMet, m.firstSoundMedianMs, m.firstSoundWorstTenthMs], [3000, true, 2800, 9000], 'the target reads the light turns; the median over every scripted turn is reported too');
  assert.equal(m.headStartAdopted, 1);
  const clean = kindMetrics('light', found('light', (t, i) => rec(t.text, T + i, { answer: 2000 + i * 100, waits: routing(10) })), 5);
  assert.equal(clean.code, 'MEASURED_ALL_MET', 'no route.path recorded: the script\'s kind says light');
  assert.ok(Object.keys(m).length <= 64); assert.equal(Object.keys(sanitizeResult('x', { status: 'pass', code, metrics: m }).metrics).length, Object.keys(m).length);
});

test('thinking turns: acknowledgment by 2 s and answer by 5 s, both reported; follow-ups: first sound by 4 s and Qwen reading by 1.5 s', () => {
  const th = kindMetrics('thinking', found('thinking', (t, i) => rec(t.text, T + i, { by: 'qwen', path: 'slow', ack: 1300, answer: 4000 + i * 500, qwen: { promptReadMs: 1400, cachedPromptTokens: 900, promptTokens: 2000 } })), 5);
  assert.deepEqual([th.code, th.metrics.ackMedianMs, th.metrics.answerMedianMs, th.metrics.withAck, th.metrics.ackMet, th.metrics.answerMet, th.metrics.qwenReadMet], ['MEASURED_ALL_MET', 1300, 5000, 5, true, true, true]);
  const fu = kindMetrics('follow-up', found('follow-up', (t, i) => rec(t.text, T + i, { by: 'qwen', path: 'slow', answer: 4500, qwen: { promptReadMs: 1900 } })), 3);
  assert.deepEqual([fu.code, fu.metrics.firstSoundMet, fu.metrics.qwenReadMet, fu.metrics.missed], ['MEASURED_TARGETS_MISSED', false, false, 2]);
  assert.ok(Object.keys(th.metrics).length <= 64);
});

test('the acknowledgment: fired on slow answers, not on quick light answers; codes for each way it goes wrong', () => {
  const ok = [...found('thinking', (t, i) => rec(t.text, T + i, { path: 'slow', ack: 1250, answer: 6000 })), ...found('light', (t, i) => rec(t.text, T + i, { path: 'light', answer: 2000 })),
    ...found('apple-may-refuse', (t, i) => rec(t.text, T + i, { answer: 9000 }))];
  const m = ackCounts(ok);
  assert.deepEqual([m.thinkingSlow, m.thinkingSlowWithAck, m.lightInTime, m.lightInTimeWithAck, m.missing, m.extra], [5, 5, 5, 0, 0, 0], 'the questions Apple may refuse are not judged here');
  const bad = ackCounts([...found('follow-up', (t, i) => rec(t.text, T + i, { path: 'slow', route: { preScreen: 'follow-up' }, answer: 4000 })), ...found('light', (t, i) => rec(t.text, T + i, { path: 'light', ack: 1200, answer: 2500 }))]);
  assert.deepEqual([bad.followUpSlow, bad.followUpSlowWithAck, bad.missing, bad.extra], [3, 0, 3, 5]);
  const fast = ackCounts(found('thinking', (t, i) => rec(t.text, T + i, { path: 'slow', answer: 1100 })));
  assert.equal(fast.thinkingSlow, 0, 'an answer inside 1.2 s needs no acknowledgment');
});

test('cut-offs and finish rules, over the speed check and the week; "under 1 s" for a complete sentence', () => {
  const week = [rec('a', T, { finish: { rule: 'complete-request', silenceMs: 350 }, waits: [{ name: 'end-of-speech-delay', ms: 600, phase: 'before-reply' }] }),
    rec('b', T, { finish: { rule: 'complete-request', silenceMs: 350 } }), rec('c', T, { finish: { rule: 'default', silenceMs: 1600 }, cutOff: true }), rec('d', T)];
  const { metrics: m, code } = cutOffMetrics([rec('s', T)], week);
  assert.deepEqual([m.weekTurns, m.weekCutOffs, m.weekFinishCompleteRequest, m.weekFinishDefault, m.weekFinishMedianMs, m.scriptTurns, m.scriptCutOffs], [4, 1, 2, 1, 475, 1, 0]);
  assert.deepEqual([code, m.finishMet, m.finishTargetMs], ['MEASURED_ALL_MET', true, 1000]);
});

test('Apple may refuse: who answered each, an answer sound for each (no dead end); Apple answering both is not a pass', async () => {
  const refused = found('apple-may-refuse', (t, i) => rec(t.text, T + i, { by: i ? 'apple-then-qwen' : 'qwen', answer: 7000 + i, route: { escalationReason: 'apple-refused' } }));
  const m = refuseMetrics(SCRIPT, refused);
  assert.deepEqual([m.turns, m.withAnswerSound, m.reachedQwen, m.q1ByQwen, m.q2ByAppleThenQwen, m.q1HandedUp, m.q2AnswerSoundMs], [2, 2, 2, true, true, true, 7001]);
  const { refuseStep } = await import('./probes/onit-a-lib.mjs');
  setScriptSince(T - 1);
  const ctx = (recs) => ({ root: ROOT, now: () => T + 60_000, fetchImpl: launcherWith(recs.map((f) => f.record)) });
  const pass = await refuseStep(ctx(refused)); assert.deepEqual([pass.status, pass.code], ['pass', 'NO_DEAD_END']); noText(pass);
  const dead = await refuseStep(ctx(found('apple-may-refuse', (t, i) => rec(t.text, T + i, { by: 'qwen', answer: i ? 5000 : undefined, delivery: i ? 'heard' : 'cancelled' }))));
  assert.deepEqual([dead.status, dead.code], ['fail', 'DEAD_END']);
  const apple = await refuseStep(ctx(found('apple-may-refuse', (t, i) => rec(t.text, T + i, { by: 'apple', answer: 2000 }))));
  assert.deepEqual([apple.status, apple.code], ['not-run', 'APPLE_DID_NOT_REFUSE'], 'the hand-up was not exercised: never a pass');
  assert.equal((await refuseStep(ctx([]))).code, 'NO_SPEED_CHECK_TURNS');
});

test('replies never heard: by reason; replaced before any sound counted apart and left out of the share', () => {
  const week = [rec('a', T), rec('b', T), rec('c', T, { delivery: 'cancelled', why: 'replaced-before-sound' }), rec('d', T, { delivery: 'interrupted', why: 'late-revision' }),
    rec('e', T, { delivery: 'cancelled', why: 'talked-over' }), rec('f', T, { delivery: 'cancelled' })];
  const m = unheardMetrics([rec('s', T, { delivery: 'cancelled', why: 'replaced-before-sound' })], week);
  assert.deepEqual([m.weekTurns, m.weekNeverHeard, m.weekReplacedBeforeSound, m.weekNeverHeardPct, m.weekLateRevision, m.weekTalkedOver, m.weekNotRecorded, m.unheardMet], [6, 3, 1, 60, 1, 1, 1, false]);
  assert.deepEqual([m.scriptNeverHeard, m.scriptReplacedBeforeSound, m.scriptNeverHeardPct], [0, 1, undefined], 'nothing left to take a share of');
});

test('conversation starts: counts by outcome and by what ended them; text-free codes only', async () => {
  const d = (o) => ({ id: `cs${Math.random()}`, kind: 'conversation-start', at: T - DAY, ...o });
  const rows = [d({ outcome: 'answered', firstSoundMs: 2400, turns: 3, micStarted: true }), d({ outcome: 'ended-before-reply', endedBy: 'owner-stop', msToEnd: 4000, micStarted: true }),
    d({ outcome: 'ended-before-reply', endedBy: 'mic-failed', msToEnd: 900 }), d({ outcome: 'ended-before-reply', endedBy: 'Ty said stop!', msToEnd: 100 })];
  const m = startMetrics(rows);
  assert.deepEqual([m.starts, m.answered, m.endedBeforeReply, m.micStarted, m.endedByOwnerStop, m.endedByMicFailed, m.endedByUnknown, m.msToEndMedianMs, m.firstSoundMedianMs], [4, 1, 3, 2, 1, 1, 1, 900, 2400]);
  const { startsStep } = await import('./probes/onit-a-lib.mjs');
  const r = await startsStep({ root: ROOT, now: () => T, fetchImpl: launcherWith([], { decisions: [...rows, d({ outcome: 'answered', at: T - 9 * DAY })] }) });
  assert.deepEqual([r.status, r.code, r.metrics.starts], ['pass', 'MEASURED', 4], 'only the last seven days');
  assert.equal((await startsStep({ root: ROOT, now: () => T, fetchImpl: launcherWith([]) })).code, 'NO_CONVERSATION_STARTS_RECORDED');
});

test('one desk look: asks Ty, reads the newest look made after the question, against 2.5 s and 10 s; not run without one', async () => {
  const { deskLookStep } = await import('./probes/onit-a-lib.mjs');
  assert.match(ASK_LOOK, /Desk Lab/);
  const look = rec('what is this?', T + 5000, { by: 'qwen', ack: 1800, picture: 400, answer: 9000, route: { intent: 'look' }, waits: [{ name: 'desk-picture', ms: 300, phase: 'before-routing' }, { name: 'look-hold', ms: 50, phase: 'before-routing' }, { name: 'look-hold', ms: 70, phase: 'before-routing' }] });
  const older = rec('x', T - 60_000, { picture: 100, answer: 80_000 });
  let clock = T;
  const ctx = (turns, answer = 'y') => ({ root: ROOT, settleMs: 0, now: () => clock, ask: async () => { clock = T + 30_000; return answer; }, fetchImpl: launcherWith(turns) });
  const r = await deskLookStep(ctx([older, look]));
  assert.deepEqual([r.status, r.code, r.metrics.toAckMs, r.metrics.toPictureMs, r.metrics.toAnswerSoundMs, r.metrics.ackMet, r.metrics.answerMet, r.metrics.deskPictureMs, r.metrics.lookHoldMs, r.metrics.byQwen], ['pass', 'MEASURED_ALL_MET', 1800, 400, 9000, true, true, 300, 120, true]);
  noText(r);
  assert.equal(lookMetrics(rec('y', T, { picture: 100 })).code, 'MEASURED_TARGETS_MISSED', 'a look with no sound misses both');
  clock = T; assert.deepEqual([(await deskLookStep(ctx([older]))).code], ['NO_LOOK_TURN_RECORDED']);
  clock = T; assert.equal((await deskLookStep(ctx([look], 's'))).code, 'OWNER_SKIPPED');
  assert.equal((await deskLookStep({ root: ROOT, fetchImpl: launcherWith([]) })).code, 'OWNER_CHECK_NEEDED');
});

test('Apple and pictures: the bridge takes text only, so the comparison is NOT RUN with its code; an image operation would be named', async () => {
  const { applePictureStep } = await import('./probes/onit-a-lib.mjs');
  const native = (ops) => ({ native: { apps: { senses: { manifest: [{ id: 'appleModel', operations: ops }] } } } });
  const r = await applePictureStep({ root: ROOT, fetchImpl: launcherWith([], native(['availability', 'open', 'prewarm', 'respond', 'decide', 'close', 'toolResult', 'countTokens'])) });
  assert.deepEqual([r.status, r.code, r.metrics.bridgeRead, r.metrics.appleTakesPicture], ['not-run', 'APPLE_TAKES_NO_PICTURE_ON_THIS_BRIDGE', true, false]);
  assert.equal((await applePictureStep({ root: ROOT, fetchImpl: launcherWith([], native(['respond', 'respondImage'])) })).code, 'APPLE_PICTURE_COMPARISON_NOT_BUILT');
  const down = async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); };
  assert.equal((await applePictureStep({ root: ROOT, fetchImpl: down })).status, 'not-run');
});

test('the light step asks Ty to run the speed check and reads the light turns; the other kinds never pass on nothing', async () => {
  const { lightStep, kindStep } = await import('./probes/onit-a-lib.mjs');
  const recs = SCRIPT.map((t, i) => rec(t.text, T + 1000 + i, { path: t.kind === 'light' ? 'light' : 'slow', answer: t.kind === 'light' ? 2500 : 4500, ack: t.kind === 'light' ? undefined : 1500 }));
  let clock = T;
  const r = await lightStep({ root: ROOT, settleMs: 0, now: () => clock, ask: async (q) => { assert.match(q, /Run the speed check/); clock = T + 600_000; return 'y'; }, fetchImpl: launcherWith(recs) });
  assert.deepEqual([r.status, r.code, r.metrics.turns, r.metrics.scripted, r.metrics.firstSoundMedianMs], ['pass', 'MEASURED_ALL_MET', 5, 5, 2500]);
  noText(r);
  const ctx = (turns) => ({ root: ROOT, now: () => clock, fetchImpl: launcherWith(turns) });
  assert.deepEqual([(await kindStep(ctx(recs), 'thinking')).code, (await kindStep(ctx(recs.slice(0, 6)), 'thinking')).code, (await kindStep(ctx([]), 'follow-up')).code],
    ['MEASURED_ALL_MET', 'SPEED_CHECK_INCOMPLETE', 'NO_SPEED_CHECK_TURNS']);
});
