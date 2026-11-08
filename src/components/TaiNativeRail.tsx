// ── TaiNativeRail.tsx (v6.8.5 M1) — Test Lab rail: speed, native apps, acceptance ──
// Plain-language status for the owner. Everything here reads the launcher; nothing calls native code directly.
import { ModelSawPanel } from './ModelSawPanel';
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { clearStallBadge, getStallSnapshot, startStallMonitor, subscribeStalls, stallReport } from '../utils/perf/stallMonitor';
import { nativeBuild, nativeReceipts, nativeStatus, type NativeReceipt, type NativeStatus } from '../utils/tai/nativeClient';
import { getAppleActivity, subscribeAppleActivity } from '../utils/tai/telemetry/appleActivity';
import { TaiActivityPanel } from './TaiActivityPanel';
import { TaiMemoryPanel } from './TaiMemoryPanel';
import { TaiPerfPanel } from './TaiPerfPanel';
import { telemetrySummary, downloadTelemetryExport, clearTelemetry, telemetryRetention, setTelemetryRetention, type IntelligenceSummary } from '../utils/tai/telemetry/client';
import { acceptanceFileName, applyOwnerAnswer, buildAcceptanceReport, checksForLoop, runCheck, type MacLoop } from '../utils/tai/acceptance';
import { acceptanceSnapshot, setAcceptanceLoop, setAcceptanceRecord, subscribeAcceptance, updateAcceptanceRecord } from '../utils/tai/acceptanceStore';

const STATE_LABEL: Record<string, string> = { ready: 'Running', launching: 'Starting…', restarting: 'Restarting…', failed: 'Failed', stopped: 'Not running' };

