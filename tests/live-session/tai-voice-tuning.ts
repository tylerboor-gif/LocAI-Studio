// v6.8.5 voice closure — TAI Tuning through the real launcher routes and the LocAI Voice twin.
// A change is validated (allowlist, ranges, cross-rules), reaches LocAI Voice without restarting capture or the session,
// can be reverted and reset, is saved only when the owner says so, comes back after LocAI restarts, and is given back to
// LocAI Voice after it restarts. Reading never starts LocAI Voice. Words heard while TAI talks that are not an
// authorized interruption never reach the conversation. $0: no provider, no network beyond 127.0.0.1, no audio.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, existsSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { VOICE_TUNING_DEFAULTS, VOICE_TUNING_SCHEMA, validateVoiceTuning } from '../../scripts/tai-native/voice-tuning.mjs';
import { createCalibrationStore } from '../../scripts/tai-store/calibration.mjs';
import { nativeInvoke, nativeStatus, setNativeTransportForTests, voiceLevels, voiceTuning, voiceTuningChange, type VoiceTuningState } from '../../src/utils/tai/nativeClient';
import { createAppleSpeechAdapter, launcherSpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { checksForLoop, runCheck } from '../../src/utils/tai/acceptance';
import type { TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const realFetch = globalThis.fetch;
const calibrationDir = mkdtempSync(join(tmpdir(), 'locai-tuning-test-'));
async function launcher() {
  const env: Record<string, string> = { LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_CALIBRATION_DIR: calibrationDir };
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k] });
  const server = createServer(async (req, res) => {
    const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
    if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const commands: Array<Record<string, unknown>> = [];
  const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/speech/command') && init?.body) commands.push(JSON.parse(String(init.body)));
    return realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init);
  }) as typeof fetch;
  setNativeTransportForTests(localFetch);
  return { localFetch, commands, close: async () => { setNativeTransportForTests(null); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const until = async (f: () => boolean | Promise<boolean>, label: string, ms = 8000) => { const end = Date.now() + ms; while (!await f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 10)); } };
const longSentence = (n: number) => `Sentence ${n} ${'goes on for quite a while '.repeat(6).trim()}.`;
function talkingBrain(release: Promise<void>): TaiResponder {
  return { source: 'qwen-local', label: 'Qwen (test)', streaming: true, model: { requested: 'qwen', resolved: 'qwen' },
    async respond(_t, ctx) { const a = `${longSentence(1)} ${longSentence(2)} `; ctx.onText?.(a); await release; const b = longSentence(3); ctx.onText?.(b); return a + b; } };
}
const twinTuning = async () => (await nativeInvoke<{ effective: Record<string, number>; appliedRevision: number }>('voice', 'voice', 'tuning', {})).result;
const refusal = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { return String((e as Error).message); } };

proves({ claim: ['v685.voice_closure_live_tuning'], id: 'v685.closure.tuning_validation', evidence: 'artifact', sourceRef: 'scripts/tai-native/voice-tuning.mjs validateVoiceTuning (the launcher and twin share it; LocAI Voice mirrors it)' }, () => {
  assert.equal(validateVoiceTuning({ speechHoldMs: 260 }).ok, true);
  for (const bad of [{ speechHoldMs: 20 }, { speechHoldMs: '200' }, { speechHoldMs: Number.NaN }, { relativeThreshold: 1.5 }, { echoRejection: 0 }, { bargeEnabled: 0 }, { microphoneConsent: 1 }, { dipToleranceMs: 300, speechHoldMs: 200 }, { startThresholdMilli: 5, minimumThresholdMilli: 8 }])
    assert.equal(validateVoiceTuning(bad as never).ok, false, JSON.stringify(bad));
  const partial = validateVoiceTuning({ speechHoldMs: 260, relativeThreshold: 0.333 });
  assert.equal(partial.ok && partial.values.relativeThreshold, 0.33, 'rounded like LocAI Voice');
  assert.equal(partial.ok && partial.values.finalTurnDelayMs, VOICE_TUNING_DEFAULTS.finalTurnDelayMs, 'unspecified values keep their base');
});

