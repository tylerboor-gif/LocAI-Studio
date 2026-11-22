// ── voiceAudition.ts (v6.8.8 Gate T, item 2) — hear a Kyutai Pocket voice before choosing it for TIA ─────────────────────
// One short sentence, spoken by LocAI Voice in the voice asked for and no other: the voice is loaded first, and if it does
// not load nothing is spoken and the reason is returned (a voice the manifest does not list is served by pocket-tts by its
// name, and says so here if that fails). If an Apple voice stood in after all, the result says that too. Three sentences
// rotate per voice, so pressing play again says the next one. The sentences use her spoken name and what she calls Ty,
// both from the persona record. Nothing here reaches a model.
import { PERSONA_RECORD } from './personaRecord';
import { sayAloud, stopSaying, type SayDeps, type SayResult } from './triggers/sayAloud';

export const auditionSentences = (): string[] => [
  `Hey ${PERSONA_RECORD.boss.address}, what are we working on?`,
  `${PERSONA_RECORD.spokenName} here. How can I help?`,
  'Okay, one sec. Let me work that out.',
];
const turns = new Map<string, number>();
/** The sentence this voice says next: each voice cycles through the three on its own count. */
export function nextAuditionSentence(voiceId: string): string {
  const list = auditionSentences(), n = turns.get(voiceId) ?? 0;
  turns.set(voiceId, n + 1);
  return list[n % list.length];
}
export function resetAuditionsForTests() { turns.clear(); }

export interface AuditionResult { ok: boolean; sentence: string; outcome: SayResult['outcome']; /** What to show when it did not play in that voice. */ note?: string }
const reasonWords = (code: string) => code.replace(/^pocket-/, '').replace(/[-:]+/g, ' ');
export async function auditionVoice(voiceId: string, d: SayDeps = {}): Promise<AuditionResult> {
  const sentence = nextAuditionSentence(voiceId);
  const r = await sayAloud(sentence, { id: 'voice-audition', name: 'Voice preview' }, { ...d, voiceId: () => voiceId, warmFirst: true });
  if (r.voiceFailed) return { ok: false, sentence, outcome: r.outcome, note: `This voice did not load: ${r.detail ?? 'no reason given'}` };
  if (r.fallback) return { ok: false, sentence, outcome: r.outcome, note: `An Apple voice spoke instead (${reasonWords(r.fallback)}). Press play again.` };
  if (r.outcome === 'spoken' || r.outcome === 'stopped') return { ok: true, sentence, outcome: r.outcome };
  return { ok: false, sentence, outcome: r.outcome, note: r.detail ?? 'The preview could not be played.' };
}
export const stopAudition = () => stopSaying();
