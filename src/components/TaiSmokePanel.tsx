/**
 * v6.8.6 Gate S — "v6.8.6 Smoke (temporary)". Removed in Gate H; restored for owner-Mac round 4 (planner corrective) with
 * check 9 only (microphone diagnostics). TEMPORARY: removed again with src/utils/tai/smoke686.ts before the refreeze.
 * One primary pill (Run all checks) and a Run pill per check. Each check shows Pass / Fail / Unknown / Needs owner look,
 * a one-line reason, its timing and raw diagnostics. Copy results / Save results produce one JSON report with no images
 * and no personal data, for the owner to paste into the Claude Code session.
 */
import { useRef, useState } from 'react';
import { SMOKE_CHECKS, buildSmokeReport, type SmokeResult, type SmokeStatus } from '../utils/tai/smoke686';

const KEY = 'locai:tai:smoke686:v2';   // round 4: earlier rounds' results are not shown again
const LABEL: Record<SmokeStatus, string> = { pass: 'Pass', fail: 'Fail', unknown: 'Unknown', 'owner-look': 'Needs owner look', 'not-run': 'Not run', running: 'Running…' };
const CHIP: Record<SmokeStatus, string> = { pass: 'pass', fail: 'fail', unknown: 'unknown', 'owner-look': 'owner-look', 'not-run': 'unknown', running: 'checking' };
const load = (): Record<string, SmokeResult> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { return {}; } };
const keep = (r: Record<string, SmokeResult>) => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { ...v, thumbnails: undefined }])))); } catch { /* a convenience */ } };

export function TaiSmokePanel({ sessionLive }: { sessionLive: boolean }) {
  const [results, setResults] = useState<Record<string, SmokeResult>>(load);
  const [running, setRunning] = useState<string | null>(null), [note, setNote] = useState('');
  const stop = useRef<AbortController | null>(null);
  const set = (r: SmokeResult) => setResults(prev => { const next = { ...prev, [r.id]: r }; keep(next); return next; });
  const MIC = new Set(['microphones', 'echo-ab']);
  async function runOne(id: string) {
    const c = SMOKE_CHECKS.find(x => x.id === id)!;
    if (MIC.has(id) && sessionLive) { set({ id, title: c.title, status: 'unknown', reason: 'Stop the TAI session first: this check uses the microphone.', ms: 0, at: Date.now(), diagnostics: {} }); return; }
    const ac = new AbortController(); stop.current = ac; setRunning(id);
    set({ id, title: c.title, status: 'running', reason: '', ms: 0, at: Date.now(), diagnostics: {} });
    const t0 = performance.now();
    try { const o = await c.run({ signal: ac.signal, log: () => {} }); set({ id, title: c.title, ...o, ms: Math.round(performance.now() - t0), at: Date.now() }); }
    catch (e) { set({ id, title: c.title, status: ac.signal.aborted ? 'unknown' : 'fail', reason: ac.signal.aborted ? 'Stopped by you.' : `The check itself failed: ${String((e as Error)?.message ?? e).slice(0, 300)}`, ms: Math.round(performance.now() - t0), at: Date.now(), diagnostics: { error: String((e as Error)?.stack ?? e).slice(0, 2000) } }); }
    finally { setRunning(null); stop.current = null; }
  }
  async function runAll() { for (const c of SMOKE_CHECKS) { if (stop.current?.signal.aborted) break; await runOne(c.id); } }
  const answer = (id: string, look: string, a: 'pass' | 'fail') => setResults(prev => {
    const r = prev[id]; if (!r?.ownerLooks) return prev;
    const ownerLooks = r.ownerLooks.map(l => l.id === look ? { ...l, answer: a } : l);
    const status: SmokeStatus = ownerLooks.some(l => l.answer === 'fail') ? 'fail' : ownerLooks.every(l => l.answer === 'pass') ? 'pass' : 'owner-look';
    const next = { ...prev, [id]: { ...r, ownerLooks, status, reason: status === 'owner-look' ? r.reason : `${r.reason} Owner: ${ownerLooks.map(l => `${l.question} — ${l.answer}`).join('; ')}.` } }; keep(next); return next;
  });
  const report = async () => JSON.stringify(await buildSmokeReport(SMOKE_CHECKS.map(c => results[c.id]).filter(Boolean)), null, 2);
  const copy = async () => { try { await navigator.clipboard.writeText(await report()); setNote('Copied. Paste it into the Claude Code session.'); } catch (e) { setNote(`Copy failed: ${String((e as Error).message ?? e)}. Use Save results instead.`); } };
  const save = async () => {
    const text = await report(), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = `locai-v686-smoke-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); setNote(`Saved as ${a.download} in your Downloads folder.`);
  };
  return <section className="tai-shortcuts tai-smoke" aria-labelledby="tai-smoke-h" data-tai-smoke-panel>
    <header className="tai-shortcuts-head">
      <h3 id="tai-smoke-h">v6.8.6 Smoke · round 4 (temporary)</h3>
      <button type="button" className="locai-pill tai-smoke-primary" disabled={!!running} onClick={() => void runAll()}>Run all checks</button>
      {running && <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => stop.current?.abort()}>Stop</button>}
    </header>
    <p className="tai-fine">Microphone diagnostics through LocAI Voice’s real capture path. Stop any TAI session, turn echo cancellation off, and count aloud during each capture.</p>
    <ol className="tai-smoke-list">
      {SMOKE_CHECKS.map((c, i) => { const r = results[c.id], st: SmokeStatus = r?.status ?? 'not-run'; return <li key={c.id} className="tai-smoke-row" data-tai-smoke-check={c.id} data-status={st}>
        <div className="tai-smoke-head"><span className="tai-shortcut-name" title={c.title}>9. {c.title}</span>
          <span className="tai-chip" data-state={CHIP[st]}>{LABEL[st]}</span>
          {r && st !== 'running' && <span className="tai-chip is-passive">{(r.ms / 1000).toFixed(1)} s</span>}
          <button type="button" className="locai-pill tai-pill-tertiary" disabled={!!running} onClick={() => void runOne(c.id)}>Run</button></div>
        {c.note && <p className="tai-fine">{c.note}</p>}
        {r?.reason && <p className="tai-fine tai-smoke-reason">{r.reason}</p>}
        {r?.thumbnails?.map(t => <img key={t.label} className="tai-smoke-thumb" src={t.dataUri} alt={`${t.label} still (not kept)`} />)}
        {r?.ownerLooks?.map(l => <div key={l.id} className="tai-turn-chips" role="group" aria-label={l.question}><span className="tai-fine">{l.question}</span>
          <button type="button" className={`locai-pill tai-pill-tertiary${l.answer === 'pass' ? ' on' : ''}`} onClick={() => answer(c.id, l.id, 'pass')}>Pass</button>
          <button type="button" className={`locai-pill tai-pill-tertiary${l.answer === 'fail' ? ' on' : ''}`} onClick={() => answer(c.id, l.id, 'fail')}>Fail</button></div>)}
        {r && Object.keys(r.diagnostics).length > 0 && <details><summary>Diagnostics</summary><pre className="tn-pre">{JSON.stringify(r.diagnostics, null, 2)}</pre></details>}
      </li>; })}
    </ol>
    <div className="tai-turn-chips"><button type="button" className="locai-pill tai-pill-tertiary" onClick={() => void copy()}>Copy results</button><button type="button" className="locai-pill tai-pill-tertiary" onClick={() => void save()}>Save results</button></div>
    {note && <p className="tai-fine" role="status">{note}</p>}
  </section>;
}
