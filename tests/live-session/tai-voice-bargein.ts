// v6.8.5 Gate B — natural barge-in correction. The owner's Mac loop B found that talking over TAI did not reliably
// stop it. LocAI Voice now keys barge-in to the reply instead of the sentence (scripts/tai-native/Voice/BargeIn.swift).
// Here: the browser tells the launcher which reply each sentence belongs to and which is last, on both speech paths;
// the Voice twin refuses later sentences of a reply the owner talked over and reports scalar counters; and, when a
// Swift toolchain is present, the scripted reproduction compares the v6.8.3 Listener with the new engine.
// $0: no provider, no network beyond 127.0.0.1. Not acoustic evidence and not the owner's legacy comparison on the Mac.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { assembleSim, extractLegacyListener, LEGACY_SUBSTITUTIONS, runSim } from '../../scripts/tai-native/bargein-sim.mjs';
import { nativeInvoke, setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createAppleSpeechAdapter, launcherSpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { checksForLoop, runCheck } from '../../src/utils/tai/acceptance';
import type { TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, proves, notRun, finishEvidenceSuite } from '../support/evidence';
import { VOICE_TUNING_PARAMETERS } from '../../scripts/tai-native/voice-tuning.mjs';
import { VOICE_TUNING_CONTROLS } from '../../src/utils/tai/tuning/voiceTuning';

const realFetch = globalThis.fetch;
async function launcher(env: Record<string, string>) {
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k] });
  const server = createServer(async (req, res) => {
    const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
    if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
  setNativeTransportForTests(localFetch);
  return { localFetch, close: async () => { setNativeTransportForTests(null); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const until = async (f: () => boolean, label: string, ms = 8000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 10)); } };
const longSentence = (n: number) => `Sentence ${n} ${'goes on for quite a while '.repeat(5).trim()}.`;
/** A streaming brain that writes three sentences, the last one only when told to. */
function streamingBrain(release: Promise<void>): TaiResponder {
  return { source: 'qwen-local', label: 'Qwen (test)', streaming: true, model: { requested: 'qwen', resolved: 'qwen' },
    async respond(_text, ctx) { const a = `${longSentence(1)} ${longSentence(2)} `; ctx.onText?.(a); await release; const b = longSentence(3); ctx.onText?.(b); return a + b; } };
}
function spyBridge(localFetch: typeof fetch, commands: Array<Record<string, unknown>>) {
  return launcherSpeechBridge((async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).endsWith('/speech/command') && init?.body) commands.push(JSON.parse(String(init.body))); return localFetch(input, init); }) as typeof fetch);
}

