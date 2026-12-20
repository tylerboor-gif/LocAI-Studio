import { useEffect, useState } from 'react';
import { createQwenResponder } from '../utils/tai/qwenResponder';
import { contextOf, outputLimitOf, seatedLocalModel } from '../utils/tai/localModels';   // v6.8.8.9 s1 Gate A: the limits are the profile's

/** The same owned worker as TAI. Never auto-start; no second model copy/process. */
export function QwenReadinessCard() {
  const [status, setStatus] = useState<Record<string, any> | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const refresh = async () => {
    try { const r = await fetch('/launcher/tai/local/status', { headers: { 'X-LocAI-Client': 'locai-app' } }); if (!r.ok) throw new Error(`Launcher HTTP ${r.status}`); setStatus(await r.json()); }
    catch (e) { setError(String(e)); }
  };
  useEffect(() => { void refresh(); }, []);
  const act = async (start: boolean) => {
    setBusy(true); setError('');
    try {
      if (start) await createQwenResponder({ stopOnClose: false }).prepare!(new AbortController().signal);
      else { const r = await fetch('/launcher/tai/local/stop', { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, body: '{}' }); if (!r.ok) throw new Error(`Stop HTTP ${r.status}`); }
      await refresh();
    } catch (e) { setError(String(e)); } finally { setBusy(false); }
  };
  return <section className="dl-surface dl-local-readiness" aria-label="Qwen local Governor readiness">
    <h2>Qwen local Governor · advisory only</h2>
    <p>Uses the same Qwen3.5-4B model as TIA. No provider request, no automatic dispatch, no native confidence head.</p>
    <p role="status">{status?.state ?? 'Checking…'} · identity {status?.health?.identity?.fixture ? 'fixture — not Qwen readiness' : status?.health?.identity?.id ?? 'not yet verified'}</p>
    {error && <p role="alert">{error}</p>}
    <div className="locai-pill-group"><button className="locai-pill" disabled={busy || status?.state === 'ready'} onClick={() => void act(true)}>Start Qwen locally</button>
      <button className="locai-pill" disabled={busy || !status?.owned} onClick={() => void act(false)}>Stop &amp; release memory</button>
      <button className="locai-pill" disabled={busy} onClick={() => void refresh()}>Refresh</button></div>
    <p className="hub-fine">{contextOf(seatedLocalModel()).toLocaleString('en-US')}-token total budget · {outputLimitOf(seatedLocalModel())} output tokens · 90 s generation deadline. Full evidence/choices are preserved or refused. Stop also ends any TIA use of this shared worker.</p>
    <details><summary>Local resource provenance</summary><pre>{JSON.stringify({ state: status?.state, coldStartMs: status?.coldStartMs ?? null, health: status?.health ?? null }, null, 2)}</pre></details>
  </section>;
}
