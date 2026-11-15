// v6.8.7.3 D1 — one plain line: how much of Apple's private cloud is left (Apple's own report when this Mac can read
// it; otherwise LocAI's count of its own uses today, labelled as such). Reading it runs nothing and sends nothing.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { readPccQuota, pccQuotaLine, subscribePccQuota, pccQuotaRevision, type PccQuota } from '../utils/tai/brains/pccQuota';

export function PccQuotaLine({ className = 'ui-setting-help' }: { className?: string }) {
  const revision = useSyncExternalStore(subscribePccQuota, pccQuotaRevision);
  const [quota, setQuota] = useState<PccQuota | null>(null);
  useEffect(() => { let live = true; void readPccQuota().then(q => { if (live) setQuota(q); }); return () => { live = false; }; }, [revision]);
  return <p className={className} role="status" data-pcc-quota={quota?.level ?? 'reading'} data-pcc-basis={quota?.basis ?? ''}>{quota ? pccQuotaLine(quota) : "Apple's private cloud: checking how much is left…"}</p>;
}
