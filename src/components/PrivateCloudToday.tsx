// v6.8.8.2 Gate A; v6.8.8.7 session 2 (Gate A3) — "Private cloud today": the detail. LocAI's calls to Apple's cloud in the
// last 24 hours by what they were for, each refusal for the limit with the count that stood, the limit as learned or the
// outside estimate, Cloud Pro, the checks' budget, Apple's own gauge once (as what it is: Apple's gauge for apps, which
// does not count fm serve), and what Apple said when the last call failed. Read once when shown; reading sends nothing.
import { useEffect, useState } from 'react';
import { pccServeStatus, lastFailureLine, type PccServeStatus } from '../utils/tai/brains/pccServe';
import { readPccQuota, APPLE_STATE_WORDS } from '../utils/tai/brains/pccQuota';
import { accountDetail } from '../utils/tai/brains/pccAccount';

export function PrivateCloudToday({ className = 'ui-setting-help' }: { className?: string }) {
  const [status, setStatus] = useState<PccServeStatus | null | 'error'>(null);
  const [gauge, setGauge] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void pccServeStatus().then(s => { if (live) setStatus(s); }, () => { if (live) setStatus('error'); });
    void readPccQuota().then(q => { if (live && q.basis === 'apple' && q.level !== 'unknown') setGauge(APPLE_STATE_WORDS[q.level]); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  const account = status && status !== 'error' && status.usage?.account ? { ...status.usage.account, down: status.down ?? null } : null;
  const failed = status && status !== 'error' ? lastFailureLine(status.receipts) : null;
  return <p className={className} role="status" data-private-cloud-today={status === null ? 'reading' : !account ? 'unknown' : account.routes.pcc.used}>
    {status === null ? 'Private cloud today: reading…' : `${accountDetail(account, gauge)}${failed ? ` · ${failed}` : ''}`}</p>;
}
