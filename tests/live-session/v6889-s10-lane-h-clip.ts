// v6.8.8.9 session 10, Z7 — the clip Gemma hears starts before his first word. $0: no Mac, no microphone, no model.
// Cause (GATE_S9 Lane H, read in code): the page asked LocAI Voice for his words' span (last word's end less first word's
// start); Voice keeps the clip at the turn's close and hands over that length plus half a second counted back from its END
// (VoiceModule.swift `turnClip`), so the silence that closes his turn pushed the cut past his first word.
// Proves, with the real adapter against a scripted LocAI Voice (made-up turns):
//   1 a turn whose words end well before its close (a long trailing silence): the length asked runs from his first word's
//     start to the turn's close on Voice's audio clock (the final's own stamp, put on the audio clock from micStarted, or
//     Voice's `micAudioMs` when it sends one), so Voice's own cut (asked + 500 ms, back from the close; Swift and the stand-in
//     Voice read here as text) starts half a second before his first word. The old ask (the words' span) is shown to cut
//     past it on the same turn;
//   2 a turn with no word stamps sends no clip length, as before; a turn whose close is not on the clock (no micStarted, or
//     the input reopened) asks the words' span, as before;
//   3 hear-me asks by the same rule (turnClipMs against clipSpanMs) and reports the clip's length against the turn's.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createAppleSpeechAdapter, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { clipSpanMs, heardDecision, noteTurnHeard, noteWordsConfidence, resetHeardForTests } from '../../src/utils/tai/heard';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { turnClipMs, closeOnAudioClock, hearMetrics, HEAR_SENTENCES } from '../../scripts/probe/probes/hear-me.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

/* LocAI Voice's cut, as VoiceModule.swift `turnClip` makes it from a clip kept at the turn's close: the last
   clamp(asked + 500, 500, 30000) ms. Read from Swift and from the stand-in Voice (rule 22), so this model cannot drift. */
const swift = readFileSync('scripts/tai-native/Voice/VoiceModule.swift', 'utf8');
const standIn = readFileSync('scripts/tai-native/fixture-broker.mjs', 'utf8');
/** Where on the audio clock Voice's clip begins, for a clip kept at `closeMs` and `askedMs` asked (undefined: 30 s). */
const voiceClipStart = (closeMs: number, askedMs: number | undefined) => closeMs - Math.max(500, Math.min(30000, (askedMs ?? 30000) + 500));

