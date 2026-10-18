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
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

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
    assert.equal((await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'wait a moment', quiet: true })).ok, true);   // refused by the energy gate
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
    assert.match(ended.detail, /Your speaking level when talking to TAI \(thousandths RMS, per turn\): 15-20: \d+/); assert.match(ended.detail, /Qwen \+ Apple voice \(control\): \d+ replies, [1-9]\d* barge-ins/);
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
if (!sim.ran) console.log(`NOT RUN v685.gate_b.scripted_reproduction — ${sim.reason}${sim.output ? `\n${sim.output}` : ''}`);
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
    assert.equal(get('S8-music-in-room-60s', 'voice-turn-engine').correct, false, 'known limit stays reported, not hidden');
    // Gate D (owner: 0 of 70 decisions energy-qualified, headphones): a quiet interface level and syllable dips.
    // The pre-correction engine failed Q1 and Q2 too (recorded in HANDOFF); the v6.8.3 Listener still does.
    for (const id of ['Q1-quiet-interface-syllabic', 'Q1-quiet-interface-steady', 'Q2-normal-level-syllabic']) {
      assert.equal(get(id, 'voice-turn-engine').correct, true, `engine: ${id}`); assert.equal(get(id, 'legacy-v6.8.3-listener').correct, false, `legacy: ${id}`);
    }
    // The lower threshold never lets TAI's own voice or wordless noise interrupt.
    for (const id of ['Q3-quiet-owner-speakers-own-voice', 'Q4-quiet-owner-cough-no-words']) assert.equal(get(id, 'voice-turn-engine').correct, true, id);
  });
}

finishEvidenceSuite('v6.8.5 Gate B natural barge-in: reply-scoped Voice engine, both speech paths, scripted reproduction');
