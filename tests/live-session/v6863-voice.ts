// v6.8.6.3 Gate A §3.2 / §3.2b — TAI's voice: the saved-voice report, warm start, never switching voices inside a reply,
// the speed slider and sentence gaps. Fixture LocAI Voice + fixture Qwen3-TTS backend through the real launcher routes;
// the real speech adapter with a scripted bridge. $0: no model, no provider.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { wavFromPcm16 } from '../../scripts/locai-tts-service.mjs';
import { createAppleSpeechAdapter, type SpeechBridge, type HelperEvent } from '../../src/utils/tai/appleSpeechAdapter';
import { saveTtsPrefs, resetTtsPrefsForTests, loadTtsPrefs, appleRateFor, TTS_DEFAULTS, setQwenRollbackForTests } from '../../src/utils/tai/ttsPrefs';
// v6.8.6.4 Owner Stop B: Qwen3-TTS is retired (voices unavailable). This file tests its kept rollback path until it leaves.
setQwenRollbackForTests(true);
import { loadVoicePrefs, saveVoicePrefs } from '../../src/utils/tai/voicePrefs';
import { ensureVoiceWarm, setVoiceReadinessTransportForTests, resetVoiceReadinessForTests } from '../../src/utils/tai/voiceReadiness';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6863.voice' };
const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
const SENT = 'This sentence should be heard in TAI’s own chosen voice.';

/* ── the saved-voice report: a saved voice stays chosen, is loaded at once, and survives a reload and a restart ── */
const voicesDir = mkdtempSync(join(tmpdir(), 'locai-v6863-voices-'));
{
  const L = await ttsLauncher('all-downloaded,slow-load', { LOCAI_TAI_VOICES_DIR: voicesDir });
  let savedId = '';
  try {
    await L.listen();
    await provesAsync({ ...C, id: 'v6863.voice.saved_voice_use_warms_and_persists', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'TaiAppHost onUse → voicePrefs + ensureVoiceWarm → /tai/tts/warm + readiness; tts voice store' }, async () => {
      const saved = await (await L.request('voices', { name: 'British test voice', origin: 'recorded', refText: 'These exact words belong to this saved voice.', audioBase64: wavFromPcm16(Buffer.alloc(48000)).toString('base64') })).json();
      savedId = saved.voice.id; assert.match(savedId, /^qwen:voice:v-[0-9a-f]{12}$/);
      // "Use as TAI's voice" (TaiAppHost onUse): stored for every local mode …
      const next: Record<string, string> = {}; for (const m of ['apple-local', 'qwen-local', 'qwen-apple', 'apple-intelligence', 'macgpt']) next[m] = savedId;
      saveVoicePrefs(next);
      // … and loaded now, through the browser module the host calls.
      setVoiceReadinessTransportForTests(L.fetcher); resetVoiceReadinessForTests();
      const first = await ensureVoiceWarm(savedId);
      assert.equal(first.state, 'warming', 'a cold voice is warmed at once (before: nothing loaded until the first sentence)');
      let r = await (await L.request(`readiness?voiceId=${encodeURIComponent(savedId)}`)).json();
      assert.equal(r.state, 'warming');
      const t0 = Date.now();
      while (r.state !== 'ready' && Date.now() - t0 < 8000) { await delay(100); r = await (await L.request(`readiness?voiceId=${encodeURIComponent(savedId)}`)).json(); }
      assert.equal(r.state, 'ready', 'the saved voice’s model is loaded before TAI speaks');
      assert.equal((await ensureVoiceWarm(savedId)).state, 'ready', 'already loaded: no second load');
      // A reload: the choice is read back unchanged for every local mode (nothing resets it to the Apple default).
      const reloaded = loadVoicePrefs();
      assert.ok(['apple-local', 'qwen-local', 'qwen-apple', 'apple-intelligence', 'macgpt'].every(m => reloaded[m as keyof typeof reloaded] === savedId));
      // Plain reasons, never a silent substitution.
      const gone = await (await L.request('readiness?voiceId=qwen:voice:v-000000000000')).json();
      assert.equal(gone.state, 'unavailable'); assert.equal(gone.code, 'no-voice');
      assert.equal((await L.request('warm', { voiceId: 'qwen:voice:v-000000000000' })).status, 422);
    });
  } finally { await L.close(); }
  // A LocAI restart: a new launcher on the same TAI store still knows the saved voice and can load it.
  const R = await ttsLauncher('all-downloaded', { LOCAI_TAI_VOICES_DIR: voicesDir });
  try {
    await R.listen();
    await provesAsync({ ...C, id: 'v6863.voice.saved_voice_survives_restart', evidence: 'production-behavior', sourceRef: 'scripts/tai-store/voices.mjs (launcher TAI store) + readiness after a restart' }, async () => {
      const r = await (await R.request(`readiness?voiceId=${encodeURIComponent(savedId)}`)).json();
      assert.notEqual(r.state, 'unavailable', `after a restart the saved voice is still there (${r.reason ?? r.state})`);
      await R.request('warm', { voiceId: savedId });
      const t0 = Date.now(); let s = r;
      while (s.state !== 'ready' && Date.now() - t0 < 6000) { await delay(80); s = await (await R.request(`readiness?voiceId=${encodeURIComponent(savedId)}`)).json(); }
      assert.equal(s.state, 'ready');
    });
  } finally { await R.close(); rmSync(voicesDir, { recursive: true, force: true }); setVoiceReadinessTransportForTests(null); }
}