proves({ ...C, evidence: 'production-callsite' as const, id: 'v6889.s10.z7.voice_cuts_the_asked_length_and_half_a_second_back_from_the_close_swift_and_stand_in', sourceRef: 'VoiceModule.swift turnClip and t.onClose; fixture-broker.mjs turnClip' }, () => {
  assert.match(swift, /t\.onClose = \{[^\n]*self\?\.keptClip = \(id, r\.snapshot\(\)\)/, 'Swift keeps the clip at the turn\'s close');
  assert.match(swift, /let ms = max\(500, min\(Listener\.clipSeconds \* 1000, \(\(cmd\["ms"\] as\? Int\) \?\? Listener\.clipSeconds \* 1000\) \+ 500\)\)/, 'asked + 500, 0.5 to 30 s');
  assert.match(swift, /let samples = Array\(kept\.samples\.suffix\(ms \* 16\)\)/, 'counted back from the clip\'s end (the close)');
  assert.match(standIn, /const ms = Math\.max\(500, Math\.min\(30000, \(Number\(call\.args\?\.ms\) \|\| 30000\) \+ 500\)\)/, 'the stand-in Voice cuts as Swift does');
  // The final is emitted and the clip kept in one call (BargeIn.swift closeTurn): the final's stamp is the clip's end.
  const bargeIn = readFileSync('scripts/tai-native/Voice/BargeIn.swift', 'utf8');
  const close = bargeIn.slice(bargeIn.indexOf('    func closeTurn() {'), bargeIn.indexOf('        bump(turnRevision > 0 ? "revisedFinals" : "finals")'));
  assert.ok(close.indexOf('emit("final", fields)') > 0 && close.indexOf('onClose?(turnId, now())') > close.indexOf('emit("final", fields)'), 'the final, then the clip kept, in closeTurn');
  assert.ok(!/\n\s*(DispatchQueue|Task|await)\b/.test(close.slice(close.indexOf('emit("final", fields)'))), 'nothing between them waits');
});

proves({ ...C, id: 'v6889.s10.z7.clip_span_runs_from_his_first_word_to_the_close_else_as_before', sourceRef: 'src/utils/tai/heard.ts clipSpanMs' }, () => {
  assert.equal(clipSpanMs([1200, 2600], 5200), 4000, 'a long trailing silence: first word to the close');
  assert.equal(clipSpanMs([1200, 2600], 2500), 1400, 'a close read just before his last word\'s end: never shorter than his words');
  assert.equal(clipSpanMs([1200, 2600], null), 1400, 'no close on the clock: his words\' span, as before');
  assert.equal(clipSpanMs([1200, 2600], 900), 1400, 'a close before his first word (the clock restarted): his words\' span');
  assert.equal(clipSpanMs(undefined, 5200), null, 'no word stamps: no length');
  assert.equal(clipSpanMs([1200, Number.NaN], 5200), null);
});

/* ── the real adapter against a scripted LocAI Voice ── */
let push: (e: HelperEvent) => void = () => {};
const MIC_AT = 1_766_000_000_000;   // LocAI Voice's own stamp of micStarted (its event clock): the audio clock's 0
let sendMicStarted = true;
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      if (b.cmd === 'hello') setTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true }), 1);
      if (b.cmd === 'start' && sendMicStarted) setTimeout(() => push({ type: 'micStarted', at: MIC_AT }), 1);
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
const responder: TaiResponder = { source: 'fixture', label: 'scripted', async respond() { return 'Okay.'; } };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
async function session(micStarted = true) {
  sendMicStarted = micStarted; resetHeardForTests();
  const c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder, now: () => Date.now(), speechTimeoutMs: 3000 }) } });
  await c.start('apple-local'); await sleep(15);
  return c;
}
/** His made-up turn: the transcriber unsure of it (so its clip would be sent), then its final as LocAI Voice closes it. */
async function turn(turnId: string, final: Partial<HelperEvent>) {
  push({ type: 'wordsConfidence', confidence: 0.3 });
  push({ type: 'final', turnId, text: 'Ask Nora to pick up the cardamom', provisional: false, ...final } as HelperEvent);
  await sleep(10);
  return heardDecision({ turnId, local: true, hears: true, on: true, replay: false, spoken: true });
}

await provesAsync({ ...C, id: 'v6889.s10.z7.a_long_trailing_silence_asks_from_his_first_word_to_the_close_and_voice_starts_half_a_second_before_it', sourceRef: 'appleSpeechAdapter.ts onFinal noteTurnHeard(clipSpanMs(audio, voiceAudioMs(e)?.ms)); heard.ts heardDecision' }, async () => {
  const c = await session();
  try {
    // His words on the audio clock: 1,200 to 2,600 ms; LocAI Voice closes the turn at 5,200 ms (2.6 s of silence after them).
    const d = await turn('lane-h-u1', { audioMs: [1200, 2600], at: MIC_AT + 5200 });
    assert.equal(d.sent, true); assert.equal(d.why, 'unsure');
    assert.equal(d.ms, 4000, 'his first word\'s start to the close');
    assert.equal(voiceClipStart(5200, d.ms), 700, 'Voice\'s clip begins half a second before his first word');
    assert.ok(voiceClipStart(5200, d.ms) <= 1200 - 500);
    assert.ok(voiceClipStart(5200, 2600 - 1200) > 1200, 'the old ask (his words\' span) cut past his first word on the same turn');
    // Voice's own audio clock on the final, when it sends one, is taken first (THE CLOCK, path 1).
    const e = await turn('lane-h-u2', { audioMs: [9000, 10_500], micAudioMs: 13_000, at: MIC_AT + 99_999 });
    assert.equal(e.ms, 4000); assert.equal(voiceClipStart(13_000, e.ms), 8500);
  } finally { await c.stop(); }
});

