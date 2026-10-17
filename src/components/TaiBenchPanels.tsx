// ── TaiBenchPanels.tsx (v6.8.5 M4) — the Apple probe and the benchmark suites (Test Lab) ──
// Nothing runs until the owner clicks. Results are measured on this Mac and stored locally with the environment
// fingerprint; exports are named by macOS build so before/after-upgrade comparisons line up.
import { useCallback, useEffect, useRef, useState } from 'react';
import { SUITES, runSuite, runAppleProbe, buildBenchExport, benchExportName, compareBenchExports, osChangedSince, type BenchRun, type BenchExport, type MetricDelta, type Metric } from '../utils/tai/bench/runner';
import { benchRuns, putBenchRun } from '../utils/tai/telemetry/client';
import { currentFingerprintId } from '../utils/tai/telemetry/fingerprint';
import { createQwenResponder } from '../utils/tai/qwenResponder';

const fmt = (m: Metric | undefined) => {
  if (!m || m.value == null) return '—';
  if (m.unit === 'ratio') return `${Math.round(m.value * 100)}% (n=${m.n})`;
  if (m.unit === 'ms') return `${m.p50 ?? m.value} ms p50${m.p90 != null ? ` · ${m.p90} ms p90` : ''} (n=${m.n})`;
  if (m.unit === 'bytes') return `${(m.value / 1048576).toFixed(0)} MB (n=${m.n})`;
  return `${m.value}${m.unit ? ` ${m.unit}` : ''} (n=${m.n})`;
};
const download = (name: string, data: unknown) => { const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };

export function AppleProbePanel() {
  const [prompt, setPrompt] = useState('In one sentence, what does a limiter do?');
  const [persona, setPersona] = useState(true);
  const [schema, setSchema] = useState<'none' | 'router'>('none');
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(200);
  const [prewarm, setPrewarm] = useState(true);
  const [stream, setStream] = useState('');
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setStream(''); setResult(null);
    const r = await runAppleProbe({ prompt, persona, schema, temperature, maxTokens, prewarm, onChunk: d => setStream(s => s + d) });
    setResult(r as unknown as Record<string, unknown>); setBusy(false);
  };
  const res = (result?.result ?? {}) as Record<string, unknown>, ready = result?.readiness as { state: string; detail: string } | undefined;
  return (
    <div className="tn-panel" data-apple-probe>
      <textarea aria-label="Probe prompt" value={prompt} onChange={e => setPrompt(e.target.value)} rows={3} />
      <div className="tn-row">
        <label><input type="checkbox" checked={persona} onChange={e => setPersona(e.target.checked)} /> Compact persona</label>
        <label><input type="checkbox" checked={prewarm} onChange={e => setPrewarm(e.target.checked)} /> Prewarm</label>
        <label>Schema <select value={schema} onChange={e => setSchema(e.target.value as 'none' | 'router')}><option value="none">None</option><option value="router">Router decision (registry)</option></select></label>
      </div>
      <div className="tn-row">
        <label>Temperature <input type="number" min={0} max={2} step={0.1} value={temperature} onChange={e => setTemperature(Number(e.target.value))} /></label>
        <label>Max tokens <input type="number" min={16} max={4000} step={16} value={maxTokens} onChange={e => setMaxTokens(Number(e.target.value))} /></label>
        <button type="button" className="btn btn-ghost" disabled={busy || !prompt.trim()} onClick={() => void run()}>{busy ? 'Running…' : 'Send to Apple Intelligence'}</button>
      </div>
      {stream && <pre className="tn-pre" data-probe-stream>{stream}</pre>}
      {result && <dl className="tn-apps" data-probe-result>
        <div><dt>Readiness</dt><dd>{ready?.state} — {ready?.detail}</dd></div>
        {result.error ? <div><dt>Result</dt><dd className="tn-error">{String(result.error)}</dd></div> : <>
          {res.values ? <div><dt>Typed values</dt><dd>{JSON.stringify(res.values)} · schema {res.schemaValid ? 'valid' : 'INVALID'}</dd></div> : null}
          <div><dt>Timings</dt><dd>{['openMs', 'prewarmMs', 'ttftMs', 'totalMs', 'ms'].filter(k => res[k] != null).map(k => `${k} ${String(res[k])}`).join(' · ')}</dd></div>
          {res.estTokens != null && <div><dt>Output</dt><dd>{String(res.chars)} characters · ≈{String(res.estTokens)} tokens (estimate)</dd></div>}
        </>}
      </dl>}
    </div>
  );
}