// ── LocAI Voice path (broker twin) ───────────────────────────────────────────────────────────────────
let L = await launcher({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker' });
try {
  await provesAsync({ claim: ['v685.voice_bargein_reply_scope'], id: 'v685.gate_b.sentences_carry_reply_and_final', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'TaiSessionController → appleSpeechAdapter.speakSegment → /tai/speech/command (VERBS.speak) → supervisor → fixture voice twin' }, async () => {
    const commands: Array<Record<string, unknown>> = [];
    let go!: () => void; const release = new Promise<void>(r => { go = r; }); go();
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spyBridge(L.localFetch, commands), responder: streamingBrain(release), speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    await c.say('Talk for a while.');
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && (t as TaiAssistantTurnV1).delivery === 'heard'), 'reply heard');
    const reply = c.getSnapshot().turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1;
    const speaks = commands.filter(x => x.cmd === 'speak');
    assert.equal(speaks.length, 3, 'one speak per sentence');
    assert.ok(speaks.every(x => x.replyId === reply.responseId), 'every sentence names the reply it belongs to');
    assert.deepEqual(speaks.map(x => x.final === true), [false, false, true], 'only the last sentence is marked final');
    assert.ok(!commands.some(x => x.cmd === 'replyEnd'), 'replyEnd is only needed when no sentence could be marked final');
    await c.stop();
  });

  await provesAsync({ claim: ['v685.voice_bargein_reply_scope', 'v685.session_end_cause'], id: 'v685.gate_b.barge_in_ends_the_reply_and_refuses_its_later_sentences', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'fixture voice simulate → bargeIn(replyId) → controller interrupt (frozen sessionController) → endedBy barge-in; later sentence of that reply refused; voice.bargeInStats counters' }, async () => {
    const commands: Array<Record<string, unknown>> = [];
    let go!: () => void; const release = new Promise<void>(r => { go = r; });
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spyBridge(L.localFetch, commands), responder: streamingBrain(release), speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    const bridge = launcherSpeechBridge(L.localFetch);
    const before = (await nativeInvoke('voice', 'voice', 'bargeInStats')).result as { counters: Record<string, number> };
    const said = c.say('Talk for a while.'); // resolves only when the reply ends
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && (t as TaiAssistantTurnV1).delivery === 'playing'), 'playing');
    const reply = c.getSnapshot().turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1;
    assert.equal((await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'uh huh', quiet: true })).ok, true);   // refused by the energy gate (a short aside, not a command)
    assert.equal((c.getSnapshot().turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1).delivery, 'playing', 'a refused interruption leaves TAI speaking');
    assert.equal((await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'wait hold on' })).ok, true);
    await until(() => (c.getSnapshot().turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1).endedBy === 'barge-in', 'interrupted when the owner spoke');
    go(); // the brain finishes writing after the interruption; nothing more may be spoken
    await said.catch(() => undefined);
    await new Promise(r => setTimeout(r, 300));
    assert.equal(commands.filter(x => x.cmd === 'speak' && x.replyId === reply.responseId && String(x.text).startsWith('Sentence 3')).length, 0, 'the browser speaks nothing more of an interrupted reply');
    // A late sentence of the same reply that still reaches LocAI Voice is refused there too.
    assert.equal((await bridge.post('/tai/speech/command', { cmd: 'speak', utteranceId: `${reply.responseId}-late`, text: 'Should not play.', replyId: reply.responseId })).ok, true);
    const after = await (async () => { for (let i = 0; i < 50; i++) { const s = (await nativeInvoke('voice', 'voice', 'bargeInStats')).result as { counters: Record<string, number>; basis: string }; if ((s.counters.segmentsRefusedAfterBargeIn ?? 0) > (before.counters.segmentsRefusedAfterBargeIn ?? 0)) return s; await new Promise(r => setTimeout(r, 20)); } throw new Error('late sentence was not refused'); })();
    assert.equal((after.counters.bargeIn ?? 0) - (before.counters.bargeIn ?? 0), 1, 'one barge-in counted');
    assert.match(after.basis, /no words or audio/);
    assert.ok(!JSON.stringify(after).includes('hold on'), 'the counters carry no words');
    // The loop C re-check reads the same counters and asks the owner; it never passes on counters alone.
    const check = checksForLoop('C').find(x => x.id === 'natural-barge-in-c')!;
    const rec = await runCheck(check);
    assert.equal(rec.status, 'needs-owner'); assert.equal(rec.metrics?.speechPath, 'broker'); assert.ok(Number(rec.metrics?.bargeIns) >= 1);
    assert.match(rec.ownerQuestion!, /Qwen \+ Apple voice \(control\)/);
    await c.stop();
    // Gate C: the session's end stopped LocAI Voice; the launcher kept its counts, attributed to the option that held the capture.
    assert.ok(commands.some(x => x.cmd === 'start' && x.mode === 'qwen-local'), 'the browser labels the capture');
    const ended = await runCheck(check);
    assert.equal(ended.metrics?.voiceState, 'stopped');
    assert.equal(ended.status, 'needs-owner'); assert.ok(Number(ended.metrics?.bargeIns) >= 1, 'counts survive LocAI Voice stopping');
    assert.ok(Number(ended.metrics?.['qwen-local.bargeIns']) >= 1);
    // Gate D: the check names why the energy gate refused and the owner's own speaking level (counts, no audio).
    assert.match(ended.detail, /Energy refusals: 1 just under the threshold; loudest level then \(thousandths RMS\): 15-20: 1/);
    // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
    assert.match(ended.detail, /Your speaking level when talking to TIA \(thousandths RMS, per turn\): 15-20: \d+/); assert.match(ended.detail, /Qwen \+ Apple voice \(control\): \d+ replies, [1-9]\d* barge-ins/);
  });
} finally { await L.close(); }

