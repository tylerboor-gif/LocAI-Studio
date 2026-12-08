// ── memory/keepTold.ts (v6.8.8.6 session 6B, C3) — she keeps what Ty tells her to keep, in the turn he says it ──
// Cause (Ty's 12-07 session): "Remember that I live in Raleigh, North Carolina." was read as a hold, and on the light seat
// she said his sentence back with a calendar line; nothing in the turn kept it (learner.ts's regex keeps "remember…" off
// the event path, after the reply, as `Ty said: "…"`, and says nothing). Now, when the turn facts read that he told her
// something to keep (intents.ts keepAsked: request `keep` under n1k, or `save` under n1s), this one place keeps it before
// the reply: the Mac-side noticer's own read and rules (noticer.mjs keepTold) through the memory client, and the reply
// seat is given one line of what was kept, to say in a few words. Typed facts only; no phrase list.
//   · The memory she kept is remembered for his next turn only: that turn is read once more, with it, and a correction
//     ("no, Durham") replaces it (memory.mjs replaceKept) or takes it back. Any later turn: nothing is pending.
//   · A turn kept here is marked (keptInTurn): the memory observer does not learn from it again (learner.ts), and the
//     ended session tells the noticer not to read it (`kept` on the turn).
//   · learner.ts stays until Ty's route-1 makes a keep wording live: under n1a (live) nothing here runs.
import type { TaiMemory } from '../contracts';
import { memoryKeepTold, type KeepToldResult } from './client';
import { keepAsked } from '../router/intents';

/** Whether the live request wording can read a keep (n1k's `keep`, or n1s's widened `save`). Under n1a: false. */
export const keepLive = (): boolean => keepAsked('keep') !== null || keepAsked('save') !== null;
/** How long the keep may hold the reply (ms). Past it the reply goes on without the line, and the store still finishes. */
export const KEEP_WAIT_MS = 5000;

type JustKept = { id: string; text: string; turnId: string };
const justKept = new Map<string, JustKept>();
const keptTurns = new Set<string>();
const bound = <T>(m: Map<string, T> | Set<string>, n: number) => { while (m.size > n) m.delete(m.keys().next().value!); };

/** Whether this turn of his was kept (or corrected a keep) in its turn: not learned from again. */
export const keptInTurn = (turnId: string | undefined): boolean => !!turnId && keptTurns.has(turnId);
/** The memory she kept on his turn just before, for this one turn of his (taken: a later turn finds nothing). */
export function takeJustKept(sessionId: string | undefined): JustKept | null {
  if (!sessionId) return null;
  const k = justKept.get(sessionId) ?? null; justKept.delete(sessionId); return k;
}
export function resetKeepToldForTests(): void { justKept.clear(); keptTurns.clear(); }

export interface KeptTurn {
  /** The line the reply seat is given (empty: none). */
  line: string;
  /** What the store did, for the turn's record. */
  outcome: 'kept' | 'already' | 'corrected' | 'removed' | 'not-kept' | 'no-correction' | 'late' | 'failed';
  memoryId?: string; refused?: string;
}

const q = (s: string) => `"${s.replace(/\s+/g, ' ').trim().replace(/"/g, "'")}"`;
/** The reply seat's line for what the store did. Pure. */
export function keptLine(r: KeepToldResult, asked: boolean): KeptTurn {
  if (r.corrected && r.removed) return { line: `Ty took back what you had just kept for him (${q(r.corrected.text)}); it is gone from his Memory. Say so in a few words.`, outcome: 'removed' };
  if (r.corrected && r.kept) return { line: `Ty corrected what you had just kept for him. His Memory now has ${q(r.kept.text)} (it had ${q(r.corrected.text)}). Say in a few words what you changed, then answer anything else he said.`, outcome: 'corrected', memoryId: r.kept.id };
  if (r.kept) return r.duplicate
    ? { line: `Ty's Memory already has this: ${q(r.kept.text)}. Say in a few words that you have it, then answer anything else he said.`, outcome: 'already', memoryId: r.kept.id }
    : { line: `You just kept this in Ty's Memory, as he told you: ${q(r.kept.text)}. Say in a few words what you kept, then answer anything else he said.`, outcome: 'kept', memoryId: r.kept.id };
  if (!asked) return { line: '', outcome: 'no-correction', ...(r.refused ? { refused: r.refused } : {}) };
  return { line: 'Ty told you something to keep, and you did not keep it as a memory this turn. Do not say you kept it; answer him briefly.', outcome: 'not-kept', ...(r.refused ? { refused: r.refused } : {}) };
}

export type KeepToldCall = typeof memoryKeepTold;
/** Keep what he told her in this turn (`asked`: the turn facts read a keep), and read a correction of the memory she kept
 *  on his turn just before (`prior`). Waits at most KEEP_WAIT_MS. Never throws. */
export async function keepThisTurn(o: { sessionId?: string; turnId?: string; text: string; asked: boolean; prior: JustKept | null; signal?: AbortSignal; call?: KeepToldCall; waitMs?: number }): Promise<KeptTurn> {
  if (!o.turnId || (!o.asked && !o.prior)) return { line: '', outcome: 'no-correction' };
  const ac = new AbortController(), onAbort = () => ac.abort();
  if (o.signal?.aborted) ac.abort(); else o.signal?.addEventListener('abort', onAbort, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const call = o.call ?? memoryKeepTold;
    const late = new Promise<'late'>(res => { timer = setTimeout(() => res('late'), o.waitMs ?? KEEP_WAIT_MS); });
    const r = await Promise.race([call({ id: o.turnId, text: o.text }, { ...(o.sessionId ? { sessionId: o.sessionId } : {}), kept: o.prior ? { id: o.prior.id, text: o.prior.text } : null, ...(o.asked ? {} : { correctOnly: true }) }, ac.signal), late]);
    if (r === 'late') { ac.abort(); return { line: '', outcome: 'late' }; }
    const out = keptLine(r, o.asked);
    if (out.outcome === 'kept' || out.outcome === 'already' || out.outcome === 'corrected' || out.outcome === 'removed') { keptTurns.add(o.turnId); bound(keptTurns, 300); }
    const now: TaiMemory | null = r.kept && (out.outcome === 'kept' || out.outcome === 'corrected') ? r.kept : null;
    if (now && o.sessionId) { justKept.set(o.sessionId, { id: now.id, text: now.text, turnId: o.turnId }); bound(justKept, 20); }
    return out;
  } catch { return { line: '', outcome: 'failed' }; }
  finally { if (timer) clearTimeout(timer); o.signal?.removeEventListener('abort', onAbort); }
}
