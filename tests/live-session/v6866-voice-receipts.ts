// v6.8.6.6 Gate 1a/1c/1d — one voice in charge, measured. Every generated sentence's receipt carries three separate
// timings (waiting for the worker, synthesis, playback start), Pocket's thread count and whether Qwen was generating; a
// missed first-audio limit says where the time went (still waiting for the worker, or synthesizing) and from when the
// limit was counted; after Stop nothing of the stopped reply plays. Fixture Pocket twin and fixture LocAI Voice through
// the real launcher speech path. The real numbers come from the owner's Mac (ready-a). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6866.one_voice' };
type Receipt = { utteranceId?: string; outcome?: string; spokenBy?: string; warmAtEnqueue?: boolean; timings?: { waitForWorkerMs?: number; synthesisMs?: number; playbackStartMs?: number }; pocketThreads?: number; qwenChatActiveAtStart?: boolean; slowPhase?: string; deadlineFrom?: string; fallbackReason?: string };
const pk = async (L: Awaited<ReturnType<typeof ttsLauncher>>, path: string) => (await L.fetcher(`/launcher/tai/pocket/${path}`, { headers: { 'X-LocAI-Client': 'locai-app' } })).json();
const receipt = async (L: Awaited<ReturnType<typeof ttsLauncher>>, id: string): Promise<Receipt | undefined> => ((await pk(L, 'status')).receipts as Receipt[]).find(r => r.utteranceId === id);

await provesAsync({ ...C, id: 'v6866.g1a.receipt_has_three_timings_threads_and_engine', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'speakGenerated → noteTimings; pocket synthesize (dispatchedAt, firstChunkAt, threads, qwenChatActiveAtStart)' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1' });
  try {
    await L.listen(); await L.bridge.post('/tai/speech/command', { cmd: 'start' });
    await L.fetcher('/launcher/tai/pocket/warm', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-LocAI-Client': 'locai-app' }, body: JSON.stringify({ voiceId: 'pocket:jean' }) });
    await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'u1', replyId: 'r1', voiceId: 'pocket:jean', fallbackVoiceId: 'fixture.voice.ava', text: 'Hello Ty, the parking is booked.', whenNotReady: 'apple', final: true });
    await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'u1'), 'spoken');
    const r = (await receipt(L, 'u1'))!;
    assert.equal(r.spokenBy, 'pocket'); assert.equal(r.warmAtEnqueue, true); assert.equal(r.outcome, 'completed');
    const t = r.timings!;
    for (const k of ['waitForWorkerMs', 'synthesisMs', 'playbackStartMs'] as const) assert.ok(typeof t[k] === 'number' && t[k]! >= 0, `${k} recorded (${t[k]})`);
    assert.equal(r.pocketThreads, 4, 'Pocket\'s torch thread count is on the receipt');
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6866.g1c.slow_first_audio_is_held_as_text_and_says_where_the_time_went', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'speakGenerated deadline → slowPhase/deadlineFrom → held as text with reason (v6.8.8.9 s5: no Apple fallback)' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1', LOCAI_POCKET_FIXTURE_BEHAVE: 'slow-first' });
  try {
    await L.listen(); await L.bridge.post('/tai/speech/command', { cmd: 'start' });
    await L.fetcher('/launcher/tai/pocket/warm', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-LocAI-Client': 'locai-app' }, body: JSON.stringify({ voiceId: 'pocket:jean' }) });
    await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 's1', replyId: 'rs', voiceId: 'pocket:jean', fallbackVoiceId: 'fixture.voice.ava', text: 'This one is slow to start.', whenNotReady: 'wait', final: true, firstAudioMs: 1500, waitMs: 1500 });
    await until(() => L.events.some(e => e.type === 'ttsHeld' && e.utteranceId === 's1'), 'held as text', 8000);
    const fb = L.events.find(e => e.type === 'ttsHeld' && e.utteranceId === 's1')!;
    assert.equal(fb.reason, 'slow-first-audio', 'the held sentence states its reason');
    assert.ok(!L.events.some(e => e.type === 'ttsFallback'), 'no Apple fallback');
    const r = (await receipt(L, 's1'))!;
    assert.equal(r.spokenBy, 'text-only'); assert.equal(r.held, 'slow-first-audio');
    assert.equal(r.slowPhase, 'synthesizing', 'the worker had started: the time went to synthesis, not to waiting');
    assert.equal(r.deadlineFrom, 'due');
    assert.ok(typeof r.timings?.waitForWorkerMs === 'number');
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6866.g1d.after_stop_nothing_of_the_stopped_reply_plays', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'speakGenerated stoppedReplies; abortGenerated on stop' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1' });
  try {
    await L.listen(); await L.bridge.post('/tai/speech/command', { cmd: 'start' });
    await L.fetcher('/launcher/tai/pocket/warm', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-LocAI-Client': 'locai-app' }, body: JSON.stringify({ voiceId: 'pocket:jean' }) });
    const say = (u: string, r: string, text: string, final = false) => L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: u, replyId: r, voiceId: 'pocket:jean', fallbackVoiceId: 'fixture.voice.ava', text, whenNotReady: 'apple', final });
    await say('a1', 'long', 'Here is the first part of a long answer about parking in Chicago tonight.');
    await until(() => L.events.some(e => e.type === 'ttsStarted' && e.utteranceId === 'a1'), 'speaking');
    const stopAt = L.events.length;
    await L.bridge.post('/tai/speech/command', { cmd: 'stop' });
    await say('a2', 'long', 'And this late sentence of the stopped reply must never play.', true);
    // A new reply within a second of Stop speaks normally, in the selected voice.
    await say('b1', 'next', 'Okay, what next?', true);
    await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'b1'), 'the new reply spoke', 8000);
    const after = L.events.slice(stopAt);
    assert.ok(!after.some(e => (e.type === 'ttsStarted' || e.type === 'ttsFallback') && e.utteranceId === 'a2'), 'no queued or late chunk of the stopped reply played (Pocket or Apple)');
    assert.equal(after.filter(e => e.type === 'ttsStarted' && e.utteranceId === 'b1').length, 1, 'exactly one reply plays after Stop');
    assert.equal((await receipt(L, 'b1'))?.spokenBy, 'pocket');
  } finally { await L.close(); }
});

finishEvidenceSuite();
