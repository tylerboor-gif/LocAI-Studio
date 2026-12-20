// v6.8.8.9 s8 (0.6): her sound sooner. Each spoken reply's voiceStart carries five stamps (ms since the reply began): the first sentence
// whole, the brain's text whole, speech asked, the first audio received from the launcher (ttsTiming), playback started (ttsStarted).
// The real adapter and controller with a stand-in LocAI Voice / launcher bridge and a stand-in responder. Made-up data only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createAppleSpeechAdapter, type SpeechBridge, type HelperEvent } from '../../src/utils/tai/appleSpeechAdapter';
import { peekTurnTimings } from '../../src/utils/tai/telemetry/turnTimings';
import { saveVoicePrefs } from '../../src/utils/tai/voicePrefs';
import { mkdtempSync, symlinkSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { localDefaults, modelConfigValues, resetModelConfigForTests } from '../../src/utils/tai/modelConfig';
import { DEEP_BRAIN_KEY, LOCAL_MODEL_KEY, type LocalModelProfile } from '../../src/utils/tai/localModels';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

await provesAsync({ ...C, id: 'v6889s8.0_6.five_stamps_on_a_spoken_reply_in_order', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'appleSpeechAdapter stamp(): speakSegment, ttsTiming, ttsStarted' }, async () => {
  let receive: (e: HelperEvent) => void = () => {};
  const bridge: SpeechBridge = {
    async get() { return { ok: true, status: 200, body: {} }; },
    async events(cb, signal) { receive = e => { if (!signal.aborted) cb(e); }; },
    async post(_path, body: any) {
      if (body?.cmd === 'hello') receive({ type: 'ready', transcriberAvailable: true });
      if (body?.cmd === 'voices') receive({ type: 'voices', voices: [{ id: 'installed-a', label: 'A' }] });
      if (body?.cmd === 'speak' || body?.cmd === 'speakGenerated') {
        const id = body.utteranceId, text: string = body.text;
        void (async () => {
          await wait(8);
          receive({ type: 'ttsTiming', utteranceId: id, queueWaitMs: 1, audioReadyMs: 8, qwenWriting: false });
          await wait(8);
          receive({ type: 'ttsStarted', utteranceId: id, voiceId: body.voiceId });
          await wait(4);
          receive({ type: 'ttsEnded', utteranceId: id, heardText: text, heardMs: 20, completed: true });
        })();
      }
      return { ok: true, status: 200, body: {} };
    },
  };
  const reply = 'The bridge opened on Tuesday. It was a fine day.';
  // The first sentence reaches speaking before the brain's answer resolves.
  const responder = { source: 'qwen-local' as const, streaming: true, async respond(_t: string, o: any) { o.onText('The bridge opened on Tuesday. '); await wait(25); o.onText(reply); return reply; } };
  saveVoicePrefs({ 'qwen-local': 'installed-a' });
  const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', bridge, responder, speechTimeoutMs: 1000 }) } });
  try {
    await c.start('qwen-local', { voiceId: 'installed-a' });
    assert.ok(!c.getSnapshot().error, String(c.getSnapshot().error?.reason));
    await c.say('When did the bridge open?');
    for (let i = 0; i < 200 && !c.getSnapshot().turns.some(t => t.role === 'assistant' && t.delivery === 'heard'); i++) await wait(5);
    const user = c.getSnapshot().turns.find(t => t.role === 'user')!;
    const v = peekTurnTimings(user.id)?.voiceStart as Record<string, number> | undefined;
    assert.ok(v, 'the reply has a voiceStart');
    for (const k of ['firstSentenceWholeMs', 'textWholeMs', 'speechAskedMs', 'audioReceivedMs', 'playbackStartedMs']) {
      assert.equal(typeof v[k], 'number', `${k} is present`); assert.ok(v[k] >= 0, `${k} is not negative`);
    }
    assert.ok(v.firstSentenceWholeMs <= v.speechAskedMs, 'first sentence whole, then speech asked');
    assert.ok(v.speechAskedMs <= v.audioReceivedMs, 'speech asked, then audio received');
    assert.ok(v.audioReceivedMs <= v.playbackStartedMs, 'audio received, then playback started');
    assert.ok(v.playbackStartedMs > v.speechAskedMs, 'the stand-in launcher took time between the ask and the sound');
  } finally { await c.stop('test over'); }
});

/* ── 0.6: the launcher's speech path reads no build check; its source identity never reads git on the loop after the first time ── */
async function withBroker<T>(body: (tai: any) => Promise<T>): Promise<T> {
  const root = mkdtempSync(join(tmpdir(), 'locai-s8-sound-')); symlinkSync(join(process.cwd(), 'scripts'), join(root, 'scripts'), 'dir');
  const env: Record<string, string> = { LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker' };
  const tai = createTaiServices({ selfRoot: root, envValue: (k: string) => env[k], platform: 'linux' });
  try {
    tai.launch();
    for (let i = 0; i < 100 && tai.native.supervisor.status().apps.voice.state !== 'ready'; i++) await wait(50);
    assert.equal(tai.native.supervisor.status().apps.voice.state, 'ready', 'the stand-in Voice is up');
    return await body(tai);
  } finally { tai.shutdown(); rmSync(root, { recursive: true, force: true }); }
}

await provesAsync({ ...C, id: 'v6889s8.0_6.the_speech_commands_read_no_build_check', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'locai-tai-services.mjs broker.command speakGenerated / ttsPrefetch / ackPrepare; voiceInvoke' }, async () => {
  await withBroker(async tai => {
    let status = 0, ready = 0;
    const st = tai.native.status.bind(tai.native), rd = tai.native.ready.bind(tai.native);
    tai.native.status = () => { status++; return st(); };
    tai.native.ready = (...a: unknown[]) => { ready++; return rd(...a); };
    const voiceId = 'qwen:preset:Ryan';
    const speak = await tai.command({ cmd: 'speakGenerated', utteranceId: 'u1', text: 'A made-up sentence.', voiceId, replyId: 'r1' });
    const prefetch = await tai.command({ cmd: 'ttsPrefetch', utteranceId: 'u2', text: 'Another made-up one.', voiceId, replyId: 'r1' });
    assert.equal(speak.code, 202); assert.equal(prefetch.code, 202);
    assert.equal(status, 0, 'no full native status (the build freshness check) on the speech path');
    assert.equal(ready, 0, 'no ready check while the supervisor says Voice is ready');
    tai.status();   // control: the broker's own status page still reads the full status
    assert.ok(status > 0, 'the counter works: the status page reads it');
  });
});

await provesAsync({ ...C, id: 'v6889s8.0_6.status_twice_returns_the_source_and_after_30s_the_kept_value_at_once', evidence: 'production-behavior', sourceRef: 'tai-native/services.mjs sourceIdentity' }, async () => {
  await withBroker(async tai => {
    const first = tai.native.status().source, again = tai.native.status().source;
    assert.ok(first && typeof first.commit === 'string' && typeof first.branch === 'string' && typeof first.dirty === 'boolean');
    assert.equal(again, first, 'within 30 s the same value');
    const realNow = Date.now; const base = realNow();
    Date.now = () => base + 31_000;
    try {
      const t0 = realNow(); const after = tai.native.status().source;
      assert.equal(after, first, 'past 30 s the previous value at once (the refresh runs off the loop)');
      assert.ok(realNow() - t0 < 500, 'and without waiting for git');
      for (let i = 0; i < 100 && tai.native.status().source === first; i++) await wait(20);
      const refreshed = tai.native.status().source;
      assert.notEqual(refreshed, first, 'the refresh lands as a new value');
      assert.deepEqual(refreshed, first, 'read from the same checkout');
    } finally { Date.now = realNow; }
  });
});

/* ── 0.7: Gemma's sampling ── */
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<LocalModelProfile & { key: string }> };
await provesAsync({ ...C, id: 'v6889s8.0_7.gemma_samples_at_0_6_0_95_64_and_the_seat_reads_it', evidence: 'production-behavior', sourceRef: 'scripts/local-models.json gemma4-e4b sampling; modelConfig.ts localDefaults, modelConfigValues' }, async () => {
  const gemma = FILE.profiles.find(p => p.key === 'gemma4-e4b')!, qwen = FILE.profiles.find(p => p.key === 'qwen3.5-4b')!;
  assert.ok(gemma && qwen);
  assert.deepEqual(gemma.sampling, { temperature: 0.6, topP: 0.95, topK: 64 }, 'the ruling: 0.6, 0.95, 64');
  assert.deepEqual(qwen.sampling, { temperature: 0.3, topP: 0.95, topK: null }, "Qwen's is as it was");
  const seat = (key: string) => { globalThis.localStorage.setItem(DEEP_BRAIN_KEY, key); globalThis.localStorage.removeItem(LOCAL_MODEL_KEY); resetModelConfigForTests(); };
  try {
    seat(gemma.key);
    const v = modelConfigValues().qwen;
    assert.deepEqual({ temperature: v.temperature, topP: v.topP, topK: v.topK }, gemma.sampling, 'nothing saved: the seat sends the profile\'s own sampling');
    assert.deepEqual({ temperature: localDefaults(gemma).temperature, topP: localDefaults(gemma).topP, topK: localDefaults(gemma).topK }, gemma.sampling);
    seat(qwen.key);
    const q = modelConfigValues().qwen;
    assert.deepEqual({ temperature: q.temperature, topP: q.topP, topK: q.topK }, qwen.sampling);
  } finally { globalThis.localStorage.removeItem(DEEP_BRAIN_KEY); resetModelConfigForTests(); }
});

finishEvidenceSuite();
