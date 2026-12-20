// v6.8.8.10 session 1, Gate A1: more ways to say the acknowledgment, none of the last four again, and no look-up line twice.
// The real floor/acknowledgment.ts (ACK_LINES, ALL_ACK_LINES, ACK_RECENT, chooseAckLine, setAckPickForTests, scheduleAcknowledgment with its
// injectable clock, ackFiredFor) and floor/lookupBridge.ts startLookupBridge over stand-in timers and a stand-in writer. No model, no
// network, no real clock. $0.
// Proves: over 40 choices on the thinking row with the pick fixed (first, last, and a scripted spread), no line is one of the last four said (never
// repeats within any window of 5); with only two lines ready a line is still chosen and never the same one twice running; every line is 40
// characters or fewer and ends with "." or "?"; ALL_ACK_LINES has no duplicate and holds every row's lines; a fired acknowledgment records
// what it said it was doing for that turn's id (and a cancelled one records nothing); the look-up bridge says nothing when she already
// spoke this turn, or when this turn's acknowledgment was a "looking-up" line (at the start and when the line comes due), and still says its line
// after a "thinking" acknowledgment or none.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ACK_LINES, ALL_ACK_LINES, ACK_RECENT, ACK_DEADLINE_MS, chooseAckLine, setAckPickForTests, resetAcknowledgmentForTests, scheduleAcknowledgment, ackFiredFor, type AckClock } from '../../src/utils/tai/floor/acknowledgment';
import { startLookupBridge } from '../../src/utils/tai/floor/lookupBridge';
import type { TurnDoing, TurnFloorState } from '../../src/utils/tai/floor/turnFloor';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

proves({ ...C, id: 'v68810.s1.a1.no_line_is_one_of_the_last_four_said_over_forty_choices_whatever_the_pick', sourceRef: 'floor/acknowledgment.ts chooseAckLine, ACK_RECENT' }, () => {
  assert.equal(ACK_RECENT, 4);
  let calls = 0;
  const picks: Array<[string, (n: number) => number]> = [['first', () => 0], ['last', n => n - 1], ['spread', n => (calls++ * 7) % n], ['out of range', () => 999]];
  for (const [name, pick] of picks) {
    resetAcknowledgmentForTests(); setAckPickForTests(pick);
    const said: string[] = []; let last: string | null = null;
    for (let i = 0; i < 40; i++) {
      const c = chooseAckLine('thinking', last); assert.ok(ACK_LINES.thinking.includes(c.text), `${name}: a line of the row`); assert.equal(ACK_LINES.thinking[c.line], c.text);
      assert.ok(!said.slice(-4).includes(c.text), `${name}: choice ${i} (${c.text}) is one of the last four`); said.push(c.text); last = c.text;
    }
    for (let i = 0; i + 5 <= said.length; i++) assert.equal(new Set(said.slice(i, i + 5)).size, 5, `${name}: no repeat in a window of 5 (at ${i})`);
  }
  resetAcknowledgmentForTests();
  // Random pick (the default): the same holds.
  const said: string[] = []; for (let i = 0; i < 40; i++) { const c = chooseAckLine('thinking'); assert.ok(!said.slice(-4).includes(c.text)); said.push(c.text); }
  assert.ok(new Set(said).size > 5, 'a random pick uses more than five lines over forty turns');
});

proves({ ...C, id: 'v68810.s1.a1.recent_lines_are_remembered_across_rows', sourceRef: 'floor/acknowledgment.ts chooseAckLine (recent across rows and turns)' }, () => {
  resetAcknowledgmentForTests(); setAckPickForTests(n => n - 1);
  const shared = ACK_LINES.thinking.find(l => ACK_LINES.looking.includes(l))!; assert.ok(shared, 'two rows share a line');
  const first = chooseAckLine('thinking', null, t => t === shared || t === 'One moment.')!; assert.equal(first.text, shared, 'the shared line is said on the thinking row');
  for (let i = 0; i < 3; i++) { const c = chooseAckLine('looking', null, () => true)!; assert.notEqual(c.text, shared, 'recent on another row: not said on this one'); }
});