/* ── never switch voices inside a reply (launcher policy, fixture LocAI Voice) ── */
const started = (L: { events: HelperEvent[] }, id: string) => L.events.filter(e => e.type === 'ttsStarted' && e.utteranceId === id);
{
  const L = await ttsLauncher('all-downloaded,slow-load');
  try {
    await L.listen();
    await provesAsync({ ...C, id: 'v6863.voice.wait_mode_holds_reply_never_apple', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'locai-tai-services.mjs speakGenerated whenNotReady=wait (holdSilent; Gate S round 3: held synthesis finishes in the background with a receipt, no reply-sticky silence)' }, async () => {
      // Cold model (2.5 s load), waitMs 1 s: the reply's first sentence waits, then it is shown as text. No Apple voice.
      await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'w1', replyId: 'rw', voiceId: 'qwen:preset:Ryan', text: SENT, whenNotReady: 'wait', waitMs: 1000 });
      await until(() => L.events.some(e => e.type === 'ttsWarming' && e.utteranceId === 'w1'), 'warming shown');
      await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'w1'), 'held end', 6000);
      const end = L.events.find(e => e.type === 'ttsEnded' && e.utteranceId === 'w1')!;
      assert.equal(end.held, true); assert.equal(end.completed, true, 'the reply continues (as text)');
      assert.ok(L.events.some(e => e.type === 'ttsHeld' && e.utteranceId === 'w1'));
      assert.equal(started(L, 'w1').length, 0, 'nothing was spoken: no Apple stand-in');
      assert.equal(L.events.filter(e => e.type === 'ttsFallback').length, 0);
      // Gate S round 3 (VOICE-01): the held sentence's synthesis was NOT cancelled; it finished in the background, its audio
      // was discarded, and its receipt keeps the timings (load, first audio) with the hold and its deadline.
      let rec: Record<string, unknown> | undefined;
      const t0 = Date.now();
      while (Date.now() - t0 < 6000) { rec = ((await (await L.request('status')).json()).receipts as Array<Record<string, unknown>>).find(r => r.utteranceId === 'w1'); if (rec?.outcome === 'completed') break; await delay(100); }
      assert.equal(rec?.outcome, 'completed', `the held job ran to completion: ${JSON.stringify(rec)}`);
      assert.equal(rec!.held, 'slow-first-audio'); assert.equal(rec!.deadlineMs, 1000); assert.equal(rec!.firstOfReply, true);
      assert.equal(rec!.loadMs, 2500, 'the model load the sentence waited for is on its receipt'); assert.equal(typeof rec!.ttfaMs, 'number'); assert.equal(typeof rec!.queueWaitMs, 'number');
      assert.equal(started(L, 'w1').length, 0, 'its late audio was never played');
      // The same reply's next sentence now speaks in TAI's chosen voice: one late sentence no longer mutes the reply,
      // and the voice never changes (Qwen, never Apple).
      await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'w2', replyId: 'rw', voiceId: 'qwen:preset:Ryan', text: 'Second sentence of that reply.', whenNotReady: 'wait', waitMs: 1000 });
      await until(() => started(L, 'w2').length > 0, 'second sentence spoken');
      assert.equal(started(L, 'w2')[0].voiceId, 'qwen3-tts', 'the same Qwen voice');
      assert.equal(L.events.filter(e => e.type === 'ttsFallback').length, 0, 'no Apple voice anywhere in the reply');
      // The next reply speaks in TAI's voice too.
      await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'n1', replyId: 'rn', voiceId: 'qwen:preset:Ryan', text: 'Now I am ready.', whenNotReady: 'wait', waitMs: 3000 });
      await until(() => started(L, 'n1').length > 0, 'next reply spoken');
      assert.equal(started(L, 'n1')[0].voiceId, 'qwen3-tts');
    });
  } finally { await L.close(); }
}
{
  const L = await ttsLauncher('all-downloaded,slow-load');
  try {
    await L.listen();
    await provesAsync({ ...C, id: 'v6863.voice.wait_within_limit_speaks_chosen_voice', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'speakGenerated wait mode: first sentence waits up to waitMs' }, async () => {
      await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'k1', replyId: 'rk', voiceId: 'qwen:preset:Ryan', text: SENT, whenNotReady: 'wait', waitMs: 5000, speed: 1.25 });
      await until(() => L.events.some(e => e.type === 'ttsWarming' && e.utteranceId === 'k1'), 'warming');
      await until(() => started(L, 'k1').length > 0, 'spoken after warming', 8000);
      assert.equal(started(L, 'k1')[0].voiceId, 'qwen3-tts', 'TAI’s chosen voice, not Apple');
      assert.equal(started(L, 'k1')[0].speed, 1.25, 'the speed reaches LocAI Voice (time-stretch, pitch kept)');
      assert.equal(L.events.filter(e => e.type === 'ttsHeld' || e.type === 'ttsFallback').length, 0);
    });
  } finally { await L.close(); }
}
{
  const L = await ttsLauncher('all-downloaded,slow-load');
  try {
    await L.listen();
    await provesAsync({ ...C, id: 'v6863.voice.apple_opt_in_is_reply_sticky', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'speakGenerated whenNotReady=apple: replyVoice sticky apple' }, async () => {
      await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'a1', replyId: 'ra', voiceId: 'qwen:preset:Ryan', fallbackVoiceId: 'fixture.voice.ava', text: SENT, whenNotReady: 'apple', firstAudioMs: 300, rate: 0.6 });
      await until(() => started(L, 'a1').length > 0, 'apple spoke');
      assert.equal(started(L, 'a1')[0].voiceId, 'fixture.voice.ava'); assert.equal(started(L, 'a1')[0].rate, 0.6, 'Apple speed is the native rate');
      await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'a1'), 'a1 end', 8000);
      await delay(2600);   // the Qwen model has finished loading by now
      await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'a2', replyId: 'ra', voiceId: 'qwen:preset:Ryan', fallbackVoiceId: 'fixture.voice.ava', text: 'Second sentence.', whenNotReady: 'apple', firstAudioMs: 300 });
      await until(() => started(L, 'a2').length > 0, 'a2 spoken');
      assert.equal(started(L, 'a2')[0].voiceId, 'fixture.voice.ava', 'the reply that started in Apple ends in Apple: no mid-reply switch');
    });
  } finally { await L.close(); }
}

