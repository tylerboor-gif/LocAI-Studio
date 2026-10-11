import { useEffect, useState } from 'react';
import { ensureOllamaRunning, ollamaChat, ollamaStatus, unloadOllamaModel, type OllamaModel, type OllamaStatus } from '../utils/ollama';

function modelLabel(m: OllamaModel): string {
  const bits = [m.name, m.details?.parameter_size, m.details?.quantization_level].filter(Boolean);
  return bits.join(' · ');
}

export function OllamaDiagnostics() {
  const [status, setStatus] = useState<OllamaStatus | null>(null);
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState('');

  async function refresh() {
    setBusy('check');
    const s = await ollamaStatus();
    setStatus(s);
    if (s.models.length && !s.models.some(m => m.name === model)) setModel(s.models[0].name);
    setBusy('');
  }
  useEffect(() => { void refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function start() {
    setBusy('start'); setResult('');
    const s = await ensureOllamaRunning();
    setStatus(s);
    if (s.models.length && !model) setModel(s.models[0].name);
    setBusy('');
  }

  async function test() {
    if (!model) return;
    setBusy('test'); setResult('');
    try {
      const r = await ollamaChat({
        model,
        surface: 'diagnostics-ollama',
        keepAlive: '90s',
        messages: [{ role: 'user', content: 'Reply with exactly: LocAI local smoke test OK' }],
      });
      const rate = r.evalDurationNs && r.outputTokens ? (r.outputTokens / (r.evalDurationNs / 1e9)).toFixed(1) : null;
      setResult(`Working — ${r.promptTokens} prompt · ${r.outputTokens} output tokens${rate ? ` · ${rate} tok/s` : ''} · $0 API`);
    } catch (e) { setResult(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(''); }
  }

  async function unload() {
    if (!model) return;
    setBusy('unload'); setResult('');
    try { await unloadOllamaModel(model); setResult(`${model} unloaded from memory.`); }
    catch (e) { setResult(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(''); }
  }

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="card-title">Local inference · Ollama</div>
      <div className="card-subtitle">$0 API smoke-test resource. LocAI starts the local daemon only when asked; installed models are discovered from Ollama.</div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
        <span style={{ fontSize: 11.5, color: status?.online ? 'var(--text-dim)' : '#b45309' }}>
          {status === null ? 'Checking…' : status.online ? `● online${status.version ? ` · v${status.version}` : ''}` : '○ offline'}
        </span>
        <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={!!busy} onClick={() => void refresh()}>{busy === 'check' ? 'Checking…' : 'Check'}</button>
        {!status?.online && <button className="btn btn-primary" style={{ fontSize: 12 }} disabled={!!busy} onClick={() => void start()}>{busy === 'start' ? 'Starting…' : 'Start Ollama'}</button>}
      </div>
      {status?.online && (
        <div style={{ marginTop: 10, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select value={model} onChange={e => setModel(e.target.value)} style={{ minWidth: 230 }}>
            {!status.models.length && <option value="">No installed models found</option>}
            {status.models.map(m => <option key={m.name} value={m.name}>{modelLabel(m)}</option>)}
          </select>
          <button className="btn btn-primary" style={{ fontSize: 12 }} disabled={!!busy || !model} onClick={() => void test()}>{busy === 'test' ? 'Running…' : 'Run $0 local smoke test'}</button>
          <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={!!busy || !model} onClick={() => void unload()}>{busy === 'unload' ? 'Unloading…' : 'Unload model'}</button>
        </div>
      )}
      {!status?.online && status?.error && <div style={{ fontSize: 11, color: '#b45309', marginTop: 8 }}>{status.error}</div>}
      {status?.online && !status.models.length && <div style={{ fontSize: 11, color: '#b45309', marginTop: 8 }}>Ollama is running, but it reports no installed models.</div>}
      {result && <div style={{ fontSize: 11.5, color: result.startsWith('Working') || result.includes('unloaded') ? 'var(--text-dim)' : '#b45309', marginTop: 9 }}>{result}</div>}
      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 9, lineHeight: 1.5 }}>
        Local means no provider API fee; it still uses this Mac's RAM, compute, and power. v6.2 keeps local concurrency conservative and does not auto-run a model simply because you opened a page.
      </div>
    </div>
  );
}
