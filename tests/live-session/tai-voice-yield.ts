// v6.8.5.2 Gate D — conversational interruption for the LOCAL voice options. Ambiguous speech over TAI (attribution
// unknown) makes TAI finish its sentence and hold the next; when that speech ends unaddressed TAI resumes at the held
// sentence; addressed speech ("TAI…", a correction) or Stop interrupts at once; a long nearby conversation ends the yield
// at its bound and stops the reply; Stop during a hold never lets a held sentence play later; Immediate cutoff keeps the
// v6.8.5 behaviour. Proven two ways: the real VoiceTurnEngine in the scripted simulator (any Swift toolchain), and the
// browser path (adapter → launcher → LocAI Voice twin → controller → reducer receipts). Not acoustic evidence, not
// speaker identification, not owner-Mac acceptance. $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { runSim } from '../../scripts/tai-native/bargein-sim.mjs';
import { ADDRESS_NAMES, CORRECTION_FIRST, CORRECTION_PAIRS, COMMAND_SINGLE, RECOGNITION_LED_WORDS, MAX_YIELD_MS, addressedToTai, recognitionLed } from '../../scripts/tai-native/interruption-words.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createAppleSpeechAdapter, launcherSpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { saveInterruptionPolicy, loadInterruptionPolicy } from '../../src/utils/tai/interruptionPolicy';
import { transcriptLines, type TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { taiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, proves, notRun, finishEvidenceSuite } from '../support/evidence';

// ── 1. LocAI Voice's own engine, scripted ─────────────────────────────────────────────────────────────
const sim = runSim();
if (!sim.ran) notRun({ claim: ['v6852.local_interruption_yield'], id: 'v6852.d.engine_yield_scenarios', evidence: 'artifact', sourceRef: 'bargein-sim: VoiceTurnEngine conversational policy — D1–D7 scripted energy/recognition/playback' }, sim.reason);
else {
  proves({ claim: ['v6852.local_interruption_yield'], id: 'v6852.d.engine_yield_scenarios', evidence: 'artifact', sourceRef: `bargein-sim (${sim.compiler}): VoiceTurnEngine conversational policy — D1–D7 scripted energy/recognition/playback` }, () => {
    const rows = sim.yields as Array<{ yieldScenario: string; correct: boolean; yieldOutcomes: string[]; bargeIns: number; finals: number; sentencesSpoken: number; heldSentences: number }>;
    assert.equal(rows.length, 7);
    for (const r of rows) assert.ok(r.correct, `${r.yieldScenario}: ${JSON.stringify(r)}`);
    const get = (id: string) => rows.find(r => r.yieldScenario === id)!;
    assert.deepEqual([get('D1-bystander-aside-resumes').bargeIns, get('D1-bystander-aside-resumes').sentencesSpoken, get('D1-bystander-aside-resumes').heldSentences], [0, 4, 1], 'an aside: no reply lost, one sentence held then spoken');
    assert.equal(get('D2-same-aside-immediate-policy').bargeIns, 1, 'Immediate cutoff keeps v6.8.5');
    assert.deepEqual(get('D4-ambiguous-then-addressed').yieldOutcomes, ['barge-in'], 'a yield that becomes addressed is served as the owner\'s turn');
    assert.deepEqual(get('D6-long-nearby-conversation-expires').yieldOutcomes, ['expired'], 'bounded');
    assert.equal(get('D6-long-nearby-conversation-expires').finals, 1, 'the nearby conversation never becomes a turn');
  });
  proves({ claim: ['v6852.local_interruption_yield'], id: 'v6852.d.immediate_default_leaves_every_v685_scenario_unchanged', evidence: 'artifact', sourceRef: 'bargein-sim rows (policy immediate, LocAI Voice\'s own default) and interruption words = interruption-words.mjs' }, () => {
    const engine = (sim.rows as Array<{ scenario: string; listener: string; correct: boolean; knownLimit: boolean }>).filter(r => r.listener === 'voice-turn-engine');
    assert.ok(engine.length > 20);
    for (const r of engine) if (!r.knownLimit) assert.ok(r.correct, `${r.scenario} unchanged`);
    const w = sim.interruptionWords as { names: string[]; first: string[]; pairs: string[]; maxYieldMs: number; probes: Array<{ text: string; addressed: boolean }> };
    assert.deepEqual(w.names, [...ADDRESS_NAMES].sort()); assert.deepEqual(w.first, [...CORRECTION_FIRST].sort()); assert.deepEqual(w.pairs, [...CORRECTION_PAIRS].sort());
    assert.equal(w.maxYieldMs, MAX_YIELD_MS);
    for (const p of w.probes) assert.equal(addressedToTai(p.text), p.addressed, `twin = LocAI Voice for "${p.text}"`);
    assert.equal(w.probes.find(p => p.text === 'Thai food tonight')!.addressed, true, 'a known limit, stated: words only, no speaker identity');
    // v6.8.8 Gate A2 (item 9, Ty 11-22): saying her name, TIA, interrupts her (her spellings are the persona record's).
    for (const t of ['TIA wait', 'um so Tia stop']) assert.equal(w.probes.find(p => p.text === t)!.addressed, true, t);
    // v6.8.7.3 Checkpoint A: the recognition-led rule is the same in LocAI Voice and in the twin.
    const l = sim.interruptionWords as { single: string[]; ledWords: number; ledSpoken: string; led: Array<{ text: string; led: string }> };
    assert.deepEqual(l.single, [...COMMAND_SINGLE].sort()); assert.equal(l.ledWords, RECOGNITION_LED_WORDS);
    assert.ok(l.led.length >= 10);
    for (const p of l.led) assert.equal(recognitionLed(p.text, l.ledSpoken) ?? '', p.led, `twin = LocAI Voice for "${p.text}"`);
    assert.equal(l.led.find(p => p.text === 'TIA')!.led, 'command', 'her name alone stops her, as TAI does');
  });
}

// ── 2. The browser path through the LocAI Voice twin ──────────────────────────────────────────────────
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
const sentence = (n: number) => `Sentence ${n} ${'goes on for a little while '.repeat(3).trim()}.`;
const brain = (n = 4): TaiResponder => ({ source: 'qwen-local', label: 'Qwen (test)', streaming: true, model: { requested: 'qwen', resolved: 'qwen' },
  async respond(_t, ctx) { const all = Array.from({ length: n }, (_, i) => sentence(i + 1)).join(' '); ctx.onText?.(all); return all; } });
const reply = (c: TaiSessionController) => [...c.getSnapshot().turns].reverse().find(t => t.role === 'assistant') as TaiAssistantTurnV1;
const kinds = (t: TaiAssistantTurnV1) => (t.interruptions ?? []).map(m => m.kind);
/* v6.8.6.3 Gate S round 2 (rewrite R-09): the interrupted reply by its id. Since CORR-01 a finished or interrupted reply is
   not interrupted a second time, so the owner's next reply starts within milliseconds and "the latest reply" may already
   be the new one when the test looks. */
const byId = (c: TaiSessionController, id: string) => c.getSnapshot().turns.find(t => t.role === 'assistant' && t.responseId === id) as TaiAssistantTurnV1;

const L = await launcher({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: 'yield-fast' });
const bridge = launcherSpeechBridge(L.localFetch);
const simulate = (text: string, holdMs?: number) => bridge.post('/tai/speech/command', { cmd: 'simulate', text, ...(holdMs != null ? { holdMs } : {}) });
const commands: Array<Record<string, unknown>> = [];
const spy = launcherSpeechBridge((async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).endsWith('/speech/command') && init?.body) commands.push(JSON.parse(String(init.body))); return L.localFetch(input, init); }) as typeof fetch);
const make = (b = brain()) => new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spy, responder: b, speechTimeoutMs: 8000 }) } });
try {
  await provesAsync({ claim: ['v6852.local_interruption_yield'], id: 'v6852.d.an_aside_pauses_tai_then_it_resumes_with_receipts', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'appleSpeechAdapter (interruptionPolicy, yield events → interruption.mark) → /tai/speech/command → LocAI Voice twin → controller/reducer → transcript record' }, async () => {
    assert.equal(loadInterruptionPolicy(), 'conversational', 'the owner default for local voice');
    const c = make(); await c.start('qwen-local');
    assert.ok(commands.some(x => x.cmd === 'interruptionPolicy' && x.policy === 'conversational'), 'sent when capture starts');
    await until(() => c.getSnapshot().interruptionPolicy === 'conversational', 'LocAI Voice confirmed the policy');
    const said = c.say('Tell me something long.');
    await until(() => reply(c)?.delivery === 'playing', 'playing');
    assert.equal((await simulate('can I have a snack please', 400)).ok, true);
    await until(() => kinds(reply(c)).includes('resumed'), 'resumed after the aside');
    await said;
    await until(() => reply(c).delivery === 'heard', 'the whole reply was heard');
    const r = reply(c);
    assert.deepEqual(kinds(r), ['candidate', 'soft-pause', 'resumed']);
    assert.ok(r.interruptions!.every(m => m.attribution === 'unknown'), 'no speaker identity is claimed');
    assert.ok(r.heardText.includes('Sentence 4'), 'nothing of the answer was lost');
    assert.equal(c.getSnapshot().turns.filter(t => t.role === 'user').length, 1, 'the aside never became something the owner said');
    assert.equal(r.endedBy, undefined);
    assert.match(transcriptLines(c.getSnapshot()).at(-1)!.note, /paused .* for other speech, then resumed/);
    const record = taiTranscriptRecord(c.getSnapshot());
    assert.deepEqual((record.session.turns.at(-1) as TaiAssistantTurnV1).interruptions!.map(m => m.kind), ['candidate', 'soft-pause', 'resumed'], 'kept in the retained record');
    assert.equal(record.session.interruptionPolicy, 'conversational');
    assert.ok(!JSON.stringify(record).includes('snack'), 'no aside words are retained');
    await c.stop();
  });

  await provesAsync({ claim: ['v6852.local_interruption_yield'], id: 'v6852.d.addressed_speech_and_stop_stay_immediate', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'twin addressed words (interruption-words.mjs) → bargeIn → controller interrupt(user-speech); Stop during a hold drops the held sentence' }, async () => {
    const c = make(); await c.start('qwen-local');
    let said = c.say('Tell me something long.');
    await until(() => reply(c)?.delivery === 'playing', 'playing');
    const cut = reply(c).responseId;
    await simulate('TAI wait skip that');
    await until(() => byId(c, cut).endedBy === 'barge-in', 'an addressed interruption stops the reply at once');
    assert.deepEqual(kinds(byId(c, cut)), [], 'no yield first');
    await said.catch(() => undefined);
    await until(() => c.getSnapshot().turns.some(t => t.role === 'user' && t.text === 'TAI wait skip that'), 'served as the owner\'s turn');
    await until(() => reply(c)?.delivery === 'heard' || reply(c)?.delivery === 'playing', 'the new reply');
    await until(() => !c.getSnapshot().activeResponseId, 'idle again', 15000);
    // Stop pressed while TAI holds a sentence: nothing of that reply plays afterwards.
    said = c.say('Another long one.');
    await until(() => reply(c)?.delivery === 'playing', 'playing again');
    const victim = reply(c).responseId;
    await simulate('so anyway the bus was late', 3000);
    await until(() => kinds(reply(c)).includes('soft-pause'), 'yielding');
    await c.interrupt('stop-control');
    await said.catch(() => undefined);
    const before = commands.length;
    await new Promise(r => setTimeout(r, 1300));
    const t = c.getSnapshot().turns.find(x => x.role === 'assistant' && x.responseId === victim) as TaiAssistantTurnV1;
    assert.equal(t.endedBy, 'interrupt-control'); assert.notEqual(t.delivery, 'heard');
    assert.ok(!commands.slice(before).some(x => x.cmd === 'speak' && x.replyId === victim), 'no late resume after Stop');
    await c.stop();
  });

  await provesAsync({ claim: ['v6852.local_interruption_yield'], id: 'v6852.d.a_long_nearby_conversation_ends_the_yield_at_its_bound', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'twin --behave yield-fast (bound 900 ms here; 8 s in LocAI Voice) → bargeIn yield-expired → hard-stop mark' }, async () => {
    const c = make(); await c.start('qwen-local');
    const said = c.say('Tell me something long.');
    await until(() => reply(c)?.delivery === 'playing', 'playing');
    await simulate('and then we went to the store and she said', 5000);
    await until(() => reply(c).endedBy === 'barge-in', 'stopped at the bound').catch(e => { throw new Error(`${e.message}: ${JSON.stringify({ k: kinds(reply(c)), d: reply(c).delivery, e: reply(c).endedBy, st: c.getSnapshot().state })}`); });
    await said.catch(() => undefined);
    assert.deepEqual(kinds(reply(c)), ['candidate', 'soft-pause', 'hard-stop']);
    assert.equal(reply(c).interruptions!.at(-1)!.cause, 'yield-expired');
    assert.equal(c.getSnapshot().turns.filter(t => t.role === 'user').length, 1, 'the conversation nearby is not an owner turn');
    assert.match(transcriptLines(c.getSnapshot()).at(-1)!.note, /stopped when it went on too long/);
    await c.stop();
  });

  await provesAsync({ claim: ['v6852.local_interruption_yield'], id: 'v6852.d.immediate_cutoff_is_the_v685_behaviour', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'saveInterruptionPolicy(immediate) → adapter.setInterruptionPolicy → twin → any qualified speech barges in' }, async () => {
    saveInterruptionPolicy('immediate');
    try {
      const c = make(); await c.start('qwen-local');
      await until(() => c.getSnapshot().interruptionPolicy === 'immediate', 'confirmed');
      const said = c.say('Tell me something long.');
      await until(() => reply(c)?.delivery === 'playing', 'playing');
      const cut = reply(c).responseId;
      await simulate('can I have a snack please');
      await until(() => byId(c, cut).endedBy === 'barge-in', 'cut off');
      await said.catch(() => undefined);
      assert.deepEqual(kinds(byId(c, cut)), []);
      await c.stop();
    } finally { saveInterruptionPolicy('conversational'); }
  });
} finally { await L.close(); }

// ── 3. The legacy helper has no conversational pause: the session says so ──────────────────────────────
const LL = await launcher({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'legacy' });
try {
  await provesAsync({ claim: ['v6852.local_interruption_yield'], id: 'v6852.d.legacy_path_reports_unavailable', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'LOCAI_TAI_VOICE_PATH=legacy: interruptionPolicy answered without forwarding → voice.policy unavailable' }, async () => {
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: launcherSpeechBridge(LL.localFetch), responder: brain(1), speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    await until(() => c.getSnapshot().interruptionPolicy === 'unavailable', 'stated as unavailable, never claimed');
    await c.stop();
  });
} finally { await LL.close(); }

finishEvidenceSuite('v6.8.5.2 Gate D — local conversational interruption (scripted engine + LocAI Voice twin; not acoustic or speaker-ID evidence)');
