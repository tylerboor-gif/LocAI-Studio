import { TaiBoard } from './TaiWorkspaceFrame';
// ── NativeCapabilitiesLab.tsx (v6.8.5 M6/M8; v6.8.6.3 Gate C: moved from Decision Lab to Test Lab → Native capabilities) ──
// One card per native sense: readiness, macOS permission, LocAI consent (turn on / off, or "asked each time"), last
// smoke, recent receipts, and a smoke button. Reads once when opened and on Refresh; no polling. The camera card shows
// its status only; its smoke runs from Test Lab → Acceptance.
import { useCallback, useEffect, useState } from 'react';
import { nativeConsentArm, nativeConsentDisarm, nativeConsentKeepOn, nativeReceipts, type NativeReceipt } from '../utils/tai/nativeClient';
import { senseStates, type SenseState } from '../utils/tai/senses/capabilities';
import { smokeCalendarPreview, smokeCalendarRead, smokeLanguage, smokeScreen, smokeSpotlight, smokeVision, type SmokeOutcome } from '../utils/tai/senses/smoke';
import { requestCalendarAccess } from '../utils/tai/senses/calendar';
import { CalendarPreviewCard } from './CalendarPreviewCard';
import { MICRO_BENCHES, composeVisionQuestion, type ComposeResult, type MicroBench } from '../utils/tai/senses/microbench';