export function BenchmarksPanel() {
  const [runs, setRuns] = useState<BenchRun[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [os, setOs] = useState<{ changed: boolean; from: string | null; to: string | null } | null>(null);
  const [compare, setCompare] = useState<{ osA: string; osB: string; deltas: MetricDelta[] } | null>(null);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    try {
      const r = await benchRuns(); const list = (r.runs as unknown as BenchRun[]).filter(x => x.kind === 'benchmark'); setRuns(list);
      const fp = await currentFingerprintId(); setOs(osChangedSince(list, fp?.fingerprint ?? null)); setError('');
    } catch (e) { setError(String((e as Error).message ?? e)); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  const latest = (id: string) => runs.filter(r => r.suiteId === id).sort((a, b) => b.at - a.at)[0];
  const run = async (id: string) => {
    const s = SUITES.find(x => x.id === id)!; abort.current = new AbortController(); setBusy(id); setProgress([0, 0]);
    const qwen = id === 'fast-lane-quality' || id === 'resource-cost' ? createQwenResponder({ stopOnClose: false }) : null;
    if (qwen && id === 'fast-lane-quality') { try { await qwen.prepare!(abort.current.signal); } catch { /* recorded per pair */ } }
    await runSuite(s, { signal: abort.current.signal, onProgress: (d, t) => setProgress([d, t]), qwen });
    setBusy(null); setProgress(null); await refresh();
  };
  const rate = async (r: BenchRun, index: number, choice: 'a' | 'b' | 'same') => {
    const cases = [...(r.result.cases ?? [])]; cases[index] = { ...cases[index], rating: choice };
    const rated = cases.filter(c => c.rating), applePreferred = rated.filter(c => (c.rating === 'a' && c.aIs === 'apple') || (c.rating === 'b' && c.aIs === 'qwen')).length;
    const next = { ...r, result: { ...r.result, cases, metrics: { ...r.result.metrics, ratedPairs: { value: rated.length, n: rated.length }, applePreferred: { value: rated.length ? applePreferred / rated.length : null, n: rated.length, unit: 'ratio' } } } };
    await putBenchRun(next as unknown as Record<string, unknown>); setRuns(rs => rs.map(x => (x.id === r.id ? next : x)));
  };
  const exportAll = async () => { const fp = await currentFingerprintId(); const ex = await buildBenchExport(runs, fp?.fingerprint ?? null); download(benchExportName(fp?.fingerprint ?? null), ex); };
  const loadCompare = async (files: FileList | null) => {
    if (!files || files.length !== 2) { setError('Choose exactly two exported benchmark files.'); return; }
    try { const [a, b] = await Promise.all([...files].map(async f => JSON.parse(await f.text()) as BenchExport)); setCompare(compareBenchExports(a, b)); setError(''); }
    catch (e) { setError(`Could not read those files: ${(e as Error).message}`); }
  };
  const fastLane = latest('fast-lane-quality');
  return (
    <div className="tn-panel" data-benchmarks>
      {os?.changed && <p role="alert" className="tn-error" data-os-changed>macOS changed from {os.from} to {os.to} since the last benchmark. Re-run the baseline suites; earlier Apple-candidate grades need a regrade.</p>}
      {error && <p className="tai-fine" role="status">{error}</p>}
      <ol className="tn-checks">{SUITES.map(s => { const r = latest(s.id); return (
        <li key={s.id} data-suite={s.id} className={r ? `is-${r.status === 'complete' ? 'pass' : 'fail'}` : ''}>
          <div className="tn-row"><strong>{s.title}</strong><button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => void run(s.id)}>{busy === s.id ? `Running ${progress ? `${progress[0]}/${progress[1]}` : '…'}` : r ? 'Run again' : 'Run'}</button></div>
          <p className="tai-fine">{s.description}</p>
          {r && <dl className="tn-apps">{Object.entries(r.result.metrics).slice(0, 8).map(([k, m]) => <div key={k}><dt>{k}</dt><dd>{fmt(m)}</dd></div>)}{r.error && <div><dt>Error</dt><dd className="tn-error">{r.error}</dd></div>}<div><dt>Run</dt><dd>{new Date(r.at).toLocaleString()} · macOS {r.fingerprint?.macOS.build ?? 'Unknown'}</dd></div></dl>}
        </li>); })}</ol>
      {busy && <button type="button" className="btn btn-ghost" onClick={() => abort.current?.abort()}>Stop</button>}
      {fastLane?.result.cases?.length ? <details data-fast-lane-ab><summary>Blind A/B: rate the fast-lane answers</summary>
        <ol className="tn-checks">{fastLane.result.cases.map((c, i) => { const a = c.a as { text: string; error?: string }, b = c.b as { text: string; error?: string }; return (
          <li key={i}><strong>{String(c.question)}</strong>
            <p className="tai-fine">A: {a.text || a.error}</p><p className="tai-fine">B: {b.text || b.error}</p>
            <div className="tn-row">{(['a', 'b', 'same'] as const).map(x => <button key={x} type="button" className={`btn btn-ghost${c.rating === x ? ' is-active' : ''}`} onClick={() => void rate(fastLane, i, x)}>{x === 'same' ? 'About the same' : `${x.toUpperCase()} is better`}</button>)}</div>
            {c.rating ? <p className="tai-fine">A was {String(c.aIs)}.</p> : null}
          </li>); })}</ol>
      </details> : null}
      <div className="tn-row">
        <button type="button" className="btn btn-ghost" disabled={!runs.length} onClick={() => void exportAll()}>Export benchmark record</button>
        <label className="btn btn-ghost">Compare two exports <input type="file" accept="application/json" multiple hidden onChange={e => void loadCompare(e.target.files)} /></label>
      </div>
      {compare && <table className="tn-table" data-bench-compare><thead><tr><th>Suite · metric</th><th>{compare.osA}</th><th>{compare.osB}</th><th>Change</th></tr></thead>
        <tbody>{compare.deltas.map(d => <tr key={`${d.suiteId}.${d.metric}`}><td>{d.suiteId} · {d.metric}{d.comparable ? '' : ' (suite changed)'}</td><td>{d.a ?? '—'} (n={d.nA})</td><td>{d.b ?? '—'} (n={d.nB})</td><td>{d.delta == null ? '—' : d.delta > 0 ? `+${Number(d.delta.toFixed(3))}` : Number(d.delta.toFixed(3))}</td></tr>)}</tbody></table>}
    </div>
  );
}
