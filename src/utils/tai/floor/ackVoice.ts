// ── floor/ackVoice.ts (v6.8.7.4 D1.2) — the acknowledgment lines, prepared once in TIA's current voice ──
//
// The acknowledgment is never synthesised on the turn: a line is said only when this bank says its audio is ready in the
// voice TIA is using. Prepared at warm-up (a conversation connecting), rebuilt when the voice changes, dropped on dispose.
//
// What "ready" means, per voice:
//   - a generated voice (Kyutai Pocket TTS, the owner's): the launcher synthesises each line once in that voice, in the
//     background, through the same Pocket synthesis a reply's sentence uses, and keeps the audio in memory
//     (scripts/locai-tai-services.mjs `ackPrepare`). A line is ready only when the launcher says its audio is held
//     (`ackReady`); it is then replayed (`ackSpeak`) through the same playback as a reply's sentence.
//   - an Apple voice: macOS speaks the line through LocAI Voice with no model to load, so every line is ready at once.
import { isGeneratedVoice } from '../ttsPrefs';
import { ALL_ACK_LINES } from './acknowledgment';

export interface AckVoiceBank {
  /** Warm-up for this voice. Returns the lines to have kept (synthesised) when the voice needs it, else none. */
  prepare(voiceId: string | null): readonly string[];
  /** The kept audio for this line in this voice is held (a generated voice). Ignored for another voice. */
  markReady(voiceId: string | null, text: string): void;
  ready(text: string): boolean;
  /** Generated voices replay kept audio; Apple voices speak the line. */
  readonly kept: boolean;
  drop(): void;
  readonly voiceId: string | null | undefined;
}

export function createAckVoiceBank(o: { generated?: (voiceId: string | null) => boolean } = {}): AckVoiceBank {
  const generated = o.generated ?? isGeneratedVoice;
  let voice: string | null | undefined, kept = false, lines = new Set<string>();
  return {
    prepare(voiceId) {
      if (voice !== voiceId) { voice = voiceId; kept = generated(voiceId); lines = kept ? new Set() : new Set(ALL_ACK_LINES); }   // a new voice: rebuilt
      return kept ? ALL_ACK_LINES.filter(l => !lines.has(l)) : [];
    },
    markReady(voiceId, text) { if (kept && voiceId === voice && ALL_ACK_LINES.includes(text)) lines.add(text); },
    ready: text => voice !== undefined && lines.has(text),
    get kept() { return kept; },
    drop() { voice = undefined; kept = false; lines = new Set(); },
    get voiceId() { return voice; },
  };
}
