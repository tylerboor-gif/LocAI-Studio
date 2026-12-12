// v6.8.8.4 Gate B (page half), TIA tells the truth about herself: B1 memory does not learn from speech the voice layer was
// unsure of (the observer passes each turn's `unsure` to the Mac noticer and does not learn it live); B3 the brain label
// (Turns and the session export name no brain when no seat is recorded, never a default); B7 the decision's `factsMs`
// reaches the turn record. Real modules; the noticer, the launcher and the models are stand-ins. The sentences are neutral
// (house rule 1). $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createMemoryObserver, unsureOf, SPOKEN_TURN_SETTLE_MS } from '../../src/utils/tai/memory/observer';
import { brainOfTurn } from '../../src/utils/tai/conversationBrains';
import { whoLabel } from '../../src/components/insights/turnsView';
import { createSessionEvidence, evidenceMarkdown, projectEvidence } from '../../src/utils/tai/sessionEvidence';
import { createTurnRecorder } from '../../src/utils/tai/telemetry/turnRecorder';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionMode, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiTurnRecord } from '../../src/utils/tai/telemetry/types';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6884.gate_b' as never, evidence: 'production-behavior' as const };

/* ── B1: the observer ── */
const userTurn = (id: string, text: string, unsure?: string) => ({ id, role: 'user', text, status: 'final', source: 'apple-transcribed', ...(unsure ? { transcriptionReceipt: { voiceTiming: { unsure } } } : {}) });
const replyTurn = (id: string, text: string) => ({ id, role: 'assistant', generatedText: text, heardText: text, delivery: 'completed', status: 'final', text: '' });
const sessionOf = (turns: unknown[]) => ({ sessionId: 'sess-b1', mode: 'qwen-apple', startedAt: 1, state: 'listening', turns }) as unknown as TaiSessionV1;

proves({ ...C, id: 'v6884.b1.unsureOf_reads_the_turns_own_voice_timing_and_only_for_a_user_turn', sourceRef: 'memory/observer.ts unsureOf' }, () => {
  for (const why of ['held-during-playback', 'suppressed-words', 'overlapping-audio', 'closed-while-voiced']) assert.equal(unsureOf(userTurn('u', 'Hello there everyone', why) as never), why);
  assert.equal(unsureOf(userTurn('u', 'Hello there everyone') as never), null, 'no receipt: not unsure');
  assert.equal(unsureOf({ id: 'u', role: 'user', text: 'x', transcriptionReceipt: { voiceTiming: {} } } as never), null, 'no field: not unsure');
  assert.equal(unsureOf({ ...replyTurn('a', 'Hello there'), transcriptionReceipt: { voiceTiming: { unsure: 'suppressed-words' } } } as never), null, 'her own turn is never unsure');
});

await provesAsync({ ...C, id: 'v6884.b1.the_ended_session_carries_unsure_on_that_turn_only', sourceRef: 'memory/observer.ts endedTurns → memorySessionEnded (the Mac noticer screens on it: scripts/tai-store/noticer.mjs screenTurns)' }, async () => {
  const ended: Array<{ turns: Array<Record<string, unknown>> }> = [];
  const obs = createMemoryObserver({ learn: async () => null, used: (async () => []) as never, ended: (async (s: never) => { ended.push(s); return { queued: 1 }; }) as never, active: (async () => ({})) as never, handover: async () => null });
  const s = sessionOf([userTurn('u1', 'The studio opens early on Fridays'), replyTurn('a1', 'Noted.'), userTurn('u2', 'The kettle is on the left shelf', 'overlapping-audio'), userTurn('u3', 'The desk lamp is by the window', 'held-during-playback')]);
  obs.observe({ type: 'session.stopped', at: 3, epoch: 1 } as never, s);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(ended.length, 1);
  const by = Object.fromEntries(ended[0]!.turns.map(t => [t.id as string, t]));
  assert.equal(by.u2!.unsure, 'overlapping-audio'); assert.equal(by.u3!.unsure, 'held-during-playback');
  assert.ok(!('unsure' in by.u1!) && !('unsure' in by.a1!), 'a sure turn and her reply carry no unsure key');
  assert.ok(!JSON.stringify(ended).includes('transcriptionReceipt'), 'only the reason is sent, never the receipt');
});

