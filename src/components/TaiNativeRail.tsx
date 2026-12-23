// ── TaiNativeRail.tsx (v6.8.5 M1) — Test Lab rail: speed, native apps, acceptance ──
// Plain-language status for the owner. Everything here reads the launcher; nothing calls native code directly.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { clearStallBadge, getStallSnapshot, startStallMonitor, subscribeStalls, stallReport } from '../utils/perf/stallMonitor';
import { nativeBuild, nativeReceipts, nativeStatus, type NativeReceipt, type NativeStatus } from '../utils/tai/nativeClient';
import { getAppleActivity, subscribeAppleActivity } from '../utils/tai/telemetry/appleActivity';
import { Button, ButtonRow, DetailPill, Select } from './ui';
import { acceptanceFileName, applyOwnerAnswer, buildAcceptanceReport, checksForLoop, runCheck, type MacLoop } from '../utils/tai/acceptance';
import { acceptanceSnapshot, setAcceptanceLoop, setAcceptanceRecord, subscribeAcceptance, updateAcceptanceRecord } from '../utils/tai/acceptanceStore';

const STATE_LABEL: Record<string, string> = { ready: 'Running', launching: 'Starting…', restarting: 'Restarting…', failed: 'Failed', stopped: 'Not running' };

export function StallBadge() {
  const s = useSyncExternalStore(subscribeStalls, getStallSnapshot);
  if (!s.badge) return null;
  return (
    <button type="button" className="tn-badge" data-stall-badge title={`Worst: ${s.worstMs} ms · ${s.badge.attribution}${s.badge.detail?.pageHidden ? ' (the page was hidden during it)' : ''}. Details: TIA Tuning → Diagnostics → Speed. Click to clear.`} onClick={clearStallBadge}>
      Stall {s.badge.durationMs} ms{s.overBadgeCount > 1 ? ` · ${s.overBadgeCount}` : ''}
    </button>
  );
}

export function StallPanel() {
  const s = useSyncExternalStore(subscribeStalls, getStallSnapshot);
  const recent = s.stalls.slice(-8).reverse();
  return (
    <div className="tn-panel" data-stall-panel>
      <p className="tai-fine">
        {s.running ? `Watching the browser's main thread (${s.supported.longAnimationFrame ? 'long animation frames, with script names' : 'long tasks'}). Stalls over 50 ms are listed; over 250 ms raise a badge.`
          : s.supported.longTask || s.supported.longAnimationFrame ? 'Not watching yet.' : 'This browser does not report main-thread stalls, so none can be shown. Use Chrome for this panel.'}
      </p>
      <p className="tn-stat">{s.stalls.length} stall{s.stalls.length === 1 ? '' : 's'} recorded · worst {s.worstMs} ms</p>
      {recent.length > 0 && <ol className="tn-list">{recent.map(st => <li key={`${st.at}-${st.durationMs}`} className={st.durationMs >= 250 ? 'is-bad' : ''} data-stall-hidden={st.detail?.pageHidden ? 'true' : undefined}><strong>{st.durationMs} ms</strong> <span>{st.attribution}</span> <time>{new Date(st.at).toLocaleTimeString()}</time>
        {st.detail && <small className="tai-fine">{[st.detail.pageHidden ? 'page was hidden (not visible jank)' : null, st.detail.scriptMs != null ? `scripts ${st.detail.scriptMs} ms` : null, st.detail.layoutMs != null ? `style/layout ${st.detail.layoutMs} ms` : null, st.detail.forcedLayoutMs ? `forced layout ${st.detail.forcedLayoutMs} ms` : null, st.detail.context].filter(Boolean).join(' · ')}</small>}</li>)}</ol>}
      {s.stalls.length > 0 && <Button variant="quiet" size="sm" data-stall-copy onClick={() => void navigator.clipboard?.writeText(stallReport()).catch(() => undefined)}>Copy stall report</Button>}
    </div>
  );
}

