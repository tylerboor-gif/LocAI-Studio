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
import { ACK_LINES, ALL_ACK_LINES, GENERIC_ACK_LINE } from './acknowledgment';
import { ACK_PREPARE_MAX_LINES } from '../../../../scripts/tai-native/ack-limits.mjs';

/* v6.8.8.10 s2 (0.2). Cause (Ty's 12-20 records, two spoken sessions, 0 acknowledgments said): session 1 grew the lines to
   33 and the launcher refused any warm-up over 16 lines, so nothing was ever held. The bound now lives in one file the
   launcher reads too (scripts/tai-native/ack-limits.mjs) and the warm-up is sent in batches inside it. The lines are
   asked for core first: the line true of any turn, then each row's first line, then each row's second, and so on, so
   the Pocket warm loop (which makes them one at a time, in order) holds a line for every row within the first few, and
   each line can be said as soon as its own audio is held, never waiting for all of them. */
/** The order the lines are made in: GENERIC_ACK_LINE, then the rows round-robin (each line once). Pure. */
export function ackWarmOrder(rows: Readonly<Record<string, readonly string[]>> = ACK_LINES, generic: string = GENERIC_ACK_LINE): string[] {
  const out: string[] = [], seen = new Set<string>();
  const add = (l: string | undefined) => { if (l && !seen.has(l)) { seen.add(l); out.push(l); } };
  add(generic);
  const lists = Object.values(rows), longest = Math.max(0, ...lists.map(l => l.length));
  for (let i = 0; i < longest; i++) for (const l of lists) add(l[i]);
  return out;
}
/** The warm-up's lines in batches the launcher accepts (ack-limits.mjs). Pure. */
export function ackPrepareBatches(lines: readonly string[], max: number = ACK_PREPARE_MAX_LINES): string[][] {
  const size = Math.max(1, Math.floor(max)), out: string[][] = [];
  for (let i = 0; i < lines.length; i += size) out.push(lines.slice(i, i + size));
  return out;
}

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
  /** 0.2: the launcher refused this voice's warm-up (its status, or 'unreachable'); null when it took it. For the turn record. */
  refused(voiceId: string | null, why: string | null): void;
  readonly refusal: string | null;
}

export function createAckVoiceBank(o: { generated?: (voiceId: string | null) => boolean } = {}): AckVoiceBank {
  const generated = o.generated ?? isGeneratedVoice;
  let voice: string | null | undefined, kept = false, lines = new Set<string>(), refusal: string | null = null;
  return {
    prepare(voiceId) {
      if (voice !== voiceId) { voice = voiceId; kept = generated(voiceId); lines = kept ? new Set() : new Set(ALL_ACK_LINES); refusal = null; }   // a new voice: rebuilt
      return kept ? ackWarmOrder().filter(l => !lines.has(l)) : [];
    },
    refused(voiceId, why) { if (voiceId === voice) refusal = why; },
    get refusal() { return refusal; },
    markReady(voiceId, text) { if (kept && voiceId === voice && ALL_ACK_LINES.includes(text)) lines.add(text); },
    ready: text => voice !== undefined && lines.has(text),
    get kept() { return kept; },
    drop() { voice = undefined; kept = false; lines = new Set(); refusal = null; },
    get voiceId() { return voice; },
  };
}