await provesAsync({ ...C, id: 'v6884.b1.a_spoken_turn_the_voice_layer_was_unsure_of_is_not_learned_from_live', sourceRef: 'memory/observer.ts observe(user.final) settle then unsure check' }, async () => {
  const learned: string[] = [];
  const realSetTimeout = globalThis.setTimeout;
  // the settle window shortened (as the Gate A tests shorten theirs): a timer of that length runs at once
  (globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => realSetTimeout(f, ms === SPOKEN_TURN_SETTLE_MS ? 5 : ms, ...a)) as typeof setTimeout;
  try {
    const obs = createMemoryObserver({ learn: async (_id, text) => { learned.push(text); return null; }, used: (async () => []) as never, ended: (async () => ({ queued: 1 })) as never, active: (async () => ({})) as never, handover: async () => null });
    const s = sessionOf([userTurn('u1', 'The studio opens early on Fridays'), userTurn('u2', 'The kettle is on the left shelf', 'suppressed-words')]);
    obs.observe({ type: 'user.final', at: 1, epoch: 1, turnId: 'u1', text: 'The studio opens early on Fridays', source: 'apple-transcribed' } as never, s);
    obs.observe({ type: 'user.final', at: 2, epoch: 1, turnId: 'u2', text: 'The kettle is on the left shelf', source: 'apple-transcribed' } as never, s);
    await new Promise(r => realSetTimeout(r, 60));
  } finally { (globalThis as { setTimeout: unknown }).setTimeout = realSetTimeout; }
  assert.deepEqual(learned, ['The studio opens early on Fridays'], 'only the sure turn is learned from');
});

/* ── B3: the brain label ── */
const rec = (o: Record<string, unknown>) => ({ turnId: 't1', sessionId: 's1', mode: 'qwen-apple', at: 1, answeredBy: 'qwen', route: null, outcome: { cancelledByBargeIn: false, endedBy: null, delivery: 'heard' }, ...o }) as unknown as TaiTurnRecord;

proves({ ...C, id: 'v6884.b3.turns_names_no_brain_when_no_seat_is_recorded', sourceRef: 'insights/turnsView.ts whoLabel' }, () => {
  assert.equal(whoLabel(rec({ route: { deepBrain: 'pcc' } })), 'Private cloud');
  assert.equal(whoLabel(rec({ answeredBy: 'apple-then-qwen', route: { deepBrain: 'pcc' } })), 'Apple then private cloud');
  assert.equal(whoLabel(rec({ route: { deepBrain: 'apple' } })), 'Apple on device (deep seat)');
  assert.equal(whoLabel(rec({ route: { deepBrain: 'qwen' } })), 'Qwen', 'a recorded Qwen seat is Qwen');
  assert.equal(whoLabel(rec({ route: {} })), 'Deep brain (not recorded)', 'the hybrid\'s deep turn that ended before its seat reported');
  assert.equal(whoLabel(rec({ route: null })), 'Deep brain (not recorded)');
  assert.equal(whoLabel(rec({ answeredBy: 'apple-then-qwen', route: {} })), 'Apple, then the deep brain (not recorded)');
  assert.doesNotMatch(whoLabel(rec({ route: {} })), /Qwen|Private cloud/, 'neither brain is guessed');
  // a Qwen-only session has one possible brain; Apple's own answers and rules are unchanged
  assert.equal(whoLabel(rec({ mode: 'qwen-local', route: {} })), 'Qwen'); assert.equal(whoLabel(rec({ mode: 'qwen-text', route: null })), 'Qwen');
  assert.equal(whoLabel(rec({ answeredBy: 'apple' })), 'Apple'); assert.equal(whoLabel(rec({ answeredBy: 'none' })), 'Rules only');
});

