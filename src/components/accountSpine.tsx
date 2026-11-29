// ── accountSpine (v6.8.8.3 Gate D) — every provider Account page shares one section order ──
// Each page keeps its own file and its own extras; this puts whatever widgets it has into the same spine and gives the
// shared ones the same titles:
//   1 Connection & readiness · 2 Models · capabilities · pricing · 3 Spend (spend ledger, provider balance, billing
//   reconciliation) · 4 Work log · 5 the provider's own section (absent where it has none) · 6 Diagnostics and the API
//   console, folded.
// The saved layouts reset to the spine once (the board keys below are new); after that Ty can rearrange again.
import type { WidgetDef } from './WidgetBoard';
import { AccountDiagnostics } from './AccountSection';

export type SpineSlot = 1 | 2 | 3 | 4 | 5 | 6;
export const SPINE_NAMES: Readonly<Record<SpineSlot, string>> = { 1: 'Connection & readiness', 2: 'Models · capabilities · pricing', 3: 'Spend', 4: 'Work log', 5: 'Provider', 6: 'Diagnostics and API console' };
/** A widget id's slot and, for the shared widgets, its one title. An id not listed is the provider's own section (5). */
const KNOWN: Readonly<Record<string, { slot: SpineSlot; order: number; title?: string }>> = {
  'connection-readiness': { slot: 1, order: 0, title: 'Connection & readiness' },
  'provider-models-pricing': { slot: 2, order: 0, title: 'Models · capabilities · pricing' },
  'models-and-pricing': { slot: 2, order: 0, title: 'Models · capabilities · pricing' },
  'spend-ledger': { slot: 3, order: 0, title: 'Spend' },
  'provider-spend': { slot: 3, order: 0, title: 'Spend' },
  'provider-balance': { slot: 3, order: 1, title: 'Provider balance' },
  'billing-reconciliation': { slot: 3, order: 2, title: 'Billing reconciliation' },
  'work-log': { slot: 4, order: 0, title: 'Work log' },
  'provider-diagnostics': { slot: 6, order: 0, title: 'Diagnostics' },
  'connection-diagnostics': { slot: 6, order: 0, title: 'Diagnostics' },
  'api-console': { slot: 6, order: 1, title: 'API console' },
};
export const spineSlotOf = (id: string): SpineSlot => KNOWN[id]?.slot ?? 5;
/** The board key for a provider's account page. New in v6.8.8.3, so every saved layout resets to the spine once. */
export const accountBoardKey = (provider: string) => `locai-acct-layout-${provider}-spine-v1`;

/** The page's widgets in spine order, with the shared titles, the API console folded, and spans adjusted so the grid's
 *  dense packing cannot move a later section above an earlier one (a half-width widget before a full-width one is widened). */
export function accountSpine(widgets: ReadonlyArray<WidgetDef>): WidgetDef[] {
  const sorted = widgets.map((w, i) => ({ w, i, k: KNOWN[w.id] })).sort((a, b) => (a.k?.slot ?? 5) - (b.k?.slot ?? 5) || (a.k?.order ?? 0) - (b.k?.order ?? 0) || a.i - b.i)
    .map(({ w, k }) => ({ ...w, title: k?.title ?? w.title, defaultSpan: w.defaultSpan ?? 6,
      node: w.id === 'api-console' ? <AccountDiagnostics summary="API console">{w.node}</AccountDiagnostics> : w.node }));
  let column = 0;
  for (let i = 0; i < sorted.length; i++) {
    const span = Math.min(12, sorted[i].defaultSpan ?? 6);
    if (column + span > 12) { if (i > 0) sorted[i - 1].defaultSpan = (sorted[i - 1].defaultSpan ?? 6) + (12 - column); column = 0; }
    column = (column + span) % 12;
  }
  return sorted;
}
