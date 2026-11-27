import { HandsWindowInspection } from './HandsWindowInspection';
import { TaiBoard } from './TaiWorkspaceFrame';
import { Surface, SurfaceHead, Button, ButtonRow, Disclosure, Field, TextArea, Select, SettingRow } from './ui';
// ── NativeCapabilitiesLab.tsx (v6.8.5 M6/M8; v6.8.6.3 Gate C: moved from Decision Lab to Test Lab → Native capabilities) ──
// One card per native sense: readiness, macOS permission, LocAI consent (turn on / off, or "asked each time"), last
// smoke, recent receipts, and a smoke button. Reads once when opened and on Refresh; no polling. The camera card shows
// its status only; its smoke runs from Test Lab → Acceptance.
// v6.8.6.4 Gate 5: built from the shared blocks (Surface, Button set, Select, Field, Disclosure). Same data hooks.
import { useCallback, useEffect, useState } from 'react';
import { nativeConsentArm, nativeConsentDisarm, nativeConsentKeepOn, nativeReceipts, type NativeReceipt } from '../utils/tai/nativeClient';
import { senseStates, type SenseState } from '../utils/tai/senses/capabilities';
import { smokeCalendarPreview, smokeCalendarRead, smokeLanguage, smokeScreen, smokeSpotlight, smokeVision, type SmokeOutcome } from '../utils/tai/senses/smoke';
import { requestCalendarAccess } from '../utils/tai/senses/calendar';
import { CalendarPreviewCard } from './CalendarPreviewCard';
import { LookSourcesSettings } from './LookSourcesSettings';
import { MICRO_BENCHES, composeVisionQuestion, type ComposeResult, type MicroBench } from '../utils/tai/senses/microbench';
import { pccServeStatus, pccServeLine, pccRouteLine, restartPccServe, type PccServeStatus } from '../utils/tai/brains/pccServe';
import { PrivateCloudToday } from './PrivateCloudToday';

/** v6.8.8.2 Gate A: Apple's private cloud through macOS 27's `fm serve`, supervised by the launcher. Read on open and Refresh. */
function PccServeCard({ revision }: { revision: number }) {
  const [s, setS] = useState<PccServeStatus | null>(null), [err, setErr] = useState('');
  const read = useCallback(async () => { try { setS(await pccServeStatus()); setErr(''); } catch (e) { setErr((e as Error).message); } }, []);
  useEffect(() => { const t = setTimeout(() => void read(), 0); return () => clearTimeout(t); }, [read, revision]);
  const last = s?.receipts.at(-1);
  return (
    <Surface level={2} as="article" data-capability="pcc-serve" data-pcc-serve-state={s?.state ?? (err ? 'unknown' : 'reading')}>
      <SurfaceHead level={4} title="Apple's private cloud (fm serve)" help="macOS 27's own fm tool serves Apple's private cloud on this Mac only (loopback). Apple answers it only from a Terminal, so LocAI runs it in the Terminal session you started LocAI from, or else in a minimised Terminal window titled “LocAI private cloud” (closing that window turns the private cloud off). LocAI checks it every 30 seconds and restarts it if it stops. Nothing is installed or downloaded for it." />
      {err ? <p className="ui-alert" role="alert">{err}</p> : <p className="ui-note" data-pcc-serve-line>{s ? pccServeLine(s) : 'Reading…'}</p>}
      {s && pccRouteLine(s) && <p className="ui-note" data-pcc-route={s.route ?? 'none'} data-pcc-available={String(s.pccCheck?.available ?? 'unknown')}>{pccRouteLine(s)}</p>}
      <PrivateCloudToday className="ui-note" />
      {last && <p className="ui-note" data-pcc-last-receipt>Last call: {last.model} · {last.ok ? 'answered' : `failed (${last.error?.code ?? 'error'})`}{last.firstTextMs != null ? ` · first text ${(last.firstTextMs / 1000).toFixed(1)} s` : ''}{last.totalMs != null ? ` · ${(last.totalMs / 1000).toFixed(1)} s in all` : ''}</p>}
      {s && !['missing', 'unsupported'].includes(s.state) && <ButtonRow style={{ marginTop: 8 }}><Button size="sm" variant="quiet" onClick={() => void restartPccServe().then(setS, e => setErr((e as Error).message))} data-pcc-serve-restart>Restart fm serve</Button></ButtonRow>}
    </Surface>
  );
}

