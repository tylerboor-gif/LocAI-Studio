// ── personaRecord.ts (v6.8.8 Gate T, item 1) — the one record of who the assistant is ──────────────────────────────────
//
// The system is TAI; the assistant is TIA, she/her. Anything she says, hears, sees or does reads "TIA". Ty is "boss" to
// her, never "the owner".
// Her spaces read "TIA" too (Ty's ruling, 11-22; v6.8.8 Gate A item 9; it replaces Gate T's "places keep TAI"): TIA
// Companion, TIA Voice, TIA Activity, TIA memory, "TIA · intelligence & session". Their names live with each space
// (hostBridge.ts TAI_SETTINGS_VIEWS, testLab/experiments.ts), not here. Other surfaces that still show "TAI" (Mini TAI,
// Remote TAI, the Shortcuts folder named TAI) wait for Ty's ruling.
//
// This is the only place her written name, spoken name, the ways the recognizer writes her name, her pronouns, her voice
// and how she addresses Ty are stated. The persona (persona.ts), the memory frames, what she hears by name (wake words,
// shortcuts, navigation, scribe, small talk), the voice card and every surface that shows her name read it from here.
// Code identifiers (TaiAppHost, tai/…, locai:tai:* keys) do not change.
//
// No model-facing sentence lives here: the identity sentence stays in persona.ts (a test holds it there).
import { taiPrefGet, taiPrefSet } from './prefsStore';

export interface PersonaPronoun { subject: string; object: string; possessive: string; reflexive: string }

export const PERSONA_RECORD = Object.freeze({
  /** Her name as written on every surface and in every model-facing line. */
  writtenName: 'TIA',
  /** Her name as handed to a voice, so it is said as a word and never spelled out letter by letter. */
  spokenName: 'Tia',
  /** The system's name. Until Ty's wake test she also answers to it. (Her spaces read TIA from Ty's ruling of 11-22.) */
  systemName: 'TAI',
  pronoun: Object.freeze({ subject: 'she', object: 'her', possessive: 'her', reflexive: 'herself' }) as PersonaPronoun,
  /** How Apple's recognizer writes "TIA" (lower case). Ty's wake test (11-22) showed "tia" and nothing else. */
  spellings: Object.freeze(['tia']) as readonly string[],
  /** How the recognizer writes "TAI" (lower case). "ty" is deliberately absent: it is Ty's own name. */
  systemSpellings: Object.freeze(['tai', 'tie', 'thai', 'tye', 'tay']) as readonly string[],
  /** Ty, and what she calls him. */
  boss: Object.freeze({ name: 'Ty', address: 'boss' }),
  /** The wake phrases armed by default. v6.8.8 Gate T item 10: "Hey TIA" replaced "Hey TAI" after Ty's wake test on his
   *  Mac (11-22: woke 8 of 9; the one miss began "he…", a common word, so no spelling was added; never written as "ty"). */
  wakePhrases: Object.freeze(['Hey TIA', 'TIA']) as readonly string[],
  /** The defaults before item 10. A saved wake setup that is exactly these is read as the new defaults. */
  formerWakePhrases: Object.freeze(['Hey TAI', 'TAI']) as readonly string[],
  /** The phrase the wake test arms with by default. */
  wakeTestPhrase: 'Hey TIA',
});

/** Every lower-case spelling that means her, by either name. */
export const personaNameSpellings = (): string[] => [...new Set([...PERSONA_RECORD.spellings, ...PERSONA_RECORD.systemSpellings])];
/** A regex alternation of her name's spellings, longest first (for matchers that hear her name). `extra`: a site's own
 *  additions (scribe also accepts "ty" and "todd", for example). */
export const personaNamePattern = (extra: readonly string[] = []): string =>
  [...new Set([...personaNameSpellings(), ...extra.map(x => x.toLowerCase())])].sort((a, b) => b.length - a.length || a.localeCompare(b)).join('|');
/** Her name as Ty types it, lower case: her own and the system's, for matchers on typed or already-settled words (a
 *  recognizer's spellings such as "tie" are real words there and stay out). A regex alternation. */
export const personaWrittenNamePattern = (): string => [...new Set([PERSONA_RECORD.writtenName, PERSONA_RECORD.systemName].map(n => n.toLowerCase()))].join('|');
/** Names that never count as a subject in a memory: hers, the system's, Ty's, and what she calls him. */
export const personaSelfNames = (): string[] => [PERSONA_RECORD.writtenName, PERSONA_RECORD.systemName, PERSONA_RECORD.boss.name, PERSONA_RECORD.boss.address];

/* ── her voice ────────────────────────────────────────────────────────────────────────────────────────────────────────
   One voice id for her (a Kyutai Pocket voice, `pocket:<name>`, or an Apple voice id). "Use for TIA" on the voice card
   sets it; every local way of talking to her then speaks in it. Stored with TAI's other preferences on the Mac. */
const VOICE_KEY = 'locai:tai:persona:voice:v1';
const voiceListeners = new Set<() => void>();
let voiceRevision = 0;
const usable = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 200 && !v.startsWith('qwen:');
export function personaVoice(): string | null {
  try { const v = taiPrefGet(VOICE_KEY); return usable(v) ? v : null; } catch { return null; }
}
export function setPersonaVoice(voiceId: string | null): void {
  try { taiPrefSet(VOICE_KEY, usable(voiceId) ? voiceId : null); } catch { /* private mode: this page only */ }
  voiceRevision++;
  for (const f of [...voiceListeners]) f();
}
export const subscribePersonaVoice = (f: () => void) => { voiceListeners.add(f); return () => { voiceListeners.delete(f); }; };
export const personaVoiceRevision = () => voiceRevision;
