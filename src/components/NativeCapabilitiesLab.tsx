// ── NativeCapabilitiesLab.tsx (v6.8.5 M6/M8) — Decision Lab → Native capabilities ──
// One card per native sense: readiness, macOS permission, LocAI consent (turn on / off, or "asked each time"), last
// smoke, recent receipts, and a smoke button. Reads once when opened and on Refresh; no polling. The camera card shows
// its status only; its smoke runs from Test Lab → Acceptance.
import { useCallback, useEffect, useState } from 'react';
import { nativeConsentArm, nativeConsentDisarm, nativeReceipts, type NativeReceipt } from '../utils/tai/nativeClient';
import { senseStates, type SenseState } from '../utils/tai/senses/capabilities';
import { smokeCalendarPreview, smokeCalendarRead, smokeLanguage, smokeScreen, smokeSpotlight, smokeVision, type SmokeOutcome } from '../utils/tai/senses/smoke';
import { requestCalendarAccess } from '../utils/tai/senses/calendar';
import { CalendarPreviewCard } from './CalendarPreviewCard';

const SMOKES: Record<string, () => Promise<SmokeOutcome> | SmokeOutcome> = {
  'vision-text': smokeVision, 'screen-capture': () => smokeScreen(), language: smokeLanguage,
  'calendar-read': smokeCalendarRead, 'calendar-create': () => smokeCalendarPreview(), spotlight: smokeSpotlight,
};
const until = (t: number | null) => (t ? `on until ${new Date(t).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'on');
const readinessText = (s: SenseState) => s.readiness.startsWith('app-') ? `LocAI Senses is ${s.readiness.slice(4)}` : s.readiness === 'built-not-enabled' ? 'Built, not enabled for TAI' : s.readiness;

export function NativeCapabilitiesLab() {
  const [states, setStates] = useState<SenseState[] | null>(null);
  const [receipts, setReceipts] = useState<NativeReceipt[]>([]);
  const [smoke, setSmoke] = useState<Record<string, SmokeOutcome | { running: true } | { error: string }>>({});
  const [folders, setFolders] = useState('');
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try { const [s, r] = await Promise.all([senseStates(), nativeReceipts()]); setStates(s); setReceipts(r.receipts); setError(''); }
    catch (e) { setError(`The LocAI launcher is not reachable: ${(e as Error).message}`); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); setError(''); } catch (e) { setError((e as Error).message); } await refresh(); };
  const run = async (id: string) => {
    setSmoke(m => ({ ...m, [id]: { running: true } }));
    try { const out = await SMOKES[id](); setSmoke(m => ({ ...m, [id]: out })); }
    catch (e) { setSmoke(m => ({ ...m, [id]: { error: (e as Error).message } })); }
    void refresh();
  };
  return (
    <section className="dl-surface ncl" data-native-capabilities>
      <h2>Native capabilities</h2>
      <p>TAI's senses on this Mac, one card each. A macOS permission is not consent: each sense also needs your go-ahead in LocAI, either switched on for a while or asked every time. Nothing here runs until you click.</p>
      <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button>
      {error && <p role="alert">{error}</p>}
      {!states && !error && <p>Reading LocAI Senses…</p>}
      <div className="ncl-grid">
        {states?.map(s => {
          const out = smoke[s.id], ledger = s.ledger;
          const recent = receipts.filter(r => r.module === s.spec.module).slice(-3).reverse();
          return (
            <article key={s.id} className="ncl-card" data-capability={s.id} data-readiness={s.readiness}>
              <h3>{s.spec.title}</h3>
              <p className="ncl-what">{s.spec.what}</p>
              <dl>
                <dt>Ready</dt><dd>{readinessText(s)}</dd>
                <dt>macOS permission</dt><dd>{s.permission}</dd>
                <dt>LocAI consent</dt><dd data-consent={s.consent}>{s.policyBlocked ? 'Not available to TAI' : ledger?.kind === 'per-use' ? 'Asked each time' : ledger?.armed ? until(ledger.expiresAt) : 'off'}</dd>
                {ledger?.lastUse && <><dt>Last decision</dt><dd>{ledger.lastUse.action}{ledger.lastUse.reason ? ` (${ledger.lastUse.reason})` : ''} · {new Date(ledger.lastUse.at).toLocaleTimeString()}</dd></>}
              </dl>
              {ledger?.kind === 'standing' && !s.policyBlocked && (ledger.armed
                ? <button type="button" className="tai-pill" onClick={() => void act(() => nativeConsentDisarm(ledger.id))}>Turn off</button>
                : s.id === 'spotlight'
                  ? <div className="ncl-folders"><label>Folders TAI may search (one per line)<textarea rows={2} value={folders} onChange={e => setFolders(e.target.value)} placeholder="/Users/you/Music/Projects" /></label>
                      <button type="button" className="tai-pill" disabled={!folders.trim()} onClick={() => void act(() => nativeConsentArm('spotlight', { scopes: folders.split('\n').map(f => f.trim()).filter(Boolean) }))}>Turn on for today</button></div>
                  : <button type="button" className="tai-pill" onClick={() => void act(() => nativeConsentArm(ledger.id))}>Turn on for today</button>)}
              {s.id === 'calendar-read' && s.permission !== 'granted' && s.appState === 'ready' && <button type="button" className="tai-pill" onClick={() => void act(requestCalendarAccess)}>Ask macOS for calendar access</button>}
              {ledger?.scopes && <p className="ncl-fine">{ledger.scopes.length} folder{ledger.scopes.length === 1 ? '' : 's'} chosen</p>}
              {SMOKES[s.id] && <button type="button" className="btn btn-ghost" disabled={!!out && 'running' in out} onClick={() => void run(s.id)}>{out && 'running' in out ? 'Running…' : 'Run smoke'}</button>}
              {s.id === 'camera' && <p className="ncl-fine">The camera smoke runs from Test Lab → Acceptance (Mac loop C).</p>}
              {out && 'status' in out && <div className="ncl-smoke" data-smoke-status={out.status}><strong>{out.status === 'needs-owner' ? 'Check this' : out.status}</strong> {out.detail}
                {out.view?.events && <ul>{out.view.events.map((e, i) => <li key={i}>{new Date(e.start).toLocaleString()} · {e.title}</li>)}</ul>}
                {out.view?.preview && <CalendarPreviewCard preview={out.view.preview} />}
                {out.view?.text && <pre>{out.view.text}</pre>}</div>}
              {out && 'error' in out && <p className="ncl-smoke" data-smoke-status="fail" role="alert">{out.error}</p>}
              {recent.length > 0 && <ul className="ncl-receipts">{recent.map(r => <li key={r.callId}>{r.op} · {r.resultClass} · {r.ms} ms{r.consentRef ? ' · with consent' : ''}</li>)}</ul>}
            </article>
          );
        })}
      </div>
    </section>
  );
}