proves({ ...C, id: 'v68810.s1.a1.with_only_two_lines_ready_a_line_is_still_chosen_and_never_the_same_twice_running', sourceRef: 'floor/acknowledgment.ts chooseAckLine (every ready line recent)' }, () => {
  for (const pick of [(() => 0), ((n: number) => n - 1)]) {
    resetAcknowledgmentForTests(); setAckPickForTests(pick);
    const two = [ACK_LINES.thinking[0]!, ACK_LINES.thinking[1]!], ready = (t: string) => two.includes(t);
    let last: string | null = null; const said: string[] = [];
    for (let i = 0; i < 12; i++) { const c = chooseAckLine('thinking', last, ready); assert.ok(c, `choice ${i} returns a line`); assert.ok(two.includes(c!.text)); assert.notEqual(c!.text, last, 'never the same line twice running'); said.push(c!.text); last = c!.text; }
    assert.equal(new Set(said).size, 2, 'both lines used, alternating');
  }
});

proves({ ...C, id: 'v68810.s1.a1.every_line_is_short_and_ends_in_a_stop_or_a_question_mark_and_the_voiced_list_has_no_duplicate', sourceRef: 'floor/acknowledgment.ts ACK_LINES, ALL_ACK_LINES' }, () => {
  for (const [row, lines] of Object.entries(ACK_LINES)) {
    assert.ok(lines.length >= 3, `${row} has several lines`);
    assert.equal(new Set(lines).size, lines.length, `${row} has no duplicate`);
    for (const l of lines) { assert.ok(l.length <= 40, `${l} is ${l.length} characters`); assert.match(l, /[.?]$/, `${l} ends with . or ?`); }
  }
  assert.equal(new Set(ALL_ACK_LINES).size, ALL_ACK_LINES.length, 'no duplicate in the list voiced ahead');
  assert.deepEqual([...new Set(Object.values(ACK_LINES).flat())].sort(), [...ALL_ACK_LINES].sort(), 'it holds every row\'s lines, once');
  assert.ok(ACK_LINES.thinking.length > 7, 'the thinking row is larger than before');
});

function fakeClock() {
  let t = 0, seq = 0; const timers = new Map<number, { at: number; fn: () => void }>();
  const clock: AckClock = { now: () => t, set: (fn, ms) => { const id = ++seq; timers.set(id, { at: t + ms, fn }); return id; }, clear: id => { timers.delete(id as number); } };
  const advance = (ms: number) => { const end = t + ms; for (;;) { const next = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; t = next[1].at; timers.delete(next[0]); next[1].fn(); } t = end; };
  return { clock, advance };
}
const schedule = (turnId: string, doing: TurnDoing) => {
  const { clock, advance } = fakeClock(), said: string[] = [];
  const state: TurnFloorState = { turnId, path: null, doing, at: 0 };
  const h = scheduleAcknowledgment({ turnId, endedAt: 0, clock, ready: () => true, speak: c => said.push(c.text), floor: () => ({ ...state }), subscribe: () => () => {} });
  return { h, advance, said };
};
proves({ ...C, id: 'v68810.s1.a1.a_fired_acknowledgment_records_what_it_said_it_was_doing_for_that_turn', sourceRef: 'floor/acknowledgment.ts scheduleAcknowledgment, ackFiredFor' }, () => {
  resetAcknowledgmentForTests();
  assert.equal(ackFiredFor('t-1'), null); assert.equal(ackFiredFor(undefined), null); assert.equal(ackFiredFor(null), null);
  const a = schedule('t-1', 'looking-up'); assert.equal(ackFiredFor('t-1'), null, 'nothing before the line is due'); a.advance(ACK_DEADLINE_MS); assert.equal(a.said.length, 1);
  assert.ok(ACK_LINES['looking-up'].includes(a.said[0]!)); assert.equal(ackFiredFor('t-1'), 'looking-up');
  const b = schedule('t-2', 'thinking'); b.advance(ACK_DEADLINE_MS); assert.equal(ackFiredFor('t-2'), 'thinking'); assert.equal(ackFiredFor('t-1'), 'looking-up', 'each turn its own');
  const c = schedule('t-3', 'calendar'); c.advance(500); c.h.cancel(); c.advance(5000); assert.equal(c.said.length, 0); assert.equal(ackFiredFor('t-3'), null, 'a cancelled acknowledgment records nothing');
  const d = schedule('t-4', 'thinking'); d.advance(1000); d.h.answerSoundRequested(); d.advance(5000); assert.equal(ackFiredFor('t-4'), null, 'an answered one records nothing');
  assert.equal(ackFiredFor('never-seen'), null);
});

