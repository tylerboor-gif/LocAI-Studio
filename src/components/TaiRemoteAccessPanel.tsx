// ── TaiRemoteAccessPanel.tsx (v6.8.6.3 Stage 2 Gate D) — Test Lab → Native capabilities → Remote access ─────────────
// The owner's controls for Remote TAI on this Mac: the master switch (off by default), the one Tailscale identity that
// may use it, pairing a device (a short one-time code), paired devices with last seen and Remove, and whether remote
// requests may use the senses that look at this Mac. It reads the launcher's remote state when opened and on Refresh;
// nothing here contacts Tailscale or changes Tailscale settings: the owner runs `tailscale serve` themselves.
// v6.8.6.4 Gate 5: built from the shared blocks (Surface, SettingRow, Toggle, Field, Button, Disclosure): no raw
// checkbox, no full-bleed text field, no bare caret, styled device rows. Behaviour and data hooks unchanged.
// v6.8.8.13 session 4 (Gate C2): TIA Link (scripts/remote/tia-link.mjs) is shown here too: this window's own line, whether a phone's can
// open now or Zero-egress shuts it, the three words of a phone being paired, which phones have a key of their own, and what
// phones may spend in a day.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Badge, Surface, SurfaceHead, SettingRow, Stat, StatStrip, Toggle, Field, Button, ButtonRow, Disclosure } from './ui';
import { desktopLink, subscribeDesktopLink } from '../utils/tai/link/desktopLink';
import type { LinkStatus } from '../utils/tai/link/client';

type Device = { id: string; name: string; pairedAt: number; lastSeenAt: number | null; revokedAt: number | null; keyed?: boolean; /** v6.9 s5: since when it may approve a booking's step with Face ID */ faceId?: number; /** the paid brain it chose for its own messages */ brain?: string };
type Waiting = { id: string; name: string; words: string[]; expiresAt: number };
export type RemoteState = { enabled: boolean; listening: boolean; port: number; ownerLogin: string | null; lookSenses: boolean; devices: Device[]; killedAt: number | null; pairing: { active: boolean; expiresAt?: number }; relayOnline: boolean; loadError: string | null; askPing?: { at: number; device: string } | null;
  /* v6.8.8.13 s4; a launcher from before it sends none of these */
  blocked?: string | null; spend?: { capUsd: number; spentUsd: number; heldUsd: number; day: string }; pairs?: Waiting[]; /** v6.9 s5: phones that made a passkey and wait for his yes here */ passkeys?: Array<{ id: string; name: string; /** which question this is: he answers this one */ ask: string; expiresAt: number }>; link?: { holder: 'window' | 'home' | 'none'; phones: string[]; error: string | null } | null };
type Words = { word: string; tone: 'good' | 'warn' | 'bad' | 'neutral'; line: string };
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
const when = (t: number | null | undefined) => (t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'never');
const money = (n: number) => `$${n.toFixed(2)}`;

/** This window's own line, in a word and a sentence. Pure. */
export function windowLinkWords(s: Pick<LinkStatus, 'state' | 'why'>): Words {
  if (s.state === 'ready') return { word: 'Connected', tone: 'good', line: 'This line never leaves your Mac.' };
  if (s.state === 'off') return { word: 'Off', tone: 'neutral', line: 'TIA is not running in this window.' };
  return { word: 'Not connected', tone: 'warn', line: s.why === 'no-launcher' ? 'LocAI’s launcher did not answer. Restart it if this stays.' : 'It is trying again by itself.' };
}
/** Whether a phone can be on the link now. Zero-egress is said first: with it on, nothing else matters. Pure. */
export function phoneLinkWords(s: Pick<RemoteState, 'enabled' | 'listening' | 'blocked' | 'link'>): Words {
  if (!s.enabled) return { word: 'Off', tone: 'neutral', line: 'Remote access is off.' };
  if (s.blocked) return { word: 'Blocked', tone: 'warn', line: 'Zero-egress is on. No phone can connect until you turn it off here.' };
  if (s.link?.error) return { word: 'Stopped', tone: 'bad', line: s.link.error };
  if (!s.listening) return { word: 'Not ready', tone: 'warn', line: 'LocAI could not open its door for phones.' };
  const n = s.link?.phones.length ?? 0;
  return { word: 'Ready', tone: 'good', line: n ? `${n} ${n === 1 ? 'phone is' : 'phones are'} connected.` : 'No phone is connected now.' };
}
/** Who answers a phone now. Pure. */
export function answersWords(s: Pick<RemoteState, 'link' | 'relayOnline'>): string {
  if (s.link?.holder === 'home') return 'TIA, by herself on this Mac.';
  return s.link?.holder === 'window' || s.relayOnline ? 'TIA, in this window. When you close LocAI she goes on by herself.' : 'Nobody yet. Keep LocAI open on this Mac.';
}

