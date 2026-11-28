// ── TiaQuotaChip (v6.8.8.3 Gate B) — the top-bar chip on TIA's tab ──
// TIA costs nothing in money, so her tab shows the state of Apple's private cloud allowance where the other tabs show
// session spend. It reads the same quota the rail's line reads (brains/pccQuota.ts); it never spends a call.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { readPccQuota, pccQuotaLine, subscribePccQuota, pccQuotaRevision, type PccQuota } from '../utils/tai/brains/pccQuota';

/** The chip's words for a quota reading. Apple's own state when it can be read; LocAI's count otherwise. */
export function tiaQuotaWords(q: PccQuota | null): string {
  if (!q) return 'checking…';
  if (q.level === 'plenty') return 'plenty left';
  if (q.level === 'low') return 'approaching the limit';
  if (q.level === 'spent') return 'limit reached';
  return q.countToday === 1 ? 'used once today' : `used ${q.countToday} times today`;
}

export function TiaQuotaChip() {
  const revision = useSyncExternalStore(subscribePccQuota, pccQuotaRevision, pccQuotaRevision);
  const [quota, setQuota] = useState<PccQuota | null>(null);
  useEffect(() => { let live = true; void readPccQuota().then(q => { if (live) setQuota(q); }).catch(() => undefined); return () => { live = false; }; }, [revision]);
  return <span data-tia-quota-chip={quota?.level ?? 'reading'} style={{ whiteSpace: 'nowrap' }} title={quota ? pccQuotaLine(quota) : "Apple's private cloud: checking how much is left"}>Private cloud: <strong>{tiaQuotaWords(quota)}</strong></span>;
}
