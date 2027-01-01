// ── pocket/detail.tsx (v6.9 session 7, 0.2) — a detail a booking waits for, given where he is ──
//
// Cause (Ty, 1 January): "To go on with the practice site I need the licence plate" stood on the Mac's card while he was away from his Mac. What it asks for is the launcher's own record
// (scripts/remote/link-bookings.mjs): the details by LocAI's words, the site's name, the page's host. He can say it, or type it here; whichever comes first, the card is gone everywhere.
// Nothing is pressed for a detail, so it takes no Face ID: the step that commits comes up by itself afterwards, as it always did.
import { useState, type InputHTMLAttributes } from 'react';
import { usePocket } from './app';
import { detailKey } from './state';
import { Hers, Sure } from './parts';
import type { BookingDetailKey, LinkBookingDetail } from '../utils/tai/link/protocol';

const FIELD: Record<BookingDetailKey, InputHTMLAttributes<HTMLInputElement>> = {
  plate: { autoCapitalize: 'characters', autoComplete: 'off', maxLength: 16, placeholder: 'ABC 1234' }, lot: { autoComplete: 'off', maxLength: 40 }, inTime: { type: 'time' }, outTime: { type: 'time' },
  name: { autoComplete: 'name', maxLength: 60 }, email: { type: 'email', autoComplete: 'email', maxLength: 250 }, phone: { type: 'tel', autoComplete: 'tel', maxLength: 24 },
};
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`), big = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** `away`: he can put it away for now, where something else is going on behind it. */
export function DetailCard({ d, away = false }: { d: LinkBookingDetail; away?: boolean }) {
  const p = usePocket(), [said, setSaid] = useState<Partial<Record<BookingDetailKey, string>>>({}), [busy, setBusy] = useState(false), [why, setWhy] = useState<string | null>(null), [stopping, setStopping] = useState(false);
  const ready = p.view.line.state === 'ready', whole = d.needs.every(n => said[n.key]?.trim());
  const ask = async (f: () => Promise<{ ok: boolean; reason?: string }>, done: string) => { setBusy(true); setWhy(null); const a = await f(); setBusy(false); if (a.ok) { p.body?.ripple(); p.say(done); } else setWhy(a.reason ?? 'Your Mac did not take that.'); };
  return <form className="detail" data-booking={d.bookingId} aria-label={`${d.site} needs ${list(d.needs.map(n => n.label))}`} onSubmit={e => { e.preventDefault(); if (whole && ready && !busy) void ask(() => p.link.send('booking.provide', { bookingId: d.bookingId, values: said }), 'She has it, and goes on with the booking.'); }}>
    <Hers>{`For ${d.site} I need ${list(d.needs.map(n => n.label))}.`}</Hers>
    <small className="fine left">{d.unread ? 'I couldn’t read the last one. ' : ''}{[d.for, d.page].filter(Boolean).join(' · ')}</small>
    {d.needs.map(n => <label key={n.key} className="field">{big(n.label)}<input {...FIELD[n.key]} value={said[n.key] ?? ''} enterKeyHint="send" onChange={e => { const v = e.target.value; setSaid(x => ({ ...x, [n.key]: v })); }} /></label>)}
    {why ? <p className="error" role="alert"><span>{why}</span></p> : null}
    {stopping ? <Sure ask="Stop this booking? Nothing has been pressed for it." yes="Stop it" onYes={() => { setStopping(false); void ask(() => p.link.send('booking.stop', { bookingId: d.bookingId }), 'Stopped. Nothing was pressed.'); }} onNo={() => setStopping(false)} />
      : <div className="detail-acts"><button type="submit" className="act small" disabled={!whole || !ready || busy}>{busy ? 'Sending…' : 'Give it to her'}</button>{away ? <button type="button" className="quiet" onClick={() => p.putAway(detailKey(d))}>Not now</button> : null}<button type="button" className="quiet" disabled={!ready || busy} onClick={() => setStopping(true)}>Stop the booking</button></div>}
  </form>;
}
/** The newest one he has not put away, over whatever he is doing. */
export function WaitingDetail() { const p = usePocket(), d = p.view.line.state === 'ready' ? p.view.details.find(x => !p.away.includes(detailKey(x))) : undefined; return d ? <DetailCard key={detailKey(d)} d={d} away /> : null; }