let L = await launcher();
try {
  await provesAsync({ claim: ['v685.voice_closure_live_tuning'], id: 'v685.closure.reading_never_starts_voice', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'GET /tai/speech/tuning and /tai/speech/levels → readTuning/readLevels (no native.ready)' }, async () => {
    const t = await voiceTuning(), lv = await voiceLevels();
    assert.equal(t.voiceRunning, false); assert.equal(t.source, 'defaults'); assert.deepEqual(t.active, VOICE_TUNING_DEFAULTS); assert.equal(t.native, null);
    assert.equal(lv.voiceRunning, false); assert.equal(lv.capturing, false); assert.match(String(lv.note), /not running/);
    assert.equal((await nativeStatus()).apps.voice.state, 'stopped', 'reading tuning and levels did not launch LocAI Voice');
  });

  await provesAsync({ claim: ['v685.voice_closure_live_tuning'], id: 'v685.closure.apply_revert_defaults_live', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'TaiSessionController (frozen) + appleSpeechAdapter → POST /tai/speech/tuning → supervisor → voice twin tuning op' }, async () => {
    let go!: () => void; const release = new Promise<void>(r => { go = r; });
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: launcherSpeechBridge(L.localFetch), responder: talkingBrain(release), speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    const said = c.say('Talk for a while.');
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && (t as TaiAssistantTurnV1).delivery === 'playing'), 'TAI is speaking');
    const before = { session: c.getSnapshot().sessionId, state: c.getSnapshot().state, pid: (await nativeStatus()).apps.voice.pid, commands: L.commands.length, turns: c.getSnapshot().turns.length };
    // Apply while TAI speaks.
    const applied = await voiceTuningChange('apply', { ...VOICE_TUNING_DEFAULTS, speechHoldMs: 260, finalTurnDelayMs: 1200 });
    assert.equal(applied.pushed, true); assert.equal(applied.source, 'applied');
    assert.equal(applied.native?.effective.speechHoldMs, 260, 'LocAI Voice acknowledges the value it now uses');
    assert.equal(applied.native?.effective.finalTurnDelayMs, 1200);
    assert.equal((await twinTuning()).effective.speechHoldMs, 260);
    // Nothing restarted: same session, same LocAI Voice process, no capture start/stop, TAI still speaking, no turn lost.
    const after = c.getSnapshot();
    assert.equal(after.sessionId, before.session); assert.equal(after.state, before.state);
    assert.equal((await nativeStatus()).apps.voice.pid, before.pid, 'LocAI Voice was not restarted');
    assert.deepEqual(L.commands.slice(before.commands).filter(x => x.cmd === 'start' || x.cmd === 'stop'), [], 'the microphone capture was not restarted');
    assert.equal((after.turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1).delivery, 'playing', 'TAI kept speaking');
    assert.ok(after.turns.length >= before.turns, 'no conversation turn was lost');
    // Refusals change nothing (unknown key, out of range, cross-rule); nothing beyond the allowlist is adjustable.
    for (const bad of [{ echoRejection: 0 }, { speechHoldMs: 5 }, { dipToleranceMs: 400, speechHoldMs: 200 }]) assert.match(String(await refusal(voiceTuningChange('apply', bad as never))), /not an adjustable value|between|must not exceed/);
    assert.equal((await twinTuning()).effective.speechHoldMs, 260, 'a refused proposal leaves the values in use');
    // LocAI Voice validates on its own as well (defence in depth): a direct out-of-range proposal is refused there.
    assert.match(String(await refusal(nativeInvoke('voice', 'voice', 'tuning', { values: { speechHoldMs: 9999 } }))), /between/);
    // Revert returns the previous values; Restore Defaults returns the baseline.
    const reverted = await voiceTuningChange('revert');
    assert.deepEqual(reverted.active, VOICE_TUNING_DEFAULTS); assert.equal(reverted.native?.effective.speechHoldMs, 200);
    assert.match(String(await refusal(voiceTuningChange('revert'))), /Nothing to revert/);
    await voiceTuningChange('apply', { relativeThreshold: 0.4 });
    const reset = await voiceTuningChange('defaults');
    assert.equal(reset.activeIsDefault, true); assert.equal(reset.native?.effective.relativeThreshold, 0.5);
    // An applied experiment is never saved by itself.
    assert.equal(reset.saved?.source, 'defaults'); assert.equal(existsSync(join(calibrationDir, 'voice-calibration.json')), false);
    go(); await said.catch(() => undefined); await c.stop();
  });

  await provesAsync({ claim: ['v685.voice_closure_transcript_semantics'], id: 'v685.closure.held_words_never_reach_the_conversation', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'voice twin simulate {quiet} → partial {held:true} → appleSpeechAdapter onHelper drops it → no user turn; authorized barge-in still interrupts' }, async () => {
    let go!: () => void; const release = new Promise<void>(r => { go = r; });
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: launcherSpeechBridge(L.localFetch), responder: talkingBrain(release), speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    const said = c.say('Talk for a while.');
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && (t as TaiAssistantTurnV1).delivery === 'playing'), 'playing');
    const bridge = launcherSpeechBridge(L.localFetch);
    await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'bits of my own voice', quiet: true });   // heard, refused by the energy gate
    await new Promise(r => setTimeout(r, 150));
    const text = JSON.stringify(c.getSnapshot().turns);
    assert.ok(!text.includes('bits of my own voice'), 'words of a refused interruption are not shown as the owner speaking');
    assert.equal((c.getSnapshot().turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1).delivery, 'playing');
    await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'wait hold on' });
    await until(() => (c.getSnapshot().turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1).endedBy === 'barge-in', 'an authorized interruption still stops TAI');
    go(); await said.catch(() => undefined); await c.stop();
  });

  await provesAsync({ claim: ['v685.voice_calibration_persistence'], id: 'v685.closure.save_is_explicit_and_versioned', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'POST /tai/speech/tuning {save} → scripts/tai-store/calibration.mjs (atomic, previous kept)' }, async () => {
    await voiceTuningChange('apply', { speechHoldMs: 240, startThresholdMilli: 12, minimumThresholdMilli: 4 });
    const saved = await voiceTuningChange('save');
    assert.equal(saved.saved?.source, 'saved'); assert.equal(saved.activeIsSaved, true); assert.equal(saved.source, 'saved');
    const doc = JSON.parse(readFileSync(join(calibrationDir, 'voice-calibration.json'), 'utf8'));
    assert.equal(doc.schema, VOICE_TUNING_SCHEMA); assert.equal(doc.values.speechHoldMs, 240); assert.equal(doc.values.startThresholdMilli, 12);
    assert.ok(!/audio|transcript|text/i.test(Object.keys(doc.values).join(',')), 'scalars only');
    await voiceTuningChange('apply', { speechHoldMs: 300 });
    const unsaved = await voiceTuning();
    assert.equal(unsaved.activeIsSaved, false, 'applied after saving: shown as unsaved');
    assert.equal(JSON.parse(readFileSync(join(calibrationDir, 'voice-calibration.json'), 'utf8')).values.speechHoldMs, 240, 'the file still holds the accepted calibration');
  });
} finally { await L.close(); }

