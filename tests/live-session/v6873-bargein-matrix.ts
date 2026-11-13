// v6.8.7.3 D9 — barge-in stays tested, under both interruption settings. One deterministic matrix through the production
// path: the owner's setting (interruptionPolicy.ts) → createAppleSpeechAdapter → the launcher's guarded /tai/speech/*
// routes → the LocAI Voice twin (fixture-broker.mjs, the deterministic twin of VoiceTurnEngine in BargeIn.swift) →
// TaiSessionController → reducer. For each setting, `conversational` and `immediate`:
//   1. Ty speaks over a reply (addressed: "TAI, wait…") → TAI stops, and what Ty said is answered;
//   2. a short backchannel ("mm-hm") → conversational: TAI holds his next sentence and resumes, nothing lost;
//      immediate: TAI stops;
//   3. a redirect mid-reply ("no, actually tell me about…") → the reply stops and the new question is answered, in the
//      same session, with the heard part of the cut reply in its history;
//   4. "what you heard": the cut reply's heardText is exactly the words LocAI Voice reported started before the cut, a
//      word-for-word prefix of the reply, and nothing after the cut is reported heard.
// Also stated as rows (rules that already hold, so a change shows up here): a one-token backchannel ("mhm") is below the
// two-word rule and stops TAI under neither setting; under conversational, a redirect that neither names TAI nor starts
// with a correction word is an aside (TAI resumes; it is not served).
// Checkpoint A (owner's decisions on questions 4 and 5, and his Mac's levels): one word "stop" or "wait" stops TAI under
// both settings; and when the energy gate refuses (a quiet microphone), the recognizer's own words carry the
// interruption: a command, or four words that are not TAI's (which under conversational still only make him yield).
// $0, loopback only, no audio, no model. Acoustic timing on the owner's Mac is the `pickup-bargein` probe.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createAppleSpeechAdapter, launcherSpeechBridge, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { saveInterruptionPolicy, type LocalInterruptionPolicy } from '../../src/utils/tai/interruptionPolicy';
import type { TaiAssistantTurnV1, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-callsite', 'production-behavior'] as const };
const realFetch = globalThis.fetch;
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: 'yield-fast' } as Record<string, string>)[k] });
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
  if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setNativeTransportForTests(localFetch);

/** The production bridge, with a tap on what LocAI Voice reported (the ground truth for "what was heard"). */
type Raw = { type?: string; utteranceId?: string; heardText?: string; completed?: boolean };
const raw: Raw[] = [];
const base = launcherSpeechBridge(localFetch);
const bridge: SpeechBridge = { ...base, events: (onEvent, signal) => base.events(e => { raw.push(e as Raw); onEvent(e); }, signal) };
const simulate = (text: string, holdMs?: number, quiet = false) => base.post('/tai/speech/command', { cmd: 'simulate', text, ...(holdMs != null ? { holdMs } : {}), ...(quiet ? { quiet: true } : {}) });

const until = async (f: () => boolean, label: string, ms = 8000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 10)); } };
const settle = (ms: number) => new Promise(r => setTimeout(r, ms));
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const sentence = (n: number) => `Sentence ${n} of the long answer goes on for a little while longer.`;
const LONG = [1, 2, 3, 4].map(sentence).join(' ');

/** A brain that answers the first question at length and any later one about what it was asked. Records the history it got. */
function brain() {
  const histories: Array<readonly TaiTurnV1[]> = [];
  const responder: TaiResponder = { source: 'qwen-local', label: 'Qwen (test)', streaming: true, model: { requested: 'qwen', resolved: 'qwen' },
    async respond(text, ctx) {
      histories.push(ctx.history ?? []);
      const out = /tell me something long/i.test(text) ? LONG : `You asked: ${text}. Here is that answer.`;
      ctx.onText?.(out); return out;
    } };
  return { responder, histories };
}