/** What a look says when it fails. The next good look takes it away, and nothing else: an answer the launcher refused stays until he does something. */
const UNREAD = 'Remote access state could not be read';
export function TaiRemoteAccessPanel() {
  const here = useSyncExternalStore(subscribeDesktopLink, desktopLink, desktopLink).status;
  const [s, setS] = useState<RemoteState | null>(null), [error, setError] = useState(''), [login, setLogin] = useState(''), [code, setCode] = useState<{ code: string; expiresAt: number } | null>(null), [busy, setBusy] = useState(false), [cap, setCap] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try { const r = await fetch('/launcher/tai/remote/state', { headers: H }); const b = await r.json(); if (!r.ok) throw new Error(b.error ?? `HTTP ${r.status}`); if (typeof b?.enabled !== 'boolean' || !Array.isArray(b?.devices)) throw new Error('the launcher does not know Remote access (restart LocAI after updating)'); setS({ ...b, pairing: b.pairing ?? { active: false } }); setLogin(l => l || b.ownerLogin || ''); setError(was => was.startsWith(UNREAD) ? '' : was); }
    catch (e) { setError(`${UNREAD}: ${(e as Error).message}`); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh, here.state]);
  // While a phone is being paired, its three words come by themselves.
  const pairs = s?.pairs ?? [], pairing = !!s?.enabled && (pairs.length > 0 || (!!code && s.pairing.active));
  useEffect(() => { if (!pairing) return; const t = setInterval(() => void refresh(), 2000); return () => clearInterval(t); }, [pairing, refresh]);
  /* v6.9 s5: a phone that made a passkey is seen here without a Refresh, while this panel is open. */
  const mayAsk = !!s?.enabled && !pairing && s.devices.some(d => !d.revokedAt && d.keyed && !d.faceId);
  useEffect(() => { if (!mayAsk) return; const t = setInterval(() => { if (document.visibilityState !== 'hidden') void refresh(); }, 4000); return () => clearInterval(t); }, [mayAsk, refresh]);
  const post = async (path: string, body: unknown) => {
    setBusy(true);
    try { const r = await fetch(`/launcher/tai/remote/${path}`, { method: 'POST', headers: H, body: JSON.stringify(body) }); const b = await r.json(); if (!r.ok) throw new Error(b.error ?? `HTTP ${r.status}`); setError(''); return b; }
    catch (e) { setError((e as Error).message); return null; }
    finally { setBusy(false); await refresh(); }
  };
  const answerPair = (p: Waiting, match: boolean) => { setCode(null); void post('pair/confirm', { id: p.id, match }); };
  const active = s?.devices.filter(d => !d.revokedAt) ?? [];
  const status = !s ? '' : s.enabled ? (s.listening ? 'On · this Mac only (loopback) until you run Tailscale Serve' : 'On · not listening yet') : s.killedAt ? `Off · turned off from your phone ${when(s.killedAt)}` : 'Off';
  const mine = windowLinkWords(here), theirs = s ? phoneLinkWords(s) : null, spend = s?.spend;
  const capText = cap ?? (spend ? String(spend.capUsd) : ''), capUsd = capText.trim() === '' ? NaN : Number(capText);
  return (
    <Surface data-tai-remote-access aria-labelledby="tai-remote-h">
      <SurfaceHead id="tai-remote-h" level={2} title="Remote access"
        help="Talk to TIA from your phone over your own Tailscale network. Only your Tailscale login, on a phone you paired here, can use it. A phone can turn things off but never on, and what sends, deletes or spends is answered at this Mac. The one exception is a booking’s button, on a phone you allowed Face ID for, below."
        actions={<Button variant="quiet" size="sm" onClick={() => void refresh()}>Refresh</Button>} />
      {error && <p role="alert" className="ui-alert" data-smoke-status="fail">{error}</p>}
      {!s || !theirs ? <p className="ui-note">Reading…</p> : <>
        {s.loadError && <p role="alert" className="ui-alert">{s.loadError}</p>}
        <StatStrip aria-label="TIA Link" style={{ marginBottom: 12 }}>
          <Stat label="This window’s link" value={mine.word} tone={mine.tone} hint={mine.line} data-tia-link-window={here.state} />
          <Stat label="Your phone’s link" value={theirs.word} tone={theirs.tone} hint={theirs.line} data-tia-link-phones={theirs.word} />
          {spend && <Stat label="Spent by phone today" value={money(spend.spentUsd)} tone={spend.capUsd > 0 && spend.spentUsd >= spend.capUsd ? 'warn' : 'neutral'} hint={spend.capUsd > 0 ? `Of ${money(spend.capUsd)} a day.` : 'No daily limit.'} data-tia-link-spend />}
        </StatStrip>
        <SettingRow label="Remote access" help={<span data-remote-enabled={s.enabled ? 'on' : 'off'}>{status}</span>}
          control={<Toggle label="Remote access" checked={s.enabled} disabled={busy || (!s.enabled && !s.ownerLogin)} data-remote-toggle onChange={on => void post('settings', { enabled: on })} />} />
        <SettingRow label="Your Tailscale login" htmlFor="tai-remote-login" help={s.ownerLogin ? `Allowed now: ${s.ownerLogin}` : 'Needed before you can turn Remote access on.'}
          control={<><Field id="tai-remote-login" type="email" width="md" value={login} onChange={e => setLogin(e.target.value)} placeholder="you@example.com" aria-label="Your Tailscale login" />
            <Button size="sm" disabled={busy || login.trim().toLowerCase() === (s.ownerLogin ?? '')} onClick={() => void post('settings', { ownerLogin: login.trim() })}>Save</Button></>} />
        <SettingRow label="Let remote requests view this Mac’s screen or camera" help="This Mac’s own screen and webcam, when you ask from away. Off by default; when on, your phone says so on every reply. Showing TIA something with the iPhone’s camera is separate: there the shutter is your yes."
          control={<Toggle label="Let remote requests view this Mac’s screen or camera" checked={s.lookSenses} disabled={busy} data-remote-look onChange={on => void post('settings', { lookSenses: on })} />} />
        {spend && <SettingRow label="Daily limit for paid requests from your phone" htmlFor="tai-remote-cap" help="In dollars, set only here. 0 is no limit. What TIA spends at this Mac is counted and never limited."
          control={<><Field id="tai-remote-cap" type="number" min={0} max={1000} step={0.5} width="sm" value={capText} onChange={e => setCap(e.target.value)} aria-label="Daily limit in dollars" data-remote-cap />
            <Button size="sm" disabled={busy || !Number.isFinite(capUsd) || capUsd < 0 || capUsd > 1000 || capUsd === spend.capUsd} onClick={async () => { if (await post('settings', { remoteDailySpendCapUsd: capUsd })) setCap(null); }}>Save</Button></>} />}
        <SettingRow label="Ask TAI shortcut" help={<span data-remote-ask-ping>{s.askPing ? `Last test ${when(s.askPing.at)} from ${s.askPing.device}` : 'No test yet. Run the shortcut’s test, or see the setup steps below.'}</span>} control={null} />
        <SettingRow label="Who answers your phone" help={<span data-remote-relay={s.relayOnline ? 'online' : 'offline'}>{answersWords(s)}</span>} control={null} />

        <Surface level={2} as="div" aria-labelledby="tai-remote-devices-h" style={{ marginTop: 12 }}>
          <SurfaceHead id="tai-remote-devices-h" level={4} title="Paired phones" help={s.enabled ? 'Pair a phone with a one-time code.' : 'Turn Remote access on to pair a phone.'}
            actions={<Button size="sm" variant="primary" data-remote-pair disabled={busy || !s.enabled} onClick={async () => { const b = await post('pair/start', {}); if (b?.code) setCode({ code: b.code, expiresAt: b.expiresAt }); }}>Pair a phone</Button>} />
          {code && s.pairing.active && <p className="ui-note" data-remote-code>On your iPhone, open <strong>https://&lt;this Mac&gt;.&lt;tailnet&gt;.ts.net/remote/</strong> in Safari, add it to the Home Screen, open TIA there and enter <strong style={{ letterSpacing: '0.15em' }}>{code.code}</strong>. It works once, until {when(code.expiresAt)}.</p>}
          {pairs.map(p => <div key={p.id} role="group" aria-label={`Pair ${p.name}`} data-remote-words={p.id}>
            <p className="ui-note"><strong>{p.name}</strong> wants to pair. Does it show the same three words? <strong>{p.words.join(' · ')}</strong></p>
            <ButtonRow>
              <Button size="sm" variant="primary" disabled={busy} onClick={() => answerPair(p, true)}>They match</Button>
              <Button size="sm" variant="danger" disabled={busy} onClick={() => answerPair(p, false)}>They differ</Button>
            </ButtonRow>
          </div>)}
          {(s.passkeys ?? []).map(w => <div key={w.id} role="group" aria-label={`Face ID on ${w.name}`} data-remote-passkey={w.id}>
            <p className="ui-note"><strong>{w.name}</strong> asks to approve bookings with Face ID. If you say yes, TIA presses a booking’s button when you confirm that exact step on that phone. iOS lets the phone’s passcode stand in for your face. Payments, and anything else that sends, deletes or spends, stay here.</p>
            <ButtonRow>
              <Button size="sm" variant="primary" disabled={busy} onClick={() => void post('passkey/confirm', { id: w.id, ask: w.ask, allow: true })}>Allow it</Button>
              <Button size="sm" variant="danger" disabled={busy} onClick={() => void post('passkey/confirm', { id: w.id, ask: w.ask, allow: false })}>No</Button>
            </ButtonRow>
          </div>)}
          <ul className="ui-list">{active.length ? active.map(d => (
            <li key={d.id} className="ui-list-row" data-remote-device={d.id}>
              <div><div className="ui-list-title">{d.name}{d.keyed ? <> <Badge>Own key</Badge></> : null}{d.faceId ? <> <Badge>Bookings with Face ID</Badge></> : null}</div><div className="ui-list-meta">Paired {when(d.pairedAt)} · last seen {when(d.lastSeenAt)}</div>{d.brain ? <div className="ui-list-meta" data-remote-device-brain>Its own messages go to {d.brain}, with the conversation before them, within the daily limit. The brain you chose here stays as it is.</div> : null}</div>
              <ButtonRow>{d.faceId ? <Button size="sm" disabled={busy} onClick={() => void post('passkey/off', { id: d.id })}>Turn Face ID off</Button> : null}
                <Button size="sm" variant="danger" disabled={busy} onClick={() => void post('devices/revoke', { id: d.id })}>Remove</Button></ButtonRow>
            </li>)) : <li className="ui-list-row"><span className="ui-list-meta">No paired phones.</span></li>}</ul>
        </Surface>

        <Disclosure title="Set up Tailscale Serve" hint="You run this once" style={{ marginTop: 10 }}>
          <p>LocAI never changes Tailscale. Run the read-only check first (<code>bash scripts/remote/tailscale-probe.sh</code>), then, on this Mac:</p>
          <pre><code>tailscale serve --bg --https=443 http://127.0.0.1:{s.port}</code></pre>
          <p>That makes Remote TIA reachable only on your tailnet, at your Mac's <code>*.ts.net</code> address, with HTTPS. Never use <code>tailscale funnel</code> (the public internet). To stop: <code>tailscale serve --https=443 off</code>.</p>
        </Disclosure>
      </>}
    </Surface>
  );
}
