// v6.8.8.9 session 1, Gate D (D3): the replay under the local seat. Real telemetry/replay.ts (replaySeat, the pills, runSettings, the
// run line, replayPlan, replayRow, runConversationReplay with injected deps), real router/intents.ts deepSeatNow, real brains/pccAccount.ts
// behind a trap that fails the test on any /tai/pcc/ request. Made-up records, a fixed clock; no network, no model. $0.
// Proves: with his Deep brain Qwen ('qwen' under locai:tai:deep-brain:v1) and no paid model, replaySeat() is the local seat named by the
// profile (scripts/local-models.json), the pills are "As she is", "Deep brain first, short list" and its two wordings (W1, W2; v6.8.8.9 s2), the short pill's settings are
// deep-first with tools and the short list, any other arrangement reads as "As she is", the run line says 0 private-cloud calls, replayPlan
// allows without asking the account, replayRow records localSeat, a run under the local seat makes no /tai/pcc/ call (and holds the short
// list while it runs), a paid model chosen takes the seat back, and the private cloud's pills and line are as they were.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { REPLAY_ARRANGEMENTS, REPLAY_TURNS, replayArrangementsFor, offeredArrangement, runSettings, replayRunLine, replayCalls, replayRow, replaySeat, replayPlan, runConversationReplay, type ReplayDeps } from '../../src/utils/tai/telemetry/replay';
import { deepSeatNow, deepToolList, setArrangementForRun } from '../../src/utils/tai/router/intents';
import { DEEP_BRAIN_KEY } from '../../src/utils/tai/brains/deepSeat';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { setPaidChoice, resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const SINCE = 1_000_000;
const profiles = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<{ key: string; id: string; label: string }> };
const PROFILE = profiles.profiles.find(p => p.key === profiles.default)!;
const requests: string[] = [];
const trap = (async (url: string) => { requests.push(String(url)); return new Response('{}', { status: 404 }); }) as unknown as typeof fetch;
const realFetch = globalThis.fetch;
const reset = () => { requests.length = 0; resetPaidChoiceForTests(); setArrangementForRun(null); resetPccAccountForTests(); setPccAccountTransportForTests(trap); globalThis.fetch = trap; };
const done = () => { setPccAccountTransportForTests(null); globalThis.fetch = realFetch; globalThis.localStorage.removeItem(DEEP_BRAIN_KEY); resetPaidChoiceForTests(); setArrangementForRun(null); };
const qwenSeat = () => globalThis.localStorage.setItem(DEEP_BRAIN_KEY, 'qwen');
const deps = (over: Partial<ReplayDeps> = {}): ReplayDeps => ({ now: () => SINCE, putRow: async () => undefined, flush: async () => undefined, turns: async () => ({ turns: [] }), runs: async () => ({ runs: [] }), closeErrand: async () => undefined,
  memories: async () => [], removeMemory: async () => true, timers: async () => [], ownerName: 'Madeup Person', run: (async () => ({ state: 'finished', done: REPLAY_TURNS.length, total: REPLAY_TURNS.length })) as never, ...over });

proves({ ...C, id: 'v6889.s1.d3.with_his_deep_brain_qwen_the_replay_seat_is_the_local_seat_named_by_the_profile', sourceRef: 'telemetry/replay.ts replaySeat; router/intents.ts deepSeatNow' }, () => {
  reset();
  try {
    qwenSeat(); assert.equal(deepSeatNow(), 'local', 'his Deep brain is Qwen');
    const seat = replaySeat();
    assert.deepEqual(seat, { brain: 'local', name: `${PROFILE.label} on this Mac`, model: PROFILE.id, usdEach: null });
    // the private cloud's seat is as it was
    globalThis.localStorage.setItem(DEEP_BRAIN_KEY, 'pcc'); assert.deepEqual(replaySeat(), { brain: 'pcc', name: "Apple's private cloud", model: null, usdEach: null });
    // a paid model chosen takes the seat whatever the Deep brain says
    qwenSeat(); setPaidChoice({ model: 'claude-sonnet-5-5', level: 'low', maxOutput: 2048 }); assert.equal(replaySeat().brain, 'paid'); resetPaidChoiceForTests(); assert.equal(replaySeat().brain, 'local');
  } finally { done(); }
});

