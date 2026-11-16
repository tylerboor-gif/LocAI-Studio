// ── floor/ackVoice.ts (v6.8.7.4 D1.2) — the acknowledgment lines, prepared once in TAI's current voice ──
//
// The acknowledgment is never synthesised on the turn: a line is said only when this bank says its audio is ready in the
// voice TAI is using. Prepared at warm-up (a conversation connecting), rebuilt when the voice changes.
//
// What "ready" means today, per voice (said plainly, never more):
//   - an Apple voice: macOS speaks the line through LocAI Voice with no model to load, so every line is ready at once.
//     LocAI Voice has no verb to keep a line's audio and replay it, so the system voice renders it when it is said.
//   - a generated voice (Kyutai Pocket TTS): the launcher has no keep-and-replay store for a sentence yet (its prefetch
//     jobs are claimed once and evicted), so no line is ready and no acknowledgment is spoken in that voice.
import { isGeneratedVoice } from '../ttsPrefs';
import { ALL_ACK_LINES } from './acknowledgment';

export interface AckVoiceBank { prepare(voiceId: string | null): void; ready(text: string): boolean; readonly voiceId: string | null | undefined }

export function createAckVoiceBank(o: { generated?: (voiceId: string | null) => boolean } = {}): AckVoiceBank {
  const generated = o.generated ?? isGeneratedVoice;
  let voice: string | null | undefined, lines = new Set<string>();
  return {
    prepare(voiceId) {
      if (voice === voiceId) return;   // same voice: the lines are already prepared
      voice = voiceId;
      lines = generated(voiceId) ? new Set() : new Set(ALL_ACK_LINES);
    },
    ready: text => voice !== undefined && lines.has(text),
    get voiceId() { return voice; },
  };
}
