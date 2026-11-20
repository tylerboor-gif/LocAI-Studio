// v6.8.8 U2 — stage talk-1, part `talk` (scripts/probe/probes/talk-lib.mjs) against scripted turn records: how the paused
// question is recognised whole, restarted, or as two pieces; each fail code; numbers and true/false only; one question
// with numbered one-line steps and full paths; the stage list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TALK, T1_FIRST, T1_REST, ASK, OWNER_TIME, WHERE_SWITCH, talkId, talkMetrics, talkVerdict, talkStep } from './probes/talk-lib.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

let at = 1_000_000;
const rec = (prompt, o = {}) => { at += 20_000; return { turnId: o.turnId ?? `u${at}`, at, sessionId: 's', answeredBy: o.by ?? 'qwen', text: { prompt },
  stages: { speechEnd: at, firstAudioOut: at + (o.soundMs ?? 1800), turnEnd: at + 4000 }, waits: o.waits ?? [], outcome: o.outcome ?? { delivery: 'heard' },
  route: { tier: 'apple-model', path: 'slow', ...o.route } }; };
const light = { tier: 'rules', path: 'light' }, follow = { tier: 'rules', path: 'slow', preScreen: 'follow-up' };
const rest = () => [rec(`${TALK[1].text}?`, { by: 'qwen', route: { webLookup: { sources: [] } } }), rec(`${TALK[2].text}.`, { by: 'apple', route: light, soundMs: 500 }), rec(`${TALK[3].text}?`, { by: 'apple', route: light, soundMs: 900 })];

test('the scripted sentences are recognised, the paused one whole or in its two halves', () => {
  assert.equal(talkId(`${TALK[0].text}?`), 't1'); assert.equal(talkId(T1_FIRST), 't1'); assert.equal(talkId(`${T1_REST}?`), 't1');
  assert.equal(talkId('has apple released a new macbook this month'), 't2'); assert.equal(talkId('Nice I like that'), 't3'); assert.equal(talkId("What's the capital of Australia"), 't4');
  assert.equal(talkId('What time is it?'), null); assert.equal(talkId('a'), null); assert.equal(talkId(''), null);
});

test('joined: the second half is its own turn, judged as the joined sentence', () => {
  const m = talkMetrics([rec(T1_FIRST, { outcome: { delivery: 'interrupted', unheardReason: 'replaced' } }), rec(T1_REST, { turnId: 'apple-u1-l1', route: { ...follow, joined: true } }), ...rest()]);
  assert.deepEqual([m.t1Pieces, m.t1Joined, m.t1NewTurn, m.t1SecondHalfAlone, m.t1ByQwen, m.t1RuleFollowUp, m.unheardReplaced], [2, true, true, false, true, true, 1]);
  assert.deepEqual(talkVerdict(m), { status: 'pass', code: 'PAUSED_QUESTION_JOINED' });
  assert.deepEqual([m.t2Web, m.t3RuleLight, m.t3ByApple, m.t4FirstSoundMs, m.t3RoutingWaitMs, m.scripted], [true, true, true, 900, 0, 4]);
});

test('the faults this gate is about each fail with their own code', () => {
  // Cause A and B as they were: the second half alone, on the light lane.
  let m = talkMetrics([rec(T1_FIRST), rec(T1_REST, { turnId: 'apple-u1-l1', by: 'apple', route: light }), ...rest()]);
  assert.deepEqual(talkVerdict(m), { status: 'fail', code: 'SECOND_HALF_ANSWERED_AS_A_REMARK' });
  m = talkMetrics([rec(T1_FIRST), rec(T1_REST, { turnId: 'apple-u1-l1', route: follow }), ...rest()]);
  assert.deepEqual(talkVerdict(m), { status: 'fail', code: 'SECOND_HALF_NOT_JOINED' });
  // A question about something current answered by the light lane with no lookup.
  const r = rest(); r[0] = rec(`${TALK[1].text}?`, { by: 'apple', route: light });
  m = talkMetrics([rec(`${TALK[0].text}?`), ...r]);
  assert.deepEqual(talkVerdict(m), { status: 'fail', code: 'CURRENT_QUESTION_ANSWERED_BY_THE_LIGHT_LANE' });
  // Apple handed it up: not a fail, and reported.
  r[0] = rec(`${TALK[1].text}?`, { by: 'apple-then-qwen', route: { ...light, nonAnswer: { by: 'apple', kind: 'sentinel' } } });
  m = talkMetrics([rec(`${TALK[0].text}?`), ...r]);
  assert.equal(m.t2HandedUp, true); assert.deepEqual(talkVerdict(m), { status: 'pass', code: 'PAUSED_QUESTION_HEARD_AS_ONE_TURN' });
  assert.deepEqual(talkVerdict(talkMetrics([])), { status: 'not-run', code: 'NO_SCRIPTED_TURNS_FOUND' });
  assert.deepEqual(talkVerdict(talkMetrics(rest())), { status: 'fail', code: 'PAUSED_QUESTION_NOT_FOUND' });
  assert.deepEqual(talkVerdict(talkMetrics([rec(`${TALK[0].text}?`), ...rest().slice(0, 2)])), { status: 'fail', code: 'SOME_SENTENCES_NOT_FOUND' });
});