await provesAsync({ ...C, id: 'v6889.s10.z7.no_word_stamps_no_length_and_no_clock_the_words_span_as_before', sourceRef: 'appleSpeechAdapter.ts onFinal; heard.ts clipSpanMs' }, async () => {
  const c = await session();
  try {
    const d = await turn('lane-h-u3', { at: MIC_AT + 5200 });
    assert.equal(d.sent, true); assert.ok(!('ms' in d), 'a turn with no word stamps sends no clip length, as before');
    push({ type: 'inputRecovered', why: 'test', route: 'default' } as HelperEvent);   // the audio clock paused: the close is not on it
    const e = await turn('lane-h-u4', { audioMs: [20_000, 21_500], at: MIC_AT + 26_000 });
    assert.equal(e.ms, 1500, 'the close not on the audio clock: his words\' span, as before');
  } finally { await c.stop(); }
  const c2 = await session(false);
  try {
    const d = await turn('lane-h-u5', { audioMs: [1200, 2600], at: MIC_AT + 5200 });
    assert.equal(d.ms, 1400, 'no micStarted stamp: his words\' span, as before');
  } finally { await c2.stop(); }
  // A settling repeat (no word range) leaves the length its close gave.
  resetHeardForTests(); noteWordsConfidence(0.3); noteTurnHeard('lane-h-u6', clipSpanMs([1200, 2600], 5200)); noteTurnHeard('lane-h-u6', clipSpanMs(undefined, 9000));
  assert.equal(heardDecision({ turnId: 'lane-h-u6', local: true, hears: true, on: true, replay: false, spoken: true }).ms, 4000);
});

proves({ ...C, id: 'v6889.s10.z7.hear_me_asks_by_the_same_rule_and_reports_the_clip_against_the_turn', sourceRef: 'scripts/probe/probes/hear-me.mjs turnClipMs closeOnAudioClock hearMetrics' }, () => {
  const s = HEAR_SENTENCES[0];
  for (const [audioMs, closeMs] of [[[1200, 2600], 5200], [[1200, 2600], null], [[1200, 2600], 900], [[0, 400], 30_100]] as Array<[[number, number], number | null]>) {
    const t = turnClipMs([{ audioMs, closeMs }], s);
    assert.equal(t.ms, clipSpanMs(audioMs, closeMs), `hear-me asks as the app asks (${audioMs} to ${closeMs})`);
    assert.equal(t.turnMs, closeMs != null && closeMs >= audioMs[0] ? t.ms : null);
  }
  assert.equal(closeOnAudioClock({ at: MIC_AT + 5200 }, MIC_AT), 5200); assert.equal(closeOnAudioClock({ micAudioMs: 13_000, at: 1 }, MIC_AT), 13_000);
  assert.equal(closeOnAudioClock({ at: MIC_AT + 5200 }, null), null);
  const row = (clipMs: number, turnMs: number | null) => ({ heard: true, split: false, asked: true, ok: true, dropped: true, keysOf: 2, clipMs, turnMs, askMs: 900, firstMs: 600, confidence: null, t: null, g: null });
  const m = hearMetrics([row(4500, 4000), row(3900, 3400), row(2100, null)], null) as Record<string, number>;
  assert.equal(m.clipMedianMs, 3900, 'the clip\'s length'); assert.equal(m.turnMedianMs, 3700, 'the turn\'s length (first word to close)');
  assert.equal(m.clipOverTurnMedianMs, 500, 'Voice\'s half second before his first word'); assert.equal(m.turnsUnstamped, 1);
  assert.ok(Object.values(m).every(v => typeof v === 'number'), 'numbers only');
});

finishEvidenceSuite('v6889-s10-lane-h-clip');
