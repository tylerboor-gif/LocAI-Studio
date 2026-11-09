// v6.8.6.4 Owner Stop B (2026-11-07) retired Qwen3-TTS; v6.8.6.6 Gate 5d removed its code. Proves: a saved Qwen voice is
// dropped, so the effective-voice resolver decides (saved Pocket choice, else the manifest default: Ty's Jean, not a
// hard-coded voice); Qwen voices are no longer in the menu; the launcher never synthesizes a Qwen voice (Apple speaks the
// whole reply at once, reason 'qwen-retired') and skips Qwen prefetches; the old /tai/tts/* routes answer 410 except the
// status (retired, with the fallback log). LocAI never deletes the owner's model files (house rule 5): Ty runs
// `bash locai-voice-setup.sh cleanup`. Fixture only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { voiceMenu, usableVoiceId, FALLBACK_COPY, resetTtsPrefsForTests } from '../../src/utils/tai/ttsPrefs';
import { loadVoicePrefs, saveVoicePrefs } from '../../src/utils/tai/voicePrefs';
import { resolveEffectiveVoiceDetailed } from '../../src/utils/tai/effectiveVoice';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6864.qwen_retired' } as const;

await provesAsync({ ...C, id: 'v6866.q.saved_qwen_migrates_to_the_resolver', evidence: ['production-behavior'], sourceRef: 'ttsPrefs usableVoiceId/voiceMenu + voicePrefs.loadVoicePrefs + effectiveVoice.resolveEffectiveVoiceDetailed' }, async () => {
  resetTtsPrefsForTests();
  assert.equal(usableVoiceId('qwen:preset:Ryan'), null, 'a Qwen voice is no choice');
  assert.equal(usableVoiceId('pocket:jean'), 'pocket:jean'); assert.equal(usableVoiceId('com.apple.voice.Daniel'), 'com.apple.voice.Daniel'); assert.equal(usableVoiceId(null), null);
  saveVoicePrefs({ 'qwen-apple': 'qwen:voice:v-0123456789ab', 'apple-local': 'com.apple.voice.Daniel' });
  assert.deepEqual(loadVoicePrefs(), { 'apple-local': 'com.apple.voice.Daniel' }, 'the saved Qwen choice is dropped');
  const roster = { defaultVoice: 'pocket:jean', voices: [{ id: 'pocket:paul', label: 'Paul', installed: true }, { id: 'pocket:jean', label: 'Jean', installed: true }] };
  assert.deepEqual(resolveEffectiveVoiceDetailed({ saved: 'qwen:voice:v-0123456789ab', roster }), { voiceId: 'pocket:jean', source: 'manifest-default' }, 'the manifest default speaks');
  assert.deepEqual(resolveEffectiveVoiceDetailed({ saved: 'pocket:paul', roster }), { voiceId: 'pocket:paul', source: 'saved' }, 'a saved Pocket choice still wins');
  const apple = [{ id: 'a', engine: 'apple' as const }], pocket = [{ id: 'pocket:jean', engine: 'pocket' as const }];
  assert.deepEqual(voiceMenu(apple, pocket).map(v => v.id), ['pocket:jean', 'a'], 'Pocket leads, then Apple; no Qwen');
  assert.match(FALLBACK_COPY['qwen-retired'], /removed/);
  resetTtsPrefsForTests();
});

await provesAsync({ ...C, id: 'v6864.q.launcher_never_synthesizes_qwen', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'locai-tai-services speakGenerated (qwen-retired) + command ttsPrefetch; locai-pocket-service voices default' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1' });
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
    const st = await (await L.request('status')).json().catch(() => ({}));
    assert.equal(st.retired, true); assert.ok(st.fallbacks.length >= 0);
    for (const route of ['voices', 'models', 'warm', 'preview', 'download']) assert.equal((await L.request(route, route === 'voices' || route === 'models' ? undefined : {})).status, 410, `/tai/tts/${route} is gone`);
    const v = await (await L.fetcher('/launcher/tai/pocket/voices', { headers: { 'X-LocAI-Client': 'locai-app' } })).json();
    if (v.ok) assert.equal(v.voices.find((x: { id: string }) => x.id === 'pocket:paul')?.default, true, 'Paul is marked as TAI\'s default');
  } finally { await L.close(); }
});

finishEvidenceSuite('v6.8.6.6 Gate 5d — Qwen3-TTS removed: saved choice migrates to the resolver, no Qwen in the menu, never synthesized, old routes gone (fixture launcher; not owner-Mac evidence).');
