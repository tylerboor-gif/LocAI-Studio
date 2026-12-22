// v6.8.8.10 session 2, Gate 0 (0.2): the warm-up of her acknowledgment lines is never refused for its size. Ty's 12-20 records
// (tai-mxw7df8f, tai-mxw7ucne) showed 0 acknowledgments said: session 1 grew the lines to 33 and the launcher refused any list over 16.
// The real scripts/tai-native/ack-limits.mjs (the one bound the launcher and the page read), the real floor/ackVoice.ts (ackWarmOrder,
// ackPrepareBatches, the bank), the real floor/acknowledgment.ts (chooseAckLine, scheduleAcknowledgment over a stand-in clock) and the real
// launcher (scripts/locai-tai-services.mjs ackPrepare, LocAI Voice and Pocket as fixtures). Made-up nothing: only the built-in lines. $0.
// Proves: every line of the page's list is accepted by the one bound (the regression); 49 lines and a line over 80 characters are refused; the
// warm order starts with "One moment." then the first line of each row and holds every line once; batches split at the bound; the bank
// prepares in warm order, a line is ready the moment its own audio is, a refusal is kept for the turn record, a new voice clears it;
// a slow turn (> 1.2 s) fires an acknowledgment from the lines ready so far; the real launcher takes all 33 lines and keeps them in
// the order asked, and refuses 49 with 422.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ACK_PREPARE_MAX_LINES, ACK_LINE_MAX_CHARS, ackPrepareProblem } from '../../scripts/tai-native/ack-limits.mjs';
import { ackWarmOrder, ackPrepareBatches, createAckVoiceBank } from '../../src/utils/tai/floor/ackVoice';
import { ACK_LINES, ALL_ACK_LINES, GENERIC_ACK_LINE, ACK_DEADLINE_MS, chooseAckLine, resetAcknowledgmentForTests, setAckPickForTests, scheduleAcknowledgment, type AckClock } from '../../src/utils/tai/floor/acknowledgment';
import type { TurnFloorState } from '../../src/utils/tai/floor/turnFloor';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

proves({ ...C, id: 'v68810.s2.0_2.the_launcher_bound_accepts_every_line_the_page_warms_up', sourceRef: 'scripts/tai-native/ack-limits.mjs ackPrepareProblem; floor/acknowledgment.ts ALL_ACK_LINES' }, () => {
  assert.ok(ALL_ACK_LINES.length > 16, 'the list is larger than the old launcher bound (the cause)');
  assert.ok(ALL_ACK_LINES.length <= ACK_PREPARE_MAX_LINES, 'and inside the one bound');
  assert.equal(ackPrepareProblem(ALL_ACK_LINES), null, 'the whole list is accepted'); assert.equal(ackPrepareProblem(ackWarmOrder()), null);
  for (const l of ALL_ACK_LINES) assert.ok(l.length <= ACK_LINE_MAX_CHARS, `${l} is short enough`);
  assert.equal(ackPrepareProblem(Array.from({ length: ACK_PREPARE_MAX_LINES }, (_, i) => `Line ${i}.`)), null, 'exactly the bound is accepted');
  assert.match(String(ackPrepareProblem(Array.from({ length: ACK_PREPARE_MAX_LINES + 1 }, (_, i) => `Line ${i}.`))), /ackPrepare needs/, 'one over is refused');
  for (const bad of [undefined, null, 'x', [], [''], ['  '], [5], ['x'.repeat(ACK_LINE_MAX_CHARS + 1)], ['ok.', null]]) assert.ok(ackPrepareProblem(bad), `refused: ${JSON.stringify(bad)}`);
  assert.equal(ackPrepareProblem(['x'.repeat(ACK_LINE_MAX_CHARS)]), null, 'a line of exactly the longest is accepted');
});

