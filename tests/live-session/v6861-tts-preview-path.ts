// v6.8.6.1 Voice Studio repair — the Preview path. (1) Unknown cache discovery no longer stops Preview before the
// worker: plan() attempts the preferred not-confirmed-absent model, so the worker's own resolver/loader reports the real
// error (a model confirmed absent by both resolvers is still skipped, mergeTtsModelFacts). (2) A preview sentence longer than one native call may carry plays
// through the real launcher → supervisor (256 KiB argument cap per call) → fixture LocAI Voice in ordered chunks. Fixture TTS backend and fixture Voice:
// no MLX, no audible playback, no Mac acceptance.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTtsService, TTS_MODELS, TTS_SAMPLE_RATE } from '../../scripts/locai-tts-service.mjs';
import { MAX_ARGS_BYTES } from '../../scripts/tai-native/supervisor.mjs';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await provesAsync({ claim: ['v6861.tts_host'], id: 'v6861.preview.unknown_discovery_attempts_worker', evidence: 'production-behavior', sourceRef: 'locai-tts-service plan()/modelFor with real filesystem discovery' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-preview-plan-'));
  let cache = join(dir, 'not-a-cache');
  const env = (k: string) => k === 'HF_HUB_CACHE' ? cache : k === 'LOCAI_TTS_PYTHON' ? join(dir, 'missing-python') : undefined;
  const service = createTtsService({ selfRoot: process.cwd(), envValue: env, voicesDir: join(dir, 'voices') });
  try {
    assert.ok((await service.models(true)).filter(m => m.role === 'custom').every(m => m.downloaded === null), 'precondition: discovery unknown');
    const p = await service.plan('qwen:preset:Ryan', 'Hello there.');
    assert.equal(p.error, undefined, 'unknown discovery does not block the attempt');
    assert.equal(p.req.repo, TTS_MODELS.find(m => m.role === 'custom' && m.preferred)!.repo, 'the preferred CustomVoice model is tried');
    // The attempt reaches the worker layer, whose own error is what the owner sees (here: no interpreter on Linux).
    await assert.rejects(service.synthesize({ voiceId: 'qwen:preset:Ryan', text: 'Hello there.' }, () => undefined), (e: Error) => /No interpreter/.test(e.message) && !/discovery is unavailable/i.test(e.message));
  } finally { service.shutdown(); rmSync(dir, { recursive: true, force: true }); }
});

const L = await ttsLauncher('all-downloaded');
try {
  await provesAsync({ claim: ['v6861.tts_host'], id: 'v6861.preview.long_sentence_chunked_under_args_cap', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'POST /tai/tts/preview play:true → playPreview chunked playAudio → supervisor (256 KiB args) → fixture LocAI Voice' }, async () => {
    await L.listen();
    const text = Array.from({ length: 70 }, (_, i) => ['so', 'we', 'go', 'on', 'and', 'it', 'is', 'ok'][i % 8]).join(' ') + '.';   // 70 words, < 400 characters
    const words = text.split(/\s+/).length, rawBytes = Math.round(words * 0.32 * TTS_SAMPLE_RATE) * 2;
    assert.ok(Math.ceil(rawBytes / 3) * 4 > MAX_ARGS_BYTES, 'precondition: one call could not carry this preview');
    const r = await L.request('preview', { voiceId: 'qwen:preset:Ryan', text, play: true });
    const body = await r.json();
    assert.equal(r.status, 200, JSON.stringify(body).slice(0, 300));
    await until(() => L.events.some(e => e.type === 'ttsEnded' && String(e.utteranceId).startsWith('tts-preview-') && e.completed === true), 'preview played to completion', 20000);
    const started = L.events.find(e => e.type === 'ttsStarted' && String(e.utteranceId).startsWith('tts-preview-'));
    assert.equal(started?.generated, true);
    assert.equal(L.events.find(e => e.type === 'ttsEnded' && String(e.utteranceId).startsWith('tts-preview-'))?.heardText, text, 'the whole sentence, once');
    // The default Voice Studio sentence (the owner's reference line) is itself over the cap at fixture length.
    const line = "Yo dawg, it's TAI. I have been looking forward to this. What are we getting into today?";
    assert.ok(Math.ceil(Math.round(line.split(/\s+/).length * 0.32 * TTS_SAMPLE_RATE) * 2 / 3) * 4 > MAX_ARGS_BYTES, 'precondition: the reference line exceeds one call');
    const before = L.events.length;
    const r2 = await L.request('preview', { voiceId: 'qwen:preset:Ryan', text: line, play: true });
    assert.equal(r2.status, 200, (await r2.text()).slice(0, 300));
    await until(() => L.events.slice(before).some(e => e.type === 'ttsEnded' && e.completed === true && e.heardText === line), 'reference line played', 20000);
  });
} finally { await L.close(); }

finishEvidenceSuite('v6861-tts-preview-path');
