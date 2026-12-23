// ── hubSessionSpend.ts (v6.8.8.3 Gate D; every part of it v6.8.8.12 s3) — what the Hub has spent since LocAI opened ──
// The top-bar chip had no Hub case and showed xAI's session counter in the Hub (Hub xAI roles plus any other xAI
// spend, and none of the Hub's spend on other providers). The Hub records spend per job; this is the per-session
// total: every settled amount the Hub's engine reports for a role's turn (the spend broker's known-dollar delta,
// utils/hub.ts `deps.onSpend`), whichever provider it was on. It is a display total, never a ledger: the canonical
// row is still written once by the Hub's own ledger call. It clears when LocAI reloads, like the other session chips.
//
// v6.8.8.12 s3 (0.2; Ty 12-23: "Hub session: $0.00" after real paid calls): a job's turns were the only thing counted. A paid
// call made anywhere in the Hub counts now, under the part it belongs to: a job, the facts of a new model, a Decision check,
// the Decision Lab. A call whose provider reported no cost is counted as a call without a price, never as $0.
export type HubSpendPart = 'jobs' | 'facts' | 'checks' | 'lab';
export const HUB_SPEND_PARTS: ReadonlyArray<{ id: HubSpendPart; label: string; /** listed only once it has spent */ quiet?: true }> = [
  { id: 'jobs', label: 'Jobs' }, { id: 'facts', label: 'Fact gathering' }, { id: 'checks', label: 'Decision checks' }, { id: 'lab', label: 'Decision Lab', quiet: true }];
export interface HubSpend { total: number; parts: Readonly<Record<HubSpendPart, number>>; unpriced: number }
const none = (): HubSpend => ({ total: 0, parts: { jobs: 0, facts: 0, checks: 0, lab: 0 }, unpriced: 0 });
let now: HubSpend = none(), revision = 0;
const listeners = new Set<() => void>();
const set = (next: HubSpend) => { now = next; revision++; for (const f of [...listeners]) { try { f(); } catch { /* a listener never breaks spend */ } } };

/** One settled amount. Zero, negative and non-finite amounts add nothing; `null` is a paid call whose cost nobody reported. */
export function addHubSessionSpend(usd: number | null, part: HubSpendPart = 'jobs'): void {
  if (usd === null) set({ ...now, unpriced: now.unpriced + 1 });
  else if (Number.isFinite(usd) && usd > 0) set({ ...now, total: now.total + usd, parts: { ...now.parts, [part]: now.parts[part] + usd } });
}
export const hubSessionSpend = (): number => now.total;
/** The total and its parts: the same object until something is spent. */
export const hubSessionSpendParts = (): HubSpend => now;
export const hubSessionSpendRevision = (): number => revision;
export const subscribeHubSessionSpend = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** The chip's reset (and tests). */
export function resetHubSessionSpend(): void { if (now.total !== 0 || now.unpriced) set(none()); }

/** Dollars as the chip says them: two places from a cent up, four below it, and never $0.00 for something that cost money. */
export const hubUsd = (usd: number): string => (!Number.isFinite(usd) ? '—' : usd <= 0 ? '$0.00' : usd >= 0.01 ? `$${usd.toFixed(2)}` : usd < 0.0001 ? '<$0.0001' : `$${usd.toFixed(4)}`);
export const hubSpendRows = (s: HubSpend): Array<{ id: HubSpendPart; label: string; usd: number }> => HUB_SPEND_PARTS.filter(p => !p.quiet || s.parts[p.id] > 0).map(p => ({ id: p.id, label: p.label, usd: s.parts[p.id] }));
/** "Jobs $0.12 · Fact gathering $0.0184 · Decision checks $0.0004", and how many calls had no price. */
export const hubSpendWords = (s: HubSpend): string => [...hubSpendRows(s).map(r => `${r.label} ${hubUsd(r.usd)}`), ...(s.unpriced ? [`${s.unpriced} call${s.unpriced === 1 ? '' : 's'} without a price`] : [])].join(' · ');