proves({ ...C, id: 'v6889.s1.d3.the_local_seat_has_four_pills_and_the_short_one_is_deep_first_with_tools_and_the_short_list', sourceRef: 'telemetry/replay.ts REPLAY_ARRANGEMENTS, replayArrangementsFor, offeredArrangement, runSettings' }, () => {
  reset();
  try {
    qwenSeat(); const seat = replaySeat();
    assert.deepEqual(replayArrangementsFor(seat).map(x => x.id), ['as-is', 'deep-first-short', 'deep-first-short-w1', 'deep-first-short-w2']);   // v6.8.8.9 s2 (rule 19): one pill per wording of her tools, after the short list's own
    assert.deepEqual(replayArrangementsFor(seat).map(x => x.label), ['As she is', 'Deep brain first, short list', 'Deep brain first, short list · W1', 'Deep brain first, short list · W2']);   // v6.8.8.9 s2 (rule 19)
    assert.deepEqual(runSettings('deep-first-short', 'local'), { arrangement: 'deep-first', deepTools: true, toolList: 'short', wording: 'W0' });   // v6.8.8.9 s2 (rule 19): the run also holds its wording, today's
    assert.equal(offeredArrangement('deep-first-short', seat), 'deep-first-short');
    for (const a of ['deep-first', 'on-device-first'] as const) assert.equal(offeredArrangement(a, seat), 'as-is', `${a} is not offered to the local seat`);
    // the short pill belongs to the local seat only
    for (const brain of ['pcc', 'paid'] as const) { assert.ok(!replayArrangementsFor({ brain }).some(x => x.id === 'deep-first-short'), `${brain} has no short pill`); assert.equal(offeredArrangement('deep-first-short', { brain }), 'as-is'); }
    assert.deepEqual(replayArrangementsFor({ brain: 'pcc' }).map(x => x.id), ['as-is', 'deep-first', 'on-device-first'], "the private cloud's three pills as before");
    assert.deepEqual(replayArrangementsFor({ brain: 'paid' }).map(x => x.id), ['as-is', 'deep-first'], "the paid model's two pills as before");
    assert.equal(REPLAY_ARRANGEMENTS.filter(x => x.only?.includes('local')).length, 3, 'three pills are the local seat\'s own (the short list and its two wordings; v6.8.8.9 s2, rule 19)');
  } finally { done(); }
});