const SMOKES: Record<string, () => Promise<SmokeOutcome> | SmokeOutcome> = {
  'vision-text': smokeVision, 'screen-capture': () => smokeScreen(), language: smokeLanguage,
  'calendar-read': smokeCalendarRead, 'calendar-create': () => smokeCalendarPreview(), spotlight: smokeSpotlight,
};
const until = (t: number | null) => (t ? `on until ${new Date(t).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'on');
const since = (t?: number | null) => (t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'unknown');
/** v6.8.6.3 Gate B: a read sense's LocAI consent in plain words: standing (until you turn it off), for today, or off. */
const consentWords = (l: { armed: boolean | null; expiresAt: number | null; standing?: boolean; armedAt?: number | null }) =>
  l.standing ? `on until you turn it off · since ${since(l.armedAt)}` : l.armed ? `${until(l.expiresAt)} (for today)` : 'off';
const readinessText = (s: SenseState) => s.readiness.startsWith('app-') ? `LocAI Senses is ${s.readiness.slice(4)}` : s.readiness === 'built-not-enabled' ? 'Built, not enabled for TIA' : s.readiness;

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
  const benchView = (id: string) => { const b = bench[id]; if (!b) return null; if ('running' in b) return <p className="ui-note">Measuring…</p>; if ('error' in b) return <p className="ncl-smoke ui-alert" data-smoke-status="fail" role="alert">{b.error}</p>;
    return <p className="ui-note" data-micro-bench={id}>{Object.entries(b.metrics).map(([k, m]) => `${k} ${m.value} ${m.unit}${m.p90 != null ? ` (p90 ${m.p90})` : ''} · n=${m.n}`).join(' · ')} · saved to benchmarks</p>; };
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(async () => {
    setRevision(r => r + 1);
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
    <Surface data-native-capabilities aria-labelledby="ncl-h">
      <SurfaceHead id="ncl-h" level={2} title="Senses & permissions"
        help="TIA's senses on this Mac. macOS permission is not enough: each sense also needs your go-ahead here, either on for a while or asked every time. Nothing runs until you click."
        actions={<Button variant="quiet" size="sm" onClick={() => void refresh()}>Refresh</Button>} />
      {error && <p role="alert" className="ui-alert">{error}</p>}
      {!states && !error && <p className="ui-note">Reading LocAI Senses…</p>}
      <TaiBoard id="native-senses" panels={[...(['Calendar', 'Vision & capture', 'Files & language'] as const).map(group => ({id: group, title: group, span: 12 as const, content: <section key={group} className="tai-native-group" aria-label={group}><h3 className="ui-surface-title" style={{ margin: '6px 0 10px' }}>{group}</h3><div className="ui-grid-2">
        {states?.filter(s => (s.id.startsWith('calendar') ? 'Calendar' : /vision|screen|camera/.test(s.id) ? 'Vision & capture' : 'Files & language') === group).map(s => {
          const out = smoke[s.id], ledger = s.ledger;
          const recent = receipts.filter(r => r.module === s.spec.module).slice(-3).reverse();
          return (
            <Surface level={2} as="article" key={s.id} data-capability={s.id} data-readiness={s.readiness}>
              <SurfaceHead level={4} title={s.spec.title} help={s.spec.what} />
              <dl className="ui-facts">
                <dt>Ready</dt><dd>{readinessText(s)}</dd>
                <dt>macOS permission</dt><dd>{s.permission}</dd>
                <dt>Your go-ahead</dt><dd data-consent={s.consent} data-consent-standing={ledger?.standing ? 'standing' : ledger?.armed ? 'today' : 'off'}>{s.policyBlocked ? 'Not available to TIA' : ledger?.kind === 'per-use' ? 'Asked each time' : ledger ? consentWords(ledger) : 'off'}</dd>
                {ledger?.canStand && <><dt>Last used</dt><dd data-consent-last-used>{ledger.lastUsedAt ? since(ledger.lastUsedAt) : 'not yet'}</dd></>}
                {ledger?.lastUse && <><dt>Last decision</dt><dd>{ledger.lastUse.action}{ledger.lastUse.reason ? ` (${ledger.lastUse.reason})` : ''} · {new Date(ledger.lastUse.at).toLocaleTimeString()}</dd></>}
              </dl>
              {ledger?.kind === 'standing' && !s.policyBlocked && (ledger.armed
                ? <ButtonRow className="ncl-consent-actions" style={{ marginTop: 12 }}>
                    {/* v6.8.6.3 Gate B: one tap turns it off; a read sense on for today stays temporary until you tap Keep this on. */}
                    <Button size="sm" variant="danger" onClick={() => void act(() => nativeConsentDisarm(ledger.id))} data-consent-revoke={ledger.id}>Turn off</Button>
                    {ledger.canStand && !ledger.standing && <Button size="sm" onClick={() => void act(() => nativeConsentKeepOn(ledger.id))} data-consent-keep-on={ledger.id}>Keep this on</Button>}
                  </ButtonRow>
                : s.id === 'spotlight'
                  ? <div className="ncl-folders" style={{ marginTop: 12 }}>
                      <SettingRow label="Folders TIA may search" help="One per line." htmlFor="ncl-folders" control={null} />
                      <TextArea id="ncl-folders" width="full" rows={2} value={folders} onChange={e => setFolders(e.target.value)} placeholder="/Users/you/Music/Projects" />
                      <ButtonRow className="ncl-consent-actions" style={{ marginTop: 8 }}>
                        <Button size="sm" variant="primary" disabled={!folders.trim()} onClick={() => void act(() => nativeConsentArm('spotlight', { scopes: folders.split('\n').map(f => f.trim()).filter(Boolean), standing: true }))} data-consent-standing-on="spotlight">Keep on until I turn it off</Button>
                        <Button size="sm" disabled={!folders.trim()} onClick={() => void act(() => nativeConsentArm('spotlight', { scopes: folders.split('\n').map(f => f.trim()).filter(Boolean) }))}>Turn on for today</Button>
                      </ButtonRow></div>
                  : <ButtonRow className="ncl-consent-actions" style={{ marginTop: 12 }}>
                      {ledger.canStand && <Button size="sm" variant="primary" onClick={() => void act(() => nativeConsentArm(ledger.id, { standing: true }))} data-consent-standing-on={ledger.id}>Keep on until I turn it off</Button>}
                      <Button size="sm" onClick={() => void act(() => nativeConsentArm(ledger.id))}>Turn on for today</Button>
                    </ButtonRow>)}
              {ledger?.canStand && <p className="ui-note">Reading only. Kept on this Mac; LocAI never turns it on by itself. Adding, sending and deleting still ask each time.</p>}
              {s.id === 'calendar-read' && s.permission !== 'granted' && s.appState === 'ready' && <ButtonRow style={{ marginTop: 8 }}><Button size="sm" onClick={() => void act(requestCalendarAccess)}>Ask macOS for calendar access</Button></ButtonRow>}
              {ledger?.scopes && <p className="ui-note">{ledger.scopes.length} folder{ledger.scopes.length === 1 ? '' : 's'} chosen</p>}
              {(SMOKES[s.id] || MICRO_BENCHES[s.id]) && <ButtonRow style={{ marginTop: 10 }}>
                {SMOKES[s.id] && <Button size="sm" variant="quiet" disabled={!!out && 'running' in out} onClick={() => void run(s.id)}>{out && 'running' in out ? 'Running…' : 'Run smoke'}</Button>}
                {MICRO_BENCHES[s.id] && <Button size="sm" variant="quiet" disabled={!!bench[s.id] && 'running' in bench[s.id]} onClick={() => void runBench(s.id)} title={MICRO_BENCHES[s.id].label}>Run micro-bench</Button>}
              </ButtonRow>}
              {benchView(s.id)}
              {s.id === 'camera' && <p className="ui-note">The camera smoke runs from Test Lab → Acceptance (Mac loop C).</p>}
              {out && 'status' in out && <div className="ncl-smoke" data-smoke-status={out.status}><strong>{out.status === 'needs-owner' ? 'Check this' : out.status}</strong> {out.detail}
                {out.view?.events && <ul>{out.view.events.map((e, i) => <li key={i}>{new Date(e.start).toLocaleString()} · {e.title}</li>)}</ul>}
                {out.view?.preview && <CalendarPreviewCard preview={out.view.preview} />}
                {out.view?.text && <pre>{out.view.text}</pre>}</div>}
              {out && 'error' in out && <p className="ncl-smoke ui-alert" data-smoke-status="fail" role="alert">{out.error}</p>}
              {recent.length > 0 && <Disclosure className="ncl-receipt-details" title={`Latest: ${recent[0].op} · ${recent[0].resultClass} · ${recent[0].ms} ms`}><ul className="ncl-receipts">{recent.map(r => <li key={r.callId}>{r.op} · {r.resultClass} · {r.ms} ms{r.consentRef ? ' · with consent' : ''}</li>)}</ul></Disclosure>}
            </Surface>
          );
        })}
        {/* v6.8.6.6: the desk look's camera and the other look sources, beside the camera and screen senses. */}
        {group === 'Vision & capture' && <LookSourcesSettings />}
      </div></section>})), {id: 'window-inspection', title: 'Selected-window inspection', span: 12, content: <HandsWindowInspection />}, {id: 'benchmarks', title: 'Model & integration tests', span: 12, content: (
      <section className="tai-native-group" aria-label="Model and integration tests"><h3 className="ui-surface-title" style={{ margin: '6px 0 10px' }}>Model &amp; integration tests</h3><div className="ui-grid-2">
      <PccServeCard revision={revision} />
      <Surface level={2} as="article" data-capability="apple-model">
        <SurfaceHead level={4} title="Apple model" help={`${MICRO_BENCHES['apple-model'].label}.`} />
        <ButtonRow><Button size="sm" variant="quiet" disabled={!!bench['apple-model'] && 'running' in bench['apple-model']} onClick={() => void runBench('apple-model')}>Run micro-bench</Button></ButtonRow>
        {benchView('apple-model')}
      </Surface>
      <Surface level={2} as="article" data-compose-test>
        <SurfaceHead level={4} title="Compose test" help="Vision reads an image, then Apple's model answers one typed question about its text. Both stages are timed and saved." />
        <SettingRow label="Question" htmlFor="ncl-compose-q" control={<Field id="ncl-compose-q" width="md" value={composeQ} onChange={e => setComposeQ(e.target.value)} />} />
        <SettingRow label="Image" control={<Select label="Image" width="md" value={composeSrc} onChange={setComposeSrc} options={[{ value: 'fixture', label: 'Bundled test image' }, { value: 'screen', label: 'My main display', hint: 'Asked each time' }]} />} />
        <ButtonRow style={{ marginTop: 8 }}><Button size="sm" variant="quiet" disabled={!!compose && 'running' in compose} onClick={() => void runCompose()}>Run compose test</Button></ButtonRow>
        {compose && 'answer' in compose && <p className="ncl-smoke" data-compose-answer={compose.answer}><strong>{compose.answer}</strong> — {compose.reason} · Vision {compose.visionMs} ms ({compose.lines} lines) · Apple {compose.appleMs} ms</p>}
        {compose && 'error' in compose && <p className="ncl-smoke ui-alert" data-smoke-status="fail" role="alert">{compose.error}</p>}
      </Surface>
      </div></section>)}]} />
    </Surface>
  );
}
