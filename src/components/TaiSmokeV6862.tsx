/** TEMPORARY Gate S (v6.8.6.2) — "v6.8.6.2 Smoke (temporary)". Removed at Gate H; its pasted results are kept. */
import { useState } from 'react';
import { runV6862Smoke, deleteSmokeEvent, smokeReportProblems, SMOKE_CHECKS, type SmokeHost, type SmokeResult, type SmokeStatus } from '../utils/tai/v6862Smoke';
import { APP_VERSION } from '../types';

const AUTOMATIC = ['1', '2', '11', '13'];

export function TaiSmokeV6862({ host }: { host: SmokeHost | null }) {
  const [results, setResults] = useState<Record<string, SmokeResult>>({}), [busy, setBusy] = useState<string | null>(null), [notice, setNotice] = useState('');
  const [askDelete, setAskDelete] = useState(false);
  const run = async (id: string, owner?: SmokeStatus) => {
    if (owner) { setResults(p => ({ ...p, [id]: { ...(p[id] ?? { id, at: Date.now(), facts: {} }), status: owner, facts: { ...p[id]?.facts, autoStatus: p[id]?.status ?? null, ownerAnswer: owner } } })); return; }
    setBusy(id);
    try { const r = await runV6862Smoke(id, host); setResults(p => ({ ...p, [id]: r })); }
    catch (e) { setResults(p => ({ ...p, [id]: { id, status: 'Unknown', at: Date.now(), facts: { reason: String((e as Error)?.message ?? e).slice(0, 300) } } })); }
    finally { setBusy(null); }
  };
  const report = () => { const all = Object.values(results); return JSON.stringify({ build: `v${APP_VERSION}-gate-s`, at: new Date().toISOString(), results: all, exportProblems: smokeReportProblems(all), acceptance: 'pending-owner', privacy: 'Scalars, ids and LocAI’s own smoke items only: no note bodies, calendar titles of yours, transcripts or audio.' }, null, 2); };
  const save = () => { const url = URL.createObjectURL(new Blob([report()], { type: 'application/json' })), a = document.createElement('a'); a.href = url; a.download = `locai-v6862-smoke-${Date.now()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  return <div className="tai-v6862-smoke" data-v6862-smoke>
    <p className="tai-fine">Owner Mac only. Each row says what to do. Run all collects the automatic checks; the others need a running Qwen + Apple Intelligence session. Unknown and fixture results never mean acceptance.</p>
    <div className="ttune-voice-actions">
      <button type="button" className="locai-pill on" disabled={!!busy} onClick={() => void (async () => { for (const id of AUTOMATIC) await run(id); })()}>Run all checks</button>
      <button type="button" className="locai-pill" onClick={() => void navigator.clipboard.writeText(report()).then(() => setNotice('Results copied.')).catch(() => setNotice('Copy unavailable. Use Save results.'))}>Copy results</button>
      <button type="button" className="locai-pill" onClick={save}>Save results</button>
    </div>
    {notice && <p className="tai-fine" role="status">{notice}</p>}
    <ol className="tai-v6862-checks">{SMOKE_CHECKS.map(c => { const r = results[c.id]; return <li key={c.id} data-v6862-check={c.id}>
      <div className="tai-v6862-check-head"><strong>{c.id}. {c.title}</strong><span className="tai-chip" data-state={r?.status === 'Pass' ? 'ready' : r?.status === 'Fail' ? 'failed' : 'unknown'}>{busy === c.id ? 'Running…' : r?.status ?? 'Not run'}</span>
        <button type="button" className="locai-pill" disabled={!!busy} onClick={() => void run(c.id)}>Run</button>
        {c.id === '6' && r && <button type="button" className="locai-pill" disabled={!!busy} onClick={() => setAskDelete(true)}>Delete</button>}</div>
      <p className="tai-fine">{c.how}</p>
      {c.id === '6' && askDelete && <span className="tai-activity-confirm" role="alertdialog" aria-label="Delete the smoke event">Delete “LocAI smoke event” from your calendar? <button type="button" className="locai-pill tai-pill-danger" onClick={() => void deleteSmokeEvent().then(x => { setAskDelete(false); setResults(p => ({ ...p, '6': { ...p['6'], facts: { ...p['6']?.facts, deleted: x.deleted, deleteReason: x.reason ?? null, deleteAsked: true } } })); })}>Delete</button><button type="button" className="locai-pill tai-pill-tertiary" onClick={() => setAskDelete(false)}>Keep</button></span>}
      <div className="ttune-voice-actions" role="group" aria-label={`Owner answer ${c.id}`}>{(['Pass', 'Fail', 'Unknown'] as SmokeStatus[]).map(s => <button type="button" key={s} className={`locai-pill${r?.facts?.ownerAnswer === s ? ' on' : ''}`} disabled={!!busy} onClick={() => void run(c.id, s)}>{s}</button>)}</div>
      {r && <details><summary>Raw diagnostics</summary><pre>{JSON.stringify(r.facts, null, 2)}</pre></details>}
    </li>; })}</ol>
    <p className="tai-fine">Copy results and paste them back with anything you noticed, in your own words. The builder stops here until you answer.</p>
  </div>;
}
