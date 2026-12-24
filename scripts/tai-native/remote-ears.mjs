// ── scripts/tai-native/remote-ears.mjs (v6.8.8.13 session 1, A5) — one pair of ears (D56): the rules, written once ──
//
// While Ty talks to her in the iPhone app (v6.8.8.14), the phone has her ears: its sound comes to LocAI Voice as a stream of its own, and
// the Mac's microphone rests. LocAI Voice never picks another microphone on the phone's account, never changes the Mac's input,
// and never takes a resting microphone for a lost one: opening the iPhone pauses it as the Mac's own (Continuity) microphone, and
// LocAI used to read that as a microphone gone. When he is done, or the phone goes quiet for REMOTE_EARS_TIMEOUT_MS, the ears go
// back to the Mac as they were.
//
// The twin of Voice/InputChoice.swift `RemoteEars` (scripts/tai-native/voice-input-sim.mjs holds the two equal), read by the stand-in
// (fixture-broker.mjs) and by whoever sends the sound: house rule 22.

/** No sound from the phone for this long and the Mac has its ears back. Not 5 s (D56's first number): a phone on cellular can
 *  stall for longer in the middle of a sentence (Ty, 12-24). Every accepted piece of sound, a start and an end count as a sign of life. */
export const REMOTE_EARS_TIMEOUT_MS = 12_000;
/** After the ears come back his own microphone may still be waking (an iPhone takes seconds to be the Mac's microphone again): it is
 *  tried this often, for this long, before it counts as gone. */
export const REMOTE_RETURN_RETRY_MS = 1_000;
export const REMOTE_RETURN_GRACE_MS = 30_000;
/** The sound: 16 kHz, one channel, 16-bit little-endian, in order, at most this many bytes a piece (two seconds). */
export const REMOTE_AUDIO_RATE = 16_000;
export const REMOTE_AUDIO_CHANNELS = 1;
export const REMOTE_AUDIO_MAX_CHUNK_BYTES = 64 * 1024;
/** At the end of his sentence this much silence follows it to the recognizer, which gives its last words only once more sound comes. */
export const REMOTE_AUDIO_TAIL_MS = 1_000;

/** LocAI Voice's operations for the phone: asked by the launcher for a paired phone, never by a page (services.mjs `policy`): what comes in here
 *  is heard as him. */
export const REMOTE_OPERATIONS = Object.freeze(['holdForRemote', 'releaseFromRemote', 'remoteAudioStart', 'remoteAudioChunk', 'remoteAudioEnd']);
export const REMOTE_PROBLEMS = Object.freeze({
  'not-held': 'The phone does not have her ears, so its sound is not taken.',
  'not-started': 'The phone has not started sending sound.',
  'bad-format': 'Her ears take 16 kHz sound, one channel.',
  'bad-chunk': 'That is not a piece of 16-bit sound.',
  'chunk-too-large': 'A piece of sound is at most 64 KB.',
  'out-of-order': 'That piece of sound came late or twice.',
  'scribing': 'LocAI Voice is taking minutes with the Mac\'s microphone, so the phone cannot have her ears now.',
  'recognizer-not-ready': 'LocAI Voice could not start listening to the phone.',
  'remote-ears-held': 'The phone has her ears.',
});

/** What the Mac was doing when the phone took her ears: `idle`, `conversation` or `ambient` (listening for "Hey TIA").
 *  `timeoutMs`: tests may shorten the wait for a silent phone. */
export function createRemoteEars({ timeoutMs = REMOTE_EARS_TIMEOUT_MS } = {}) {
  let s;
  const fresh = () => ({ held: false, reason: '', since: 0, lastSign: 0, streaming: false, lastSeq: 0, chunks: 0, missed: 0, macWas: 'idle' });
  s = fresh();
  return {
    get held() { return s.held; }, get streaming() { return s.streaming; }, get macWas() { return s.macWas; }, get reason() { return s.reason; },
    facts: (now) => ({ held: s.held, reason: s.reason, heldMs: s.held ? Math.max(0, Math.round(now - s.since)) : 0, streaming: s.streaming, chunks: s.chunks, missed: s.missed, macWas: s.macWas }),
    /** The phone takes her ears. Taking them again is a sign of life and changes nothing the Mac was doing. */
    hold(reason, macWas, now) { if (!s.held) s = { ...fresh(), held: true, since: now, macWas }; s.reason = reason; s.lastSign = now; },
    /** The Mac's own capture ended (or began) while the phone holds her ears: what it goes back to changes with it. */
    macIs(what) { if (s.held) s.macWas = what; },
    /** The recognizer stopped: sound needs a new start. */
    recognizerStopped() { s.streaming = false; },
    /** How long until the ears go back by themselves; 0 is now; null when the phone does not have them. */
    msUntilRelease: (now) => (s.held ? Math.max(0, Math.round(timeoutMs - (now - s.lastSign))) : null),
    /** The ears go back. What the Mac does next: `resume` its conversation, `restart-ambient`, `stop` a capture that was only the
     *  phone's, or `nothing`; `not-held` when the phone did not have them. */
    release(captureRunning) {
      if (!s.held) return 'not-held';
      const was = s.macWas; s = fresh();
      return was === 'ambient' ? 'restart-ambient' : was === 'conversation' ? (captureRunning ? 'resume' : 'nothing') : captureRunning ? 'stop' : 'nothing';
    },
    /** Each answers null, or why not (a REMOTE_PROBLEMS code). */
    startAudio(sampleRate, channels, now) {
      if (!s.held) return 'not-held';
      if (sampleRate !== REMOTE_AUDIO_RATE || channels !== REMOTE_AUDIO_CHANNELS) return 'bad-format';
      s.streaming = true; s.lastSeq = 0; s.lastSign = now; return null;
    },
    chunk(seq, bytes, now) {
      if (!s.held) return 'not-held';
      if (!s.streaming) return 'not-started';
      if (!Number.isInteger(seq) || seq < 1 || bytes <= 0 || bytes % 2 !== 0) return 'bad-chunk';
      if (bytes > REMOTE_AUDIO_MAX_CHUNK_BYTES) return 'chunk-too-large';
      if (seq <= s.lastSeq) return 'out-of-order';
      s.missed += seq - s.lastSeq - 1; s.lastSeq = seq; s.chunks++; s.lastSign = now; return null;
    },
    endAudio(now) { if (!s.held) return 'not-held'; if (!s.streaming) return 'not-started'; s.streaming = false; s.lastSign = now; return null; },
  };
}
/** After the ears came back: his microphone is open again, or tried again in a moment, or after all gone. Pure. */
export const remoteReturnAction = (msSinceRelease, opened, graceMs = REMOTE_RETURN_GRACE_MS) => (opened ? 'listening' : msSinceRelease < graceMs ? 'retry' : 'input-lost');
