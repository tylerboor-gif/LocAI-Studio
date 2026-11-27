// v6.8.8.2 Gate A — "Private cloud today": the calls LocAI made to Apple's private cloud today (through fm serve or the
// "TAI Cloud" shortcut), Apple's quota state and when it last changed, and what LocAI has learned about the limits from
// its own usage log (.locai/tai/pcc/usage.jsonl). Read once when shown; reading sends nothing.
import { useEffect, useState } from 'react';
import { pccServeStatus, privateCloudTodayLine, type PccServeStatus } from '../utils/tai/brains/pccServe';

export function PrivateCloudToday({ className = 'ui-setting-help' }: { className?: string }) {
  const [status, setStatus] = useState<PccServeStatus | null | 'error'>(null);
  useEffect(() => { let live = true; void pccServeStatus().then(s => { if (live) setStatus(s); }, () => { if (live) setStatus('error'); }); return () => { live = false; }; }, []);
  return <p className={className} role="status" data-private-cloud-today={status === null ? 'reading' : status === 'error' ? 'unknown' : status.usage?.today.calls ?? 0}>
    {status === null ? 'Private cloud today: reading…' : privateCloudTodayLine(status === 'error' ? null : status)}</p>;
}
