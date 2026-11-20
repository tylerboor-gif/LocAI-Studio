// ── senses/lastLook.ts (v6.8.7.4 Checkpoint A, C8) — the recent desk looks' pictures, for the Workbench side-by-side ──
// Decision D: looks stay on Qwen until Ty has seen Apple and Qwen on the same real desk pictures. This keeps the pictures
// of the most recent desk looks in this page's memory, with how long Qwen took on each and what he said, so
// "Try Apple on a picture" can ask Apple about those very pictures. They never leave the Mac and are never stored; each is
// forgotten after LAST_LOOK_KEEP_MS, on "Forget", or when the page reloads.
// v6.8.8 P0 (item 3a): the last LOOKS_KEPT looks, not only the last one (newest first). Still page memory only.
export const LAST_LOOK_KEEP_MS = 15 * 60_000;
export const LOOKS_KEPT = 8;
export interface LastLook { dataUri: string; width: number; height: number; bytes: number; question: string; at: number;
  /** Qwen on this picture: from the picture reaching him to his whole answer (ms), and the answer */ qwenMs?: number; qwenAnswer?: string }
let looks: LastLook[] = [], version = 0;
const listeners = new Set<() => void>();
const changed = () => { version++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks a look */ } } };
const prune = (now: number) => { if (looks.some(l => now - l.at > LAST_LOOK_KEEP_MS)) looks = looks.filter(l => now - l.at <= LAST_LOOK_KEEP_MS); };   // as before: read time, no notification
export function noteLastLook(l: Omit<LastLook, 'qwenMs' | 'qwenAnswer'>): void {
  looks = [{ ...l }, ...looks.filter(x => x.at !== l.at)].slice(0, LOOKS_KEPT); changed();
}
export function noteLastLookAnswer(at: number, answer: string, now: number = Date.now()): void {
  const i = looks.findIndex(l => l.at === at);
  if (i < 0 || looks[i]!.qwenMs != null) return;
  looks = looks.map((l, j) => j === i ? { ...l, qwenMs: Math.max(0, Math.round(now - at)), qwenAnswer: answer.slice(0, 2000) } : l); changed();
}
/** The newest look, or null. */
export function lastLook(now: number = Date.now()): LastLook | null { prune(now); return looks[0] ?? null; }
/** The kept looks, newest first (at most LOOKS_KEPT). */
export function recentLooks(now: number = Date.now()): readonly LastLook[] { prune(now); return looks; }
/** Forget every kept look. */
export function forgetLastLook(): void { if (looks.length) { looks = []; changed(); } }
export const subscribeLastLook = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const lastLookVersion = () => version;
