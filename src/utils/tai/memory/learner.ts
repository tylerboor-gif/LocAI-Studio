// ── memory/learner.ts (v6.8.5 M7) — what TAI learns, from what the owner explicitly asks him to remember ──
// Deterministic and narrow on purpose: only explicit statements ("remember that…", "call me…", "my name is…",
// "I prefer…") from the owner's own finished turns in a live local session. Never from TAI's words, never from
// rehearsals or notes, never from unaddressed ambient speech (M9 discards that before it is a turn). Every learned
// memory appears in the "TAI learned" log, where the owner corrects or deletes it.
import type { TaiMemory } from '../contracts';
import { memoryPut } from './client';

export interface LearnedCandidate { text: string; kind: TaiMemory['kind'] }

const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/[\s.!?]+$/, '').trim();
export function learnFromOwnerText(raw: string): LearnedCandidate | null {
  const t = clean(raw);
  if (t.length < 6 || t.length > 400 || /\?$/.test(raw.trim())) return null;
  let m = /^(?:(?:hey\s+)?tai[,\s]+)?(?:please\s+)?(?:remember|don't forget|do not forget|note)(?:\s+that)?[,:\s]+(.{3,300})$/i.exec(t);
  if (m) return { text: `The owner said: "${clean(m[1])}"`, kind: 'fact' };
  m = /\b(?:call me|my name is)\s+([A-Z][\w'-]{1,30})\b/.exec(t);
  if (m) return { text: `The owner's name is ${m[1]}.`, kind: 'person' };
  m = /^(?:i prefer|i'd rather|i would rather|i like it when)\s+(.{3,200})$/i.exec(t);
  if (m) return { text: `The owner prefers ${clean(m[1])}.`, kind: 'preference' };
  return null;
}

/** Learn from one finished owner turn. Returns the stored memory, or null when the turn asked TAI to remember nothing. */
export async function learnFromTurn(turnId: string, text: string): Promise<TaiMemory | null> {
  const c = learnFromOwnerText(text);
  if (!c) return null;
  const r = await memoryPut({ text: c.text, kind: c.kind, source: 'tai-learned', sourceRefs: [`turn:${turnId}`] }, { by: 'tai', turnRef: turnId });
  return r.duplicate ? null : r.memory;
}