async function session(policy: LocalInterruptionPolicy) {
  saveInterruptionPolicy(policy);
  const b = brain();
  const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, responder: b.responder, speechTimeoutMs: 8000 }) } });
  await c.start('qwen-local');
  await until(() => c.getSnapshot().interruptionPolicy === policy, `LocAI Voice confirmed ${policy}`);
  const said = c.say('Tell me something long.');
  const first = () => c.getSnapshot().turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1 | undefined;
  await until(() => first()?.delivery === 'playing' && words(first()!.heardText).length >= 3, 'TAI is speaking, a few words in');
  const cut = first()!.responseId;
  return { c, b, said, cut, reply: () => c.getSnapshot().turns.find(t => t.role === 'assistant' && t.responseId === cut) as TaiAssistantTurnV1 };
}
const kinds = (t: TaiAssistantTurnV1) => (t.interruptions ?? []).map(m => m.kind);
const userTurns = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'user').map(t => (t as { text: string }).text);
const assistants = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'assistant') as TaiAssistantTurnV1[];

/** LocAI Voice's own report of the words of this reply that started: per sentence, its last reported heard text. */
function reportedHeard(responseId: string): string[] {
  const last = new Map<string, string>();
  for (const e of raw) if ((e.type === 'ttsProgress' || e.type === 'ttsEnded') && String(e.utteranceId ?? '').startsWith(`${responseId}-s`)) last.set(String(e.utteranceId), String(e.heardText ?? ''));
  return [...last.keys()].sort((a, b) => Number(a.split('-s').pop()) - Number(b.split('-s').pop())).flatMap(k => words(last.get(k)!));
}
/** "What you heard" is right: exactly what LocAI Voice reported before the cut, a prefix of the reply, and not all of it. */
function heardIsExact(t: TaiAssistantTurnV1) {
  const heard = words(t.heardText), generated = words(t.generatedText), truth = reportedHeard(t.responseId);
  assert.equal(t.delivery, 'interrupted');
  assert.ok(heard.length >= 3, `some words were heard (${heard.length})`);
  assert.deepEqual(heard, truth, 'heardText is exactly the words LocAI Voice reported started');
  assert.deepEqual(heard, generated.slice(0, heard.length), 'a word-for-word prefix of the reply');
  assert.ok(heard.length < generated.length, 'nothing after the cut is reported heard');
  assert.equal(t.heardBasis, 'synthesizer-reported-range', 'labelled as LocAI Voice\'s report');
  assert.equal(typeof t.stopLatencyMs, 'number', 'voice → silence is measured');
}