export function NativeAppsPanel() {
  const [status, setStatus] = useState<NativeStatus | null>(null);
  const [receipts, setReceipts] = useState<NativeReceipt[]>([]);
  const [error, setError] = useState('');
  const mounted = useRef(false), sequence = useRef(0), buildPending = useRef(false);
  const [requesting, setRequesting] = useState(false);
  const refresh = useCallback(async () => {
    const mine = ++sequence.current;
    try {
      const next = await nativeStatus();
      if (!mounted.current || sequence.current !== mine) return;
      setStatus(next); setError('');
      void nativeReceipts().then(r => { if (mounted.current && sequence.current === mine) setReceipts(r.receipts.slice(-6).reverse()); }).catch(() => undefined);
    } catch (e) { if (mounted.current && sequence.current === mine) setError(`Native status unverified: ${String((e as Error).message ?? e)}. Refresh to retry.`); }
  }, []);
  useEffect(() => { mounted.current = true; const first = setTimeout(() => void refresh(), 0); return () => { mounted.current = false; sequence.current++; clearTimeout(first); }; }, [refresh]);
  // HTTP 202 acknowledges a START, not completion. Observe only while the launcher reports a real build in progress.
  useEffect(() => { if (!status?.building) return; const t = setTimeout(() => void refresh(), 1500); return () => clearTimeout(t); }, [status, refresh]);
  const build = async () => {
    if (buildPending.current || status?.building) return;
    buildPending.current = true; setRequesting(true); setError('');
    try {
      const accepted = await nativeBuild(false);
      if (!mounted.current) return;
      setStatus(s => s ? { ...s, building: accepted.building } : s);
      await refresh();
    } catch (e) { if (mounted.current) setError(`Build request failed: ${String((e as Error).message ?? e)}`); }
    finally { buildPending.current = false; if (mounted.current) setRequesting(false); }
  };
  if (!status) return <div><p className="tai-fine" role="status">{error || 'Reading native status…'}</p>{error && <Button variant="quiet" onClick={() => void refresh()}>Retry status</Button>}</div>;
  return (
    <div className="tn-panel" data-native-apps>
      {error && <p className="tn-error" role="alert">{error}</p>}
      {!status.building && status.lastBuild && <p className={status.lastBuild.ok ? 'tai-fine' : 'tn-error'} role="status" data-native-build-result={status.lastBuild.ok ? 'finished' : 'failed'}>{status.lastBuild.ok ? 'Build finished' : 'Build failed'}{status.lastBuild.reason ? ` · ${status.lastBuild.reason}` : ''}{Object.values(status.lastBuild.apps).filter(a => a.error).map(a => ` · ${a.error}`).join('')}</p>}
      {status.hint && <p className="tai-fine">{status.hint}</p>}
      <dl className="tn-apps">
        {(['voice', 'senses'] as const).map(a => {
          const s = status.apps[a];
          return (
            <div key={a} data-native-app={a}>
              <dt>{status.build[a].bundle.replace('.app', '')}</dt>
              <dd>
                <span className={`tn-dot is-${s.state}`} aria-hidden /> {STATE_LABEL[s.state] ?? s.state}
                {s.state === 'ready' && s.rttMs != null ? ` · heartbeat ${s.rttMs} ms` : ''}
                {s.restarts ? ` · ${s.restarts} restart${s.restarts === 1 ? '' : 's'}` : ''}
                {status.build[a].freshness !== 'fresh' && ` · build ${status.build[a].freshness}`}
                {s.lastError && <span className="tn-error"> — {s.lastError}</span>}
                {s.manifest && <span className="tn-modules"> · {s.manifest.map(m => `${m.id} (${m.readiness})`).join(', ')}</span>}
              </dd>
            </div>
          );
        })}
      </dl>
      {status.lastBuild?.signing && <p className="tai-fine">Signed with {status.lastBuild.signing.identity}. {status.lastBuild.signing.note}</p>}
      <ButtonRow>
        {status.platform === 'darwin' && status.mode === 'native' && <Button variant="secondary" disabled={status.building || requesting} onClick={() => void build()}>{status.building || requesting ? 'Building…' : 'Build if changed'}</Button>}
        <Button variant="quiet" onClick={() => void refresh()}>Refresh</Button>
      </ButtonRow>
      {receipts.length > 0 && <DetailPill title="Recent receipts (not metered)"><ol className="tn-list">{receipts.map(r => <li key={r.callId}><strong>{r.module}.{r.op}</strong> {r.resultClass} · {r.ms} ms</li>)}</ol></DetailPill>}
    </div>
  );
}

