// ── TaiPerfPanel.tsx (v6.8.5 M10) — Test Lab → TAI native → Speed pass ──
// Runs the end-to-end speed pass per local option (perf/harness.ts) on the owner's click, shows each option's latest
// run against its baseline (median ms; regressed / improved / same), and lets the owner mark a run as the baseline.
// Reads when opened (the rail mounts it lazily) and after a run; no polling.
import { useCallback, useEffect, useRef, useState } from 'react';
import { TRANSPORT_LABEL } from '../utils/tai/host';
import { PERF_MODES, REGRESSION_RULE, baselineFor, comparePerf, markPerfBaseline, perfRuns, runPerfMode, type PerfMode, type PerfRun } from '../utils/tai/perf/harness';

const METRIC_WORDS: Record<string, string> = { connectMs: 'Start', 'cold.firstTextMs': 'Cold · first words', 'cold.firstAudioMs': 'Cold · first audio', 'cold.turnMs': 'Cold · whole reply',
  'warm.firstTextMs': 'Warm · first words', 'warm.firstAudioMs': 'Warm · first audio', 'warm.turnMs': 'Warm · whole reply' };
const ms = (v: number | null | undefined) => (v == null ? '—' : v >= 10000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`);

export function TaiPerfPanel({ sessionLive = false }: { sessionLive?: boolean }) {
  const [runs, setRuns] = useState<PerfRun[] | null>(null), [error, setError] = useState('');
  const [chosen, setChosen] = useState<Set<PerfMode>>(new Set(PERF_MODES)), [progress, setProgress] = useState(''), [running, setRunning] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => { try { setRuns(await perfRuns()); setError(''); } catch (e) { setError((e as Error).message); } }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  const run = async () => {
    setRunning(true); setError(''); stop.current = new AbortController();
    try {
      for (const mode of PERF_MODES.filter(m => chosen.has(m))) {
        if (stop.current.signal.aborted) break;
        setProgress(`${TRANSPORT_LABEL[mode]}: starting…`);
        const r = await runPerfMode(mode, { signal: stop.current.signal, onProgress: (_, d, t) => setProgress(`${TRANSPORT_LABEL[mode]}: turn ${d} of ${t}`) });
        if (r.status === 'failed') setError(`${TRANSPORT_LABEL[mode]}: ${r.error ?? 'failed'}`);
      }
    } finally { setRunning(false); setProgress(''); await refresh(); }
  };
  const build = runs?.map(r => r.fingerprint?.macOS.build).find(Boolean) ?? null;
  return (
    <div className="tn-panel" data-tai-perf>
      <p className="tai-fine">Times whole turns in each local option the way you use them: TAI starts, hears a typed question, thinks, and speaks. The first turn is “cold”, the others “warm”. TAI speaks aloud and listens like a normal session; about a minute per option. A metric is flagged when it is {Math.round((REGRESSION_RULE.slowerBy - 1) * 100)} % and {REGRESSION_RULE.minMs} ms slower than that option's baseline on this macOS build.</p>
      <div className="tn-row" role="group" aria-label="Options to time">
        {PERF_MODES.map(m => <label key={m}><input type="checkbox" aria-label={`Time ${TRANSPORT_LABEL[m]}`} checked={chosen.has(m)} disabled={running} onChange={e => { const n = new Set(chosen); if (e.target.checked) n.add(m); else n.delete(m); setChosen(n); }} /> {TRANSPORT_LABEL[m]}</label>)}
      </div>
      <div className="locai-pill-group">
        <button type="button" className="btn btn-ghost" disabled={running || sessionLive || !chosen.size} onClick={() => void run()}>Run speed pass</button>
        {running && <button type="button" className="btn btn-ghost" onClick={() => stop.current?.abort()}>Stop after this turn</button>}
      </div>
      {sessionLive && <p className="tai-fine">Stop the live session first: the speed pass uses LocAI Voice too.</p>}
      {progress && <p className="tai-fine" role="status">{progress}</p>}
      {error && <p className="tn-error" role="alert">{error}</p>}
      {runs && PERF_MODES.map(mode => {
        const mine = runs.filter(r => r.suiteId === `perf-${mode}`).sort((a, b) => b.at - a.at);
        const latest = mine[0];
        if (!latest) return <p key={mode} className="tai-fine" data-perf-mode={mode}>{TRANSPORT_LABEL[mode]}: not timed yet.</p>;
        const base = baselineFor(runs, mode, latest.fingerprint?.macOS.build ?? null), flags = comparePerf(latest, base);
        return (
          <section key={mode} data-perf-mode={mode} aria-label={`Speed: ${TRANSPORT_LABEL[mode]}`}>
            <h4>{TRANSPORT_LABEL[mode]} <small>{latest.status}{latest.error ? ` · ${latest.error}` : ''}</small></h4>
            <table className="tn-table"><thead><tr><th>Median</th><th>Baseline</th><th>Latest</th><th /></tr></thead><tbody>
              {flags.map(f => <tr key={f.metric} data-perf-flag={f.verdict}><td>{METRIC_WORDS[f.metric]}</td><td>{ms(f.baseline)}</td><td>{ms(f.latest)}</td>
                <td>{f.verdict === 'regressed' ? 'Slower' : f.verdict === 'improved' ? 'Faster' : f.verdict === 'same' ? 'Same' : base?.id === latest.id ? 'Baseline' : '—'}</td></tr>)}
            </tbody></table>
            {latest.result.notes.map(n => <p key={n} className="tai-fine">{n}</p>)}
            {latest.status === 'complete' && base?.id !== latest.id && <button type="button" className="tai-pill" onClick={() => void markPerfBaseline(latest).then(refresh)}>Use latest as baseline</button>}
          </section>
        );
      })}
      {build && <p className="tai-fine">Baselines are per macOS build ({build}); after a macOS update the first run becomes the new baseline.</p>}
      <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button>
    </div>
  );
}