proves({ ...C, id: 'v6889.s1.d3.the_run_line_says_zero_private_cloud_calls_and_the_row_records_the_local_seat', sourceRef: 'telemetry/replay.ts replayRunLine, replayCalls, replayRow' }, () => {
  reset();
  try {
    qwenSeat(); const seat = replaySeat();
    for (const a of ['as-is', 'deep-first-short'] as const) {
      const line = replayRunLine(a, seat), how = a === 'as-is' ? 'As she is' : 'Deep brain first, short list', tools = runSettings(a, 'local').deepTools ? 'on' : 'off';
      assert.equal(tools, a === 'as-is' ? 'off' : 'on', 'his "uses her tools" switch is off here: "As she is" holds the tables; the short pill holds her tools');   // v6.8.8.9 s8 (0.3, rule 19): the local seat's line says tools on|off
      assert.equal(line, `This run: ${PROFILE.label} on this Mac · ${how} · tools ${tools} · silent · 0 private-cloud calls`); assert.match(line, /0 private-cloud calls$/); assert.ok(!/about \d+ private-cloud calls|\$/.test(line), 'no estimate of spend');
    }
    assert.equal(replayCalls('deep-first-short', seat), REPLAY_TURNS.length, 'deep brain first asks every sentence');
    const row = replayRow(SINCE, { state: 'finished', done: 30, total: 30 }, SINCE + 5, 'deep-first-short');
    assert.equal(row.metrics.localSeat, 1); assert.equal(row.metrics.deepFirst, 1); assert.equal((row.metrics as Record<string, unknown>).shortList, 1); assert.equal((row.metrics as Record<string, unknown>).paidSeat, undefined);
    assert.equal(replayRow(SINCE, { state: 'running', done: 0, total: 30 }, null).metrics.localSeat, 1, 'recorded with no arrangement too');
    globalThis.localStorage.setItem(DEEP_BRAIN_KEY, 'pcc'); assert.equal((replayRow(SINCE, { state: 'finished', done: 30, total: 30 }, SINCE + 5, 'as-is').metrics as Record<string, unknown>).localSeat, undefined, "the private cloud's row carries no mark");
    assert.match(replayRunLine('as-is', replaySeat()), /^This run: Apple's private cloud · As she is · silent · about \d+ private-cloud calls$/);
  } finally { done(); }
});

await provesAsync({ ...C, id: 'v6889.s1.d3.replayPlan_allows_the_local_seat_without_asking_the_account', sourceRef: 'telemetry/replay.ts replayPlan' }, async () => {
  reset();
  try {
    qwenSeat(); const asked: unknown[] = [];
    const p = await replayPlan('deep-first-short', (async (o: unknown) => { asked.push(o); return { allowed: false, why: 'day-limit', line: 'no' }; }) as never);
    assert.equal(p.allowed, true); assert.equal(p.why, null); assert.match(p.line, /0 private-cloud calls/); assert.deepEqual(asked, [], 'the account is not asked');
    const q = await replayPlan('as-is', (async (o: unknown) => { asked.push(o); return null; }) as never); assert.equal(q.allowed, true); assert.deepEqual(asked, []);
    assert.deepEqual(requests, [], 'no request of any kind');
    // the private cloud's plan still asks, for every sentence
    globalThis.localStorage.setItem(DEEP_BRAIN_KEY, 'pcc'); await replayPlan('deep-first', (async (o: unknown) => { asked.push(o); return { allowed: true, why: null, line: 'ok' }; }) as never);
    assert.deepEqual(asked, [{ purpose: 'checkup', planned: REPLAY_TURNS.length }], "the private cloud's seat is asked as before");
  } finally { done(); }
});

await provesAsync({ ...C, id: 'v6889.s1.d3.a_replay_under_the_local_seat_never_calls_a_pcc_route_and_holds_the_short_list', sourceRef: 'telemetry/replay.ts runConversationReplay' }, async () => {
  reset();
  try {
    qwenSeat(); const seen: Array<string | undefined> = [], rows: Array<Record<string, any>> = [];
    const r = await runConversationReplay({ arrangement: 'deep-first-short', deps: deps({ putRow: async (x) => { rows.push(x); }, run: (async () => { seen.push(deepToolList('pcc')); return { state: 'finished', done: REPLAY_TURNS.length, total: REPLAY_TURNS.length }; }) as never }) });
    assert.deepEqual(requests, [], 'no /tai/pcc/ route (or any request) was made');
    assert.equal(r.runSeat.brain, 'local'); assert.equal(r.runSeat.name, `${PROFILE.label} on this Mac`); assert.match(r.runLine, /^This run: .* on this Mac · Deep brain first, short list · tools on · silent · 0 private-cloud calls$/);
    assert.equal(r.allowance, null, 'no private-cloud allowance to report'); assert.deepEqual(seen, ['short'], 'the short list while it ran'); assert.equal(deepToolList('pcc'), 'short');
    assert.ok(rows.length >= 2 && rows.every(x => x.metrics.localSeat === 1 && x.metrics.shortList === 1 && x.metrics.deepFirst === 1), 'every row of the run carries the seat and its marks');
    // "As she is" and a pill not offered read the same: as she is, still no private-cloud call
    for (const arrangement of ['as-is', 'deep-first', 'on-device-first'] as const) { const x = await runConversationReplay({ arrangement, deps: deps() }); assert.match(x.runLine, /As she is · tools off · silent · 0 private-cloud calls$/, arrangement); }
    assert.deepEqual(requests, [], 'still none');
  } finally { done(); }
});

finishEvidenceSuite('v6889-s1-gate-d');
