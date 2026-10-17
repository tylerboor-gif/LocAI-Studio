// ── TaiNativeRail.tsx (v6.8.5 M1) — Test Lab rail: speed, native apps, acceptance ──
// Plain-language status for the owner. Everything here reads the launcher; nothing calls native code directly.
import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { clearStallBadge, getStallSnapshot, startStallMonitor, subscribeStalls } from '../utils/perf/stallMonitor';
import { nativeBuild, nativeReceipts, nativeStatus, type NativeReceipt, type NativeStatus } from '../utils/tai/nativeClient';
import { acceptanceFileName, applyOwnerAnswer, buildAcceptanceReport, checksForLoop, runCheck, type CheckRecord, type MacLoop } from '../utils/tai/acceptance';

const STATE_LABEL: Record<string, string> = { ready: 'Running', launching: 'Starting…', restarting: 'Restarting…', failed: 'Failed', stopped: 'Not running' };

export function StallBadge() {
  const s = useSyncExternalStore(subscribeStalls, getStallSnapshot);
  if (!s.badge) return null;
  return (
    <button type="button" className="tn-badge" data-stall-badge title={`Worst: ${s.worstMs} ms · ${s.badge.attribution}. Click to clear.`} onClick={clearStallBadge}>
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
      {recent.length > 0 && <ol className="tn-list">{recent.map(st => <li key={`${st.at}-${st.durationMs}`} className={st.durationMs >= 250 ? 'is-bad' : ''}><strong>{st.durationMs} ms</strong> <span>{st.attribution}</span> <time>{new Date(st.at).toLocaleTimeString()}</time></li>)}</ol>}
    </div>
  );
}

export function NativeAppsPanel() {
  const [status, setStatus] = useState<NativeStatus | null>(null);
  const [receipts, setReceipts] = useState<NativeReceipt[]>([]);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try { setStatus(await nativeStatus()); setReceipts((await nativeReceipts()).receipts.slice(-6).reverse()); setError(''); }
    catch (e) { setError(String((e as Error).message ?? e)); }
  }, []);
  // Event-driven: read once when the section opens, then on Refresh. No background polling.
  useEffect(() => { const first = setTimeout(() => void refresh(), 0); return () => clearTimeout(first); }, [refresh]);
  if (error) return <p className="tai-fine" role="status">{error}</p>;
  if (!status) return <p className="tai-fine">Reading native status…</p>;
  return (
    <div className="tn-panel" data-native-apps>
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
      {status.platform === 'darwin' && status.mode === 'native' && <button type="button" className="btn btn-ghost" disabled={status.building} onClick={() => void nativeBuild(false).then(refresh)}>{status.building ? 'Building…' : 'Build if changed'}</button>}
      <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button>
      {receipts.length > 0 && <details><summary>Recent receipts (not metered)</summary><ol className="tn-list">{receipts.map(r => <li key={r.callId}><strong>{r.module}.{r.op}</strong> {r.resultClass} · {r.ms} ms</li>)}</ol></details>}
    </div>
  );
}

export function AcceptancePanel() {
  const [loop, setLoop] = useState<MacLoop | 'all'>('A');
  const [records, setRecords] = useState<Record<string, CheckRecord>>({});
  const [running, setRunning] = useState('');
  const checks = checksForLoop(loop);
  const run = async (id: string) => {
    const check = checks.find(c => c.id === id); if (!check) return;
    setRunning(id); setRecords(r => ({ ...r, [id]: { id, capability: check.capability, loop: check.loop, status: 'running', detail: '' } }));
    const rec = await runCheck(check); setRecords(r => ({ ...r, [id]: rec })); setRunning('');
  };
  const runAll = async () => { for (const c of checks) await run(c.id); };
  const answer = (id: string, a: 'yes' | 'no') => setRecords(r => ({ ...r, [id]: applyOwnerAnswer(r[id], a) }));
  const exportReport = async () => {
    const status = await nativeStatus().catch(() => null);
    const report = buildAcceptanceReport(Object.values(records).filter(r => r.status !== 'running'), status);
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = acceptanceFileName(); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="tn-panel" data-acceptance>
      <label className="tn-row">Mac loop{' '}
        <select value={loop} onChange={e => setLoop(e.target.value as MacLoop | 'all')}>
          <option value="A">A — native spine</option><option value="B">B — Apple Intelligence</option><option value="C">C — senses</option><option value="Final">Final</option><option value="all">All checks</option>
        </select>
      </label>
      {checks.length === 0 && <p className="tai-fine">No checks for this loop in this build yet.</p>}
      <ol className="tn-checks">
        {checks.map(c => {
          const r = records[c.id];
          return (
            <li key={c.id} data-check={c.id} className={r ? `is-${r.status}` : ''}>
              <div className="tn-row"><strong>{c.title}</strong><button type="button" className="btn btn-ghost" disabled={!!running} onClick={() => void run(c.id)}>{running === c.id ? 'Running…' : r ? 'Run again' : 'Run'}</button></div>
              <p className="tai-fine">Pass means: {c.passMeans}</p>
              {r && r.status !== 'running' && <p className="tn-result"><span className={`tn-pill is-${r.status}`}>{r.status === 'needs-owner' ? 'Your answer needed' : r.status}</span> {r.detail}</p>}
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

/** Mounts its content only once opened, so rendering Test Lab contacts nothing. */
function LazyDetails({ summary, children }: { summary: string; children: React.ReactNode }) {
  const [opened, setOpened] = useState(false);
  return <details onToggle={e => { if ((e.currentTarget as HTMLDetailsElement).open) setOpened(true); }}><summary>{summary}</summary>{opened && children}</details>;
}

/** The rail section mounted in Test Lab. Starts the stall monitor while Test Lab is open. */
export function TaiNativeRail() {
  useEffect(() => { startStallMonitor(); }, []);
  return (
    <section className="tn-rail" data-tai-native-rail aria-label="TAI native and speed">
      <header className="tn-head"><h3>TAI native</h3><StallBadge /></header>
      <details open><summary>Speed · main-thread stalls</summary><StallPanel /></details>
      <LazyDetails summary="Native apps"><NativeAppsPanel /></LazyDetails>
      <LazyDetails summary="Acceptance"><AcceptancePanel /></LazyDetails>
    </section>
  );
}
