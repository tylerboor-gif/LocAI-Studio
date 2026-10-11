/* ── LaunchBackendButton (v6.0) ───────────────────────────────────────────────
   Asks the dev launcher (scripts/dev-local.mjs, loopback :8890, proxied at
   /launcher) to start a local backend. The launcher refuses when the OTHER
   backend is up — the two lock each other out because two of them exhaust
   unified memory. A browser cannot spawn a process; this is the honest way
   to press one button and have something answer on the port. */
import { useState } from 'react';

export function LaunchBackendButton({ which, connected, onStarted }: {
  which: 'comfy' | 'forge'; connected: boolean; onStarted?: () => void;
}) {
  const [state, setState] = useState<'idle' | 'starting' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  const label = which === 'comfy' ? 'ComfyUI' : 'Forge';
  async function launch() {
    setState('starting'); setMsg('');
    try {
      const res = await fetch(`/launcher/launch/${which}`, { method: 'POST' });
      const body = await res.json().catch(() => ({})) as { error?: string; already?: boolean };
      if (!res.ok) { setState('error'); setMsg(body.error ?? `launcher ${res.status}`); return; }
      if (body.already) { setState('idle'); onStarted?.(); return; }
      setMsg(`${label} is starting — first run loads the model and can take a few minutes. Press Reconnect when it answers.`);
      setState('idle');
    } catch {
      setState('error');
      setMsg('The launcher is not running. Start the app with `npm run dev` (it serves the launcher on 127.0.0.1:8890), or start the backend yourself.');
    }
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={connected || state === 'starting'} onClick={() => void launch()}
        title={connected ? `${label} is already answering` : `Start ${label} on this machine. Refused while the other local backend is up.`}>
        {state === 'starting' ? 'Starting…' : `▶ Launch ${label}`}
      </button>
      {msg && <span style={{ fontSize: 11, color: state === 'error' ? 'var(--red, #dc2626)' : 'var(--text-dimmer)' }}>{msg}</span>}
    </span>
  );
}
