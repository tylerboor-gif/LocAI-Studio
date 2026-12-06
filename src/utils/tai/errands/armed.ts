// ── errands/armed.ts (v6.8.8.6 session 5B, R5) — an errand started from its pill ──
/* route-1 on ee3c34dc: "act for me" never fired (a1 and a2: every act case false). Until one of the three measured
   arrangements qualifies (router/intents.ts LIVE_ACT_ARRANGEMENT), no errand starts by voice: Ty presses the errand pill
   beside the composer or on Today, and his next message is read as an errand (the hybrid brain takes the mark once). The
   mark lasts ERRAND_ARMED_MS; pressing the pill again takes it back. Nothing reads his words to decide it. */
export const ERRAND_ARMED_MS = 10 * 60_000;
let armedAt: number | null = null, revision = 0;
const listeners = new Set<() => void>();
const changed = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* a listener never breaks the mark */ } } };
export function armErrand(on: boolean, now = Date.now()): void { armedAt = on ? now : null; changed(); }
export function errandArmed(now = Date.now()): boolean { return armedAt != null && now - armedAt < ERRAND_ARMED_MS; }
/** The hybrid brain's read: true once for the message after the pill was pressed (the mark is then gone). */
export function takeErrandArmed(now = Date.now()): boolean { const on = errandArmed(now); if (armedAt != null) { armedAt = null; changed(); } return on; }
export function subscribeErrandArmed(f: () => void): () => void { listeners.add(f); return () => { listeners.delete(f); }; }
export const errandArmedRevision = () => revision;
