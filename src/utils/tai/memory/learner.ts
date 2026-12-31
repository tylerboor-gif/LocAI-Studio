// ── memory/learner.ts (v6.8.5 M7) — what TAI learns, from what the owner explicitly asks him to remember ──
// Deterministic and narrow on purpose: only explicit statements ("remember that…", "call me…", "my name is…",
// "I prefer…") from the owner's own finished turns in a live local session. Never from TAI's words, never from
// rehearsals or notes, never from unaddressed ambient speech (M9 discards that before it is a turn). Every learned
// memory appears in the "TAI learned" log, where the owner corrects or deletes it.
import type { TaiMemory } from '../contracts';
import { memoryPut, memoryRemove } from './client';
import { dispatchCapability } from '../capabilities/dispatch';
import { setActionState } from '../capabilities/actionState';

export interface LearnedCandidate { text: string; kind: TaiMemory['kind'] }

const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/[\s.!?]+$/, '').trim();
export function learnFromOwnerText(raw: string): LearnedCandidate | null {
  const t = clean(raw);
  if (t.length < 6 || t.length > 400 || /\?$/.test(raw.trim())) return null;
  let m = /^(?:(?:hey\s+)?tai[,\s]+)?(?:please\s+)?(?:remember|don't forget|do not forget|note)(?:\s+that)?[,:\s]+(.{3,300})$/i.exec(t);
  if (m) return { text: `Ty said: "${clean(m[1])}"`, kind: 'fact' };
  m = /\b(?:call me|my name is)\s+([A-Z][\w'-]{1,30})\b/.exec(t);
  if (m) return { text: `Ty's name is ${m[1]}.`, kind: 'person' };
  m = /^(?:i prefer|i'd rather|i would rather|i like it when)\s+(.{3,200})$/i.exec(t);
  if (m) return { text: `Ty prefers ${clean(m[1])}.`, kind: 'preference' };
  return null;
}

/* v6.9 session 6 (C1.3; Ty, 12-31). Cause (his replay, l1: "Remember that my brother's name is Oswin.", no tool called, "Correction: Remember something: it ran, but LocAI hasn’t confirmed the
   result"): this saver, which stands behind her remember tool, dispatched the keep, and what came of it was thrown away here. Nobody could say whether it was kept, so LocAI said that
   it did not know. What came of it is kept by turn now, for her reply's record (capabilities/actionTruth.ts) and for the turn's own mark. */
export interface Saved { outcome: 'kept' | 'already' | 'not-kept' | /** no answer in time: it may still be */ 'late'; memory: TaiMemory | null; refused?: string }
type Saving = { text: string; done: Promise<Saved>; error?: unknown };
const saves = new Map<string, Saving>(), waits = new Map<string, () => void>();
const bound = (m: Map<string, unknown>, n = 100) => { while (m.size > n) m.delete(m.keys().next().value!); };

/** Save what one turn of his asks her to remember, once a turn; null when it asks nothing. A turn that has grown since (he went on speaking) is saved as it is now, in
 *  place of what was saved of its beginning. */
export function saveFromTurn(turnId: string, text: string): Saving | null {
  const c = learnFromOwnerText(text), before = saves.get(turnId);
  if (before && (before.text === text || !c)) return before;
  if (!c) return null;
  const mine: Saving = { text, done: Promise.resolve({ outcome: 'not-kept', memory: null }) };
  mine.done = (async (): Promise<Saved> => {
    const old = before ? await before.done : null;
    if (old?.outcome === 'kept' && old.memory) await memoryRemove(old.memory.id).catch(() => undefined);
    // v6.8.6.2 Gate B — an explicit "remember …" is capability `memory.remember` (create, Run freely: the v6.8.5 behavior).
    const run = await dispatchCapability<{ memory: TaiMemory | null; duplicate: boolean; skipped?: string }>({ id: 'memory.remember', args: { text: c.text, kind: c.kind }, requestedBy: 'owner-intent', turnId, why: 'Remember what you asked',
      // v6.8.8 Gate M: during a scripted run the launcher learns nothing and says so (`skipped`, no memory, no error).
      exec: async () => { const r = await memoryPut({ text: c.text, kind: c.kind, source: 'tai-learned', sourceRefs: [`turn:${turnId}`] }, { by: 'tai', turnRef: turnId }); return { value: r, evidence: { memoryId: r.memory?.id ?? null, duplicate: r.duplicate, ...(r.skipped ? { skipped: r.skipped } : {}) } }; } });
    if (run.error) mine.error = run.error;
    const r = run.status === 'ran' ? run.result?.value : undefined;
    const saved: Saved = run.status === 'duplicate' || (r?.duplicate && r.memory) ? { outcome: 'already', memory: r?.memory ?? null } : r?.memory ? { outcome: 'kept', memory: r.memory } : { outcome: 'not-kept', memory: null, refused: r?.skipped ?? run.status };
    // The store has answered, so the action's own state is known: checked, or not done.
    if (run.status === 'ran') setActionState({ turnId, capabilityId: 'memory.remember', title: run.capability?.title ?? 'Remember something', state: saved.outcome === 'not-kept' ? 'refused' : 'verified', ...(saved.outcome === 'not-kept' ? { by: 'policy' as const, detail: saved.refused === 'scripted-run' ? 'nothing is kept during a scripted run' : 'the memory was not kept' } : {}), ...(run.activityId ? { activityId: run.activityId } : {}) });
    return saved;
  })();
  mine.done.catch(e => { mine.error = e; });
  saves.set(turnId, mine); bound(saves);
  return mine;
}
/** A spoken turn is read some seconds after it (memory/observer.ts). `read` does it now, when her reply has to know what became of it. */
export function saverWaits(turnId: string, read: () => void): void { waits.set(turnId, read); bound(waits); }
export const saverRead = (turnId: string): void => { waits.delete(turnId); };
/** What the backup saver did with this turn; null when it had nothing to save, or does not listen to this conversation. `waitMs`: how long her reply may wait for it. */
export async function savedOnTurn(turnId: string, waitMs = 2500): Promise<Saved | null> {
  const read = waits.get(turnId);
  if (read) { waits.delete(turnId); read(); }
  if (!saves.has(turnId)) await new Promise<void>(r => setTimeout(r, 0));   // the lesson runs off the event path (observer.ts later)
  const mine = saves.get(turnId);
  if (!mine) return null;
  let t: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([mine.done.catch((): Saved => ({ outcome: 'not-kept', memory: null, refused: 'failed' })), new Promise<Saved>(r => { t = setTimeout(() => r({ outcome: 'late', memory: null }), waitMs); })]); }
  finally { clearTimeout(t); }
}
/** The same, only when it has begun already: nothing is hurried. */
export const savingOnTurn = (turnId: string | undefined): Promise<Saved> | null => (turnId ? saves.get(turnId)?.done.catch((): Saved => ({ outcome: 'not-kept', memory: null, refused: 'failed' })) ?? null : null);
export function resetSaverForTests(): void { saves.clear(); waits.clear(); }

/** Learn from one finished owner turn. Returns the stored memory, or null when the turn asked TAI to remember nothing (or it was there already). */
export async function learnFromTurn(turnId: string, text: string): Promise<TaiMemory | null> {
  const mine = saveFromTurn(turnId, text);
  if (!mine) return null;
  const saved = await mine.done;
  if (mine.error) throw mine.error;
  return saved.outcome === 'kept' ? saved.memory : null;
}