for (const policy of ['conversational', 'immediate'] as const) {
  await provesAsync({ ...C, id: `v6873.d9.${policy}.speaking_over_tai_stops_him`, sourceRef: `interruptionPolicy=${policy} → adapter → /tai/speech → Voice twin addressed words (interruption-words.mjs) → bargeIn → controller interrupt → reducer` }, async () => {
    const s = await session(policy);
    await simulate('TAI wait a moment please');
    await until(() => s.reply().endedBy === 'barge-in', 'TAI stopped');
    await s.said.catch(() => undefined);
    assert.deepEqual(kinds(s.reply()).filter(k => k !== 'decision'), [], 'no pause first: an addressed interruption is immediate under both settings');
    heardIsExact(s.reply());
    await until(() => userTurns(s.c).includes('TAI wait a moment please'), 'what Ty said became his turn');
    await until(() => assistants(s.c).length === 2 && assistants(s.c)[1].delivery === 'heard', 'and was answered');
    await s.c.stop();
  });

  await provesAsync({ ...C, id: `v6873.d9.${policy}.backchannel_${policy === 'conversational' ? 'does_not_stop_him' : 'stops_him'}`, sourceRef: `interruptionPolicy=${policy} → Voice twin: "mm-hm" is two words (words() in VoiceModule.swift) → ${policy === 'conversational' ? 'yield → resumed' : 'bargeIn'}` }, async () => {
    const s = await session(policy);
    await simulate('mm-hm', 200);
    if (policy === 'conversational') {
      await until(() => kinds(s.reply()).includes('resumed'), 'TAI held a sentence, then resumed');
      await s.said;
      await until(() => s.reply().delivery === 'heard', 'the whole reply was heard');
      assert.deepEqual(kinds(s.reply()), ['candidate', 'soft-pause', 'resumed']);
      assert.equal(s.reply().endedBy, undefined, 'never stopped');
      assert.deepEqual(words(s.reply().heardText), words(LONG), 'every word heard, once, in order: nothing lost or repeated');
      assert.deepEqual(userTurns(s.c), ['Tell me something long.'], 'the backchannel never became something Ty said');
    } else {
      await until(() => s.reply().endedBy === 'barge-in', 'TAI stopped');
      await s.said.catch(() => undefined);
      assert.deepEqual(kinds(s.reply()).filter(k => k !== 'decision'), [], 'no pause first');
      heardIsExact(s.reply());
    }
    await until(() => !s.c.getSnapshot().activeResponseId, 'idle', 15000);
    await s.c.stop();
  });

  await provesAsync({ ...C, id: `v6873.d9.${policy}.redirect_is_followed_with_the_heard_part_in_history`, sourceRef: `interruptionPolicy=${policy} → correction word "no" (interruption-words.mjs) → bargeIn → final → new turn → responder history (heard part only)` }, async () => {
    const s = await session(policy);
    const sessionId = s.c.getSnapshot().sessionId;
    const redirect = 'no actually tell me about the weather instead';
    await simulate(redirect);
    await until(() => s.reply().endedBy === 'barge-in', 'the reply stopped');
    await s.said.catch(() => undefined);
    heardIsExact(s.reply());
    await until(() => assistants(s.c).length === 2 && assistants(s.c)[1].delivery === 'heard', 'the new question was answered');
    const next = assistants(s.c)[1];
    assert.match(next.generatedText, /You asked: no actually tell me about the weather instead/, 'the redirect is what was answered');
    assert.deepEqual(userTurns(s.c), ['Tell me something long.', redirect]);
    assert.equal(s.c.getSnapshot().sessionId, sessionId, 'same session');
    const history = s.b.histories.at(-1)!;
    const before = history.find(t => t.role === 'assistant' && (t as TaiAssistantTurnV1).responseId === s.cut) as TaiAssistantTurnV1;
    assert.ok(before, 'the cut reply is in the redirect\'s history');
    assert.equal(before.delivery, 'interrupted');
    assert.deepEqual(words(before.heardText), reportedHeard(s.cut), 'the history carries what was heard, as reported');
    await until(() => !s.c.getSnapshot().activeResponseId, 'idle', 15000);
    await s.c.stop();
  });

  await provesAsync({ ...C, id: `v6873.d9.${policy}.one_token_backchannel_is_below_the_two_word_rule`, sourceRef: `interruptionPolicy=${policy} → Voice twin: "mhm" is one word → too-few-words → turn dropped (VoiceTurnEngine.closeTurn)` }, async () => {
    const s = await session(policy);
    await simulate('mhm');
    await s.said;
    await until(() => s.reply().delivery === 'heard', 'the whole reply was heard');
    assert.equal(s.reply().endedBy, undefined);
    assert.deepEqual(words(s.reply().heardText), words(LONG));
    assert.deepEqual(userTurns(s.c), ['Tell me something long.'], 'not a turn');
    await settle(100);
    await s.c.stop();
  });
}