// LocAI restarts: the saved calibration is what loads, and LocAI Voice receives it with the next capture.
L = await launcher();
try {
  await provesAsync({ claim: ['v685.voice_calibration_persistence'], id: 'v685.closure.saved_calibration_restored_after_restarts', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'createTaiServices tuningState ← calibration.load(); broker.command(start) → pushTuning; supervisor stop/launch of LocAI Voice' }, async () => {
    const t: VoiceTuningState = await voiceTuning();
    assert.equal(t.source, 'saved'); assert.equal(t.active?.speechHoldMs, 240, 'the accepted calibration, not the unsaved 300');
    for (let round = 0; round < 2; round++) {   // round 1: LocAI Voice was stopped by the previous session's end and starts afresh
      let go!: () => void; const release = new Promise<void>(r => { go = r; }); go();
      const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: launcherSpeechBridge(L.localFetch), responder: talkingBrain(release), speechTimeoutMs: 8000 }) } });
      await c.start('qwen-local');
      await until(async () => (await twinTuning()).effective.speechHoldMs === 240, `round ${round}: LocAI Voice received the saved calibration`);
      assert.equal((await twinTuning()).effective.startThresholdMilli, 12);
      const lv = await voiceLevels();
      assert.equal(lv.voiceRunning, true); assert.equal(lv.capturing, true); assert.equal(lv.device?.channels, 1); assert.equal(lv.holdNeededMs, 240);
      // The 4 Hz meter poll and tuning reads are not operations: they never push real receipts out of the 200-receipt ring.
      const receiptsBefore = (await nativeStatus()).receipts;
      for (let i = 0; i < 12; i++) { await voiceLevels(); await voiceTuning(); }
      assert.equal((await nativeStatus()).receipts, receiptsBefore, 'meter reads are not recorded as native receipts');
      await c.stop();
      await until(async () => (await nativeStatus()).apps.voice.state !== 'ready', 'LocAI Voice stopped with the session');
    }
    // The barge-in check exports the tuning counters with the rest (counts only).
    const rec = await runCheck(checksForLoop('C').find(x => x.id === 'natural-barge-in-c')!);
    assert.ok(Number(rec.metrics?.['tuning.applied']) >= 1, 'the acceptance export records that a calibration was applied');
  });

  await provesAsync({ claim: ['v685.voice_calibration_persistence'], id: 'v685.closure.unreadable_calibration_falls_back_safely', evidence: ['production-behavior'], sourceRef: 'scripts/tai-store/calibration.mjs load()' }, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'locai-tuning-bad-'));
    try {
      writeFileSync(join(dir, 'voice-calibration.json'), JSON.stringify({ schema: VOICE_TUNING_SCHEMA, values: { speechHoldMs: 5 } }));
      const bad = createCalibrationStore({ dir }).load();
      assert.equal(bad.source, 'unreadable'); assert.deepEqual(bad.values, VOICE_TUNING_DEFAULTS); assert.match(String(bad.note), /kept unchanged/);
      assert.equal(JSON.parse(readFileSync(join(dir, 'voice-calibration.json'), 'utf8')).values.speechHoldMs, 5, 'the owner file is not overwritten');
      writeFileSync(join(dir, 'voice-calibration.json'), JSON.stringify({ schema: VOICE_TUNING_SCHEMA, values: { speechHoldMs: 220, laterBuildValue: 3 } }));
      const forward = createCalibrationStore({ dir }).load();
      assert.equal(forward.source, 'saved'); assert.equal(forward.values.speechHoldMs, 220, 'a value from a later build is ignored, the rest is kept');
      const s = createCalibrationStore({ dir }).save({ ...VOICE_TUNING_DEFAULTS, speechHoldMs: 230 });
      assert.equal(s.ok, true); assert.ok(existsSync(join(dir, 'voice-calibration.previous.json')), 'the replaced file is kept');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
} finally { await L.close(); rmSync(calibrationDir, { recursive: true, force: true }); }

// The legacy comparison path keeps its fixed v6.8.3 values: tuning is refused there, reading says why.
{
  const env: Record<string, string> = { LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'legacy' };
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k] });
  const server = createServer(async (req, res) => { const json = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); }; if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  setNativeTransportForTests(((i: RequestInfo | URL, init?: RequestInit) => realFetch(String(i).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
  try {
    await provesAsync({ claim: ['v685.voice_closure_live_tuning'], id: 'v685.closure.legacy_path_unchanged', evidence: ['production-behavior'], sourceRef: 'LOCAI_TAI_VOICE_PATH=legacy: changeTuning refuses; the v6.8.3 helper is untouched' }, async () => {
      assert.equal((await voiceTuning()).path, 'legacy');
      assert.match(String(await refusal(voiceTuningChange('apply', { speechHoldMs: 250 }))), /legacy speech helper/);
      assert.equal((await voiceLevels()).path, 'legacy');
    });
  } finally { setNativeTransportForTests(null); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); }
}

finishEvidenceSuite('v6.8.5 voice closure: TAI Tuning live values, persistence and held provisional words');