proves({ ...C, id: 'v68810.s2.0_2.the_warm_order_is_the_generic_line_then_each_rows_first_and_holds_every_line_once', sourceRef: 'floor/ackVoice.ts ackWarmOrder, ackPrepareBatches' }, () => {
  const order = ackWarmOrder();
  assert.equal(order[0], GENERIC_ACK_LINE); assert.equal(GENERIC_ACK_LINE, 'One moment.');
  const firsts = Object.values(ACK_LINES).map(l => l[0]!), head = order.slice(1, 1 + new Set(firsts.filter(f => f !== GENERIC_ACK_LINE)).size);
  assert.deepEqual([...head].sort(), [...new Set(firsts.filter(f => f !== GENERIC_ACK_LINE))].sort(), 'then the first line of each row');
  assert.equal(new Set(order).size, order.length, 'each line once'); assert.deepEqual([...order].sort(), [...ALL_ACK_LINES].sort(), 'and every line');
  assert.deepEqual(ackWarmOrder({ a: ['a1', 'a2', 'x'], b: ['b1', 'x'] }, 'g'), ['g', 'a1', 'b1', 'a2', 'x'], 'round robin, a shared line once');
  assert.deepEqual(ackPrepareBatches(['1', '2', '3', '4', '5'], 2), [['1', '2'], ['3', '4'], ['5']]); assert.deepEqual(ackPrepareBatches([], 2), []);
  assert.deepEqual(ackPrepareBatches(['1', '2'], 0), [['1'], ['2']], 'a size under 1 is 1');
  const batches = ackPrepareBatches(order); assert.ok(batches.every(b => b.length <= ACK_PREPARE_MAX_LINES && ackPrepareProblem(b) === null), 'every batch of the page is accepted by the launcher'); assert.deepEqual(batches.flat(), order);
});

proves({ ...C, id: 'v68810.s2.0_2.the_bank_prepares_in_warm_order_and_a_line_is_ready_as_soon_as_its_own_audio_is', sourceRef: 'floor/ackVoice.ts createAckVoiceBank (prepare, markReady, refused)' }, () => {
  const bank = createAckVoiceBank({ generated: v => !!v && v.startsWith('pocket:') });
  const asked = bank.prepare('pocket:jane'); assert.deepEqual(asked, ackWarmOrder(), 'asked in the warm order');
  assert.equal(bank.ready(GENERIC_ACK_LINE), false, 'nothing ready before its audio');
  bank.markReady('pocket:jane', GENERIC_ACK_LINE); assert.equal(bank.ready(GENERIC_ACK_LINE), true, 'ready at once, not after the rest'); assert.equal(bank.ready(asked[1]!), false);
  assert.ok(!bank.prepare('pocket:jane').includes(GENERIC_ACK_LINE), 'a kept line is not asked again'); assert.equal(bank.prepare('pocket:jane').length, asked.length - 1);
  bank.markReady('pocket:anna', asked[1]!); assert.equal(bank.ready(asked[1]!), false, 'a line for another voice is ignored');
  assert.equal(bank.refusal, null); bank.refused('pocket:jane', '422'); assert.equal(bank.refusal, '422', 'a refusal is kept for the turn record');
  bank.refused('pocket:other', '500'); assert.equal(bank.refusal, '422', 'another voice\'s refusal is not this one\'s');
  bank.prepare('pocket:anna'); assert.equal(bank.refusal, null, 'a new voice clears it'); bank.refused('pocket:anna', 'unreachable'); bank.drop(); assert.equal(bank.refusal, null);
  const apple = createAckVoiceBank({ generated: () => false }); assert.deepEqual(apple.prepare('apple:x'), []); assert.ok(ALL_ACK_LINES.every(l => apple.ready(l)), 'an Apple voice: every line ready at once');
});