for (const policy of ['conversational', 'immediate'] as const) {
  for (const word of ['stop', 'wait'] as const) {
    await provesAsync({ ...C, id: `v6873.a.${policy}.one_word_${word}_stops_him`, sourceRef: `interruptionPolicy=${policy} → Voice twin: recognitionLed('${word}') = command (interruption-words.mjs COMMAND_SINGLE) → bargeIn` }, async () => {
      const s = await session(policy);
      await simulate(word);
      await until(() => s.reply().endedBy === 'barge-in', 'TAI stopped');
      await s.said.catch(() => undefined);
      heardIsExact(s.reply());
      await until(() => !s.c.getSnapshot().activeResponseId, 'idle', 15000);
      await s.c.stop();
    });
  }
  await provesAsync({ ...C, id: `v6873.a.${policy}.quiet_command_stops_him_without_energy`, sourceRef: `interruptionPolicy=${policy} → Voice twin {quiet}: energy gate refuses → recognitionLed('wait what about drums') = command → bargeIn → turn served` }, async () => {
    const s = await session(policy);
    await simulate('wait what about drums', undefined, true);
    await until(() => s.reply().endedBy === 'barge-in', 'TAI stopped');
    await s.said.catch(() => undefined);
    heardIsExact(s.reply());
    await until(() => userTurns(s.c).includes('wait what about drums'), 'what Ty said became his turn');
    await until(() => assistants(s.c).length === 2 && assistants(s.c)[1].delivery === 'heard', 'and was answered');
    await s.c.stop();
  });
  await provesAsync({ ...C, id: `v6873.a.${policy}.quiet_short_aside_is_still_refused`, sourceRef: `interruptionPolicy=${policy} → Voice twin {quiet}: "uh huh" is neither a command nor four words → energy-not-qualified → held, dropped` }, async () => {
    const s = await session(policy);
    await simulate('uh huh', undefined, true);
    await s.said;
    await until(() => s.reply().delivery === 'heard', 'the whole reply was heard');
    assert.equal(s.reply().endedBy, undefined);
    assert.deepEqual(userTurns(s.c), ['Tell me something long.'], 'not a turn');
    await s.c.stop();
  });
}
await provesAsync({ ...C, id: 'v6873.a.immediate.quiet_ordinary_speech_stops_him', sourceRef: 'interruptionPolicy=immediate → Voice twin {quiet}: four words that are not TAI\'s → recognitionLed = speech → bargeIn → served' }, async () => {
  const s = await session('immediate');
  await simulate('tell me about the weather instead', undefined, true);
  await until(() => s.reply().endedBy === 'barge-in', 'TAI stopped');
  await s.said.catch(() => undefined);
  await until(() => userTurns(s.c).includes('tell me about the weather instead'), 'served');
  await until(() => assistants(s.c).length === 2 && assistants(s.c)[1].delivery === 'heard', 'answered');
  await s.c.stop();
});
await provesAsync({ ...C, id: 'v6873.a.conversational.quiet_ordinary_speech_makes_him_yield', sourceRef: 'interruptionPolicy=conversational → Voice twin {quiet}: recognitionLed = speech, not addressed → yield → resumed' }, async () => {
  const s = await session('conversational');
  await simulate('tell me about the weather instead', 200, true);
  await until(() => kinds(s.reply()).includes('resumed'), 'TAI held a sentence, then resumed');
  await s.said;
  await until(() => s.reply().delivery === 'heard', 'the whole reply was heard');
  assert.deepEqual(userTurns(s.c), ['Tell me something long.']);
  await s.c.stop();
});

await provesAsync({ ...C, id: 'v6873.d9.conversational.unaddressed_redirect_is_an_aside', sourceRef: 'interruptionPolicy=conversational → Voice twin: no name, no correction word → yield → resumed; not served' }, async () => {
  const s = await session('conversational');
  await simulate('tell me about the weather instead', 200);
  await until(() => kinds(s.reply()).includes('resumed'), 'TAI resumed');
  await s.said;
  await until(() => s.reply().delivery === 'heard', 'the whole reply was heard');
  assert.deepEqual(userTurns(s.c), ['Tell me something long.'], 'stated limit: an unaddressed redirect is treated as an aside under conversational');
  await s.c.stop();
});

saveInterruptionPolicy('conversational');
setNativeTransportForTests(null);
await services.tai?.native.shutdown();
services.shutdown();
await new Promise<void>(r => server.close(() => r()));
finishEvidenceSuite('v6.8.7.3 D9 — barge-in matrix under both interruption settings (LocAI Voice twin; acoustic timing is the pickup-bargein probe)');