const SMOKES: Record<string, () => Promise<SmokeOutcome> | SmokeOutcome> = {
  'vision-text': smokeVision, 'screen-capture': () => smokeScreen(), language: smokeLanguage,
  'calendar-read': smokeCalendarRead, 'calendar-create': () => smokeCalendarPreview(), spotlight: smokeSpotlight,
};
const until = (t: number | null) => (t ? `on until ${new Date(t).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'on');
const since = (t?: number | null) => (t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'unknown');
/** v6.8.6.3 Gate B: a read sense's LocAI consent in plain words: standing (until you turn it off), for today, or off. */
const consentWords = (l: { armed: boolean | null; expiresAt: number | null; standing?: boolean; armedAt?: number | null }) =>
  l.standing ? `on until you turn it off · since ${since(l.armedAt)}` : l.armed ? `${until(l.expiresAt)} (for today)` : 'off';
const readinessText = (s: SenseState) => s.readiness.startsWith('app-') ? `LocAI Senses is ${s.readiness.slice(4)}` : s.readiness === 'built-not-enabled' ? 'Built, not enabled for TAI' : s.readiness;

export function NativeCapabilitiesLab() {
  const [states, setStates] = useState<SenseState[] | null>(null);
  const [receipts, setReceipts] = useState<NativeReceipt[]>([]);
  const [smoke, setSmoke] = useState<Record<string, SmokeOutcome | { running: true } | { error: string }>>({});
  const [folders, setFolders] = useState('');
  const [bench, setBench] = useState<Record<string, MicroBench | { running: true } | { error: string }>>({});
  const [composeQ, setComposeQ] = useState('Does this show an error?'), [composeSrc, setComposeSrc] = useState<'fixture' | 'screen'>('fixture');
  const [compose, setCompose] = useState<ComposeResult | { running: true } | { error: string } | null>(null);
  const runBench = async (id: string) => {
    setBench(m => ({ ...m, [id]: { running: true } }));
    try { const out = await MICRO_BENCHES[id].run(); setBench(m => ({ ...m, [id]: out })); }
    catch (e) { setBench(m => ({ ...m, [id]: { error: (e as Error).message } })); }
  };
  const runCompose = async () => { setCompose({ running: true }); try { setCompose(await composeVisionQuestion(composeQ, composeSrc)); } catch (e) { setCompose({ error: (e as Error).message }); } };
  const benchView = (id: string) => { const b = bench[id]; if (!b) return null; if ('running' in b) return <p className="ncl-fine">Measuring…</p>; if ('error' in b) return <p className="ncl-smoke" data-smoke-status="fail" role="alert">{b.error}</p>;
    return <p className="ncl-fine" data-micro-bench={id}>{Object.entries(b.metrics).map(([k, m]) => `${k} ${m.value} ${m.unit}${m.p90 != null ? ` (p90 ${m.p90})` : ''} · n=${m.n}`).join(' · ')} · saved to benchmarks</p>; };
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
      <h2>Senses &amp; permissions</h2>
      <p>TAI's senses on this Mac, one card each. A macOS permission is not consent: each sense also needs your go-ahead in LocAI, either switched on for a while or asked every time. Nothing here runs until you click.</p>
      <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button>
      {error && <p role="alert">{error}</p>}
      {!states && !error && <p>Reading LocAI Senses…</p>}
      <TaiBoard id="native-senses" panels={[...(['Calendar', 'Vision & capture', 'Files & language'] as const).map(group => ({id: group, title: group, span: 12 as const, content: <section key={group} className="tai-native-group" aria-label={group}><h3>{group}</h3><div className="ncl-grid">
        {states?.filter(s => (s.id.startsWith('calendar') ? 'Calendar' : /vision|screen|camera/.test(s.id) ? 'Vision & capture' : 'Files & language') === group).map(s => {
          const out = smoke[s.id], ledger = s.ledger;
          const recent = receipts.filter(r => r.module === s.spec.module).slice(-3).reverse();
          return (
            <article key={s.id} className="ncl-card" data-capability={s.id} data-readiness={s.readiness}>
              <h3>{s.spec.title}</h3>
              <p className="ncl-what">{s.spec.what}</p>
              <dl>
                <dt>Ready</dt><dd>{readinessText(s)}</dd>
                <dt>macOS permission</dt><dd>{s.permission}</dd>
                <dt>LocAI consent</dt><dd data-consent={s.consent} data-consent-standing={ledger?.standing ? 'standing' : ledger?.armed ? 'today' : 'off'}>{s.policyBlocked ? 'Not available to TAI' : ledger?.kind === 'per-use' ? 'Asked each time' : ledger ? consentWords(ledger) : 'off'}</dd>
                {ledger?.canStand && <><dt>Last used</dt><dd data-consent-last-used>{ledger.lastUsedAt ? since(ledger.lastUsedAt) : 'not yet'}</dd></>}
                {ledger?.lastUse && <><dt>Last decision</dt><dd>{ledger.lastUse.action}{ledger.lastUse.reason ? ` (${ledger.lastUse.reason})` : ''} · {new Date(ledger.lastUse.at).toLocaleTimeString()}</dd></>}
              </dl>
              {ledger?.kind === 'standing' && !s.policyBlocked && (ledger.armed
                ? <div className="ncl-consent-actions">
                    {/* v6.8.6.3 Gate B: one tap turns it off; a read sense on for today stays temporary until you tap Keep this on. */}
                    <button type="button" className="tai-pill" onClick={() => void act(() => nativeConsentDisarm(ledger.id))} data-consent-revoke={ledger.id}>Turn off</button>
                    {ledger.canStand && !ledger.standing && <button type="button" className="tai-pill" onClick={() => void act(() => nativeConsentKeepOn(ledger.id))} data-consent-keep-on={ledger.id}>Keep this on</button>}
                  </div>
                : s.id === 'spotlight'
                  ? <div className="ncl-folders"><label>Folders TAI may search (one per line)<textarea rows={2} value={folders} onChange={e => setFolders(e.target.value)} placeholder="/Users/you/Music/Projects" /></label>
                      <div className="ncl-consent-actions">
                        <button type="button" className="tai-pill" disabled={!folders.trim()} onClick={() => void act(() => nativeConsentArm('spotlight', { scopes: folders.split('\n').map(f => f.trim()).filter(Boolean), standing: true }))} data-consent-standing-on="spotlight">Keep on until I turn it off</button>
                        <button type="button" className="tai-pill tai-pill-tertiary" disabled={!folders.trim()} onClick={() => void act(() => nativeConsentArm('spotlight', { scopes: folders.split('\n').map(f => f.trim()).filter(Boolean) }))}>Turn on for today</button>
                      </div></div>
                  : <div className="ncl-consent-actions">
                      {ledger.canStand && <button type="button" className="tai-pill" onClick={() => void act(() => nativeConsentArm(ledger.id, { standing: true }))} data-consent-standing-on={ledger.id}>Keep on until I turn it off</button>}
                      <button type="button" className={`tai-pill${ledger.canStand ? ' tai-pill-tertiary' : ''}`} onClick={() => void act(() => nativeConsentArm(ledger.id))}>Turn on for today</button>
                    </div>)}
              {ledger?.canStand && <p className="ncl-fine">Reading only. Kept on this Mac; LocAI never turns it on by itself. Adding, sending and deleting still ask each time.</p>}
              {s.id === 'calendar-read' && s.permission !== 'granted' && s.appState === 'ready' && <button type="button" className="tai-pill" onClick={() => void act(requestCalendarAccess)}>Ask macOS for calendar access</button>}
              {ledger?.scopes && <p className="ncl-fine">{ledger.scopes.length} folder{ledger.scopes.length === 1 ? '' : 's'} chosen</p>}
              {SMOKES[s.id] && <button type="button" className="btn btn-ghost" disabled={!!out && 'running' in out} onClick={() => void run(s.id)}>{out && 'running' in out ? 'Running…' : 'Run smoke'}</button>}
              {MICRO_BENCHES[s.id] && <button type="button" className="btn btn-ghost" disabled={!!bench[s.id] && 'running' in bench[s.id]} onClick={() => void runBench(s.id)} title={MICRO_BENCHES[s.id].label}>Run micro-bench</button>}
              {benchView(s.id)}
              {s.id === 'camera' && <p className="ncl-fine">The camera smoke runs from Test Lab → Acceptance (Mac loop C).</p>}
              {out && 'status' in out && <div className="ncl-smoke" data-smoke-status={out.status}><strong>{out.status === 'needs-owner' ? 'Check this' : out.status}</strong> {out.detail}
                {out.view?.events && <ul>{out.view.events.map((e, i) => <li key={i}>{new Date(e.start).toLocaleString()} · {e.title}</li>)}</ul>}
                {out.view?.preview && <CalendarPreviewCard preview={out.view.preview} />}
                {out.view?.text && <pre>{out.view.text}</pre>}</div>}
              {out && 'error' in out && <p className="ncl-smoke" data-smoke-status="fail" role="alert">{out.error}</p>}
              {recent.length > 0 && <details className="ncl-receipt-details"><summary>Latest: {recent[0].op} · {recent[0].resultClass} · {recent[0].ms} ms</summary><ul className="ncl-receipts">{recent.map(r => <li key={r.callId}>{r.op} · {r.resultClass} · {r.ms} ms{r.consentRef ? ' · with consent' : ''}</li>)}</ul></details>}
            </article>
          );
        })}
      </div></section>})), {id: 'benchmarks', title: 'Model & integration tests', span: 12, content: (
      <section className="tai-native-group" aria-label="Model and integration tests"><h3>Model &amp; integration tests</h3><div className="ncl-grid">
      <article className="ncl-card" data-capability="apple-model">
        <h3>Apple model</h3>
        <p className="ncl-what">{MICRO_BENCHES['apple-model'].label}.</p>
        <button type="button" className="btn btn-ghost" disabled={!!bench['apple-model'] && 'running' in bench['apple-model']} onClick={() => void runBench('apple-model')}>Run micro-bench</button>
        {benchView('apple-model')}
      </article>
      <article className="ncl-card" data-compose-test>
        <h3>Compose test</h3>
        <p className="ncl-what">Vision reads an image, then Apple's model answers one typed question about the text. Both stages are timed and saved.</p>
        <label>Question<input value={composeQ} onChange={e => setComposeQ(e.target.value)} /></label>
        <label>Image<select value={composeSrc} onChange={e => setComposeSrc(e.target.value as 'fixture' | 'screen')}><option value="fixture">Bundled test image</option><option value="screen">Capture my main display (asked each time)</option></select></label>
        <button type="button" className="btn btn-ghost" disabled={!!compose && 'running' in compose} onClick={() => void runCompose()}>Run compose test</button>
        {compose && 'answer' in compose && <p className="ncl-smoke" data-compose-answer={compose.answer}><strong>{compose.answer}</strong> — {compose.reason} · Vision {compose.visionMs} ms ({compose.lines} lines) · Apple {compose.appleMs} ms</p>}
        {compose && 'error' in compose && <p className="ncl-smoke" data-smoke-status="fail" role="alert">{compose.error}</p>}
      </article>
      </div></section>)}]} />
    </section>
  );
}
