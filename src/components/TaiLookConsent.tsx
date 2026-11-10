// v6.8.5.3 Gate B — the one retained use of a look approval: a request that came from AMBIENT listening (the TV, another
// person or a mis-hearing could produce it). Short, visible, cancelable; it expires fail-closed (treated as Cancel).
// Typed and owner-started speech turns never show it. Nothing is captured until Allow.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { answerLookConsent, lookConsentRequest, subscribeLookConsent } from '../utils/tai/senses/lookDirect';

export function TaiLookConsent() {
  const req = useSyncExternalStore(subscribeLookConsent, lookConsentRequest, lookConsentRequest);
  const [, tick] = useState(0);
  useEffect(() => { if (!req) return; const t = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(t); }, [req?.id]);
  if (!req) return null;
  const left = Math.max(0, Math.ceil((req.expiresAt - Date.now()) / 1000));
  return <div className="tai-look-consent" role="alertdialog" aria-live="assertive" aria-label="Confirm TAI look" data-tai-look-consent={req.id}>
    <p>Heard “{req.heard}”. Let TAI look at your {req.desk ? 'desk' : req.source === 'camera' ? 'camera' : 'screen'} once?</p>
    <div className="tai-look-consent-actions">
      <button type="button" className="btn btn-primary" data-look-consent="allow" onClick={() => answerLookConsent(req.id, true)}>Allow</button>
      <button type="button" className="btn btn-ghost" data-look-consent="cancel" onClick={() => answerLookConsent(req.id, false)} autoFocus>Cancel</button>
      <span className="tai-fine" aria-hidden>{left}s</span>
    </div>
  </div>;
}
