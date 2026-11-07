// ── TaiRemoteAccessPanel.tsx (v6.8.6.3 Stage 2 Gate D) — Test Lab → Native capabilities → Remote access ─────────────
// The owner's controls for Remote TAI on this Mac: the master switch (off by default), the one Tailscale identity that
// may use it, pairing a device (a short one-time code), paired devices with last seen and Remove, and whether remote
// requests may use the senses that look at this Mac. It reads the launcher's remote state when opened and on Refresh;
// nothing here contacts Tailscale or changes Tailscale settings: the owner runs `tailscale serve` themselves.
// v6.8.6.4 Gate 5: built from the shared blocks (Surface, SettingRow, Toggle, Field, Button, Disclosure): no raw
// checkbox, no full-bleed text field, no bare caret, styled device rows. Behaviour and data hooks unchanged.
import { useCallback, useEffect, useState } from 'react';
import { Surface, SurfaceHead, SettingRow, Toggle, Field, Button, Disclosure } from './ui';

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
  const status = !s ? '' : s.enabled ? (s.listening ? 'On · this Mac only (loopback) until you run Tailscale Serve' : 'On · not listening yet') : s.killedAt ? `Off · turned off from your phone ${when(s.killedAt)}` : 'Off';
  return (
    <Surface className="ncl" data-tai-remote-access aria-labelledby="tai-remote-h">
      <SurfaceHead id="tai-remote-h" level={2} title="Remote access"
        help="Talk to TAI from your phone over your own Tailscale network. Only your Tailscale login, on a phone you paired here, can use it, and only for TAI: never Hub, spending, model accounts, settings, Self-Build or files."
        actions={<Button variant="quiet" size="sm" onClick={() => void refresh()}>Refresh</Button>} />
      {error && <p role="alert" className="ui-alert" data-smoke-status="fail">{error}</p>}
      {!s ? <p className="ui-note">Reading…</p> : <>
        {s.loadError && <p role="alert" className="ui-alert">{s.loadError}</p>}
        <SettingRow label="Remote access" help={<span data-remote-enabled={s.enabled ? 'on' : 'off'}>{status}</span>}
          control={<Toggle label="Remote access" checked={s.enabled} disabled={busy || (!s.enabled && !s.ownerLogin)} data-remote-toggle onChange={on => void post('settings', { enabled: on })} />} />
        <SettingRow label="Your Tailscale login" htmlFor="tai-remote-login" help={s.ownerLogin ? `Allowed now: ${s.ownerLogin}` : 'Needed before you can turn Remote access on.'}
          control={<><Field id="tai-remote-login" type="email" width="md" value={login} onChange={e => setLogin(e.target.value)} placeholder="you@example.com" aria-label="Your Tailscale login" />
            <Button size="sm" disabled={busy || login.trim().toLowerCase() === (s.ownerLogin ?? '')} onClick={() => void post('settings', { ownerLogin: login.trim() })}>Save</Button></>} />
        <SettingRow label="Let your phone look at this Mac" help="Screen or camera, for remote requests. Off by default; when on, your phone says so on every reply."
          control={<Toggle label="Let your phone look at this Mac" checked={s.lookSenses} disabled={busy} data-remote-look onChange={on => void post('settings', { lookSenses: on })} />} />
        <SettingRow label="Ask TAI shortcut" help={<span data-remote-ask-ping>{s.askPing ? `Last test ${when(s.askPing.at)} from ${s.askPing.device}` : 'No test yet. Run the shortcut’s test, or see the setup steps below.'}</span>} control={null} />
        <SettingRow label="This window answers your phone" help={<span data-remote-relay={s.relayOnline ? 'online' : 'offline'}>{s.relayOnline ? 'Yes. Keep LocAI open on this Mac.' : 'Not yet. Keep LocAI open on this Mac.'}</span>} control={null} />

        <Surface level={2} as="div" aria-labelledby="tai-remote-devices-h" style={{ marginTop: 12 }}>
          <SurfaceHead id="tai-remote-devices-h" level={4} title="Paired phones" help={s.enabled ? 'Pair a phone with a one-time code.' : 'Turn Remote access on to pair a phone.'}
            actions={<Button size="sm" variant="primary" data-remote-pair disabled={busy || !s.enabled} onClick={async () => { const b = await post('pair/start', {}); if (b?.code) setCode({ code: b.code, expiresAt: b.expiresAt }); }}>Pair a phone</Button>} />
          {code && s.pairing.active && <p className="ui-note" data-remote-code>On your phone, open <strong>https://&lt;this Mac&gt;.&lt;tailnet&gt;.ts.net/remote/</strong> and enter <strong style={{ letterSpacing: '0.15em' }}>{code.code}</strong>. It works once, until {when(code.expiresAt)}.</p>}
          <ul className="ui-list">{active.length ? active.map(d => (
            <li key={d.id} className="ui-list-row" data-remote-device={d.id}>
              <div><div className="ui-list-title">{d.name}</div><div className="ui-list-meta">Paired {when(d.pairedAt)} · last seen {when(d.lastSeenAt)}</div></div>
              <Button size="sm" variant="danger" disabled={busy} onClick={() => void post('devices/revoke', { id: d.id })}>Remove</Button>
            </li>)) : <li className="ui-list-row"><span className="ui-list-meta">No paired phones.</span></li>}</ul>
        </Surface>

        <Disclosure title="Set up Tailscale Serve" hint="You run this once" style={{ marginTop: 10 }}>
          <p>LocAI never changes Tailscale. Run the read-only check first (<code>bash scripts/remote/tailscale-probe.sh</code>), then, on this Mac:</p>
          <pre><code>tailscale serve --bg --https=443 http://127.0.0.1:{s.port}</code></pre>
          <p>That makes Remote TAI reachable only on your tailnet, at your Mac's <code>*.ts.net</code> address, with HTTPS. Never use <code>tailscale funnel</code> (the public internet). To stop: <code>tailscale serve --https=443 off</code>.</p>
        </Disclosure>
      </>}
    </Surface>
  );
}