/* ── the adapter: policy fields, speed, warming state, two-sentence lookahead, gap timing ── */
await provesAsync({ ...C, id: 'v6863.voice.adapter_policy_speed_lookahead_and_timing', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'appleSpeechAdapter speakSegment voiceFields / prefetchNext(2) / ttsWarming+ttsHeld / response.speech-playback' }, async () => {
  resetTtsPrefsForTests(); saveTtsPrefs({ speed: 1.5, warmWaitMs: 2000 });
  assert.equal(loadTtsPrefs().speed, 1.5); assert.equal(appleRateFor(1), null); assert.equal(appleRateFor(1.5), 0.75); assert.equal(TTS_DEFAULTS.appleWhileWarming, false);
  saveTtsPrefs({ speed: 9 as never }); assert.equal(loadTtsPrefs().speed, 1, 'out of range → default'); saveTtsPrefs({ speed: 1.5 });
  let on: (e: HelperEvent) => void = () => {};
  const commands: Record<string, unknown>[] = [], facts: Array<Record<string, unknown>> = [];
  let n = 0;
  const bridge: SpeechBridge = {
    async get() { return { ok: true, status: 200, body: { state: 'running', built: true, saved: [], presets: [] } }; },
    async post(_path, body) {
      const c = (body ?? {}) as Record<string, unknown>; commands.push(c);
      if (c.cmd === 'hello') on({ type: 'ready', transcriberAvailable: true });
      if (c.cmd === 'speakGenerated') {
        const id = String(c.utteranceId), k = ++n;
        setTimeout(() => {
          if (k === 1) on({ type: 'ttsWarming', utteranceId: id });
          setTimeout(() => { on({ type: 'ttsStarted', utteranceId: id, voiceId: 'qwen3-tts' }); setTimeout(() => on({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: String(c.text), heardMs: 10 }), 30); }, k === 1 ? 60 : 120);
        }, 5);
      }
      return { ok: true, status: 202, body: {} };
    },
    async events(cb) { on = cb; await new Promise(() => {}); },
  } as unknown as SpeechBridge;
  const text = 'First sentence here. Second sentence follows. Third one now. Fourth and last.';
  const adapter = createAppleSpeechAdapter({ bridge, responder: { source: 'local-echo', label: 'test', streaming: false, async respond() { return text; } } as never });
  const ac = new AbortController();
  await adapter.connect({ sink: { emit: (e: Record<string, unknown>) => facts.push(e) }, signal: ac.signal, voiceId: 'qwen:preset:Ryan', sessionId: 's', behavior: { text: '' } } as never);
  await adapter.sendText('u1', 'hello');
  await until(() => facts.some(f => f.type === 'response.speech-playback'), 'playback timing', 6000);
  const speaks = commands.filter(c => c.cmd === 'speakGenerated');
  assert.equal(speaks.length, 4);
  assert.ok(speaks.every(c => c.whenNotReady === 'wait' && c.waitMs === 2000 && c.speed === 1.5 && c.rate === 0.75), 'the voice policy and speed go with every sentence');
  const prefetched = commands.filter(c => c.cmd === 'ttsPrefetch').map(c => String(c.utteranceId).split('-s')[1]);
  assert.ok(prefetched.includes('2') && prefetched.includes('3'), `two sentences ahead (${prefetched.join(',')})`);
  const warmingFacts = facts.filter(f => f.type === 'voice.warming').map(f => f.warming);
  assert.deepEqual(warmingFacts.slice(0, 2), [true, false], '“warming up” shows, then clears when TAI’s voice starts');
  const pb = facts.find(f => f.type === 'response.speech-playback')!.playback as { sentences: number; gapsMs: number[]; maxGapMs: number; firstAudioMs: number; engine: string; speed: number };
  assert.equal(pb.sentences, 4); assert.equal(pb.gapsMs.length, 3, 'one gap between each pair of sentences'); assert.ok(pb.maxGapMs >= 0 && pb.firstAudioMs >= 0);
  assert.equal(pb.engine, 'qwen'); assert.equal(pb.speed, 1.5);
  // A held reply: the turn is marked text-only, with the reason.
  n = 0; facts.length = 0;
  bridge.post = (async (_p: string, body: Record<string, unknown>) => { commands.push(body); if (body.cmd === 'speakGenerated') { const id = String(body.utteranceId); setTimeout(() => { on({ type: 'ttsWarming', utteranceId: id }); on({ type: 'ttsHeld', utteranceId: id, reason: 'slow-first-audio' }); on({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: '', heardMs: 0, held: true }); }, 5); } return { ok: true, status: 202, body: {} }; }) as never;
  await adapter.sendText('u2', 'again');
  await until(() => facts.some(f => f.type === 'response.speech-playback'), 'held playback', 6000);
  const held = facts.find(f => f.type === 'response.speech-playback')!.playback as { held: string; sentences: number };
  assert.equal(held.held, 'slow-first-audio'); assert.equal(held.sentences, 0, 'nothing was spoken');
  assert.ok(facts.some(f => f.type === 'voice.warming' && f.held === 'slow-first-audio'));
  ac.abort(); adapter.dispose();
  resetTtsPrefsForTests();
});

finishEvidenceSuite('v6.8.6.3 Gate A §3.2/§3.2b — TAI’s voice');