test('restarted with the whole sentence, the routing wait and the quiet before the last turn', () => {
  const whole = rec(`${TALK[0].text}?`, { waits: [{ name: 'routing-decision', ms: 2100 }, { name: 'senses', ms: 5 }], outcome: { delivery: 'heard', lateRevision: 'restarted' } });
  const r = rest(); r[2].at += 130_000;
  const m = talkMetrics([whole, ...r]);
  assert.deepEqual([m.t1Restarted, m.t1RoutingWaitMs, m.routingWaitWorstMs, m.t1Decided], [true, 2100, 2100, true]);
  assert.ok(m.t4QuietBeforeSec >= 120, String(m.t4QuietBeforeSec));
  assert.deepEqual(talkVerdict(m), { status: 'pass', code: 'PAUSED_QUESTION_RESTARTED_WITH_THE_WHOLE_SENTENCE' });
});

test('the step: one question with numbered one-line steps and full paths; a receipt of numbers and true/false only', async () => {
  assert.match(OWNER_TIME, /about five minutes/); assert.ok(ASK.includes(WHERE_SWITCH)); assert.match(WHERE_SWITCH, /^LocAI › TAI › What TAI can do › /);
  const steps = ASK.split('\n').slice(1);
  assert.equal(steps.length, 8); steps.forEach((l, i) => assert.ok(l.startsWith(`${i + 1}. `), l));
  const records = [rec(T1_FIRST), rec(T1_REST, { turnId: 'apple-u1-l1', route: { ...follow, joined: true } }), ...rest()];
  const asked = [], fetchImpl = async (url) => { const u = new URL(url); return u.pathname === '/tai/telemetry/turns' ? Response.json({ turns: records }) : Response.json({ days: 30 }); };
  const ctx = { root: KIT_ROOT, fetchImpl, silent: true, out: { write() {} }, now: () => 1_000_000, ask: async (q) => { asked.push(q); return 'y'; } };
  const out = await talkStep(ctx);
  assert.equal(asked.length, 1, 'one y'); assert.deepEqual([out.status, out.code], ['pass', 'PAUSED_QUESTION_JOINED']);
  const clean = sanitizeResult('talk', { ...out, durationMs: 1 });
  assert.deepEqual(Object.keys(clean.metrics), Object.keys(out.metrics), 'nothing dropped: every metric fits the receipt');
  assert.ok(Object.keys(out.metrics).length <= 64);
  for (const [k, v] of Object.entries(out.metrics)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/); assert.ok(typeof v === 'number' || typeof v === 'boolean', k); }
  assert.deepEqual(await talkStep({ ...ctx, ask: async () => 's' }), { status: 'not-run', code: 'OWNER_SKIPPED' });
  assert.deepEqual(await talkStep({ ...ctx, ask: null }), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
});

test('stage talk-1: the talk part, then the two desk routing parts D2 moved here, unchanged', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['talk-1'], ['kit-self-check', 'locai-launcher', 'talk', 'desk2-what-is-this', 'desk2-where-to-start']);
  assert.equal(list.probes.talk.module, 'scripts/probe/probes/talk.mjs'); assert.equal(list.probes.talk.platform, 'darwin');
});
