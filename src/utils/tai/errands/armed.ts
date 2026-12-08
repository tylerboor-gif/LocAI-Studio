// ── errands/armed.ts (v6.8.8.6 session 5B, R5) — an errand started from its pill ──
/* route-1 on ee3c34dc: "act for me" never fired (a1 and a2: every act case false). Until one of the three measured
   arrangements qualifies (router/intents.ts LIVE_ACT_ARRANGEMENT), no errand starts by voice: Ty presses the errand pill
   beside the composer or on Today, and his next message is read as an errand (the hybrid brain takes the mark once). The
   mark lasts ERRAND_ARMED_MS; pressing the pill again takes it back. Nothing reads his words to decide it.
   6B made own-call live; 6C (K1) set it back to none: errands start from the pill only. */
export const ERRAND_ARMED_MS = 10 * 60_000;
let armedAt: number | null = null, revision = 0;
/* v6.8.8.6 session 6B (E4): the press behind the mark the last message took, and whether that press already had its one
   second message. On 12-06 (tai-mxcqrhcu) the pill's mark was spent on a clipped first turn ("my Chicago trip on the
   practice site, central lot."), the errand read found no errand, and the turn became a web search. */
let takenAt: number | null = null, retried = false;
const listeners = new Set<() => void>();
const changed = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* a listener never breaks the mark */ } } };
export function armErrand(on: boolean, now = Date.now()): void { armedAt = on ? now : null; takenAt = null; retried = false; changed(); }
export function errandArmed(now = Date.now()): boolean { return armedAt != null && now - armedAt < ERRAND_ARMED_MS; }
/** The hybrid brain's read: true once for the message after the pill was pressed (the mark is then gone). */
export function takeErrandArmed(now = Date.now()): boolean { const on = errandArmed(now); takenAt = on ? armedAt : null; if (armedAt != null) { armedAt = null; changed(); } return on; }
/** E4: the message that took the mark held no errand she could read. The mark comes back, with its press time (the same
 *  ten minutes), for his next message only: true. A second miss, or a press past its time, ends it: false. */
export function errandMissed(now = Date.now()): boolean {
  if (takenAt == null || retried || now - takenAt >= ERRAND_ARMED_MS) { takenAt = null; return false; }
  armedAt = takenAt; takenAt = null; retried = true; changed();
  return true;
}
export function subscribeErrandArmed(f: () => void): () => void { listeners.add(f); return () => { listeners.delete(f); }; }
export const errandArmedRevision = () => revision;
