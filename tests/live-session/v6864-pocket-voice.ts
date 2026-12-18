// v6.8.6.4 Gate 6 — Kyutai Pocket TTS through the REAL launcher speech path (locai-tai-services speakGenerated → pocket
// service → fixture Pocket worker → fixture LocAI Voice). Proves: Pocket speaks with an honest receipt; not ready → the sentence is held as text (v6.8.8.9 s5: no Apple voice stands in);
// never a switch mid-reply; Stop/barge-in halts generation and
// playback and the worker serves the next reply; the manifest's voices, missing ones and licences; the echo route is
// passed through and reported. Fixture only: nothing here is evidence about the owner's Mac (the probe kit is).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { readPocketManifest, POCKET_VOICE_PACK } from '../../scripts/locai-pocket-service.mjs';
import { voiceMenu, isPocketVoice, isGeneratedVoice, engineOfVoice } from '../../src/utils/tai/ttsPrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6864.pocket_voice' } as const;
/** until() takes a synchronous check; these read the launcher, so they need their own async wait. */
const untilAsync = async (f: () => Promise<boolean>, label: string, ms = 4000) => { const end = Date.now() + ms; while (!(await f())) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 20)); } };
const pocket = (L: Awaited<ReturnType<typeof ttsLauncher>>, path: string, body?: unknown) => L.fetcher(`/launcher/tai/pocket/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).then(r => r.json());

await provesAsync({ ...C, id: 'v6864.p.manifest_voices_missing_and_licences', evidence: ['production-behavior'], sourceRef: 'locai-pocket-service readPocketManifest + /tai/pocket/voices' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-manifest-'));
  const f = join(dir, 'pocket-voices.json');
  writeFileSync(f, JSON.stringify({ engine: { python: '~/locai-pocket/.venv/bin/python', version: '4.0.1', language: 'english_2026-10' }, voiceLicensesVerified: false,
    voices: [{ id: 'jane' }, { id: 'jean' }, { id: 'vera', installed: false }, 'paul'] }));
  const m = readPocketManifest(f, '/Users/fixture');
  assert.equal(m.ok, true); assert.equal(m.version, '4.0.1'); assert.equal(m.python, '/Users/fixture/locai-pocket/.venv/bin/python');
  assert.deepEqual(m.voices.map((v: { id: string; installed: boolean }) => [v.id, v.installed]), [['jane', true], ['jean', true], ['vera', false], ['paul', true]]);
  assert.equal(m.voices.find((v: { id: string }) => v.id === 'jean').nonCommercial, true, 'jean (EARS) is CC BY-NC: personal use only');
  assert.equal(m.voiceLicensesVerified, false);
  assert.equal(readPocketManifest(join(dir, 'nope.json')).code, 'no-manifest');
  // v6.8.8 Gate T (item 2): the pack is Kyutai's 21 English presets; the v6.8.6.4 nine lead it, in the same order.
  assert.deepEqual(POCKET_VOICE_PACK.slice(0, 9).map(v => v.id), ['paul', 'charles', 'jean', 'michael', 'jane', 'anna', 'eve', 'mary', 'vera']); assert.equal(POCKET_VOICE_PACK.length, 21);
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1', LOCAI_POCKET_FIXTURE_BEHAVE: 'missing-voice:vera' });
  try {
    const v = await pocket(L, 'voices');
    assert.equal(v.ok, true); assert.match(v.credit, /Kyutai Pocket TTS \(CC BY 4\.0\)/);
    assert.equal(v.voices.find((x: { id: string }) => x.id === 'pocket:vera').installed, false, 'a listed but missing voice is said so');
    assert.equal(v.voices.find((x: { id: string }) => x.id === 'pocket:jane').licenseVerified, false);
    assert.equal((await pocket(L, 'readiness?voiceId=pocket:vera')).state, 'unavailable');
  } finally { await L.close(); }
  // The menu: installed Pocket voices lead; Apple stays (the fallback). v6.8.6.6 Gate 5d: no Qwen voices.
  const menu = voiceMenu([{ id: 'apple.ava', engine: 'apple' as const }], [{ id: 'pocket:jane', engine: 'pocket' as const }]);
  assert.deepEqual(menu.map(x => x.id), ['pocket:jane', 'apple.ava']);
  assert.ok(isPocketVoice('pocket:jane') && isGeneratedVoice('pocket:jane') && engineOfVoice('pocket:jane') === 'pocket' && !isPocketVoice('pocket:../x'));
});

await provesAsync({ ...C, id: 'v6864.p.speaks_in_pocket_with_honest_receipt', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'speakGenerated (pocket) → pocket.synthesize → playAudio(engine) → fixture Voice ttsStarted' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1' });
  try {
    await L.listen();
    assert.equal((await pocket(L, 'readiness?voiceId=pocket:jane')).state, 'cold');
    assert.equal((await pocket(L, 'warm', { voiceId: 'pocket:jane' })).ok, true);
    assert.equal((await pocket(L, 'readiness?voiceId=pocket:jane')).state, 'ready', 'ready = the worker really has the model and voice loaded');
    await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'pk1', replyId: 'reply-pk', voiceId: 'pocket:jane', fallbackVoiceId: 'fixture.voice.ava', text: 'Hello from my new voice.', whenNotReady: 'apple', final: true });
    await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'pk1'), 'pocket sentence ended');
    const started = L.events.find(e => e.type === 'ttsStarted' && e.utteranceId === 'pk1')!;
    assert.equal(started.voiceId, 'pocket-tts'); assert.equal(started.voiceLabel, 'Kyutai Pocket TTS', 'LocAI Voice says which engine produced the audio');
    assert.ok(!L.events.some(e => e.type === 'ttsFallback'));
    const st = await pocket(L, 'status');
    const rec = st.receipts.find((r: { utteranceId?: string }) => r.utteranceId === 'pk1');
    assert.equal(rec.engine, 'pocket'); assert.equal(rec.voice, 'jane'); assert.equal(rec.outcome, 'completed'); assert.equal(typeof rec.ttfaMs, 'number');
    assert.equal(rec.spokenBy, 'pocket', 'spoken by Pocket only because Pocket audio actually played');
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6864.p.not_ready_is_held_as_text_and_no_apple_voice_speaks_any_of_the_reply', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'speakGenerated: a Pocket voice not ready in time → ttsHeld (text), never ttsFallback or an Apple speak (v6.8.8.9 s5 0.1e)' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1', LOCAI_POCKET_FIXTURE_BEHAVE: 'slow-load' });
  try {
    await L.listen(); await L.bridge.post('/tai/speech/command', { cmd: 'start' });
    // the adapter's own fields now: whenNotReady 'wait'; even a caller that still sends 'apple' gets no Apple voice
    for (const [id, when] of [['cold1', 'wait'], ['cold2', 'apple']] as const)
      await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: id, replyId: `reply-${id}`, voiceId: 'pocket:anna', fallbackVoiceId: 'fixture.voice.ava', text: 'This reply starts before the voice is loaded.', whenNotReady: when, waitMs: 300, firstAudioMs: 300, final: true });
    await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'cold1') && L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'cold2'), 'both sentences ended', 6000);
    for (const id of ['cold1', 'cold2']) {
      const held = L.events.find(e => e.type === 'ttsHeld' && e.utteranceId === id);
      assert.ok(held, `${id}: held as text`); assert.equal(typeof held.reason, 'string');
      assert.equal(L.events.find(e => e.type === 'ttsEnded' && e.utteranceId === id)?.held, true, `${id}: ended as a held sentence`);
      assert.ok(!L.events.some(e => e.type === 'ttsFallback' && e.utteranceId === id), `${id}: no fallback event`);
      assert.ok(!L.events.some(e => e.type === 'ttsStarted' && e.utteranceId === id && e.voiceId === 'fixture.voice.ava'), `${id}: the Apple voice never spoke it`);
    }
    const st = await pocket(L, 'status');
    for (const id of ['cold1', 'cold2']) { const rec = st.receipts.find((r: { utteranceId?: string }) => r.utteranceId === id); assert.ok(!rec || rec.spokenBy !== 'pocket' && rec.spokenBy !== 'apple', '"requested Pocket" is never shown as spoken'); }
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6864.p.first_reply_waits_bounded_for_warming_pocket_and_a_miss_is_text_not_apple', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'speakGenerated first reply waits (waitMs) for a Pocket voice already warming; a miss is held as text (v6.8.8.9 s5 0.1e)' }, async () => {
  const speak = (L: Awaited<ReturnType<typeof ttsLauncher>>, id: string, rid: string, extra = {}) => L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: id, replyId: rid, voiceId: 'pocket:anna', fallbackVoiceId: 'fixture.voice.ava', text: 'Hello there.', whenNotReady: 'wait', waitMs: 4000, firstAudioMs: 3000, final: true, ...extra });
  const ended = (L: Awaited<ReturnType<typeof ttsLauncher>>, id: string) => until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === id), `${id} ended`, 6000);
  const voiceOf = (L: Awaited<ReturnType<typeof ttsLauncher>>, id: string) => L.events.filter(e => e.type === 'ttsStarted' && e.utteranceId === id).at(-1)?.voiceId;
  let warmP: Promise<unknown> = Promise.resolve();
  // 1. warms within the bound (fixture load 1200 ms, bound 4000): the first reply is spoken by Pocket, no fallback.
  let L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1', LOCAI_POCKET_FIXTURE_BEHAVE: 'slow-load' });
  try {
    await L.listen(); await L.bridge.post('/tai/speech/command', { cmd: 'start' });
    warmP = pocket(L, 'warm', { voiceId: 'pocket:anna' }).catch(() => null);   // what LocAI's start does (the warm walk)
    await untilAsync(async () => (await pocket(L, 'readiness?voiceId=pocket:anna')).state === 'warming', 'warming');
    await speak(L, 'w1', 'r-w1'); await ended(L, 'w1');
    assert.equal(voiceOf(L, 'w1'), 'pocket-tts'); assert.ok(!L.events.some(e => e.type === 'ttsFallback'), 'no Apple fallback');
  } finally { await warmP; await L.close(); }
  // 2. does not warm within the bound (300 ms vs 1200 ms): the sentence is held as text after the bound, never Apple; once warm, the next reply is Pocket.
  L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1', LOCAI_POCKET_FIXTURE_BEHAVE: 'slow-load' });
  try {
    await L.listen(); await L.bridge.post('/tai/speech/command', { cmd: 'start' });
    warmP = pocket(L, 'warm', { voiceId: 'pocket:anna' }).catch(() => null);
    await untilAsync(async () => (await pocket(L, 'readiness?voiceId=pocket:anna')).state === 'warming', 'warming');
    const t0 = Date.now(); await speak(L, 'b1', 'r-b1', { waitMs: 300, firstAudioMs: 300 });
    await until(() => L.events.some(e => e.type === 'ttsHeld' && e.utteranceId === 'b1'), 'held after the bound');
    const dt = Date.now() - t0; assert.ok(dt >= 250 && dt < 1100, `held after the bound (${dt} ms)`);
    await ended(L, 'b1'); assert.equal(voiceOf(L, 'b1'), undefined, 'nothing of it was spoken'); assert.ok(!L.events.some(e => e.type === 'ttsFallback'), 'no Apple fallback');
    await untilAsync(async () => (await pocket(L, 'readiness?voiceId=pocket:anna')).state === 'ready', 'warm');
    await speak(L, 'b2', 'r-b2'); await ended(L, 'b2'); assert.equal(voiceOf(L, 'b2'), 'pocket-tts', 'she speaks from the next one');
  } finally { await warmP; await L.close(); }
});

await provesAsync({ ...C, id: 'v6864.p.stop_halts_generation_and_playback_worker_stays_ready', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'interrupt → abortGenerated → pocket cancel at next chunk; next reply on the same warm worker' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1' });
  try {
    await L.listen();
    await pocket(L, 'warm', { voiceId: 'pocket:paul' });
    await L.bridge.post('/tai/speech/command', { cmd: 'start' });
    const long = 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty.';
    await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'stop1', replyId: 'reply-stop', voiceId: 'pocket:paul', fallbackVoiceId: 'fixture.voice.ava', text: long, whenNotReady: 'apple' });
    await until(() => L.events.some(e => e.type === 'ttsProgress' && e.utteranceId === 'stop1'), 'playing');
    await L.bridge.post('/tai/speech/command', { cmd: 'interrupt', cause: 'stop-control' });
    await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'stop1'), 'stopped');
    assert.equal(L.events.find(e => e.type === 'ttsEnded' && e.utteranceId === 'stop1')!.completed, false);
    const progressAfterStop = () => L.events.filter(e => e.type === 'ttsProgress' && e.utteranceId === 'stop1').length;
    const n = progressAfterStop(); await new Promise(r => setTimeout(r, 300));
    assert.equal(progressAfterStop(), n, 'no queued chunk plays after Stop');
    await untilAsync(async () => { const r = (await pocket(L, 'status')).receipts.find((x: { utteranceId?: string }) => x.utteranceId === 'stop1'); return r?.outcome === 'cancelled'; }, 'generation cancelled');
    assert.equal((await pocket(L, 'readiness?voiceId=pocket:paul')).state, 'ready', 'the worker stays loaded');
    await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'next1', replyId: 'reply-next', voiceId: 'pocket:paul', fallbackVoiceId: 'fixture.voice.ava', text: 'Ready again.', whenNotReady: 'apple', final: true });
    await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'next1'), 'next reply');
    assert.equal(L.events.find(e => e.type === 'ttsStarted' && e.utteranceId === 'next1')?.voiceId, 'pocket-tts', 'the next reply speaks in Pocket without a restart');
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6864.p.echo_route_passed_and_reported', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'start {voiceProcessing, playbackRoute} → fixture Voice → ttsStarted.playbackRoute + retained-stats' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1' });
  try {
    await L.listen();
    await pocket(L, 'warm', { voiceId: 'pocket:eve' });
    await L.bridge.post('/tai/speech/command', { cmd: 'start', voiceProcessing: true, playbackRoute: 'listening' });
    await until(() => L.events.some(e => e.type === 'micStarted'), 'capture started');
    await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'echo1', replyId: 'reply-echo', voiceId: 'pocket:eve', fallbackVoiceId: 'fixture.voice.ava', text: 'Echo route test.', whenNotReady: 'apple', final: true });
    await until(() => L.events.some(e => e.type === 'ttsStarted' && e.utteranceId === 'echo1'), 'started');
    assert.equal(L.events.find(e => e.type === 'ttsStarted' && e.utteranceId === 'echo1')!.playbackRoute, 'listening');
    const stats = await L.fetcher('/launcher/tai/speech/retained-stats', { headers: { 'X-LocAI-Client': 'locai-app' } }).then(r => r.json());
    assert.deepEqual({ vp: stats.voiceProcessing?.enabled, route: stats.playbackRoute }, { vp: true, route: 'listening' }, 'voice processing ENABLED (not just requested) and the route actually used');
  } finally { await L.close(); }
});

finishEvidenceSuite('v6.8.6.4 Gate 6 Kyutai Pocket TTS · launcher path with fixture worker and fixture LocAI Voice · $0');
