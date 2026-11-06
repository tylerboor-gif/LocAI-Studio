// ── TaiRemoteAccessPanel.tsx (v6.8.6.3 Stage 2 Gate D) — Test Lab → Native capabilities → Remote access ─────────────
// The owner's controls for Remote TAI on this Mac: the master switch (off by default), the one Tailscale identity that
// may use it, pairing a device (a short one-time code), paired devices with last seen and Remove, and whether remote
// requests may use the senses that look at this Mac. It reads the launcher's remote state when opened and on Refresh;
// nothing here contacts Tailscale or changes Tailscale settings: the owner runs `tailscale serve` themselves.
import { useCallback, useEffect, useState } from 'react';

type Device = { id: string; name: string; pairedAt: number; lastSeenAt: number | null; revokedAt: number | null };
type RemoteState = { enabled: boolean; listening: boolean; port: number; ownerLogin: string | null; lookSenses: boolean; devices: Device[]; killedAt: number | null; pairing: { active: boolean; expiresAt?: number }; relayOnline: boolean; loadError: string | null; askPing?: { at: number; device: string } | null };
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
const when = (t: number | null | undefined) => (t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'never');

export function TaiRemoteAccessPanel() {
  const [s, setS] = useState<RemoteState | null>(null), [error, setError] = useState(''), [login, setLogin] = useState(''), [code, setCode] = useState<{ code: string; expiresAt: number } | null>(null), [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    try { const r = await fetch('/launcher/tai/remote/state', { headers: H }); const b = await r.json(); if (!r.ok) throw new Error(b.error ?? `HTTP ${r.status}`); if (typeof b?.enabled !== 'boolean' || !Array.isArray(b?.devices)) throw new Error('the launcher does not know Remote access (restart LocAI after updating)'); setS({ ...b, pairing: b.pairing ?? { active: false } }); setLogin(l => l || b.ownerLogin || ''); setError(''); }
    catch (e) { setError(`Remote access state could not be read: ${(e as Error).message}`); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  const post = async (path: string, body: unknown) => {
    setBusy(true);
    try { const r = await fetch(`/launcher/tai/remote/${path}`, { method: 'POST', headers: H, body: JSON.stringify(body) }); const b = await r.json(); if (!r.ok) throw new Error(b.error ?? `HTTP ${r.status}`); setError(''); return b; }
    catch (e) { setError((e as Error).message); return null; }
    finally { setBusy(false); await refresh(); }
  };
  const active = s?.devices.filter(d => !d.revokedAt) ?? [];
  return (
    <section className="dl-surface ncl" data-tai-remote-access aria-labelledby="tai-remote-h">
      <h2 id="tai-remote-h">Remote access</h2>
      <p>Talk to TAI from your phone over your own Tailscale network. Off until you turn it on. Only your Tailscale identity, on a device you paired here, can use it, and only for TAI's remote page: never Hub, spending, model accounts, settings, Self-Build or files.</p>
      {error && <p role="alert" className="ncl-smoke" data-smoke-status="fail">{error}</p>}
      {!s ? <p>Reading…</p> : <>
        {s.loadError && <p role="alert">{s.loadError}</p>}
        <dl className="ncl-facts">
          <dt>Remote access</dt><dd data-remote-enabled={s.enabled ? 'on' : 'off'}>{s.enabled ? (s.listening ? `On · listening on 127.0.0.1:${s.port} (loopback only)` : 'On · not listening') : s.killedAt ? `Off · turned off from a phone ${when(s.killedAt)}` : 'Off'}</dd>
          <dt>Your Tailscale login</dt><dd>{s.ownerLogin ?? 'Not set'}</dd>
          <dt>Ask TAI shortcut</dt><dd data-remote-ask-ping>{s.askPing ? `Last test ping ${when(s.askPing.at)} from ${s.askPing.device}` : 'No test ping yet (run the shortcut’s test, or see the setup recipe)'}</dd>
          <dt>This window answers</dt><dd data-remote-relay={s.relayOnline ? 'online' : 'offline'}>{s.relayOnline ? 'Yes · TAI here runs your phone’s messages' : 'Not yet (keep LocAI open on this Mac)'}</dd>
        </dl>
        <label className="ncl-fine">Tailscale login allowed to use Remote TAI
          <input type="email" value={login} onChange={e => setLogin(e.target.value)} placeholder="you@example.com" aria-label="Your Tailscale login" />
        </label>
        <div className="tl-actions">
          <button type="button" className="btn btn-ghost" disabled={busy || login.trim().toLowerCase() === (s.ownerLogin ?? '')} onClick={() => void post('settings', { ownerLogin: login.trim() })}>Save login</button>
          <button type="button" className="btn btn-primary" data-remote-toggle disabled={busy || (!s.enabled && !s.ownerLogin)} onClick={() => void post('settings', { enabled: !s.enabled })}>{s.enabled ? 'Turn off remote access' : 'Turn on remote access'}</button>
          <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button>
        </div>
        <label className="ncl-fine"><input type="checkbox" checked={s.lookSenses} disabled={busy} onChange={e => void post('settings', { lookSenses: e.target.checked })} data-remote-look /> Let remote requests look at this Mac (screen or camera). Off by default; when on, the phone says so on every reply.</label>
        <h3>Devices</h3>
        <div className="tl-actions">
          <button type="button" className="btn btn-ghost" data-remote-pair disabled={busy || !s.enabled} onClick={async () => { const b = await post('pair/start', {}); if (b?.code) setCode({ code: b.code, expiresAt: b.expiresAt }); }}>Pair a device</button>
        </div>
        {code && s.pairing.active && <p data-remote-code>On your phone, open <strong>https://&lt;this Mac&gt;.&lt;tailnet&gt;.ts.net/remote/</strong> and enter <strong style={{ letterSpacing: '0.15em' }}>{code.code}</strong> (valid until {when(code.expiresAt)}, once).</p>}
        <ul className="ncl-list">{active.length ? active.map(d => <li key={d.id} data-remote-device={d.id}>{d.name} · paired {when(d.pairedAt)} · last seen {when(d.lastSeenAt)} <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void post('devices/revoke', { id: d.id })}>Remove</button></li>) : <li>No paired devices.</li>}</ul>
        <details className="taui-fold"><summary>Set up Tailscale Serve (you run this)</summary>
          <p className="tai-fine">LocAI never changes Tailscale. Run the read-only check first (<code>bash scripts/remote/tailscale-probe.sh</code>), then, on this Mac:</p>
          <pre><code>tailscale serve --bg --https=443 http://127.0.0.1:{s.port}</code></pre>
          <p className="tai-fine">That makes Remote TAI reachable only on your tailnet, at your Mac's <code>*.ts.net</code> address, with HTTPS. Never use <code>tailscale funnel</code> (public internet). To stop: <code>tailscale serve --https=443 off</code>.</p>
        </details>
      </>}
    </section>
  );
}