proves({ ...C, id: 'v6888.s7b.f7.turns_and_the_export_say_who_read_a_turn_and_who_did_it', sourceRef: 'turnsView.ts whoLabel, conversationBrains.ts whoReadLabel/brainOfTurn, sessionEvidence.ts turnRefs' }, () => {
  const none = (route: Record<string, unknown> | null) => rec({ answeredBy: 'none', route });
  const cases: Array<[string, TaiTurnRecord, string | null]> = [
    ['private cloud', none({ deepBrain: 'pcc', macCommand: { by: 'deep-brain' } }), 'Private cloud read it; LocAI did it'],
    ['Cloud Pro', none({ deepBrain: 'cloud-pro' }), 'Cloud Pro read it; LocAI did it'],
    ['the paid model by name', none({ deepBrain: 'paid', paidModel: 'Example Paid Model 1' }), 'Example Paid Model 1 read it; LocAI did it'],
    ['on-device read', none({ macCommand: { by: 'command-read' } }), 'Apple on device read it; LocAI did it'],
    ['deep brain, none recorded', none({ macCommand: { by: 'deep-brain' } }), 'The deep brain read it; LocAI did it'],
  ];
  for (const [name, r, want] of cases) {
    assert.equal(whoLabel(r), want, `whoLabel: ${name}`);
    assert.equal(brainOfTurn({ role: 'assistant', source: r.mode, route: { ...(r.route as object), answeredBy: 'none' } }), want, `brainOfTurn: ${name}`);
  }
  assert.equal(whoLabel(none({})), 'Rules only'); assert.equal(whoLabel(none(null)), 'Rules only', 'a plain rules turn stays Rules only');
  assert.equal(brainOfTurn({ role: 'assistant', route: { answeredBy: 'none' } }), null); assert.equal(brainOfTurn({ role: 'assistant', route: { answeredBy: 'none', macCommand: { by: 'rules' } } }), null);
  assert.equal(whoLabel(rec({ answeredBy: 'qwen', route: { deepBrain: 'cloud-pro' } })), 'Cloud Pro', 'a Cloud Pro answer is not Qwen');
  assert.equal(whoLabel(rec({ answeredBy: 'qwen', route: { deepBrain: 'paid', paidModel: 'Example Paid Model 1' } })), 'Example Paid Model 1');
  assert.equal(whoLabel(rec({ answeredBy: 'apple-then-qwen', route: { deepBrain: 'pcc' } })), 'Apple then private cloud', 'pcc wording kept');
  // the session's evidence passes the whole route
  const s = newTaiSession({ sessionId: 's1', mode: 'qwen-apple', at: 0 });
  const records = [...cases.map(([n, r]) => ({ ...r, turnId: `x-${n}` })), rec({ turnId: 'x-plain', answeredBy: 'none', route: null }), rec({ turnId: 'x-cp', answeredBy: 'qwen', route: { deepBrain: 'cloud-pro' } })];
  const refs = Object.fromEntries(createSessionEvidence({ telemetryRecords: () => records }).snapshot(s).telemetry.turnRefs.map(r => [r.turnId, r.brain]));
  for (const [n, , want] of cases) assert.equal(refs[`x-${n}`], want, `turnRefs: ${n}`);
  assert.equal(refs['x-plain'], 'Rules only'); assert.equal(refs['x-cp'], 'Cloud Pro');
});

