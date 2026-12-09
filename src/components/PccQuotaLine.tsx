// v6.8.7.3 D1; v6.8.8.7 session 2 (Gate A3) — one plain line: what LocAI knows about its allowance on Apple's private
// cloud, from its own account of its calls (brains/pccAccount.ts). Reading it runs nothing and sends nothing.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { readPccAccount, accountLine, subscribePccAccount, pccAccountRevision, type PccAccount } from '../utils/tai/brains/pccAccount';

export function PccQuotaLine({ className = 'ui-setting-help' }: { className?: string }) {
  const revision = useSyncExternalStore(subscribePccAccount, pccAccountRevision);
  const [account, setAccount] = useState<PccAccount | null | 'reading'>('reading');
  useEffect(() => { let live = true; void readPccAccount().then(a => { if (live) setAccount(a); }); return () => { live = false; }; }, [revision]);
  const a = account === 'reading' ? null : account;
  return <p className={className} role="status" data-pcc-quota={account === 'reading' ? 'reading' : !a ? 'unknown' : a.routes.pcc.limited ? 'limited' : 'counted'} data-pcc-basis={a?.routes.pcc.limit.basis ?? ''}>
    {account === 'reading' ? "Apple's private cloud: reading LocAI's account of its calls…" : accountLine(a)}</p>;
}
