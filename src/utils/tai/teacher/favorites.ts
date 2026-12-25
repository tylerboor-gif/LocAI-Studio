// ── teacher/favorites.ts (v6.8.8.9 session 8, Gate T, T5) — his stars on replies ──
// A star on any reply (the Companion transcript, Activity › Conversations) keeps it as an example whichever brain said it
// (teacher/realtime.ts starReply); pressing again removes it (unstarReply). Which replies he starred is kept on this page
// (localStorage, ids only, never text), so the star reads pressed when he comes back; the example itself lives on the Mac.
import type { TaiTurnV1 } from '../sessionProtocol';
import { starReply, unstarReply, REALTIME_MODES } from './realtime';

const KEY = 'locai.tai.favorites.v1', MAX = 500;
const store = (): Storage | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const read = (): string[] => { try { const v = JSON.parse(store()?.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(-MAX) : []; } catch { return []; } };
const write = (ids: string[]) => { try { store()?.setItem(KEY, JSON.stringify(ids.slice(-MAX))); } catch { /* the example is still kept on the Mac */ } };
const listeners = new Set<() => void>();
let revision = 0;
const notify = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks it */ } } };
export const subscribeFavorites = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const favoritesRevision = () => revision;
export const isFavorite = (replyId: string): boolean => read().includes(replyId);

/** Who said a reply, for the student it teaches (a local reply teaches the private cloud). Pure. */
export function saidByOf(reply: TaiTurnV1 | undefined, mode?: string): 'local' | 'pcc' | 'paid' | 'realtime' | 'other' {
  const r = ((reply as { route?: { deepBrain?: unknown; answeredBy?: unknown } } | undefined)?.route ?? {}) as { deepBrain?: unknown; answeredBy?: unknown };
  if (mode && REALTIME_MODES.has(mode)) return 'realtime';
  return r.deepBrain === 'qwen' ? 'local' : r.deepBrain === 'pcc' ? 'pcc' : r.deepBrain === 'paid' ? 'paid' : 'other';
}
/** The star pressed: on keeps the example (the star reads pressed only once it is kept), off removes it. Resolves to the
 *  star's state after. Never throws. */
export async function toggleFavorite(o: { sessionId: string; turns: readonly TaiTurnV1[]; replyId: string; mode?: string }, deps: { star?: typeof starReply; unstar?: typeof unstarReply } = {}): Promise<boolean> {
  const on = isFavorite(o.replyId);
  if (on) {
    await (deps.unstar ?? unstarReply)({ turns: o.turns, replyId: o.replyId }).catch(() => false);
    write(read().filter(x => x !== o.replyId)); notify();
    return false;
  }
  const reply = o.turns.find(t => t.id === o.replyId);
  const kept = await (deps.star ?? starReply)({ sessionId: o.sessionId, turns: o.turns, replyId: o.replyId, saidBy: saidByOf(reply, o.mode) }).catch(() => false);
  if (kept) { write([...read().filter(x => x !== o.replyId), o.replyId]); notify(); }
  return kept;
}
export function resetFavoritesForTests(): void { try { store()?.removeItem(KEY); } catch { /* none */ } notify(); }