// ── legacy helper path (the comparison path stays unchanged) ─────────────────────────────────────────
L = await launcher({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'legacy' });
try {
  await provesAsync({ claim: ['v685.voice_bargein_reply_scope'], id: 'v685.gate_b.legacy_path_accepts_reply_fields_unchanged', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'LOCAI_TAI_VOICE_PATH=legacy: replyEnd answered without forwarding; speak with replyId/final still accepted by the v6.8.3 helper' }, async () => {
    const commands: Array<Record<string, unknown>> = [];
    let go!: () => void; const release = new Promise<void>(r => { go = r; }); go();
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spyBridge(L.localFetch, commands), responder: streamingBrain(release), speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    await c.say('Talk for a while.');
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && (t as TaiAssistantTurnV1).delivery === 'heard'), 'reply heard on the legacy path');
    const bridge = launcherSpeechBridge(L.localFetch);
    const r = await bridge.post('/tai/speech/command', { cmd: 'replyEnd', replyId: 'apple-r9' });
    assert.equal(r.ok, true); assert.equal(r.body.forwarded, false, 'the v6.8.3 helper never receives a verb it does not know');
    assert.equal((await bridge.post('/tai/speech/command', { cmd: 'replyEnd', replyId: 'bad id!' })).status, 422);
    const rec = await runCheck(checksForLoop('C').find(x => x.id === 'natural-barge-in-c')!);
    assert.equal(rec.status, 'needs-owner'); assert.equal(rec.metrics?.speechPath, 'legacy'); assert.match(rec.detail, /legacy speech helper/); assert.equal(rec.ownerQuestion, undefined);
    await c.stop();
  });
} finally { await L.close(); }

// ── scripted reproduction: v6.8.3 Listener vs LocAI Voice turn engine ────────────────────────────────
proves({ claim: ['v685.voice_bargein_reply_scope'], id: 'v685.gate_b.legacy_extraction_is_mechanical', evidence: 'artifact', sourceRef: 'scripts/tai-native/bargein-sim.mjs extractLegacyListener: TaiSpeechHelper.swift Listener members with only the listed substitutions' }, () => {
  const legacy = extractLegacyListener();
  assert.equal(LEGACY_SUBSTITUTIONS.length, 4);
  for (const [, to] of LEGACY_SUBSTITUTIONS) assert.ok(legacy.includes(to.trim()));
  for (const fn of ['func onEnergy(', 'func maybeBargeIn(', 'func onResult(', 'func closeTurn(', 'func newTurn(']) assert.ok(legacy.includes(fn), fn);
  const files = assembleSim();
  assert.ok(files['main.swift'].includes('// R2-POLICY-BEGIN') && files['BargeIn.swift'].includes('final class VoiceTurnEngine'));
});