export function StallBadge() {
  const s = useSyncExternalStore(subscribeStalls, getStallSnapshot);
  if (!s.badge) return null;
  return (
    <button type="button" className="tn-badge" data-stall-badge title={`Worst: ${s.worstMs} ms · ${s.badge.attribution}${s.badge.detail?.pageHidden ? ' (the page was hidden during it)' : ''}. Details: TAI Tuning → Diagnostics → Speed. Click to clear.`} onClick={clearStallBadge}>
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
      {s.stalls.length > 0 && <button type="button" className="locai-pill tai-pill-tertiary" data-stall-copy onClick={() => void navigator.clipboard?.writeText(stallReport()).catch(() => undefined)}>Copy stall report</button>}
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
  if (!status) return <div><p className="tai-fine" role="status">{error || 'Reading native status…'}</p>{error && <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Retry status</button>}</div>;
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
      {status.platform === 'darwin' && status.mode === 'native' && <button type="button" className="btn btn-ghost" disabled={status.building || requesting} onClick={() => void build()}>{status.building || requesting ? 'Building…' : 'Build if changed'}</button>}
      <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button>
      {receipts.length > 0 && <details><summary>Recent receipts (not metered)</summary><ol className="tn-list">{receipts.map(r => <li key={r.callId}><strong>{r.module}.{r.op}</strong> {r.resultClass} · {r.ms} ms</li>)}</ol></details>}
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
      <label className="tn-row">Mac loop{' '}
        <select value={loop} onChange={e => setAcceptanceLoop(e.target.value as MacLoop | 'all')}>
          <option value="A">A — native spine</option><option value="B">B — Apple Intelligence</option><option value="C">C — senses</option><option value="Final">Final</option><option value="Vision">Vision — TAI looks (v6.8.5.1)</option><option value="all">All checks</option>
        </select>
      </label>
      {checks.length === 0 && <p className="tai-fine">No checks for this loop in this build yet.</p>}
      <ol className="tn-checks">
        {checks.map(c => {
          const r = records[c.id];
          return (
            <li key={c.id} data-check={c.id} className={r ? `is-${r.status}` : ''}>
              <div className="tn-row"><strong>{c.title}</strong><button type="button" className="btn btn-ghost" disabled={!!running} onClick={() => void run(c.id)}>{running === c.id ? 'Running…' : c.manual ?? (r ? 'Run again' : 'Run')}</button></div>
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
      <div className="tn-row">
        <button type="button" className="btn btn-ghost" disabled={!!running || !checks.length} onClick={() => void runAll()}>Run this loop's checks</button>
        <button type="button" className="btn btn-ghost" disabled={!Object.keys(records).length} onClick={() => void exportReport()}>Export report</button>
      </div>
      <p className="tai-fine">The report holds results, timings and versions only. No transcripts, calendar titles or screen text.</p>
    </div>
  );
}

function CheckQuestion({ check, question, onAnswer }: { check: string; question: string; onAnswer: (id: string, a: 'yes' | 'no') => void }) {
  return (
    <div className="tn-question" data-owner-question={check}>
      <p>{question}</p>
      <button type="button" className="btn btn-ghost" onClick={() => onAnswer(check, 'yes')}>Yes</button>
      <button type="button" className="btn btn-ghost" onClick={() => onAnswer(check, 'no')}>No</button>
    </div>
  );
}

const ACTIVITY_LABEL = { unavailable: 'Unavailable', idle: 'Idle', ready: 'Ready', routing: 'Routing', answering: 'Answering', assisting: 'Assisting' } as const;
/** Live: is Apple Intelligence helping right now? Reads only local state, never the network. */
export function AppleAssistIndicator() {
  const a = useSyncExternalStore(subscribeAppleActivity, getAppleActivity);
  return <span className={`tn-apple is-${a.state}`} data-apple-activity={a.state} title={a.reason}><span className="tn-dot" aria-hidden /> Apple Intelligence · {ACTIVITY_LABEL[a.state]}{a.state === 'unavailable' ? ` — ${a.reason}` : ''}</span>;
}

const pct = (x: number | null) => (x == null ? '—' : `${Math.round(x * 100)}%`);
const ms = (x: number | null | undefined) => (x == null ? '—' : x < 1000 ? `${x} ms` : `${(x / 1000).toFixed(1)} s`);
export function IntelligencePanel() {
  const [s, setS] = useState<IntelligenceSummary | null>(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => { try { setS(await telemetrySummary()); setError(''); } catch (e) { setError(String((e as Error).message ?? e)); } }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  if (error) return <p className="tai-fine" role="status">{error}</p>;
  if (!s) return <p className="tai-fine">Reading the last 50 turns…</p>;
  const saved = s.estimatedQwenTimeSaved;
  return (
    <div className="tn-panel" data-intelligence-panel>
      <dl className="tn-apps">
        <div><dt>Turns in view</dt><dd>{s.window}</dd></div>
        <div><dt>Answered by Apple</dt><dd>{pct(s.shareAnsweredByApple)}</dd></div>
        <div><dt>Assisted by Apple</dt><dd>{pct(s.shareAssisted)}</dd></div>
        <div><dt>Median route time</dt><dd>{ms(s.medianRouteMs)}</dd></div>
        <div><dt>Median first word, by mode</dt><dd>{Object.entries(s.medianFirstWordMsByMode).map(([m, v]) => `${m} ${ms(v.medianMs)} (n=${v.n})`).join(' · ') || '—'}</dd></div>
        <div><dt>Re-asked within 30 s, by who answered</dt><dd>{Object.entries(s.reaskRateByAnswerer).map(([k, v]) => `${k} ${pct(v.rate)} (n=${v.n})`).join(' · ') || '—'}</dd></div>
        <div><dt>Estimated Qwen time saved</dt><dd data-estimate>{saved.perTurnMs != null ? `≈ ${ms(saved.perTurnMs)} per Apple-answered turn, ≈ ${ms(saved.totalMs)} in total (estimate; control n=${saved.controlN}, Apple n=${saved.appleN})` : `Not yet: ${saved.reason ?? 'not enough measured turns'}`}</dd></div>
      </dl>
      {saved.basis && <p className="tai-fine">{saved.basis}</p>}
      <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button>
    </div>
  );
}

export function TelemetryDataPanel() {
  const [days, setDays] = useState<number | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => { const t = setTimeout(() => void telemetryRetention().then(r => setDays(r.days)).catch(e => setNote(String(e.message ?? e))), 0); return () => clearTimeout(t); }, []);
  const stamp = new Date().toISOString().slice(0, 10);
  const act = (fn: () => Promise<unknown>, done: string) => void fn().then(() => setNote(done)).catch(e => setNote(String((e as Error).message ?? e)));
  return (
    <div className="tn-panel" data-telemetry-data>
      <p className="tai-fine">Turn records keep the full prompt and reply text on this Mac only. Raw audio is never stored.</p>
      <div className="tn-row">
        <button type="button" className="btn btn-ghost" onClick={() => act(() => downloadTelemetryExport('turns', 'json', `locai-tai-turns-${stamp}.json`), 'Turn records exported (JSON).')}>Export turns (JSON)</button>
        <button type="button" className="btn btn-ghost" onClick={() => act(() => downloadTelemetryExport('turns', 'csv', `locai-tai-turns-${stamp}.csv`), 'Turn records exported (CSV).')}>Export turns (CSV)</button>
        <button type="button" className="btn btn-ghost" onClick={() => act(() => downloadTelemetryExport('bench', 'csv', `locai-tai-bench-${stamp}.csv`), 'Benchmark runs exported (CSV).')}>Export benchmarks (CSV)</button>
      </div>
      <label className="tn-row">Keep turn records for{' '}
        <select value={days ?? ''} aria-label="Telemetry retention" onChange={e => { const d = Number(e.target.value); act(() => setTelemetryRetention(d).then(r => setDays(r.days)), `Keeping ${d} days.`); }}>
          {days == null && <option value="">…</option>}{[30, 90, 180, 365].map(d => <option key={d} value={d}>{d} days</option>)}
        </select>
      </label>
      <div className="tn-row">
        <button type="button" className="btn btn-ghost" onClick={() => act(() => clearTelemetry('bench'), 'Benchmark data cleared.')}>Clear benchmark data</button>
        <button type="button" className="btn btn-ghost" onClick={() => { if (confirm('Delete every TAI turn record on this Mac?')) act(() => clearTelemetry('turns'), 'Turn records cleared.'); }}>Clear turn records</button>
      </div>
      {note && <p className="tai-fine" role="status">{note}</p>}
    </div>
  );
}

/** Mounts its content only once opened, so rendering Test Lab contacts nothing. */
export function LazyDetails({ summary, children }: { summary: string; children: React.ReactNode }) {
  const [opened, setOpened] = useState(false);
  return <details onToggle={e => { if ((e.currentTarget as HTMLDetailsElement).open) setOpened(true); }}><summary>{summary}</summary>{opened && children}</details>;
}

/** v6.8.5.1 #54/#60 — what stays in Test Lab's rail beside TAI: the live indicators only. The diagnostics stack below
 *  moved to TAI Tuning → Diagnostics, and model judgement (Apple probe, benchmarks) to Decision Lab → Native
 *  capabilities. Starts the stall monitor while Test Lab is open, as the rail always did. */
export function TaiRailStatus({ onOpenDiagnostics }: { onOpenDiagnostics?: () => void }) {
  useEffect(() => { startStallMonitor(); }, []);
  return (
    <section className="tn-rail tn-rail-status" data-tai-rail-status aria-label="TAI native status">
      <header className="tn-head"><h3>TAI native</h3><StallBadge /></header>
      <AppleAssistIndicator />
      <p className="tai-fine tn-moved">
        Speed, intelligence, activity, memory, native apps, telemetry, speed pass and acceptance are in{' '}
        {onOpenDiagnostics ? <button type="button" className="tn-link" data-open-diagnostics onClick={onOpenDiagnostics}>TAI Tuning · Diagnostics</button> : 'TAI Tuning · Diagnostics'}.
        {' '}Apple probe and benchmarks are in Decision Lab · Native capabilities.
      </p>
    </section>
  );
}

/** The diagnostics stack: TAI Tuning → Diagnostics (v6.8.5.1; it was the Test Lab rail). Starts the stall monitor. */
export function TaiNativeRail({ onRate, sessionLive = false }: { onRate?: (turnId: string, rating: number) => boolean; sessionLive?: boolean } = {}) {
  useEffect(() => { startStallMonitor(); }, []);
  return (
    <section className="tn-rail tn-diagnostics" data-tai-native-rail aria-label="TAI diagnostics">
      <header className="tn-head"><h3>TAI diagnostics</h3><StallBadge /></header>
      <details open><summary>Speed · main-thread stalls</summary><StallPanel /></details>
      <LazyDetails summary="Intelligence · last 50 turns"><IntelligencePanel /></LazyDetails>
      <LazyDetails summary="TAI activity"><TaiActivityPanel onRate={onRate} /></LazyDetails>
      <LazyDetails summary="TAI memory"><TaiMemoryPanel /></LazyDetails>
      <LazyDetails summary="Native apps"><NativeAppsPanel /></LazyDetails>
      <LazyDetails summary="Telemetry data"><TelemetryDataPanel /></LazyDetails>
      {/* v6.8.6.5 Gate 4b: one row per model call across TAI, Chat and Projects (read only, nothing read until opened). */}
      <LazyDetails summary="What the model saw"><ModelSawPanel /></LazyDetails>
      <LazyDetails summary="Speed pass · whole turns"><TaiPerfPanel sessionLive={sessionLive} /></LazyDetails>
      <LazyDetails summary="Acceptance"><AcceptancePanel /></LazyDetails>
      <p className="tai-fine">Apple probe and benchmarks compare models, so they live in Decision Lab · Native capabilities.</p>
    </section>
  );
}
