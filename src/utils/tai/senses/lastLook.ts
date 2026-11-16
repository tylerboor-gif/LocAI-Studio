// ── senses/lastLook.ts (v6.8.7.4 Checkpoint A, C8) — the last desk look's picture, for the Workbench side-by-side ──
// Decision D: looks stay on Qwen until Ty has seen Apple and Qwen on the same real desk picture. This keeps the one
// picture of the most recent desk look in this page's memory, with how long Qwen took on it and what he said, so
// "Try Apple on a picture" can ask Apple about that very picture. It never leaves the Mac, is never stored, is replaced by
// the next look, and is forgotten after LAST_LOOK_KEEP_MS, on "Forget it", or when the page reloads.
export const LAST_LOOK_KEEP_MS = 15 * 60_000;
export interface LastLook { dataUri: string; width: number; height: number; bytes: number; question: string; at: number;
  /** Qwen on this picture: from the picture reaching him to his whole answer (ms), and the answer */ qwenMs?: number; qwenAnswer?: string }
let last: LastLook | null = null, version = 0;
const listeners = new Set<() => void>();
const changed = () => { version++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks a look */ } } };
export function noteLastLook(l: Omit<LastLook, 'qwenMs' | 'qwenAnswer'>): void { last = { ...l }; changed(); }
export function noteLastLookAnswer(at: number, answer: string, now: number = Date.now()): void {
  if (!last || last.at !== at || last.qwenMs != null) return;
  last = { ...last, qwenMs: Math.max(0, Math.round(now - at)), qwenAnswer: answer.slice(0, 2000) }; changed();
}
export function lastLook(now: number = Date.now()): LastLook | null { if (last && now - last.at > LAST_LOOK_KEEP_MS) { last = null; } return last; }
export function forgetLastLook(): void { if (last) { last = null; changed(); } }
export const subscribeLastLook = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const lastLookVersion = () => version;
