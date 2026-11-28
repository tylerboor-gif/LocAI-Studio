// ── hubSessionSpend.ts (v6.8.8.3 Gate D) — what the Hub has spent since LocAI opened ──
// The top-bar chip had no Hub case and showed xAI's session counter in the Hub (Hub xAI roles plus any other xAI
// spend, and none of the Hub's spend on other providers). The Hub records spend per job; this is the per-session
// total: every settled amount the Hub's engine reports for a role's turn (the spend broker's known-dollar delta,
// utils/hub.ts `deps.onSpend`), whichever provider it was on. It is a display total, never a ledger: the canonical
// row is still written once by the Hub's own ledger call. It clears when LocAI reloads, like the other session chips.
let total = 0, revision = 0;
const listeners = new Set<() => void>();
const changed = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* a listener never breaks spend */ } } };

/** One settled amount from a Hub role's turn. Zero, negative and non-finite amounts add nothing. */
export function addHubSessionSpend(usd: number): void { if (Number.isFinite(usd) && usd > 0) { total += usd; changed(); } }
export const hubSessionSpend = (): number => total;
export const hubSessionSpendRevision = (): number => revision;
export const subscribeHubSessionSpend = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** The chip's reset (and tests). */
export function resetHubSessionSpend(): void { if (total !== 0) { total = 0; changed(); } }