const sim = runSim();
proves({claim:undefined as never,id:'v6854.iii.native_consecutive_cumulative_range_turns',evidence:'artifact',sourceRef:'Actual Swift VoiceTurnEngine simulation, completed playback between three normal questions; cumulative and same-audio controls'},()=>{
 assert.ok(sim.ran,`Required Swift turn-boundary simulation NOT RUN: ${sim.reason??''}`);
 const rows=sim.turnBoundaries as Array<{turnBoundaryScenario:string;correct:boolean;responseDispatches:number;turnIds:string[];expected:number}>;
 assert.equal(rows.length,4);for(const row of rows){assert.equal(row.correct,true,row.turnBoundaryScenario);assert.equal(row.responseDispatches,row.expected);assert.equal(row.turnIds.length,row.expected);}
});
proves({claim:undefined as never,id:'v688.u3.final_for_a_provisional_close_is_that_turn_never_a_new_one',evidence:'artifact',sourceRef:'Actual Swift VoiceTurnEngine simulation of the two duplicate turns from session tai-mwpki6df, with a real repeat and more words as controls'},()=>{
 assert.ok(sim.ran,`Required Swift re-reported-turn simulation NOT RUN: ${sim.reason??''}`);
 const rows=sim.reReported as Array<{expectReopened:boolean;reopened:number;reReportedScenario:string;correct:boolean;responseDispatches:number;expected:number;absorbed:number;otherTurnEvents:number;bargeIns:number;expectAbsorbed:boolean}>;
 assert.equal(rows.length,4);
 for(const row of rows){assert.equal(row.correct,true,row.reReportedScenario);assert.equal(row.responseDispatches,row.expected,row.reReportedScenario);}
 const dup=rows.filter(r=>r.expectAbsorbed);assert.equal(dup.length,2);const reop=rows.filter(r=>r.expectReopened);assert.equal(reop.length,1);assert.ok(reop[0].reopened>=1&&reop[0].otherTurnEvents===0,'words beyond the closed turn reopen the same turn: '+reop[0].reReportedScenario);
 for(const row of dup){assert.equal(row.otherTurnEvents,0,row.reReportedScenario);assert.equal(row.bargeIns,0,row.reReportedScenario);assert.ok(row.absorbed>=1,row.reReportedScenario);}
});

