// v6.8.8.6 session 4B, Gate L — the hold line speaks to him ("you"), never about him ("I am waiting for him."), and is said only
// when LocAI Voice settled the turn and Smart Turn did not score its close as unfinished. Real modules: holdLine.ts
// (refersToHimInThirdPerson, sayHold with a scripted writer, holdPrompt, HOLD_INSTRUCTIONS), appleSpeechAdapter.ts
// (smartCloseUnfinished, and createAppleSpeechAdapter against a scripted LocAI Voice whose `final` events carry smartTurn).
// Every time is a scripted offset; nothing reads today's date. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { refersToHimInThirdPerson, sayHold, holdPrompt, HOLD_INSTRUCTIONS } from '../../src/utils/tai/floor/holdLine';
import { PERSONA_RECORD } from '../../src/utils/tai/personaRecord';
import { createAppleSpeechAdapter, smartCloseUnfinished, SMART_TURN_COMPLETE, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { resetVoiceReadinessForTests } from '../../src/utils/tai/voiceReadiness';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realSetTimeout = globalThis.setTimeout;
const sleep = (ms: number) => new Promise<void>(r => realSetTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 4000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };

/* ── refersToHimInThirdPerson: a rule on the text ── */
proves({ ...C, id: 'v6886.s4b.l_third_person_rule_catches_pronouns_and_his_name', sourceRef: 'floor/holdLine.ts refersToHimInThirdPerson' }, () => {
  const name = PERSONA_RECORD.boss.name;
  for (const line of ['I am waiting for him.', "I'm waiting on him.", 'Waiting for his words.', 'Letting him think.', 'He is thinking.', "He's still talking.", "He'll be a second.", 'Let himself finish.', 'HE IS HERE.', `Waiting for ${name}.`, `${name.toLowerCase()} is thinking.`, `I’m waiting for him.`, 'Okay, waiting for him to finish.'])
    assert.equal(refersToHimInThirdPerson(line), true, line);
  for (const line of ["I'm waiting for you.", 'I am waiting.', 'Take your time.', 'Go ahead, I am here.', 'Waiting on you.', 'Sure, I will wait.', 'Whenever you are ready.', 'Hear you, take your time.', "I'm right here with you.", 'Theme, then them: here.', 'The hem is fine.', 'Take your time, I am listening to you.'])
    assert.equal(refersToHimInThirdPerson(line), false, line);
  assert.equal(refersToHimInThirdPerson(''), false);
});

/* ── sayHold ── */
const mkCtx = (extra: Record<string, unknown> = {}) => {
  const said: string[] = [], routes: Array<Record<string, any>> = [];
  const context = { turnIndex: 1, onText: (t: string) => said.push(t), onRoute: (r: Record<string, any>) => routes.push(r), ...extra } as unknown as TaiResponderContext;
  return { context, said, routes };
};
await provesAsync({ ...C, id: 'v6886.s4b.l_say_hold_third_person_is_silent_second_person_is_said', sourceRef: 'floor/holdLine.ts sayHold third-person' }, async () => {
  // A line about him: silent, nothing said, no route host, and the outcome says why.
  const a = mkCtx();
  assert.deepEqual(await sayHold(a.context, 'hang on', { write: async () => 'I am waiting for him.' }), { line: '', outcome: 'third-person' });
  assert.deepEqual(a.said, [], 'onText was not called'); assert.deepEqual(a.routes, [], 'no route host was marked: nothing was spoken');
  const a2 = mkCtx(); assert.equal((await sayHold(a2.context, 'hang on', { write: async () => `Waiting for ${PERSONA_RECORD.boss.name}.` })).outcome, 'third-person'); assert.deepEqual(a2.said, []);
  // A line to him: said, as before.
  const b = mkCtx(); let wrote = '';
  assert.deepEqual(await sayHold(b.context, 'hang on', { write: async (s) => { wrote = s; return "I'm waiting for you."; } }), { line: "I'm waiting for you.", outcome: 'said' });
  assert.equal(wrote, 'hang on'); assert.deepEqual(b.said, ["I'm waiting for you."]);
  assert.deepEqual(b.routes, [{ host: { kind: 'status', leadChars: "I'm waiting for you.".length }, holdLine: 'said' }]);
  // The third-person rule never turns a not-written line into anything else.
  const n = mkCtx(); assert.equal((await sayHold(n.context, 'hang on', { write: async () => null })).outcome, 'not-written');
});
await provesAsync({ ...C, id: 'v6886.s4b.l_say_hold_close_unfinished_is_silent_before_writing', sourceRef: 'floor/holdLine.ts sayHold closeUnfinished' }, async () => {
  let asked = 0; const write = async () => { asked++; return 'I am here.'; };
  const a = mkCtx({ closeUnfinished: true });
  assert.deepEqual(await sayHold(a.context, 'hang on', { write }), { line: '', outcome: 'close-unfinished' });
  assert.equal(asked, 0, 'the writer is never called'); assert.deepEqual(a.said, []); assert.deepEqual(a.routes, []);
  // closeUnfinished false or absent: written and said.
  for (const extra of [{ closeUnfinished: false }, {}]) { const b = mkCtx(extra); assert.equal((await sayHold(b.context, 'hang on', { write })).outcome, 'said'); assert.deepEqual(b.said, ['I am here.']); }
  assert.equal(asked, 2);
  // An unsettled turn is 'unsettled' (settled comes first), also when Smart Turn scored it unfinished; both are silent and ask no writer.
  const c = mkCtx({ turnSettled: false }); assert.deepEqual(await sayHold(c.context, 'wait', { write }), { line: '', outcome: 'unsettled' });
  const d = mkCtx({ turnSettled: false, closeUnfinished: true }); assert.equal((await sayHold(d.context, 'wait', { write })).outcome, 'unsettled');
  // A settled turn Smart Turn scored finished is written.
  const e = mkCtx({ turnSettled: true }); assert.equal((await sayHold(e.context, 'wait', { write })).outcome, 'said');
  assert.equal(asked, 3, 'only the written ones asked the writer');
  // An already-resumed hold or no voice is silent without asking, whatever Smart Turn said.
  assert.equal((await sayHold(mkCtx({ resumedHold: true, closeUnfinished: true }).context, 'wait', { write })).outcome, 'already-said');
  assert.equal((await sayHold(mkCtx({ onText: undefined, closeUnfinished: true }).context, 'wait', { write })).outcome, 'no-voice');
  assert.equal(asked, 3);
});

/* ── the prompt and instructions speak to him ── */
proves({ ...C, id: 'v6886.s4b.l_the_hold_prompt_and_instructions_never_refer_to_the_speaker_in_the_third_person', sourceRef: 'floor/holdLine.ts holdPrompt, HOLD_INSTRUCTIONS' }, () => {
  for (const said of ['hang on, let me think', 'wait', 'hold on a second, I am not done yet']) {
    const p = holdPrompt(said);
    // The quoted words are his own; the rule is on the text around them.
    const around = p.replace(/"[^"]*"/, '""');
    assert.equal(refersToHimInThirdPerson(around), false, `OLD: "say that you are waiting for him": ${around}`);
    assert.ok(p.includes(said), 'his words are in the prompt');
  }
  assert.equal(refersToHimInThirdPerson(HOLD_INSTRUCTIONS), false, HOLD_INSTRUCTIONS);
  assert.doesNotMatch(holdPrompt('wait'), new RegExp(`\\b${PERSONA_RECORD.boss.name}\\b`), 'his name is not in the prompt');
  assert.doesNotMatch(HOLD_INSTRUCTIONS, new RegExp(`\\b${PERSONA_RECORD.boss.name}\\b`));
  assert.match(holdPrompt('wait'), /\byou\b/i, 'it speaks to her as you'); assert.match(holdPrompt('wait'), /\bthem\b|\byou\b/i);
  assert.match(HOLD_INSTRUCTIONS, new RegExp(PERSONA_RECORD.spokenName));
});

/* ── smartCloseUnfinished ── */
proves({ ...C, id: 'v6886.s4b.l_smart_close_unfinished_reads_only_a_scored_close', sourceRef: 'appleSpeechAdapter.ts smartCloseUnfinished, SMART_TURN_COMPLETE' }, () => {
  assert.equal(SMART_TURN_COMPLETE, 0.5);
  assert.equal(smartCloseUnfinished({ scored: true, score: 0.2 }), true);
  assert.equal(smartCloseUnfinished({ scored: true, score: 0.7 }), false);
  assert.equal(smartCloseUnfinished({ scored: true, score: 0.5 }), false, 'at the threshold it is complete');
  assert.equal(smartCloseUnfinished({ scored: true, score: 0.4999 }), true);
  assert.equal(smartCloseUnfinished({ scored: true, score: 0 }), true); assert.equal(smartCloseUnfinished({ scored: true, score: 1 }), false);
  assert.equal(smartCloseUnfinished({ scored: true, score: 0.2, extra: 'x' }), true, 'other fields are ignored');
  for (const v of [{ scored: false, score: 0.2 }, { scored: false }, { score: 0.2 }, { scored: 'true', score: 0.2 }, { scored: 1, score: 0.2 }, { scored: true }, { scored: true, score: '0.2' }, { scored: true, score: null }, { scored: true, score: NaN }, { scored: true, score: Infinity }, {}, null, undefined, 'off', 0.2, 7, true, [], ['scored']])
    assert.equal(smartCloseUnfinished(v), null, JSON.stringify(v) ?? String(v));
});

/* ── the adapter: a `final` event's smartTurn reaches the responder's context ── */
let push: (e: HelperEvent) => void = () => {};
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      if (b.cmd === 'hello') realSetTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true, turnBoundary: 1 }), 1);
      if (b.cmd === 'start') realSetTimeout(() => push({ type: 'micStarted' }), 1);
      if (b.cmd === 'speak' || b.cmd === 'ackSpeak') { const id = String(b.utteranceId); realSetTimeout(() => push({ type: 'ttsStarted', utteranceId: id }), 1); realSetTimeout(() => push({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: String(b.text), heardMs: 5 }), 30); }
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
const ctxs: TaiResponderContext[] = [];
const responder: TaiResponder = { source: 'fixture', label: 'scripted', streaming: true, async respond(_text, ctx) { ctxs.push(ctx); ctx.onText?.('Okay.'); return 'Okay.'; } };
const timing = { closedOn: 'final' as const, partialTurnDelayMs: 2200, finalTurnDelayMs: 1400, appliedRevision: 1, pending: false };
const finalWith = (id: string, text: string, smartTurn?: unknown): HelperEvent => ({ type: 'final', turnId: id, text, provisional: false, timing, ...(smartTurn !== undefined ? { smartTurn } : {}) } as HelperEvent);
async function oneTurn(smartTurn?: unknown): Promise<TaiResponderContext> {
  ctxs.length = 0; resetVoiceReadinessForTests();
  const c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder, now: () => Date.now(), speechTimeoutMs: 3000 }) }, observe: () => {} } as never);
  await c.start('apple-local'); await sleep(10);
  push({ type: 'partial', turnId: 'apple-u1', text: 'hang on let me think' }); push(finalWith('apple-u1', 'hang on let me think', smartTurn));
  await until(() => ctxs.length >= 1, 'the responder was asked');
  await c.stop();
  return ctxs[0]!;
}
await provesAsync({ ...C, id: 'v6886.s4b.l_a_final_smart_turn_unfinished_reaches_the_responder_context', sourceRef: 'appleSpeechAdapter.ts onFinal closeUnfinished → factsOf → responder.respond' }, async () => {
  const low = await oneTurn({ scored: true, score: 0.2 });
  assert.equal(low.closeUnfinished, true, 'score 0.2: Smart Turn held the close for more speech; the context says so');
  assert.equal(low.turnSettled, true, 'and LocAI Voice settled it: the two facts are separate');
  const high = await oneTurn({ scored: true, score: 0.8 });
  assert.notEqual(high.closeUnfinished, true, 'score 0.8: no closeUnfinished'); assert.equal(high.turnSettled, true);
  for (const st of [undefined, { scored: false }, { scored: true, score: 'x' }, 'off']) assert.notEqual((await oneTurn(st)).closeUnfinished, true, JSON.stringify(st) ?? 'no smartTurn');
});

finishEvidenceSuite('v6.8.8.6 session 4B Gate L — the hold line speaks to him, not about him, and waits for a finished close');
