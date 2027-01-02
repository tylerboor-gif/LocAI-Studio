// v6.8.8.8 session 2, Gate S (page side): what a test run does and does not do to Ty's own things. Real turnRecorder driven with
// the real session reducer, real memory/observer.endedSession, real handoverNote noteEligible and noteSources, the real
// triggers/nextConversation.withTriggerNotices with stub deps (and the real replayGate), the real delivery/waiting.ts, the real
// persona.ts with the instruction registry's override. Made-up turns, memories and reminders, fixed clocks, no network, no model. $0.
// Proves: S1 both kinds of turn record (a model-answered turn and a notes-only text turn) carry `replay: true` for a replay session and
// carry no such key otherwise; endedSession carries it for a replay session only; noteEligible refuses a memory marked `testRun` and
// noteSources leaves it out (the same memory without the mark still counts). S4 a due reminder is not presented, not consumed and not
// in the reply while a replay runs and leads the wrapper's next turn after it, consumed once (stub replay, then the real gate);
// waitingLabel is null and openWaiting is false, the opener never called, while a replay runs, and both are back after.
// S5 the spoken-style line is TAI_PERSONA.spokenStyle, says what to do when several things are asked, and an owner's override
// of tai.persona.spoken-style replaces it in the compact rendering.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionMode } from '../../src/utils/tai/sessionProtocol';
import { createTurnRecorder } from '../../src/utils/tai/telemetry/turnRecorder';
import type { TaiTurnRecord } from '../../src/utils/tai/telemetry/types';
import { endedSession } from '../../src/utils/tai/memory/observer';
import { noteEligible, noteSources } from '../../src/utils/tai/memory/handoverNote';
import type { TaiMemory } from '../../src/utils/tai/contracts/memory';
import { withTriggerNotices } from '../../src/utils/tai/triggers/nextConversation';
import type { TriggerNotice } from '../../src/utils/tai/triggers/client';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { replayStarted, replayEnded, replayRunning } from '../../src/utils/tai/telemetry/replayGate';
import { setWaitingLabel, waitingLabel, registerWaitingOpener, openWaiting, __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import { TAI_PERSONA, PERSONA_PARTS, renderPersona, spokenStyleLine } from '../../src/utils/tai/persona';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { writeOverride, resetInstructionOverridesForTests } from '../../src/utils/instructions/store';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = 1_700_000_000_000;

/* ── S1: the turn recorder ── */
function recordsFor(opts: { replay: boolean; mode: TaiSessionMode }): TaiTurnRecord[] {
  const records: TaiTurnRecord[] = []; let t = T0;
  const recorder = createTurnRecorder({ queue: r => { const i = records.findIndex(x => x.turnId === r.turnId); if (i >= 0) records[i] = r; else records.push(r); }, fingerprintId: () => 'fp', now: () => t });
  let s = newTaiSession({ sessionId: `s-${opts.mode}-${opts.replay}`, mode: opts.mode, at: T0, ...(opts.replay ? { replay: true } : {}) });
  const events = opts.mode === 'text'
    ? [{ type: 'session.connected' }, { type: 'user.typed', turnId: 'u1', text: 'Tell me about the made-up lighthouse.' }]
    : [{ type: 'session.connected' }, { type: 'user.final', turnId: 'u1', text: 'Tell me about the made-up lighthouse.', source: 'apple-transcribed' }, { type: 'response.started', responseId: 'r1', source: 'qwen-apple' },
      { type: 'response.generated', responseId: 'r1', text: 'It was built of white stone.', cumulative: false }, { type: 'response.completed', responseId: 'r1', audible: true }, { type: 'playback.started', responseId: 'r1' },
      { type: 'playback.ended', responseId: 'r1', heardText: 'It was built of white stone.', heardMs: 300, completed: true }];
  for (const e of events) { t += 10; const ev = { epoch: s.epoch, at: t, ...e } as TaiSessionEvent; s = reduceTaiSession(s, ev); recorder.observe(ev, s); }
  return records;
}
proves({ ...C, id: 'v6888.s2.s1.a_model_answered_turn_record_carries_replay_only_for_a_replay_session', sourceRef: 'telemetry/turnRecorder.ts finalize (replay)' }, () => {
  const on = recordsFor({ replay: true, mode: 'qwen-apple' }), off = recordsFor({ replay: false, mode: 'qwen-apple' });
  assert.equal(on.length, 1); assert.equal(on[0]!.replay, true, 'the replay session\'s record carries the mark');
  assert.equal(off.length, 1); assert.equal('replay' in off[0]!, false, 'Ty\'s own session\'s record carries no such key');
});
proves({ ...C, id: 'v6888.s2.s1.a_notes_only_text_turn_record_carries_replay_only_for_a_replay_session', sourceRef: 'telemetry/turnRecorder.ts notesTurn (replay)' }, () => {
  const on = recordsFor({ replay: true, mode: 'text' }), off = recordsFor({ replay: false, mode: 'text' });
  assert.equal(on.length, 1); assert.equal(on[0]!.answeredBy, 'none'); assert.equal(on[0]!.replay, true);
  assert.equal(off.length, 1); assert.equal('replay' in off[0]!, false);
});

proves({ ...C, id: 'v6888.s2.s1.endedSession_carries_replay_for_a_replay_session_only', sourceRef: 'memory/observer.ts endedSession (replay)' }, () => {
  const turns = [{ id: 'u1', role: 'user' as const, text: 'Tell me about the made-up lighthouse.' }, { id: 'a1', role: 'assistant' as const, text: 'It was built of white stone.' }];
  const on = endedSession(newTaiSession({ sessionId: 'e-on', mode: 'text', at: T0, replay: true }), turns, new Set());
  const off = endedSession(newTaiSession({ sessionId: 'e-off', mode: 'text', at: T0 }), turns, new Set());
  assert.equal(on.replay, true); assert.equal('replay' in off, false);
  assert.deepEqual(on.turns.map(x => x.id), ['u1', 'a1'], 'the turns are as before');
});

/* ── S1: the handover note ── */
const mem = (id: string, text: string, extra: Partial<TaiMemory> = {}): TaiMemory => ({ id, text, kind: 'fact', source: 'tai-noticed', tier: 'core', createdAt: T0, updatedAt: T0, sourceRefs: [], ...extra } as unknown as TaiMemory);
proves({ ...C, id: 'v6888.s2.s1.noteEligible_refuses_a_test_run_memory_and_noteSources_leaves_it_out', sourceRef: 'memory/handoverNote.ts noteEligible, noteSources' }, () => {
  const plain = mem('m-plain', 'Ty keeps bees behind the made-up cottage.'), marked = mem('m-test', 'Ty keeps llamas behind the made-up cottage.', { testRun: true });
  const episodeMarked = mem('m-ep', 'A made-up chat about llamas.', { kind: 'episode', tier: 'noticed', testRun: true });
  assert.equal(noteEligible(plain), true); assert.equal(noteEligible(marked), false, 'a memory a test run taught never feeds the note');
  assert.equal(noteEligible({ ...marked, testRun: undefined } as TaiMemory), true, 'the same memory without the mark does');
  const src = noteSources([plain, marked, episodeMarked]);
  assert.deepEqual(src.about, ['Ty keeps bees behind the made-up cottage.']); assert.equal(src.lately.length, 0, 'a marked conversation summary is left out too');
  assert.ok(!JSON.stringify(src).includes('llamas'));
});

/* ── S4: the reminder notice ── */
const reminder = (over: Partial<TriggerNotice> = {}): TriggerNotice => ({ id: 'n-1', triggerId: 'trg-1', name: 'Legs', at: T0, headline: 'Stretch', text: 'Stretch your legs.', kind: 'reminder', ...over });
const inner = { source: 'qwen-local', streaming: false, respond: async (t: string) => `brain: ${t}` } as unknown as TaiResponder;
const ctx = () => ({ turnIndex: 1 } as TaiResponderContext);
function rig(replay: () => boolean) {
  const presented: string[] = [], consumed: string[] = []; const list = [reminder()];
  const wrapped = withTriggerNotices(inner, { refreshMs: 0, now: () => T0, replay, notices: async () => list.filter(n => !consumed.includes(n.id)), consume: async id => { consumed.push(id); }, present: async id => { presented.push(id); } });
  return { wrapped, presented, consumed };
}
const flush = () => new Promise<void>(r => setTimeout(r, 20));

await provesAsync({ ...C, id: 'v6888.s2.s4.a_due_reminder_is_neither_said_nor_consumed_during_a_replay_and_leads_the_next_turn_after', sourceRef: 'triggers/nextConversation.ts withTriggerNotices (deps.replay)' }, async () => {
  let running = true; const { wrapped, presented, consumed } = rig(() => running);
  const during = await wrapped.respond('Hello TIA', ctx()); await flush();
  assert.equal(during, 'brain: Hello TIA', 'the inner responder answers, with no reminder in it'); assert.ok(!/Reminder|Stretch/.test(during));
  assert.deepEqual(presented, [], 'nothing presented'); assert.deepEqual(consumed, [], 'nothing consumed');
  assert.equal(await wrapped.respond('What is two plus two?', ctx()), 'brain: What is two plus two?'); await flush();
  assert.deepEqual([presented, consumed], [[], []], 'still nothing after a second replay turn');
  running = false;
  const after = await wrapped.respond('What is the weather?', ctx()); await flush();   // no greeting: since v6.9 s5 (B3) "Hello TIA" is one, and a greeting is answered with the notice alone
  assert.match(after, /^Reminder: Stretch your legs\./, 'the same notice leads the next answer after the replay'); assert.ok(after.includes('brain: What is the weather?'), 'and the answer follows it');
  assert.deepEqual(presented, ['n-1']); assert.deepEqual(consumed, ['n-1'], 'consumed once, after it was said');
  assert.equal(await wrapped.respond('Hello again', ctx()), 'brain: Hello again', 'said once');
});

await provesAsync({ ...C, id: 'v6888.s2.s4.the_real_replay_gate_is_what_the_wrapper_reads_by_default', sourceRef: 'triggers/nextConversation.ts withTriggerNotices default replayRunning; telemetry/replayGate.ts' }, async () => {
  const presented: string[] = [], consumed: string[] = [];
  const wrapped = withTriggerNotices(inner, { refreshMs: 0, now: () => T0, notices: async () => [reminder()].filter(n => !consumed.includes(n.id)), consume: async id => { consumed.push(id); }, present: async id => { presented.push(id); } });
  assert.equal(replayRunning(), false);
  replayStarted();
  try {
    assert.equal(await wrapped.respond('Hello TIA', ctx()), 'brain: Hello TIA'); await flush();
    assert.deepEqual([presented, consumed], [[], []], 'held while the gate says a replay runs');
  } finally { replayEnded(); }
  assert.equal(await wrapped.respond('Hello TIA', ctx()), 'Stretch your legs.', 'her name in the greeting: the notice is the answer'); await flush(); assert.deepEqual(consumed, ['n-1']);
});

/* ── S4: what is waiting ── */
proves({ ...C, id: 'v6888.s2.s4.waiting_is_not_said_or_opened_during_a_replay_and_is_back_after', sourceRef: 'delivery/waiting.ts waitingLabel, openWaiting (replayRunning)' }, () => {
  __resetWaitingForTests(); let opened = 0;
  const off = registerWaitingOpener(() => { opened++; return true; }); setWaitingLabel('2 jobs finished');
  try {
    assert.equal(waitingLabel(), '2 jobs finished'); assert.equal(openWaiting(), true); assert.equal(opened, 1, 'as before when no replay runs');
    replayStarted();
    try {
      assert.equal(waitingLabel(), null, 'nothing is said as waiting during a replay'); assert.equal(openWaiting(), false, 'and nothing opens');
      assert.equal(opened, 1, 'the opener was never called during the replay');
    } finally { replayEnded(); }
    assert.equal(waitingLabel(), '2 jobs finished', 'the label stood all along'); assert.equal(openWaiting(), true); assert.equal(opened, 2);
  } finally { off(); __resetWaitingForTests(); }
});

/* ── S5: the spoken style ── */
proves({ ...C, id: 'v6888.s2.s5.the_spoken_style_line_is_the_constant_and_says_what_to_do_when_several_things_are_asked', sourceRef: 'persona.ts TAI_PERSONA.spokenStyle, spokenStyleLine' }, () => {
  resetInstructionOverridesForTests();
  assert.equal(spokenStyleLine(), TAI_PERSONA.spokenStyle, 'no override: the line is the constant');
  assert.match(TAI_PERSONA.spokenStyle, /several things/, 'it covers Ty asking for several things'); assert.match(TAI_PERSONA.spokenStyle, /name each/);
  assert.ok(renderPersona('compact', { brain: BRAIN_MANIFESTS['apple-intelligence'] }).text.includes(TAI_PERSONA.spokenStyle), 'the compact rendering carries it');
  assert.ok(renderPersona('realtime-voice', { brain: BRAIN_MANIFESTS['grok-realtime'] }).text.includes(TAI_PERSONA.spokenStyle), 'so does the voice rendering');
});
proves({ ...C, id: 'v6888.s2.s5.an_owner_override_of_the_spoken_style_replaces_it', sourceRef: 'persona.ts part(spokenStyle) via the instruction registry override' }, () => {
  resetInstructionOverridesForTests();
  try {
    const mine = 'Talk in one calm sentence.';
    writeOverride(PERSONA_PARTS.spokenStyle, mine);
    assert.equal(spokenStyleLine(), mine);
    const compact = renderPersona('compact', { brain: BRAIN_MANIFESTS['apple-intelligence'] }).text;
    assert.ok(compact.includes(mine), 'his words are in the compact rendering'); assert.ok(!compact.includes(TAI_PERSONA.spokenStyle), 'and the built-in sentence is not');
  } finally { resetInstructionOverridesForTests(); }
  assert.equal(spokenStyleLine(), TAI_PERSONA.spokenStyle, 'reset: back to the constant');
});

finishEvidenceSuite('v6.8.8.8 s2 Gate S (page): a replay\'s turn records, ended session and test-run memories carry the mark; a reminder and what-is-waiting wait out a replay; the spoken-style line');
