// ── TiaQuotaChip (v6.8.8.3 Gate B; v6.8.8.7 session 2, Gate A3) — the top-bar chip on TIA's tab ──
// TIA costs nothing in money, so her tab shows her allowance on Apple's private cloud where the other tabs show session
// spend. Since v6.8.8.7 it says what LocAI knows from its own account of its calls (brains/pccAccount.ts): how many of
// about how many in the last 24 hours, and whose figure that is; when the private cloud is at its limit, since when, when
// it is tried again and who answers meanwhile. Apple's own gauge does not count this route, so it is not the chip's.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { readPccAccount, accountChipWords, accountLine, subscribePccAccount, pccAccountRevision, type PccAccount } from '../utils/tai/brains/pccAccount';
import { requestLabView } from '../utils/tai/insights/labNav';
import { paidChoice, paidName, paidSpend, paidSpendWords, subscribePaidChoice, paidChoiceRevision, subscribePaidSpend, paidSpendRevision } from '../utils/tai/brains/paidBrain';

export function TiaQuotaChip() {
  const revision = useSyncExternalStore(subscribePccAccount, pccAccountRevision, pccAccountRevision);
  const [account, setAccount] = useState<PccAccount | null | 'reading'>('reading');
  useEffect(() => {
    let live = true;
    const read = () => void readPccAccount().then(a => { if (live) setAccount(a); });
    read();
    // The limit's wait ends on its own clock: read again each minute so "at its limit" does not outlive it.
    const t = setInterval(read, 60_000);
    return () => { live = false; clearInterval(t); };
  }, [revision]);
  const a = account === 'reading' ? null : account;
  // v6.8.8.7 s3 (L1.4): while a paid model is chosen, the session's spend sits beside the private-cloud count.
  useSyncExternalStore(subscribePaidChoice, paidChoiceRevision, paidChoiceRevision);
  useSyncExternalStore(subscribePaidSpend, paidSpendRevision, paidSpendRevision);
  const paid = paidChoice() ? { name: paidName() ?? 'Paid brain', spend: paidSpend() } : null;
  // v6.8.8.7 s3 (F4): the chip's detail leads to Check-up › Health › Private cloud use (nothing else on her main stage).
  return <button type="button" className="tia-quota-chip" onClick={() => requestLabView({ lens: 'tai', tab: 'health' })}
    data-tia-quota-chip={account === 'reading' ? 'reading' : !a ? 'unknown' : a.down ? 'down' : a.routes.pcc.limited ? 'limited' : 'counted'} style={{ whiteSpace: 'nowrap', font: 'inherit', color: 'inherit', background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
    title={`${account === 'reading' ? "Apple's private cloud: reading LocAI's account of its calls" : accountLine(a)} Every call, day by day: Check-up › Health › Private cloud use.${paid ? ` ${paid.name}: ${paidSpendWords(paid.spend)}, on your own key.` : ''}`}>Private cloud: <strong>{account === 'reading' ? 'checking…' : accountChipWords(a)}</strong>
    {paid && <span data-tia-paid-spend> · {paid.name}: <strong>${paid.spend.usd.toFixed(paid.spend.usd > 0 && paid.spend.usd < 0.01 ? 4 : 2)}</strong></span>}</button>;
}
