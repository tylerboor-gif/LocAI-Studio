// ── brains/paidLedger.ts (v6.8.8.13 session 3, Gate 0.2) — TIA's paid calls in the Global Ledger ──
// Ty, 24 December: Mac TIA is metered and never limited, so every dollar she spends has to be where he looks for it. Her paid calls
// were on the chip and the use page only (paidSpend.ts); Hub › Global Ledger had none of them. Each row is written there under an
// identity made from the row itself, so the same call read again (another window, the next start, a turn TIA Home ran while no window
// was open) writes the same Ledger row and is never counted twice. Counts and dollars only, never words.
import { projectLedgerReceipt } from '../../ledger';
import type { PaidSpendRow } from './paidSpend';

const WHAT: Readonly<Record<PaidSpendRow['what'], string>> = Object.freeze({ answer: 'an answer', query: 'a search line', lesson: 'a lesson', errand: 'a web errand' });
export const paidLedgerId = (r: PaidSpendRow): string => `tia-paid-${r.at}-${r.run || 'x'}-${r.model}-${r.what}`;
/** One paid call as a row of the Global Ledger. Pure. */
export const paidLedgerRow = (r: PaidSpendRow): Parameters<typeof projectLedgerReceipt>[0] => ({
  economicRequestId: paidLedgerId(r), at: r.at, space: 'tia', provider: /^claude/i.test(r.model) ? 'anthropic' : 'gemini', model: r.model, operation: `tia-${r.what}`, usd: r.usd ?? 0,
  spendClassification: r.usd === null ? 'unknown' : 'derived', note: `TIA: ${WHAT[r.what] ?? 'a paid call'}. ${r.usd === null ? 'It was sent, and what it cost is not known.' : 'From the usage the provider reported.'}` });

const written = new Set<string>();
/** Every row not yet written by this window. A row that could not be written is tried again at the next read. */
export async function writePaidLedger(rows: readonly PaidSpendRow[]): Promise<void> {
  for (const r of rows) {
    const id = paidLedgerId(r);
    if (written.has(id)) continue;
    written.add(id);
    try { await projectLedgerReceipt(paidLedgerRow(r)); } catch { written.delete(id); }
  }
}
export function resetPaidLedgerForTests(): void { written.clear(); }
