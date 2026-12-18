// ── brains/deepChange.ts (v6.8.8.9 session 6, 0b.5) — when he last changed the Deep brain, with no imports ──
// The conversation's view (components/tai, which may import only a few modules: tests/mounted-ui/tai-companion.tsx) clears an
// error line from before his change. deepSeat.ts saveDeepBrain calls noteDeepChange; this file imports nothing.
let changedAt = 0, revision = 0;
const listeners = new Set<() => void>();
/** deepSeat.ts saveDeepBrain: he changed the Deep brain now. */
export function noteDeepChange(at: number = Date.now()): void { changedAt = at; revision++; for (const f of [...listeners]) f(); }
/** When he last changed the Deep brain in this run of LocAI (0: not since it started). */
export const deepBrainChangedAt = () => changedAt;
export const deepChangeRevision = () => revision;
export const subscribeDeepChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