/* ── the bridge ── */
function bridge(ctx: Partial<TaiResponderContext>, writes: { v: string | null } = { v: 'Checking the schedule.' }) {
  const said: string[] = [], timers: Array<() => void> = []; let writerCalls = 0;
  const context = { origin: 'active-speech', onText: (d: string) => said.push(d), currentTurnId: 'b-turn', ...ctx } as TaiResponderContext;
  const b = startLookupBridge(context, 'Who won the game?', { write: async () => { writerCalls++; return writes.v; }, setTimer: f => { timers.push(f); return timers.length; }, clearTimer: () => {} });
  return { b, said, timers, calls: () => writerCalls };
}
await provesAsync({ ...C, id: 'v68810.s1.a1.the_bridge_says_nothing_when_she_already_spoke_this_turn', sourceRef: 'floor/lookupBridge.ts startLookupBridge (context.saidThisTurn)' }, async () => {
  resetAcknowledgmentForTests();
  const a = bridge({ saidThisTurn: "I'll look that up." } as Partial<TaiResponderContext>); await sleep(3); for (const f of a.timers) f();
  assert.equal(a.calls(), 0, 'the writer is never called'); assert.deepEqual(a.said, []); assert.equal(a.timers.length, 0, 'no timer is set'); assert.equal(a.b.settle(), '');
  const blank = bridge({ saidThisTurn: '   ' } as Partial<TaiResponderContext>); await sleep(3); for (const f of blank.timers) f();
  assert.equal(blank.calls(), 1, 'whitespace is nothing said'); assert.deepEqual(blank.said, ['Checking the schedule. ']);
  const none = bridge({}); await sleep(3); for (const f of none.timers) f(); assert.deepEqual(none.said, ['Checking the schedule. '], 'nothing said this turn: the bridge speaks');
});
await provesAsync({ ...C, id: 'v68810.s1.a1.the_bridge_says_nothing_after_a_looking_up_acknowledgment_and_still_speaks_after_a_thinking_one', sourceRef: 'floor/lookupBridge.ts startLookupBridge (ackFiredFor)' }, async () => {
  resetAcknowledgmentForTests();
  // Fired before the bridge starts.
  schedule('b-turn', 'looking-up').advance(ACK_DEADLINE_MS); assert.equal(ackFiredFor('b-turn'), 'looking-up');
  const a = bridge({}); await sleep(3); for (const f of a.timers) f();
  assert.equal(a.calls(), 0); assert.deepEqual(a.said, []); assert.equal(a.b.settle(), '');
  // Fired between the start and the time the line is due: checked again then.
  resetAcknowledgmentForTests();
  const late = bridge({}); await sleep(3); assert.equal(late.calls(), 1, 'written at the start');
  schedule('b-turn', 'looking-up').advance(ACK_DEADLINE_MS);
  for (const f of late.timers) f(); assert.deepEqual(late.said, [], 'the acknowledgment said it at 1.2 s: the line due at 2 s is not said'); assert.equal(late.b.settle(), '');
  // A thinking acknowledgment is not a look-up line: the bridge still says its own.
  resetAcknowledgmentForTests();
  schedule('b-turn', 'thinking').advance(ACK_DEADLINE_MS); assert.equal(ackFiredFor('b-turn'), 'thinking');
  const t = bridge({}); await sleep(3); for (const f of t.timers) f(); assert.deepEqual(t.said, ['Checking the schedule. ']); assert.equal(t.b.settle(), 'Checking the schedule. ');
  // Another turn's look-up acknowledgment does not silence this one.
  resetAcknowledgmentForTests(); schedule('other-turn', 'looking-up').advance(ACK_DEADLINE_MS);
  const o = bridge({}); await sleep(3); for (const f of o.timers) f(); assert.deepEqual(o.said, ['Checking the schedule. ']);
});

finishEvidenceSuite('v68810-s1-a1-acks');
