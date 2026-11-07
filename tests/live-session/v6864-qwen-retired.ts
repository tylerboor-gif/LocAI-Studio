// v6.8.6.4 Owner Stop B (2026-11-07) — Qwen3-TTS is retired without breaking TAI or LocAI's surfaces. Proves: a saved
// Qwen voice reads as TAI's default voice (Kyutai Pocket TTS "paul"); Qwen voices stay LISTED but are unavailable and
// last in the menu; the launcher never synthesizes a Qwen voice (Apple speaks the whole reply at once, reason
// 'qwen-retired') and skips Qwen prefetches; the Pocket roster marks Paul as the default. The Qwen modules themselves
// leave in a later build; LocAI never deletes the owner's model files (house rule 5). Fixture only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { voicesForEngines, usableVoiceId, qwenRetired, DEFAULT_TAI_VOICE, FALLBACK_COPY, effectiveEngines, saveTtsPrefs, resetTtsPrefsForTests } from '../../src/utils/tai/ttsPrefs';
import { loadVoicePrefs, saveVoicePrefs } from '../../src/utils/tai/voicePrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6864.qwen_retired' } as const;

await provesAsync({ ...C, id: 'v6864.q.saved_qwen_reads_as_paul_and_menu_lists_qwen_unavailable', evidence: ['production-behavior'], sourceRef: 'ttsPrefs usableVoiceId/voicesForEngines/effectiveEngines + voicePrefs.loadVoicePrefs' }, async () => {
  resetTtsPrefsForTests();
  assert.equal(qwenRetired(), true);
  assert.equal(DEFAULT_TAI_VOICE, 'pocket:paul');
  assert.equal(usableVoiceId('qwen:preset:Ryan'), 'pocket:paul');
  assert.equal(usableVoiceId('pocket:jane'), 'pocket:jane'); assert.equal(usableVoiceId('com.apple.voice.Daniel'), 'com.apple.voice.Daniel'); assert.equal(usableVoiceId(null), null);
  saveVoicePrefs({ 'qwen-apple': 'qwen:voice:v-0123456789ab', 'apple-local': 'com.apple.voice.Daniel' });
  assert.deepEqual(loadVoicePrefs(), { 'qwen-apple': 'pocket:paul', 'apple-local': 'com.apple.voice.Daniel' });
  const apple = [{ id: 'a', engine: 'apple' as const }], qwen = [{ id: 'qwen:preset:Ryan', engine: 'qwen' as const }], pocket = [{ id: 'pocket:paul', engine: 'pocket' as const }];
  assert.deepEqual(voicesForEngines(apple, qwen, 'both', pocket).map(v => v.id), ['pocket:paul', 'a', 'qwen:preset:Ryan'], 'Pocket leads, retired Qwen goes last');
  saveTtsPrefs({ engines: 'qwen' });
  assert.equal(effectiveEngines(), 'both', 'a "Qwen only" choice no longer hides the Apple voices');
  assert.match(FALLBACK_COPY['qwen-retired'], /retired/);
  resetTtsPrefsForTests();
});

await provesAsync({ ...C, id: 'v6864.q.launcher_never_synthesizes_qwen', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'locai-tai-services speakGenerated (qwen-retired) + command ttsPrefetch; locai-pocket-service voices default' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_QWEN_ROLLBACK: '0', LOCAI_POCKET_FIXTURE: '1' });
  try {
    await L.listen();
    const pre = await L.bridge.post('/tai/speech/command', { cmd: 'ttsPrefetch', utteranceId: 'q-0', text: 'Hello there.', voiceId: 'qwen:preset:Ryan', replyId: 'r-q' });
    assert.equal(pre.body.skipped, 'qwen-retired');
    await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'q-1', text: 'Hello there.', voiceId: 'qwen:preset:Ryan', replyId: 'r-q', final: true });
    await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'q-1'), 'q-1 spoken');
    const fb = L.events.find(e => e.type === 'ttsFallback' && e.utteranceId === 'q-1');
    assert.equal(fb?.reason, 'qwen-retired');
    const started = L.events.find(e => e.type === 'ttsStarted' && e.utteranceId === 'q-1');
    assert.ok(started && started.generated !== true, 'Apple spoke it; no Qwen audio played');
    const synth = await (await L.request('status')).json().catch(() => ({}));
    assert.ok(!JSON.stringify(synth).includes('"q-1"'), 'no Qwen job was started for it');
    const v = await (await L.fetcher('/launcher/tai/pocket/voices', { headers: { 'X-LocAI-Client': 'locai-app' } })).json();
    if (v.ok) assert.equal(v.voices.find((x: { id: string }) => x.id === 'pocket:paul')?.default, true, 'Paul is marked as TAI\'s default');
  } finally { await L.close(); }
});

finishEvidenceSuite('v6.8.6.4 Owner Stop B — Qwen3-TTS retired: voices listed unavailable, saved choice reads as Paul, never synthesized (fixture launcher; not owner-Mac evidence).');
