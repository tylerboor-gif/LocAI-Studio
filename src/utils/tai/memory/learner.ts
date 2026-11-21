// ── memory/learner.ts (v6.8.5 M7) — what TAI learns, from what the owner explicitly asks him to remember ──
// Deterministic and narrow on purpose: only explicit statements ("remember that…", "call me…", "my name is…",
// "I prefer…") from the owner's own finished turns in a live local session. Never from TAI's words, never from
// rehearsals or notes, never from unaddressed ambient speech (M9 discards that before it is a turn). Every learned
// memory appears in the "TAI learned" log, where the owner corrects or deletes it.
import type { TaiMemory } from '../contracts';
import { memoryPut } from './client';
import { dispatchCapability } from '../capabilities/dispatch';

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
  // v6.8.6.2 Gate B — an explicit "remember …" is capability `memory.remember` (create, Run freely: the v6.8.5 behavior).
  const run = await dispatchCapability<{ memory: TaiMemory; duplicate: boolean }>({ id: 'memory.remember', args: { text: c.text, kind: c.kind }, requestedBy: 'owner-intent', turnId, why: 'Remember what you asked',
    // v6.8.8 Gate M: during a scripted run the launcher learns nothing and says so (`skipped`, no memory, no error).
    exec: async () => { const r = await memoryPut({ text: c.text, kind: c.kind, source: 'tai-learned', sourceRefs: [`turn:${turnId}`] }, { by: 'tai', turnRef: turnId }); return { value: r, evidence: { memoryId: r.memory?.id ?? null, duplicate: r.duplicate, ...(r.skipped ? { skipped: r.skipped } : {}) } }; } });
  if (run.status !== 'ran') { if (run.error) throw run.error; return null; }
  const r = run.result!.value;
  return r.duplicate || !r.memory ? null : r.memory;
}