export function AcceptancePanel() {
  // v6.8.5.1 (#54): results live in the shared acceptance store, so leaving Test Lab or folding this panel keeps them.
  const { records, loop } = useSyncExternalStore(subscribeAcceptance, acceptanceSnapshot);
  const [running, setRunning] = useState('');
  const checks = checksForLoop(loop);
  const run = async (id: string) => {
    const check = checks.find(c => c.id === id); if (!check) return;
    setRunning(id); setAcceptanceRecord({ id, capability: check.capability, loop: check.loop, status: 'running', detail: '' });
    const rec = await runCheck(check); setAcceptanceRecord(rec); setRunning('');
  };
  const runAll = async () => { for (const c of checks) if (!c.manual) await run(c.id); };   // a check that captures runs only from its own button
  const answer = (id: string, a: 'yes' | 'no') => updateAcceptanceRecord(id, r => applyOwnerAnswer(r, a));
  const exportReport = async () => {
    const status = await nativeStatus().catch(() => null);
    const report = buildAcceptanceReport(Object.values(records).filter(r => r.status !== 'running'), status);
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = acceptanceFileName(); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="tn-panel" data-acceptance>
      <div className="tn-row"><span>Mac loop</span>
        <Select<MacLoop | 'all'> label="Mac loop" value={loop} onChange={setAcceptanceLoop} options={[{ value: 'A', label: 'A — native spine' }, { value: 'B', label: 'B — Apple Intelligence' }, { value: 'C', label: 'C — senses' }, { value: 'Final', label: 'Final' }, { value: 'Vision', label: 'Vision — TIA looks' }, { value: 'all', label: 'All checks' }]} />
      </div>
      {checks.length === 0 && <p className="tai-fine">No checks for this loop in this build yet.</p>}
      <ol className="tn-checks">
        {checks.map(c => {
          const r = records[c.id];
          return (
            <li key={c.id} data-check={c.id} className={r ? `is-${r.status}` : ''}>
              <div className="tn-row"><strong>{c.title}</strong><Button variant="secondary" size="sm" disabled={!!running} onClick={() => void run(c.id)}>{running === c.id ? 'Running…' : c.manual ?? (r ? 'Run again' : 'Run')}</Button></div>
              <p className="tai-fine">Pass means: {c.passMeans}</p>
              {r && r.status !== 'running' && <p className="tn-result"><span className={`tn-pill is-${r.status}`}>{r.status === 'needs-owner' ? 'Your answer needed' : r.status}</span> {r.detail}</p>}
              {r?.view?.events && <ul className="tai-fine" data-check-view="events">{r.view.events.map((e, i) => <li key={i}>{new Date(e.start).toLocaleString()} · {e.title}</li>)}</ul>}
              {r?.view?.preview && <p className="tai-fine" data-check-view="preview">{r.view.preview.summary}</p>}
              {r?.view?.text && <pre className="tai-fine tn-pre" data-check-view="text">{r.view.text}</pre>}
              {r?.status === 'needs-owner' && r.ownerQuestion && <CheckQuestion check={c.id} question={r.ownerQuestion} onAnswer={answer} />}
              {r?.ownerAnswer && <p className="tai-fine">Your answer: {r.ownerAnswer}</p>}
            </li>
          );
        })}
      </ol>
      <ButtonRow>
        <Button variant="primary" disabled={!!running || !checks.length} onClick={() => void runAll()}>Run this loop's checks</Button>
        <Button variant="quiet" disabled={!Object.keys(records).length} onClick={() => void exportReport()}>Export report</Button>
      </ButtonRow>
      <p className="tai-fine">The report holds results, timings and versions only. No transcripts, calendar titles or screen text.</p>
    </div>
  );
}

function CheckQuestion({ check, question, onAnswer }: { check: string; question: string; onAnswer: (id: string, a: 'yes' | 'no') => void }) {
  return (
    <div className="tn-question" data-owner-question={check}>
      <p>{question}</p>
      <ButtonRow><Button variant="secondary" size="sm" onClick={() => onAnswer(check, 'yes')}>Yes</Button><Button variant="secondary" size="sm" onClick={() => onAnswer(check, 'no')}>No</Button></ButtonRow>
    </div>
  );
}

const ACTIVITY_LABEL = { unavailable: 'Unavailable', idle: 'Idle', ready: 'Ready', routing: 'Routing', answering: 'Answering', assisting: 'Assisting' } as const;
/** Live: is Apple Intelligence helping right now? Reads only local state, never the network. */
export function AppleAssistIndicator() {
  const a = useSyncExternalStore(subscribeAppleActivity, getAppleActivity);
  return <span className={`tn-apple is-${a.state}`} data-apple-activity={a.state} title={a.reason}><span className="tn-dot" aria-hidden /> Apple Intelligence · {ACTIVITY_LABEL[a.state]}{a.state === 'unavailable' ? ` — ${a.reason}` : ''}</span>;
}

/** What stays in the rail of her own readings: Apple Intelligence now, and stalls when there were any. Starts the stall monitor
 *  while her page is open, as the rail always did. */
export function TaiRailStatus() {
  useEffect(() => { startStallMonitor(); }, []);
  return <section className="tn-rail tn-rail-status" data-tai-rail-status aria-label="TIA native status"><AppleAssistIndicator /><StallBadge /></section>;
}
/** v6.8.8.11 s5 (Gate B; Ty 12-22, locked): the rail holds what matters right now; everything else is one press away, on her pages. */
export type TaiRailPage = 'tai-activity' | 'tai-capabilities' | 'tai-native' | 'checkup';
const RAIL_LINKS: ReadonlyArray<{ id: TaiRailPage; label: string }> = [{ id: 'tai-activity', label: 'Activity' }, { id: 'tai-capabilities', label: 'Abilities' }, { id: 'tai-native', label: 'System & Remote' }, { id: 'checkup', label: 'Check-up' }];
export function TaiRailLinks({ onOpen }: { onOpen: (page: TaiRailPage) => void }) {
  return <nav className="tai-rail-links" aria-label="Her pages" data-tai-rail-links>{RAIL_LINKS.map(l => <Button key={l.id} variant="quiet" size="sm" data-tai-rail-link={l.id} onClick={() => onOpen(l.id)}>{l.label}</Button>)}</nav>;
}
