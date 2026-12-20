// v6.8.6.6 final corrective — attribute speech to the engine that actually made it. `speechSource: apple-native` names the speech
// TRANSPORT; Pocket or Qwen can be the engine behind it. A transcript says who spoke from the playback report for that reply (engine,
// voice, and for an Apple fallback its reason), says so plainly when no report has arrived, and never treats a buffered event replayed
// when the stream connected as this session's own. Pure label logic + the real launcher's replay marking + the adapter's ownership rule.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { speechLabel, transcriptLines, type TaiSessionV1, type TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { fallbackIsCurrent } from '../../src/utils/tai/appleSpeechAdapter';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6866.one_voice'] };
const turn = (playback?: TaiAssistantTurnV1['speechPlayback']): TaiAssistantTurnV1 => ({ id: 'a-r1', role: 'assistant', responseId: 'r1', source: 'qwen-local', speechSource: 'apple-native', generatedText: 'Hello.', heardText: 'Hello.', heardMs: 900, delivery: 'heard', startedAt: 1, updatedAt: 2, ...(playback ? { speechPlayback: playback } : {}) } as unknown as TaiAssistantTurnV1);
const noteOf = (t: TaiAssistantTurnV1) => transcriptLines({ turns: [t] } as unknown as TaiSessionV1)[0].note;

proves({ ...C, id: 'v6866.attr.label_follows_the_playback_report_not_the_transport', evidence: 'production-behavior', sourceRef: 'sessionProtocol.speechLabel / transcriptLines' }, () => {
  // The transport says apple-native; Pocket spoke. The transcript must not say Apple.
  const pocket = noteOf(turn({ gapsMs: [], sentences: 1, spokenBy: 'pocket', spokenVoice: 'Kyutai Pocket TTS · jean' }));
  assert.match(pocket, /spoken by Kyutai Pocket TTS · jean/); assert.doesNotMatch(pocket, /Apple speech/);
  // An Apple fallback says why.
  assert.match(noteOf(turn({ gapsMs: [], sentences: 1, spokenBy: 'apple-fallback', appleFallback: { reason: 'slow-first-audio', atMs: 1500 } })), /Apple speech \(fallback: slow-first-audio\)/);
  assert.match(speechLabel(turn({ gapsMs: [], sentences: 1, spokenBy: 'apple-unannounced' })), /no fallback was reported/);
  assert.match(speechLabel(turn({ gapsMs: [], sentences: 1, spokenBy: 'mixed', appleFallback: { reason: 'worker-crash', atMs: 10 } })), /mixed voices \(Apple fallback: worker-crash\)/);
  assert.equal(speechLabel(turn({ gapsMs: [], sentences: 0, spokenBy: 'none' })), 'no audio heard');
  assert.equal(speechLabel(turn({ gapsMs: [], sentences: 1, spokenBy: 'unknown' })), 'speech engine not reported');
  // No report yet: the transcript says the engine is not yet reported; it never claims one from the transport.
  const none = noteOf(turn());
  assert.match(none, /engine not yet reported/); assert.doesNotMatch(none, /spoken by/);
});

proves({ ...C, id: 'v6866.attr.replayed_or_other_reply_is_not_this_session', evidence: 'production-behavior', sourceRef: 'appleSpeechAdapter.fallbackIsCurrent' }, () => {
  assert.equal(fallbackIsCurrent({ replyId: 'apple-r1-7uic1t' }, 'apple-r1-7uic1t'), true);
  assert.equal(fallbackIsCurrent({}, 'apple-r1-7uic1t'), true, 'an event with no reply id still belongs to the utterance this reply spoke');
  assert.equal(fallbackIsCurrent({ replyId: 'apple-r1-OLD' }, 'apple-r1-7uic1t'), false, 'another reply\'s fallback is never attributed here');
  assert.equal(fallbackIsCurrent({ replyId: 'apple-r1-7uic1t', replayed: true }, 'apple-r1-7uic1t'), false, 'a buffered event replayed at connect is history, even with a matching id');
});

await provesAsync({ ...C, id: 'v6866.attr.launcher_marks_buffered_events_as_replayed', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'locai-tai-services /tai/speech/events backlog replay' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1', LOCAI_POCKET_FIXTURE_BEHAVE: 'slow-first' });
  const ac = new AbortController();
  try {
    // No one is subscribed: the held sentence (ttsHeld, with its reason and reply; v6.8.8.9 s5: no Apple fallback) is buffered by the launcher.
    await L.bridge.post('/tai/speech/launch', {}); await L.bridge.post('/tai/speech/command', { cmd: 'start' });
    await L.fetcher('/launcher/tai/pocket/warm', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-LocAI-Client': 'locai-app' }, body: JSON.stringify({ voiceId: 'pocket:jean' }) });
    await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'h1', replyId: 'apple-r1-old', voiceId: 'pocket:jean', fallbackVoiceId: 'fixture.voice.ava', text: 'This one is slow to start.', whenNotReady: 'wait', firstAudioMs: 400, waitMs: 400, final: true });
    await new Promise(r => setTimeout(r, 3500));
    const res = await L.fetcher('/launcher/tai/speech/events', { headers: { 'X-LocAI-Client': 'locai-app' }, signal: ac.signal });
    const reader = res.body!.getReader(), dec = new TextDecoder(); let buf = ''; const seen: Array<Record<string, unknown>> = [];
    const pump = (async () => { for (;;) { const { value, done } = await reader.read(); if (done) return; buf += dec.decode(value); let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line.trim()) seen.push(JSON.parse(line)); } } })().catch(() => undefined);
    await until(() => seen.some(e => e.type === 'ttsHeld'), 'the buffered held-sentence event is replayed');
    const fb = seen.find(e => e.type === 'ttsHeld')!;
    assert.equal(fb.replayed, true, 'a buffered event is marked replayed'); assert.equal(fb.reason, 'slow-first-audio'); assert.equal(fb.replyId, 'apple-r1-old');
    // An event that happens after the subscriber is connected is live: not marked.
    await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'h2', replyId: 'apple-r1-new', voiceId: 'pocket:jean', fallbackVoiceId: 'fixture.voice.ava', text: 'Another slow one.', whenNotReady: 'wait', firstAudioMs: 400, waitMs: 400, final: true });
    await until(() => seen.some(e => e.type === 'ttsHeld' && e.utteranceId === 'h2'), 'the live held-sentence event');
    assert.equal(seen.find(e => e.type === 'ttsHeld' && e.utteranceId === 'h2')!.replayed, undefined, 'a live event is not marked');
    void pump;
  } finally { ac.abort(); await L.close(); }
});

finishEvidenceSuite('v6.8.6.6 final corrective: voice attribution');