proves({ ...C, id: 'v6884.b3.the_session_export_prints_the_same_label_not_the_legacy_enum', sourceRef: 'sessionEvidence.ts telemetry.turnRefs (brainOfTurn) and evidenceMarkdown' }, () => {
  const s = newTaiSession({ sessionId: 's1', mode: 'qwen-apple', at: 0 });
  const records = [rec({ turnId: 'r-pcc', route: { deepBrain: 'pcc' } }), rec({ turnId: 'r-none', route: {} }), rec({ turnId: 'r-apple', answeredBy: 'apple' }), rec({ turnId: 'r-rules', answeredBy: 'none' }), rec({ turnId: 'r-qwen', mode: 'qwen-local', route: null }), rec({ turnId: 'r-other', sessionId: 'other' })];
  const ev = createSessionEvidence({ telemetryRecords: () => records }).snapshot(s);
  const refs = Object.fromEntries(ev.telemetry.turnRefs.map(r => [r.turnId, r]));
  assert.equal(refs['r-other'], undefined, 'another session\'s record is not joined');
  assert.deepEqual([refs['r-pcc']!.brain, refs['r-none']!.brain, refs['r-apple']!.brain, refs['r-rules']!.brain], ['Private cloud', null, 'Apple on device', 'Rules only']);
  assert.equal(refs['r-none']!.answeredBy, 'qwen', 'the stored value stays beside the label');
  assert.equal(refs['r-qwen']!.brain, 'Qwen', 'a Qwen-only session has one possible brain');
  const md = evidenceMarkdown(projectEvidence(ev)).join('\n');
  assert.match(md, /r-pcc \(Private cloud\)/); assert.match(md, /r-apple \(Apple on device\)/); assert.match(md, /r-rules \(Rules only\)/);
  assert.match(md, /r-none(?! \()/, 'no seat recorded: no brain in brackets'); assert.doesNotMatch(md, /r-pcc \(qwen\)|r-none \(qwen\)/, 'the legacy enum is not printed for a labelled turn');
  // an export made before the label existed still prints what it has
  const old = JSON.parse(JSON.stringify(ev)); for (const r of old.telemetry.turnRefs) delete r.brain;
  assert.match(evidenceMarkdown(projectEvidence(old)).join('\n'), /r-none \(qwen\)/, 'a legacy export keeps its answeredBy');
});

/* ── B7: the decision's factsMs reaches the turn record ── */
proves({ ...C, id: 'v6884.b7.the_turn_record_route_carries_factsMs_and_decideMs', sourceRef: 'turnRecorder.ts route copy ← response.route (hybridBrain route fields)' }, () => {
  const records: TaiTurnRecord[] = []; let t = 1000;
  const recorder = createTurnRecorder({ queue: r => { const i = records.findIndex(x => x.turnId === r.turnId); if (i >= 0) records[i] = r; else records.push(r); }, fingerprintId: () => 'fp', now: () => t });
  let s = newTaiSession({ sessionId: 's-facts', mode: 'qwen-apple' as TaiSessionMode, at: 0 });
  for (const e of [{ type: 'session.connected' }, { type: 'user.final', turnId: 'u1', text: 'what is two plus two', source: 'apple-transcribed' }, { type: 'response.started', responseId: 'r1', source: 'qwen-apple' },
    { type: 'response.route', responseId: 'r1', route: { answeredBy: 'apple', tier: 'apple-model', intent: 'math', routeMs: 90, decideMs: 61, factsMs: 47 } }, { type: 'response.generated', responseId: 'r1', text: 'Four.', cumulative: false }, { type: 'response.completed', responseId: 'r1', audible: true }, { type: 'playback.started', responseId: 'r1' }, { type: 'playback.ended', responseId: 'r1', heardText: 'Four.', heardMs: 300, completed: true }]) {
    t += 10; const ev = { epoch: s.epoch, at: t, ...e } as TaiSessionEvent; s = reduceTaiSession(s, ev); recorder.observe(ev, s);
  }
  const r = records.find(x => x.turnId === 'r1')!;
  assert.deepEqual([r.route!.routeMs, (r.route as Record<string, unknown>).decideMs, (r.route as Record<string, unknown>).factsMs], [90, 61, 47]);
});

finishEvidenceSuite('v6.8.8.4 Gate B (page): the observer passes and honours `unsure`; the brain label names no brain when no seat is recorded; factsMs reaches the turn record');