if (!sim.ran) notRun({ claim: ['v685.voice_bargein_reply_scope'], id: 'v685.gate_b.scripted_reproduction', evidence: 'artifact', sourceRef: 'bargein-sim: scripted energy/recognition/playback through the extracted v6.8.3 Listener and VoiceTurnEngine' }, sim.reason);
else {
  proves({ claim: ['v685.voice_bargein_reply_scope'], id: 'v685.gate_b.scripted_reproduction', evidence: 'artifact', sourceRef: `bargein-sim (${sim.compiler}): scripted energy/recognition/playback through the extracted v6.8.3 Listener and VoiceTurnEngine`, detail: 'scripted inputs; not acoustic evidence; not the owner Mac comparison' }, () => {
    const rows = sim.rows as Array<{ scenario: string; listener: string; correct: boolean; knownLimit: boolean }>;
    const get = (id: string, who: string) => rows.find(r => r.scenario === id && r.listener === who)!;
    const ids = [...new Set(rows.map(r => r.scenario))];
    assert.ok(ids.length >= 24);
    for (const id of ids) if (!get(id, 'voice-turn-engine').knownLimit) assert.equal(get(id, 'voice-turn-engine').correct, true, `engine: ${id}`);
    // The defects reproduce on the v6.8.3 Listener (preserved, not fixed there).
    for (const id of ['S1-midsentence-brain300-level100', 'S2-across-sentence-boundary', 'S3-speakers-own-voice-across-sentences-echo90', 'S4-late-final', 'S4-late-final-with-audio-ranges'])
      assert.equal(get(id, 'legacy-v6.8.3-listener').correct, false, `legacy reproduces: ${id}`);
    // Behaviour that was already right stays right.
    for (const id of ['S5-genuine-repeat', 'S5-genuine-repeat-after-provisional-close', 'S6-reply-after-tai-finishes', 'S7-speakers-owner-interrupts'])
      assert.equal(get(id, 'legacy-v6.8.3-listener').correct && get(id, 'voice-turn-engine').correct, true, id);
    // v6.8.7.4 (grid question 5): the energy gate's limit is measured with ordinary words, which only it can carry; a
    // recognised command ("wait, hold on") stops TAI whatever the energy gate says (v6.8.7.3), so that path is handled.
    assert.equal(get('S8-music-in-room-60s', 'voice-turn-engine').correct, false, 'known limit stays reported, not hidden');
    assert.equal(get('S8-music-in-room-60s-says-wait', 'voice-turn-engine').knownLimit, false);
    assert.equal(get('S8-music-in-room-60s-says-wait', 'voice-turn-engine').correct, true, 'music in the room: the command-word path is handled');
    // Gate D (owner: 0 of 70 decisions energy-qualified, headphones): a quiet interface level and syllable dips.
    // The pre-correction engine failed Q1 and Q2 too (recorded in HANDOFF); the v6.8.3 Listener still does.
    for (const id of ['Q1-quiet-interface-syllabic', 'Q1-quiet-interface-steady', 'Q2-normal-level-syllabic']) {
      assert.equal(get(id, 'voice-turn-engine').correct, true, `engine: ${id}`); assert.equal(get(id, 'legacy-v6.8.3-listener').correct, false, `legacy: ${id}`);
    }
    // The lower threshold never lets TAI's own voice or wordless noise interrupt.
    for (const id of ['Q3-quiet-owner-speakers-own-voice', 'Q4-quiet-owner-cough-no-words']) assert.equal(get(id, 'voice-turn-engine').correct, true, id);
  });

  // v6.8.5.3 Gate E reissue (owner-Mac session tai-tai-mvmf5gz7): one spoken request with a pause mid-sentence became two
  // turns. Reproduced on the pre-correction engine (recorded in GATE-E-REISSUE.md) and on the v6.8.3 Listener; corrected:
  // one turn under one id, revised from the same audio, replied to once with the whole sentence.
  proves({ claim: undefined as never, id: 'v6853.eb.engine_one_utterance_is_one_turn', evidence: 'artifact', sourceRef: `bargein-sim (${sim.compiler}): VoiceTurnEngine closeTurn/absorbLateResult/settleClosed; scenarios S9`, detail: 'scripted recognizer results; not the owner Mac' }, () => {
    const rows = sim.rows as Array<{ scenario: string; listener: string; correct: boolean; turnTexts: string[]; responseTexts: string[]; provisionalFinals: number; lateResultsAbsorbed: number }>;
    const get = (id: string, who = 'voice-turn-engine') => { const r = rows.find(x => x.scenario === id && x.listener === who); assert.ok(r, id); return r!; };
    const full = 'can you look at my screen and tell me three navigational buttons';
    for (const id of ['S9-owner-pause-mid-request-with-audio-ranges', 'S9-owner-pause-mid-request']) {
      const r = get(id);
      assert.equal(r.correct, true, id); assert.deepEqual(r.turnTexts, [full], `${id}: one turn, the whole sentence`); assert.deepEqual(r.responseTexts, [full], `${id}: one reply, to the whole sentence`);
      assert.ok(r.provisionalFinals >= 1, `${id}: it did close on provisional words first (no timer was raised to hide it)`);
      assert.equal(get(id, 'legacy-v6.8.3-listener').correct, false, `${id}: the v6.8.3 Listener still splits it`);
    }
    for (const id of ['S9-provisional-close-final-confirms', 'S9-new-request-after-provisional-close', 'S9-final-closed-then-same-audio-revised', 'S5-genuine-repeat', 'S5-genuine-repeat-after-provisional-close', 'S4-late-final', 'S4-late-final-with-audio-ranges'])
      assert.equal(get(id).correct, true, id);
    assert.deepEqual(get('S9-new-request-after-provisional-close').responseTexts, ['what is twelve times twelve', 'and what about thirteen'], 'new audio is a new turn');
    assert.deepEqual(get('S9-final-closed-then-same-audio-revised').turnTexts, ['show me the three biggest files in downloads'], 'a final-closed turn re-reported with more words stays one turn');
  });

  // v6.8.7.4 corrective round 3 (K1, Ty's session tai-mwjxxavm-p1504q): after TAI's reply to a turn began, more words
  // reported as an extension of that turn were absorbed into it (and LocAI dropped them). v6.8.8.4 Gate A (N4): they are that
  // same turn reopened (revision >= 1) with the whole sentence; the page's one rule decides what to do (v6884-turn-taking.ts).
  proves({ claim: undefined as never, id: 'v6874.k1.words_after_answered_turn_reopen_the_same_turn', evidence: 'artifact', sourceRef: `bargein-sim (${sim.compiler}): VoiceTurnEngine absorbLateResult (responseStarted) + withoutCarried; scenarios K1`, detail: 'scripted recognizer results; not the owner Mac' }, () => {
    const rows = sim.rows as Array<{ scenario: string; listener: string; correct: boolean; turnTexts: string[]; responseTexts: string[] }>;
    const get = (id: string) => { const r = rows.find(x => x.scenario === id && x.listener === 'voice-turn-engine'); assert.ok(r, id); return r!; };
    for (const id of ['K1-words-after-answered-turn-with-audio-ranges', 'K1-words-after-answered-turn']) {
      const r = get(id);
      assert.deepEqual(r.turnTexts, ['what is that the thing on my screen'], `${id}: one turn reopened, the whole sentence`);
      assert.deepEqual(r.responseTexts, ['what is that'], `${id}: one reply dispatched, to the words that closed the turn (the page decides on the rest)`);
      assert.equal(r.correct, true, id);
    }
  });

  // v6.8.5 voice closure (owner loop C round 3: Blue Yeti Pro over USB, headphones, 87/87 refusals well under the
  // threshold, no owner level ever measured). Scenarios model device channels → converter → recognizer.
  proves({ claim: ['v685.voice_closure_aligned_gate'], id: 'v685.closure.aligned_gate_capture_paths', evidence: 'artifact', sourceRef: `bargein-sim (${sim.compiler}): SignalMeter levels of the recognizer's buffer → VoiceTurnEngine.energy; Y1–Y11 capture-path scenarios`, detail: 'scripted capture paths; which one the owner\'s Mac has is measured only there' }, () => {
    const rows = sim.rows as Array<{ scenario: string; listener: string; correct: boolean; knownLimit: boolean; unconfirmedShown: number; heldPartials: number; tuningAppliedAtMs: number; interruptionEndMs: number }>;
    const get = (id: string, who: string) => { const r = rows.find(x => x.scenario === id && x.listener === who); assert.ok(r, `${id} / ${who}`); return r!; };
    const engine = (id: string) => get(id, 'voice-turn-engine'), channel0 = (id: string) => get(id, 'engine-channel0-measurement');
    // Mono, stereo either channel, DC offset, 192 kHz buffers, quiet voice with a fast reply: the aligned gate handles them.
    for (const id of ['Y1-mono-normal', 'Y2-stereo-equal-channels', 'Y3-stereo-voice-on-channel-1', 'Y3-stereo-voice-on-channel-0', 'Y4-dc-offset-quiet-speech', 'Y9-192kHz-device', 'Y11-quiet-voice-fast-reply'])
      assert.equal(engine(id).correct, true, `aligned gate: ${id}`);
    // Measuring device channel 0 (DC included) — what f9167c6 did — fails when the voice is not on channel 0 or a DC offset dominates.
    for (const id of ['Y3-stereo-voice-on-channel-1', 'Y4-dc-offset-quiet-speech']) assert.equal(channel0(id).correct, false, `channel-0 gate reproduces: ${id}`);
    // v6.8.7.4 (grid question 5): Y3 measures the gate with ordinary words; saying "wait, hold on" is the command-word
    // path, which carries the interruption even on the channel-0 measurement, and on the aligned gate.
    assert.equal(channel0('Y3-stereo-voice-on-channel-1-says-wait').correct, true, 'voice on channel 1: the command-word path is handled');
    assert.equal(engine('Y3-stereo-voice-on-channel-1-says-wait').correct, true);
    // Safeguards hold with no words, loud room noise, and TAI's own voice on speakers, also under a calibrated low threshold.
    for (const id of ['Y6-loud-room-noise-no-words', 'Y7-stereo-speakers-echo-calibrated', 'Y8-calibrated-cough-no-words']) assert.equal(engine(id).correct, true, `safeguard: ${id}`);
    // v6.8.7.3 Checkpoint A: a very quiet microphone no longer needs calibrating to stop TAI. The energy gate still refuses
    // at recommended values; the recognizer's own words carry the interruption (a command, one word of the plain ones, or
    // four words that are not TAI's). A short aside is still refused.
    assert.equal(engine('Y5-very-quiet-mic-defaults').knownLimit, false); assert.equal(engine('Y5-very-quiet-mic-defaults').correct, true);
    assert.equal(engine('Y5-very-quiet-mic-calibrated').correct, true);
    for (const id of ['Y12-very-quiet-mic-one-word-wait', 'Y13-very-quiet-mic-short-aside-held', 'Y14-very-quiet-mic-ordinary-speech']) assert.equal(engine(id).correct, true, id);
  });
  proves({ claim: ['v685.voice_closure_aligned_gate'], id: 'v685.closure.level_meter_layouts', evidence: 'artifact', sourceRef: 'SignalMeter.swift allChannelLevels / int16Level / floatLevel / combinedLevel with known sine answers' }, () => {
    const m = sim.meter as Record<string, boolean> | null;
    assert.ok(m, 'the sim printed the meter checks');
    for (const k of ['interleaved-left', 'interleaved-right', 'deinterleaved-left', 'int16-scaled', 'dc-removed', 'combined-by-power', 'bounded-channels', 'non-finite-ignored']) assert.equal(m![k], true, k);
  });
  proves({ claim: ['v685.voice_closure_live_tuning'], id: 'v685.closure.retune_waits_for_boundary', evidence: 'artifact', sourceRef: 'VoiceTurnEngine.proposeTuning → applyPendingTuningIfSafe (safeToRetune)' }, () => {
    const r = (sim.rows as Array<{ scenario: string; listener: string; correct: boolean; tuningAppliedAtMs: number; interruptionEndMs: number }>).find(x => x.scenario === 'Y10-retune-mid-utterance-waits' && x.listener === 'voice-turn-engine')!;
    assert.equal(r.correct, true, 'the interruption in progress was decided with the values it started with (a 600 ms hold would have refused it)');
    assert.ok(r.tuningAppliedAtMs > r.interruptionEndMs, `applied only after the utterance (${r.tuningAppliedAtMs} > ${r.interruptionEndMs})`);
  });
  proves({ claim: ['v685.voice_closure_transcript_semantics'], id: 'v685.closure.unconfirmed_words_are_held', evidence: 'artifact', sourceRef: 'VoiceTurnEngine.result: partial {held:true} while TAI talks without a confirmed interruption' }, () => {
    const rows = sim.rows as Array<{ scenario: string; listener: string; unconfirmedShown: number; heldPartials: number }>;
    for (const id of ['S3-speakers-own-voice-across-sentences-echo90', 'Q3-quiet-owner-speakers-own-voice', 'Y7-stereo-speakers-echo-calibrated', 'Y13-very-quiet-mic-short-aside-held']) {
      const r = rows.find(x => x.scenario === id && x.listener === 'voice-turn-engine')!;
      assert.equal(r.unconfirmedShown, 0, `${id}: nothing shown as the owner's words that never became a turn`);
    }
    assert.ok(rows.find(x => x.scenario === 'Y13-very-quiet-mic-short-aside-held' && x.listener === 'voice-turn-engine')!.heldPartials > 0, 'refused interruption words were held, not dropped silently');
  });
  proves({ claim: ['v685.voice_closure_live_tuning'], id: 'v685.closure.tuning_allowlist_matches_swift', evidence: 'artifact', sourceRef: 'VoiceTurnEngine.parameters (BargeIn.swift) = voice-tuning.mjs = voiceTuning.ts' }, () => {
    const swift = (sim.spec as { spec: Array<{ key: string; min: number; max: number; default: number; integer: boolean }>; defaults: Record<string, number> } | null);
    assert.ok(swift, 'the sim printed the Swift allowlist');
    const norm = (xs: Array<{ key: string; min: number; max: number; default: number; integer: boolean }>) => xs.map(p => ({ key: p.key, min: p.min, max: p.max, default: p.default, integer: p.integer }));
    assert.deepEqual(norm(swift!.spec), norm(VOICE_TUNING_PARAMETERS as never), 'launcher allowlist = LocAI Voice allowlist');
    assert.deepEqual(norm(swift!.spec), norm(VOICE_TUNING_CONTROLS as never), 'owner-facing controls = LocAI Voice allowlist');
    for (const p of swift!.spec) assert.equal(swift!.defaults[p.key], p.default, `the engine's own default for ${p.key} is the declared default`);
  });
}

finishEvidenceSuite('v6.8.5 Gate B natural barge-in: reply-scoped Voice engine, both speech paths, scripted reproduction');