function fakeClock() {
  let t = 0, seq = 0; const timers = new Map<number, { at: number; fn: () => void }>();
  const clock: AckClock = { now: () => t, set: (fn, ms) => { const id = ++seq; timers.set(id, { at: t + ms, fn }); return id; }, clear: id => { timers.delete(id as number); } };
  const advance = (ms: number) => { const end = t + ms; for (;;) { const next = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; t = next[1].at; timers.delete(next[0]); next[1].fn(); } t = end; };
  return { clock, advance };
}
proves({ ...C, id: 'v68810.s2.0_2.a_slow_turn_says_a_line_that_is_ready_while_the_rest_are_still_being_made', sourceRef: 'floor/acknowledgment.ts chooseAckLine, scheduleAcknowledgment; floor/ackVoice.ts' }, () => {
  resetAcknowledgmentForTests(); setAckPickForTests(() => 0);
  const bank = createAckVoiceBank({ generated: () => true }); bank.prepare('pocket:jane');
  const { clock, advance } = fakeClock(), said: string[] = [];
  const state: TurnFloorState = { turnId: 'w-1', path: null, doing: 'thinking', at: 0 };
  const h = scheduleAcknowledgment({ turnId: 'w-1', endedAt: 0, clock, ready: t => bank.ready(t), speak: c => said.push(c.text), floor: () => ({ ...state }), subscribe: () => () => {} });
  advance(ACK_DEADLINE_MS - 1); assert.deepEqual(said, [], 'nothing before 1.2 s');
  bank.markReady('pocket:jane', GENERIC_ACK_LINE);   // the first line of the warm order is held; 32 are still being made
  advance(1); assert.deepEqual(said, [GENERIC_ACK_LINE], 'at 1.2 s the ready line is said, though the rest are not ready'); assert.equal(h.state, 'fired');
  resetAcknowledgmentForTests(); setAckPickForTests(() => 0);
  const none = createAckVoiceBank({ generated: () => true }); none.prepare('pocket:jane'); const b = fakeClock(), said2: string[] = [];
  const h2 = scheduleAcknowledgment({ turnId: 'w-2', endedAt: 0, clock: b.clock, ready: t => none.ready(t), speak: c => said2.push(c.text), floor: () => ({ turnId: 'w-2', path: null, doing: 'thinking', at: 0 }), subscribe: () => () => {} });
  b.advance(ACK_DEADLINE_MS); assert.deepEqual(said2, [], 'no line ready: nothing is said'); assert.equal(h2.state, 'not-ready');
  assert.equal(chooseAckLine('thinking', null, () => false), null, 'and no line is chosen'); resetAcknowledgmentForTests();
});

await provesAsync({ ...C, id: 'v68810.s2.0_2.the_real_launcher_takes_all_the_lines_in_the_order_asked_and_refuses_more_than_its_bound', sourceRef: 'scripts/locai-tai-services.mjs VERBS.ackPrepare, ackSpeak (ack-limits.mjs)' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1' });
  const post = (body: Record<string, unknown>) => L.bridge.post('/tai/speech/command', body);
  const pocketJson = (path: string, body?: unknown) => L.fetcher(`/launcher/tai/pocket/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).then(r => r.json());
  try {
    await L.listen(); await pocketJson('warm', { voiceId: 'pocket:jane' });
    const order = ackWarmOrder(); assert.ok(order.length > 16);
    const prep = await post({ cmd: 'ackPrepare', voiceId: 'pocket:jane', lines: order });
    assert.equal(prep.ok, true, `all ${order.length} lines accepted (it refused over 16 before): ${JSON.stringify(prep.body)}`); assert.equal(prep.status < 300, true);
    const ready = () => L.events.filter(e => e.type === 'ackReady' && e.voiceId === 'pocket:jane').map(e => String(e.text));
    await until(() => ready().length >= 3, 'the first lines kept', 10_000);
    assert.deepEqual(ready().slice(0, 3), order.slice(0, 3), 'kept one at a time in the order asked: the generic line first, each line ready on its own');
    const tooMany = await post({ cmd: 'ackPrepare', voiceId: 'pocket:jane', lines: Array.from({ length: ACK_PREPARE_MAX_LINES + 1 }, (_, i) => `Line number ${i}.`) });
    assert.equal(tooMany.ok, false); assert.equal(tooMany.status, 422, 'over the bound: refused 422');
    const long = await post({ cmd: 'ackPrepare', voiceId: 'pocket:jane', lines: ['x'.repeat(ACK_LINE_MAX_CHARS + 1)] }); assert.equal(long.status, 422, 'a line over the longest: refused 422');
    await post({ cmd: 'interrupt', cause: 'stop-control' });
  } finally { await L.close(); }
});

finishEvidenceSuite('v68810-s2-gate-0-acks');
